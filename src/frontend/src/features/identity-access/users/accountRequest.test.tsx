import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';

import { translate } from '@/shared/i18n/i18n.ts';
import {
  DEPARTMENT_ID,
  internalUser,
  sessionFor,
  withIdentityAccessData,
} from '@/test/identityAccessFixtures.ts';
import { mockApi, page } from '@/test/mockApi.ts';
import { renderApp } from '@/test/renderApp.tsx';

// 4 Dec 2026: an importer asks for a person with their details; the administrator answers by creating the account, which grants R04 over the
// request's departments and marks the request added.

const en = (key: string, params?: Record<string, string | number>) => translate('en', key, params);
const R01 = sessionFor(['R01']);
const REQUEST_ID = '00000000-0000-4000-8000-0000000000b9';
const PROFILE_ID = '00000000-0000-4000-8000-0000000000c4';
const VERSION_ID = '00000000-0000-4000-8000-0000000000c5';

const request = {
  id: REQUEST_ID,
  dimension: 'PROJECT_MANAGER',
  sourceText: 'أ. ريم الدوسري',
  status: 'OPEN',
  requestedBy: internalUser.id,
  requestedAt: '2026-12-04T17:00:00Z',
  resolvedByUserId: null,
  resolvedAt: null,
  resolutionNote: null,
  person: {
    nameEn: 'Reem Aldosari',
    email: 'Reem.Aldosari@ahda.test',
    mobileNumber: '+966500000777',
  },
  departmentIds: [DEPARTMENT_ID],
  roleCode: 'R04',
};

function withRequest() {
  return withIdentityAccessData(mockApi())
    .on('GET', /^\/project-import-value-requests$/, { body: page([request]) })
    .on('GET', /^\/master-data-catalogues$/, { body: [] })
    .on('GET', /^\/permission-profiles$/, {
      body: page(
        [
          {
            id: PROFILE_ID,
            code: 'R04_STANDARD',
            name: { ar: 'مدير مشروع', en: 'Project manager' },
            baseRoleId: 'role-r04',
            baseRoleCode: 'R04',
            isShippedDefault: true,
          },
        ],
        200,
      ),
    })
    .on('GET', new RegExp(`^/permission-profiles/${PROFILE_ID}$`), {
      body: {
        id: PROFILE_ID,
        code: 'R04_STANDARD',
        name: { ar: 'مدير مشروع', en: 'Project manager' },
        baseRoleId: 'role-r04',
        baseRoleCode: 'R04',
        isShippedDefault: true,
        versions: [
          {
            id: VERSION_ID,
            permissionProfileId: PROFILE_ID,
            versionNo: 1,
            lifecycleState: 'PUBLISHED',
            publishedAt: null,
            retiredAt: null,
            grants: [],
            changeSummary: null,
          },
        ],
      },
    });
}

describe('A person an importer asks for', () => {
  test('the request shows the person and offers Create user, not Mark added', async () => {
    withRequest();
    renderApp({ path: '/admin/master-data', session: R01 });
    const row = (await screen.findByText('أ. ريم الدوسري')).closest('tr');
    if (row === null) throw new Error('No row.');
    expect(within(row).getByText('Reem Aldosari')).toBeTruthy();
    expect(within(row).getByText('+966500000777')).toBeTruthy();
    expect(
      await within(row).findByText(
        en('identityAccess.masterData.requested.grantsProjectManager', {
          departments: 'Project Management Office',
        }),
      ),
    ).toBeTruthy();
    const create = within(row).getByRole('link', {
      name: en('identityAccess.masterData.requested.createUser'),
    });
    expect(create.getAttribute('href')).toBe(`/admin/users/new?valueRequest=${REQUEST_ID}`);
    expect(
      within(row).queryByRole('button', { name: en('identityAccess.masterData.requested.added') }),
    ).toBeNull();
  });

  test('Create user starts from the request, then grants R04 over its department and marks it added', async () => {
    const api = withRequest()
      .on('POST', /^\/users$/, { status: 201, body: internalUser, headers: { ETag: '"1"' } })
      .on('POST', /^\/access-relationships$/, { status: 201, body: {} })
      .on('POST', new RegExp(`^/project-import-value-requests/${REQUEST_ID}/resolve$`), {
        body: { ...request, status: 'ADDED' },
      });
    renderApp({ path: `/admin/users/new?valueRequest=${REQUEST_ID}`, session: R01 });
    const user = userEvent.setup();

    const fullName = await screen.findByRole('textbox', { name: /Full name/ });
    expect(fullName).toHaveProperty('value', 'أ. ريم الدوسري');
    expect(screen.getByRole('textbox', { name: /Username/ })).toHaveProperty(
      'value',
      'reem.aldosari',
    );
    expect(screen.getByRole('textbox', { name: /Email/ })).toHaveProperty(
      'value',
      'Reem.Aldosari@ahda.test',
    );
    expect(screen.getByRole('textbox', { name: /Mobile number/ })).toHaveProperty(
      'value',
      '+966500000777',
    );

    await user.type(screen.getByRole('textbox', { name: /Directory identifier/ }), 'dir-reem');
    await user.type(screen.getByRole('textbox', { name: /National ID/ }), '1000000008');
    await user.click(screen.getByRole('button', { name: en('common.actions.save') }));

    await waitFor(() => {
      expect(api.requestsTo('POST', /\/resolve$/)).toHaveLength(1);
    });
    const [created] = api.requestsTo('POST', /^\/users$/);
    expect(created?.body).toMatchObject({
      displayName: 'أ. ريم الدوسري',
      email: 'Reem.Aldosari@ahda.test',
    });
    const [grant] = api.requestsTo('POST', /^\/access-relationships$/);
    expect(grant?.body).toMatchObject({
      userId: internalUser.id,
      permissionProfileVersionId: VERSION_ID,
      departmentId: DEPARTMENT_ID,
    });
    const [resolved] = api.requestsTo('POST', /\/resolve$/);
    expect(resolved?.body).toMatchObject({ status: 'ADDED' });
  });
});
