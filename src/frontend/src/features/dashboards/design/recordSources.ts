import {
  type FieldDescriptor,
  type GroupBy,
  type RecordSource,
  type Visual,
  type VisualType,
} from './designApi.ts';
import { NO_FIELD_DATA } from './fields.ts';
import { asHeatmap } from './heatmap.ts';
import { isRecordsSource, recordFigures, recordTableColumns, takesGauge } from './recordFields.ts';
import { RISK_PROJECT_DIMENSIONS } from './riskFields.ts';
import { NEW_TABLE_COLUMNS } from './tableColumns.ts';
import { asLine, firstGrouping, groupBysFor, newVisual, VISUAL_TYPES } from './visuals.ts';

// What a visual counts (20 Nov 2026, docs/architecture/dashboard-designer-record-sources.md): projects, one row each (the default), risks,
// update requests issued to external entities, or projects to follow up (12 Dec 2026, dashboard-designer-update-requests.md). A visual on a
// record source draws its fields only — no Portfolio figures — grouped by its field or a project attribute through the record's project.
// The API checks the same rules (PortfolioDesignService).

/** The record sources, in the Source select's order. */
export const RECORD_SOURCES: readonly RecordSource[] = [
  'PROJECTS',
  'RISKS',
  'UPDATE_REQUESTS',
  'FOLLOW_UP',
];

/** The types that may count another source than projects: a map, a text box, a section and a container count projects only. */
export const SOURCE_TYPES: readonly VisualType[] = [
  'CARD',
  'GAUGE',
  'BAR',
  'COLUMN',
  'PIE',
  'DONUT',
  'LINE',
  'TABLE',
  'HEATMAP',
];

/** Whether a visual of `type` offers the Source select. */
export function takesSource(type: VisualType): boolean {
  return SOURCE_TYPES.includes(type);
}

/** Whether any visual, a container's included, counts the records of a record source. */
export function countsRecords(visuals: readonly Pick<Visual, 'source' | 'children'>[]): boolean {
  return visuals.some(
    (visual) => isRecordsSource(visual.source) || countsRecords(visual.children ?? []),
  );
}

/** The records a visual counts: projects unless it says otherwise. */
export function sourceOf(visual: Pick<Visual, 'source'>): RecordSource {
  return visual.source ?? 'PROJECTS';
}

/** The types a visual on `source` may change to: a gauge only on a source with a yes/no field to take the share of. */
export function typesFor(source: RecordSource): readonly VisualType[] {
  return isRecordsSource(source)
    ? VISUAL_TYPES.filter((type) => takesSource(type) && (type !== 'GAUGE' || takesGauge(source)))
    : VISUAL_TYPES;
}

/** The sources a visual of `type` may count, in the Source select's order. */
export function sourcesFor(type: VisualType): readonly RecordSource[] {
  return RECORD_SOURCES.filter((source) => typesFor(source).includes(type));
}

/** The project attributes a visual of `type` on `source` may be grouped by: a record's through its project, which has no stage or on-plan indicator. */
export function groupBysOf(type: VisualType, source: RecordSource): readonly GroupBy[] {
  const groupings = groupBysFor(type);
  return source === 'PROJECTS'
    ? groupings
    : groupings.filter(
        (groupBy) =>
          groupBy === 'NONE' || (RISK_PROJECT_DIMENSIONS as readonly GroupBy[]).includes(groupBy),
      );
}

/**
 * The visual counting `source`, its figures replaced by that source's first ones: on Risks the number of risks (a chart grouped by rating, a
 * line by the month identified, a table listing the risks); on Projects what a new visual of its type starts with (`projectFields`, the
 * projects' catalogue, gives a line its first value). Its place, size, titles and axes are kept; its filters, which tested the other source,
 * are not. The visual unchanged when it already counts `source`, or its type takes no other.
 */
export function withSource(
  visual: Visual,
  source: RecordSource,
  projectFields: readonly FieldDescriptor[] = [],
): Visual {
  if (sourceOf(visual) === source || !sourcesFor(visual.visualType).includes(source)) {
    return visual;
  }
  const type = visual.visualType;
  const cleared: Visual = {
    ...visual,
    ...NO_FIELD_DATA,
    source: source === 'PROJECTS' ? null : source,
    // A heatmap's columns or a chart's Legend name the other source's field.
    columnField: null,
    columns: null,
    showTotals: null,
  };
  if (type === 'TABLE') {
    return {
      ...cleared,
      measures: [],
      groupBy: 'NONE',
      columns: isRecordsSource(source) ? recordTableColumns(source) : [...NEW_TABLE_COLUMNS],
      showTotals: true,
    };
  }
  if (type === 'HEATMAP') {
    // A heatmap starts again on the new source's first two axis fields, the risk matrix on Risks (heatmap.ts).
    return isRecordsSource(source)
      ? { ...cleared, ...recordFigures(source, type) }
      : (asHeatmap({ ...cleared, measures: [], groupBy: 'NONE' }, projectFields) ?? cleared);
  }
  if (isRecordsSource(source)) {
    return { ...cleared, ...recordFigures(source, type) };
  }
  if (type === 'LINE') {
    return asLine({ ...cleared, measures: [], groupBy: 'NONE' }, projectFields) ?? cleared;
  }
  // A new visual's first figures for the type: the gallery's.
  const fresh = newVisual(type, [], projectFields);
  return {
    ...cleared,
    measures: fresh?.measures ?? ['PROJECTS'],
    groupBy: fresh?.groupBy ?? firstGrouping(type),
  };
}
