import { type CSSProperties, type ReactElement } from 'react';

import {
  impactLabel,
  ratingAt,
  type RiskMatrix,
  severityStep,
} from '@/features/risks/riskRules.ts';
import { useI18n } from '@/shared/i18n/i18n.ts';
import { hoverTip } from '@/shared/ui/hoverTip.ts';

import { fieldName } from './fields.ts';
import { RISK_HEATMAP_COLUMNS, RISK_HEATMAP_ROWS } from './heatmap.ts';

/**
 * A heatmap of risks by probability and impact on the dashboard (24 Nov 2026, as the risk methodology guide draws its matrix): each cell is its
 * rating's colour from the RISK_MATRIX in force with only its number of risks in it; probability rises up the rows, each named "(5) Likely", the
 * word "Probability" beside them; impact runs along the bottom, each named "(1) Negligible", the word "Impact" under them; the ratings' legend last.
 * A table, so each cell is read with its row and column, and its rating is said to a screen reader and on hover: colour is never the only signal.
 * With `countText` (13 Dec 2026, figureFormat.ts) a cell writes its number as the visual's figure format says.
 */
export function RiskMatrixVisual({
  matrix,
  caption,
  countAt,
  countText,
  probabilityName,
  impactName,
}: {
  matrix: RiskMatrix;
  caption: string;
  countAt: (probabilityLevel: number, impactLevel: number) => number;
  /** A cell's number in words, when the visual's figure has a format; absent for the number as it is. */
  countText?: ((count: number) => string) | undefined;
  /** A level's name as the visual shows it (its own, else the guide's, heatmap.ts); null for the matrix's own. */
  probabilityName: (level: number) => { ar: string; en: string } | null;
  impactName: (level: number) => { ar: string; en: string } | null;
}): ReactElement {
  const { t, language } = useI18n();
  const probabilities = [...matrix.probabilityLevels].reverse();
  return (
    <figure className="risk-grid">
      <div className="risk-grid__body">
        <span className="risk-grid__axis risk-grid__axis--probability" aria-hidden="true">
          {fieldName(RISK_HEATMAP_ROWS, language)}
        </span>
        {/* A grid with the table's roles (1 Dec 2026): its rows share the room evenly in every browser, where a table stretched to its box
            left the room above its rows in Safari. */}
        <div
          className="risk-grid__table"
          role="table"
          aria-label={caption}
          style={{ '--risk-columns': String(matrix.impactLevels.length) } as CSSProperties}
        >
          <div className="risk-grid__rows" role="rowgroup">
            {probabilities.map((probability) => (
              <div key={probability.level} className="risk-grid__row" role="row">
                <span role="rowheader" className="risk-grid__level">
                  <LevelName
                    level={probability.level}
                    label={probabilityName(probability.level) ?? probability.label}
                  />
                </span>
                {matrix.impactLevels.map((impact) => {
                  const rating = ratingAt(matrix, probability.level, impact);
                  const step = rating === null ? null : severityStep(matrix, rating.code);
                  const count = countAt(probability.level, impact);
                  const ratingName =
                    rating === null ? t('risks.matrix.unmapped') : rating.label[language];
                  return (
                    <span
                      key={impact}
                      role="cell"
                      className={`risk-grid__cell risk-rating--${step === null ? 'none' : String(step)}`}
                      data-cell={`${String(probability.level)}:${String(impact)}`}
                      data-rating={rating?.code ?? ''}
                      {...hoverTip({
                        name: ratingName,
                        figure: t('risks.matrix.count', { count }),
                        detail: `${fieldName(RISK_HEATMAP_ROWS, language)} ${String(probability.level)} · ${fieldName(RISK_HEATMAP_COLUMNS, language)} ${String(impact)}`,
                      })}
                    >
                      <span className="visually-hidden">{ratingName}: </span>
                      {countText?.(count) ?? count}
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="risk-grid__row risk-grid__row--impact" role="row">
            <span role="cell" />
            {matrix.impactLevels.map((impact) => (
              <span
                key={impact}
                role="columnheader"
                className="risk-grid__level risk-grid__level--impact"
              >
                <LevelName
                  level={impact}
                  label={impactName(impact) ?? impactLabel(matrix, impact)}
                />
              </span>
            ))}
          </div>
        </div>
      </div>
      <p className="risk-grid__axis risk-grid__axis--impact" aria-hidden="true">
        {fieldName(RISK_HEATMAP_COLUMNS, language)}
      </p>
      <ol className="risk-grid__legend" aria-label={t('risks.matrix.legend')}>
        {matrix.ratings.map((rating) => (
          <li
            key={rating.code}
            className={`badge risk-rating risk-rating--${String(severityStep(matrix, rating.code))}`}
          >
            {rating.label[language]}
          </li>
        ))}
      </ol>
    </figure>
  );
}

/** A level as "(5) Almost certain": its number, then its name, which a narrow matrix leaves out (the number alone still places it). */
function LevelName({
  level,
  label,
}: {
  level: number;
  label: { ar: string; en: string } | null;
}): ReactElement {
  const { language } = useI18n();
  return (
    <span>
      <span className="risk-grid__level-number">{`(${String(level)})`}</span>
      {label !== null && <span className="risk-grid__level-name">{` ${label[language]}`}</span>}
    </span>
  );
}
