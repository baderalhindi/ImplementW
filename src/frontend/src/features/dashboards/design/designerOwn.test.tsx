import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';

import { translate } from '@/shared/i18n/i18n.ts';
import { catalogueFor, dashboardView, withDashboards } from '@/test/dashboardFixtures.ts';
import { sessionFor } from '@/test/identityAccessFixtures.ts';
import { type MockApi, mockApi } from '@/test/mockApi.ts';
import { designFieldsFixture } from '@/test/portfolioInsightFixtures.ts';
import { withProjectLookups } from '@/test/projectFixtures.ts';
import { renderApp } from '@/test/renderApp.tsx';

import { type DesignInput, type DesignView, type Visual, type VisualResult } from './designApi.ts';

// A design per user (2 Dec 2026): whoever the Portfolio dashboard is offered to without DASHBOARD_DESIGN designs it for themselves. The save is
// theirs alone, and they may go back to the shared design.

const en = (key: string, params?: Record<string, string | number>) => translate('en', key, params);

const DESIGNER = '/dashboards/design';

function card(title: string): VisualResult {
  return {
    title: { ar: title, en: title },
    visualType: 'CARD',
    measures: ['PROJECTS'],
    groupBy: 'NONE',
    layoutColumn: 0,
    layoutRow: 0,
    layoutWidth: 4,
    layoutHeight: 2,
    groups: [],
    children: null,
  };
}

const SHARED: DesignView = {
  isStandard: false,
  updatedAt: '2026-12-02T10:00:00Z',
  visuals: [card('Shared')],
};
const MINE: DesignView = { ...SHARED, isPersonal: true, visuals: [card('Mine')] };

const echo = (body: unknown, personal: boolean): DesignView => ({
  isStandard: false,
  isPersonal: personal,
  updatedAt: '2026-12-02T11:00:00Z',
  pages: (body as DesignInput).pages,
  visuals: (body as DesignInput).visuals.map((visual: Visual) => ({
    ...visual,
    groups: [],
    children: null,
  })),
});

function api(design: DesignView, roles: string[]): MockApi {
  const mock = mockApi();
  withProjectLookups(mock);
  withDashboards(mock, {
    catalogue: catalogueFor(roles),
    views: { PORTFOLIO: dashboardView('PORTFOLIO') },
  });
  return mock
    .on('GET', /^\/portfolio-insights\/design$/, { body: design })
    .on('GET', /^\/portfolio-insights\/design\/fields$/, { body: designFieldsFixture() })
    .on('POST', /^\/portfolio-insights\/design\/preview$/, (request) => ({
      body: echo(request.body, false),
    }))
    .on('PUT', /^\/portfolio-insights\/design\/mine$/, (request) => ({
      body: echo(request.body, true),
    }))
    .on('DELETE', /^\/portfolio-insights\/design\/mine$/, { status: 204 });
}

describe('a design of one’s own', () => {
  test('a Viewer saves the design for themselves, not for everyone', async () => {
    const mock = api(SHARED, ['R06']);
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: sessionFor(['R06']) });
    await screen.findByRole('region', { name: 'Shared' });

    expect(document.querySelector('.designer__status')?.textContent).toBe(
      en('dashboards.designer.sharedState'),
    );
    // The shared design is the Portfolio Manager's: no reset of it, and no going back from a design not yet made.
    expect(screen.queryByRole('button', { name: en('dashboards.designer.reset') })).toBeNull();
    expect(screen.queryByRole('button', { name: en('dashboards.designer.useShared') })).toBeNull();

    await user.click(screen.getByRole('button', { name: en('dashboards.designer.type.CARD') }));
    await user.click(screen.getByRole('button', { name: en('dashboards.designer.saveOwn') }));

    await waitFor(() => {
      expect(mock.requestsTo('PUT', /^\/portfolio-insights\/design\/mine$/)).toHaveLength(1);
    });
    expect(mock.requestsTo('PUT', /^\/portfolio-insights\/design$/)).toHaveLength(0);
    expect(await screen.findByText(en('dashboards.designer.savedOwn'))).toBeTruthy();
    expect(document.querySelector('.designer__status')?.textContent).toBe(
      en('dashboards.designer.ownState'),
    );
  });

  test('with a design of their own, they may go back to the shared one', async () => {
    const mock = api(MINE, ['R06']);
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: sessionFor(['R06']) });
    await screen.findByRole('region', { name: 'Mine' });

    await user.click(screen.getByRole('button', { name: en('dashboards.designer.useShared') }));
    const dialog = screen.getByRole('dialog', { name: en('dashboards.designer.useShared') });
    await user.click(
      within(dialog).getByRole('button', { name: en('dashboards.designer.useShared') }),
    );

    await waitFor(() => {
      expect(mock.requestsTo('DELETE', /^\/portfolio-insights\/design\/mine$/)).toHaveLength(1);
    });
  });

  test('one the Portfolio dashboard is not offered to has no designer', async () => {
    // R05 (My Actions) has no Portfolio Dashboard.
    api(SHARED, ['R05']);
    renderApp({ path: DESIGNER, session: sessionFor(['R05']) });

    expect(await screen.findByRole('heading', { name: en('common.forbidden.title') })).toBeTruthy();
  });
});
