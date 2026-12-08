"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { useTables } from "./hooks/useTables";
import TableFormModal from "./components/TableFormModal";
import DefaultColumnsModal from "./components/DefaultColumnsModal";
import { countRowsForTable } from "../lib/data/db";
import { canManageColumnScope } from "./lib/columnLifecycle";
import { getOrgService } from "../lib/org/orgClient";
import { useSession } from "../lib/org/session.js";
import { useScope } from "../lib/org/scope.js";

const TYPE_STYLES = {
  general: "bg-slate-100 text-slate-600",
  dataset: "bg-violet-50 text-violet-700",
};

// chip colour by where a column comes from
const ORIGIN_STYLES = {
  fixed: "bg-white text-slate-500 ring-slate-200",
  global: "bg-violet-50 text-violet-700 ring-violet-100",
  custom: "bg-blue-50 text-blue-700 ring-blue-100",
};

export default function SetupTablePage() {
  const { user } = useSession();
  const { teams, scope } = useScope(user);
  const team = teams.find((t) => t.id === scope.teamId);
  const { tables, globals, loaded, saveTable, deleteTable, saveGlobalColumns } = useTables(scope.teamId || null);
  const [modal, setModal] = useState(null); // null | { kind: "table", table } | { kind: "defaults" }
  const [expandedId, setExpandedId] = useState(null);

  const assertColumnAccess = async () => {
    if (!canManageColumnScope(user, teams, team?.id)) throw new Error("Not authorized.");
    const svc = getOrgService();
    const [actor, accessible] = await Promise.all([svc.getUser(user.id), svc.listTeams(user.id)]);
    if (!actor || !accessible.ok || !canManageColumnScope(actor, accessible.value, team.id)) throw new Error("Your access changed. Reopen Setup tables.");
  };

  // A table that still holds rows can't be deleted — the rows would be orphaned.
  const handleDelete = async (t) => {
    let rowCount = 0;
    try { await assertColumnAccess(); rowCount = await countRowsForTable(t.id); }
    catch (e) { window.alert(e.message || "Cannot verify table is empty."); return; }
    if (t.deletedColumns?.length) { window.alert("Restore or permanently delete saved deleted columns before removing this table."); return; }
    if (rowCount > 0) {
      window.alert(`"${t.name}" still contains ${rowCount.toLocaleString()} row(s), so it can't be deleted.`);
      return;
    }
    if (window.confirm(`Delete table "${t.name}"? This removes its setup from local storage.`)) {
      try { deleteTable(t.id); } catch (e) { window.alert(e.message); }
    }
  };

  // Switching general <-> dataset would break where its rows appear, so it's blocked while rows exist.
  const handleSaveTable = async (draft, editingId) => {
    await assertColumnAccess();
    const existing = editingId ? tables.find((t) => t.id === editingId) : null;
    if (existing && existing.tableType !== draft.tableType) {
      let rowCount = 0;
      try {
        rowCount = await countRowsForTable(existing.id);
      } catch (e) { throw new Error("Cannot verify table is empty: " + e.message); }
      if (rowCount > 0) {
        window.alert(`"${existing.name}" still contains ${rowCount.toLocaleString()} row(s), so its type can't be changed.`);
        return;
      }
    }
    await saveTable(draft, editingId);
    setModal(null);
  };

  const handleSaveGlobals = async (draftCols, purgeKeys, snapshot) => {
    await assertColumnAccess();
    await saveGlobalColumns(draftCols, purgeKeys, snapshot);
    setModal(null);
  };

  return (
    <div>
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-800">Setup tables</h1>
          <p className="text-sm text-slate-400" data-testid="setup-scope">
            {team ? (
              <>
                Tables of <strong className="text-slate-600">{team.name}</strong>
                {team.branchName ? ` (${team.branchName})` : ""}. Every team has its own tables and default columns.
              </>
            ) : (
              "Choose a team in the sidebar first."
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setModal({ kind: "defaults", teamId: team.id })}
            disabled={!team}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
          >
            Default columns{globals.columns.length > 0 && ` (${globals.columns.length})`}
          </button>
          <button
            onClick={() => setModal({ kind: "table", table: null, teamId: team.id })}
            disabled={!team}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-40"
          >
            + Add table
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-100">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-400">
              <th className="px-4 py-3">Table name</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Columns</th>
              <th className="px-4 py-3 text-center">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {tables.map((t) => {
              const count = (origin) => t.columns.filter((c) => c.origin === origin).length;
              const open = expandedId === t.id;
              return (
                <Fragment key={t.id}>
                  <tr className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-medium text-slate-800">{t.name}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${TYPE_STYLES[t.tableType]}`}>
                        {t.tableType === "dataset" ? "Dataset" : "General"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {t.columns.length} total
                      <span className="text-slate-400">
                        {" "}
                        ({count("fixed")} built-in, {count("global")} shared, {count("custom")} extra)
                      </span>
                      <button
                        onClick={() => setExpandedId(open ? null : t.id)}
                        className="ml-2 text-xs font-medium text-blue-600 hover:underline"
                      >
                        {open ? "Hide" : "Show"}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1">
                        <Link
                          href={`/tables/${t.id}`}
                          className="rounded-lg px-2.5 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50"
                        >
                          Open
                        </Link>
                        <button
                          title="Edit"
                          onClick={() => setModal({ kind: "table", table: t, teamId: team.id })}
                          className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-blue-50 hover:text-blue-700"
                        >
                          ✎
                        </button>
                        <button
                          title="Delete"
                          onClick={() => handleDelete(t)}
                          className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"
                        >
                          🗑
                        </button>
                      </div>
                    </td>
                  </tr>
                  {open && (
                    <tr className="bg-slate-50/50">
                      <td colSpan={4} className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {t.columns.map((c) => (
                            <span
                              key={c.key}
                              className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${ORIGIN_STYLES[c.origin]}`}
                              title={c.type === "choices" ? c.options.join(", ") : c.type}
                            >
                              {c.label} · {c.type}
                              {c.type === "choices" && ` (${c.options.length})`}
                            </span>
                          ))}
                        </div>
                        <p className="mt-2 text-xs text-slate-400">
                          Grey = built-in, violet = shared default columns, blue = extra columns of this table.
                        </p>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {loaded && tables.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-sm text-slate-400">
                  {team ? <>No tables in this team yet. Click &quot;Add table&quot; to create one.</> : "No team to show. Create a team first (Teams > Create Team)."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {modal?.kind === "table" && modal.teamId === team?.id && (
        <TableFormModal
          table={modal.table}
          allTables={tables}
          globals={globals}
          onClose={() => setModal(null)}
          onSave={handleSaveTable}
        />
      )}

      {modal?.kind === "defaults" && modal.teamId === team?.id && (
        <DefaultColumnsModal
          globals={globals}
          allTables={tables}
          onClose={() => setModal(null)}
          onSave={handleSaveGlobals}
        />
      )}
    </div>
  );
}
