import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';

import { translate } from '@/shared/i18n/i18n.ts';
import { inboxItem } from '@/test/approvalFixtures.ts';
import { catalogueFor, dashboardView, widget, withDashboards } from '@/test/dashboardFixtures.ts';
import { sessionFor } from '@/test/identityAccessFixtures.ts';
import { type MockApi, mockApi, page } from '@/test/mockApi.ts';
import { notification } from '@/test/notificationFixtures.ts';
import { projectDetail, projectSummary } from '@/test/projectFixtures.ts';
import { accessibilityViolations, describeViolations, renderApp } from '@/test/renderApp.tsx';

// The Home (the 24 Oct 2026 review, H2 and M-1; the 27 Oct 2026 review): a welcome banner with the ways in, the Portfolio Dashboard's
// headline figures for its audience, and the person's own work, each card offered on the permission its list reads under; the
// platform's health for the administrator.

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
  test('a portfolio with no project reads "No data", never zero tiles', async () => {
    withDashboards(homeApi(), {
      catalogue: catalogueFor(['R02']),
      views: {
        PORTFOLIO: dashboardView('PORTFOLIO', {
          widgets: [
            widget({
              code: 'PROJECTS_BY_LIFECYCLE',
              data: {
                state: null,
                figures: [],
                distribution: [{ key: 'ACTIVE', label: null, count: 0 }],
                series: [],
              },
            }),
          ],
        }),
      },
    });
    renderApp({ path: '/', session: sessionFor(['R02']) });

    const section = await screen.findByRole('region', { name: en('home.portfolio.title') });
    expect(await within(section).findByText(en('dashboards.noData'))).toBeTruthy();
    expect(within(section).queryByText(en('home.portfolio.projects'))).toBeNull();
  });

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
    // No Portfolio Dashboard for its roles: no portfolio snapshot.
    expect(screen.queryByRole('heading', { name: en('home.portfolio.title') })).toBeNull();
  });

  test('a Project Manager selects all of the projects it manages', async () => {
    const session = sessionFor(['R04']);
    const managed = { projectManagerUserId: session.user.id };
    homeApi()
      .on('GET', /^\/projects$/, {
        body: page([
          projectSummary(managed),
          projectSummary({
            ...managed,
            id: '4d4d4d4d-0000-4000-8000-000000000105',
            title: { text: 'Harbour dredging', language: 'EN' },
          }),
        ]),
      })
      .on('GET', /^\/projects\/[^/]+$/, { body: projectDetail(managed) })
      .on('GET', /^\/portfolio-insights$/, { body: {} });
    renderApp({ path: '/', session });

    const table = await screen.findByRole('table', { name: en('home.managed.title') });
    await userEvent.click(
      within(table).getByRole('checkbox', { name: en('common.table.selectAll') }),
    );
    expect(screen.getByText(en('common.table.selected', { count: 2 }))).toBeTruthy();
  });

  test('someone with projects outside the Portfolio Dashboard audience sees them on the map, and a region opens the register', async () => {
    const user = userEvent.setup();
    const region = '00000000-0000-4000-8000-00000000c002';
    const city = '00000000-0000-4000-8000-00000000c001';
    homeApi()
      .on('GET', /^\/dashboards\/project-locations$/, {
        body: {
          locations: [{ regionItemId: region, cityItemId: city, projectCount: 3 }],
          places: [
            { id: region, label: { ar: 'الحاضرة', en: 'Hadira' }, parentItemId: null },
            {
              id: city,
              label: { ar: 'الهفوف', en: 'Hofuf' },
              parentItemId: region,
              latitude: 25.3647,
              longitude: 49.587,
            },
          ],
        },
      })
      .on('GET', /^\/portfolio-insights$/, { body: {} });
    renderApp({ path: '/', session: sessionFor(['R04']) });

    expect(
      await screen.findByRole('region', { name: en('dashboards.locations.mapLabel') }),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Hadira' }).getAttribute('href')).toBe(
      `/projects?regionItemId=${region}`,
    );
    await user.click(screen.getByRole('button', { name: 'Hofuf' }));
    expect(await screen.findByRole('heading', { name: 'Hofuf' })).toBeTruthy();
    // The Home has no dashboard to narrow, so the place's details offer no filter.
    expect(screen.queryByRole('button', { name: en('dashboards.locations.filter') })).toBeNull();
  });

  test('the System Administrator holds no projects and reads no locations', async () => {
    const api = homeApi();
    renderApp({ path: '/', session: sessionFor(['R01']) });

    expect(await screen.findByRole('heading', { name: en('home.health.title') })).toBeTruthy();
    expect(api.requestsTo('GET', /^\/dashboards\/project-locations$/)).toEqual([]);
  });

  test("the Portfolio Dashboard's audience sees its headline figures and health in words; the map stays on the dashboard (1 Dec 2026 review)", async () => {
    withDashboards(homeApi(), {
      catalogue: catalogueFor(['R02']),
      views: {
        PORTFOLIO: dashboardView('PORTFOLIO', {
          widgets: [
            widget({
              code: 'PROJECTS_BY_LIFECYCLE',
              widgetType: 'STATUS_DISTRIBUTION',
              projectionCode: 'PROJECT.LIFECYCLE_STATE',
              data: {
                state: null,
                figures: [],
                distribution: [
                  { key: 'ACTIVE', label: null, count: 7 },
                  { key: 'SUSPENDED', label: null, count: 1 },
                ],
                series: [],
              },
            }),
            widget({
              code: 'PUBLISHED_HEALTH',
              widgetType: 'STATUS_DISTRIBUTION',
              projectionCode: 'PROGRESS.PUBLISHED_PROGRESS_SNAPSHOT',
              data: {
                state: null,
                figures: [],
                distribution: [
                  { key: 'GREEN', label: null, count: 4 },
                  { key: 'RED', label: null, count: 2 },
                ],
                series: [],
              },
            }),
            widget({
              code: 'PUBLISHED_FINANCIALS',
              widgetType: 'METRIC_CARD',
              projectionCode: 'FINANCIAL_KPI.PUBLISHED_FINANCIAL_SNAPSHOT',
              data: {
                state: null,
                figures: [
                  { measure: 'APPROVED_BUDGET', value: '335750000', unit: 'SAR', isMasked: false },
                  {
                    measure: 'ACTUAL_EXPENDITURE_TO_DATE',
                    value: '186331180',
                    unit: 'SAR',
                    isMasked: false,
                  },
                ],
                distribution: [],
                series: [],
              },
            }),
          ],
          locations: [{ regionItemId: 'region-east', cityItemId: null, projectCount: 8 }],
          regionOptions: ['region-east'],
          places: [
            {
              id: 'region-east',
              label: { en: 'Eastern region', ar: 'المنطقة الشرقية' },
              parentItemId: null,
            },
          ],
        }),
      },
    });
    renderApp({ path: '/', session: sessionFor(['R02']) });

    const snapshot = await screen.findByRole('region', { name: en('home.portfolio.title') });
    const projects = await within(snapshot).findByText(en('home.portfolio.projects'));
    expect(projects.parentElement?.textContent).toBe(`8${en('home.portfolio.projects')}`);
    expect(within(snapshot).getByText(en('progress.health.GREEN'))).toBeTruthy();
    expect(within(snapshot).getByText(en('progress.health.RED'))).toBeTruthy();
    // The budget and the spend share their own row, apart from the counts.
    const moneyRow = within(snapshot)
      .getByText(en('dashboards.measures.APPROVED_BUDGET'))
      .closest('ul');
    expect(moneyRow?.className).toContain('home__tiles--money');
    expect(
      within(moneyRow as HTMLElement).getByText(
        en('dashboards.measures.ACTUAL_EXPENDITURE_TO_DATE'),
      ),
    ).toBeTruthy();
    expect(projects.closest('ul')).not.toBe(moneyRow);
    expect(within(snapshot).queryByRole('link', { name: 'Eastern region' })).toBeNull();
    expect(screen.queryByRole('region', { name: en('dashboards.locations.mapLabel') })).toBeNull();
    // The figures lead the Home, above the cards of the menus (1 Dec 2026 review).
    const menus = screen.getByRole('region', { name: en('home.menus.title') });
    expect(snapshot.compareDocumentPosition(menus) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  test('the System Administrator sees the platform’s health and no business work (the review, M-1)', async () => {
    homeApi();
    renderApp({ path: '/', session: sessionFor(['R01']) });

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: en('home.title', { name: 'Test Administrator' }),
      }),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: en('home.health.title') })).toBeTruthy();
    expect(
      within(screen.getByRole('navigation', { name: en('home.actions.title') }))
        .getByRole('link', { name: en('home.health.createUser') })
        .getAttribute('href'),
    ).toBe('/admin/users/new');
    expect(
      await screen.findByRole('region', { name: en('home.health.integrations.title') }),
    ).toBeTruthy();
    expect(card(en('home.health.audit.title'))).toBeTruthy();
    expect(await within(card(en('home.health.people.title'))).findByText('8')).toBeTruthy();
    expect(screen.queryByRole('region', { name: en('home.approvals.title') })).toBeNull();
    expect(screen.queryByRole('region', { name: en('home.notifications.title') })).toBeNull();
  });

  test('has no axe violation', async () => {
    homeApi();
    renderApp({ path: '/', session: sessionFor(['R02']) });
    await screen.findByRole('region', { name: en('home.approvals.title') });
    expect(describeViolations(await accessibilityViolations())).toBe('');
  });
});
