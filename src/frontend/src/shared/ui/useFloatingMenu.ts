import { type RefObject, useLayoutEffect } from 'react';

/**
 * A row's menu is fixed to the viewport under its button, or under its `[data-menu-anchor]` ancestor (above it when there is no room below), so
 * the table's scrolling box does not clip it. Scrolling or resizing closes it rather than leaving it behind the row it belongs to.
 */
export function useFloatingMenu(
  active: boolean,
  buttonRef: RefObject<HTMLButtonElement | null>,
  menuRef: RefObject<HTMLElement | null>,
  setOpen: (open: boolean) => void,
): void {
  useLayoutEffect(() => {
    const button = buttonRef.current;
    const menu = menuRef.current;
    if (!active || button === null || menu === null) {
      return undefined;
    }
    const anchor = (
      button.closest('[data-menu-anchor], .row-action-group') ?? button
    ).getBoundingClientRect();
    const gap = 4;
    const height = menu.offsetHeight;
    const fitsBelow = anchor.bottom + gap + height <= window.innerHeight;
    const rtl = getComputedStyle(button).direction === 'rtl';
    menu.style.position = 'fixed';
    const px = (value: number): string => `${String(value)}px`;
    menu.style.top = px(fitsBelow ? anchor.bottom + gap : Math.max(gap, anchor.top - gap - height));
    // It opens from the button's edge toward the reading start (to the left in English, to the right in Arabic), and is pushed back inside
    // the window when that would cross its edge: on a phone the button may sit mid-screen (21 Nov 2026, the Home banner's More in Arabic).
    const room = window.innerWidth - 2 * gap;
    const width = Math.min(menu.offsetWidth, room);
    const preferred = rtl ? anchor.left : anchor.right - width;
    menu.style.maxInlineSize = px(room);
    menu.style.left = px(Math.min(Math.max(gap, preferred), window.innerWidth - gap - width));
    menu.style.right = 'auto';
    const close = (): void => {
      setOpen(false);
    };
    // A long menu scrolls within itself without closing.
    const closeUnlessWithin = (event: Event): void => {
      if (!(event.target instanceof Node && menu.contains(event.target))) {
        setOpen(false);
      }
    };
    window.addEventListener('resize', close);
    window.addEventListener('scroll', closeUnlessWithin, true);
    return () => {
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', closeUnlessWithin, true);
      menu.removeAttribute('style');
    };
  }, [active, buttonRef, menuRef, setOpen]);
}
