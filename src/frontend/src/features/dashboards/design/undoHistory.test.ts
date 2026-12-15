import { describe, expect, test } from 'vitest';

import {
  historyKey,
  historyOf,
  MAX_UNDO_STEPS,
  recorded,
  redone,
  STEP_GAP_MS,
  undone,
} from './undoHistory.ts';

const same = (a: number, b: number) => a === b;

describe('the undo history', () => {
  test('each change is a step; undo goes back one at a time and redo forward again', () => {
    let history = historyOf(1);
    history = recorded(history, 2, 0, same);
    history = recorded(history, 3, 0, same);
    expect(history.past).toEqual([1, 2]);

    history = undone(history);
    expect(history.present).toBe(2);
    history = undone(history);
    expect(history.present).toBe(1);
    // Nothing more to undo.
    expect(undone(history)).toBe(history);

    history = redone(history);
    expect(history.present).toBe(2);
    expect(history.future).toEqual([3]);
  });

  test('a change after an undo forgets what was undone', () => {
    const history = recorded(undone(recorded(historyOf(1), 2, 0, same)), 5, 0, same);
    expect(history.past).toEqual([1]);
    expect(history.future).toEqual([]);
    expect(redone(history)).toBe(history);
  });

  test('the same design again is no step', () => {
    const history = recorded(historyOf(1), 1, 0, same);
    expect(history.past).toEqual([]);
  });

  test('typing with short pauses is one step; a longer pause starts another', () => {
    let history = historyOf(1);
    history = recorded(history, 2, 10_000, same);
    history = recorded(history, 3, 10_000 + STEP_GAP_MS - 1, same);
    expect(history.past).toEqual([1]);
    history = recorded(history, 4, 10_000 + 3 * STEP_GAP_MS, same);
    expect(history.past).toEqual([1, 3]);
    // A change not typed is a step of its own, however soon.
    history = recorded(history, 5, 0, same);
    expect(history.past).toEqual([1, 3, 4]);
  });

  test(`keeps the last ${String(MAX_UNDO_STEPS)} steps`, () => {
    let history = historyOf(0);
    for (let value = 1; value <= MAX_UNDO_STEPS + 5; value += 1) {
      history = recorded(history, value, 0, same);
    }
    expect(history.past).toHaveLength(MAX_UNDO_STEPS);
    expect(history.past[0]).toBe(5);
  });
});

describe('the undo keys', () => {
  const key = (code: string, held: Partial<Record<'ctrl' | 'meta' | 'shift' | 'alt', boolean>>) =>
    historyKey({
      code,
      ctrlKey: held.ctrl === true,
      metaKey: held.meta === true,
      shiftKey: held.shift === true,
      altKey: held.alt === true,
    });

  test('Ctrl+Z or ⌘Z undoes; with Shift, or Ctrl+Y, redoes', () => {
    expect(key('KeyZ', { ctrl: true })).toBe('undo');
    expect(key('KeyZ', { meta: true })).toBe('undo');
    expect(key('KeyZ', { ctrl: true, shift: true })).toBe('redo');
    expect(key('KeyZ', { meta: true, shift: true })).toBe('redo');
    expect(key('KeyY', { ctrl: true })).toBe('redo');
  });

  test('Z alone, Alt held, or another key does nothing', () => {
    expect(key('KeyZ', {})).toBeNull();
    expect(key('KeyZ', { ctrl: true, alt: true })).toBeNull();
    expect(key('KeyX', { ctrl: true })).toBeNull();
    expect(key('KeyY', { ctrl: true, shift: true })).toBeNull();
  });
});
