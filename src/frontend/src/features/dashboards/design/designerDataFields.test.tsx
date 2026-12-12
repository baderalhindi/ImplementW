import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';

import { labelOfValue } from '@/features/dashboards/presentation.ts';
import { sarCompact } from '@/shared/format/money.ts';
import { translate } from '@/shared/i18n/i18n.ts';
import { dashboardView, withDashboards } from '@/test/dashboardFixtures.ts';
import { sessionFor } from '@/test/identityAccessFixtures.ts';
import { type MockApi, mockApi, problem } from '@/test/mockApi.ts';
import { AGGREGATIONS_OF, designFieldsFixture, FIELD } from '@/test/portfolioInsightFixtures.ts';
import { withProjectLookups } from '@/test/projectFixtures.ts';
import { calculationButtons, calculationsOf, chooseCalculation } from '@/test/calculationMenu.ts';
import { renderApp } from '@/test/renderApp.tsx';

import {
  type DesignView,
  type FieldAggregation,
  type Visual,
  type VisualGroup,
  type VisualResult,
  type VisualType,
} from './designApi.ts';

// The designer's data fields (18 Nov 2026, docs/architecture/dashboard-designer-data-fields.md): the Portfolio Manager picks any governed field
// with a calculation, groups by a status field and filters per visual. These tests hold the designer to the contract's API shapes and rules; the
// controls are found by role and by the names the contract gives (field and source names from i18n), not by the markup.

const en = (key: string, params?: Record<string, string | number>) => translate('en', key, params);
const plain = (text: string | null | undefined) => (text ?? '').replace(/[⁨⁩]/g, '');
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const DESIGNER = '/dashboards/design';
const DASHBOARD = '/dashboards?dashboard=PORTFOLIO';
const FIELDS = designFieldsFixture().fields;

function present<T>(value: T | null | undefined, what = 'The element'): T {
  if (value === null || value === undefined) {
    throw new Error(`${what} is not there`);
  }
  return value;
}

function descriptor(key: string) {
  return present(
    FIELDS.find((field) => field.key === key),
    key,
  );
}

/** A field's English name: dashboards.designer.field.<PROJECTION_CODE with "." → "_">.<FIELD_CODE>. */
function fieldName(key: string): string {
  const { projectionCode, fieldCode } = descriptor(key);
  return en(`dashboards.designer.field.${projectionCode.replace('.', '_')}.${fieldCode}`);
}

/** A source's English name: dashboards.designer.fieldSource.<PROJECTION_CODE with "." → "_">. */
function sourceName(projectionCode: string): string {
  return en(`dashboards.designer.fieldSource.${projectionCode.replace('.', '_')}`);
}

/** The projections of the fixture, in the register's order. */
const SOURCES = [...new Set(FIELDS.map((field) => field.projectionCode))];

/** What the mocked API calculates for a visual: one group, a figure per value (or measure). */
function calculated({ children: _children, ...visual }: Visual): VisualResult {
  // These designs hold no container, so a result has no children.
  const entries = visual.values?.length ?? visual.measures.length;
  const group: VisualGroup = {
    key: null,
    label: null,
    projects: 3,
    measured: 3,
    valueEntered: 3,
    values: Array.from({ length: entries }, () => 1),
    onPlan: null,
  };
  return { ...visual, groups: visual.visualType === 'SECTION' ? [] : [group] };
}

function visualsSent(body: unknown): Visual[] {
  return (body as { visuals: Visual[] }).visuals;
}

const NOTHING_SAVED: DesignView = { isStandard: true, updatedAt: null, visuals: [] };

/**
 * The designer's API: the design read (nothing saved, unless a test gives one), the fields, and a preview and a save that echo the visuals
 * sent with figures. With `figures`, the preview answers each visual with the saved design's own groups, so a test reads them in the designer too.
 */
function designerApi(
  design: DesignView = NOTHING_SAVED,
  figures = false,
  fieldsReadable = true,
): MockApi {
  const api = mockApi();
  withProjectLookups(api);
  withDashboards(api, { views: { PORTFOLIO: dashboardView('PORTFOLIO') } });
  const answer = (visuals: Visual[]): VisualResult[] =>
    visuals.map((visual, index) =>
      figures
        ? { ...calculated(visual), groups: design.visuals[index]?.groups ?? [] }
        : calculated(visual),
    );
  api
    .on('GET', /^\/portfolio-insights\/design$/, { body: design })
    .on(
      'GET',
      /^\/portfolio-insights\/design\/fields$/,
      fieldsReadable ? { body: designFieldsFixture() } : problem(403, 'PERMISSION_DENIED'),
    )
    .on('POST', /^\/portfolio-insights\/design\/preview$/, (request) => ({
      body: { isStandard: false, updatedAt: null, visuals: answer(visualsSent(request.body)) },
    }))
    .on('PUT', /^\/portfolio-insights\/design$/, (request) => ({
      body: {
        isStandard: false,
        updatedAt: '2026-11-18T09:00:00Z',
        visuals: answer(visualsSent(request.body)),
      },
    }));
  return api;
}

const session = () => sessionFor(['R02']);

/** The settings pane of the selected visual, where the Data panel is. */
const settings = () => screen.getByRole('region', { name: en('dashboards.designer.properties') });

/** Places a new visual from the gallery; the designer selects it, so its settings open. A line's tile waits for the fields. */
async function addVisual(user: ReturnType<typeof userEvent.setup>, type: VisualType) {
  await screen.findByRole('heading', { level: 1, name: en('dashboards.designer.title') });
  const tile = await waitFor(() => {
    const button = screen.getByRole('button', { name: en(`dashboards.designer.type.${type}`) });
    expect(button.hasAttribute('disabled')).toBe(false);
    return button;
  });
  await user.click(tile);
}

/** The values box's picker (9 Dec 2026): the select whose options are the Portfolio figures and the fields, after "Add data fields here". */
function valuePicker(): HTMLSelectElement {
  return present(
    within(settings())
      .getAllByRole('combobox')
      .filter((element): element is HTMLSelectElement => element instanceof HTMLSelectElement)
      .find((select) =>
        Array.from(select.options).some(
          (option) => option.value.startsWith('field:') || option.value.startsWith('measure:'),
        ),
      ),
    'The values picker',
  );
}

/** A box of one value shows a chip (11 Dec 2026): its × brings the picker back to choose another in its place. */
async function openValuePicker(user: ReturnType<typeof userEvent.setup>) {
  const replace = within(settings()).queryAllByRole('button', {
    name: new RegExp(
      `^${escaped(en('dashboards.designer.replaceValue', { field: 'FIELD' })).replace('FIELD', '.+')}$`,
    ),
  });
  if (replace[0] !== undefined) {
    await user.click(replace[0]);
  }
  return valuePicker();
}

/** A field's option in the values picker, or null when it is not offered. */
const fieldOption = (key: string) =>
  Array.from(valuePicker().options).find((option) => option.value === `field:${key}`) ?? null;

async function chooseField(user: ReturnType<typeof userEvent.setup>, key: string) {
  await openValuePicker(user);
  await waitFor(() => present(fieldOption(key), `An option for ${key}`));
  await user.selectOptions(valuePicker(), `field:${key}`);
}

/** The names of the values in the visual's boxes. */
const chosenNames = () =>
  Array.from(settings().querySelectorAll('.designer-data__value-name')).map((name) =>
    plain(name.textContent),
  );

const optionValues = (select: HTMLSelectElement) =>
  Array.from(select.options).map((option) => option.value);

/** The chosen values' calculation menus (11 Dec 2026): the ⌄ on each value's chip. */
const calculationMenus = () => calculationButtons(settings());

/** Picks a field in a select, by its key as the option's value or by its name as the option's words. */
async function selectField(
  user: ReturnType<typeof userEvent.setup>,
  select: HTMLElement,
  key: string,
) {
  const options = Array.from((select as HTMLSelectElement).options);
  const option =
    options.find((candidate) => candidate.value === key) ??
    options.find((candidate) => plain(candidate.textContent).includes(fieldName(key)));
  await user.selectOptions(select, present(option, `An option for ${key}`));
}

/** The visual being designed as the last preview sent it: the design starts empty, so it is the only one. */
function lastPreviewed(api: MockApi): Visual | undefined {
  const previews = api.requestsTo('POST', /^\/portfolio-insights\/design\/preview$/);
  return visualsSent(previews.at(-1)?.body ?? { visuals: [] }).at(-1);
}

async function previewed(api: MockApi, expected: Partial<Visual>) {
  await waitFor(() => {
    expect(lastPreviewed(api)).toMatchObject(expected);
  });
}

describe('the values picker (9 Dec 2026)', () => {
  test('offers the portfolio figures first, then each field under its own source', async () => {
    designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await addVisual(user, 'COLUMN');
    await waitFor(() => present(fieldOption(FIELD.ACTUAL_EXPENDITURE)));

    const groups = Array.from(valuePicker().querySelectorAll('optgroup'));
    expect(groups[0]?.label).toBe(en('dashboards.designer.portfolioFigures'));
    SOURCES.forEach((source) => {
      const group = present(
        groups.find((one) => one.label.startsWith(sourceName(source))),
        `The group of ${source}`,
      );
      FIELDS.filter((field) => field.projectionCode === source).forEach((field) => {
        expect(fieldOption(field.key)?.parentElement, `${field.key} in its source`).toBe(group);
      });
    });
  });

  test('a field already drawn is not offered again', async () => {
    designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await addVisual(user, 'COLUMN');
    await chooseField(user, FIELD.ACTUAL_EXPENDITURE);
    await waitFor(() => {
      expect(fieldOption(FIELD.ACTUAL_EXPENDITURE)).toBeNull();
    });
    expect(chosenNames()).toContain(plain(fieldName(FIELD.ACTUAL_EXPENDITURE)));
  });
});

describe('a value from a field', () => {
  test('starts with its type’s first calculation and replaces the fixed figures', async () => {
    const api = designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await addVisual(user, 'BAR');
    await chooseField(user, FIELD.ACTUAL_EXPENDITURE);

    await previewed(api, {
      visualType: 'BAR',
      measures: [],
      values: [{ field: FIELD.ACTUAL_EXPENDITURE, aggregation: present(AGGREGATIONS_OF.SAR[0]) }],
    });
    // The automatic title names the field ("Count of Actual expenditure to date").
    expect(plain(lastPreviewed(api)?.title.en)).toContain(fieldName(FIELD.ACTUAL_EXPENDITURE));
  });

  test("a card's note under its figure is shown until it is turned off, which is sent; a bar offers no such switch (11 Dec 2026)", async () => {
    const api = designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await addVisual(user, 'CARD');
    const note = await within(settings()).findByRole('checkbox', {
      name: en('dashboards.designer.showCoverage'),
    });
    expect((note as HTMLInputElement).checked).toBe(true);

    await user.click(note);
    await previewed(api, { visualType: 'CARD', showCoverage: false });
    await user.click(note);
    await waitFor(() => {
      expect(lastPreviewed(api)).not.toHaveProperty('showCoverage');
    });

    await addVisual(user, 'BAR');
    expect(
      within(settings()).queryByRole('checkbox', { name: en('dashboards.designer.showCoverage') }),
    ).toBeNull();
  });

  test("a donut's legend is shown until it is turned off, which is sent; a bar offers no such switch (1 Dec 2026)", async () => {
    const api = designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await addVisual(user, 'DONUT');
    const legend = await within(settings()).findByRole('checkbox', {
      name: en('dashboards.designer.showLegend'),
    });
    expect((legend as HTMLInputElement).checked).toBe(true);

    await user.click(legend);
    await previewed(api, { visualType: 'DONUT', showLegend: false });
    await user.click(legend);
    await waitFor(() => {
      expect(lastPreviewed(api)).not.toHaveProperty('showLegend');
    });

    await addVisual(user, 'BAR');
    expect(
      within(settings()).queryByRole('checkbox', { name: en('dashboards.designer.showLegend') }),
    ).toBeNull();
  });

  test('offers only the calculations its type allows: a percentage has no sum', async () => {
    const api = designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await addVisual(user, 'BAR');

    await chooseField(user, FIELD.ACTUAL_PERCENT);
    const percent = await waitFor(() => present(calculationMenus()[0], 'A calculation menu'));
    expect(await calculationsOf(user, percent)).toEqual(AGGREGATIONS_OF.PERCENT);
    expect(await calculationsOf(user, percent)).not.toContain('SUM');
    await chooseCalculation(user, percent, 'AVERAGE');
    await previewed(api, { values: [{ field: FIELD.ACTUAL_PERCENT, aggregation: 'AVERAGE' }] });

    // An amount may be summed.
    await chooseField(user, FIELD.ACTUAL_EXPENDITURE);
    await previewed(api, { values: [{ field: FIELD.ACTUAL_EXPENDITURE, aggregation: 'COUNT' }] });
    expect(await calculationsOf(user, present(calculationMenus()[0]))).toEqual(AGGREGATIONS_OF.SAR);
    await chooseCalculation(user, present(calculationMenus()[0]), 'SUM');
    await previewed(api, {
      values: [{ field: FIELD.ACTUAL_EXPENDITURE, aggregation: 'SUM' satisfies FieldAggregation }],
    });
  }, 15000);

  // A table takes columns instead (dashboard-designer-power-table.md); a column chart takes the most field values of the charts.
  test('a column chart takes up to three values, a bar one', async () => {
    const api = designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await addVisual(user, 'COLUMN');
    const four = [
      FIELD.APPROVED_BUDGET,
      FIELD.ACTUAL_EXPENDITURE,
      FIELD.FORECAST_AT_COMPLETION,
      FIELD.OPEN_RISKS,
    ];
    for (const key of four.slice(0, 3)) {
      await chooseField(user, key);
    }
    // The box is full: its picker takes no fourth.
    await waitFor(() => {
      expect(lastPreviewed(api)?.values?.map((value) => value.field)).toEqual(four.slice(0, 3));
    });
    expect(valuePicker().disabled).toBe(true);

    // A bar draws one: a second field takes the first one's place.
    await addVisual(user, 'BAR');
    await chooseField(user, FIELD.ACTUAL_EXPENDITURE);
    await chooseField(user, FIELD.OPEN_RISKS);
    await waitFor(() => {
      expect(lastPreviewed(api)?.values?.map((value) => value.field)).toEqual([FIELD.OPEN_RISKS]);
    });
  }, 15000);
});

describe('grouping and filters', () => {
  test('grouping by a status field sends the field, with no project grouping', async () => {
    const api = designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await addVisual(user, 'BAR');
    await chooseField(user, FIELD.ACTUAL_EXPENDITURE);

    // A bar chart groups on its Y-axis box (8 Dec 2026, the field wells).
    const groupBy = within(settings()).getByRole('combobox', {
      name: en('dashboards.designer.axisY'),
    });
    await selectField(user, groupBy, FIELD.OVERALL_HEALTH);
    await previewed(api, { groupField: FIELD.OVERALL_HEALTH, groupBy: 'NONE' });
  });

  test('a filter keeps the projects with a value ticked', async () => {
    const api = designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await addVisual(user, 'BAR');
    await chooseField(user, FIELD.ACTUAL_EXPENDITURE);

    await addFilter(user, FIELD.FINANCIAL_CONDITION, 'RED');
    await previewed(api, { filters: [{ field: FIELD.FINANCIAL_CONDITION, values: ['RED'] }] });
  });

  test('unticking a filter’s last value keeps the filter, which then filters nothing (12 Dec 2026)', async () => {
    const api = designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await addVisual(user, 'BAR');
    await chooseField(user, FIELD.ACTUAL_EXPENDITURE);
    await addFilter(user, FIELD.FINANCIAL_CONDITION, 'RED');
    await previewed(api, { filters: [{ field: FIELD.FINANCIAL_CONDITION, values: ['RED'] }] });

    const word = labelOfValue(
      descriptor(FIELD.FINANCIAL_CONDITION).projectionCode,
      'RED',
      null,
      'en',
      en,
    ).text;
    const red = within(settings()).getByRole<HTMLInputElement>('checkbox', {
      name: new RegExp(`^${escaped(word)}$`),
    });
    await user.click(red);
    await previewed(api, { filters: null });
    expect(red.isConnected && !red.checked).toBe(true);

    await user.click(red);
    await previewed(api, { filters: [{ field: FIELD.FINANCIAL_CONDITION, values: ['RED'] }] });
  });

  test('a visual of Portfolio figures takes filters too, and keeps them when it draws another figure (11 Dec 2026)', async () => {
    const api = designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await addVisual(user, 'BAR');
    await previewed(api, { visualType: 'BAR', measures: ['PROJECTS'] });

    await addFilter(user, FIELD.FINANCIAL_CONDITION, 'RED');
    const filtered = [{ field: FIELD.FINANCIAL_CONDITION, values: ['RED'] }];
    await previewed(api, { measures: ['PROJECTS'], filters: filtered });

    await addVisual(user, 'COLUMN');
    await previewed(api, { visualType: 'COLUMN' });
    await addFilter(user, FIELD.FINANCIAL_CONDITION, 'RED');
    await chooseField(user, FIELD.ACTUAL_EXPENDITURE);
    await previewed(api, { filters: filtered });
  });
});

/** Adds a filter on a CODE field and ticks one of its values. */
async function addFilter(user: ReturnType<typeof userEvent.setup>, key: string, value: string) {
  const pane = within(settings());
  const selectsBefore = pane.getAllByRole('combobox');
  await user.click(pane.getByRole('button', { name: /filter/i }));
  // The filter's field picker is the select the new filter brings.
  const picker = await waitFor(() =>
    present(
      within(settings())
        .getAllByRole('combobox')
        .find((select) => !selectsBefore.includes(select)),
      'The new filter’s field select',
    ),
  );
  await selectField(user, picker, key);
  const word = labelOfValue(descriptor(key).projectionCode, value, null, 'en', en).text;
  await user.click(
    await waitFor(() =>
      within(settings()).getByRole('checkbox', { name: new RegExp(`^${escaped(word)}$`) }),
    ),
  );
}

describe('saving', () => {
  test('sends the visual’s values, grouping field and filters as the preview did', async () => {
    const api = designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await addVisual(user, 'BAR');
    await chooseField(user, FIELD.ACTUAL_EXPENDITURE);
    await chooseCalculation(
      user,
      await waitFor(() => present(calculationMenus()[0], 'A calculation menu')),
      'SUM',
    );
    await selectField(
      user,
      within(settings()).getByRole('combobox', { name: en('dashboards.designer.axisY') }),
      FIELD.OVERALL_HEALTH,
    );
    await addFilter(user, FIELD.FINANCIAL_CONDITION, 'RED');
    const expected = {
      measures: [],
      values: [{ field: FIELD.ACTUAL_EXPENDITURE, aggregation: 'SUM' }],
      groupField: FIELD.OVERALL_HEALTH,
      groupBy: 'NONE',
      filters: [{ field: FIELD.FINANCIAL_CONDITION, values: ['RED'] }],
    } satisfies Partial<Visual>;
    await previewed(api, expected);

    await user.click(screen.getByRole('button', { name: en('dashboards.designer.save') }));
    await waitFor(() => {
      expect(api.requestsTo('PUT', /^\/portfolio-insights\/design$/)).toHaveLength(1);
    });
    const put = present(api.requestsTo('PUT', /^\/portfolio-insights\/design$/)[0]);
    expect(visualsSent(put.body).at(-1)).toMatchObject(expected);
    // The API takes `children` only on a container: no other visual sends any, not even [].
    expect(visualsSent(put.body).map((visual) => visual.children ?? null)).toEqual([null]);
  });
});

describe('a saved data visual', () => {
  const tableTitle = 'Money, progress and risks by health';
  const cardTitle = 'Projects with an expenditure';
  const group = (key: string | null, values: (number | null)[]): VisualGroup => ({
    key,
    label: null,
    projects: 4,
    measured: 3,
    valueEntered: 3,
    values,
    onPlan: null,
  });
  const saved: DesignView = {
    isStandard: false,
    updatedAt: '2026-11-18T09:00:00Z',
    visuals: [
      {
        title: { ar: cardTitle, en: cardTitle },
        visualType: 'CARD',
        measures: [],
        groupBy: 'NONE',
        layoutColumn: 0,
        layoutRow: 0,
        layoutWidth: 4,
        layoutHeight: 2,
        // A count of an amount field is a count, not an amount.
        values: [{ field: FIELD.ACTUAL_EXPENDITURE, aggregation: 'COUNT' }],
        valueTypes: ['SAR'],
        groups: [group(null, [7])],
      },
      {
        title: { ar: tableTitle, en: tableTitle },
        visualType: 'TABLE',
        measures: [],
        groupBy: 'NONE',
        layoutColumn: 0,
        layoutRow: 2,
        layoutWidth: 12,
        layoutHeight: 5,
        values: [
          { field: FIELD.ACTUAL_EXPENDITURE, aggregation: 'SUM' },
          { field: FIELD.ACTUAL_PERCENT, aggregation: 'AVERAGE' },
          { field: FIELD.OPEN_RISKS, aggregation: 'SUM' },
        ],
        groupField: FIELD.OVERALL_HEALTH,
        filters: null,
        // The API names each value's type, so the dashboard formats without the designer's field list.
        valueTypes: ['SAR', 'PERCENT', 'COUNT'],
        groups: [group('GREEN', [64553236.5, 55, 12]), group(null, [null, null, 0])],
      },
    ],
  };

  // A dashboard viewer may not read the designer's field list: the dashboard formats from the visual's own value types.
  test.each([
    ['on the dashboard', DASHBOARD, false],
    ['in the designer', DESIGNER, true],
  ])('draws each value in its type’s format %s', async (_where, path, fieldsReadable) => {
    designerApi(saved, true, fieldsReadable);
    renderApp({ path, session: session() });

    const table = await screen.findByRole('table', { name: tableTitle });
    const rows = within(table).getAllByRole('row');
    const green = present(
      rows.find((row) =>
        plain(row.textContent).includes(
          labelOfValue('PROGRESS.PROJECT_HEALTH_STATUS', 'GREEN', null, 'en', en).text,
        ),
      ),
      'The GREEN row',
    );
    const cells = within(green)
      .getAllByRole('cell')
      .map((cell) => plain(cell.textContent));
    expect(cells).toEqual([plain(sarCompact('64553236.5', en)), '55%', '12']);

    // The projects whose health is not revealed are "not set"; a sum with nothing revealed is not available, a count is 0.
    const notSet = present(
      rows.find((row) => plain(row.textContent).includes(en('dashboards.designer.notSet'))),
      'The not-set row',
    );
    const notAvailable = en('dashboards.insights.notAvailable');
    expect(
      within(notSet)
        .getAllByRole('cell')
        .map((cell) => plain(cell.textContent)),
    ).toEqual([notAvailable, notAvailable, '0']);

    const card = present(screen.getByText(cardTitle).closest('section'), 'The card');
    expect(plain(card.textContent)).toContain('7');
    expect(plain(card.textContent)).not.toContain(en('common.money.sar', { amount: '7' }));
  });
});

describe('more fields: yes/no, dates and figures over time', () => {
  const X_AXIS = en('dashboards.designer.axisX');
  /** The grouping's select, named after its box: a bar chart's Y-axis, a line's X-axis (8 Dec 2026, the field wells). */
  const groupBySelect = (box = en('dashboards.designer.axisY')) =>
    within(settings()).getByRole('combobox', { name: box });

  /** Adds a filter on `key` and ticks the value whose words are `word`. */
  async function addFilterTick(
    user: ReturnType<typeof userEvent.setup>,
    key: string,
    word: string,
  ) {
    const pane = within(settings());
    const selectsBefore = pane.getAllByRole('combobox');
    await user.click(pane.getByRole('button', { name: en('dashboards.designer.addFilter') }));
    const picker = await waitFor(() =>
      present(
        within(settings())
          .getAllByRole('combobox')
          .find((select) => !selectsBefore.includes(select)),
        'The new filter’s field select',
      ),
    );
    await selectField(user, picker, key);
    await user.click(
      await waitFor(() =>
        within(settings()).getByRole('checkbox', { name: new RegExp(`^${escaped(word)}$`) }),
      ),
    );
  }

  test('a yes/no field counts or shares its yeses, a gauge its share, and filters by Yes or No', async () => {
    const api = designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await addVisual(user, 'BAR');
    await chooseField(user, FIELD.IS_STRATEGIC);
    await previewed(api, { values: [{ field: FIELD.IS_STRATEGIC, aggregation: 'COUNT' }] });

    const calculation = await waitFor(() => present(calculationMenus()[0], 'A calculation menu'));
    expect(await calculationsOf(user, calculation)).toEqual([
      'COUNT',
      'COUNT_DISTINCT',
      'COUNT_TRUE',
      'SHARE_TRUE',
    ]);
    await chooseCalculation(user, calculation, 'COUNT_TRUE');
    await previewed(api, { values: [{ field: FIELD.IS_STRATEGIC, aggregation: 'COUNT_TRUE' }] });
    await chooseCalculation(user, present(calculationMenus()[0]), 'SHARE_TRUE');
    await previewed(api, { values: [{ field: FIELD.IS_STRATEGIC, aggregation: 'SHARE_TRUE' }] });

    await addFilterTick(user, FIELD.IS_STRATEGIC, en('dashboards.designer.yes'));
    await previewed(api, { filters: [{ field: FIELD.IS_STRATEGIC, values: ['TRUE'] }] });

    // A gauge draws a yes/no field as its share only.
    await addVisual(user, 'GAUGE');
    await chooseField(user, FIELD.IS_STRATEGIC);
    await previewed(api, {
      visualType: 'GAUGE',
      values: [{ field: FIELD.IS_STRATEGIC, aggregation: 'SHARE_TRUE' }],
    });
  }, 15000);

  test('grouping by a date field sends its unit, by month then by year; a date filter ticks years', async () => {
    const api = designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await addVisual(user, 'BAR');
    await chooseField(user, FIELD.ACTUAL_EXPENDITURE);

    await selectField(user, groupBySelect(), FIELD.PLANNED_END_DATE);
    await previewed(api, {
      groupBy: 'NONE',
      groupField: FIELD.PLANNED_END_DATE,
      groupDateUnit: 'MONTH',
    });

    const unit = within(settings()).getByRole('combobox', {
      name: en('dashboards.designer.dateUnitLabel'),
    });
    expect(optionValues(unit as HTMLSelectElement)).toEqual(['YEAR', 'MONTH']);
    await user.selectOptions(unit, 'YEAR');
    await previewed(api, { groupField: FIELD.PLANNED_END_DATE, groupDateUnit: 'YEAR' });

    // A status field takes no unit.
    await selectField(user, groupBySelect(), FIELD.OVERALL_HEALTH);
    await previewed(api, { groupField: FIELD.OVERALL_HEALTH });
    expect(lastPreviewed(api)?.groupDateUnit ?? null).toBeNull();

    const year = String(new Date().getUTCFullYear());
    await addFilterTick(user, FIELD.PLANNED_END_DATE, year);
    await previewed(api, { filters: [{ field: FIELD.PLANNED_END_DATE, values: [year] }] });
  }, 15000);

  test('a line from the gallery draws the published history, grouped by the period’s end by month', async () => {
    const api = designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await addVisual(user, 'LINE');

    // The history's source is marked as over time.
    await waitFor(() => {
      expect(chosenNames()).toContain(plain(fieldName(FIELD.HISTORY_ACTUAL_PERCENT)));
    });
    expect(
      Array.from((await openValuePicker(user)).querySelectorAll('optgroup')).some((group) =>
        group.label.includes(en('dashboards.designer.overTime')),
      ),
    ).toBe(true);
    await chooseField(user, FIELD.HISTORY_PLANNED_PERCENT);
    await selectField(user, groupBySelect(X_AXIS), FIELD.HISTORY_PERIOD_END);
    // A line groups by its fields only: no project attribute is offered.
    expect(optionValues(groupBySelect(X_AXIS) as HTMLSelectElement)).not.toContain('PORTFOLIO');

    await previewed(api, {
      visualType: 'LINE',
      measures: [],
      groupBy: 'NONE',
      values: [
        { field: FIELD.HISTORY_ACTUAL_PERCENT, aggregation: 'AVERAGE' },
        { field: FIELD.HISTORY_PLANNED_PERCENT, aggregation: 'COUNT' },
      ],
      groupField: FIELD.HISTORY_PERIOD_END,
      groupDateUnit: 'MONTH',
    });
    expect(lastPreviewed(api)?.filters ?? null).toBeNull();
  });

  test('a figure over time replaces the current values, and the panel says so', async () => {
    const api = designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await addVisual(user, 'COLUMN');
    await chooseField(user, FIELD.ACTUAL_EXPENDITURE);
    await previewed(api, { values: [{ field: FIELD.ACTUAL_EXPENDITURE, aggregation: 'COUNT' }] });

    await chooseField(user, FIELD.HISTORY_ACTUAL_PERCENT);
    expect(
      await within(settings()).findByText(en('dashboards.designer.replacedByHistory')),
    ).toBeTruthy();
    await previewed(api, {
      values: [{ field: FIELD.HISTORY_ACTUAL_PERCENT, aggregation: 'COUNT' }],
      groupBy: 'NONE',
      groupField: FIELD.HISTORY_PERIOD_START,
      groupDateUnit: 'MONTH',
    });
    expect(chosenNames()).not.toContain(plain(fieldName(FIELD.ACTUAL_EXPENDITURE)));

    // A card draws no figure over time: the history is not offered there.
    await addVisual(user, 'CARD');
    await waitFor(() => present(fieldOption(FIELD.ACTUAL_EXPENDITURE)));
    expect(fieldOption(FIELD.HISTORY_ACTUAL_PERCENT)).toBeNull();
  }, 15000);

  describe('drawn', () => {
    const lineTitle = 'Published progress by month';
    const strategicTitle = 'Projects by strategic';
    const cardTitle = 'Earliest planned end';
    const group = (key: string | null, values: (number | null)[]): VisualGroup => ({
      key,
      label: null,
      projects: 4,
      measured: 3,
      valueEntered: 3,
      values,
      onPlan: null,
    });
    const saved: DesignView = {
      isStandard: false,
      updatedAt: '2026-11-18T09:00:00Z',
      visuals: [
        {
          title: { ar: cardTitle, en: cardTitle },
          visualType: 'CARD',
          measures: [],
          groupBy: 'NONE',
          layoutColumn: 0,
          layoutRow: 0,
          layoutWidth: 4,
          layoutHeight: 2,
          values: [
            { field: FIELD.PLANNED_END_DATE, aggregation: 'MIN' },
            { field: FIELD.IS_STRATEGIC, aggregation: 'SHARE_TRUE' },
          ],
          valueTypes: ['DATE', 'BOOLEAN'],
          // 20515 days after 1970-01-01 is 3 March 2026.
          groups: [group(null, [20515, 40])],
        },
        {
          title: { ar: lineTitle, en: lineTitle },
          visualType: 'LINE',
          measures: [],
          groupBy: 'NONE',
          layoutColumn: 0,
          layoutRow: 2,
          layoutWidth: 12,
          layoutHeight: 5,
          values: [
            { field: FIELD.HISTORY_ACTUAL_PERCENT, aggregation: 'AVERAGE' },
            { field: FIELD.HISTORY_PLANNED_PERCENT, aggregation: 'AVERAGE' },
          ],
          groupField: FIELD.HISTORY_PERIOD_END,
          groupDateUnit: 'MONTH',
          valueTypes: ['PERCENT', 'PERCENT'],
          groups: [group('2026-01', [20, 25]), group('2026-02', [35, null])],
        },
        {
          title: { ar: strategicTitle, en: strategicTitle },
          visualType: 'TABLE',
          measures: [],
          groupBy: 'NONE',
          layoutColumn: 0,
          layoutRow: 7,
          layoutWidth: 6,
          layoutHeight: 4,
          values: [{ field: FIELD.ACTUAL_EXPENDITURE, aggregation: 'COUNT' }],
          groupField: FIELD.IS_STRATEGIC,
          valueTypes: ['SAR'],
          groups: [group('TRUE', [5]), group('FALSE', [2]), group(null, [1])],
        },
      ],
    };

    test('on the dashboard, a date reads as a date, a share as a percentage, and the line has a table of its values', async () => {
      designerApi(saved, true, false);
      const user = userEvent.setup();
      renderApp({ path: DASHBOARD, session: session() });

      const card = present((await screen.findByText(cardTitle)).closest('section'), 'The card');
      expect(plain(card.textContent)).toContain('3 Mar 2026');
      expect(plain(card.textContent)).toContain('40%');

      const chart = screen.getByRole('img', {
        name: (name) => plain(name).startsWith(`${lineTitle}:`),
      });
      expect(chart).toBeTruthy();
      await user.click(screen.getByText(en('dashboards.trend.showTable')));
      const table = await screen.findByRole('table', { name: lineTitle });
      const rows = within(table)
        .getAllByRole('row')
        .map((row) => plain(row.textContent));
      expect(rows[1]).toBe('Jan 202620%25%');
      expect(rows[2]).toBe(`Feb 202635%${en('dashboards.insights.notAvailable')}`);
    });

    test('a yes/no grouping reads Yes, No and Not set on the dashboard, where the field list answers 403', async () => {
      designerApi(saved, true, false);
      renderApp({ path: DASHBOARD, session: session() });

      const table = await screen.findByRole('table', { name: strategicTitle });
      const heads = within(table)
        .getAllByRole('rowheader')
        .map((cell) => plain(cell.textContent));
      expect(heads).toEqual([
        en('dashboards.designer.yes'),
        en('dashboards.designer.no'),
        en('dashboards.designer.notSet'),
      ]);
    });
  });
});

describe('the gallery without the sections list (19 Nov 2026)', () => {
  const sectionTitle = 'Top 10 to follow up';
  const withSection: DesignView = {
    isStandard: false,
    updatedAt: '2026-11-18T09:00:00Z',
    visuals: [
      {
        title: { ar: sectionTitle, en: sectionTitle },
        visualType: 'SECTION',
        measures: [],
        groupBy: 'NONE',
        section: 'TOP_FOLLOW_UP',
        layoutColumn: 0,
        layoutRow: 0,
        layoutWidth: 12,
        layoutHeight: 6,
        groups: [],
      },
    ],
  };

  test('offers the visual types only; a section on the design can still be removed', async () => {
    designerApi(withSection);
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await screen.findByRole('heading', { level: 1, name: en('dashboards.designer.title') });

    const gallery = screen.getByRole('region', { name: en('dashboards.designer.gallery') });
    const types = [
      'CARD',
      'BAR',
      'COLUMN',
      'LINE',
      'PIE',
      'DONUT',
      'TABLE',
      'GAUGE',
      'HEATMAP',
      'MAP',
      'TEXT',
      'CONTAINER',
    ];
    // The visual types, the Map and Text box tiles (20 Nov 2026) and the Container tile (19 Nov 2026): no widget or section (9 Dec 2026,
    // every visual a normal visual).
    expect(
      within(gallery).queryByRole('region', { name: en('dashboards.designer.widgets') }),
    ).toBeNull();
    expect(
      within(gallery)
        .getAllByRole('button')
        // The gallery's "?" (its note, 24 Nov 2026) and the pane's hide chevron (8 Dec 2026) are not tiles.
        .filter(
          (button) =>
            !button.classList.contains('help-tip__button') &&
            !button.classList.contains('designer__pane-toggle'),
        )
        .map((button) => plain(button.textContent)),
    ).toEqual(types.map((type) => en(`dashboards.designer.type.${type}`)));
    expect(within(gallery).queryByRole('button', { name: new RegExp(sectionTitle) })).toBeNull();

    await user.click(
      await screen.findByRole('button', {
        name: (name) =>
          plain(name) === plain(en('dashboards.designer.editVisual', { title: sectionTitle })),
      }),
    );
    await user.click(
      within(settings()).getByRole('button', { name: en('dashboards.designer.removeSection') }),
    );
    // Gone from the canvas, and the design is changed (a section comes back only with the standard design).
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: sectionTitle })).toBeNull();
    });
    expect(screen.getByText(en('dashboards.designer.unsaved'))).toBeTruthy();
  });
});

describe('chart axes (19 Nov 2026, axes contract)', () => {
  const X = en('dashboards.designer.axisX');
  const Y = en('dashboards.designer.axisY');
  const format = () =>
    within(settings()).getByRole('region', { name: en('dashboards.designer.format') });
  /** The Format part's box of an axis, by its X-axis or Y-axis label. */
  const formatBox = (label: string) => within(format()).getByRole('group', { name: label });
  /** The Data panel's box of an axis: the first box of that label, before the Format part's. */
  const dataBox = (label: string) =>
    present(within(settings()).getAllByRole('group', { name: label })[0]);

  test('a column chart groups on its X-axis and takes its values on the Y-axis; a bar chart the other way round', async () => {
    designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });

    // The grouping's select is named after the category box, the values are listed in the value box (8 Dec 2026, the field wells).
    await addVisual(user, 'COLUMN');
    expect(within(settings()).getByRole('combobox', { name: X })).toBeTruthy();
    expect(
      within(dataBox(Y)).getByRole('list', { name: en('dashboards.designer.measuresLabel') }),
    ).toBeTruthy();
    expect(formatBox(X)).toBeTruthy();

    // A bar takes one value: its box is the value's chip, as Power BI's (11 Dec 2026); its × brings the picker back.
    await addVisual(user, 'BAR');
    expect(within(settings()).getByRole('combobox', { name: Y })).toBeTruthy();
    expect(within(dataBox(X)).getByRole('list', { name: X })).toBeTruthy();
    expect(dataBox(X).contains(await openValuePicker(user))).toBe(true);

    // Any other type keeps its one Data box and has no Format part.
    await addVisual(user, 'TABLE');
    expect(within(settings()).queryByRole('group', { name: X })).toBeNull();
    expect(
      within(settings()).queryByRole('region', { name: en('dashboards.designer.format') }),
    ).toBeNull();
  });

  test('sends null for the default axes, then the titles, range and hidden axis set, in the preview and the save', async () => {
    const api = designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await addVisual(user, 'COLUMN');
    await previewed(api, { visualType: 'COLUMN', axes: null });

    const value = within(formatBox(Y));
    await user.type(
      value.getByRole('textbox', { name: en('dashboards.designer.axisTitleAr') }),
      'التقدم',
    );
    await user.type(
      value.getByRole('textbox', { name: en('dashboards.designer.axisTitleEn') }),
      ' Progress ',
    );
    await user.type(
      value.getByRole('spinbutton', { name: en('dashboards.designer.axisStart') }),
      '0',
    );
    await user.type(
      value.getByRole('spinbutton', { name: en('dashboards.designer.axisEnd') }),
      '100',
    );
    await user.click(
      within(formatBox(X)).getByRole('checkbox', { name: en('dashboards.designer.showAxis') }),
    );
    const axes = {
      category: { show: false, title: null },
      value: {
        show: true,
        title: { ar: 'التقدم', en: 'Progress' },
        min: 0,
        max: 100,
        gridlines: true,
      },
    };
    await previewed(api, { axes });

    await user.click(screen.getByRole('button', { name: en('dashboards.designer.save') }));
    await waitFor(() => {
      expect(api.requestsTo('PUT', /^\/portfolio-insights\/design$/)).toHaveLength(1);
    });
    const put = present(api.requestsTo('PUT', /^\/portfolio-insights\/design$/)[0]);
    expect(visualsSent(put.body).at(-1)?.axes).toEqual(axes);
  });

  test('a start not below the end is marked on the field and not sent', async () => {
    const api = designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await addVisual(user, 'LINE');

    const value = within(formatBox(Y));
    await user.click(value.getByRole('checkbox', { name: en('dashboards.designer.gridlines') }));
    const start = value.getByRole('spinbutton', { name: en('dashboards.designer.axisStart') });
    await user.type(start, '50');
    await user.type(
      value.getByRole('spinbutton', { name: en('dashboards.designer.axisEnd') }),
      '10',
    );

    expect(await value.findByText(en('dashboards.designer.axisRangeOrder'))).toBeTruthy();
    expect(start.getAttribute('aria-invalid')).toBe('true');
    const valueAxisSent = async (expected: Record<string, unknown>) => {
      await waitFor(() => {
        expect(lastPreviewed(api)?.axes?.value).toMatchObject(expected);
      });
    };
    await valueAxisSent({ gridlines: false, min: null, max: null });
    // Put right, the range is sent.
    await user.clear(start);
    await user.type(start, '5');
    await valueAxisSent({ min: 5, max: 10 });
    expect(value.queryByText(en('dashboards.designer.axisRangeOrder'))).toBeNull();
  });

  describe('drawn', () => {
    const chartTitle = 'Progress by portfolio';
    const design = (axes: Visual['axes']): DesignView => ({
      isStandard: false,
      updatedAt: '2026-11-18T09:00:00Z',
      visuals: [
        {
          title: { ar: chartTitle, en: chartTitle },
          visualType: 'COLUMN',
          measures: ['AVERAGE_PLANNED', 'AVERAGE_ACTUAL'],
          groupBy: 'PORTFOLIO',
          layoutColumn: 0,
          layoutRow: 0,
          layoutWidth: 12,
          layoutHeight: 5,
          axes,
          groups: [
            {
              key: 'portfolio-a',
              label: null,
              projects: 4,
              measured: 3,
              valueEntered: 3,
              values: [55, 30],
              onPlan: null,
            },
          ],
        },
      ],
    });
    const chart = async () =>
      present((await screen.findByText(chartTitle)).closest('section'), 'The chart');

    test('the value axis writes round ticks in the values’ format, and each axis its title', async () => {
      designerApi(
        design({
          category: { show: true, title: { ar: 'كل محفظة', en: 'Each portfolio' } },
          value: {
            show: true,
            title: { ar: 'متوسط', en: 'Average progress' },
            min: null,
            max: null,
            gridlines: true,
          },
        }),
        true,
        false,
      );
      renderApp({ path: DASHBOARD, session: session() });
      const body = within(await chart());
      expect(await body.findByText('80%')).toBeTruthy();
      expect(body.getByText('100%')).toBeTruthy();
      expect(body.getByText('Each portfolio')).toBeTruthy();
      expect(body.getByText('Average progress')).toBeTruthy();
    });

    test('a hidden value axis draws no tick labels and no title; the columns keep their figures', async () => {
      designerApi(
        design({
          category: { show: true, title: null },
          value: {
            show: false,
            title: { ar: 'متوسط', en: 'Average progress' },
            min: null,
            max: null,
            gridlines: true,
          },
        }),
        true,
        false,
      );
      renderApp({ path: DASHBOARD, session: session() });
      const body = within(await chart());
      expect(await body.findByText('55%')).toBeTruthy();
      expect(body.queryByText('80%')).toBeNull();
      expect(body.queryByText('100%')).toBeNull();
      expect(body.queryByText('Average progress')).toBeNull();
    });
  });
});

describe('the data boxes (8 Dec 2026, Power BI field wells)', () => {
  test('a donut names its grouping Legend and its figure Values, one select showing the figure it draws', async () => {
    designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await addVisual(user, 'DONUT');

    expect(
      within(settings()).getByRole('combobox', { name: en('dashboards.designer.wellLegend') }),
    ).toBeTruthy();
    const valuesBox = within(settings()).getByRole('group', {
      name: en('dashboards.designer.wellValues'),
    });
    // One value: its chip, no "Add data fields here" (11 Dec 2026); a figure has no calculation to choose. Its × brings the picker.
    expect(chosenNames()).toEqual([en('dashboards.designer.measure.PROJECTS')]);
    expect(calculationButtons(valuesBox)).toEqual([]);
    expect(valuesBox.contains(await openValuePicker(user))).toBe(true);
    await user.selectOptions(valuePicker(), 'measure:VALUE_SAR');
    await waitFor(() => {
      expect(chosenNames()).toEqual([en('dashboards.designer.measure.VALUE_SAR')]);
    });
    expect(
      within(settings()).queryByRole('combobox', { name: en('dashboards.designer.groupByLabel') }),
    ).toBeNull();
  });
});
