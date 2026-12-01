import { type KeyboardEvent, type ReactElement, useRef, useState } from 'react';

import { useI18n } from '@/shared/i18n/i18n.ts';

import { type DesignPage } from './designApi.ts';
import { MAX_PAGE_NAME, MAX_PAGES, pageLabel, pageName } from './pages.ts';

/** What the designer may do to the pages; absent on the dashboard, which only switches between them. */
export interface PageEditing {
  onAdd: () => void;
  onRename: (number: number, name: string | null) => void;
  /** Asks to delete page `number` (the designer confirms first). */
  onDelete: (number: number) => void;
}

/**
 * A design's pages as tabs at the top (1 Dec 2026, docs/architecture/dashboard-designer-pages.md): one tab per page, in order, the current one
 * selected; the arrow keys, Home and End move between them (the arrows follow the reading direction). In the designer, "+ Add page" after them,
 * and the current page renamed (a double-click on its tab, F2, or Rename) or deleted (when there is more than one).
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
  const [renaming, setRenaming] = useState<number | null>(null);
  const [typed, setTyped] = useState('');
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  const startRename = (number: number) => {
    if (editing === undefined) {
      return;
    }
    onSelect(number);
    setTyped(pages[number - 1]?.name ?? '');
    setRenaming(number);
  };
  const finishRename = (keep: boolean) => {
    if (renaming !== null && keep) {
      editing?.onRename(renaming, pageName(typed));
    }
    const number = renaming;
    setRenaming(null);
    if (number !== null) {
      // Back to the tab once its name is set (after React draws it again).
      window.requestAnimationFrame(() => tabs.current[number - 1]?.focus());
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
          const label = pageLabel(page, number, t);
          const selected = number === current;
          return renaming === number ? (
            <input
              key={number}
              className="page-tabs__name"
              aria-label={t('dashboards.designer.pages.nameLabel')}
              value={typed}
              maxLength={MAX_PAGE_NAME}
              placeholder={pageLabel({ name: null }, number, t)}
              // The box replaces the tab the person chose to rename: it takes the focus at once.
              autoFocus
              onChange={(event) => {
                setTyped(event.target.value);
              }}
              onBlur={() => {
                finishRename(true);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  finishRename(true);
                } else if (event.key === 'Escape') {
                  event.preventDefault();
                  finishRename(false);
                }
              }}
            />
          ) : (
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
              className="button button--quiet page-tabs__action"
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
            onClick={editing.onAdd}
          >
            <span aria-hidden="true">+ </span>
            {t('dashboards.designer.pages.add')}
          </button>
        </div>
      )}
    </div>
  );
}
