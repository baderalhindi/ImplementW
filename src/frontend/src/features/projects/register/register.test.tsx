import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';

import { type Session } from '@/features/identity-access/session/sessionApi.ts';
import { type ProjectSummary } from '@/features/projects/api/types.ts';
import { translate } from '@/shared/i18n/i18n.ts';
import { sessionFor } from '@/test/identityAccessFixtures.ts';
import { type MockApi, mockApi, problem, SHELL_PERMISSIONS, page } from '@/test/mockApi.ts';
import {
  DEPARTMENT_ID,
  entitySession,
  ENTITY_USER_ID,
  projectSummary,
  REVIEWER_ID,
  reviewerSession,
  withProjectLookups,
} from '@/test/projectFixtures.ts';
import {
  accessibilityViolations,
  describeViolations,
  openFilters,
  renderApp,
} from '@/test/renderApp.tsx';

// SCR-025 Project Register and SCR-026 My Projects.

const en = (key: string, params?: Record<string, string | number>) => translate('en', key, params);

const PROJECTS: ProjectSummary[] = [
  projectSummary({
    id: '4d4d4d4d-0000-4000-8000-000000000001',
    title: { text: 'Coastal road', language: 'EN' },
  }),
  projectSummary({
    id: '4d4d4d4d-0000-4000-8000-000000000002',
    title: { text: 'City park', language: 'EN' },
    status: 'ACTIVE',
    formalProjectId: 'PRJ-000042',
    projectManagerUserId: REVIEWER_ID,
  }),
  projectSummary({
    id: '4d4d4d4d-0000-4000-8000-000000000003',
    title: { text: 'Old museum', language: 'EN' },
    status: 'ACTIVE',
    legacyIntakeDate: '2025-01-15',
  }),
];

/** The register API over a set of projects, answering the page and filters it is asked for. */
function openRegister(
  path: string,
  session: Session,
  projects: ProjectSummary[] = PROJECTS,
  totalCount?: number,
): MockApi {
  const api = withProjectLookups(mockApi()).on('GET', /^\/projects$/, (request) => {
    const status = request.query.get('status');
    const q = request.query.get('q');
    const items = projects.filter(
      (p) => (status === null || p.status === status) && (q === null || p.title.text.includes(q)),
    );
    return {
      body: {
        items,
        page: Number(request.query.get('page') ?? '1'),
        pageSize: 25,
        totalCount: totalCount ?? items.length,
      },
    };
  });
  renderApp({ path, session });
  return api;
}

describe('SCR-025 Project Register', () => {
  test('names each project in the interface language: English shows the English name, Arabic the Arabic (4 Dec 2026)', async () => {
    const bilingual = [
      projectSummary({
        id: '4d4d4d4d-0000-4000-8000-000000000009',
        title: { text: 'طريق الساحل', language: 'AR' },
        titleEn: 'Coastal road',
      }),
    ];
    openRegister('/projects', reviewerSession(), bilingual);
    const table = await screen.findByRole('table', { name: en('projects.register.title') });
    const link = await within(table).findByRole('link', { name: 'Coastal road' });
    expect(link.getAttribute('lang')).toBe('en');
    expect(within(table).queryByText('طريق الساحل')).toBeNull();
  });

  test('shows the projects the API returns, most recently changed first, with state, identifier and manager', async () => {
    const api = openRegister('/projects', reviewerSession());

    const table = await screen.findByRole('table', { name: en('projects.register.title') });
    expect(within(table).getAllByRole('row')).toHaveLength(PROJECTS.length + 1);
    expect(screen.getByText(en('projects.list.order'))).toBeTruthy();
    expect(api.requestsTo('GET', /^\/projects$/)[0]?.query.toString()).toBe('page=1&pageSize=25');

    const park = within(table).getByRole('link', { name: 'City park' }).closest('tr');
    expect(park).not.toBeNull();
    expect(within(park as HTMLElement).getByText('PRJ-000042')).toBeTruthy();
    expect(within(park as HTMLElement).getByText(en('projects.status.ACTIVE'))).toBeTruthy();
    // The signed-in reviewer manages it.
    expect(within(park as HTMLElement).getByText(en('common.people.you'))).toBeTruthy();

    const road = within(table).getByRole('link', { name: 'Coastal road' }).closest('tr');
    expect(
      within(road as HTMLElement).getByText(en('projects.formalProjectId.notIssued')),
    ).toBeTruthy();
    expect(
      within(road as HTMLElement).getByText(en('projects.projectManager.notNamed')),
    ).toBeTruthy();
    expect(within(road as HTMLElement).getByText('Roads Department')).toBeTruthy();

    // ADR-014: a legacy intake project is told apart wherever it is listed.
    const museum = within(table).getByRole('link', { name: 'Old museum' }).closest('tr');
    expect(within(museum as HTMLElement).getByText(en('projects.legacyIntake'))).toBeTruthy();
  });

  test('a project an import batch created is listed with its status alone, no label for the import (13 Dec 2026)', async () => {
    openRegister('/projects', reviewerSession(), [
      projectSummary({
        id: '4d4d4d4d-0000-4000-8000-000000000004',
        title: { text: 'Harbour road', language: 'EN' },
        status: 'ACTIVE',
        projectImportBatchId: '5e5e5e5e-0000-4000-8000-000000000001',
      }),
    ]);

    const row = (await screen.findByRole('link', { name: 'Harbour road' })).closest('tr');
    expect(within(row as HTMLElement).getByText(en('projects.status.ACTIVE'))).toBeTruthy();
    expect(within(row as HTMLElement).queryByText('Imported')).toBeNull();
  });

  test('names people and departments through the names lookups every signed-in person may read, never the administration lists (the 24 Oct 2026 review, H1)', async () => {
    const api = openRegister('/projects', reviewerSession());

    const table = await screen.findByRole('table', { name: en('projects.register.title') });
    expect(await within(table).findAllByText('Roads Department')).not.toHaveLength(0);
    expect(api.requestsTo('GET', /^\/organization-units$/)).not.toHaveLength(0);
    expect(api.requestsTo('GET', /^\/departments$/)).toHaveLength(0);
    expect(api.requestsTo('GET', /^\/external-entities$/)).toHaveLength(0);
    expect(api.requestsTo('GET', /^\/users\//)).toHaveLength(0);
  });

  test('filters by status, department and text in the request and the URL, and returns to page 1', async () => {
    const user = userEvent.setup();
    const api = openRegister('/projects?page=2', reviewerSession(), PROJECTS, 60);
    await screen.findByRole('table');

    // The filter bar (the 2 Nov 2026 review, R3-1): status is under More filters, and applies as it is chosen.
    await openFilters();
    await user.click(screen.getByRole('button', { name: en('common.filters.more') }));
    await user.selectOptions(screen.getByLabelText(en('dashboards.filter.status')), 'ACTIVE');
    await screen.findByRole('link', { name: 'City park' });
    expect(api.requests.at(-1)?.query.get('status')).toBe('ACTIVE');
    expect(api.requests.at(-1)?.query.get('page')).toBe('1');

    await user.selectOptions(
      screen.getByLabelText(en('dashboards.filter.departmentId')),
      DEPARTMENT_ID,
    );
    const box = screen.getByLabelText(en('projects.filters.q'));
    await user.type(box, 'park');

    await waitFor(() => {
      expect(
        api
          .requestsTo('GET', /^\/projects$/)
          .at(-1)
          ?.query.get('q'),
      ).toBe('park');
    });
    await screen.findByRole('link', { name: 'City park' });
    expect(screen.queryByRole('link', { name: 'Coastal road' })).toBeNull();
    const last = api.requestsTo('GET', /^\/projects$/).at(-1);
    expect(last?.query.get('status')).toBe('ACTIVE');
    expect(last?.query.get('departmentId')).toBe(DEPARTMENT_ID);
    expect(document.activeElement).toBe(box);

    await user.clear(box);
    await waitFor(() => {
      expect(
        api
          .requestsTo('GET', /^\/projects$/)
          .at(-1)
          ?.query.has('q'),
      ).toBe(false);
    });
    expect(document.activeElement).toBe(box);
  });

  test('pages through the API’s pages', async () => {
    const user = userEvent.setup();
    const api = openRegister('/projects', reviewerSession(), PROJECTS, 60);
    await screen.findByRole('table');

    await user.click(screen.getByRole('button', { name: en('common.pagination.next') }));

    await screen.findByText(
      en('common.pagination.status', { page: 2, pageCount: 3, totalCount: 60 }),
    );
    expect(
      api
        .requestsTo('GET', /^\/projects$/)
        .at(-1)
        ?.query.get('page'),
    ).toBe('2');
  });

  test('an empty register says there are no projects yet, not the filtered answer', async () => {
    // A created role that only reads: every shipped business role now holds Import.
    withProjectLookups(mockApi())
      .on('GET', SHELL_PERMISSIONS, {
        body: { permissions: [{ code: 'PROJECT_VIEW', scopes: ['ALL'] }] },
      })
      .on('GET', /^\/projects$/, { body: { items: [], page: 1, pageSize: 25, totalCount: 0 } });
    renderApp({ path: '/projects', session: sessionFor(['R09']) });

    expect(await screen.findByText(en('projects.register.empty'))).toBeTruthy();
    expect(screen.getByText(en('projects.register.emptyForRoleDescription'))).toBeTruthy();
    expect(screen.queryByText(en('projects.list.emptyFiltered'))).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('link', { name: en('projects.import.open') })).toBeNull();
    expect(screen.queryByRole('link', { name: en('projects.create.action') })).toBeNull();
  });

  test('an empty register offers Import and Create once, in the header, and the empty list points to them', async () => {
    openRegister('/projects', sessionFor(['R02']), []);

    const hint = await screen.findByText(en('projects.register.emptyHint'));
    // Review round 8, point 09: the empty list offers one first step, creating the first project; Import stays in the header only.
    const empty = within(hint.closest('.state') ?? hint.parentElement ?? document.body);
    expect(empty.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/projects/new',
    ]);
    const header = within(
      screen.getByRole('heading', { level: 1 }).closest('.page-header') ?? document.body,
    );
    expect(
      header.getByRole('link', { name: en('projects.import.open') }).getAttribute('href'),
    ).toBe('/projects/import');
    expect(
      header.getByRole('link', { name: en('projects.create.action') }).getAttribute('href'),
    ).toBe('/projects/new');
  });

  test('a row is selected with a count; only a draft can be deleted, after a confirmation naming it (review round 5, item 2)', async () => {
    const user = userEvent.setup();
    const draft = projectSummary({
      id: 'p-draft',
      status: 'DRAFT',
      title: { text: 'Draft works', language: 'EN' },
    });
    const active = projectSummary({
      id: 'p-active',
      status: 'ACTIVE',
      title: { text: 'Live works', language: 'EN' },
    });
    const api = withProjectLookups(mockApi())
      .on('GET', /^\/projects$/, { body: page([draft, active]) })
      .on('DELETE', /^\/projects\/p-draft$/, { status: 204 });
    renderApp({ path: '/projects', session: sessionFor(['R04']) });

    await user.click(
      await screen.findByRole('checkbox', {
        name: en('common.table.selectRow', { name: 'Live works' }),
      }),
    );
    expect(screen.getByText(en('common.table.selected', { count: 1 }))).toBeTruthy();
    expect(screen.getByText(en('projects.bulk.onlyDrafts'))).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: en('projects.bulk.delete', { count: 1 }) }),
    ).toBeNull();

    await user.click(screen.getByRole('checkbox', { name: en('common.table.selectAll') }));
    await user.click(
      screen.getByRole('button', { name: en('projects.bulk.delete', { count: 1 }) }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText(en('projects.bulk.deleteBody', { names: 'Draft works' })),
    ).toBeTruthy();
    await user.click(
      within(dialog).getByRole('button', { name: en('projects.bulk.delete', { count: 1 }) }),
    );

    await waitFor(() => {
      expect(api.requestsTo('DELETE', /^\/projects\//).map((request) => request.path)).toEqual([
        '/projects/p-draft',
      ]);
    });
  });

  test('the sort option goes to the API (review round 5, item 2)', async () => {
    const api = withProjectLookups(mockApi()).on('GET', /^\/projects$/, { body: page([]) });
    renderApp({ path: '/projects?sort=title:asc', session: sessionFor(['R04']) });
    await waitFor(() => {
      expect(api.requestsTo('GET', /^\/projects$/)[0]?.query.get('sort')).toBe('title:asc');
    });
  });

  test('a dashboard count opens the register on its filters, each a chip; measured adds the percentages (review round 8, point 01)', async () => {
    const api = withProjectLookups(mockApi())
      .on('GET', /^\/project-stages$/, { body: page([]) })
      .on('GET', /^\/projects$/, { body: page([PROJECTS[1]]) });
    renderApp({
      path: '/projects?registered=true&onPlan=LATE&measured=true&stage=NONE&sort=value:desc',
      session: sessionFor(['R04']),
    });
    await waitFor(() => {
      expect(api.requestsTo('GET', /^\/projects$/).length).toBeGreaterThan(0);
    });
    const query = api.requestsTo('GET', /^\/projects$/)[0]?.query;
    expect(query?.get('registered')).toBe('true');
    expect(query?.get('onPlan')).toBe('LATE');
    expect(query?.get('measured')).toBe('true');
    expect(query?.get('stage')).toBe('NONE');
    expect(query?.get('sort')).toBe('value:desc');
    const chips = await screen.findByRole('list', { name: en('common.filters.active') });
    const text = chips.textContent;
    for (const value of [
      en('projects.filters.registeredOnly'),
      en('projects.onPlan.LATE'),
      en('projects.filters.measuredOnly'),
      en('dashboards.insights.noCurrentStage'),
    ]) {
      expect(text).toContain(value);
    }
    expect(
      await screen.findByRole('columnheader', { name: en('projects.followUp.declaredPlanned') }),
    ).not.toBeNull();
    expect(
      screen.getByRole('columnheader', { name: en('projects.followUp.declaredActual') }),
    ).not.toBeNull();
  });

  test("the Follow-up list takes the dashboard's filters and the main reason, each a chip (review round 8, point 01)", async () => {
    const api = withProjectLookups(mockApi()).on('GET', /^\/project-follow-ups$/, {
      body: page([]),
    });
    renderApp({
      path: '/projects/follow-up?mainReason=STALLED&period=2026&status=ACTIVE',
      session: sessionFor(['R04']),
    });
    await waitFor(() => {
      expect(api.requestsTo('GET', /^\/project-follow-ups$/).length).toBeGreaterThan(0);
    });
    const query = api.requestsTo('GET', /^\/project-follow-ups$/)[0]?.query;
    expect(query?.get('mainReason')).toBe('STALLED');
    expect(query?.get('period')).toBe('2026');
    expect(query?.get('status')).toBe('ACTIVE');
    const chips = await screen.findByRole('list', { name: en('common.filters.active') });
    expect(within(chips).getAllByRole('button')).toHaveLength(3);
    expect(chips.textContent).toContain(en('projects.followUpReason.STALLED'));
  });

  test('the Viewer (R06) reads the register and is offered no Import', async () => {
    openRegister('/projects', sessionFor(['R06']));

    expect(await screen.findByRole('heading', { level: 1 })).toBeTruthy();
    expect(screen.queryByRole('link', { name: en('projects.import.open') })).toBeNull();
  });

  test.each(['R02', 'R03', 'R04', 'R05', 'R07', 'R08'])(
    '%s sees Import on the register',
    async (role) => {
      openRegister('/projects', sessionFor([role]));

      expect(await screen.findByRole('link', { name: en('projects.import.open') })).toBeTruthy();
    },
  );

  test('a holder of PROJECT_DELETE deletes a project in any state (client review, item 4)', async () => {
    const user = userEvent.setup();
    const active = projectSummary({
      id: 'p-active',
      status: 'ACTIVE',
      title: { text: 'Live works', language: 'EN' },
    });
    const api = withProjectLookups(mockApi())
      .on('GET', /^\/projects$/, { body: page([active]) })
      .on('DELETE', /^\/projects\/p-active$/, { status: 204 });
    renderApp({ path: '/projects', session: sessionFor(['R02']) });

    await user.click(
      await screen.findByRole('checkbox', {
        name: en('common.table.selectRow', { name: 'Live works' }),
      }),
    );
    expect(screen.queryByText(en('projects.bulk.onlyDrafts'))).toBeNull();
    await user.click(
      screen.getByRole('button', { name: en('projects.bulk.any.delete', { count: 1 }) }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText(en('projects.bulk.any.deleteBody', { names: 'Live works' })),
    ).toBeTruthy();
    await user.click(
      within(dialog).getByRole('button', { name: en('projects.bulk.any.delete', { count: 1 }) }),
    );

    await waitFor(() => {
      expect(api.requestsTo('DELETE', /^\/projects\//).map((request) => request.path)).toEqual([
        '/projects/p-active',
      ]);
    });
  });

  test('a holder of PROJECT_IMPORT_APPROVE alone sees Import on the register', async () => {
    withProjectLookups(mockApi())
      .on('GET', SHELL_PERMISSIONS, {
        body: {
          permissions: [
            { code: 'PROJECT_VIEW', scopes: ['ALL'] },
            { code: 'PROJECT_IMPORT_APPROVE', scopes: ['ALL'] },
          ],
        },
      })
      .on('GET', /^\/projects$/, { body: { items: [], page: 1, pageSize: 25, totalCount: 0 } });
    renderApp({ path: '/projects', session: sessionFor(['R09']) });

    expect(await screen.findAllByRole('link', { name: en('projects.import.open') })).toHaveLength(
      1,
    );
    expect(screen.queryByRole('link', { name: en('projects.create.action') })).toBeNull();
  });

  test('a filter that matches nothing says so and offers to clear it', async () => {
    const user = userEvent.setup();
    openRegister('/projects?status=CLOSED', reviewerSession());

    expect(await screen.findByText(en('projects.list.emptyFiltered'))).toBeTruthy();
    expect(screen.queryByText(en('projects.register.emptyForRole'))).toBeNull();

    const empty = screen.getByText(en('projects.list.emptyFiltered')).parentElement;
    await user.click(
      within(empty ?? document.body).getByRole('link', { name: en('common.filters.clear') }),
    );
    expect(await screen.findByRole('table')).toBeTruthy();
  });

  test('an external user is offered no entity filter: they see their own entity only (ADR-013)', async () => {
    openRegister('/projects', entitySession());
    await screen.findByRole('table');

    expect(screen.queryByLabelText(en('dashboards.filter.externalEntityId'))).toBeNull();
    expect(screen.getByLabelText(en('dashboards.filter.departmentId'))).toBeTruthy();
  });

  test('a role without PROJECT_VIEW gets the same empty state as a scope that reaches nothing', async () => {
    withProjectLookups(mockApi()).on('GET', /^\/projects$/, problem(403, 'PERMISSION_DENIED'));
    renderApp({ path: '/projects', session: reviewerSession() });

    expect(await screen.findByText(en('projects.register.emptyForRole'))).toBeTruthy();
    expect(screen.queryByRole('button', { name: en('common.actions.retry') })).toBeNull();
  });

  test('any other refusal is explained, with a retry', async () => {
    withProjectLookups(mockApi()).on('GET', /^\/projects$/, problem(503, 'UNAVAILABLE'));
    renderApp({ path: '/projects', session: reviewerSession() });

    expect(await screen.findByText(en('common.problems.unavailable'))).toBeTruthy();
    expect(screen.getByRole('button', { name: en('common.actions.retry') })).toBeTruthy();
  });

  test('has no axe violation in English', async () => {
    openRegister('/projects', reviewerSession());
    await screen.findByRole('table');
    expect(describeViolations(await accessibilityViolations())).toBe('');
  });

  test('has no axe violation in Arabic, right to left', async () => {
    withProjectLookups(mockApi()).on('GET', /^\/projects$/, {
      body: { items: PROJECTS, page: 1, pageSize: 25, totalCount: 3 },
    });
    renderApp({ path: '/projects', session: reviewerSession(), language: 'ar' });
    await screen.findByRole('table', { name: translate('ar', 'projects.register.title') });

    expect(document.documentElement.dir).toBe('rtl');
    expect(describeViolations(await accessibilityViolations())).toBe('');
  });
});

describe('SCR-026 My Projects', () => {
  test('asks for the projects the signed-in person manages', async () => {
    const api = openRegister('/projects/mine', entitySession(), [
      projectSummary({ projectManagerUserId: ENTITY_USER_ID, status: 'SUBMITTED' }),
    ]);

    await screen.findByRole('table', { name: en('projects.mine.title') });
    expect(api.requestsTo('GET', /^\/projects$/)[0]?.query.get('projectManagerUserId')).toBe(
      ENTITY_USER_ID,
    );
    expect(screen.queryByLabelText(en('projects.fields.department'))).toBeNull();
  });

  test('managing nothing has its own empty state', async () => {
    openRegister('/projects/mine', entitySession(), []);

    expect(await screen.findByText(en('projects.mine.empty'))).toBeTruthy();
    expect(screen.queryByText(en('projects.register.emptyForRole'))).toBeNull();
    expect(screen.getByRole('link', { name: en('projects.mine.toRegister') })).toBeTruthy();
  });
});
