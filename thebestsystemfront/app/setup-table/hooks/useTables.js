"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  STORAGE_KEY,
  GLOBAL_STORAGE_KEY,
  EMPTY_GLOBALS,
  normalizeGlobals,
  normalizeTable,
  buildTable,
  buildGlobals,
  validateDraft, validateGlobalDraft,
} from "../lib/tableSchema";

import { commitColumnLifecycle } from "../lib/columnLifecycle";
import { purgeColumnValues, assertSchemaIdle, publishSchemaWhenIdle } from "../../lib/data/db";

const CHANGED_EVENT = "setup-tables-changed"; // same-tab "tables were saved" signal

function readJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

// Reads both keys and rebuilds every table against ITS TEAM's current default columns.
export function readAll() {
  const raw = readJson(GLOBAL_STORAGE_KEY);
  const globalsByTeam = {};
  Object.entries(raw?.byTeam || {}).forEach(([teamId, g]) => {
    globalsByTeam[teamId] = normalizeGlobals(g);
  });
  const rawTables = readJson(STORAGE_KEY);
  const tables = (Array.isArray(rawTables) ? rawTables : [])
    .filter((t) => t && t.teamId) // a table without a team can't be reached by anyone
    .map((t) => normalizeTable(t, globalsByTeam[t.teamId] || EMPTY_GLOBALS));
  return { globalsByTeam, tables };
}

/**
 * Your two "database tables" (localStorage is the source of truth):
 *   - tables   (STORAGE_KEY)         one record per table, each with its `teamId`
 *   - globals  (GLOBAL_STORAGE_KEY)  default columns, kept per team
 *
 * useTables(teamId):
 *   a team id -> only that team's tables + that team's default columns (Setup page, sidebar)
 *   null      -> nothing (no team chosen yet)
 *   undefined -> every table of every team (lookups by id; callers must check access themselves)
 */
export function useTables(teamId) {
  const [state, setState] = useState({ tables: [], globalsByTeam: {} });
  const [loaded, setLoaded] = useState(false);
  const ref = useRef(state);

  // Read after mount (not during render) so server and client HTML match.
  useEffect(() => {
    const initial = readAll();
    ref.current = initial;
    setState(initial);
    setLoaded(true);
  }, []);

  // Keep other open tabs ("storage") and other components in THIS tab (e.g. the sidebar) in sync.
  useEffect(() => {
    const reread = () => {
      const next = readAll();
      if(JSON.stringify(ref.current)===JSON.stringify(next))return;
      ref.current = next;
      setState(next);
    };
    const onStorage = (e) => {
      if (e.key === STORAGE_KEY || e.key === GLOBAL_STORAGE_KEY) reread();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(CHANGED_EVENT, reread);
    window.addEventListener("focus",reread);const timer=setInterval(reread,5000);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(CHANGED_EVENT, reread);
      window.removeEventListener("focus",reread);clearInterval(timer);
    };
  }, []);

  // Each schema mutation writes just ONE authoritative key. Global changes are
  // derived on read, so no second localStorage write can partially fail.
  const commit = useCallback((key, value) => {
    writeJson(key, value);
    const next = readAll();
    ref.current = next;
    setState(next);
    window.dispatchEvent(new Event(CHANGED_EVENT));
  }, []);

  const globalsOf = (cur, id) => cur.globalsByTeam[id] || EMPTY_GLOBALS;

  const saveTable = useCallback(async (draft, editingId) => {
    if (!teamId) throw new Error("Choose a team first.");
    const cur = readAll();
    const mine = cur.tables.filter(t => t.teamId === teamId);
    const existing = editingId ? mine.find(t => t.id === editingId) : null;
    if (editingId && !existing) throw new Error("Table is outside your current scope or no longer exists.");
    if (existing && draft.schemaSnapshot !== undefined && draft.schemaSnapshot !== JSON.stringify(existing)) throw new Error("Table changed. Close and reopen the form.");
    const globals = globalsOf(cur, teamId);
    if (!validateDraft(draft, mine, editingId, globals).valid) throw new Error("Invalid table or column names. Reopen the form.");
    if(existing) await assertSchemaIdle(mine.map(t=>t.id));
    const updated = buildTable(draft, existing, globals, teamId);
    const pending = updated.deletedColumns.filter(c => c.purging);
    const next = existing ? cur.tables.map(t => t.id === editingId ? updated : t) : [...cur.tables, updated];
    await commitColumnLifecycle({ pending,
      persistIntent: () => publishSchemaWhenIdle(mine.map(t=>t.id),()=>{if(JSON.stringify(readAll())!==JSON.stringify(cur))throw Error("Schema changed. Close and reopen the form.");commit(STORAGE_KEY, next);}),
      purge: cols => purgeColumnValues(mine.map(t => t.id), cols.map(c => ({ key: c.key, ownerTableId: updated.id }))),
      finalize: cols => {
        const fresh = readAll();
        commit(STORAGE_KEY, fresh.tables.map(t => t.id === updated.id ? { ...t, deletedColumns: t.deletedColumns.filter(c => !cols.some(p => p.key === c.key)) } : t));
      },
    });
  }, [commit, teamId]);

  const deleteTable = useCallback(id => {
    const cur = readAll();
    if (!teamId || !cur.tables.some(t => t.id === id && t.teamId === teamId)) throw new Error("Table outside current scope.");
    commit(STORAGE_KEY, cur.tables.filter(t => t.id !== id));
  }, [commit, teamId]);

  const saveGlobalColumns = useCallback(async (draftCols, purgeKeys = [], schemaSnapshot) => {
    if (!teamId) throw new Error("Choose a team first.");
    const cur = readAll();
    const mine = cur.tables.filter(t => t.teamId === teamId);
    const existing = globalsOf(cur, teamId);
    if (schemaSnapshot !== undefined && schemaSnapshot !== JSON.stringify(existing)) throw new Error("Shared columns changed. Close and reopen the form.");
    if (!validateGlobalDraft(draftCols, mine).valid) throw new Error("Invalid shared columns. Reopen the form.");
    await assertSchemaIdle(mine.map(t=>t.id));
    const next = buildGlobals(draftCols, existing, mine, purgeKeys);
    const pending = next.deletedColumns.filter(c => c.purging);
    await commitColumnLifecycle({ pending,
      persistIntent: () => publishSchemaWhenIdle(mine.map(t=>t.id),()=>{if(JSON.stringify(readAll())!==JSON.stringify(cur))throw Error("Schema changed. Close and reopen the form.");commit(GLOBAL_STORAGE_KEY, { byTeam: { ...cur.globalsByTeam, [teamId]: next } });}),
      purge: cols => purgeColumnValues(mine.map(t => t.id), cols.map(c => ({ key: c.key }))),
      finalize: cols => {
        const fresh = readAll();
        const g = globalsOf(fresh, teamId);
        commit(GLOBAL_STORAGE_KEY, { byTeam: { ...fresh.globalsByTeam, [teamId]: { ...g, deletedColumns: g.deletedColumns.filter(c => !cols.some(p => p.key === c.key)) } } });
      },
    });
  }, [commit, teamId]);

  const tables = useMemo(
    () => (teamId === undefined ? state.tables : teamId === null ? [] : state.tables.filter((t) => t.teamId === teamId)),
    [state.tables, teamId]
  );
  const globals = teamId ? state.globalsByTeam[teamId] || EMPTY_GLOBALS : EMPTY_GLOBALS;

  return { tables, globals, globalsByTeam: state.globalsByTeam, loaded, saveTable, deleteTable, saveGlobalColumns };
}
