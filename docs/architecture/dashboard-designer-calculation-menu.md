# Dashboard designer: a value's calculation menu (TASK-112, 11 Dec 2026)

The user asked for a value's calculation to be chosen as in Power BI's field wells: a ⌄ on the value's chip opens the calculations, Count
(distinct) among them, limited by the field and the visual. This replaces the calculation select beside each value. It extends
[dashboard-designer-data-fields.md](dashboard-designer-data-fields.md), [dashboard-designer-more-fields.md](dashboard-designer-more-fields.md)
and [dashboard-designer-power-table.md](dashboard-designer-power-table.md).

## 1. Two more calculations

`PortfolioFieldAggregation` gains `CountDistinct = 8` (`COUNT_DISTINCT`) and `Median = 9` (`MEDIAN`). `PortfolioTableAggregation` gains
`Median = 10`. No migration: a value's calculation is stored by name in the `data_fields` JSON.

| Field type | Calculations, in the menu's order (the first is a new value's) |
| --- | --- |
| `CODE`, `TEXT`, `ITEM` | `COUNT`, `COUNT_DISTINCT` |
| `PERCENT` | `COUNT`, `COUNT_DISTINCT`, `AVERAGE`, `MEDIAN`, `MIN`, `MAX` |
| `COUNT`, `DAYS`, `SAR` | `COUNT`, `COUNT_DISTINCT`, `SUM`, `AVERAGE`, `MEDIAN`, `MIN`, `MAX` |
| `BOOLEAN` | `COUNT`, `COUNT_DISTINCT`, `COUNT_TRUE`, `SHARE_TRUE` |
| `DATE`, `DATE_TIME` | `COUNT`, `COUNT_DISTINCT`, `MIN`, `MAX` |

- `COUNT_DISTINCT`: the different revealed values (a yes/no by `TRUE`/`FALSE`, any case); 0 when none is revealed. Formatted as a count.
- `MEDIAN`: the middle number, or the mean of the two middle ones for an even count, 2 places; null when there is none. Formatted as the
  field's type (a date as a date, an amount in SAR).
- A field whose source lists its own calculations keeps them (the number of risks is still `COUNT` only).

The visual type narrows the list, as before: a pie, donut or map takes `COUNT`, `SUM` or `COUNT_TRUE` only (its parts add up to its whole,
which a distinct count or a median does not); a gauge takes a percentage's `AVERAGE`, `MEDIAN`, `MIN` or `MAX`, or a yes/no's `SHARE_TRUE`. A
table column takes Don't summarize, then its field's own list.

## 2. The chip

Each chosen value is a chip: its name, the calculation in force in muted text, a ⌄ button and a ×.

- The ⌄ (`CalculationMenu`, `design/FieldList.tsx`) is named "Calculation of {field}" and opens a menu (`role="menu"`) of `menuitemradio`
  entries, the one in force ticked and focused; arrow keys move, Escape closes. The menu is fixed to the window under the chip
  (`[data-menu-anchor]`, `shared/ui/useFloatingMenu.ts`) so the side pane does not clip it. A Portfolio figure has no ⌄: it has no
  calculation.
- A box of one value (a bar's, a donut's Values, a map's Figure) shows the chip too. A visual always draws a value, so its × ("Remove {field}
  and choose another value") shows the box's picker in the chip's place, focused; picking a value replaces the old one, leaving the picker
  without picking brings the chip back unchanged.
- A table's Columns use the same chip menu for their calculation.

## Portfolio figures take the menu too (14 Dec 2026)

Average planned, Average actual and Gap (points) are averages of each project's overall progress figure, so their chips carry the same ⌄ menu, placed before the number format button.

- The API offers the field source `PROJECT.OVERALL_PROGRESS` with `PLANNED_PERCENT`, `ACTUAL_PERCENT` and `GAP_POINTS` (PERCENT, project grain). Each value comes from the population's rows (`ProjectIndicators.Progress`, `GapPoints`), and only for projects with a gap: the projects those figures average. Average of the field equals the figure (checked on localhost by portfolio: 59.97/48.22, 26.67/14.77, … identical).
- Choosing another calculation on a figure chip replaces the visual's figures by their fields (`measureFields.ts`), the chosen one with its new calculation; a figure's number format moves to the field drawn in its place. Choosing Average again leaves the figures as they are.
- The menu shows only when every figure of the visual has a field (a visual with Projects beside Average planned has none). No migration and no OpenAPI change: the fields are catalogue entries.

## Projects: Count or Don't summarize (14 Dec 2026)

A table's Projects column has the ⌄ too: Count (the figure) or Don't summarize, which replaces the column by Project title with Don't summarize (`PROJECT_ROWS` in tableColumns.ts) — one row per project, as Power BI lists a name column. Set back to Count, the title column counts the projects (the same number as the figure). Don't summarize is not offered while the table already lists the titles. Frontend only.
