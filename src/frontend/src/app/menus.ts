import { approvalNavigation } from '@/features/approvals/routes.tsx';
import {
  AUDIT_TRAIL_PATH,
  auditNavigation,
  INTEGRATION_AUDIT_PATH,
  SYSTEM_EVENT_LOGS_PATH,
} from '@/features/audit-activity/access.ts';
import { type AuditAccessView } from '@/features/audit-activity/api/types.ts';
import { changeRequestNavigation } from '@/features/change-requests/routes.tsx';
import { documentNavigation } from '@/features/documents/routes.tsx';
import { externalParticipationNavigation } from '@/features/external-participation/routes.tsx';
import {
  APPLICATION_MONITOR_PATH,
  EXTERNAL_REQUESTS_PATH,
  MY_CONTRIBUTIONS_PATH,
  MY_EXTERNAL_REQUESTS_PATH,
} from '@/features/external-participation/paths.ts';
import { kpiNavigation } from '@/features/financial-kpi/routes.tsx';
import { type DashboardCatalogueEntry } from '@/features/dashboards/api/types.ts';
import { EXECUTIVE_ROLE, landingRole } from '@/features/dashboards/landing.ts';
import {
  DASHBOARD_DESIGNER_PATH,
  DASHBOARDS_PATH,
  PORTFOLIO_DASHBOARD_PATH,
} from '@/features/dashboards/paths.ts';
import { dashboardNavigation } from '@/features/dashboards/routes.tsx';
import { dataImportNavigation } from '@/features/data-import/routes.tsx';
import { type Permissions } from '@/features/identity-access/permissions/permissions.ts';
import {
  identityAccessNavigation,
  type NavigationItem,
} from '@/features/identity-access/routes.tsx';
import { type SessionUser } from '@/features/identity-access/session/sessionApi.ts';
import {
  API_CATALOGUE_PATH,
  EMAIL_EXCHANGE_PATH,
  INTEGRATION_LOGS_PATH,
  INTEGRATION_MONITORING_PATH,
  integrationAdminNavigation,
  INTEGRATIONS_OVERVIEW_PATH,
  INTERNAL_SYSTEMS_PATH,
  NAFATH_PATH,
  SSO_DIRECTORY_PATH,
} from '@/features/integration-admin/catalogue.ts';
import { issuesChallengesNavigation } from '@/features/issues-challenges/routes.tsx';
import { milestoneNavigation } from '@/features/milestones/routes.tsx';
import { notificationNavigation } from '@/features/notifications/routes.tsx';
import { projectNavigation } from '@/features/projects/routes.tsx';
import { reportNavigation } from '@/features/reports/routes.tsx';
import { riskNavigation } from '@/features/risks/routes.tsx';
import { suspensionClosureNavigation } from '@/features/suspension-closure/routes.tsx';
import { taskNavigation } from '@/features/tasks/routes.tsx';
import { type TranslationKey } from '@/shared/i18n/i18n.ts';

import { helpNavigation } from './help/routes.tsx';

// The master navigation of Blueprint §20.1: eleven menus in the blueprint's order, each gathering the screens built so
// far. A screen is offered only to a holder of the permission it needs, and a menu with no screen left is not shown (§20:
// unauthorized modules are not shown; the 24 Oct 2026 review, C3). The API's check stays authoritative. Help and Knowledge
// is every signed-in person's (TASK-096).

export type MenuId =
  | 'home'
  | 'portfolio'
  | 'projects'
  | 'myWork'
  | 'risksIssues'
  | 'requestsApprovals'
  | 'documents'
  | 'dashboardsReports'
  | 'notifications'
  | 'administration'
  | 'help';

/** A heading of a menu's screens and the screens under it. */
export interface MenuGroup {
  label: TranslationKey;
  items: NavigationItem[];
}

export interface Menu {
  id: MenuId;
  label: TranslationKey;
  /** The screens under headings, when the menu has too many for one row (Administration). */
  groups?: MenuGroup[];
  /** Where the menu itself leads: its first screen. */
  to: string;
  /** The path prefixes whose screens belong to the menu, so a record's page keeps its menu open. */
  prefixes: string[];
  items: NavigationItem[];
}

/** Whether `pathname` is `prefix` or one of its sub-paths. */
export function underPath(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/**
 * Whether a link leads to the page shown. A link with a query names one rendering of its path: the page is it when the path matches
 * and every parameter of the link is in the address with the same value. What the page adds on top (its page, its filters) keeps
 * it that rendering, so the Portfolio Dashboard stays under Portfolio on its second page.
 */
export function isCurrent(to: string, pathname: string, search: string): boolean {
  const [path = '', query] = to.split('?', 2);
  if (pathname !== path) {
    return false;
  }
  if (query === undefined) {
    return true;
  }
  const shown = new URLSearchParams(search);
  return [...new URLSearchParams(query)].every(([name, value]) => shown.get(name) === value);
}

/**
 * Blueprint §20.1's Portfolio menu as far as it is built: the Portfolio Dashboard, which has no route of its own and is
 * the Home's rendering of it (dashboards-ui.md D-1), the portfolio report family (SCR-132), and the KPI register — all
 * of it the audience's only (the review, finding 1b, kept a Project Manager out; since 2 Dec 2026 R04 is in the audience). A dashboard's
 * audience is its roles (ADR-006), not a permission, and only the API knows a created role's: whoever its catalogue offers
 * the Portfolio Dashboard (dashboards.md D-2).
 */
function portfolioNavigation(
  dashboards: readonly DashboardCatalogueEntry[],
  executive: boolean,
): NavigationItem[] {
  return dashboards.some((entry) => entry.code === 'PORTFOLIO')
    ? [
        {
          to: PORTFOLIO_DASHBOARD_PATH,
          // Review round 8, point 14: the Executive's one dashboard goes by its name, "اللوحة التنفيذية".
          label: executive ? 'dashboards.landing.R07' : 'common.menu.portfolioDashboard',
          end: true,
        },
        {
          to: '/reports/portfolio',
          label: 'common.menu.portfolioReports',
          permissions: ['PROJECT_VIEW'],
        },
        ...kpiNavigation,
      ]
    : [];
}

/** The audit categories that are platform evidence (FG-06 §7.2): their holders read the audit trail under Administration. */
const ADMINISTRATIVE_AUDIT: readonly string[] = ['ADMINISTRATION', 'SECURITY', 'INTEGRATION'];

/**
 * Administration's screens under the five headings of review round 8, point 15, shown as a side menu on every admin page. A screen not named here
 * goes under the last heading.
 */
const ADMINISTRATION_GROUPS: { label: TranslationKey; paths: readonly string[] }[] = [
  {
    label: 'common.menu.adminGroups.usersRoles',
    paths: ['/admin/users', '/admin/roles', '/admin/permission-matrix', '/admin/role-assignments'],
  },
  {
    label: 'common.menu.adminGroups.organization',
    paths: ['/admin/organization/departments', '/admin/organization/entities'],
  },
  {
    label: 'common.menu.adminGroups.data',
    paths: ['/admin/master-data', '/admin/project-stages', '/admin/data-migration'],
  },
  {
    label: 'common.menu.adminGroups.integrations',
    paths: [
      INTEGRATIONS_OVERVIEW_PATH,
      INTEGRATION_MONITORING_PATH,
      INTEGRATION_LOGS_PATH,
      SSO_DIRECTORY_PATH,
      EMAIL_EXCHANGE_PATH,
      NAFATH_PATH,
      INTERNAL_SYSTEMS_PATH,
      API_CATALOGUE_PATH,
    ],
  },
  {
    label: 'common.menu.adminGroups.auditLogs',
    paths: [AUDIT_TRAIL_PATH, INTEGRATION_AUDIT_PATH, SYSTEM_EVENT_LOGS_PATH],
  },
];

/** The offered screens under their headings, a heading with none left out; a screen no heading names joins the last heading. */
function groupedAdministration(items: NavigationItem[]): MenuGroup[] {
  const named = new Set(ADMINISTRATION_GROUPS.flatMap((group) => group.paths));
  const last = ADMINISTRATION_GROUPS.length - 1;
  return ADMINISTRATION_GROUPS.map((group, index) => ({
    label: group.label,
    items: items.filter(
      (item) => group.paths.includes(item.to) || (index === last && !named.has(item.to)),
    ),
  })).filter((group) => group.items.length > 0);
}

/** The screens under /admin's guard, each offered on its own permission: holding any of them is what makes an administrator. */
export const administrationNavigation: readonly NavigationItem[] = [
  ...identityAccessNavigation,
  ...integrationAdminNavigation,
  ...dataImportNavigation,
];

function menu(
  id: MenuId,
  label: TranslationKey,
  prefixes: string[],
  items: NavigationItem[],
): Menu {
  return { id, label, to: items[0]?.to ?? prefixes[0] ?? '/', prefixes, items };
}

/**
 * The menus this session sees: every screen whose permission `permissions` holds, in the menus left with one. `audit` is
 * GET /audit-access: the audit trail sits under Administration for a holder of an administrative audit category and under
 * Projects for one who reads business audit only, so a business role is never given an Administration menu. `dashboards` is the
 * catalogue the API offers this person.
 */
export function menusFor(
  user: SessionUser,
  permissions: Permissions,
  audit: AuditAccessView | null,
  dashboards: readonly DashboardCatalogueEntry[],
): Menu[] {
  const auditItems = auditNavigation(audit);
  const portfolio = dashboards.some((entry) => entry.code === 'PORTFOLIO');
  const designsForSelf = portfolio && !permissions.can('DASHBOARD_DESIGN');
  const executive = landingRole(user) === EXECUTIVE_ROLE && portfolio;
  const administrative =
    audit?.categories.some((category) => ADMINISTRATIVE_AUDIT.includes(category)) ?? false;
  const businessAudit = administrative
    ? []
    : auditItems.filter((item) => item.to === AUDIT_TRAIL_PATH);
  const administration = [
    ...administrationNavigation,
    ...(administrative ? auditItems : auditItems.filter((item) => item.to !== AUDIT_TRAIL_PATH)),
  ];
  const menus = [
    { id: 'home', label: 'common.menu.home', to: '/', prefixes: [], items: [] } satisfies Menu,
    menu(
      'portfolio',
      'common.menu.portfolio',
      ['/kpis', '/reports/portfolio'],
      portfolioNavigation(dashboards, executive),
    ),
    menu(
      'projects',
      'common.menu.projects',
      ['/projects', ...businessAudit.map((item) => item.to)],
      [...projectNavigation, ...businessAudit],
    ),
    menu(
      'myWork',
      'common.menu.myWork',
      ['/tasks', '/milestones'],
      [...taskNavigation, ...milestoneNavigation],
    ),
    menu(
      'risksIssues',
      'common.menu.risksIssues',
      ['/risks', '/issues-challenges'],
      [...riskNavigation, ...issuesChallengesNavigation],
    ),
    menu(
      'requestsApprovals',
      'common.menu.requestsApprovals',
      [
        '/approvals',
        '/change-requests',
        '/suspension-requests',
        '/closure-requests',
        EXTERNAL_REQUESTS_PATH,
        APPLICATION_MONITOR_PATH,
        '/external-contributions',
        MY_EXTERNAL_REQUESTS_PATH,
        MY_CONTRIBUTIONS_PATH,
      ],
      [
        ...approvalNavigation,
        ...changeRequestNavigation,
        ...suspensionClosureNavigation,
        ...externalParticipationNavigation(user),
      ],
    ),
    menu('documents', 'common.menu.documents', ['/documents'], documentNavigation),
    menu(
      'dashboardsReports',
      'common.menu.dashboardsReports',
      ['/dashboards', '/reports'],
      // Review round 8, point 14: the Executive's dashboard is the Portfolio menu's, not a second one here. The user, 18 Nov 2026: neither is
      // anyone else's — whoever has the Portfolio menu opens the Portfolio Dashboard there, so Dashboards is offered here only to those without it
      // (their dashboard is Governance's); Design dashboard stays.
      [
        // Design dashboard first (2 Dec 2026), for whoever designs the Portfolio Dashboard: everyone's under DASHBOARD_DESIGN, their own
        // without it.
        ...(user.userType === 'EXTERNAL' || executive
          ? []
          : dashboardNavigation
              .filter((item) => item.to === DASHBOARD_DESIGNER_PATH)
              .map((item) => {
                if (!designsForSelf) {
                  return item;
                }
                const { permissions: _designer, ...forSelf } = item;
                return forSelf;
              })),
        ...(user.userType === 'EXTERNAL' || executive
          ? []
          : dashboardNavigation.filter(
              (item) =>
                item.to !== DASHBOARD_DESIGNER_PATH && !(portfolio && item.to === DASHBOARDS_PATH),
            )),
        ...reportNavigation(user),
      ],
    ),
    menu('notifications', 'common.menu.notifications', ['/notifications'], notificationNavigation),
    menu('administration', 'common.menu.administration', ['/admin'], administration),
    menu('help', 'common.menu.help', ['/help'], helpNavigation),
  ].map((candidate) => {
    const items = candidate.items.filter((item) => permissions.can(...(item.permissions ?? [])));
    return {
      ...candidate,
      to: items[0]?.to ?? candidate.to,
      items,
      ...(candidate.id === 'administration' ? { groups: groupedAdministration(items) } : {}),
    };
  });
  return menus.filter((candidate) => candidate.id === 'home' || candidate.items.length > 0);
}

/**
 * The menu the page belongs to: the menu of an item naming this exact rendering (a link with a query), else Home for
 * `/`, otherwise the menu owning the longest matching prefix.
 */
export function activeMenu(menus: Menu[], pathname: string, search = ''): Menu | undefined {
  const rendering = menus.find((candidate) =>
    candidate.items.some((item) => item.to.includes('?') && isCurrent(item.to, pathname, search)),
  );
  if (rendering !== undefined) {
    return rendering;
  }
  if (pathname === '/') {
    return menus.find((candidate) => candidate.id === 'home');
  }
  let best: { menu: Menu; length: number } | undefined;
  for (const candidate of menus) {
    for (const prefix of candidate.prefixes) {
      if (underPath(pathname, prefix) && prefix.length > (best?.length ?? 0)) {
        best = { menu: candidate, length: prefix.length };
      }
    }
  }
  return best?.menu;
}

/** The menu item the page sits under: the longest item path matching it, honouring an item's exact-match flag. */
export function activeItem(
  menu: Menu | undefined,
  pathname: string,
  search = '',
): NavigationItem | undefined {
  let best: NavigationItem | undefined;
  for (const item of menu?.items ?? []) {
    const matches =
      item.end === true || item.to.includes('?')
        ? isCurrent(item.to, pathname, search)
        : underPath(pathname, item.to);
    if (matches && item.to.length > (best?.to.length ?? 0)) {
      best = item;
    }
  }
  return best;
}
