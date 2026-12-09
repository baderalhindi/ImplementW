import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';

import { translate } from '@/shared/i18n/i18n.ts';
import { dashboardView, withDashboards } from '@/test/dashboardFixtures.ts';
import { sessionFor } from '@/test/identityAccessFixtures.ts';
import { type MockApi, mockApi } from '@/test/mockApi.ts';
import {
  designFieldsFixture,
  fullInsights,
  standardDesignOf,
} from '@/test/portfolioInsightFixtures.ts';
import { withProjectLookups } from '@/test/projectFixtures.ts';
import { renderApp } from '@/test/renderApp.tsx';

import {
  type DesignView,
  type Measure,
  type Visual,
  type VisualGroup,
  type VisualResult,
} from './designApi.ts';

// The box sections' figures (20 Nov 2026, docs/architecture/dashboard-designer-box-sections.md): the API reads the On-plan indicator and the
// follow-up reasons as a CONTAINER of a card per box (9 Dec 2026). Its nine figures are mocked here (the API answers each card with its
// box's count).

const en = (key: string, params?: Record<string, string | number>) => translate('en', key, params);
const plain = (text: string | null | undefined) =>
  (text ?? '')
    .replace(/[\u2068\u2069\u00a0]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const DESIGNER = '/dashboards/design';
const DASHBOARD = '/dashboards?dashboard=PORTFOLIO';

const group = (values: (number | null)[]): VisualGroup => ({
  key: null,
  label: null,
  projects: 9,
  measured: 6,
  valueEntered: 6,
  values,
  onPlan: null,
});

/** The count the mocked API gives each figure: the box counts of fullInsights(), 7 for any other. */
function countOf(measure: Measure): number {
  const { onPlan, followUpReasons } = fullInsights();
  const counts: Partial<Record<Measure, number | undefined>> = {
    ON_TRACK: onPlan?.onTrack,
    LATE: onPlan?.late,
    STALLED: onPlan?.stalled,
    NOT_MEASURED: onPlan?.notMeasured,
    FOLLOW_UP_STALLED: followUpReasons?.stalled,
    FOLLOW_UP_SUSPENDED: followUpReasons?.suspended,
    FOLLOW_UP_LATE: followUpReasons?.late,
    FOLLOW_UP_ACTION_OVERDUE: followUpReasons?.overdueAction,
    FOLLOW_UP_OPEN_OBSTACLE: followUpReasons?.openObstacle,
    NEEDING_FOLLOW_UP: followUpReasons?.total,
  };
  return counts[measure] ?? 7;
}

function calculated(visual: Visual): VisualResult {
  const { children, ...rest } = visual;
  if (visual.visualType === 'CONTAINER') {
    return { ...rest, groups: [], children: (children ?? []).map(calculated) };
  }
  return {
    ...rest,
    groups: visual.visualType === 'SECTION' ? [] : [group(visual.measures.map(countOf))],
    children: null,
  };
}

function visualsSent(body: unknown): Visual[] {
  return (body as { visuals: Visual[] }).visuals;
}

function api(design: DesignView = standardDesignOf(fullInsights())): MockApi {
  const mock = mockApi();
  withProjectLookups(mock);
  withDashboards(mock, { views: { PORTFOLIO: dashboardView('PORTFOLIO') } });
  const view = (visuals: Visual[]) => ({
    isStandard: false,
    updatedAt: null,
    visuals: visuals.map(calculated),
  });
  return mock
    .on('GET', /^\/portfolio-insights$/, { body: fullInsights() })
    .on('GET', /^\/portfolio-insights\/design$/, { body: design })
    .on('GET', /^\/portfolio-insights\/design\/fields$/, { body: designFieldsFixture() })
    .on('POST', /^\/portfolio-insights\/design\/preview$/, (request) => ({
      body: view(visualsSent(request.body)),
    }))
    .on('PUT', /^\/portfolio-insights\/design$/, (request) => ({
      body: view(visualsSent(request.body)),
    }));
}

const session = () => sessionFor(['R02']);

const settings = () => screen.getByRole('region', { name: en('dashboards.designer.properties') });

const ON_PLAN_BOXES: readonly (readonly [Measure, string])[] = [
  ['ON_TRACK', 'projects.onPlan.ON_TRACK'],
  ['LATE', 'projects.onPlan.LATE'],
  ['STALLED', 'projects.onPlan.STALLED'],
  ['NOT_MEASURED', 'dashboards.insights.notMeasured'],
];

const REASON_BOXES: readonly (readonly [Measure, string])[] = [
  ['FOLLOW_UP_STALLED', 'projects.followUpReason.STALLED'],
  ['FOLLOW_UP_SUSPENDED', 'projects.followUpReason.SUSPENDED'],
  ['FOLLOW_UP_LATE', 'projects.followUpReason.LATE'],
  ['FOLLOW_UP_ACTION_OVERDUE', 'projects.followUpReason.ACTION_OVERDUE'],
  ['FOLLOW_UP_OPEN_OBSTACLE', 'projects.followUpReason.OPEN_OBSTACLE'],
  ['NEEDING_FOLLOW_UP', 'dashboards.insights.total'],
];

describe('the new figures', () => {
  const NEW_FIGURES: readonly (readonly [Measure, string])[] = [
    ...ON_PLAN_BOXES.map(([measure, label]) => [measure, label] as const),
    ...REASON_BOXES.filter(([measure]) => measure !== 'NEEDING_FOLLOW_UP'),
  ];
  const source = (measure: Measure) =>
    en(
      `dashboards.designer.measureSource.${measure.startsWith('FOLLOW_UP_') ? 'FOLLOW_UP' : 'ON_PLAN'}`,
    );

  test('are offered in the Portfolio figures of a card, each beside where its boxes are', async () => {
    api({ isStandard: true, updatedAt: null, visuals: [] });
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await screen.findByRole('heading', { level: 1, name: en('dashboards.designer.title') });
    await user.click(
      await waitFor(() => {
        const tile = screen.getByRole('button', { name: en('dashboards.designer.type.CARD') });
        expect(tile.hasAttribute('disabled')).toBe(false);
        return tile;
      }),
    );
    for (const [measure, label] of NEW_FIGURES) {
      expect(en(`dashboards.designer.measure.${measure}`)).toBe(en(label));
      expect(
        // An option of the values picker (9 Dec 2026): its name, then its kind after a dot.
        within(settings()).getByRole('option', {
          name: (name) =>
            name.replace(/[\s·]/g, '') === `${en(label)}${source(measure)}`.replace(/\s/g, ''),
        }),
      ).toBeTruthy();
    }
  });

  test('are offered in a table’s Add column', async () => {
    api({ isStandard: true, updatedAt: null, visuals: [] });
    const user = userEvent.setup();
    renderApp({ path: DESIGNER, session: session() });
    await screen.findByRole('heading', { level: 1, name: en('dashboards.designer.title') });
    await user.click(
      await waitFor(() => {
        const tile = screen.getByRole('button', { name: en('dashboards.designer.type.TABLE') });
        expect(tile.hasAttribute('disabled')).toBe(false);
        return tile;
      }),
    );
    await user.click(
      within(settings()).getByRole('button', { name: en('dashboards.designer.addColumn') }),
    );
    for (const [measure, label] of NEW_FIGURES) {
      expect(
        within(settings()).getByRole('button', {
          name: (name) =>
            plain(name).startsWith(plain(en(label))) && plain(name).includes(source(measure)),
        }),
      ).toBeTruthy();
    }
  });

  test.each([
    ['LATE', '/projects?registered=true&onPlan=LATE'],
    ['NOT_MEASURED', '/projects?registered=true&onPlan=NOT_MEASURED'],
    ['FOLLOW_UP_ACTION_OVERDUE', '/projects/follow-up?mainReason=ACTION_OVERDUE'],
  ] as const)(
    'a card of %s on the dashboard draws its count and opens its records',
    async (measure, href) => {
      const cardOf: VisualResult = {
        title: { ar: 'Box', en: 'Box' },
        visualType: 'CARD',
        measures: [measure],
        groupBy: 'NONE',
        layoutColumn: 0,
        layoutRow: 0,
        layoutWidth: 3,
        layoutHeight: 2.5,
        groups: [group([4])],
        children: null,
      };
      api({
        isStandard: false,
        updatedAt: '2026-11-20T09:00:00Z',
        visuals: [
          {
            title: { ar: 'Boxes', en: 'Boxes' },
            visualType: 'CONTAINER',
            measures: [],
            groupBy: 'NONE',
            layoutColumn: 0,
            layoutRow: 0,
            layoutWidth: 6,
            layoutHeight: 4,
            groups: [],
            children: [cardOf],
          },
        ],
      });
      renderApp({ path: DASHBOARD, session: session() });

      const frame = await screen.findByRole('region', { name: 'Boxes' });
      expect(within(frame).getByText('4')).toBeTruthy();
      const link = within(frame).getByRole('link', { name: 'Box' });
      expect(link.getAttribute('href')).toBe(href);
    },
  );
});
