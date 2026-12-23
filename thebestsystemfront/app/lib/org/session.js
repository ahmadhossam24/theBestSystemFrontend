"use client";
import {useEffect,useState,useSyncExternalStore} from 'react';
import {getOrgService} from './orgClient.js';
import {initializeDemoTab,currentTabId,readDemoActor,writeDemoActor} from './demoSession.js';
import {subscribeLive,publishLive} from '../data/liveEvents.js';
const EVT='ops-session-changed';
export const ORG_CHANGED='ops-org-changed';
const readId=()=>currentTabId()?readDemoActor():undefined;
const subscribe=cb=>{window.addEventListener(EVT,cb);return()=>window.removeEventListener(EVT,cb);};
export const setSessionUser=async id=>{await initializeDemoTab();writeDemoActor(id);window.dispatchEvent(new Event(EVT));};
export const notifyOrgChanged=()=>publishLive('org');
let bridge=false;
function startBridge(){if(!bridge){bridge=true;subscribeLive(e=>{if(e.kind==='org')window.dispatchEvent(new Event(ORG_CHANGED));});}}
export function useSession(){
  const userId=useSyncExternalStore(subscribe,readId,()=>undefined);
  const [state,setState]=useState({id:undefined,loading:true,user:null});
  useEffect(()=>{startBridge();initializeDemoTab().then(()=>window.dispatchEvent(new Event(EVT)));},[]);
  useEffect(()=>{
    let live=true,sequence=0;
    const refresh=async()=>{
      const n=++sequence;
      if(userId===undefined)return;
      if(!userId){setState({id:userId,loading:false,user:null});return;}
      try{
        const user=await getOrgService().getUser(userId);
        if(!live||n!==sequence||readId()!==userId)return;
        if(!user){setSessionUser(null);return;}
        setState(old=>old.id===userId&&JSON.stringify(old.user)===JSON.stringify(user)?old:{id:userId,loading:false,user});
      }catch{if(live&&n===sequence)setState({id:userId,loading:false,user:null});}
    };
    refresh();window.addEventListener(ORG_CHANGED,refresh);
    const timer=setInterval(refresh,5000); // missed org invalidation fallback
    return()=>{live=false;clearInterval(timer);window.removeEventListener(ORG_CHANGED,refresh);};
  },[userId]);
  return {loading:userId===undefined||state.id!==userId||state.loading,user:state.id===userId?state.user:null,signIn:setSessionUser,signOut:()=>setSessionUser(null)};
}
