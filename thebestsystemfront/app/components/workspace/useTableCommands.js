"use client";
import {useEffect,useRef,useState} from 'react';
import {browserTableService as service} from '../../lib/data/browserTableService.js';
import {versionOf} from '../../lib/data/collaboration.js';
import {unwrap} from '../../lib/data/tableService.js';
import {TRASH_ID,activeMembership,activeWindow} from '../../lib/data/lifecycle.js';
import {downloadWorkbook,safeFileName,stampForFile} from '../../lib/data/xlsxExport.js';
// Cell drafts still live in EditableCell. This controller owns committing them,
// committed row updates, error recovery, and other workspace actions.
export function useTableCommands({ctx,table,team,view,selection,setRows,reload,loading,collab}) {
  const [lastEdit,setLastEdit]=useState(null);
  const [notice,setNotice]=useState(''), [actionError,setActionError]=useState('');
  const [bulkBusy,setBulkBusy]=useState(false),[exporting,setExporting]=useState(false),[includeDeleted,setIncludeDeleted]=useState(false);
  useEffect(()=>{setNotice('');setActionError('');setIncludeDeleted(false);},[table.id]);
  const current=useRef(ctx);current.current=ctx;
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const execute=(command,options)=>{if(collab.offline||!collab.ready||!navigator.onLine)return Promise.reject(Error('Disconnected or synchronizing: writes paused.'));return service.mutate(()=>mounted.current?current.current:null,{tableId:table.id,datasetFilter:view.datasetFilter,reservationToken:collab.own?.token,...command},options).then(unwrap);};
  const replace=(plan,filter=false)=>{
    const byId=new Map(plan.nextRows.map(r=>[r.id,r]));
    setRows(prev=>{const next=prev.map(r=>byId.get(r.id)||r);const window=activeWindow();return filter?next.filter(r=>activeMembership(r,table,window)):next;});
  };
  const editCell=async(row,col,value,lock)=>{
    if(loading||!view.canEditCol(col)||!view.columns.some(c=>c.cellId===col.cellId))throw Error('Cell unavailable.');
    try {const plan=await execute({type:'edit',rowId:row.id,cellId:col.cellId,value,token:lock.token,expectedVersion:versionOf(row)});replace(plan);await reload(false).catch(()=>{});if(plan.events.length)setLastEdit({rowId:row.id,cellId:col.cellId,eventId:plan.events[0].id});setActionError('');return plan;}
    catch(e){setActionError(`Could not save the change: ${e.message}`);throw e;}
  };
  const undo=async()=>{
    if(!lastEdit){setActionError('No saved cell edit to undo in this workspace.');return;}
    const row=view.visibleRows.find(r=>r.id===lastEdit.rowId),col=view.columns.find(c=>c.cellId===lastEdit.cellId);let lock;
    try{if(!row||!col||!view.canEditCol(col))throw Error('The original cell is no longer available.');const r=await collab.acquire(row,'edit',col,view.datasetFilter);lock=r.lease;const plan=await execute({type:'undo',...lastEdit,token:lock.token,expectedVersion:versionOf(r.row)});replace(plan);await reload(false).catch(()=>{});setLastEdit(null);setNotice('Your last edit was undone.');setActionError('');}catch(e){setActionError(e.message);}finally{if(lock)await collab.release(lock).catch(()=>{});}
  };
  const importRecords=async({records,fileName,submissionId})=>{
    const plan=await execute({type:'import',records,fileName,submissionId});
    await reload();setActionError('');setNotice(`${plan.replayed?'Already imported':'Imported'} ${plan.rows.length.toLocaleString()} row${plan.rows.length===1?'':'s'} from ${fileName} (upload date ${plan.stamp}).`);
  };
  const applyBulk=async(column,value)=>{
    setBulkBusy(true);
    try {const leases=await collab.refresh();let ids=[...selection.selected];const blocked=ids.filter(id=>leases.some(l=>l.rowId===id&&(l.actorId!==collab.auth.actorId||l.sessionId!==collab.auth.sessionId||l.kind==='edit')));if(blocked.length){if(!window.confirm(`${blocked.length} selected rows are busy. Apply only to the ${ids.length-blocked.length} available rows?`))return;ids=ids.filter(id=>!blocked.includes(id));if(!ids.length)return;}const plan=await execute({type:'bulkEdit',ids,cellId:column.cellId,value});
      replace(plan);await reload(false).catch(()=>{});const bits=[`${plan.changed.toLocaleString()} changed`];
      if(plan.unchanged)bits.push(`${plan.unchanged.toLocaleString()} already had that value`);
      if(plan.skipped)bits.push(`${plan.skipped.toLocaleString()} skipped (not ${column.datasetName} rows)`);
      setNotice(`${column.label} set to ${value===''?'empty':`"${value}"`}: ${bits.join(', ')}.`);
      setActionError('');selection.clearSelection();
    }catch(e){setActionError(`Bulk change failed, nothing was changed: ${e.message}`);await reload();}finally{setBulkBusy(false);}
  };
  const transferSelected=async(targetId)=>{
    setBulkBusy(true);
    try{const command={type:'transfer',tableId:table.id,ids:[...selection.selected],targetId};
      const preview=unwrap(await service.previewTransfer(current.current,command));
      const target=targetId===TRASH_ID?{name:'Trash'}:ctx.tables.find(t=>t.id===targetId);
      if(preview.requiresConfirmation&&!window.confirm(`Move ${preview.count} row(s) to ${target?.name||'destination'}?\nCurrent destination(s): ${preview.destinations.map(d=>`${d.name}: ${d.count}`).join(', ')}.\nOriginal dataset memberships stay unchanged.`))return;
      const plan=await execute({...command,previewToken:preview.token});replace(plan,true);await reload();
      const bits=[];
      if(plan.copied)bits.push(`${plan.copied.toLocaleString()} now also shown there`);
      if(plan.moved)bits.push(`${plan.moved.toLocaleString()} moved`);
      if(plan.unchanged)bits.push(`${plan.unchanged.toLocaleString()} already in it`);
      setNotice(`Transferred to ${target.name}: ${bits.join(', ')||'nothing to do'}.`);setActionError('');selection.clearSelection();
    }catch(e){setActionError(`Transfer failed, nothing was changed: ${e.message}`);await reload();}finally{setBulkBusy(false);}
  };
  const exportView=async()=>{
    setExporting(true);
    try{const aoa=unwrap(await service.exportView(ctx,{tableId:table.id,datasetFilter:view.datasetFilter,search:view.teamMode?"":view.deferredSearch,filters:view.teamMode?{}:view.filters,projectionOnly:view.teamMode,includeDeleted,rows:view.visibleRows}));
      await downloadWorkbook([{name:table.name,aoa}],`${safeFileName(`${team?.name||'team'}-${table.name}`)}-${stampForFile()}.xlsx`);
    }catch(e){setActionError(`Export failed: ${e.message}`);}finally{setExporting(false);}
  };
  return {undo,notice,actionError,bulkBusy,exporting,includeDeleted,setIncludeDeleted,editCell,importRecords,applyBulk,transferSelected,exportView};
}
