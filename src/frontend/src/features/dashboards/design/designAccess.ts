import { useCallback } from 'react';

import { type PermissionCode } from '@/features/identity-access/permissions/permissionCodes.ts';
import { usePermissions } from '@/features/identity-access/permissions/permissions.ts';

import { FOLLOW_UP_MEASURES, type GroupBy, ON_PLAN_MEASURES, type Visual } from './designApi.ts';
import { sourceOf } from './recordSources.ts';
import { isRecordsSource } from './recordFields.ts';
import { NO_FIELD_DATA } from './fields.ts';
import { autoTitle, GROUP_BYS, groupBysFor, measuresFor } from './visuals.ts';

// What a person's role may draw on the Portfolio dashboard (12 Dec 2026, "for each role make their own options"): the API's rule
// (PortfolioDesignTable.PermissionsOf), so the designer offers only what the dashboard would show the person, and never a visual the API withholds.

/** The permission that shows a grouping: the headline and portfolios, the breakdowns, or statuses, stages and the on-plan indicator. */
export function groupByPermission(groupBy: GroupBy): PermissionCode {
  switch (groupBy) {
    case 'NONE':
    case 'PORTFOLIO':
      return 'PORTFOLIO_SUMMARY_VIEW';
    case 'STATUS':
    case 'STAGE':
    case 'ON_PLAN':
      return 'PORTFOLIO_STATUS_VIEW';
    default:
      return 'PORTFOLIO_BREAKDOWN_VIEW';
  }
}

/** The permission a figure needs of its own: an on-plan box its section's, a follow-up reason's box that section's; null for a headline figure. */
export function measurePermission(measure: string): PermissionCode | null {
  if ((ON_PLAN_MEASURES as readonly string[]).includes(measure)) {
    return 'PORTFOLIO_STATUS_VIEW';
  }
  return (FOLLOW_UP_MEASURES as readonly string[]).includes(measure)
    ? 'PORTFOLIO_FOLLOW_UP_VIEW'
    : null;
}

/** A table column's grouping by a project detail: the grouping of that name; any other (a project's title or ID) as an ungrouped visual's. */
function dimensionGroupBy(key: string): GroupBy {
  return GROUP_BYS.find((groupBy) => groupBy === key) ?? 'NONE';
}

/**
 * The permissions a visual's records are read under: its grouping's (a column table's, each project detail column's grouping's, or an ungrouped
 * visual's when it names none), then each figure's own. An ungrouped visual whose every figure has its own permission needs those alone. A visual
 * of records needs only its source's permission (RECORD_PERMISSION). Text boxes, containers and sections draw no figures of their own and need none.
 */
export function visualPermissions(visual: Visual): PermissionCode[] {
  if (
    visual.visualType === 'TEXT' ||
    visual.visualType === 'CONTAINER' ||
    (visual.section !== undefined && visual.section !== null)
  ) {
    return [];
  }
  // A visual of records is read under its source's permission alone, as the API reads it.
  const records = RECORD_PERMISSION[sourceOf(visual)];
  if (records !== undefined) {
    return [records];
  }
  const columns = visual.visualType === 'TABLE' ? (visual.columns ?? []) : [];
  let own: (PermissionCode | null)[];
  let grouping: PermissionCode[];
  if (columns.length > 0) {
    own = columns
      .filter((column) => column.kind === 'MEASURE')
      .map((column) => measurePermission(column.key));
    grouping = columns
      .filter((column) => column.kind === 'DIMENSION')
      .map((column) => groupByPermission(dimensionGroupBy(column.key)));
    const ownOnly =
      grouping.length === 0 &&
      own.length === columns.length &&
      own.every((permission) => permission !== null);
    if (grouping.length === 0 && !ownOnly) {
      grouping = [groupByPermission('NONE')];
    }
  } else {
    own = visual.measures.map(measurePermission);
    const ownOnly =
      visual.groupBy === 'NONE' && own.length > 0 && own.every((permission) => permission !== null);
    grouping = ownOnly ? [] : [groupByPermission(visual.groupBy)];
  }
  return [
    ...new Set([
      ...grouping,
      ...own.filter((permission): permission is PermissionCode => permission !== null),
    ]),
  ];
}

/** The permission each record source is read under, as its reader on the API reads it. */
const RECORD_PERMISSION: Partial<Record<string, PermissionCode>> = {
  RISKS: 'RISK_VIEW',
  UPDATE_REQUESTS: 'EXTERNAL_REQUEST_VIEW',
  FOLLOW_UP: 'PORTFOLIO_FOLLOW_UP_VIEW',
};

/** Whether `can` holds every permission a visual (and each child of a container) is read under. */
export function mayDraw(visual: Visual, can: (code: PermissionCode) => boolean): boolean {
  return (
    visualPermissions(visual).every((code) => can(code)) &&
    (visual.children ?? []).every((child) => mayDraw(child, can))
  );
}

/** `mayDraw` for the person signed in. */
export function useMayDraw(): (visual: Visual) => boolean {
  const permissions = usePermissions();
  return useCallback(
    (visual: Visual) => mayDraw(visual, (code) => permissions.can(code)),
    [permissions],
  );
}

/**
 * `visual` as the person may draw it: itself when it may be drawn, else the type's first figure and grouping the person's role shows (a table, a
 * project detail column and a count of projects), titled after them; null when the type has nothing the role shows.
 */
export function drawableVariant(visual: Visual, may: (visual: Visual) => boolean): Visual | null {
  if (may(visual)) {
    return visual;
  }
  // A visual of records keeps its records: it has no other figures to fall back on.
  if (isRecordsSource(sourceOf(visual))) {
    return null;
  }
  const type = visual.visualType;
  const titled = (candidate: Visual): Visual => ({
    ...candidate,
    title: { ar: autoTitle(candidate, 'ar'), en: autoTitle(candidate, 'en') },
  });
  const candidates: Visual[] =
    type === 'TABLE'
      ? GROUP_BYS.filter((groupBy) => groupBy !== 'NONE').map((groupBy) => ({
          ...visual,
          ...NO_FIELD_DATA,
          source: null,
          measures: [],
          groupBy: 'NONE',
          columns: [
            { kind: 'DIMENSION', key: groupBy, aggregation: 'NONE' },
            { kind: 'MEASURE', key: 'PROJECTS', aggregation: null },
          ],
        }))
      : groupBysFor(type).flatMap((groupBy) =>
          measuresFor(type).map((measure) => ({
            ...visual,
            ...NO_FIELD_DATA,
            source: null,
            columnField: null,
            measures: [measure],
            groupBy,
          })),
        );
  const found = candidates.find(may);
  return found === undefined ? null : titled(found);
}
