import { describe, expect, test } from 'vitest';

import { type PermissionCode } from '@/features/identity-access/permissions/permissionCodes.ts';

import { type Visual } from './designApi.ts';
import { drawableVariant, mayDraw, visualPermissions } from './designAccess.ts';

// What a role may draw (12 Dec 2026, "for each role make their own options"): the API's PortfolioDesignTable.PermissionsOf, so the designer
// offers only what the role's dashboard shows.

const base: Visual = {
  title: { ar: '', en: '' },
  visualType: 'CARD',
  measures: ['PROJECTS'],
  groupBy: 'NONE',
  layoutColumn: 0,
  layoutRow: 0,
  layoutWidth: 4,
  layoutHeight: 2,
};

/** A Project Manager (R04) as shipped: the status figures, risks and update requests, no headline, breakdown or follow-up figures. */
const projectManager = (code: PermissionCode) =>
  code === 'PORTFOLIO_STATUS_VIEW' || code === 'RISK_VIEW' || code === 'EXTERNAL_REQUEST_VIEW';
const isProjectManager = (visual: Visual) => mayDraw(visual, projectManager);

describe('the permissions a visual is read under', () => {
  test('an ungrouped headline figure needs the summary; an on-plan figure alone needs only the status', () => {
    expect(visualPermissions(base)).toEqual(['PORTFOLIO_SUMMARY_VIEW']);
    expect(visualPermissions({ ...base, measures: ['ON_TRACK'] })).toEqual([
      'PORTFOLIO_STATUS_VIEW',
    ]);
    expect(visualPermissions({ ...base, measures: ['ON_TRACK', 'PROJECTS'] })).toEqual([
      'PORTFOLIO_SUMMARY_VIEW',
      'PORTFOLIO_STATUS_VIEW',
    ]);
  });

  test('a grouped figure needs its grouping’s, and a follow-up figure its own too', () => {
    expect(visualPermissions({ ...base, visualType: 'BAR', groupBy: 'STATUS' })).toEqual([
      'PORTFOLIO_STATUS_VIEW',
    ]);
    expect(visualPermissions({ ...base, visualType: 'BAR', groupBy: 'SECTOR' })).toEqual([
      'PORTFOLIO_BREAKDOWN_VIEW',
    ]);
    expect(
      visualPermissions({
        ...base,
        visualType: 'BAR',
        groupBy: 'STATUS',
        measures: ['FOLLOW_UP_LATE'],
      }),
    ).toEqual(['PORTFOLIO_STATUS_VIEW', 'PORTFOLIO_FOLLOW_UP_VIEW']);
  });

  test('a column table needs each project detail column’s grouping, the ungrouped one for a title', () => {
    const table: Visual = {
      ...base,
      visualType: 'TABLE',
      measures: [],
      columns: [
        { kind: 'DIMENSION', key: 'STATUS', aggregation: 'NONE' },
        { kind: 'MEASURE', key: 'PROJECTS', aggregation: null },
      ],
    };
    expect(visualPermissions(table)).toEqual(['PORTFOLIO_STATUS_VIEW']);
    expect(
      visualPermissions({
        ...table,
        columns: [{ kind: 'DIMENSION', key: 'TITLE', aggregation: 'NONE' }],
      }),
    ).toEqual(['PORTFOLIO_SUMMARY_VIEW']);
  });

  test('a visual of records needs only its source’s permission', () => {
    expect(visualPermissions({ ...base, source: 'RISKS', measures: [] })).toEqual(['RISK_VIEW']);
    expect(
      visualPermissions({ ...base, visualType: 'GAUGE', source: 'UPDATE_REQUESTS', measures: [] }),
    ).toEqual(['EXTERNAL_REQUEST_VIEW']);
    expect(
      visualPermissions({ ...base, visualType: 'TABLE', source: 'FOLLOW_UP', measures: [] }),
    ).toEqual(['PORTFOLIO_FOLLOW_UP_VIEW']);
  });

  test('text boxes draw no figures, and a container needs what its children need', () => {
    expect(isProjectManager({ ...base, visualType: 'TEXT', measures: [] })).toBe(true);
    expect(
      isProjectManager({ ...base, visualType: 'CONTAINER', measures: [], children: [base] }),
    ).toBe(false);
  });
});

describe('a visual as the role may draw it', () => {
  test('a card of projects becomes the first figure the role shows, titled after it', () => {
    const card = drawableVariant(base, isProjectManager);
    expect(card).toMatchObject({ measures: ['ON_TRACK'], groupBy: 'NONE' });
    expect(card?.title.en).not.toBe('');
  });

  test('a bar by portfolio becomes a bar by status; a table starts from the status column', () => {
    expect(
      drawableVariant({ ...base, visualType: 'BAR', groupBy: 'PORTFOLIO' }, isProjectManager),
    ).toMatchObject({ measures: ['PROJECTS'], groupBy: 'STATUS' });
    expect(
      drawableVariant(
        {
          ...base,
          visualType: 'TABLE',
          measures: [],
          columns: [{ kind: 'DIMENSION', key: 'SECTOR', aggregation: 'NONE' }],
        },
        isProjectManager,
      )?.columns?.[0],
    ).toMatchObject({ kind: 'DIMENSION', key: 'STATUS' });
  });

  test('a map, which groups by places, and follow-up projects have nothing the role shows', () => {
    expect(
      drawableVariant({ ...base, visualType: 'MAP', groupBy: 'CITY' }, isProjectManager),
    ).toBeNull();
    expect(
      drawableVariant(
        { ...base, visualType: 'TABLE', source: 'FOLLOW_UP', measures: [] },
        isProjectManager,
      ),
    ).toBeNull();
  });

  test('a visual of risks or update requests stays as it is for a role that sees those records', () => {
    const risks: Visual = { ...base, source: 'RISKS', measures: [] };
    const requests: Visual = {
      ...base,
      visualType: 'GAUGE',
      source: 'UPDATE_REQUESTS',
      measures: [],
    };
    expect(drawableVariant(risks, isProjectManager)).toBe(risks);
    expect(drawableVariant(requests, isProjectManager)).toBe(requests);
  });
});
