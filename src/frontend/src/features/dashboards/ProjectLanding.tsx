import { type ReactElement, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router';

import { projectsApi } from '@/features/projects/api/projectsApi.ts';
import { ProjectStatusBadge } from '@/features/projects/components/ProjectStatusBadge.tsx';
import { pageFrom, PAGE_SIZE } from '@/shared/api/paging.ts';
import { useApiResource } from '@/shared/api/useApiResource.ts';
import { useI18n } from '@/shared/i18n/i18n.ts';
import { Pagination, TableContainer } from '@/shared/ui/Layout.tsx';
import { SelectAllHeader, SelectRowCell } from '@/shared/ui/rowSelection.tsx';
import { EmptyState, ErrorState, LoadingState } from '@/shared/ui/States.tsx';
import { useRowSelection } from '@/shared/ui/useRowSelection.ts';

import { dashboardProblemMessage } from './problems.ts';
import { projectTitle, projectTitleLanguage } from '@/features/projects/projectText.ts';

/**
 * A landing on the Project Dashboard — DSH-008 for an external entity's person (Blueprint §20.2) — is opened for one
 * project at a time, and only inside SCR-040 Project Overview (DSH-009's one place). The Home lists the projects the
 * person may see, each opening its overview, where the dashboard renders in their scope. The list is the API's: an
 * entity's people see their own entity's projects and nothing of another's (ADR-013).
 */
export function ProjectLanding(): ReactElement {
  const { t, language } = useI18n();
  const [params, setParams] = useSearchParams();
  const page = pageFrom(params);
  const load = useCallback(
    (signal: AbortSignal) => projectsApi.list({ page, pageSize: PAGE_SIZE }, signal),
    [page],
  );
  const projects = useApiResource(load);
  const selection = useRowSelection();

  if (projects.data === undefined) {
    return projects.loading ? (
      <LoadingState />
    ) : (
      <ErrorState
        error={projects.error}
        message={dashboardProblemMessage(projects.error, t)}
        onRetry={projects.reload}
      />
    );
  }
  if (projects.data.totalCount === 0) {
    return <EmptyState title={t('dashboards.projectLanding.empty')} reason="scope" />;
  }
  return (
    <>
      <p>{t('dashboards.projectLanding.intro')}</p>
      <TableContainer
        caption={t('dashboards.projectLanding.caption')}
        selection={{ selection, exportName: 'projects' }}
      >
        <thead>
          <tr>
            <SelectAllHeader
              ids={projects.data.items.map((project) => project.id)}
              selection={selection}
            />
            <th scope="col">{t('dashboards.projectLanding.project')}</th>
            <th scope="col">{t('dashboards.projectLanding.formalId')}</th>
            <th scope="col">{t('dashboards.projectLanding.status')}</th>
          </tr>
        </thead>
        <tbody>
          {projects.data.items.map((project) => (
            <tr key={project.id}>
              <SelectRowCell
                id={project.id}
                name={projectTitle(project, language)}
                selection={selection}
              />
              <td>
                <Link to={`/projects/${project.id}`} lang={projectTitleLanguage(project, language)}>
                  {projectTitle(project, language)}
                </Link>
              </td>
              <td className="cell--ltr">{project.formalProjectId ?? t('common.values.none')}</td>
              <td>
                <ProjectStatusBadge
                  status={project.status}
                  legacyIntakeDate={project.legacyIntakeDate}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </TableContainer>
      <Pagination
        page={page}
        pageSize={PAGE_SIZE}
        totalCount={projects.data.totalCount}
        onPageChange={(next) => {
          const updated = new URLSearchParams(params);
          updated.set('page', String(next));
          setParams(updated);
        }}
      />
    </>
  );
}
