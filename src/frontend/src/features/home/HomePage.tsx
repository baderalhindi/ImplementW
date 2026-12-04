import { type ReactElement, type ReactNode, useRef } from 'react';
import { Navigate } from 'react-router';

import { landingRole, ROLE_LANDINGS } from '@/features/dashboards/landing.ts';
import { usePermissions } from '@/features/identity-access/permissions/permissions.ts';
import { useSession } from '@/features/identity-access/session/useSession.ts';
import { personNameIn } from '@/features/identity-access/names/namesApi.ts';
import { DATE_LOCALES, useI18n } from '@/shared/i18n/i18n.ts';
import { PageHeader } from '@/shared/ui/Layout.tsx';
import { LoadingState } from '@/shared/ui/States.tsx';

import { BannerBackdrop } from './banner/BannerBackdrop.tsx';
import { BannerCustomizer } from './banner/BannerCustomizer.tsx';
import { useBanner } from './banner/useBanner.ts';
import { MyWork } from './MyWork.tsx';
import { QuickActions } from './quickActions/QuickActions.tsx';

/**
 * The Home (Blueprint §20.1 "Home"): a welcome banner with the ways in, then the person's own work — what waits for them, what they
 * submitted, what is due (the 24 Oct 2026 review, H2) — then `menuOverview`, the shell's map of the screens this person can open.
 * Since the 1 Dec 2026 review that is all of it, for every role: the portfolio's figures, the projects lists, the locations map and
 * the platform's health are the menus' screens, not the Home's.
 */
export function HomePage({ menuOverview }: { menuOverview: ReactNode }): ReactElement {
  const { t, language } = useI18n();
  const { session } = useSession();
  const today = new Intl.DateTimeFormat(DATE_LOCALES[language], { dateStyle: 'full' });
  const permissions = usePermissions();
  // Review round 8, point 07: this person's banner; the turns wait while the pointer is on it.
  const banner = useBanner(session !== null);
  const hero = useRef<HTMLElement>(null);

  if (session === null) {
    return <Navigate to="/sign-in" replace />;
  }
  if (!permissions.loaded) {
    return (
      <>
        <PageHeader title={t('home.title', { name: personNameIn(session.user, language) })} />
        <LoadingState />
      </>
    );
  }

  // Review round 8, point 10: the line under the welcome is the person's main role's — the role they land as.
  const role = landingRole(session.user);
  const roleLine =
    role === null ? 'home.description' : (ROLE_LANDINGS[role]?.homeLine ?? 'home.description');
  return (
    <div className="home">
      <header
        className={
          banner.preference.style === 'DEFAULT' ? 'home__hero' : 'home__hero home__hero--image'
        }
        ref={hero}
      >
        {banner.preference.style !== 'DEFAULT' && (
          <BannerBackdrop
            images={banner.preference.imageIds
              .map((id) => banner.images.find((image) => image.id === id))
              .filter((image) => image !== undefined)}
            host={hero}
          />
        )}
        <p className="home__date">{today.format(new Date())}</p>
        <h1 className="home__title">
          {t('home.title', { name: personNameIn(session.user, language) })}
        </h1>
        <p className="home__intro">{t(roleLine)}</p>
        <QuickActions user={session.user} />
        <BannerCustomizer
          images={banner.images}
          preference={banner.preference}
          onChoose={banner.choose}
          failed={banner.failed}
        />
      </header>
      {/* The 1 Dec 2026 review: the Home is the person's work, then the screens they may open; nothing else. */}
      <MyWork user={session.user} />
      {menuOverview}
    </div>
  );
}
