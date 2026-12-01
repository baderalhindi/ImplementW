import { screen, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import { translate } from '@/shared/i18n/i18n.ts';
import { inboxItem } from '@/test/approvalFixtures.ts';
import { catalogueFor, withDashboards } from '@/test/dashboardFixtures.ts';
import { sessionFor } from '@/test/identityAccessFixtures.ts';
import { type MockApi, mockApi, page } from '@/test/mockApi.ts';
import { notification } from '@/test/notificationFixtures.ts';
import { accessibilityViolations, describeViolations, renderApp } from '@/test/renderApp.tsx';

// The Home (the 24 Oct 2026 review, H2 and M-1; the 27 Oct 2026 review): a welcome banner with the ways in, then the person's own work
// (first since the 1 Dec 2026 review), each card offered on the permission its list reads under; the platform's health for the
// administrator too. Nothing else: the figures, lists and map are the menus' screens.

const en = (key: string, params?: Record<string, string | number>) => translate('en', key, params);

/** What the Home's cards read, answered empty unless a test says otherwise; no dashboard is offered. */
function homeApi(): MockApi {
  return mockApi()
    .on('GET', /^\/dashboards$/, { body: page([]) })
    .on('GET', /^\/dashboards\/project-locations$/, { body: { locations: [], places: [] } })
    .on('GET', /^\/approval-tasks$/, {
      body: page([inboxItem(), inboxItem({ taskId: 'second-task' })]),
    })
    .on('GET', /^\/approval-instances$/, { body: page([]) })
    .on('GET', /^\/projects$/, { body: page([]) })
    .on('GET', /^\/notifications$/, { body: page([notification()]) })
    .on('GET', /^\/external-update-requests$/, { body: page([]) })
    .on('GET', /^\/integrations$/, { body: { environment: 'test', items: [] } })
    .on('GET', /^\/audit-ingestion-status$/, {
      body: {
        pendingMessages: 2,
        failingMessages: 0,
        oldestPendingOccurredAt: null,
        lastError: null,
        eventsStored: 10,
        storeHeadRecordedAt: null,
        projectionLag: 1,
        projectionCheckpointRecordedAt: null,
      },
    })
    .on('GET', /^\/users$/, { body: { items: [], page: 1, pageSize: 1, totalCount: 4 } });
}

function card(title: string): HTMLElement {
  return screen.getByRole('region', { name: title });
}

/** The banner's ways in. */
function actions(): HTMLElement {
  return screen.getByRole('navigation', { name: en('home.actions.title') });
}

describe('the Home', () => {
  test('a Portfolio Manager sees what waits for its decision and its own requests, and is offered the portfolio analysis', async () => {
    withDashboards(homeApi(), { catalogue: catalogueFor(['R02']) });
    renderApp({ path: '/', session: sessionFor(['R02']) });

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: en('home.title', { name: 'Test Administrator' }),
      }),
    ).toBeTruthy();
    const approvals = await screen.findByRole('region', { name: en('home.approvals.title') });
    expect(await within(approvals).findByText('2')).toBeTruthy();
    expect(card(en('home.requests.title'))).toBeTruthy();
    expect(card(en('home.notifications.title'))).toBeTruthy();
    // No task of its own to update: the tasks card is the doers'.
    expect(screen.queryByRole('region', { name: en('home.tasks.title') })).toBeNull();
    expect(
      (
        await within(actions()).findByRole('link', {
          name: en('common.menu.portfolioDashboard'),
        })
      ).getAttribute('href'),
    ).toBe('/dashboards?dashboard=PORTFOLIO');
    // The Home is not a dashboard: it reads none.
    expect(
      screen.queryByRole('heading', { level: 1, name: en('dashboards.landing.R02') }),
    ).toBeNull();
  });

  test('a Project Manager sees its tasks and its requests, and nothing waits for a decision it cannot take', async () => {
    homeApi();
    renderApp({ path: '/', session: sessionFor(['R04']) });

    expect(await screen.findByRole('region', { name: en('home.tasks.title') })).toBeTruthy();
    expect(
      await within(card(en('home.tasks.title'))).findByText(en('home.tasks.none')),
    ).toBeTruthy();
    expect(card(en('home.requests.title'))).toBeTruthy();
    expect(screen.queryByRole('region', { name: en('home.approvals.title') })).toBeNull();
    expect(
      within(actions()).queryByRole('link', {
        name: en('common.menu.portfolioDashboard'),
      }),
    ).toBeNull();
    expect(within(actions()).getByRole('link', { name: en('projects.nav.create') })).toBeTruthy();
  });

  test.each([['R02'], ['R04']])(
    "%s's Home is its work, then the menus, and nothing else (1 Dec 2026 review)",
    async (role) => {
      const api = withDashboards(homeApi(), { catalogue: catalogueFor(['R02']) });
      renderApp({ path: '/', session: sessionFor([role]) });

      const work = await screen.findByRole('region', { name: en('home.work.title') });
      const menus = await screen.findByRole('region', { name: en('home.menus.title') });
      expect(work.compareDocumentPosition(menus) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(
        [...document.querySelectorAll('.home > *')].map((section) => section.className),
      ).toEqual([expect.stringContaining('home__hero'), 'home__work', 'home__menus']);
      expect(api.requestsTo('GET', /^\/dashboards\/PORTFOLIO$/)).toEqual([]);
      expect(api.requestsTo('GET', /^\/dashboards\/project-locations$/)).toEqual([]);
    },
  );

  test('the System Administrator sees its work and the menus, and keeps its administration ways in', async () => {
    const api = homeApi();
    renderApp({ path: '/', session: sessionFor(['R01']) });

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: en('home.title', { name: 'Test Administrator' }),
      }),
    ).toBeTruthy();
    expect(
      within(screen.getByRole('navigation', { name: en('home.actions.title') }))
        .getByRole('link', { name: en('home.health.createUser') })
        .getAttribute('href'),
    ).toBe('/admin/users/new');
    expect(
      await screen.findByRole('region', { name: en('home.notifications.title') }),
    ).toBeTruthy();
    expect(screen.queryByRole('region', { name: en('home.approvals.title') })).toBeNull();
    expect(api.requestsTo('GET', /^\/integrations$/)).toEqual([]);
  });

  test('has no axe violation', async () => {
    homeApi();
    renderApp({ path: '/', session: sessionFor(['R02']) });
    await screen.findByRole('region', { name: en('home.approvals.title') });
    expect(describeViolations(await accessibilityViolations())).toBe('');
  });
});
