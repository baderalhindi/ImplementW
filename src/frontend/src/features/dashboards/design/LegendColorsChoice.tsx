import { type ReactElement } from 'react';

import { useI18n } from '@/shared/i18n/i18n.ts';

import { type Visual, type VisualResult } from './designApi.ts';
import { useLegendSeries, withLegendColor } from './legendColors.ts';

/** A colour as `#RRGGBB` for the colour picker: a CSS variable (a default fill) read from the page's theme. */
function hexOf(color: string): string {
  const variable = /^var\((--[\w-]+)\)$/.exec(color)?.[1];
  const value =
    variable === undefined
      ? color
      : getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  return /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : '#1f8a70';
}

/**
 * A chart's Legend colours (9 Dec 2026, legendColors.ts): each value of its Legend with its colour, which the designer may change; "Default"
 * takes a changed one back. The values are those of the chart's figures, so they show once the figures are calculated.
 */
export function LegendColorsChoice({
  visual,
  figures,
  onChange,
}: {
  visual: Visual;
  figures: VisualResult;
  onChange: (next: Visual) => void;
}): ReactElement | null {
  const { t } = useI18n();
  const series = useLegendSeries({ ...figures, legendColors: visual.legendColors ?? null });
  if (series === null) {
    return null;
  }
  return (
    <fieldset className="field field--group designer-well legend-colors">
      <legend className="field__label designer-well__label">
        {t('dashboards.designer.legendColors')}
      </legend>
      {series.length === 0 ? (
        <p className="field__hint">{t('dashboards.designer.legendColorsNone')}</p>
      ) : (
        <ul className="legend-colors__list">
          {series.map((one) => (
            <li key={one.key ?? 'none'} className="legend-colors__value">
              <input
                type="color"
                className="legend-colors__picker"
                aria-label={t('dashboards.designer.legendColorOf', { value: one.text })}
                value={hexOf(one.color)}
                onChange={(event) => {
                  onChange(withLegendColor(visual, one.key, event.target.value));
                }}
              />
              <span className="legend-colors__name">{one.text}</span>
              {one.chosen && (
                <button
                  type="button"
                  className="button button--quiet legend-colors__default"
                  aria-label={t('dashboards.designer.legendColorDefaultOf', { value: one.text })}
                  onClick={() => {
                    onChange(withLegendColor(visual, one.key, null));
                  }}
                >
                  {t('dashboards.designer.legendColorDefault')}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}
