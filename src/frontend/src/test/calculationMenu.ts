import { within } from '@testing-library/react';
import { type UserEvent } from '@testing-library/user-event';

// The designer's chip menus (11 Dec 2026): the ⌄ on a value's chip, the calculations it lists by their codes, and, in a box of one value, the
// values it offers in the chip's place (`measure:<code>`, `field:<key>`).

/** The ⌄ buttons of the chips in a container, in the chips' order. */
export function calculationButtons(container: HTMLElement): HTMLButtonElement[] {
  return Array.from(container.querySelectorAll<HTMLButtonElement>('.calculation-menu__button'));
}

/** A chip's menu's choices in one part: its calculations, or the values it offers in the chip's place. */
function choicesIn(button: HTMLButtonElement, part: 'calculation' | 'values'): HTMLElement[] {
  const menu = document.getElementById(button.getAttribute('aria-controls') ?? '');
  return within(menu ?? document.body)
    .getAllByRole('menuitemradio', { hidden: true })
    .filter(
      (item) =>
        (item.closest('[data-section]')?.getAttribute('data-section') === 'calculation') ===
        (part === 'calculation'),
    );
}

async function codesIn(
  user: UserEvent,
  button: HTMLButtonElement,
  part: 'calculation' | 'values',
): Promise<string[]> {
  await user.click(button);
  const codes = choicesIn(button, part).map((item) => item.getAttribute('data-value') ?? '');
  await user.keyboard('{Escape}');
  return codes;
}

async function choose(
  user: UserEvent,
  button: HTMLButtonElement,
  part: 'calculation' | 'values',
  code: string,
): Promise<void> {
  await user.click(button);
  const item = choicesIn(button, part).find(
    (candidate) => candidate.getAttribute('data-value') === code,
  );
  if (item === undefined) {
    throw new Error(`The menu does not offer ${code}.`);
  }
  await user.click(item);
}

/** The calculations a chip's menu lists, by code, in its order; the menu is closed again after. */
export const calculationsOf = (user: UserEvent, button: HTMLButtonElement) =>
  codesIn(user, button, 'calculation');

/** The values a box of one value's menu offers in its place; the menu is closed again after. */
export const valuesOf = (user: UserEvent, button: HTMLButtonElement) =>
  codesIn(user, button, 'values');

/** Opens a chip's menu and picks a calculation by its code. */
export const chooseCalculation = (user: UserEvent, button: HTMLButtonElement, code: string) =>
  choose(user, button, 'calculation', code);

/** Opens a box of one value's menu and puts another value in its place. */
export const chooseValue = (user: UserEvent, button: HTMLButtonElement, value: string) =>
  choose(user, button, 'values', value);

/** A box of one value shows its chip (11 Dec 2026): presses the chip's × so the box shows its picker for another value. */
export async function replaceValueIn(user: UserEvent, box: HTMLElement): Promise<void> {
  const replace = box.querySelector<HTMLButtonElement>(
    '.designer-data__value .designer-data__remove',
  );
  if (replace !== null) {
    await user.click(replace);
  }
}
