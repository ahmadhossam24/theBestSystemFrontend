# Stage 15 — Custom spreadsheet UX

Merge over the accepted Stage 14 project. Stage 15 only; no new production dependencies, database schema changes, or browser storage reset. Stop the dev server and back up the application/browser data before merging. `npm run dev` as usual. The root application manifest is not included in the patch. All new data is personal UI preference data, not business records.

## Agent-facing changes

- **Rows per page**: 10, 50, 100, 200. Default 50; saved per user/table. Prev/Next still work. Changing page size retains the page containing the focused row (otherwise the first row on the prior page), and existing checkbox selections remain by ID. Page size remains separate from filters/search/export. Empty tables still allow selecting a page size.
- Sticky headers and frozen checkbox/reference area within the scrollable grid. `Pos.` is the temporary position within the filtered view, NOT a stable row number; permanent team-wide references, sorting and go-to-row are Stage 16. Do not use `Pos.` as a permanent customer reference.
- Compact mode; column widths 90–600 px. Drag a header's right-edge resize handle or focus it and use Left/Right arrows (10 px per press). Reset widths restores 160 px. Width/density/page size persist under `ops-grid-v1:[userId,tableId]`; sidebar hidden preference is user-wide under `ops-sidebar-v1:<userId>`. Search/filter state remains independent and ephemeral as before; shared working views come in Stage 19.
- Hide/show sidebar to increase grid space. The button stays accessible when sidebar is hidden. Existing sidebar contents are not changed.
- Click to SELECT, double-click or Enter/F2 to EDIT. This deliberately replaces the old click-to-edit gesture. Read-only cells can be selected/copied, but not edited. The existing visible columns and role/column permissions are still authoritative for grid actions. The `Agent` column is entirely manual.
- Arrow keys navigate cells; Tab/Shift+Tab navigate across rows and pages. Tab can leave the data grid at its boundaries. Shift+arrows or Shift-click extend a rectangular range; Escape collapses selection (or cancels an open editor). No drag selection in this stage. Range endpoints use row IDs and cell IDs, not positional numbers. Search/filter changes clear range/row selections; a removed or hidden endpoint is discarded.
- Enter commits an edit and advances down; Shift+Enter in an editor commits and moves up; Tab commits and advances horizontally; Escape cancels. Clicking away commits as before. Only one editor mounts at a time. Native text editing (arrows, selection, Ctrl+C/Ctrl+V) is not overridden by grid navigation. Pending writes and concurrency-safe undo are future stages; no new collaboration or reservations here.
- Ctrl+C/Cmd+C copies the selected cell or rectangular range. Use **Copy cells** as an alternative. Select row checkboxes and use **Copy selected rows** to copy their visible data columns in displayed order, including selections on other pages; Ctrl+C with a focused row checkbox also attempts row copy. Clipboard projection calls Stage 14's `projectCells` and does not copy hidden columns. Single-cell text is copied exactly, including leading zeros; multi-cell TSV uses tabs/newlines with quotes for fields containing tabs, quotes or line breaks. Target spreadsheet software may independently auto-convert pasted numbers: use a text-formatted destination if needed. Copying does not reserve a row or assign an agent. Browser clipboard access can be denied; a message explains fallback keyboard copy.
- Ctrl+V/Cmd+V on a focused editable cell supports one plain value. Text preserved as text; date requires a valid YYYY-MM-DD; choice must be listed, empty, or the same existing orphan value. Read-only/hidden cells are not writable. Multi-cell or multiline paste is intentionally rejected, including in an open editor. Use existing Excel import for large batches. Paste validation is in the frontend grid; it is not a new backend security boundary. Existing ordinary edit validation semantics remain unchanged.
- Existing deferred search and filters retained. A single page renders at most 200 data rows rather than mounting the entire dataset; no virtualization or server paging yet. Import/export/transfer/history/permissions/Stage 13 column lifecycle preserved. The toolbar help reflects the new edit gesture.

## Files

- `app/components/workspace/gridLogic.js`: preferences, ID-based geometry, movement, clipboard serialization and paste validation (pure).
- `app/components/workspace/useGridPreferences.js`: local per-user/table preference storage.
- `app/components/workspace/DataGrid.jsx` and `grid.css`: spreadsheet presentation and keyboard/clipboard coordination.
- `app/components/workspace/useTableView.js`, `TableWorkspace.jsx`: configurable page size and preference integration.
- `app/components/EditableCell.jsx` and `workspace/useCellDraft.js`: one active input, native editing, keyboard commit/cancel and duplicate-commit prevention.
- `app/components/org/AppShell.jsx`: per-user collapse sidebar.
- `app/components/workspace/TableToolbar.jsx`: updated usage help.
- New tests: `tests/run-stage15.mjs`, `tests/stage15.test.mjs`, `tests/stage15.browser.mjs`, `tests/stage15-browser-primitives.py`. The three existing E2E scripts update cell-edit gestures to double-click; other test behavior unchanged. The legacy browser harness still requires its usual fixtures and CommonJS invocation arrangement.

## Executed checks

From the project root:

```sh
node tests/run-stage15.mjs
node tests/run-stage14.mjs
node tests/run-stage13.mjs
node tests/run-tests.mjs
```

The new suite uses the existing Node ESM test pattern and no added dependencies. The other legacy tests (seed/routes/data permissions/export) require source copies next to their tests as in earlier stages. See `STAGE-15-TEST-RESULTS.txt` for actual output and limitations. The isolated Chromium primitive script can also be run with `python tests/stage15-browser-primitives.py` if Python Playwright and Chromium are installed; it does not run the Next.js app.

## Full application browser acceptance (not executed in delivery environment)

The supplied RAR lacks the root Next.js manifest and React/Next.js/Node Playwright dependencies; npm registry lookup failed (EAI_AGAIN). A fixture-free new browser script is provided for your local installation. With the app running and Playwright/Chromium installed in a resolvable project test environment:

```sh
node tests/stage15.browser.mjs
```

Default URL `http://localhost:3000`; set `BASE` environment variable for another port. Optional browser performance run: set `STAGE15_BENCH=1` before the command (PowerShell: `$env:STAGE15_BENCH='1'`). It creates synthetic rows in an isolated disposable browser context, not your normal browser profile, and reports reload-to-render/search-to-results timings. No threshold assumed. The script was syntax checked but not executed here. It does not need Excel fixtures. Do not point the script at production.

### Manual acceptance

1. Open a dataset with at least 221 synthetic rows; change size through all four options, use Prev/Next, verify correct final page. Check an existing row selection remains selected after size change. Select a cell on page 2 and change size; its row remains in the current page.
2. Scroll horizontally and vertically; verify header and left reference area remain visible. Resize a column, try compact mode and sidebar hide/show; refresh, then open another table or log in as another user and confirm independent preferences.
3. Click one cell and Ctrl+C into a plain text editor; verify phone numbers retain leading zeros. Shift-click / Shift+arrows select and copy a rectangle (including across page boundary); use selected-row copy and check only permitted columns appear.
4. Arrow keys, Tab and Shift+Tab move between cells; double-click/F2/Enter starts editing; Enter saves and moves down, Escape cancels. Check date and choice editors, native input editing and ability to Tab out of the grid.
5. Paste into a single editable text, date or choice cell; reject invalid dates/choices and TSV range paste. Try the same actions as an agent on read-only cells; hidden cells must be absent from grid, clipboard and search.
6. Import, filter, export, bulk edit, transfer, row history and soft-delete/restore a column as before. Check normal editing does not reset selection/focus unnecessarily. Test keyboard navigation and clipboard in the browser the agents actually use.
7. Run browser benchmark on representative hardware and observe an agent doing their usual copy/call/feedback/transfer workflow. Compare time and friction with Google Sheets. Stage 15 browser acceptance/performance gate remains open until measured.

## Not implemented here

Permanent row numbering/sorting (16), batch management (17), Trash/date window (18), team views (19), reservation, Copy & Work, Finish & Next, undo and locks (20), cross-user live changes (21), production backend (23+). No new browser-to-browser synchronization or authoritative version checks. This patch does not claim the application is ready for real customer data.
