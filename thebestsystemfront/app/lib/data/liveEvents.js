// Demo-only invalidation transport. No row IDs, values, filters, lease tokens or actor names cross it.
// Every consumer re-reads authoritative storage; an event is only a wake-up hint.
export const LIVE_CHANNEL='ops-live-v1';
export function scopedEvent(event,teamId,tableId){
  return !!event && (event.kind==='org' ||
    ['rows','leases','view'].includes(event.kind) && event.teamId===teamId &&
    (event.kind!=='view'||event.tableId===tableId));
}
export function revisionChanged(old,next){return old===undefined||old!==next;}
const subscribers=new Set();
let channel,mode='normal',held=[];
function deliver(event){for(const fn of subscribers)try{fn(event);}catch{}}
function transport(){
  if(typeof window==='undefined'||typeof BroadcastChannel==='undefined')return null;
  if(!channel){try{channel=new BroadcastChannel(LIVE_CHANNEL);channel.onmessage=e=>deliver(e.data);}catch{return null;}}
  return channel;
}
export function subscribeLive(fn){subscribers.add(fn);transport();return()=>{subscribers.delete(fn);};}
export function publishLive(kind,teamId,tableId,revision){
  const event={kind,...(teamId?{teamId}:{}),...(tableId?{tableId}:{}),...(Number.isSafeInteger(revision)?{revision}:{})};
  deliver(event); // local commands never depend on broadcast delivery
  const ch=transport();
  if(mode==='drop')return;
  if(mode==='hold'){held.push(event);return;}
  try{ch?.postMessage(event);if(mode==='duplicate')ch?.postMessage(event);}catch{}
}
export function setEventFault(next){mode=next;}
export function flushHeldEvents(){const ch=transport();for(const event of held.reverse())try{ch?.postMessage(event);}catch{}held=[];mode='normal';}
// Coalesce hints, serialize refetches. Failed refreshes are retried on the next poll;
// never advance the seen revision until the fresh snapshot has been applied.
export function createRevisionWatcher({read,refresh,online=()=>true,onError=()=>{}}){
  let seen,active=false,queued=false,forced=false,closed=false;
  async function check(force=false){
    if(closed||!online())return;
    queued=true;forced||=force;
    if(active)return;
    active=true;
    try{
      while(queued&&!closed&&online()){
        queued=false;const must=forced;forced=false;
        const revision=await read();
        if(closed||!online())break;
        if(must||revisionChanged(seen,revision)){
          await refresh();
          if(closed||!online())break;
          seen=revision;
        }
      }
    }catch(e){seen=undefined;onError(e);}
    finally{active=false;}
  }
  return {check,close(){closed=true;},get seen(){return seen;}};
}
