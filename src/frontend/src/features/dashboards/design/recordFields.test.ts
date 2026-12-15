import { describe, expect, test } from 'vitest';

import { filterMonths, normalized } from './fields.ts';
import { type Visual } from './designApi.ts';
import {
  isRecordCount,
  recordCountText,
  recordFigures,
  recordsSourceOf,
  recordTableColumns,
} from './recordFields.ts';

// The record sources other than projects (12 Dec 2026, docs/architecture/dashboard-designer-update-requests.md): their fields, first figures
// and words.

describe('the record sources', () => {
  test('a field names its source by its projection; a projects field has three parts and none', () => {
    expect(recordsSourceOf('RISK.RATING')).toBe('RISKS');
    expect(recordsSourceOf('UPDATE_REQUEST.ENTITY')).toBe('UPDATE_REQUESTS');
    expect(recordsSourceOf('FOLLOW_UP.REASON')).toBe('FOLLOW_UP');
    expect(recordsSourceOf('RISK.RISK_EXPOSURE.OPEN_RISKS')).toBeNull();
    expect(recordsSourceOf('PROJECT.STATUS')).toBeNull();
  });

  test("a source's count reads as its number of records", () => {
    expect(isRecordCount({ field: 'UPDATE_REQUEST.REQUEST', aggregation: 'COUNT' })).toBe(true);
    expect(isRecordCount({ field: 'UPDATE_REQUEST.REQUEST', aggregation: 'COUNT_DISTINCT' })).toBe(
      false,
    );
    expect(isRecordCount({ field: 'UPDATE_REQUEST.ENTITY', aggregation: 'COUNT' })).toBe(false);
    expect(recordCountText('UPDATE_REQUEST.REQUEST', 'en')).toBe('Number of requests');
    expect(recordCountText('FOLLOW_UP.FOLLOW_UP', 'ar')).toBe('عدد المشاريع التي تحتاج متابعة');
  });

  test('a chart on update requests starts as their number by entity; a gauge as the share accepted', () => {
    expect(recordFigures('UPDATE_REQUESTS', 'BAR')).toMatchObject({
      values: [{ field: 'UPDATE_REQUEST.REQUEST', aggregation: 'COUNT' }],
      groupField: 'UPDATE_REQUEST.ENTITY',
    });
    expect(recordFigures('UPDATE_REQUESTS', 'GAUGE')).toMatchObject({
      values: [{ field: 'UPDATE_REQUEST.ACCEPTED', aggregation: 'SHARE_TRUE' }],
      groupField: null,
    });
    expect(recordFigures('FOLLOW_UP', 'LINE')).toMatchObject({
      groupField: 'FOLLOW_UP.NEXT_ACTION_DUE_DATE',
      groupDateUnit: 'MONTH',
    });
  });

  test('a table of update requests counts them by entity; one of projects to follow up lists them reason first', () => {
    expect(recordTableColumns('UPDATE_REQUESTS')).toEqual([
      { kind: 'FIELD', key: 'UPDATE_REQUEST.ENTITY', aggregation: 'NONE' },
      { kind: 'FIELD', key: 'UPDATE_REQUEST.REQUEST', aggregation: 'COUNT' },
    ]);
    expect(recordTableColumns('FOLLOW_UP').map((column) => column.key)[0]).toBe('FOLLOW_UP.REASON');
  });
});

describe('a date filter and a row limit', () => {
  test('the months offered are this one and the eleven before it, latest first', () => {
    const months = filterMonths(new Date(Date.UTC(2027, 1, 14)));
    expect(months).toHaveLength(12);
    expect(months.slice(0, 3)).toEqual(['2027-02', '2027-01', '2026-12']);
    expect(months[11]).toBe('2026-03');
  });

  test("a table's row limit is sent only where it has one", () => {
    const table: Visual = {
      title: { ar: 'جدول', en: 'Table' },
      visualType: 'TABLE',
      measures: [],
      groupBy: 'NONE',
      layoutColumn: 0,
      layoutRow: 0,
      layoutWidth: 12,
      layoutHeight: 6,
      source: 'FOLLOW_UP',
      columns: [{ kind: 'FIELD', key: 'FOLLOW_UP.PROJECT', aggregation: 'NONE' }],
      showTotals: false,
    };
    expect(normalized({ ...table, rowLimit: 10 })).toMatchObject({
      rowLimit: 10,
      source: 'FOLLOW_UP',
    });
    expect('rowLimit' in normalized({ ...table, rowLimit: null })).toBe(false);
    expect(
      'rowLimit' in normalized({ ...table, visualType: 'CARD', columns: null, rowLimit: 10 }),
    ).toBe(false);
  });
});
