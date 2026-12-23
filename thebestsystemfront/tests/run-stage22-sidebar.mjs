import assert from "node:assert/strict";
import {cpSync,existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";

const tmp=mkdtempSync(join(tmpdir(),"stage22-sidebar-"));
let checks=0;
const eq=(actual,expected,message)=>{assert.deepEqual(actual,expected,message);checks++;};
const yes=(value,message)=>{assert.ok(value,message);checks++;};
try{
 writeFileSync(join(tmp,"package.json"),'{"type":"module"}');
 for(const file of ["sidebarNav.js","roles.js","routes.js"]){
  cpSync(new URL("../app/lib/org/"+file,import.meta.url),join(tmp,file));
 }
 const {buildSidebarGroups,pathMatches,itemActive,activeGroupIds}=await import(pathToFileURL(join(tmp,"sidebarNav.js")));
 const {ROLES}=await import(pathToFileURL(join(tmp,"roles.js")));
 const {canOpenPath}=await import(pathToFileURL(join(tmp,"routes.js")));
 const tables=[
  {id:"ds-a",teamId:"a",tableType:"dataset",name:"Leads"},
  {id:"general-a",teamId:"a",tableType:"general",name:"Accepted"},
  {id:"ds-b",teamId:"b",tableType:"dataset",name:"Leads"},
  {id:"general-b",teamId:"b",tableType:"general",name:"Accepted"},
 ];
 const flat=groups=>groups.flatMap(group=>group.items.flatMap(item=>item.items||[item]));
 const rootItems=groups=>groups.flatMap(g=>g.items);
 const forRole=(role,opts={})=>buildSidebarGroups({user:{role},teamId:"a",tables,...opts});
 const expectedBase=["/","/tables","/tables/ds-a","/tables/general-a","/teams/all","/teams/members","/settings/appearance"];
 const adminRoutes=["/teams/deleted","/users/all","/users/permissions","/users/deleted","/setup-table","/export"];
 for(const role of ROLES){
  const groups=forRole(role),items=flat(groups),paths=items.map(item=>item.path);
  const admin=["director","branchAdmin","teamAdmin"].includes(role),top=["director","branchAdmin"].includes(role);
  const expected=[...expectedBase,...(admin?adminRoutes:[]),...(top?["/branches/all","/branches/deleted","/teams/add"]:[]),...(role==="director"?["/branches/add"]:[])];
  eq([...paths].sort(),expected.sort(),role+" routes");
  eq(new Set(paths).size,paths.length,"No duplicate links");
  eq(groups[0].id,"workspace");
  eq(rootItems(groups).find(item=>item.id==="appearance").path,"/settings/appearance");
  eq(rootItems(groups).find(item=>item.id==="appearance").items,undefined);
  yes(!items.some(item=>item.path==="/xxx"));
  for(const item of items){
   yes(canOpenPath({role},item.path),role+" allowed: "+item.path);
   const route=item.path.startsWith("/tables/")?"/tables/[tableId]":item.path;
   yes(existsSync(new URL("../app"+(route==="/"?"":route)+"/page.js",import.meta.url)),"Actual page: "+route);
  }
  const data=rootItems(groups).find(item=>item.id==="datasets");
  eq(data.items.map(t=>t.path),["/tables/ds-a"]);
  eq(rootItems(groups).find(item=>item.id==="generals").items.map(t=>t.path),["/tables/general-a"]);
  eq(activeGroupIds(groups,"/tables/ds-a/history/r123"),["datasets"]);
  eq(activeGroupIds(groups,"/tables/general-a"),["generals"]);
  eq(activeGroupIds(groups,"/teams/members"),["teams"]);
  eq(activeGroupIds(groups,"/tables"),[]);
  eq(activeGroupIds(groups,"/"),[]);
  yes(itemActive("/tables/ds-a/history/1",data));
  yes(!itemActive("/tables/ds-b",data));
 }
 const scopeB=forRole("director",{teamId:"b"});
 eq(flat(scopeB).filter(i=>i.path.startsWith("/tables/")).map(i=>i.path),["/tables/ds-b","/tables/general-b"]);
 for(const options of [{ready:false},{teamId:null},{tables:[]}]){
  const groups=forRole("director",options);
  eq(flat(groups).filter(i=>i.path.startsWith("/tables/")),[]);
  yes(rootItems(groups).find(i=>i.id==="datasets").empty);
  yes(rootItems(groups).find(i=>i.id==="generals").empty);
 }
 const restricted=forRole("agent",{tables:tables.filter(t=>t.id!=="ds-a")});
 eq(flat(restricted).filter(i=>i.path.startsWith("/tables/")).map(i=>i.path),["/tables/general-a"]);
 eq(buildSidebarGroups({user:null}),[]);
 eq(pathMatches("/","/"),true);
 eq(pathMatches("/tables","/"),false);
 eq(pathMatches("/tables/ds-a","/tables"),false);
 eq(pathMatches("/tables/ds-a2","/tables/ds-a"),false);
 eq(pathMatches("/tables/ds-a/history/1","/tables/ds-a"),true);
 const source=readFileSync(new URL("../app/components/sidebar.jsx",import.meta.url),"utf8");
 for(const snippet of ["tableVisibleTo(perms,user,t,resolveColumns(t,teamTables,null))","ready?scope.teamId||null:null","aria-expanded={open}","aria-controls={id}","aria-current={pathMatches","datasets:true,generals:true",'data-testid="actor-bar"','data-testid="sign-out"',"onClick={signOut}","<ScopePicker"]){
  yes(source.includes(snippet),"Sidebar wiring: "+snippet);
 }
 console.log(`PASS: ${checks} sidebar checks (five roles, real routes, team isolation, hidden-table input, route activation, empty/loading groups, appearance and component wiring).`);
}finally{rmSync(tmp,{recursive:true,force:true});}
