# Dashboard designer: a design of one's own

TASK-112, 2 Dec 2026. The user: "for all users that have the Portfolio dashboard, the dashboard design like local.r02, if they want to design
their portfolio", and chose a design per user over one shared design everyone may change.

## Rule

- The **shared design** stays the Portfolio Manager's: saved with `PUT /portfolio-insights/design` under `DASHBOARD_DESIGN` (R02), and what
  everyone sees by default.
- Anyone the Portfolio dashboard is offered to (its catalogue lists `PORTFOLIO`: R02, R03, R06, R07 as shipped) may make a **design of their
  own**: `PUT /portfolio-insights/design/mine`. Only they see it, in place of the shared one, until they delete it with
  `DELETE /portfolio-insights/design/mine` ("Use the shared design"). The Portfolio Manager changing the shared design leaves every user's own
  design as it is.
- `GET /portfolio-insights/design` answers the caller's own design (`isPersonal: true`) when they saved one, else the shared one, else the
  standard one. The figures are the caller's either way: every visual is read under its own permissions, so a design of one's own shows nothing
  the person could not read.
- The designer's reads (`design/fields`, `design/preview`) are open to both: `DASHBOARD_DESIGN` or the Portfolio dashboard's audience.
  Someone it is not offered to (local.r08, an entity user) gets 403 everywhere in the designer.
- The rules of a design (places, sections and widgets once, pages) hold within each design, so each user's own design is checked on its own.

## Storage

`owner_user_id uuid NULL` on `project.portfolio_visual` and `project.portfolio_page`: null for the shared design, a user's id for theirs (no FK,
as `created_by`). The unique keys are per design: `(owner_user_id, sort_order)`, `(owner_user_id, page_no)`, and the partial section and widget
keys, all `NULLS NOT DISTINCT`. Migration `TASK-112_AddPortfolioDesignOwner`. A reset of the shared design deletes the shared rows only.

## Frontend

`useDesignMode()` says `shared` (DASHBOARD_DESIGN), `own` (the catalogue offers PORTFOLIO) or null. The designer route, the Portfolio dashboard's
"Design this dashboard" and the Dashboards and Reports menu's "Design dashboard" (after the reports, for `own`) follow it. In `own` mode the
designer saves "for me", shows "Your own design" or "The shared design — saving makes a copy that is yours", and offers "Use the shared design"
once there is a design of one's own; there is no reset of the shared design.

## Open

- A design of one's own is not audited, as the shared one is not.
- A user whose roles change so the Portfolio dashboard is no longer offered keeps their rows, unread; nothing removes them yet.
