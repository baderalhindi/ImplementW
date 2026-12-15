import { describe, expect, test } from 'vitest';

import {
  DONUT_MAX_PX,
  DONUT_MIN_SCALE,
  DONUT_STACKED_MIN_PX,
  corrected,
  donutLayout,
} from './donutSize.ts';

// A donut in a visual: with its legend, the legend at the visual's legend position, or at Auto beside the ring or under it, whichever draws the
// larger ring (1 Dec 2026; positions and the wrapped line under the ring 9 Dec 2026); with the visual's "Show the legend" off, the ring alone.

/** A legend of four values: a table 200 wide and 218 tall beside the ring, a line 56 tall under it at any width. */
const FOUR = { columnWidth: 200, columnHeight: 218, flowHeight: () => 56 };

describe('donut layout', () => {
  test('a wide room keeps the legend at the end side of a ring as tall as the room', () => {
    expect(donutLayout({ width: 800, height: 300 }, FOUR)).toEqual({
      size: 300,
      place: 'end',
      scale: 1,
      overflows: false,
    });
  });

  test('a narrow room puts the legend under a ring as wide as its room leaves (9 Dec 2026: the On-plan indicator at 311 × 346)', () => {
    // Beside, 311 − 200 − 24 = 87 is under the least ring; under it, the wrapped legend leaves 346 − 56 − 12 = 278.
    expect(donutLayout({ width: 311, height: 346 }, FOUR)).toEqual({
      size: 278,
      place: 'bottom',
      scale: 1,
      overflows: false,
    });
  });

  test('a tall room puts the legend under a ring up to its largest', () => {
    expect(donutLayout({ width: 447, height: 777 }, FOUR)).toEqual({
      size: DONUT_MAX_PX,
      place: 'bottom',
      scale: 1,
      overflows: false,
    });
  });

  test('a legend table taller than the room goes under the ring at Auto, both drawn smaller to keep the balanced ring', () => {
    // Under the ring the balanced ring and the line need 144 + 12 + 56 = 212 of 180: 0.84 (beside, the table's 218: 0.82). At 0.84 the room is
    // 214 tall: the ring takes 214 − 56 − 12 = 146.
    expect(donutLayout({ width: 700, height: 180 }, FOUR)).toEqual({
      size: 146,
      place: 'bottom',
      scale: 0.84,
      overflows: false,
    });
  });

  test('a room too short for a ring over its whole legend draws them smaller together, never cutting the legend', () => {
    // The balanced ring needs 212 of 100, under the least scale: the smaller least ring is taken. Under the ring it and the line need 64 + 12 + 56 = 132 of 100: drawn at 0.75 (beside, the table needs 218: 0.45).
    // At 0.75 the room is 440 × 133: the ring takes 133 − 56 − 12 = 65.
    expect(donutLayout({ width: 330, height: 100 }, FOUR)).toEqual({
      size: 65,
      place: 'bottom',
      scale: 0.75,
      overflows: false,
    });
  });

  test('9 Dec 2026: a widget 6 columns by 3 rows has 80 of height, too little even at the least scale: it scrolls', () => {
    const FIVE = { columnWidth: 200, columnHeight: 210, flowHeight: () => 99 };
    expect(donutLayout({ width: 333, height: 80 }, FIVE)).toEqual({
      size: DONUT_STACKED_MIN_PX,
      place: 'bottom',
      scale: DONUT_MIN_SCALE,
      overflows: true,
    });
  });

  test('9 Dec 2026: drawn smaller, a wrapped legend has more width and fewer lines: the scale is found with it rewrapped', () => {
    // 140 tall in two lines under 250 wide, 40 in one at 250 or more. Measured at the room's 205 only, it would be drawn at 150 / 216 ≈ 0.69;
    // at 0.82 or less it is 250 wide at its own scale, one line: the balanced ring needs 144 + 12 + 40 = 196 of 150 / 0.76 = 197.
    const rewraps = {
      columnWidth: 200,
      columnHeight: 210,
      flowHeight: (width: number) => (width >= 250 ? 40 : 140),
    };
    expect(donutLayout({ width: 205, height: 150 }, rewraps)).toMatchObject({
      place: 'bottom',
      scale: 0.76,
      overflows: false,
    });
  });

  test('9 Dec 2026: a narrow, short widget (3 × 3) that fits no layout puts its legend under the ring, scrolling down, not across', () => {
    const FIVE = { columnWidth: 200, columnHeight: 210, flowHeight: () => 160 };
    expect(donutLayout({ width: 142, height: 80 }, FIVE)).toMatchObject({
      place: 'bottom',
      overflows: true,
    });
  });

  test('9 Dec 2026: a legend at a set side taller than the room is drawn smaller with its ring, not cut off (8 × 4 at Left)', () => {
    const FIVE = { columnWidth: 200, columnHeight: 210, flowHeight: () => 60 };
    // At 0.8 the room is 576 × 212: the ring is as tall as that, the legend's 210 beside it.
    expect(donutLayout({ width: 461, height: 170 }, FIVE, 'start')).toEqual({
      size: 212,
      place: 'start',
      scale: 0.8,
      overflows: false,
    });
  });

  test('a set position is kept where it leaves room for the ring', () => {
    expect(donutLayout({ width: 800, height: 300 }, FOUR, 'top')).toEqual({
      size: 232,
      place: 'top',
      scale: 1,
      overflows: false,
    });
    expect(donutLayout({ width: 800, height: 300 }, FOUR, 'bottom')).toEqual({
      size: 232,
      place: 'bottom',
      scale: 1,
      overflows: false,
    });
    expect(donutLayout({ width: 800, height: 300 }, FOUR, 'start')).toEqual({
      size: 300,
      place: 'start',
      scale: 1,
      overflows: false,
    });
    expect(donutLayout({ width: 520, height: 600 }, FOUR, 'end')).toEqual({
      size: 296,
      place: 'end',
      scale: 1,
      overflows: false,
    });
  });

  test('a set side a little too narrow is kept, drawn smaller; one too narrow to read puts the legend under the ring', () => {
    // Beside, the balanced ring needs 200 + 24 + 144 = 368 of 311: 0.84. At 0.84 the room is 370 wide: the ring takes 370 − 224 = 146.
    expect(donutLayout({ width: 311, height: 346 }, FOUR, 'start')).toEqual({
      size: 146,
      place: 'start',
      scale: 0.84,
      overflows: false,
    });
    // 160 of 368, and of 320 with the smaller least ring, is under the least scale: under the ring, 160 wide.
    expect(donutLayout({ width: 160, height: 346 }, FOUR, 'start')).toEqual({
      size: 160,
      place: 'bottom',
      scale: 1,
      overflows: false,
    });
  });

  test('with its legend off, the ring alone fills the room', () => {
    expect(donutLayout({ width: 330, height: 440 }, null)).toEqual({
      size: 330,
      place: 'ring',
      scale: 1,
      overflows: false,
    });
    expect(donutLayout({ width: 800, height: 300 }, null, 'top')).toEqual({
      size: 300,
      place: 'ring',
      scale: 1,
      overflows: false,
    });
  });

  test('an unmeasured room is left as it is', () => {
    expect(donutLayout(null, FOUR)).toBeNull();
  });

  test('a drawing that still overflows is drawn a step smaller, and at the least scale overflows', () => {
    const fits = { size: 80, place: 'bottom' as const, scale: 0.91, overflows: false };
    expect(corrected(fits, 1)).toBe(fits);
    expect(corrected(fits, 0.96)).toEqual({ ...fits, scale: 0.87 });
    expect(corrected(fits, 0.6)).toEqual({ ...fits, scale: DONUT_MIN_SCALE, overflows: true });
    const alone = { size: 200, place: 'ring' as const, scale: 1, overflows: false };
    expect(corrected(alone, 0.5)).toBe(alone);
  });
});
