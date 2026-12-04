import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';

import { I18nProvider } from '@/shared/i18n/I18nProvider.tsx';
import { translate } from '@/shared/i18n/i18n.ts';

import { PersonRequestDialog } from './PersonRequestDialog.tsx';

const en = (key: string) => translate('en', key);

function open(onSend = vi.fn(() => Promise.resolve())) {
  const onClose = vi.fn();
  render(
    <I18nProvider initialLanguage="en">
      <PersonRequestDialog
        dimension="PROJECT_MANAGER"
        sourceText="أ. ريم الدوسري"
        onSend={onSend}
        onClose={onClose}
      />
    </I18nProvider>,
  );
  return { onSend, onClose };
}

describe('Asking an administrator for a person (4 Dec 2026)', () => {
  test('the English name, email and mobile are required and checked before anything is sent', async () => {
    const { onSend } = open();
    const user = userEvent.setup();
    expect(screen.getByText('أ. ريم الدوسري')).toBeTruthy();

    await user.type(screen.getByRole('textbox', { name: /Full name in English/ }), 'ريم');
    await user.type(screen.getByRole('textbox', { name: /Email/ }), 'not-an-email');
    await user.type(screen.getByRole('textbox', { name: /Mobile number/ }), '0500');
    await user.click(screen.getByRole('button', { name: en('projects.import.person.send') }));

    expect(screen.getByText(en('common.fieldErrors.notEnglish'))).toBeTruthy();
    expect(screen.getAllByText(en('common.fieldErrors.malformed'))).toHaveLength(2);
    expect(onSend).not.toHaveBeenCalled();
  });

  test('valid details are sent and the dialog closes', async () => {
    const { onSend, onClose } = open();
    const user = userEvent.setup();
    await user.type(screen.getByRole('textbox', { name: /Full name in English/ }), 'Reem Aldosari');
    await user.type(screen.getByRole('textbox', { name: /Email/ }), 'reem@ahda.test');
    await user.type(screen.getByRole('textbox', { name: /Mobile number/ }), '+966500000777');
    await user.click(screen.getByRole('button', { name: en('projects.import.person.send') }));

    expect(onSend).toHaveBeenCalledWith({
      nameEn: 'Reem Aldosari',
      email: 'reem@ahda.test',
      mobileNumber: '+966500000777',
    });
    expect(onClose).toHaveBeenCalled();
  });
});
