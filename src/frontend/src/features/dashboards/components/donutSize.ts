import { type RefObject, useLayoutEffect, useState } from 'react';

import { type LegendSide } from '../design/legendPosition.ts';
import { type BoxSize } from '../design/useBoxSize.ts';

/** The largest a ring grows to. */
export const DONUT_MAX_PX = 420;

/** The least ring beside its legend: a room that leaves less beside it puts the legend over or under the ring. */
export const DONUT_BESIDE_MIN_PX = 96;
/** The least ring drawn with its legend, however short its room: the legend is kept, and the visual's body scrolls. */
export const DONUT_STACKED_MIN_PX = 64;
/** The space between a ring and the legend over or under it. */
const STACK_GAP_PX = 12;
/** The space between a ring and the legend beside it. */
const BESIDE_GAP_PX = 24;

/**
 * Where a ring's legend goes: at its start or end side (the legend a table, a row a value), over or under it (the legend a wrapped line of
 * values, Power BI's top and bottom legend, 9 Dec 2026), or nowhere (the ring alone, its values named on hover).
 */
export type DonutLegendPlace = LegendSide | 'ring';

/** A ring's size in px and where its legend goes. */
export interface DonutLayout {
  size: number;
  place: DonutLegendPlace;
}

/** The legend's measures: as a table beside the ring (its width and height, nothing wrapped), and as a wrapped line over the room's width (its height). */
export interface LegendMeasures {
  columnWidth: number;
  columnHeight: number;
  flowHeight: number;
}

/**
 * The ring's size in a donut's room and where its legend goes. With its legend at a set side (the visual's legend position), the ring takes what
 * that side leaves; a side with no room for the least ring beside the legend puts it under the ring. At Auto, the side that draws the larger
 * ring: the end side or under it (9 Dec 2026: a narrow visual drew a small ring over a tall legend table, room left round it). Without its
 * legend, the ring alone fills the room. Null when the room is not measured.
 */
export function donutLayout(
  box: BoxSize | null,
  legend: LegendMeasures | null,
  side: LegendSide | null = null,
): DonutLayout | null {
  if (box === null) {
    return null;
  }
  const largest = (...sides: number[]) => Math.max(0, Math.floor(Math.min(...sides, DONUT_MAX_PX)));
  if (legend === null) {
    return { size: largest(box.width, box.height), place: 'ring' };
  }
  const besideWidth = box.width - legend.columnWidth - BESIDE_GAP_PX;
  const beside = besideWidth < DONUT_BESIDE_MIN_PX ? 0 : largest(box.height, besideWidth);
  const stacked = Math.max(
    DONUT_STACKED_MIN_PX,
    largest(box.width, box.height - legend.flowHeight - STACK_GAP_PX),
  );
  switch (side) {
    case 'top':
    case 'bottom':
      return { size: stacked, place: side };
    case 'start':
    case 'end':
      return beside > 0 ? { size: beside, place: side } : { size: stacked, place: 'bottom' };
    default:
      // Beside, a legend taller than the room would scroll it: under the ring, the legend's wrapped line is short.
      return beside > 0 && beside >= stacked && legend.columnHeight <= box.height
        ? { size: beside, place: 'end' }
        : { size: stacked, place: 'bottom' };
  }
}

/**
 * The room a donut box is given: its parent's content box (its width, and its height less what the parent's other children take and the gaps
 * between them). The parent's size comes from the layout, never from the ring, so a ring drawn large cannot hold its own room open (20 Nov
 * 2026: a donut made smaller kept its large ring and squeezed its legend).
 */
export function roomOf(box: HTMLElement): BoxSize | null {
  const parent = box.parentElement;
  if (parent === null) {
    return null;
  }
  const style = getComputedStyle(parent);
  const padding = (side: string) => Number.parseFloat(style.getPropertyValue(side)) || 0;
  const width = parent.clientWidth - padding('padding-left') - padding('padding-right');
  const others = [...parent.children].filter(
    (child) => child !== box && child instanceof HTMLElement,
  );
  const gap = Number.parseFloat(style.rowGap) || 0;
  const taken = others.reduce((sum, child) => sum + (child as HTMLElement).offsetHeight + gap, 0);
  const height = parent.clientHeight - padding('padding-top') - padding('padding-bottom') - taken;
  return { width, height };
}

/**
 * The legend table's measures as it would be drawn beside the ring (nothing wrapped) and over or under it (a wrapped line `width` wide): a hidden
 * copy laid out each way beside it, measured and taken away, so the place the table is drawn in now does not change the answer.
 */
function legendMeasures(table: HTMLTableElement, width: number): LegendMeasures {
  const measure = (flow: boolean) => {
    const copy = table.cloneNode(true) as HTMLTableElement;
    copy.setAttribute('aria-hidden', 'true');
    copy.classList.toggle('is-flow', flow);
    Object.assign(copy.style, {
      position: 'absolute',
      visibility: 'hidden',
      inlineSize: flow ? `${String(width)}px` : 'max-content',
      minInlineSize: '0',
      maxInlineSize: 'none',
      insetBlockStart: '0',
      insetInlineStart: '0',
    });
    table.after(copy);
    const size = { width: copy.offsetWidth, height: copy.offsetHeight };
    copy.remove();
    return size;
  };
  const column = measure(false);
  return {
    columnWidth: column.width,
    columnHeight: column.height,
    flowHeight: measure(true).height,
  };
}

/**
 * The ring's size and its legend's place for the donut box `element`, measured again whenever its room changes: only in a designed visual (which
 * gives the donut its room); elsewhere null, the usual size.
 */
export function useDonutLayout(
  element: RefObject<HTMLElement | null>,
  legend = true,
  side: LegendSide | null = null,
): DonutLayout | null {
  const [layout, setLayout] = useState<DonutLayout | null>(null);
  useLayoutEffect(() => {
    const box = element.current;
    const parent = box?.parentElement ?? null;
    if (
      box === null ||
      parent === null ||
      typeof ResizeObserver === 'undefined' ||
      box.closest('.visual') === null
    ) {
      return undefined;
    }
    const observer = new ResizeObserver(() => {
      // Inside a body drawn smaller to fit its visual (a widget whose legend or figures overflow), the ring keeps its usual size: that body is
      // laid out larger than the room, and a ring sized from it would grow it further.
      const room = box.closest('.is-scaled') === null ? roomOf(box) : null;
      const table = box.querySelector('table');
      const next =
        room === null
          ? null
          : donutLayout(
              room,
              legend && table !== null ? legendMeasures(table, room.width) : null,
              side,
            );
      setLayout((current) =>
        current?.size === next?.size && current?.place === next?.place ? current : next,
      );
    });
    observer.observe(parent);
    // The legend's values come later than the room (the figures load), and change its measures.
    const table = box.querySelector('table');
    if (table !== null) {
      observer.observe(table);
    }
    return () => {
      observer.disconnect();
    };
  }, [element, legend, side]);
  return layout;
}
