import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';

import { translate } from '@/shared/i18n/i18n.ts';
import { dashboardView, withDashboards } from '@/test/dashboardFixtures.ts';
import { sessionFor } from '@/test/identityAccessFixtures.ts';
import { mockApi } from '@/test/mockApi.ts';
import { designFieldsFixture } from '@/test/portfolioInsightFixtures.ts';
import { withProjectLookups } from '@/test/projectFixtures.ts';
import { renderApp } from '@/test/renderApp.tsx';

import type { DesignView, VisualResult } from './designApi.ts';

// Undo and redo in the designer (9 Dec 2026, "Ctrl+Z whenever a mistake is made, going steps back"): the toolbar's arrows and the keys.

const en = (key: string, params?: Record<string, string | number>) => translate('en', key, params);
const plain = (text: string | null | undefined) => (text ?? '').replace(/[⁨⁩]/g, '');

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
    groups: [],
    children: null,
  };
}

const DESIGN: DesignView = {
  isStandard: false,
  updatedAt: '2026-12-09T09:00:00Z',
  pages: [{ name: { ar: 'نظرة عامة', en: 'Overview' } }, { name: { ar: 'المخاطر', en: 'Risks' } }],
  visuals: [card('Registered', 0, 1), card('Active', 2, 1), card('Open risks', 0, 2)],
};

async function openDesigner() {
  const mock = mockApi();
  withProjectLookups(mock);
  withDashboards(mock, { views: { PORTFOLIO: dashboardView('PORTFOLIO') } });
  mock
    .on('GET', /^\/portfolio-insights\/design$/, { body: DESIGN })
    .on('GET', /^\/portfolio-insights\/design\/fields$/, { body: designFieldsFixture() })
    .on('POST', /^\/portfolio-insights\/design\/preview$/, { body: { visuals: [] } });
  renderApp({ path: '/dashboards/design', session: sessionFor(['R02']) });
  await screen.findByRole('region', { name: 'Registered' });
}

const undoButton = () => screen.getByRole('button', { name: en('dashboards.designer.undo') });
const redoButton = () => screen.getByRole('button', { name: en('dashboards.designer.redo') });
const regions = () =>
  screen.queryAllByRole('region').map((region) => region.getAttribute('aria-label'));
const selectedTab = () =>
  plain(
    within(screen.getByRole('tablist', { name: en('dashboards.designer.pages.label') }))
      .getAllByRole('tab')
      .find((tab) => tab.getAttribute('aria-selected') === 'true')?.textContent,
  );

async function removeVisual(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(
    screen.getByRole('button', {
      name: (label) =>
        plain(label) === plain(en('dashboards.designer.moveHandle', { title: name })),
    }),
  );
  await user.keyboard('{Delete}');
  await waitFor(() => {
    expect(screen.queryByRole('region', { name })).toBeNull();
  });
}

describe('undo and redo in the designer', () => {
  test('nothing to undo or redo when the design opens', async () => {
    await openDesigner();
    expect(undoButton()).toHaveProperty('disabled', true);
    expect(redoButton()).toHaveProperty('disabled', true);
  });

  test('the arrows go back one change at a time, and forward again', async () => {
    await openDesigner();
    const user = userEvent.setup();

    await removeVisual(user, 'Registered');
    await removeVisual(user, 'Active');
    expect(screen.getByText(en('dashboards.designer.unsaved'))).toBeTruthy();

    await user.click(undoButton());
    expect(regions()).toContain('Active');
    expect(regions()).not.toContain('Registered');

    await user.click(undoButton());
    expect(regions()).toEqual(expect.arrayContaining(['Registered', 'Active']));
    expect(undoButton()).toHaveProperty('disabled', true);
    // Back as read: nothing left unsaved.
    expect(screen.queryByText(en('dashboards.designer.unsaved'))).toBeNull();

    await user.click(redoButton());
    expect(regions()).not.toContain('Registered');
    expect(redoButton()).toHaveProperty('disabled', false);
  });

  test('Ctrl+Z undoes and Ctrl+Shift+Z or Ctrl+Y redoes', async () => {
    await openDesigner();
    const user = userEvent.setup();

    await removeVisual(user, 'Registered');
    await user.keyboard('{Control>}z{/Control}');
    expect(await screen.findByRole('region', { name: 'Registered' })).toBeTruthy();

    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'Registered' })).toBeNull();
    });

    await user.keyboard('{Control>}z{/Control}');
    await screen.findByRole('region', { name: 'Registered' });
    await user.keyboard('{Control>}y{/Control}');
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'Registered' })).toBeNull();
    });
  });

  test('Ctrl+Z in a box being typed in is the box’s own', async () => {
    await openDesigner();
    const user = userEvent.setup();

    await removeVisual(user, 'Registered');
    const search = document.createElement('input');
    document.body.append(search);
    search.focus();
    await user.keyboard('{Control>}z{/Control}');
    expect(screen.queryByRole('region', { name: 'Registered' })).toBeNull();
    search.remove();
  });

  test('undoing a page deleted brings the page and its visuals back, and shows it', async () => {
    await openDesigner();
    const user = userEvent.setup();

    await user.click(screen.getByRole('tab', { name: 'Risks' }));
    await user.click(screen.getByRole('button', { name: en('dashboards.designer.pages.delete') }));
    const dialog = screen.getByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: en('dashboards.designer.pages.delete') }),
    );
    expect(selectedTab()).toBe('Overview');

    await user.click(undoButton());
    expect(selectedTab()).toBe('Risks');
    expect(await screen.findByRole('region', { name: 'Open risks' })).toBeTruthy();
  });

  test('a visual added from the gallery is taken away again', async () => {
    await openDesigner();
    const user = userEvent.setup();
    const before = regions().length;

    await user.click(screen.getByRole('button', { name: en('dashboards.designer.type.CARD') }));
    expect(regions()).toHaveLength(before + 1);
    await user.click(undoButton());
    expect(regions()).toHaveLength(before);
  });
});
