import { type ReactElement, useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';

import { usePersonNames } from '@/features/identity-access/assignments/useUserNames.ts';
import { keepChosen, runForEach } from '@/features/identity-access/components/RowActions.tsx';
import { usePermissions } from '@/features/identity-access/permissions/permissions.ts';
import { type SessionUser } from '@/features/identity-access/session/sessionApi.ts';
import { Detail } from '@/features/projects/components/Detail.tsx';
import { type ProjectDetail } from '@/features/projects/api/types.ts';
import { todayUtc } from '@/features/tasks/taskRules.ts';
import { textIn, titleIn } from '@/features/projects/projectText.ts';
import { type TranslationKey, useI18n } from '@/shared/i18n/i18n.ts';
import { TableContainer } from '@/shared/ui/Layout.tsx';
import { SelectAllHeader, SelectRowCell } from '@/shared/ui/rowSelection.tsx';
import { type RowSelection, useRowSelection } from '@/shared/ui/useRowSelection.ts';
import { type Notice, PageNotice } from '@/shared/ui/PageNotice.tsx';
import { EmptyState, ErrorState, LoadingState } from '@/shared/ui/States.tsx';

import {
  canAcceptRisk,
  canAssessRisk,
  canManageRisk,
  canMonitorRisk,
  canReopenRisk,
  canRevokeAcceptance,
  canStartTreatment,
} from './access.ts';
import { type RiskActionCommand, type RiskCommand, risksApi } from './api/risksApi.ts';
import {
  type RiskDetail as RiskDetailRecord,
  type RiskTreatmentActionDetail,
} from './api/types.ts';
import {
  AcceptanceStatusBadge,
  ActionStatusBadge,
  RatingBadge,
  RiskStatusBadge,
  UnratedBadge,
} from './components/RiskBadges.tsx';
import { MatrixUnavailable, RiskHeatMap } from './components/RiskHeatMap.tsx';
import { ConfirmCommandDialog } from './dialogs/ConfirmCommandDialog.tsx';
import { type RiskDialog } from './dialogs/riskDialog.ts';
import { RiskDialogs } from './dialogs/RiskDialogs.tsx';
import { isForbidden, isStale, riskProblemMessage } from './problems.ts';
import { ADD_ACTION_PARAM } from './riskLinks.ts';
import { isLiveAction, isReviewDue } from './riskRules.ts';
import { useRiskLookups, useRiskMatrix, useRiskRecord } from './useRiskData.ts';

/** The notice a screen hands over when it navigates here (MOD-030 lands on the new risk). */
const ARRIVAL_NOTICES: Record<string, TranslationKey> = {
  riskCreated: 'risks.done.created',
};

const ACTION_COMMANDS: RiskActionCommand[] = ['start', 'complete', 'cancel'];

/** The commands a corrective action's status allows: a live one is started or completed, and cancelled. */
function actionCommandsOf(action: Pick<RiskTreatmentActionDetail, 'status'>): RiskActionCommand[] {
  if (!isLiveAction(action)) {
    return [];
  }
  return action.status === 'PLANNED' ? ['start', 'cancel'] : ['complete', 'cancel'];
}

interface RiskDetailProps {
  project: ProjectDetail;
  user: SessionUser;
  riskId: string;
}

/**
 * SCR-082 Risk Detail: the risk's header and current exposure on the RISK_MATRIX version in force, its description,
 * assessment history, treatment plan, acceptances and closure. The commands its state and the person allow are offered
 * (access.ts: navigation, not protection); a closed risk is read-only until it is reopened.
 */
export function RiskDetail({ project, user, riskId }: RiskDetailProps): ReactElement {
  const { t, language, formatDateTime } = useI18n();
  const location = useLocation();
  const permissions = usePermissions();
  const record = useRiskRecord(riskId);
  const matrixState = useRiskMatrix();
  const lookups = useRiskLookups();
  const arrival = (location.state as { notice?: string } | null)?.notice;
  const arrivalKey = arrival === undefined ? undefined : ARRIVAL_NOTICES[arrival];
  const [notice, setNotice] = useState<Notice | null>(
    arrivalKey === undefined ? null : { tone: 'success', message: t(arrivalKey) },
  );
  const [params, setParams] = useSearchParams();
  // The register's "Add corrective action" lands here with the parameter: the dialog opens once the risk is read, for whoever
  // may add one.
  const [addRequested, setAddRequested] = useState(() => params.has(ADD_ACTION_PARAM));
  // A register's Edit lands here with ?edit=1: the edit form opens on arrival.
  const [chosenDialog, setChosenDialog] = useState<RiskDialog | null>(() =>
    params.get('edit') === '1' ? { kind: 'edit' } : null,
  );
  const assessmentSelection = useRowSelection();
  const actionSelection = useRowSelection();
  const acceptanceSelection = useRowSelection();
  /** A command on the chosen corrective actions that allow it, while it is being confirmed. */
  const [bulkCommand, setBulkCommand] = useState<{
    command: RiskActionCommand;
    actions: RiskTreatmentActionDetail[];
  } | null>(null);
  const data = record.data;
  const personName = usePersonNames([
    data?.risk.data.ownerUserId ?? null,
    data?.risk.data.closedByUserId ?? null,
    ...(data?.assessments ?? []).map((assessment) => assessment.assessedByUserId),
    ...(data?.acceptances ?? []).map((acceptance) => acceptance.acceptedByUserId),
    ...(data?.actions ?? []).map((action) => action.ownerUserId),
  ]);

  // The parameter is dropped from the address so a reload does not open the dialog again.
  useEffect(() => {
    if (params.has(ADD_ACTION_PARAM)) {
      const next = new URLSearchParams(params);
      next.delete(ADD_ACTION_PARAM);
      setParams(next, { replace: true });
    }
  }, [params, setParams]);
  const loadedRisk = data?.risk.data;
  const dialog: RiskDialog | null =
    chosenDialog ??
    (addRequested &&
    loadedRisk !== undefined &&
    canManageRisk(user, permissions, project, loadedRisk)
      ? { kind: 'action', actionId: null }
      : null);
  const setDialog = (next: RiskDialog | null): void => {
    setAddRequested(false);
    setChosenDialog(next);
  };

  const back = (
    <p>
      <Link to={`/projects/${project.id}/risks`}>{t('risks.actions.backToRegister')}</Link>
    </p>
  );

  // A risk of another project is not this project's: it is not shown under it.
  if (data?.risk.data.projectId !== project.id) {
    return (
      <>
        {back}
        {record.loading ? (
          <LoadingState />
        ) : isForbidden(record.error) ? (
          <p className="state">{t('risks.forbidden')}</p>
        ) : data !== undefined ? (
          <p className="state">{t('risks.detail.notFound')}</p>
        ) : (
          <ErrorState
            error={record.error}
            message={riskProblemMessage(record.error, t)}
            onRetry={record.reload}
          />
        )}
      </>
    );
  }

  const risk = data.risk.data;
  const matrix = matrixState.data?.kind === 'ready' ? matrixState.data.matrix : null;
  const assessment = risk.currentAssessment;
  const liveActions = data.actions.filter(isLiveAction);
  const manager = canManageRisk(user, permissions, project, risk);
  const isOpenRisk = risk.status !== 'CLOSED';
  const command = (name: RiskCommand) => ({
    label: t(`risks.command.${name}.title`),
    dialog: { kind: 'command', command: name } as const,
  });
  const changed = (message: TranslationKey, tone: Notice['tone'] = 'success') => {
    setNotice({ tone, message: t(message) });
    record.reload();
  };

  // The commands the risk's state and the person allow, in the order of its lifecycle.
  const commands: { label: string; dialog: RiskDialog; primary?: boolean }[] = [];
  if (manager) {
    commands.push({ label: t('risks.actions.edit'), dialog: { kind: 'edit' } });
  }
  if (canAssessRisk(user, permissions, project, risk)) {
    commands.push({
      label: t(assessment === null ? 'risks.actions.assess' : 'risks.actions.reassess'),
      dialog: { kind: 'assess' },
      primary: true,
    });
  }
  if (manager) {
    commands.push(
      // "Add corrective action" sits on the Corrective actions section, beside what it adds to.
      { label: t('risks.actions.assignOwner'), dialog: { kind: 'owner' } },
    );
  }
  if (canStartTreatment(user, permissions, project, risk, liveActions.length > 0)) {
    commands.push(command('start-treatment'));
  }
  if (canMonitorRisk(user, permissions, project, risk)) {
    commands.push(command('monitor'));
  }
  if (canAcceptRisk(user, permissions, project, risk)) {
    commands.push({ label: t('risks.actions.accept'), dialog: { kind: 'accept' } });
  }
  if (canRevokeAcceptance(user, permissions, project, risk)) {
    commands.push(command('revoke-acceptance'));
  }
  if (manager) {
    commands.push({ label: t('risks.actions.close'), dialog: { kind: 'close' } });
  }
  if (canReopenRisk(user, permissions, project, risk)) {
    commands.push(command('reopen'));
  }

  return (
    <div className="progress risk-detail">
      {back}
      <PageNotice notice={notice} />
      <h2 dir="auto">{titleIn(risk, language)}</h2>
      {commands.length > 0 && (
        <div className="risk-detail__commands" role="group" aria-label={t('risks.detail.commands')}>
          {commands.map((entry) => (
            <button
              key={entry.label}
              type="button"
              className={entry.primary === true ? 'button button--primary' : 'button'}
              onClick={() => {
                setDialog(entry.dialog);
              }}
            >
              {entry.label}
            </button>
          ))}
        </div>
      )}
      <dl className="details">
        <Detail term={t('risks.table.status')}>
          <RiskStatusBadge status={risk.status} />
        </Detail>
        <Detail term={t('risks.table.rating')}>
          {assessment === null ? (
            <UnratedBadge />
          ) : (
            <RatingBadge
              code={assessment.rating.code}
              label={assessment.rating.label}
              matrix={matrix}
            />
          )}
        </Detail>
        <Detail term={t('risks.fields.category')}>
          {lookups.itemLabel(risk.riskCategoryItemId)}
        </Detail>
        <Detail term={t('risks.table.owner')}>
          {risk.ownerUserId === null ? t('risks.table.noOwner') : personName(risk.ownerUserId)}
        </Detail>
        <Detail term={t('risks.fields.identifiedDate')}>
          <span dir="ltr">{risk.identifiedDate}</span>
        </Detail>
        <Detail term={t('risks.fields.nextReviewDate')}>
          {risk.nextReviewDate === null ? (
            t('risks.table.noReview')
          ) : (
            <>
              <span dir="ltr">{risk.nextReviewDate}</span>
              {isReviewDue(risk, todayUtc()) && (
                <span className="cell__aside">{t('risks.table.reviewDue')}</span>
              )}
            </>
          )}
        </Detail>
        {risk.acceptedUntil !== null && (
          <Detail term={t('risks.detail.acceptedUntil')}>
            <span dir="ltr">{risk.acceptedUntil}</span>
          </Detail>
        )}
        {risk.materialisedAt !== null && (
          <Detail term={t('risks.detail.materialised')}>
            {t('risks.detail.materialisedIssues', { count: risk.materialisedIssueIds.length })}
          </Detail>
        )}
        {risk.reopenedCount > 0 && (
          <Detail term={t('risks.detail.reopened')}>
            {t('risks.detail.reopenedCount', { count: risk.reopenedCount })}
          </Detail>
        )}
      </dl>

      {risk.status === 'CLOSED' && risk.closureRationale !== null && (
        <section className="section" aria-labelledby="risk-closure">
          <h3 id="risk-closure">{t('risks.detail.closureTitle')}</h3>
          <p className="form__note">
            {t('risks.detail.closedBy', {
              name: personName(risk.closedByUserId),
              date: risk.closedAt === null ? '' : formatDateTime(risk.closedAt),
            })}
          </p>
          <p dir="auto">{risk.closureRationale.text}</p>
        </section>
      )}

      <section className="section" aria-labelledby="risk-description">
        <h3 id="risk-description">{t('risks.fields.description')}</h3>
        <p dir="auto" className="risk-detail__text">
          {textIn(language, risk.description, risk.descriptionEn)}
        </p>
      </section>

      <section className="section" aria-labelledby="risk-exposure">
        <h3 id="risk-exposure">{t('risks.detail.exposureTitle')}</h3>
        <ExposureSection risk={risk} matrixState={matrixState} />
      </section>

      <section className="section" aria-labelledby="risk-assessments">
        <h3 id="risk-assessments">{t('risks.detail.assessmentsTitle')}</h3>
        {data.assessments.length === 0 ? (
          <EmptyState title={t('risks.detail.noAssessments')} reason="notYet" />
        ) : (
          <TableContainer
            caption={t('risks.detail.assessmentsCaption')}
            selection={{ selection: assessmentSelection, exportName: 'risk-assessments' }}
          >
            <thead>
              <tr>
                <SelectAllHeader
                  ids={data.assessments.map((entry) => entry.id)}
                  selection={assessmentSelection}
                />
                <th scope="col">{t('risks.detail.version')}</th>
                <th scope="col">{t('risks.detail.assessed')}</th>
                <th scope="col">{t('risks.table.rating')}</th>
                <th scope="col">{t('risks.detail.levels')}</th>
                <th scope="col">{t('risks.detail.rationale')}</th>
              </tr>
            </thead>
            <tbody>
              {data.assessments.map((entry) => (
                <tr key={entry.id} data-assessment={entry.versionNo}>
                  <SelectRowCell
                    id={entry.id}
                    name={`${t('risks.detail.version')} ${String(entry.versionNo)}`}
                    selection={assessmentSelection}
                  />
                  <td>
                    <span dir="ltr">{entry.versionNo}</span>
                  </td>
                  <td>
                    {formatDateTime(entry.assessedAt)}
                    <span className="cell__aside">{personName(entry.assessedByUserId)}</span>
                  </td>
                  <td>
                    <RatingBadge
                      code={entry.rating.code}
                      label={entry.rating.label}
                      matrix={matrix}
                    />
                  </td>
                  <td>
                    {t('risks.table.levels', {
                      probability: entry.probabilityLevel,
                      impact: entry.overallImpactLevel,
                    })}
                    <ul className="cell__aside risk-detail__impacts">
                      {entry.impacts.map((impact) => (
                        <li key={impact.impactDimensionItemId}>
                          {t('risks.detail.impact', {
                            dimension: lookups.itemLabel(impact.impactDimensionItemId),
                            level: impact.impactLevel,
                          })}
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td dir="auto">{entry.rationale?.text ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </TableContainer>
        )}
      </section>

      <section className="section" aria-labelledby="risk-actions">
        <div className="section__header">
          <h3 id="risk-actions">{t('risks.detail.actionsTitle')}</h3>
          {manager && (
            <button
              type="button"
              className="button"
              onClick={() => {
                setDialog({ kind: 'action', actionId: null });
              }}
            >
              {t('risks.actions.addAction')}
            </button>
          )}
        </div>
        {!manager && isOpenRisk && <p className="form__note">{t('risks.detail.actionsWho')}</p>}
        {data.actions.length === 0 ? (
          <EmptyState title={t('risks.detail.noActions')} reason="notYet" />
        ) : (
          <ActionTable
            actions={data.actions}
            manager={manager}
            personName={personName}
            onOpen={setDialog}
            selection={actionSelection}
            onBulkCommand={(command, actions) => {
              setBulkCommand({ command, actions });
            }}
          />
        )}
      </section>

      {data.acceptances.length > 0 && (
        <section className="section" aria-labelledby="risk-acceptances">
          <h3 id="risk-acceptances">{t('risks.detail.acceptancesTitle')}</h3>
          <TableContainer
            caption={t('risks.detail.acceptancesCaption')}
            selection={{ selection: acceptanceSelection, exportName: 'risk-acceptances' }}
          >
            <thead>
              <tr>
                <SelectAllHeader
                  ids={data.acceptances.map((acceptance) => acceptance.id)}
                  selection={acceptanceSelection}
                />
                <th scope="col">{t('risks.detail.accepted')}</th>
                <th scope="col">{t('risks.fields.expiresOn')}</th>
                <th scope="col">{t('risks.table.status')}</th>
                <th scope="col">{t('risks.detail.rationale')}</th>
              </tr>
            </thead>
            <tbody>
              {data.acceptances.map((acceptance) => (
                <tr key={acceptance.id}>
                  <SelectRowCell
                    id={acceptance.id}
                    name={formatDateTime(acceptance.acceptedAt)}
                    selection={acceptanceSelection}
                  />
                  <td>
                    {formatDateTime(acceptance.acceptedAt)}
                    <span className="cell__aside">{personName(acceptance.acceptedByUserId)}</span>
                  </td>
                  <td>
                    <span dir="ltr">{acceptance.expiresOn}</span>
                  </td>
                  <td>
                    <AcceptanceStatusBadge status={acceptance.status} />
                  </td>
                  <td dir="auto">{acceptance.rationale.text}</td>
                </tr>
              ))}
            </tbody>
          </TableContainer>
        </section>
      )}

      {bulkCommand !== null && (
        <ConfirmCommandDialog
          title={t(`risks.actionCommand.${bulkCommand.command}.title`)}
          consequence={`${t(`risks.actionCommand.${bulkCommand.command}.consequence`)} ${t(
            'risks.actionCommand.chosen',
            { names: bulkCommand.actions.map((action) => action.title.text).join('، ') },
          )}`}
          confirmLabel={t(`risks.actionCommand.${bulkCommand.command}.confirm`)}
          run={() =>
            runForEach(
              bulkCommand.actions,
              async (action) => {
                // An action's ETag is its own, read now: the list carries none.
                const { etag } = await risksApi.action(action.id);
                return risksApi.actionCommand(action.id, bulkCommand.command, etag);
              },
              (refused) => {
                keepChosen(
                  actionSelection,
                  refused.map((action) => action.id),
                );
                if (refused.length > 0) {
                  record.reload();
                }
              },
            )
          }
          isStale={isStale}
          onClose={() => {
            setBulkCommand(null);
          }}
          onDone={() => {
            changed(`risks.actionCommand.${bulkCommand.command}.done`);
            setBulkCommand(null);
          }}
          onStale={() => {
            changed('risks.done.stale', 'warning');
            setBulkCommand(null);
          }}
        />
      )}
      <RiskDialogs
        dialog={dialog}
        onDialogChange={setDialog}
        record={data}
        project={project}
        user={user}
        lookups={lookups}
        matrixState={matrixState}
        onChanged={changed}
      />
    </div>
  );
}

/**
 * Where the risk sits on the matrix in force: its probability and overall impact marked. The rating is the one its
 * assessment pinned (D-5); when that was another version, the map is today's and says so.
 */
function ExposureSection({
  risk,
  matrixState,
}: {
  risk: RiskDetailRecord;
  matrixState: ReturnType<typeof useRiskMatrix>;
}): ReactElement {
  const { t } = useI18n();
  const assessment = risk.currentAssessment;
  if (assessment === null) {
    return <p className="state">{t('risks.detail.notAssessed')}</p>;
  }
  if (matrixState.data?.kind !== 'ready') {
    return <MatrixUnavailable state={matrixState} />;
  }
  const { matrix } = matrixState.data;
  return (
    <>
      {assessment.matrixConfigurationVersionId !== matrix.versionId && (
        <p className="form__note">{t('risks.detail.otherVersion')}</p>
      )}
      <RiskHeatMap
        matrix={matrix}
        caption={t('risks.detail.matrixCaption')}
        marked={{
          probabilityLevel: assessment.probabilityLevel,
          impactLevel: assessment.overallImpactLevel,
        }}
        markedLabel={t('risks.detail.marked')}
      />
    </>
  );
}

/** The treatment plan, oldest first; a live action is edited, started, completed or cancelled by the manager. */
function ActionTable({
  actions,
  manager,
  personName,
  onOpen,
  selection,
  onBulkCommand,
}: {
  actions: RiskTreatmentActionDetail[];
  manager: boolean;
  personName: (id: string | null) => string;
  onOpen: (dialog: RiskDialog) => void;
  selection: RowSelection;
  /** A command on the chosen actions whose status allows it. */
  onBulkCommand: (command: RiskActionCommand, actions: RiskTreatmentActionDetail[]) => void;
}): ReactElement {
  const { t } = useI18n();
  const chosenAllowing = (command: RiskActionCommand) =>
    manager
      ? actions.filter(
          (action) =>
            selection.selected.has(action.id) && actionCommandsOf(action).includes(command),
        )
      : [];
  return (
    <TableContainer
      caption={t('risks.detail.actionsCaption')}
      selection={{
        selection,
        exportName: 'corrective-actions',
        actions: ACTION_COMMANDS.map((command) => {
          const allowing = chosenAllowing(command);
          return (
            allowing.length > 0 && (
              <button
                key={command}
                type="button"
                className="button"
                onClick={() => {
                  onBulkCommand(command, allowing);
                }}
              >
                {t(`risks.actionCommand.${command}.confirm`)}
              </button>
            )
          );
        }),
      }}
    >
      <thead>
        <tr>
          <SelectAllHeader ids={actions.map((action) => action.id)} selection={selection} />
          <th scope="col">{t('risks.fields.actionTitle')}</th>
          <th scope="col">{t('risks.fields.actionType')}</th>
          <th scope="col">{t('risks.table.owner')}</th>
          <th scope="col">{t('risks.fields.dueDate')}</th>
          <th scope="col">{t('risks.table.status')}</th>
          {manager && <th scope="col">{t('risks.detail.actionCommands')}</th>}
        </tr>
      </thead>
      <tbody>
        {actions.map((action) => (
          <tr key={action.id} className={isLiveAction(action) ? undefined : 'row--muted'}>
            <SelectRowCell id={action.id} name={action.title.text} selection={selection} />
            <td dir="auto">
              {action.title.text}
              {action.description !== null && (
                <span className="cell__aside">{action.description.text}</span>
              )}
            </td>
            <td>{t(`risks.actionType.${action.actionType}`)}</td>
            <td>
              {action.ownerUserId === null
                ? t('risks.table.noOwner')
                : personName(action.ownerUserId)}
            </td>
            <td>{action.dueDate === null ? '—' : <span dir="ltr">{action.dueDate}</span>}</td>
            <td>
              <ActionStatusBadge status={action.status} />
            </td>
            {manager && (
              <td>
                {isLiveAction(action) && (
                  <span className="figure-group">
                    <button
                      type="button"
                      className="button button--link"
                      aria-label={t('risks.actions.editAction', { action: action.title.text })}
                      onClick={() => {
                        onOpen({ kind: 'action', actionId: action.id });
                      }}
                    >
                      {t('risks.actions.edit')}
                    </button>
                    {actionCommandsOf(action).map((command) => (
                      <button
                        key={command}
                        type="button"
                        className="button button--link"
                        aria-label={t(`risks.actionCommand.${command}.named`, {
                          action: action.title.text,
                        })}
                        onClick={() => {
                          onOpen({ kind: 'actionCommand', actionId: action.id, command });
                        }}
                      >
                        {t(`risks.actionCommand.${command}.confirm`)}
                      </button>
                    ))}
                  </span>
                )}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </TableContainer>
  );
}
