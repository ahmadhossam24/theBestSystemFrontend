// Stage 14 domain boundary. No React, browser globals or transport dependency.
import { canReachTeam, tableCaps } from './dataRules.js';
import { isRole } from '../org/roles.js';
import { modeFor, tableVisibleTo, visibleColumns, lifecycleEventVisibleTo } from './agentPerms.js';
import { resolveColumns, getCellValue, applyCellEdit, isRowInTable, newRowId } from './rowModel.js';
import { makeEditEvent } from './history.js';
import { planBulkEdit } from './bulk.js';
import { planTransfer } from './transfer.js';
import { buildImportedRows } from './xlsxImport.js';
import { validRowNumber } from './rowIdentity.js';
import { batchStats, duplicatePhones, planBatchMutation } from './uploadBatches.js';
import { matchingRows } from './tableView.js';
import { exportColumns, tableToAoa } from './xlsxExport.js';

export const success = value => ({ok:true,value});
export const failure = (code,message) => ({ok:false,code,message});
export function unwrap(result) { if (!result.ok) throw new Error(result.message); return result.value; }
export function openTable(ctx, tableId) {
  const {user, teams=[], tables=[], perms} = ctx;
  const table = tables.find(t => t.id === tableId);
  if (!user || !isRole(user.role) || !table || !canReachTeam(teams,table.teamId) ||
      (['agent','superAgent','teamAdmin'].includes(user.role) && user.teamId !== table.teamId)) return null;
  const scoped = tables.filter(t => t.teamId === table.teamId);
  if (!tableVisibleTo(perms,user,table,resolveColumns(table,scoped,null))) return null;
  return {table,tables:scoped,user,perms,caps:tableCaps(user.role)};
}
export function editableColumn(scope, col) {
  return !!scope && !!col && !col.readOnly && scope.caps.editCells && modeFor(scope.perms,scope.user,scope.table.id,col)==='edit';
}
export function displayColumns(scope, datasetFilter) {
  return visibleColumns(scope.perms,scope.user,scope.table.id,resolveColumns(scope.table,scope.tables,datasetFilter));
}
// A clipboard projection seam, not a clipboard UI. Never accepts caller-provided columns as authority.
export function projectCells(scope, rows, datasetFilter, cellIds) {
  const cols=displayColumns(scope,datasetFilter).filter(c=>!cellIds || cellIds.includes(c.cellId));
  return rows.filter(r=>isRowInTable(r,scope.table)).map(r=>cols.map(c=>String(getCellValue(r,c,scope.tables)??'')));
}
const unavailable = () => failure('forbidden','This table is not available to you.');
// Keep the existing time-prefixed internal ID scheme. Display ordering is now
// independent of these IDs and uses permanent team-local row numbers.
const defaultId = (kind) => newRowId().replace(/^r_/, `${kind}_`);
// repo: queryRows(table), getRow(id), getHistory(id), commit(rows,events,tables,mode)
// optional prepare(tables), getRowByNumber(teamId,number) for browser identity migration
// guard receives a complete plan and context before committing. Stage 20 replaces this
// seam with transactional enforcement; the current check is NOT an atomic lock.
export function createTableService(repo,{now=()=>new Date(),newId=defaultId,guard=()=>success(null)}={}) {
  const listeners=new Set();
  const notify=event=>{ for(const listener of listeners) {try {listener(event);} catch { /* committed write is still successful */ }} };
  const safely=async fn=>{try{return await fn();}catch(e){return failure('storage',e?.message||'Storage operation failed.');}};
  const prepare=scope=>repo.prepare?.(scope.tables);
  const scopedRows=async scope=>(await repo.queryRows(scope.table)).filter(r=>isRowInTable(r,scope.table)&&(!r.teamId||r.teamId===scope.table.teamId));
  const columnFor=(s,c)=>displayColumns(s,c.datasetFilter).find(x=>x.cellId===c.cellId);
  // Serialize commands within this service instance so two rapid local edits read
  // the previous committed result. No cross-tab locking; Stage 20 is still required.
  let tail=Promise.resolve();
  const enqueue=fn=>{const result=tail.then(fn);tail=result.then(()=>undefined,()=>undefined);return result;};
  return {
    subscribe(listener) {listeners.add(listener);return ()=>listeners.delete(listener);},
    duplicatePreview(ctx,tableId,records){return safely(async()=>{
      const s=openTable(ctx,tableId);if(!s||!s.caps.import)return unavailable();
      if(!Array.isArray(records))return failure('invalid','Invalid import records.');
      await prepare(s);const prior=repo.teamRows?await repo.teamRows(s.table.teamId,s.tables):[];
      return success(duplicatePhones(records,prior));
    });},
    batches(ctx,tableId){return safely(async()=>{
      const s=openTable(ctx,tableId);if(!s||!s.caps.import||!repo.batchSnapshot)return unavailable();
      await prepare(s);const snapshot=await repo.batchSnapshot(s.table);
      const members=new Map();for(const row of snapshot.rows){const group=members.get(row.batchId)||[];group.push(row);members.set(row.batchId,group);}
      return success({batches:snapshot.batches.map(({requestFingerprint,...b})=>batchStats(b,members.get(b.id)||[],s.tables)),rows:snapshot.rows.map(r=>({id:r.id,rowNumber:r.rowNumber,batchId:r.batchId,excluded:!!r.datasetExcluded,batchArchived:!!r.datasetBatchArchived,destination:s.tables.find(t=>t.id===r.generalTableId)?.name||'None'}))});
    });},
    previewArchive(ctx,c){return safely(async()=>{
      const s=openTable(ctx,c.tableId);if(!s||!s.caps.import||s.table.tableType!=='dataset'||!repo.batchSnapshot)return unavailable();
      await prepare(s);const plan=planBatchMutation(await repo.batchSnapshot(s.table),c,s.table,s.user,now().toISOString(),'preview');
      const verdict=await guard({type:c.type,scope:s,command:c,plan:{...plan,nextRows:plan.affectedRows}});
      if(!verdict?.ok)return verdict||failure('blocked','Operation blocked.');
      return success({token:plan.token,inferred:plan.inferred,affected:plan.affectedRows.length,changed:plan.changed,hiddenAfter:plan.hiddenAfter,transferred:plan.transferred,withFeedback:plan.withFeedback,destinations:batchStats({id:null},plan.affectedRows.map(r=>({...r,batchId:null})),s.tables).destinations});
    });},
    query(ctx,tableId) {return safely(async()=>{const s=openTable(ctx,tableId);if(!s)return unavailable();await prepare(s);return success(await scopedRows(s));});},
    findRow(ctx,tableId,number,teamId) {return safely(async()=>{
      const s=openTable(ctx,tableId);if(!s||teamId&&teamId!==s.table.teamId)return unavailable();
      if(!validRowNumber(number))return failure('invalid','Enter a positive whole row number.');
      await prepare(s);
      const allowed=[s.table,...s.tables.filter(t=>t.id!==tableId).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)].filter(t=>openTable(ctx,t.id));
      const indexed=repo.getRowByNumber?await repo.getRowByNumber(s.table.teamId,number):null;
      for(const t of allowed){const candidates=repo.getRowByNumber?(indexed?[indexed]:[]):await repo.queryRows(t);
        const row=candidates.find(r=>r.rowNumber===number&&r.teamId===s.table.teamId&&isRowInTable(r,t));
        if(row)return success({rowId:row.id,rowNumber:number,tableId:t.id,teamId:t.teamId});}
      return failure('not_found','Row not available in this team.');
    });},
    history(ctx,tableId,rowId) {return safely(async()=>{
      const s=openTable(ctx,tableId); if(!s)return unavailable();
      await prepare(s);
      const row=await repo.getRow(rowId);
      const archivedAdmin=!!row&&s.caps.import&&s.table.tableType==='dataset'&&row.datasetTableId===s.table.id;
      if(!row || (!archivedAdmin&&s.table.tableType==='dataset' && row.datasetTableId===s.table.id && !isRowInTable(row,s.table)) || (row.teamId&&row.teamId!==s.table.teamId) || (!archivedAdmin&&!s.tables.some(t=>isRowInTable(row,t)&&openTable(ctx,t.id))))return failure('not_found','This row no longer exists.');
      const visible=displayColumns(s,null);
      const header=visible.filter(c=>['landline','name'].includes(c.key)&&!c.ownerTableId).map(c=>getCellValue(row,c,s.tables)).filter(Boolean).join(' · ');
      const events=(await repo.getHistory(rowId)).filter(e=>lifecycleEventVisibleTo(s.perms,s.user,s.table,s.tables,ctx.globalsByTeam?.[s.table.teamId],e));
      return success({rowId:row.id,rowNumber:row.rowNumber,header,events});
    });},
    exportView(ctx,command) {return safely(async()=>{
      const s=openTable(ctx,command.tableId);if(!s||!s.caps.export)return unavailable();
      await prepare(s);
      const {datasetFilter,search,filters={},includeDeleted}=command;
      const current=await scopedRows(s),byId=new Map(current.map(r=>[r.id,r]));
      let rows=Array.isArray(command.rows)?command.rows.map(r=>byId.get(r.id)).filter(Boolean):current;
      const columns=displayColumns(s,datasetFilter);
      rows=matchingRows(rows,columns,s.tables,{datasetFilter,search,filters});
      const cols=exportColumns(columns,s.table,s.tables,ctx.globalsByTeam||{},includeDeleted,datasetFilter);
      return success(tableToAoa(cols,rows,(r,c)=>getCellValue(r,c,s.tables)));
    });},
    mutate(context,c,{onPrepared}={}) {return enqueue(()=>safely(async()=>{
      const ctx=typeof context==='function'?context():context;
      if(!ctx)return unavailable();
      const s=openTable(ctx,c.tableId);if(!s)return unavailable();
      const {table,tables,user,caps}=s;
      await prepare(s);
      const action=c.type, by=user.displayName||'', date=now(),at=date.toISOString();
      if(['archiveBatches','restoreBatches','archiveRows','restoreRows'].includes(action)){
        if(!caps.import||table.tableType!=='dataset'||!repo.batchSnapshot||!repo.commitArchive)return unavailable();
        const operationId=newId('op'),plan=planBatchMutation(await repo.batchSnapshot(table),c,table,user,at,operationId);
        if(!c.previewToken||c.previewToken!==plan.token)return failure('conflict','Dataset changed since preview. Review again.');
        if(plan.inferred&&!c.reviewInferred)return failure('invalid','Review inferred legacy groups before continuing.');
        const verdict=await guard({type:action,scope:s,command:c,plan:{...plan,nextRows:plan.affectedRows},operationId,at});
        if(!verdict?.ok)return verdict||failure('blocked','Operation blocked.');
        const committed=await repo.commitArchive(table,c,user,at,operationId,plan.token);
        notify({type:action,tableId:table.id,teamId:table.teamId,rowIds:committed.nextRows.map(r=>r.id),operationId});
        return success({...committed,operationId});
      }
      if(!['edit','bulkEdit','transfer','import'].includes(action))return failure('invalid','Unknown operation.');
      if(!caps[action==='edit'?'editCells':action])return unavailable();
      let plan;
      if(action==='import') {
        if(!Array.isArray(c.records))return failure('invalid','Invalid import records.');
        // Re-project import preview against current schema; system fields are generated below.
        const cols=displayColumns(s,null).filter(x=>!x.readOnly);
        const records=c.records.map(rec=>{
          const values={},extras={};
          for(const col of cols){const source=col.ownerTableId?rec.extras?.[col.ownerTableId]:rec.values;
            if(source && Object.hasOwn(source,col.key)){const bag=col.ownerTableId?(extras[col.ownerTableId]||={}):values;bag[col.key]=source[col.key];}}
          return {values,extras};
        });
        const fresh=buildImportedRows(table,records,c.fileName,by,{date,newRowId:()=>newId('r')});
        if(!records.length)return success({...fresh,nextRows:[],operationId:null});
        const batchId=c.submissionId||newId('batch');
        if(typeof batchId!=='string'||!batchId||batchId.startsWith('legacy:'))return failure('invalid','Invalid upload submission ID.');
        const bytes=new TextEncoder().encode(JSON.stringify(records));
        const requestFingerprint=Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
        const batch={id:batchId,teamId:table.teamId,tableId:table.id,datasetTableId:table.tableType==='dataset'?table.id:null,fileName:c.fileName||'',uploadedAt:at,uploader:by,actorId:user.id,initialCount:records.length,state:'active',provenance:'import',audit:[],requestFingerprint};
        fresh.rows=fresh.rows.map(r=>({...r,batchId}));fresh.events=fresh.events.map(e=>({...e,batchId}));
        plan={...fresh,nextRows:fresh.rows,batch};
      } else {
        const one=action==='edit'?await repo.getRow(c.rowId):null;
        const rows=action==='edit'?(one&&isRowInTable(one,table)&&(!one.teamId||one.teamId===table.teamId)?[one]:[]):await scopedRows(s);
        const ids=action==='edit'?[c.rowId]:[...new Set(c.ids||[])];
        const availableIds=new Set(rows.map(r=>r.id));
        if(ids.some(id=>!availableIds.has(id)))return failure('not_found','One or more rows are no longer in this table.');
        if(action==='transfer'){
          const target=tables.find(t=>t.id===c.targetId&&t.tableType==='general'&&t.id!==table.id);
          if(!target)return failure('invalid','Invalid transfer destination.');
          plan=planTransfer({rows,ids,target,table,by,tables,at});
        } else {
          const col=columnFor(s,c);
          if(!editableColumn(s,col))return unavailable();
          if(action==='bulkEdit'){
            if(col.type!=='choices')return failure('invalid','Only choices columns support bulk edit.');
            plan=planBulkEdit({rows,ids,column:col,value:c.value,by,table,tables,at});
          } else {
            const row=rows.find(r=>r.id===c.rowId);
            if(col.fromDataset&&row.datasetTableId!==col.ownerTableId)return failure('invalid','Column does not belong to this dataset.');
            const old=getCellValue(row,col,tables);
            plan=String(old)===String(c.value)?{nextRows:[],events:[]}:{nextRows:[applyCellEdit(row,col,c.value,at)],events:[makeEditEvent({rowId:row.id,by,table,column:col,from:old,to:c.value})]};
          }
        }
      }
      const operationId=newId('op');
      plan={...plan,nextRows:plan.nextRows.map(r=>({...r,updatedAt:at})),events:plan.events.map(e=>({...e,id:newId('h'),at,operationId,actorId:user.id}))};
      const verdict=await guard({type:action,scope:s,command:c,plan,operationId,at});
      if(!verdict?.ok)return verdict||failure('blocked','Operation blocked.');
      if(plan.nextRows.length){
        onPrepared?.(plan);
        const committed=await repo.commit(plan.nextRows,plan.events,tables,action==='import'?'import':'update',plan.batch);
        if(Array.isArray(committed)){plan.nextRows=committed;if(action==='import')plan.rows=committed;}
        else if(action==='import'&&committed?.rows){plan.nextRows=plan.rows=committed.rows;plan.batch=committed.batch;plan.replayed=committed.replayed;plan.stamp=committed.rows[0]?.values?.uploadDate||plan.stamp;if(committed.replayed)return success({...plan,events:[],operationId:null});}
        notify({type:action,tableId:table.id,teamId:table.teamId,rowIds:plan.nextRows.map(r=>r.id),operationId});
      }
      return success({...plan,operationId});
    }));}
  };
}
