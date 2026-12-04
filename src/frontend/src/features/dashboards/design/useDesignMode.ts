import { usePermissions } from '@/features/identity-access/permissions/permissions.ts';

import { useDashboardCatalogue } from '../useDashboardCatalogue.ts';

/**
 * How the person may design the Portfolio dashboard (2 Dec 2026, a design per user): the shared design everyone sees, under DASHBOARD_DESIGN;
 * their own, which only they see, as anyone the Portfolio dashboard is offered to; or not at all (null). Undefined while it is not known yet.
 */
export type DesignMode = 'shared' | 'own' | null;

export function useDesignMode(): DesignMode | undefined {
  const permissions = usePermissions();
  const catalogue = useDashboardCatalogue();
  if (!permissions.loaded) {
    return undefined;
  }
  if (permissions.can('DASHBOARD_DESIGN')) {
    return 'shared';
  }
  if (catalogue.data === undefined) {
    // A catalogue that could not be read offers no design of one's own.
    return catalogue.error === null ? undefined : null;
  }
  return catalogue.data.some((entry) => entry.code === 'PORTFOLIO') ? 'own' : null;
}
