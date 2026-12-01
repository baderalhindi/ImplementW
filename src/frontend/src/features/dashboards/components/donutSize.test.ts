import { describe, expect, test } from 'vitest';

import { DONUT_MAX_PX, donutLayout } from './donutSize.ts';

// A donut in a visual: its legend beside the ring or under it, whichever draws the larger ring; too small for either, the ring alone
// (1 Dec 2026).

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

  test('a narrow room stacks a smaller ring over its legend while the ring stays readable', () => {
    expect(donutLayout({ width: 260, height: 340 }, 180)).toEqual({ size: 144, place: 'stacked' });
  });

  test('a room too small for a ring with its legend draws the ring alone, as large as the room', () => {
    // 330 × 440 with a legend of four rows, the On-plan indicator made narrow: beside or over its legend, the ring would be under 120 px.
    expect(donutLayout({ width: 330, height: 440 }, 340)).toEqual({ size: 330, place: 'ring' });
    expect(donutLayout({ width: 200, height: 120 }, 180)).toEqual({ size: 120, place: 'ring' });
  });

  test('an unmeasured room is left as it is', () => {
    expect(donutLayout(null)).toBeNull();
  });
});
