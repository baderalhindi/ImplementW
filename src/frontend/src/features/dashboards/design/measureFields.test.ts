import { describe, expect, it } from 'vitest';

import { type Visual } from './designApi.ts';
import { measureField, measuresAsValues, withMeasureFormatsMoved } from './measureFields.ts';
import { isProjectsCount, PROJECT_ROWS } from './tableColumns.ts';

describe('measureFields', () => {
  it('names the field each averaged figure is, and none for a count', () => {
    expect(measureField('AVERAGE_PLANNED')).toEqual({
      field: 'PROJECT.OVERALL_PROGRESS.PLANNED_PERCENT',
      aggregation: 'AVERAGE',
    });
    expect(measureField('PROJECTS')).toBeNull();
  });

  it('turns the figures into field values with the chosen calculation on one of them', () => {
    expect(measuresAsValues(['AVERAGE_PLANNED', 'AVERAGE_ACTUAL'], 1, 'MEDIAN')).toEqual([
      { field: 'PROJECT.OVERALL_PROGRESS.PLANNED_PERCENT', aggregation: 'AVERAGE' },
      { field: 'PROJECT.OVERALL_PROGRESS.ACTUAL_PERCENT', aggregation: 'MEDIAN' },
    ]);
    expect(measuresAsValues(['AVERAGE_PLANNED', 'PROJECTS'], 0, 'MAX')).toBeNull();
  });

  it('moves a figure format to the field value drawn in its place', () => {
    const before = {
      measures: ['AVERAGE_PLANNED'],
      values: null,
      formats: [
        { figure: { kind: 'MEASURE', key: 'AVERAGE_PLANNED', aggregation: null }, decimals: 0 },
      ],
    } as unknown as Visual;
    const after = {
      measures: [],
      values: [{ field: 'PROJECT.OVERALL_PROGRESS.PLANNED_PERCENT', aggregation: 'MAX' }],
      formats: null,
    } as unknown as Visual;
    expect(withMeasureFormatsMoved(before, after).formats).toEqual([
      {
        figure: {
          kind: 'FIELD',
          key: 'PROJECT.OVERALL_PROGRESS.PLANNED_PERCENT',
          aggregation: 'MAX',
        },
        decimals: 0,
      },
    ]);
  });
});

describe('the Projects column', () => {
  it('is the Projects figure, and not summarized it lists the projects by title', () => {
    expect(isProjectsCount({ kind: 'MEASURE', key: 'PROJECTS', aggregation: null })).toBe(true);
    expect(isProjectsCount({ kind: 'MEASURE', key: 'IN_PROGRESS', aggregation: null })).toBe(false);
    expect(PROJECT_ROWS).toEqual({ kind: 'DIMENSION', key: 'TITLE', aggregation: 'NONE' });
  });
});
