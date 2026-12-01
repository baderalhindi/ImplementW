import { type RefObject, useLayoutEffect, useState } from 'react';

import { type BoxSize } from '../design/useBoxSize.ts';

/** The ring's usual size, and the largest it grows to. */
export const DONUT_MIN_PX = 168;
export const DONUT_MAX_PX = 420;
/** The room the legend keeps beside the ring (its least width, 14rem, and the gap between them). */
export const LEGEND_ROOM_PX = 248;

/** The least a ring is drawn when its legend goes under it in a short visual. */
export const DONUT_STACKED_MIN_PX = 80;
/** The space between a ring and the legend under it. */
const STACK_GAP_PX = 16;

/** A ring's size and where its legend goes: beside it, or under it. */
export interface DonutLayout {
  /** The ring's size in px; null for its usual size. */
  size: number | null;
  stacked: boolean;
}

/**
 * The ring's size in a donut's room and where its legend goes, whichever draws the larger ring (1 Dec 2026: a tall visual left empty room
 * above and below a ring with its legend beside it). Beside its legend (the room wide enough for both), the ring is as tall as the room and as
 * wide as the legend leaves; with the legend under it (`legendHeight`), as wide as the room and as tall as the legend leaves, up to its
 * largest; a room too short for a ring of 80px over its legend keeps that least ring beside it. Null when the room is not measured.
 */
export function donutLayout(box: BoxSize | null, legendHeight = 0): DonutLayout | null {
  if (box === null) {
    return null;
  }
  const beside =
    box.width - LEGEND_ROOM_PX < DONUT_MIN_PX
      ? 0
      : Math.floor(Math.min(box.height, box.width - LEGEND_ROOM_PX, DONUT_MAX_PX));
  const under = Math.floor(
    Math.min(box.width, box.height - legendHeight - STACK_GAP_PX, DONUT_MAX_PX),
  );
  if (beside > 0 && beside >= under) {
    return { size: beside <= DONUT_MIN_PX ? null : beside, stacked: false };
  }
  // Too short for a ring over its legend: the least ring, beside the legend, as before.
  return under < DONUT_STACKED_MIN_PX
    ? { size: DONUT_STACKED_MIN_PX, stacked: false }
    : { size: under, stacked: true };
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
        current?.size === next?.size && current?.stacked === next?.stacked ? current : next,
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
