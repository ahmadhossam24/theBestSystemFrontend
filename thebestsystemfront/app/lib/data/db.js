// ---------------------------------------------------------------------------
// IndexedDB storage for ROWS and ROW HISTORY.
// (Table definitions stay in localStorage — see setup-table/hooks/useTables.js)
//
// Database "ops-data-v1" (schema version 3)
//   store "rows"     key: id
//        indexes:  byDataset (datasetTableId)  byGeneral (generalTableId)  bySample (sample)
//        NOTE: IndexedDB leaves a record OUT of an index when that field is null/
//        undefined, which is exactly what we want: a row with no general table
//        simply isn't in "byGeneral".
//   store "history"  key: id        index: byRow (rowId)
//   store "rowSequences" key: teamId, highWater; unique rows.byTeamNumber [teamId,rowNumber]
//
// Every function returns a Promise. Nothing here knows about columns or UI.
// ---------------------------------------------------------------------------

import {migrateGeneralEntry} from "./lifecycle.js";
import { legacyBatches, planBatchMutation } from "./uploadBatches.js";
import { isRowInTable } from "./rowModel.js";
import { planRowNumbers } from "./rowIdentity.js";
const DB_NAME = "ops-data-v1";
const DB_VERSION = 3;

export const INDEX_FOR_TABLE_TYPE = { dataset: "byDataset", general: "byGeneral" };

let dbPromise = null;

export function openDb() {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB is not available in this browser."));
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      let blocked = false;

      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("rows")) {
          const rows = db.createObjectStore("rows", { keyPath: "id" });
          rows.createIndex("byDataset", "datasetTableId");
          rows.createIndex("byGeneral", "generalTableId");
          rows.createIndex("bySample", "sample");
        }
        if (!db.objectStoreNames.contains("rowSequences")) db.createObjectStore("rowSequences", { keyPath: "teamId" });
        if (!db.objectStoreNames.contains("uploadBatches")) db.createObjectStore("uploadBatches", {keyPath:"id"});
        const rowStore = req.transaction.objectStore("rows");
        if (!rowStore.indexNames.contains("byTeamNumber")) rowStore.createIndex("byTeamNumber", ["teamId", "rowNumber"], { unique: true });
        if (!db.objectStoreNames.contains("history")) {
          const history = db.createObjectStore("history", { keyPath: "id" });
          history.createIndex("byRow", "rowId");
        }
      };
      req.onsuccess = () => { const db=req.result; if(blocked){db.close();return;} db.onversionchange=()=>{db.close();dbPromise=null;}; resolve(db); };
      req.onerror = () => {
        dbPromise = null;
        reject(req.error);
      };
      req.onblocked = () => {
        blocked = true;
        dbPromise = null;
        reject(new Error("Database upgrade blocked — close other tabs of this app and retry."));
      };
    });
  }
  return dbPromise;
}

const wrap = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const txDone = (tx) =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Transaction aborted"));
  });

// ------------------------------- rows -------------------------------------

// All rows that appear in a table (dataset table -> byDataset, general -> byGeneral).
export async function getRowsForTable(table) {
  const indexName = INDEX_FOR_TABLE_TYPE[table.tableType];
  const db = await openDb();
  const tx = db.transaction("rows", "readonly");
  return (await wrap(tx.objectStore("rows").index(indexName).getAll(table.id))).filter(r=>isRowInTable(r,table));
}

export async function getRow(id) {
  const db = await openDb();
  const tx = db.transaction("rows", "readonly");
  return wrap(tx.objectStore("rows").get(id));
}

// How many rows a table currently holds (used to guard deleting / retyping a table).
export async function countRowsForTable(tableId) {
  const db = await openDb();
  const tx = db.transaction("rows", "readonly");
  const store = tx.objectStore("rows");
  const [a, b] = await Promise.all([wrap(store.index("byDataset").count(tableId)), wrap(store.index("byGeneral").count(tableId))]);
  const all=await wrap(store.getAll());
  return a + b + all.filter(r=>r.trash?.previousTableId===tableId).length;
}

// Insert or replace many rows (and their history events) in ONE transaction
// (all-or-nothing).
export async function putRows(rows, events = [], tables = null, mode = "import", batch = null, expected = null) {
  if (tables) return numberedWrite(rows, events, tables, mode, batch, expected);
  const db = await openDb();
  const tx = db.transaction(["rows", "history"], "readwrite");
  const rowStore = tx.objectStore("rows");
  const historyStore = tx.objectStore("history");
  const done = txDone(tx);
  try {
    for (const r of rows) {
      const old=await wrap(rowStore.get(r.id));
      if(old?.rowNumber!=null||r.rowNumber!=null) throw new Error("Numbered rows require a scoped write.");
      rowStore.put(r);
    }
    events.forEach((e) => historyStore.put(e));
  } catch (error) {
    // IndexedDB can throw synchronously (e.g. invalid key). Abort queued writes too.
    try { tx.abort(); } catch {}
    await done.catch(() => {});
    throw error;
  }
  await done;
}

// Migration, allocation, sequence high-water and history commit share the same
// readwrite transaction. IndexedDB serializes overlapping transactions across tabs.
async function numberedWrite(incoming, events, tables, mode = "migration", batch = null, expected = null) {
  const db=await openDb();
  const tx=db.transaction(['rows','history','rowSequences','uploadBatches'],'readwrite');
  const done=txDone(tx);done.catch(()=>{});
  const rows=tx.objectStore('rows'), history=tx.objectStore('history'), seq=tx.objectStore('rowSequences'), batches=tx.objectStore('uploadBatches');
  try {
    if(batch){
      const previous=await wrap(batches.get(batch.id));
      if(previous){
        if(previous.teamId!==batch.teamId||previous.tableId!==batch.tableId||previous.actorId!==batch.actorId||previous.fileName!==batch.fileName||previous.initialCount!==batch.initialCount||previous.requestFingerprint!==batch.requestFingerprint)throw Error('Import submission ID is already used by another request.');
        const saved=(await wrap(rows.getAll())).filter(r=>r.batchId===batch.id);await done;return {rows:saved,batch:previous,replayed:true};
      }
      batches.add(batch);
    }
    const [existing,counters]=await Promise.all([
      mode==='update'?Promise.all(incoming.map(r=>wrap(rows.get(r.id)))):wrap(rows.getAll()),wrap(seq.getAll())]);
    if(mode==='update'&&existing.some(r=>!r||!Number.isSafeInteger(r.rowNumber)))throw Error('Row no longer exists or has no permanent number. Reload the table.');
    if(mode==='update'&&expected){const prior=new Map(expected.map(r=>[r.id,JSON.stringify(r)]));if(existing.some(r=>prior.get(r.id)!==JSON.stringify(r)))throw Error('Record changed since review. Reload and confirm again.');}
    if(mode==='update')for(let i=0;i<incoming.length;i++){
      const old=existing[i],next=incoming[i];
      if((old.batchId||null)!==(next.batchId||null)||!!old.datasetBatchArchived!==!!next.datasetBatchArchived||JSON.stringify(old.datasetExcluded||null)!==JSON.stringify(next.datasetExcluded||null))throw Error('Dataset archive state changed. Reload the table and retry.');
    }
    if(mode==='import'){const ids=new Set(existing.map(r=>r.id));if(incoming.some(r=>ids.has(r.id)))throw Error('Import row ID already exists. Retry the import.');}
    const plan=planRowNumbers(existing,incoming,tables,Object.fromEntries(counters.map(s=>[s.teamId,s.highWater])));
    if(mode==='migration'){
      const scoped=new Set(tables.map(t=>t.id)), migrated=new Map(plan.migrated.map(r=>[r.id,r]));
      for(const old of existing){const row=migrated.get(old.id)||old;if(!scoped.has(row.generalTableId)||Object.hasOwn(row,'generalEnteredAt'))continue;
        const next=migrateGeneralEntry(row,await wrap(history.index('byRow').getAll(row.id)));if(next!==row)migrated.set(row.id,next);}
      plan.migrated=[...migrated.values()];
    }
    for(const row of [...plan.migrated,...plan.committed])rows.put(row);
    for(const [teamId,highWater] of Object.entries(plan.counters))seq.put({teamId,highWater});
    for(const event of events)history.put(event);
    await done;
    return batch?{rows:plan.committed,batch,replayed:false}:plan.committed;
  }catch(e){try{tx.abort();}catch{}await done.catch(()=>{});throw e;}
}
export const ensureRowNumbers=tables=>numberedWrite([],[],tables);
export async function getRowByNumber(teamId,rowNumber){
  const db=await openDb();return wrap(db.transaction('rows','readonly').objectStore('rows').index('byTeamNumber').get([teamId,rowNumber]));
}

// One edit = the changed row + its history event, saved together or not at all.
export async function saveRowWithEvent(row, event, tables = null) {
  return putRows([row], [event], tables, "update");
}

// How many temporary sample rows exist (all tables).
export async function countSampleRows() {
  const db = await openDb();
  const tx = db.transaction("rows", "readonly");
  return wrap(tx.objectStore("rows").index("bySample").count(1));
}

// Removes every row flagged sample:1 AND those rows' history (temporary testing
// helper). Returns how many rows were removed.
export async function deleteSampleRows() {
  const db = await openDb();
  const tx = db.transaction(["rows", "history"], "readwrite");
  const rowStore = tx.objectStore("rows");
  const byRow = tx.objectStore("history").index("byRow");
  const historyStore = tx.objectStore("history");

  const keys = await wrap(rowStore.index("bySample").getAllKeys(1));
  const eventKeyLists = await Promise.all(keys.map((k) => wrap(byRow.getAllKeys(k))));
  keys.forEach((k) => rowStore.delete(k));
  eventKeyLists.forEach((list) => list.forEach((ek) => historyStore.delete(ek)));
  await txDone(tx);
  return keys.length;
}

// ------------------------------ history -----------------------------------

// Oldest first (same order as the example you described).
export async function getHistory(rowId) {
  const db = await openDb();
  const tx = db.transaction("history", "readonly");
  const events = await wrap(tx.objectStore("history").index("byRow").getAll(rowId));
  return events.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1));
}

// When an agent's username changes, rows assigned to the old name follow it (one transaction).
// Usernames are unique, so matching on the old name can only ever hit that person's rows.
// Returns how many rows were updated.
export async function renameAssignee(oldName, newName) {
  if (!oldName || !newName || oldName === newName) return 0;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("rows", "readwrite");
    const store = tx.objectStore("rows");
    let n = 0;
    const req = store.openCursor();
    req.onsuccess = () => {
      const cur = req.result;
      if (!cur) return;
      const row = cur.value;
      if (row.values && row.values.agent === oldName) {
        cur.update({ ...row, values: { ...row.values, agent: newName }, updatedAt: new Date().toISOString() });
        n += 1;
      }
      cur.continue();
    };
    tx.oncomplete = () => resolve(n);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

// Column storage follows ownership, not the table a row currently appears in.
// For custom columns this includes extras left behind after a general transfer.
// For shared columns the supplied table IDs must be the complete scoped team.
const owns = (o, key) => Object.prototype.hasOwnProperty.call(o || {}, key);
export function columnValuesBag(row, spec, tableIds) {
  if (!tableIds.includes(row.datasetTableId) && !tableIds.includes(row.generalTableId) && !tableIds.includes(row.trash?.previousTableId)) return null;
  return spec.ownerTableId ? (tableIds.includes(spec.ownerTableId) ? row.extras?.[spec.ownerTableId] : null) : row.values;
}
export async function countColumnValues(tableIds, specs) {
  const db = await openDb();
  const rows = await wrap(db.transaction('rows', 'readonly').objectStore('rows').getAll());
  return Object.fromEntries(specs.map(s => [s.key, rows.filter(r => {
    const bag = columnValuesBag(r, s, tableIds);
    return owns(bag, s.key) && bag[s.key] !== '' && bag[s.key] != null;
  }).length]));
}

// One atomic transaction removes stored values AND redacts historical old/new values.
// Event metadata remains for accountability. Re-running is safe after interruption.
export async function purgeColumnValues(tableIds, specs) {
  if (!specs.length) return;
  const db = await openDb();
  const tx = db.transaction(['rows', 'history'], 'readwrite');
  const done = txDone(tx);
  const rows = tx.objectStore('rows');
  const history = tx.objectStore('history');
  const [records, events] = await Promise.all([wrap(rows.getAll()), wrap(history.getAll())]);
  const ids = new Set(records.filter(r => tableIds.includes(r.datasetTableId) || tableIds.includes(r.generalTableId) || tableIds.includes(r.trash?.previousTableId)).map(r => r.id));
  for (const row of records) {
    let changed = false;
    for (const s of specs) {
      const bag = columnValuesBag(row, s, tableIds);
      if (owns(bag, s.key)) { delete bag[s.key]; changed = true; }
    }
    if (changed) rows.put(row);
  }
  for (const e of events) {
    if (!ids.has(e.rowId) || !['edit', 'bulk-edit'].includes(e.type)) continue;
    if (specs.some(s => s.key === e.columnKey && (s.ownerTableId || null) === (e.ownerTableId || null))) {
      delete e.from; delete e.to; e.redacted = true; history.put(e);
    }
  }
  await done;
}

// Legacy provenance is assigned once, atomically, without changing row numbers or values.
// Exact operation IDs are trustworthy; timestamp-only groupings require explicit review.
export async function getBatchSnapshot(table) {
  const db=await openDb(),tx=db.transaction(['rows','history','uploadBatches'],'readwrite');
  const done=txDone(tx);done.catch(()=>{});
  const rows=tx.objectStore('rows'),batches=tx.objectStore('uploadBatches');
  try{
    const [records,allBatches]=await Promise.all([table.tableType==='dataset'?wrap(rows.index('byDataset').getAll(table.id)):wrap(rows.getAll()),wrap(batches.getAll())]);
    const catalog=allBatches.filter(b=>b.tableId===table.id&&b.teamId===table.teamId);
    const originIds=new Set(catalog.map(b=>b.id));
    const scoped=records.filter(r=>(!r.teamId||r.teamId===table.teamId)&&(table.tableType==='dataset'||originIds.has(r.batchId)));
    if(table.tableType==='dataset'){
      const legacy=scoped.filter(r=>!r.batchId);
      if(legacy.length){const history=tx.objectStore('history').index('byRow');const events=(await Promise.all(legacy.map(r=>wrap(history.getAll(r.id))))).flat();
        const groups=legacyBatches(legacy,events,table), migrated=new Map();
        for(const g of groups){if(catalog.some(b=>b.id===g.batch.id))throw Error('Legacy batch provenance conflict.');batches.add(g.batch);catalog.push(g.batch);for(const r of g.rows){rows.put(r);migrated.set(r.id,r);}}
        for(let i=0;i<scoped.length;i++)if(migrated.has(scoped[i].id))scoped[i]=migrated.get(scoped[i].id);
      }
    }
    await done;return {rows:scoped,batches:catalog};
  }catch(e){try{tx.abort();}catch{}await done.catch(()=>{});throw e;}
}
export async function teamRowsForDuplicates(teamId,tables){
  const db=await openDb(), all=await wrap(db.transaction('rows','readonly').objectStore('rows').getAll()),ids=new Set(tables.filter(t=>t.teamId===teamId).map(t=>t.id));
  return all.filter(r=>(!r.teamId||r.teamId===teamId)&&(ids.has(r.datasetTableId)||ids.has(r.generalTableId)||!!r.trash&&r.teamId===teamId));
}
export async function commitBatchMutation(table,command,actor,at,operationId,expectedToken){
  const db=await openDb(),tx=db.transaction(['rows','history','uploadBatches'],'readwrite');
  const done=txDone(tx);done.catch(()=>{});
  const rows=tx.objectStore('rows'),batches=tx.objectStore('uploadBatches'),history=tx.objectStore('history');
  try{
    const [allRows,allBatches]=await Promise.all([wrap(rows.index('byDataset').getAll(table.id)),wrap(batches.getAll())]);
    const snapshot={rows:allRows.filter(r=>r.teamId===table.teamId),batches:allBatches.filter(b=>b.tableId===table.id&&b.teamId===table.teamId)};
    const plan=planBatchMutation(snapshot,command,table,actor,at,operationId);
    if(plan.token!==expectedToken)throw Error('Dataset changed since preview. Review again.');
    if(plan.inferred&&!command.reviewInferred)throw Error('Review inferred legacy groups before continuing.');
    for(const r of plan.nextRows)rows.put(r);
    for(const b of plan.nextBatches)batches.put(b);
    for(const e of plan.events)history.add(e);
    await done;return plan;
  }catch(e){try{tx.abort();}catch{}await done.catch(()=>{});throw e;}
}
