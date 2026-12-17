import { getRowsForTable, getRow, getHistory, putRows, ensureRowNumbers, getRowByNumber, getBatchSnapshot, teamRowsForDuplicates, commitBatchMutation, changeLease, getLeases } from './db.js';
import { createTableService } from './tableService.js';
// Successful migration is cached for this table catalog in this page instance.
// A changed catalog or failed migration triggers a fresh scan. Imports still
// allocate and check high-water within their own IndexedDB transaction.
const prepared=new Map();
const prepare=tables=>{
  const key=JSON.stringify(tables.map(t=>[t.id,t.teamId]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0));
  if(!prepared.has(key))prepared.set(key,ensureRowNumbers(tables).catch(e=>{prepared.delete(key);throw e;}));
  return prepared.get(key);
};
let simulatedOffline=false;
export const setSimulatedOffline=value=>{simulatedOffline=!!value;};
export const isSimulatedOffline=()=>simulatedOffline;
const connected=()=>!simulatedOffline&&(typeof navigator==='undefined'||navigator.onLine!==false);
// Browser-only adapter. Notifications are same-instance, not cross-tab or server events.
export const browserTableService = createTableService({queryRows:getRowsForTable,getRow,getHistory,commit:putRows,prepare,getRowByNumber,batchSnapshot:getBatchSnapshot,teamRows:teamRowsForDuplicates,commitArchive:commitBatchMutation,lease:changeLease,leases:getLeases,connected});
