import { type RefObject, useLayoutEffect, useRef, useState } from 'react';

import { type LegendSide } from '../design/legendPosition.ts';
import { type BoxSize } from '../design/useBoxSize.ts';

/** The largest a ring grows to. */
export const DONUT_MAX_PX = 420;

/**
 * The least ring drawn beside, over or under its legend at full scale. A room that leaves the ring less draws ring and legend smaller as one
 * (9 Dec 2026, the user: "the donut chart still small and the text big when I minimize"), so the ring keeps its proportion to the words.
 */
const DONUT_BALANCED_PX = 144;
/** The least ring beside its legend in a room too small for the balanced ring even at the least scale: less puts the legend under the ring. */
export const DONUT_BESIDE_MIN_PX = 96;
/** The least ring over or under its legend in a room too small for the balanced ring even at the least scale: less, the visual's body scrolls. */
export const DONUT_STACKED_MIN_PX = 64;
/**
 * The least ring drawn with its legend, as it shows (its scale counted): a room that leaves it less draws the ring alone, as large as the room,
 * its values named on hover (15 Dec 2026: a small donut was a tiny ring over a legend that scrolled).
 */
export const DONUT_LEAST_DRAWN_PX = { beside: 56, stacked: 72 } as const;
/** The space between a ring and the legend over or under it. */
const STACK_GAP_PX = 12;
/** The space between a ring and the legend beside it. */
const BESIDE_GAP_PX = 24;

/**
 * Where a ring's legend goes: at its start or end side (the legend a table, a row a value), over or under it (the legend a wrapped line of
 * values, Power BI's top and bottom legend, 9 Dec 2026), or nowhere (the ring alone, its values named on hover).
 */
export type DonutLegendPlace = LegendSide | 'ring';

/**
 * A ring's size in px, where its legend goes, and the scale the ring and legend are drawn at: 1 when they fit their room as laid out, less
 * (down to DONUT_MIN_SCALE) when they are drawn smaller as one to fit it. `overflows` is true when even the least scale does not fit: the room
 * then scrolls, so nothing is ever cut off.
 */
export interface DonutLayout {
  size: number;
  place: DonutLegendPlace;
  scale: number;
  overflows: boolean;
}

/** The least scale a ring and its legend are drawn at to fit their room: its words stay readable (0.875rem × 0.6 ≈ 8px). */
export const DONUT_MIN_SCALE = 0.6;

/**
 * The legend's measures: as a table beside the ring (its width and height, nothing wrapped), and as a wrapped line `width` wide (its height):
 * a legend drawn smaller has more width at its own scale, and wraps onto fewer lines.
 */
export interface LegendMeasures {
  columnWidth: number;
  columnHeight: number;
  flowHeight: (width: number) => number;
}

/** One way to lay out a ring and its legend in a room: where the legend goes, the ring it draws at full scale, and the scale that fits it. */
interface LayoutOption {
  place: 'top' | 'bottom' | 'start' | 'end';
  size: number;
  scale: number;
}

const largest = (...sides: number[]) => Math.max(0, Math.floor(Math.min(...sides, DONUT_MAX_PX)));

/** The ring without its legend, as large as its room. */
const ringAlone = (width: number, height: number): DonutLayout => ({
  size: largest(width, height),
  place: 'ring',
  scale: 1,
  overflows: false,
});

/**
 * The ring's size in a donut's room, where its legend goes, and the scale they are drawn at (9 Dec 2026: "the legend didn't minimize" — a
 * widget made shorter kept its legend under a least ring, past the visual's foot). Two layouts are weighed: the legend beside the ring (a
 * table) and over or under it (a wrapped line). Each fits at full scale when the room holds its least ring and its whole legend; it then draws
 * the largest ring the room leaves. One that does not fit is drawn smaller as a whole, ring and legend together, at the scale its least ring
 * and legend need. A set side is kept at any scale it can be drawn at; Auto takes the layout that fits with the larger ring, or, when neither
 * fits, the one drawn larger (under the ring when neither is readable, so the room scrolls down). Without its legend, the ring alone fills the room. Null when the room is not measured.
 */
export function donutLayout(
  box: BoxSize | null,
  legend: LegendMeasures | null,
  side: LegendSide | null = null,
): DonutLayout | null {
  if (box === null) {
    return null;
  }
  const width = Math.max(0, box.width);
  const height = Math.max(0, box.height);
  if (legend === null) {
    return ringAlone(width, height);
  }
  const fitScale = (needWidth: number, needHeight: number) =>
    Math.min(1, needWidth > 0 ? width / needWidth : 1, needHeight > 0 ? height / needHeight : 1);
  // The ring a layout draws at `scale`: what the room, as large as it is at that scale, leaves it; at least the layout's least ring.
  const sizeAt = (scale: number, ring: (w: number, h: number) => number, least: number) => {
    const drawn = Math.max(DONUT_MIN_SCALE, Math.floor(scale * 100) / 100);
    return scale >= 1 ? ring(width, height) : Math.max(least, ring(width / drawn, height / drawn));
  };
  // Each layout is weighed with the balanced ring first; a room that cannot hold it even at the least scale takes the layout's smaller least.
  const balanced = (option: (least: number) => LayoutOption, least: number): LayoutOption => {
    const first = option(DONUT_BALANCED_PX);
    return first.scale >= DONUT_MIN_SCALE ? first : option(least);
  };
  const besideWith = (place: 'start' | 'end', least: number): LayoutOption => {
    const scale = fitScale(
      legend.columnWidth + BESIDE_GAP_PX + least,
      Math.max(least, legend.columnHeight),
    );
    return {
      place,
      // Drawn smaller, the ring takes what the scaled room leaves beside the legend: as tall as the legend when the height is what binds.
      size: sizeAt(scale, (w, h) => largest(h, w - legend.columnWidth - BESIDE_GAP_PX), least),
      scale,
    };
  };
  const beside = (place: 'start' | 'end') =>
    balanced((least) => besideWith(place, least), DONUT_BESIDE_MIN_PX);
  // The least ring and the wrapped line over or under it fit at `scale` when they are no taller than the room is at that scale.
  const stackFits = (scale: number, least: number) =>
    least + STACK_GAP_PX + legend.flowHeight(width / scale) <= height / scale &&
    least <= width / scale;
  const stackedWith = (place: 'top' | 'bottom', least: number): LayoutOption => {
    // The largest scale, to a hundredth, at which they fit: the line rewraps at each scale, so it is searched, not solved.
    let scale = 1;
    if (!stackFits(1, least)) {
      let low = 0;
      let high = 1;
      while (high - low > 0.001) {
        const middle = (low + high) / 2;
        if (stackFits(middle, least)) {
          low = middle;
        } else {
          high = middle;
        }
      }
      scale = low;
    }
    return {
      place,
      size: sizeAt(scale, (w, h) => largest(w, h - legend.flowHeight(w) - STACK_GAP_PX), least),
      scale,
    };
  };
  const stacked = (place: 'top' | 'bottom') =>
    balanced((least) => stackedWith(place, least), DONUT_STACKED_MIN_PX);
  const chosen = ((): LayoutOption => {
    switch (side) {
      case 'top':
      case 'bottom':
        return stacked(side);
      case 'start':
      case 'end': {
        // Beside the ring where the room is wide enough for it at a readable scale; else under it, as before.
        const set = beside(side);
        return set.scale >= DONUT_MIN_SCALE ? set : stacked('bottom');
      }
      default: {
        const end = beside('end');
        const bottom = stacked('bottom');
        if (end.scale === 1 && bottom.scale === 1) {
          return end.size >= bottom.size ? end : bottom;
        }
        // Neither fits even at the least scale: under the ring, so the room scrolls down, never across.
        if (end.scale < DONUT_MIN_SCALE && bottom.scale < DONUT_MIN_SCALE) {
          return bottom;
        }
        return end.scale > bottom.scale ? end : bottom;
      }
    }
  })();
  const scale = Math.max(DONUT_MIN_SCALE, Math.floor(chosen.scale * 100) / 100);
  const alone = ringAlone(width, height);
  const leastDrawn =
    DONUT_LEAST_DRAWN_PX[chosen.place === 'start' || chosen.place === 'end' ? 'beside' : 'stacked'];
  if (
    (chosen.scale < DONUT_MIN_SCALE || chosen.size * scale < leastDrawn) &&
    alone.size > chosen.size * scale
  ) {
    return alone;
  }
  return {
    size: chosen.size,
    place: chosen.place,
    scale,
    overflows: chosen.scale < DONUT_MIN_SCALE,
  };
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
function legendMeasures(table: HTMLTableElement): LegendMeasures {
  const measure = (flow: boolean, width = 0) => {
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
    // Outside the donut box, which may be drawn scaled (its zoom): measured where it is laid out at full size.
    (table.closest('.distribution--donut')?.parentElement ?? table.parentElement ?? table).append(
      copy,
    );
    const size = { width: copy.offsetWidth, height: copy.offsetHeight };
    copy.remove();
    return size;
  };
  const column = measure(false);
  const flows = new Map<number, number>();
  return {
    columnWidth: column.width,
    columnHeight: column.height,
    flowHeight: (at: number) => {
      const key = Math.round(at);
      const known = flows.get(key);
      if (known !== undefined) {
        return known;
      }
      const flowHeight = measure(true, key).height;
      flows.set(key, flowHeight);
      return flowHeight;
    },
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
  // How much smaller than predicted the ring and legend are drawn, after a drawing that still overflowed its room; 1 again when the room, the
  // legend's position or its switch changes.
  const [correction, setCorrection] = useState(1);
  const roomKey = useRef<string | null>(null);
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
      const key =
        room === null
          ? null
          : `${String(side)}:${String(legend)}:${String(Math.round(room.width))}x${String(Math.round(room.height))}`;
      if (key !== roomKey.current) {
        roomKey.current = key;
        setCorrection(1);
      }
      const table = box.querySelector('table');
      const next =
        room === null
          ? null
          : donutLayout(room, legend && table !== null ? legendMeasures(table) : null, side);
      setLayout((current) =>
        current?.size === next?.size &&
        current?.place === next?.place &&
        current?.scale === next?.scale &&
        current?.overflows === next?.overflows
          ? current
          : next,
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
  const drawn = layout === null ? null : corrected(layout, correction);
  // Drawn smaller, text is set at a fractional size whose rounding can wrap a line more than the measure at full size foresaw: each drawing is
  // checked once it is laid out, and one that still overflows its room is drawn a step smaller, until it fits or reaches the least scale.
  const checks = drawn !== null && drawn.place !== 'ring' && !drawn.overflows;
  const drawnKey =
    drawn === null ? null : `${drawn.place}:${String(drawn.size)}:${String(drawn.scale)}`;
  useLayoutEffect(() => {
    const box = element.current;
    if (box === null || !checks) {
      return undefined;
    }
    const frame = requestAnimationFrame(() => {
      if (box.scrollHeight > box.clientHeight + 1 || box.scrollWidth > box.clientWidth + 1) {
        setCorrection((current) => current * CORRECTION_STEP);
      }
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [element, checks, drawnKey]);
  return drawn;
}

/** The step a drawing that overflows its room is made smaller by. */
const CORRECTION_STEP = 0.96;

/** A layout drawn `correction` times its scale: at the least scale at most, past which it overflows (its room scrolls). */
export function corrected(layout: DonutLayout, correction: number): DonutLayout {
  if (correction >= 1 || layout.place === 'ring') {
    return layout;
  }
  const scale = Math.floor(layout.scale * correction * 100) / 100;
  return scale < DONUT_MIN_SCALE
    ? { ...layout, scale: DONUT_MIN_SCALE, overflows: true }
    : { ...layout, scale };
}
