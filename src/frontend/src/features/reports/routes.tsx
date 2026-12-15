import { type RouteObject } from 'react-router';

import { PortfolioCardPage } from '@/features/dashboards/insights/PortfolioCardPage.tsx';
import { type NavigationItem } from '@/features/identity-access/routes.tsx';
import { type PermissionCode } from '@/features/identity-access/permissions/permissionCodes.ts';
import { RequirePermission } from '@/features/identity-access/session/RequirePermission.tsx';
import { RequireSession } from '@/features/identity-access/session/RequireSession.tsx';
import { type SessionUser } from '@/features/identity-access/session/sessionApi.ts';

import { isInternal } from '@/features/projects/access.ts';
import { ExplorerPage } from './ExplorerPage.tsx';
import { ExportHistoryPage } from './ExportHistoryPage.tsx';
import { ReportFamilyPage } from './ReportFamilyPage.tsx';
import { ReportPage } from './ReportPage.tsx';
import { ReportsCenterPage } from './ReportsCenterPage.tsx';
import { RequireInternal } from './RequireInternal.tsx';
import { SavedViewsPage } from './SavedViewsPage.tsx';

/**
 * What opens the centre and a report: a report's rows are projects, so PROJECT_VIEW, as the menu offers it; an external user is
 * shown Access denied besides (ADR-019; QA INT-05).
 */
const REPORT_PERMISSIONS: readonly PermissionCode[] = ['PROJECT_VIEW'];

/**
 * FG-02's screens under /reports (Step 16 proposes /views/scr-13n/…; the application's routes are named for what
 * they show, as every earlier feature's are). MOD-060 to MOD-062 are dialogs of the report shell, the explorer and the
 * saved views list, with no route of their own (Step 16: "authorized host binding required").
 */
export const reportRoutes: RouteObject[] = [
  {
    index: true, // SCR-130
    element: (
      <RequirePermission codes={REPORT_PERMISSIONS}>
        <RequireInternal>
          <ReportsCenterPage />
        </RequireInternal>
      </RequirePermission>
    ),
  },
  {
    path: 'explorer', // SCR-138, MOD-060, MOD-061, MOD-062
    element: (
      <RequirePermission codes={['REPORT_COMPOSE']}>
        <ExplorerPage />
      </RequirePermission>
    ),
  },
  {
    path: 'saved-views', // SCR-139, MOD-062
    element: (
      <RequirePermission codes={['REPORT_COMPOSE']}>
        <SavedViewsPage />
      </RequirePermission>
    ),
  },
  {
    path: 'exports', // SCR-140: the caller's own jobs, read by any internal person
    element: (
      <RequireSession>
        <RequireInternal>
          <ExportHistoryPage />
        </RequireInternal>
      </RequireSession>
    ),
  },
  {
    path: 'cards/:dimension/:itemId', // the 5 Nov 2026 review §3 row 11
    element: (
      <RequirePermission codes={['PORTFOLIO_BREAKDOWN_VIEW']}>
        <PortfolioCardPage />
      </RequirePermission>
    ),
  },
  {
    path: ':family', // SCR-131 to SCR-137
    element: (
      <RequirePermission codes={REPORT_PERMISSIONS}>
        <RequireInternal>
          <ReportFamilyPage />
        </RequireInternal>
      </RequirePermission>
    ),
  },
  {
    path: ':family/:reportCode', // SCR-131 to SCR-137, MOD-060, MOD-061, MOD-062
    element: (
      <RequirePermission codes={REPORT_PERMISSIONS}>
        <RequireInternal>
          <ReportPage />
        </RequireInternal>
      </RequirePermission>
    ),
  },
];

/**
 * The Reports group (navigation, not protection): the centre for AHDA's business roles — a report's rows are projects, so a
 * holder of PROJECT_VIEW — and none for an external user (ADR-019: no reports); saved views for ADR-019's composers; the
 * exports for those who may export. The custom report builder (SCR-138) is not offered anywhere (the user, 15 Dec 2026: Design dashboard serves
 * instead); its address still opens for a composer.
 */
export function reportNavigation(user: SessionUser): NavigationItem[] {
  return isInternal(user)
    ? [
        { to: '/reports', label: 'reports.nav.center', end: true, permissions: ['PROJECT_VIEW'] },
        {
          to: '/reports/saved-views',
          label: 'reports.nav.savedViews',
          permissions: ['REPORT_COMPOSE'],
        },
        { to: '/reports/exports', label: 'reports.nav.exports', permissions: ['REPORT_EXPORT'] },
      ]
    : [];
}
