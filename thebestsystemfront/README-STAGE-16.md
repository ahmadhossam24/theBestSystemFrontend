# Stage 16 — Permanent row identity and sorting

## Install

Requires the original application plus Stages 13, 14 and 15, in that order. Stop the development server, close all other tabs of this application, back up your project and browser data, and merge this ZIP into the project root (replace matching files). Start `npm run dev`. **Do not clear browser data.** There are no new application packages. The existing database name `ops-data-v1` remains unchanged; its schema is upgraded from version 1 to 2. Do not reopen an older application build against the upgraded database without restoring its backup. If an upgrade is blocked, close older tabs and reload.

## What is implemented

- A pinned permanent row number replaces the temporary Stage 15 `Pos.` column. A row retains the same internal ID, number and team across dataset/general membership, edits and transaction history. Numbers are scoped to a team and can contain gaps. They do not reset by table, day or month.
- Click the pinned number to copy a team-qualified reference (team name, row number and team ID). The link action in the Actions column copies a URL carrying the source table, team and number. The history page displays the number and links back to the grid.
- Go to row # searches the current team through authorized tables. It prefers the current table, offers an explicit switch to another accessible table if necessary, selects the first visible cell and navigates to the right page. If the row is excluded by personal search/filters, the user must explicitly clear those filters to reveal it. A link cannot grant new permissions. Hidden-only tables/rows and wrong-team references are rejected. A matching table can change before a user opens it; lookup is checked again on navigation.
- Header buttons toggle ascending/descending sorting, including the row number header. Default is ascending permanent number, chosen to preserve top-to-bottom work. To prioritize newer uploads, sort Upload date descending. Equal column values use ascending row number and internal ID as deterministic tie-breakers; blank values stay last. Text comparison uses English numeric, case-insensitive collation. Hidden or removed sort columns fall back to ascending row number. Sort is per user/table and saved alongside existing display preferences. Sorting keeps the active row's page where possible, and clears the old range anchor to avoid silently copying a different rectangular range. Explicit sort is disabled while a cell editor is open.
- Row numbers are not editable schema columns. Existing Excel import/export columns remain unchanged; uploaded values cannot supply the system number. The Current destination column is deferred to Stage 18.

## Storage and migration

The version upgrade adds `rowSequences` (teamId primary key, highWater) and unique compound index `rows.byTeamNumber` on `[teamId, rowNumber]`.

On the first scoped table query, history lookup, row-number lookup or mutation, the browser adapter backfills the entire known team's rows in a read/write transaction. It resolves the team from dataset/general membership, including hidden or unopened tables, never from a user's current filter or page. The deterministic legacy order is earliest stored `createdAt` (fallback stored upload timestamp; timezone-less fallback compared consistently as UTC), then internal ID. Unparseable timestamps sort last. Rows with no known team/membership are left untouched; they cannot be located through an authorized table. Inconsistent known team membership or duplicate existing numbers fails the transaction rather than silently renumbering records. Already numbered rows keep their number; high-water is the maximum of the existing counter and stored numbers. Migration is repeatable. The successful preparation is cached for a page instance/catalog; imports still run the sequence allocation transaction. Legacy Google Sheets line numbers were not stored, so this is a **new permanent reference mapping**, not preservation of former line numbers.

New imports and demo creation allocate numbers in input order in one IndexedDB transaction with row/history writes and sequence high-water. Concurrent transactions sharing the database serialize allocation. The unique index provides a second check. Failed writes roll back sequence changes. Sample cleanup does not remove the counter. Subsequent edits/transfers use a scoped update transaction, verify identity, preserve the permanent number and cannot recreate a removed row. `putRows(..., tables, 'import'|'update')` is the scoped write API. The old unscoped helper remains only for legacy fixtures; it refuses updates to numbered rows. Number migration does not create customer transaction history events or change timestamps/values.

The sequence is authoritative **only within this same browser database**, not across devices. Separate browser profiles do not share data. Links work where the referenced database exists and the user has access. Stage 20 still owns locks, versions and conflict enforcement; Stage 21 owns live cross-tab synchronization and stable ordering during live work; Stage 26 owns server-backed collaboration. Archive/restore (Stage 17) must preserve numbers and high-water. Strict date cutoff and historical-only lookup enforcement (Stage 18) are not implemented yet. No backend or real security boundary is introduced by this patch.

## Test commands

From the project root (the existing tests package requires fake-indexeddb):

```bash
node tests/run-stage16.mjs
node tests/run-stage15.mjs
node tests/run-stage14.mjs
node tests/run-stage13.mjs
node tests/run-tests.mjs
```

The Stage 16 runner copies testable modules into a temporary directory so Node can use ES modules. It cleans that directory on completion. The 27 Stage 16 checks cover actual fake-indexeddb v1 schema migration, deterministic backfill, unique composite index, two independent simulated connections, concurrent allocations, rollback, non-reuse after sample removal, immutable identity, two user views, demo-style allocation, scope/hidden table checks, sorting, filtering and pagination. Earlier domain suites were also executed. The application JS/JSX syntax and relative static imports were checked. See `STAGE-16-TEST-RESULTS.txt`.

Optional full UI acceptance with your Next.js server running and Playwright installed:

```bash
node tests/stage16.browser.mjs
```

It opens a fresh disposable demo browser context. The full application browser suite was not executed in the delivery environment because root Next.js dependencies/package manifest are missing. The optional `tests/stage16-browser-storage.py` exercises real Chromium IndexedDB on a local HTTP origin and requires Python Playwright plus Chromium; it was attempted but local navigation was blocked by managed browser policy. On Windows set the `CHROMIUM` environment variable to your installed executable before running the script. It uses a new temporary browser context and does not touch your live app data. Neither browser test is marked passed.

## Manual acceptance

1. Open an existing dataset without clearing storage. Confirm permanent numbers appear and original rows/values/history remain intact. Reload: numbers do not change.
2. Switch to another dataset/general table within the team. Verify that a transferred row has the same number in both tables and in history. Check another team has its own sequence.
3. Sort by number, Name and Upload date, both directions. Verify equal values remain consistently ordered, blank values last. Resize, filter and paginate; confirm the reference still follows the same underlying customer. Refresh to verify saved sorting; another user should have an independent preference.
4. Set rows per page to 10. Use Go to row # for a record on a later page and verify selected row and scroll position. Apply a filter excluding it; Go must offer Clear personal filters and go, not silently reset your filter. Test invalid and nonexistent numbers.
5. Click the pinned number to copy the reference; copy its link in Actions. Paste the link in another tab of the same browser profile, with the same stored dataset. Verify it selects the row. Test a wrong-team URL and hidden-only table as an agent.
6. Import Excel rows into an existing dataset and general table. New numbers must continue from the team's high-water, not restart at one. Verify leading-zero phones, manual Agent column, transfer and existing history/export behavior still work.
7. If you have a second demo agent, sign in as that agent in the same browser profile and use a different sort/filter. Both must resolve the same permanent reference. Independent simultaneous tab identities and live UI updates are still Stage 21.

No Stage 17 upload-batch or duplicate warning functionality, Stage 18 date/Trash changes, reservations, or backend changes are included. Proceed to Stage 17 only after local acceptance.
