import { useListParams } from '@/shared/api/useListParams.ts';

import { isProjectStatus } from '../presentation.ts';

/**
 * The register's filter bar parameters besides `q`, `status` and the two organization ones (the 2 Nov 2026 review, R3-1), then those a dashboard
 * count opens the register with (review round 8, point 01).
 */
export const ITEM_FILTERS = [
  'classificationItemId',
  'strategicPortfolioItemId',
  'strategicInitiativeItemId',
  'priorityItemId',
  'regionItemId',
  'cityItemId',
  'period',
  'registered',
  'stage',
  'onPlan',
  'measured',
] as const;

/** The stage filter's value for the projects with no current stage, as the dashboard counts them. */
export const NO_STAGE = 'NONE';

/** The on-plan filter's value for the projects with no label: not both percentages, or not running. */
export const NOT_MEASURED = 'NOT_MEASURED';

export interface ProjectFilterValues {
  q: string;
  status: ReturnType<typeof statusOf>;
  departmentId: string | undefined;
  externalEntityId: string | undefined;
  itemFilters: Record<(typeof ITEM_FILTERS)[number], string | undefined>;
  /** The item filters as one string, so a loader changes only when their values do. */
  itemKey: string;
}

/** One status or a comma-separated set of them (a pie's "others", 4 Dec 2026); anything else filters nothing. */
function statusOf(param: string): string | undefined {
  return param !== '' && param.split(',').every(isProjectStatus) ? param : undefined;
}

/** The register's filters as the address holds them; `mine` keeps only the search and the status. */
export function useProjectFilterValues(mine = false): ProjectFilterValues {
  const { params } = useListParams();
  const itemFilters = Object.fromEntries(
    ITEM_FILTERS.map((name) => [name, mine ? undefined : (params.get(name) ?? undefined)]),
  ) as Record<(typeof ITEM_FILTERS)[number], string | undefined>;
  return {
    q: params.get('q') ?? '',
    status: statusOf(params.get('status') ?? ''),
    departmentId: mine ? undefined : (params.get('departmentId') ?? undefined),
    externalEntityId: mine ? undefined : (params.get('externalEntityId') ?? undefined),
    itemFilters,
    itemKey: ITEM_FILTERS.map((name) => itemFilters[name] ?? '').join('|'),
  };
}
