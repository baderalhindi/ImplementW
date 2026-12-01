import { type TranslationKey, type TranslationParams } from '@/shared/i18n/i18n.ts';

import { type DesignPage, type Visual } from './designApi.ts';

// A design's pages (1 Dec 2026, docs/architecture/dashboard-designer-pages.md): "add pages like Power BI and name them, a category on each". Each
// top-level visual is on one page, numbered from 1; a container's children are on their container's page and carry none of their own.

/** The most pages a design holds. */
export const MAX_PAGES = 10;

/** The longest a page's name is. */
export const MAX_PAGE_NAME = 40;

type Translate = (key: TranslationKey, params?: TranslationParams) => string;

/** A design saved before pages, and the standard one: one unnamed page. */
const ONE_PAGE: readonly DesignPage[] = [{ name: null }];

/** The pages of a read design: one unnamed page when it names none (a design saved before pages, or an API that predates them). */
export function pagesOf(design: {
  pages?: readonly DesignPage[] | null | undefined;
}): DesignPage[] {
  return [
    ...(design.pages === undefined || design.pages === null || design.pages.length === 0
      ? ONE_PAGE
      : design.pages),
  ];
}

/** The page a top-level visual is on: 1 when it names none. */
export function pageOf(visual: Pick<Visual, 'page'>): number {
  return visual.page ?? 1;
}

/** A page's name as it reads: its own, or "Page n". */
export function pageLabel(page: DesignPage, number: number, t: Translate): string {
  return page.name ?? t('dashboards.designer.pages.unnamed', { number });
}

/** A typed name as a page keeps it: trimmed and at most `MAX_PAGE_NAME` characters; null when nothing is left. */
export function pageName(typed: string): string | null {
  const name = typed.trim().slice(0, MAX_PAGE_NAME);
  return name === '' ? null : name;
}

/** The page asked for in a link (`page=n`) when the design has it; the first page otherwise. */
export function pageFromParam(param: string | null, count: number): number {
  const number = Number(param);
  return Number.isInteger(number) && number >= 1 && number <= count ? number : 1;
}

/** The top-level visuals on page `number`, in their order. */
export function onPage<T extends Pick<Visual, 'page'>>(visuals: readonly T[], number: number): T[] {
  return visuals.filter((visual) => pageOf(visual) === number);
}

/**
 * The design with page `number`'s visuals replaced by `next` (each then on that page), the other pages' visuals kept: the reading order runs
 * page by page, and within a page as the designer placed it.
 */
export function withPage<T extends Pick<Visual, 'page'>>(
  visuals: readonly T[],
  number: number,
  next: readonly T[],
): T[] {
  const others = visuals.filter((visual) => pageOf(visual) !== number);
  return [...others, ...next.map((visual) => ({ ...visual, page: number }))].sort(
    (a, b) => pageOf(a) - pageOf(b),
  );
}

/** The design without page `number`: its visuals go with it, and the pages after it move up one. */
export function withoutPage<T extends Pick<Visual, 'page'>>(
  visuals: readonly T[],
  number: number,
): T[] {
  return visuals
    .filter((visual) => pageOf(visual) !== number)
    .map((visual) => (pageOf(visual) > number ? { ...visual, page: pageOf(visual) - 1 } : visual));
}
