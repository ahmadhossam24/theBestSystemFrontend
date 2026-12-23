# Stage 22 — Human pilot and acceptance scorecard (not yet run)

## Safety and reproducibility

Use a disposable test browser profile and test team. Never upload real customers or use the synthetic phone values in a real dialer; paste into Notepad or a blank text input instead. Frontend live collaboration only works in tabs of the same browser profile and same origin. 10/20 simulated actors in the automated test are independent service instances, not real people or 20 internet-connected browsers. Repeat across separate devices later in Stage 26/27.

Generate XLSX fixtures from your existing frontend root (requires its existing SheetJS xlsx dependency):

```sh
node tests/generate-stage22-pilot.mjs
```

Creates `stage22-pilot-data/pilot-5000.xlsx`, `pilot-20000.xlsx`, `pilot-extra-10.xlsx`. First two records intentionally duplicate invalid all-leading-zero call identifiers. Batches have varied feedback and empty Agent. Upload each size to a separate fresh test dataset/team, not both to the same table. Extra file is a second batch. When testing a role, set Agent and Feedback editable, Contact phone and Name readable, Agent notes as locally appropriate; set a hidden column for permission checks. Create two general destination tables. Seed enough demo agents to represent your team. Use same data and equivalent permissions for Sheets baseline.

## Suggested procedure

1. Recruit representative agents (including a new and an experienced agent) and the team admin. Briefly demonstrate work controls; then let them perform tasks without coaching. Record their device/browser and time. Use 5,000 first, then 20,000 on a typical work machine. Repeat same task sequence in a disposable Google Sheets copy, alternating first product across participants to reduce learning bias. Use the team's normal Sheets process, not an artificially slowed workflow. Compare capability differences separately (e.g. reservation, immutable row IDs, admin focus); mark N/A if Sheets has no equivalent.
2. Admin imports file, reviews duplicate warning and confirms; verify count and permanent row numbers. Agents must see import without refresh. Check personal search by full synthetic name, phone, feedback filter and row reference.
3. Agent starts at top. Use Copy & Work and paste into the simulated dialer; verify exact text including zeros, Agent column stays unchanged until deliberately edited. Manually select own name before/after the simulated call; save feedback and optionally note. Transfer eligible row, confirm retransfer when needed; Finish & Next; make 10 synthetic calls (about one minute of simulated waiting per call if comparing entire calls; separate admin/agent handling time from wait). Skip another agent's reservation and try ordinary copy/range copy. Verify that no click accidentally edits or selects an unintended row. Compare one-cell and multi-cell copying, keyboard navigation, direct row references, page sizes 10/50/100/200, compact mode, sticky row labels/headers, scroll and resize.
4. Second agent concurrently competes for same row. Verify only one wins; another record with same contact identifier can be reserved. Concurrent edits without reservation require edit lock. Same-tab F5 restores unexpired reservation; separate same-account tab can't release or acquire another. After successful transfer, original dataset row remains. Test agent Trash and retransfer confirmation. Check history actor and unchanged row number.
5. Admin publishes Prioritize then Focus while agents work. Existing working order stays stable, latest committed cell values update. Switch Personal view while reserved, search, use Go to reserved row; finish/release. Verify upcoming priority behavior and publication revisions. Admin can clear; agent cannot publish. Test admin changing a permission on unlocked row; revoked data inaccessible through UI and other-team account denied.
6. Admin uploads extra batch; selected rows archive/restore; archive full batch with reservation active (blocked), release, archive successfully, verify general rows unaffected; restore. Agent cannot access historical export/Trash management/admin batch functions. Old rows not displayed; use automated fixed-clock rollover assertions for calendar boundary rather than changing workstation clock.
7. Recovery: simulate disconnect with active edit, try save, Keep draft and close, reconnect, review current value & reapply/discard. Repeat with peer completing newer edit after lease expiry. Test dropped/duplicated/held events as in README-STAGE-21; allow polling and browser timer throttling. No silent overwrite, wrong ownership or lost draft in same tab.
8. Keyboard-only navigation: tab to grid and utilities; arrows/Shift+arrows, Enter/F2, Escape, Ctrl+C, Ctrl+Z, resize with arrow keys, page navigation, dropdown and modal focus/return. Try 100% and 125% zoom, compact/normal, actual desktop size, screen reader if used. Check text legibility, clear focus/selection vs editing vs reserved, label announcements, status and error readability, action discoverability, no trapped focus. Note any accessibility issue specifically; this isn't a certified accessibility audit.

## Record actual observations — one row per participant, tool and task

| Participant / role | Product / row count | Task / repetitions | Time (s, excluding call wait) | Mouse clicks | Keyboard actions | Accidental selections/edits | Save errors | Recovery attempts / successes | Help prompts | Notes |
|---|---|---|---:|---:|---:|---:|---:|---|---:|---|
| | | | | | | | | | | |
| | | | | | | | | | | |

For grid responsiveness, record seconds from input to usable result for (a) initial dataset open, (b) targeted search, (c) filter, (d) team publication visible, (e) page change, (f) scroll/keyboard navigation, (g) import/batch archive, (h) edit visible in peer tab. Test 3–5 repeats per workload and record median and worst observed with browser/device details. Observe stalls, dropped selection and focus/scroll jumps. Do not compare Node benchmark numbers to real Sheets interaction latency.

| UX topic | Sheets observation | Frontend observation | Action / severity |
|---|---|---|---|
| Top-to-bottom calling speed | | | |
| Targeted search / row communication | | | |
| Copy / keyboard / selection | | | |
| Assignment + feedback + transfer | | | |
| Team priorities + concurrency | | | |
| Upload + archive | | | |
| Errors and reconnect recovery | | | |
| Learnability and accessibility | | | |

Ask each participant what felt slower/confusing, and what Sheets feature they would miss most. Record real observations, not guessed numbers. Compare median task durations separately for novice/experienced users when sample permits. Proposed gate to discuss with owner: no critical incorrect writes, cross-team leakage in UI, identity loss, stuck reservation or unexplained data loss; normal calling tasks comfortably competitive with Sheets given safety features; all serious visual/keyboard blockers resolved. If a measured problem occurs, document workload, reproduction, severity, expected/actual, and whether it blocks Stage 23. Do not invent a pass if the scenario was not tested. Production server security/performance is a later gate.

## Owner sign-off (leave unchecked until actually accepted)

- [ ] Accumulated automated regression and synthetic workload results examined
- [ ] Agent/admin workflow exercised with representative users; compare Sheets and record actual evidence
- [ ] Browser/UI features, editable/read-only/hidden fields, date and archive boundaries accepted
- [ ] Concurrency and recovery accepted; no critical open blockers
- [ ] Accessibility and speed reviewed; remaining product issues documented
- [ ] Frontend adapter contract baseline accepted
- [ ] Explicitly authorize Stage 23 (Django architecture and data foundation)

**Current status:** automated validation produced; owner-led browser and human pilot pending. Frontend simulation is not approved for production.
