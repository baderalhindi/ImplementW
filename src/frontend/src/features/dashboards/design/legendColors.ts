import { useI18n } from '@/shared/i18n/i18n.ts';
import { type StatusTone } from '@/shared/ui/StatusBadge.tsx';

import { bucketColors } from '../charts.ts';
import { isStatusScale, labelOfValue } from '../presentation.ts';
import { type LegendColor, type Visual, type VisualResult } from './designApi.ts';
import { fieldParts } from './fields.ts';
import { legendGroups, legendOf } from './legend.ts';
import { RISK_GROUP_FIELD, riskRatingColor } from './riskFields.ts';
import { useDesignRiskMatrix } from './riskMatrixContext.ts';
import { fieldGroupText } from './visuals.ts';

// Legend colours (9 Dec 2026, as Power BI's legend colours): each value of a chart's Legend is drawn in its own colour. A status scale (health, RAG)
// keeps its tones, a risk rating its severity's (riskFields.ts riskRatingColor); any other field takes LEGEND_PALETTE in the Legend's order, so a status Legend of nine values no longer draws nine greens. The
// designer may set a colour per value (`legendColors`); a value with none keeps its default.

/** The default fills of a Legend's values, in order; past twelve they repeat. */
export const LEGEND_PALETTE: readonly string[] = Array.from(
  { length: 12 },
  (_, index) => `var(--chart-category-${String(index + 1)})`,
);

/** One drawn series of a Legend: the value's key (null for the projects with none), its words and its fill. */
export interface LegendSeriesColor {
  key: string | null;
  text: string;
  color: string;
  /** Whether the designer set the colour; false when it is the default. */
  chosen: boolean;
}

/** The colour the designer set for a Legend value, or null. */
export function legendColorOf(
  colors: readonly LegendColor[] | null | undefined,
  key: string | null,
): string | null {
  return colors?.find((entry) => entry.key === key)?.color ?? null;
}

/** The visual with `color` set for the Legend value `key`; null takes the default back. No colour set at all is null. */
export function withLegendColor(visual: Visual, key: string | null, color: string | null): Visual {
  const others = (visual.legendColors ?? []).filter((entry) => entry.key !== key);
  const next = color === null ? others : [...others, { key, color: color.toUpperCase() }];
  return { ...visual, legendColors: next.length === 0 ? null : next };
}

/** The default fill of each Legend value: its status tone on a status scale, else the palette in order. */
export function defaultLegendColors(tones: StatusTone[] | null, count: number): string[] {
  if (tones !== null) {
    return bucketColors(tones, true);
  }
  return Array.from(
    { length: count },
    (_, index) => LEGEND_PALETTE[index % LEGEND_PALETTE.length] ?? 'var(--chart-single)',
  );
}

/** A chart's Legend series with their words and fills, in order; null for a visual without a Legend. */
export function useLegendSeries(visual: VisualResult): LegendSeriesColor[] | null {
  const { t, language } = useI18n();
  const riskMatrix = useDesignRiskMatrix();
  const legend = legendGroups(visual);
  const field = legendOf(visual);
  if (legend === null || field === null) {
    return null;
  }
  const projectionCode = fieldParts(field).projectionCode;
  const defaults = defaultLegendColors(
    isStatusScale(projectionCode)
      ? legend.series.map((one) =>
          one.key === null
            ? 'neutral'
            : labelOfValue(projectionCode, one.key, null, language, t).tone,
        )
      : null,
    legend.series.length,
  );
  return legend.series.map((one, index) => {
    const chosen = legendColorOf(visual.legendColors, one.key);
    return {
      key: one.key,
      text: fieldGroupText(
        field,
        null,
        {
          key: one.key,
          label: one.label,
          projects: 0,
          measured: 0,
          valueEntered: 0,
          values: [],
          onPlan: null,
        },
        t,
        language,
        riskMatrix,
      ),
      color:
        chosen ??
        (field === RISK_GROUP_FIELD ? riskRatingColor(riskMatrix, one.key) : null) ??
        defaults[index] ??
        'var(--chart-single)',
      chosen: chosen !== null,
    };
  });
}
