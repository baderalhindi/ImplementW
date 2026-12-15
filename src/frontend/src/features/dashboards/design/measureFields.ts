import { type FieldAggregation, type FieldValue, type Measure, type Visual } from './designApi.ts';
import { figuresOf, sameFigure } from './figureFormat.ts';

/**
 * The Portfolio figures that are the average of a data field (14 Dec 2026): PROJECT.OVERALL_PROGRESS holds each project's overall figure on the
 * projects these figures average, so their Average is the figure itself. A chip of one of them takes another calculation of the same numbers.
 */
const MEASURE_FIELDS: Partial<Record<Measure, FieldValue>> = {
  AVERAGE_PLANNED: { field: 'PROJECT.OVERALL_PROGRESS.PLANNED_PERCENT', aggregation: 'AVERAGE' },
  AVERAGE_ACTUAL: { field: 'PROJECT.OVERALL_PROGRESS.ACTUAL_PERCENT', aggregation: 'AVERAGE' },
  GAP_POINTS: { field: 'PROJECT.OVERALL_PROGRESS.GAP_POINTS', aggregation: 'AVERAGE' },
};

/** The field value a figure is, or null when it is no calculation of a field. */
export function measureField(measure: Measure): FieldValue | null {
  return MEASURE_FIELDS[measure] ?? null;
}

/** The visual's figures as field values, the one at `index` with `aggregation`; null when one of them is no calculation of a field. */
export function measuresAsValues(
  measures: readonly Measure[],
  index: number,
  aggregation: FieldAggregation,
): FieldValue[] | null {
  const values = measures.map(measureField);
  return values.every((value): value is FieldValue => value !== null)
    ? values.map((value, at) => (at === index ? { ...value, aggregation } : value))
    : null;
}

/** `after` (the figures turned into their fields) with each figure's format moved to the field value drawn in its place. */
export function withMeasureFormatsMoved<T extends Visual>(before: Visual, after: T): T {
  const was = figuresOf(before);
  const now = figuresOf(after);
  const formats = (before.formats ?? []).flatMap((format) => {
    const at = was.findIndex((figure) => sameFigure(figure, format.figure));
    const figure = at >= 0 ? now[at] : undefined;
    return figure === undefined ? [] : [{ ...format, figure }];
  });
  return { ...after, formats: formats.length === 0 ? null : formats };
}
