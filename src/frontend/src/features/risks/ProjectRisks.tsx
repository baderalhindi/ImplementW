import { useRowActions } from '@/features/identity-access/components/RowActions.tsx';
import { type ReactElement } from 'react';
import { useNavigate } from 'react-router';

import { ImportAction } from '@/features/data-import/ImportAction.tsx';
import { usePermissions } from '@/features/identity-access/permissions/permissions.ts';
import { type SessionUser } from '@/features/identity-access/session/sessionApi.ts';
import { type ProjectDetail } from '@/features/projects/api/types.ts';
import { titleIn } from '@/features/projects/projectText.ts';
import { useI18n } from '@/shared/i18n/i18n.ts';
import { useCreateParam } from '@/shared/navigation/useCreateParam.ts';
import { EmptyState, ErrorState, LoadingState } from '@/shared/ui/States.tsx';

import { canRegisterRisks } from './access.ts';
import { RiskRegisterView } from './components/RiskRegisterView.tsx';
import { RiskFormDialog } from './dialogs/RiskFormDialog.tsx';
import { isForbidden, riskProblemMessage } from './problems.ts';
import { matrixOf, useProjectRisks, useRiskLookups, useRiskMatrix } from './useRiskData.ts';
import { type RiskEntry } from './riskRules.ts';
import { risksApi } from './api/risksApi.ts';

/**
 * SCR-080 Risk Register for one project, inside its workspace: the summary cards, the filters and the project's risks,
 * most severe first; a title opens SCR-082. A holder of RISK_MANAGE on the project registers risks (MOD-030) while the
 * project is APPROVED_PLANNED, ACTIVE or SUSPENDED, and lands on the new risk to assess it.
 */
export function ProjectRisks({
  project,
  user,
}: {
  project: ProjectDetail;
  user: SessionUser;
}): ReactElement {
  const { t, language } = useI18n();
  const navigate = useNavigate();
  const permissions = usePermissions();
  const risks = useProjectRisks(project.id);
  const rowActions = useRowActions<RiskEntry>({
    permission: 'RISK_MANAGE',
    changeable: ({ project: owner }) => owner.status !== 'CLOSED',
    name: ({ risk }) => titleIn(risk, language),
    editTo: ({ risk, project: owner }) => `/projects/${owner.id}/risks/${risk.id}?edit=1`,
    remove: ({ risk }) => risksApi.remove(risk.id),
    onDeleted: risks.reload,
  });
  const matrixState = useRiskMatrix();
  const lookups = useRiskLookups();
  // Review round 8, point 08: the Home's quick action opens the form with ?create=1.
  const [creating, setCreating] = useCreateParam();

  if (risks.data === undefined) {
    if (risks.loading) {
      return <LoadingState />;
    }
    return isForbidden(risks.error) ? (
      <p className="state">{t('risks.forbidden')}</p>
    ) : (
      <ErrorState
        error={risks.error}
        message={riskProblemMessage(risks.error, t)}
        onRetry={risks.reload}
      />
    );
  }

  const registrar = canRegisterRisks(user, permissions, project);
  const entries = risks.data.map((risk) => ({ risk, project }));

  return (
    <div className="tasks">
      <section className="section" aria-labelledby="project-risks">
        <div className="section__header">
          <h2 id="project-risks">{t('risks.project.title')}</h2>
          {registrar && (
            <span className="tasks__actions">
              <ImportAction
                collectionPath="/risks"
                registerName={t('dataImport.registers.RISK.name')}
                permission="RISK_MANAGE"
                onImported={risks.reload}
              />
              <button
                type="button"
                className="button button--primary"
                onClick={() => {
                  setCreating(true);
                }}
              >
                {t('risks.actions.create')}
              </button>
            </span>
          )}
        </div>
        {entries.length === 0 ? (
          <EmptyState title={t('risks.empty.project.title')}>
            <p>
              {registrar ? t('risks.empty.project.registrar') : t('risks.empty.project.reader')}
            </p>
          </EmptyState>
        ) : (
          <RiskRegisterView
            actions={rowActions}
            entries={entries}
            matrix={matrixOf(matrixState)}
            lookups={lookups}
            showProject={false}
            caption={t('risks.project.caption')}
          />
        )}
      </section>
      {creating && registrar && (
        <RiskFormDialog
          editing={null}
          project={project}
          user={user}
          lookups={lookups}
          knownUserIds={risks.data.map((risk) => risk.ownerUserId)}
          onClose={() => {
            setCreating(false);
          }}
          onStale={() => {
            setCreating(false);
            risks.reload();
          }}
          onDone={(risk) => {
            void navigate(`/projects/${project.id}/risks/${risk.id}`, {
              state: { notice: 'riskCreated' },
            });
          }}
        />
      )}
    </div>
  );
}
