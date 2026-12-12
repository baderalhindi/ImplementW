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

import { type DesignInput, type DesignView, type Visual, type VisualResult } from './designApi.ts';

// A design's pages (1 Dec 2026, docs/architecture/dashboard-designer-pages.md): "add pages like Power BI and name them, a category on each page,
// the add page and the pages at the top". The designer adds, renames and deletes pages and draws one at a time; the dashboard shows a page's
// tabs when there is more than one and keeps the page in its link.

const en = (key: string, params?: Record<string, string | number>) => translate('en', key, params);
const plain = (text: string | null | undefined) => (text ?? '').replace(/[⁨⁩]/g, '');

const DESIGNER = '/dashboards/design';
const PAGE_1 = plain(en('dashboards.designer.pages.unnamed', { number: 1 }));
const PAGE_2 = plain(en('dashboards.designer.pages.unnamed', { number: 2 }));
const DASHBOARD = '/dashboards?dashboard=PORTFOLIO';

function card(title: string, layoutRow: number, page?: number): VisualResult {
  return {
    title: { ar: title, en: title },
    visualType: 'CARD',
    measures: ['PROJECTS'],
    groupBy: 'NONE',
    ...(page === undefined ? {} : { page }),
    layoutColumn: 0,
    layoutRow,
    layoutWidth: 4,
    layoutHeight: 2,
    groups: [
      {
        key: null,
        label: null,
        projects: 3,
        measured: 3,
        valueEntered: 3,
        values: [3],
        onPlan: null,
      },
    ],
    children: null,
  };
}

/** A design saved before pages: no `pages`, no visual names a page. */
const ONE_PAGE: DesignView = {
  isStandard: false,
  updatedAt: '2026-11-30T09:00:00Z',
  visuals: [card('Registered', 0), card('Active', 2)],
};

const TWO_PAGES: DesignView = {
  isStandard: false,
  updatedAt: '2026-12-01T09:00:00Z',
  pages: [{ name: { ar: 'نظرة عامة', en: 'Overview' } }, { name: { ar: 'المخاطر', en: 'Risks' } }],
  visuals: [card('Registered', 0, 1), card('Open risks', 0, 2)],
};

const sent = (body: unknown) => body as DesignInput;

const echo = (body: unknown): DesignView => ({
  isStandard: false,
  updatedAt: '2026-12-01T10:00:00Z',
  pages: sent(body).pages,
  visuals: sent(body).visuals.map((visual: Visual) => ({
    ...visual,
    groups: ONE_PAGE.visuals[0]?.groups ?? [],
    children: null,
  })),
});

function api(design: DesignView): MockApi {
  const mock = mockApi();
  withProjectLookups(mock);
  withDashboards(mock, { views: { PORTFOLIO: dashboardView('PORTFOLIO') } });
  return mock
    .on('GET', /^\/portfolio-insights\/design$/, { body: design })
    .on('GET', /^\/portfolio-insights\/design\/fields$/, { body: designFieldsFixture() })
    .on('POST', /^\/portfolio-insights\/design\/preview$/, (request) => ({
      body: echo(request.body),
    }))
    .on('PUT', /^\/portfolio-insights\/design$/, (request) => ({ body: echo(request.body) }));
}

const pageTabs = () =>
  within(screen.getByRole('tablist', { name: en('dashboards.designer.pages.label') }))
    .getAllByRole('tab')
    .map((tab) => plain(tab.textContent));

const selectedTab = () =>
  plain(
    within(screen.getByRole('tablist', { name: en('dashboards.designer.pages.label') }))
      .getAllByRole('tab')
      .find((tab) => tab.getAttribute('aria-selected') === 'true')?.textContent,
  );

const lastSaved = (mock: MockApi) =>
  sent(mock.requestsTo('PUT', /^\/portfolio-insights\/design$/).at(-1)?.body);

/** The page-name dialog (2 Dec 2026), its two names and its submit. */
function nameDialog(title: 'addTitle' | 'renameTitle') {
  const dialog = screen.getByRole('dialog', { name: en(`dashboards.designer.pages.${title}`) });
  return {
    dialog,
    ar: within(dialog).getByRole('textbox', { name: en('dashboards.designer.pages.nameAr') }),
    en: within(dialog).getByRole('textbox', { name: en('dashboards.designer.pages.nameEn') }),
    submit: within(dialog).getByRole('button', {
      name: en(
        title === 'addTitle'
          ? 'dashboards.designer.pages.add'
          : 'dashboards.designer.pages.saveName',
      ),
    }),
  };
}

async function openDesigner(design: DesignView, first = 'Registered') {
  const mock = api(design);
  renderApp({ path: DESIGNER, session: sessionFor(['R02']) });
  await screen.findByRole('region', { name: first });
  return mock;
}

describe('the designer’s pages', () => {
  test('a design saved before pages is one unnamed page, and adding a page shows it empty and selected', async () => {
    await openDesigner(ONE_PAGE);
    const user = userEvent.setup();

    expect(pageTabs()).toEqual([PAGE_1]);
    // One page: nothing to delete.
    expect(
      screen.queryByRole('button', { name: en('dashboards.designer.pages.delete') }),
    ).toBeNull();

    // "+ Add page" asks the page's name; both left empty, it is "Page 2".
    await user.click(screen.getByRole('button', { name: en('dashboards.designer.pages.add') }));
    await user.click(nameDialog('addTitle').submit);

    expect(pageTabs()).toEqual([PAGE_1, PAGE_2]);
    expect(selectedTab()).toBe(PAGE_2);
    expect(screen.queryByRole('region', { name: 'Registered' })).toBeNull();
    expect(screen.getByText(en('dashboards.designer.empty'))).toBeTruthy();
  });

  test('the canvas shows the current page’s visuals only; the arrow keys move between the tabs', async () => {
    await openDesigner(TWO_PAGES);
    const user = userEvent.setup();

    expect(pageTabs()).toEqual(['Overview', 'Risks']);
    expect(screen.queryByRole('region', { name: 'Open risks' })).toBeNull();

    await user.click(screen.getByRole('tab', { name: 'Risks' }));
    expect(await screen.findByRole('region', { name: 'Open risks' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Registered' })).toBeNull();

    // English reads left to right: the right arrow is the next tab, wrapping round.
    await user.keyboard('{ArrowRight}');
    expect(selectedTab()).toBe('Overview');
    expect(await screen.findByRole('region', { name: 'Registered' })).toBeTruthy();
  });

  // 12 Dec 2026, "add Ctrl C and Ctrl V to copy and paste visuals": a visual copied on one page pastes on another, and is saved there.
  test('a visual copied with Ctrl+C on one page is pasted with Ctrl+V on another', async () => {
    const mock = await openDesigner(TWO_PAGES);
    const user = userEvent.setup();

    await user.click(
      screen.getByRole('button', {
        name: (name) =>
          plain(name) === plain(en('dashboards.designer.moveHandle', { title: 'Registered' })),
      }),
    );
    await user.keyboard('{Control>}c{/Control}');
    await user.click(screen.getByRole('tab', { name: 'Risks' }));
    await screen.findByRole('region', { name: 'Open risks' });
    await user.keyboard('{Control>}v{/Control}');
    expect(screen.getByRole('region', { name: 'Registered' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: en('dashboards.designer.save') }));
    await waitFor(() => {
      expect(
        lastSaved(mock)
          .visuals.filter((visual: Visual) => visual.title.en === 'Registered')
          .map((visual: Visual) => visual.page),
      ).toEqual([1, 2]);
    });
  });

  test('a page added and renamed (double-click) in Arabic and English, a visual added to it; the save sends the pages and each visual’s page', async () => {
    const mock = await openDesigner(ONE_PAGE);
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: en('dashboards.designer.pages.add') }));
    const adding = nameDialog('addTitle');
    await user.type(adding.ar, 'الشؤون');
    await user.type(adding.en, 'Affairs');
    await user.click(adding.submit);
    expect(pageTabs()).toEqual([PAGE_1, 'Affairs']);

    await user.dblClick(screen.getByRole('tab', { name: 'Affairs' }));
    const renaming = nameDialog('renameTitle');
    expect(renaming.en).toHaveProperty('value', 'Affairs');
    await user.clear(renaming.ar);
    await user.type(renaming.ar, '  المالية ');
    await user.clear(renaming.en);
    await user.type(renaming.en, '  Finance  {Enter}');
    expect(pageTabs()).toEqual([PAGE_1, 'Finance']);

    await user.click(screen.getByRole('button', { name: en('dashboards.designer.type.CARD') }));
    await user.click(screen.getByRole('button', { name: en('dashboards.designer.save') }));

    await waitFor(() => {
      expect(mock.requestsTo('PUT', /^\/portfolio-insights\/design$/)).toHaveLength(1);
    });
    const body = lastSaved(mock);
    expect(body.pages).toEqual([{ name: null }, { name: { ar: 'المالية', en: 'Finance' } }]);
    expect(body.visuals.map((visual) => [visual.title.en, visual.page])).toEqual([
      ['Registered', 1],
      ['Active', 1],
      [body.visuals[2]?.title.en, 2],
    ]);
  });

  test('a name in one language alone is asked for in the other; Cancel leaves the name as it was', async () => {
    await openDesigner(TWO_PAGES);
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: en('dashboards.designer.pages.rename') }));
    const renaming = nameDialog('renameTitle');
    await user.clear(renaming.ar);
    await user.clear(renaming.en);
    await user.type(renaming.en, 'Something else');
    await user.click(renaming.submit);
    expect(within(renaming.dialog).getByRole('alert').textContent).toBe(
      en('dashboards.designer.pages.nameBoth'),
    );
    expect(renaming.ar.getAttribute('aria-invalid')).toBe('true');

    await user.click(
      within(renaming.dialog).getByRole('button', { name: en('common.actions.cancel') }),
    );
    expect(pageTabs()).toEqual(['Overview', 'Risks']);
  });

  test('deleting a page asks first, then takes its visuals with it and shows the page before it', async () => {
    const mock = await openDesigner(TWO_PAGES);
    const user = userEvent.setup();

    await user.click(screen.getByRole('tab', { name: 'Risks' }));
    await user.click(screen.getByRole('button', { name: en('dashboards.designer.pages.delete') }));
    const dialog = screen.getByRole('dialog', {
      name: (label) =>
        plain(label) === plain(en('dashboards.designer.pages.deleteTitle', { name: 'Risks' })),
    });
    expect(plain(dialog.textContent)).toContain(
      plain(en('dashboards.designer.pages.deleteBody', { count: 1 })),
    );
    await user.click(
      within(dialog).getByRole('button', { name: en('dashboards.designer.pages.delete') }),
    );

    expect(pageTabs()).toEqual(['Overview']);
    expect(await screen.findByRole('region', { name: 'Registered' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: en('dashboards.designer.save') }));
    await waitFor(() => {
      expect(mock.requestsTo('PUT', /^\/portfolio-insights\/design$/)).toHaveLength(1);
    });
    expect(lastSaved(mock).pages).toEqual([{ name: { ar: 'نظرة عامة', en: 'Overview' } }]);
    expect(lastSaved(mock).visuals.map((visual) => visual.title.en)).toEqual(['Registered']);
  });

  test('Discard brings the pages back as saved', async () => {
    await openDesigner(TWO_PAGES);
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: en('dashboards.designer.pages.add') }));
    await user.click(nameDialog('addTitle').submit);
    expect(pageTabs()).toHaveLength(3);
    await user.click(screen.getByRole('button', { name: en('dashboards.designer.discard') }));

    expect(pageTabs()).toEqual(['Overview', 'Risks']);
  });
});

describe('the dashboard’s pages', () => {
  test('a one-page design shows no page tabs', async () => {
    api(ONE_PAGE);
    renderApp({ path: DASHBOARD, session: sessionFor(['R02']) });

    expect(await screen.findByRole('heading', { name: 'Registered' })).toBeTruthy();
    expect(
      screen.queryByRole('tablist', { name: en('dashboards.designer.pages.label') }),
    ).toBeNull();
  });

  test('with several pages, the first shows first; a tab shows its page and puts it in the link, which opens it', async () => {
    api(TWO_PAGES);
    const { router } = renderApp({ path: DASHBOARD, session: sessionFor(['R02']) });
    const user = userEvent.setup();

    expect(await screen.findByRole('heading', { name: 'Registered' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Open risks' })).toBeNull();
    expect(pageTabs()).toEqual(['Overview', 'Risks']);
    // The viewer offers no page editing.
    expect(screen.queryByRole('button', { name: en('dashboards.designer.pages.add') })).toBeNull();

    await user.click(screen.getByRole('tab', { name: 'Risks' }));

    expect(await screen.findByRole('heading', { name: 'Open risks' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Registered' })).toBeNull();
    expect(new URLSearchParams(router.state.location.search).get('page')).toBe('2');
    expect(new URLSearchParams(router.state.location.search).get('dashboard')).toBe('PORTFOLIO');
  });

  test('a link with page=2 opens the second page', async () => {
    api(TWO_PAGES);
    renderApp({ path: `${DASHBOARD}&page=2`, session: sessionFor(['R02']) });
    expect(await screen.findByRole('heading', { name: 'Open risks' })).toBeTruthy();
    expect(selectedTab()).toBe('Risks');
  });

  test('a page it does not have opens the first', async () => {
    api(TWO_PAGES);
    renderApp({ path: `${DASHBOARD}&page=9`, session: sessionFor(['R02']) });
    expect(await screen.findByRole('heading', { name: 'Registered' })).toBeTruthy();
    expect(selectedTab()).toBe('Overview');
  });
});
