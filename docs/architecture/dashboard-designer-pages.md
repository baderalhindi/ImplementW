# Portfolio Dashboard Designer — pages (contract, 1 Dec 2026)

Extends the designer contracts (`dashboard-designer*.md`). The user (1 Dec 2026): "in dashboard design the user can add pages like Power BI
and name the pages, so for each page he designs some category; put the add page and the pages at the top". A design is one or more named
**pages**; each top-level visual is on one page, and a container's children are on their container's page.

## Model

- A design has **`pages`**: an ordered list, 1 to 10 entries, each `{ name: string | null }`. A page is identified by its position, from 1.
  `name` is what the designer typed (trimmed, 1–40 characters) or null for an unnamed page, which the UI shows as "Page n" / "صفحة n".
- A top-level visual has **`page`**: 1 to `pages.length`. A child (in a container) carries no page of its own: it is on its container's page.
- Each page has its own grid: layout rows start at 0 on every page, and visuals overlap-check only against visuals of the same page.
- Sections and widget codes stay unique over the **whole** design (all pages), as today: a section is placed once, on one page.
- At most 60 visuals over the whole design, as today (120 since 9 Dec 2026, dashboard-designer-normal-visuals.md). A page may be empty, but the design still holds at least one visual.
- The standard design (nothing saved) and any design saved before pages existed are one unnamed page holding every visual.

## API (camelCase, `/portfolio-insights/design`, preview and save)

- Request (`PortfolioDesignRequest`): gains `pages?: { name?: string | null }[] | null`. Absent/null = one unnamed page (older clients).
- Request visual (`PortfolioVisualRequest`): gains `page?: number | null`. Absent/null on a top-level visual = page 1.
- Response (`PortfolioDesignView`): gains `pages: { name: string | null }[]` (always ≥ 1 entry). Each top-level result visual gains
  `page: number` (from 1); a child result has `page: null`.

### Rules (422 `PROJECT_PORTFOLIO_DESIGN_INVALID`)

1. `pages`: 1–10 entries (`pages`, `OUTSIDE_RANGE`); a null entry is `pages[i]` `REQUIRED`; a name, after trimming, empty → stored as null;
   longer than 40 → `pages[i].name` `OUTSIDE_RANGE`. Two pages may share a name.
2. A top-level visual's `page` is 1..`pages.length` (`visuals[i].page`, `OUTSIDE_RANGE`).
3. A child with a non-null `page` → `visuals[i].children[j].page` `NOT_ALLOWED`.
4. Top-level visuals overlap only within their page (`OVERLAP` as before); children keep their container rules.

### Storage

- New table `project.portfolio_page`: `page_no smallint` primary key (CHECK `page_no BETWEEN 1 AND 10`), `name varchar(40) NULL`, plus the
  audit columns `AuditedEntity`-style if the codebase's tables of this kind carry them (follow `portfolio_visual`).
- `project.portfolio_visual` gains `page_no smallint NOT NULL DEFAULT 1` (CHECK `page_no BETWEEN 1 AND 10`); a child row stores its
  container's page.
- The repository saves pages and visuals in the same transaction (replace both as a whole); reset clears both. Reading with no page rows
  yields one unnamed page per page number in use (in practice page 1).
- Migration `TASK-112_AddPortfolioDashboardPages`.
- 2 Dec 2026: a page is named in Arabic and English, both or neither (as a visual's title), in a dialog the designer opens on "+ Add page",
  "Rename page" or a double-click on the tab; `name` became `name_ar` and `name_en` (migration `TASK-112_AddPortfolioPageBilingualNames`, which
  copies a page's one name into both), and the API's page `name` is `{ "ar", "en" }` or null.

## Designer (frontend)

- A **page bar at the top of the canvas** (above the visuals, under the designer header): one tab per page, in order, showing its name
  (or "Page n"), the current one selected; then a **"+ Add page"** button ("+ إضافة صفحة"). Tabs are buttons in a `role="tablist"`.
- **Add page**: appends an unnamed page (at most 10; the button is disabled at 10) and switches to it, empty.
- **Rename**: double-click a tab, or its rename action, turns it into a text input (max 40); Enter/blur saves, Escape cancels. Empty = unnamed.
- **Delete page**: an action on the current tab (not offered when there is only one page); a confirm dialog says how many visuals on it
  go with it; the following pages move up one.
- **Reorder** is not in this step.
- The canvas shows only the current page's visuals; the gallery adds to the current page; dragging, sizing, guides, marquee and
  multi-select act on the current page only. Unsaved changes, Save, Discard and Restore cover all pages.
- The Properties pane does not need a page field.

## Dashboard (viewer)

- With more than one page, the same page tabs (without add/rename/delete) at the top of the designed dashboard; the first page shows
  first; the chosen page is kept in the URL (`page=n`) so a link opens it. With one page, no tabs (as today).
- Dashboard filters apply to every page.
