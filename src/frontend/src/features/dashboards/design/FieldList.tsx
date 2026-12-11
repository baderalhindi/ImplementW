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

/** One calculation a chip's menu offers. */
export interface CalculationOption<T extends string> {
  value: T;
  label: string;
}

/**
 * A chosen value's calculation as Power BI's (11 Dec 2026): a ⌄ on the value's chip opens the calculations its field and the visual take (Sum, Average,
 * Count (distinct) and the like), the one in force ticked. The menu is fixed to the window under the chip (`[data-menu-anchor]`) so the pane does not
 * clip it; arrow keys move between the calculations, Escape closes it.
 */
export function CalculationMenu<T extends string>({
  label,
  chosen,
  options,
  onChoose,
}: {
  /** The button's name, e.g. "Calculation of Budget". */
  label: string;
  chosen: T;
  options: readonly CalculationOption<T>[];
  onChoose: (value: T) => void;
}): ReactElement {
  const { open, setOpen, containerRef, buttonRef, menuId } = usePopover();
  const menuRef = useRef<HTMLUListElement>(null);
  useFloatingMenu(open, buttonRef, menuRef, setOpen);
  useEffect(() => {
    if (open) {
      menuRef.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
    }
  }, [open]);
  const moveFocus = (event: KeyboardEvent<HTMLUListElement>) => {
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
      <ul
        ref={menuRef}
        className="popover__menu calculation-menu__list"
        id={menuId}
        role="menu"
        aria-label={label}
        hidden={!open}
        onKeyDown={moveFocus}
      >
        {options.map((option) => (
          <li key={option.value} role="none">
            <button
              type="button"
              role="menuitemradio"
              aria-checked={option.value === chosen}
              data-value={option.value}
              className="popover__option calculation-menu__option"
              onClick={() => {
                setOpen(false);
                buttonRef.current?.focus();
                if (option.value !== chosen) {
                  onChoose(option.value);
                }
              }}
            >
              <span className="calculation-menu__tick" aria-hidden="true">
                {option.value === chosen ? '✓' : ''}
              </span>
              {option.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
