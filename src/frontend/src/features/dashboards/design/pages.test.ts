import { describe, expect, test } from 'vitest';

import { type Visual } from './designApi.ts';
import { normalized } from './fields.ts';
import {
  MAX_PAGE_NAME,
  onPage,
  pageFromParam,
  pageName,
  pageOf,
  pagesOf,
  withoutPage,
  withPage,
} from './pages.ts';

// A design's pages (1 Dec 2026, docs/architecture/dashboard-designer-pages.md).

const visual = (key: string, page?: number) => ({ key, ...(page === undefined ? {} : { page }) });

describe('pages', () => {
  test('a design that names no pages is one unnamed page, and a visual naming none is on page 1', () => {
    expect(pagesOf({})).toEqual([{ name: null }]);
    expect(pagesOf({ pages: [] })).toEqual([{ name: null }]);
    expect(pagesOf({ pages: [{ name: 'Overview' }, { name: null }] })).toEqual([
      { name: 'Overview' },
      { name: null },
    ]);
    expect(pageOf({})).toBe(1);
    expect(pageOf({ page: 3 })).toBe(3);
  });

  test('a typed name is trimmed and cut to its longest; nothing left is unnamed', () => {
    expect(pageName('  Finance ')).toBe('Finance');
    expect(pageName('   ')).toBeNull();
    expect(pageName('x'.repeat(50))).toHaveLength(MAX_PAGE_NAME);
  });

  test('a link’s page is used when the design has it, else the first', () => {
    expect(pageFromParam('2', 3)).toBe(2);
    expect(pageFromParam(null, 3)).toBe(1);
    expect(pageFromParam('4', 3)).toBe(1);
    expect(pageFromParam('1.5', 3)).toBe(1);
    expect(pageFromParam('abc', 3)).toBe(1);
  });

  test('changing a page keeps the other pages’ visuals, page by page in reading order', () => {
    const design = [visual('a', 1), visual('b', 2), visual('c', 1)];
    expect(onPage(design, 1).map((one) => one.key)).toEqual(['a', 'c']);
    const changed = withPage(design, 1, [visual('c'), visual('d')]);
    expect(changed).toEqual([visual('c', 1), visual('d', 1), visual('b', 2)]);
  });

  test('deleting a page takes its visuals, and the pages after it move up one', () => {
    const design = [visual('a', 1), visual('b', 2), visual('c', 3)];
    expect(withoutPage(design, 2)).toEqual([visual('a', 1), visual('c', 2)]);
  });

  test('a container’s child is sent with no page of its own', () => {
    const child: Visual = {
      title: { ar: 'ب', en: 'B' },
      visualType: 'CARD',
      measures: ['PROJECTS'],
      groupBy: 'NONE',
      page: 2,
      layoutColumn: 0,
      layoutRow: 0,
      layoutWidth: 2,
      layoutHeight: 2,
    };
    const container: Visual = {
      title: { ar: 'أ', en: 'A' },
      visualType: 'CONTAINER',
      measures: [],
      groupBy: 'NONE',
      page: 2,
      layoutColumn: 0,
      layoutRow: 0,
      layoutWidth: 6,
      layoutHeight: 4,
      children: [child],
    };
    const sent = normalized(container);
    expect(sent.page).toBe(2);
    expect(sent.children?.[0]).not.toHaveProperty('page');
  });
});
