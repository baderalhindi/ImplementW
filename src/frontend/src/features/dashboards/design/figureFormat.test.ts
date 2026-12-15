import { describe, expect, test } from 'vitest';

import { type Language, translate } from '@/shared/i18n/i18n.ts';
import { designFieldsFixture, FIELD } from '@/test/portfolioInsightFixtures.ts';

import { type TableCell, type TableColumn, type Visual } from './designApi.ts';
import { formatFieldValue, normalized } from './fields.ts';
import {
  AUTOMATIC,
  figuresOf,
  fitted,
  fixedNumber,
  formatAt,
  formatOf,
  type FormatChoice,
  isAutomatic,
  readsAs,
  sentFormats,
  takesFormat,
  withFormat,
  withFormatsKept,
  writtenFigure,
} from './figureFormat.ts';
import { asColumnTable, cellText, columnsOf, withoutColumns } from './tableColumns.ts';
import { formatValue } from './visuals.ts';

// A figure's number format (13 Dec 2026, docs/architecture/dashboard-designer-figure-format.md): how each style writes a number, which figure a
// format is for, what is sent, and what becomes of a format when its visual changes.

const FIELDS = designFieldsFixture().fields;
const words = (language: Language) => (key: string, params?: Record<string, string | number>) =>
  translate(language, key, params).replace(/[⁨⁩]/g, '');
const en = words('en');
const ar = words('ar');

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
const dimension = (key: string, aggregation: TableColumn['aggregation'] = 'NONE'): TableColumn => ({
  kind: 'DIMENSION',
  key,
  aggregation,
});
const measure = (key: string): TableColumn => ({ kind: 'MEASURE', key, aggregation: null });
const field = (key: string, aggregation: TableColumn['aggregation']): TableColumn => ({
  kind: 'FIELD',
  key,
  aggregation,
});
const choice = (overrides: Partial<FormatChoice>): FormatChoice => ({ ...AUTOMATIC, ...overrides });

const CURRENCY_MILLIONS = choice({ style: 'CURRENCY', decimals: 2, units: 'MILLIONS' });
const VALUE = 64_553_236_526.17;

describe('a number with a fixed count of decimal places', () => {
  test('is rounded half away from zero on its decimal form, as the API rounds', () => {
    // A binary rounding would read 2.67 and 1.00.
    expect(fixedNumber(2.675, 2)).toBe('2.68');
    expect(fixedNumber(1.005, 2)).toBe('1.01');
    expect(fixedNumber(2.5, 0)).toBe('3');
    expect(fixedNumber(-2.5, 0)).toBe('-3');
    expect(fixedNumber(88.9, 0)).toBe('89');
  });

  test('keeps its places and groups its thousands', () => {
    expect(fixedNumber(88.9, 2)).toBe('88.90');
    expect(fixedNumber(177, 1)).toBe('177.0');
    expect(fixedNumber(1234567.891, 0)).toBe('1,234,568');
    expect(fixedNumber(1234567.891, 2)).toBe('1,234,567.89');
  });

  test('carries no minus sign once it rounds to zero', () => {
    expect(fixedNumber(-0.004, 2)).toBe('0.00');
    expect(fixedNumber(-0.4, 0)).toBe('0');
    expect(fixedNumber(-0.006, 2)).toBe('-0.01');
  });

  test('takes no more than two places, and none below zero', () => {
    expect(fixedNumber(1.23456, 5)).toBe('1.23');
    expect(fixedNumber(1.6, -1)).toBe('2');
  });
});

describe('a figure as its style writes it', () => {
  test('a whole number has no decimal places', () => {
    expect(writtenFigure(1234.5, 'NUMBER', choice({ style: 'WHOLE_NUMBER' }), en)).toBe('1,235');
    // Whatever the figure counts: an amount loses its riyals, a percentage its sign.
    expect(writtenFigure(88.9, 'PERCENT', choice({ style: 'WHOLE_NUMBER' }), en)).toBe('89');
  });

  test('a decimal number has two places until others are chosen', () => {
    expect(writtenFigure(88.9, 'NUMBER', choice({ style: 'DECIMAL_NUMBER' }), en)).toBe('88.90');
    expect(
      writtenFigure(88.9, 'NUMBER', choice({ style: 'DECIMAL_NUMBER', decimals: 1 }), en),
    ).toBe('88.9');
    expect(
      writtenFigure(88.9, 'NUMBER', choice({ style: 'DECIMAL_NUMBER', decimals: 0 }), en),
    ).toBe('89');
  });

  test('a percentage carries its sign and is never multiplied', () => {
    expect(writtenFigure(88.89, 'PERCENT', choice({ style: 'PERCENT' }), en)).toBe('88.9%');
    expect(writtenFigure(88.89, 'PERCENT', choice({ style: 'PERCENT', decimals: 0 }), en)).toBe(
      '89%',
    );
    expect(writtenFigure(88.89, 'PERCENT', choice({ style: 'PERCENT', decimals: 2 }), en)).toBe(
      '88.89%',
    );
    // A count written as a percentage is the count with a sign, not a hundred times it.
    expect(writtenFigure(9, 'NUMBER', choice({ style: 'PERCENT', decimals: 0 }), en)).toBe('9%');
  });

  test('an amount is in riyals, with two places until others are chosen', () => {
    expect(writtenFigure(1500.5, 'NUMBER', choice({ style: 'CURRENCY' }), en)).toBe('1,500.50 SAR');
    expect(writtenFigure(1500.5, 'NUMBER', choice({ style: 'CURRENCY', decimals: 0 }), en)).toBe(
      '1,501 SAR',
    );
    expect(writtenFigure(1500.5, 'NUMBER', choice({ style: 'CURRENCY' }), ar)).toBe(
      '1,500.50 ريال',
    );
  });

  test('display units count a number or an amount in thousands, millions or billions', () => {
    const units = (units: FormatChoice['units'], decimals = 2) =>
      writtenFigure(VALUE, 'SAR', choice({ style: 'CURRENCY', decimals, units }), en);
    expect(units('NONE')).toBe('64,553,236,526.17 SAR');
    expect(units('THOUSANDS', 0)).toBe('64,553,237 thousand SAR');
    expect(units('MILLIONS', 1)).toBe('64,553.2 million SAR');
    expect(units('BILLIONS')).toBe('64.55 billion SAR');
    expect(
      writtenFigure(
        2_500_000,
        'NUMBER',
        choice({ style: 'DECIMAL_NUMBER', units: 'THOUSANDS' }),
        en,
      ),
    ).toBe('2,500.00 thousand');
    expect(
      writtenFigure(2_500_000, 'NUMBER', choice({ style: 'WHOLE_NUMBER', units: 'MILLIONS' }), ar),
    ).toBe('3 مليون');
  });

  test('with no units chosen, a million or more is in millions or billions', () => {
    const auto = (value: number) =>
      writtenFigure(value, 'SAR', choice({ style: 'CURRENCY', decimals: 2 }), en);
    expect(auto(VALUE)).toBe('64.55 billion SAR');
    expect(auto(188_400_000)).toBe('188.40 million SAR');
    expect(auto(999_999.99)).toBe('999,999.99 SAR');
    expect(auto(-2_000_000)).toBe('-2.00 million SAR');
    expect(writtenFigure(VALUE, 'SAR', choice({ style: 'CURRENCY', decimals: 2 }), ar)).toBe(
      '64.55 مليار ريال',
    );
    expect(writtenFigure(2_500_000, 'NUMBER', choice({ style: 'DECIMAL_NUMBER' }), en)).toBe(
      '2.50 million',
    );
  });
});

describe('a figure with decimal places only', () => {
  test('keeps what its type says and takes the places', () => {
    const places = (decimals: number) => choice({ decimals });
    expect(writtenFigure(512_300.17, 'SAR', places(2), en)).toBe('512,300.17 SAR');
    expect(writtenFigure(VALUE, 'SAR', places(2), en)).toBe('64.55 billion SAR');
    expect(writtenFigure(88.89, 'PERCENT', places(0), en)).toBe('89%');
    expect(writtenFigure(88.89, 'PERCENT', places(2), en)).toBe('88.89%');
    expect(writtenFigure(12.25, 'DAYS', places(1), en)).toBe('12.3 days');
    expect(writtenFigure(1234.5, 'NUMBER', places(1), en)).toBe('1,234.5');
  });

  test('points ahead carry their plus sign, unless they round to none', () => {
    const points = (value: number) => writtenFigure(value, 'POINTS', choice({ decimals: 2 }), en);
    expect(points(3.456)).toBe('+3.46 points');
    expect(points(-3.456)).toBe('-3.46 points');
    expect(points(0.001)).toBe('0.00 points');
    expect(points(0)).toBe('0.00 points');
  });
});

describe('a choice as its style takes it', () => {
  test('a whole number takes no decimal places, a percentage no units, no style no units', () => {
    expect(fitted({ style: 'WHOLE_NUMBER', decimals: 2, units: 'MILLIONS' })).toEqual({
      style: 'WHOLE_NUMBER',
      decimals: null,
      units: 'MILLIONS',
    });
    expect(fitted({ style: 'PERCENT', decimals: 1, units: 'MILLIONS' })).toEqual({
      style: 'PERCENT',
      decimals: 1,
      units: null,
    });
    expect(fitted({ style: null, decimals: 2, units: 'THOUSANDS' })).toEqual({
      style: null,
      decimals: 2,
      units: null,
    });
  });

  test('the decimal places stay within 0 to 2', () => {
    expect(fitted(choice({ style: 'CURRENCY', decimals: 7 })).decimals).toBe(2);
    expect(fitted(choice({ style: 'CURRENCY', decimals: -1 })).decimals).toBe(0);
  });

  test('nothing set is Automatic', () => {
    expect(isAutomatic(AUTOMATIC)).toBe(true);
    expect(isAutomatic(choice({ decimals: 0 }))).toBe(false);
  });

  test('a figure reads as its style says beside others on an axis, else as what it counts', () => {
    expect(readsAs('PERCENT', AUTOMATIC)).toBe('PERCENT');
    // Places and units alone do not set two figures apart.
    expect(readsAs('PERCENT', choice({ decimals: 0 }))).toBe('PERCENT');
    expect(readsAs('PROJECTS', choice({ style: 'PERCENT', decimals: 2 }))).toBe('PERCENT');
    expect(readsAs('PERCENT', choice({ style: 'DECIMAL_NUMBER' }))).toBe('NUMBER');
    expect(readsAs('COUNT', choice({ style: 'WHOLE_NUMBER', units: 'THOUSANDS' }))).toBe('NUMBER');
    expect(readsAs('COUNT', CURRENCY_MILLIONS)).toBe('SAR');
  });
});

describe("a visual's figures", () => {
  test("a chart's Portfolio figures, or its field values, as a table's columns name them", () => {
    expect(figuresOf(chart())).toEqual([measure('PROJECTS'), measure('VALUE_SAR')]);
    expect(
      figuresOf(
        chart({ measures: [], values: [{ field: FIELD.APPROVED_BUDGET, aggregation: 'SUM' }] }),
      ),
    ).toEqual([field(FIELD.APPROVED_BUDGET, 'SUM')]);
  });

  test("a column table's columns; a table without columns its figures", () => {
    const columns = [dimension('SECTOR'), measure('PROJECTS')];
    expect(
      figuresOf(chart({ visualType: 'TABLE', measures: [], groupBy: 'NONE', columns })),
    ).toEqual(columns);
    expect(figuresOf(chart({ visualType: 'TABLE' }))).toEqual([
      measure('PROJECTS'),
      measure('VALUE_SAR'),
    ]);
  });
});

describe('the format of a figure', () => {
  test('is set on the figure, read back by it, and taken away by Automatic', () => {
    const formatted = withFormat(chart(), measure('VALUE_SAR'), CURRENCY_MILLIONS);
    expect(formatted.formats).toEqual([
      { figure: measure('VALUE_SAR'), style: 'CURRENCY', decimals: 2, units: 'MILLIONS' },
    ]);
    expect(formatOf(formatted, measure('VALUE_SAR'))).toEqual(CURRENCY_MILLIONS);
    expect(formatAt(formatted, 1)).toEqual(CURRENCY_MILLIONS);
    expect(formatOf(formatted, measure('PROJECTS'))).toEqual(AUTOMATIC);
    expect(formatAt(formatted, 0)).toEqual(AUTOMATIC);
    expect(formatAt(formatted, 5)).toEqual(AUTOMATIC);

    expect(withFormat(formatted, measure('VALUE_SAR'), AUTOMATIC).formats).toBeNull();
  });

  test('carries only what is set, as its style takes it', () => {
    expect(
      withFormat(chart(), measure('PROJECTS'), {
        style: 'WHOLE_NUMBER',
        decimals: 2,
        units: null,
      }).formats,
    ).toEqual([{ figure: measure('PROJECTS'), style: 'WHOLE_NUMBER' }]);
    expect(withFormat(chart(), measure('PROJECTS'), choice({ decimals: 1 })).formats).toEqual([
      { figure: measure('PROJECTS'), decimals: 1 },
    ]);
  });

  test('a second choice for the same figure replaces the first; another figure keeps its own', () => {
    const first = withFormat(chart(), measure('VALUE_SAR'), CURRENCY_MILLIONS);
    const second = withFormat(first, measure('PROJECTS'), choice({ style: 'DECIMAL_NUMBER' }));
    const third = withFormat(second, measure('VALUE_SAR'), choice({ style: 'WHOLE_NUMBER' }));
    expect(formatOf(third, measure('VALUE_SAR'))).toEqual(choice({ style: 'WHOLE_NUMBER' }));
    expect(formatOf(third, measure('PROJECTS'))).toEqual(choice({ style: 'DECIMAL_NUMBER' }));
    expect(third.formats).toHaveLength(2);
  });
});

describe('what is sent', () => {
  test('nothing for a visual with no format, so a design saved before reads back equal', () => {
    expect(sentFormats(chart())).toBeNull();
    expect(normalized(chart())).not.toHaveProperty('formats');
    expect(normalized(chart({ formats: null }))).not.toHaveProperty('formats');
    expect(normalized(chart({ formats: [] }))).not.toHaveProperty('formats');
  });

  test("the formats of the figures the visual draws, in its figures' order", () => {
    const visual = withFormat(
      withFormat(chart(), measure('VALUE_SAR'), CURRENCY_MILLIONS),
      measure('PROJECTS'),
      choice({ style: 'DECIMAL_NUMBER', decimals: 1 }),
    );
    const sent = [
      { figure: measure('PROJECTS'), style: 'DECIMAL_NUMBER', decimals: 1 },
      { figure: measure('VALUE_SAR'), style: 'CURRENCY', decimals: 2, units: 'MILLIONS' },
    ];
    expect(sentFormats(visual)).toEqual(sent);
    expect(normalized(visual)).toMatchObject({ formats: sent });
  });

  test('not a format left for a figure the visual no longer draws, nor one that sets nothing', () => {
    const stale = chart({
      measures: ['PROJECTS'],
      formats: [
        { figure: measure('VALUE_SAR'), style: 'CURRENCY' },
        { figure: measure('PROJECTS') },
      ],
    });
    expect(sentFormats(stale)).toBeNull();
    expect(normalized(stale)).not.toHaveProperty('formats');
  });
});

describe('a format when its visual changes', () => {
  const BUDGET_SUM = field(FIELD.APPROVED_BUDGET, 'SUM');
  const onBudget = (aggregation: 'SUM' | 'AVERAGE' | 'COUNT', overrides: Partial<Visual> = {}) =>
    chart({
      visualType: 'CARD',
      groupBy: 'NONE',
      measures: [],
      values: [{ field: FIELD.APPROVED_BUDGET, aggregation }],
      ...overrides,
    });
  const formats = [{ figure: BUDGET_SUM, style: 'CURRENCY' as const, decimals: 2 }];

  test('stays with its figure through a change that keeps the figure', () => {
    const before = onBudget('SUM', { formats });
    const after = { ...before, visualType: 'GAUGE' as const };
    expect(withFormatsKept(before, after)).toBe(after);
  });

  test('moves with a figure whose calculation changed to another of the same kind', () => {
    const before = onBudget('SUM', { formats });
    const after = onBudget('AVERAGE', { formats });
    expect(withFormatsKept(before, after).formats).toEqual([
      { figure: field(FIELD.APPROVED_BUDGET, 'AVERAGE'), style: 'CURRENCY', decimals: 2 },
    ]);
  });

  test('goes once the figure becomes another kind of number: a sum to a count, yeses to their share', () => {
    const before = onBudget('SUM', { formats });
    expect(withFormatsKept(before, onBudget('COUNT', { formats })).formats).toBeNull();

    const yeses = field(FIELD.IS_STRATEGIC, 'COUNT_TRUE');
    const counted = chart({
      measures: [],
      values: [{ field: FIELD.IS_STRATEGIC, aggregation: 'COUNT_TRUE' }],
      formats: [{ figure: yeses, style: 'WHOLE_NUMBER' }],
    });
    const shared = {
      ...counted,
      values: [{ field: FIELD.IS_STRATEGIC, aggregation: 'SHARE_TRUE' as const }],
    };
    expect(withFormatsKept(counted, shared).formats).toBeNull();
  });

  test('goes with its figure, and leaves the others', () => {
    const before = chart({
      formats: [
        { figure: measure('PROJECTS'), style: 'DECIMAL_NUMBER' },
        { figure: measure('VALUE_SAR'), style: 'CURRENCY' },
      ],
    });
    const after = { ...before, measures: ['VALUE_SAR' as const] };
    expect(withFormatsKept(before, after).formats).toEqual([
      { figure: measure('VALUE_SAR'), style: 'CURRENCY' },
    ]);
    // Another figure in its place is not the same figure.
    const replaced = { ...before, measures: ['IN_PROGRESS' as const, 'VALUE_SAR' as const] };
    expect(withFormatsKept(before, replaced).formats).toEqual([
      { figure: measure('VALUE_SAR'), style: 'CURRENCY' },
    ]);
  });

  test('stays through a change to a table and back: a column and a value are the same figure', () => {
    const before = chart({
      measures: [],
      groupBy: 'SECTOR',
      values: [{ field: FIELD.APPROVED_BUDGET, aggregation: 'SUM' }],
      formats,
    });
    const table = asColumnTable(before, columnsOf(before, FIELDS), FIELDS);
    expect(withFormatsKept(before, table).formats).toEqual(formats);
    expect(formatOf(table, BUDGET_SUM)).toEqual(choice({ style: 'CURRENCY', decimals: 2 }));
    expect(sentFormats(table)).toEqual(formats);

    const back = { ...withoutColumns(table), visualType: 'BAR' as const };
    expect(withFormatsKept(table, back).formats).toEqual(formats);
    expect(formatAt(back, 0)).toEqual(choice({ style: 'CURRENCY', decimals: 2 }));
  });

  test("a table column's format follows it when the column moves", () => {
    const columns = [dimension('SECTOR'), measure('PROJECTS'), measure('VALUE_SAR')];
    const before = chart({
      visualType: 'TABLE',
      measures: [],
      groupBy: 'NONE',
      columns,
      formats: [{ figure: measure('VALUE_SAR'), style: 'CURRENCY', units: 'MILLIONS' }],
    });
    const after = { ...before, columns: [measure('VALUE_SAR'), dimension('SECTOR')] };
    expect(withFormatsKept(before, after)).toBe(after);
    expect(formatOf(after, measure('VALUE_SAR'))).toEqual(
      choice({ style: 'CURRENCY', units: 'MILLIONS' }),
    );
  });

  test('a visual with no format is left as it is', () => {
    const after = chart({ measures: ['PROJECTS'] });
    expect(withFormatsKept(chart(), after)).toBe(after);
  });
});

describe('which figures take a format', () => {
  test('a count and a share of anything, whatever its field', () => {
    expect(takesFormat(field(FIELD.PLANNED_END_DATE, 'COUNT'), FIELDS)).toBe(true);
    expect(takesFormat(field(FIELD.IS_STRATEGIC, 'SHARE_TRUE'), FIELDS)).toBe(true);
    expect(takesFormat(dimension('SECTOR', 'COUNT_DISTINCT'), FIELDS)).toBe(true);
  });

  test('a Portfolio figure, but not the on-plan indicator', () => {
    expect(takesFormat(measure('VALUE_SAR'), FIELDS)).toBe(true);
    expect(takesFormat(measure('PROJECT_SHARE'), FIELDS)).toBe(true);
    expect(takesFormat(measure('ON_PLAN'), FIELDS)).toBe(false);
  });

  test("a field whose values are numbers, summarized or not; not a date's, a code's or a name's", () => {
    expect(takesFormat(field(FIELD.APPROVED_BUDGET, 'SUM'), FIELDS)).toBe(true);
    expect(takesFormat(field(FIELD.ACTUAL_PERCENT, 'NONE'), FIELDS)).toBe(true);
    expect(takesFormat(field(FIELD.FINISH_VARIANCE_DAYS, 'MEDIAN'), FIELDS)).toBe(true);
    expect(takesFormat(field(FIELD.PLANNED_END_DATE, 'MAX'), FIELDS)).toBe(false);
    expect(takesFormat(field(FIELD.OVERALL_HEALTH, 'NONE'), FIELDS)).toBe(false);
    expect(takesFormat(field('NOT.IN.CATALOGUE', 'SUM'), FIELDS)).toBe(false);
  });

  test('a project attribute that groups the rows takes none', () => {
    expect(takesFormat(dimension('SECTOR'), FIELDS)).toBe(false);
  });
});

describe('the writers a visual draws with', () => {
  test('a Portfolio figure is written as its format says, and as before with none', () => {
    expect(formatValue('VALUE_SAR', VALUE, en, CURRENCY_MILLIONS)).toBe('64,553.24 million SAR');
    expect(formatValue('VALUE_SAR', VALUE, en, AUTOMATIC)).toBe(
      formatValue('VALUE_SAR', VALUE, en),
    );
    expect(formatValue('PROJECTS', 177, en, choice({ style: 'DECIMAL_NUMBER', decimals: 1 }))).toBe(
      '177.0',
    );
    expect(formatValue('AVERAGE_ACTUAL', 41.26, en, choice({ decimals: 2 }))).toBe('41.26%');
    expect(formatValue('GAP_POINTS', 3.2, en, choice({ decimals: 0 }))).toBe('+3 points');
    expect(formatValue('PROJECTS', null, en, CURRENCY_MILLIONS)).toBe(
      en('dashboards.insights.notAvailable'),
    );
  });

  test('a field value is written as its format says; a date takes none', () => {
    const percent = choice({ style: 'PERCENT', decimals: 0 });
    expect(formatFieldValue('SHARE_TRUE', 'BOOLEAN', 88.89, en, 'en', percent)).toBe('89%');
    expect(
      formatFieldValue('SHARE_TRUE', 'BOOLEAN', 88.89, en, 'en', choice({ decimals: 2 })),
    ).toBe('88.89%');
    expect(formatFieldValue('SUM', 'SAR', VALUE, en, 'en', CURRENCY_MILLIONS)).toBe(
      '64,553.24 million SAR',
    );
    expect(
      formatFieldValue('COUNT', 'SAR', 12, en, 'en', choice({ style: 'DECIMAL_NUMBER' })),
    ).toBe('12.00');
    expect(formatFieldValue('MAX', 'DATE', 20_000, en, 'en', percent)).toBe(
      formatFieldValue('MAX', 'DATE', 20_000, en, 'en'),
    );
    expect(formatFieldValue('SUM', 'SAR', null, en, 'en', percent)).toBe(
      en('dashboards.insights.notAvailable'),
    );
  });

  test("a table's cell is written as its column's format says; a date, a name and a missing figure as before", () => {
    const names = { itemLabel: () => null, departmentName: () => null, entityName: () => null };
    const cell = (value: number | null): TableCell => ({ key: null, label: null, value });
    const text = (type: string, value: number | null, format: FormatChoice) =>
      cellText(measure('VALUE_SAR'), type, cell(value), names, en, 'en', format);
    expect(text('SAR', VALUE, CURRENCY_MILLIONS)).toBe('64,553.24 million SAR');
    expect(text('COUNT', 177, choice({ style: 'DECIMAL_NUMBER' }))).toBe('177.00');
    expect(text('PERCENT', 33.33, choice({ decimals: 2 }))).toBe('33.33%');
    expect(text('POINTS', -4.25, choice({ decimals: 1 }))).toBe('-4.3 points');
    expect(text('SAR', VALUE, AUTOMATIC)).toBe(
      cellText(measure('VALUE_SAR'), 'SAR', cell(VALUE), names, en, 'en'),
    );
    expect(text('DATE', 20_000, CURRENCY_MILLIONS)).toBe(
      cellText(measure('VALUE_SAR'), 'DATE', cell(20_000), names, en, 'en'),
    );
    expect(text('SAR', null, CURRENCY_MILLIONS)).toBe(en('dashboards.insights.notAvailable'));
  });
});
