import {openTable,success,failure} from './tableService.js';
import {buildTeamView,projectTeamView} from './teamViews.js';
export function createTeamViewService(repo,queryRows,{now=()=>new Date(),agentOptions=async()=>[]}={}){
  const listeners=new Set();const notify=(e)=>{for(const fn of listeners)try{fn(e);}catch{}};
  const safe=async fn=>{try{return await fn();}catch(e){return failure('storage',e?.message||'Team view storage failed.');}};
  const forbidden=()=>failure('forbidden','Team view is not available.');
  return {
    subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},
    read(ctx,id){return safe(async()=>{const s=openTable(ctx,id);if(!s)return forbidden();return success(projectTeamView(ctx,s,await repo.read(s.table.teamId,id)));});},
    audit(ctx,id){return safe(async()=>{const s=openTable(ctx,id);if(!s?.caps.import)return forbidden();return success(await repo.audit(s.table.teamId,id));});},
    change(context,id,{expectedRevision,draft,clear=false}){return safe(async()=>{
      const get=()=>typeof context==='function'?context():context;let ctx=get(),s=ctx&&openTable(ctx,id);if(!s?.caps.import)return forbidden();
      if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0)return failure('invalid','Read the current revision before publishing.');
      let rows=[],agentNames=[];if(!clear){const q=await queryRows(ctx,id);if(!q.ok)return q;rows=q.value;if(draft?.filters?.agent&&draft.filters.agent!=='__empty__')agentNames=await agentOptions(ctx,s.table.teamId); }
      // Recheck current actor/schema after async validation input.
      const fresh=get();if(fresh!==ctx)return failure('conflict','Access or settings changed. Review and try again.');
      const built=clear?success(null):buildTeamView(ctx,s,draft,rows,agentNames);if(!built.ok)return built;
      ctx.validateStored?.();
      const result=await repo.change({teamId:s.table.teamId,tableId:id,expectedRevision,active:built.value,actor:{id:s.user.id,name:s.user.displayName||s.user.username||'Admin'},at:now().toISOString()});
      if(result.conflict)return failure('conflict','Another admin changed the team view. Refresh and review before replacing it.');
      if(!result.unchanged)notify({type:'teamViewChanged',teamId:s.table.teamId,tableId:id,revision:result.record.revision});
      return success(projectTeamView(ctx,s,result.record));
    });}
  };
}
