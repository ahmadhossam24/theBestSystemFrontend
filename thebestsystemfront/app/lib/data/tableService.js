import {versionOf,cellStamp,ownsLease} from './collaboration.js';
// Stage 14 domain boundary. No React, browser globals or transport dependency.
import { canReachTeam, tableCaps } from './dataRules.js';
import {historicalAccess} from '../org/historicalAccess.js';
import { isRole } from '../org/roles.js';
import { modeFor, tableVisibleTo, visibleColumns, lifecycleEventVisibleTo } from './agentPerms.js';
import { resolveColumns, getCellValue, applyCellEdit, isRowInTable, newRowId } from './rowModel.js';
import {TRASH_ID,DESTINATION_CELL,activeMembership,activeWindow,activeTrash,activeBatchRow,membershipDay,cairoDay,inWindow,historicalMatch,destinationLabel,transferToken} from './lifecycle.js';
import { makeEditEvent,makeTransferEvent } from './history.js';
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
  return {table,tables:scoped,user,perms,caps:{...tableCaps(user.role),historical:historicalAccess(user)}};
}
export function editableColumn(scope, col) {
  return !!scope && !!col && !col.readOnly && scope.caps.editCells && modeFor(scope.perms,scope.user,scope.table.id,col)==='edit';
}
export function displayColumns(scope, datasetFilter) {
  return visibleColumns(scope.perms,scope.user,scope.table.id,resolveColumns(scope.table,scope.tables,datasetFilter)).map(c=>{
    if(c.cellId!==DESTINATION_CELL)return c;
    const allowedDestinationIds=scope.tables.filter(t=>t.tableType==='general'&&tableVisibleTo(scope.perms,scope.user,t,resolveColumns(t,scope.tables,null))).map(t=>t.id);
    return {...c,allowedDestinationIds,options:[...new Set(['None','Trash','Restricted destination','Unavailable destination',...allowedDestinationIds.map(id=>destinationLabel({generalTableId:id},scope.tables,allowedDestinationIds))])]};
  });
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
  const scopedRows=async scope=>{const window=activeWindow(now());return (await repo.queryRows(scope.table)).filter(r=>activeMembership(r,scope.table,window)&&(!r.teamId||r.teamId===scope.table.teamId));};
  const archiveAllowed=(s,plan,snapshot,window,command)=>{
    if(s.caps.historical.view)return true;
    const batches=new Map(snapshot.batches.map(b=>[b.id,b]));
    if(command.type.endsWith('Batches')&&command.ids.some(id=>!inWindow(cairoDay(batches.get(id)?.uploadedAt),window)))return false;
    return plan.affectedRows.every(r=>activeBatchRow(r,batches.get(r.batchId),window));
  };
  const canTarget=(ctx,s,id)=>s.tables.find(t=>t.id===id&&t.tableType==='general'&&t.id!==s.table.id&&openTable(ctx,t.id));
  const transferRows=async(s,c)=>{const byId=new Map((await scopedRows(s)).map(r=>[r.id,r])),ids=[...new Set(c.ids||[])];return ids.length&&ids.every(id=>byId.has(id))?ids.map(id=>byId.get(id)):null;};
  const transferInfo=(ctx,s,c,rows)=>{
    if(c.targetId===TRASH_ID){if(s.table.tableType!=='general'||rows.some(r=>!r.generalTableId||r.trash))return null;}
    else if(!canTarget(ctx,s,c.targetId))return null;
    const allowed=displayColumns(s,null).find(x=>x.cellId===DESTINATION_CELL)?.allowedDestinationIds||s.tables.filter(t=>openTable(ctx,t.id)).map(t=>t.id);
    const counts=new Map();for(const r of rows){const name=destinationLabel(r,s.tables,allowed);counts.set(name,(counts.get(name)||0)+1);}
    return {token:transferToken(s.table.id,c.targetId,rows),count:rows.length,destinations:[...counts].map(([name,count])=>({name,count})),requiresConfirmation:c.targetId===TRASH_ID||rows.some(r=>r.trash||r.generalTableId&&r.generalTableId!==c.targetId)};
  };
  const columnFor=(s,c)=>displayColumns(s,c.datasetFilter).find(x=>x.cellId===c.cellId);
  // Serialize commands within this service instance so two rapid local edits read
  // the previous committed result. No cross-tab locking; Stage 20 is still required.
  let tail=Promise.resolve();
  const enqueue=fn=>{const result=tail.then(fn);tail=result.then(()=>undefined,()=>undefined);return result;};
  return {
    subscribe(listener) {listeners.add(listener);return ()=>listeners.delete(listener);},
    leases(ctx,tableId){return safely(async()=>{const s=openTable(ctx,tableId);if(!s||!repo.leases)return unavailable();const records=await repo.leases(),allowed=[];for(const l of records){if(ownsLease(l,{actorId:s.user.id,sessionId:ctx.sessionId})){const row=await repo.getRow(l.rowId);const workTable=row&&s.tables.find(t=>openTable(ctx,t.id)&&activeMembership(row,t,now()));allowed.push({...l,...(workTable?{rowNumber:row.rowNumber,workTableId:workTable.id}: {})});continue;}if(l.teamId!==s.table.teamId)continue;const row=await repo.getRow(l.rowId);if(row&&activeMembership(row,s.table,now()))allowed.push(l);}return success(allowed.map(l=>{if(ownsLease(l,{actorId:s.user.id,sessionId:ctx.sessionId}))return l;const {token,sessionId,...safe}=l;return safe;}));});},
    lease(ctx,c){return safely(async()=>{const s=openTable(ctx,c.tableId);if(!s||!repo.lease||!ctx.sessionId)return unavailable();if(repo.connected&&!repo.connected())return failure('disconnected','Disconnected: writes paused.');await prepare(s);
      if(c.action==='acquire'&&c.kind==='edit'&&!editableColumn(s,columnFor(s,c)))return unavailable();
      const candidates=c.action==='renew'?s.tables.filter(t=>openTable(ctx,t.id)):[s.table];const result=await repo.lease(s.table,{...c,candidates,validate:()=>{if(c.action!=='release')ctx.validateStored?.();},actorId:s.user.id,sessionId:ctx.sessionId,teamId:s.table.teamId,by:s.user.displayName||s.user.username});return success(result);});},
    duplicatePreview(ctx,tableId,records){return safely(async()=>{
      const s=openTable(ctx,tableId);if(!s||!s.caps.import)return unavailable();
      if(!Array.isArray(records))return failure('invalid','Invalid import records.');
      await prepare(s);const prior=repo.teamRows?await repo.teamRows(s.table.teamId,s.tables):[];
      return success(duplicatePhones(records,prior));
    });},
    batches(ctx,tableId){return safely(async()=>{
      const s=openTable(ctx,tableId);if(!s||!s.caps.import||!repo.batchSnapshot)return unavailable();
      await prepare(s);let snapshot=await repo.batchSnapshot(s.table);
      if(!s.caps.historical.view){
        const window=activeWindow(now()),byBatch=new Map(snapshot.batches.map(b=>[b.id,b]));
        // Exclude old/ambiguous upload groups in their entirety, avoiding metadata/count leakage.
        const invalid=new Set(snapshot.rows.filter(r=>!activeBatchRow(r,byBatch.get(r.batchId),window)).map(r=>r.batchId));
        const batches=snapshot.batches.filter(b=>inWindow(cairoDay(b.uploadedAt),window)&&!invalid.has(b.id));
        const allowed=new Set(batches.map(b=>b.id));
        snapshot={batches,rows:snapshot.rows.filter(r=>allowed.has(r.batchId))};
      }
      const members=new Map();for(const row of snapshot.rows){const group=members.get(row.batchId)||[];group.push(row);members.set(row.batchId,group);}
      return success({batches:snapshot.batches.map(({requestFingerprint,...b})=>batchStats(b,members.get(b.id)||[],s.tables)),rows:snapshot.rows.map(r=>({id:r.id,rowNumber:r.rowNumber,batchId:r.batchId,excluded:!!r.datasetExcluded,batchArchived:!!r.datasetBatchArchived,destination:destinationLabel(r,s.tables)}))});
    });},
    previewArchive(ctx,c){return safely(async()=>{
      const s=openTable(ctx,c.tableId);if(!s||!s.caps.import||s.table.tableType!=='dataset'||!repo.batchSnapshot)return unavailable();
      await prepare(s);const snapshot=await repo.batchSnapshot(s.table),plan=planBatchMutation(snapshot,c,s.table,s.user,now().toISOString(),'preview');
      if(!archiveAllowed(s,plan,snapshot,activeWindow(now()),c))return unavailable();
      if(repo.leases&&(await repo.leases()).some(l=>plan.affectedRows.some(r=>r.id===l.rowId)))return failure('locked','Affected rows are reserved or locked. Finish active work first.');
      const verdict=await guard({type:c.type,scope:s,command:c,plan:{...plan,nextRows:plan.affectedRows}});
      if(!verdict?.ok)return verdict||failure('blocked','Operation blocked.');
      return success({token:plan.token,inferred:plan.inferred,affected:plan.affectedRows.length,changed:plan.changed,hiddenAfter:plan.hiddenAfter,transferred:plan.transferred,withFeedback:plan.withFeedback,destinations:batchStats({id:null},plan.affectedRows.map(r=>({...r,batchId:null})),s.tables).destinations});
    });},
    previewTransfer(ctx,c){return safely(async()=>{
      const s=openTable(ctx,c.tableId);if(!s||!s.caps.transfer)return unavailable();await prepare(s);
      const rows=await transferRows(s,c);if(!rows)return failure('not_found','Selected rows are no longer active.');
      const info=transferInfo(ctx,s,c,rows);return info?success(info):failure('invalid','Invalid transfer destination.');
    });},
    historical(ctx,tableId,opts={}){return safely(async()=>{
      const s=openTable(ctx,tableId);if(!s||!s.caps.export||!repo.teamRows)return unavailable();await prepare(s);
      historicalMatch('2000-01-01',opts);const window=activeWindow(now());
      const trash=opts.kind==='trash';
      if((!trash||opts.includeHistorical===true||opts.includeUnknown===true)&&!s.caps.historical.view)return unavailable();
      const all=await repo.teamRows(s.table.teamId,s.tables);
      const rows=all.filter(r=>{
        if(trash){if(!r.trash)return false;const day=cairoDay(r.trash.at);return historicalMatch(day,opts)&&(opts.includeHistorical===true||activeTrash(r,window));}
        const member=s.table.tableType==='dataset'?r.datasetTableId===s.table.id:r.generalTableId===s.table.id&&!r.trash;
        const day=membershipDay(r,s.table);return member&&!inWindow(day,window)&&historicalMatch(day,opts);
      }).sort((a,b)=>a.rowNumber-b.rowNumber);
      const trashColumns=new Map();
      if(trash){for(const t of s.tables){for(const c of resolveColumns(t,s.tables,null)){if(c.cellId===DESTINATION_CELL||c.key==='datasetType')continue;const key=c.ownerTableId?c.cellId:c.key;if(!trashColumns.has(key))trashColumns.set(key,c.ownerTableId?{...c,label:`${t.name}: ${c.label}`} : c);}}}
      const cols=trash?[...trashColumns.values()]:displayColumns(s,null);
      const entries=rows.map(r=>({id:r.id,rowNumber:r.rowNumber,day:trash?cairoDay(r.trash.at):membershipDay(r,s.table),previousTableId:r.trash?.previousTableId||null,previousTableName:r.trash?.previousTableName||'',previousEnteredAt:r.trash?.previousEnteredAt||null,trashedBy:r.trash?.by||'',archived:!!(r.datasetBatchArchived||r.datasetExcluded),cells:trash?[r.trash?.previousTableName||'',r.trash?.previousEnteredAt||'Unknown',r.trash?.by||'',...cols.map(c=>getCellValue(r,c,s.tables))]:cols.map(c=>getCellValue(r,c,s.tables)),token:transferToken(s.table.id,TRASH_ID,[r])}));
      const labels=trash?['Previous destination','Previous entry timestamp','Trashed by',...cols.map(c=>c.label)]:cols.map(c=>c.label);
      const mayExport=s.caps.historical.export||(trash&&!opts.includeHistorical&&!opts.includeUnknown);
      return success({labels,entries,window,canExport:mayExport,aoa:mayExport?[['Row #','Membership date',...labels],...entries.map(r=>[String(r.rowNumber),r.day||'Unknown',...r.cells.map(v=>String(v??''))])]:null});
    });},
    query(ctx,tableId) {return safely(async()=>{const s=openTable(ctx,tableId);if(!s)return unavailable();await prepare(s);return success(await scopedRows(s));});},
    findRow(ctx,tableId,number,teamId) {return safely(async()=>{
      const s=openTable(ctx,tableId);if(!s||teamId&&teamId!==s.table.teamId)return unavailable();
      if(!validRowNumber(number))return failure('invalid','Enter a positive whole row number.');
      await prepare(s);
      const allowed=[s.table,...s.tables.filter(t=>t.id!==tableId).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)].filter(t=>openTable(ctx,t.id));
      const indexed=repo.getRowByNumber?await repo.getRowByNumber(s.table.teamId,number):null;
      for(const t of allowed){const candidates=repo.getRowByNumber?(indexed?[indexed]:[]):await repo.queryRows(t);
        const row=candidates.find(r=>r.rowNumber===number&&r.teamId===s.table.teamId&&activeMembership(r,t,now()));
        if(row)return success({rowId:row.id,rowNumber:number,tableId:t.id,teamId:t.teamId});}
      return failure('not_found','Row not available in this team.');
    });},
    history(ctx,tableId,rowId,{historical=false}={}) {return safely(async()=>{
      const s=openTable(ctx,tableId); if(!s)return unavailable();
      await prepare(s);
      const row=await repo.getRow(rowId);
      const ownMember=!!row&&(s.table.tableType==='dataset'?row.datasetTableId===s.table.id:row.generalTableId===s.table.id&&!row.trash);
      const window=activeWindow(now());
      const archivedAdmin=ownMember&&s.caps.import&&s.table.tableType==='dataset'&&(row.datasetBatchArchived||row.datasetExcluded)&&(inWindow(membershipDay(row,s.table),window)||s.caps.historical.view);
      const historicalAdmin=s.caps.historical.view&&historical&&(ownMember||row?.trash&&row.teamId===s.table.teamId)||s.caps.export&&historical&&row?.teamId===s.table.teamId&&activeTrash(row,window);
      if(!row||(row.teamId&&row.teamId!==s.table.teamId)||(!archivedAdmin&&!historicalAdmin&&!activeMembership(row,s.table,now())))return failure('not_found','This row no longer exists.');
      const visible=displayColumns(s,null);
      const header=visible.filter(c=>['landline','name'].includes(c.key)&&!c.ownerTableId).map(c=>getCellValue(row,c,s.tables)).filter(Boolean).join(' · ');
      const events=(await repo.getHistory(rowId)).filter(e=>lifecycleEventVisibleTo(s.perms,s.user,s.table,s.tables,ctx.globalsByTeam?.[s.table.teamId],e)).map(e=>{
        if(s.caps.export)return e;const safe={...e};for(const prefix of ['from','to']){const id=e[prefix+'TableId'];if(id&&id!==TRASH_ID&&!openTable(ctx,id)){safe[prefix+'TableName']='Restricted destination';delete safe[prefix+'TableId'];}}
        if(e.tableId&&!openTable(ctx,e.tableId)){safe.tableName='Restricted table';delete safe.tableId;}return safe;
      });
      return success({rowId:row.id,rowNumber:row.rowNumber,header,events});
    });},
    exportView(ctx,command) {return safely(async()=>{
      const s=openTable(ctx,command.tableId);if(!s||!s.caps.export)return unavailable();
      await prepare(s);
      const {datasetFilter,search,filters={},includeDeleted}=command;
      if(command.allDates&&!s.caps.historical.export)return unavailable();
      // All dates means retained membership, even archived dataset rows; Trash stays a separate export.
      const current=command.allDates?(await repo.teamRows(s.table.teamId,s.tables)).filter(r=>r.teamId===s.table.teamId&&(s.table.tableType==='dataset'?r.datasetTableId===s.table.id:!r.trash&&r.generalTableId===s.table.id)):await scopedRows(s),byId=new Map(current.map(r=>[r.id,r]));
      let rows=Array.isArray(command.rows)?command.rows.map(r=>byId.get(r.id)).filter(Boolean):current;
      const columns=displayColumns(s,datasetFilter);
      if(!command.projectionOnly)rows=matchingRows(rows,columns,s.tables,{datasetFilter,search,filters});
      const cols=exportColumns(columns,s.table,s.tables,ctx.globalsByTeam||{},includeDeleted,datasetFilter);
      const aoa=tableToAoa(cols,rows,(r,c)=>getCellValue(r,c,s.tables));
      if(command.allDates){
        aoa[0].push('Permanent row #','Membership date (Cairo)','Dataset archive state');
        rows.forEach((r,i)=>aoa[i+1].push(String(r.rowNumber??''),membershipDay(r,s.table)||'Unknown',s.table.tableType==='dataset'?(r.datasetBatchArchived||r.datasetExcluded?'Archived':'Visible'):'Not applicable'));
      }
      return success(aoa);
    });},
    mutate(context,c,{onPrepared}={}) {return enqueue(()=>safely(async()=>{
      const ctx=typeof context==='function'?context():context;
      if(!ctx)return unavailable();
      if(repo.connected&&!repo.connected())return failure('disconnected','Disconnected: writes paused.');
      const s=openTable(ctx,c.tableId);if(!s)return unavailable();
      const {table,tables,user,caps}=s;
      await prepare(s);
      const action=c.type, auth=repo.lease?{actorId:user.id,sessionId:ctx.sessionId,token:c.token,reservationToken:c.reservationToken,action,table,validate:()=>{if(repo.connected&&!repo.connected())throw Error('Disconnected: writes paused.');ctx.validateStored?.();}}:null, by=user.displayName||'', date=now(),at=date.toISOString();
      if(['archiveBatches','restoreBatches','archiveRows','restoreRows'].includes(action)){
        if(!caps.import||table.tableType!=='dataset'||!repo.batchSnapshot||!repo.commitArchive)return unavailable();
        const operationId=newId('op'),snapshot=await repo.batchSnapshot(table),plan=planBatchMutation(snapshot,c,table,user,at,operationId);
        if(!archiveAllowed(s,plan,snapshot,activeWindow(date),c))return unavailable();
        if(!c.previewToken||c.previewToken!==plan.token)return failure('conflict','Dataset changed since preview. Review again.');
        if(plan.inferred&&!c.reviewInferred)return failure('invalid','Review inferred legacy groups before continuing.');
        const verdict=await guard({type:action,scope:s,command:c,plan:{...plan,nextRows:plan.affectedRows},operationId,at});
        if(!verdict?.ok)return verdict||failure('blocked','Operation blocked.');
        const committed=await repo.commitArchive(table,c,user,at,operationId,plan.token,auth);
        notify({type:action,tableId:table.id,teamId:table.teamId,rowIds:committed.nextRows.map(r=>r.id),operationId});
        return success({...committed,operationId});
      }
      if(action==='restoreTrash'){
        if(!caps.export||!repo.teamRows)return unavailable();const row=(await repo.teamRows(table.teamId,tables)).find(r=>r.id===c.rowId&&r.trash);
        if(!row)return failure('not_found','Trash record no longer exists.');
        if(!s.caps.historical.view&&!activeTrash(row,activeWindow(date)))return unavailable();
        if(c.previewToken!==transferToken(table.id,TRASH_ID,[row]))return failure('conflict','Trash record changed. Review again.');
        const previous=tables.find(t=>t.id===row.trash.previousTableId&&t.tableType==='general'&&openTable(ctx,t.id));
        const target=tables.find(t=>t.id===(c.targetId||previous?.id)&&t.tableType==='general'&&openTable(ctx,t.id));
        if(!target)return failure('invalid','Select an available general table.');
        const operationId=newId('op'),restoreOriginal=target.id===row.trash.previousTableId;
        const next={...row,trash:null,generalTableId:target.id,generalEnteredAt:restoreOriginal?row.trash.previousEnteredAt:at,generalEntrySource:restoreOriginal?(row.trash.previousEntrySource||'restored'):'transfer',updatedAt:at};
        const event={...makeTransferEvent({rowId:row.id,by,table,from:{id:TRASH_ID,name:'Trash'},to:target,mode:'move',at}),type:'restoreTrash',id:newId('h'),actorId:user.id,operationId};
        const plan={nextRows:[next],events:[event]};const verdict=await guard({type:action,scope:s,command:c,plan,operationId,at});if(!verdict?.ok)return verdict||failure('blocked','Operation blocked.');
        await repo.commit([next],[event],tables,'update',null,[row],auth?{...auth,table:null}:null);notify({type:action,tableId:table.id,teamId:table.teamId,rowIds:[row.id],operationId});return success(plan);
      }
      if(!['edit','undo','bulkEdit','transfer','import'].includes(action))return failure('invalid','Unknown operation.');
      if(!caps[['edit','undo'].includes(action)?'editCells':action])return unavailable();
      let plan,expected=[];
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
        const single=['edit','undo'].includes(action);
        const one=single?await repo.getRow(c.rowId):null;
        const rows=single?(one&&activeMembership(one,table,date)&&(!one.teamId||one.teamId===table.teamId)?[one]:[]):await scopedRows(s);
        const ids=single?[c.rowId]:[...new Set(c.ids||[])];
        const availableIds=new Set(rows.map(r=>r.id));
        if(ids.some(id=>!availableIds.has(id)))return failure('not_found','One or more rows are no longer in this table.');
        const chosenIds=new Set(ids);expected=rows.filter(r=>chosenIds.has(r.id));
        if(action==='transfer'){
          const info=transferInfo(ctx,s,c,expected);
          if(!info||!ids.length)return failure('invalid','Invalid transfer destination.');
          if((info.requiresConfirmation||c.previewToken)&&c.previewToken!==info.token)return failure('conflict','Destination changed or confirmation is required. Review the transfer again.');
          if(c.targetId===TRASH_ID){
            plan={nextRows:expected.map(r=>({...r,generalTableId:null,generalEnteredAt:null,trash:{at,actorId:user.id,by,previousTableId:r.generalTableId,previousTableName:table.name,previousEnteredAt:r.generalEnteredAt??null,previousEntrySource:r.generalEntrySource||null}})),events:expected.map(r=>({...makeTransferEvent({rowId:r.id,by,table,from:table,to:{id:TRASH_ID,name:'Trash'},mode:'move',at}),type:'trash'})),moved:expected.length,copied:0,unchanged:0};
          }else plan=planTransfer({rows,ids,target:canTarget(ctx,s,c.targetId),table,by,tables,at});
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
            if(repo.lease&&(versionOf(row)!==c.expectedVersion||!c.token))return failure('conflict','Row changed or edit lock missing. Review the draft before retrying.');
            let value=c.value,undoEvent=null;
            if(action==='undo'){
              undoEvent=(await repo.getHistory(row.id)).find(e=>e.id===c.eventId);
              if(!undoEvent||undoEvent.type!=='edit'||undoEvent.actorId!==user.id||undoEvent.redacted||cellStamp(undoEvent)!==cellStamp({ownerTableId:col.ownerTableId,columnKey:col.key})||row.cellStamps?.[cellStamp(undoEvent)]!==undoEvent.id)return failure('conflict','This edit can no longer be undone.');
              value=undoEvent.from;
            }
            plan=String(old)===String(value)?{nextRows:[],events:[]}:{nextRows:[applyCellEdit(row,col,value,at)],events:[{...makeEditEvent({rowId:row.id,by,table,column:col,from:old,to:value}),...(undoEvent?{type:'undo',undoOf:undoEvent.id}:{})}]};
          }
        }
      }
      const operationId=newId('op');
      plan={...plan,nextRows:plan.nextRows.map(r=>({...r,updatedAt:at})),events:plan.events.map(e=>({...e,id:newId('h'),at,operationId,actorId:user.id}))};
      const verdict=await guard({type:action,scope:s,command:c,plan,operationId,at});
      if(!verdict?.ok)return verdict||failure('blocked','Operation blocked.');
      if(plan.nextRows.length){
        if(repo.connected&&!repo.connected())return failure('disconnected','Disconnected: writes paused.');
        if(action!=='import'&&expected.some(r=>!activeMembership(r,table,activeWindow(now()))))return failure('conflict','A selected row left the active date window.');
        if(repo.lease&&typeof context==='function'){
          const latest=context();const current=latest&&openTable(latest,c.tableId);
          if(!current||current.user.id!==user.id||JSON.stringify(current.table)!==JSON.stringify(table)||JSON.stringify(current.perms)!==JSON.stringify(s.perms)||JSON.stringify(current.tables)!==JSON.stringify(tables))return failure('conflict','Access or schema changed. Review again.');
        }
        onPrepared?.(plan);
        const committed=await repo.commit(plan.nextRows,plan.events,tables,action==='import'?'import':'update',plan.batch,action==='import'?null:expected,auth);
        if(Array.isArray(committed)){plan.nextRows=committed;if(action==='import')plan.rows=committed;}
        else if(action==='import'&&committed?.rows){plan.nextRows=plan.rows=committed.rows;plan.batch=committed.batch;plan.replayed=committed.replayed;plan.stamp=committed.rows[0]?.values?.uploadDate||plan.stamp;if(committed.replayed)return success({...plan,events:[],operationId:null});}
        notify({type:action,tableId:table.id,teamId:table.teamId,rowIds:plan.nextRows.map(r=>r.id),operationId});
      }
      return success({...plan,operationId});
    }));}
  };
}
