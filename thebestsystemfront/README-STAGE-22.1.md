# Stage 22.1 — Final frontend refinements

Apply **after Stage 22**. Stop development server, close app tabs, back up source and browser data, extract this changed/new-files-only ZIP over your existing project root, and restart normally. Existing storage and records remain; no database version bump, destructive migration, new runtime dependency or Django code. Existing branch/team admins initially have no historical permissions, by design. Existing role/column/data authorization stays in force.

## What changed

1. **Scope navigation:** director/branch admin selecting another branch/team hides displayed page, shows a short loading indicator, opens the chosen team's new All tables list. Empty branches are supported. If refreshing a stale URL for another *reachable* team, redirect to selected team's list instead of displaying old data. Unauthorized URLs still get the unavailable-table behavior. No automatic matching by name. Switching pages does not implicitly release a reservation; return to the original authorized table or use existing lease controls/expiry. Team scope is navigation, not authority.
2. **Historical permissions:** Director → Users → All Users → Historical permissions next to each branch/team admin. Separate View historical data and Export historical data (cannot export without view; revoking view clears export). Missing flags default false. Only director can grant/revoke; audited. Role or actual placement changes reset grants. Normal date scope remains current and previous Cairo calendar months. Active Trash and active dataset batches remain usable without historical flags. Historical view restores existing authorized admin management of older archive/Trash; editing old table cells remains disallowed. Export all dates is an explicit checkbox on Export Data for granted admins/directors: includes older/unknown and archived dataset rows, current general memberships across dates, with row number, membership date and archive state. Trash remains a separate export, historical screen can export only if allowed. No historical access for agents or super agents. View permission is not a guarantee against manually copying data.
3. **Grid:** right Actions column is sticky, Row # remains sticky left; reserved row shown with full-row green tint for exact owning session only, including sticky cells. Existing selection/range/edit borders remain distinct.
4. **Team View:** Personal and Team options have clearly selected state; active mode banner describes Prioritize versus Focus, published view in personal mode explicitly labeled not applied; current pending publication and manual switching retained.
5. **Confirmation and feedback:** archive/restore batch or row previews and Trash restore appear in native modal dialog above scrolling list. Cancel/Escape works before commit, background inert while dialog open, focus returned when possible. Success/failure visible sticky notices and scroll-to-notice; no confirmation lost above screen.
6. **Themes:** Settings → Appearance, Rose, Lavender, Peach, Sage, Ocean Blue (default), Graphite. Theme per user persisted browser-side; identity changes do not reuse another user's preference. Theme tokens style shell, sidebar, common accent buttons, focus and grid. Neutral grid/semantic status colors remain. This is a light-theme system, not a dark-mode redesign or exhaustive restyling of every historical page.

## Automated tests

```sh
npm ci --prefix tests
node tests/run-stage22-regression.mjs
node tests/run-stage22.1.mjs
node tests/run-stage22.mjs
```

Run sequentially, not concurrently with legacy runners. Stage 17/18 historical tests use explicit grants now to preserve their former unrestricted-admin scenarios. New suites specifically test deny-by-default, grant/revoke audit, active batch and Trash, all-date export, scope list, date rollover and themes. Stage 22 workload tests repeat 5,000/10 and 20,000/20 simulation. See STAGE-22.1-TEST-RESULTS.txt.

## Manual acceptance — use disposable test data

### A. Team selection and route
- Director: open dataset with selected rows/search, switch to another team with different tables. Old workspace disappears, loader then new table list. Refresh, click Back and try old table URL: selected team stays consistent. Select another branch (including empty branch).
- Branch admin: same procedure with two teams in same branch; other branch inaccessible. Agents/team admins remain locked to own team. Open table from list, then its history page, switch team. Re-select same team (no disruptive navigation). Check multiple tabs with same account and table links.
- Confirm reserved rows aren't automatically released by navigation; return to work, release, or existing lease expires. Draft recovery remains same actor/tab/table.

### B. Historical access
- Create synthetic old/current records in a test fixture or test account that already has multiple months. Do not change actual machine time or import real customer data. Automated fixed-clock test provides the rollover and historical rows; Excel imports generate current dates irrespective of spreadsheet Upload date.
- Default branch/team admin sees/exports active records only. Historical button absent. Export Data historical checkbox absent. Cannot use old archive batch/history links or older Trash option.
- Director grants only View via Users → All Users → Historical permissions. Sign in as that admin or observe other tab's live org refresh. Historical data button appears; historical Export disabled, Export Data all-dates absent. Current Trash export still works.
- Director enables Export; historical view export enabled and Export Data checkbox includes all retained dates. Inspect generated workbook: active vs all dates, old records and archived dataset status, permanent IDs, membership dates (general entry rather than upload), leading zeros. Trash separate. Export all teams still limited to authorized teams. Director can always opt into all dates.
- Revoke export only (view persists), then revoke view (clears export and closes old access). Try already-open history, archive or export on next action; check grant denied to agent/super-agent and branch/team admin cannot grant. Role/scope change resets grants.
- As restricted admin archive/restore recent batch and selected rows, restore recent Trash. Old/unknown/mixed upload groups not shown, old Trash previous membership excluded even if Trash event recent. Date rollover invalidates old pending archive previews. General memberships unaffected.

### C. Grid and views
- Scroll a wide table left/right and vertically: Row # and Actions remain visible; keyboard navigation across columns must not place selected cell behind sticky edges. Test normal desktop and compact mode, 100%/125% zoom; hide sidebar on narrower screens.
- Agent A reserves; same-tab row including fixed columns green, agent B sees own normal row plus A's owner badge. Refresh A before expiry; tint remains. Release clears tint. Selected ranges and editor remain obvious and usable.
- Admin publishes Prioritize, then Focus, clears; switch between Personal and Team while reserved. Banner must always describe actually displayed order, personal search not overridden, pending publication visible; verify earlier Stage 21 live update and reconnect checks.

### D. Dialogs and appearance
- Open long batch/row manager, scroll to lower rows and preview archive/restore. Dialog centered, Cancel leaves rows unchanged, Confirm works, Escape cancel before save, success/error visible. Try active reservation block and stale preview. Repeat Trash restore from bottom, choose destination, confirm, verify time and general membership rules.
- Settings → Appearance. Switch through all six themes; check sidebar, grid, buttons, focus, reservation color, error/success and Team View banner. Refresh/logout/login; theme remembered for same user, different account defaults to own theme. Same account tabs synchronize theme. No theme changes another account's preference.

## Remaining limitations and gate

The supplied archive lacks the complete Next.js package manifest/dependencies and the local Chromium executable is unavailable. Domain/IndexedDB and static syntax tests can run here, but the browser rendering, native dialog UX, keyboard scrolling/focus, theme appearance, and actual Excel workbook downloads require your local manual test. The local data store and per-user grant simulation are not real authentication or security. Backend must enforce authoritative grant/access checks, transactional permission writes and revision/lease semantics including concurrent grant revocation, export generation and audit. See updated FRONTEND-ADAPTER-CONTRACT.md. Stage 23 has not started.

Please accept Stage 22.1 after checking the scenarios above and any Stage 22 pilot items still pending.
