# Dashboard designer: a figure's number format (TASK-112, 13 Dec 2026)

The user asked for every visual, cards included, to offer how its numbers are written: as a currency, a percentage, a whole number or a
decimal number, and with how many decimal places. This is Power BI's Format for a value. It extends
[dashboard-designer-data-fields.md](dashboard-designer-data-fields.md), [dashboard-designer-power-table.md](dashboard-designer-power-table.md)
and [dashboard-designer-calculation-menu.md](dashboard-designer-calculation-menu.md).

A format changes how a figure is written and nothing else. The API stores it and returns it; it calculates, ranks, filters and masks every
figure exactly as before.

## 1. Contract

A visual gains `formats`, in `PUT /portfolio-insights/design`, `POST /portfolio-insights/design/preview` and every design response:

```json
"formats": [
  { "figure": { "kind": "MEASURE", "key": "VALUE_SAR", "aggregation": null }, "style": "CURRENCY", "decimals": 2, "units": "MILLIONS" },
  { "figure": { "kind": "FIELD", "key": "UPDATE_REQUEST.ON_TIME", "aggregation": "SHARE_TRUE" }, "style": "PERCENT", "decimals": 0 }
]
```

| Property | Values | Left out (null) means |
| --- | --- | --- |
| `figure` | The figure the format is for, named as a table column (§2). Required. | |
| `style` | `WHOLE_NUMBER`, `DECIMAL_NUMBER`, `PERCENT`, `CURRENCY` | Automatic: the figure is written as its type says |
| `decimals` | 0, 1 or 2 | The style's own: a decimal number and a currency 2, a percentage 1. Automatic keeps the type's own places |
| `units` | `NONE`, `THOUSANDS`, `MILLIONS`, `BILLIONS` | Auto: a million or more is written in millions or billions |

`formats` is absent or null on a visual with no format, so a design saved before this change reads back and compares equal.

Rules. A refused design is 422 `PROJECT_PORTFOLIO_DESIGN_INVALID` with the path under `visuals[i]`; a format with no figure is the request's
own 400 `VALIDATION_FAILED`.

| Path | Code | When |
| --- | --- | --- |
| `formats` | `OUTSIDE_RANGE` | More than 12 formats (a table's most columns) |
| `formats[j]` | `REQUIRED` (the 400) | No `figure`, or a figure with no `kind` or `key` |
| `formats[j].figure` | `NOT_ALLOWED` | An unknown `kind` |
| `formats[j]` | `DUPLICATE` | The same figure as an earlier format |
| `formats[j].style` | `NOT_ALLOWED` | An unknown style |
| `formats[j].decimals` | `OUTSIDE_RANGE` | Below 0 or above 2 |
| `formats[j].decimals` | `NOT_ALLOWED` | Decimal places on a `WHOLE_NUMBER` |
| `formats[j].units` | `NOT_ALLOWED` | Unknown units, or units with `PERCENT` or with no style |

A format whose figure the visual does not draw is not an error. It is dropped on save (`PortfolioDesignService.FormatsOf`), as is a format
that sets nothing, so taking a figure off a visual never leaves a design that cannot be saved.

Storage: inside the visual's existing `data_fields` JSON (`{"formats":[…]}` beside the other keys). No migration and no new column. The
OpenAPI snapshot gains `PortfolioFigureFormat`, `PortfolioFigureFormatRequest`, `PortfolioFigureFormatStyle` and `PortfolioDisplayUnits`.

## 2. Which figure a format is for

A format names its figure by identity, not by position, so reordering a table's columns or a chart's values cannot move a format onto
another figure.

| Visual | Its figures (`FiguresOf`, `figuresOf`) | Named as |
| --- | --- | --- |
| A table with columns | Its columns | The column itself: `kind`, `key`, `aggregation` |
| Any other visual drawn from field values | Its values, in order | `FIELD`, the field's key, the value's calculation |
| Any other visual drawn from Portfolio figures | Its measures, in order | `MEASURE`, the measure's code, `aggregation` null |

A table column and a chart value of the same field and calculation are therefore the same figure, and a format survives a change of the
visual's type between them. A section, a container and a text box draw no figure and keep no format.

## 3. How a figure is written

The writing is the frontend's (`design/figureFormat.ts`, `writtenFigure`). The examples use 64,553,236,526.17.

| Style | Written | Example |
| --- | --- | --- |
| `WHOLE_NUMBER` | The number with no decimal places, thousands grouped | `64,553,236,526` |
| `DECIMAL_NUMBER` | The number with its decimal places (2 unless chosen) | `64,553,236,526.17` |
| `PERCENT` | The number with a percent sign (1 place unless chosen) | `88.9%` |
| `CURRENCY` | An amount in riyals (2 places unless chosen) | `64,553,236,526.17 SAR` |
| none (Automatic) with `decimals` | As the figure's type says, with those places: an amount, n%, n days, ±n points | `64.55 billion SAR` |

- **A percentage is never multiplied by 100.** The platform's percentages and shares are 0 to 100 already (an average of 41.3, a yes share
  of 88.89), so the style only adds the sign. A count of 9 written as a percentage reads `9%`.
- **Display units** apply to a whole number, a decimal number and a currency. `MILLIONS` writes `64,553.24 million SAR`; `NONE` writes the
  figure in full. Auto follows the platform's rule for amounts (`shared/format/money.ts`): billions from a billion, millions from a million,
  the figure itself below that. The decimal places count the places of the number as written, after the units are applied.
- **Rounding** is half away from zero on the figure's decimal form, as the API rounds, not on its binary form: 2.675 reads `2.68`
  (`fixedNumber`, `Intl.NumberFormat` given the decimal string). A figure that rounds to zero carries no minus sign.
- **Digits** are Latin in both languages (TASK-032 D-5). The unit words come from the resources: `common.money.*` for amounts
  (`thousand` is new) and `dashboards.units.thousand|million|billion` for numbers.
- A figure with no format is written exactly as before: a share to one place, an amount compact (`64.6 billion SAR`), a count as it is.

Why at most two decimal places: the API calculates an average, a median and a share to two places
(`decimal.Round(…, 2, MidpointRounding.AwayFromZero)`), and an amount has two (halalas). More places would only show zeros. A table's share of
projects (`PROJECT_SHARE`) was calculated to one place and is now calculated to two, so that it can be written with two; with no format it
still reads to one.

## 4. Which figures take a format

`takesFormat` (frontend) decides where the designer offers the control:

- every count and yes share, whatever the field (a count of dates is a number);
- every Portfolio figure except the on-plan indicator, which is a status;
- a field whose type is `COUNT`, `PERCENT`, `DAYS` or `SAR`, summarized or not (a table column left as "Don't summarize" still shows the
  number in each row).

A date (the earliest or latest of a date field), a status, a name and a project attribute take none: the control is not shown, and a format
sent for one is stored but changes nothing that is drawn.

## 5. The designer

Each figure's chip carries a `123` button (`FigureFormatField`), after its calculation's ⌄: on the Fields / Values / Y-axis boxes of a card,
gauge, chart, map and heatmap (`DataPanel`), and on a table's columns (`ColumnsWell`). The button is named "Number format of {figure}", says
"(changed)" and shows a dot once the figure is not written as its type says, and opens the format's fields inside the chip, under its row:

- **Format**: Automatic, Whole number, Decimal number, Percentage, Currency (SAR).
- **Decimal places**: 0, 1, 2. Shown for every format but a whole number. Under Automatic there is also "Auto", the type's own places; under a
  style the select shows the style's own places until another is chosen.
- **Display units**: Auto, None, Thousands, Millions, Billions. Shown for a whole number, a decimal number and a currency.

Only what the chosen format takes is shown, and `fitted` drops what it does not take before anything is sent, so the designer cannot build a
format the API refuses. The visual redraws at each choice. Choosing Automatic with Auto places removes the format.

The fields are an inline panel, not a floating menu: the chip menus close on any scroll (`useFloatingMenu`), which would close a panel of
three selects while it is being used.

## 6. When the visual changes

Every change made in the settings pane passes through `VisualSettings.change`, which applies `withFormatsKept(before, after)`:

- a format stays while the visual still draws its figure (so through a change of type, a reorder, a new grouping);
- a format moves with a figure whose calculation changed in place to another of the same kind: a sum to an average, a count to a distinct
  count, "Don't summarize" to a sum;
- a format is dropped when its figure is removed or replaced by another, or becomes another kind of number: a sum to a count, a count of yeses
  to their share.

`normalized` sends only the formats of the figures drawn (`sentFormats`), in the figures' order, each with only what it sets.

## 7. Where a format is applied

Wherever a visual writes the figure: a card's figure and its second figure, a gauge, the figures beside a bar and over a column, a chart's
value axis and tooltips, a pie's or donut's legend and total, a line's points, a map's places, a heatmap's cells, the risk matrix's cells
(`RiskMatrixVisual.countText`), a table's cells and totals (and so its export, which reads the cells), and the dashboard's hover over a card.

A chart's value axis is written by its first figure's format wherever its figures read alike (`readsAs`): a figure reads as its style says
(a count styled as a percentage reads as a percentage), else as what it counts. Two percentages therefore keep a `%` axis whatever their
decimal places, and the axis takes the first one's places; a percentage beside a figure styled as a number gives an axis in plain numbers,
as two figures of different kinds always did.

Not changed by a format:

- the hover over an amount, which still gives the full figure to the halala;
- the notes under a card ("9 of 177 projects have a value") and the "View projects (n)" links, which are counts of their own;
- a pie's share of the whole, which is worked out from the figures, not one of them;
- sorting and ranking, which use the figure, never its words.

## 8. Limits

- Decimal places stop at two (§3).
- Fewer places than two round the API's two-place figure, not the exact one: a share of 88.445…, returned as 88.45, reads `88.5` to one place
  where the exact figure would read `88.4`. Every percentage on the platform already reads this way.
- There is one currency, the riyal, and no custom prefix, suffix or negative style.
- A format belongs to the visual, not to the field: the same field on two visuals is formatted on each.
- Designed visuals have no server-side export, so nothing but the browser applies a format.

## 9. Code and tests

| Part | Where |
| --- | --- |
| Contract, rules, storage | `PortfolioDesignFormat.cs`, `PortfolioDesign.cs` (`Formats` on the input, result and data fields), `PortfolioDesignRequest.cs` |
| Writing, identity, what is kept | `design/figureFormat.ts` |
| The control | `design/FigureFormatField.tsx`, wired in `DataPanel.tsx` and `ColumnsWell.tsx`; styles `.figure-format__*` in `app/styles.css` |
| Drawing | `VisualBody.tsx`, `ColumnTable.tsx`, `RiskMatrixVisual.tsx`, `DesignedVisuals.tsx`; `formatValue`, `formatFieldValue`, `cellText` take a format |
| Backend tests | `PortfolioDesignRulesTests` (rules, kept formats, stored JSON), `PortfolioDesignTests.AFiguresFormatIsSavedAndReadBackWithTheSameFigures` |
| Frontend tests | `figureFormat.test.ts`, `designerFigureFormat.test.tsx`, `visualBodyFormats.test.tsx`, `heatmapRiskMatrix.test.tsx` |
