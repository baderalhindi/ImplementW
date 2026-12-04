import { type CSSProperties, type ReactElement, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';

import { useRailImage } from '@/features/home/banner/useRailImage.ts';
import { HoverTipLayer } from '@/shared/ui/HoverTip.tsx';
import { OneLineTabs } from '@/shared/ui/OneLineTabs.tsx';
import { usePopover } from '@/shared/ui/usePopover.ts';

import { useInboxCount } from '@/features/approvals/useInboxCount.ts';
import { useAuditAccess } from '@/features/audit-activity/useAuditAccess.ts';
import { useDashboardCatalogue } from '@/features/dashboards/useDashboardCatalogue.ts';
import { MonthlyUpdateWindow } from '@/features/external-participation/monthly/MonthlyUpdateWindow.tsx';
import { useMyUpdates } from '@/features/external-participation/monthly/myUpdatesStore.ts';
import { usePermissions } from '@/features/identity-access/permissions/permissions.ts';
import { PermissionsProvider } from '@/features/identity-access/permissions/PermissionsProvider.tsx';
import { type SessionUser } from '@/features/identity-access/session/sessionApi.ts';
import { sessionStore } from '@/features/identity-access/session/sessionStore.ts';
import { StepUpDialog } from '@/features/identity-access/session/StepUpDialog.tsx';
import { useSession } from '@/features/identity-access/session/useSession.ts';
import { RecentNotifications } from '@/features/notifications/bell/RecentNotifications.tsx';
import { unreadCountStore, useUnreadCount } from '@/features/notifications/unreadCount.ts';
import { useI18n } from '@/shared/i18n/i18n.ts';
import { type MenuScreens, MenuScreensContext } from '@/shared/navigation/menuScreens.ts';
import { usePageCrumbs } from '@/shared/navigation/pageCrumbs.ts';
import { useTheme } from '@/shared/theme/theme.ts';

import { GlobalSearch } from './search/GlobalSearch.tsx';

import {
  activeItem,
  activeMenu,
  isCurrent,
  type Menu,
  type MenuGroup,
  type MenuId,
  menusFor,
} from './menus.ts';
import { ShellIcon } from './ShellIcon.tsx';

/** Each language in its own script, so a reader finds theirs whichever is showing. */
const languageChoices = [
  { code: 'en', name: 'English' },
  { code: 'ar', name: 'العربية' },
] as const;

const COLLAPSED_KEY = 'pmplatform.shell.collapsed';

/**
 * The language list; the current one is ticked. Signed out it is a globe alone; in the top bar it is labelled
 * "Language" with a chevron, as the master navigation draws it.
 */
function LanguageSwitch({ labelled = false }: { labelled?: boolean }): ReactElement {
  const { t, language, setLanguage } = useI18n();
  const { open, setOpen, containerRef, buttonRef, menuId } = usePopover();

  return (
    <div className="popover" ref={containerRef}>
      <button
        ref={buttonRef}
        type="button"
        className={
          labelled
            ? 'button button--quiet topbar__control'
            : 'button button--quiet language-switch__button'
        }
        aria-expanded={open}
        aria-controls={menuId}
        title={t('common.language')}
        onClick={() => {
          setOpen((value) => !value);
        }}
      >
        <ShellIcon name="globe" className="language-switch__icon" />
        <span className={labelled ? 'topbar__control-label' : 'visually-hidden'}>
          {t('common.language')}
        </span>
        {labelled && <ShellIcon name="chevronDown" className="topbar__chevron" />}
      </button>
      <ul className="popover__menu" id={menuId} hidden={!open}>
        {languageChoices.map((choice) => (
          <li key={choice.code}>
            <button
              type="button"
              className="popover__option"
              lang={choice.code}
              aria-pressed={language === choice.code}
              onClick={() => {
                setLanguage(choice.code);
                setOpen(false);
              }}
            >
              <span className="popover__check" aria-hidden="true">
                {language === choice.code ? '✓' : ''}
              </span>
              {choice.name}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Dark mode on or off: a moon while the theme is light, a sun while it is dark. */
function ThemeSwitch(): ReactElement {
  const { t } = useI18n();
  const { theme, setTheme } = useTheme();
  const dark = theme === 'dark';

  return (
    <button
      type="button"
      className="button button--quiet theme-switch__button"
      aria-pressed={dark}
      title={t('common.darkMode')}
      onClick={() => {
        setTheme(dark ? 'light' : 'dark');
      }}
    >
      <ShellIcon name={dark ? 'sun' : 'moon'} className="theme-switch__icon" />
      <span className="visually-hidden">{t('common.darkMode')}</span>
    </button>
  );
}

/**
 * The top bar's Create: the records that can be started from anywhere, without a project chosen first — each offered only to
 * whoever may start it, and the button not at all to someone who may start neither (the review, C3).
 */
function CreateMenu(): ReactElement | null {
  const { t } = useI18n();
  const { can, showCreateInHeader } = usePermissions();
  const { open, setOpen, containerRef, buttonRef, menuId } = usePopover();
  const close = (): void => {
    setOpen(false);
  };
  const project = can('PROJECT_REGISTER');
  const changeRequest = can('CHANGE_REQUEST_RAISE');
  if (!showCreateInHeader || (!project && !changeRequest)) {
    return null;
  }

  return (
    <div className="popover" ref={containerRef}>
      <button
        ref={buttonRef}
        type="button"
        className="button button--primary topbar__create"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => {
          setOpen((value) => !value);
        }}
      >
        <ShellIcon name="create" />
        <span className="topbar__control-label">{t('common.shell.create')}</span>
      </button>
      <ul className="popover__menu" id={menuId} hidden={!open}>
        {project && (
          <li>
            <Link className="popover__option" to="/projects/new" onClick={close}>
              {t('projects.nav.create')}
            </Link>
          </li>
        )}
        {changeRequest && (
          <li>
            <Link className="popover__option" to="/change-requests/new" onClick={close}>
              {t('common.shell.createChangeRequest')}
            </Link>
          </li>
        )}
      </ul>
    </div>
  );
}

/**
 * The top bar's bell (the 27 Oct 2026 review): the unread count on it, opening the newest notifications. The rail's Notifications menu
 * stays, with every screen. The count is the same poll the rail's badge reads.
 */
function NotificationBell(): ReactElement {
  const { t } = useI18n();
  // The pinned monthly update counts as one item while anything is due (the 5 Nov 2026 review §2.1).
  const pinned = (useMyUpdates().page?.totalCount ?? 0) > 0 ? 1 : 0;
  const unread = (useUnreadCount().count ?? 0) + pinned;
  const { open, setOpen, containerRef, buttonRef, menuId } = usePopover();

  return (
    <div className="popover" ref={containerRef}>
      <button
        ref={buttonRef}
        type="button"
        className="button button--quiet topbar__bell"
        aria-expanded={open}
        aria-controls={menuId}
        title={t('notifications.bell.label')}
        onClick={() => {
          setOpen((value) => !value);
        }}
      >
        <ShellIcon name="notifications" />
        {unread > 0 && (
          <span className="topbar__bell-count" aria-hidden="true">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
        <span className="visually-hidden">
          {unread > 0
            ? `${t('notifications.bell.label')}: ${t('notifications.bell.unread', { count: unread })}`
            : t('notifications.bell.label')}
        </span>
      </button>
      <div className="popover__menu popover__menu--notifications" id={menuId} hidden={!open}>
        {open && (
          <RecentNotifications
            onClose={() => {
              setOpen(false);
            }}
          />
        )}
      </div>
    </div>
  );
}

/** Up to two initials of the display name, in the script it is written in. */
function initialsOf(displayName: string): string {
  return displayName
    .split(/[\s—–-]+/u)
    .filter((word) => word !== '')
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');
}

/** The account button: the person's initials, opening their name, Change password and Sign out. */
function AccountMenu({ user }: { user: SessionUser }): ReactElement {
  const { t } = useI18n();
  const { open, setOpen, containerRef, buttonRef, menuId } = usePopover();

  return (
    <div className="popover" ref={containerRef}>
      <button
        ref={buttonRef}
        type="button"
        className="topbar__avatar"
        aria-expanded={open}
        aria-controls={menuId}
        title={user.displayName}
        onClick={() => {
          setOpen((value) => !value);
        }}
      >
        <span aria-hidden="true">{initialsOf(user.displayName)}</span>
        <span className="visually-hidden">{`${t('common.shell.account')}: ${user.displayName}`}</span>
      </button>
      <div className="popover__menu popover__menu--account" id={menuId} hidden={!open}>
        <p className="popover__name">{user.displayName}</p>
        <Link
          className="popover__option"
          to="/account/password"
          onClick={() => {
            setOpen(false);
          }}
        >
          {t('identityAccess.passwordSelfService.changeMenu')}
        </Link>
        <Link
          className="popover__option"
          to="/account/sign-in-methods"
          onClick={() => {
            setOpen(false);
          }}
        >
          {t('identityAccess.signInMethods.menu')}
        </Link>
        <button
          type="button"
          className="popover__option"
          onClick={() => {
            void sessionStore.endSession();
          }}
        >
          {t('common.signOut')}
        </button>
      </div>
    </div>
  );
}

/** The menu and the menu item the page sits under; the last crumb is the current one and is not a link. */
function Breadcrumb({
  menu,
  pathname,
}: {
  menu: Menu | undefined;
  pathname: string;
}): ReactElement {
  const { t } = useI18n();
  const { search } = useLocation();
  const item = activeItem(menu, pathname, search);
  // Review round 8, point 16: the steps only the page knows, such as a project and its tab, follow the menu's.
  const pageCrumbs = usePageCrumbs();
  const crumbs: { to: string | null; label: string }[] = [
    ...(menu === undefined ? [] : [{ to: menu.to, label: t(menu.label) }]),
    ...(item === undefined || pageCrumbs.length > 0 ? [] : [{ to: item.to, label: t(item.label) }]),
    ...pageCrumbs,
  ];

  return (
    <nav className="breadcrumb" aria-label={t('common.shell.breadcrumb')}>
      <ol>
        {crumbs.map((crumb, index) => (
          <li key={`${String(index)}-${crumb.label}`}>
            {crumb.to === null ||
            (index === crumbs.length - 1 && isCurrent(crumb.to, pathname, search)) ? (
              <span aria-current="page">{crumb.label}</span>
            ) : (
              <Link to={crumb.to}>{crumb.label}</Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** A count on a menu: the number on the badge, and its meaning for a screen reader. */
function MenuCount({
  count,
  meaning,
}: {
  count: number | null;
  meaning: string;
}): ReactElement | null {
  if (count === null || count <= 0) {
    return null;
  }
  return (
    <span className="rail__count">
      <span aria-hidden="true">{count}</span>
      <span className="visually-hidden">{` ${meaning}`}</span>
    </span>
  );
}

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeCollapsed(collapsed: boolean): void {
  try {
    window.localStorage.setItem(COLLAPSED_KEY, String(collapsed));
  } catch {
    // A blocked store only forgets the choice.
  }
}

/**
 * The rail of the master navigation (Blueprint §20.1): the eleven menus in order and nothing under them, counts on Requests
 * and Approvals and on Notifications only. Collapsed, it keeps the icons and counts. A menu's screens are on the Home's cards and
 * in the tabs over each of those screens.
 */
function Rail({
  menus,
  current,
  pathname,
  collapsed,
  onToggleCollapsed,
}: {
  menus: Menu[];
  current: Menu | undefined;
  pathname: string;
  collapsed: boolean;
  onToggleCollapsed: () => void;
}): ReactElement {
  const { t } = useI18n();
  const { search } = useLocation();
  const unread = useUnreadCount().count;
  const awaiting = useInboxCount(pathname, usePermissions().can('APPROVAL_DECIDE'));

  useEffect(() => unreadCountStore.watch(), []);

  const counts: Partial<Record<MenuId, ReactElement | null>> = {
    requestsApprovals: (
      <MenuCount
        count={awaiting}
        meaning={t('common.menu.awaitingDecision', { count: awaiting ?? 0 })}
      />
    ),
    notifications: (
      <MenuCount count={unread} meaning={t('notifications.bell.unread', { count: unread ?? 0 })} />
    ),
  };

  return (
    <>
      {/* The link carries the name, so it has one whichever image the rail's width shows. */}
      <Link className="rail__brand" to="/" aria-label={t('common.organizationName')}>
        <img className="rail__logo" src="/brand/ahda-logo.png" alt="" width="596" height="232" />
        {/* The client's divider under the logo; only the expanded rail shows it. */}
        <img
          className="rail__divider"
          src="/brand/rail-divider.png"
          alt=""
          width="884"
          height="128"
        />
        <img
          className="rail__emblem"
          src="/brand/ahda-emblem.png"
          alt=""
          width="196"
          height="196"
        />
      </Link>
      <nav className="rail__nav" aria-label={t('common.menu.label')}>
        <ul>
          {menus.map((menu) => {
            const open = menu === current;
            return (
              <li key={menu.id}>
                <Link
                  className={open ? 'rail__menu rail__menu--open' : 'rail__menu'}
                  to={menu.to}
                  aria-current={open && isCurrent(menu.to, pathname, search) ? 'page' : undefined}
                  title={collapsed ? t(menu.label) : undefined}
                >
                  <ShellIcon name={menu.id} />
                  <span className="rail__label">{t(menu.label)}</span>
                  {counts[menu.id]}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="rail__footer">
        <button
          type="button"
          className="rail__menu rail__toggle"
          aria-pressed={collapsed}
          title={collapsed ? t('common.menu.expand') : undefined}
          onClick={onToggleCollapsed}
        >
          <ShellIcon
            name={collapsed ? 'expand' : 'collapse'}
            className="shell-icon shell-icon--mirrored"
          />
          <span className="rail__label">
            {t(collapsed ? 'common.menu.expand' : 'common.menu.collapse')}
          </span>
        </button>
      </div>
    </>
  );
}

/**
 * The open menu's screens as tabs, so a person moves between them without going back to the Home. Shown on those screens only: a
 * record's page has its own heading and tabs, and its breadcrumb leads back. A menu with headings (Administration) shows them on one row,
 * each opening its first screen, then the open heading's screens.
 */
function SectionTabs({ menu }: { menu: Menu | undefined }): ReactElement | null {
  const { t } = useI18n();
  const { pathname, search } = useLocation();
  if (
    menu === undefined ||
    menu.items.length < 2 ||
    !menu.items.some((item) => isCurrent(item.to, pathname, search))
  ) {
    return null;
  }
  return (
    <OneLineTabs
      className="section-tabs print-hide"
      label={t('common.menu.sections')}
      listLabel={t(menu.label)}
      tabs={menu.items.map((item) => ({
        to: item.to,
        label: t(item.label),
        end: item.end,
        current: isCurrent(item.to, pathname, search),
      }))}
    />
  );
}

/** Whether a menu's screens are shown as a line of headings with drop-downs rather than a row of tabs: Administration's (review round 8, point 15). */
function hasSideMenu(menu: Menu | undefined): menu is Menu & { groups: MenuGroup[] } {
  return menu?.groups !== undefined && menu.groups.length > 1;
}

/**
 * Administration's menu (review round 8, point 15; one horizontal line since 17 Nov 2026): its five headings side by side above the page,
 * each opening its screens as a drop-down, the heading of the open screen marked. It changes how one gets there, not who sees what: a
 * heading lists only the screens the person may open.
 */
function AdminMenuBar({ menu }: { menu: Menu & { groups: MenuGroup[] } }): ReactElement {
  const { t } = useI18n();
  const { pathname } = useLocation();
  return (
    <nav className="admin-bar print-hide" aria-label={t('common.menu.adminMenu')}>
      <ul className="admin-bar__groups">
        {menu.groups.map((group) => (
          <AdminMenuGroup
            key={group.label}
            group={group}
            current={group.items.some(
              (item) => pathname === item.to || pathname.startsWith(`${item.to}/`),
            )}
          />
        ))}
      </ul>
    </nav>
  );
}

function AdminMenuGroup({ group, current }: { group: MenuGroup; current: boolean }): ReactElement {
  const { t } = useI18n();
  const { open, setOpen, containerRef, buttonRef, menuId } = usePopover();
  return (
    <li>
      <div className="popover" ref={containerRef}>
        <button
          ref={buttonRef}
          type="button"
          className={`admin-bar__button${current ? ' admin-bar__button--current' : ''}`}
          aria-expanded={open}
          aria-controls={menuId}
          onClick={() => {
            setOpen((value) => !value);
          }}
        >
          {t(group.label)}
          <ShellIcon name="chevronDown" className="admin-bar__chevron" />
        </button>
        <ul className="popover__menu admin-bar__menu" id={menuId} hidden={!open}>
          {group.items.map((item) => (
            <li key={item.to}>
              <NavLink
                className="popover__option"
                to={item.to}
                end={item.end ?? false}
                onClick={() => {
                  setOpen(false);
                }}
              >
                {t(item.label)}
              </NavLink>
            </li>
          ))}
        </ul>
      </div>
    </li>
  );
}

/** Whether the window has scrolled past `offset` pixels; the signed-out header floats once it has. */
function useScrolledPast(offset: number): boolean {
  const [scrolled, setScrolled] = useState(() => window.scrollY > offset);
  useEffect(() => {
    const update = (): void => {
      setScrolled(window.scrollY > offset);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => {
      window.removeEventListener('scroll', update);
    };
  }, [offset]);
  return scrolled;
}

/** Signed out (the sign-in page): the logo and the language switch over the page. */
function SignedOutLayout(): ReactElement {
  const { t } = useI18n();
  const floating = useScrolledPast(8);
  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        {t('common.skipToContent')}
      </a>
      <header className={floating ? 'shell__header shell__header--floating' : 'shell__header'}>
        <Link className="shell__brand" to="/">
          <img
            className="shell__logo"
            src="/brand/ahda-logo.png"
            alt={t('common.organizationName')}
            width="596"
            height="232"
          />
        </Link>
        <div className="shell__controls">
          <ThemeSwitch />
          <LanguageSwitch />
        </div>
      </header>
      <main id="main" className="shell__main" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}

/**
 * Signed in: the master navigation's rail and a top bar (menu toggle on a narrow window, breadcrumb, Create, Language,
 * account) over the page. On a narrow window the rail is a drawer, closed again by a choice, Escape or the backdrop.
 */
function SignedInLayout({ user }: { user: SessionUser }): ReactElement {
  // Review round 8, point 07: the side menu's fixed picture, the same for everyone.
  const railImage = useRailImage();
  const { t } = useI18n();
  const { pathname, search } = useLocation();
  const menus = menusFor(
    user,
    usePermissions(),
    useAuditAccess().data ?? null,
    useDashboardCatalogue().data ?? [],
  );
  const current = activeMenu(menus, pathname, search);
  // The menus' screens for the pages: the Home banner offers each of them as a quick action.
  const menuScreens: MenuScreens[] = menus
    .filter((menu) => menu.items.length > 0)
    .map((menu) => ({
      label: menu.label,
      screens: menu.items.map((item) => ({ to: item.to, label: item.label })),
    }));
  const [collapsed, setCollapsed] = useState(readCollapsed);
  // The drawer is open on the page it was opened on, so choosing a screen closes it.
  const [drawerOpenOn, setDrawerOpenOn] = useState<string | null>(null);
  const drawerOpen = drawerOpenOn === pathname;
  const setDrawerOpen = (open: boolean): void => {
    setDrawerOpenOn(open ? pathname : null);
  };
  const drawerButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!drawerOpen) {
      return undefined;
    }
    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setDrawerOpenOn(null);
        drawerButtonRef.current?.focus();
      }
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [drawerOpen]);

  // The drawer (a narrow window) always shows the full rail; the collapsed choice is for a wide one.
  const railCollapsed = collapsed && !drawerOpen;
  const railClass = [
    'rail',
    railCollapsed ? 'rail--collapsed' : '',
    drawerOpen ? 'rail--drawer-open' : '',
  ]
    .filter((name) => name !== '')
    .join(' ');

  return (
    <div className={collapsed ? 'app app--collapsed' : 'app'}>
      <a className="skip-link" href="#main">
        {t('common.skipToContent')}
      </a>
      <aside
        className={railImage === null ? railClass : `${railClass} rail--image`}
        id="main-menu"
        style={
          railImage === null
            ? undefined
            : ({ '--rail-image': `url("${railImage}")` } as CSSProperties)
        }
      >
        <Rail
          menus={menus}
          current={current}
          pathname={pathname}
          collapsed={railCollapsed}
          onToggleCollapsed={() => {
            setCollapsed((value) => {
              writeCollapsed(!value);
              return !value;
            });
          }}
        />
      </aside>
      {drawerOpen && (
        <button
          type="button"
          className="rail__backdrop"
          aria-label={t('common.menu.close')}
          onClick={() => {
            setDrawerOpen(false);
          }}
        />
      )}
      <div className="app__column">
        <header className="topbar">
          <button
            ref={drawerButtonRef}
            type="button"
            className="button button--quiet topbar__drawer"
            aria-controls="main-menu"
            aria-expanded={drawerOpen}
            onClick={() => {
              setDrawerOpen(!drawerOpen);
            }}
          >
            <ShellIcon name={drawerOpen ? 'close' : 'menu'} />
            <span className="visually-hidden">
              {t(drawerOpen ? 'common.menu.close' : 'common.menu.open')}
            </span>
          </button>
          {/* The rail, and its logo, is a drawer on a phone or tablet: the bar shows the logo instead. */}
          <Link className="topbar__brand" to="/" aria-label={t('common.organizationName')}>
            <img
              className="shell__logo topbar__logo"
              src="/brand/ahda-logo.png"
              alt=""
              width="596"
              height="232"
            />
          </Link>
          <Breadcrumb menu={current} pathname={pathname} />
          <div className="topbar__actions">
            <GlobalSearch menus={menus} />
            <CreateMenu />
            <NotificationBell />
            <ThemeSwitch />
            <LanguageSwitch labelled />
            <AccountMenu user={user} />
          </div>
        </header>
        <main id="main" className="app__main" tabIndex={-1}>
          <MenuScreensContext value={menuScreens}>
            {hasSideMenu(current) ? (
              <>
                <AdminMenuBar menu={current} />
                <Outlet context={menus} />
              </>
            ) : (
              <>
                <SectionTabs menu={current} />
                <Outlet context={menus} />
              </>
            )}
          </MenuScreensContext>
        </main>
      </div>
      <StepUpDialog />
      <MonthlyUpdateWindow />
    </div>
  );
}

/** The application shell: the sign-in page's header while signed out, the master navigation once signed in. */
export function AppLayout(): ReactElement {
  const { session } = useSession();
  return session === null ? (
    <SignedOutLayout />
  ) : (
    <PermissionsProvider>
      <SignedInLayout user={session.user} />
      <HoverTipLayer />
    </PermissionsProvider>
  );
}
