import { type KeyboardEvent, type ReactElement, useEffect, useId, useRef } from 'react';

import { useFloatingMenu } from '@/shared/ui/useFloatingMenu.ts';
import { usePopover } from '@/shared/ui/usePopover.ts';

// The Data panel's field list parts (TASK-112): a source's group that opens and closes, a ticked row, and a remove button.

/** A source's fields under a heading that opens and closes them, with how many of them are chosen. */
export function FieldGroup({
  name,
  hint,
  chosen,
  open,
  onToggle,
  children,
}: {
  name: string;
  /** A word beside the name: "over time" for the published history's fields. */
  hint: string | null;
  chosen: number;
  open: boolean;
  onToggle: () => void;
  children: ReactElement[];
}): ReactElement {
  const id = useId();
  return (
    <div className="designer-data__group">
      <button
        type="button"
        className="designer-data__group-head"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
      >
        <span className="designer-data__chevron" aria-hidden="true" />
        <span className="designer-data__group-name">{name}</span>
        {hint !== null && <span className="designer-data__over-time">{hint}</span>}
        {chosen > 0 && <span className="designer-data__count">{chosen}</span>}
      </button>
      {open && (
        <ul id={id} className="designer-data__fields">
          {children}
        </ul>
      )}
    </div>
  );
}

export function FieldRow({
  name,
  hint,
  checked,
  disabled,
  onChange,
}: {
  name: string;
  hint: string | null;
  checked: boolean;
  disabled: boolean;
  onChange: (on: boolean) => void;
}): ReactElement {
  return (
    <li>
      <label className="designer-data__field">
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(event) => {
            onChange(event.target.checked);
          }}
        />
        <span className="designer-data__field-name" dir="auto">
          {name}
        </span>
        {hint !== null && <span className="designer-data__type">{hint}</span>}
      </label>
    </li>
  );
}

export function RemoveButton({
  label,
  disabled,
  onClick,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
}): ReactElement {
  return (
    <button
      type="button"
      className="designer-data__remove"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
  );
}

/** One choice a chip's menu offers: a calculation, or a value to put in the chip's place. */
export interface CalculationOption<T extends string> {
  value: T;
  label: string;
}

/** A part of a chip's menu under its own heading (or none): its choices, the one in force, and what picking one does. */
export interface ChipMenuSection {
  /** `calculation`, or a value part (`figures`, a source's code). */
  key: string;
  heading: string | null;
  options: readonly CalculationOption<string>[];
  chosen: string | null;
  onChoose: (value: string) => void;
}

/**
 * The ⌄ on a value's chip, as Power BI's field wells (11 Dec 2026): a menu of the calculations the value's field and the visual take, the one in force
 * ticked; in a box of one value, also the values to put in its place, each under its source. The menu is fixed to the window under the chip
 * (`[data-menu-anchor]`) so the pane does not clip it, and scrolls when long; arrow keys move, Escape closes it.
 */
export function ChipMenu({
  label,
  sections,
}: {
  /** The button's name, e.g. "Calculation of Budget". */
  label: string;
  sections: readonly ChipMenuSection[];
}): ReactElement {
  const { open, setOpen, containerRef, buttonRef, menuId } = usePopover();
  const menuRef = useRef<HTMLDivElement>(null);
  useFloatingMenu(open, buttonRef, menuRef, setOpen);
  useEffect(() => {
    if (open) {
      menuRef.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
    }
  }, [open]);
  const moveFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    const items = [
      ...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? []),
    ];
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (step !== 0 && items.length > 0) {
      event.preventDefault();
      items[(at + step + items.length) % items.length]?.focus();
    }
  };
  return (
    <div className="popover calculation-menu" ref={containerRef}>
      <button
        ref={buttonRef}
        type="button"
        className="calculation-menu__button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => {
          setOpen((current) => !current);
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      <div
        ref={menuRef}
        className="popover__menu calculation-menu__list"
        id={menuId}
        role="menu"
        aria-label={label}
        hidden={!open}
        onKeyDown={moveFocus}
      >
        {sections.map((section) => (
          <div
            key={section.key}
            role="group"
            aria-label={section.heading ?? undefined}
            className="calculation-menu__section"
            data-section={section.key}
          >
            {section.heading !== null && (
              <div className="calculation-menu__heading" aria-hidden="true">
                {section.heading}
              </div>
            )}
            {section.options.map((option) => (
              <button
                key={option.value}
                type="button"
                role="menuitemradio"
                aria-checked={option.value === section.chosen}
                data-value={option.value}
                className="popover__option calculation-menu__option"
                onClick={() => {
                  setOpen(false);
                  buttonRef.current?.focus();
                  if (option.value !== section.chosen) {
                    section.onChoose(option.value);
                  }
                }}
              >
                <span className="calculation-menu__tick" aria-hidden="true">
                  {option.value === section.chosen ? '✓' : ''}
                </span>
                {option.label}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** A chip's menu of its calculations only: a value in a box of several, or a table column. */
export function CalculationMenu<T extends string>({
  label,
  chosen,
  options,
  onChoose,
}: {
  label: string;
  chosen: T;
  options: readonly CalculationOption<T>[];
  onChoose: (value: T) => void;
}): ReactElement {
  return (
    <ChipMenu
      label={label}
      sections={[
        {
          key: 'calculation',
          heading: null,
          options,
          chosen,
          onChoose: (value) => {
            onChoose(value as T);
          },
        },
      ]}
    />
  );
}
