import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';

import { translate } from '@/shared/i18n/i18n.ts';
import { dashboardView, withDashboards } from '@/test/dashboardFixtures.ts';
import { sessionFor } from '@/test/identityAccessFixtures.ts';
import { type MockApi, mockApi } from '@/test/mockApi.ts';
import { designFieldsFixture } from '@/test/portfolioInsightFixtures.ts';
import { withProjectLookups } from '@/test/projectFixtures.ts';
import { renderApp } from '@/test/renderApp.tsx';

import {
  type DesignView,
  type FigureFormat,
  type TableCell,
  type Visual,
  type VisualGroup,
  type VisualResult,
  type VisualType,
} from './designApi.ts';

// A figure's number format on every visual (13 Dec 2026, as Power BI's Format): the "123" on a figure's chip sets how it is written — whole
// number, decimal number, percentage or currency, its decimal places and its display units. These tests hold the designer to what it sends and
// to what the visual then reads; the controls are found by role and by the words the resources give.

const en = (key: string, params?: Record<string, string | number>) => translate('en', key, params);
const plain = (text: string | null | undefined) =>
  (text ?? '')
    .replace(/[⁨⁩\u00a0]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const DESIGNER = '/dashboards/design';
const NOTHING_SAVED: DesignView = { isStandard: true, updatedAt: null, visuals: [] };

/** The figure the mocked API answers for every value, measure and calculated cell. */
const FIGURE = 1_234_567.891;
const PROJECTS = en('dashboards.designer.measure.PROJECTS');
const PROJECTS_FIGURE = { kind: 'MEASURE', key: 'PROJECTS', aggregation: null } as const;

function present<T>(value: T | null | undefined, what = 'The element'): T {
  if (value === null || value === undefined) {
    throw new Error(`${what} is not there`);
  }
  return value;
}

function visualsSent(body: unknown): Visual[] {
  return (body as { visuals: Visual[] }).visuals;
}

/** What the mocked API answers for a visual: one group with FIGURE per value or measure; a column table one row, FIGURE in each calculated cell. */
function calculated({ children: _children, ...visual }: Visual): VisualResult {
  const columns = visual.columns ?? [];
  if (visual.visualType === 'TABLE' && columns.length > 0) {
    const cells: TableCell[] = columns.map((column) =>
      column.aggregation === 'NONE'
        ? { key: 'HEALTH', label: { ar: 'الصحة', en: 'Health' }, value: null }
        : { key: null, label: null, value: FIGURE },
    );
    return {
      ...visual,
      groups: [],
      table: {
        columnTypes: columns.map((column) => (column.aggregation === 'NONE' ? 'ITEM' : 'COUNT')),
        rows: [{ projects: 3, projectId: null, cells }],
        totals: null,
        truncated: false,
      },
    };
  }
  const group: VisualGroup = {
    key: null,
    label: null,
    projects: 3,
    measured: 3,
    valueEntered: 3,
    values: Array.from({ length: visual.values?.length ?? visual.measures.length }, () => FIGURE),
    onPlan: null,
  };
  return { ...visual, groups: [group] };
}

/** The designer's API: the design saved (none unless given), the fields, and a preview and a save that echo the visuals sent with figures. */
function designerApi(saved: DesignView = NOTHING_SAVED): MockApi {
  const api = mockApi();
  withProjectLookups(api);
  withDashboards(api, { views: { PORTFOLIO: dashboardView('PORTFOLIO') } });
  const echo = (request: { body: unknown }) => ({
    body: {
      isStandard: false,
      updatedAt: null,
      visuals: visualsSent(request.body).map(calculated),
    },
  });
  return api
    .on('GET', /^\/portfolio-insights\/design$/, { body: saved })
    .on('GET', /^\/portfolio-insights\/design\/fields$/, { body: designFieldsFixture() })
    .on('POST', /^\/portfolio-insights\/design\/preview$/, echo)
    .on('PUT', /^\/portfolio-insights\/design$/, echo);
}

const session = () => sessionFor(['R02']);
const settings = () => screen.getByRole('region', { name: en('dashboards.designer.properties') });
const pane = () => within(settings());

async function addVisual(user: ReturnType<typeof userEvent.setup>, type: VisualType) {
  await screen.findByRole('heading', { level: 1, name: en('dashboards.designer.title') });
  const tile = await waitFor(() => {
    const button = screen.getByRole('button', { name: en(`dashboards.designer.type.${type}`) });
    expect(button.hasAttribute('disabled')).toBe(false);
    return button;
  });
  await user.click(tile);
}

function lastPreviewed(mock: MockApi): Visual | undefined {
  const previews = mock.requestsTo('POST', /^\/portfolio-insights\/design\/preview$/);
  return visualsSent(previews.at(-1)?.body ?? { visuals: [] }).at(-1);
}

async function formatsSent(mock: MockApi, expected: FigureFormat[] | undefined) {
  await waitFor(() => {
    expect(lastPreviewed(mock)?.formats).toEqual(expected);
  });
}

/** Presses Save once the design has a change to save, and gives the visuals the `nth` save sent. */
async function savedVisuals(
  mock: MockApi,
  user: ReturnType<typeof userEvent.setup>,
  nth = 1,
): Promise<Visual[]> {
  const save = screen.getByRole<HTMLButtonElement>('button', {
    name: en('dashboards.designer.save'),
  });
  await waitFor(() => {
    expect(save.disabled).toBe(false);
  });
  await user.click(save);
  await waitFor(() => {
    expect(mock.requestsTo('PUT', /^\/portfolio-insights\/design$/)).toHaveLength(nth);
  });
  return visualsSent(mock.requestsTo('PUT', /^\/portfolio-insights\/design$/)[nth - 1]?.body);
}

const named = (words: string) => (name: string) => plain(name) === plain(words);

/** The "123" of a figure's chip, whether or not its format is changed. */
const formatButton = (field: string) =>
  pane().queryByRole<HTMLButtonElement>('button', {
    name: (name) =>
      named(en('dashboards.designer.figureFormat.label', { field }))(name) ||
      named(en('dashboards.designer.figureFormat.labelSet', { field }))(name),
  });

/** The format's fields under the chip, once its "123" is pressed. */
const formatPanel = (field: string) =>
  pane().queryByRole('group', {
    name: (name) =>
      named(en('dashboards.designer.figureFormat.label', { field }))(name) ||
      named(en('dashboards.designer.figureFormat.labelSet', { field }))(name),
  });

const select = (field: string, label: 'style' | 'decimals' | 'units') =>
  within(present(formatPanel(field), 'The format panel')).queryByRole<HTMLSelectElement>(
    'combobox',
    { name: en(`dashboards.designer.figureFormat.${label}`) },
  );

const optionValues = (element: HTMLSelectElement | null) =>
  Array.from(present(element, 'The select').options).map((option) => option.value);

/** Whether the canvas writes `words` somewhere: a card's figure, a table's cell. */
async function reads(words: string) {
  await waitFor(() => {
    expect(
      screen.queryAllByText((content) => plain(content) === words).length,
      `"${words}" on the canvas`,
    ).toBeGreaterThan(0);
  });
}

const typeSelect = () =>
  pane().getByRole('combobox', { name: en('dashboards.designer.typeLabel') });

/** The values box's picker: the select whose options are the Portfolio figures and the fields. */
function valuePicker(): HTMLSelectElement {
  return present(
    pane()
      .getAllByRole<HTMLSelectElement>('combobox')
      .find((candidate) =>
        Array.from(candidate.options).some((option) => option.value.startsWith('measure:')),
      ),
    'The values picker',
  );
}

describe("a figure's number format, on every visual (13 Dec 2026)", () => {
  test("a card's figure is written as a currency, with its decimal places and display units", async () => {
    const mock = designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await addVisual(user, 'CARD');

    // Untouched: the figure as its type says, and nothing of a format sent.
    await reads('1234567.891');
    expect(lastPreviewed(mock)).not.toHaveProperty('formats');
    const button = present(formatButton(PROJECTS), 'The format button');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(formatPanel(PROJECTS)).toBeNull();

    await user.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(optionValues(select(PROJECTS, 'style'))).toEqual([
      '',
      'WHOLE_NUMBER',
      'DECIMAL_NUMBER',
      'PERCENT',
      'CURRENCY',
    ]);
    // Automatic: the places may be chosen alone ("Auto" is the type's own); display units need a style.
    expect(optionValues(select(PROJECTS, 'decimals'))).toEqual(['', '0', '1', '2']);
    expect(select(PROJECTS, 'units')).toBeNull();

    // Currency: two places and, with no units chosen, a million or more in millions.
    await user.selectOptions(present(select(PROJECTS, 'style')), 'CURRENCY');
    await formatsSent(mock, [{ figure: PROJECTS_FIGURE, style: 'CURRENCY' }]);
    await reads('1.23 million SAR');
    expect(select(PROJECTS, 'decimals')?.value).toBe('2');
    expect(optionValues(select(PROJECTS, 'decimals'))).toEqual(['0', '1', '2']);
    expect(optionValues(select(PROJECTS, 'units'))).toEqual([
      '',
      'NONE',
      'THOUSANDS',
      'MILLIONS',
      'BILLIONS',
    ]);
    expect(plain(settings().textContent)).toContain(
      plain(en('dashboards.designer.figureFormat.unitsHint')),
    );

    await user.selectOptions(present(select(PROJECTS, 'units')), 'NONE');
    await formatsSent(mock, [{ figure: PROJECTS_FIGURE, style: 'CURRENCY', units: 'NONE' }]);
    await reads('1,234,567.89 SAR');
    expect(plain(settings().textContent)).not.toContain(
      plain(en('dashboards.designer.figureFormat.unitsHint')),
    );

    await user.selectOptions(present(select(PROJECTS, 'decimals')), '0');
    await formatsSent(mock, [
      { figure: PROJECTS_FIGURE, style: 'CURRENCY', decimals: 0, units: 'NONE' },
    ]);
    await reads('1,234,568 SAR');

    await user.selectOptions(present(select(PROJECTS, 'units')), 'THOUSANDS');
    await reads('1,235 thousand SAR');
    // The button says the figure is no longer written as its type says.
    expect(present(formatButton(PROJECTS)).getAttribute('aria-label')).toBe(
      en('dashboards.designer.figureFormat.labelSet', { field: PROJECTS }),
    );
  });

  test('each format offers only what it takes; Automatic takes the format away', async () => {
    const mock = designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await addVisual(user, 'CARD');
    await user.click(present(formatButton(PROJECTS), 'The format button'));

    // A percentage: the figure with its sign, one place until another is chosen, no display units.
    await user.selectOptions(present(select(PROJECTS, 'style')), 'PERCENT');
    await formatsSent(mock, [{ figure: PROJECTS_FIGURE, style: 'PERCENT' }]);
    await reads('1,234,567.9%');
    expect(select(PROJECTS, 'decimals')?.value).toBe('1');
    expect(select(PROJECTS, 'units')).toBeNull();
    expect(plain(settings().textContent)).toContain(
      plain(en('dashboards.designer.figureFormat.percentHint')),
    );
    await user.selectOptions(present(select(PROJECTS, 'decimals')), '2');
    await formatsSent(mock, [{ figure: PROJECTS_FIGURE, style: 'PERCENT', decimals: 2 }]);
    await reads('1,234,567.89%');

    // A whole number: no places to choose, and the chosen ones are not sent.
    await user.selectOptions(present(select(PROJECTS, 'style')), 'WHOLE_NUMBER');
    await formatsSent(mock, [{ figure: PROJECTS_FIGURE, style: 'WHOLE_NUMBER' }]);
    await reads('1 million');
    expect(select(PROJECTS, 'decimals')).toBeNull();
    await user.selectOptions(present(select(PROJECTS, 'units')), 'NONE');
    await reads('1,234,568');

    // A decimal number: two places.
    await user.selectOptions(present(select(PROJECTS, 'style')), 'DECIMAL_NUMBER');
    await formatsSent(mock, [{ figure: PROJECTS_FIGURE, style: 'DECIMAL_NUMBER', units: 'NONE' }]);
    await reads('1,234,567.89');

    // Automatic with the places alone: the figure as its type says, to one place.
    await user.selectOptions(present(select(PROJECTS, 'style')), '');
    await waitFor(() => {
      expect(lastPreviewed(mock)).not.toHaveProperty('formats');
    });
    await reads('1234567.891');
    expect(present(formatButton(PROJECTS)).getAttribute('aria-label')).toBe(
      en('dashboards.designer.figureFormat.label', { field: PROJECTS }),
    );
    await user.selectOptions(present(select(PROJECTS, 'decimals')), '1');
    await formatsSent(mock, [{ figure: PROJECTS_FIGURE, decimals: 1 }]);
    await reads('1,234,567.9');
    await user.selectOptions(present(select(PROJECTS, 'decimals')), '');
    await waitFor(() => {
      expect(lastPreviewed(mock)).not.toHaveProperty('formats');
    });
  });

  test("a table's calculated column has its format on its chip; a column that groups the rows by a name has none", async () => {
    const mock = designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    // A new table: the sector, Don't summarize, and its projects.
    await addVisual(user, 'TABLE');
    await reads('1234567.891');

    expect(formatButton(en('dashboards.designer.groupBy.SECTOR'))).toBeNull();
    await user.click(present(formatButton(PROJECTS), "The Projects column's format button"));
    await user.selectOptions(present(select(PROJECTS, 'style')), 'DECIMAL_NUMBER');
    await formatsSent(mock, [{ figure: PROJECTS_FIGURE, style: 'DECIMAL_NUMBER' }]);
    await reads('1.23 million');

    await user.selectOptions(present(select(PROJECTS, 'units')), 'NONE');
    await formatsSent(mock, [{ figure: PROJECTS_FIGURE, style: 'DECIMAL_NUMBER', units: 'NONE' }]);
    await reads('1,234,567.89');
    expect(lastPreviewed(mock)).toMatchObject({ visualType: 'TABLE' });
  });

  test('a format stays with its figure through a change of type, and goes when another figure takes its place', async () => {
    const mock = designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    // A bar chart draws one figure: its projects by sector.
    await addVisual(user, 'BAR');
    await user.click(present(formatButton(PROJECTS), 'The format button'));
    await user.selectOptions(present(select(PROJECTS, 'style')), 'DECIMAL_NUMBER');
    const format: FigureFormat[] = [{ figure: PROJECTS_FIGURE, style: 'DECIMAL_NUMBER' }];
    await formatsSent(mock, format);

    // As a table the same figure is a column, written the same way; as a card it is the card's figure.
    await user.selectOptions(typeSelect(), 'TABLE');
    await waitFor(() => {
      expect(lastPreviewed(mock)).toMatchObject({ visualType: 'TABLE', formats: format });
    });
    await reads('1.23 million');
    await user.selectOptions(typeSelect(), 'CARD');
    await waitFor(() => {
      expect(lastPreviewed(mock)).toMatchObject({ visualType: 'CARD', formats: format });
    });
    await reads('1.23 million');
    await user.selectOptions(typeSelect(), 'BAR');
    await waitFor(() => {
      expect(lastPreviewed(mock)).toMatchObject({ visualType: 'BAR', formats: format });
    });

    // Total value in its place is another figure: it starts as its type says.
    await user.click(
      pane().getByRole('button', {
        name: named(en('dashboards.designer.replaceValue', { field: PROJECTS })),
      }),
    );
    await user.selectOptions(valuePicker(), 'measure:VALUE_SAR');
    await waitFor(() => {
      expect(lastPreviewed(mock)).toMatchObject({ measures: ['VALUE_SAR'] });
      expect(lastPreviewed(mock)).not.toHaveProperty('formats');
    });
    expect(
      present(formatButton(en('dashboards.designer.measure.VALUE_SAR'))).getAttribute('aria-label'),
    ).toBe(
      en('dashboards.designer.figureFormat.label', {
        field: en('dashboards.designer.measure.VALUE_SAR'),
      }),
    );
  });
});

const CARD_TITLE = 'All projects';

/** A design saved with one card of the projects figure, written by `formats` (as its type says when null). */
function savedCard(formats: FigureFormat[] | null): DesignView {
  const card: Visual = {
    title: { ar: CARD_TITLE, en: CARD_TITLE },
    visualType: 'CARD',
    measures: ['PROJECTS'],
    groupBy: 'NONE',
    layoutColumn: 0,
    layoutRow: 0,
    layoutWidth: 4,
    layoutHeight: 3,
    ...(formats === null ? {} : { formats }),
  };
  return { isStandard: false, updatedAt: '2026-12-13T09:00:00Z', visuals: [calculated(card)] };
}

/** Opens the saved card's settings, unless they are open. */
async function editCard(user: ReturnType<typeof userEvent.setup>) {
  const edit = await screen.findByRole('button', {
    name: named(en('dashboards.designer.editVisual', { title: CARD_TITLE })),
  });
  if (edit.getAttribute('aria-pressed') !== 'true') {
    await user.click(edit);
  }
}

describe('a format saved with the design (13 Dec 2026)', () => {
  const thousands: FigureFormat[] = [
    { figure: PROJECTS_FIGURE, style: 'CURRENCY', decimals: 0, units: 'THOUSANDS' },
  ];

  test('writes the figure on the dashboard', async () => {
    designerApi(savedCard(thousands));
    renderApp({ path: '/dashboards?dashboard=PORTFOLIO', session: session() });

    await screen.findByRole('heading', { level: 3, name: CARD_TITLE });
    await reads('1,235 thousand SAR');
  });

  test('is read back in the designer: on the figure, in its fields, and in the next save', async () => {
    const mock = designerApi(savedCard(thousands));
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await screen.findByRole('heading', { level: 1, name: en('dashboards.designer.title') });
    await reads('1,235 thousand SAR');

    await editCard(user);
    const button = present(formatButton(PROJECTS), 'The format button');
    expect(button.getAttribute('aria-label')).toBe(
      en('dashboards.designer.figureFormat.labelSet', { field: PROJECTS }),
    );
    await user.click(button);
    expect(select(PROJECTS, 'style')?.value).toBe('CURRENCY');
    expect(select(PROJECTS, 'decimals')?.value).toBe('0');
    expect(select(PROJECTS, 'units')?.value).toBe('THOUSANDS');

    // One of its fields changed and the design saved: the rest of the format goes with it.
    await user.selectOptions(present(select(PROJECTS, 'units')), 'NONE');
    await reads('1,234,568 SAR');
    expect((await savedVisuals(mock, user))[0]?.formats).toEqual([
      { figure: PROJECTS_FIGURE, style: 'CURRENCY', decimals: 0, units: 'NONE' },
    ]);
  });

  test('stays on its figure once the design is saved, and goes with the save after', async () => {
    const mock = designerApi(savedCard(null));
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await editCard(user);
    await user.click(present(formatButton(PROJECTS), 'The format button'));
    await user.selectOptions(present(select(PROJECTS, 'style')), 'PERCENT');
    await reads('1,234,567.9%');
    expect((await savedVisuals(mock, user))[0]?.formats).toEqual([
      { figure: PROJECTS_FIGURE, style: 'PERCENT' },
    ]);
    await screen.findByText(en('dashboards.designer.saved'));

    // The saved design is the designer's again: the figure reads as it was saved, and its format is there to change.
    await reads('1,234,567.9%');
    await editCard(user);
    const button = present(formatButton(PROJECTS), 'The format button');
    expect(button.getAttribute('aria-label')).toBe(
      en('dashboards.designer.figureFormat.labelSet', { field: PROJECTS }),
    );
    if (formatPanel(PROJECTS) === null) {
      await user.click(button);
    }
    await user.selectOptions(present(select(PROJECTS, 'decimals')), '2');
    await reads('1,234,567.89%');
    expect((await savedVisuals(mock, user, 2))[0]?.formats).toEqual([
      { figure: PROJECTS_FIGURE, style: 'PERCENT', decimals: 2 },
    ]);
  });
});
