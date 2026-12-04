import { type ReactElement, type SyntheticEvent, useRef, useState } from 'react';

import {
  checkText,
  E164_PATTERN,
  EMAIL_PATTERN,
  useFocusFirstError,
  useSaveAction,
} from '@/features/identity-access/forms.ts';
import { useI18n } from '@/shared/i18n/i18n.ts';
import { Dialog } from '@/shared/ui/Dialog.tsx';
import { TextField } from '@/shared/ui/FormFields.tsx';
import { FormAlert } from '@/shared/ui/States.tsx';

import { type ImportDimension, type ImportRequestedPerson } from '../api/importTypes.ts';
import { projectProblemMessage } from '../problems.ts';

interface PersonRequestDialogProps {
  dimension: ImportDimension;
  /** The name as the workbook writes it: the account's full name, so the import finds it. */
  sourceText: string;
  onSend: (person: ImportRequestedPerson) => Promise<unknown>;
  onClose: () => void;
}

/**
 * Asking an administrator for a person the workbook names and the platform lacks (4 Dec 2026): their English name, email and mobile number go
 * with the request, so the administrator creates the account from them and adds the National ID. A Project Manager is also granted R04 over the
 * departments of the rows naming them.
 */
export function PersonRequestDialog({
  dimension,
  sourceText,
  onSend,
  onClose,
}: PersonRequestDialogProps): ReactElement {
  const { t } = useI18n();
  const formRef = useRef<HTMLFormElement>(null);
  const save = useSaveAction(projectProblemMessage);
  useFocusFirstError(formRef, save.fieldErrors);
  const [nameEn, setNameEn] = useState('');
  const [email, setEmail] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');

  const submit = async (event: SyntheticEvent) => {
    event.preventDefault();
    const valid = save.validate({
      'person.nameEn': checkText(nameEn, { required: true, script: 'en' }),
      'person.email': checkText(email, { required: true, pattern: EMAIL_PATTERN }),
      'person.mobileNumber': checkText(mobileNumber, {
        required: true,
        maxLength: 16,
        pattern: E164_PATTERN,
      }),
    });
    if (!valid) {
      return;
    }
    const result = await save.run(() =>
      onSend({ nameEn: nameEn.trim(), email: email.trim(), mobileNumber: mobileNumber.trim() }),
    );
    if (result.ok) {
      onClose();
    }
  };

  return (
    <Dialog open title={t('projects.import.person.title')} onClose={onClose}>
      <form ref={formRef} className="form" noValidate onSubmit={(event) => void submit(event)}>
        <FormAlert message={save.formError} />
        <p>
          {t(
            dimension === 'PROJECT_MANAGER'
              ? 'projects.import.person.introManager'
              : 'projects.import.person.introFollowUp',
          )}
        </p>
        <p className="form__readonly">
          <span className="field__label">{t('projects.import.person.nameAr')}</span>
          <span dir="auto">{sourceText}</span>
        </p>
        <TextField
          label={t('projects.import.person.nameEn')}
          name="person.nameEn"
          required
          dir="ltr"
          value={nameEn}
          onChange={setNameEn}
          error={save.fieldErrors['person.nameEn']}
        />
        <TextField
          label={t('projects.import.person.email')}
          name="person.email"
          type="email"
          required
          dir="ltr"
          autoComplete="off"
          value={email}
          onChange={setEmail}
          error={save.fieldErrors['person.email']}
        />
        <TextField
          label={t('projects.import.person.mobileNumber')}
          name="person.mobileNumber"
          type="tel"
          required
          dir="ltr"
          inputMode="tel"
          hint={t('projects.import.person.mobileHint')}
          value={mobileNumber}
          onChange={setMobileNumber}
          error={save.fieldErrors['person.mobileNumber']}
        />
        <p className="field__hint">{t('projects.import.person.nationalIdNote')}</p>
        <div className="form__actions">
          <button type="submit" className="button button--primary" disabled={save.saving}>
            {t('projects.import.person.send')}
          </button>
          <button type="button" className="button" onClick={onClose}>
            {t('common.actions.cancel')}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
