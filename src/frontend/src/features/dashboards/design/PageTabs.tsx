import { type KeyboardEvent, type ReactElement, useRef, useState } from 'react';

import { useI18n } from '@/shared/i18n/i18n.ts';

import { type DesignPage } from './designApi.ts';
import { PageNameDialog } from './PageNameDialog.tsx';
import { MAX_PAGES, pageLabel } from './pages.ts';

/** What the designer may do to the pages; absent on the dashboard, which only switches between them. */
export interface PageEditing {
  /** Adds a page after the others, with the names given in the dialog (null for an unnamed page). */
  onAdd: (name: DesignPage['name']) => void;
  onRename: (number: number, name: DesignPage['name']) => void;
  /** Asks to delete page `number` (the designer confirms first). */
  onDelete: (number: number) => void;
}

/**
 * A design's pages as tabs at the top (1 Dec 2026, docs/architecture/dashboard-designer-pages.md): one tab per page, in order, the current one
 * selected; the arrow keys, Home and End move between them (the arrows follow the reading direction). In the designer, "+ Add page" after them,
 * and the current page renamed (a double-click on its tab, F2, or Rename) or deleted (when there is more than one); adding and renaming open a
 * dialog asking the page's name in Arabic and English (2 Dec 2026).
 */
export function PageTabs({
  pages,
  current,
  onSelect,
  panelId,
  editing,
}: {
  pages: readonly DesignPage[];
  /** The page shown, from 1. */
  current: number;
  onSelect: (number: number) => void;
  /** The id of the element the tabs show a page of. */
  panelId: string;
  editing?: PageEditing | undefined;
}): ReactElement {
  const { t, language } = useI18n();
  /** The page the name dialog is for: a page's number to rename it, "new" to add one; null while it is closed. */
  const [naming, setNaming] = useState<number | 'new' | null>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  const startRename = (number: number) => {
    if (editing === undefined) {
      return;
    }
    onSelect(number);
    setNaming(number);
  };
  const closeNaming = () => {
    const renamed = naming;
    setNaming(null);
    if (typeof renamed === 'number') {
      // Back to the tab once the dialog has closed (after React draws it again).
      window.requestAnimationFrame(() => tabs.current[renamed - 1]?.focus());
    }
  };
  const focusTab = (number: number) => {
    onSelect(number);
    tabs.current[number - 1]?.focus();
  };
  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>, number: number) => {
    const forward = language === 'ar' ? 'ArrowLeft' : 'ArrowRight';
    const backward = language === 'ar' ? 'ArrowRight' : 'ArrowLeft';
    const target =
      event.key === forward
        ? (number % pages.length) + 1
        : event.key === backward
          ? ((number + pages.length - 2) % pages.length) + 1
          : event.key === 'Home'
            ? 1
            : event.key === 'End'
              ? pages.length
              : null;
    if (target !== null) {
      event.preventDefault();
      focusTab(target);
    } else if (event.key === 'F2' && editing !== undefined) {
      event.preventDefault();
      startRename(number);
    }
  };

  return (
    <div className="page-tabs">
      <div
        className="page-tabs__list"
        role="tablist"
        aria-label={t('dashboards.designer.pages.label')}
      >
        {pages.map((page, index) => {
          const number = index + 1;
          const label = pageLabel(page, number, t, language);
          const selected = number === current;
          return (
            <button
              key={number}
              ref={(element) => {
                tabs.current[index] = element;
              }}
              type="button"
              role="tab"
              id={`${panelId}-tab-${String(number)}`}
              className="page-tabs__tab"
              aria-selected={selected}
              aria-controls={panelId}
              tabIndex={selected ? 0 : -1}
              title={editing === undefined ? undefined : t('dashboards.designer.pages.renameHint')}
              onClick={() => {
                onSelect(number);
              }}
              onDoubleClick={() => {
                startRename(number);
              }}
              onKeyDown={(event) => {
                onTabKey(event, number);
              }}
            >
              {label}
            </button>
          );
        })}
      </div>
      {editing !== undefined && (
        <div className="page-tabs__actions">
          <button
            type="button"
            className="button button--quiet page-tabs__action"
            onClick={() => {
              startRename(current);
            }}
          >
            {t('dashboards.designer.pages.rename')}
          </button>
          {pages.length > 1 && (
            <button
              type="button"
              className="button button--destructive page-tabs__action"
              onClick={() => {
                editing.onDelete(current);
              }}
            >
              {t('dashboards.designer.pages.delete')}
            </button>
          )}
          <button
            type="button"
            className="button page-tabs__add"
            disabled={pages.length >= MAX_PAGES}
            title={
              pages.length >= MAX_PAGES
                ? t('dashboards.designer.pages.full', { count: MAX_PAGES })
                : undefined
            }
            onClick={() => {
              setNaming('new');
            }}
          >
            <span aria-hidden="true">+ </span>
            {t('dashboards.designer.pages.add')}
          </button>
        </div>
      )}
      {editing !== undefined && (
        <PageNameDialog
          open={naming !== null}
          adding={naming === 'new'}
          number={naming === 'new' ? pages.length + 1 : (naming ?? current)}
          name={typeof naming === 'number' ? (pages[naming - 1]?.name ?? null) : null}
          onSubmit={(name) => {
            if (naming === 'new') {
              editing.onAdd(name);
              setNaming(null);
            } else if (naming !== null) {
              editing.onRename(naming, name);
              closeNaming();
            }
          }}
          onClose={closeNaming}
        />
      )}
    </div>
  );
}
