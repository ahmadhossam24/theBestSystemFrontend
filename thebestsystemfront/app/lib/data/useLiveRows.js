"use client";
import {useEffect,useRef} from 'react';
import {createRevisionWatcher,scopedEvent,subscribeLive} from './liveEvents.js';
import {readLiveRevision} from './db.js';
import {isSimulatedOffline} from './browserTableService.js';
export const onlineDemo=()=>!isSimulatedOffline()&&globalThis.navigator?.onLine!==false;
export function useLiveRows(teamId,tableId,refresh){
  const latest=useRef(refresh);latest.current=refresh;
  useEffect(()=>{
    const watcher=createRevisionWatcher({read:()=>readLiveRevision(teamId,'rows'),refresh:()=>latest.current(false),online:onlineDemo});
    const off=subscribeLive(e=>{if(e.kind==='rows'&&scopedEvent(e,teamId,tableId))watcher.check();});
    const poll=setInterval(()=>watcher.check(),2500);
    const reconnect=()=>{if(onlineDemo())watcher.check(true);};
    window.addEventListener('online',reconnect);window.addEventListener('ops-connection-changed',reconnect);
    window.addEventListener('focus',reconnect);
    watcher.check(true);
    return()=>{watcher.close();off();clearInterval(poll);window.removeEventListener('online',reconnect);window.removeEventListener('ops-connection-changed',reconnect);window.removeEventListener('focus',reconnect);};
  },[teamId,tableId]);
}
