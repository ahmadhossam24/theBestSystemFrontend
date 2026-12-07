# Operations Dashboard — Implementation Roadmap

**Revision:** 1.0 · 2026-12-07  
**Status:** Proposed implementation sequence for approved product decisions. No code written or tests run in this documentation pass.  
**Baseline:** Stage 12, as described in `PROJECT-OVERVIEW.md`.  
**Companion:** `ARCHITECTURE.md` — authoritative decision register A01–A10, B01–B14, C01–C12 and technical design.

## 1. Execution agreement

Complete frontend design and simulated workflows before starting Django. Extend existing project; no rewrite, external grid migration or unrelated feature expansion. Finish one stage at a time, verify actual tests, deliver only new/changed files in a merge-ready ZIP with README, and obtain owner acceptance before proceeding. No backend work in Stages 13–22. Do not claim browser simulation provides production security or real cross-device collaboration. Stage numbers continue the established project history.

At the beginning of each stage: inspect current merged files, compare to source overview and latest accepted ZIP, run relevant baseline tests, identify dependencies and clarify only stage-specific open rules in the architecture specification. Preserve all approved decisions. If a prerequisite is absent or tests fail, report and resolve before advancing. Do not assume partial/unreleased files exist. Keep pure functions testable in Node and preserve existing UI test IDs wherever possible.

At the end: provide change list, user-facing behavior, migration/backup/reset instructions, actual test commands/results (including failures/skips), remaining limitations, merge instructions and acceptance walkthrough. Separate tests from production code. Never fabricate passing tests. No real customer data or production credentials in frontend demos. Back up existing local storage before destructive reset; clearing browser data is a demo-only choice, not a migration strategy for real data.

## 2. Stage overview

| Stage | Scope | Depends on | Main exit condition |
|---|---|---|---|
| 13 | Column lifecycle | Stage 12 | Deleted values recoverable; purge explicit and scoped |
| 14 | Table refactor and service boundaries | 13 | Existing behavior preserved; data access decoupled |
| 15 | Custom spreadsheet UX | 14 | Fast keyboard/copy/edit workflow, measured grid |
| 16 | Permanent row numbers and ordering | 14–15 | Stable team-unique references, lookup |
| 17 | Upload batches, duplicates, dataset archive | 16 | Batch/row archive and restore independent of general membership |
| 18 | Trash, date windows, historical access | 17 | General-only Trash; strict calendar visibility |
| 19 | Team Working Views | 18 | Published priorities/focus; private search independent |
| 20 | Reservations, edit locks, calling flow, Undo | 19 | Atomic simulated exclusion and version-checked writes |
| 21 | Live collaboration and reconnect simulation | 20 | Independent demo agents, live stable updates and conflict recovery |
| 22 | Frontend validation and sign-off | 21 | Agent pilot and frontend acceptance gate |
| 23 | Django architecture, schema and environment | 22 | Approved server contracts, constraints and migrations |
| 24 | Auth, org and permission APIs | 23 | Server-enforced access and real sessions |
| 25 | Data, import, lifecycle and query APIs | 24 | Real persistent operations replace simulation |
| 26 | Authoritative concurrency and real-time events | 25 | Cross-device locking, reservations and live views |
| 27 | Frontend API integration, migration rehearsal | 26 | End-to-end workflows on Django, secure cutover rehearsal |
| 28 | Production readiness and controlled pilot | 27 | Security, performance, recovery and business sign-off |

Stages 23–28 are proposed subdivisions of the backend phase, not an instruction to implement now. Stage dependencies are sequential by default. Stages 17–19 must expose mutation guards and conflict outcomes from Stage 14 even before actual simulated locks exist; Stage 20 installs and tests those guards, Stage 21 propagates updates across tabs.

## 3. Frontend phase

### Stage 13 — Recoverable column lifecycle

**Goal:** finish the previously approved but undelivered work from overview §9. Not a new requirement.

**Implementation scope:** inspect `setup-table/lib/tableSchema.js`, `hooks/useTables.js`, `TableFormModal`, `DefaultColumnsModal`, `ColumnListEditor`, `lib/data/db.js`, `xlsxExport.js`, permissions and history. Add deleted-column metadata and retired-key handling for shared and custom columns; count affected values; restore original key and data; same-name restore/new decision; permanent purge with explicit confirmation; deleted-column export option and appropriate labels. Keep system columns protected. Design recoverable multi-store updates; no partial silent purge. Settle historical value retention/redaction and permission restoration before writing purge logic.

**Acceptance tests:** delete then restore populated custom and shared column; all authorized admin roles within scope; wrong-team deny; same-label collision and new blank column; purge actual scoped values but retain retired key; export with/without deleted columns; history and hidden permission regression; simulated interrupted save; no unrelated data affected.

**Gate:** owner confirms restored data and explicit purge UX. Active-edit/schema guards added at Stage 20; Stage 13 does not claim concurrency support yet.

### Stage 14 — Custom table refactor and domain contracts

**Goal:** prepare for new features without turning the existing table page into a monolith. A01, A09, B13.

**Scope:** split workspace orchestration, grid renderer, view/filter controller, edit/draft controller, selection/clipboard, toolbar and service adapter. Preserve route wrappers, roles, scope, permissions and table behavior. Centralize mutation authorization and typed outcomes; design read/query, mutation, history and subscription interfaces. Introduce testable clock/ID and mutation guard seams, version/operation metadata as needed, no real server. Avoid visual redesign here; isolate behavior-preserving changes. Candidate files from overview: `app/tables/[tableId]/page.js`, `EditableCell`, `ColumnFilters`, `TablePagination`, `useTableRows`, `db`, `dataRules`, `agentPerms`, `transfer`, `bulk`, `history`. New paths/names are implementation decisions, not mandatory.

**Acceptance tests:** existing import/edit/filter/bulk/transfer/export/history behavior unchanged; same-team and cross-team direct URL permissions; hidden column not in search or clipboard; all role scenarios; repository adapter contract, error states and operation guard seams; baseline regression suite.

**Gate:** no new business behavior, tests show refactor preserved current functionality.

### Stage 15 — Spreadsheet experience and performance

**Goal:** make repetitive work faster, not recreate all Sheets functionality. A01, B13.

**Scope:** sticky header and row-reference area (temporary until Stage 16), compact rows, adjustable widths, collapse sidebar, efficient search/filter UI, arrow/Tab/Enter navigation, visible cell focus and selection, inline editors and choice keyboard support. Ctrl+C single cells/ranges/rows as tab-separated text; leading-zero phone numbers preserved. Single editable-cell paste where useful; no range paste engine. Configurable pagination (proposed 50/100/200) or measured virtualization; preserve anchor and selection by stable ID. Preferences per user/table. Avoid modal per call, keyboard traps or accidental actions while editing. Use representative synthetic datasets to profile rendering and typing.

**Acceptance tests:** navigate/edit without mouse; read-only/hidden cells cannot be written/copied improperly; native text editing shortcuts; copy values including tabs/newlines and phone leading zeros with defined escaping; copy range with permitted columns only; paste invalid value rejected; resize/density preferences independent; 5k and 20k dataset benchmark on agreed hardware (proposed sizes, record actual timings); no focus loss during ordinary updates.

**Gate:** walkthrough with representative agent; settle performance thresholds from measurements rather than assume acceptable speed. Undo completed in Stage 20 with actual version checks.

### Stage 16 — Stable row identity, numbering and sorting

**Goal:** make references such as “row 344” reliable. A06.

**Scope:** team-scoped permanent sequence and immutable rowNumber, retain underlying ID; deterministic legacy backfill and high-water counter; import/demo allocation; display pinned read-only number; go-to-row and copy row reference/link with team scope; stable sorts with final row-number tie-breaker. Confirm default order with owner: recent uploads priority vs ascending row number. Do not recycle or renumber during archive/restore/transfer. Prepare Current destination system column in Stage 18 or implement read-only base now if helpful.

**Acceptance tests:** same number across dataset/general/history; independent team sequences; concurrent simulated import allocation atomic; sort/filter/page changes no renumber; non-reuse after archival; authorized lookup and wrong-team/hidden/out-of-window rejection (date enforcement added Stage 18); repeat migration idempotent; legacy reference mapping documented.

**Gate:** row references usable by two independent users with different views; no index-based identity.

### Stage 17 — Upload batches, duplicate warnings and archive

**Goal:** replace daily deletion with recoverable dataset queue management. A07, B01, B04, B08–B10, C03.

**Scope:** unique batch ID and metadata per successful Excel import; atomic row/sequence/history/batch commit or recoverable staging; legacy provenance migration with explicit ambiguity handling; duplicate import preview using agreed normalization and same-team scope, including within-file matches; allow import without deduplication/merge. Batch management screen: filename/time/uploader/counts, destination and feedback presence, no inferred completion. Archive/restore batch, multiple batches by date/time, selected individual dataset rows; independent exclusion state. Preserve transferred rows and general membership. Preview conflicts; domain mutation guard seam now, active reservations actually enforced in Stage 20. Retain existing SheetJS date and file signature checks and export behavior.

**Acceptance tests:** two imports with identical timestamp get distinct IDs; failed import leaves no partial batch or duplicate rows; retry idempotency; duplicate phone allowed with warning; original phone formatting preserved; 1,000-row batch with 300 general members archived hides dataset only; restore batch preserves individual exclusions; restore individual while batch archived remains hidden; cross-team deny; conflict guard rejects affected active rows using simulated test fixture; legacy provenance flagged if ambiguous.

**Gate:** admin can replace yesterday’s working queue without deleting underlying records or changing general tables. No claim of active lock enforcement in running UI until Stage 20.

### Stage 18 — General-only Trash, calendar windows, historical records

**Goal:** preserve the approved distinction between dataset and general membership. A05, A08, B01, B06–B07, B11–B12, C05–C07, C11.

**Scope:** current general destination state and entry timestamp; dedicated logical Trash with provenance, history and scoped restore. All agents can trash accessible general rows; original dataset visibility unchanged. Allow retransfer from dataset after confirmation when already elsewhere or in Trash; confirm stale target again, no same-target date reset. Add read-only filterable Current destination, respect hidden table information. Strict current/previous month visibility based on upload vs current general entry; historical admin-only query and export; no unfinished exception or completion classification. Resolve dedicated Trash view access, dataset-only trash eligibility, restore date and history mutation rules before implementation. Migrate trustworthy transfer dates; flag unknowns. Handle timezone and midnight behavior explicitly. Preserve shared values and custom extras.

**Acceptance tests:** dataset→Accepted→Rejected→Trash leaves dataset intact; agent retransfers from dataset with explicit confirmation; no duplicated record; wrong team deny; assigned-to-another allowed absent locks; batch archive only hides dataset; restore does not activate archived batch; November/December visibility and January 1 rollover, year/leap month boundaries, UTC vs Cairo; edited old row remains historical; new general membership date governs eligibility; stale confirmation fails; agent direct URL/search/export/history cannot bypass cutoff; current destination filter respects permissions.

**Gate:** owner validates Trash semantics and strict cutoff. No permanent row deletion.

### Stage 19 — Published Team Working Views

**Goal:** coordinate team work without remote-controlling personal search. A02, B05, C04, C10.

**Scope:** one versioned active view per table; publish and clear by scoped admin; Prioritize (matches first) or Focus (matches only in team view); typed filters, sort and human instruction; visible author/mode indicator; independent personal view, return to team; no Enforce. Validate schema and column permissions, neutral unavailable state for hidden predicates. Stable ordering and active editor anchor. Live cross-tab publication wired Stage 21; Stage 19 proves state behavior and UI with local/simulated service changes.

**Acceptance tests:** admin draft filter does not change agent view; publish applies intended matching/order; focus excludes nonmatching but personal view can search eligible records; no archive/date bypass; one active view per table; stale publish conflict; team isolation; hidden predicate cannot leak counts/order; deleted filter column invalidation; active row stops matching but current authorized edit survives until safe boundary.

**Gate:** team admin can publish the same instruction currently communicated manually in Google Sheets.

### Stage 20 — Reservations, edit leases, version checks and calling workflow

**Goal:** implement concurrency-safe local semantics before broadcasting. A03–A04, B02–B03, B10, B14, C01–C03, C08–C09, C12.

**Scope:** durable IndexedDB transactional simulation for reservations and edit locks; one reservation per user and row, unique session/token ownership, renewable expiry; row version and conditional cell patch, atomic history; temporary exclusive access for transfers/bulk/archive/schema as applicable. Start Working and Copy & Work (reserve first, copy second); assignment entirely manual; ordinary copy not reserving. Finish/release only after safe handling of drafts; no automatic switch to other reservation. Finish & Next selects next available row in current order without auto-calling/reserving or skipping rows by feedback. Permit edit without reservation with lock; block other holders. Only row IDs checked, duplicates may reserve separately. Undo own eligible cell changes with per-cell mutation check, row version and permissions. Settle TTL/heartbeat/force release/transfer-finishing and no-next behavior with owner. Add saving/conflict indicators and deterministic disconnect harness.

**Acceptance tests:** two users concurrently acquire same row, exactly one success; two distinct rows with same phone can be reserved; one user two sessions cannot reserve two rows; failed reservation does not copy or assign; Start/Finish never changes Agent; copy failure fallback; assignment to another does not block transfer; cross-table lock on same underlying record; edit without reservation works; stale token/version rejected; expired lease takeover; mutation/history atomicity; active rows block batch/selected-row archive; bulk edit explicit unlocked subset; Finish & Next skips others’ locks/reservations but not based on feedback; no auto-reserve; undo own untouched cell succeeds, later edit by other user or ABA rejects, hidden field denied; draft preserved on simulated failure; no unsafe offline commit.

**Gate:** deterministic multi-actor domain tests pass and workflow works locally. No real cross-device concurrency claim.

### Stage 21 — Live collaboration, view stability, reconnection

**Goal:** simulate realistic multi-user coordination in same browser profile. A09, B14, C10.

**Scope:** demo-only independent tab sessions; BroadcastChannel committed events, revision checking and snapshot refetch; update cells, row locks, reservations, batch/transfer/Trash, schema/permissions and published view events. Preserve active editor/reservation, selection, scroll anchor and personal state; defer disruptive reorder until safe; security changes immediate. Reconnection with authoritative snapshot, draft review, reacquire lease, version validation; deterministic event drop/reorder/duplicate, timeout and network mock. No full offline queue. Presence is simulated, not real users across devices.

**Acceptance tests:** two tabs different actors share changes; same-row edit race; dataset/general live sync; import/archive/restore/Trash event; shared view publishes to team while private view independent; no scroll jump during call; newly unmatched active row stable until finish; permission revoke immediately hides values and denies save; dropped/duplicate/out-of-order event recovered; tab close/expiry; disconnect during edit and save, stale draft review; other team not receiving unauthorized data in simulation; no stale whole-row overwrite.

**Gate:** realistic same-origin simulation validated; explicit disclosure that client storage remains insecure and cross-device behavior requires backend.

### Stage 22 — Frontend acceptance and pilot with synthetic data

**Goal:** validate actual agent/admin usability before backend investment. A10.

**Scope:** run complete role and data regression suite; representative agents exercise top-to-bottom call workflow with external dialer simulated, targeted search, manual assignment, copying, feedback, transfers and Trash; admin publishes view, uploads and archives batches. Measure task time, clicks, keyboard actions, accidental selections, save errors, grid performance, recovery success and learning friction. Compare with comparable Google Sheets workflow; no fabricated statistics. Use realistic synthetic data (proposed 5k/20k rows, 10–20 simulated actors; tune to real workload). Verify date rollover, lost events, locks and role boundaries. Review accessibility, focus, visual density, error messaging and help. Fix only validated blockers in scoped sub-stages; update architecture if owner explicitly changes rules.

**Gate:** owner accepts frontend UX, required features and test evidence; unresolved product issues documented; frontend adapter contracts frozen for backend design. Simulation is not production release. Obtain explicit approval to start Stage 23.

## 4. Backend phase (design outline; do not start now)

### Stage 23 — Django architecture and data foundation

Agree real backend requirements, deployment and library versions; Django REST API, PostgreSQL, Channels/ASGI, Redis proposed for events/presence. Define API/error/event contracts, models and migrations, foreign keys and team constraints, rowNumber uniqueness and counter, batch membership, exclusive general destination, timestamps, history, view revision, lease ownership and idempotency. Choose atomic transactions/outbox/recovery, test DB and CI. Security threat model, data retention and migration policy; real data only in approved secure environment.

**Tests/gate:** migrations forward/rollback/rehearsal, constraints reject invalid cross-team relationships, sequence concurrency, time/date semantics, fixture integrity, backup/restore prototype. Owner approves technical decisions before migration of any data.

### Stage 24 — Authentication, roles, org and permissions

Real sessions, password security, HTTPS/CSRF and rate limiting; server role/action enforcement, branches/teams/users CRUD with existing deletion/username rules; table/column permission APIs; audit scope; WebSocket authentication groundwork. Adapter swap for auth/org, no trusting localStorage actor identity. Preserve existing UX.

**Tests/gate:** unauthorized direct requests denied, role matrix including lower-rank boundaries, cross-team URLs/IDs, revoked/deleted users, session expiry/logout, CSRF, password reset and audit leakage checks. No frontend-only authorization.

### Stage 25 — Persistent data and lifecycle APIs

Implement authorized table/column config, query/filter/search/sort/pagination and row lookup; import previews and atomic import, export, transfers, Trash, batch archive/restore, historical dates, history, published views, row version checks. Include permission-safe counts and system column behavior. Incrementally swap data adapters. Implement mutation guard contracts even before real-time transport; no production release yet.

**Tests/gate:** all Stage 13/16–19 rules against real database, concurrent sequence/import, transactional failure rollback, duplicate warning not rejection, date cutoffs, general-only Trash and archive independence, query/export leakage, idempotency and index/query measurements.

### Stage 26 — Authoritative leases and live synchronization

Real atomic per-row locks/reservations with expiry/fencing and per-user uniqueness across devices; database commit rechecks lease and expected version. Redis/Channels event transport proposed; don't rely on a transient Redis lock alone to authorize database write. Publish only after commit with safe event scope; resync on gaps. Online presence distinct from reservation. Server-enforced Undo, bulk/transfer/archive conflicts and permission revocation. Rate limits, event authentication and reconnect behavior.

**Tests/gate:** independent clients/devices racing same row, expired holder rejection, distinct duplicate-phone rows allowed, multiple workers, restart and Redis failure, database rollback no success event, missed/duplicate/out-of-order events, authorization of every subscription, reconnect and draft conflict. Load test on agreed realistic concurrency.

### Stage 27 — Complete integration and migration rehearsal

Remove simulation dependencies from normal mode; use frontend service adapters for real APIs/WS. Keep synthetic demo separate. Migrate agreed data from legacy Excel/Sheets or browser demo if explicitly required; do not assume browser storage contains production data. Document mappings, preserve phone text, row IDs/numbers/history where trustworthy, flag ambiguous timestamps and duplicate records. Backfill and reconcile counts across source, batches, general destinations and Trash. Rehearse rollback, access review, repeat end-to-end workflow against Django; prohibit dual-write ambiguity.

**Tests/gate:** independent actor browsers, all role and collaboration workflows, migration counts/checksums or equivalent reconciliation, retry/rollback, permissions/export/history comparison, no leaked local sessions or stale simulation cache. Owner verifies migration report.

### Stage 28 — Production readiness and controlled pilot

Configure secure deployment, TLS, secrets, monitoring, backups and tested restoration, incident/runbook, retention policy, access audits, capacity and failure handling. Pilot limited authorized team with training on reservations and ordinary copy limitation. Agree quantitative acceptance thresholds with owner; compare actual agent workflow to existing Sheets. Maintain clear source of truth and rollback plan; do not delete old Sheets until retention and migration approval. Address high-risk issues before broader rollout. Reports/dashboard/settings can be separately prioritized after core workspace passes.

**Gate:** owner accepts security/performance/recovery/pilot evidence; no unresolved critical data loss, cross-team leak or lost-update risk. Production readiness is not guaranteed by frontend success.

## 5. Cross-stage acceptance matrix

Use this suite for final regression; each scenario is implemented/tested when prerequisites exist.

| Scenario | Expected invariant | First full frontend stage |
|---|---|---|
| Column deleted/restored/purged | Restore original data; purge scoped and irreversible | 13 |
| Agent copies phone with leading zero | Exact text, permissions respected | 15 |
| Sort/filter/page/transfer row #344 | Same reference within team | 16 |
| Two imports same timestamp | Distinct batch IDs | 17 |
| Duplicate phone import | Warning, still importable | 17 |
| Archive batch containing general members | Dataset hidden; general unchanged | 17 |
| Restore batch with excluded row | Individual exclusion remains | 17 |
| Agent sends general row to Trash | Dataset still eligible, general destination Trash | 18 |
| Agent retransfers trashed row from dataset | Confirm; one general destination | 18 |
| Date window rolls from December to January | Strict Nov cutoff; retained admin history | 18 |
| Admin publishes priority/focus | Team view updates; personal search independent | 19 locally / 21 tabs |
| Hidden column used in published predicate | No value/count/order leak | 19 |
| Two agents reserve same row | One success | 20 |
| Different rows share phone | Both may reserve | 20 |
| Start Working with empty Agent | Remains empty until manual edit | 20 |
| User attempts another reservation | Finish or explicitly release first | 20 |
| Edit same record through dataset/general | Same lease and row version | 20 |
| Edit without reservation | Allowed with lock | 20 |
| Archive actively worked-on row | Block until release | 20 |
| Finish & Next | Select next available, no automatic reservation/assignment | 20 |
| Undo after other actor changes cell | Reject without overwriting | 20 |
| Disconnect during edit | Preserve authorized draft; no unsafe writes | 21 |
| Shared view or live sort changes during call | Stable active workspace; safe deferred reorder | 21 |
| Permissions revoked during edit | Immediate visibility protection; reject save | 21 |
| Two devices on production backend | Authoritative synchronization and constraints | 26–27 |

## 6. Deliberately deferred work

Full offline editing, automatic agent assignment, phone-level reservation blocking, feedback classification, automatic transfers, overdue queues, hard Enforce views, hidden-transferred-row mode, permanent row deletion, multi-cell paste engine, fill handle, formulas/pivot tables, external grid replacement and advanced reports. Do not accidentally implement them as part of another stage. Existing Excel bulk entry, configurable feedback, ordinary copying and manual agent assignment remain.

## 7. Next approved implementation action

The next implementation action is **Stage 13 only**, when the owner requests it. First reconcile actual merged files with the overview, settle the two column lifecycle policy questions (history after purge and restored permissions), then implement and execute tests. Do not proceed to Stage 14 automatically. Keep this roadmap and architecture in the project root alongside `PROJECT-OVERVIEW.md` as the handover source for future conversations.
