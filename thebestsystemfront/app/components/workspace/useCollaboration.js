"use client";
import {useEffect,useRef,useState,useCallback} from 'react';
import {browserTableService as service,setSimulatedOffline,isSimulatedOffline} from '../../lib/data/browserTableService.js';
import {unwrap} from '../../lib/data/tableService.js';
import {ownsLease,nextAvailable} from '../../lib/data/collaboration.js';
// In-memory per document, not localStorage (which would share ownership across tabs).
let tabSession;
export function sessionId(){return tabSession??=globalThis.crypto.randomUUID();}
export function useCollaboration(ctx,table,rows){
  const [leases,setLeases]=useState([]),[error,setError]=useState(''),[ready,setReady]=useState(false),[simulated,setSimulated]=useState(isSimulatedOffline),[networkOffline,setNetworkOffline]=useState(false);
  const offline=simulated||networkOffline;const setOffline=v=>{setSimulatedOffline(v);setSimulated(v);};
  const current=useRef(ctx);current.current=ctx;
  const active=useRef(new Map());const generation=useRef(0);
  const auth={actorId:ctx.user.id,sessionId:ctx.sessionId};
  const refresh=useCallback(async()=>{const n=++generation.current;try{const value=unwrap(await service.leases(current.current,table.id));if(n===generation.current){setLeases(value);setReady(true);setError('');}return value;}catch(e){if(n===generation.current){setError(e.message);setReady(false);}throw e;}},[table.id]);
  const call=async(c)=>unwrap(await service.lease(current.current,{tableId:table.id,...c}));
  const acquire=async(row,kind,col,datasetFilter)=>{if(offline||!navigator.onLine)throw Error('Disconnected: writes paused.');const token=crypto.randomUUID();const result=await call({action:'acquire',kind,rowId:row.id,token,cellId:col?.cellId,datasetFilter});active.current.set(result.lease.id,result.lease);await refresh().catch(()=>{});return result;};
  const release=async l=>{if(!l)return;await call({...l,action:'release'});active.current.delete(l.id);await refresh().catch(()=>{});};
  useEffect(()=>{let stopped=false;const tick=async()=>{if(!navigator.onLine||offline)return;try{const ls=await refresh();if(stopped)return;for(const l of ls.filter(l=>ownsLease(l,auth))){if(l.kind==='edit'&&!active.current.has(l.id))continue;if(l.expiresAt-Date.now()> (l.kind==='edit'?40000:240000))continue;try{const r=await call({...l,action:'renew'});active.current.set(l.id,r.lease);}catch{active.current.delete(l.id);}}}catch{}};tick();const timer=setInterval(tick,5000);const online=()=>{setNetworkOffline(!navigator.onLine);};online();window.addEventListener('online',online);window.addEventListener('offline',online);return()=>{stopped=true;generation.current++;clearInterval(timer);window.removeEventListener('online',online);window.removeEventListener('offline',online);};},[ctx.user.id,ctx.sessionId,table.id,offline,refresh]);
  const own=leases.find(l=>l.kind==='reservation'&&ownsLease(l,auth));
  const blocked=id=>leases.some(l=>l.rowId===id&&!ownsLease(l,auth));
  return {leases,error,ready,offline,simulated,setOffline,refresh,acquire,release,own,blocked,auth,next:(ids,id,ls)=>nextAvailable(ids,id,ls,auth,Date.now())};
}
