import { getRowsForTable, getRow, getHistory, putRows, ensureRowNumbers, getRowByNumber, getBatchSnapshot, teamRowsForDuplicates, commitBatchMutation, changeLease, getLeases } from './db.js';
import {readDemoActor} from '../org/demoSession.js';
import {historicalAccess} from '../org/historicalAccess.js';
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

// Browser adapters must check fresh account grants for historical reads and operations,
// including when an old dialog is still open. Node domain fixtures supply explicit contexts.
async function freshContext(ctx){
  if(typeof window==='undefined')return ctx;
  if(!ctx?.user?.id||readDemoActor()!==ctx.user.id)throw Error('Session changed. Sign in again.');
  const {getOrgService}=await import('../org/orgClient.js');const org=getOrgService(),user=await org.getUser(ctx.user.id),teams=await org.listTeams(ctx.user.id);
  if(!user||!teams.ok||user.role!==ctx.user.role||user.teamId!==ctx.user.teamId||user.branchId!==ctx.user.branchId)throw Error('Account scope changed. Review and retry.');
  if(JSON.stringify(teams.value.map(t=>t.id).sort())!==JSON.stringify((ctx.teams||[]).map(t=>t.id).sort()))throw Error('Team access changed. Refresh and review.');
  if(JSON.stringify(historicalAccess(user))!==JSON.stringify(historicalAccess(ctx.user)))throw Error('Historical permissions changed. Refresh and review.');
  return {...ctx,user,teams:teams.value};
}
const guarded=method=>async(ctx,...args)=>{
 try{const fresh=await freshContext(ctx),result=await inner[method](fresh,...args);await freshContext(ctx);return result;}
 catch(e){return {ok:false,code:'forbidden',message:e.message};}
};
export const browserTableService={...inner,
  historical:guarded('historical'),exportView:guarded('exportView'),history:guarded('history'),batches:guarded('batches'),previewArchive:guarded('previewArchive'),
  async mutate(context,command,options){
    const get=()=>typeof context==='function'?context():context;
    const initial=get();
    if(['archiveBatches','restoreBatches','archiveRows','restoreRows','restoreTrash'].includes(command.type)){try{await freshContext(initial);}catch(e){return {ok:false,code:'forbidden',message:e.message};}}
    if(initial?.validateLive){try{await initial.validateLive();}catch(e){return {ok:false,code:'forbidden',message:e.message};}}
    if(get()!==initial)return {ok:false,code:'conflict',message:'Access or settings changed. Review and retry.'};
    return inner.mutate(context,command,options);
  },
  async lease(ctx,command){
    if(command.action!=='release'&&ctx?.validateLive){try{await ctx.validateLive();}catch(e){return {ok:false,code:'forbidden',message:e.message};}}
    return inner.lease(ctx,command);
  }
};
