import { ApiError } from '@/shared/api/httpClient.ts';
import { type TranslationKey } from '@/shared/i18n/i18n.ts';

import { problemMessage, type Translate } from '../problems.ts';

// The refusals of the master-data item endpoints (MasterDataConfigErrorCodes) in the administrator's words; any other code falls back to the
// platform's (4 Dec 2026: a creator's own Validate showed "Something went wrong").
const MASTER_DATA_MESSAGES: Record<string, TranslationKey> = {
  MASTER_DATA_CONFIG_SEPARATION_OF_DUTIES: 'identityAccess.masterData.problems.separationOfDuties',
  MASTER_DATA_CONFIG_DUPLICATE_KEY: 'identityAccess.masterData.problems.duplicateKey',
  MASTER_DATA_CONFIG_REFERENCE_INVALID: 'identityAccess.masterData.problems.referenceInvalid',
  MASTER_DATA_CONFIG_PUBLISHED_IMMUTABLE: 'identityAccess.masterData.problems.publishedImmutable',
  MASTER_DATA_CONFIG_SYSTEM_ROW: 'identityAccess.masterData.problems.systemRow',
};

export function masterDataProblemMessage(error: unknown, t: Translate): string {
  const key = error instanceof ApiError ? MASTER_DATA_MESSAGES[error.code] : undefined;
  return key === undefined ? problemMessage(error, t) : t(key);
}
