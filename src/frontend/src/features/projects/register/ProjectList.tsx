import { type ReactElement, type ReactNode, useCallback, useState } from 'react';
import { Link } from 'react-router';

import { usePersonNames } from '@/features/identity-access/assignments/useUserNames.ts';
import {
  type Confirmation,
  ConfirmDialog,
} from '@/features/identity-access/components/ConfirmDialog.tsx';
import { useCan } from '@/features/identity-access/permissions/permissions.ts';
import { type SessionUser } from '@/features/identity-access/session/sessionApi.ts';
import { PAGE_SIZE } from '@/shared/api/paging.ts';
import { useApiResource } from '@/shared/api/useApiResource.ts';
import { useListParams } from '@/shared/api/useListParams.ts';
import { useI18n } from '@/shared/i18n/i18n.ts';
import { Pagination, TableContainer } from '@/shared/ui/Layout.tsx';
import { SelectAllHeader, SelectRowCell } from '@/shared/ui/rowSelection.tsx';
import { type RowSelection, useRowSelection } from '@/shared/ui/useRowSelection.ts';
import { EmptyState, ErrorState, LoadingState } from '@/shared/ui/States.tsx';

import { isInternal } from '../access.ts';
import { projectsApi } from '../api/projectsApi.ts';
import { type ProjectSummary } from '../api/types.ts';
import { Percent } from '@/features/dashboards/insights/figures.tsx';

import { GapValue, ImportedLabel, OnPlanBadge } from '../components/FollowUpBadges.tsx';
import { ProjectStatusBadge } from '../components/ProjectStatusBadge.tsx';
import { isForbidden, projectProblemMessage } from '../problems.ts';
import { type ProjectLookups, useProjectLookups } from '../useProjectLookups.ts';
import { ProjectFilters } from './ProjectFilters.tsx';
import { ITEM_FILTERS, useProjectFilterValues } from './projectFilterValues.ts';
import { projectTitle, projectTitleLanguage } from '@/features/projects/projectText.ts';

/** The filters each list offers; `q` and `status` everywhere, the rest of the filter bar on the Register only. */
const FILTERS = ['q', 'status', 'departmentId', 'externalEntityId', ...ITEM_FILTERS] as const;

interface ProjectListProps {
  user: SessionUser;
  /** SCR-026: only the projects the signed-in person manages (I-04). */
  mine: boolean;
  /** Where Clear filters returns to. */
  basePath: string;
}

/**
 * SCR-025 Project Register and SCR-026 My Projects: the projects the caller may see, in the API's one order (most
 * recently changed first, indexing-strategy P-2), filtered and paged in the URL (R-29, R-31). The API lists only what
 * the caller's scope reaches (TASK-041, I-01 to I-05); the screen adds nothing and hides nothing.
 */
export function ProjectList({ user, mine, basePath }: ProjectListProps): ReactElement {
  const { t, language } = useI18n();
  const { params, page, setFilter, setFilters, goToPage } = useListParams();
  const lookups = useProjectLookups();
  const { q, status, departmentId, externalEntityId, itemFilters, itemKey } =
    useProjectFilterValues(mine);
  const projectManagerUserId = mine ? user.id : undefined;
  const sort = params.get('sort') ?? undefined;
  const selection = useRowSelection();
  const mayEdit = useCan('PROJECT_REGISTER');
  const mayDeleteAny = useCan('PROJECT_DELETE');
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const load = useCallback(
    (signal: AbortSignal) =>
      projectsApi.list(
        {
          q: q === '' ? undefined : q,
          status,
          departmentId,
          externalEntityId,
          projectManagerUserId,
          ...itemFilters,
          sort,
          page,
          pageSize: PAGE_SIZE,
        },
        signal,
      ),
    // itemKey stands for itemFilters, rebuilt on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q, status, departmentId, externalEntityId, projectManagerUserId, itemKey, sort, page],
  );
  const projects = useApiResource(load, { keepPreviousResult: true });
  const managerName = usePersonNames(
    (projects.data?.items ?? []).map((project) => project.projectManagerUserId),
  );
  const filtered = FILTERS.some((name) => (params.get(name) ?? '') !== '');
  // A holder of PROJECT_DELETE deletes in any state (client review, item 4). Otherwise only a DRAFT is offered, and the API checks it is the caller's.
  const deletable = (projects.data?.items ?? []).filter(
    (project) => selection.selected.has(project.id) && (mayDeleteAny || project.status === 'DRAFT'),
  );
  const bulkText = mayDeleteAny ? 'projects.bulk.any' : 'projects.bulk';

  return (
    <>
      <ProjectFilters
        q={q}
        values={{ status, departmentId, externalEntityId, sort, ...itemFilters }}
        organizationFilters={!mine}
        entityFilter={!mine && isInternal(user)}
        lookups={lookups}
        basePath={basePath}
        onSearch={(text) => {
          setFilter('q', text, { replace: true });
        }}
        onFilter={setFilters}
      />
      <p className="list-order">{t('projects.list.order')}</p>

      {projects.loading && projects.data === undefined && (
        <LoadingState label={t('projects.list.loading')} />
      )}
      {/* A role without PROJECT_VIEW sees no project at all: the same answer as a scope that reaches none. */}
      {isForbidden(projects.error) && (
        <ProjectListEmpty filtered={false} forbidden mine={mine} basePath={basePath} />
      )}
      {projects.error !== null && !isForbidden(projects.error) && (
        <ErrorState
          error={projects.error}
          message={projectProblemMessage(projects.error, t)}
          onRetry={projects.reload}
        />
      )}
      {projects.data !== undefined &&
        (projects.data.items.length === 0 ? (
          <ProjectListEmpty filtered={filtered} forbidden={false} mine={mine} basePath={basePath} />
        ) : (
          <>
            <ProjectTable
              bulkActions={
                <>
                  {(mayEdit || mayDeleteAny) && deletable.length > 0 && (
                    <button
                      type="button"
                      className="button"
                      onClick={() => {
                        setConfirmation({
                          title: t(`${bulkText}.deleteTitle`, { count: deletable.length }),
                          body: t(`${bulkText}.deleteBody`, {
                            names: deletable
                              .map((project) => projectTitle(project, language))
                              .join('، '),
                          }),
                          confirmLabel: t(`${bulkText}.delete`, { count: deletable.length }),
                          destructive: true,
                          action: async () => {
                            for (const project of deletable) {
                              await projectsApi.remove(project.id, null);
                            }
                            selection.clear();
                          },
                        });
                      }}
                    >
                      {t(`${bulkText}.delete`, { count: deletable.length })}
                    </button>
                  )}
                  {!mayDeleteAny && deletable.length !== selection.selected.size && (
                    <span className="cell__aside">{t('projects.bulk.onlyDrafts')}</span>
                  )}
                </>
              }
              selection={selection}
              mayEdit={mayEdit}
              caption={mine ? t('projects.mine.title') : t('projects.register.title')}
              projects={projects.data.items}
              lookups={lookups}
              managerName={managerName}
              showPercentages={itemFilters.measured === 'true'}
            />
            <Pagination
              page={projects.data.page}
              pageSize={projects.data.pageSize}
              totalCount={projects.data.totalCount}
              onPageChange={goToPage}
            />
          </>
        ))}
      <ConfirmDialog
        confirmation={confirmation}
        onClose={() => {
          setConfirmation(null);
        }}
        onDone={() => {
          setConfirmation(null);
          projects.reload();
        }}
      />
    </>
  );
}

/**
 * Four different empty answers. Filtered: nothing matches, clear the filters. My Projects: they manage none. A role without PROJECT_VIEW:
 * it reaches no project at all, which is said as such (acceptance criterion 2). Otherwise the Register has no project yet (the 5 Nov 2026
 * review §5), with the ways to add one for a role that has them, and otherwise where projects come from.
 */
function ProjectListEmpty({
  filtered,
  forbidden,
  mine,
  basePath,
}: {
  filtered: boolean;
  forbidden: boolean;
  mine: boolean;
  basePath: string;
}): ReactElement {
  const { t } = useI18n();
  const mayAdd = useCan('PROJECT_REGISTER', 'PROJECT_IMPORT', 'PROJECT_IMPORT_APPROVE');
  const canRegister = useCan('PROJECT_REGISTER');
  if (filtered) {
    return (
      <EmptyState title={t('projects.list.emptyFiltered')} reason="filter">
        <Link to={basePath}>{t('common.filters.clear')}</Link>
      </EmptyState>
    );
  }
  if (mine) {
    return (
      <EmptyState title={t('projects.mine.empty')}>
        <p>{t('projects.mine.emptyDescription')}</p>
        <Link to="/projects">{t('projects.mine.toRegister')}</Link>
      </EmptyState>
    );
  }
  if (forbidden) {
    return (
      <EmptyState title={t('projects.register.emptyForRole')}>
        <p>{t('projects.register.emptyForRoleDescription')}</p>
      </EmptyState>
    );
  }
  return (
    <EmptyState
      title={t('projects.register.empty')}
      // Review round 8, point 09: where the person can act, the empty list offers the first step.
      action={
        canRegister ? { label: t('projects.register.createFirst'), to: '/projects/new' } : undefined
      }
    >
      {/* Review round 8, point 09: the reason first (the list follows the person's assignments), then, for whoever can add, how to. */}
      <p>{t('projects.register.emptyForRoleDescription')}</p>
      {mayAdd && <p>{t('projects.register.emptyHint')}</p>}
    </EmptyState>
  );
}

function ProjectTable({
  selection,
  mayEdit,
  bulkActions,
  caption,
  projects,
  lookups,
  managerName,
  showPercentages,
}: {
  caption: string;
  projects: ProjectSummary[];
  lookups: ProjectLookups;
  managerName: (id: string | null) => string;
  /** The planned and actual percentages beside the gap: the register opened from the dashboard's averages (review round 8, point 01). */
  showPercentages: boolean;
  selection: RowSelection;
  mayEdit: boolean;
  /** The register's commands for the chosen projects, beside Export selected. */
  bulkActions: ReactNode;
}): ReactElement {
  const { t, formatDateTime, language } = useI18n();
  return (
    <TableContainer
      caption={caption}
      selection={{ selection, exportName: 'projects', actions: bulkActions }}
    >
      <thead>
        <tr>
          <SelectAllHeader ids={projects.map((project) => project.id)} selection={selection} />
          <th scope="col">{t('projects.fields.title')}</th>
          <th scope="col">{t('projects.fields.formalProjectId')}</th>
          <th scope="col">{t('projects.fields.status')}</th>
          <th scope="col">{t('projects.followUpList.onPlan')}</th>
          {showPercentages && (
            <>
              <th scope="col">{t('projects.followUp.declaredPlanned')}</th>
              <th scope="col">{t('projects.followUp.declaredActual')}</th>
            </>
          )}
          <th scope="col">{t('projects.followUpList.gap')}</th>
          <th scope="col">{t('projects.fields.department')}</th>
          <th scope="col">{t('projects.fields.participation')}</th>
          <th scope="col">{t('projects.fields.projectManager')}</th>
          <th scope="col">{t('projects.fields.updatedAt')}</th>
          <th scope="col">
            <span className="visually-hidden">{t('common.table.actions')}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {projects.map((project) => (
          <tr key={project.id}>
            <SelectRowCell
              id={project.id}
              name={projectTitle(project, language)}
              selection={selection}
            />
            <td>
              <Link
                to={`/projects/${project.id}`}
                lang={projectTitleLanguage(project, language)}
                dir="auto"
              >
                {projectTitle(project, language)}
              </Link>
            </td>
            <td dir="ltr" className="cell--ltr">
              {project.formalProjectId ?? (
                <span className="cell__aside">{t('projects.formalProjectId.notIssued')}</span>
              )}
              {project.legacyReference !== null && project.legacyReference !== undefined && (
                <span className="cell__aside">{project.legacyReference}</span>
              )}
            </td>
            <td>
              <ProjectStatusBadge
                status={project.status}
                legacyIntakeDate={project.legacyIntakeDate}
                isCanceled={project.isCanceled}
              />{' '}
              <ImportedLabel batchId={project.projectImportBatchId} />
            </td>
            <td>
              <OnPlanBadge status={project.indicators?.onPlan} />
            </td>
            {showPercentages && (
              <>
                <td>
                  <Percent value={project.indicators?.progress?.plannedPercent ?? null} />
                </td>
                <td>
                  <Percent value={project.indicators?.progress?.actualPercent ?? null} />
                </td>
              </>
            )}
            <td>
              <GapValue points={project.indicators?.gapPoints} />
            </td>
            <td>{lookups.departmentName(project.departmentId)}</td>
            <td>
              {t(`projects.participationMode.${project.participationMode}`)}
              {project.externalEntityId !== null && (
                <span className="cell__aside">{lookups.entityName(project.externalEntityId)}</span>
              )}
            </td>
            <td>
              {project.projectManagerUserId === null
                ? t('projects.projectManager.notNamed')
                : managerName(project.projectManagerUserId)}
            </td>
            <td>{formatDateTime(project.updatedAt)}</td>
            <td className="cell--actions">
              {mayEdit && (project.status === 'DRAFT' || project.status === 'RETURNED') && (
                <Link className="button" to={`/projects/${project.id}/edit`}>
                  {t('common.actions.edit')}{' '}
                  <span className="visually-hidden">{projectTitle(project, language)}</span>
                </Link>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </TableContainer>
  );
}
