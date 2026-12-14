"use client";
import {useCallback,useEffect,useRef,useState} from 'react';
import {browserTeamViews as service} from '../../lib/data/browserTeamViews.js';
import {projectTeamView} from '../../lib/data/teamViews.js';
export function useTeamWorkingView(ctx,scope){
  const [record,setRecord]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[mode,setMode]=useState('team');
  const current=useRef(ctx);current.current=ctx;const serial=useRef(0),mounted=useRef(true);
  const id=scope.table.id;
  const refresh=useCallback(async()=>{const n=++serial.current,request=current.current;setBusy(true);const r=await service.read(request,id);if(n!==serial.current||!mounted.current)return;setBusy(false);if(request!==current.current)return;if(r.ok){setRecord(r.value);setError('');}else{setRecord({status:'unavailable'});setError(r.message);}},[id]);
  useEffect(()=>{mounted.current=true;refresh();const off=service.subscribe(e=>{if(e.tableId===id&&e.teamId===scope.table.teamId)refresh();});return()=>{mounted.current=false;serial.current++;off();};},[refresh,ctx,scope.table.teamId,id]);
  const projected=record?.status==='active'?projectTeamView(ctx,scope,record):record||{status:'loading'};
  const change=async(draft,clear=false)=>{if(busy||!Number.isSafeInteger(projected.revision))return;setBusy(true);const r=await service.change(()=>mounted.current?current.current:null,id,{expectedRevision:projected.revision,draft,clear});if(!mounted.current)return;setBusy(false);if(r.ok){setRecord(r.value);setError('');}else{setError(r.message);}};
  return {published:projected,mode,setMode,busy,error,refresh,change,audit:()=>service.audit(current.current,id)};
}
