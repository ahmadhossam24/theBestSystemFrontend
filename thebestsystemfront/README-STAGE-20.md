# Stage 20 — Reservations, edit leases, version checks and calling workflow

Apply this changed-files-only patch to the merged, accepted Stage 19 application. No new runtime package. Stop Next.js, close all application tabs, back up the project and IndexedDB, extract at the project root, replace matching files, then run `npm run dev`. IndexedDB `ops-data-v1` upgrades from version 3 to 4 and adds `leases`. Existing records have implicit version 0 until their first versioned write; row numbers, batches and history are not renumbered. New writes have monotonic row versions and per-cell event IDs. Do not open Stage 19 against the upgraded database; restore the backup to roll back.

## Workflow

- Select a row and use Start Working or Copy & Work in the grid toolbar, or use the corresponding row action. One reservation per actor across all tables and tabs. Reserve the underlying row ID, not its phone number or general-table membership. Agent assignment is entirely manual. Copy & Work acquires a reservation first, then copies the visible Contact phone (fallback visible Landline); if the browser refuses clipboard access, copy manually while retaining the reservation. Ordinary copy does not reserve.
- A row reserved by someone else can be read and ordinarily copied, but cannot be edited, transferred or reserved by another session. A same-account second tab is another session and cannot inherit tokens.
- Double-click/Enter/F2 opens an editor only after acquiring a row edit lease. Single-cell paste acquires a temporary lease too. Row/version/lease validation happens in the IndexedDB write transaction; changed row and history commit together. The UI updates from the committed row, not an optimistic write. Release the edit lease when the cell editor closes (including moving to another cell); this implementation reacquires on the next editor, rather than retaining a row lock across idle focus navigation. A failed save keeps the editor's draft in memory, offers Retry/Discard, and never silently retries with a new version. If the lock or version has become stale, copy the draft, discard, refresh rows, and deliberately reopen/reapply after reviewing the current value.
- Finish Working / Release releases the reservation after the editor is closed. Finish & Next uses the working order captured when starting work, skips unavailable rows and does not wrap, reserve, assign or call the next customer. No feedback classification. Starting a different reservation requires explicitly finishing/releasing the first. A normal successful transfer does not auto-release a reservation; Finish remains explicit.
- Undo last saved edit (or Ctrl+Z while focused on a non-editing grid cell) attempts only this workspace's most recent saved single-cell edit. Undo validates actor, cell identity, latest per-cell mutation ID (including changes away and back), fresh row version and lock, and appends an Undo history event. Other-cell changes do not invalidate the target cell. Native input undo remains available. No batch/transfer undo; no multi-step or cross-session Undo stack.
- Admin bulk edit offers an explicit unlocked subset if conflicts are found in preview. New conflicts abort the chosen operation. Transfers and Trash writes respect current leases. Batch/selected-row archive/restore block active affected rows, including one's own reservation. Schema saves are conservatively blocked when any row in the affected team is active. Schema intent publication and lease acquisition serialize through the row/lease transaction; permanent purge rechecks active leases. Schema is still localStorage, so it cannot be rolled back atomically with IndexedDB; existing pending-purge recovery remains important.

## Chosen technical policies

| Policy | Stage 20 |
|---|---|
| Reservation TTL | 5 minutes |
| Edit TTL | 60 seconds |
| Refresh/heartbeat | 5-second polling; renew reservation when <=4 min remain, edit when <=40 sec remain |
| Session | Unique in-memory token per document; reload/new tab does not inherit a prior lease |
| Expiry | Abandoned leases expire; old token cannot renew, release or write after takeover |
| Idle | Open connected workspace renews active work; no separate maximum idle time |
| Transfer | Reservation retained; explicit Finish |
| Admin force release | Deferred; no forced interruption. Wait for release/expiry |
| No-next | Clear message; no wraparound |
| Disconnect | Table mutation and lease acquisition paused. Draft remains in memory while editor stays mounted. Simulate disconnect checkbox is a demo test harness, not a network implementation |

Lock statuses are polled locally; actual data changes still require Refresh rows / locks. The normal login is still shared through localStorage across same-origin tabs, so full simultaneous independent-user UI simulation is Stage 21. Tests can exercise independent identities at domain level now. A browser close/reload may leave a reservation until its TTL; do not clear storage to bypass it. If a lease expires while disconnected, a stale draft is not automatically applied. Drafts are not durable across navigation/reload; durable recovery is Stage 21. Reordering is pinned while working in the current view, but event delivery and comprehensive reconnect/permission-revocation UX are Stage 21. Ordinary copy or an external dialer cannot be prevented; same-phone different rows may be reserved independently by design. Real backend enforcement is not provided. User role updates reside in a separate org database; local permission/schema snapshots are checked on normal table writes but this is not a production authorization boundary. User rename cascades can update assignment and bump versions, so a stale edit will be rejected rather than overwritten.

## Automated tests

`node tests/run-stage20.mjs` from the project root (requires existing `tests/node_modules/fake-indexeddb`; if missing, run `npm install` within tests). 25 new domain/storage checks, including two database connections, expiry/tokens, version conflicts, undo ABA, atomic archive/transfer protection, schema gate, disconnected mutation rejection, and rollback. Prior Stage 14 and 16 browser-adapter unit fixtures now acquire locks; Stage 16 and 17 schema assertions expect v4. No older assertions intentionally removed. See `STAGE-20-TEST-RESULTS.txt` for actual results. Full Next.js build/React/Playwright suite not executed: supplied source lacks root manifest and runtime dependencies. `tests/stage20.browser.mjs` is an optional **unexecuted** fresh-demo acceptance script requiring running app and Playwright. Existing browser scripts may need revised waits for asynchronous editor acquisition. Do not run demo tests against real customer data.

## Manual acceptance (use disposable demo data)

1. Open a table after upgrade without clearing data. Verify row numbers, assignment, published view and history.
2. Start Working on a row, confirm Agent value does not change, then attempt to start a different row. Verify it is blocked. Copy & Work on a free row: confirm phone copied only after reservation succeeds. Ordinary copy should not reserve. Try clipboard denial and manually copy.
3. With the same account in two tabs, reserve in tab A; tab B should show the other session's status within a poll and reject attempts to edit/reserve/transfer it. Refresh rows manually where needed. Two different user identities are tested in domain tests, not independent tab login yet. Test the same underlying row via its dataset/general appearances. Close a tab and check expiry (five minutes for reservation; one minute for edit).
4. Edit without a reservation, check saving and history. Edit a row assigned to someone else. Verify lock acquired before editor, released on close. Edit then undo; try undo after a later same-cell edit from another session, including change away/back. Verify old Undo fails rather than overwriting. Test native text undo.
5. With a reservation, change a feedback value so the row stops matching Focus; verify it stays while working. Finish & Next skips other locked/reserved rows but not by feedback. Verify no auto-reservation/assignment, no wrap. Transfer a reserved row yourself, finish explicitly, check general/dataset identity.
6. As admin, try archive of an active batch/selected row and column schema changes while a reservation/lock exists; ensure blocked. Release and retry. Test bulk explicit subset and fresh conflicts. Trash/transfer of someone else's reservation blocked.
7. Edit a cell, simulate disconnect without blurring the editor, attempt save, verify draft remains and database unchanged. Reconnect and retry while valid; if expired or changed, verify rejection and review/reapply manually. Test navigation caution: drafts are in-memory only for now.
8. Regress keyboard navigation, copy/paste, filters, export/import, history, permissions and prior lifecycle features.

Stage 21 is intentionally not implemented: committed-event synchronization, independent demo tab identities, reconnect/resync, durable draft recovery and presence. Test Stage 20 locally before accepting.
