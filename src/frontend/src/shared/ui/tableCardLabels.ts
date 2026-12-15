import { useLayoutEffect, type RefObject } from 'react';

/**
 * A column heading's words as a cell's label: its text without what is hidden from view (a sort arrow), and none for a heading that holds a control
 * (the select-all checkbox) or no words.
 */
export function headingLabel(heading: Element): string {
  if (heading.querySelector('input, select') !== null) {
    return '';
  }
  const copy = heading.cloneNode(true) as Element;
  copy.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => {
    hidden.remove();
  });
  return copy.textContent.replace(/\s+/g, ' ').trim();
}

/**
 * Each body cell's `data-label`: the heading of its column, counted over the header row's column spans. On a phone the table is drawn as one card per
 * row and each cell shows its label before its value (styles.css, .table--cards).
 */
export function labelCells(table: HTMLTableElement): void {
  const headings: string[] = [];
  const headerRow = table.tHead?.rows[0];
  for (const heading of headerRow === undefined ? [] : [...headerRow.cells]) {
    const label = headingLabel(heading);
    for (let span = 0; span < heading.colSpan; span++) {
      headings.push(label);
    }
  }
  for (const body of [...table.tBodies]) {
    for (const row of [...body.rows]) {
      let column = 0;
      for (const cell of [...row.cells]) {
        const label = cell.colSpan === 1 ? (headings[column] ?? '') : '';
        if (label === '') {
          cell.removeAttribute('data-label');
        } else if (cell.getAttribute('data-label') !== label) {
          cell.setAttribute('data-label', label);
        }
        column += cell.colSpan;
      }
    }
  }
}

/** Keeps the table's cell labels in step with its rows and headings as they change (a page, a sort, a filter, the language). */
export function useCellLabels(table: RefObject<HTMLTableElement | null>): void {
  useLayoutEffect(() => {
    const element = table.current;
    if (element === null) {
      return undefined;
    }
    labelCells(element);
    const observer = new MutationObserver(() => {
      labelCells(element);
    });
    observer.observe(element, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
    };
  }, [table]);
}
