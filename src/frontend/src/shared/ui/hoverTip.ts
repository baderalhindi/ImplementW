/**
 * One tooltip for every chart and figure (1 Dec 2026: "I need the hover information on all visuals"): an element names what it shows in
 * `data-tip-*` attributes (`hoverTip`), and the one layer the shell mounts shows it beside the pointer, or beside the element when it takes the
 * keyboard's focus. The tooltip repeats what is on the page or in the element's accessible name, so it is hidden from a screen reader.
 */
export interface HoverTipContent {
  /** What the mark is: its group, value or level. */
  name: string;
  /** Its figure, as the chart formats it. */
  figure?: string | undefined;
  /** A further line: its share, how many projects it counts. */
  detail?: string | undefined;
  /** Its colour in the chart, shown as a key before its name. */
  color?: string | undefined;
}

/** The attributes that give an element its tooltip. */
export function hoverTip(content: HoverTipContent): Record<string, string> {
  const attributes: Record<string, string> = { 'data-tip': content.name };
  if (content.figure !== undefined && content.figure !== '') {
    attributes['data-tip-figure'] = content.figure;
  }
  if (content.detail !== undefined && content.detail !== '') {
    attributes['data-tip-detail'] = content.detail;
  }
  if (content.color !== undefined) {
    attributes['data-tip-color'] = content.color;
  }
  return attributes;
}

/** A tooltip of one line, or none: for a link or figure whose words need only a hint added (how many projects it opens, its full figure). */
export function hintTip(hint: string | undefined): Record<string, string> {
  return hint === undefined || hint === '' ? {} : hoverTip({ name: hint });
}
