import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';

import { translate } from '@/shared/i18n/i18n.ts';
import { sessionFor, withIdentityAccessData } from '@/test/identityAccessFixtures.ts';
import { mockApi, page, problem } from '@/test/mockApi.ts';
import { renderApp } from '@/test/renderApp.tsx';

const en = (key: string) => translate('en', key);

/** Opens the language list and picks Arabic. */
async function switchToArabic(user: ReturnType<typeof userEvent.setup>) {
  const [languageButton] = screen.getAllByRole('button', { name: en('common.language') });
  if (languageButton === undefined) throw new Error('No language switch.');
  await user.click(languageButton);
  const [arabic] = screen.getAllByRole('button', { name: /العربية/ });
  if (arabic === undefined) throw new Error('No Arabic choice.');
  await user.click(arabic);
}
const ar = (key: string) => translate('ar', key);

const CATALOGUE = {
  id: 'c-portfolio',
  code: 'STRATEGIC_PORTFOLIO',
  name: { ar: 'المحافظ الاستراتيجية', en: 'Strategic portfolio' },
  allowsHierarchy: false,
  isSystem: true,
  parentCatalogueId: null,
};
const DRAFT = {
  id: 'item-draft',
  catalogueId: CATALOGUE.id,
  code: 'FIN-OPS123',
  label: { ar: 'أ. ريم الدوسري', en: 'ream aldosri' },
  parentItemId: null,
  sortOrder: 0,
  lifecycleState: 'DRAFT',
  isSystem: false,
};

function open(
  validateReply = problem(422, 'MASTER_DATA_CONFIG_SEPARATION_OF_DUTIES'),
  removeReply = problem(422, 'MASTER_DATA_CONFIG_SYSTEM_ROW'),
) {
  withIdentityAccessData(mockApi())
    .on('GET', /^\/master-data-catalogues$/, { body: [CATALOGUE] })
    .on('GET', /^\/master-data-items$/, { body: page([DRAFT]) })
    .on('GET', /^\/master-data-items\/item-draft$/, { body: DRAFT, headers: { ETag: '"1"' } })
    .on('POST', /^\/master-data-items\/item-draft\/validate$/, validateReply)
    .on('POST', /^\/master-data-items\/item-draft\/remove$/, removeReply)
    .on('GET', /value-requests/, { body: page([]) });
  renderApp({ path: '/admin/master-data', session: sessionFor(['R01']) });
}

describe('Master data refusals (4 Dec 2026)', () => {
  test('validating a value you added says another administrator must do it, in the language now showing', async () => {
    open();
    const user = userEvent.setup();
    const row = (await screen.findByText('FIN-OPS123')).closest('tr');
    if (row === null) throw new Error('No row.');
    await user.click(
      within(row).getByRole('button', { name: en('identityAccess.masterData.validate') }),
    );

    expect(
      await screen.findByText(en('identityAccess.masterData.problems.separationOfDuties')),
    ).toBeTruthy();
    expect(screen.queryByText(/test-correlation-id/)).toBeNull();

    // Switching the language re-words the message instead of keeping the words it was shown in.
    await switchToArabic(user);
    expect(
      await screen.findByText(ar('identityAccess.masterData.problems.separationOfDuties')),
    ).toBeTruthy();
    expect(
      screen.queryByText(en('identityAccess.masterData.problems.separationOfDuties')),
    ).toBeNull();
  });

  test('a code it does not name still falls back to the reference', async () => {
    open(problem(500, 'SOMETHING_ELSE'));
    const user = userEvent.setup();
    const row = (await screen.findByText('FIN-OPS123')).closest('tr');
    if (row === null) throw new Error('No row.');
    await user.click(
      within(row).getByRole('button', { name: en('identityAccess.masterData.validate') }),
    );
    expect(await screen.findByText(/test-correlation-id/)).toBeTruthy();
  });

  test('Delete is the filled red action', async () => {
    open();
    const row = (await screen.findByText('FIN-OPS123')).closest('tr');
    if (row === null) throw new Error('No row.');
    const remove = within(row).getByRole('button', {
      name: en('identityAccess.masterData.delete'),
    });
    expect(remove.className).toContain('button--destructive');
  });

  test('a refused delete is named in the dialog, and follows the language switch', async () => {
    open();
    const user = userEvent.setup();
    const row = (await screen.findByText('FIN-OPS123')).closest('tr');
    if (row === null) throw new Error('No row.');
    await user.click(
      within(row).getByRole('button', { name: en('identityAccess.masterData.delete') }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: en('identityAccess.masterData.delete') }),
    );
    expect(
      await within(dialog).findByText(en('identityAccess.masterData.problems.systemRow')),
    ).toBeTruthy();

    await switchToArabic(user);
    expect(
      await screen.findByText(ar('identityAccess.masterData.problems.systemRow')),
    ).toBeTruthy();
  });
});
