import { describe, expect, test } from 'vitest';

import { type Visual, type VisualGroup } from './designApi.ts';
import { legendFieldsFor, legendGroups, withLegend } from './legend.ts';

// A chart's Legend (8 Dec 2026, the field wells).

const pair = (
  key: string | null,
  columnKey: string | null,
  value: number,
  projects = 1,
): VisualGroup => ({
  key,
  label: null,
  projects,
  measured: projects,
  valueEntered: projects,
  values: [value],
  onPlan: null,
  columnKey,
  columnLabel: null,
});

describe('a chart with a Legend', () => {
  test('folds the pairs into a group per category with a value per series, in order', () => {
    const folded = legendGroups({
      visualType: 'COLUMN',
      columnField: 'PROJECT.OVERALL_HEALTH',
      groups: [
        pair('A', 'GREEN', 3, 3),
        pair('A', 'RED', 1),
        pair('B', 'GREEN', 0, 0),
        pair('B', 'RED', 2, 2),
      ],
    });
    expect(folded?.series.map((one) => one.key)).toEqual(['GREEN', 'RED']);
    expect(folded?.groups.map((group) => [group.key, group.values, group.projects])).toEqual([
      ['A', [3, 1], 4],
      ['B', [0, 2], 2],
    ]);
  });

  test('is none on a donut, or with no Legend field', () => {
    expect(legendGroups({ visualType: 'DONUT', columnField: 'X', groups: [] })).toBeNull();
    expect(legendGroups({ visualType: 'COLUMN', columnField: null, groups: [] })).toBeNull();
  });

  test('keeps the first figure only, and none clears it', () => {
    const visual = {
      visualType: 'COLUMN',
      measures: [],
      values: [
        { field: 'A', aggregation: 'SUM' },
        { field: 'B', aggregation: 'SUM' },
      ],
      columnField: null,
    } as unknown as Visual;
    const split = withLegend(visual, 'PROJECT.OVERALL_HEALTH');
    expect(split.values).toEqual([{ field: 'A', aggregation: 'SUM' }]);
    expect(withLegend(split, null).columnField).toBeNull();
  });

  test('offers the status, yes/no and item fields not of the snapshots, other than the grouping', () => {
    const field = (key: string, type: string, grain = 'PROJECT') => ({ key, type, grain });
    const offered = legendFieldsFor(
      [
        field('A', 'CODE'),
        field('B', 'BOOLEAN'),
        field('C', 'ITEM'),
        field('D', 'SAR'),
        field('E', 'CODE', 'SNAPSHOT'),
        field('G', 'CODE'),
      ] as never,
      'G',
    );
    expect(offered.map((one) => one.key)).toEqual(['A', 'B', 'C']);
  });
});
