import { describe, expect, test } from 'vitest';

import { DONUT_MAX_PX, DONUT_STACKED_MIN_PX, donutLayout } from './donutSize.ts';

// A donut in a visual: with its legend, the legend at the visual's legend position, or at Auto beside the ring or under it, whichever draws the
// larger ring (1 Dec 2026; positions and the wrapped line under the ring 9 Dec 2026); with the visual's "Show the legend" off, the ring alone.

/** A legend of four values: a table 200 wide and 218 tall beside the ring, a line 56 tall under it. */
const FOUR = { columnWidth: 200, columnHeight: 218, flowHeight: 56 };

describe('donut layout', () => {
  test('a wide room keeps the legend at the end side of a ring as tall as the room', () => {
    expect(donutLayout({ width: 800, height: 300 }, FOUR)).toEqual({ size: 300, place: 'end' });
  });

  test('a narrow room puts the legend under a ring as wide as its room leaves (9 Dec 2026: the On-plan indicator at 311 × 346)', () => {
    // Beside, 311 − 200 − 24 = 87 is under the least ring; under it, the wrapped legend leaves 346 − 56 − 12 = 278.
    expect(donutLayout({ width: 311, height: 346 }, FOUR)).toEqual({ size: 278, place: 'bottom' });
  });

  test('a tall room puts the legend under a ring up to its largest', () => {
    expect(donutLayout({ width: 447, height: 777 }, FOUR)).toEqual({
      size: DONUT_MAX_PX,
      place: 'bottom',
    });
  });

  test('a legend table taller than the room goes under the ring at Auto', () => {
    expect(donutLayout({ width: 700, height: 180 }, FOUR)).toEqual({ size: 112, place: 'bottom' });
  });

  test('a room too short for a ring over its legend keeps the legend, under the least ring', () => {
    expect(donutLayout({ width: 330, height: 100 }, FOUR)).toEqual({
      size: DONUT_STACKED_MIN_PX,
      place: 'bottom',
    });
  });

  test('a set position is kept where it leaves room for the ring', () => {
    expect(donutLayout({ width: 800, height: 300 }, FOUR, 'top')).toEqual({
      size: 232,
      place: 'top',
    });
    expect(donutLayout({ width: 800, height: 300 }, FOUR, 'bottom')).toEqual({
      size: 232,
      place: 'bottom',
    });
    expect(donutLayout({ width: 800, height: 300 }, FOUR, 'start')).toEqual({
      size: 300,
      place: 'start',
    });
    expect(donutLayout({ width: 520, height: 600 }, FOUR, 'end')).toEqual({
      size: 296,
      place: 'end',
    });
  });

  test('a side with no room for the least ring beside its legend puts the legend under the ring', () => {
    expect(donutLayout({ width: 311, height: 346 }, FOUR, 'start')).toEqual({
      size: 278,
      place: 'bottom',
    });
  });

  test('with its legend off, the ring alone fills the room', () => {
    expect(donutLayout({ width: 330, height: 440 }, null)).toEqual({ size: 330, place: 'ring' });
    expect(donutLayout({ width: 800, height: 300 }, null, 'top')).toEqual({
      size: 300,
      place: 'ring',
    });
  });

  test('an unmeasured room is left as it is', () => {
    expect(donutLayout(null, FOUR)).toBeNull();
  });
});
