# Stage 21 — Live collaboration and reconnect simulation

Apply **after Stage 20**. The patch contains changed/new files only, not a standalone Next.js project. Extract into your existing project root (the folder containing `app/` and `tests/`), replacing the matching files. Do not delete your existing source, package files or storage.

## Upgrade once

1. Stop your development server and close the existing app tabs.
2. Back up your working project, then extract this ZIP over it.
3. Restart your usual development server (e.g. `npm run dev`).
4. Open the same origin you normally use. You will need to sign in again: login now uses tab-scoped sessionStorage rather than the previous shared localStorage login. Existing users/teams/tables/records/history are not reset.
5. The data database is upgraded additively from v4 to v5 (new revision store). Existing Stage 20 live reservations cannot be re-owned by the new tab identity; release before upgrading, or allow their existing TTL to expire. Do not clear storage to bypass a reservation or an upgrade.

## What changed

- Independent login per browser tab. Same-origin tabs share the demo database but do not share sign-out/sign-in state. A refresh of the same tab restores its identity and unexpired reservations; navigating within the app, signing out and back in as the same actor in the same tab retains that identity. A new document reached by normal full address-bar navigation may use a new identity. New/duplicated tabs do not silently receive an existing reservation. A Web Lock is used where available to detect duplicate document ownership; if the lock check is rejected, a new identity is used for safety. A cloned tab can initially copy the login value, but can sign out independently. Closing/disconnecting stops renewals; leases expire under Stage 20's five-minute reservation and one-minute edit-lock rules. No forced takeover.
- After successful row mutations, import/archive/restore/transfer/Trash, rename and purge, the storage transaction advances a team revision and broadcasts a metadata-only invalidation. The dataset and general membership views fetch current committed rows. Leases have separate revision counters and notifications; a lease heartbeat does not reload all data. The listener filters by team/table and never applies row content from messages. Published Team Views use their already versioned record, plus committed invalidations.
- BroadcastChannel is a fast path; the row revision and published view/lease polling (2.5 seconds nominal, subject to browser throttling) repairs missing/duplicate/reversed messages. Schema and column permissions continue using localStorage's cross-tab storage event with focus and five-second fallback; org account changes use committed org invalidations and a five-second fallback. Security projection updates and write guards take precedence over pinned orders. Browser-only cross-store authorization is not a production atomic security boundary.
- Personal/Team switching, personal filters and sorting, row lookup and pagination are allowed during reservations. Only an actual cell editor disables unsafe view changes. The reserved row remains accessible from the **Go to reserved row** control. If a filter excludes it, the user can explicitly clear personal filters and locate it; a different authorized table can be linked. A reservation remains exclusive even when not visible.
- Incoming edits update values without discarding the current working order while a reservation or editor is active. Explicit navigation intentionally changes the order. Newly published Focus/Prioritize may wait during a call; use Personal view or Apply latest team view to choose deliberately. Date cutoff, membership loss and access changes are not deferred. Finish & Next selects an eligible next row from the previous order in the refreshed view, if there is one; otherwise it reports no next row. It never starts or reserves the next row.
- Draft recovery stores only the edited cell draft per actor/table/tab in sessionStorage, including its observed row version. It does not save the row or lease token. Failure/disconnect leaves the draft uncommitted. Use **Keep draft and close** after a failed save, then **Review in editor** to see the current committed value, acquire a new/fresh lock and deliberately commit. Refreshing the tab with a draft can also recover it. A stale draft is not automatically written, and a hidden/out-of-scope cell's content is not shown in the recovery panel. A new tab cannot read the old tab's draft through the UI. Browser/tab close can discard sessionStorage; this is not a durable offline queue. Only one recovery draft per actor/table/tab; review/discard it before editing another cell.
- Demo collaboration diagnostics: Normal, Drop, Duplicate, Hold on outgoing broadcasts; Deliver held events in reverse. The polling fallback is deliberately still active. Simulate disconnect pauses table mutations and background data updates; when reconnected, current snapshots are refetched and conflicts are checked. The existing manual Refresh rows / locks and Refresh team view buttons remain optional recovery controls.

## Manual acceptance tests — use test data, not real customer data

Open two tabs in the **same browser profile and same origin**, e.g. both `http://localhost:3000`, not localhost vs 127.0.0.1 or separate incognito profiles. Use agent A and agent B or a team admin for the second login. Both need access to the same team/table; prepare three or more rows with distinct permanent row numbers. No automatic assignment or phone-level exclusion changes were made.

### A. Live changes / independent sessions

- Sign in as A in tab A, B in tab B. Confirm signing out in B does not sign out A; sign B back in.
- Open the same dataset in both tabs. A edits an allowed cell, commits it, and B sees the committed value without manual refresh.
- While A has a cell editor open, B sees Editing: A and cannot edit that row (or its general appearance). After save/close B can edit. Repeat with a reservation and confirm Start Working does not assign the Agent column.
- Admin imports a small Excel batch; agent sees new rows after commit. Transfer a row into an authorized general table; corresponding dataset/current destination and general table reflect the transfer. Trash from general removes only general membership. Archive and restore batch/selected rows; dataset view changes without disturbing independent general membership. Check active reservations block archiving.

### B. The two reported Stage 20 issues

- A reserves row #N. Refresh tab A with F5. The row should still identify A as owner; the work controls should be available and **Finish Working / Release** should release it. Confirm a second row can then be reserved. Sign out/back in within tab A before expiry: recovery should still work.
- While A works, open a third tab with A's login (including duplicate-tab if available). It must not gain A's original reservation token or start a second customer. Release from original tab A. If A closes its tab instead, wait for the existing five-minute expiry (do not clear storage).
- A reserves #N; B publishes Focus then Prioritize. A's current work stays stable. A can click **Personal view**, search for another customer, filter and sort without releasing #N. The work indicator remains. Attempt to Start Working on another row: blocked. Click **Go to reserved row**, confirm clearing filters if necessary, then Finish & Next or Release.
- Repeat by logging out in A, publishing as an admin in a separate tab, then returning to A. Personal view must be available even while the original reservation is active. Use Apply latest team view / Team view intentionally if you want the new ordering.

### C. Stability and lost events

- In a dataset with several pages, work on a middle row. In B edit a different row so it would sort above or below A's current row; create a new batch or publish a new Focus view. A's working order and scroll should stay stable; committed visible cell values should update. Finish/Release and verify the refreshed order. Check deliberate personal search/sort still works while reserved.
- A stays in Personal view with a search or filter. Admin publishes/clears a view. A's personal state must not be overwritten. Switch to Team view to verify the latest publication.
- In admin tab set outgoing events to Drop, change an unlocked row. Agent should still catch up through revision polling. Set Duplicate, change again. Set Hold, make two commits, then Deliver held events in reverse. Agent must converge on the current value (never revert to old value). Restore Normal.
- Admin changes an agent's visible/editable permissions while that agent has a row selected (or active editor on a different field). Verify hidden values disappear and revoked edits are rejected. Permission changes may be constrained by Stage 20 schema guards for actively locked rows. Test team isolation with an account from another team.

### D. Offline draft and reconnect

- Open an editable cell in A; type a new value but don't commit yet. Click Simulate disconnect and attempt Enter to save. The saved value in B must remain unchanged.
- Click Keep draft and close. While disconnected, try another mutation: it must fail. Leave disconnected until the edit lock expires if necessary. B edits the same cell, then A reconnects. A should receive the new saved value. Review in editor must display the recovered draft/current value and let A explicitly reapply or discard; no automatic replay.
- Test refreshing A's tab with an unsaved draft (confirm the browser's leave dialog). Review the recovered draft after sign-in/refresh. Ensure a competing agent's reservation cannot be overridden, and a revoked or unavailable field is not exposed. A same-tab refresh before reservation expiry should still recover the reservation.

## Automated verification

From the root of your project run:

```sh
node tests/run-stage21.mjs
node tests/stage21-transport.test.mjs
node tests/run-tests.mjs
```

The preceding Stage 13–20 test runners remain compatible; three exact DB-version expectations were updated from 4 to 5. The 14 Stage 21 tests exercise domain/storage/revision/draft behavior with fake-indexeddb. The four separate Node worker tests exercise real native BroadcastChannel delivery and the fault modes. See `STAGE-21-TEST-RESULTS.txt` for the actual results and the existing regression checks.

An optional browser primitive harness is provided in `tests/stage21-browser-primitives.py` (Python Playwright with installed Chromium; set CHROMIUM_PATH if using an existing browser, or install the Playwright Chromium). It tests actual sessionStorage/Web Locks/IndexedDB/BroadcastChannel across disposable same-origin pages; it is not a full UI test. It could not run here because the Chromium binary was unavailable. The supplied original project archive lacks a root package manifest and Next.js runtime dependencies, so the full Next.js build and visual/browser end-to-end flow were not run here. Run the manual checks in your own working project before approving Stage 22.

## Remaining boundaries

This is same-browser-profile frontend simulation, not cross-device collaboration, production access security, or an offline write queue. The UI shows active lease owners and connection state, not an authoritative online-user roster. Background tabs can delay timers. Browser data is locally accessible; use synthetic data. Django/DB/real-time transport and authoritative lease enforcement remain the backend phase (Stages 23–27). Stage 22 is frontend acceptance and pilot evaluation, not backend implementation.
