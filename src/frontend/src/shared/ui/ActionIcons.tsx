import { type ReactElement } from 'react';

// The icons of a page's icon-only actions (2 Dec 2026): drawn in the text colour, hidden from a screen reader, which reads the button's name.

function Icon({ children }: { children: ReactElement | ReactElement[] }): ReactElement {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

/** Two arrows round a circle: read the figures again. */
export function RefreshIcon(): ReactElement {
  return (
    <Icon>
      <path d="M20 11a8 8 0 0 0-14.5-4.6L4 8" />
      <path d="M4 3.5V8h4.5" />
      <path d="M4 13a8 8 0 0 0 14.5 4.6L20 16" />
      <path d="M20 20.5V16h-4.5" />
    </Icon>
  );
}

/** A grid of boxes with a pencil over it: design the dashboard's layout. */
export function DesignIcon(): ReactElement {
  return (
    <Icon>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="5" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <path d="M14.5 20.5 15 17l5-5a1.4 1.4 0 0 1 2 2l-5 5z" />
    </Icon>
  );
}

/** A chevron along the reading direction (towards the end, or back to the start): hide or show a side pane. Mirror it in Arabic. */
export function ChevronIcon({ towards }: { towards: 'start' | 'end' }): ReactElement {
  return (
    <Icon>
      <path d={towards === 'end' ? 'M9 5l7 7-7 7' : 'M15 5l-7 7 7 7'} />
    </Icon>
  );
}

/** An arrow turning back: undo the last change. */
export function UndoIcon(): ReactElement {
  return (
    <Icon>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </Icon>
  );
}

/** An arrow turning forward: redo the change undone. */
export function RedoIcon(): ReactElement {
  return (
    <Icon>
      <path d="m15 14 5-5-5-5" />
      <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
    </Icon>
  );
}
