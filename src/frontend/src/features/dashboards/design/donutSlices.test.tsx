import { screen, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import { dashboardView, withDashboards } from '@/test/dashboardFixtures.ts';
import { sessionFor } from '@/test/identityAccessFixtures.ts';
import { mockApi } from '@/test/mockApi.ts';
import { designFieldsFixture } from '@/test/portfolioInsightFixtures.ts';
import { withProjectLookups } from '@/test/projectFixtures.ts';
import { renderApp } from '@/test/renderApp.tsx';

import { type DesignView, type Visual } from './designApi.ts';
import { drawsSlices, withType } from './visuals.ts';

// A pie or donut grouped by nothing draws each of its values as a slice of one whole (9 Dec 2026, as Power BI's donut with several values and
// no Legend): the KPI condition's ring, a slice per condition.

const KPI = 'FINANCIAL_KPI.KPI_CONDITION';

function kpiDonut(values: (number | null)[]): DesignView {
  return {
    isStandard: false,
    updatedAt: '2026-12-09T09:00:00Z',
    visuals: [
      {
        title: { ar: 'حالة مؤشرات الأداء', en: 'KPI condition' },
        visualType: 'DONUT',
        measures: [],
        values: ['RAG_GREEN', 'RAG_AMBER', 'RAG_RED', 'NOT_PUBLISHED'].map((code) => ({
          field: `${KPI}.${code}`,
          aggregation: 'SUM' as const,
        })),
        valueTypes: ['COUNT', 'COUNT', 'COUNT', 'COUNT'],
        groupBy: 'NONE',
        layoutColumn: 0,
        layoutRow: 0,
        layoutWidth: 6,
        layoutHeight: 6,
        groups: [
          {
            key: null,
            label: null,
            projects: 4,
            measured: 4,
            valueEntered: 4,
            values,
            onPlan: null,
          },
        ],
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

describe('a donut of slices', () => {
  test('draws a slice per value, named by its field, in its order; an empty one keeps its legend row and draws no slice', async () => {
    api(kpiDonut([3, 0, 1, 2]));
    renderApp({ path: '/dashboards?dashboard=PORTFOLIO', session: sessionFor(['R02']) });

    const table = await screen.findByRole('table', { name: 'KPI condition' });
    const rows = within(table)
      .getAllByRole('row')
      .filter((row) => row.hasAttribute('data-bucket'));
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('KPIs on target'),
      expect.stringMatching(/KPIs near target\s*0$/),
      expect.stringContaining('KPIs off target'),
      expect.stringContaining('KPIs not yet reported'),
    ]);
    expect(document.querySelectorAll('.donut__segment')).toHaveLength(3);
    expect(document.body.textContent).toContain('6');
  });

  test('is a pie or donut grouped by nothing with no Legend; a card turned into a donut is grouped', () => {
    const [slices] = kpiDonut([1]).visuals;
    if (slices === undefined) {
      throw new Error('No visual');
    }
    expect(drawsSlices(slices)).toBe(true);
    expect(drawsSlices({ ...slices, groupBy: 'SECTOR' })).toBe(false);
    expect(drawsSlices({ ...slices, visualType: 'BAR' })).toBe(false);
    const card: Visual = {
      title: { ar: 'م', en: 'P' },
      visualType: 'CARD',
      measures: ['PROJECTS'],
      groupBy: 'NONE',
      layoutColumn: 0,
      layoutRow: 0,
      layoutWidth: 4,
      layoutHeight: 2,
    };
    expect(withType(card, 'DONUT').groupBy).toBe('PORTFOLIO');
    // A donut of slices turned into a pie keeps drawing slices.
    expect(withType({ ...card, visualType: 'DONUT' }, 'PIE').groupBy).toBe('NONE');
  });
});
