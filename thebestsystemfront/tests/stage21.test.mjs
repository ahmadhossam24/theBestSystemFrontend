import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import * as db from './stage21-app/lib/data/db.js';
import {browserTableService as svc,setSimulatedOffline} from './stage21-app/lib/data/browserTableService.js';
import {unwrap,createTableService,openTable,displayColumns} from './stage21-app/lib/data/tableService.js';
import {emptyPerms,setModes} from './stage21-app/lib/data/agentPerms.js';
import {versionOf,ownsLease} from './stage21-app/lib/data/collaboration.js';
import {subscribeLive,scopedEvent,createRevisionWatcher} from './stage21-app/lib/data/liveEvents.js';
import {selectTabId,TAB_KEY} from './stage21-app/lib/org/demoSession.js';
import {readDraft,storeDraft,reviewDraft} from './stage21-app/workspace/recoveryDrafts.js';
import {workingSnapshot} from './stage21-app/workspace/viewStability.js';
import {stableEditingRows,evaluateTeamView,projectTeamView} from './stage21-app/lib/data/teamViews.js';
import {createTeamViewRepo} from './stage21-app/lib/data/teamViewRepo.js';
import {createTeamViewService} from './stage21-app/lib/data/teamViewService.js';
import {TRASH_ID} from './stage21-app/lib/data/lifecycle.js';
const columns=['name','contactPhone','agent','uploadDate','feedback'].map(key=>({key,label:key,origin:'fixed',type:key==='uploadDate'?'date':key==='feedback'?'choices':'text',readOnly:key==='uploadDate',options:key==='feedback'?['Accepted','No Answer']:[]}));
const d={id:'d',name:'Dataset',tableType:'dataset',teamId:'t',columns},g={...d,id:'g',name:'General',tableType:'general'},x={...d,id:'x',teamId:'other'};
const tables=[d,g,x],teams=[{id:'t'},{id:'other'}];
const ctx=(id,tab=id,role='superAgent',teamId='t')=>({user:{id,role,teamId,displayName:id},sessionId:tab,tables,teams,perms:emptyPerms(),globalsByTeam:{}});
const admin=ctx('admin','admin','teamAdmin'),a=ctx('a','tab-a'),b=ctx('b','tab-b'),other=ctx('other','other','superAgent','other');
const events=[],unsubscribe=subscribeLive(e=>events.push(e));
let count=0,seq=0;
const check=async(name,fn)=>{await fn();count++;console.log('PASS',name);};
const acquire=(actor,row,kind='edit',tableId='d')=>svc.lease(actor,{action:'acquire',kind,tableId,rowId:row.id,cellId:'name',token:'k'+(++seq)});
const release=(actor,l,tableId='d')=>svc.lease(actor,{...l,action:'release',tableId}).then(unwrap);
const edit=(actor,l,value,opts={})=>svc.mutate(actor,{type:'edit',tableId:'d',rowId:l.row.id,cellId:'name',expectedVersion:versionOf(l.row),token:l.lease.token,value,...opts});
const rev=()=>db.readLiveRevision('t','rows');
const leaseRev=()=>db.readLiveRevision('t','leases');
const memory=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};};
let r1,r2;
await check('v5 upgrade adds revisions; import notification follows committed row and history',async()=>{
  const oldReq=indexedDB.open('ops-data-v1',4);
  oldReq.onupgradeneeded=()=>{const q=oldReq.result;const s=q.createObjectStore('rows',{keyPath:'id'});for(const [k,v] of [['byDataset','datasetTableId'],['byGeneral','generalTableId'],['bySample','sample']])s.createIndex(k,v);s.createIndex('byTeamNumber',['teamId','rowNumber'],{unique:true});q.createObjectStore('history',{keyPath:'id'}).createIndex('byRow','rowId');q.createObjectStore('rowSequences',{keyPath:'teamId'});q.createObjectStore('uploadBatches',{keyPath:'id'});q.createObjectStore('leases',{keyPath:'id'});};
  const old=await new Promise((resolve,reject)=>{oldReq.onsuccess=()=>resolve(oldReq.result);oldReq.onerror=reject;});
  const tx=old.transaction(['rows','history','leases','rowSequences'],'readwrite');
  tx.objectStore('rows').put({id:'old-v4',teamId:'old-team',rowNumber:42,values:{name:'retained'},version:3});
  tx.objectStore('rowSequences').put({teamId:'old-team',highWater:42});
  tx.objectStore('history').put({id:'old-event',rowId:'old-v4',at:new Date().toISOString()});
  tx.objectStore('leases').put({id:'old-lease',rowId:'old-v4',actorId:'old-agent',sessionId:'old-tab',token:'old-token',teamId:'old-team',kind:'reservation',expiresAt:Date.now()+300000});
  await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=reject;});old.close();
  assert.equal((await db.openDb()).version,5);assert((await db.openDb()).objectStoreNames.contains('revisions'));assert.equal((await db.getRow('old-v4')).rowNumber,42);assert.equal((await db.getHistory('old-v4'))[0].id,'old-event');assert((await db.getLeases()).some(l=>l.id==='old-lease'));
  const before=await rev();[r1,r2]=unwrap(await svc.mutate(admin,{type:'import',tableId:'d',fileName:'s21.xlsx',submissionId:'s21batch',records:[{values:{name:'First',feedback:'Accepted'}},{values:{name:'Second',feedback:'No Answer'}}]})).rows;
  assert.notEqual(await rev(),before);assert.equal((await db.getHistory(r1.id)).length,1);assert(events.some(e=>e.kind==='rows'&&e.teamId==='t'));assert(!JSON.stringify(events).includes('First'));
});
await check('row events scoped to team, publication to table, no sensitive event payload',()=>{
  assert(scopedEvent({kind:'rows',teamId:'t'},'t','d'));assert(scopedEvent({kind:'rows',teamId:'t'},'t','g'));
  assert(!scopedEvent({kind:'rows',teamId:'t'},'other','x'));assert(!scopedEvent({kind:'view',teamId:'t',tableId:'g'},'t','d'));assert(!scopedEvent({kind:'unknown',teamId:'t'},'t','d'));
});
await check('reload preserves tab identity; newly navigated cloned session receives new owner',()=>{
  const s=memory();const first=selectTabId(s,'navigate',()=> 'first');assert.equal(selectTabId(s,'reload',()=> 'not-used'),first);
  assert.equal(selectTabId(s,'back_forward',()=> 'not-used'),first);assert.equal(selectTabId(s,'navigate',()=> 'second'),'second');assert.equal(s.getItem(TAB_KEY),'second');
});
await check('refresh resumes reservation, separate same-account tab cannot release or reserve another row',async()=>{
  const l=unwrap(await acquire(a,r1,'reservation')).lease;
  const same=ctx('a','tab-a'),newTab=ctx('a','new');
  const own=unwrap(await svc.leases(same,'d')).find(v=>v.id===l.id);
  assert(ownsLease(own,{actorId:'a',sessionId:'tab-a'}));assert.equal(own.token,l.token);assert.equal(own.rowNumber,r1.rowNumber);
  assert.equal((await svc.lease(newTab,{...l,tableId:'d',action:'release'})).ok,false);assert.equal((await acquire(newTab,r2,'reservation')).ok,false);
  assert.equal(unwrap(await svc.leases(b,'d')).find(v=>v.id===l.id).token,undefined);assert.deepEqual(unwrap(await svc.leases(other,'x')),[]);
  await release(same,own);
});
await check('lease-only changes advance lease revision, not row revision',async()=>{
  const rows=await rev(),leases=await leaseRev(),l=unwrap(await acquire(a,r1)).lease;assert.notEqual(await leaseRev(),leases);assert.equal(await rev(),rows);await release(a,l);assert.equal(await rev(),rows);
});
await check('aborted write and stale token do not emit row invalidation or advance revision',async()=>{
  const l=unwrap(await acquire(a,r1)),old=await rev(),n=events.filter(e=>e.kind==='rows').length;
  assert.equal((await edit(a,l,'bad',{token:'bad'})).ok,false);assert.equal(await rev(),old);assert.equal(events.filter(e=>e.kind==='rows').length,n);await release(a,l.lease);
});
await check('independent service commit observed in source and destination via authoritative revision',async()=>{
  const transfer={type:'transfer',tableId:'d',ids:[r1.id],targetId:'g'};
  unwrap(await svc.mutate(admin,{...transfer,previewToken:unwrap(await svc.previewTransfer(admin,transfer)).token}));
  const before=await rev(),l=unwrap(await acquire(a,r1));unwrap(await edit(a,l,'Live change'));await release(a,l.lease);
  assert.notEqual(await rev(),before);assert.equal(unwrap(await svc.query(b,'d')).find(r=>r.id===r1.id).values.name,'Live change');assert.equal(unwrap(await svc.query(b,'g'))[0].values.name,'Live change');
});
await check('duplicate/reordered hints do not replay or overwrite snapshots; missed event caught by revision poll',async()=>{
  let refreshes=0,snapshot,online=true;
  const watcher=createRevisionWatcher({read:rev,online:()=>online,refresh:async()=>{refreshes++;snapshot=unwrap(await svc.query(b,'d'));}});
  await watcher.check();const initial=refreshes;await watcher.check();await watcher.check();assert.equal(refreshes,initial);
  online=false;const l=unwrap(await acquire(a,r1));unwrap(await edit(a,l,'After missed event'));await release(a,l.lease);await watcher.check();assert.equal(refreshes,initial);
  online=true;await watcher.check();assert.equal(refreshes,initial+1);assert.equal(snapshot.find(r=>r.id===r1.id).values.name,'After missed event');
  // A stale/reversed hint cannot supply a value; the current revision is read instead.
  await watcher.check();await watcher.check();assert.equal(refreshes,initial+1);watcher.close();
});
await check('revision is not acknowledged after failed snapshot and reconnect forces fresh read',async()=>{
  let fail=true,calls=0;
  const w=createRevisionWatcher({read:rev,refresh:async()=>{calls++;if(fail)throw Error('offline');}});
  await w.check();assert.equal(w.seen,undefined);fail=false;await w.check();assert.equal(w.seen,await rev());await w.check(true);assert.equal(calls,3);w.close();
});
await check('in-flight hints coalesce and converge on latest revision',async()=>{
  let revision='1',release,first=true,seen=[];
  const w=createRevisionWatcher({read:async()=>revision,refresh:async()=>{seen.push(revision);if(first){first=false;await new Promise(r=>release=r);}}});
  const p=w.check();while(!release)await Promise.resolve();revision='2';await w.check();await w.check();release();await p;
  assert.deepEqual(seen,['1','2']);assert.equal(w.seen,'2');w.close();
});
await check('offline writes do not change rows; retained draft has no automatic replay',async()=>{
  const draftStore=memory(),l=unwrap(await acquire(a,r2)),before=await db.getRow(r2.id);
  storeDraft(draftStore,'a','d','tab-a',{rowId:r2.id,cellId:'name',version:versionOf(before),original:before.values.name,value:'Draft'});
  setSimulatedOffline(true);try{assert.equal((await edit(a,l,'Draft')).code,'disconnected');}finally{setSimulatedOffline(false);}
  assert.deepEqual(await db.getRow(r2.id),before);assert.equal(readDraft(draftStore,'a','d','tab-a').value,'Draft');await release(a,l.lease);
  const second=unwrap(await acquire(b,r2));unwrap(await edit(b,second,'New stored value'));await release(b,second.lease);
  const saved=readDraft(draftStore,'a','d','tab-a'),data=unwrap(await svc.query(a,'d')),cols=displayColumns(openTable(a,'d'),'');
  assert(reviewDraft(saved,data,cols,()=>true,versionOf).changed);assert.equal((await db.getRow(r2.id)).values.name,'New stored value');
  assert.equal(readDraft(draftStore,'b','d','tab-a'),null);assert.equal(readDraft(draftStore,'a','d','new-tab'),null);
  assert.equal(reviewDraft(saved,data,cols,()=>false,versionOf),null);assert.equal(reviewDraft(saved,[],cols,()=>true,versionOf),null);
  storeDraft(draftStore,'a','d','tab-a',null);assert.equal(readDraft(draftStore,'a','d','tab-a'),null);
});
await check('published revision updates without overriding personal view; work snapshot invalidates on explicit navigation or access change',async()=>{
  const repo=createTeamViewRepo(indexedDB,'test-stage21-views'),views=createTeamViewService(repo,(c,id)=>svc.query(c,id));
  const draft={name:'Focus',instruction:'Call these',mode:'focus',datasetFilter:'',search:'',filters:{feedback:'Accepted'},sort:{cellId:'@rowNumber',direction:'asc'}};
  const first=unwrap(await views.change(admin,'d',{expectedRevision:0,draft}));assert.equal(first.revision,1);
  const scope=openTable(a,'d'),rs=unwrap(await svc.query(a,'d')),cols=displayColumns(scope,'');
  const old=evaluateTeamView(rs,cols,tables,first.active,d);assert.deepEqual(old.map(r=>r.id),[r1.id]);
  const snapshot={manualKey:'team-user-filter-v1',ids:old.map(r=>r.id),teamMode:true,published:first};
  const second=unwrap(await views.change(admin,'d',{expectedRevision:1,draft:{...draft,filters:{feedback:'No Answer'}}}));
  const observed=unwrap(await views.read(a,'d'));assert.equal(observed.revision,2);assert.equal(second.revision,2);
  const next=evaluateTeamView(rs,cols,tables,observed.active,d);assert.deepEqual(next.map(r=>r.id),[r2.id]);
  assert.deepEqual(stableEditingRows(next,rs,workingSnapshot(null,snapshot,snapshot.manualKey).ids).map(r=>r.id),[r1.id]);
  assert.equal(workingSnapshot(null,snapshot,'personal-user-filter-v2'),null);
  assert.equal(workingSnapshot(null,snapshot,'team-access-v2'),null);
  assert.deepEqual(stableEditingRows(next,rs.filter(r=>r.id!==r1.id),snapshot.ids),[]);
  assert.equal(unwrap(await views.read(b,'d')).revision,2);
  const cleared=unwrap(await views.change(admin,'d',{expectedRevision:2,clear:true}));assert.equal(cleared.status,'none');
});
await check('archive, restore and Trash advance shared revision without deleting dataset history',async()=>{
  let before=await rev();const archive={type:'archiveRows',tableId:'d',ids:[r2.id]};
  unwrap(await svc.mutate(admin,{...archive,previewToken:unwrap(await svc.previewArchive(admin,archive)).token}));assert.notEqual(await rev(),before);assert(!unwrap(await svc.query(a,'d')).some(r=>r.id===r2.id));
  before=await rev();const restore={type:'restoreRows',tableId:'d',ids:[r2.id]};unwrap(await svc.mutate(admin,{...restore,previewToken:unwrap(await svc.previewArchive(admin,restore)).token}));assert.notEqual(await rev(),before);
  before=await rev();const trash={type:'transfer',tableId:'g',ids:[r1.id],targetId:TRASH_ID};unwrap(await svc.mutate(admin,{...trash,previewToken:unwrap(await svc.previewTransfer(admin,trash)).token}));assert.notEqual(await rev(),before);assert.equal(unwrap(await svc.query(a,'g')).length,0);assert(unwrap(await svc.query(a,'d')).some(r=>r.id===r1.id));
});
await check('fresh actor validation rejects revoked access before lease and mutation',async()=>{
  const invalid={...a,validateLive:async()=>{throw Error('Access revoked');}};
  assert.equal((await acquire(invalid,r2)).code,'forbidden');const l=unwrap(await acquire(a,r2));
  assert.equal((await edit(invalid,l,'bad')).code,'forbidden');await release(a,l.lease);
});
unsubscribe();console.log(count+' Stage 21 checks passed');
