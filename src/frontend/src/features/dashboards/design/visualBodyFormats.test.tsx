import { render, screen } from '@testing-library/react';
import { type ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, test } from 'vitest';

import { I18nProvider } from '@/shared/i18n/I18nProvider.tsx';
import { type Language } from '@/shared/i18n/i18n.ts';

import {
  type FigureFormat,
  type TableColumn,
  type VisualGroup,
  type VisualResult,
} from './designApi.ts';
import { VisualBody } from './VisualBody.tsx';

// A figure's number format where the visuals write it (13 Dec 2026, figureFormat.ts): a card, a chart's figures and a table's cells read as
// the format saved with the visual says, and as before when it has none.

const plain = (text: string | null | undefined) =>
  (text ?? '')
    .replace(/[⁨⁩\u00a0]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const group = (key: string | null, values: number[]): VisualGroup => ({
  key,
  label: key === null ? null : { ar: key, en: key },
  projects: 9,
  measured: 9,
  valueEntered: 9,
  values,
  onPlan: null,
});

const visual = (overrides: Partial<VisualResult>): VisualResult => ({
  title: { ar: '', en: '' },
  visualType: 'CARD',
  measures: [],
  groupBy: 'NONE',
  layoutColumn: 0,
  layoutRow: 0,
  layoutWidth: 3,
  layoutHeight: 3,
  groups: [],
  ...overrides,
});

const ON_TIME = 'UPDATE_REQUEST.ON_TIME';
const ON_TIME_SHARE: TableColumn = { kind: 'FIELD', key: ON_TIME, aggregation: 'SHARE_TRUE' };
const VALUE: TableColumn = { kind: 'MEASURE', key: 'VALUE_SAR', aggregation: null };
const PROJECTS: TableColumn = { kind: 'MEASURE', key: 'PROJECTS', aggregation: null };

/** A card of the share of update requests answered on time: 88.89%, as the API calculates it to two places. */
const shareCard = (formats?: FigureFormat[]): VisualResult =>
  visual({
    source: 'UPDATE_REQUESTS',
    values: [{ field: ON_TIME, aggregation: 'SHARE_TRUE' }],
    valueTypes: ['BOOLEAN'],
    groups: [group(null, [88.89])],
    ...(formats === undefined ? {} : { formats }),
  });

const valueCard = (formats?: FigureFormat[]): VisualResult =>
  visual({
    measures: ['VALUE_SAR'],
    groups: [group(null, [64_553_236_526.17])],
    ...(formats === undefined ? {} : { formats }),
  });

function draw(body: ReactNode, language: Language = 'en') {
  return render(
    <I18nProvider initialLanguage={language}>
      <MemoryRouter>{body}</MemoryRouter>
    </I18nProvider>,
  );
}

const cardFigure = () => plain(document.querySelector('.home__tile-value')?.textContent);

describe("a card's figure", () => {
  test('reads as its type says with no format: a share to one place, an amount compact', () => {
    const share = draw(<VisualBody visual={shareCard()} />);
    expect(cardFigure()).toBe('88.9%');
    share.unmount();

    draw(<VisualBody visual={valueCard()} />);
    expect(cardFigure()).toBe('64.6 billion SAR');
  });

  test.each([
    [{ style: 'PERCENT', decimals: 0 }, '89%'],
    [{ style: 'PERCENT', decimals: 2 }, '88.89%'],
    [{ style: 'PERCENT' }, '88.9%'],
    [{ decimals: 2 }, '88.89%'],
    [{ style: 'DECIMAL_NUMBER' }, '88.89'],
    [{ style: 'WHOLE_NUMBER' }, '89'],
  ] as const)('a share of yes formatted %o reads %s', (format, words) => {
    draw(<VisualBody visual={shareCard([{ figure: ON_TIME_SHARE, ...format }])} />);
    expect(cardFigure()).toBe(words);
  });

  test('an amount reads in the units and places chosen, in both languages', () => {
    const millions: FigureFormat[] = [
      { figure: VALUE, style: 'CURRENCY', decimals: 2, units: 'MILLIONS' },
    ];
    const english = draw(<VisualBody visual={valueCard(millions)} />);
    expect(cardFigure()).toBe('64,553.24 million SAR');
    english.unmount();

    const arabic = draw(<VisualBody visual={valueCard(millions)} />, 'ar');
    expect(cardFigure()).toBe('64,553.24 مليون ريال');
    arabic.unmount();

    draw(<VisualBody visual={valueCard()} />);
    expect(cardFigure()).toBe('64.6 billion SAR');
  });

  test('a format for a figure the card does not draw changes nothing', () => {
    draw(<VisualBody visual={valueCard([{ figure: PROJECTS, style: 'DECIMAL_NUMBER' }])} />);
    expect(cardFigure()).toBe('64.6 billion SAR');
  });
});

describe('the note under a figure of records', () => {
  // 15 Dec 2026: the gauge of update requests read "8 of 4 projects have a value": eight requests of four projects.
  const requests = { ...group(null, [50]), projects: 4, records: 8, measured: 8 };

  test.each(['GAUGE', 'CARD'] as const)('a %s counts the requests, not their projects', (type) => {
    draw(<VisualBody visual={{ ...shareCard(), visualType: type, groups: [requests] }} />);
    expect(plain([...document.querySelectorAll('.insights__coverage')].at(-1)?.textContent)).toBe(
      '8 of 8 requests have a value',
    );
  });

  test('a gauge of projects still counts projects', () => {
    draw(
      <VisualBody
        visual={visual({
          visualType: 'GAUGE',
          values: [{ field: 'PROJECT.HAS_PLAN', aggregation: 'SHARE_TRUE' }],
          valueTypes: ['BOOLEAN'],
          groups: [{ ...group(null, [50]), projects: 9, measured: 7 }],
        })}
      />,
    );
    expect(plain(document.querySelector('.insights__coverage')?.textContent)).toBe(
      '7 of 9 projects have a value',
    );
  });
});

describe("a chart's figures", () => {
  const bar = (formats?: FigureFormat[]): VisualResult =>
    visual({
      visualType: 'BAR',
      measures: ['PROJECTS'],
      groupBy: 'SECTOR',
      layoutWidth: 6,
      layoutHeight: 5,
      groups: [group('Health', [12]), group('Transport', [7])],
      ...(formats === undefined ? {} : { formats }),
    });
  const written = (words: string) =>
    screen.queryAllByText((content) => plain(content) === words).length;

  test('are written beside its bars as the format says', () => {
    const plainBar = draw(<VisualBody visual={bar()} />);
    expect(written('12')).toBeGreaterThan(0);
    expect(written('12.0')).toBe(0);
    plainBar.unmount();

    draw(<VisualBody visual={bar([{ figure: PROJECTS, style: 'DECIMAL_NUMBER', decimals: 1 }])} />);
    expect(written('12.0')).toBeGreaterThan(0);
    expect(written('7.0')).toBeGreaterThan(0);
    expect(written('12')).toBe(0);
  });
});

describe("a column chart's value axis", () => {
  const PLANNED: TableColumn = { kind: 'MEASURE', key: 'AVERAGE_PLANNED', aggregation: null };
  const columns = (formats?: FigureFormat[]): VisualResult =>
    visual({
      visualType: 'COLUMN',
      measures: ['AVERAGE_PLANNED', 'AVERAGE_ACTUAL'],
      groupBy: 'SECTOR',
      layoutWidth: 6,
      layoutHeight: 5,
      groups: [group('Health', [62.5, 48.25]), group('Transport', [40, 31.5])],
      ...(formats === undefined ? {} : { formats }),
    });
  const ticks = () =>
    Array.from(document.querySelectorAll('.axis-chart__tick')).map((tick) =>
      plain(tick.textContent),
    );

  test('is written as its figures read: two percentages in %', () => {
    draw(<VisualBody visual={columns()} />);
    expect(ticks()).toContain('100%');
  });

  test("keeps its % when one figure only changes its decimal places, and takes the first figure's places", () => {
    draw(<VisualBody visual={columns([{ figure: PLANNED, decimals: 2 }])} />);
    expect(ticks()).toContain('100.00%');
    expect(ticks()).not.toContain('100');
  });

  test('is in plain numbers once its figures no longer read alike', () => {
    draw(<VisualBody visual={columns([{ figure: PLANNED, style: 'DECIMAL_NUMBER' }])} />);
    expect(ticks()).toContain('100');
    expect(ticks()).not.toContain('100%');
  });
});

describe("a table's cells", () => {
  const SECTOR: TableColumn = { kind: 'DIMENSION', key: 'SECTOR', aggregation: 'NONE' };
  const table = (formats?: FigureFormat[]): VisualResult =>
    visual({
      visualType: 'TABLE',
      columns: [SECTOR, PROJECTS, VALUE],
      showTotals: true,
      layoutWidth: 8,
      layoutHeight: 5,
      table: {
        columnTypes: ['ITEM', 'COUNT', 'SAR'],
        rows: [
          {
            projects: 12,
            projectId: null,
            cells: [
              { key: 'health', label: { ar: 'الصحة', en: 'Health' }, value: null },
              { key: null, label: null, value: 12 },
              { key: null, label: null, value: 1500.5 },
            ],
          },
        ],
        totals: [
          { key: null, label: null, value: null },
          { key: null, label: null, value: 12 },
          { key: null, label: null, value: 1500.5 },
        ],
        truncated: false,
      },
      ...(formats === undefined ? {} : { formats }),
    });
  const cells = () =>
    Array.from(document.querySelectorAll('tbody tr:first-child td, tfoot td')).map((cell) =>
      plain(cell.textContent),
    );

  test('read as their column says with no format', () => {
    draw(<VisualBody visual={table()} />);
    expect(cells()).toEqual(expect.arrayContaining(['12', '1,501 SAR']));
  });

  test("read as each column's format says, in the rows and the totals", () => {
    draw(
      <VisualBody
        visual={table([
          { figure: VALUE, style: 'CURRENCY', decimals: 2, units: 'NONE' },
          { figure: PROJECTS, style: 'DECIMAL_NUMBER', decimals: 1 },
        ])}
      />,
    );
    const drawn = cells();
    expect(drawn.filter((words) => words === '1,500.50 SAR')).toHaveLength(2);
    expect(drawn.filter((words) => words === '12.0')).toHaveLength(2);
    expect(drawn).not.toContain('1,501 SAR');
  });
});
