import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';

import { translate } from '@/shared/i18n/i18n.ts';
import {
  ENTITY_ID,
  internalUser,
  sessionFor,
  withIdentityAccessData,
} from '@/test/identityAccessFixtures.ts';
import { mockApi, problem } from '@/test/mockApi.ts';
import { accessibilityViolations, describeViolations, renderApp } from '@/test/renderApp.tsx';

// ADM-004 Create User: field-level validation, the saving state, the server's refusals on their fields, and the
// ADR-013 external user with their entity.

const R01 = sessionFor(['R01']);
const en = (key: string) => translate('en', key);
const NATIONAL_ID = '1000000008';
const MOBILE = '+966501234567';

/** The two fields a new user must have: a mobile number and a National ID or Iqama number. */
async function fillContact(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByRole('textbox', { name: /Mobile number/ }), MOBILE);
  await user.type(screen.getByRole('textbox', { name: /National ID/ }), NATIONAL_ID);
}

async function openCreateUser(language: 'en' | 'ar' = 'en') {
  const api = withIdentityAccessData(mockApi());
  renderApp({ path: '/admin/users/new', language, session: R01 });
  await screen.findByRole('heading', { level: 1 });
  return api;
}

describe('ADM-004 Create User', () => {
  test('an empty submit shows each required field error on its input and focuses the first', async () => {
    const api = await openCreateUser();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: en('common.actions.save') }));

    expect(screen.getByRole('alert').textContent).toBe(
      translate('en', 'common.form.fixErrors', { count: 6 }),
    );
    const displayName = screen.getByRole('textbox', { name: /Full name/ });
    expect(displayName.getAttribute('aria-invalid')).toBe('true');
    expect(displayName.getAttribute('aria-describedby')).toContain('error');
    expect(document.activeElement).toBe(displayName);
    expect(screen.getAllByText(en('common.fieldErrors.required'))).toHaveLength(6);
    expect(api.requestsTo('POST', /^\/users$/)).toHaveLength(0);
  });

  test('a malformed email and mobile number are refused before the API is called', async () => {
    const api = await openCreateUser();
    const user = userEvent.setup();

    await user.type(screen.getByRole('textbox', { name: /Full name/ }), 'Noura Test');
    await user.type(screen.getByRole('textbox', { name: /Username/ }), 'noura.test');
    await user.type(screen.getByRole('textbox', { name: /Email/ }), 'not-an-email');
    await user.type(screen.getByRole('textbox', { name: /Mobile number/ }), '0501234567');
    await user.type(screen.getByRole('textbox', { name: /Directory identifier/ }), 'dir-noura');
    await user.click(screen.getByRole('button', { name: en('common.actions.save') }));

    expect(screen.getByRole('textbox', { name: /Email/ }).getAttribute('aria-invalid')).toBe(
      'true',
    );
    expect(
      screen.getByRole('textbox', { name: /Mobile number/ }).getAttribute('aria-invalid'),
    ).toBe('true');
    expect(screen.getAllByText(en('common.fieldErrors.malformed'))).toHaveLength(2);
    expect(api.requestsTo('POST', /^\/users$/)).toHaveLength(0);
  });

  test('an internal user is created with a sensitive-write key, while saving shows its state', async () => {
    const api = await openCreateUser();
    let release: () => void = () => undefined;
    api.on(
      'POST',
      /^\/users$/,
      () =>
        new Promise((resolve) => {
          release = () => {
            resolve({ status: 201, body: internalUser, headers: { ETag: '"1"' } });
          };
        }),
    );
    const user = userEvent.setup();

    await user.type(screen.getByRole('textbox', { name: /Full name/ }), 'Sara Internal');
    await user.type(screen.getByRole('textbox', { name: /Username/ }), 'sara.internal');
    await user.type(screen.getByRole('textbox', { name: /Email/ }), 'sara.internal@example.test');
    await fillContact(user);
    await user.type(screen.getByRole('textbox', { name: /Directory identifier/ }), 'dir-sara');
    await user.click(screen.getByRole('button', { name: en('common.actions.save') }));

    const saving = await screen.findByRole('button', { name: en('common.states.saving') });
    expect((saving as HTMLButtonElement).disabled).toBe(true);
    release();

    expect(await screen.findByText(en('identityAccess.users.detail.notice.created'))).toBeTruthy();
    const [request] = api.requestsTo('POST', /^\/users$/);
    expect(request?.body).toEqual({
      userType: 'INTERNAL',
      username: 'sara.internal',
      displayName: 'Sara Internal',
      displayNameEn: null,
      email: 'sara.internal@example.test',
      mobileNumber: MOBILE,
      preferredLanguage: 'ar',
      directorySubjectId: 'dir-sara',
      jobTitle: null,
      externalEntityId: null,
      accountSource: 'DIRECTORY',
      nationalId: NATIONAL_ID,
    });
    expect(request?.headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/);
    expect(request?.headers.get('Authorization')).toBe('Bearer test-access-token');
  });

  test("a taken username is shown on the username field, from the API's errors[]", async () => {
    const api = await openCreateUser();
    api.on(
      'POST',
      /^\/users$/,
      problem(409, 'IDENTITY_ACCESS_DUPLICATE_KEY', [{ field: 'username', code: 'DUPLICATE' }]),
    );
    const user = userEvent.setup();

    await user.type(screen.getByRole('textbox', { name: /Full name/ }), 'Sara Internal');
    await user.type(screen.getByRole('textbox', { name: /Username/ }), 'sara.internal');
    await user.type(screen.getByRole('textbox', { name: /Email/ }), 'sara.internal@example.test');
    await fillContact(user);
    await user.type(screen.getByRole('textbox', { name: /Directory identifier/ }), 'dir-sara');
    await user.click(screen.getByRole('button', { name: en('common.actions.save') }));

    expect(await screen.findByText(en('identityAccess.fieldErrors.duplicate'))).toBeTruthy();
    const username = screen.getByRole('textbox', { name: /Username/ });
    expect(username.getAttribute('aria-invalid')).toBe('true');
    await waitFor(() => {
      expect(document.activeElement).toBe(username);
    });
    expect(screen.getByRole('alert').textContent).toBe(en('identityAccess.problems.duplicateKey'));
  });

  test('ADR-013: an external user needs their entity, and has no directory attributes note', async () => {
    const api = await openCreateUser();
    api.on('POST', /^\/users$/, { status: 201, body: { ...internalUser, userType: 'EXTERNAL' } });
    const user = userEvent.setup();

    await user.click(screen.getByRole('radio', { name: en('identityAccess.userType.EXTERNAL') }));
    expect(screen.queryByText(en('identityAccess.users.form.directoryAttributesNote'))).toBeNull();
    await user.type(screen.getByRole('textbox', { name: /Full name/ }), 'Lina External');
    await user.type(screen.getByRole('textbox', { name: /Username/ }), 'lina.external');
    await user.type(screen.getByRole('textbox', { name: /Email/ }), 'lina@example.test');
    await fillContact(user);
    await user.click(screen.getByRole('button', { name: en('common.actions.save') }));

    const entity = screen.getByRole('combobox', { name: /External entity/ });
    expect(entity.getAttribute('aria-invalid')).toBe('true');

    await user.selectOptions(entity, ENTITY_ID);
    await user.type(screen.getByRole('textbox', { name: /Job title/ }), 'Site engineer');
    await user.click(screen.getByRole('button', { name: en('common.actions.save') }));

    await waitFor(() => {
      expect(api.requestsTo('POST', /^\/users$/)).toHaveLength(1);
    });
    expect(api.requestsTo('POST', /^\/users$/)[0]?.body).toMatchObject({
      userType: 'EXTERNAL',
      externalEntityId: ENTITY_ID,
      directorySubjectId: null,
      jobTitle: 'Site engineer',
    });
  });

  test('a National ID with a wrong check digit is refused, and one already held is shown on its field', async () => {
    const api = await openCreateUser();
    api.on(
      'POST',
      /^\/users$/,
      problem(409, 'IDENTITY_ACCESS_DUPLICATE_KEY', [{ field: 'nationalId', code: 'DUPLICATE' }]),
    );
    const user = userEvent.setup();

    await user.type(screen.getByRole('textbox', { name: /Full name/ }), 'Sara Internal');
    await user.type(screen.getByRole('textbox', { name: /Username/ }), 'sara.internal');
    await user.type(screen.getByRole('textbox', { name: /Email/ }), 'sara.internal@example.test');
    await user.type(screen.getByRole('textbox', { name: /Mobile number/ }), MOBILE);
    await user.type(screen.getByRole('textbox', { name: /Directory identifier/ }), 'dir-sara');
    const nationalId = screen.getByRole('textbox', { name: /National ID/ });
    await user.type(nationalId, '1000000009');
    await user.click(screen.getByRole('button', { name: en('common.actions.save') }));
    expect(nationalId.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText(en('common.fieldErrors.malformed'))).toBeTruthy();
    expect(api.requestsTo('POST', /^\/users$/)).toHaveLength(0);

    await user.clear(nationalId);
    await user.type(nationalId, NATIONAL_ID);
    await user.click(screen.getByRole('button', { name: en('common.actions.save') }));
    expect(await screen.findByText(en('identityAccess.fieldErrors.duplicate'))).toBeTruthy();
    expect(nationalId.getAttribute('aria-invalid')).toBe('true');
  });

  const localAccount = en('identityAccess.users.form.accountSourceLocal');

  async function fillLocalAccount(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('radio', { name: localAccount }));
    await user.type(screen.getByRole('textbox', { name: /Full name/ }), 'Local Person');
    await user.type(screen.getByRole('textbox', { name: /Username/ }), 'local.person');
    await user.type(screen.getByRole('textbox', { name: /Email/ }), 'local@example.test');
    await fillContact(user);
  }

  test('a local account has no directory id, and its generated password is shown once and can be copied', async () => {
    const api = await openCreateUser();
    api.on('POST', /^\/users$/, {
      status: 201,
      body: { ...internalUser, accountSource: 'LOCAL', temporaryPassword: 'shown-once' },
    });
    const writeText = vi.fn(() => Promise.resolve());
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

    await fillLocalAccount(user);
    expect(screen.queryByRole('textbox', { name: /Directory identifier/ })).toBeNull();
    const mustChange = screen.getByRole('checkbox', {
      name: en('identityAccess.users.fields.mustChangePassword'),
    });
    expect((mustChange as HTMLInputElement).checked).toBe(true);
    await user.click(screen.getByRole('button', { name: en('common.actions.save') }));

    expect(await screen.findByText('shown-once')).toBeTruthy();
    expect(api.requestsTo('POST', /^\/users$/)[0]?.body).toMatchObject({
      accountSource: 'LOCAL',
      directorySubjectId: null,
      temporaryPassword: null,
      mustChangePassword: true,
    });
    await user.click(
      screen.getByRole('button', { name: en('identityAccess.users.temporaryPassword.copy') }),
    );
    expect(writeText).toHaveBeenCalledWith('shown-once');
    expect(
      await screen.findByRole('button', {
        name: en('identityAccess.users.temporaryPassword.copied'),
      }),
    ).toBeTruthy();
    // Nothing in the browser keeps it: not the URL, not the history state, not storage.
    expect(JSON.stringify(window.history.state)).not.toContain('shown-once');
    const stored = [localStorage, sessionStorage].flatMap((storage) =>
      Array.from({ length: storage.length }, (_, index) =>
        storage.getItem(storage.key(index) ?? ''),
      ),
    );
    expect(stored.join()).not.toContain('shown-once');
    expect(
      screen.getByRole('link', { name: en('identityAccess.users.temporaryPassword.openUser') }),
    ).toBeTruthy();
  });

  test('a typed temporary password follows the rules, and the first-sign-in change can be switched off', async () => {
    const api = await openCreateUser();
    api.on('POST', /^\/users$/, {
      status: 201,
      body: { ...internalUser, accountSource: 'LOCAL', temporaryPassword: 'typed-password-12' },
    });
    const user = userEvent.setup();

    await fillLocalAccount(user);
    await user.click(
      screen.getByRole('radio', { name: en('identityAccess.users.form.passwordTyped') }),
    );
    await user.type(screen.getByRole('textbox', { name: /Temporary password/ }), 'short');
    await user.click(screen.getByRole('button', { name: en('common.actions.save') }));
    expect(screen.getByText(en('identityAccess.fieldErrors.passwordTooWeak'))).toBeTruthy();
    expect(api.requestsTo('POST', /^\/users$/)).toHaveLength(0);

    await user.clear(screen.getByRole('textbox', { name: /Temporary password/ }));
    await user.type(
      screen.getByRole('textbox', { name: /Temporary password/ }),
      'typed-password-12',
    );
    await user.click(
      screen.getByRole('checkbox', { name: en('identityAccess.users.fields.mustChangePassword') }),
    );
    await user.click(screen.getByRole('button', { name: en('common.actions.save') }));

    await waitFor(() => {
      expect(api.requestsTo('POST', /^\/users$/)).toHaveLength(1);
    });
    expect(api.requestsTo('POST', /^\/users$/)[0]?.body).toMatchObject({
      temporaryPassword: 'typed-password-12',
      mustChangePassword: false,
    });
  });

  test('a local external user still needs the entity', async () => {
    const api = await openCreateUser();
    const user = userEvent.setup();

    await user.click(screen.getByRole('radio', { name: en('identityAccess.userType.EXTERNAL') }));
    await fillLocalAccount(user);
    await user.click(screen.getByRole('button', { name: en('common.actions.save') }));

    expect(
      screen.getByRole('combobox', { name: /External entity/ }).getAttribute('aria-invalid'),
    ).toBe('true');
    expect(api.requestsTo('POST', /^\/users$/)).toHaveLength(0);
  });

  test('local accounts turned off are named', async () => {
    const api = await openCreateUser();
    api.on('POST', /^\/users$/, problem(422, 'IDENTITY_ACCESS_LOCAL_ACCOUNTS_DISABLED'));
    const user = userEvent.setup();

    await fillLocalAccount(user);
    await user.click(screen.getByRole('button', { name: en('common.actions.save') }));

    expect(
      await screen.findByText(en('identityAccess.problems.localAccountsDisabled')),
    ).toBeTruthy();
  });

  test.each(['en', 'ar'] as const)(
    'has no axe violation with errors shown (%s)',
    async (language) => {
      await openCreateUser(language);
      const user = userEvent.setup();

      await user.click(
        screen.getByRole('button', { name: translate(language, 'common.actions.save') }),
      );

      const violations = await accessibilityViolations();
      expect(violations, describeViolations(violations)).toEqual([]);
    },
  );
});
