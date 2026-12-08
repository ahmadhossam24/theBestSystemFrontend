# Stage 14 — Custom table refactor and domain contracts

**Base:** `project-compressed.rar` merged with `stage13-column-lifecycle.zip`. Apply this patch over Stage 13, not over Stage 12. No Stage 15 or backend features are included. No new packages, storage keys, database version, or migration required.

## Installation

1. Stop Next.js and back up your project and browser data.
2. Extract this ZIP into the project root (merge `app/` and `tests/`, replacing matching files). Do not delete unchanged files.
3. Restart with `npm run dev` using your existing root package manifest. Do not clear storage for this stage.
4. In `tests/`, run `npm install` if the existing test dependencies are not installed, then `node run-stage14.mjs`, `node run-stage13.mjs`, and `node run-tests.mjs`.

## What changed

The main table route shrinks from 530 to 27 lines. It resolves the actor, allowed teams, table and permissions, then mounts a workspace keyed by user and table. The workspace coordinates:

| Module | Responsibility |
|---|---|
| `components/workspace/TableWorkspace.jsx` | Orchestration, status, existing bulk action bar and pagination |
| `DataGrid.jsx` | Original custom table JSX, cell rendering and history links |
| `TableToolbar.jsx` | Existing title, import, export and deleted-column toggle |
| `TableViewControls.jsx` | Existing search, dataset-type selector, filters |
| `useTableView.js` | View state, permitted columns, filter options, page state |
| `useRowSelection.js`, `selection.js` | ID-based checkbox/range selection, including cross-page selection |
| `useCellDraft.js` | Existing per-cell draft, cancel and commit semantics |
| `useTableCommands.js` | Mutation dispatch, optimistic edit, failure reload, notices and download |
| `lib/data/tableService.js` | Domain authorization, typed outcomes, query/mutation/history/export and guard/event seams |
| `lib/data/browserTableService.js` | IndexedDB adapter |
| `lib/data/tableView.js` | Pure dataset filtering and pagination helpers |
| `lib/data/useTableRows.js` | Scoped read controller and pending-read invalidation |

The existing JSX styling, field types, labels, role matrix and 10-row pagination are deliberately retained. A table/actor switch remounts the workspace, so its local view state (including filter-panel expansion) resets rather than leaking across tables. Existing Stage 13 setup/export lifecycle is retained. The separate team export and schema-management screens keep their existing paths; this refactor targets the table workspace and its history route, not every application storage call.

## Domain contracts for future stages

`createTableService(repo, {now, newId, guard})` requires:
- `queryRows(table)`, `getRow(id)`, `getHistory(id)`, `commit(rows, events)` (atomic row/history persistence).
- `now()` supplies a Date, `newId(kind)` supplies a unique ID. Default IDs retain time-prefixed row IDs; new history events also carry `actorId` and `operationId`. Legacy events remain readable. These are not row numbers, version counters or idempotency keys.
- `guard({type, scope, command, plan, operationId, at})` returns `{ok:true,value}` or `{ok:false,code,message}`. It runs before writes; default allows operations. It is not a transactional lock and only covers workspace edit, bulk edit, transfer and import at this stage.

Service methods:
- `query(ctx, tableId)` -> `{ok:true,value:rows}` or typed failure; current browser adapter returns raw row models to the trusted UI for local rendering. Never expose raw hidden fields in a production API. `displayColumns`, `projectCells` and grid/filter projection exclude hidden columns. `projectCells` is a helper for Stage 15, not a new clipboard action.
- `history(ctx,tableId,rowId)` -> projected header and authorized events. Same-team history access preserved. No row data returned for wrong-team records.
- `mutate(ctxOrProvider, command, {onPrepared})` -> typed plan/outcome. Commands use `type: edit | bulkEdit | transfer | import`, `tableId`, and relevant `rowId`, `ids`, `cellId`, `datasetFilter`, `value`, `targetId`, `records`, `fileName`. Canonical column and target definitions are resolved from scoped context, not arbitrary supplied column objects. Queued mutations use the latest mounted workspace context at execution start. Single edits fetch the record by ID; multi-row actions read the table. No stale/absent row IDs silently edited. Import preview records are projected onto the current writable schema, retaining existing upload-date generation. This does not validate a stale preview against every possible later schema change.
- `exportView(ctx,command)` -> authorized AOA for the exact local matching grid snapshot when provided; otherwise query and filter. Actual workbook download remains in UI; Stage 13 deleted-column option preserved.
- `subscribe(listener)` -> unsubscribe. Notifies only after successful commits within the service instance. No cross-tab broadcast, presence, or automatic view reload has been added yet. Listener failure does not make a committed operation appear failed.
- Outcomes: `forbidden`, `invalid`, `not_found`, `storage`, or guard-supplied failures such as `conflict` and `blocked`. `unwrap` converts a failure into a UI-friendly Error. Commands are serialized within the same service instance; no cross-device or cross-tab lock is implied. Context is browser-supplied and is not authoritative authentication. Stage 20 adds atomic version/lock checks; Stage 21 connects subscriptions across tabs; Django later enforces permissions on the server.

## Small safety fixes made during refactoring

- History heading now honors hidden Name/Landline permissions, rather than showing values that the agent cannot see in the grid.
- Legacy sample cleanup acts across all teams and therefore is now director-only. This does not change normal row deletion/transfer permissions.
- IndexedDB `putRows` explicitly aborts the transaction if queueing a row or history write throws synchronously. This prevents earlier writes in that transaction from committing without their history.
- Invalid destinations, system/hidden columns and rows no longer in the source table are rejected centrally; a rejected import/export action is reported rather than silently appearing successful. Existing transfer confirmation policy remains scheduled for Stage 18.

## Verification

See `STAGE-14-TEST-RESULTS.txt`. Tests were run in the merged project with Node 22 and the included fake-indexeddb. Stage 14 adds 40 named checks. All previous available unit suites plus Stage 13 pass. All 85 application JS/JSX files were parsed and relative static imports checked with the TypeScript parser (not a Next build/typecheck). The original archive has no root `package.json`, installed React/Next/Playwright packages or browser Excel fixtures; the browser suite and production build were NOT run. Browser behavior is pending owner acceptance. The IndexedDB adapter was exercised using fake-indexeddb, not a real browser.

## Manual acceptance (use demo or backed-up data)

- Director: open multiple teams/tables, import a small Excel workbook, edit text/date/choice cells, use search and date/choice filters, clear filters and paginate.
- Select one row, Shift-select across pages, select all matching and bulk-edit a choices field. Verify notice and history, then transfer from dataset to general; transfer again to another general and confirm the dataset still shows the row. Existing retransfer behavior is unchanged until Stage 18.
- Export a filtered table and open the workbook. Check count, leading-zero numbers, and Include deleted columns on/off; pending purges must not appear. Check team export remains unchanged.
- Agent: verify hidden cells do not appear in grid, search or history heading/events; permitted editable cells work; read-only cells have no editor; import/export/bulk edit unavailable; transfer still available. Super agent: edit and transfer but no admin tools. Branch and team admins: verify correct scope and direct URLs. Wrong-team history URL must not expose data.
- Switch tables and users; check no stale rows, selection or notices. Refresh and confirm persisted changes and row history. Recheck Stage 13 delete/restore on a test column.
- If possible run your existing Playwright suites using your original root project/test fixtures and a fresh isolated test profile. Do not run destructive demo tests against real data.

**Next:** Stage 15 (spreadsheet UX). Keep the existing grid library choice (custom), and do not add reservations, live collaboration, row numbers, archives or backend in Stage 15. Only continue after browser acceptance or after addressing any failures.
