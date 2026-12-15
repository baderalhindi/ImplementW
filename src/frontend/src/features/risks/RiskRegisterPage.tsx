import { useRowActions } from '@/features/identity-access/components/RowActions.tsx';
import { type ReactElement } from 'react';
import { Link } from 'react-router';

import { ImportAction } from '@/features/data-import/ImportAction.tsx';
import { useCarriedFilters } from '@/features/projects/register/carriedFilters.ts';
import { titleIn } from '@/features/projects/projectText.ts';
import { useI18n } from '@/shared/i18n/i18n.ts';
import { PageHeader } from '@/shared/ui/Layout.tsx';
import { EmptyState, ErrorState, LoadingState } from '@/shared/ui/States.tsx';

import { RiskRegisterView } from './components/RiskRegisterView.tsx';
import { isForbidden, riskProblemMessage } from './problems.ts';
import { matrixOf, useRiskLookups, useRiskMatrix, useRiskPortfolio } from './useRiskData.ts';
import { type RiskEntry } from './riskRules.ts';
import { risksApi } from './api/risksApi.ts';

/**
 * SCR-080 Risk Register across the projects the person may see: the same summary, filters and table as a project's
 * register, each risk naming its project. Read one project at a time (TASK-055 F-9). Risks are registered from a
 * project's own register, where its Project Manager is.
 */
export function RiskRegisterPage(): ReactElement {
  const { t, language } = useI18n();
  const carried = useCarriedFilters();
  const portfolio = useRiskPortfolio(carried.values, carried.key);
  const rowActions = useRowActions<RiskEntry>({
    permission: 'RISK_MANAGE',
    changeable: ({ project: owner }) => owner.status !== 'CLOSED',
    name: ({ risk }) => titleIn(risk, language),
    editTo: ({ risk, project: owner }) => `/projects/${owner.id}/risks/${risk.id}?edit=1`,
    remove: ({ risk }) => risksApi.remove(risk.id),
    onDeleted: portfolio.reload,
  });
  const matrixState = useRiskMatrix();
  const lookups = useRiskLookups();

  const header = (
    <PageHeader
      title={t('risks.register.title')}
      description={t('risks.register.description')}
      actions={
        <ImportAction
          collectionPath="/risks"
          registerName={t('dataImport.registers.RISK.name')}
          permission="RISK_MANAGE"
          onImported={portfolio.reload}
        />
      }
    />
  );
  if (portfolio.data === undefined) {
    return (
      <>
        {header}
        {portfolio.loading ? (
          <LoadingState />
        ) : isForbidden(portfolio.error) ? (
          <p className="state">{t('risks.forbidden')}</p>
        ) : (
          <ErrorState
            error={portfolio.error}
            message={riskProblemMessage(portfolio.error, t)}
            onRetry={portfolio.reload}
          />
        )}
      </>
    );
  }

  const { entries } = portfolio.data;
  return (
    <>
      {header}
      {entries.length === 0 && carried.chips.length > 0 ? (
        <EmptyState title={t('risks.empty.filtered')} reason="filter">
          <Link to="/risks">{t('common.filters.clear')}</Link>
        </EmptyState>
      ) : entries.length === 0 ? (
        <EmptyState title={t('risks.empty.register.title')}>
          <p>{t('risks.empty.register.body')}</p>
        </EmptyState>
      ) : (
        <RiskRegisterView
          actions={rowActions}
          chips={carried.chips}
          clearedChips={carried.cleared}
          entries={entries}
          matrix={matrixOf(matrixState)}
          lookups={lookups}
          showProject
          caption={t('risks.register.caption')}
        />
      )}
    </>
  );
}
