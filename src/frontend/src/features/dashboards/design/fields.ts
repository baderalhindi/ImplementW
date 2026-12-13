import { formatPoints, PROJECT_STATUSES } from '@/features/projects/presentation.ts';
import { type RiskMatrix } from '@/features/risks/riskRules.ts';
import { type ProjectLookups } from '@/features/projects/useProjectLookups.ts';
import { type OnPlanStatus } from '@/features/projects/api/types.ts';
import { sarCompact } from '@/shared/format/money.ts';
import { DATE_LOCALES, type Language, translate, type TranslationKey } from '@/shared/i18n/i18n.ts';
import { type SelectOption } from '@/shared/ui/FormFields.tsx';

import { labelOfValue } from '../presentation.ts';
import { sentAxes } from './axes.ts';
import {
  type FigureUnit,
  type FormatChoice,
  isAutomatic,
  sentFormats,
  writtenFigure,
} from './figureFormat.ts';
import { sentHiddenColumns } from './sectionColumns.ts';
import {
  type DateUnit,
  type FieldAggregation,
  type FieldDescriptor,
  type FieldFilter,
  type FieldGrain,
  type FieldType,
  type FieldValue,
  type GroupBy,
  type RecordSource,
  type Visual,
  type VisualResult,
  type VisualType,
} from './designApi.ts';
import { mapOptionsOf } from './mapVisual.ts';
import { isRecordCount, isRecordsSource, recordCountText } from './recordFields.ts';
import { RISK_PROJECT_DIMENSIONS, RISK_PROJECTION, riskCodeText } from './riskFields.ts';
import { sentText } from './textBox.ts';
import { takesLegend } from './legend.ts';
import { keptLegendPosition } from './legendPosition.ts';

// The governed fields a designed visual draws (TASK-112, data fields contract): their names, the calculations each visual type takes, how a
// calculated value reads and what a visual's filters may test. The API checks the same rules (PortfolioDesignService); nothing here
// calculates a figure.

type Translate = (key: TranslationKey, params?: Record<string, string | number>) => string;

/** The projection a field key belongs to and the field's own code: `PROGRESS.PROJECT_HEALTH_STATUS.OVERALL_HEALTH`. */
export function fieldParts(key: string): { projectionCode: string; fieldCode: string } {
  const at = key.lastIndexOf('.');
  return { projectionCode: key.slice(0, at), fieldCode: key.slice(at + 1) };
}

/** A translation, or `fallback` where the resources have none (a field added to the register before its words). */
function wordOr(language: Language, key: string, fallback: string): string {
  const word = translate(language, key);
  return word === key ? fallback : word;
}

/** A projection's name as the Data panel heads its fields. */
export function sourceName(projectionCode: string, language: Language): string {
  return wordOr(
    language,
    `dashboards.designer.fieldSource.${projectionCode.replace('.', '_')}`,
    projectionCode,
  );
}

/** A field's name; its code where no name is registered yet. */
export function fieldName(key: string, language: Language): string {
  const { projectionCode, fieldCode } = fieldParts(key);
  return wordOr(
    language,
    `dashboards.designer.field.${projectionCode.replace('.', '_')}.${fieldCode}`,
    fieldCode,
  );
}

/** "Sum of Actual expenditure to date": a value's words, as a title, a series and a column heading read it. */
export function fieldValueText(value: FieldValue, language: Language): string {
  if (isRecordCount(value)) {
    return recordCountText(value.field, language);
  }
  // translate() isolates each parameter for display; a stored title is plain text.
  return translate(language, `dashboards.designer.aggregationOf.${value.aggregation}`, {
    field: fieldName(value.field, language),
  }).replace(/[⁨⁩]/g, '');
}

/**
 * The type of a visual's value at `index`: the type the API returned with the figures (`valueTypes`, which the dashboard's readers get without
 * the designer's catalogue), else the catalogue's, else a count.
 */
export function valueTypeOf(
  visual: VisualResult,
  index: number,
  fields: readonly FieldDescriptor[],
): FieldType {
  const key = visual.values?.[index]?.field;
  return visual.valueTypes?.[index] ?? fields.find((field) => field.key === key)?.type ?? 'COUNT';
}

/** Whether a value reads as a percentage (and a gauge, column or line chart scales it to 100): a percentage's or a yes/no share. */
export function isPercentValue(aggregation: FieldAggregation, type: FieldType): boolean {
  return aggregation === 'SHARE_TRUE' || (!isCounted(aggregation) && type === 'PERCENT');
}

export function isDateType(type: FieldType): boolean {
  return type === 'DATE' || type === 'DATE_TIME';
}

const DAY_MS = 86_400_000;

/** A date's earliest or latest, which the API gives as the day number since 1970-01-01, as the app writes a date (Gregorian). */
export function formatDayNumber(day: number, language: Language): string {
  return new Intl.DateTimeFormat(DATE_LOCALES[language], {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(new Date(day * DAY_MS));
}

/** Whether a calculation counts (projects, different values or yeses), whatever the field's type. */
export function isCounted(aggregation: FieldAggregation): boolean {
  return (
    aggregation === 'COUNT' || aggregation === 'COUNT_DISTINCT' || aggregation === 'COUNT_TRUE'
  );
}

/** What a field value counts (figureFormat.ts): a count, a yes/no share in %, its field's own unit; null for a date, which takes no format. */
export function fieldFigureUnit(aggregation: FieldAggregation, type: FieldType): FigureUnit | null {
  if (isCounted(aggregation)) {
    return 'NUMBER';
  }
  if (aggregation === 'SHARE_TRUE') {
    return 'PERCENT';
  }
  if (isDateType(type)) {
    return null;
  }
  return type === 'SAR' || type === 'PERCENT' || type === 'DAYS' ? type : 'NUMBER';
}

/**
 * A field value as a card, a chart and a table write it: a count as a count, a yes/no share as a percentage, a date's earliest or latest as a
 * date, else by the field's type; "not available" for null. With a `format` (13 Dec 2026, figureFormat.ts) a number is written as it says.
 */
export function formatFieldValue(
  aggregation: FieldAggregation,
  type: FieldType,
  figure: number | null,
  t: Translate,
  language: Language,
  format: FormatChoice | null = null,
): string {
  if (figure === null) {
    return t('dashboards.insights.notAvailable');
  }
  const unit = fieldFigureUnit(aggregation, type);
  if (unit !== null && format !== null && !isAutomatic(format)) {
    return writtenFigure(figure, unit, format, t);
  }
  if (isCounted(aggregation)) {
    return String(figure);
  }
  if (aggregation === 'SHARE_TRUE') {
    return `${formatPoints(figure)}%`;
  }
  if (isDateType(type)) {
    return formatDayNumber(figure, language);
  }
  switch (type) {
    case 'SAR':
      return sarCompact(String(figure), t);
    case 'PERCENT':
      return `${formatPoints(figure)}%`;
    case 'DAYS':
      return t('dashboards.units.days', { value: formatPoints(figure) });
    default:
      return formatPoints(figure);
  }
}

/** How many field values a type draws: as many as its measures, but a table six. */
export const MAX_VALUES: Record<VisualType, number> = {
  CARD: 2,
  BAR: 1,
  COLUMN: 3,
  PIE: 1,
  DONUT: 1,
  TABLE: 6,
  GAUGE: 1,
  LINE: 3,
  SECTION: 0,
  CONTAINER: 0,
  TEXT: 0,
  MAP: 1,
  HEATMAP: 1,
};

const GAUGE_AGGREGATIONS: readonly FieldAggregation[] = ['AVERAGE', 'MEDIAN', 'MIN', 'MAX'];
const SHARE_AGGREGATIONS: readonly FieldAggregation[] = ['COUNT', 'SUM', 'COUNT_TRUE'];

/** The types that draw figures over time (snapshot-grain fields): each groups by a period or the snapshot's status. */
export const SNAPSHOT_TYPES: readonly VisualType[] = ['LINE', 'COLUMN', 'BAR', 'TABLE'];

/**
 * The calculations a field takes on a visual of `type`: its type's, narrowed for a gauge (a percentage's average, minimum or maximum, or a
 * yes/no share) and for a pie or donut (a count, a sum or a count of yes, which add up to a whole); none where the type does not draw the
 * field's grain.
 */
export function aggregationsFor(field: FieldDescriptor, type: VisualType): FieldAggregation[] {
  if (field.grain === 'SNAPSHOT' && !SNAPSHOT_TYPES.includes(type)) {
    return [];
  }
  switch (type) {
    case 'SECTION':
      return [];
    case 'GAUGE':
      return field.aggregations.filter((aggregation) =>
        field.type === 'PERCENT'
          ? GAUGE_AGGREGATIONS.includes(aggregation)
          : field.type === 'BOOLEAN' && aggregation === 'SHARE_TRUE',
      );
    case 'PIE':
    case 'DONUT':
    case 'MAP':
      return field.aggregations.filter((aggregation) => SHARE_AGGREGATIONS.includes(aggregation));
    default:
      return field.aggregations;
  }
}

/** A visual's grain: its first value's field's (all its values and its group field are of one grain); a project's when unknown. */
export function grainOf(
  visual: Pick<Visual, 'values' | 'groupField'>,
  fields: readonly FieldDescriptor[],
): FieldGrain {
  const key = visual.values?.[0]?.field ?? visual.groupField ?? null;
  return fields.find((field) => field.key === key)?.grain ?? 'PROJECT';
}

/** Whether a field may filter a visual: a status, a yes/no or a date field. */
function isFilterable(field: FieldDescriptor): boolean {
  return field.type === 'CODE' || field.type === 'BOOLEAN' || isDateType(field.type);
}

/** Whether a field may group a visual: a status, a yes/no or a date field, or an item (a risk's project, category or owner). */
function groups(field: FieldDescriptor): boolean {
  return isFilterable(field) || field.type === 'ITEM';
}

/**
 * The fields a visual of this grain and type may group by: its grain's status, yes/no and date fields. A snapshot visual takes its own
 * projection's date and status fields only (there are no others of its grain).
 */
export function groupFieldsFor(
  grain: FieldGrain,
  type: VisualType,
  fields: readonly FieldDescriptor[],
): FieldDescriptor[] {
  return groupsByField(type)
    ? fields.filter(
        (field) =>
          field.grain === grain &&
          groups(field) &&
          // A heatmap's axes have no date (heatmap.ts).
          (type !== 'HEATMAP' || !isDateType(field.type)),
      )
    : [];
}

/** Whether a visual groups by its fields only, never by a project attribute: a line, and any visual over time. */
export function groupsByFieldOnly(type: VisualType, grain: FieldGrain): boolean {
  return type === 'LINE' || type === 'HEATMAP' || grain === 'SNAPSHOT';
}

/** The grouping a visual of this grain and type starts with when it must group by a field: a date (by month), else a status. */
export function firstGroupField(
  grain: FieldGrain,
  type: VisualType,
  fields: readonly FieldDescriptor[],
): string | null {
  if (!groupsByFieldOnly(type, grain)) {
    return null;
  }
  const own = groupFieldsFor(grain, type, fields);
  return (
    (
      own.find((field) => field.type === 'DATE') ??
      own.find((field) => field.type === 'DATE_TIME') ??
      own.find((field) => field.type === 'CODE')
    )?.key ?? null
  );
}

/** A visual grouped by `groupField` (null: by none), with a date unit where the field is a date: the one it had, else by month. */
export function groupedBy(
  visual: Visual,
  groupField: string | null,
  fields: readonly FieldDescriptor[],
): Pick<Visual, 'groupField' | 'groupDateUnit'> {
  const field = fields.find((candidate) => candidate.key === groupField);
  const isDate = field !== undefined && isDateType(field.type);
  return {
    groupField,
    groupDateUnit: isDate ? (visual.groupDateUnit ?? 'MONTH') : null,
  };
}

/** Whether a filter may narrow a visual of this grain: a project attribute or project field always, a snapshot status only over time. */
export function filterFits(
  filter: Pick<FieldFilter, 'field'>,
  grain: FieldGrain,
  fields: readonly FieldDescriptor[],
): boolean {
  const field = fields.find((candidate) => candidate.key === filter.field);
  return field === undefined || field.grain === 'PROJECT' || grain === 'SNAPSHOT';
}

/**
 * A visual's filters that still apply once it draws Portfolio figures (11 Dec 2026): those on projects; null when none is left. A figure counts
 * projects, so a filter on a snapshot of their history no longer fits.
 */
export function figureFilters(
  visual: Pick<Visual, 'filters'>,
  fields: readonly FieldDescriptor[],
): FieldFilter[] | null {
  const kept = (visual.filters ?? []).filter((filter) => filterFits(filter, 'PROJECT', fields));
  return kept.length === 0 ? null : kept;
}

/** The fields a visual's filter may test: the project fields of status, yes/no and date type, and over time the snapshot's statuses. */
export function filterFieldsFor(
  grain: FieldGrain,
  fields: readonly FieldDescriptor[],
): FieldDescriptor[] {
  return fields.filter(
    (field) =>
      (field.grain === 'PROJECT' && isFilterable(field)) ||
      (field.grain === 'SNAPSHOT' && grain === 'SNAPSHOT' && field.type === 'CODE'),
  );
}

/** The periods a date filter offers, counted back from today on the server (12 Dec 2026): this month, it and the two before it, this year. */
export const DATE_PERIODS = ['THIS_MONTH', 'LAST_THREE_MONTHS', 'THIS_YEAR'] as const;

/** The months a date filter offers (12 Dec 2026): this one and the eleven before it, latest first, as `2026-03`. */
export function filterMonths(now: Date = new Date()): string[] {
  return Array.from({ length: 12 }, (_, index) => {
    const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - index, 1));
    return `${String(month.getUTCFullYear())}-${String(month.getUTCMonth() + 1).padStart(2, '0')}`;
  });
}

/** The years a date filter offers: the last ten, this one and the next five. */
export function filterYears(now: Date = new Date()): string[] {
  const year = now.getUTCFullYear();
  return Array.from({ length: 16 }, (_, index) => String(year - 10 + index));
}

/** A visual's first field value when it becomes a line: a published percentage's average over time where there is one. */
export function lineStart(fields: readonly FieldDescriptor[]): FieldValue | null {
  const field =
    fields.find((candidate) => candidate.grain === 'SNAPSHOT' && candidate.type === 'PERCENT') ??
    fields.find(
      (candidate) =>
        aggregationsFor(candidate, 'LINE').length > 0 &&
        firstGroupField(candidate.grain, 'LINE', fields) !== null,
    );
  if (field === undefined || firstGroupField(field.grain, 'LINE', fields) === null) {
    return null;
  }
  const allowed = aggregationsFor(field, 'LINE');
  const aggregation = allowed.includes('AVERAGE') ? 'AVERAGE' : allowed[0];
  return aggregation === undefined ? null : { field: field.key, aggregation };
}

/** Whether a visual draws field values rather than the Portfolio figures (`measures`). */
export function drawsFields(visual: Pick<Visual, 'values'>): boolean {
  return (visual.values?.length ?? 0) > 0;
}

/** The types that group their projects, by a project attribute or a status, yes/no or date field; a map groups by a place only. */
export function groupsByField(type: VisualType): boolean {
  return type !== 'CARD' && type !== 'GAUGE' && type !== 'SECTION' && type !== 'MAP';
}

/** The field values that still fit a visual of `type`: each with a calculation the type takes, up to the type's count. */
export function valuesFor(
  values: readonly FieldValue[],
  type: VisualType,
  fields: readonly FieldDescriptor[],
): FieldValue[] {
  return onAxes(
    type,
    values
      .flatMap((value) => {
        const field = fields.find((candidate) => candidate.key === value.field);
        if (field === undefined) {
          // Not in the catalogue (not loaded, or no longer offered): kept as it is, and the API says if it no longer saves.
          return [value];
        }
        const allowed = aggregationsFor(field, type);
        const [first] = allowed;
        if (first === undefined) {
          return [];
        }
        return [allowed.includes(value.aggregation) ? value : { ...value, aggregation: first }];
      })
      .slice(0, MAX_VALUES[type]),
  );
}

/** A value as it is sent and compared: its field and calculation, and `secondary` only when it is on a secondary axis. */
function sentValue({ field, aggregation, secondary }: FieldValue): FieldValue {
  return secondary === true ? { field, aggregation, secondary } : { field, aggregation };
}

/**
 * The values on the axes `type` has (8 Dec 2026, the field wells): only a line has a secondary y-axis, and it keeps one value on its primary one; any
 * other type draws every value on its one axis.
 */
export function onAxes(type: VisualType, values: readonly FieldValue[]): FieldValue[] {
  const flat = values.map(({ field, aggregation }) => ({ field, aggregation }));
  if (type !== 'LINE' || values.every((value) => value.secondary === true)) {
    return flat;
  }
  return values.map(sentValue);
}

/** A visual with no field data: what a visual drawing the Portfolio figures, or a section, carries. */
export const NO_FIELD_DATA = {
  values: null,
  groupField: null,
  groupDateUnit: null,
  filters: null,
} as const;

/**
 * A visual as it is compared and sent: its field data and widget code only where it has some, so a design read back equals the one sent; its axes as the API
 * takes them, null for the defaults (axes.ts); a table section's hidden columns, null when none (sectionColumns.ts); a column table's columns and
 * totals choice (tableColumns.ts); its row limit and rank where its type takes them (takesTopRows); the formats of the figures it draws
 * (figureFormat.ts); a container's children, each so; a text box's words, only on a text box; a map's options, only on a map.
 */
export function normalized<T extends Visual>(visual: T): T {
  const {
    source,
    values,
    groupField,
    columnField,
    labels,
    groupDateUnit,
    filters,
    axes: _axes,
    widgetCode,
    children,
    hiddenColumns: _hiddenColumns,
    columns,
    showTotals: _showTotals,
    showLegend: _showLegend,
    legendPosition: _legendPosition,
    showCoverage: _showCoverage,
    rowLimit,
    rankColumn,
    rankOrder,
    formats: _formats,
    text,
    map,
    ...rest
  } = visual;
  const hiddenColumns = sentHiddenColumns(visual);
  const formats = sentFormats(visual);
  return {
    ...rest,
    // The record source only where it is not the projects, so a design saved before reads back equal.
    ...(isRecordsSource(source) ? { source } : {}),
    // Children only on a container, which always sends its list (empty or not), each child as a top-level visual is sent but with no page: it
    // is on its container's (1 Dec 2026 pages).
    ...(visual.visualType === 'CONTAINER'
      ? { children: (children ?? []).map(({ page: _page, ...child }) => normalized(child)) }
      : {}),
    // A text box's words only on a text box, with its whole format (sentText).
    ...(visual.visualType === 'TEXT' && text !== undefined && text !== null
      ? { text: sentText(text) }
      : {}),
    // A map's options only on a map, both always (an absent one is at its default).
    ...(visual.visualType === 'MAP' ? { map: mapOptionsOf({ map }) } : {}),
    axes: sentAxes(visual),
    ...(widgetCode === undefined || widgetCode === null ? {} : { widgetCode }),
    ...(values === undefined || values === null || values.length === 0
      ? {}
      : { values: values.map(sentValue) }),
    ...(groupField === undefined || groupField === null ? {} : { groupField }),
    // Only on a heatmap, its names for its values where it names any (heatmap.ts).
    ...(visual.visualType !== 'HEATMAP' ||
    labels === undefined ||
    labels === null ||
    labels.rows.length + labels.columns.length === 0
      ? {}
      : { labels }),
    // Only on a heatmap, its columns (heatmap.ts), and on a column, bar or line chart, its Legend (legend.ts).
    ...((visual.visualType !== 'HEATMAP' && !takesLegend(visual.visualType)) ||
    columnField === undefined ||
    columnField === null
      ? {}
      : { columnField }),
    ...(groupDateUnit === undefined || groupDateUnit === null ? {} : { groupDateUnit }),
    ...(filters === undefined || filters === null || filters.length === 0 ? {} : { filters }),
    // Only on a table section, null when every column is shown.
    ...(hiddenColumns === undefined ? {} : { hiddenColumns }),
    // Only on a table drawn from columns, with whether it shows its totals.
    ...(visual.visualType !== 'TABLE' ||
    columns === undefined ||
    columns === null ||
    columns.length === 0
      ? {}
      : { columns, showTotals: visual.showTotals !== false }),
    // Its row limit, with its rank and order, only where its type takes one and it has one: a design saved before reads back equal.
    ...(!takesTopRows(visual) || rowLimit === undefined || rowLimit === null
      ? {}
      : {
          rowLimit,
          ...(rankColumn === undefined || rankColumn === null ? {} : { rankColumn }),
          ...(rankOrder === undefined || rankOrder === null ? {} : { rankOrder }),
        }),
    // Its figures' formats only where a figure it draws has one: a design saved before reads back equal.
    ...(formats === null ? {} : { formats }),
    // Only on a pie, a donut or a widget section (whose widget may draw a donut), and only when its legend is off: a design saved before
    // reads back equal.
    ...((visual.visualType === 'PIE' ||
      visual.visualType === 'DONUT' ||
      visual.section === 'DASHBOARD_WIDGET') &&
    visual.showLegend === false
      ? { showLegend: false }
      : {}),
    // Only where a legend is drawn, and only when it is not Auto (keptLegendPosition): a design saved before reads back equal.
    ...(keptLegendPosition(visual) === null ? {} : { legendPosition: keptLegendPosition(visual) }),
    // Only on a card or gauge, and only when its coverage note is off: a design saved before reads back equal.
    ...(takesCoverage(visual) && visual.showCoverage === false ? { showCoverage: false } : {}),
  } as T;
}

/** Whether a visual writes a coverage note under its figure that its settings can turn off: a card or a gauge (11 Dec 2026). */
export function takesCoverage(visual: Pick<Visual, 'visualType' | 'section'>): boolean {
  return (
    (visual.visualType === 'CARD' || visual.visualType === 'GAUGE') &&
    (visual.section === undefined || visual.section === null)
  );
}

/** The visuals drawn from groups (13 Dec 2026): the charts, a line, a map and a heatmap. */
const GROUPED_TYPES: ReadonlySet<VisualType> = new Set([
  'BAR',
  'COLUMN',
  'LINE',
  'PIE',
  'DONUT',
  'MAP',
  'HEATMAP',
]);

/**
 * Whether a visual's rows can be cut to its top N (topRows.ts), as the API takes a row limit: a table drawn from columns, and every visual drawn
 * from groups; not a card or a gauge, which draw one figure, nor a section.
 */
export function takesTopRows(visual: Pick<Visual, 'visualType' | 'columns' | 'section'>): boolean {
  if (visual.section !== undefined && visual.section !== null) {
    return false;
  }
  return visual.visualType === 'TABLE'
    ? (visual.columns?.length ?? 0) > 0
    : GROUPED_TYPES.has(visual.visualType);
}

/** The most filters a visual takes, and the most values one filter tests (contract rule 5). */
export const MAX_FILTERS = 5;
export const MAX_FILTER_VALUES = 20;

/** The project attributes a visual may filter on, as `PROJECT.<GROUP_BY>`; a stage is not offered, as the designer has no list of stages. */
export const FILTER_DIMENSIONS: readonly Exclude<GroupBy, 'NONE' | 'STAGE'>[] = [
  'STATUS',
  'ON_PLAN',
  'PORTFOLIO',
  'INITIATIVE',
  'SECTOR',
  'REGION',
  'CITY',
  'PRIORITY',
  'DEPARTMENT',
  'ENTITY',
];

const DIMENSION_PREFIX = 'PROJECT.';

export function dimensionKey(groupBy: GroupBy): string {
  return `${DIMENSION_PREFIX}${groupBy}`;
}

/** The project attributes a visual on `source` may filter on: a risk's through its project, which has no on-plan indicator for it. */
export function filterDimensionsFor(
  source: RecordSource,
): readonly Exclude<GroupBy, 'NONE' | 'STAGE'>[] {
  return isRecordsSource(source)
    ? FILTER_DIMENSIONS.filter((dimension) =>
        (RISK_PROJECT_DIMENSIONS as readonly GroupBy[]).includes(dimension),
      )
    : FILTER_DIMENSIONS;
}

/** The project attribute a filter tests, or null when it tests a field. */
export function dimensionOf(key: string): GroupBy | null {
  const groupBy = key.slice(DIMENSION_PREFIX.length);
  return key.startsWith(DIMENSION_PREFIX) &&
    (FILTER_DIMENSIONS as readonly string[]).includes(groupBy)
    ? (groupBy as GroupBy)
    : null;
}

/** A filter's subject in words: the project attribute's name or the field's. */
export function filterFieldName(key: string, language: Language): string {
  const dimension = dimensionOf(key);
  return dimension === null
    ? fieldName(key, language)
    : translate(language, `dashboards.designer.groupBy.${dimension}`);
}

const ON_PLAN_VALUES: readonly OnPlanStatus[] = ['ON_TRACK', 'LATE', 'STALLED'];

/**
 * A CODE field's value in words: the designer's own word for a field whose projection has no vocabulary (the project profile's funding
 * source, participation and progress method), else as the dashboard's widgets label it.
 */
export function codeText(
  key: string,
  value: string,
  language: Language,
  t: Translate,
  riskMatrix: RiskMatrix | null = null,
): string {
  const { projectionCode, fieldCode } = fieldParts(key);
  if (projectionCode === RISK_PROJECTION) {
    return riskCodeText(fieldCode, value, language, t, riskMatrix);
  }
  const own = `dashboards.designer.fieldValue.${projectionCode.replace('.', '_')}.${fieldCode}.${value}`;
  const word = translate(language, own);
  return word === own ? labelOfValue(projectionCode, value, null, language, t).text : word;
}

/** A yes/no value in words. */
export function booleanText(value: string, t: Translate): string {
  return t(value === 'TRUE' ? 'dashboards.designer.yes' : 'dashboards.designer.no');
}

/** A date group's key in words: a year as it is, a month (`2026-03`) as "Mar 2026" in the interface's language (Gregorian). */
export function dateKeyText(key: string, unit: DateUnit, language: Language): string {
  const [year, month] = key.split('-').map(Number);
  if (unit === 'YEAR' || year === undefined || month === undefined || Number.isNaN(month)) {
    return key;
  }
  return new Intl.DateTimeFormat(DATE_LOCALES[language], {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

/** The values a filter may test, with their words: a CODE field's codes, a status or on-plan word, an item, department or entity name. */
export function filterOptions(
  key: string,
  fields: readonly FieldDescriptor[],
  lookups: ProjectLookups,
  language: Language,
  t: Translate,
  riskMatrix: RiskMatrix | null = null,
): SelectOption[] {
  switch (dimensionOf(key)) {
    case null: {
      const field = fields.find((candidate) => candidate.key === key);
      if (field?.type === 'BOOLEAN') {
        return ['TRUE', 'FALSE'].map((value) => ({ value, label: booleanText(value, t) }));
      }
      if (field !== undefined && isDateType(field.type)) {
        // A period counted back from today first (12 Dec 2026), then the last twelve months, then the years.
        return [
          ...DATE_PERIODS.map((period) => ({
            value: period,
            label: t(`dashboards.designer.datePeriod.${period}`),
          })),
          ...filterMonths().map((month) => ({
            value: month,
            label: dateKeyText(month, 'MONTH', language),
          })),
          ...filterYears().map((year) => ({ value: year, label: year })),
        ];
      }
      return (field?.values ?? []).map((value) => ({
        value,
        label: codeText(key, value, language, t, riskMatrix),
      }));
    }
    case 'STATUS':
      return PROJECT_STATUSES.map((status) => ({
        value: status,
        label: t(`projects.status.${status}`),
      }));
    case 'ON_PLAN':
      return ON_PLAN_VALUES.map((status) => ({
        value: status,
        label: t(`projects.onPlan.${status}`),
      }));
    case 'PORTFOLIO':
      return lookups.options('STRATEGIC_PORTFOLIO');
    case 'INITIATIVE':
      return lookups.options('STRATEGIC_INITIATIVE');
    case 'SECTOR':
      return lookups.options('PROJECT_CLASSIFICATION');
    case 'REGION':
      return lookups.options('REGION');
    case 'CITY':
      return lookups.options('CITY');
    case 'PRIORITY':
      return lookups.options('PRIORITY');
    case 'DEPARTMENT':
      return lookups.departmentOptions;
    case 'ENTITY':
      return lookups.entityOptions;
    default:
      return [];
  }
}

/** A visual's filters with one replaced (`next`), or removed (`next` null). */
export function withFilter(
  filters: readonly FieldFilter[],
  at: number,
  next: FieldFilter | null,
): FieldFilter[] {
  return filters.flatMap((filter, index) =>
    index !== at ? [filter] : next === null ? [] : [next],
  );
}
