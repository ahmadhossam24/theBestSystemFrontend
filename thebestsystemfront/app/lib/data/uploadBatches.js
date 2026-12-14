import {destinationLabel} from './lifecycle.js';
// Stage 17: batch provenance and dataset visibility are independent of general membership.
export const datasetHidden = row => !!(row.datasetBatchArchived || row.datasetExcluded);
export const phoneKeys = ['landline','contactPhone'];
export function normalizePhone(value) {
  const text=String(value??'').trim().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)-(c.charCodeAt(0)>=0x6f0?0x6f0:0x660))).replace(/[\s().-]/g,'');
  return /^\+?\d{3,}$/.test(text)?text:null;
}
export function duplicatePhones(records, existing) {
  const numbers=r=>[...new Set(phoneKeys.map(k=>normalizePhone(r.values?.[k])).filter(Boolean))];
  const prior=new Set(existing.flatMap(numbers)), counts=new Map();
  for(const r of records)for(const n of numbers(r))counts.set(n,(counts.get(n)||0)+1);
  const matches=[];
  records.forEach((r,i)=>{const nums=numbers(r), stored=nums.some(n=>prior.has(n)), within=nums.some(n=>counts.get(n)>1);
    if(stored||within)matches.push({record:i+1,stored,within});});
  return {count:matches.length,existing:matches.filter(x=>x.stored).length,within:matches.filter(x=>x.within).length,examples:matches.slice(0,8)};
}
export function legacyBatches(rows, events, table) {
  const uploads=new Map();
  for(const e of events)if(e.type==='upload'&&e.tableId===table.id){const list=uploads.get(e.rowId)||[];list.push(e);uploads.set(e.rowId,list);}
  const groups=new Map();
  for(const row of rows){if(row.batchId)continue;
    const list=uploads.get(row.id)||[], e=list.length===1?list[0]:null;
    const exact=!!e?.operationId;
    const evidence=exact?['operation',e.operationId]:e?['inferred',e.at||'',e.note||'',e.actorId||e.by||'']:['unknown',row.id];
    const id='legacy:'+JSON.stringify([table.id,...evidence]);
    let g=groups.get(id);if(!g){g={batch:{id,teamId:table.teamId,tableId:table.id,datasetTableId:table.id,fileName:e?.note||'(unknown legacy upload)',uploadedAt:e?.at||row.createdAt||null,uploader:e?.by||'Unknown',actorId:e?.actorId||null,provenance:exact?'legacy-operation':'inferred',state:'active',initialCount:0,audit:[]},rows:[]};groups.set(id,g);}
    g.batch.initialCount++;g.rows.push({...row,batchId:id});
  }
  return [...groups.values()];
}
export function batchStats(batch,rows,tables) {
  const members=rows.filter(r=>r.batchId===batch.id), destinations=new Map();
  for(const r of members){const name=destinationLabel(r,tables);destinations.set(name,(destinations.get(name)||0)+1);}
  return {...batch,count:members.length,excluded:members.filter(r=>r.datasetExcluded).length,hidden:members.filter(datasetHidden).length,transferred:members.filter(r=>r.generalTableId||r.trash).length,withFeedback:members.filter(r=>String(r.values?.feedback??'').trim()).length,destinations:[...destinations].map(([name,count])=>({name,count}))};
}
// Validate entire requested set, including hidden rows. No silent partial success.
export function planBatchMutation(snapshot,command,table,actor,at,operationId) {
  const {rows,batches}=snapshot;
  const byBatch=new Map(batches.map(b=>[b.id,b])),byRow=new Map(rows.map(r=>[r.id,r]));
  const batchMode=['archiveBatches','restoreBatches'].includes(command.type),archive=['archiveBatches','archiveRows'].includes(command.type);
  if(!batchMode&&!['archiveRows','restoreRows'].includes(command.type))throw Error('Unknown archive operation.');
  const ids=[...new Set(command.ids||[])];if(!ids.length)throw Error('Select at least one batch or row.');
  if(ids.some(id=>!(batchMode?byBatch:byRow).has(id)))throw Error('One or more selected items are no longer in this dataset.');
  const chosen=batchMode?ids.map(id=>byBatch.get(id)):[];
  const targets=batchMode?rows.filter(r=>ids.includes(r.batchId)):ids.map(id=>byRow.get(id));
  const inferred=(batchMode?chosen:targets.map(r=>byBatch.get(r.batchId))).some(b=>b?.provenance==='inferred');
  const changedBatches=chosen.filter(b=>(b.state==='archived')!==archive);
  const changedIds=new Set(changedBatches.map(b=>b.id));
  const changed=targets.filter(r=>batchMode?changedIds.has(r.batchId):!!r.datasetExcluded!==archive);
  const audit={type:command.type,at,actorId:actor.id,by:actor.displayName||'',operationId};
  const nextRows=changed.map(r=>({...r,...(batchMode?{datasetBatchArchived:archive}:{datasetExcluded:archive?{at,actorId:actor.id,by:audit.by}:null})}));
  const nextBatches=changedBatches.map(b=>({...b,state:archive?'archived':'active',archivedAt:archive?at:null,archivedBy:archive?actor.id:null,audit:[...(b.audit||[]),audit]}));
  const events=changed.map((r,i)=>({...audit,id:`${operationId}:${i}`,rowId:r.id,tableId:table.id,tableName:table.name,batchId:r.batchId}));
  const token=JSON.stringify([command.type,ids.slice().sort(),chosen.map(b=>[b.id,b.state,b.audit?.at(-1)?.operationId]).sort(),targets.map(r=>[r.id,r.batchId,!!r.datasetExcluded,!!r.datasetBatchArchived,r.generalTableId,r.trash||null,r.values?.feedback??'']).sort()]);
  return {nextRows,nextBatches,events,affectedRows:targets,inferred,token,changed:changed.length,hiddenAfter:nextRows.filter(datasetHidden).length,transferred:targets.filter(r=>r.generalTableId||r.trash).length,withFeedback:targets.filter(r=>String(r.values?.feedback??'').trim()).length};
}
