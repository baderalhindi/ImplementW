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

import { type Visual, type VisualResult } from './designApi.ts';

// A visual's title is optional (1 Dec 2026): the API sends `title: null` for a visual with none. The dashboard draws no title line for it and
// names it by its type; the designer's bar says "Untitled"; both titles cleared in the settings are sent as none.

const en = (key: string, params?: Record<string, string | number>) => translate('en', key, params);
const plain = (text: string | null | undefined) => (text ?? '').replace(/[⁨⁩]/g, '');

const card = (title: { ar: string; en: string } | null, column: number) =>
  ({
    title,
    visualType: 'CARD',
    measures: ['PROJECTS'],
    groupBy: 'NONE',
    layoutColumn: column,
    layoutRow: 0,
    layoutWidth: 4,
    layoutHeight: 2,
    groups: [
      {
        key: null,
        label: null,
        projects: 7,
        measured: 7,
        valueEntered: 7,
        values: [7],
        onPlan: null,
      },
    ],
    children: null,
  }) as unknown as VisualResult;

const sent = (body: unknown) => (body as { visuals: (Visual | { title: null })[] }).visuals;

function api(visuals: VisualResult[]): MockApi {
  const mock = mockApi();
  withProjectLookups(mock);
  withDashboards(mock, { views: { PORTFOLIO: dashboardView('PORTFOLIO') } });
  const echo = (request: { body: unknown }) => ({
    body: {
      isStandard: false,
      updatedAt: null,
      visuals: sent(request.body).map((visual) => ({ ...visual, groups: [], children: null })),
    },
  });
  return mock
    .on('GET', /^\/portfolio-insights\/design$/, {
      body: { isStandard: false, updatedAt: '2026-12-01T09:00:00Z', visuals },
    })
    .on('GET', /^\/portfolio-insights\/design\/fields$/, { body: designFieldsFixture() })
    .on('POST', /^\/portfolio-insights\/design\/preview$/, echo)
    .on('PUT', /^\/portfolio-insights\/design$/, echo);
}

describe('a visual with no title', () => {
  test('on the dashboard draws no title line and is named by its type', async () => {
    api([card(null, 0), card({ ar: 'كل المشاريع', en: 'All projects' }, 4)]);
    renderApp({ path: '/dashboards?dashboard=PORTFOLIO', session: sessionFor(['R02']) });

    await screen.findByRole('heading', { level: 3, name: 'All projects' });
    const cards = document.querySelectorAll('[data-visual="CARD"]');
    expect(cards).toHaveLength(2);
    const untitled = cards[0] as HTMLElement;
    expect(untitled.querySelector('h3')).toBeNull();
    expect(within(untitled).getByText('7')).toBeTruthy();
  });

  test('in the designer reads "Untitled", and both titles cleared are sent as none', async () => {
    const mock = api([card({ ar: 'كل المشاريع', en: 'All projects' }, 0)]);
    const user = userEvent.setup();
    renderApp({ path: '/dashboards/design', session: sessionFor(['R02']) });
    await screen.findByRole('heading', { level: 1, name: en('dashboards.designer.title') });

    await user.click(
      await screen.findByRole('button', {
        name: (name) =>
          plain(name) === plain(en('dashboards.designer.editVisual', { title: 'All projects' })),
      }),
    );
    await user.clear(screen.getByLabelText(en('dashboards.designer.titleAr')));
    await user.clear(screen.getByLabelText(en('dashboards.designer.titleEn')));

    expect(await screen.findByText(en('dashboards.designer.untitled'))).toBeTruthy();
    await waitFor(() => {
      const last = mock.requestsTo('POST', /^\/portfolio-insights\/design\/preview$/).at(-1);
      expect(sent(last?.body)[0]?.title).toBeNull();
    });
  });
});
