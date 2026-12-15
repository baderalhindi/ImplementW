import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test } from 'vitest';

import { translate } from '@/shared/i18n/i18n.ts';
import { dashboardView, withDashboards } from '@/test/dashboardFixtures.ts';
import { sessionFor } from '@/test/identityAccessFixtures.ts';
import { mockApi } from '@/test/mockApi.ts';
import { designFieldsFixture } from '@/test/portfolioInsightFixtures.ts';
import { withProjectLookups } from '@/test/projectFixtures.ts';
import { renderApp } from '@/test/renderApp.tsx';

// The designer's side pane folds (8 Dec 2026), as Power BI's Visualizations pane: the chevron hides the gallery and the properties,
// leaving a strip with the chevron to show them again; the choice is remembered on the device.

const en = (key: string) => translate('en', key);

function api(): void {
  const mock = mockApi();
  withProjectLookups(mock);
  withDashboards(mock, { views: { PORTFOLIO: dashboardView('PORTFOLIO') } });
  mock
    .on('GET', /^\/portfolio-insights\/design$/, {
      body: { isStandard: true, updatedAt: null, visuals: [] },
    })
    .on('GET', /^\/portfolio-insights\/design\/fields$/, { body: designFieldsFixture() })
    .on('POST', /^\/portfolio-insights\/design\/preview$/, { body: { visuals: [] } });
}

afterEach(() => {
  window.localStorage.clear();
});

describe('the designer pane', () => {
  test('hides and shows the gallery and properties, remembering the choice', async () => {
    api();
    renderApp({ path: '/dashboards/design', session: sessionFor(['R02']) });
    await screen.findByRole('heading', { level: 2, name: en('dashboards.designer.gallery') });

    const hide = screen.getByRole('button', { name: en('dashboards.designer.hidePane') });
    expect(hide.getAttribute('aria-expanded')).toBe('true');
    await userEvent.click(hide);

    expect(screen.queryByRole('heading', { name: en('dashboards.designer.gallery') })).toBeNull();
    expect(
      screen.queryByRole('heading', { name: en('dashboards.designer.properties') }),
    ).toBeNull();
    const show = screen.getByRole('button', { name: en('dashboards.designer.showPane') });
    expect(show.getAttribute('aria-expanded')).toBe('false');
    expect(window.localStorage.getItem('pmplatform.designer.paneHidden')).toBe('true');

    await userEvent.click(show);
    expect(
      screen.getByRole('heading', { level: 2, name: en('dashboards.designer.gallery') }),
    ).toBeTruthy();
    expect(window.localStorage.getItem('pmplatform.designer.paneHidden')).toBe('false');
  });
});
