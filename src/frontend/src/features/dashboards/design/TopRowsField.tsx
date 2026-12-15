import { type ReactElement, useState } from 'react';

import { useI18n } from '@/shared/i18n/i18n.ts';

import { type RankOrder } from './designApi.ts';
import { columnHeading } from './tableColumns.ts';
import {
  DEFAULT_TOP_ROWS,
  MAX_ROW_LIMIT,
  type RankFigure,
  type TopRows,
  type TopRowsKind,
} from './topRows.ts';

/**
 * "Show only the top rows" (12 Dec 2026 on a table, 13 Dec 2026 on every visual drawn from groups; as Power BI's Top N): ticked, the visual shows
 * its Top (or Bottom) N rows — a chart's groups, a map's places — by one of its figures, its first at first, 10 of them. A table may keep its first
 * N rows in its own order instead ("Table order"); any other visual is always ranked, and asks which figure only when it has several. Unticked it
 * shows them all.
 */
export function TopRowsField({
  id,
  kind,
  figures,
  ownOrder,
  rows,
  onChange,
}: {
  id: string;
  /** What the visual's rows are called: rows, groups or places. */
  kind: TopRowsKind;
  /** The figures its rows may be ranked by. */
  figures: readonly RankFigure[];
  /** Whether the rows may be kept in the visual's own order instead of ranked: a table's. */
  ownOrder: boolean;
  rows: TopRows;
  onChange: (next: TopRows) => void;
}): ReactElement {
  const { t, language } = useI18n();
  const [typed, setTyped] = useState(rows.limit === null ? '' : String(rows.limit));
  const options = figures.map((figure) => ({
    at: figure.at,
    heading: columnHeading(figure.column, language),
  }));
  const by = options.find((option) => option.at === rows.rankColumn);
  const lowest = by !== undefined && rows.rankOrder === 'LOWEST';
  const count = rows.limit ?? DEFAULT_TOP_ROWS;
  const summary =
    by !== undefined
      ? t(
          lowest
            ? `dashboards.designer.topRowsSummaryLowest.${kind}`
            : `dashboards.designer.topRowsSummaryHighest.${kind}`,
          { count, column: by.heading },
        )
      : ownOrder
        ? t('dashboards.designer.topRowsSummaryTableOrder', { count })
        : '';
  const order = (next: RankOrder) => {
    onChange({ ...rows, rankOrder: next === 'LOWEST' ? 'LOWEST' : null });
  };
  return (
    <div className="designer-top-rows">
      <label className="field__checkbox">
        <input
          type="checkbox"
          checked={rows.limit !== null}
          onChange={(event) => {
            if (!event.target.checked) {
              onChange({ limit: null, rankColumn: null, rankOrder: null });
              return;
            }
            const limit = Number(typed) || DEFAULT_TOP_ROWS;
            setTyped(String(limit));
            onChange({ limit, rankColumn: options[0]?.at ?? null, rankOrder: null });
          }}
        />
        {t(`dashboards.designer.topRows.${kind}`)}
      </label>
      {rows.limit !== null && (
        <div className="designer-top-rows__box" aria-describedby={`${id}-summary`}>
          <span className="designer-top-rows__label" id={`${id}-show`}>
            {t('dashboards.designer.topRowsShow')}
          </span>
          <div className="designer-top-rows__show">
            <div className="designer-toggles" role="group" aria-labelledby={`${id}-show`}>
              <button
                type="button"
                className="designer-toggle"
                aria-pressed={!lowest}
                onClick={() => {
                  order('HIGHEST');
                }}
              >
                {t('dashboards.designer.topRowsTop')}
              </button>
              <button
                type="button"
                className="designer-toggle"
                aria-pressed={lowest}
                disabled={by === undefined}
                onClick={() => {
                  order('LOWEST');
                }}
              >
                {t('dashboards.designer.topRowsBottom')}
              </button>
            </div>
            <input
              id={id}
              className="field__input designer-top-rows__count"
              type="number"
              inputMode="numeric"
              aria-label={t(`dashboards.designer.topRowsCount.${kind}`)}
              min={1}
              max={MAX_ROW_LIMIT}
              step={1}
              value={typed}
              onChange={(event) => {
                setTyped(event.target.value);
                const next = Number(event.target.value);
                if (Number.isInteger(next) && next >= 1 && next <= MAX_ROW_LIMIT) {
                  onChange({ ...rows, limit: next });
                }
              }}
            />
          </div>
          {(ownOrder || options.length > 1) && (
            <>
              <label className="designer-top-rows__label" htmlFor={`${id}-by`}>
                {t('dashboards.designer.topRowsBy')}
              </label>
              <select
                id={`${id}-by`}
                className="field__input"
                value={by === undefined ? '' : String(by.at)}
                onChange={(event) => {
                  const at = event.target.value === '' ? null : Number(event.target.value);
                  onChange({
                    ...rows,
                    rankColumn: at,
                    rankOrder: at === null ? null : rows.rankOrder,
                  });
                }}
              >
                {options.map((option) => (
                  <option key={option.at} value={String(option.at)}>
                    {option.heading}
                  </option>
                ))}
                {ownOrder && <option value="">{t('dashboards.designer.topRowsTableOrder')}</option>}
              </select>
            </>
          )}
          <p id={`${id}-summary`} className="field__hint designer-top-rows__summary">
            {summary} {t('dashboards.designer.topRowsRange', { count: MAX_ROW_LIMIT })}
          </p>
        </div>
      )}
    </div>
  );
}
