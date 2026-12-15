import { screen, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import { dashboardView, unknownWidget, widget, withDashboards } from '@/test/dashboardFixtures.ts';
import { sessionFor } from '@/test/identityAccessFixtures.ts';
import { type MockApi, mockApi } from '@/test/mockApi.ts';
import { designFieldsFixture } from '@/test/portfolioInsightFixtures.ts';
import { withProjectLookups } from '@/test/projectFixtures.ts';
import { renderApp } from '@/test/renderApp.tsx';

import { type DashboardWidgetResult } from '../api/types.ts';
import { type DesignView, type Visual, type VisualResult } from './designApi.ts';

// One visual per governed widget (19 Nov 2026, docs/architecture/dashboard-designer-widgets.md): a design saved with DASHBOARD_WIDGET visuals
// draws each widget the caller sees. The API reads them as normal visuals since 9 Dec 2026; this stand-in sends them as saved.

const plain = (text: string | null | undefined) => (text ?? '').replace(/[⁨⁩]/g, '');

const DASHBOARD = '/dashboards?dashboard=PORTFOLIO';

const HEALTH = widget({
  code: 'CURRENT_HEALTH',
  title: { en: 'Current health', ar: 'الصحة الحالية' },
  layoutSpan: 4,
});
const LIFECYCLE = widget({
  code: 'PROJECTS_BY_LIFECYCLE',
  title: { en: 'Projects by lifecycle', ar: 'المشاريع حسب المرحلة' },
  widgetType: 'STATUS_DISTRIBUTION',
  layoutSpan: 6,
  data: {
    state: null,
    figures: [],
    distribution: [{ key: 'ACTIVE', label: null, count: 2 }],
    series: [],
  },
});
const HIDDEN = widget({
  code: 'SCHEDULE_HEALTH',
  title: { en: 'Schedule health', ar: 'صحة الجدول' },
  isOptionalVisibility: true,
  isHidden: true,
});
const RESTRICTED = unknownWidget('RESTRICTED', {
  code: 'FINANCIAL_POSITION',
  title: { en: 'Financial position', ar: 'الوضع المالي' },
});
const WIDGETS: DashboardWidgetResult[] = [HEALTH, LIFECYCLE, HIDDEN, RESTRICTED];

function visualsSent(body: unknown): Visual[] {
  return (body as { visuals: Visual[] }).visuals;
}

const echo = (visuals: Visual[]): VisualResult[] =>
  // These designs hold no container, so a result has no children.
  visuals.map(({ children: _children, ...visual }) => ({ ...visual, groups: [] }));

/** The Portfolio dashboard's API with these widgets; the design read is the standard one (all the widgets in one section) unless given. */
function api(design?: DesignView): MockApi {
  const mock = mockApi();
  withProjectLookups(mock);
  withDashboards(mock, { views: { PORTFOLIO: dashboardView('PORTFOLIO', { widgets: WIDGETS }) } });
  if (design !== undefined) {
    mock.on('GET', /^\/portfolio-insights\/design$/, { body: design });
  }
  return mock
    .on('GET', /^\/portfolio-insights\/design\/fields$/, { body: designFieldsFixture() })
    .on('POST', /^\/portfolio-insights\/design\/preview$/, (request) => ({
      body: { isStandard: false, updatedAt: null, visuals: echo(visualsSent(request.body)) },
    }))
    .on('PUT', /^\/portfolio-insights\/design$/, (request) => ({
      body: {
        isStandard: false,
        updatedAt: '2026-11-19T09:00:00Z',
        visuals: echo(visualsSent(request.body)),
      },
    }));
}

const session = () => sessionFor(['R02']);

function widgetVisual(
  code: string,
  title: string,
  [layoutColumn, layoutRow, layoutWidth, layoutHeight]: [number, number, number, number],
): VisualResult {
  return {
    title: { ar: title, en: title },
    visualType: 'SECTION',
    measures: [],
    groupBy: 'NONE',
    section: 'DASHBOARD_WIDGET',
    widgetCode: code,
    layoutColumn,
    layoutRow,
    layoutWidth,
    layoutHeight,
    groups: [],
  };
}

/** The drawn widget visuals on the dashboard, in the page's order: each one's title and the widget its card draws. */
function drawnWidgets() {
  return [...document.querySelectorAll<HTMLElement>('[data-section-code="DASHBOARD_WIDGET"]')].map(
    (frame) => ({
      title: plain(frame.querySelector('h3')?.textContent),
      widgets: [...frame.querySelectorAll<HTMLElement>('[data-widget]')].map(
        (card) => card.dataset.widget,
      ),
      headings: within(frame).getAllByRole('heading').length,
    }),
  );
}

describe('the dashboard draws each widget as its own visual', () => {
  test('from a split design; a restricted, hidden or missing widget leaves no empty row', async () => {
    api({
      isStandard: false,
      updatedAt: '2026-11-19T09:00:00Z',
      visuals: [
        widgetVisual('CURRENT_HEALTH', 'Health now', [0, 0, 6, 5]),
        widgetVisual('FINANCIAL_POSITION', 'Financial position', [6, 0, 6, 5]),
        widgetVisual('SCHEDULE_HEALTH', 'Schedule health', [0, 5, 6, 5]),
        widgetVisual('NO_LONGER_THERE', 'Gone', [6, 5, 6, 5]),
        widgetVisual('PROJECTS_BY_LIFECYCLE', 'Lifecycle', [0, 10, 6, 7]),
      ],
    });
    renderApp({ path: DASHBOARD, session: session() });
    const lifecycle = await screen.findByRole('region', { name: 'Lifecycle' });

    expect(drawnWidgets()).toEqual([
      { title: 'Health now', widgets: ['CURRENT_HEALTH'], headings: 1 },
      { title: 'Lifecycle', widgets: ['PROJECTS_BY_LIFECYCLE'], headings: 1 },
    ]);
    // Placement is free (19 Nov 2026): the widgets stay where they were placed, and the rows left empty by those not shown are taken out,
    // so the last widget rises to the row under the first, in its own column.
    expect(lifecycle.style.getPropertyValue('--visual-row')).toBe('6');
    expect(lifecycle.style.getPropertyValue('--visual-column')).toBe('1');
  });
});
