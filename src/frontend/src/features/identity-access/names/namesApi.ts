import { apiRequest } from '@/shared/api/httpClient.ts';
import { type Language } from '@/shared/i18n/i18n.ts';

import { type BilingualLabel } from '../api/types.ts';

// Names only, for every signed-in person (the 24 Oct 2026 review, H1): the people a screen names by id, and the departments and
// entities screens name and forms offer. The API tells an external user its own entity's names alone.

export interface PersonName {
  id: string;
  displayName: string;
  displayNameEn?: string | null;
}

/**
 * A person's name as a screen in `language` shows it (4 Dec 2026): in English their English full name when they have one, else
 * the display name.
 */
export function personNameIn(
  person: { displayName: string; displayNameEn?: string | null | undefined },
  language: Language,
): string {
  return language === 'en' && person.displayNameEn ? person.displayNameEn : person.displayName;
}

export interface OrganizationUnit {
  id: string;
  code: string;
  name: BilingualLabel;
  isActive: boolean;
}

export interface OrganizationUnits {
  departments: OrganizationUnit[];
  externalEntities: OrganizationUnit[];
  /** Every role's name, for AHDA's people: an approver is told which role a task waits on without ROLE_VIEW. */
  roles?: { id: string; code: string; name: { ar: string; en: string } }[];
}

/** The API's limit on ids per call. */
export const MAX_NAMES_PER_CALL = 100;

export const namesApi = {
  people: async (userIds: readonly string[], signal?: AbortSignal) =>
    (
      await apiRequest<{ users: PersonName[] }>('/display-names', {
        query: { userId: userIds },
        signal,
      })
    ).data.users,
  units: async (signal?: AbortSignal) =>
    (await apiRequest<OrganizationUnits>('/organization-units', { signal })).data,
};
