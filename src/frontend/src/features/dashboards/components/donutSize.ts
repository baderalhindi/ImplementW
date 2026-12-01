import { type RefObject, useLayoutEffect, useState } from 'react';

import { type BoxSize } from '../design/useBoxSize.ts';

/** The largest a ring grows to. */
export const DONUT_MAX_PX = 420;
/** The room the legend keeps beside the ring (its least width, 14rem, and the gap between them). */
export const LEGEND_ROOM_PX = 248;

/**
 * The least ring drawn with its legend (beside it or under it). A room that would draw a smaller one draws the ring alone, as large as the
 * room, and names each value on hover instead (1 Dec 2026: "when I minimize, the legends disappear and the donut shows up").
 */
export const DONUT_WITH_LEGEND_MIN_PX = 120;
/** The space between a ring and the legend under it. */
const STACK_GAP_PX = 16;

/** Where a ring's legend goes: beside it, under it, or nowhere (the ring alone, its values named on hover). */
export type DonutLegendPlace = 'beside' | 'stacked' | 'ring';

/** A ring's size in px and where its legend goes. */
export interface DonutLayout {
  size: number;
  place: DonutLegendPlace;
}

/**
 * The ring's size in a donut's room and where its legend goes: beside the ring or under it (`legendHeight`), whichever draws the larger ring,
 * up to its largest; where neither draws a ring of `DONUT_WITH_LEGEND_MIN_PX`, the ring alone fills the room. Null when the room is not
 * measured.
 */
export function donutLayout(box: BoxSize | null, legendHeight = 0): DonutLayout | null {
  if (box === null) {
    return null;
  }
  const largest = (...sides: number[]) => Math.floor(Math.min(...sides, DONUT_MAX_PX));
  const besideWidth = box.width - LEGEND_ROOM_PX;
  const beside = besideWidth < DONUT_WITH_LEGEND_MIN_PX ? 0 : largest(box.height, besideWidth);
  const under = largest(box.width, box.height - legendHeight - STACK_GAP_PX);
  if (Math.max(beside, under) < DONUT_WITH_LEGEND_MIN_PX) {
    return { size: Math.max(0, largest(box.width, box.height)), place: 'ring' };
  }
  return beside >= under ? { size: beside, place: 'beside' } : { size: under, place: 'stacked' };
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
 * The ring's size and its legend's place for the donut box `element`, measured again whenever its room changes: only in a designed visual (which gives the donut its
 * room); elsewhere null, the usual size.
 */
export function useDonutLayout(element: RefObject<HTMLElement | null>): DonutLayout | null {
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
      const legend = box.querySelector('table');
      const next = room === null ? null : donutLayout(room, legend?.offsetHeight ?? 0);
      setLayout((current) =>
        current?.size === next?.size && current?.place === next?.place ? current : next,
      );
    });
    observer.observe(parent);
    const legend = box.querySelector('table');
    if (legend !== null) {
      observer.observe(legend);
    }
    return () => {
      observer.disconnect();
    };
  }, [element]);
  return layout;
}
