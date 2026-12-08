"use client";
import { useEffect, useState } from "react";
import { countColumnValues } from "../../lib/data/db";
import { newUid } from "../lib/tableSchema";

export function useColumnCounts(allTables, ownerTableId, columns) {
  const [counts, setCounts] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    setCounts(null); setError("");
    countColumnValues(allTables.map(t => t.id), columns.map(c => ({ key: c.key, ownerTableId })))
      .then(v => { if (live) setCounts(v); }, e => { if (live) setError(e.message || "Could not count values."); });
    return () => { live = false; };
  }, [allTables, ownerTableId, columns]);
  return { counts, error };
}

export default function DeletedColumns({ deleted, columns, onChange, purgeKeys, setPurgeKeys, counts, countError }) {
  const restore = c => {
    if (columns.some(x => x.label.trim().toLowerCase() === c.label.toLowerCase())) {
      window.alert("Another active column uses this name. Rename or remove it before restoring."); return;
    }
    onChange([...columns, { _uid: newUid(), key: c.key, label: c.label, type: c.type, options: [...c.options] }]);
  };
  if (!deleted.length) return null;
  return <section className="mt-5 rounded-xl border border-slate-200 p-4" data-testid="deleted-columns">
    <h3 className="text-sm font-semibold text-slate-700">Deleted columns</h3>
    <p className="mt-1 text-xs text-slate-500">Hidden values remain stored. Restore brings back the original key, values and existing permissions. Changes take effect on Save.</p>
    {countError && <p role="alert" className="text-xs text-red-600">{countError}</p>}
    <ul className="mt-2 divide-y divide-slate-100">
      {deleted.map(c => {
        const restored = columns.some(x => x.key === c.key);
        const marked = purgeKeys.includes(c.key);
        const count = counts?.[c.key];
        return <li key={c.key} className="flex flex-wrap items-center gap-2 py-3" data-testid={`deleted-column-${c.key}`}>
          <div className="flex-1 min-w-32"><p className="text-sm font-medium">{c.label} · {c.type}</p><p className="text-xs text-slate-500">{count === undefined ? "Value count unavailable" : `${count.toLocaleString()} rows with a value`} {c.deletedAt && `· ${new Date(c.deletedAt).toLocaleString()}`}</p></div>
          {c.purging ? <span className="text-xs text-red-700">Purge pending — Save to retry. Cannot restore or export.</span> : restored ? <span className="text-xs text-green-700">Restore on save</span> : marked ? <><span className="text-xs text-red-700">Purge on save</span><button type="button" onClick={() => setPurgeKeys(purgeKeys.filter(k => k !== c.key))} className="text-xs underline">Cancel purge</button></> : <>
            <button type="button" onClick={() => restore(c)} className="rounded border px-2 py-1 text-xs text-blue-700">Restore</button>
            <button type="button" disabled={count === undefined} onClick={() => { if (window.confirm(`Permanently delete "${c.label}"? ${count} rows have a value. Stored values and historical old/new values will be removed on Save. This cannot be undone.`)) setPurgeKeys([...purgeKeys, c.key]); }} className="rounded border border-red-200 px-2 py-1 text-xs text-red-700 disabled:opacity-40">Delete permanently</button>
          </>}
        </li>;
      })}
    </ul>
  </section>;
}

// When creating a new column with a deleted label, explicitly choose restore or a fresh key.
export function resolveSameNames(columns, deleted, purgeKeys) {
  return columns.map(c => {
    if (c.key) return c;
    const matches = deleted.filter(d => !d.purging && !purgeKeys.includes(d.key) && !columns.some(x => x.key === d.key) && d.label.toLowerCase() === c.label.trim().toLowerCase());
    if (!matches.length) return c;
    if (matches.length > 1) {
      if (!window.confirm(`Several deleted columns are named "${c.label}". Cancel to choose a specific Restore entry, or OK to create a new empty column.`)) throw new Error("Choose a deleted column to restore.");
      return c;
    }
    const d = matches[0];
    if (window.confirm(`Restore "${d.label}" with its original data, type and choices? OK = Restore, Cancel = create a new empty column.`)) return { ...c, key: d.key, type: d.type, options: [...d.options] };
    return c;
  });
}
