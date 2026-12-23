# Stage 22 — Frontend adapter contract baseline (for Stage 23 design)

**Scope:** freeze the observable frontend behavior and adapter operations, not the localStorage/IndexedDB layout or final HTTP endpoints. Proposed API/DB choices in the implementation roadmap still require approval. The browser simulation is not an authorization boundary. No Django code, migrations, real account credentials or production data are included.

## Boundaries and existing entry points

| Area | Existing entry point | Backend replacement obligation |
|---|---|---|
| Organization/accounts/roles | `app/lib/org/orgClient.js` → `getOrgService()`, `orgService.js` | Server-authenticated identity, branch/team reachability, rank and CRUD rules, permission configuration and audit; never trust actor IDs, roles, table catalog or column permissions supplied by clients. |
| Data and commands | `app/lib/data/browserTableService.js` → `browserTableService` | Keep UI result semantics and operation intent; server owns all authoritative rows, row versions, history and access scope. |
| Team views | `app/lib/data/browserTeamViews.js` → `browserTeamViews` | Store at most one active versioned view per table; permission-safe projection, publish/clear CAS and audit. |
| Live invalidation | `app/lib/data/liveEvents.js`, `useLiveRows.js`, `useCollaboration.js` | Authenticated subscriptions, commit-only metadata hints, authoritative snapshot recovery, separate row/view/lease revision semantics. |
| Grid | `DataGrid.jsx`, `useTableView.js`, `gridLogic.js`, `selection.js` | Custom grid continues; stable row IDs, page size (10/50/100/200), visible columns, deterministic sorting, selection and shortcuts. Server-side pagination/filtering must preserve these semantics. |
| Local-only preferences/drafts | `useGridPreferences.js`, `recoveryDrafts.js`, `demoSession.js` | Preferences may remain local. Recover draft only for same authorized actor/table/session; do not treat local storage or tab IDs as proof of authentication or lock ownership. |

Existing result convention is `{ok:true,value}` or `{ok:false,code,message}` (some browser-only failures omit code or collapse into storage). Stage 23 should define a uniform typed error schema and HTTP mapping for forbidden, invalid, not_found, conflict, locked, disconnected and transient server/storage errors; preserve clear review/retry/release guidance. UI must not interpret a rejected write as saved. Error normalization and API signatures are design work, not a claim of a finalized REST API.

## Table operations

Inputs listed are business intent, not trusted privileges. Current UI context contains user/session/tables/permissions for simulation; backend derives authoritative context from authenticated session and DB.

| Existing method | Semantic contract |
|---|---|
| `query(ctx,tableId)` | Return authorized active membership in Cairo calendar window, with stable identity; production MUST project hidden data server-side (browser query presently returns raw rows to local code). Server must support search/filters/sort with consistent totals/page cursors or offsets; no hidden cells in results/count inference. |
| `findRow(ctx,tableId,number,teamId)` | Team-scoped permanent row number search across reachable active tables; return authorized target row/table, not existence of inaccessible rows. |
| `history(ctx,tableId,rowId,{historical})` | Ordered audit of allowed changes, projection/redaction of hidden/purged fields and restricted destinations; historical only for authorized admin. |
| `duplicatePreview(ctx,tableId,records)` | Allow import even with duplicate phone warning; preserve spreadsheet text and zeros; scope check and matching rules explicit. |
| `mutate(ctx,{type:'import',tableId,records,fileName,submissionId})` | Validate mapped editable schema, assign server timestamp and sequential team-local row numbers, batch provenance and events; atomic all-or-nothing; replay same submission only if request fingerprint and actor/scope match. |
| `mutate(ctx,{type:'edit',tableId,rowId,cellId,value,expectedVersion,token,reservationToken,datasetFilter})` | Validate cell ownership/mode/type, membership, active date, version and live owner tokens inside transaction; edit plus event; return committed version. No automatic Agent assignment. |
| `mutate(ctx,{type:'undo',...,eventId})` | Only original actor's latest eligible single-cell edit, matching cell stamp and current lock/version. Append Undo event; other-cell changes need not permanently invalidate target. |
| `mutate(ctx,{type:'bulkEdit',ids,cellId,value,...})` | Admin only, choices only; confirm eligible unlocked subset explicitly; abort if new conflict. |
| `previewTransfer(ctx,{tableId,ids,targetId})` / `mutate(...{type:'transfer',previewToken,...})` | Destination counts/token; confirm retransfer, Trash, transfer from Trash. Revalidate current rows, destination, version/locks and permissions at commit. Same row stays in dataset. |
| `batches(ctx,tableId)`, `previewArchive(ctx,command)`, `mutate(...{type:'archiveRows'/'restoreRows'/'archiveBatches'/'restoreBatches',ids,previewToken,reviewInferred})` | Admin batch history/counts; atomic confirmation, no active affected leases, batch and individual exclusion independent; archive affects only dataset visibility. |
| `historical(ctx,tableId,opts)`, `mutate(...{type:'restoreTrash',rowId,targetId,previewToken})` | Admin-only history/Trash inspection and restore. Same previous table restores original entry timestamp, another destination receives current entry timestamp; old rows can remain out of active scope. |
| `exportView(ctx,command)` | Admin-only permitted columns, active membership, selected filtered/sorted view. Never trust submitted row values; validate row identity and access again. Historical export separated and labeled. |

Rows are one business identity with dataset origin and at most one general membership, or a Trash record for prior general membership. Dataset origin persists after transfer/Trash; archive is not deletion. Team-local rowNumber is immutable and never recycled, distinct from page index; row IDs and number does not change on transfer/archive/restore. Old rows are retained even unfinished. Dataset uses creation/upload date, general uses entry into current destination. Strict previous+current month window uses Africa/Cairo (not client clock or 60 rolling days). History has actor, operation, timestamp and independent version/cell stamps. No feedback processing classification.

## Lease and collaboration contracts

- `leases(ctx,tableId)` returns authorized lease owners/status and actor's own lease across reachable tables; peer cannot see/use token or session secret.
- `lease(ctx,{action:'acquire'|'renew'|'release',kind:'reservation'|'edit',tableId,rowId,cellId,token})` returns committed lease and current row where allowed. Stage 20 policy: reservation 5 minutes, edit 1 minute; heartbeat, explicit release, expiry on abandonment; authoritative server clock and token fencing in backend. One reservation per actor, even across tabs/devices; duplicate phone numbers do not collide, only row IDs. Edit without reservation allowed; with reservation only owning session may edit. Revalidate scope and lease in write transaction, not just in a request before transaction.
- Refresh in same authorized session can recover its unexpired reservation; another session of same account cannot inherit tokens. Starting different customer needs explicit finish/release. Copy & Work acquires first then copies authorized phone. Ordinary copy is not reservation. Finish & Next releases and selects next eligible row in working order, not auto-reserve/assign/call; no wrap.
- Team Views: `read(ctx,tableId)`, `audit(ctx,tableId)`, `change(ctx,tableId,{expectedRevision,draft,clear})`. Draft contains name, instructions, mode (Prioritize/Focus), dataset filter/search/choice/date filters/sort. One active publication; use CAS and validate authorized dependencies. Prioritize puts matching rows first; Focus hides nonmatches; never a security boundary. Personal view remains separate, explicit navigation allowed while reserved; live changes update values but defer disruptive reordering during work. Access/date/membership changes override pinned working order.
- Live events: row/lease hints scoped to team; view hints to table; org/schema/access changes invalidate relevant context. No row data, phone, filters or tokens in event payload. Refetch authoritative revision/snapshot, coalesce hints, poll/resync on gaps, loss, duplicate or reordering. Don't acknowledge a revision before applying successful snapshot. Server-driven clock and authentication expire access and tokens. Presence remains separate from leases.
- Offline: do not queue or replay unsafe writes. Retain one local draft (same actor/table/tab), show current value and conflict, acquire fresh lock and require deliberate commit/discard. No durable offline queue. Distinguish network failure from saved response lost; backend idempotency required.

## Explicit open design questions for Stage 23

Transport protocol, REST endpoint URLs, status/error vocabulary, storage models/constraints, transaction boundaries, server pagination and snapshot strategy, authentication/session identity, lease fencing/expiry, migrations and import idempotency, server validation of schema, access projection, outbox/revision and recovery protocol, retention, deployment/security. These cannot be inferred from the simulation. Review with owner before implementing Stage 23. Changes to approved product behavior require separate approval; avoid UI redesign unless pilot reveals blockers.
