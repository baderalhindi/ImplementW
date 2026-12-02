import { type ReactElement, type ReactNode } from 'react';

import { useI18n } from '@/shared/i18n/i18n.ts';
import { PageHeader } from '@/shared/ui/Layout.tsx';
import { LoadingState } from '@/shared/ui/States.tsx';

import { useDesignMode } from './useDesignMode.ts';

/** Opens the designer to whoever may design the Portfolio dashboard: for everyone, or for themselves (useDesignMode). The API refuses the rest. */
export function RequireDesigner({ children }: { children: ReactNode }): ReactElement {
  const { t } = useI18n();
  const mode = useDesignMode();
  if (mode === undefined) {
    return <LoadingState />;
  }
  return mode === null ? (
    <PageHeader
      title={t('common.forbidden.title')}
      description={t('common.forbidden.description')}
    />
  ) : (
    <>{children}</>
  );
}
