import { projectImportApi } from '@/features/projects/api/followUpApi.ts';
import { type ImportValueRequest } from '@/features/projects/api/importTypes.ts';

import { accessRelationshipsApi, rolesApi } from '../api/identityAccessApi.ts';

/**
 * An importer's open request for a person (4 Dec 2026), answered by creating their account: the form starts from the details the importer
 * gave, and saving grants the request's role over its departments and marks the request added.
 */
export interface AccountRequest {
  request: ImportValueRequest;
  /** The published version of the role's shipped profile (or its first), or null when the request names no role. */
  profileVersionId: string | null;
}

/** Null when the request is no longer open. A role with no published profile version is an error, so nothing half-done is saved. */
export async function loadAccountRequest(
  requestId: string,
  signal: AbortSignal,
): Promise<AccountRequest | null> {
  const open = await projectImportApi.valueRequests('OPEN', signal);
  const request = open.items.find((item) => item.id === requestId && item.person !== null);
  if (request === undefined) {
    return null;
  }
  if (request.roleCode === null) {
    return { request, profileVersionId: null };
  }
  const profiles = (await rolesApi.listProfiles(signal)).filter(
    (profile) => profile.baseRoleCode === request.roleCode,
  );
  const profile = profiles.find((p) => p.isShippedDefault) ?? profiles[0];
  const version =
    profile === undefined
      ? undefined
      : (await rolesApi.getProfile(profile.id, signal)).versions.find(
          (v) => v.lifecycleState === 'PUBLISHED',
        );
  if (version === undefined) {
    throw new Error(`No published profile version for ${request.roleCode}.`);
  }
  return { request, profileVersionId: version.id };
}

/** A username from the email's local part: lower case, letters, digits, dot, hyphen and underscore. */
export function usernameFromEmail(email: string | null): string {
  return ((email ?? '').split('@')[0] ?? '').toLowerCase().replace(/[^a-z0-9._-]/g, '');
}

/**
 * After the account exists: the role over each department not yet granted (a retry skips those done), then the request marked added. The
 * importer is notified by the API.
 */
export async function fulfilAccountRequest(
  { request, profileVersionId }: AccountRequest,
  userId: string,
  granted: Set<string>,
  note: string,
  language: string,
): Promise<void> {
  if (profileVersionId !== null) {
    for (const departmentId of request.departmentIds) {
      if (granted.has(departmentId)) {
        continue;
      }
      await accessRelationshipsApi.create({
        userId,
        permissionProfileVersionId: profileVersionId,
        departmentId,
        externalEntityId: null,
        projectId: null,
        sponsorUserId: null,
        startsAt: null,
        endsAt: null,
      });
      granted.add(departmentId);
    }
  }
  await projectImportApi.resolveValue(request.id, 'ADDED', note, language);
}
