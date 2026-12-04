import { type ReactElement } from 'react';
import { Link } from 'react-router';

import { changeRequestPath } from '@/features/change-requests/paths.ts';
import { closeoutCasePath, suspensionRequestPath } from '@/features/suspension-closure/paths.ts';
import { useI18n } from '@/shared/i18n/i18n.ts';

import { type ApprovalProjectName, type ApprovalSubject } from '../api/types.ts';
import { projectTitle, projectTitleLanguage } from '@/features/projects/projectText.ts';

/**
 * The source screen a subject opens, where its module has one readable without the project: WF-08's SCR-107, WF-09's
 * SCR-110 and WF-10's SCR-113.
 */
function subjectPath(subject: ApprovalSubject): string | null {
  switch (`${subject.module}.${subject.type}`) {
    case 'ChangeRequest.ChangeRequest':
      return changeRequestPath(subject.id);
    case 'Suspension.SuspensionRequest':
      return suspensionRequestPath(subject.id);
    case 'Closure.CompletionCase':
      return closeoutCasePath('completion', subject.id);
    case 'Closure.ClosureCase':
      return closeoutCasePath('closure', subject.id);
    default:
      return null;
  }
}

const ROUTING_KEYS = [
  'PROJECT_REGISTRATION',
  'SCHEDULE_BASELINE',
  'MILESTONE_ACHIEVEMENT',
  'CHANGE_REQUEST',
  'COMMITMENT',
  'KPI_TARGET',
  'MANAGEMENT_CONCERN_RESOLUTION',
  'SUSPENSION',
  'RESUMPTION',
  'COMPLETION',
  'CLOSURE',
] as const;

function isRoutingKey(key: string): key is (typeof ROUTING_KEYS)[number] {
  return (ROUTING_KEYS as readonly string[]).includes(key);
}

/**
 * What a request is about, as its source module names it: module, record type and revision, with the routing key that
 * chose its approvers, and the project it is scoped to where the inbox names it (stage QA D1-01). Approval holds no title for the
 * record (M-8); a change request, suspension request or closeout case links to its detail, where the approver reads it before deciding.
 */
export function SubjectSummary({
  subject,
  routingKey,
  project,
  linkProject = false,
}: {
  subject: ApprovalSubject;
  routingKey: string;
  project?: ApprovalProjectName | null | undefined;
  /** The inbox links the project, so the approver opens what they are deciding (5 Dec 2026). */
  linkProject?: boolean;
}): ReactElement {
  const { t, language } = useI18n();
  const path = subjectPath(subject);
  // A kind of request the catalogue below does not name yet still reads, as its code rather than as nothing.
  const name = isRoutingKey(routingKey) ? t(`approvals.routing.${routingKey}`) : routingKey;
  return (
    <span className="subject">
      <span className="subject__name">{path === null ? name : <Link to={path}>{name}</Link>}</span>
      {project != null && (
        <span className="subject__project">
          {project.formalProjectId !== null && (
            <span className="subject__formal-id">{project.formalProjectId}</span>
          )}
          {linkProject ? (
            <Link to={`/projects/${project.id}`} lang={projectTitleLanguage(project, language)}>
              {projectTitle(project, language)}
            </Link>
          ) : (
            <span lang={projectTitleLanguage(project, language)}>
              {projectTitle(project, language)}
            </span>
          )}
        </span>
      )}
      <span className="subject__meta">
        {t('approvals.subject.revision', { revision: subject.revisionNo })}
      </span>
    </span>
  );
}
