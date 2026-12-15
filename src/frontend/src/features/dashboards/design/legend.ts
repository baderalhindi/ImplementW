import {
  type FieldDescriptor,
  type Visual,
  type VisualGroup,
  type VisualType,
} from './designApi.ts';

// A chart's Legend (8 Dec 2026, the field wells): a column, bar or line chart may split its one figure by a status, yes/no or item field, a series
// per value of that field, as Power BI's Legend well does. The field is the visual's `columnField` (a heatmap's columns otherwise); the API sends
// one group per pair of a group and a Legend value, every pair, in order, the value in `columnKey`. A chart with a Legend draws one figure only.

const LEGEND_TYPES: readonly VisualType[] = ['COLUMN', 'BAR', 'LINE'];

export function takesLegend(type: VisualType): boolean {
  return LEGEND_TYPES.includes(type);
}

/** The chart's Legend field, or null: none set, or a type without a Legend. */
export function legendOf(visual: Pick<Visual, 'visualType' | 'columnField'>): string | null {
  return takesLegend(visual.visualType) ? (visual.columnField ?? null) : null;
}

/** The fields a Legend may name: the catalogue's status, yes/no and item fields that are not of the snapshots, other than the grouping field. */
export function legendFieldsFor(
  catalogue: readonly FieldDescriptor[],
  groupField: string | null,
): FieldDescriptor[] {
  return catalogue.filter(
    (field) =>
      field.grain !== 'SNAPSHOT' &&
      (field.type === 'CODE' || field.type === 'BOOLEAN' || field.type === 'ITEM') &&
      field.key !== groupField,
  );
}

/** The visual with `legend` as its Legend (null for none); a Legend keeps the first figure only. */
export function withLegend(visual: Visual, legend: string | null): Visual {
  if (legend === null) {
    return { ...visual, columnField: null, legendColors: null };
  }
  const values = visual.values ?? [];
  return {
    ...visual,
    columnField: legend,
    // Another field's values are other keys: the colours set for the last one do not carry over.
    ...(legend === visual.columnField ? {} : { legendColors: null }),
    // Its one value is on the primary axis: a line with a Legend has no secondary one.
    ...(values.length > 0
      ? { values: values.slice(0, 1).map(({ field, aggregation }) => ({ field, aggregation })) }
      : {}),
    ...(visual.measures.length > 1 ? { measures: visual.measures.slice(0, 1) } : {}),
  };
}

export interface LegendSeries {
  key: string | null;
  label: VisualGroup['label'];
}

/**
 * A chart's groups with its Legend folded in: one group per group of the chart, in order, its `values` one per series (the first figure of each
 * pair), its counts summed over the pairs; and the series in order. Null for a visual without a Legend.
 */
export function legendGroups(
  visual: Pick<Visual, 'visualType' | 'columnField'> & { groups: VisualGroup[] | null },
): { groups: VisualGroup[]; series: LegendSeries[] } | null {
  if (legendOf(visual) === null) {
    return null;
  }
  const pairs = visual.groups ?? [];
  const series: LegendSeries[] = [];
  const rows = new Map<
    string | null,
    { group: VisualGroup; cells: Map<string | null, VisualGroup> }
  >();
  for (const pair of pairs) {
    const seriesKey = pair.columnKey ?? null;
    if (!series.some((one) => one.key === seriesKey)) {
      series.push({ key: seriesKey, label: pair.columnLabel ?? null });
    }
    const row = rows.get(pair.key);
    if (row === undefined) {
      rows.set(pair.key, { group: pair, cells: new Map([[seriesKey, pair]]) });
    } else {
      row.cells.set(seriesKey, pair);
    }
  }
  const groups = [...rows.values()].map(({ group, cells }) => {
    const all = [...cells.values()];
    const sum = (count: (cell: VisualGroup) => number) =>
      all.reduce((total, cell) => total + count(cell), 0);
    return {
      key: group.key,
      label: group.label,
      projects: sum((cell) => cell.projects),
      ...(all.some((cell) => typeof cell.records === 'number')
        ? { records: sum((cell) => cell.records ?? 0) }
        : {}),
      measured: sum((cell) => cell.measured),
      valueEntered: sum((cell) => cell.valueEntered),
      values: series.map((one) => cells.get(one.key)?.values[0] ?? null),
      onPlan: null,
    };
  });
  return { groups, series };
}
