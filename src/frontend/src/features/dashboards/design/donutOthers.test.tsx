import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import { translate } from '@/shared/i18n/i18n.ts';
import { dashboardView, withDashboards } from '@/test/dashboardFixtures.ts';
import { sessionFor } from '@/test/identityAccessFixtures.ts';
import { mockApi } from '@/test/mockApi.ts';
import { designFieldsFixture } from '@/test/portfolioInsightFixtures.ts';
import { JEDDAH_CITY_ID, RIYADH_CITY_ID, withProjectLookups } from '@/test/projectFixtures.ts';
import { renderApp } from '@/test/renderApp.tsx';

import { type DesignView, type VisualGroup, type VisualResult } from './designApi.ts';

// A pie's "others" (4 Dec 2026: "what are the 8 others?", "why is it not clickable?"): its tooltip lists the groups it puts together, and it
// opens the register with all of them, as the register takes a set of values in each grouping filter.

const en = (key: string, params?: Record<string, string | number>) => translate('en', key, params);
const plain = (text: string | null | undefined) => (text ?? '').replace(/[\u2068\u2069]/g, '');
const LIST = 'Riyadh: 2\nJeddah: 1';

const city = (key: string | null, projects: number): VisualGroup => ({
  key,
  label: null,
  projects,
  measured: projects,
  valueEntered: projects,
  values: [projects],
  onPlan: null,
});

function donut(
  groups: VisualGroup[],
  measures: VisualResult['measures'] = ['PROJECTS'],
): DesignView {
  return {
    isStandard: false,
    updatedAt: '2026-12-04T09:00:00Z',
    visuals: [
      {
        title: { ar: 'المشاريع حسب المدينة', en: 'Projects by city' },
        visualType: 'DONUT',
        measures,
        groupBy: 'CITY',
        layoutColumn: 0,
        layoutRow: 0,
        layoutWidth: 6,
        layoutHeight: 5,
        groups,
        children: null,
      },
    ],
  };
}

function api(view: DesignView) {
  const mock = mockApi();
  withProjectLookups(mock);
  withDashboards(mock, { views: { PORTFOLIO: dashboardView('PORTFOLIO') } });
  return mock
    .on('GET', /^\/portfolio-insights\/design$/, { body: view })
    .on('GET', /^\/portfolio-insights\/design\/fields$/, { body: designFieldsFixture() });
}

const BIG = ['c1', 'c2', 'c3', 'c4', 'c5'].map((key, index) => city(key, 20 - index));

async function othersRow() {
  const table = await screen.findByRole('table', { name: 'Projects by city' });
  const row = within(table)
    .getAllByRole('row')
    .find((one) => one.getAttribute('data-bucket') === 'other');
  if (row === undefined) {
    throw new Error('The others row is not there');
  }
  return row;
}

describe('a pie\'s "others"', () => {
  test('lists its groups in its tooltip and opens the register with all of them', async () => {
    api(donut([...BIG, city(RIYADH_CITY_ID, 2), city(JEDDAH_CITY_ID, 1)]));
    renderApp({ path: '/dashboards?dashboard=PORTFOLIO', session: sessionFor(['R02']) });

    const link = within(await othersRow()).getByRole('link', {
      name: en('dashboards.designer.other', { count: 2 }),
    });
    const query = new URLSearchParams(link.getAttribute('href')?.split('?')[1]);
    expect(query.get('cityItemId')).toBe(`${RIYADH_CITY_ID},${JEDDAH_CITY_ID}`);
    expect(query.get('registered')).toBe('true');
    await waitFor(() => {
      expect(plain(link.getAttribute('data-tip-list'))).toBe(LIST);
    });
    expect(link.getAttribute('data-tip-detail')).toBe(
      en('dashboards.drill.projects', { count: 3 }),
    );

    const segment = document.querySelector('.donut__segment:last-of-type');
    expect(plain(segment?.getAttribute('data-tip-list'))).toBe(LIST);
    expect(segment?.classList.contains('is-linked')).toBe(true);
  });

  test('of a figure the Follow-up list counts still names its groups, with no link', async () => {
    api(donut([...BIG, city(RIYADH_CITY_ID, 2), city(JEDDAH_CITY_ID, 1)], ['NEEDING_FOLLOW_UP']));
    renderApp({ path: '/dashboards?dashboard=PORTFOLIO', session: sessionFor(['R02']) });

    const row = await othersRow();
    expect(within(row).queryByRole('link')).toBeNull();
    await waitFor(() => {
      expect(
        plain(
          within(row)
            .getByText(en('dashboards.designer.other', { count: 2 }))
            .getAttribute('data-tip-list'),
        ),
      ).toBe(LIST);
    });
  });

  test('with the projects naming no city among its groups has no link: no filter names "no city"', async () => {
    api(donut([...BIG, city(RIYADH_CITY_ID, 2), city(null, 1)]));
    renderApp({ path: '/dashboards?dashboard=PORTFOLIO', session: sessionFor(['R02']) });

    expect(within(await othersRow()).queryByRole('link')).toBeNull();
  });
});
