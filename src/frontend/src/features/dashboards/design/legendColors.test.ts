import { describe, expect, it } from 'vitest';

import { type Visual } from './designApi.ts';
import {
  defaultLegendColors,
  LEGEND_PALETTE,
  legendColorOf,
  withLegendColor,
} from './legendColors.ts';

const chart: Visual = {
  title: { ar: 'المشاريع', en: 'Projects' },
  visualType: 'BAR',
  measures: ['AVERAGE_PLANNED'],
  groupBy: 'PORTFOLIO',
  layoutColumn: 0,
  layoutRow: 0,
  layoutWidth: 6,
  layoutHeight: 4,
  columnField: 'PROJECT.PROJECT_PROFILE.STATUS',
};

describe('legend colours', () => {
  it('gives each of nine Legend values its own default colour', () => {
    const colors = defaultLegendColors(null, 9);
    expect(new Set(colors).size).toBe(9);
    expect(colors[0]).toBe(LEGEND_PALETTE[0]);
  });

  it('repeats the palette past twelve values', () => {
    expect(defaultLegendColors(null, 13)[12]).toBe(LEGEND_PALETTE[0]);
  });

  it('sets, replaces and clears a value colour', () => {
    const red = withLegendColor(chart, 'DRAFT', '#b8322a');
    expect(legendColorOf(red.legendColors, 'DRAFT')).toBe('#B8322A');
    const blue = withLegendColor(red, 'DRAFT', '#3b78c4');
    expect(blue.legendColors).toEqual([{ key: 'DRAFT', color: '#3B78C4' }]);
    const notSet = withLegendColor(blue, null, '#7d8894');
    expect(legendColorOf(notSet.legendColors, null)).toBe('#7D8894');
    expect(
      withLegendColor(withLegendColor(blue, 'DRAFT', null), 'X', null).legendColors,
    ).toBeNull();
  });
});
