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
export const setSimulatedOffline=value=>{simulatedOffline=!!value;if(typeof window!=='undefined')window.dispatchEvent(new Event("ops-connection-changed"));};
export const isSimulatedOffline=()=>simulatedOffline;
const connected=()=>!simulatedOffline&&(typeof navigator==='undefined'||navigator.onLine!==false);
// Browser-only adapter. Storage emits committed local-demo invalidations; not server events.
const inner = createTableService({queryRows:getRowsForTable,getRow,getHistory,commit:putRows,prepare,getRowByNumber,batchSnapshot:getBatchSnapshot,teamRows:teamRowsForDuplicates,commitArchive:commitBatchMutation,lease:changeLease,leases:getLeases,connected});

export const browserTableService={...inner,
  async mutate(context,command,options){
    const get=()=>typeof context==='function'?context():context;
    const initial=get();if(initial?.validateLive){try{await initial.validateLive();}catch(e){return {ok:false,code:'forbidden',message:e.message};}}
    if(get()!==initial)return {ok:false,code:'conflict',message:'Access or settings changed. Review and retry.'};
    return inner.mutate(context,command,options);
  },
  async lease(ctx,command){
    if(command.action!=='release'&&ctx?.validateLive){try{await ctx.validateLive();}catch(e){return {ok:false,code:'forbidden',message:e.message};}}
    return inner.lease(ctx,command);
  }
};
