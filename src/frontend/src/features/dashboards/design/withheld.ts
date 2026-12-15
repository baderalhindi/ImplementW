import { childrenOf, isContainer, type Nestable, withoutEmptyInnerRows } from './containers.ts';
import { type Visual, type VisualResult } from './designApi.ts';
import { hasColumns } from './tableColumns.ts';
import { placeKey, widenedIntoHidden, withoutEmptyRows } from './visuals.ts';

/**
 * Whether the caller may not see a visual's figures (a visual drawing figures, not a section or a text box): the API sends no groups without the
 * grouping's permission, no table for a column table the caller may not see, and only empty values for the value without the amounts permission.
 * The dashboard leaves such a visual out; the designer says it is hidden from the caller (12 Dec 2026), never "No data".
 */
export function isWithheld(visual: VisualResult): boolean {
  return (
    visual.groups === null ||
    (hasColumns(visual) && (visual.table === null || visual.table === undefined)) ||
    (visual.measures.length > 0 &&
      visual.measures.every((measure) => measure === 'VALUE_SAR') &&
      visual.groups.every((group) => group.values.every((value) => value === null)))
  );
}

/**
 * One page's visuals as the caller sees them (the dashboard's rule, 28 Nov 2026): those `isShown` refuses left out, a container keeping the
 * children it shows (one with none left is left out), the room a left-out visual had given to the visuals left in its row, and the rows left
 * empty taken out.
 */
export function shownOnPage<T extends Nestable<T> & Visual>(
  visuals: T[],
  isShown: (visual: T) => boolean,
): T[] {
  const visible = visuals.flatMap((visual) => {
    if (!isContainer(visual)) {
      return isShown(visual) ? [visual] : [];
    }
    const children = childrenOf(visual).filter(isShown);
    return children.length === 0 ? [] : [withoutEmptyInnerRows(visual, children)];
  });
  const hidden = visuals.filter(
    (visual) => !visible.some((kept) => placeKey(kept) === placeKey(visual)),
  );
  return withoutEmptyRows(widenedIntoHidden(visible, hidden));
}
