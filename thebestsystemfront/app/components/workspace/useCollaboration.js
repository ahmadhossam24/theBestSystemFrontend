"use client";
import {useEffect,useRef,useState,useCallback} from 'react';
import {browserTableService as service,setSimulatedOffline,isSimulatedOffline} from '../../lib/data/browserTableService.js';
import {unwrap} from '../../lib/data/tableService.js';
import {ownsLease,nextAvailable} from '../../lib/data/collaboration.js';
import {currentTabId} from '../../lib/org/demoSession.js';
import {subscribeLive,scopedEvent} from '../../lib/data/liveEvents.js';
export const sessionId=currentTabId;
export function useCollaboration(ctx,table,rows){
  const [leases,setLeases]=useState([]),[error,setError]=useState(''),[ready,setReady]=useState(false),[simulated,setSimulated]=useState(isSimulatedOffline),[networkOffline,setNetworkOffline]=useState(false);
  const offline=simulated||networkOffline;const setOffline=v=>{setSimulatedOffline(v);setSimulated(v);};
  const current=useRef(ctx);current.current=ctx;
  const active=useRef(new Map());const generation=useRef(0);
  const auth={actorId:ctx.user.id,sessionId:ctx.sessionId};
  const refresh=useCallback(async()=>{const n=++generation.current;try{const value=unwrap(await service.leases(current.current,table.id));if(n===generation.current){setLeases(value);setReady(true);setError('');}return value;}catch(e){if(n===generation.current){setError(e.message);setReady(false);}throw e;}},[table.id]);
  const call=async(c)=>unwrap(await service.lease(current.current,{tableId:table.id,...c}));
  const acquire=async(row,kind,col,datasetFilter)=>{if(offline||!navigator.onLine)throw Error('Disconnected: writes paused.');if(kind==='edit'){
    // Recover from a reload that left an edit lease but no editor. Only this exact
    // tab/actor can release the prior token; a competing tab cannot take it.
    const previous=(await refresh()).find(l=>l.rowId===row.id&&l.kind==='edit'&&ownsLease(l,auth)&&!active.current.has(l.id));
    if(previous)await call({...previous,action:'release'});
  }const token=crypto.randomUUID();const result=await call({action:'acquire',kind,rowId:row.id,token,cellId:col?.cellId,datasetFilter});active.current.set(result.lease.id,result.lease);await refresh().catch(()=>{});return result;};
  const release=async l=>{if(!l)return;active.current.delete(l.id);await call({...l,action:'release'});await refresh().catch(()=>{});};
  useEffect(()=>{let stopped=false;const tick=async()=>{if(!navigator.onLine||offline){setReady(false);return;}try{const ls=await refresh();if(stopped)return;for(const l of ls.filter(l=>ownsLease(l,auth))){if(l.kind==='edit'&&!active.current.has(l.id))continue;if(l.expiresAt-Date.now()> (l.kind==='edit'?40000:240000))continue;try{const r=await call({...l,action:'renew'});active.current.set(l.id,r.lease);}catch{active.current.delete(l.id);}}}catch{}};tick();const timer=setInterval(tick,2500);const off=subscribeLive(e=>{if(e.kind==='leases'&&scopedEvent(e,table.teamId,table.id)&&!offline)refresh().catch(()=>{});});const online=()=>{setNetworkOffline(!navigator.onLine);};online();window.addEventListener('online',online);window.addEventListener('offline',online);return()=>{stopped=true;generation.current++;clearInterval(timer);off();window.removeEventListener('online',online);window.removeEventListener('offline',online);};},[ctx.user.id,ctx.sessionId,table.id,table.teamId,offline,refresh]);
  const own=leases.find(l=>l.kind==='reservation'&&ownsLease(l,auth));
  const blocked=id=>leases.some(l=>l.rowId===id&&!ownsLease(l,auth));
  return {leases,error,ready,offline,simulated,setOffline,refresh,acquire,release,own,blocked,auth,next:(ids,id,ls)=>nextAvailable(ids,id,ls,auth,Date.now())};
}
