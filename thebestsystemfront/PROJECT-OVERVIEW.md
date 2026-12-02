# Operations Dashboard — Project Overview (handover document)

Written for a developer or AI assistant who has never seen this project. It describes what exists, how it is built, why decisions were made, how it is tested, and what is still open. Status date: 2026-12-01.

---

## 1. What this project is

A multi-user **operations dashboard** (call-centre style): organisations are split into **branches → teams → users**; each team owns its own **tables** of rows (leads/rejections/accepts), which agents work through.

- **Frontend only, for now.** It is a *demo-grade UI* whose "database" is the browser (IndexedDB + localStorage). There is no server. A **Django backend is an optional later phase** (the owner only knows Django); the code is layered so a backend can replace the storage modules without rewriting screens.
- Stack: **Next.js 15 (app router, all client components), React 19, Tailwind CSS v4, `xlsx` (SheetJS) 0.18, `react-icons`.** Plain JavaScript (no TypeScript). Node ESM for unit tests.
- The owner iterates in stages ("go for stage N"). Each stage was delivered as a zip of *only new/changed files* meant to be merged over the owner's project, with a README.

### Owner's working preferences (important for whoever continues)
- Discuss design before coding when asked ("don't generate code, discuss"); otherwise build.
- Every stage ships with tests that were actually run; the owner trusts "all tests passed" claims, so never claim a test passed that was not run.
- Delivered as zips of changed files, not whole projects.
- The owner clears browser storage between stages when storage names change.

---

## 2. Roles and rules (locked decisions)

Five roles, highest first: **director > branch admin > team admin > super agent > agent.** (`lib/org/roles.js`; `RANK` 5…1.)

| | Scope | Manage users | Tables / structure | Import | Export | Bulk edit | Transfer rows | Edit cells |
|---|---|---|---|---|---|---|---|---|
| Director | everything | all roles (incl. other directors) | yes | yes | yes | yes | yes | yes |
| Branch admin | his branch | team admin, super agent, agent | yes | yes | yes | yes | yes | yes |
| Team admin | her team | super agent, agent | yes | yes | yes | yes | yes | yes |
| Super agent | her team | none | no | no | no | no | yes | yes (all columns) |
| Agent | her team (sees **all** rows of the team) | none | no | no | no | no | yes | only columns an admin made *Editable* |

Other locked rules:
- **Only strictly lower ranks** can be created/edited/deleted by an admin. No one manages themselves (a director may reset their own password and edit their own profile but not their own role).
- Only the **director** creates/edits/deletes **branches**. A **branch admin** creates teams only inside his branch. A team admin cannot create teams.
- A user belongs to **exactly one team** (branch admins to one branch; directors to none). Users, teams and branches are **soft-deleted** (restorable). Usernames stay reserved after deletion, are case-insensitive, and there must always be a director. Deleting a team/branch that still has users, teams or data is **blocked**.
- Only admins reset passwords. Agents can only log in.
- **Each team has its own copy of every table.** A table belongs to exactly one team, chosen at creation (the sidebar scope picker), and never changes team. Default ("shared") columns are **per team**; new teams start empty. Table names must be unique only inside a team.
- Agent options for the Agent column = the **agents and super agents of the table's team**.
- **Agent permissions** are per agent, per table, per column: `hidden` / `read` (read-only) / `edit`. Default is read-only. A **team default** applies to agents with no setting of their own (so new agents inherit it). "Apply to all agents" **overwrites** individual settings and first shows "this replaces N settings".

---

## 3. How to run / merge

The owner's project is a Next.js app whose code lives in `app/` (no `src/`). Stage zips contain an `app/` folder to **merge over** the project. Order matters; the latest delivered zip is `stage12-export-demo.zip`.

Delivered zips (all in `/mnt/user-data/outputs`):
`ops-dashboard-app.zip` (owner's original) → `setup-table.zip` → `stage1-data-layer` → `stage2-editing-search-filters` → `stage3-excel-upload` → `stage4-bulk-edit` → `stage5-transfers` → `stage6-sidebar-cleanup` → **users system:** `stage7-foundation` (org layer + tests) → `stage8-users-pages` → `stage9-login-guards` → `stage10-team-data` → `stage11-agent-permissions` → `stage12-export-demo`.

Run with `npm run dev`. **Open on `localhost` or `https`** — password hashing uses WebCrypto (`crypto.subtle`), which does not exist on plain-`http` network IPs (the service throws a clear error).

First visit → `/first-run` creates the director. The optional **demo organisation** (password `demo1234`) creates 2 branches, 3 teams, 11 users and (sub-option) 3 tables per team with 36 rows each, history and agent permissions.

Demo accounts (password `demo1234`; director uses the password chosen at first-run): `ba.cairo`, `ba.alex`, `ta.salesa`, `ta.salesb`, `ta.support`, `sa.salesa`, `sa.support`, `nour`, `sara`, `emad`, `mona`. Teams: Sales A, Sales B (Cairo Branch), Support (Alexandria Branch).

---

## 4. Architecture

Two independent halves joined by the team/user model.

### 4.1 Org half (`lib/org/`, `components/org/`) — users, branches, teams, auth
Layered, framework-free core:
- `roles.js` – roles, ranks, `isAdminRole`, `rolesBelow`.
- `permissions.js` – **pure** `can(actor, action, resource, org)`; deny-by-default; scope derived from the team's branch. `ACTIONS` is the full action list. *(Note: the data pages enforce row rights through `lib/data/dataRules.js` + `agentPerms.js`, not through the `row.*` actions in `ACTIONS`; those entries exist for the future server.)*
- `validation.js`, `password.js` (PBKDF2-SHA256, random salt per password, constant-time compare; record `{algo, iterations, salt, hash}`).
- `memoryRepo.js` (tests) and `idbRepo.js` (browser). **Repository contract:** `all(store)`, `get(store,id)`, `write(ops)` (atomic put/delete batch), `clear`. IndexedDB `ops-org-v2`, stores `branches, teams, users, log`; unique index `byUsername` on `usernameKey`.
- `orgService.js` – `createOrgService(repo, {now, newId, teamHasData})`. It **re-reads the actor on every call** (demotion/deletion take effect immediately). Results are `{ok:true,value}` or `{ok:false, code, message, errors?}`; codes: `forbidden | invalid | not_found | conflict | blocked`. Passwords/hashes never leave the service or reach the log. Methods: `needsFirstRun, createFirstDirector, authenticate, getUser, listBranches/Teams/Users({deleted}), listAgents(actorId, teamId), create/update/delete/restore` for branches/teams/users, `resetPassword, listLog`.
- `orgClient.js` – `getOrgService()` singleton (idbRepo + `teamHasData` from `teamData.js`).
- `session.js` – `useSession()` over localStorage `ops-session-v2` (stores the user id; re-fetches the user, signs out if deleted/forged). Exports `setSessionUser`, `notifyOrgChanged`, `ORG_CHANGED` event.
- `routes.js` – `canOpenPath(user, pathname)`, `isPublicPath`. `/branches*` director+branch admin; `/users*`, `/setup-table*`, `/export*` admins; everything else open (views limit actions).
- `scope.js` + `scopeLogic.js` – the **"Working in" scope**: director picks Branch→Team, branch admin picks a Team of his branch, others fixed to their team; stored per user in `ops-scope-v2:<userId>`; always re-validated against visible teams.
- `demoSeed.js` / `demoData.js` – demo organisation / demo tables+rows+permissions.
- UI: `AppShell.jsx` (guards + sidebar layout), `OrgGate.jsx`, `ScopePicker.jsx`, `BranchesView/TeamsView/UsersView/TeamMembersView.jsx`, `forms.jsx`, `ui.jsx` (shared small components), `useOrgSnapshot.js`, `PermissionsView.jsx`, `ExportView.jsx`.

### 4.2 Data half (`lib/data/`, `setup-table/`, `tables/`) — tables, rows, history
- **Table definitions** live in **localStorage** `setup-tables-v2` (array; every table has `teamId`) and **default columns per team** in `setup-default-columns-v2` = `{byTeam:{[teamId]:{columns, retiredKeys}}}`. `setup-table/lib/tableSchema.js` is the schema/validation/builder module; `setup-table/hooks/useTables.js` is the hook.
- **Rows and history** live in **IndexedDB `ops-data-v1`** (`lib/data/db.js`): store `rows` (indexes `byDataset`, `byGeneral`, `bySample`) and `history` (index `byRow`).
- `useTables(teamId)`: a team id → only that team's tables + that team's default columns; `null` → nothing; `undefined` → every table of every team (lookups; **callers must check access**).

**Column model.** Each column is `{key, label, type: text|date|choices, options, fixed, origin: fixed|global|custom}`. A table's stored `columns` is the full ordered list: built-in fixed columns (Landline, Name, Contact phone, Upload date [read-only], Agent, Feedback, Agent notes; plus read-only *Dataset type* for general tables) + the team's shared (global) columns + the table's own (custom) columns. Keys are slugs (`sellerName`); **a deleted column's key goes to `retiredKeys` and is never reused** so a new column can't silently inherit old data.

**Row model** (`lib/data/rowModel.js`). A row is stored once: `{id, datasetTableId, generalTableId, values:{...}, extras:{[tableId]:{[key]:v}}, createdAt, updatedAt}`. Built-in and shared columns live in `values`; a table's own extra columns live in `extras[ownerTableId]`. "Appearing in a table" is a rule (`isRowInTable`), not a copy: dataset table ⇔ `datasetTableId`, general table ⇔ `generalTableId`. `resolveColumns(table, tables, datasetTypeId)` returns display columns with `ownerTableId` and a unique `cellId` (`key` for built-in/shared, `tableId:key` for custom).

**Dataset vs general tables.** A *dataset* table holds rows by upload (the row's dataset type never changes). A *general* table is a working list; rows are **transferred** into it: first transfer = **copy** (row also shows in the general table, stays in its dataset); later = **move** between general tables. Transfers only go into general tables, and only within the same team.

**Other data modules:** `filtering.js` (search + per-column filters + "orphan" values), `bulk.js` (bulk edit), `transfer.js` (`planTransfer`), `history.js` (events: `upload | edit | bulk-edit | transfer`, each stored with the acting user's display name), `xlsxImport.js` (Excel import — see §6), `xlsxExport.js` (export), `agents.js` (`withAgentOptions`, `useTeamAgents` — the Agent column options are injected per team at display time; the stored list is empty), `dataRules.js` (`tableCaps(role)`: import/export/bulkEdit = admins, transfer = everyone, editCells = everyone with agents gated per column), `agentPerms.js` + `permStore.js` (agent permissions), `useTableRows.js`.

**Agent assignment stores the agent's USERNAME** in `row.values.agent`. Renaming a username triggers `renameAssignee()` (db.js) so rows follow. (Display names could collide; usernames are unique.)

**Agent permissions** (`lib/data/agentPerms.js`, pure; stored in localStorage `ops-perms-v2` as `{teamDefaults:{[teamId]:{[tableId]:{[cellId]:mode}}}, agents:{[userId]:{[tableId]:{[cellId]:mode}}}}`). Effective mode = agent's own setting → team default → `read`. Only role `agent` is limited. System (read-only) columns can never be `edit`. The bucket for a column is the table that **owns** it (`ownerTableId || pageTableId`). Enforcement on the table page: hidden columns are removed from the grid *and* search/filters; read-only cells open no editor; a table whose columns are all hidden disappears from the sidebar and its URL shows "not available"; history events about hidden columns are filtered out.

### 4.3 Routes (`app/`)
`/login`, `/first-run` (public) · `/` home · `/branches/{all,deleted,add}` · `/teams/{all,deleted,add,members}` · `/users/{all,deleted,permissions}` · `/setup-table` · `/export` · `/tables/[tableId]` · `/tables/[tableId]/history/[rowId]`.
Each page is a thin wrapper; `layout.js` renders `AppShell` which handles redirects (`/first-run` when no director, `/login?next=` when signed out), the sidebar, and a "No access" block when `canOpenPath` is false. The sidebar (`components/sidebar.jsx`) is role-based and lists the **scoped team's** tables.

### 4.4 Access checks on data pages
Table and history pages look the table up with `useTables()` (all teams) and then require `canReachTeam(visibleTeams, table.teamId)`; otherwise they render a neutral "not available" message (test id `table-missing`). A row opened through another table's history URL is rejected unless the row belongs to that table's team.

---

## 5. Storage map (browser)

| Key / DB | What |
|---|---|
| IndexedDB `ops-org-v2` | `branches, teams, users, log` (users have hashed passwords, soft-delete `deletedAt`, `usernameKey`) |
| IndexedDB `ops-data-v1` | `rows`, `history` |
| localStorage `setup-tables-v2` | table definitions (with `teamId`) |
| localStorage `setup-default-columns-v2` | per-team default columns |
| localStorage `ops-perms-v2` | agent permissions |
| localStorage `ops-session-v2` | signed-in user id |
| localStorage `ops-scope-v2:<userId>` | chosen branch/team scope |

No client-side check can stop a person with dev tools from editing their own storage — **real enforcement needs the server phase.**

---

## 6. Features by area (what works today)

- **Auth & org:** first-run director, login/logout, case-insensitive usernames, guards, branches/teams/users CRUD with soft delete + "Deleted …" pages + restore, password reset, team members page, audit log in the service (`listLog`; no UI page yet).
- **Setup tables:** add/edit/delete tables per team (type general/dataset, extra columns, choices columns), per-team Default columns, type-change blocked while rows exist, table deletion blocked while rows exist.
- **Table page:** pagination, search, per-column filters (incl. date ranges and dataset type), inline cell editing with history, row history page, selection + **bulk edit** (admins), **transfer** (everyone), **Excel import** (admins), **Excel export** (admins).
- **Excel import** (`xlsxImport.js`): header-name matching, preview with warnings (bad dates, values not in choices, long numbers), one shared upload timestamp, one "upload" history event per row. Dates are read as **serial numbers** and converted with `SSF.parse_date_code` — SheetJS Date objects drift a minute early in some zones (Cairo) and push date-only cells to the previous day. A file-signature check (`looksLikeExcel`) rejects non-Excel files that SheetJS would otherwise read as a one-cell sheet.
- **Excel export:** table page exports exactly what the grid shows; `/export` exports a team (one sheet per table + an *Info* sheet), and director/branch admins can export "all teams I can see". Values are exported as **text** (leading zeros preserved).
- **Agent permissions screen** (`/users/permissions`): per agent or team default, per table/column, "whole table" shortcuts, "Set for all agents" with replace-count confirmation, "Reset to team default".
- **Demo loader** at first-run.

---

## 7. Testing (how it was verified)

Everything below was run during development; a future developer should keep the same habits.

- **Unit tests (Node ESM, `.mjs`)**: permission matrix (exhaustive, hand-written expectation tables, ~2,300 checks), org service on both memory and IndexedDB repos (`fake-indexeddb`), demo seed, route guards + scope logic, agent permissions (with deliberate **mutation testing** — break the code on purpose, confirm tests fail), export helpers. Source files are copied beside the tests; `package.json` has `"type":"module"`.
- **Browser tests (Playwright + Chromium, `timezoneId: 'Africa/Cairo'`)** against a production build (`next build && next start`): users pages per role, login/guards/sidebar/scope, per-team data & access, agent permissions, export + demo + a full role walk-through, plus the older data-system suites (import, bulk edit, transfers, filters, history).
- Known test-harness notes: Playwright `innerText` of table headers is upper-cased by CSS (compare case-insensitively); Next's route announcer also uses `role="alert"`; after rebuilding, **kill the old `next start` process** before restarting or tests hit stale chunks; the old data suites need a build with temporary "sample rows" dev tools and a shim that maps the old v1 storage keys to v2 (they are harness-only, not shipped).
- Mistakes worth remembering (all were test-side, but cost time): React dev mode double-invokes state updaters; hard-coded ports/counts; waiting for async errors before reading modal text.

---

## 8. Known limitations / things to know

- **Browser-only security** (see §5). Anyone using dev tools can alter data or sessions. Passwords are hashed in the browser; there is no rate limiting or lockout.
- **Secure context required** for login/first-run (localhost or https).
- **Agent assignment is by username** (renames cascade; deleted/moved agents' old assignments keep the old username text).
- **Deleted columns are NOT recoverable today** (see §9 — a fix is agreed). Today: the row values stay in IndexedDB but nothing can display them; a new column with the same name gets a fresh key and starts empty; export omits them; history still mentions old values; the confirmation does not say the data becomes unreachable.
- The Setup page's Agent chip shows "choices (0)" because the real list is injected per team when a table is displayed.
- `permissions.js` `row.*` actions are not what the table page uses (it uses `dataRules.js` + `agentPerms.js`).
- **Unused leftovers safe to delete:** `components/{BranchesTable,TeamsTable,UsersTable}.jsx`, `components/{branchesTable,teamsTable,usersTable}.css`, `lib/{branchShape,teamShape,userShape}.js`, `lib/data/currentUser.js`.
- **Placeholders / not built:** Dashboard, Reports, Settings and Audit Log pages (sidebar items point at `/xxx`), `/branches/settings`, `/users/roles`. Sidebar item "Permissions" is built.
- Large tables: rows are loaded per table into memory; fine for tens of thousands, not millions (server phase would paginate).

---

## 9. Open work

1. **Soft-delete + restore for columns (decided, in progress, NOT delivered).** Agreed with the owner: deleting a column hides it but keeps its data; **all admins** can restore. Design:
   - Tables and per-team globals get `deletedColumns: [{key,label,type,options,origin,deletedAt}]`; `retiredKeys` always includes deleted keys; a restored column keeps its **original key** so its data reappears.
   - Setup forms (table form and Default columns) get a **"Deleted columns"** list with row counts, **Restore**, and **Delete permanently** (a purge that also wipes the values from rows when the form is saved; purged keys stay retired).
   - Adding a column whose name equals a deleted one offers **"Restore it with its data"** (otherwise it becomes a new empty column with a new key); restore is blocked with a message if another active column already uses the label.
   - The delete confirmation states how many rows have values ("412 rows have a value; it is hidden and can be restored").
   - Export gets an **"Include deleted columns"** option (columns labelled "… (deleted)").
   - New db helpers needed: `countColumnValues(tableIds, specs)` and `purgeColumnValues(tableIds, specs)`; `useTables` must expose `globalsByTeam`; `saveGlobalColumns(draftCols, draftDeleted)`.
   - Partial work exists only in the assistant's working folder (`tableSchema.js` helpers `planColumnDeletes`, `previewColumnChanges`, `deletedColumnsOf`, untested and unreleased); treat it as a starting sketch.
2. **Further frontend adjustments and additions** requested by the owner (to be specified next).
3. **Optional Django backend** (~5–6 stages): replace `orgService`'s repo, `db.js`, `useTables`, `permStore` with API calls behind the same function shapes; move `can()`/`agentPerms` checks server-side; add real sessions, rate limiting, audit log UI, pagination.

---

## 10. File map (merged project, after Stage 12)

```
app/
  layout.js            → <AppShell> wraps every page
  page.js              home (role-aware shortcuts)
  login/  first-run/   public pages
  branches/{all,deleted,add}/  teams/{all,deleted,add,members}/  users/{all,deleted,permissions}/
  setup-table/         page.js, hooks/useTables.js, lib/tableSchema.js, components/{TableFormModal,DefaultColumnsModal,ColumnListEditor,ChoicesEditor}.jsx
  export/              page.js → components/org/ExportView.jsx
  tables/[tableId]/    page.js (the big table page, ~500 lines), history/[rowId]/page.js
  components/          sidebar.jsx(+css), BulkEditBar, ColumnFilters, EditableCell, ImportButton, ImportPreviewModal, TablePagination
  components/org/      AppShell, OrgGate, ScopePicker, *View.jsx, forms.jsx, ui.jsx, useOrgSnapshot.js, PermissionsView.jsx, ExportView.jsx
  lib/org/             roles, permissions, validation, password, orgService, memoryRepo, idbRepo, orgClient, session, routes, scope, scopeLogic, teamData, demoSeed, demoData
  lib/data/            db, rowModel, filtering, bulk, transfer, history, xlsxImport, xlsxExport, agents, dataRules, agentPerms, permStore, useTableRows
```

Conventions: client components everywhere; pure logic kept in React-free files so it can be unit-tested in Node (note: those files must use `.js` extensions in their relative imports to run under Node ESM); Tailwind utility classes (the sidebar still uses its own CSS file); test ids such as `row-<name>`, `actor-bar`, `table-missing`, `no-access`, `export-table` are relied on by the browser tests.
