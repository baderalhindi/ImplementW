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
  type Visual,
  type VisualGroup,
  type VisualResult,
  type VisualType,
} from './designApi.ts';

// "Show only the top rows" on every visual drawn from groups (13 Dec 2026, as Power BI's Top N): a chart, a line, a map or a heatmap shows its
// Top or Bottom N by one of its figures, as a table its rows since 12 Dec. These tests hold the designer to what it sends; the controls are
// found by role and by the words the resources give.

const en = (key: string, params?: Record<string, string | number>) => translate('en', key, params);
const plain = (text: string | null | undefined) =>
  (text ?? '')
    .replace(/[⁨⁩\u00a0]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const DESIGNER = '/dashboards/design';
const NOTHING_SAVED: DesignView = { isStandard: true, updatedAt: null, visuals: [] };

function present<T>(value: T | null | undefined, what = 'The element'): T {
  if (value === null || value === undefined) {
    throw new Error(`${what} is not there`);
  }
  return value;
}

function visualsSent(body: unknown): Visual[] {
  return (body as { visuals: Visual[] }).visuals;
}

/** What the mocked API answers for a visual: one group, a figure per value (or measure); a table none. */
function calculated({ children: _children, ...visual }: Visual): VisualResult {
  const group: VisualGroup = {
    key: null,
    label: null,
    projects: 3,
    measured: 3,
    valueEntered: 3,
    values: Array.from({ length: visual.values?.length ?? visual.measures.length }, () => 1),
    onPlan: null,
  };
  return { ...visual, groups: visual.visualType === 'TABLE' ? [] : [group] };
}

/** The designer's API: nothing saved, the fields, and a preview that echoes the visuals sent with figures. */
function designerApi(): MockApi {
  const api = mockApi();
  withProjectLookups(api);
  withDashboards(api, { views: { PORTFOLIO: dashboardView('PORTFOLIO') } });
  return api
    .on('GET', /^\/portfolio-insights\/design$/, { body: NOTHING_SAVED })
    .on('GET', /^\/portfolio-insights\/design\/fields$/, { body: designFieldsFixture() })
    .on('POST', /^\/portfolio-insights\/design\/preview$/, (request) => ({
      body: {
        isStandard: false,
        updatedAt: null,
        visuals: visualsSent(request.body).map(calculated),
      },
    }));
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

async function previewedLast(mock: MockApi, expected: Partial<Visual>) {
  await waitFor(() => {
    expect(lastPreviewed(mock)).toMatchObject(expected);
  });
}

const topRows = (kind: 'ROWS' | 'GROUPS' | 'PLACES') =>
  pane().queryByRole<HTMLInputElement>('checkbox', {
    name: en(`dashboards.designer.topRows.${kind}`),
  });

async function tick(user: ReturnType<typeof userEvent.setup>, kind: 'ROWS' | 'GROUPS' | 'PLACES') {
  await user.click(present(topRows(kind), `The top ${kind} box`));
}

const by = () =>
  pane().queryByRole<HTMLSelectElement>('combobox', { name: en('dashboards.designer.topRowsBy') });

const typeSelect = () =>
  pane().getByRole('combobox', { name: en('dashboards.designer.typeLabel') });

/** The values box's picker: the select whose options are the Portfolio figures and the fields. */
function valuePicker(): HTMLSelectElement {
  return present(
    pane()
      .getAllByRole<HTMLSelectElement>('combobox')
      .find((select) =>
        Array.from(select.options).some((option) => option.value.startsWith('measure:')),
      ),
    'The values picker',
  );
}

describe('Show only the top rows, on every visual drawn from groups (13 Dec 2026)', () => {
  test('a bar chart shows its top 10 groups by its figure; Bottom and the number are sent', async () => {
    const mock = designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await addVisual(user, 'BAR');

    // Unticked: every group, and nothing of a limit sent.
    await previewedLast(mock, { visualType: 'BAR' });
    expect(lastPreviewed(mock)).not.toHaveProperty('rowLimit');

    await tick(user, 'GROUPS');
    await previewedLast(mock, { visualType: 'BAR', rowLimit: 10, rankColumn: 0 });
    expect(lastPreviewed(mock)).not.toHaveProperty('rankOrder');
    // One figure: nothing to choose between, and the words say what ranks the groups.
    expect(by()).toBeNull();
    expect(plain(settings().textContent)).toContain(
      plain(
        en('dashboards.designer.topRowsSummaryHighest.GROUPS', {
          count: 10,
          column: plain(en('dashboards.designer.measure.PROJECTS')),
        }),
      ),
    );

    await user.click(pane().getByRole('button', { name: en('dashboards.designer.topRowsBottom') }));
    const count = pane().getByRole('spinbutton', {
      name: en('dashboards.designer.topRowsCount.GROUPS'),
    });
    await user.clear(count);
    await user.type(count, '5');
    await previewedLast(mock, { rowLimit: 5, rankColumn: 0, rankOrder: 'LOWEST' });

    // Unticked again: every group.
    await tick(user, 'GROUPS');
    await waitFor(() => {
      expect(lastPreviewed(mock)).not.toHaveProperty('rowLimit');
      expect(lastPreviewed(mock)).not.toHaveProperty('rankColumn');
      expect(lastPreviewed(mock)).not.toHaveProperty('rankOrder');
    });
  });

  test('a chart of several figures asks which ranks it, and the rank follows its figure through a change of type', async () => {
    const mock = designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    // A new column chart draws the average planned and actual progress; Total value is added as its third figure.
    await addVisual(user, 'COLUMN');
    await user.selectOptions(valuePicker(), 'measure:VALUE_SAR');
    await previewedLast(mock, { measures: ['AVERAGE_PLANNED', 'AVERAGE_ACTUAL', 'VALUE_SAR'] });

    await tick(user, 'GROUPS');
    await previewedLast(mock, { rowLimit: 10, rankColumn: 0 });
    // Its figures, and no "own order": a chart's limit is always ranked.
    expect(
      Array.from(present(by(), 'The By select').options).map((option) => plain(option.text)),
    ).toEqual([
      plain(en('dashboards.designer.measure.AVERAGE_PLANNED')),
      plain(en('dashboards.designer.measure.AVERAGE_ACTUAL')),
      plain(en('dashboards.designer.measure.VALUE_SAR')),
    ]);
    await user.selectOptions(present(by(), 'The By select'), '2');
    await previewedLast(mock, { rowLimit: 10, rankColumn: 2 });

    // As a table the same figure is its fourth column, after the grouping and the two averages.
    await user.selectOptions(typeSelect(), 'TABLE');
    await previewedLast(mock, { visualType: 'TABLE', rowLimit: 10, rankColumn: 3 });
    expect(topRows('ROWS')?.checked).toBe(true);

    // A bar draws one figure, its first: the ranked one is gone, so the first ranks it.
    await user.selectOptions(typeSelect(), 'BAR');
    await previewedLast(mock, {
      visualType: 'BAR',
      measures: ['AVERAGE_PLANNED'],
      rowLimit: 10,
      rankColumn: 0,
    });

    // A card draws one figure for all its projects: no limit, and no box for one.
    await user.selectOptions(typeSelect(), 'CARD');
    await previewedLast(mock, { visualType: 'CARD' });
    expect(lastPreviewed(mock)).not.toHaveProperty('rowLimit');
    expect(lastPreviewed(mock)).not.toHaveProperty('rankColumn');
    expect(topRows('GROUPS')).toBeNull();
    expect(topRows('ROWS')).toBeNull();
  });

  test('a map shows its top places', async () => {
    const mock = designerApi();
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await addVisual(user, 'MAP');

    await tick(user, 'PLACES');
    await previewedLast(mock, { visualType: 'MAP', rowLimit: 10, rankColumn: 0 });
    expect(plain(settings().textContent)).toContain(
      plain(
        en('dashboards.designer.topRowsSummaryHighest.PLACES', {
          count: 10,
          column: plain(en('dashboards.designer.measure.PROJECTS')),
        }),
      ),
    );
  });
});
