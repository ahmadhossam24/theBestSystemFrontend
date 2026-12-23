# Stage 22 — Final frontend validation and synthetic pilot

Apply **after Stage 21** as a changed/new-files-only patch. Stop your dev server, back up your project, extract into your existing project root replacing matching files, then restart normally. No runtime packages, storage migration, backend, schema change, or reset of your current data. Continue using your complete project with its original Next.js package files.

Stage 22 is the final frontend acceptance gate. This patch does not introduce new workflow rules. The only application source modification is a measured performance improvement in `app/lib/data/teamViews.js`: calculate the active Cairo calendar window once per evaluation rather than for every row. Membership and ordering rules are unchanged.

## Automated verification

From your project root (Node recent enough for existing Web Crypto tests; Node 24 was used here):

```sh
npm ci --prefix tests
node tests/run-stage22-regression.mjs
node tests/run-stage22.mjs
```

The first command installs the existing test dependency (fake-indexeddb), not new app dependencies. The regression runner executes Stages 13–21, the earlier permission/org/domain suites and native BroadcastChannel tests. It uses temporary copies of app modules; run on its own, not alongside other legacy test runners. The Stage 22 harness runs 5,000 rows/10 independent actor services and 20,000 rows/20 actor services against fake IndexedDB. Use `--small` for the 5,000 case or `--view-only` to run only in-memory view benchmarks. It verifies row numbering, imports, duplicate warnings, role rules, reservation races, manual assignment, locked edits, copy, targeted search, Focus/Prioritize, transfers, Trash, selected/batch archive and restore, date rollover. See `STAGE-22-TEST-RESULTS.txt` for actual output and limits.

## Browser and human pilot

1. Read `STAGE-22-PILOT.md`. This supplies the full manual acceptance workflow, benchmark instructions, blank metrics scorecard for comparable Google Sheets testing, and owner sign-off.
2. Run `node tests/generate-stage22-pilot.mjs` with your existing frontend's xlsx package to create 5,000/20,000-row and 10-row synthetic Excel files. Use a new test team/dataset for each size. Never dial the synthetic identifiers. The generator writes workbooks locally; no actual customer data is included.
3. Run your normal app. Test with agents and admin; use the same origin/profile to test tab-to-tab simulation. Repeat critical Stage 21 checks (same-tab refresh, Personal view while reserved, live row/view, missed events, reconnect).
4. Optional existing Playwright scripts: from project root, after starting your app with the normal dev command, run `node tests/stage15.browser.mjs`, `node tests/stage16.browser.mjs`, `node tests/stage17.browser.mjs`, `node tests/stage18.browser.mjs`, `node tests/stage19.browser.mjs`, and `node tests/stage20.browser.mjs` separately if Playwright and Chromium are installed. They use isolated browser contexts; see script headers for requirements. Stage 21 has a separate `python tests/stage21-browser-primitives.py` (Python Playwright, Chromium) for real browser transport/session/IndexedDB primitives. Check each failure rather than treating the scripts as substitutes for a human pilot.
5. Review `FRONTEND-ADAPTER-CONTRACT.md`, the proposed baseline for Django integration. It freezes behavior, not REST URLs or final backend technology decisions.

## Known limitations and gate

The original archive available to this implementation did not include the frontend root package manifest/runtime dependencies; Chromium's executable binary was also unavailable. A full Next.js build, visual browser/user tests and Excel generation could not be validated here. Node timings exercise domain computation and fake storage, not actual browser, network or agent task times. Local simulation cannot enforce production security, support devices across a network, or provide a durable offline queue. The frontend's all-row query and view evaluation may still be expensive at scale; confirm observed latency on agent hardware and plan server-side pagination/filtering at Stage 25. Source review is not an accessibility certification. No real Sheets comparison was performed.

**Do not move to Django until you accept the frontend UX and evidence.** Report pilot results and blockers (including any speed/navigation/clipboard concerns). If accepted, explicitly authorize Stage 23 — Django architecture and data foundation. Stage 23 will agree server stack, models/constraints, concurrency, API/error/event design and migration/testing requirements before later integration. No backend work is present in Stage 22.
