# Stage 19 — Published Team Working Views

Merge this patch over the accepted Stage 18 project. No new application dependency or existing data schema migration is needed. Stop the dev server, close other app tabs, back up the source and browser data, extract into the project root (merge `app/` and `tests/`), then run `npm run dev`. Do not clear IndexedDB/localStorage. Stage 19 creates a separate `ops-team-views-v1` IndexedDB database, version 1, with `views` and `audit` stores. Include this database in backups. Existing `ops-data-v1` remains version 3. Reverting to an older build does not remove published views; that build simply does not understand them.

## Admin workflow

1. Open an authorized dataset or general table. Select **Personal view** (if no team view is active, the ordinary controls are already available).
2. Apply the usual per-column filters, dataset-type selector, search and header sorting. For example, Feedback = No Answer, or Current destination = None. This is your personal draft; it does not affect anyone else's published view.
3. Enter a view name, optionally an instruction for the whole team, and choose Prioritize or Focus. Click **Publish to Team**, then confirm. The name is required. Click **Team view** to preview what eligible users see. If already working in Personal view, publishing does not switch you away from it.
4. To replace a view, build the desired draft and publish again. To stop the team view, click **Clear published view** and confirm. Only one revision can be active per team/table. Clear keeps a revision tombstone, so stale publish attempts cannot silently resurrect an old view.
5. **View publication history** shows actor, time, action and revision to scoped admins; publication audit records also contain the committed definition. If another admin changes the view after you read it, your operation fails with a conflict. Click **Refresh team view**, review the latest revision, and explicitly publish or clear again. No automatic overwrite.

## Agent workflow

- A newly opened workspace defaults to Team view when a valid publication exists. An explicit Personal view selection or use of the ordinary personal filter/sort controls remains personal during publication changes. Personal search, filters, dataset selector and sort are not overwritten by publishing or clearing. The existing personal sort preference is retained; search/filter state remains in the current workspace, as before.
- Prioritize: all otherwise eligible rows remain visible. Matching rows come first; the published sort applies within each group with permanent row number as the stable tie-breaker. Focus: only matching eligible rows are shown in Team view. The agent can switch to Personal view and search all otherwise eligible rows. There is no Enforce mode.
- Team view shows name, instruction, author, mode and revision. Its shared filter/sort controls are not editable by agents; use Personal view to change your own filters/sort. Go to row # offers Personal view if the row is outside the team view. Returning to Team view does not discard personal settings. Table exports by admins follow the displayed team order and revalidate active row membership.
- No view bypasses table/column permissions, archives, Trash membership, or the strict current/previous calendar-month window. Agent assignment and feedback remain entirely manual and unchanged.

## Permission and schema policy

- The existing director/branch-admin/team-admin scope governs publication and audit; agents and super agents cannot publish/clear.
- A publication stores its exact predicate fields, search-field snapshot, sort and relevant type/option signatures. Filters use the existing choices/date operations, including empty values and existing orphan values. Current agent usernames can be chosen even if no active row has that assignment. Derived destination/dataset labels require the corresponding table access. Searches over hidden columns are not partially applied: the entire view becomes unavailable to that user, with a neutral message and personal fallback. No predicate, instruction, revision, ordering or match count is returned for that unavailable publication to agents. Static configured-choice changes, type changes or column deletion invalidate dependent views; unrelated hidden columns do not invalidate a view unless the search explicitly depends on them. New search columns do not silently expand an existing publication's search scope. Admins may republish or clear invalidated views. Dynamic agent-name choices retain exact matching semantics, including historical orphan values. Free-text instructions are authored by admins and must not contain restricted data; there is no automatic semantic inspection of admin-authored prose.
- This is browser-only simulation, not a security boundary against DevTools or a hostile client. Django will enforce permissions authoritatively later.

## Stability and scope boundaries

- During an active authorized editor, the current applied publication revision and displayed row-ID order are pinned, while values are read from the current eligible row set. A row that stops matching remains in place through the edit/save. Recompute order on exit. The page remains anchored to the editing row if preceding rows leave eligibility. Mandatory membership or column/permission revocation is not deferred. The existing grid waits for the save attempt to settle before closing its editor and blocks additional typing while saving. Full draft recovery, row version checks, reservations and lease ownership remain Stage 20/21 work. This is not a guarantee of cross-device edit safety.
- Publications are durable and atomic across IndexedDB connections in one browser profile, including the audit event. Notifications are local to a service instance. Other tabs must use **Refresh team view** or reopen their table; sessions are still shared through localStorage. Real automatic cross-tab events and independent tab identities are Stage 21. Different devices still do not share the database. The new store does not migrate old data. Table IDs are not reused; prior audit entries are retained even if a table is later removed.

## Tests actually executed

Run `node tests/run-stage19.mjs` from the project root. The test runner copies source modules to an ESM test directory and removes it afterwards. It requires the existing `tests/node_modules/fake-indexeddb` dependency (if absent, run `npm install` inside `tests`). 26 Stage 19 domain/storage checks passed, plus every earlier suite (2,905 reported checks in total). 100 application JS/JSX sources were parsed and relative imports checked. See `STAGE-19-TEST-RESULTS.txt`. IndexedDB concurrency was tested through fake-indexeddb, not a live browser. The full application build and browser acceptance suite were not executed: the supplied archive lacks the root package manifest and Next.js/React/Playwright dependencies in this environment.

Optional fresh-demo browser test (unexecuted here): with the app running and Playwright installed in your project, `node tests/stage19.browser.mjs` (or set `BASE` to a local URL). The test creates isolated demo storage and uses the normal sign-in workflow; never run against production data. Manual acceptance is required before Stage 20.

## Manual acceptance

- Admin changes filters without publishing; published view unchanged after reopening as another user.
- Publish Prioritize, verify matching rows first, others retained and permanent numbers unchanged. Publish Focus, verify nonmatches excluded. Publish from a general table using dataset type and verify Prioritize still retains other dataset types.
- Agent logs in, sees published author and instruction, cannot publish/clear. Switch to Personal view, filter/search/sort, return to Team and back to Personal; personal settings intact. Go to a row outside Focus explicitly through Personal view.
- Edit a focused row so it no longer matches. It stays through the active edit and disappears after save; verify edit persisted in personal view. Verify editing remains normal without a team view.
- Try stale publication by two admin tabs (same browser profile, same signed-in admin; both load the same revision, then first publishes before second confirms). Second must see conflict; manually refresh and review.
- Hide a predicate/sort/search dependency for an agent, or delete the configured column/change its choices. Verify neutral unavailable notice and personal fallback; no restricted instruction or priority order displayed. Test unrelated hidden column with a simple visible feedback filter.
- Clear publication, verify Personal view retains filters. Refresh/reopen; revision and audit survive. Verify archive/date exclusions, general-only Trash, row numbers, selection, transfers, import/export and permission restrictions still work.

Stage 20 is next only after acceptance: reservations, edit leases, row-version checks, Copy & Work, Finish & Next and conflict-safe Undo. Stage 19 does not implement those features.
