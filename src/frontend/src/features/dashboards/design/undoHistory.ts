/**
 * The designer's undo history (9 Dec 2026, "Ctrl+Z goes steps back"): the states the design was in before each change, and the states undone
 * since, for redo. What is typed in quick succession (a title, one keystroke at a time) is one step.
 */
export interface UndoHistory<T> {
  readonly past: readonly T[];
  readonly present: T;
  readonly future: readonly T[];
  /** When the present state was last typed, in milliseconds; 0 when the next change starts a new step whatever its time. */
  readonly changedAt: number;
}

/** The steps kept: older ones are forgotten. */
export const MAX_UNDO_STEPS = 100;
/** Typing with pauses shorter than this is one step. */
export const STEP_GAP_MS = 1000;

export const historyOf = <T>(present: T): UndoHistory<T> => ({
  past: [],
  present,
  future: [],
  changedAt: 0,
});

/**
 * The history once the design is `next`: a new step holding the state before it, or, typed (`now`, 0 when it was not typed) close after the
 * last change typed, the same step; nothing to undo when `next` is the same design (`same`) as now, though it becomes the present one.
 */
export function recorded<T>(
  history: UndoHistory<T>,
  next: T,
  now: number,
  same: (a: T, b: T) => boolean,
): UndoHistory<T> {
  if (same(history.present, next)) {
    return { ...history, present: next };
  }
  const sameStep = now !== 0 && history.changedAt !== 0 && now - history.changedAt < STEP_GAP_MS;
  return {
    past: sameStep ? history.past : [...history.past, history.present].slice(-MAX_UNDO_STEPS),
    present: next,
    future: [],
    changedAt: now,
  };
}

/** The history one step back; unchanged when there is nothing to undo. */
export function undone<T>(history: UndoHistory<T>): UndoHistory<T> {
  const previous = history.past.at(-1);
  return previous === undefined
    ? history
    : {
        past: history.past.slice(0, -1),
        present: previous,
        future: [history.present, ...history.future],
        changedAt: 0,
      };
}

/** The history one step forward again; unchanged when nothing was undone. */
export function redone<T>(history: UndoHistory<T>): UndoHistory<T> {
  const next = history.future.at(0);
  return next === undefined
    ? history
    : {
        past: [...history.past, history.present],
        present: next,
        future: history.future.slice(1),
        changedAt: 0,
      };
}

/** Ctrl+Z (⌘Z on a Mac) undoes; Ctrl+Shift+Z (⌘⇧Z) and Ctrl+Y redo. By the key's place, so an Arabic keyboard layout works the same. */
export function historyKey(event: {
  code: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}): 'undo' | 'redo' | null {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) {
    return null;
  }
  if (event.code === 'KeyZ') {
    return event.shiftKey ? 'redo' : 'undo';
  }
  return event.code === 'KeyY' && !event.shiftKey ? 'redo' : null;
}
