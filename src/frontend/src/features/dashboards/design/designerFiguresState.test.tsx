import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';

import { translate } from '@/shared/i18n/i18n.ts';
import { catalogueFor, dashboardView, withDashboards } from '@/test/dashboardFixtures.ts';
import { sessionFor } from '@/test/identityAccessFixtures.ts';
import { mockApi } from '@/test/mockApi.ts';
import { designFieldsFixture } from '@/test/portfolioInsightFixtures.ts';
import { withProjectLookups } from '@/test/projectFixtures.ts';
import { renderApp } from '@/test/renderApp.tsx';

import { type DesignInput, type DesignView, type Visual, type VisualResult } from './designApi.ts';

// "No data" on every visual misled (12 Dec 2026): a visual whose figures are not there yet says they are being calculated, one whose
// figures the API refused says they could not be calculated, and "No data" stays for figures calculated with nothing to count.

const en = (key: string) => translate('en', key);

const CARD: Visual = {
  title: { ar: 'Registered', en: 'Registered' },
  visualType: 'CARD',
  measures: ['PROJECTS'],
  groupBy: 'NONE',
  layoutColumn: 0,
  layoutRow: 0,
  layoutWidth: 4,
  layoutHeight: 2,
  children: null,
};

const withProjects = (projects: number): VisualResult => ({
  ...CARD,
  groups: [
    {
      key: null,
      label: null,
      projects,
      measured: projects,
      valueEntered: projects,
      values: [projects],
      onPlan: null,
    },
  ],
  children: null,
});

/** The designer over a design read with `read`, its preview answered by `preview`. */
function openDesigner(
  read: VisualResult | VisualResult[],
  preview: { status: number; body?: unknown } | 'figures',
  role = 'R02',
) {
  const mock = mockApi();
  withProjectLookups(mock);
  withDashboards(mock, {
    catalogue: catalogueFor([role]),
    views: { PORTFOLIO: dashboardView('PORTFOLIO') },
  });
  const design: DesignView = {
    isStandard: false,
    updatedAt: '2026-12-12T09:00:00Z',
    visuals: Array.isArray(read) ? read : [read],
  };
  mock
    .on('GET', /^\/portfolio-insights\/design$/, { body: design })
    .on('GET', /^\/portfolio-insights\/design\/fields$/, { body: designFieldsFixture() })
    .on('POST', /^\/portfolio-insights\/design\/preview$/, (request) =>
      preview === 'figures'
        ? {
            body: {
              ...design,
              visuals: (request.body as DesignInput).visuals.map(() => withProjects(0)),
            },
          }
        : preview,
    );
  renderApp({ path: '/dashboards/design', session: sessionFor([role]) });
  return mock;
}

const region = () => screen.findByRole('region', { name: 'Registered' });

describe('a visual’s figures in the designer', () => {
  test('a visual read without figures says they are being calculated, then that they could not be, never "No data"', async () => {
    openDesigner({ ...CARD } as VisualResult, {
      status: 500,
      body: { title: 'Server error', status: 500 },
    });

    expect(
      await within(await region()).findByText(en('dashboards.designer.calculating')),
    ).toBeTruthy();
    expect(
      await within(await region()).findByText(en('dashboards.designer.notCalculated')),
    ).toBeTruthy();
    expect(within(await region()).queryByText(en('dashboards.noData'))).toBeNull();
  });

  test('a visual whose figures were calculated with no project to count says "No data"', async () => {
    openDesigner({ ...CARD } as VisualResult, 'figures');

    expect(await within(await region()).findByText(en('dashboards.noData'))).toBeTruthy();
  });

  test('the figures read with the design are drawn at once', async () => {
    openDesigner(withProjects(7), 'figures');

    expect(await within(await region()).findByText('7')).toBeTruthy();
  });
  test('a visual whose figures the caller’s role does not show says it is hidden from them, as the dashboard leaves it out', async () => {
    openDesigner(
      { ...CARD, children: null, groups: null },
      { status: 500, body: { title: 'Server error', status: 500 } },
    );

    expect(
      await within(await region()).findByText(en('dashboards.designer.withheld')),
    ).toBeTruthy();
    expect(within(await region()).queryByText(en('dashboards.noData'))).toBeNull();
  });

  test('one’s own design leaves out what the role does not show, the card beside it taking its room, and saving keeps it out', async () => {
    const hidden = { ...CARD, title: { ar: 'Hidden', en: 'Hidden' }, children: null, groups: null };
    const shown = { ...withProjects(4), layoutColumn: 4 };
    const mock = openDesigner([hidden, shown], 'figures', 'R06');

    await region();
    expect(screen.queryByRole('region', { name: 'Hidden' })).toBeNull();

    // Save is offered once something changed: a card added from the gallery.
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /^Card/ }));
    await user.click(screen.getByRole('button', { name: en('dashboards.designer.saveOwn') }));
    const saved = mock.requestsTo('PUT', /^\/portfolio-insights\/design\/mine$/).at(-1)
      ?.body as DesignInput;
    const titles = saved.visuals.map((visual) => visual.title.en);
    expect(titles).not.toContain('Hidden');
    expect(saved.visuals.find((visual) => visual.title.en === 'Registered')).toMatchObject({
      layoutColumn: 0,
      layoutWidth: 8,
    });
  });

  test('a role is offered only what its dashboard shows: no map or gauge for a Project Manager, the risk heatmap since it sees risks, and a card starts on a figure it sees', async () => {
    const mock = openDesigner(withProjects(4), 'figures', 'R04');
    await region();
    const user = userEvent.setup();

    const tile = (type: string) =>
      screen.queryByRole('button', { name: en(`dashboards.designer.type.${type}`) });
    expect(tile('MAP')).toBeNull();
    expect(tile('GAUGE')).toBeNull();
    expect(tile('HEATMAP')).not.toBeNull();
    expect(tile('BAR')).not.toBeNull();

    await user.click(screen.getByRole('button', { name: en('dashboards.designer.type.CARD') }));
    await user.click(screen.getByRole('button', { name: en('dashboards.designer.saveOwn') }));
    const saved = mock.requestsTo('PUT', /^\/portfolio-insights\/design\/mine$/).at(-1)
      ?.body as DesignInput;
    expect(saved.visuals.at(-1)).toMatchObject({ measures: ['ON_TRACK'], groupBy: 'NONE' });
  });
});
