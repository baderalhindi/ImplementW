# Dashboard designer: every visual is a normal visual

Date: 9 Dec 2026. Task: TASK-112.

## Decision

The user asked for no fixed visuals on the Portfolio dashboard: every visual should be a normal designer visual, with anything extra offered as a setting of the visual.

The API reads every design (standard, shared and personal) through `PortfolioDesignService.WithoutSections`, and saves through it too. Each fixed section or governed widget that the designer's catalogue can draw becomes the normal visual that draws the same figures. It keeps its place, size, page and titles.

| Was | Becomes |
| --- | --- |
| `DASHBOARD_WIDGET` PROJECTS_BY_LIFECYCLE | Donut, Projects by STATUS |
| PUBLISHED_HEALTH, CURRENT_HEALTH, SCHEDULE_HEALTH, REPORTING_COMPLETENESS | Donut of the projects by the widget's CODE field, filtered to the field's codes, so projects with no value are not counted |
| RISK_EXPOSURE | Column chart of risks (source RISKS) by RISK.RATING, filtered to the open statuses |
| KPI_CONDITION | Donut of slices, one per condition: on target, near target, off target, not rated, not applicable, not yet reported (sums of the KPI_CONDITION fields). The slices add up to the active KPIs, the ring's total |
| PUBLISHED_FINANCIALS, CURRENT_FINANCIALS | Container of three cards: approved budget, actual expenditure to date, forecast at completion (sums) |
| `DASHBOARD_WIDGETS` (all widgets in one) | The nine visuals above, laid out on the widget grid's spans |
| ON_PLAN_COUNTS, FOLLOW_UP_REASONS | Container of a card per box (as "Make editable" made them before) |
| PORTFOLIO_TABLE, INITIATIVE_TABLE, SECTOR_TABLE, STATUS_TABLE, CURRENT_STAGE_TABLE | Column table with the section's columns, less the hidden ones (as "Make editable" made them before) |
| PROJECT_LOCATIONS | Map, Projects by CITY |

A container of cards whose cards need more rows than the section had grows. The visuals below it on its page move down by as much, so nothing overlaps.

A design may now hold 120 visuals, containers' cards counted (60 before). The cards the sections become pushed the shared design from 57 visuals to 79, so at 60 the designer's preview and save were refused.

The frontend no longer converts anything. "Make editable", the split of the widgets section and the gallery's Widgets group are removed.

## A donut of slices

The KPI condition widget drew a ring of the KPIs by condition, but no field holds a KPI's condition to group by. Each condition is its own count field. So a pie or donut grouped by nothing, with no Legend, now draws each of its values as a slice of one whole, as Power BI's donut does with several values and no Legend:

- Up to 6 field values, or up to 3 figures, each a count, a sum or a count of yeses, so the slices add up.
- Choosing a Legend (a grouping) keeps the first value only. A grouped pie or donut still draws one value.
- A slice is named by its field. A status scale's count (RAG_GREEN) takes that status's colour.
- A card or chart turned into a pie or donut is grouped as before. Only a pie or donut of slices stays ungrouped.

`PortfolioDesignService.DrawsSlices` and the frontend's `drawsSlices` hold the same rule.

## Not converted yet

These three sections stay as they are, because no field of the designer's catalogue holds their data:

- TOP_FOLLOW_UP needs each project's follow-up reason, current obstacle and next action.
- ENTITY_COMPLETION and ENTITY_COMPLETION_TABLE need the update requests each entity was issued and answered in a period.

Converting them means adding that data to the catalogue first.

## What the converted widgets no longer draw

The governed widget frame drew a data-status badge ("Official · approved" or "Live · current value"), a coverage and source footer, and an "Open" link to the widget's register. A normal visual draws none of these. Offering them as settings of a visual is a follow-up.
