"use client";
import ImportButton from '../ImportButton';
const TYPE_STYLES={general:"bg-slate-100 text-slate-600",dataset:"bg-violet-50 text-violet-700"};
export default function TableToolbar({table,isGeneral,caps,exportView,loading,exporting,visibleRows,rows,importColumns,importRecords,includeDeleted,setIncludeDeleted,team,user,duplicatePreview,onBatches}) {
  return (
<div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold text-slate-800">{table.name}</h1>
            <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${TYPE_STYLES[table.tableType]}`}>
              {isGeneral ? "General" : "Dataset"}
            </span>
          </div>
          <p className="text-sm text-slate-400">
            {isGeneral ? "Rows appear here once transferred in." : "Rows appear here from uploads."} Select a cell to copy it. Double-click or press Enter to edit.
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <div className="flex items-center gap-2">
            {caps.export && (
              <button
                type="button"
                data-testid="export-table"
                onClick={exportView}
                disabled={loading || exporting}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                title="Download the rows you see now (with the current search, filters and dataset type) as an Excel file"
              >
                {exporting ? "Exporting…" : `Export Excel (${visibleRows.length.toLocaleString()})`}
              </button>
            )}
            {caps.import && <ImportButton table={table} columns={importColumns} onConfirm={importRecords} disabled={loading} duplicatePreview={duplicatePreview} />}
            {caps.import&&<button data-testid="manage-batches" className="ops-grid-button" onClick={onBatches} disabled={loading}>{isGeneral?"Upload history":"Upload batches"}</button>}
            <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
              {visibleRows.length.toLocaleString()} of {rows.length.toLocaleString()} rows
            </span>
          </div>
          {caps.export && <label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={includeDeleted} disabled={exporting} onChange={e => setIncludeDeleted(e.target.checked)} /> Include deleted columns</label>}
          <span className="text-xs text-slate-400" data-testid="table-team">
            Team: {team?.name || "—"}
            {user.role === "agent" ? " · what you can see and edit is set by an admin" : ""}
          </span>
        </div>
      </div>
  );
}
