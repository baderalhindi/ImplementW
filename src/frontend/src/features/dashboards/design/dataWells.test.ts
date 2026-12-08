import { describe, expect, test } from 'vitest';

import { translate } from '@/shared/i18n/i18n.ts';

import { wellsOf } from './dataWells.ts';

// Each type's data boxes, in Power BI's order and with its names (8 Dec 2026).
const names = (type: Parameters<typeof wellsOf>[0]) =>
  wellsOf(type).map((well) => translate('en', well.label));

describe('the data boxes of each type', () => {
  test('a pie or donut takes its Legend, then its Values', () => {
    expect(names('DONUT')).toEqual(['Legend', 'Values']);
    expect(names('PIE')).toEqual(['Legend', 'Values']);
  });

  test('a column chart its X-axis, Y-axis and Legend, a line its Secondary y-axis too, a bar chart its Y-axis, X-axis and Legend', () => {
    expect(names('COLUMN')).toEqual(['X-axis', 'Y-axis', 'Legend']);
    expect(names('LINE')).toEqual(['X-axis', 'Y-axis', 'Secondary y-axis', 'Legend']);
    expect(names('BAR')).toEqual(['Y-axis', 'X-axis', 'Legend']);
  });

  test('a heatmap its Rows, Columns and Values; a card its Fields; a gauge its Value', () => {
    expect(names('HEATMAP')).toEqual(['Rows', 'Columns', 'Values']);
    expect(names('CARD')).toEqual(['Fields']);
    expect(names('GAUGE')).toEqual(['Value']);
  });

  test('the grouping box comes first wherever the type is grouped', () => {
    for (const type of ['PIE', 'DONUT', 'COLUMN', 'LINE', 'BAR', 'HEATMAP', 'MAP'] as const) {
      expect(wellsOf(type)[0]?.role).toBe('GROUP');
    }
  });
});
