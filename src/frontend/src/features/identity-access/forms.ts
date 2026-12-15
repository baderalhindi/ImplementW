import { type RefObject, useCallback, useEffect, useMemo, useState } from 'react';

import { useI18n } from '@/shared/i18n/i18n.ts';

import {
  type FieldErrors,
  fieldErrorsOf,
  fieldMessage,
  type ProblemDescriber,
  problemMessage,
} from './problems.ts';

// Client-side checks mirror the API's shape validation (RequestValidation.cs), so most mistakes are caught before a
// round trip; the API stays the authority and its field errors are shown the same way.

export const E164_PATTERN = /^\+[1-9][0-9]{1,14}$/;
export const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]*$/;
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const NAME_LENGTH = 200;
export const CODE_LENGTH = 50;

/** A created role's code (RoleCreateRequest): a letter first, as the API checks it. */
export const ROLE_CODE_PATTERN = /^[A-Z][A-Z0-9_-]{1,39}$/;
export const ROLE_CODE_LENGTH = 40;

const PASSWORD_MINIMUM_LENGTH = 12;

/** The API's rule for a local account's password (LocalPassword.MeetsRules); it stays the authority. */
export function checkPassword(password: string, username: string): string | null {
  if (password === '') {
    return 'REQUIRED';
  }
  const meetsRules =
    password.length >= PASSWORD_MINIMUM_LENGTH &&
    /\p{L}/u.test(password) &&
    /\p{Nd}/u.test(password) &&
    password.toLowerCase() !== username.trim().toLowerCase();
  return meetsRules ? null : 'PASSWORD_TOO_WEAK';
}

/** A National ID (starts with 1) or Iqama number (starts with 2): ten digits, the last a Luhn check digit, as the API checks it. */
export function checkNationalId(value: string): string | null {
  const id = value.trim();
  if (id === '') {
    return 'REQUIRED';
  }
  if (!/^[12][0-9]{9}$/.test(id)) {
    return 'MALFORMED';
  }
  let sum = 0;
  for (let index = 0; index < id.length; index += 1) {
    const digit = Number(id.charAt(index)) * (index % 2 === 0 ? 2 : 1);
    sum += digit > 9 ? digit - 9 : digit;
  }
  return sum % 10 === 0 ? null : 'MALFORMED';
}

export type Validator = (value: string) => string | null;

const ARABIC_LETTER =
  /[\u0621-\u064A\u066E-\u06D3\u06D5\u06EE\u06EF\u06FA-\u06FC\u0750-\u077F\u08A0-\u08C9\uFB50-\uFDFB\uFE70-\uFEFC]/u;
const LATIN_LETTER = /[A-Za-z]/;

/**
 * The 13 Nov 2026 review, as the API checks it (TextShape.IsInScript): Arabic text has an Arabic letter and may still name a product
 * in Latin letters; English text has an English letter and no Arabic one. The code of the failure, or null.
 */
export function checkScript(value: string, script: 'ar' | 'en'): string | null {
  if (script === 'ar') {
    return ARABIC_LETTER.test(value) ? null : 'NOT_ARABIC';
  }
  return LATIN_LETTER.test(value) && !ARABIC_LETTER.test(value) ? null : 'NOT_ENGLISH';
}

/** The API code of the first failed check, or null: REQUIRED, MAX_LENGTH, MALFORMED, NOT_ARABIC or NOT_ENGLISH. */
export function checkText(
  value: string,
  {
    required = false,
    maxLength = NAME_LENGTH,
    pattern,
    script,
  }: { required?: boolean; maxLength?: number; pattern?: RegExp; script?: 'ar' | 'en' },
): string | null {
  const trimmed = value.trim();
  if (trimmed === '') {
    return required ? 'REQUIRED' : null;
  }
  if (value.length > maxLength) {
    return 'MAX_LENGTH';
  }
  if (pattern !== undefined && !pattern.test(value)) {
    return 'MALFORMED';
  }
  return script === undefined ? null : checkScript(trimmed, script);
}

/** An optional text input as the API expects it: absent (null) when blank, never an empty string. */
export function optionalText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

export type SaveResult<T> = { ok: true; value: T } | { ok: false; error: unknown };

export interface SaveAction {
  saving: boolean;
  formError: string | null;
  fieldErrors: FieldErrors;
  /** Shows client-side errors (field path → API code) without calling the API; false when there are any. */
  validate: (codes: Partial<Record<string, string | null>>) => boolean;
  run: <T>(action: () => Promise<T>) => Promise<SaveResult<T>>;
}

/** What went wrong, kept untranslated so its words follow the language the person switches to. */
type Failure =
  { kind: 'refused'; error: unknown } | { kind: 'invalid'; codes: Partial<Record<string, string>> };

/** `describe` names a feature's own refusal codes; it defaults to the platform and FG-03 codes. */
export function useSaveAction(describe: ProblemDescriber = problemMessage): SaveAction {
  const { t } = useI18n();
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);

  const validate = useCallback((codes: Partial<Record<string, string | null>>) => {
    const invalid: Partial<Record<string, string>> = {};
    for (const [field, code] of Object.entries(codes)) {
      if (code !== null && code !== undefined) {
        invalid[field] = code;
      }
    }
    const valid = Object.keys(invalid).length === 0;
    setFailure(valid ? null : { kind: 'invalid', codes: invalid });
    return valid;
  }, []);

  const run = useCallback(async <T>(action: () => Promise<T>): Promise<SaveResult<T>> => {
    setSaving(true);
    setFailure(null);
    try {
      return { ok: true, value: await action() };
    } catch (error) {
      setFailure({ kind: 'refused', error });
      return { ok: false, error };
    } finally {
      setSaving(false);
    }
  }, []);

  // Field errors depend on the failure and the language only, so useFocusFirstError moves the focus once per failure.
  const fieldErrors = useMemo((): FieldErrors => {
    if (failure === null) {
      return {};
    }
    if (failure.kind === 'refused') {
      return fieldErrorsOf(failure.error, t);
    }
    const errors: FieldErrors = {};
    for (const [field, code] of Object.entries(failure.codes)) {
      if (code !== undefined) {
        errors[field] = fieldMessage(code, t);
      }
    }
    return errors;
  }, [failure, t]);

  let formError: string | null = null;
  if (failure?.kind === 'refused') {
    formError = describe(failure.error, t);
  } else if (failure?.kind === 'invalid') {
    formError = t('common.form.fixErrors', { count: Object.keys(fieldErrors).length });
  }

  return { saving, formError, fieldErrors, validate, run };
}

/** Moves focus to the first invalid input after a failed submit, so a keyboard or screen-reader user lands on it. */
export function useFocusFirstError(
  formRef: RefObject<HTMLElement | null>,
  fieldErrors: FieldErrors,
): void {
  useEffect(() => {
    if (Object.keys(fieldErrors).length === 0) {
      return;
    }
    const invalid = formRef.current?.querySelector<HTMLElement>(
      '[aria-invalid="true"] input, input[aria-invalid="true"], select[aria-invalid="true"], textarea[aria-invalid="true"]',
    );
    invalid?.focus();
  }, [formRef, fieldErrors]);
}
