import { describe, expect, test } from 'vitest';

import {
  changedAt,
  containerPlace,
  containerResized,
  groupShifted,
  innerGridPlace,
  moved,
  placedInContainer,
  nestedReadingOrder,
  newContainer,
  onDashboard,
  visualCount,
  withoutContainer,
  withoutEmptyInnerRows,
} from './containers.ts';
import { type Visual } from './designApi.ts';

// Containers (19 Nov 2026, docs/architecture/dashboard-designer-containers.md): the pure rules behind dragging a visual in and out of a
// container, moving and sizing a container, removing one and drawing one on the dashboard. A pointer drag in jsdom has no layout, so the
// designer's drags are held to the contract here, on the helpers the designer calls.

type Place = [number, number, number, number];

function card(title: string, [layoutColumn, layoutRow, layoutWidth, layoutHeight]: Place): Visual {
  return {
    title: { ar: title, en: title },
    visualType: 'CARD',
    measures: ['PROJECTS'],
    groupBy: 'NONE',
    layoutColumn,
    layoutRow,
    layoutWidth,
    layoutHeight,
  };
}

function container(
  title: string,
  [layoutColumn, layoutRow, layoutWidth, layoutHeight]: Place,
  children: Visual[] = [],
): Visual {
  return {
    title: { ar: title, en: title },
    visualType: 'CONTAINER',
    measures: [],
    groupBy: 'NONE',
    layoutColumn,
    layoutRow,
    layoutWidth,
    layoutHeight,
    children,
  };
}

const placeOf = (visual: Visual | undefined): Place | undefined =>
  visual === undefined
    ? undefined
    : [visual.layoutColumn, visual.layoutRow, visual.layoutWidth, visual.layoutHeight];

const named = (visuals: readonly Visual[] | null | undefined, title: string) =>
  (visuals ?? []).find((visual) => visual.title.en === title);

const top = { index: 0, child: null } as const;

describe('dragging a visual into a container', () => {
  // The container's inner grid starts one row under its top (its title bar): dashboard rows 1 to 5 here, columns 4 to 11.
  const box = container('Box', [4, 0, 8, 6]);
  const kpi = card('KPI', [0, 0, 4, 2]);

  test('a visual dropped on an inner cell becomes the container child there, and leaves the dashboard', () => {
    const { visuals, noRoom } = moved(
      [kpi, box],
      top,
      { column: 6, row: 2 },
      { column: 6, row: 2 },
    );
    expect(noRoom).toBe(false);
    expect(visuals.map((visual) => visual.title.en)).toEqual(['Box']);
    const into = named(visuals, 'Box');
    expect(placeOf(into)).toEqual([4, 0, 8, 6]);
    // Dashboard column 6 is the container's third column; dashboard row 2 its second inner row.
    expect(into?.children?.map(placeOf)).toEqual([[2, 1, 4, 2]]);
  });

  test('a visual dropped too far toward the end or the bottom is clamped inside the inner grid', () => {
    const { visuals } = moved([kpi, box], top, { column: 11, row: 5 }, { column: 10, row: 5 });
    // Eight columns, a card of four: inner column 4 at most; five inner rows, a card of two: inner row 3 at most.
    expect(named(visuals, 'Box')?.children?.map(placeOf)).toEqual([[4, 3, 4, 2]]);
  });

  test('a child it lands on inside moves down below it, within the container', () => {
    const held = container('Box', [4, 0, 8, 6], [card('Held', [0, 0, 4, 2])]);
    const { visuals } = moved([kpi, held], top, { column: 4, row: 1 }, { column: 4, row: 1 });
    const children = named(visuals, 'Box')?.children;
    expect(placeOf(named(children, 'KPI'))).toEqual([0, 0, 4, 2]);
    expect(placeOf(named(children, 'Held'))).toEqual([0, 2, 4, 2]);
    // Both still fit in the five inner rows: the container keeps its size.
    expect(placeOf(named(visuals, 'Box'))).toEqual([4, 0, 8, 6]);
  });

  test('a visual wider than the container widens it and goes in (19 Nov 2026)', () => {
    const wide = card('Wide', [0, 8, 10, 2]);
    const result = moved(
      [box, wide],
      { index: 1, child: null },
      { column: 5, row: 2 },
      { column: 4, row: 2 },
    );
    expect(result.noRoom).toBe(false);
    const widened = named(result.visuals, 'Box');
    expect(widened?.layoutWidth).toBe(10);
    // Widened toward the reading start where the grid's end edge stops it.
    expect((widened?.layoutColumn ?? 0) + (widened?.layoutWidth ?? 0)).toBeLessThanOrEqual(12);
    expect(widened?.children?.map((child) => child.title.en)).toEqual(['Wide']);
  });

  test('a tall visual dragged down onto a container goes in when it reaches it, instead of pushing it away', () => {
    const tall = card('Tall', [0, 0, 6, 5]);
    const target = container('Target', [0, 6, 6, 6]);
    // The pointer (on the visual's handle) is still above the container, but the visual reaches into it.
    const { visuals } = moved(
      [tall, target],
      { index: 0, child: null },
      { column: 1, row: 3 },
      { column: 0, row: 3 },
    );
    expect(named(visuals, 'Target')?.layoutRow).toBe(6);
    expect(named(visuals, 'Target')?.children?.map((child) => child.title.en)).toEqual(['Tall']);
  });

  test('a container dropped on another container is placed as a top-level visual, not nested', () => {
    const other = container('Other', [0, 8, 4, 4]);
    const { visuals } = moved(
      [box, other],
      { index: 1, child: null },
      { column: 6, row: 2 },
      { column: 6, row: 2 },
    );
    expect(
      visuals.every((visual) => (visual.children ?? []).every((c) => c.visualType !== 'CONTAINER')),
    ).toBe(true);
    expect(placeOf(named(visuals, 'Other'))).toEqual([6, 2, 4, 4]);
    // What it landed on moved down below it.
    expect(named(visuals, 'Box')?.layoutRow).toBe(6);
  });
});

describe('dragging a child out of its container', () => {
  test('dropped outside, the child becomes a top-level visual at that cell and leaves the container', () => {
    const box = container('Box', [4, 0, 8, 6], [card('Child', [0, 0, 4, 2])]);
    const { visuals, noRoom } = moved(
      [box],
      { index: 0, child: 0 },
      { column: 1, row: 8 },
      { column: 0, row: 8 },
    );
    expect(noRoom).toBe(false);
    expect(placeOf(named(visuals, 'Child'))).toEqual([0, 8, 4, 2]);
    expect(named(visuals, 'Box')?.children).toEqual([]);
    // The container keeps its size when a child leaves.
    expect(placeOf(named(visuals, 'Box'))).toEqual([4, 0, 8, 6]);
  });

  test('dropped on its own container title bar, the child stays in its container (the title bar is part of it)', () => {
    const box = container('Box', [4, 2, 8, 6], [card('Child', [0, 1, 4, 2])]);
    const { visuals } = moved(
      [box],
      { index: 0, child: 0 },
      { column: 5, row: 2 },
      { column: 4, row: 2 },
    );
    expect(named(visuals, 'Box')?.children?.map((child) => child.title.en)).toEqual(['Child']);
    expect(named(visuals, 'Box')?.layoutRow).toBe(2);
  });

  test('dropped on another inner cell of the same container, it stays a child, moved there', () => {
    const box = container('Box', [4, 0, 8, 6], [card('Child', [0, 0, 4, 2])]);
    const { visuals } = moved(
      [box],
      { index: 0, child: 0 },
      { column: 9, row: 3 },
      { column: 8, row: 3 },
    );
    expect(named(visuals, 'Box')?.children?.map(placeOf)).toEqual([[4, 2, 4, 2]]);
  });
});

describe('moving and sizing a container', () => {
  const children = [card('A', [0, 0, 4, 2]), card('B', [4, 1, 3, 3])];

  test('moving a container moves it with its children: their inner places are unchanged', () => {
    const box = container('Box', [4, 0, 8, 6], children);
    const { visuals } = moved([box], top, { column: 1, row: 10 }, { column: 0, row: 10 });
    const after = named(visuals, 'Box');
    expect(placeOf(after)).toEqual([0, 10, 8, 6]);
    expect(after?.children).toEqual(children);
    // So each child is drawn under the container's new place.
    const b = children[1];
    if (after === undefined || b === undefined) {
      throw new Error('the container and its child B');
    }
    expect(onDashboard(after, b)).toEqual({ column: 4, row: 12 });
  });

  test('sizing a container changes its frame only: its children keep their places and sizes (15 Dec 2026)', () => {
    const box = container('Box', [2, 0, 8, 6], children);
    const larger = containerResized(box, 10, 11);
    expect(placeOf(larger)).toEqual([2, 0, 10, 11]);
    expect(larger.children).toEqual(children);
    const smaller = containerResized(box, 7.5, 5.2);
    expect(placeOf(smaller)).toEqual([2, 0, 7.5, 5.2]);
    expect(smaller.children).toEqual(children);
  });

  test('a container stops at the visuals it holds, and at the grid’s end edge', () => {
    const box = container('Box', [4, 0, 8, 6], children);
    const least = containerResized(box, 0.5, 1);
    // B reaches column 7 and inner row 4, under the title bar's row.
    expect(placeOf(least)).toEqual([4, 0, 7, 5]);
    expect(least.children).toEqual(children);
    expect(placeOf(containerResized(box, 12, 6))).toEqual([4, 0, 8, 6]);
    // An empty one goes down to one column, its title bar and one row.
    expect(placeOf(containerResized(container('Empty', [0, 0, 6, 6]), 0.5, 1))).toEqual([
      0, 0, 1, 2,
    ]);
  });

  test('sizing a container through the settings (changedAt) keeps its children as they were', () => {
    const box = container('Box', [0, 0, 8, 6], children);
    const sized = changedAt([box], top, { ...box, layoutWidth: 7.5, layoutHeight: 3.5 });
    expect(placeOf(named(sized, 'Box'))).toEqual([0, 0, 7.5, 5]);
    expect(named(sized, 'Box')?.children).toEqual(children);
  });
});

test('a container’s visuals keep their padding from what it holds, not from its frame (15 Dec 2026)', () => {
  const held = { '--held-columns': '7', '--held-rows': '5' };
  const box = container('Box', [0, 0, 8, 6], [card('A', [0, 0, 4, 2]), card('B', [4, 1, 3, 3])]);
  expect(containerPlace(box)).toMatchObject({ '--visual-width': '8', ...held });
  expect(containerPlace(containerResized(box, 12, 10))).toMatchObject({
    '--visual-width': '12',
    ...held,
  });
});

describe('the keyboard on a child', () => {
  const box = container('Box', [0, 0, 8, 6], [card('A', [0, 0, 4, 2]), card('B', [4, 0, 4, 2])]);

  test('a child moves one cell within its container, and never past its end edge', () => {
    const a = box.children?.[0];
    const b = box.children?.[1];
    if (a === undefined || b === undefined) {
      throw new Error('two children');
    }
    const down = changedAt([box], { index: 0, child: 0 }, { ...a, layoutRow: 1 });
    expect(placeOf(named(named(down, 'Box')?.children, 'A'))).toEqual([0, 1, 4, 2]);
    const past = changedAt([box], { index: 0, child: 1 }, { ...b, layoutColumn: 5 });
    expect(placeOf(named(named(past, 'Box')?.children, 'B'))).toEqual([4, 0, 4, 2]);
  });

  test('a child moved below the inner rows grows its container, and what the container covers moves down', () => {
    const below = card('Below', [0, 6, 12, 2]);
    const a = box.children?.[0];
    if (a === undefined) {
      throw new Error('a child');
    }
    const result = changedAt([box, below], { index: 0, child: 0 }, { ...a, layoutRow: 4 });
    // Inner rows 4 and 5 under the title bar: seven rows.
    expect(named(result, 'Box')?.layoutHeight).toBe(7);
    expect(named(result, 'Below')?.layoutRow).toBe(7);
  });
});

describe('removing a container', () => {
  const box = container('Box', [2, 3, 8, 6], [card('A', [0, 0, 4, 2]), card('B', [4, 1, 4, 3])]);
  const aside = card('Aside', [0, 0, 2, 2]);

  test('with its visuals: nothing of it is left', () => {
    expect(withoutContainer([aside, box], 1, false)).toEqual([aside]);
  });

  test('keeping its visuals: each child moves to the dashboard at its place on screen, and no container is left', () => {
    const kept = withoutContainer([aside, box], 1, true);
    expect(kept.some((visual) => visual.visualType === 'CONTAINER')).toBe(false);
    // Container column + child column; container row + 1 (the title bar) + child row.
    expect(placeOf(named(kept, 'A'))).toEqual([2, 4, 4, 2]);
    expect(placeOf(named(kept, 'B'))).toEqual([6, 5, 4, 3]);
    expect(placeOf(named(kept, 'Aside'))).toEqual([0, 0, 2, 2]);
    expect(kept.map((visual) => visual.title.en)).toEqual(['Aside', 'A', 'B']);
  });
});

describe('the reading order and the count', () => {
  test('top to bottom then from the reading start, and each container children so within it', () => {
    const box = container(
      'Box',
      [0, 2, 12, 6],
      [card('Lower', [0, 2, 4, 2]), card('Right', [6, 0, 4, 2]), card('Left', [0, 0, 4, 2])],
    );
    const ordered = nestedReadingOrder([
      box,
      card('Second', [6, 0, 4, 2]),
      card('First', [0, 0, 4, 2]),
    ]);
    expect(ordered.map((visual) => visual.title.en)).toEqual(['First', 'Second', 'Box']);
    expect(named(ordered, 'Box')?.children?.map((visual) => visual.title.en)).toEqual([
      'Left',
      'Right',
      'Lower',
    ]);
  });

  test('children count toward the design limit', () => {
    expect(
      visualCount([
        card('A', [0, 0, 4, 2]),
        container('Box', [0, 2, 8, 6], [card('B', [0, 0, 4, 2])]),
      ]),
    ).toBe(3);
  });
});

describe('a new container and how one is drawn', () => {
  test('a new container is 6 by 6 at the first free place, titled in both languages, with no children', () => {
    const fresh = newContainer([card('A', [0, 0, 4, 2])]);
    expect(fresh).toMatchObject({
      visualType: 'CONTAINER',
      measures: [],
      groupBy: 'NONE',
      layoutColumn: 4,
      layoutRow: 0,
      layoutWidth: 6,
      layoutHeight: 6,
      children: [],
      title: { en: 'Container', ar: 'حاوية' },
    });
  });

  test('a child is drawn under the title bar of its container inner grid', () => {
    expect(
      innerGridPlace({ layoutColumn: 4, layoutRow: 1, layoutWidth: 4, layoutHeight: 3 }),
    ).toEqual({
      '--visual-column': '5',
      '--visual-row': '3',
      '--visual-width': '4',
      '--visual-height': '3',
    });
  });

  test('on the dashboard, the inner rows a left-out child leaves empty are taken out, and the container is as tall as what is left', () => {
    const box = container('Box', [0, 0, 8, 9]);
    const shown = withoutEmptyInnerRows(box, [card('A', [0, 0, 4, 2]), card('C', [0, 5, 4, 2])]);
    expect(shown.children?.map(placeOf)).toEqual([
      [0, 0, 4, 2],
      [0, 2, 4, 2],
    ]);
    expect(shown.layoutHeight).toBe(5);
  });
});

describe('decimal places in a container (20 Nov 2026, decimal layout contract)', () => {
  test('a child 4.7 wide goes in beside a 3.3-wide one and fills the 8 columns to the tenth', () => {
    const box = container('Box', [2, 0, 8, 4], [card('A', [0, 0, 3.3, 2])]);
    const placed = placedInContainer(box, card('B', [0, 0, 4.7, 2.5]), 3.3, 0, null);
    expect(placed?.children?.map(placeOf)).toEqual([
      [0, 0, 3.3, 2],
      [3.3, 0, 4.7, 2.5],
    ]);
    expect(placed?.layoutHeight).toBe(4);
    expect(
      innerGridPlace({ layoutColumn: 3.3, layoutRow: 0, layoutWidth: 4.7, layoutHeight: 2.5 }),
    ).toEqual({
      '--visual-column': '4.3',
      '--visual-row': '2',
      '--visual-width': '4.7',
      '--visual-height': '2.5',
    });
  });

  test('a visual dropped at a decimal point lands there, rounded to a tenth, inside or outside a container', () => {
    const box = container('Box', [2, 0, 8, 6]);
    const design = [box, card('Loose', [0, 8, 4.7, 2])];
    const inside = moved(
      design,
      { index: 1, child: null },
      { column: 3, row: 2 },
      {
        column: 2.5 + 0.1 + 0.2,
        row: 1.6666,
      },
    );
    expect(inside.visuals.map((visual) => visual.title.en)).toEqual(['Box']);
    expect(placeOf(inside.visuals[0]?.children?.[0])).toEqual([0.8, 0.7, 4.7, 2]);
    expect(
      onDashboard(box, { layoutColumn: 0.8, layoutRow: 0.7, layoutWidth: 1, layoutHeight: 1 }),
    ).toEqual({
      column: 2.8,
      row: 1.7,
    });
    const outside = moved(
      design,
      { index: 1, child: null },
      { column: 0.5, row: 9 },
      {
        column: 7.6,
        row: 9.25,
      },
    );
    // Kept within the twelve columns: 12 − 4.7.
    expect(placeOf(named(outside.visuals, 'Loose'))).toEqual([7.3, 9.3, 4.7, 2]);
  });
});

describe('a container’s visuals moved together (15 Dec 2026)', () => {
  const box = () =>
    container(
      'Box',
      [0, 2, 8, 4],
      [card('A', [0, 0, 2, 1]), card('B', [2, 0, 2, 1]), card('C', [4, 0, 2, 1])],
    );
  const selected = (visual: Visual) => visual.title.en === 'A' || visual.title.en === 'B';
  const inside = (visuals: Visual[]) =>
    Object.fromEntries(
      (visuals[0]?.children ?? []).map((child) => [
        child.title.en,
        [child.layoutColumn, child.layoutRow],
      ]),
    );

  test('they keep their places to each other and stay on its inner grid', () => {
    // Three inner rows and eight columns.
    expect(inside(groupShifted([box()], 0, selected, 9, 9))).toEqual({
      A: [4, 2],
      B: [6, 2],
      C: [4, 0],
    });
    expect(inside(groupShifted([box()], 0, selected, -3, -3))).toEqual({
      A: [0, 0],
      B: [2, 0],
      C: [4, 0],
    });
  });

  test('what they land on moves down below them', () => {
    expect(inside(groupShifted([box()], 0, selected, 2, 0))).toEqual({
      A: [2, 0],
      B: [4, 0],
      C: [4, 1],
    });
  });
});
