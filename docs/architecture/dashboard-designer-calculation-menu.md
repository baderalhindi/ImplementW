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
  (`[data-menu-anchor]`, `shared/ui/useFloatingMenu.ts`) so the side pane does not clip it. A Portfolio figure in a box of several has no ⌄: it has no
  calculation.
- A box of one value (a bar's, a donut's Values, a map's Figure) shows the chip too, and its ⌄ (named "Calculation or another value for
  {field}", or "Choose another value for {figure}" for a Portfolio figure) lists the calculations under "Calculation", then the values that
  may take its place, the Portfolio figures and each source's fields under their headings, the one in force ticked: another value is chosen
  in one step (user, 11 Dec 2026). The menu scrolls within itself when long. The × also shows the box's picker in the chip's place: picking
  a value replaces the old one, leaving the picker without picking brings the chip back unchanged.
- A table's Columns use the same chip menu for their calculation.
