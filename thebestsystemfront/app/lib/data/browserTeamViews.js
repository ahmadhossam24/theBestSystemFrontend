import {publishLive} from './liveEvents.js';
import {isSimulatedOffline} from './browserTableService.js';
import {createTeamViewRepo} from './teamViewRepo.js';
import {createTeamViewService} from './teamViewService.js';
import {getOrgService} from '../org/orgClient.js';
import {browserTableService} from './browserTableService.js';
// Lazy repository creation avoids accessing IndexedDB during Next.js prerender.
const lazy={};let repo;
for(const method of ['read','change','audit'])lazy[method]=(...args)=>(repo??=createTeamViewRepo())[method](...args);
const inner=createTeamViewService(lazy,(ctx,id)=>browserTableService.query(ctx,id),{agentOptions:async(ctx,teamId)=>{const r=await getOrgService().listAgents(ctx.user.id,teamId);return r.ok?r.value.map(a=>a.username):[];}});

inner.subscribe(e=>publishLive('view',e.teamId,e.tableId,e.revision));
export const browserTeamViews={...inner,async change(context,...args){
  if(isSimulatedOffline()||globalThis.navigator?.onLine===false)return {ok:false,message:'Disconnected: writes paused.'};
  const ctx=typeof context==='function'?context():context;
  try{await ctx?.validateLive?.();ctx?.validateStored?.();}catch(e){return {ok:false,message:e.message};}
  if(typeof context==='function'&&context()!==ctx)return {ok:false,message:'Access or settings changed. Review and retry.'};
  return inner.change(context,...args);
}};
