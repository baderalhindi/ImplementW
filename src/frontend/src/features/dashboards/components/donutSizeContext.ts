import { createContext } from 'react';

/** What a page's donuts share (DonutSizesProvider): each reports its own ring; a group's rings are drawn at the least of them. */
export interface DonutSizes {
  /** The ring `id`'s own room gives it in `group` (its visual's width), or null when it is gone or not measured. */
  report: (id: string, group: string, size: number | null) => void;
  /** The least ring reported in `group`; undefined while none is. */
  least: (group: string) => number | undefined;
}

/** Null outside a page of designed visuals: a donut there keeps the ring its own room gives it. */
export const DonutSizesContext = createContext<DonutSizes | null>(null);

/**
 * The group a donut's ring is matched in: its visual's size on its grid, width and height (10 Dec 2026: resizing one donut resized another of
 * its width); null outside a visual.
 */
export function donutGroupOf(element: HTMLElement | null): string | null {
  const visual = element?.closest<HTMLElement>('.visual');
  const width = visual?.style.getPropertyValue('--visual-width') ?? '';
  const height = visual?.style.getPropertyValue('--visual-height') ?? '';
  return visual === null || visual === undefined || width === '' ? null : `${width}x${height}`;
}
