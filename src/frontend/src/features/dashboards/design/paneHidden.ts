// Whether the designer's side pane (gallery and properties) is folded to a strip: remembered on this device, as the rail's collapse is.

const PANE_HIDDEN_KEY = 'pmplatform.designer.paneHidden';

export function readPaneHidden(): boolean {
  try {
    return window.localStorage.getItem(PANE_HIDDEN_KEY) === 'true';
  } catch {
    return false;
  }
}

export function writePaneHidden(hidden: boolean): void {
  try {
    window.localStorage.setItem(PANE_HIDDEN_KEY, String(hidden));
  } catch {
    // A blocked store only forgets the choice.
  }
}
