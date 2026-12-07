# Operations Dashboard — Architecture Specification

**Revision:** 1.0 · 2026-12-07  
**Status:** Approved product decisions consolidated; technical contracts proposed for implementation. No implementation performed.  
**Baseline:** `PROJECT-OVERVIEW.md` (2026-12-01, Stage 12) and the owner’s three explicit approval messages plus clarification of actual agent workflow.  
**Companion:** `IMPLEMENTATION-ROADMAP.md`.

## 0. How to use this document

This is the target specification, not a claim that the features already exist. The latest owner approvals override earlier recommendations. The original overview remains the source for existing behavior and locked permissions. Sections marked **Proposed** translate approved behavior into technical design; choices marked **Open** must be resolved before the affected stage, not silently treated as approved. Do not change approved business rules without the owner’s agreement. Do not implement multiple stages together unless requested.

## 1. Purpose, workflow and non-goals

Build a collaborative, spreadsheet-style call-center workspace that improves on Google Sheets for this team’s actual work. Agents primarily work from top to bottom, sometimes search for specific customers, manually put their names on records immediately before or after calling, copy numbers into an external calling application, record feedback/notes, and transfer their own rows. Any authorized agent may transfer any accessible row; assignment is not ownership. Agents frequently copy cells/ranges but bulk paste is not a demonstrated need: Excel upload is the established bulk-entry mechanism. Team admins filter a sheet and tell the team to work, rather than assigning customers individually.

Success means fewer repetitive actions, familiar navigation, live coordination, dependable history, recoverable data and no unexpected workspace jumps. Not a general spreadsheet editor or rigid CRM. No formulas, pivot tables, merged cells, automated calling, automatic assignment, hardcoded feedback meanings, automatic transfers, automatic completed-customer detection, overdue queue, forced shared filter mode, or duplicate-phone reservation blocking. Defer range paste, drag-fill, advanced reporting and permanent row deletion. No third-party grid migration: extend the custom React grid.

## 2. Approved decision register

These decisions are authoritative. The IDs are for traceability in the roadmap.

| ID | Approved rule |
|---|---|
| A01 | Prioritize agent speed and spreadsheet familiarity over dashboard appearance. |
| A02 | Admin publishes team priorities, not agents’ individual search/filter state. |
| A03 | Row-level edit locks and version checks. |
| A04 | Prototype temporary customer reservations. |
| A05 | Current and previous calendar months; retain older records. |
| A06 | Permanent sequential row numbers unique within a team. |
| A07 | Archive upload batches instead of deleting their records. |
| A08 | Separate recoverable Trash lifecycle for business records/membership. |
| A09 | Simulate live collaboration in frontend; authoritative enforcement in Django later. |
| A10 | Test realistic agent workflows before production migration. |
| B01 | Always show transferred rows in datasets, subject to ordinary visibility rules. |
| B02 | Start Working and Copy & Work actions. |
| B03 | One simultaneous customer reservation per agent. |
| B04 | Allow duplicate phone numbers with import warnings. |
| B05 | One active published working view per table. |
| B06 | General-table date window uses date entered current general table. |
| B07 | Strict date cutoff, no unfinished-customer exception. |
| B08 | No feedback processing classification. |
| B09 | Archive whole batches and individually selected dataset rows. |
| B10 | Block archiving actively worked-on rows until released. |
| B11 | Trash removes only general-table membership; original dataset remains unchanged. |
| B12 | All agents may move authorized rows to Trash. |
| B13 | Continue custom grid. |
| B14 | Preserve drafts on disconnect; prevent unsafe writes. |
| C01 | Agent assignment entirely manual, including Start Working and Copy & Work. |
| C02 | Finish & Next / Next Available Row. |
| C03 | Reservations check individual row IDs only, never matching phone numbers. |
| C04 | Team Working View modes: Prioritize and Focus only. |
| C05 | Retransfer already-transferred rows with confirmation. |
| C06 | Agents may transfer a trashed row from its dataset with confirmation. |
| C07 | Read-only, filterable Current destination column in datasets. |
| C08 | Finish or explicitly release existing reservation before starting another. |
| C09 | Edit without reservation, provided row edit lock is acquired. |
| C10 | Defer disruptive live reordering during active work. |
| C11 | Historical data outside date window accessible to admins only within scope. |
| C12 | Undo own changes with conflict checks. |

Additional preexisting agreement from overview §9: column soft-delete, restore by all scoped admins, and explicit permanent column purge. Preserve that work as Stage 13.

## 3. Existing foundation and boundaries

Existing stack according to the handover: Next.js 15 App Router, React 19, JavaScript, Tailwind CSS v4, SheetJS 0.18 and react-icons. Browser repositories: IndexedDB `ops-org-v2` (branches, teams, users, log), `ops-data-v1` (rows, history); localStorage `setup-tables-v2`, `setup-default-columns-v2`, `ops-perms-v2`, `ops-session-v2`, and per-user `ops-scope-v2:<userId>`. Table page has pagination, inline editing, search, per-column filters, Excel import/export, bulk edit, transfers and history. Org, login guards, role scope, agent permissions and demo seed exist. Dashboard/reports/settings/audit UI include unfinished placeholders. Deleted columns are not recoverable in the documented baseline. Browser data is not secure against local manipulation. No true network collaboration exists.

Preserve existing contracts where practical: `lib/org` roles/permissions/repositories/service/session/scope; `lib/data` rowModel, db, filtering, history, bulk, transfer, xlsxImport/Export, agentPerms, permStore, dataRules, useTableRows; `setup-table` table schema and hooks; existing route and test conventions. Current row stores shared values once, custom values by owning table. Existing Agent field stores username; username renaming cascades. Do not change assignment storage casually. A production migration to immutable user references may be considered with compatibility mapping.

## 4. Organisation and authorization

Five roles in descending order: director, branch admin, team admin, super agent, agent. Director spans all branches/teams, branch admin only own branch, team admin only own team, other users fixed to one team. Only strictly lower-ranked users can be managed; no self role management; director may edit own profile/reset own password; maintain at least one director. Director creates branches, branch admin creates teams in own branch, team admin cannot create teams. Preserve soft-deletion/restoration and blocked deletion when dependent data exists. Usernames unique case-insensitively and remain reserved. Table names unique within team. Tables never change team. Shared/default columns belong to team.

| Capability | Director / branch admin / team admin (within scope) | Super agent | Agent |
|---|---|---|---|
| View accessible active records | Yes | Own team | Own team, subject to column permissions |
| Create/edit table structure, import/export, bulk edit | Yes | No | No |
| Publish/clear team views (proposed role mapping) | Yes | No | No |
| Archive/restore batches and selected dataset rows | Yes | No | No |
| Transfer accessible rows, including to Trash | Yes | Yes | Yes |
| Edit cells | Editable non-system cells | Editable non-system cells | Only explicitly permitted cells |
| Reserve accessible row / copy / finish / undo own cell edit | Yes, where authorized | Yes | Yes, subject to permissions |
| Historical access beyond date window | Yes | No | No |
| Dedicated Trash restore action (proposed) | Yes | No | No |
| Retransfer trashed row from accessible dataset | Yes, confirm | Yes, confirm | Yes, confirm |

Agents retain hidden/read/edit settings per table and column, with team defaults and individual overrides; system columns are never writable. Resolve permissions via column owner (`ownerTableId`), not merely displayed table. Hidden fields must not leak through grid, clipboard, search, filter options, counts, histories, undo, export, errors, event payloads or team view predicates. Preserve whole-table hiding when all authorized data columns are hidden; new metadata columns must not accidentally grant table access. Destination names/IDs must not reveal inaccessible general tables; use a neutral restricted-destination indicator where necessary. Same-team row IDs alone do not confer access. Admin scope is mandatory for all historic/archival/export operations. Browser checks are simulation only; Django must enforce every read, mutation and event subscription independently.

**Open:** exact agent visibility/edit/transfer rights in the dedicated Trash view; proposal is admin-only Trash browser and restore, while agents can always trash accessible general rows and retransfer via eligible dataset. This is not a restriction on the approved ability to trash.

## 5. Conceptual data model (proposed, not a database migration)

| Entity | Key fields / invariants |
|---|---|
| Branch, Team, User | Existing identity, role, scope, deletion rules. |
| Table definition | Stable ID, teamId, kind dataset/general, ordered columns, deletedColumns, retiredKeys, schemaVersion. Trash is a system-managed logical destination, not an arbitrary table named Trash. |
| Column | Stable key, label, type, choices, origin, owner; system fields read-only. Active/deleted/purged lifecycle; never recycle purged keys. |
| Customer row | Immutable id and teamId; immutable rowNumber within team; datasetTableId; batchId; values; extras by owning table; createdAt/uploadedAt; updatedAt; rowVersion; general membership fields; optional dataset exclusion metadata. |
| General membership | At most one current destination: none, general(tableId), or Trash. Date entered current destination; preserve previous general table and entry timestamp in Trash provenance. |
| Upload batch | Unique id, teamId, datasetTableId, original filename, uploader, upload timestamp, initial row count, state active/archived, archivedAt/by, restore history. |
| Dataset row exclusion | rowId, archivedAt/by, optional reason; independent of batch state. |
| Team working view | One active per team/table; revision, name/instruction, mode, typed filter predicates, sort specification, publishedAt/by, clearedAt/by. |
| Personal grid preferences | Per user/table: local search, filters, mode, sort, widths, density and page/scroll preferences; not broadcast as team state. |
| Reservation | Row ID, team ID, owner user ID, owning session/token, acquiredAt, expiresAt; one live per user and per row. |
| Edit lease | Row ID, owner user/session, unique fencing token, expiry; at most one live per row. |
| History/audit | Stable event ID, actor ID and display snapshot, timestamp, operation, row/batch/table scope, change details, revision/operation ID, visibility-filtered reads. |
| Team sequence | Per-team next row number; atomically allocate, never recycle. |

Keep internal UUID-like row IDs for identity and use rowNumber for human references, not array index or table position. Row #344 is the same record in dataset, general table, Trash and history. Sequence gaps are acceptable; uniqueness and non-reuse matter more than gaplessness. Numbers do not reset by month, archive or import. Allocate range and commit row/history consistently on import. Backfill existing rows deterministically by original upload/creation date plus stable ID tie-breaker; retain a high-water counter. Do not claim old Google Sheets line numbers were preserved unless imported/mapped explicitly. Cross-team row references require team context and authorization.

## 6. Row and membership lifecycle

One underlying record, never a duplicate when transferring. Dataset membership is permanent provenance; general membership is exclusive and movable. Shared values reflect in all authorized views; custom values retain owning-table scope and are not destroyed when moving. Row version and lock identity follow underlying record, not the display table.

| Action | Dataset appearance | General destination |
|---|---|---|
| Import | Eligible if date and archive rules pass | None |
| First transfer | Unchanged | Target table |
| Retransfer from dataset or general | Unchanged | New target, after confirmation if already elsewhere |
| Transfer to same destination | Unchanged | No-op; do not reset entry date |
| Move general record to Trash | Unchanged | Trash; preserve previous destination |
| Transfer trashed record from dataset | Unchanged | Target general table, explicit confirmation; remove Trash state |
| Dedicated restore from Trash | Unchanged | Previous valid general destination (proposed) |
| Archive dataset batch/row | Hidden in dataset only | Unchanged |
| Restore dataset batch/row | Re-evaluate independent archive/date rules | Unchanged |
| Date cutoff | Hide only from affected active view | Membership and history retained |

Never equate feedback, assignment, general destination, reservation, edit lock, archive state or age. No business feedback classification and no automatic transfer. Current destination is computed from actual membership: None, authorized table name, Trash or neutral restricted indicator; read-only and filterable. Transferred rows remain visible in dataset if otherwise eligible. A trashed row may still be called or transferred from dataset; this is intentional and differs from global record deletion. Any authorized agent can transfer regardless of assignment; respect active reservations/locks, table permissions and team scope. Record actual actor, not the Agent column. If target changes between confirmation and commit, re-preview and require fresh confirmation. Do not silently bypass Trash via a stale transfer dialog.

**Proposed:** dedicated admin restore reinstates previous general table and original entry date (undoing the Trash move rather than rejuvenating age); explicit transfer out of Trash uses a new entry date. If previous table is invalid/unavailable, require an authorized target. Whether dataset-only rows with no general membership may be sent directly to Trash is open; conservative default is general membership only. Permanent record purge deferred.

## 7. Active date scope and historical access

Use two calendar months, not rolling 60 days. Proposed business timezone Africa/Cairo. Range: start of previous calendar month inclusive to start of next calendar month exclusive; use timezone-aware timestamps, UTC storage and business-local boundaries. In December 2026, visible dates are November 1 through December 31, inclusive by calendar date. On January 1, November leaves the active window. Dates per view:

- Dataset: original upload date. Active batch AND not individually archived AND inside date window AND permitted. General membership does not affect dataset eligibility.
- General: date actually entered current general table; editing, repeated same-target transfer and batch archive do not reset date.
- Trash: proposed date entered Trash for normal view; historical Trash access scoped to admins.
- Historical views: explicit admin scope/date filters, separate from normal grid. Personal search/row link cannot bypass date or archive restrictions. Export and history use the same authorization and visibility contract; admin historical export is explicit.

Date cutoff is strict: no unfinished-customer exception, no automatic carry-forward, no overdue queue. Re-evaluate on boundary, reconnect and tab resume. **Proposed edge rule:** no new operations on newly expired rows; allow only a narrowly bounded already-authorized in-flight save to settle if policy permits, then remove row. Whether an active reservation can continue across midnight is open (strict default: no new edits/transfers after cutoff, preserve unsaved draft and notify; no indefinite exception). Historical admins may view older records; historical mutation policy is open and should default to read-only unless an explicit archive/Trash recovery action is authorized. Restoring does not alter original upload date.

Migration: reconstruct general entry date only from trustworthy transfer history; if missing, flag unknown for admin review rather than silently substituting last edit time. Existing batch groups can use dataset and exact import-event evidence; if same timestamps collide or provenance is ambiguous, mark legacy groups as inferred and require review before destructive operations.

## 8. Excel imports, duplicate detection and batch management

Preserve existing Excel header mapping, file validation, preview, typed/date/choice warnings, date serial handling and leading-zero text. One successful import creates one batch ID; timestamps are display/search fields, never unique batch keys. Rows and upload events should commit atomically with batch and numbering (or explicitly rollback staged import). Retry must not duplicate the same submission accidentally; intentional re-import permitted.

Duplicate phone numbers allowed, warn during import. Proposed comparison: same-team authorized records and within incoming file; normalize configured Landline/Contact phone fields conservatively, preserving original values, leading zeros and country-code distinctions where uncertain. Never merge, reject solely for duplicates, overwrite or enforce phone-level reservations. Import preview shows counts and examples without leaking inaccessible records. Duplicate scope/normalization examples to confirm at Stage 17. Agents may still call separate records sharing a number simultaneously; accepted tradeoff under C03.

Batch screen: filename, time, uploader, original total, currently archived/excluded count, current general destination counts (including Trash and None), with/without feedback, reservations/locks count. Do not label counts completed, processed or outstanding. Counts are facts, not business inference. Admin can archive a whole batch, selected batches (including upload date/time criteria) or selected dataset rows, and restore independently. Preview affected rows, destination breakdown and active conflicts; block archive operation if affected rows are actively reserved or locked, until released. General appearance and history unaffected. Restore batch must not undo individual exclusions; restore individual exclusion inside archived batch still leaves row hidden until batch restored. No automatic deletion. Explicit archive operations are audited.

## 9. Agent workspace and custom grid

Retain spreadsheet as primary interface. Custom grid refactor separates rendering, view state, editing, selection, collaboration and action toolbar. Suggested features: compact density, sticky column headers, pinned permanent row number, resizable columns, collapsed sidebar, keyboard arrows/Tab/Shift+Tab/Enter/Escape, in-place choice editors, fast search/filter/sort, visible selection/focus, copy cell and phone, range/row selection and tab-separated clipboard, single-cell paste with permission/validation, page sizes such as 50/100/200 or measured virtualization. Avoid separate modal/page per customer call. Keyboard shortcuts must not trap focus or override native text editing; include accessible labels and visible status beyond color. Preserve leading zeros in clipboard/export.

Default order should be deterministic and top-to-bottom, with row number as final tie-breaker; exact default sort (newest uploads first versus ascending row number within active queue) is open for Stage 16. Personal search, sort, filters and display preferences remain per agent/table. Go to row number searches eligible authorized data and can navigate to its page or temporarily reveal it with explicit user awareness; cannot disclose hidden/historical records. Copy row reference/link uses team context and immutable identity. Current destination column supports filtering subject to permission. Rows remain readable/copyable while locked, subject to access. Selection and focus keyed by row ID + column ID; never by position. Virtualization is a performance technique, not a reason to introduce accidental edits during row movement.

## 10. Calling workflow and manual assignment

1. Open dataset or general table; see published working view and available rows.
2. Select a customer, click Start Working or Copy & Work. Acquire reservation first; only copy phone after success. If clipboard permission fails, show truthful fallback/manual copy and let agent keep or release reservation. Ordinary Copy/Ctrl+C does not reserve.
3. Agent manually enters/changes Agent field before or after calling, subject to existing permission. Start/finish/release/copy never modifies assignment, even if empty. Reservation owner and history actor remain distinct from Agent field.
4. Use external calling application manually. System does not initiate a call or know whether a call occurred. Edit feedback/notes inline; acquire edit lock for writes. Any configured feedback value is valid under existing schema, no automatic status inference.
5. Transfer if desired, including confirmation for retransfer/Trash reactivation. Save acknowledgement required before releasing relevant work. Proposed successful transfer may finish reservation if explicitly part of Finish operation; do not silently release during a still-active call (settle at Stage 20).
6. Finish Working releases reservation after acknowledged saves. Finish & Next releases then selects/scrolls to next eligible available row in current displayed order, skipping rows reserved/locked by others and rows outside view/access. Does not auto-reserve, auto-assign, initiate a call, or infer completion. If none remains, show a clear message; no silent wraparound (proposed). Agent explicitly chooses Copy & Work again.

Only one reservation per agent across tabs and tables. Starting a different row requires Finish or explicit Release first, even if no unsaved edits. Editing without reservation is allowed under edit lock; an agent can make a simple correction without starting call workflow. A row reserved by another cannot be edited or transferred. Reservations only by underlying row ID, not phone number. Assignment to another user does not itself block any action. Ordinary phone copying and external calls cannot be enforced; coordination depends on workflow adoption.

## 11. Team Working Views

One active published view per table. Admin builds filters and sort using ordinary controls and explicitly publishes, names/labels or clears view. Proposed roles: director/branch/team admin within scope. Publication has revision check; simultaneous publishers cannot silently overwrite newer view. Local admin experimentation never changes agent view until Publish.

- Prioritize: matching eligible rows first, then other eligible rows; deterministic order within groups using published sort and row number tie-breaker.
- Focus: show matching eligible rows only in team view. Agents may switch to Personal View for all otherwise eligible rows.
- No Enforce mode. Personal view retains independent filters/sort/search and never changes another user’s state. Default open team view when active, with visible badge/instruction, author and clear return-to-team action (proposed). Publishing/clearing does not force agents out of personal search (proposed).

Proposed predicate rules: validate fields/types/options, support existing search/per-column filter operations, refuse hidden-column inference. If an agent lacks access to a published predicate or sort field, do not expose predicate values, ordering or match counts; show neutral unavailable-view notice and allow eligible personal view. Do not silently weaken a filter without showing it. Revalidate view when columns deleted, choices changed or permissions revoked. Define exact handling per Stage 19. Shared priorities are not security boundaries; server authorization/date/archive scope still mandatory.

## 12. Concurrency, leases and live events

### 12.1 Invariants and command semantics (proposed)

- Reservations and edit leases are separate, scoped to underlying row. A reservation can exist without editing; a lock can exist without reservation. An active reservation blocks others’ edit/transfer; another user’s active edit lock blocks reservation. Same account in another session must not bypass token ownership. One reservation per user, one reservation per row, one edit lock per row.
- Acquire/release/renew are atomic conditional operations. Acquire before enabling editor or copying via Copy & Work. A read-then-write split is unsafe. Use unique lease token/fencing generation; old/expired holder cannot save after takeover. Initial suggested reservation TTL 5 minutes and edit TTL shorter with heartbeat; exact values, maximum idle duration, and external-app tab background behavior open. Show expiry/connection status when relevant. Force release by scoped admin with audit is proposed, not permission to interrupt archive rule.
- Every mutation carries authenticated actor/session, target row, expected version and operation ID; cell writes carry cell ID and requested value, not entire stale row. Recheck scope, column permission, eligibility, schema, reservation and lease at commit. Atomically update row/version/history, never acknowledge before durable success. Bulk, transfers, Trash, archive and schema changes respect active leases/reservations and scope. For bulk conflicts, preview and explicitly choose unlocked subset or cancel; no silent partial success. Archive batch blocks whole requested operation if any affected row active (B10).
- Hold edit lock while moving within row, release after successful save/exit; failed saves keep recoverable draft and clearly show conflict. Lock expiry/release, not agent assignment, controls availability. Never permit stale writes merely because actor ID matches. Renew only valid ownership; background tab throttling/disconnect must be tolerated; abandoned leases expire.
- Row-level version plus per-cell last mutation identifier/revision supports safe undo. Undo own most recent eligible cell edit if cell has not been modified since (even if changed away and back), permissions/schema/date valid, lease acquired and version verified. Undo is a new audited mutation, never rewrites history or overwrites others. Other-cell changes may coexist after fresh row-version check. No batch undo, transfer undo through Ctrl+Z, or undo of purged columns initially. Native input undo still works before saving.

### 12.2 Event model and stability

Proposed event envelope: event ID, type, scoped team/table/row IDs, row/view/schema version, committed timestamp, safe patch or invalidation, operation ID. Events: row created/changed/transferred, batch archived/restored, row excluded/restored, Trash/restore, lease/reservation state, view published/cleared, permissions/schema changed, user disabled and session/presence. Deliver only authorized fields; prefer invalidation plus authorized read when uncertain. Ignore duplicates/out-of-order older versions, detect gaps, refetch after reconnect. Broadcast only after commit; lost events must not corrupt authoritative state. Live events update cells and state indicators immediately without full-grid reset. Structural reordering is deferred during active editor/reservation/pointer interaction; show pending changes and apply at a safe boundary. Preserve focused row/cell, selection and scroll anchor by identity; never defer access revocation, hidden-field removal or other security restrictions. A row that stops matching a filter stays temporarily anchored for authorized ongoing work only; release then recompute. User-triggered sort/view change is deliberate; protect unsaved drafts first.

### 12.3 Disconnection

Show connecting/live/saving/saved/disconnected/conflict/error states. Preserve unsaved draft separately from committed state, scoped to user/session/row/cell; no unsafe offline writes or automatic replay after expiry. On reconnect refetch authorized snapshot, compare revisions, reacquire valid lock and allow explicit retry/review; if permissions revoked hide sensitive values and do not expose draft to unauthorized sessions. No real production data in simulation. Avoid claiming saved when merely queued. Draft persistence across tab close and expiry policy are open; default session-scoped in-memory with recovery across transient disconnect.

## 13. Frontend and future backend architecture (proposed)

Maintain existing routes and role rules. Split table page into workspace orchestrator, grid/presentation, view controller, edit/draft controller, selection/clipboard, collaboration controller and action toolbar. Keep framework-independent domain logic in `lib/data` and `lib/org`, testable in Node. Proposed service interfaces: authorized snapshot/query, cell patch, import/preview, transfer/preview, archive/restore, row lookup, publish view, acquire/renew/release reservation and lease, undo, history, subscribe/resync. Return typed outcomes compatible with existing `{ok, value/code/message/errors}` convention; add conflict, locked, expired, disconnected where appropriate. Grid should not call browser DB or network directly. Preserve legacy exports and tests during refactor.

**Frontend simulation:** IndexedDB shared within same origin/browser profile; use readwrite transactions for check+write and durable metadata. BroadcastChannel conveys post-commit invalidations between tabs; use repository reread on missed events, focus and startup. localStorage remains preferences/legacy config until migration; avoid treating it as an atomic concurrency authority. Introduce isolated demo-only tab identities (e.g. session-scoped identity with explicit demo selector) instead of assuming shared localStorage login represents multiple users. Mock disconnect, expiry, conflict and reordered/dropped events through deterministic test adapters. No cross-device synchronization, server authentication or security guarantee. Do not use real customer data.

**Django target:** Django REST API for authorized snapshots and commands, PostgreSQL durable rows/batches/membership/history/sequences/leases, Django Channels/ASGI for WebSocket events, Redis as proposed channel/presence layer. Exact package versions, deployment and channel backend need verification at backend stage. Use database constraints, transactional locks/conditional updates, version checks and fencing for authoritative mutations; Redis presence or transient leases alone must not authorize a database write. One transaction for mutation/history and durable event/outbox if adopted; broadcast after commit, recover missed events. Session authentication (proposed same-origin secure HttpOnly cookies, CSRF for writes, TLS), password management, rate limiting, scoped API/WS auth and revocation. Never accept client actor/team claims as authorization. Support server-side filter/sort/date/visibility, indexed paging (stable tie-breaker and cursor/snapshot where useful), authorized row-number lookup and exports. Use UTC storage and Cairo conversion. Replace simulation service adapters incrementally without changing user workflow.

## 14. Column lifecycle, history and data integrity

Complete preexisting column agreement first: deletedColumns metadata with original key/type/options/origin/deletedAt; retiredKeys includes deleted/purged keys; restore same key so retained values reappear; same-label add offers restore or new empty key, collision blocked. Show affected row counts and explicit irreversible purge confirmation. Include deleted columns in authorized export when chosen, labelled deleted. Purge values from correct shared/custom ownership scope; do not touch unrelated team or table. Update schema and data consistently; handle partial failures across storage boundaries via staged migration or durable transaction/recovery. Existing permissions must not accidentally grant restored fields. **Open:** retention/redaction of historical values after column purge and whether restored permissions are reinstated or default read-only; settle before Stage 13. Permanent column purge is distinct from deferred permanent row deletion.

Audit significant actions: import, edit, undo, bulk, transfer, Trash, restore, archive, view publication/clear, schema/permissions, force release and relevant admin changes. History actor snapshot separate from assignment. Keep history access restricted and safe from hidden columns. New event types and export behavior regression-tested. No secrets in logs. Production retention, backup/restore, access logging, privacy policy and permanent purge rules must be agreed before go-live; do not auto-delete historical records now.

## 15. Acceptance and release principles

Every stage independently scoped, unit-tested, browser-tested where relevant and documented. Preserve current baseline tests and test IDs; use Node ESM pure logic and Playwright Chromium with Africa/Cairo timezone, actual production build. Record actual commands/results, failures/skips and environment limitations. Test both negative and positive access cases, mutation conflicts, cross-table identity and restoration. Use realistic synthetic data, no live customer records. Compare measured calls/workflow time, clicks, misclicks, navigation, copy correctness, duplicate handling and admin publication with existing Google Sheets workflow; no performance claims before measurement. Proposed benchmark sizes: 5k/20k rows, 10–20 simulated agents; validate with real team workload and hardware. Backend load tests must use actual separate clients, not only browser tabs.

## 16. Remaining technical and policy details (not approved by implication)

| Resolve before | Open detail / proposed default |
|---|---|
| Stage 13 | Column purge vs history redaction; restore permissions; safe failure recovery across stores. |
| Stage 15 | Exact keyboard/edit/copy shortcuts, grid layout and performance targets; use agent observations. |
| Stage 16 | Default order and legacy row number mapping; deterministic tie-breaker; do not promise original sheet numbering. |
| Stage 17 | Phone normalization/scope and legacy batch provenance; ambiguous imports need review. |
| Stage 18 | Dedicated Trash view permissions; direct dataset-to-Trash eligibility; dedicated restore date, fallback target, historical mutation policy, strict boundary handling. |
| Stage 19 | Published sort/filter precedence, hidden predicate behavior, personal-view default/reopen behavior; suggested above. |
| Stage 20 | Reservation/lock TTL, heartbeat and idle policy, multi-tab ownership, admin force release, transfer finishing behavior, draft-release UX, no-next behavior. |
| Stage 21 | Draft storage/expiry, event catch-up, missed-event policy, reconnection conflict UX. |
| Stage 23+ | Exact backend technology versions, schema/index design, auth/deployment, data migration, retention/backup policies and pilot acceptance thresholds. |

These details do not reopen the 36 approved decisions. Present a focused proposal at the relevant stage; do not surprise the owner with new business restrictions.

## 17. Source and verification notes

This specification consolidates the owner’s explicit approval messages and workflow answers, together with the supplied `PROJECT-OVERVIEW.md` §§1–10. The supplied RAR archive directory was checked for baseline files, but this documentation pass did not re-audit all source contents or run the application/tests. Baseline feature claims are from the handover and prior discussion, not fresh runtime verification. Proposed data fields, APIs and deployment technologies are design targets, not implemented code. No project files modified. See companion roadmap for delivery order and gates.
