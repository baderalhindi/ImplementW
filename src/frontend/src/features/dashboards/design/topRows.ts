import { type RankOrder, type TableColumn, type Visual, type VisualType } from './designApi.ts';
import { takesTopRows } from './fields.ts';
import { columnId, ranks } from './tableColumns.ts';

// "Show only the top rows" (12 Dec 2026 on a table, 13 Dec 2026 on every visual drawn from groups; as Power BI's Top N): a visual shows its Top or
// Bottom N rows — a table's rows, a chart's groups, a map's places, a heatmap's rows — by one of its figures. The API calculates every row, ranks
// them and keeps the N (PortfolioDesignService.TopRows); this module holds which figures a visual may rank by, and what becomes of the choice when
// the visual changes.

/** The most rows a visual may be limited to, as the API takes it. */
export const MAX_ROW_LIMIT = 500;

/** The rows a limit starts with when it is ticked. */
export const DEFAULT_TOP_ROWS = 10;

/** What a visual's rows are, for the words of its limit: a table's or a heatmap's rows, a map's places, any other chart's groups. */
export type TopRowsKind = 'ROWS' | 'GROUPS' | 'PLACES';

export function topRowsKind(type: VisualType): TopRowsKind {
  return type === 'TABLE' || type === 'HEATMAP' ? 'ROWS' : type === 'MAP' ? 'PLACES' : 'GROUPS';
}

/** Which rows a visual shows: all (limit null), or `limit` of them, ranked by its figure at `rankColumn` when one is chosen. */
export interface TopRows {
  limit: number | null;
  rankColumn: number | null;
  rankOrder: RankOrder | null;
}

export function topRowsOf(visual: Pick<Visual, 'rowLimit' | 'rankColumn' | 'rankOrder'>): TopRows {
  return {
    limit: visual.rowLimit ?? null,
    rankColumn: visual.rankColumn ?? null,
    rankOrder: visual.rankOrder ?? null,
  };
}

export function withTopRows(visual: Visual, rows: TopRows): Visual {
  return {
    ...visual,
    rowLimit: rows.limit,
    rankColumn: rows.rankColumn,
    rankOrder: rows.rankOrder,
  };
}

/** A figure a visual's rows may be ranked by: its place among the visual's figures (the API's `rankColumn`), and the figure as a table column names it. */
export interface RankFigure {
  at: number;
  column: TableColumn;
}

type Figures = Pick<Visual, 'visualType' | 'columns' | 'values' | 'measures'>;

/** A visual's figures in the API's order for `rankColumn`: a table's columns, else its field values, else its Portfolio figures. */
function figureColumns(visual: Figures): TableColumn[] {
  if (visual.visualType === 'TABLE') {
    return visual.columns ?? [];
  }
  const values = visual.values ?? [];
  return values.length > 0
    ? values.map((value) => ({ kind: 'FIELD', key: value.field, aggregation: value.aggregation }))
    : visual.measures.map((measure) => ({ kind: 'MEASURE', key: measure, aggregation: null }));
}

/** The figures a visual's rows may be ranked by: every figure of a chart, a map or a heatmap; a table's calculated columns. */
export function rankFigures(visual: Figures): RankFigure[] {
  return figureColumns(visual).flatMap((column, at) => (ranks(column) ? [{ at, column }] : []));
}

/**
 * Where the rank is once a visual changes from `before` to `after`. While the figures stay as they were, it is the one `after` names (the box's
 * own choice). When they change — a column moved, a value removed, another type — it follows its figure: the same figure wherever it now is (a
 * table's column and a chart's value are the same figure), or the figure in its place when only its calculation changed. With no figure to
 * follow, a table's rows run in the table's own order (null); any other visual, whose limit is always ranked, takes its first figure.
 */
function rankAfter(before: Visual, after: Visual): number | null {
  const figures = rankFigures(after);
  const fallback = after.visualType === 'TABLE' ? null : (figures[0]?.at ?? null);
  const was = takesTopRows(before) ? rankFigures(before) : null;
  const unchanged =
    was === null ||
    (was.length === figures.length &&
      was.every((figure, index) => {
        const now = figures[index];
        return now?.at === figure.at && columnId(now.column) === columnId(figure.column);
      }));
  if (unchanged) {
    const chosen = after.rankColumn ?? null;
    return figures.some((figure) => figure.at === chosen) ? chosen : fallback;
  }
  const ranked = was.find((figure) => figure.at === before.rankColumn);
  if (ranked === undefined) {
    return fallback;
  }
  const moved = figures.find((figure) => columnId(figure.column) === columnId(ranked.column));
  if (moved !== undefined) {
    return moved.at;
  }
  const inPlace = figures.find((figure) => figure.at === ranked.at);
  return inPlace !== undefined &&
    figureColumns(after).length === figureColumns(before).length &&
    inPlace.column.kind === ranked.column.kind &&
    inPlace.column.key === ranked.column.key
    ? inPlace.at
    : fallback;
}

/**
 * A visual after a change, its row limit and rank made to fit it: none where the changed visual takes no limit (a card, a gauge); else the rank
 * follows its figure (`rankAfter`), and the order goes with the rank.
 */
export function withTopRowsKept(before: Visual, after: Visual): Visual {
  const rows = topRowsOf(after);
  if (rows.limit === null || !takesTopRows(after)) {
    return rows.limit === null && rows.rankColumn === null && rows.rankOrder === null
      ? after
      : withTopRows(after, { limit: null, rankColumn: null, rankOrder: null });
  }
  const rankColumn = rankAfter(before, after);
  return withTopRows(after, {
    limit: rows.limit,
    rankColumn,
    rankOrder: rankColumn === null ? null : rows.rankOrder,
  });
}
