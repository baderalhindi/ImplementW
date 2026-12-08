import { describe, expect, test } from 'vitest';

import { DONUT_MAX_PX, DONUT_STACKED_MIN_PX, donutLayout } from './donutSize.ts';

// A donut in a visual (1 Dec 2026): with its legend, the legend beside the ring or under it, whichever draws the larger ring; with the visual's
// "Show the legend" off, the ring alone.

describe('donut layout', () => {
  test('a wide room keeps the legend beside a ring as tall as the room', () => {
    expect(donutLayout({ width: 800, height: 300 }, 200)).toEqual({ size: 300, place: 'beside' });
  });

  test('a tall room puts the legend under a ring as wide as the room', () => {
    // 447 × 777, as a donut made tall in the designer: beside, the ring would be 199 px; under, 420 (its largest).
    expect(donutLayout({ width: 447, height: 777 }, 230)).toEqual({
      size: DONUT_MAX_PX,
      place: 'stacked',
    });
  });

  test('a narrow room stacks a smaller ring over its legend', () => {
    expect(donutLayout({ width: 260, height: 340 }, 180)).toEqual({ size: 144, place: 'stacked' });
  });

  test('a room too short for a ring over its legend keeps the legend, under the least ring', () => {
    expect(donutLayout({ width: 330, height: 440 }, 400)).toEqual({
      size: DONUT_STACKED_MIN_PX,
      place: 'stacked',
    });
  });

  test('with its legend off, the ring alone fills the room', () => {
    expect(donutLayout({ width: 330, height: 440 }, 340, false)).toEqual({
      size: 330,
      place: 'ring',
    });
    expect(donutLayout({ width: 800, height: 300 }, 200, false)).toEqual({
      size: 300,
      place: 'ring',
    });
  });

  test('an unmeasured room is left as it is', () => {
    expect(donutLayout(null)).toBeNull();
  });

  test('a legend wider than its least room keeps its own width beside the ring, else goes under it (9 Dec 2026)', () => {
    // 560 wide: a 330px legend leaves 206 beside it; under it, a 240 tall legend leaves the ring 144 of 400.
    expect(donutLayout({ width: 560, height: 400 }, 240, true, 330)).toEqual({
      size: 206,
      place: 'beside',
    });
    // 420 wide: 66 beside is under the least, so the legend goes under the ring.
    expect(donutLayout({ width: 420, height: 400 }, 240, true, 330)).toEqual({
      size: 144,
      place: 'stacked',
    });
  });
});
