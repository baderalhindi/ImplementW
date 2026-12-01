import { describe, expect, test } from 'vitest';

import { DONUT_MAX_PX, DONUT_STACKED_MIN_PX, donutLayout } from './donutSize.ts';

// A donut in a visual: its legend beside the ring or under it, whichever draws the larger ring (1 Dec 2026).

describe('donut layout', () => {
  test('a wide room keeps the legend beside a ring as tall as the room', () => {
    expect(donutLayout({ width: 800, height: 300 }, 200)).toEqual({ size: 300, stacked: false });
  });

  test('a tall room puts the legend under a ring as wide as the room', () => {
    // 447 × 777, as a donut made tall in the designer: beside, the ring would be 199 px; under, 420 (its largest).
    expect(donutLayout({ width: 447, height: 777 }, 230)).toEqual({
      size: DONUT_MAX_PX,
      stacked: true,
    });
  });

  test('a narrow room stacks a smaller ring over its legend while both fit', () => {
    expect(donutLayout({ width: 260, height: 300 }, 180)).toEqual({ size: 104, stacked: true });
  });

  test('a room too short for a ring over its legend keeps the least ring beside it', () => {
    // 294 × 425 with a legend of 5 wrapped rows, the designer's default pie: under, the ring would be under 80 px.
    expect(donutLayout({ width: 294, height: 380 }, 330)).toEqual({
      size: DONUT_STACKED_MIN_PX,
      stacked: false,
    });
  });

  test('a ring beside its legend at its usual size or less keeps its usual size', () => {
    expect(donutLayout({ width: 420, height: 160 }, 120)).toEqual({ size: null, stacked: false });
  });

  test('an unmeasured room is left as it is', () => {
    expect(donutLayout(null)).toBeNull();
  });
});
