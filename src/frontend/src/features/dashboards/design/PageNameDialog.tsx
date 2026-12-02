import { type ReactElement, type SyntheticEvent, useId, useState } from 'react';

import { useI18n } from '@/shared/i18n/i18n.ts';
import { Dialog } from '@/shared/ui/Dialog.tsx';

import { type DesignPage } from './designApi.ts';
import { MAX_PAGE_NAME, pageName } from './pages.ts';

/**
 * Names a page in Arabic and English (2 Dec 2026: "a box pops up to create the name in Arabic and English"), opened by "+ Add page", "Rename
 * page" or a double-click on a page's tab. A page is named in both languages or in neither, so it reads in either; both left empty, it is
 * "Page n". Saved with the design, as every other change.
 */
export function PageNameDialog({
  open,
  adding,
  number,
  name,
  onSubmit,
  onClose,
}: {
  open: boolean;
  /** A new page is being added (its title and button say so), rather than an existing one renamed. */
  adding: boolean;
  /** The page's number, which an unnamed page reads by. */
  number: number;
  /** The page's names as they are; null for an unnamed page. */
  name: DesignPage['name'];
  onSubmit: (name: DesignPage['name']) => void;
  onClose: () => void;
}): ReactElement {
  const { t } = useI18n();
  return (
    <Dialog
      open={open}
      title={t(
        adding ? 'dashboards.designer.pages.addTitle' : 'dashboards.designer.pages.renameTitle',
      )}
      onClose={onClose}
    >
      <PageNameForm
        adding={adding}
        number={number}
        name={name}
        onSubmit={onSubmit}
        onClose={onClose}
      />
    </Dialog>
  );
}

/** The dialog's form: mounted only while the dialog is open, so each opening starts from the page's names. */
function PageNameForm({
  adding,
  number,
  name,
  onSubmit,
  onClose,
}: {
  adding: boolean;
  number: number;
  name: DesignPage['name'];
  onSubmit: (name: DesignPage['name']) => void;
  onClose: () => void;
}): ReactElement {
  const { t } = useI18n();
  const id = useId();
  const [ar, setAr] = useState(name?.ar ?? '');
  const [en, setEn] = useState(name?.en ?? '');
  const [problem, setProblem] = useState(false);
  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const named = pageName(ar, en);
    if (named === 'missing') {
      setProblem(true);
      return;
    }
    onSubmit(named);
  };
  const missingAr = problem && ar.trim() === '';
  const missingEn = problem && en.trim() === '';
  return (
    <form className="form" noValidate onSubmit={submit}>
      <p className="form__note" id={`${id}-hint`}>
        {t('dashboards.designer.pages.nameHint', { number })}
      </p>
      <div className="field">
        <label className="field__label" htmlFor={`${id}-ar`}>
          {t('dashboards.designer.pages.nameAr')}
        </label>
        <input
          id={`${id}-ar`}
          className="field__input"
          dir="rtl"
          lang="ar"
          value={ar}
          maxLength={MAX_PAGE_NAME}
          aria-describedby={missingAr ? `${id}-problem` : `${id}-hint`}
          aria-invalid={missingAr || undefined}
          // The Arabic name is the first asked for: it takes the focus as the dialog opens.
          autoFocus
          onChange={(event) => {
            setAr(event.target.value);
          }}
        />
      </div>
      <div className="field">
        <label className="field__label" htmlFor={`${id}-en`}>
          {t('dashboards.designer.pages.nameEn')}
        </label>
        <input
          id={`${id}-en`}
          className="field__input"
          dir="ltr"
          lang="en"
          value={en}
          maxLength={MAX_PAGE_NAME}
          aria-describedby={missingEn ? `${id}-problem` : `${id}-hint`}
          aria-invalid={missingEn || undefined}
          onChange={(event) => {
            setEn(event.target.value);
          }}
        />
      </div>
      {problem && (
        <p className="field__error" id={`${id}-problem`} role="alert">
          {t('dashboards.designer.pages.nameBoth')}
        </p>
      )}
      <div className="form__actions">
        <button type="button" className="button button--quiet" onClick={onClose}>
          {t('common.actions.cancel')}
        </button>
        <button type="submit" className="button button--primary">
          {t(adding ? 'dashboards.designer.pages.add' : 'dashboards.designer.pages.saveName')}
        </button>
      </div>
    </form>
  );
}
