import { type VisualResult } from './designApi.ts';
import { hasColumns } from './tableColumns.ts';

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
