import { createContext, useContext } from 'react';

import { useI18n } from '@/shared/i18n/i18n.ts';

import { type LegendPosition, type Visual } from './designApi.ts';
import { takesLegend } from './legend.ts';

// Where a visual's legend goes (9 Dec 2026, as Power BI's legend position): Auto (null, the place that gives the chart the most room), over or
// under the chart, or at its left or right. The visual's body gives its position to what it draws (VisualBodyBox); a chart reads it as a side.

export const LEGEND_POSITIONS: readonly LegendPosition[] = ['TOP', 'BOTTOM', 'LEFT', 'RIGHT'];

/** The side a legend goes on, in the reading direction: left and right are the screen's, so in Arabic left is the end. */
export type LegendSide = 'top' | 'bottom' | 'start' | 'end';

export const LegendPositionContext = createContext<LegendPosition | null>(null);

export function legendSideOf(position: LegendPosition | null, rtl: boolean): LegendSide | null {
  switch (position) {
    case 'TOP':
      return 'top';
    case 'BOTTOM':
      return 'bottom';
    case 'LEFT':
      return rtl ? 'end' : 'start';
    case 'RIGHT':
      return rtl ? 'start' : 'end';
    default:
      return null;
  }
}

/** The side the visual being drawn puts its legend on; null for Auto, and outside a designed visual. */
export function useLegendSide(): LegendSide | null {
  const { language } = useI18n();
  return legendSideOf(useContext(LegendPositionContext), language === 'ar');
}

/** The position a visual keeps, as the API stores it: null for Auto, on a donut whose legend is off, and on a visual that draws no legend. */
export function keptLegendPosition(
  visual: Pick<Visual, 'visualType' | 'section' | 'showLegend' | 'legendPosition'>,
): LegendPosition | null {
  const drawsDonut =
    visual.visualType === 'PIE' ||
    visual.visualType === 'DONUT' ||
    visual.section === 'DASHBOARD_WIDGET';
  if (drawsDonut ? visual.showLegend === false : !takesLegend(visual.visualType)) {
    return null;
  }
  return visual.legendPosition ?? null;
}
