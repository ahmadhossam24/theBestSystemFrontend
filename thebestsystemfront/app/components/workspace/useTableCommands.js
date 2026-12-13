"use client";
import {useEffect,useRef,useState} from 'react';
import {browserTableService as service} from '../../lib/data/browserTableService.js';
import {unwrap} from '../../lib/data/tableService.js';
import {isRowInTable} from '../../lib/data/rowModel.js';
import {downloadWorkbook,safeFileName,stampForFile} from '../../lib/data/xlsxExport.js';
// Cell drafts still live in EditableCell. This controller owns committing them,
// optimistic updates, error recovery, and other workspace actions.
export function useTableCommands({ctx,table,team,view,selection,setRows,reload,loading}) {
  const [notice,setNotice]=useState(''), [actionError,setActionError]=useState('');
  const [bulkBusy,setBulkBusy]=useState(false),[exporting,setExporting]=useState(false),[includeDeleted,setIncludeDeleted]=useState(false);
  useEffect(()=>{setNotice('');setActionError('');setIncludeDeleted(false);},[table.id]);
  const current=useRef(ctx);current.current=ctx;
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const execute=(command,options)=>service.mutate(()=>mounted.current?current.current:null,{tableId:table.id,datasetFilter:view.datasetFilter,...command},options).then(unwrap);
  const replace=(plan,filter=false)=>{
    const byId=new Map(plan.nextRows.map(r=>[r.id,r]));
    setRows(prev=>{const next=prev.map(r=>byId.get(r.id)||r);return filter?next.filter(r=>isRowInTable(r,table)):next;});
  };
  const editCell=async(row,col,value)=>{
    if(loading||!view.canEditCol(col)||!view.columns.some(c=>c.cellId===col.cellId))return;
    try {await execute({type:'edit',rowId:row.id,cellId:col.cellId,value},{onPrepared:replace});setActionError('');}
    catch(e){setActionError(`Could not save the change: ${e.message}`);await reload();}
  };
  const importRecords=async({records,fileName,submissionId})=>{
    const plan=await execute({type:'import',records,fileName,submissionId});
    await reload();setActionError('');setNotice(`${plan.replayed?'Already imported':'Imported'} ${plan.rows.length.toLocaleString()} row${plan.rows.length===1?'':'s'} from ${fileName} (upload date ${plan.stamp}).`);
  };
  const applyBulk=async(column,value)=>{
    setBulkBusy(true);
    try {const plan=await execute({type:'bulkEdit',ids:[...selection.selected],cellId:column.cellId,value});
      replace(plan);const bits=[`${plan.changed.toLocaleString()} changed`];
      if(plan.unchanged)bits.push(`${plan.unchanged.toLocaleString()} already had that value`);
      if(plan.skipped)bits.push(`${plan.skipped.toLocaleString()} skipped (not ${column.datasetName} rows)`);
      setNotice(`${column.label} set to ${value===''?'empty':`"${value}"`}: ${bits.join(', ')}.`);
      setActionError('');selection.clearSelection();
    }catch(e){setActionError(`Bulk change failed, nothing was changed: ${e.message}`);await reload();}finally{setBulkBusy(false);}
  };
  const transferSelected=async(targetId)=>{
    setBulkBusy(true);
    try{const plan=await execute({type:'transfer',ids:[...selection.selected],targetId});replace(plan,true);
      const target=ctx.tables.find(t=>t.id===targetId),bits=[];
      if(plan.copied)bits.push(`${plan.copied.toLocaleString()} now also shown there`);
      if(plan.moved)bits.push(`${plan.moved.toLocaleString()} moved`);
      if(plan.unchanged)bits.push(`${plan.unchanged.toLocaleString()} already in it`);
      setNotice(`Transferred to ${target.name}: ${bits.join(', ')||'nothing to do'}.`);setActionError('');selection.clearSelection();
    }catch(e){setActionError(`Transfer failed, nothing was changed: ${e.message}`);await reload();}finally{setBulkBusy(false);}
  };
  const exportView=async()=>{
    setExporting(true);
    try{const aoa=unwrap(await service.exportView(ctx,{tableId:table.id,datasetFilter:view.datasetFilter,search:view.deferredSearch,filters:view.filters,includeDeleted,rows:view.visibleRows}));
      await downloadWorkbook([{name:table.name,aoa}],`${safeFileName(`${team?.name||'team'}-${table.name}`)}-${stampForFile()}.xlsx`);
    }catch(e){setActionError(`Export failed: ${e.message}`);}finally{setExporting(false);}
  };
  return {notice,actionError,bulkBusy,exporting,includeDeleted,setIncludeDeleted,editCell,importRecords,applyBulk,transferSelected,exportView};
}
