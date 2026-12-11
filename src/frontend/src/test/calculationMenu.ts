import { within } from '@testing-library/react';
import { type UserEvent } from '@testing-library/user-event';

// The designer's calculation menus (11 Dec 2026): the ⌄ on a value's chip and the calculations it lists, by their codes.

/** The ⌄ buttons of the chips in a container, in the chips' order. */
export function calculationButtons(container: HTMLElement): HTMLButtonElement[] {
  return Array.from(container.querySelectorAll<HTMLButtonElement>('.calculation-menu__button'));
}

/** The calculations a chip's menu lists, by code, in its order; the menu is closed again after. */
export async function calculationsOf(
  user: UserEvent,
  button: HTMLButtonElement,
): Promise<string[]> {
  await user.click(button);
  const menu = document.getElementById(button.getAttribute('aria-controls') ?? '');
  const codes = within(menu ?? document.body)
    .getAllByRole('menuitemradio')
    .map((item) => item.getAttribute('data-value') ?? '');
  await user.keyboard('{Escape}');
  return codes;
}

/** The calculation a chip's menu has ticked. */
export function chosenCalculation(button: HTMLButtonElement): string | null {
  const menu = document.getElementById(button.getAttribute('aria-controls') ?? '');
  return menu?.querySelector('[aria-checked="true"]')?.getAttribute('data-value') ?? null;
}

/** Opens a chip's menu and picks a calculation by its code. */
export async function chooseCalculation(
  user: UserEvent,
  button: HTMLButtonElement,
  code: string,
): Promise<void> {
  await user.click(button);
  const menu = document.getElementById(button.getAttribute('aria-controls') ?? '');
  const item = within(menu ?? document.body)
    .getAllByRole('menuitemradio', { hidden: true })
    .find((candidate) => candidate.getAttribute('data-value') === code);
  if (item === undefined) {
    throw new Error(`The menu does not offer ${code}.`);
  }
  await user.click(item);
}

/** A box of one value shows its chip (11 Dec 2026): presses the chip's × so the box shows its picker for another value. */
export async function replaceValueIn(user: UserEvent, box: HTMLElement): Promise<void> {
  const replace = box.querySelector<HTMLButtonElement>(
    '.designer-data__value .designer-data__remove',
  );
  if (replace !== null) {
    await user.click(replace);
  }
}
