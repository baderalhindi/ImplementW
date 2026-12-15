# Dashboard designer: no fixed visual is left

Date: 12 Dec 2026. Task: TASK-112.

## Decision

The user asked that no visual of the Portfolio dashboard be a fixed one: every visual must be one the designer can place and edit. On 9 Dec three sections were left as they were, because the designer's data had nothing to draw them from (dashboard-designer-normal-visuals.md). They now read as normal visuals too:

| Was | Becomes |
| --- | --- |
| ENTITY_COMPLETION (donut: update completion by entity) | Gauge on **Update requests**: share of `UPDATE_REQUEST.ACCEPTED` that is yes, filtered to requests issued this month |
| ENTITY_COMPLETION_TABLE | Column table on **Update requests**: entity; number of requests; submitted, accepted and overdue (yes counts); accepted share (the completion rate); issued this month; totals on. A hidden column stays hidden |
| TOP_FOLLOW_UP | Column table on **Projects to follow up**, limited to 10 rows: reason, next action due date, project, portfolio, obstacle, next action; no totals. A hidden column stays hidden except the project, since each row is one project |

The API converts them when it reads a design and when it saves one, like the others (`PortfolioDesignService.WithoutSections`). After this change, no design holds a section.

## What was added to make that possible

### Two record sources

Beside Projects and Risks, a visual may now count:

- **Update requests** (`UPDATE_REQUESTS`). There is one row per request issued to an external entity; drafts and cancelled requests are left out. The ExternalParticipation module reads them (`IPortfolioUpdateRequestReader`) under `EXTERNAL_REQUEST_VIEW`. An external user sees only their own entity's requests, as the completion rates showed them.

  | Field | Type | Meaning |
  | --- | --- | --- |
  | `UPDATE_REQUEST.REQUEST` | Count | 1 per request; its count is the number of requests |
  | `UPDATE_REQUEST.ENTITY` | Item | The entity it was issued to |
  | `UPDATE_REQUEST.PROJECT` | Item | Its project |
  | `UPDATE_REQUEST.STATUS` | Code | ISSUED, IN_PROGRESS, RESPONDED, CLOSED |
  | `UPDATE_REQUEST.ISSUED_DATE` | Date | The UTC date it was issued |
  | `UPDATE_REQUEST.DUE_DATE` | Date | |
  | `UPDATE_REQUEST.SUBMITTED` | Yes/no | The entity submitted a contribution |
  | `UPDATE_REQUEST.ACCEPTED` | Yes/no | AHDA accepted its latest contribution: the request is completed (the same rule as `EntityCompletionRule`) |
  | `UPDATE_REQUEST.OVERDUE` | Yes/no | Due date past and nothing submitted |

- **Projects to follow up** (`FOLLOW_UP`). There is one row per project that needs follow-up, under `PORTFOLIO_FOLLOW_UP_VIEW`, read in the Project module (`PortfolioFollowUpReader`).

  | Field | Type | Meaning |
  | --- | --- | --- |
  | `FOLLOW_UP.FOLLOW_UP` | Count | 1 per project |
  | `FOLLOW_UP.PROJECT` | Item | The project |
  | `FOLLOW_UP.PORTFOLIO` | Item | Its strategic portfolio |
  | `FOLLOW_UP.REASON` | Code | Its first reason: STALLED, SUSPENDED, LATE, ACTION_OVERDUE, OPEN_OBSTACLE |
  | `FOLLOW_UP.CURRENT_OBSTACLE`, `NEXT_ACTION`, `NEXT_ACTION_OWNER` | Text | The value is `<project id>:<CODE>`, and its label is the text |
  | `FOLLOW_UP.NEXT_ACTION_DUE_DATE` | Date | |

A gauge may now count records as well. It shows the share of a yes/no field that is yes. Projects to follow up have no yes/no field, so they offer no gauge.

### Settings any visual may use

- **Date filter periods and months.** A date field's filter takes years (`2026`), months (`2026-03`), or a period counted back from today: `THIS_MONTH`, `LAST_THREE_MONTHS` (this month and the two before it) or `THIS_YEAR`. The design keeps the period, and only the figures resolve it (`PortfolioDesignService.WithPeriods`), so a visual moves on with the calendar. The Filters list offers the three periods, the last twelve months and the years.
- **Top rows on any visual drawn from groups** (`rowLimit`, 1 to 500, with `rankColumn` and `rankOrder`, like Power BI's Top N). A column table, bar, column, line, pie, donut, map or heatmap keeps only the N rows, groups or places with the highest figure (`rankOrder` `HIGHEST`, the default) or the lowest (`LOWEST`) in one of its values. `rankColumn` is that value's place, counted from 0: a table's column, otherwise one of the visual's values or, when it has none, of its Portfolio figures. A card and a gauge take no limit (`NOT_ALLOWED`).
  - A table may leave the rank out. It then shows its first N rows in its own order. Any other visual must name the rank (`rankColumn` `REQUIRED`).
  - The groups kept come back ranked from the chosen end. Groups that already run in an order of their own keep it: a date's, a stage's, a status's and the on-plan indicator's, and a heatmap's rows when their field lists its values (a risk's probability levels).
  - A chart with a legend ranks whole groups, before the legend splits them. A heatmap ranks whole rows by the figure of all a row's members, and builds its columns from the rows kept. The risk matrix (risks by probability and impact) then draws only the levels kept (`riskMatrixKept`), not every level with zeros.
  - A table's totals still count every row. A chart has no "others" group for what the limit leaves out, so a pie's shares are of the groups shown. A pie or donut still draws up to six slices: when the limit keeps more than six groups, it draws the five largest and puts the rest of them together as "N others".
  - The designer's box is `TopRowsField`: "Show only the top rows" on a table and a heatmap, "top groups" on a chart, "top places" on a map. The rule is in `PortfolioDesignTopRows.cs` and `topRows.ts`.
- **A number format on any figure** (`formats`, like Power BI's Format; [dashboard-designer-figure-format.md](dashboard-designer-figure-format.md)). Each figure of a visual, a card's included, may be written as a whole number, a decimal number, a percentage or a currency, with 0 to 2 decimal places and, for a number or an amount, display units (none, thousands, millions, billions). A format names its figure as a table column does, so it stays with the figure when the visual's type or order changes. The API stores and returns it and calculates nothing differently; the designer's control is the `123` on each figure's chip (`FigureFormatField`).
- **Codes in their field's order.** A table's rows grouped by a CODE field now run in the order the field lists its codes, as a status or stage already did. A follow-up reason runs most urgent first, and a risk rating runs in the matrix's order (Low before High) instead of alphabetically.

## What reads differently

- **The gauge's figure is not the old figure.** The old donut showed the simple average of each entity's rate. The gauge shows the share of all requests that were accepted, so an entity with more requests counts for more. The table's completion column is each entity's own rate, as before.
- **The period is set per visual.** The old table's Period box also set the donut's period. Now each visual's period is its own date filter, which the designer changes in the visual's settings.
- **Row order.**
  - The entity table's rows run by entity name. Before, the lowest rate came first. A viewer can still sort by any column on the dashboard.
  - The top-10 table's rows run by reason, then due date, the same order the section used. Because rows run in column order, the reason and due date columns now come before the project.
