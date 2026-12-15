import { describe, expect, it } from 'vitest';

import { headingLabel, labelCells } from './tableCardLabels.ts';

type Child = Node | string;

function element(
  tag: string,
  attributes: Record<string, string>,
  ...children: Child[]
): HTMLElement {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    node.setAttribute(name, value);
  }
  node.append(...children);
  return node;
}

function labels(row: HTMLTableRowElement | undefined): (string | null)[] {
  return [...(row?.cells ?? [])].map((cell) => cell.getAttribute('data-label'));
}

describe('tableCardLabels', () => {
  it('names a cell by its heading, without hidden marks, and leaves a control heading and a spanning cell unnamed', () => {
    const selectAll = element(
      'th',
      {},
      element('input', { type: 'checkbox', 'aria-label': 'Select all' }),
    );
    const table = element(
      'table',
      {},
      element(
        'thead',
        {},
        element(
          'tr',
          {},
          selectAll,
          element(
            'th',
            {},
            element('button', {}, 'Title ', element('span', { 'aria-hidden': 'true' }, '▲')),
          ),
          element('th', { colspan: '2' }, 'Dates'),
        ),
      ),
      element(
        'tbody',
        {},
        element(
          'tr',
          {},
          element('td', {}, element('input', { type: 'checkbox' })),
          element('td', {}, 'A'),
          element('td', {}, '1 Jan'),
          element('td', {}, '2 Jan'),
        ),
        element('tr', {}, element('td', { colspan: '4' }, 'No more rows')),
      ),
    ) as HTMLTableElement;

    labelCells(table);

    const rows = table.tBodies[0]?.rows;
    expect(labels(rows?.[0])).toEqual([null, 'Title', 'Dates', 'Dates']);
    expect(labels(rows?.[1])).toEqual([null]);
    expect(headingLabel(selectAll)).toBe('');
  });
});
