# Stage 22.1 — Sidebar refinement

Apply after the accepted Stage 22.1 theme hotfix. Stop the frontend development server, extract this changed/new-files-only ZIP over your project root, overwrite matching files, and restart normally. Existing data, settings, theme selections and sidebar hide/show preferences are unchanged. No new runtime dependency, backend implementation, or data migration.

## Changes

- Compact themed brand header, dedicated team/branch scope card, clearer typography and consistent icon alignment.
- Workspace navigation starts with the real Home page, All tables, Datasets and General tables. Both table groups start expanded; click their chevrons to collapse or expand them. The old extra Data nesting is gone.
- Management routes are grouped separately, with the same role-dependent Branches, Teams, Users, Setup Table and Export Data visibility as before. Appearance remains its own main navigation item.
- Removed nonfunctional placeholder links: Dashboard (replaced by real Home), Reports and its subitems, General/Security settings, and Audit Log. Existing row history, Trash, archive, and audit recording are not removed.
- Scroll only the navigation list on ordinary desktop heights; the scope chooser and account/sign-out area remain accessible. Very short screens can scroll the whole sidebar. Existing Hide sidebar/Show sidebar works as before.
- Active page and its parent group are identifiable, including row-history pages. Expand/collapse controls are native buttons with keyboard/focus and accessible expanded state.
- Navigation structure is in a pure role-aware model. No unauthorized-team table links are built while scope loads, and existing agent column-permission filtering is retained. Menu visibility is not an authorization boundary; service and route checks remain unchanged.
- The six theme palettes remain the source of sidebar styling. No hardcoded primary blue is used for selected navigation when a palette is active.

## Manual acceptance

1. Sign in as an agent. Home, All tables, Datasets, General tables, Teams and Appearance are present; admin-only links and dead placeholders are absent. Open dataset/general tables directly.
2. Expand/collapse both table groups by mouse and keyboard (Tab, Enter/Space). Confirm the active table is highlighted; its parent group opens automatically on navigation, refresh and row-history access.
3. Sign in as director or branch admin. Switch branch/team; verify only the selected team's table names appear, the data page changes as in Stage 22.1, and an empty team is handled cleanly. Check team admin and super-agent menu visibility too.
4. Change table setup or agent column permissions; confirm the menu still reflects the resulting accessible tables and data authorization checks still hold.
5. Switch among Rose, Sage, Ocean Blue and the other three palettes, then refresh. Check the brand, sidebar, selected links, and scope card.
6. Test a shorter viewport and a team with many tables. Scroll the nav, verify sign-out stays visible at normal desktop heights, and test Hide sidebar / Show sidebar.

## Tests

    node tests/run-stage22-sidebar.mjs
    node tests/run-stage22-theme-hotfix.mjs
    node tests/run-stage22.1.mjs
    node tests/run-stage22-regression.mjs

All four automated suites passed. Older browser test selectors referring to the removed Data nesting have been updated. Browser rendering and keyboard/scroll/visual acceptance were not executed in the supplied workspace because the full Next.js dependencies and a Chromium executable are unavailable. Please perform the above manual acceptance before proceeding to Django.
