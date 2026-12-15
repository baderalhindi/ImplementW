import { type TranslationKey } from '@/shared/i18n/i18n.ts';

import {
  type DisplayUnits,
  type FieldDescriptor,
  type FieldType,
  type FigureFormat,
  type FigureFormatStyle,
  type TableColumn,
  type Visual,
} from './designApi.ts';

// A figure's format (13 Dec 2026, docs/architecture/dashboard-designer-figure-format.md; as Power BI's Format): how a visual writes one of its
// figures — its style (whole number, decimal number, percentage, currency), its decimal places and its display units. The API stores the choice
// and calculates nothing differently for it (PortfolioDesignService.FormatsOf); this module holds which figure a format is for, what becomes of
// it when the visual changes, and the writing itself.

type Translate = (key: TranslationKey, params?: Record<string, string | number>) => string;

/** The most decimal places a figure is written with: the API calculates an average, a median and a share to two. */
export const MAX_DECIMALS = 2;

/** The styles, in the order the designer lists them after Automatic. */
export const FORMAT_STYLES: readonly FigureFormatStyle[] = [
  'WHOLE_NUMBER',
  'DECIMAL_NUMBER',
  'PERCENT',
  'CURRENCY',
];

/** The display units, in the order the designer lists them after Auto. */
export const DISPLAY_UNITS: readonly DisplayUnits[] = ['NONE', 'THOUSANDS', 'MILLIONS', 'BILLIONS'];

/** The decimal places a style writes when none are chosen: a decimal number and an amount two, a percentage one, as the platform writes it. */
export const OWN_DECIMALS: Record<FigureFormatStyle, number> = {
  WHOLE_NUMBER: 0,
  DECIMAL_NUMBER: 2,
  PERCENT: 1,
  CURRENCY: 2,
};

/** What a format sets, apart from the figure it is for. All null is Automatic: the figure is written as its type says. */
export interface FormatChoice {
  style: FigureFormatStyle | null;
  decimals: number | null;
  units: DisplayUnits | null;
}

export const AUTOMATIC: FormatChoice = { style: null, decimals: null, units: null };

export function isAutomatic(choice: FormatChoice): boolean {
  return choice.style === null && choice.decimals === null && choice.units === null;
}

/** Whether a style takes decimal places: every one but a whole number; so does a figure written as its type says. */
export function takesDecimals(style: FigureFormatStyle | null): boolean {
  return style !== 'WHOLE_NUMBER';
}

/** Whether a style counts its number in display units: a whole number, a decimal number and an amount. */
export function takesUnits(style: FigureFormatStyle | null): boolean {
  return style === 'WHOLE_NUMBER' || style === 'DECIMAL_NUMBER' || style === 'CURRENCY';
}

/** A choice as its style takes it (the API's rules): no decimal places on a whole number, the places within 0 to 2, units only where the style counts in them. */
export function fitted(choice: FormatChoice): FormatChoice {
  return {
    style: choice.style,
    decimals:
      choice.decimals === null || !takesDecimals(choice.style)
        ? null
        : Math.min(MAX_DECIMALS, Math.max(0, Math.trunc(choice.decimals))),
    units: takesUnits(choice.style) ? choice.units : null,
  };
}

type Figures = Pick<Visual, 'visualType' | 'columns' | 'values' | 'measures'>;

/**
 * A visual's figures as table columns name them, in the API's order (PortfolioDesignService.FiguresOf): a column table's columns, else its field
 * values, else its Portfolio figures. A table's column and a chart's value of the same field and calculation are the same figure.
 */
export function figuresOf(visual: Figures): TableColumn[] {
  if (visual.visualType === 'TABLE' && (visual.columns?.length ?? 0) > 0) {
    return visual.columns ?? [];
  }
  const values = visual.values ?? [];
  return values.length > 0
    ? values.map((value) => ({ kind: 'FIELD', key: value.field, aggregation: value.aggregation }))
    : visual.measures.map((measure) => ({ kind: 'MEASURE', key: measure, aggregation: null }));
}

export function sameFigure(a: TableColumn, b: TableColumn): boolean {
  return a.kind === b.kind && a.key === b.key && a.aggregation === b.aggregation;
}

/** The format of one of a visual's figures, as its style takes it; Automatic when it has none. */
export function formatOf(
  visual: { readonly formats?: readonly FigureFormat[] | null | undefined },
  figure: TableColumn | undefined,
): FormatChoice {
  const format =
    figure === undefined
      ? undefined
      : visual.formats?.find((one) => sameFigure(one.figure, figure));
  return format === undefined
    ? AUTOMATIC
    : fitted({
        style: format.style ?? null,
        decimals: format.decimals ?? null,
        units: format.units ?? null,
      });
}

/** The format of a visual's figure at `index` of its figures (`figuresOf`): a chart's value or measure in the order it draws them. */
export function formatAt(visual: Figures & Pick<Visual, 'formats'>, index: number): FormatChoice {
  return formatOf(visual, figuresOf(visual)[index]);
}

/** A figure's format as the API carries it: the figure, and only what the choice sets. */
function entry(figure: TableColumn, choice: FormatChoice): FigureFormat {
  return {
    figure: { kind: figure.kind, key: figure.key, aggregation: figure.aggregation },
    ...(choice.style === null ? {} : { style: choice.style }),
    ...(choice.decimals === null ? {} : { decimals: choice.decimals }),
    ...(choice.units === null ? {} : { units: choice.units }),
  };
}

/** A visual with `figure` written as `choice` says; Automatic takes its format away. */
export function withFormat<T extends Visual>(
  visual: T,
  figure: TableColumn,
  choice: FormatChoice,
): T {
  const set = fitted(choice);
  const others = (visual.formats ?? []).filter((one) => !sameFigure(one.figure, figure));
  const formats = isAutomatic(set) ? others : [...others, entry(figure, set)];
  return { ...visual, formats: formats.length === 0 ? null : formats };
}

/**
 * A visual's formats as they are compared and sent: those of the figures it draws that set something, in its figures' order, each with only
 * what it sets; null when none, so a design saved before reads back equal. A format left for a figure the visual no longer draws is not sent.
 */
export function sentFormats(visual: Figures & Pick<Visual, 'formats'>): FigureFormat[] | null {
  if ((visual.formats?.length ?? 0) === 0) {
    return null;
  }
  const sent = figuresOf(visual).flatMap((figure) => {
    const choice = formatOf(visual, figure);
    return isAutomatic(choice) ? [] : [entry(figure, choice)];
  });
  return sent.length === 0 ? null : sent;
}

/** What a figure's calculation makes of its field, whatever the field's type: a count, a share of yeses, or a number of the field's own type. */
function numberKind(figure: TableColumn): 'COUNT' | 'SHARE' | 'OWN' {
  switch (figure.aggregation) {
    case 'COUNT':
    case 'COUNT_DISTINCT':
    case 'COUNT_TRUE':
      return 'COUNT';
    case 'SHARE_TRUE':
      return 'SHARE';
    default:
      return 'OWN';
  }
}

/**
 * A visual after a change from `before`, each format still with its figure: kept while the visual draws the figure (a table's column and a
 * chart's value are the same figure), moved with a figure whose calculation changed in place to another of the same kind (a sum to an average,
 * a count to a distinct count), and dropped once its figure is gone or became another kind of number (a sum to a count, a count of yeses to
 * their share).
 */
export function withFormatsKept<T extends Visual>(before: Visual, after: T): T {
  const formats = after.formats ?? [];
  if (formats.length === 0) {
    return after;
  }
  const was = figuresOf(before);
  const now = figuresOf(after);
  const kept = formats.flatMap((format): FigureFormat[] => {
    if (now.some((figure) => sameFigure(figure, format.figure))) {
      return [format];
    }
    const at = was.findIndex((figure) => sameFigure(figure, format.figure));
    const inPlace = at >= 0 && was.length === now.length ? now[at] : undefined;
    if (inPlace === undefined) {
      return [];
    }
    const recalculated =
      inPlace.kind === format.figure.kind &&
      inPlace.key === format.figure.key &&
      numberKind(inPlace) === numberKind(format.figure);
    return recalculated && !formats.some((other) => sameFigure(other.figure, inPlace))
      ? [{ ...format, figure: inPlace }]
      : [];
  });
  return kept.length === formats.length && kept.every((format, index) => format === formats[index])
    ? after
    : { ...after, formats: kept.length === 0 ? null : kept };
}

/** The field types whose values are numbers. */
const NUMBER_TYPES: ReadonlySet<FieldType> = new Set(['COUNT', 'PERCENT', 'DAYS', 'SAR']);

/**
 * Whether a figure is a number, so that it takes a format: a count or a yes share of anything, a Portfolio figure other than the on-plan
 * indicator, and a field whose type is a number. A date, a status, a name and a project attribute take none.
 */
export function takesFormat(figure: TableColumn, fields: readonly FieldDescriptor[]): boolean {
  if (numberKind(figure) !== 'OWN') {
    return true;
  }
  switch (figure.kind) {
    case 'MEASURE':
      return figure.key !== 'ON_PLAN';
    case 'DIMENSION':
      return false;
    case 'FIELD': {
      const type = fields.find((field) => field.key === figure.key)?.type;
      return type !== undefined && NUMBER_TYPES.has(type);
    }
  }
}

/** What a figure counts, which is how it reads without a style: a number, a percentage, an amount in riyals, days, or points ahead or behind. */
export type FigureUnit = 'NUMBER' | 'PERCENT' | 'SAR' | 'DAYS' | 'POINTS';

const FIXED = [0, 1, 2].map(
  (places) =>
    new Intl.NumberFormat('en', { minimumFractionDigits: places, maximumFractionDigits: places }),
);

/**
 * `value` with exactly `places` decimal places (0 to 2) and thousands separators, in Latin digits in both languages (TASK-032 D-5). It is
 * rounded half away from zero on its decimal form, as the API rounds, not on its binary one: 2.675 reads 2.68. A figure that rounds to zero
 * carries no minus sign.
 */
export function fixedNumber(value: number, places: number): string {
  const format = FIXED[Math.min(MAX_DECIMALS, Math.max(0, Math.trunc(places)))] ?? FIXED[0];
  const text = format?.format(String(value) as `${number}`) ?? String(value);
  return /^-0(\.0+)?$/.test(text) ? text.slice(1) : text;
}

const SCALE: Record<DisplayUnits, number> = {
  NONE: 1,
  THOUSANDS: 1e3,
  MILLIONS: 1e6,
  BILLIONS: 1e9,
};

/** The units a figure is counted in: the chosen ones, else billions or millions from a million up, as the platform writes its amounts. */
function unitsFor(value: number, units: DisplayUnits | null): DisplayUnits {
  if (units !== null) {
    return units;
  }
  const size = Math.abs(value);
  return size >= SCALE.BILLIONS ? 'BILLIONS' : size >= SCALE.MILLIONS ? 'MILLIONS' : 'NONE';
}

const AMOUNT_WORDS = {
  NONE: 'common.money.sar',
  THOUSANDS: 'common.money.thousand',
  MILLIONS: 'common.money.million',
  BILLIONS: 'common.money.billion',
} as const satisfies Record<DisplayUnits, TranslationKey>;

const NUMBER_WORDS = {
  THOUSANDS: 'dashboards.units.thousand',
  MILLIONS: 'dashboards.units.million',
  BILLIONS: 'dashboards.units.billion',
} as const satisfies Record<Exclude<DisplayUnits, 'NONE'>, TranslationKey>;

/** "64.55 billion SAR", "512,300.17 SAR": an amount in riyals, in `units`. */
function amount(value: number, places: number, units: DisplayUnits | null, t: Translate): string {
  const counted = unitsFor(value, units);
  return t(AMOUNT_WORDS[counted], { amount: fixedNumber(value / SCALE[counted], places) });
}

/** "1,234.50", "2.50 million": a number, in `units`. */
function number(value: number, places: number, units: DisplayUnits | null, t: Translate): string {
  const counted = unitsFor(value, units);
  const text = fixedNumber(value / SCALE[counted], places);
  return counted === 'NONE' ? text : t(NUMBER_WORDS[counted], { value: text });
}

/**
 * A figure as its format writes it. A style dresses the number whatever it counts: a whole or decimal number bare, a percentage with its sign
 * (never multiplied: the platform's percentages are 0 to 100 already), an amount in riyals. With no style the figure keeps its type's dress —
 * an amount, a percentage, days, ± points — and takes the decimal places alone. Not for an Automatic format, which each caller writes as before.
 */
export function writtenFigure(
  value: number,
  unit: FigureUnit,
  choice: FormatChoice,
  t: Translate,
): string {
  const { style, decimals, units } = fitted(choice);
  switch (style) {
    case 'WHOLE_NUMBER':
    case 'DECIMAL_NUMBER':
      return number(value, decimals ?? OWN_DECIMALS[style], units, t);
    case 'PERCENT':
      return `${fixedNumber(value, decimals ?? OWN_DECIMALS.PERCENT)}%`;
    case 'CURRENCY':
      return amount(value, decimals ?? OWN_DECIMALS.CURRENCY, units, t);
    case null: {
      const places = decimals ?? 0;
      const text = fixedNumber(value, places);
      switch (unit) {
        case 'SAR':
          return amount(value, places, null, t);
        case 'PERCENT':
          return `${text}%`;
        case 'DAYS':
          return t('dashboards.units.days', { value: text });
        case 'POINTS':
          return t('projects.followUp.gapValue', {
            points: value > 0 && Number(text.replaceAll(',', '')) > 0 ? `+${text}` : text,
          });
        case 'NUMBER':
          return text;
      }
    }
  }
}

/**
 * What a figure reads as beside others on one value axis: its style's kind whatever it counts (a count styled as a percentage reads as a
 * percentage), else what it counts (`unit`). Decimal places and display units alone do not set two figures apart: the axis is written by the
 * first one's format.
 */
export function readsAs(unit: string, choice: FormatChoice): string {
  switch (choice.style) {
    case 'WHOLE_NUMBER':
    case 'DECIMAL_NUMBER':
      return 'NUMBER';
    case 'PERCENT':
      return 'PERCENT';
    case 'CURRENCY':
      return 'SAR';
    case null:
      return unit;
  }
}
