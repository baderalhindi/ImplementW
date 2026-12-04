import { type RouteObject } from 'react-router';

import { type NavigationItem } from '@/features/identity-access/routes.tsx';
import { RequireSession } from '@/features/identity-access/session/RequireSession.tsx';
import { ResourceScope } from '@/shared/api/ResourceScope.tsx';

import { DashboardsPage } from './DashboardsPage.tsx';
import { DashboardDesignerPage } from './design/DashboardDesignerPage.tsx';
import { RequireDesigner } from './design/RequireDesigner.tsx';
import { DASHBOARD_DESIGNER_PATH, DASHBOARDS_PATH } from './paths.ts';

/**
 * FG-01's dashboards at /dashboards, the Home being the person's own work since the 24 Oct 2026 review (H2). DSH-009 is a
 * section of SCR-040's Overview tab (Blueprint §21.1, Step 16 "no separate dashboard route"). Which dashboards a person sees, and
 * every widget's data, is the API's answer.
 */
export const dashboardRoutes: RouteObject[] = [
  // Every visual names master data, units and profiles: each is read once per screen, not once per visual (stage QA F-05).
  {
    index: true,
    element: (
      <ResourceScope>
        <DashboardsPage />
      </ResourceScope>
    ),
  },
  {
    // The Portfolio dashboard's designer (17 Nov 2026): the Portfolio Manager changes it for everyone; anyone else it is offered to, for
    // themselves (2 Dec 2026).
    path: 'design',
    element: (
      <RequireSession>
        <RequireDesigner>
          <ResourceScope>
            <DashboardDesignerPage />
          </ResourceScope>
        </RequireDesigner>
      </RequireSession>
    ),
  },
];

/** A dashboard's widgets read business projections, so the dashboards are offered to a holder of PROJECT_VIEW. */
export const dashboardNavigation: NavigationItem[] = [
  {
    to: DASHBOARDS_PATH,
    label: 'common.menu.dashboards',
    end: true,
    permissions: ['PROJECT_VIEW'],
  },
  {
    to: DASHBOARD_DESIGNER_PATH,
    label: 'dashboards.designer.nav',
    permissions: ['DASHBOARD_DESIGN'],
  },
];
