"use client";
import {useCallback,useEffect,useRef,useState} from 'react';
import {browserTeamViews as service} from '../../lib/data/browserTeamViews.js';
import {subscribeLive,scopedEvent} from '../../lib/data/liveEvents.js';
import {onlineDemo} from '../../lib/data/useLiveRows.js';
import {projectTeamView} from '../../lib/data/teamViews.js';
export function useTeamWorkingView(ctx,scope){
  const [record,setRecord]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[mode,setModeState]=useState('team'),[modeRevision,setModeRevision]=useState(0);
  const setMode=next=>{setModeState(next);if(next==='team')setModeRevision(n=>n+1);};
  const current=useRef(ctx);current.current=ctx;const serial=useRef(0),mounted=useRef(true);
  const id=scope.table.id;
  const refresh=useCallback(async(background=false)=>{if(background&&!onlineDemo())return;const n=++serial.current,request=current.current;if(!background)setBusy(true);const r=await service.read(request,id);if(n!==serial.current||!mounted.current)return;setBusy(false);if(request!==current.current)return;if(r.ok){setRecord(old=>JSON.stringify(old)===JSON.stringify(r.value)?old:r.value);setError('');}else{setRecord({status:'unavailable'});setError(r.message);}},[id]);
  useEffect(()=>{mounted.current=true;refresh();const background=()=>refresh(true);const off=subscribeLive(e=>{if(e.kind==='view'&&scopedEvent(e,scope.table.teamId,id))background();});const timer=setInterval(background,2500);window.addEventListener('online',background);window.addEventListener('ops-connection-changed',background);return()=>{mounted.current=false;serial.current++;off();clearInterval(timer);window.removeEventListener('online',background);window.removeEventListener('ops-connection-changed',background);};},[refresh,ctx,scope.table.teamId,id]);
  const projected=record?.status==='active'?projectTeamView(ctx,scope,record):record||{status:'loading'};
  const change=async(draft,clear=false)=>{if(busy||!Number.isSafeInteger(projected.revision))return;setBusy(true);const r=await service.change(()=>mounted.current?current.current:null,id,{expectedRevision:projected.revision,draft,clear});if(!mounted.current)return;setBusy(false);if(r.ok){setRecord(old=>JSON.stringify(old)===JSON.stringify(r.value)?old:r.value);setError('');}else{setError(r.message);}};
  return {published:projected,mode,modeRevision,setMode,busy,error,refresh,change,audit:()=>service.audit(current.current,id)};
}
