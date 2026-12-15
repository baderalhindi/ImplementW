import { formatPoints } from '@/features/projects/presentation.ts';
import { sarCompact, sarExactLabel } from '@/shared/format/money.ts';
import { type RiskMatrix } from '@/features/risks/riskRules.ts';
import { type Language, translate, type TranslationKey } from '@/shared/i18n/i18n.ts';
import { type SortDirection } from '@/shared/ui/SortHeader.tsx';

import {
  type FieldAggregation,
  type FieldDescriptor,
  FOLLOW_UP_MEASURES,
  type GroupBy,
  type Measure,
  ON_PLAN_MEASURES,
  type RecordSource,
  type TableAggregation,
  type TableCell,
  type TableColumn,
  type TableColumnKind,
  type TableRow,
  type Visual,
} from './designApi.ts';
import { type FigureUnit, type FormatChoice, isAutomatic, writtenFigure } from './figureFormat.ts';
import {
  codeText,
  fieldName,
  fieldParts,
  filterFits,
  formatDayNumber,
  NO_FIELD_DATA,
} from './fields.ts';
import {
  isRecordCount,
  isRecordsSource,
  recordCountText,
  recordTableColumns,
} from './recordFields.ts';
import { isRiskField, RISK_PROJECT_DIMENSIONS, riskMissingText } from './riskFields.ts';

// A Power BI-style table (20 Nov 2026, docs/architecture/dashboard-designer-power-table.md): columns, each a project attribute, a data field or a
// portfolio figure; the columns left as "Don't summarize" group the rows, the others are calculated within each row. The API calculates every
// cell; this module holds which calculations a column takes, the columns' words, a section made editable, and the viewer's own sorting.

type Translate = (key: TranslationKey, params?: Record<string, string | number>) => string;

/** The most columns a table takes (contract rule). */
export const MAX_COLUMNS = 12;

/** A project attribute a column shows: a grouping's, or the project's own title or formal ID (one row per project). */
export type TableDimension = Exclude<GroupBy, 'NONE'> | 'TITLE' | 'FORMAL_PROJECT_ID';

/** A portfolio figure a column shows: a visual's measures, and the breakdown tables' measured count, on-plan status and share. */
export type TableMeasure = Measure | 'MEASURED' | 'ON_PLAN' | 'PROJECT_SHARE';

/** The Project details the field list offers, in its order. */
export const TABLE_DIMENSIONS: readonly TableDimension[] = [
  'TITLE',
  'FORMAL_PROJECT_ID',
  'PORTFOLIO',
  'INITIATIVE',
  'SECTOR',
  'DEPARTMENT',
  'ENTITY',
  'STATUS',
  'STAGE',
  'ON_PLAN',
  'REGION',
  'CITY',
  'PRIORITY',
];

/** The Portfolio figures the field list offers, in the breakdown tables' order. */
export const TABLE_MEASURES: readonly TableMeasure[] = [
  'PROJECTS',
  'IN_PROGRESS',
  'VALUE_SAR',
  'MEASURED',
  'AVERAGE_PLANNED',
  'AVERAGE_ACTUAL',
  'GAP_POINTS',
  'ON_PLAN',
  ...ON_PLAN_MEASURES,
  'NEEDING_FOLLOW_UP',
  ...FOLLOW_UP_MEASURES,
  'OVERDUE_ACTIONS',
  'PROJECT_SHARE',
];

/** The columns a new table from the gallery starts with: the sector, then its projects. */
export const NEW_TABLE_COLUMNS: readonly TableColumn[] = [
  { kind: 'DIMENSION', key: 'SECTOR', aggregation: 'NONE' },
  { kind: 'MEASURE', key: 'PROJECTS', aggregation: null },
];

/** The Project details a table on `source` offers: a record's project attributes (its project's title is the source's Project field). */
export function tableDimensionsFor(source: RecordSource): readonly TableDimension[] {
  return isRecordsSource(source) ? RISK_PROJECT_DIMENSIONS : TABLE_DIMENSIONS;
}

/** The Portfolio figures a table on `source` offers: none on a record source, whose figures are its fields' calculations. */
export function tableMeasuresFor(source: RecordSource): readonly TableMeasure[] {
  return isRecordsSource(source) ? [] : TABLE_MEASURES;
}

/** The columns a table on `source` starts with. */
export function firstColumnsFor(source: RecordSource): readonly TableColumn[] {
  return isRecordsSource(source) ? recordTableColumns(source) : NEW_TABLE_COLUMNS;
}

const DIMENSION_AGGREGATIONS: readonly TableAggregation[] = ['NONE', 'COUNT', 'COUNT_DISTINCT'];

/** The groupings by a project attribute (`GroupBy`), which a chart takes too. */
const GROUPINGS: readonly string[] = [
  'PORTFOLIO',
  'INITIATIVE',
  'SECTOR',
  'DEPARTMENT',
  'ENTITY',
  'STATUS',
  'STAGE',
  'ON_PLAN',
  'REGION',
  'CITY',
  'PRIORITY',
];

const VISUAL_MEASURES: readonly string[] = [
  'PROJECTS',
  'IN_PROGRESS',
  'VALUE_SAR',
  'AVERAGE_PLANNED',
  'AVERAGE_ACTUAL',
  'GAP_POINTS',
  'NEEDING_FOLLOW_UP',
  'OVERDUE_ACTIONS',
  ...ON_PLAN_MEASURES,
  ...FOLLOW_UP_MEASURES,
];

const FIELD_AGGREGATIONS: readonly string[] = [
  'COUNT',
  'SUM',
  'AVERAGE',
  'MIN',
  'MAX',
  'COUNT_DISTINCT',
  'MEDIAN',
  'COUNT_TRUE',
  'SHARE_TRUE',
];

/**
 * The calculations a column takes, in the select's order: a dimension's Don't summarize, Count and Count distinct; a field's Don't summarize, then
 * its type's own (Count distinct among them); a figure none (`[null]`). A field not in the catalogue keeps the calculation it has.
 */
export function columnAggregations(
  column: TableColumn,
  fields: readonly FieldDescriptor[],
): (TableAggregation | null)[] {
  switch (column.kind) {
    case 'MEASURE':
      return [null];
    case 'DIMENSION':
      return [...DIMENSION_AGGREGATIONS];
    case 'FIELD': {
      const field = fields.find((candidate) => candidate.key === column.key);
      if (field === undefined) {
        return [column.aggregation];
      }
      return ['NONE', ...field.aggregations];
    }
  }
}

/** Whether a column groups the rows ("Don't summarize"). */
export function groupsRows(column: TableColumn): boolean {
  return column.aggregation === 'NONE';
}

/**
 * The projects listed one per row (14 Dec 2026): the Projects figure "not summarized", as Power BI lists a name column. Its title column counts the
 * projects again when it is set back to Count.
 */
export const PROJECT_ROWS: TableColumn = { kind: 'DIMENSION', key: 'TITLE', aggregation: 'NONE' };

/** Whether a column is the Projects figure, whose ⌄ offers Count or the projects one per row. */
export function isProjectsCount(column: TableColumn): boolean {
  return column.kind === 'MEASURE' && column.key === 'PROJECTS';
}

export function sameColumn(a: TableColumn, b: TableColumn): boolean {
  return a.kind === b.kind && a.key === b.key && a.aggregation === b.aggregation;
}

/** A text from the resources as plain text: translate() isolates each parameter for display, a heading and a title are plain. */
function plain(language: Language, key: string, params?: Record<string, string>): string {
  return translate(language, key, params).replace(/[⁨⁩]/g, '');
}

/** What a column shows, without its calculation: "Sector", "Registration budget", "Projects". */
export function columnName(column: Pick<TableColumn, 'kind' | 'key'>, language: Language): string {
  switch (column.kind) {
    case 'DIMENSION':
      return plain(language, `dashboards.designer.groupBy.${column.key}`);
    case 'FIELD':
      return fieldName(column.key, language);
    case 'MEASURE':
      return plain(language, `dashboards.designer.measure.${column.key}`);
  }
}

/** A column's heading, Power BI's way: its name when it groups the rows or is a figure, else "Count of Sector", "Sum of Registration budget". */
export function columnHeading(column: TableColumn, language: Language): string {
  if (
    column.kind === 'FIELD' &&
    isRecordCount({ field: column.key, aggregation: column.aggregation })
  ) {
    return recordCountText(column.key, language);
  }
  const name = columnName(column, language);
  return column.aggregation === null || column.aggregation === 'NONE'
    ? name
    : plain(language, `dashboards.designer.aggregationOf.${column.aggregation}`, { field: name });
}

/** Whether a column has a figure to rank rows by (12 Dec 2026, topRows.ts): it is calculated, and not the on-plan indicator, which has none. */
export function ranks(column: TableColumn): boolean {
  return column.aggregation !== 'NONE' && !(column.kind === 'MEASURE' && column.key === 'ON_PLAN');
}

/** A key for a column, which no other column of the table shares (no two columns are equal). */
export function columnId(column: TableColumn): string {
  return `${column.kind}:${column.key}:${column.aggregation ?? ''}`;
}

/**
 * The column a pick from the field list adds: Don't summarize (a figure: none), or the first calculation no column of the same key has yet;
 * null when every calculation is taken, or the table is full.
 */
export function addedColumn(
  columns: readonly TableColumn[],
  kind: TableColumnKind,
  key: string,
  fields: readonly FieldDescriptor[],
): TableColumn | null {
  if (columns.length >= MAX_COLUMNS) {
    return null;
  }
  const free = columnAggregations({ kind, key, aggregation: null }, fields).find(
    (aggregation) => !columns.some((column) => sameColumn(column, { kind, key, aggregation })),
  );
  return free === undefined ? null : { kind, key, aggregation: free };
}

/** The columns with one moved from `from` to `to`. */
export function movedColumn(
  columns: readonly TableColumn[],
  from: number,
  to: number,
): TableColumn[] {
  const moved = columns[from];
  if (moved === undefined || to < 0 || to >= columns.length || to === from) {
    return [...columns];
  }
  const rest = columns.filter((_, at) => at !== from);
  return [...rest.slice(0, to), moved, ...rest.slice(to)];
}

/** The calculations column `at` may change to: its own, and those no other column of its key has. */
export function freeAggregations(
  columns: readonly TableColumn[],
  at: number,
  fields: readonly FieldDescriptor[],
): (TableAggregation | null)[] {
  const column = columns[at];
  if (column === undefined) {
    return [];
  }
  return columnAggregations(column, fields).filter(
    (aggregation) =>
      aggregation === column.aggregation ||
      !columns.some(
        (other, index) => index !== at && sameColumn(other, { ...column, aggregation }),
      ),
  );
}

/** Whether a visual is a table drawn from columns. */
export function hasColumns(visual: Pick<Visual, 'visualType' | 'columns'>): boolean {
  return visual.visualType === 'TABLE' && (visual.columns?.length ?? 0) > 0;
}

/**
 * A visual's figures and grouping as table columns: the grouping (a project attribute, or a project field), then its figures or field values;
 * the values over time, which a column table does not take, are left out. A table with columns has them already.
 */
export function columnsOf(visual: Visual, fields: readonly FieldDescriptor[]): TableColumn[] {
  if (visual.columns !== undefined && visual.columns !== null && visual.columns.length > 0) {
    return visual.columns;
  }
  const projectGrain = (key: string) =>
    fields.find((field) => field.key === key)?.grain !== 'SNAPSHOT';
  const groupField = visual.groupField ?? null;
  const grouping: TableColumn[] =
    groupField !== null
      ? projectGrain(groupField)
        ? [{ kind: 'FIELD', key: groupField, aggregation: 'NONE' }]
        : []
      : visual.groupBy === 'NONE'
        ? []
        : [{ kind: 'DIMENSION', key: visual.groupBy, aggregation: 'NONE' }];
  const values = visual.values ?? [];
  const figures: TableColumn[] =
    values.length > 0
      ? values
          .filter((value) => projectGrain(value.field))
          .map((value) => ({ kind: 'FIELD', key: value.field, aggregation: value.aggregation }))
      : visual.measures.map((measure) => ({ kind: 'MEASURE', key: measure, aggregation: null }));
  const columns = [...grouping, ...figures].slice(0, MAX_COLUMNS);
  return figures.length === 0 ? [...firstColumnsFor(visual.source ?? 'PROJECTS')] : columns;
}

/** A visual as a column table: its columns, totals shown unless turned off, no measures, values or grouping, and the filters that still fit. */
export function asColumnTable(
  visual: Visual,
  columns: TableColumn[],
  fields: readonly FieldDescriptor[],
): Visual {
  const filters = (visual.filters ?? []).filter((filter) => filterFits(filter, 'PROJECT', fields));
  return {
    ...visual,
    ...NO_FIELD_DATA,
    visualType: 'TABLE',
    measures: [],
    groupBy: 'NONE',
    columns,
    showTotals: visual.showTotals ?? true,
    filters: filters.length === 0 ? null : filters,
  };
}

/**
 * A column table's columns as a visual's measures and grouping, for a change to another type: the first grouping column that a chart takes as
 * its grouping, and the figures, or the field values, whichever comes first. Any other visual as it is.
 */
export function withoutColumns(visual: Visual): Visual {
  if (visual.columns === undefined || visual.columns === null) {
    return visual;
  }
  // Its row limit stays with the visual: a chart takes one too, and the rank follows its figure (topRows.ts).
  const { columns, showTotals: _showTotals, ...rest } = visual;
  const grouping = columns.find(
    (column) =>
      column.aggregation === 'NONE' && (column.kind === 'FIELD' || GROUPINGS.includes(column.key)),
  );
  const measures = columns
    .filter((column) => column.kind === 'MEASURE' && VISUAL_MEASURES.includes(column.key))
    .map((column) => column.key as Measure);
  const values = columns
    .filter(
      (column) =>
        column.kind === 'FIELD' &&
        column.aggregation !== null &&
        FIELD_AGGREGATIONS.includes(column.aggregation),
    )
    .map((column) => ({ field: column.key, aggregation: column.aggregation as FieldAggregation }));
  const firstFigure = columns.find(
    (column) =>
      (column.kind === 'MEASURE' && VISUAL_MEASURES.includes(column.key)) ||
      (column.kind === 'FIELD' &&
        column.aggregation !== null &&
        FIELD_AGGREGATIONS.includes(column.aggregation)),
  );
  const onFields = values.length > 0 && (measures.length === 0 || firstFigure?.kind === 'FIELD');
  return {
    ...rest,
    columns: null,
    showTotals: null,
    measures: onFields ? [] : measures.length > 0 ? measures : ['PROJECTS'],
    values: onFields ? values : null,
    groupBy: grouping?.kind === 'DIMENSION' ? (grouping.key as GroupBy) : 'NONE',
    groupField: onFields && grouping?.kind === 'FIELD' ? grouping.key : null,
  };
}

/** The column types whose cells are figures: sorted by their value, and written left to right. */
const FIGURE_TYPES: ReadonlySet<string> = new Set([
  'COUNT',
  'PERCENT',
  'DAYS',
  'SAR',
  'DATE',
  'POINTS',
]);

export function isFigureType(type: string | undefined): boolean {
  return type !== undefined && FIGURE_TYPES.has(type);
}

/** Names of master data items, departments and entities, for a cell the API gave no words. */
export interface CellNames {
  itemLabel: (id: string) => string | null;
  departmentName: (id: string) => string | null;
  entityName: (id: string) => string | null;
  /** The risk matrix in force, which names a risk's rating and levels; null or absent where it is not read. */
  riskMatrix?: RiskMatrix | null;
}

/** The words a cell with no figure reads: its group's, as the dashboard's tables name it, or a yes/no, a code, a status. */
function groupWords(
  column: TableColumn,
  cell: TableCell,
  names: CellNames,
  t: Translate,
  language: Language,
): string {
  const key = cell.key;
  const label = cell.label?.[language];
  if (key === null) {
    if (label !== undefined) {
      return label;
    }
    switch (column.kind === 'DIMENSION' ? column.key : null) {
      case 'PORTFOLIO':
      case 'INITIATIVE':
      case 'SECTOR':
        return t('dashboards.insights.unclassified');
      case 'STAGE':
        return t('dashboards.insights.noCurrentStage');
      case 'ON_PLAN':
        return t('dashboards.insights.notMeasured');
      default:
        return (
          (column.kind === 'FIELD' && isRiskField(column.key)
            ? riskMissingText(fieldParts(column.key).fieldCode, t)
            : null) ?? t('dashboards.designer.notSet')
        );
    }
  }
  if (key === 'TRUE' || key === 'FALSE') {
    return t(key === 'TRUE' ? 'dashboards.designer.yes' : 'dashboards.designer.no');
  }
  if (column.kind === 'FIELD') {
    return label ?? codeText(column.key, key, language, t, names.riskMatrix ?? null);
  }
  switch (column.key) {
    case 'STATUS':
      return t(`projects.status.${key}` as TranslationKey);
    case 'ON_PLAN':
      return t(`projects.onPlan.${key}` as TranslationKey);
    case 'DEPARTMENT':
      return label ?? names.departmentName(key) ?? key;
    case 'ENTITY':
      return label ?? names.entityName(key) ?? key;
    default:
      return label ?? names.itemLabel(key) ?? key;
  }
}

/** What a column's figures count (figureFormat.ts), by its type; null for a date and for any cell that is not a number, which take no format. */
export function columnFigureUnit(type: string | undefined): FigureUnit | null {
  switch (type) {
    case 'SAR':
    case 'PERCENT':
    case 'POINTS':
    case 'DAYS':
      return type;
    case 'COUNT':
      return 'NUMBER';
    default:
      return null;
  }
}

/**
 * A cell in words, as the dashboard's tables write it: an amount compact ("5.7 مليار ريال"), a percentage, ±points, days, a date, a count, or
 * its group's words; "not available" for a missing or withheld figure. An On plan cell's badge is drawn from its key (ColumnTable). With the
 * column's `format` (13 Dec 2026, figureFormat.ts) a number is written as it says.
 */
export function cellText(
  column: TableColumn,
  type: string | undefined,
  cell: TableCell,
  names: CellNames,
  t: Translate,
  language: Language,
  format: FormatChoice | null = null,
): string {
  if (type === 'ON_PLAN') {
    // A row's on-plan status, of the attribute or the figure alike: "Not measured" when it has none.
    return cell.key === null
      ? t('dashboards.insights.notMeasured')
      : t(`projects.onPlan.${cell.key}` as TranslationKey);
  }
  if (!isFigureType(type)) {
    return cell.value !== null && type === 'BOOLEAN'
      ? t(cell.value > 0 ? 'dashboards.designer.yes' : 'dashboards.designer.no')
      : groupWords(column, cell, names, t, language);
  }
  const value = cell.value;
  if (value === null) {
    return t('dashboards.insights.notAvailable');
  }
  const unit = columnFigureUnit(type);
  if (unit !== null && format !== null && !isAutomatic(format)) {
    return writtenFigure(value, unit, format, t);
  }
  switch (type) {
    case 'SAR':
      return sarCompact(String(value), t);
    case 'PERCENT':
      return `${formatPoints(value)}%`;
    case 'POINTS':
      return t('projects.followUp.gapValue', { points: formatPoints(value, true) });
    case 'DAYS':
      return t('dashboards.units.days', { value: formatPoints(value) });
    case 'DATE':
      return formatDayNumber(value, language);
    default:
      return String(value);
  }
}

/** An amount's full figure, for the hover over its compact form; undefined for any other cell. */
export function cellExact(
  type: string | undefined,
  cell: TableCell,
  t: Translate,
): string | undefined {
  return type === 'SAR' && cell.value !== null ? sarExactLabel(String(cell.value), t) : undefined;
}

/** The table's order the viewer chose by a header: a column and its direction; null for the API's own order. */
export interface TableSort {
  column: number;
  direction: SortDirection;
}

/**
 * The rows in the viewer's order (never saved): a figure column by its value, any other by its words in the interface's language; the cells
 * with nothing to sort by go last either way, and rows that tie keep the API's order.
 */
export function sortedRows(
  rows: readonly TableRow[],
  sort: TableSort | null,
  columnTypes: readonly string[],
  textOf: (cell: TableCell, column: number) => string,
  language: Language,
): TableRow[] {
  if (sort === null) {
    return [...rows];
  }
  const { column, direction } = sort;
  const figure = isFigureType(columnTypes[column]);
  const sign = direction === 'ascending' ? 1 : -1;
  const collator = new Intl.Collator(language);
  const missing = (cell: TableCell | undefined) =>
    cell === undefined || (figure ? cell.value === null : cell.key === null && cell.label === null);
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const left = a.row.cells[column];
      const right = b.row.cells[column];
      if (missing(left) || missing(right) || left === undefined || right === undefined) {
        return Number(missing(left)) - Number(missing(right)) || a.index - b.index;
      }
      const order = figure
        ? (left.value ?? 0) - (right.value ?? 0)
        : collator.compare(textOf(left, column), textOf(right, column));
      return sign * order || a.index - b.index;
    })
    .map(({ row }) => row);
}
