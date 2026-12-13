import { describe, expect, test } from 'vitest';

import { type TableColumn, type Visual, type VisualType } from './designApi.ts';
import { normalized, takesTopRows } from './fields.ts';
import { rankFigures, topRowsKind, withTopRowsKept } from './topRows.ts';

// "Show only the top rows" on every visual drawn from groups (13 Dec 2026): which visuals take a limit, which figures rank it, what is sent, and
// what becomes of the rank when the visual changes.

const SPEND = 'FINANCIAL_KPI.FINANCIAL_POSITION.ACTUAL_EXPENDITURE_TO_DATE';

const chart = (overrides: Partial<Visual> = {}): Visual => ({
  title: { ar: '', en: '' },
  visualType: 'COLUMN',
  measures: ['PROJECTS', 'VALUE_SAR'],
  groupBy: 'SECTOR',
  layoutColumn: 0,
  layoutRow: 0,
  layoutWidth: 6,
  layoutHeight: 5,
  ...overrides,
});
const dimension = (key: string): TableColumn => ({ kind: 'DIMENSION', key, aggregation: 'NONE' });
const measure = (key: string): TableColumn => ({ kind: 'MEASURE', key, aggregation: null });
const table = (columns: TableColumn[], overrides: Partial<Visual> = {}): Visual =>
  chart({ visualType: 'TABLE', measures: [], groupBy: 'NONE', columns, ...overrides });
const SECTOR_PROJECTS_VALUE = [dimension('SECTOR'), measure('PROJECTS'), measure('VALUE_SAR')];

const kept = (visual: Visual) => ({
  rowLimit: visual.rowLimit ?? null,
  rankColumn: visual.rankColumn ?? null,
  rankOrder: visual.rankOrder ?? null,
});

describe('which visuals take a row limit', () => {
  test('every visual drawn from groups does, and a table with columns', () => {
    const grouped: VisualType[] = ['BAR', 'COLUMN', 'LINE', 'PIE', 'DONUT', 'MAP', 'HEATMAP'];
    expect(grouped.filter((visualType) => takesTopRows(chart({ visualType })))).toEqual(grouped);
    expect(takesTopRows(table(SECTOR_PROJECTS_VALUE))).toBe(true);
  });

  test('a card, a gauge, a table without columns and a section do not', () => {
    const others: VisualType[] = ['CARD', 'GAUGE', 'TABLE', 'TEXT', 'CONTAINER', 'SECTION'];
    expect(others.filter((visualType) => takesTopRows(chart({ visualType })))).toEqual([]);
    expect(takesTopRows(chart({ section: 'DASHBOARD_WIDGET' }))).toBe(false);
  });

  test("its rows are a table's or a heatmap's rows, a map's places, any other chart's groups", () => {
    expect((['TABLE', 'HEATMAP', 'MAP', 'BAR', 'PIE', 'LINE'] as const).map(topRowsKind)).toEqual([
      'ROWS',
      'ROWS',
      'PLACES',
      'GROUPS',
      'GROUPS',
      'GROUPS',
    ]);
  });
});

describe('the figures a limit is ranked by', () => {
  test("a chart's Portfolio figures, or its field values, each at its place", () => {
    expect(rankFigures(chart())).toEqual([
      { at: 0, column: measure('PROJECTS') },
      { at: 1, column: measure('VALUE_SAR') },
    ]);
    expect(
      rankFigures(chart({ measures: [], values: [{ field: SPEND, aggregation: 'SUM' }] })),
    ).toEqual([{ at: 0, column: { kind: 'FIELD', key: SPEND, aggregation: 'SUM' } }]);
  });

  test("a table's calculated columns only: not one that groups the rows, nor the on-plan indicator", () => {
    expect(
      rankFigures(table([dimension('SECTOR'), measure('ON_PLAN'), measure('PROJECTS')])),
    ).toEqual([{ at: 2, column: measure('PROJECTS') }]);
  });
});

describe('what is sent', () => {
  test("a chart's limit with its rank and order", () => {
    expect(normalized(chart({ rowLimit: 10, rankColumn: 1, rankOrder: 'LOWEST' }))).toMatchObject({
      rowLimit: 10,
      rankColumn: 1,
      rankOrder: 'LOWEST',
    });
  });

  test('none on a card, and no rank without a limit', () => {
    const card = normalized(
      chart({ visualType: 'CARD', groupBy: 'NONE', rowLimit: 10, rankColumn: 0 }),
    );
    expect('rowLimit' in card || 'rankColumn' in card).toBe(false);
    expect('rankColumn' in normalized(chart({ rankColumn: 1 }))).toBe(false);
  });
});

describe('the rank when the visual changes', () => {
  const ranked = chart({ rowLimit: 10, rankColumn: 1, rankOrder: 'LOWEST' });

  test('a visual with no limit is left as it is', () => {
    const after = chart({ measures: ['PROJECTS'] });
    expect(withTopRowsKept(chart(), after)).toBe(after);
  });

  test("the box's own choice stands while the figures are as they were", () => {
    const before = chart({ rowLimit: 10, rankColumn: 0 });
    expect(
      kept(withTopRowsKept(before, { ...before, rankColumn: 1, rankOrder: 'LOWEST' })),
    ).toEqual({ rowLimit: 10, rankColumn: 1, rankOrder: 'LOWEST' });
  });

  test('it follows its figure when another is removed', () => {
    expect(kept(withTopRowsKept(ranked, { ...ranked, measures: ['VALUE_SAR'] }))).toEqual({
      rowLimit: 10,
      rankColumn: 0,
      rankOrder: 'LOWEST',
    });
  });

  test("a chart whose ranked figure is gone ranks by its first: a chart's limit is always ranked", () => {
    expect(kept(withTopRowsKept(ranked, { ...ranked, measures: ['PROJECTS'] })).rankColumn).toBe(0);
  });

  test('it stays on a value whose calculation changed', () => {
    const before = chart({
      measures: [],
      values: [
        { field: SPEND, aggregation: 'COUNT' },
        { field: SPEND, aggregation: 'SUM' },
      ],
      rowLimit: 10,
      rankColumn: 1,
    });
    const after = {
      ...before,
      values: [
        { field: SPEND, aggregation: 'COUNT' as const },
        { field: SPEND, aggregation: 'AVERAGE' as const },
      ],
    };
    expect(kept(withTopRowsKept(before, after)).rankColumn).toBe(1);
  });

  test("a table's column and a chart's value are the same figure", () => {
    const asTable = table(SECTOR_PROJECTS_VALUE, { rowLimit: 10, rankColumn: 2 });
    // The chart carries the table's place for the rank until it is fitted.
    expect(kept(withTopRowsKept(asTable, chart({ rowLimit: 10, rankColumn: 2 })))).toEqual({
      rowLimit: 10,
      rankColumn: 1,
      rankOrder: null,
    });
    expect(
      kept(withTopRowsKept(ranked, table(SECTOR_PROJECTS_VALUE, { ...kept(ranked) }))),
    ).toEqual({ rowLimit: 10, rankColumn: 2, rankOrder: 'LOWEST' });
  });

  test("a table whose ranked column is removed keeps its first rows in the table's own order", () => {
    const before = table(SECTOR_PROJECTS_VALUE, {
      rowLimit: 5,
      rankColumn: 2,
      rankOrder: 'LOWEST',
    });
    const after = { ...before, columns: [dimension('SECTOR'), measure('PROJECTS')] };
    expect(kept(withTopRowsKept(before, after))).toEqual({
      rowLimit: 5,
      rankColumn: null,
      rankOrder: null,
    });
  });

  test("a table in its own order, changed to a chart, ranks by the chart's first figure", () => {
    const before = table(SECTOR_PROJECTS_VALUE, { rowLimit: 5 });
    expect(kept(withTopRowsKept(before, chart({ rowLimit: 5 })))).toEqual({
      rowLimit: 5,
      rankColumn: 0,
      rankOrder: null,
    });
  });

  test('a type that takes no limit loses it', () => {
    const card = chart({ ...kept(ranked), visualType: 'CARD', groupBy: 'NONE' });
    expect(kept(withTopRowsKept(ranked, card))).toEqual({
      rowLimit: null,
      rankColumn: null,
      rankOrder: null,
    });
  });
});
