import { type ReactElement, useId, useState } from 'react';

import { useI18n } from '@/shared/i18n/i18n.ts';

import { type DisplayUnits, type FigureFormatStyle } from './designApi.ts';
import {
  DISPLAY_UNITS,
  fitted,
  FORMAT_STYLES,
  type FormatChoice,
  isAutomatic,
  MAX_DECIMALS,
  OWN_DECIMALS,
  takesDecimals,
  takesUnits,
} from './figureFormat.ts';

/** The select value of "Automatic" and "Auto": no choice of the designer's own. */
const AUTO = '';

const DECIMALS = Array.from({ length: MAX_DECIMALS + 1 }, (_, places) => places);

/**
 * A figure's number format on its chip (13 Dec 2026, as Power BI's Format): the "123" button opens, under the chip, how the figure is written —
 * its format (Automatic, as its type says; a whole number; a decimal number; a percentage; an amount in riyals), its decimal places (0 to 2)
 * and, for a number or an amount, its display units. Only what the chosen format takes is offered, and the visual redraws as each is chosen.
 * The button is marked while the figure is not written as its type says.
 */
export function FigureFormatField({
  name,
  choice,
  onChange,
}: {
  /** The figure's name, for the control's own: "Number format of Contract value". */
  name: string;
  choice: FormatChoice;
  onChange: (next: FormatChoice) => void;
}): ReactElement {
  const { t } = useI18n();
  const id = useId();
  const [open, setOpen] = useState(false);
  const changed = !isAutomatic(choice);
  const label = t(
    changed
      ? 'dashboards.designer.figureFormat.labelSet'
      : 'dashboards.designer.figureFormat.label',
    { field: name },
  );
  const { style } = choice;
  const change = (next: FormatChoice) => {
    onChange(fitted(next));
  };
  // A style writes its own decimal places until the designer chooses; only a figure written as its type says has "Auto".
  const places =
    style === null
      ? choice.decimals === null
        ? AUTO
        : String(choice.decimals)
      : String(choice.decimals ?? OWN_DECIMALS[style]);

  return (
    <>
      <button
        type="button"
        className={changed ? 'figure-format__button is-set' : 'figure-format__button'}
        aria-label={label}
        title={label}
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <span aria-hidden="true">123</span>
      </button>
      {open && (
        <div id={`${id}-panel`} className="figure-format__panel" role="group" aria-label={label}>
          <label className="figure-format__label" htmlFor={`${id}-style`}>
            {t('dashboards.designer.figureFormat.style')}
          </label>
          <select
            id={`${id}-style`}
            className="field__input"
            value={style ?? AUTO}
            onChange={(event) => {
              const next = event.target.value;
              change({ ...choice, style: next === AUTO ? null : (next as FigureFormatStyle) });
            }}
          >
            <option value={AUTO}>{t('dashboards.designer.figureFormat.automatic')}</option>
            {FORMAT_STYLES.map((one) => (
              <option key={one} value={one}>
                {t(`dashboards.designer.figureFormat.styles.${one}`)}
              </option>
            ))}
          </select>
          {takesDecimals(style) && (
            <>
              <label className="figure-format__label" htmlFor={`${id}-decimals`}>
                {t('dashboards.designer.figureFormat.decimals')}
              </label>
              <select
                id={`${id}-decimals`}
                className="field__input"
                value={places}
                onChange={(event) => {
                  const next = event.target.value;
                  change({ ...choice, decimals: next === AUTO ? null : Number(next) });
                }}
              >
                {style === null && (
                  <option value={AUTO}>{t('dashboards.designer.figureFormat.auto')}</option>
                )}
                {DECIMALS.map((count) => (
                  <option key={count} value={String(count)}>
                    {count}
                  </option>
                ))}
              </select>
            </>
          )}
          {takesUnits(style) && (
            <>
              <label className="figure-format__label" htmlFor={`${id}-units`}>
                {t('dashboards.designer.figureFormat.units')}
              </label>
              <select
                id={`${id}-units`}
                className="field__input"
                value={choice.units ?? AUTO}
                aria-describedby={choice.units === null ? `${id}-units-hint` : undefined}
                onChange={(event) => {
                  const next = event.target.value;
                  change({ ...choice, units: next === AUTO ? null : (next as DisplayUnits) });
                }}
              >
                <option value={AUTO}>{t('dashboards.designer.figureFormat.auto')}</option>
                {DISPLAY_UNITS.map((units) => (
                  <option key={units} value={units}>
                    {t(`dashboards.designer.figureFormat.unitsOptions.${units}`)}
                  </option>
                ))}
              </select>
              {choice.units === null && (
                <p id={`${id}-units-hint`} className="field__hint figure-format__hint">
                  {t('dashboards.designer.figureFormat.unitsHint')}
                </p>
              )}
            </>
          )}
          {style === 'PERCENT' && (
            <p className="field__hint figure-format__hint">
              {t('dashboards.designer.figureFormat.percentHint')}
            </p>
          )}
        </div>
      )}
    </>
  );
}
