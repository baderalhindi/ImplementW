import { type Language, translate, type TranslationKey } from '@/shared/i18n/i18n.ts';

import {
  type FieldValue,
  type RecordSource,
  type TableColumn,
  type Visual,
  type VisualType,
} from './designApi.ts';

// The record sources other than projects (20 Nov 2026 risks; 12 Dec 2026 update requests and projects to follow up,
// docs/architecture/dashboard-designer-update-requests.md): each source's fields are `<PROJECTION>.<CODE>`, one row per record, with one field
// counting the records. What a visual starts with on each, and the words its counts read in. The API calculates every figure.

/** A record source other than projects. */
export type RecordsSource = Exclude<RecordSource, 'PROJECTS'>;

interface RecordShape {
  /** The projection code every field of the source carries. */
  projection: string;
  /** The field one per record: its COUNT is the number of records. */
  countField: string;
  /** What a chart starts grouped by. */
  groupField: string;
  /** What a line starts grouped by (by month). */
  lineGroupField: string;
  /** A heatmap's first rows and columns. */
  heatmap: readonly [string, string];
  /** The record's project, whose cell's key is the project's id. */
  projectField: string;
  /** The columns a table starts with. */
  tableColumns: readonly string[];
  /** The yes/no field whose yes share a gauge starts with; null where the source has none, and offers no gauge. */
  gaugeField: string | null;
}

const SHAPES: Readonly<Record<RecordsSource, RecordShape>> = {
  RISKS: {
    projection: 'RISK',
    countField: 'RISK.RISK',
    groupField: 'RISK.RATING',
    lineGroupField: 'RISK.IDENTIFIED_DATE',
    heatmap: ['RISK.PROBABILITY', 'RISK.IMPACT'],
    projectField: 'RISK.PROJECT',
    tableColumns: [
      'RISK.TITLE',
      'RISK.PROJECT',
      'RISK.RATING',
      'RISK.STATUS',
      'RISK.OWNER',
      'RISK.NEXT_REVIEW_DATE',
    ],
    gaugeField: 'RISK.REVIEW_OVERDUE',
  },
  UPDATE_REQUESTS: {
    projection: 'UPDATE_REQUEST',
    countField: 'UPDATE_REQUEST.REQUEST',
    groupField: 'UPDATE_REQUEST.ENTITY',
    lineGroupField: 'UPDATE_REQUEST.ISSUED_DATE',
    heatmap: ['UPDATE_REQUEST.ENTITY', 'UPDATE_REQUEST.STATUS'],
    projectField: 'UPDATE_REQUEST.PROJECT',
    tableColumns: ['UPDATE_REQUEST.ENTITY'],
    gaugeField: 'UPDATE_REQUEST.ACCEPTED',
  },
  FOLLOW_UP: {
    projection: 'FOLLOW_UP',
    countField: 'FOLLOW_UP.FOLLOW_UP',
    groupField: 'FOLLOW_UP.REASON',
    lineGroupField: 'FOLLOW_UP.NEXT_ACTION_DUE_DATE',
    heatmap: ['FOLLOW_UP.REASON', 'FOLLOW_UP.PORTFOLIO'],
    projectField: 'FOLLOW_UP.PROJECT',
    tableColumns: [
      'FOLLOW_UP.REASON',
      'FOLLOW_UP.NEXT_ACTION_DUE_DATE',
      'FOLLOW_UP.PROJECT',
      'FOLLOW_UP.CURRENT_OBSTACLE',
      'FOLLOW_UP.NEXT_ACTION',
    ],
    gaugeField: null,
  },
};

/** Whether a source is another than projects: a visual on it counts its records. */
export function isRecordsSource(source: RecordSource | null | undefined): source is RecordsSource {
  return source !== null && source !== undefined && source !== 'PROJECTS';
}

/** The source whose field `key` is (`RISK.RATING` is the risks'), or null for a projects field. */
export function recordsSourceOf(key: string): RecordsSource | null {
  // <PROJECTION>.<CODE> exactly: a projects field (RISK.RISK_EXPOSURE.OPEN_RISKS) has three parts and is none.
  const parts = key.split('.');
  if (parts.length !== 2) {
    return null;
  }
  const found = (Object.keys(SHAPES) as RecordsSource[]).find(
    (source) => SHAPES[source].projection === parts[0],
  );
  return found ?? null;
}

/** The number of a source's records, a visual's first value on it. */
export function recordCount(source: RecordsSource): FieldValue {
  return { field: SHAPES[source].countField, aggregation: 'COUNT' };
}

/** Whether a value is the number of a source's records, which reads "Number of requests" rather than "Count of …". */
export function isRecordCount(
  value: Pick<FieldValue, 'field'> & { aggregation: string | null },
): boolean {
  const source = recordsSourceOf(value.field);
  return (
    source !== null && value.field === SHAPES[source].countField && value.aggregation === 'COUNT'
  );
}

/** "Number of risks", "Number of requests": a source's count as a title, a series and a column heading read it. */
export function recordCountText(field: string, language: Language): string {
  return translate(
    language,
    `dashboards.designer.recordCount.${recordsSourceOf(field) ?? 'RISKS'}`,
  );
}

/** A source's record's project field. */
export function recordProjectField(source: RecordsSource): string {
  return SHAPES[source].projectField;
}

/** The columns a table on a source starts with, one row per record or group. */
export function recordTableColumns(source: RecordsSource): TableColumn[] {
  const shape = SHAPES[source];
  const listed: TableColumn[] = shape.tableColumns.map((key) => ({
    kind: 'FIELD',
    key,
    aggregation: 'NONE',
  }));
  // A table grouping records (requests by entity) counts them; one listing them one per row needs no count.
  return source === 'UPDATE_REQUESTS'
    ? [...listed, { kind: 'FIELD', key: shape.countField, aggregation: 'COUNT' }]
    : listed;
}

/** Whether a source offers a gauge: one with a yes/no field whose yes share it draws. */
export function takesGauge(source: RecordsSource): boolean {
  return SHAPES[source].gaugeField !== null;
}

/**
 * The figures a visual of `type` draws on a source before anyone chooses others: the number of records, a chart grouped by the source's first
 * grouping, a line by the month of its first date, a heatmap by its two first axes, a card by nothing, a gauge the yes share of its yes/no
 * field. A table's are its columns.
 */
export function recordFigures(
  source: RecordsSource,
  type: VisualType,
): Pick<
  Visual,
  'measures' | 'values' | 'groupBy' | 'groupField' | 'groupDateUnit' | 'columnField'
> {
  const shape = SHAPES[source];
  const grouped = type === 'BAR' || type === 'COLUMN' || type === 'PIE' || type === 'DONUT';
  return {
    measures: [],
    values:
      type === 'GAUGE' && shape.gaugeField !== null
        ? [{ field: shape.gaugeField, aggregation: 'SHARE_TRUE' }]
        : [recordCount(source)],
    groupBy: 'NONE',
    groupField:
      type === 'HEATMAP'
        ? shape.heatmap[0]
        : type === 'LINE'
          ? shape.lineGroupField
          : grouped
            ? shape.groupField
            : null,
    columnField: type === 'HEATMAP' ? shape.heatmap[1] : null,
    groupDateUnit: type === 'LINE' ? 'MONTH' : null,
  };
}

/** A key of a source's words: its group hint ("{count} requests") or a field's coverage ("{count} of {total} requests have a value"). */
export function recordWords(
  kind: 'recordGroupHint' | 'recordFieldCoverage',
  source: RecordsSource,
): TranslationKey {
  return `dashboards.designer.${kind}.${source}` as TranslationKey;
}
