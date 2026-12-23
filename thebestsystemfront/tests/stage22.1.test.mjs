import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import * as db from './stage22-refinements-app/lib/data/db.js';
import {createTableService,unwrap} from './stage22-refinements-app/lib/data/tableService.js';
import {emptyPerms} from './stage22-refinements-app/lib/data/agentPerms.js';
import {TRASH_ID,transferToken} from './stage22-refinements-app/lib/data/lifecycle.js';
import {historicalAccess} from './stage22-refinements-app/lib/org/historicalAccess.js';
import {createOrgService} from './stage22-refinements-app/lib/org/orgService.js';
import {createMemoryRepo} from './stage22-refinements-app/lib/org/memoryRepo.js';
import {createIdbRepo} from './stage22-refinements-app/lib/org/idbRepo.js';
import {resolveScope,tableScopeMismatch} from './stage22-refinements-app/lib/org/scopeLogic.js';
import {THEMES,normalizeTheme,themeKey} from './stage22-refinements-app/lib/org/themePrefs.js';
let checks=0;const check=async(label,fn)=>{await fn();checks++;console.log('PASS',label);};
const grants={view:true,export:true},viewOnly={view:true,export:false},none={view:false,export:false};
const users=[{id:'D',role:'director'},{id:'B',role:'branchAdmin',branchId:'b'},{id:'A',role:'teamAdmin',teamId:'a',branchId:'b'},{id:'G',role:'agent',teamId:'a',branchId:'b'}].map(u=>({...u,username:u.id,usernameKey:u.id,displayName:u.id}));
for(const [name,repo] of [['memory',createMemoryRepo()],['IndexedDB',createIdbRepo()]]){
 await check(name+': director only grants, separate view/export, audit, revoke',async()=>{
  await repo.write([...users.map(put=>({store:'users',put})),{store:'branches',put:{id:'b',name:'Branch'}},{store:'branches',put:{id:'empty',name:'Empty'}},{store:'teams',put:{id:'a',branchId:'b',name:'Team'}},{store:'teams',put:{id:'a2',branchId:'b',name:'Team 2'}}]);
  const org=createOrgService(repo);
  assert.deepEqual(historicalAccess(await org.getUser('A')),none);assert.deepEqual(historicalAccess(await org.getUser('D')),grants);
  assert.equal((await org.setHistoricalAccess('B','A',grants)).code,'forbidden');
  assert.equal((await org.setHistoricalAccess('D','G',grants)).code,'forbidden');
  assert.equal((await org.setHistoricalAccess('D','A',{view:false,export:true})).code,'invalid');
  assert.deepEqual(unwrap(await org.setHistoricalAccess('D','A',viewOnly)).historicalAccess,viewOnly);
  assert.deepEqual(unwrap(await org.setHistoricalAccess('D','A',grants)).historicalAccess,grants);
  assert.deepEqual(unwrap(await org.setHistoricalAccess('D','A',none)).historicalAccess,none);
  assert.equal(unwrap(await org.listLog('D')).filter(l=>l.type==='user.historicalAccess').length,3);
  unwrap(await org.setHistoricalAccess('D','A',grants));
  assert.deepEqual(unwrap(await org.updateUser('D','A',{teamId:'a2'})).historicalAccess,none);
 });
}
const columns=[{key:'name',label:'Name',origin:'fixed',type:'text',options:[]}];
const table=(id,tableType,teamId='a')=>({id,name:id,tableType,teamId,columns});
const d=table('d','dataset'),g=table('g','general'),x=table('x','dataset','x');
const tables=[d,g,x],teams=[{id:'a',branchId:'b'},{id:'x',branchId:'other'}];
const ctx=(role='teamAdmin',access=none,teamId='a')=>({user:{id:role,role,teamId,displayName:role,historicalAccess:access},teams:role==='branchAdmin'?teams.filter(t=>t.branchId==='b'):teams,tables,perms:emptyPerms(),globalsByTeam:{}});
const a=ctx(),v=ctx('teamAdmin',viewOnly),full=ctx('teamAdmin',grants),director=ctx('director'),branch=ctx('branchAdmin');
let clock=new Date('2026-10-12T12:00:00Z');
const svc=createTableService({queryRows:db.getRowsForTable,getRow:db.getRow,getHistory:db.getHistory,commit:db.putRows,prepare:db.ensureRowNumbers,teamRows:db.teamRowsForDuplicates,batchSnapshot:db.getBatchSnapshot,commitArchive:db.commitBatchMutation},{now:()=>clock});
async function importRow(label,tableId,who=director){return unwrap(await svc.mutate(who,{type:'import',tableId,fileName:label,submissionId:label,records:[{values:{name:label}}]})).rows[0];}
async function trash(row){const c={type:'transfer',tableId:'g',targetId:TRASH_ID,ids:[row.id]};unwrap(await svc.mutate(director,{...c,previewToken:unwrap(await svc.previewTransfer(director,c)).token}));}
const old=await importRow('old','d'),oldTrash=await importRow('old-trash','g');
clock=new Date('2026-11-13T12:00:00Z');await trash(oldTrash);
clock=new Date('2026-12-14T12:00:00Z');
const current=await importRow('current','d'),recentTrash=await importRow('recent-trash','g');await trash(recentTrash);
const recentGeneral=await importRow('current-general','g');
await check('date scope defaults: director and granted admin only historical view; ordinary query remains active',async()=>{
 for(const who of [a,branch,ctx('agent',grants)])assert.equal((await svc.historical(who,'d',{})).code,'forbidden');
 assert.equal(unwrap(await svc.query(full,'d')).length,1);
 const h=unwrap(await svc.historical(v,'d',{}));assert.deepEqual(h.entries.map(r=>r.id),[old.id]);assert.equal(h.aoa,null);assert.equal(h.canExport,false);
 assert.equal(unwrap(await svc.historical(full,'d',{})).aoa.length,2);
 assert.equal(unwrap(await svc.historical(director,'d',{})).entries.length,1);
 assert.equal((await svc.historical(full,'x',{})).code,'forbidden');
});
await check('global export defaults active; all dates requires both grants; includes retained archived datasets',async()=>{
 for(const who of [a,branch,v])assert.equal((await svc.exportView(who,{tableId:'d',allDates:true})).code,'forbidden');
 assert.equal(unwrap(await svc.exportView(a,{tableId:'d'})).length,2);
 assert.equal(unwrap(await svc.exportView(full,{tableId:'d',allDates:true})).length,3);
 const cmd={type:'archiveRows',tableId:'d',ids:[old.id]},p=unwrap(await svc.previewArchive(full,cmd));unwrap(await svc.mutate(full,{...cmd,previewToken:p.token}));
 const exported=unwrap(await svc.exportView(director,{tableId:'d',allDates:true}));assert.equal(exported.length,3);assert.equal(exported[0].at(-1),'Dataset archive state');assert(exported.some(r=>r.at(-1)==='Archived'));
 assert.equal((await svc.history(a,'d',old.id)).code,'not_found');
 assert.equal((await svc.history(full,'d',old.id,{historical:true})).ok,true);
});
await check('restricted admins cannot enumerate or mutate old batches; current batch archive/restore permitted',async()=>{
 const snap=unwrap(await svc.batches(a,'d'));assert.deepEqual(snap.batches.map(b=>b.id),['current']);assert.deepEqual(snap.rows.map(r=>r.id),[current.id]);
 for(const c of [{type:'archiveBatches',ids:['old']},{type:'restoreRows',ids:[old.id]}]){
   const command={...c,tableId:'d'},preview=await svc.previewArchive(full,command);
   assert.equal((await svc.previewArchive(a,command)).ok,false);
   assert.equal((await svc.mutate(a,{...command,previewToken:preview.value?.token})).ok,false);
 }
 for(const type of ['archiveBatches','restoreBatches']){const c={type,ids:['current'],tableId:'d'},p=unwrap(await svc.previewArchive(a,c));unwrap(await svc.mutate(a,{...c,previewToken:p.token}));}
 assert.equal(unwrap(await svc.query(a,'d')).length,1);
});
await check('current Trash is manageable/exportable without grants; older or unknown membership is restricted',async()=>{
 const active=unwrap(await svc.historical(a,'g',{kind:'trash'}));assert.deepEqual(active.entries.map(r=>r.id),[recentTrash.id]);assert(active.canExport);
 assert.equal((await svc.historical(a,'g',{kind:'trash',includeHistorical:true})).code,'forbidden');
 const all=unwrap(await svc.historical(v,'g',{kind:'trash',includeHistorical:true}));assert.equal(all.entries.length,2);assert.equal(all.aoa,null);
 assert.equal((await svc.history(a,'g',oldTrash.id,{historical:true})).code,'not_found');
 const old=all.entries.find(r=>r.id===oldTrash.id);
 assert.equal((await svc.mutate(a,{type:'restoreTrash',tableId:'g',rowId:old.id,targetId:'g',previewToken:old.token})).code,'forbidden');
 const r=active.entries[0];unwrap(await svc.mutate(a,{type:'restoreTrash',tableId:'g',rowId:r.id,targetId:'g',previewToken:r.token}));
 assert.equal(unwrap(await svc.query(a,'g')).length,2);
});
await check('archive confirmation becomes invalid when date window rolls forward even with old valid token',async()=>{
 const c={type:'archiveRows',tableId:'d',ids:[current.id]},p=unwrap(await svc.previewArchive(a,c));
 clock=new Date('2027-02-01T12:00:00Z');assert.equal((await svc.mutate(a,{...c,previewToken:p.token})).ok,false);
 clock=new Date('2026-12-14T12:00:00Z');
});
await check('team scope routing detects stale table/history URL, never opens another team by matching name, supports empty branch',()=>{
 const branches=[{id:'b'},{id:'other'},{id:'empty'}],who={role:'director'};
 const select=resolveScope(who,branches,teams,{branchId:'other',teamId:'x'});
 assert(tableScopeMismatch('/tables/d',select,tables,teams));assert(tableScopeMismatch('/tables/d/history/row',select,tables,teams));
 assert(!tableScopeMismatch('/tables/x',select,tables,teams));assert(!tableScopeMismatch('/tables',select,tables,teams));
 assert.equal(resolveScope(who,branches,teams,{branchId:'empty',teamId:null}).teamId,null);
 assert(!tableScopeMismatch('/tables/x',{...select,locked:true},tables,teams));
});
await check('six distinct theme palettes; invalid preferences fall back; account-specific storage keys',()=>{
 assert.equal(THEMES.length,6);assert.equal(new Set(THEMES.map(t=>t.accent)).size,6);assert.equal(normalizeTheme('rose'),'rose');assert.equal(normalizeTheme('invalid'),'ocean');assert.notEqual(themeKey('a'),themeKey('b'));
 for(const t of THEMES){
  const lum=hex=>{const rgb=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;};
  assert(1.05/(lum(t.accent)+.05)>=4.5,t.name+' accent/white contrast');
 }
});
console.log(checks+' Stage 22.1 scenario groups passed');
