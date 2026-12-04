import { type ReactElement, useState } from 'react';
import { Link } from 'react-router';

import { useI18n } from '@/shared/i18n/i18n.ts';
import { FilterBar } from '@/shared/ui/FilterBar.tsx';
import { TableContainer } from '@/shared/ui/Layout.tsx';
import { SelectAllHeader, SelectRowCell } from '@/shared/ui/rowSelection.tsx';
import { EmptyState } from '@/shared/ui/States.tsx';
import { useRowSelection } from '@/shared/ui/useRowSelection.ts';

import { type SuspensionRequestType } from '../api/types.ts';
import { suspensionRequestPath } from '../paths.ts';
import {
  SUSPENSION_REQUEST_TYPES,
  SUSPENSION_VIEWS,
  type SuspensionView,
  suspensionViewOf,
} from '../suspensionRules.ts';
import { type SuspensionEntry } from '../useSuspensionClosureData.ts';

import { GovernedStatusBadge } from './GovernedState.tsx';
import { projectTitle } from '@/features/projects/projectText.ts';

/**
 * SCR-108's views and table (WF-09 §13: Open requests, Approved pending activation, Active suspensions, Historical) with
 * a type filter: a resumption is a request of type Resume on the same register. All are shown by default.
 */
export function SuspensionRegisterView({
  entries,
  showProject,
  caption,
}: {
  entries: SuspensionEntry[];
  showProject: boolean;
  caption: string;
}): ReactElement {
  const { t, formatDateTime, language } = useI18n();
  const [view, setView] = useState<SuspensionView | ''>('');
  const [type, setType] = useState<SuspensionRequestType | ''>('');
  const selection = useRowSelection();
  const shown = entries.filter(
    ({ request }) =>
      (view === '' || suspensionViewOf(request) === view) &&
      (type === '' || request.requestType === type),
  );

  return (
    <>
      <FilterBar
        fields={[
          {
            name: 'view',
            label: t('suspensionClosure.suspension.filter.view'),
            all: t('suspensionClosure.suspension.filter.allViews'),
            options: SUSPENSION_VIEWS.map((value) => ({
              value,
              label: t(`suspensionClosure.suspension.view.${value}`),
            })),
          },
          {
            name: 'requestType',
            label: t('suspensionClosure.suspension.filter.type'),
            all: t('suspensionClosure.suspension.filter.allTypes'),
            options: SUSPENSION_REQUEST_TYPES.map((value) => ({
              value,
              label: t(`suspensionClosure.suspension.type.${value}`),
            })),
          },
        ]}
        values={{
          view: view === '' ? undefined : view,
          requestType: type === '' ? undefined : type,
        }}
        onChange={(name, value) => {
          if (name === 'view') {
            setView(SUSPENSION_VIEWS.find((candidate) => candidate === value) ?? '');
          } else {
            setType(SUSPENSION_REQUEST_TYPES.find((candidate) => candidate === value) ?? '');
          }
        }}
        onClearAll={() => {
          setView('');
          setType('');
        }}
      />
      <p className="list-order" role="status">
        {t('suspensionClosure.suspension.filter.showing', {
          shown: shown.length,
          total: entries.length,
        })}
      </p>
      {shown.length === 0 ? (
        <EmptyState title={t('suspensionClosure.suspension.filter.noMatch')} reason="filter" />
      ) : (
        <TableContainer
          caption={caption}
          selection={{ selection, exportName: 'suspension-requests' }}
        >
          <thead>
            <tr>
              <SelectAllHeader ids={shown.map(({ request }) => request.id)} selection={selection} />
              <th scope="col">{t('suspensionClosure.suspension.table.request')}</th>
              {showProject && <th scope="col">{t('suspensionClosure.table.project')}</th>}
              <th scope="col">{t('suspensionClosure.suspension.table.status')}</th>
              <th scope="col">{t('suspensionClosure.suspension.table.effectiveDate')}</th>
              <th scope="col">{t('suspensionClosure.suspension.table.plannedResumption')}</th>
              <th scope="col">{t('suspensionClosure.table.updated')}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ request, project }) => {
              const typeName = t(`suspensionClosure.suspension.type.${request.requestType}`);
              return (
                <tr key={request.id}>
                  <SelectRowCell
                    id={request.id}
                    name={`${typeName} — ${projectTitle(project, language)}`}
                    selection={selection}
                  />
                  <td>
                    <Link className="cell__link" to={suspensionRequestPath(request.id)}>
                      {typeName}
                    </Link>
                    <span className="cell__aside">
                      {t('suspensionClosure.table.revision', { revision: request.revisionNo })}
                    </span>
                  </td>
                  {showProject && (
                    <td>
                      <span dir="auto">{projectTitle(project, language)}</span>
                    </td>
                  )}
                  <td>
                    <GovernedStatusBadge status={request.status} />
                    {suspensionViewOf(request) === 'IN_EFFECT' && (
                      <span className="cell__aside">
                        {t('suspensionClosure.suspension.view.IN_EFFECT')}
                      </span>
                    )}
                  </td>
                  <td>
                    {request.requestedEffectiveDate === null ? (
                      t('suspensionClosure.notStated')
                    ) : (
                      <span dir="ltr">{request.requestedEffectiveDate}</span>
                    )}
                  </td>
                  <td>
                    {request.plannedResumptionDate === null ? (
                      t('suspensionClosure.notStated')
                    ) : (
                      <span dir="ltr">{request.plannedResumptionDate}</span>
                    )}
                  </td>
                  <td>{formatDateTime(request.updatedAt)}</td>
                </tr>
              );
            })}
          </tbody>
        </TableContainer>
      )}
    </>
  );
}
