import {createTeamViewRepo} from './teamViewRepo.js';
import {createTeamViewService} from './teamViewService.js';
import {getOrgService} from '../org/orgClient.js';
import {browserTableService} from './browserTableService.js';
// Lazy repository creation avoids accessing IndexedDB during Next.js prerender.
const lazy={};let repo;
for(const method of ['read','change','audit'])lazy[method]=(...args)=>(repo??=createTeamViewRepo())[method](...args);
export const browserTeamViews=createTeamViewService(lazy,(ctx,id)=>browserTableService.query(ctx,id),{agentOptions:async(ctx,teamId)=>{const r=await getOrgService().listAgents(ctx.user.id,teamId);return r.ok?r.value.map(a=>a.username):[];}});
