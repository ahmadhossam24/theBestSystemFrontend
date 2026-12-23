import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import * as db from './stage22-app/lib/data/db.js';
import {browserTableService as svc} from './stage22-app/lib/data/browserTableService.js';
import {openTable,displayColumns,projectCells,unwrap,createTableService} from './stage22-app/lib/data/tableService.js';
import {emptyPerms,setModes} from './stage22-app/lib/data/agentPerms.js';
import {planImport,convertRows} from './stage22-app/lib/data/xlsxImport.js';
import {versionOf,nextAvailable} from './stage22-app/lib/data/collaboration.js';
import {activeWindow,activeMembership,TRASH_ID} from './stage22-app/lib/data/lifecycle.js';
import {evaluateTeamView,stableEditingRows} from './stage22-app/lib/data/teamViews.js';
import {createTeamViewRepo} from './stage22-app/lib/data/teamViewRepo.js';
import {createTeamViewService} from './stage22-app/lib/data/teamViewService.js';
import {matchingRows,sortRows,paginateRows} from './stage22-app/lib/data/tableView.js';
import {toTSV} from './stage22-app/workspace/gridLogic.js';
import {headers,pilotRows} from './stage22-fixture.mjs';

const size=Number(process.argv[2]),actorCount=Number(process.argv[3]);
const viewOnly=process.argv.includes('--view-only');
const columns=[
  ['name','Name','text'],['contactPhone','Contact phone','text'],['agent','Agent','choices'],
  ['feedback','Feedback','choices'],['agentNotes','Agent notes','text'],['uploadDate','Upload date','date']
].map(([key,label,type])=>({key,label,type,origin:'fixed',fixed:true,readOnly:key==='uploadDate',options:key==='feedback'?['Accept','No Answer','Next time']:key==='agent'?Array.from({length:actorCount},(_,i)=>'Agent '+(i+1)):[]}));
const d={id:'d',name:'Daily dataset',tableType:'dataset',teamId:'t',columns};
const g={...d,id:'g',name:'General',tableType:'general'},g2={...g,id:'g2',name:'General 2'},other={...d,id:'other',teamId:'other'};
const tables=[d,g,g2,other],teams=[{id:'t'},{id:'other'}];
let perms=emptyPerms();
for(const t of [d,g,g2])perms=setModes(perms,{kind:'default',teamId:'t'},t.id,{agent:'edit',feedback:'edit',agentNotes:'hidden',name:'read',contactPhone:'read'});
const actor=(id,role='agent',teamId='t',displayName=id)=>({user:{id,role,teamId,displayName},sessionId:'tab-'+id,tables,teams,perms,globalsByTeam:{}});
const admin=actor('admin','teamAdmin'),agents=Array.from({length:actorCount},(_,i)=>actor('a'+i,'agent','t','Agent '+(i+1)));
const a=agents[0],b=agents[1],foreign=actor('foreign','agent','other');
const cols=displayColumns(openTable(a,'d'),null),adminCols=displayColumns(openTable(admin,'d'),null);
const records=convertRows(pilotRows(size),planImport(headers,adminCols)).records;
const date=new Date().toISOString();
let checks=0;
async function check(label,fn){await fn();checks++;console.log('PASS',label);}
async function time(label,fn){const t=performance.now(),v=await fn();console.log('MEASURE',label,(performance.now()-t).toFixed(1),'ms');return v;}
function bench(label,fn){
  fn(); // warm one run
  const samples=[];
  for(let i=0;i<5;i++){const t=performance.now();fn();samples.push(performance.now()-t);}
  samples.sort((a,b)=>a-b);console.log('MEASURE',label,'min/median/max',...[samples[0],samples[2],samples[4]].map(x=>x.toFixed(1)),'ms');
}
const draft={name:'Call first',instruction:'Synthetic calling priority',mode:'prioritize',datasetFilter:'',search:'',searchCells:[],filters:{feedback:'Accept'},sort:{cellId:'@rowNumber',direction:'asc'}};
function viewBenches(rows){
  bench('personal search + choice filter + sort + page',()=>{const filtered=matchingRows(rows,cols,tables,{search:'PILOT Customer',filters:{feedback:'Accept'}});const sorted=sortRows(filtered,cols,tables,draft.sort);assert.equal(paginateRows(sorted,1,50).pageRows.length,50);assert.equal(sorted.length,size/4);});
  bench('team Prioritize + page',()=>{const v=evaluateTeamView(rows,cols,tables,draft,d);assert.equal(v.length,size);assert(v.slice(0,size/4).every(r=>r.values.feedback==='Accept'));assert.equal(paginateRows(v,1,100).pageRows.length,100);});
  bench('team Focus + page',()=>{const v=evaluateTeamView(rows,cols,tables,{...draft,mode:'focus'},d);assert.equal(v.length,size/4);});
}
console.log('=== Synthetic Stage 22',size,'rows,',actorCount,'agents ===');
assert.equal(records.length,size);
if(viewOnly){
  viewBenches(records.map((r,i)=>({...r,id:'r'+i,rowNumber:i+1,teamId:'t',datasetTableId:'d',createdAt:date})));
  process.exit(0);
}
let rows;
await check('spreadsheet header conversion, duplicate warnings and atomic numbered import',async()=>{
  assert.equal(records[0].values.contactPhone,records[1].values.contactPhone);
  assert.equal(unwrap(await svc.duplicatePreview(admin,'d',records)).within,2);
  rows=(await time('import batch (fake IndexedDB)',async()=>unwrap(await svc.mutate(admin,{type:'import',tableId:'d',records,fileName:'pilot.xlsx',submissionId:'pilot-main'})))).rows;
  assert.equal(rows.length,size);assert.equal(new Set(rows.map(r=>r.rowNumber)).size,size);
  assert.deepEqual([rows[0].rowNumber,rows.at(-1).rowNumber],[1,size]);
  assert.equal((await db.getHistory(rows[0].id)).length,1);
});
await check('authoritative query and view computation at target row count',async()=>{
  rows=await time('query (fake IndexedDB + date scope)',async()=>unwrap(await svc.query(a,'d')));
  assert.equal(rows.length,size);viewBenches(rows);
  assert.equal(unwrap(await svc.findRow(a,'d',size,'t')).rowNumber,size);
});
const independent=()=>createTableService({queryRows:db.getRowsForTable,getRow:db.getRow,getHistory:db.getHistory,commit:db.putRows,getRowByNumber:db.getRowByNumber,batchSnapshot:db.getBatchSnapshot,teamRows:db.teamRowsForDuplicates,commitArchive:db.commitBatchMutation,lease:db.changeLease,leases:db.getLeases});
const clients=agents.map(independent);
const byNum=new Map(rows.map(r=>[r.rowNumber,r]));
const row1=byNum.get(1),row2=byNum.get(2);
let seq=0;
const lease=(client,who,r,kind='reservation',cellId='agent')=>client.lease(who,{action:'acquire',kind,tableId:'d',rowId:r.id,cellId,token:'token-'+(++seq)});
const release=(client,who,l)=>client.lease(who,{...l,tableId:'d',action:'release'}).then(unwrap);
const write=async(client,who,r,res,cellId,value)=>{
  const lock=unwrap(await lease(client,who,r,'edit',cellId));
  unwrap(await client.mutate(who,{type:'edit',tableId:'d',rowId:r.id,cellId,value,expectedVersion:versionOf(lock.row),token:lock.lease.token,reservationToken:res?.token}));
  await release(client,who,lock.lease);
};
await check('all actors race for one row, one winner; ownership tokens never exposed to peers',async()=>{
  const outcomes=await time('same-row reservation race',()=>Promise.all(clients.map((c,i)=>lease(c,agents[i],row1))));
  assert.equal(outcomes.filter(x=>x.ok).length,1);
  const winner=outcomes.findIndex(x=>x.ok),l=unwrap(outcomes[winner]).lease,peer=(winner+1)%actorCount;
  assert.equal(unwrap(await clients[peer].leases(agents[peer],'d')).find(x=>x.id===l.id).token,undefined);
  assert.equal((await lease(clients[winner],agents[winner],row2)).ok,false);
  assert.equal((await clients[peer].lease(agents[peer],{...l,tableId:'d',action:'release'})).ok,false);
  await release(clients[winner],agents[winner],l);
});
await check('independent actors reserve distinct IDs, even same phone, copy, manually assign, save feedback, release and select next',async()=>{
  const reserved=await time('distinct-row concurrent reservations',async()=>Promise.all(clients.map(async(c,i)=>unwrap(await lease(c,agents[i],byNum.get(i+1))).lease)));
  assert.equal((await db.getRow(row1.id)).values.agent??'','');
  assert.equal((await db.getRow(row2.id)).values.contactPhone,row1.values.contactPhone);
  await time('all agents complete two locked edits and release',()=>Promise.all(clients.map(async(c,i)=>{
    const r=byNum.get(i+1),who=agents[i],res=reserved[i];
    assert.equal(toTSV(projectCells(openTable(who,'d'),[r],null,['contactPhone'])),r.values.contactPhone);
    await write(c,who,r,res,'agent',who.user.displayName);
    await write(c,who,r,res,'feedback','No Answer');
    await release(c,who,res);
  })));
  assert.equal((await db.getLeases()).length,0);
  for(let i=0;i<actorCount;i++){const r=await db.getRow(byNum.get(i+1).id);assert.equal(r.values.agent,agents[i].user.displayName);assert.equal(r.values.feedback,'No Answer');}
  const ids=Array.from({length:actorCount+1},(_,i)=>byNum.get(i+1).id);
  assert.equal(nextAvailable(ids,ids[0],[],{actorId:a.user.id,sessionId:a.sessionId},Date.now()),ids[1]);
});
await check('published Prioritize/Focus, conflict protected publication, personal search and working order stabilization',async()=>{
  const views=createTeamViewService(createTeamViewRepo(indexedDB,'pilot-views'),(ctx,id)=>svc.query(ctx,id));
  const first=unwrap(await views.change(admin,'d',{expectedRevision:0,draft}));
  const updated=unwrap(await svc.query(a,'d'));
  const order=evaluateTeamView(updated,cols,tables,first.active,d).map(r=>r.id);
  assert.equal(order.length,size);
  const second=unwrap(await views.change(admin,'d',{expectedRevision:1,draft:{...draft,mode:'focus'}}));
  assert.equal((await views.change(admin,'d',{expectedRevision:1,draft})).code,'conflict');
  const observed=unwrap(await views.read(a,'d'));assert.equal(observed.revision,second.revision);
  const focused=evaluateTeamView(updated,cols,tables,observed.active,d);
  assert(focused.length<size);assert(focused.every(r=>r.values.feedback==='Accept'));
  assert.deepEqual(stableEditingRows(focused,updated,order).map(r=>r.id),order);
  assert.equal(matchingRows(updated,cols,tables,{search:row1.values.name,filters:{}})[0].id,row1.id);
  assert.equal((await views.change(a,'d',{expectedRevision:2,clear:true})).ok,false);
});
const transfer=async(who,tableId,targetId,r)=>{
  const cmd={type:'transfer',tableId,targetId,ids:[r.id]},p=unwrap(await svc.previewTransfer(who,cmd));
  if(p.requiresConfirmation)assert.equal((await svc.mutate(who,cmd)).code,'conflict');
  unwrap(await svc.mutate(who,{...cmd,previewToken:p.token}));
};
const archive=async(type,ids)=>{
  const cmd={type,tableId:'d',ids},p=unwrap(await svc.previewArchive(admin,cmd));
  return unwrap(await svc.mutate(admin,{...cmd,previewToken:p.token}));
};
await check('agent transfers, retransfers, trashes and retransfers with history and identity intact',async()=>{
  await transfer(a,'d','g',row1);assert.equal(unwrap(await svc.query(a,'g'))[0].rowNumber,1);
  await transfer(a,'d','g2',row1);assert.equal(unwrap(await svc.query(a,'g')).length,0);
  await transfer(b,'g2',TRASH_ID,row1);assert.equal(unwrap(await svc.query(a,'g2')).length,0);
  await transfer(a,'d','g',row1);
  assert.equal((await db.getRow(row1.id)).rowNumber,1);assert.equal((await db.getRow(row1.id)).datasetTableId,'d');
  assert.equal(unwrap(await svc.query(b,'g'))[0].id,row1.id);
  assert((await db.getHistory(row1.id)).some(e=>e.type==='trash'&&e.actorId===b.user.id));
});
await check('archive blocks active work; selected and batch archive/restore preserve independent general membership',async()=>{
  const l=unwrap(await lease(svc,a,row1)).lease;
  assert.equal((await svc.previewArchive(admin,{type:'archiveRows',tableId:'d',ids:[row1.id]})).code,'locked');
  assert.equal((await svc.previewArchive(admin,{type:'archiveBatches',tableId:'d',ids:['pilot-main']})).code,'locked');
  await release(svc,a,l);
  await archive('archiveRows',[row1.id]);assert.equal(unwrap(await svc.query(a,'d')).length,size-1);assert.equal(unwrap(await svc.query(a,'g')).length,1);
  await archive('restoreRows',[row1.id]);assert.equal(unwrap(await svc.query(a,'d')).length,size);
  const extra=convertRows(pilotRows(10,size),planImport(headers,adminCols)).records;
  unwrap(await svc.mutate(admin,{type:'import',tableId:'d',fileName:'extra.xlsx',submissionId:'pilot-extra',records:extra}));
  assert.equal(unwrap(await svc.query(a,'d')).length,size+10);
  await archive('archiveBatches',['pilot-extra']);assert.equal(unwrap(await svc.query(a,'d')).length,size);
  await archive('restoreBatches',['pilot-extra']);assert.equal(unwrap(await svc.query(a,'d')).length,size+10);
  await time('archive full pilot batch (preview + commit)',()=>archive('archiveBatches',['pilot-main']));
  assert.equal(unwrap(await svc.query(a,'d')).length,10);assert.equal(unwrap(await svc.query(a,'g'))[0].rowNumber,1);
  await time('restore full pilot batch (preview + commit)',()=>archive('restoreBatches',['pilot-main']));
  assert.equal(unwrap(await svc.query(a,'d')).length,size+10);assert.equal((await db.getRow(row1.id)).rowNumber,1);
});
await check('role boundaries, clipboard projection, history and active-date calendar rollover',async()=>{
  assert.equal((await svc.query(foreign,'d')).code,'forbidden');
  assert.equal((await svc.historical(a,'d')).code,'forbidden');
  assert.equal((await svc.mutate(a,{type:'import',tableId:'d',records:[]})).code,'forbidden');
  assert.equal((await lease(svc,a,row1,'edit','name')).code,'forbidden');
  assert.deepEqual(projectCells(openTable(a,'d'),[row1],null,['agentNotes']),[[]]);
  const before=new Date('2026-12-31T21:59:59Z'),after=new Date('2026-12-31T22:00:00Z');
  assert.deepEqual(activeWindow(before),{from:'2026-11-01',until:'2027-01-01'});
  assert.deepEqual(activeWindow(after),{from:'2026-12-01',until:'2027-02-01'});
  const r={...row1,createdAt:'2026-11-15T00:00:00Z',generalTableId:'g',generalEnteredAt:'2026-12-15T00:00:00Z'};
  assert(activeMembership(r,d,before));assert(!activeMembership(r,d,after));assert(activeMembership(r,g,after));
});
console.log(checks+' Stage 22 scenario groups passed for '+size+' rows / '+actorCount+' agents');
