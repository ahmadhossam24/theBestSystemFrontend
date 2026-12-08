"use client";
import Link from 'next/link';
import EditableCell from '../EditableCell';
import {getCellValue} from '../../lib/data/rowModel.js';
// Rendering only: commands, state and storage stay outside this component.
export default function DataGrid({table,tables,rows,loading,view,selection,editCell}) {
  const {columns,canEditCol,pageRows}=view;
  const {selected,pageAllSelected,pageSomeSelected,togglePage,toggleRow}=selection;
  return (
<div className="overflow-x-auto rounded-xl border border-slate-100">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-400">
              <th className="w-10 px-3 py-3">
                <input
                  type="checkbox"
                  aria-label="Select all rows on this page"
                  checked={pageAllSelected}
                  ref={(el) => el && (el.indeterminate = !pageAllSelected && pageSomeSelected)}
                  onChange={(e) => togglePage(e.target.checked)}
                  disabled={pageRows.length === 0}
                />
              </th>
              {columns.map((c) => (
                <th key={c.cellId} className={`whitespace-nowrap px-3 py-3 ${c.fromDataset ? "bg-violet-50/70 text-violet-500" : ""}`}>
                  {c.label}
                  {c.fromDataset && <span className="block text-[10px] font-normal normal-case tracking-normal">from {c.datasetName}</span>}
                </th>
              ))}
              <th className="px-3 py-3 text-center">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pageRows.map((row) => (
              <tr key={row.id} className={selected.has(row.id) ? "bg-blue-50/60" : "hover:bg-slate-50/60"}>
                <td className="w-10 px-3 py-1">
                  <input
                    type="checkbox"
                    aria-label="Select row"
                    checked={selected.has(row.id)}
                    onChange={(e) => toggleRow(row.id, e.target.checked, e.nativeEvent.shiftKey)}
                  />
                </td>
                {columns.map((c) => {
                  const v = getCellValue(row, c, tables);
                  if (!canEditCol(c)) {
                    return (
                      <td key={c.cellId} className="whitespace-nowrap px-3 py-2 text-sm text-slate-500" title={c.readOnly ? "Set by the system" : "Read-only"}>
                        {v === "" ? <span className="text-slate-300">—</span> : v}
                      </td>
                    );
                  }
                  const isChoice = c.type === "choices";
                  // keep a value that is no longer in the list selectable, so it isn't silently lost
                  const opts = isChoice ? ["", ...c.options, ...(v !== "" && !c.options.includes(v) ? [v] : [])] : undefined;
                  return (
                    <td key={c.cellId} className="px-1 py-1">
                      <EditableCell
                        value={v}
                        type={isChoice ? "select" : c.type === "date" ? "date" : "text"}
                        options={opts}
                        onSave={(nv) => editCell(row, c, nv)}
                      />
                    </td>
                  );
                })}
                <td className="px-3 py-1">
                  <div className="flex items-center justify-center">
                    <Link
                      href={`/tables/${table.id}/history/${row.id}`}
                      title="Transaction history"
                      aria-label="Transaction history"
                      className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                    >
                      🕒
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
            {!loading && pageRows.length === 0 && (
              <tr>
                <td colSpan={columns.length + 2} className="px-3 py-10 text-center text-sm text-slate-400">
                  {rows.length === 0 ? "No rows in this table yet." : "No rows match your search or filters."}
                </td>
              </tr>
            )}
            {loading && pageRows.length === 0 && (
              <tr>
                <td colSpan={columns.length + 2} className="px-3 py-10 text-center text-sm text-slate-400">
                  Loading rows…
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
  );
}
