import { type BilingualLabel } from '@/features/identity-access/api/types.ts';
import { type OnPlanStatus } from '@/features/projects/api/types.ts';
import { apiRequest } from '@/shared/api/httpClient.ts';

import { type PortfolioFilters } from '../api/dashboardsApi.ts';
import { type InsightSectionCode } from '../insights/insightSections.ts';

// The Portfolio dashboard's designer (17 Nov 2026): the Portfolio Manager places visuals for everyone, with no approval. A visual is a fixed type,
// measures and a grouping — never a formula (BR-DSH-030) — on a twelve-column grid. The API calculates every figure over the same projects as the
// insights; a visual whose grouping the caller may not see comes back with `groups` null and is left out.

/**
 * CONTAINER (19 Nov 2026, docs/architecture/dashboard-designer-containers.md): a framed, titled box holding visuals, one level deep. TEXT (20 Nov
 * 2026, docs/architecture/dashboard-designer-map-text.md): the designer's own words, a heading or a note. MAP (20 Nov 2026,
 * docs/architecture/dashboard-designer-map-visual.md): one figure per city or region on the map.
 */
export type VisualType =
  | 'CARD'
  | 'BAR'
  | 'COLUMN'
  | 'PIE'
  | 'DONUT'
  | 'TABLE'
  | 'GAUGE'
  | 'LINE'
  | 'SECTION'
  | 'CONTAINER'
  | 'TEXT'
  | 'MAP'
  | 'HEATMAP';

/** A map visual's options: the list of regions and cities beside the map, and the figure on each marker. */
export interface MapOptions {
  showList: boolean;
  showCounts: boolean;
}

/** A text box's size: about 0.875, 1, 1.25 and 1.5 rem, the heading bold. */
export type TextSize = 'SMALL' | 'NORMAL' | 'LARGE' | 'HEADING';

/** A text box's alignment, logical: the start and end mirror in Arabic. */
export type TextAlign = 'START' | 'CENTER' | 'END';

/** A text box's place in its box, top to bottom. */
export type TextVerticalAlign = 'TOP' | 'MIDDLE' | 'BOTTOM';

/** A text box's background: `CARD` (the visuals' card colour), `NONE` (transparent), or a colour `#RRGGBB`. */
export type TextBackground = string;

/**
 * A text box's words in both languages (each 1–2000 characters, line breaks kept) and how they are drawn. The format (20 Nov 2026,
 * docs/architecture/dashboard-designer-text-format.md) is optional: a text box saved before has none and draws as it did (textBox.ts).
 */
export interface TextBox {
  ar: string;
  en: string;
  size: TextSize;
  align: TextAlign;
  bold: boolean;
  /** 8–96 px; null for the `size` preset's. */
  fontSize?: number | null;
  italic?: boolean;
  underline?: boolean;
  /** `#RRGGBB`; null for the theme's text colour. */
  color?: string | null;
  background?: TextBackground;
  border?: boolean;
  /** `#RRGGBB`; null for the theme's border colour. */
  borderColor?: string | null;
  verticalAlign?: TextVerticalAlign;
}

/**
 * One of the dashboard's own sections a design places (18 Nov 2026): drawn as it always was, with its own figures and permission.
 * DASHBOARD_WIDGET (19 Nov 2026) draws one governed widget, named by the visual's `widgetCode`; DASHBOARD_WIDGETS, all of them in one visual,
 * stays valid for designs saved before.
 */
export type Section =
  | InsightSectionCode
  | 'PROJECT_LOCATIONS'
  | 'DASHBOARD_WIDGETS'
  | 'DASHBOARD_WIDGET'
  | 'ENTITY_COMPLETION_TABLE';

/**
 * A portfolio figure. The on-plan statuses and the follow-up reasons (20 Nov 2026, docs/architecture/dashboard-designer-box-sections.md) count
 * the projects the On-plan indicator's and the follow-up reasons' boxes count.
 */
export type Measure =
  | 'PROJECTS'
  | 'IN_PROGRESS'
  | 'VALUE_SAR'
  | 'AVERAGE_PLANNED'
  | 'AVERAGE_ACTUAL'
  | 'GAP_POINTS'
  | 'NEEDING_FOLLOW_UP'
  | 'OVERDUE_ACTIONS'
  | 'ON_TRACK'
  | 'LATE'
  | 'STALLED'
  | 'NOT_MEASURED'
  | 'FOLLOW_UP_STALLED'
  | 'FOLLOW_UP_SUSPENDED'
  | 'FOLLOW_UP_LATE'
  | 'FOLLOW_UP_ACTION_OVERDUE'
  | 'FOLLOW_UP_OPEN_OBSTACLE';

/** The figures of the On-plan indicator's boxes, in their order: projects with each on-plan status, and those not measured. */
export const ON_PLAN_MEASURES = [
  'ON_TRACK',
  'LATE',
  'STALLED',
  'NOT_MEASURED',
] as const satisfies readonly Measure[];

/** The figures of the follow-up reasons' boxes, in their order: the projects needing follow-up counted under each main reason. */
export const FOLLOW_UP_MEASURES = [
  'FOLLOW_UP_STALLED',
  'FOLLOW_UP_SUSPENDED',
  'FOLLOW_UP_LATE',
  'FOLLOW_UP_ACTION_OVERDUE',
  'FOLLOW_UP_OPEN_OBSTACLE',
] as const satisfies readonly Measure[];

export type GroupBy =
  | 'NONE'
  | 'PORTFOLIO'
  | 'INITIATIVE'
  | 'SECTOR'
  | 'DEPARTMENT'
  | 'ENTITY'
  | 'STATUS'
  | 'STAGE'
  | 'ON_PLAN'
  | 'REGION'
  | 'CITY'
  | 'PRIORITY';

/**
 * A governed field's type (the register's ProjectionValueType). A record source's fields (20 Nov 2026,
 * docs/architecture/dashboard-designer-record-sources.md) add TEXT (a title, a name) and ITEM (a master-data item, a person or a project,
 * whose cells and groups carry its label).
 */
export type FieldType =
  | 'CODE'
  | 'COUNT'
  | 'PERCENT'
  | 'DAYS'
  | 'SAR'
  | 'BOOLEAN'
  | 'DATE'
  | 'DATE_TIME'
  | 'TEXT'
  | 'ITEM';

/**
 * What a visual counts (20 Nov 2026, record sources): one row per project (the default), one per risk, one per update request issued to an
 * external entity, or one per project to follow up (12 Dec 2026).
 */
export type RecordSource = 'PROJECTS' | 'RISKS' | 'UPDATE_REQUESTS' | 'FOLLOW_UP';

/**
 * A field value's calculation; COUNT_TRUE and SHARE_TRUE are a yes/no field's (the projects whose value is yes, and their share in %); COUNT_DISTINCT
 * counts the different values, MEDIAN is the middle number.
 */
export type FieldAggregation =
  | 'COUNT'
  | 'COUNT_DISTINCT'
  | 'SUM'
  | 'AVERAGE'
  | 'MEDIAN'
  | 'MIN'
  | 'MAX'
  | 'COUNT_TRUE'
  | 'SHARE_TRUE';

/** A field's rows: one per project, or one per published progress snapshot (figures over time). */
export type FieldGrain = 'PROJECT' | 'SNAPSHOT';

/** How a visual grouped by a date field groups it: by year (key `2026`) or by month (key `2026-03`). */
export type DateUnit = 'YEAR' | 'MONTH';

/** One field the designer offers (GET /portfolio-insights/design/fields): a project-grain field of the governed catalogue. */
export interface FieldDescriptor {
  /** `<PROJECTION_CODE>.<FIELD_CODE>`, e.g. FINANCIAL_KPI.FINANCIAL_POSITION.ACTUAL_EXPENDITURE_TO_DATE. */
  key: string;
  projectionCode: string;
  sourceDomain: string;
  fieldCode: string;
  type: FieldType;
  isSensitive: boolean;
  /** The codes a CODE field takes; empty for any other type. */
  values: string[];
  /** The calculations its type allows, in the register's order. */
  aggregations: FieldAggregation[];
  grain: FieldGrain;
}

/** What a table column is (20 Nov 2026, docs/architecture/dashboard-designer-power-table.md): a project attribute, a data field or a portfolio figure. */
export type TableColumnKind = 'DIMENSION' | 'FIELD' | 'MEASURE';

/** A table column's calculation, as Power BI's: NONE ("Don't summarize") groups the rows by the column's value; a figure takes none (null). */
export type TableAggregation =
  | 'NONE'
  | 'COUNT'
  | 'COUNT_DISTINCT'
  | 'SUM'
  | 'AVERAGE'
  | 'MIN'
  | 'MAX'
  | 'COUNT_TRUE'
  | 'SHARE_TRUE'
  | 'MEDIAN';

/** One column of a table visual: a dimension's, field's or figure's key and its calculation (null for a figure). */
export interface TableColumn {
  kind: TableColumnKind;
  key: string;
  aggregation: TableAggregation | null;
}

/** How a table column's cells read: an item's name, a code, text, or a figure of a kind. */
export type TableColumnType =
  | 'ITEM'
  | 'CODE'
  | 'TEXT'
  | 'COUNT'
  | 'PERCENT'
  | 'DAYS'
  | 'SAR'
  | 'DATE'
  | 'BOOLEAN'
  | 'ON_PLAN'
  | 'POINTS';

/** A table cell: a grouping column's key and words, or a calculated value; null when missing or (with `masked`) withheld. */
export interface TableCell {
  key: string | null;
  label: BilingualLabel | null;
  value: number | null;
  masked?: boolean;
}

export interface TableRow {
  projects: number;
  /** The project, on a table with one row per project (grouped by its title or ID). */
  projectId: string | null;
  cells: TableCell[];
}

/** A column table's figures: each column's type, the rows (at most 500), the totals over all their projects (null when not shown). */
export interface TableResult {
  columnTypes: string[];
  rows: TableRow[];
  totals: TableCell[] | null;
  truncated: boolean;
}

/**
 * How a figure's number is dressed (13 Dec 2026, as Power BI's Format): a whole number, a decimal number, a percentage (the figure with a
 * percent sign, never multiplied) or an amount in riyals.
 */
export type FigureFormatStyle = 'WHOLE_NUMBER' | 'DECIMAL_NUMBER' | 'PERCENT' | 'CURRENCY';

/** The unit a number or an amount is counted in, as Power BI's display units: in full, or in thousands, millions or billions. */
export type DisplayUnits = 'NONE' | 'THOUSANDS' | 'MILLIONS' | 'BILLIONS';

/**
 * How one of a visual's figures is written (13 Dec 2026, docs/architecture/dashboard-designer-figure-format.md; figureFormat.ts). `figure`
 * names it as a table column does: a table's column, any other visual's field value (`FIELD` with its calculation) or Portfolio figure
 * (`MEASURE`, no calculation).
 */
export interface FigureFormat {
  figure: TableColumn;
  /** Absent or null writes the figure as its type says: a count, a percentage, an amount, days. */
  style?: FigureFormatStyle | null | undefined;
  /** Its decimal places, 0 to 2; absent or null is the style's own, and a whole number takes none. */
  decimals?: number | null | undefined;
  /** Only with a whole number, a decimal number or an amount; absent or null is Auto: a million or more in millions or billions. */
  units?: DisplayUnits | null | undefined;
}

/** A value a visual draws from a field: the field's key and the calculation over each group's projects. */
export interface FieldValue {
  field: string;
  aggregation: FieldAggregation;
  /** A line's value drawn on its secondary y-axis (8 Dec 2026, the field wells); absent on the primary, and on any other visual. */
  secondary?: boolean | undefined;
}

/** A visual's own filter: a CODE field's key or a project attribute (`PROJECT.STATUS`), and the values a project must have. */
/** Which end of a ranked table's rows it keeps (12 Dec 2026). */
export type RankOrder = 'HIGHEST' | 'LOWEST';

export interface FieldFilter {
  field: string;
  values: string[];
}

/** A chart's category axis (what it is grouped by): shown or not, and its title, none when null. */
export interface CategoryAxis {
  show: boolean;
  title: BilingualLabel | null;
}

/** A chart's value axis: shown or not, its title, its range (null = automatic, from the figures) and its gridlines. */
export interface ValueAxis {
  show: boolean;
  title: BilingualLabel | null;
  min: number | null;
  max: number | null;
  gridlines: boolean;
}

/** A bar, column or line chart's axes (docs/architecture/dashboard-designer-axes.md); null or absent = the defaults. */
export interface VisualAxes {
  category: CategoryAxis;
  value: ValueAxis;
}

/** A visual as the designer keeps and sends it. Columns and rows count from 0, from the reading start. */
/** The colour of one Legend value: its key (null for the projects with none) and `#RRGGBB`. */
export interface LegendColor {
  key: string | null;
  color: string;
}

export interface Visual {
  title: BilingualLabel;
  visualType: VisualType;
  /**
   * The page a top-level visual is on, from 1 (1 Dec 2026, docs/architecture/dashboard-designer-pages.md); absent or null is page 1, and a
   * container's child carries none: it is on its container's page.
   */
  page?: number | null | undefined;
  /** The records the visual counts; absent or null for projects (recordSources.ts). */
  source?: RecordSource | null | undefined;
  measures: Measure[];
  groupBy: GroupBy;
  layoutColumn: number;
  layoutRow: number;
  layoutWidth: number;
  layoutHeight: number;
  /** The section a SECTION places, with no measures and no grouping; absent for any other type. */
  section?: Section | null | undefined;
  /** The governed widget (its `code` in the dashboard's view) a DASHBOARD_WIDGET section draws; absent or null for any other visual. */
  widgetCode?: string | null | undefined;
  /** Field values the visual draws instead of `measures` (which is then empty); absent or null when it draws measures. */
  values?: FieldValue[] | null | undefined;
  /**
   * A CODE, yes/no or date field the visual groups by, `groupBy` being NONE; absent or null when it groups by a project attribute or not at
   * all.
   */
  groupField?: string | null | undefined;
  /** A HEATMAP's columns: a CODE, yes/no or item field other than its rows' `groupField` (22 Nov 2026); absent or null on any other visual. */
  columnField?: string | null | undefined;
  /** A HEATMAP's own names for its rows' and columns' values (24 Nov 2026); absent or null when it names none, and on any other visual. */
  labels?: HeatmapLabels | null | undefined;
  /** How a date `groupField` groups: required with a date field, null otherwise. */
  groupDateUnit?: DateUnit | null | undefined;
  /** The visual's own filters, applied after the dashboard's; absent or null when it has none. */
  filters?: FieldFilter[] | null | undefined;
  /** A bar, column or line chart's axes; null or absent when they are the defaults, and for any other type. */
  axes?: VisualAxes | null | undefined;
  /**
   * A container's visuals, in reading order, each placed on the container's inner grid: `layoutWidth` columns and `layoutHeight − 1` rows (its
   * first row is its title bar). Absent or null on every other visual; never a container.
   */
  children?: Visual[] | null | undefined;
  /** A table section's unticked columns (sectionColumns.ts), null when every column is shown; absent on any other visual. */
  hiddenColumns?: string[] | null | undefined;
  /** A table's columns (1–12): with them its `measures` are empty, `values` null and it is grouped by none; absent on any other visual. */
  columns?: TableColumn[] | null | undefined;
  /** Whether a column table draws its totals row; absent or null means it does. */
  showTotals?: boolean | null | undefined;
  /**
   * Whether a PIE or DONUT, or a DASHBOARD_WIDGET section's donut, draws its legend (1 Dec 2026): false when it is off; absent or null when it
   * is on, and on any other visual.
   */
  showLegend?: boolean | null | undefined;
  /**
   * Where its legend goes (9 Dec 2026): on a pie, a donut or a DASHBOARD_WIDGET section whose legend is on, and on a column, bar or line chart;
   * absent or null for Auto (legendPosition.ts).
   */
  legendPosition?: LegendPosition | null | undefined;
  /** A column, bar or line chart's colour per value of its Legend (9 Dec 2026, legendColors.ts); absent or null when none is set. */
  legendColors?: LegendColor[] | null | undefined;
  /**
   * Whether a CARD or GAUGE writes its coverage note under its figure, such as "1 of 177 projects have a value" (11 Dec 2026): false when it is
   * off; absent or null when it is on, and on any other visual.
   */
  showCoverage?: boolean | null | undefined;
  /**
   * How many rows a visual shows (12 Dec 2026 on a column table, 13 Dec 2026 on a chart, line, map or heatmap; as Power BI's Top N): 1 to 500 of a
   * table's rows, a chart's groups, a map's places or a heatmap's rows; absent or null shows them all, and on any other visual.
   */
  rowLimit?: number | null | undefined;
  /**
   * With a row limit, the place (from 0) of the figure that ranks the rows before the first are kept: a table's calculated column, any other
   * visual's value or measure. Absent or null on a table keeps its rows in the table's own order; any other visual's limit is always ranked.
   */
  rankColumn?: number | null | undefined;
  /** Which end of the ranked rows comes first: absent or null the highest figures, LOWEST the lowest. */
  rankOrder?: RankOrder | null | undefined;
  /**
   * How the visual's figures are written (13 Dec 2026), one entry for each figure that is not written as its type says; absent or null when
   * every figure is, and on a visual that draws none (a section, a container, a text box).
   */
  formats?: FigureFormat[] | null | undefined;
  /** A TEXT visual's words; absent or null on any other visual. */
  text?: TextBox | null | undefined;
  /** A MAP visual's options; absent or null on any other visual, and on a map that shows both. */
  map?: MapOptions | null | undefined;
}

/** Where a legend goes, as Power BI's legend position; null is Auto. */
export type LegendPosition = 'TOP' | 'BOTTOM' | 'LEFT' | 'RIGHT';

/** A heatmap's name for one value of its rows' or columns' field: the value's key as its cells carry it, and its name in both languages. */
export interface HeatmapLabel {
  key: string;
  label: BilingualLabel;
}

export interface HeatmapLabels {
  rows: HeatmapLabel[];
  columns: HeatmapLabel[];
}

/** One group's figures, a value per measure in the visual's order; null when it cannot be calculated or may not be seen. */
export interface VisualGroup {
  key: string | null;
  label: BilingualLabel | null;
  projects: number;
  /** On a visual of a record source, how many records (risks, requests) the group counts; `projects` is then the projects they belong to. */
  records?: number | null;
  measured: number;
  valueEntered: number;
  values: (number | null)[];
  onPlan: OnPlanStatus | null;
  /** A HEATMAP's cell: `key` and `label` name its row, these its column; absent on any other visual. */
  columnKey?: string | null;
  columnLabel?: BilingualLabel | null;
}

export interface VisualResult extends Visual {
  groups: VisualGroup[] | null;
  /** Each field value's type, in the order of `values`: how a value reads, for readers who may not read the designer's catalogue. */
  valueTypes?: FieldType[] | null | undefined;
  /** A container's visuals, each calculated as a top-level visual is. */
  children?: VisualResult[] | null | undefined;
  /** A column table's figures; its `groups` are then []. */
  table?: TableResult | null | undefined;
}

/** A page of a design: its name, or null for an unnamed page ("Page n"). */
/** A page of the design: its names in Arabic and English (2 Dec 2026), or null for an unnamed page, which reads "Page n". */
export interface DesignPage {
  name: { ar: string; en: string } | null;
}

export interface DesignView {
  isStandard: boolean;
  /** The caller's own design (2 Dec 2026), which only they see; absent or false for the shared or standard one. */
  isPersonal?: boolean | undefined;
  updatedAt: string | null;
  /** The design's pages, in order (at least one); absent from an API that predates pages, which is one unnamed page. */
  pages?: DesignPage[] | null | undefined;
  visuals: VisualResult[];
}

/** A design as the designer sends it: its pages and its visuals, each top-level one naming its page. */
export interface DesignInput {
  pages: DesignPage[];
  visuals: Visual[];
}

/**
 * A visual's title is optional (1 Dec 2026): the API sends and takes none (null) for a visual with no title; the designer keeps both languages
 * empty instead, so its fields stay plain text. The API also refuses one language without the other.
 */
interface ApiVisual extends Omit<VisualResult, 'title' | 'children'> {
  title: BilingualLabel | null;
  children?: ApiVisual[] | null | undefined;
}

interface ApiView extends Omit<DesignView, 'visuals'> {
  visuals: ApiVisual[];
}

/**
 * A visual as the API takes it: no title when both languages are empty, and no filter with nothing ticked, which the designer keeps on screen
 * (12 Dec 2026) but which filters nothing, while the API would let no row through it.
 */
function asApiVisual(visual: Visual): unknown {
  const blank = visual.title.ar.trim() === '' && visual.title.en.trim() === '';
  const filters = visual.filters?.filter((filter) => filter.values.length > 0);
  return {
    ...visual,
    title: blank ? null : visual.title,
    ...(filters === undefined ? {} : { filters: filters.length === 0 ? null : filters }),
    ...(visual.children == null ? {} : { children: visual.children.map(asApiVisual) }),
  };
}

/** The API's visuals with a missing title as both languages empty, the designer's own form. */
function withTitles(view: ApiView): DesignView {
  const titled = ({ title, children, ...visual }: ApiVisual): VisualResult => ({
    ...visual,
    title: title ?? { ar: '', en: '' },
    children: children == null ? children : children.map(titled),
  });
  return { ...view, visuals: view.visuals.map(titled) };
}

export const designApi = {
  /** The saved design, or the standard one, with the caller's figures under the dashboard's filters. */
  get: async (filters: PortfolioFilters, signal?: AbortSignal) =>
    withTitles(
      (
        await apiRequest<ApiView>('/portfolio-insights/design', {
          query: { ...filters },
          signal,
        })
      ).data,
    ),
  /** A design being edited, calculated but not saved. */
  preview: async (design: DesignInput, signal?: AbortSignal) =>
    withTitles(
      (
        await apiRequest<ApiView>('/portfolio-insights/design/preview', {
          method: 'POST',
          body: { ...design, visuals: design.visuals.map(asApiVisual) },
          signal,
        })
      ).data,
    ),
  /** Saves the design for everyone. */
  save: async (design: DesignInput) =>
    withTitles(
      (
        await apiRequest<ApiView>('/portfolio-insights/design', {
          method: 'PUT',
          body: { ...design, visuals: design.visuals.map(asApiVisual) },
        })
      ).data,
    ),
  /** Saves the caller's own design (2 Dec 2026), which only they see in place of the shared one; titles as the shared save sends them. */
  saveMine: async (design: DesignInput) =>
    withTitles(
      (
        await apiRequest<ApiView>('/portfolio-insights/design/mine', {
          method: 'PUT',
          body: { ...design, visuals: design.visuals.map(asApiVisual) },
        })
      ).data,
    ),
  /** Deletes the caller's own design: they see the shared one again. */
  removeMine: async () => {
    await apiRequest<undefined>('/portfolio-insights/design/mine', { method: 'DELETE' });
  },
  /** The governed fields a visual may draw, group by and filter on: the projects' (no `source`), or a record source's. */
  fields: async (signal?: AbortSignal, source?: RecordSource) =>
    (
      await apiRequest<{ fields: FieldDescriptor[] }>('/portfolio-insights/design/fields', {
        ...(source === undefined || source === 'PROJECTS' ? {} : { query: { source } }),
        signal,
      })
    ).data.fields,
};
