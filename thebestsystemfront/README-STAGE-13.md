# Stage 13 — Recoverable column lifecycle

This patch extends the supplied Stage 12 project only. Merge the contents of this ZIP into your project root, preserving the existing root package manifest and other files. No dependency, IndexedDB name/version or localStorage key changes. Existing column records without `deletedColumns` normalize to an empty list. **Do not clear browser storage** to install this patch. Back up your existing project and browser data first, and try with synthetic demo data. Close other application tabs and stop other editing sessions before schema changes or permanent purge; authoritative concurrency belongs to Stage 20 / backend.

## Features

- Setup tables → Edit: remove an existing custom column after confirming affected value count, then Save changes. It disappears from active views while preserving metadata and values. Setup tables → Default columns does the same for a team's shared columns. The deleted list appears after the save and reopening the form.
- Deleted columns section shows label/type, deletion time and number of distinct rows with a nonempty value (includes retained custom values from rows moved to other general tables). Restore and save to recover original stable key, type/options and data. Built-in columns are protected. If a new column has the same name as a recoverable column, Save asks whether to restore with data or create a new empty key. If multiple deleted columns share a name, choose a particular Restore entry or create a fresh column. Active-label collisions are rejected by validation. Keys remain retired forever.
- Permanent deletion is available only for an already saved deleted column. Confirm, then Save; stored values and historical before/after values are removed atomically in IndexedDB. Event actor/date/column metadata remains. Scope is the selected team and correct custom owner, not merely current membership in that owner table. Canceling the form before Save cancels staged changes.
- Both table-view Excel export and `/export` offer Include deleted columns, unchecked initially. Deleted headers are labelled `(deleted)`; the current visible row set is unchanged. Selected dataset extras in the general grid follow the same ownership rule. Pending/purged columns are not exported.
- Existing permission settings are retained on restore, including hidden entries; resetting active agent permissions leaves deleted-column entries intact. Workers cannot see deleted column values in history; admins can view recoverable history. Purged edit events are retained without old/new values.

## Decisions made for this stage

The two open policy details in ARCHITECTURE.md § column lifecycle were resolved conservatively for this implementation: redact purged before/after values but preserve audit metadata; restore the original permissions rather than resetting a formerly hidden column to read-only. This prevents accidental disclosure of previously hidden fields. These are implementation defaults for owner acceptance, not previously approved product decisions. No changes to row lifecycle, locks, shared views, grid features or backend.

## Recovery

One authoritative localStorage key is written for each schema edit (global definitions or table definitions). A purge first persists `purging: true` in the deleted metadata, then removes values and redacts history in one IndexedDB transaction, then removes the deleted definition while retaining its retired key. If the initial write fails, no purge runs. If the purge or final schema write fails, the pending definition is not restorable or exportable. Close and reopen the form, then Save to retry. Retrying the deletion is idempotent. A failed save should not be treated as a successful purge; inspect the form and retry. This is recovery for a single browser, not a distributed transaction. No automatic retry on app load. Old Stage 12 deletions that lack column metadata cannot automatically be restored; their retired keys remain reserved. Data previously orphaned by deleting entire tables is not migrated. Existing exports/backups cannot be erased by this patch.

## Installation and tests

1. Stop Next.js, back up source and browser data, and close other app tabs.
2. Extract this ZIP directly into your existing project root. Merge `app/` and `tests/`, do not replace the directories. Keep your existing root `package.json`, lockfile and dependencies.
3. Run `npm run dev` from the project root and open localhost. No storage reset required.
4. New unit suite: `cd tests` then `npm install` if fake-indexeddb is not already installed, then `node run-stage13.mjs`. The runner copies source into a temporary ES-module folder and deletes it after execution.
5. Existing regression suites were run against copied current source: `perm.test.mjs`, `service.test.mjs`, `seed.test.mjs`, `routes.test.mjs`, `perms.data.test.mjs`, `export.test.mjs` (copy app/lib/org and app/lib/data to tests/org and tests/data first if needed). See `STAGE-13-TEST-RESULTS.txt` for actual output.

### Manual acceptance (browser validation still required)

- As director, branch admin, and team admin within their scope, create a text or choices custom column and populate it. Remove, save, reopen, restore and save. Verify all old values, type/options, and permissions. Repeat for a shared column and inspect both a dataset and general table.
- Confirm a restored hidden field stays hidden from an agent (including history, search and export access); super agents cannot access Setup tables. Check another team's values remain unchanged.
- Add a column using a deleted name, choose create new; verify empty data. Rename the new column, then restore the old column. Check collisions. Test Cancel before save.
- Export without and with deleted columns on both screens; verify deleted headers and values, then permanently delete one and verify it cannot be restored or exported. Verify old/new history values have been redacted, and unrelated values remain.
- Test a moved general-table custom value (old owner extras retained in the row); purge it and verify unrelated same-key custom values survive. Confirm table type-change and table removal guards still work.

## Verification limits

The uploaded RAR had app source and test folder but no root Next.js package manifest/lockfile or installed Next/React/Playwright browser test tooling. Node unit tests using real fake-indexeddb transactions and syntax parsing were executed; no Next production build, browser E2E, visual verification or actual browser interruption test was run. Interrupted-save tests inject failures into the shared commit protocol, not real localStorage quota errors. Stage 13 implementation is delivered for local acceptance; do not advance to Stage 14 until browser verification and owner confirmation. Real server enforcement, simultaneous edits, and authoritative schema mutation guards are out of scope. Browser-side access checks are not production security. Counts are snapshots; close other tabs before purge. No live data was altered during development.
