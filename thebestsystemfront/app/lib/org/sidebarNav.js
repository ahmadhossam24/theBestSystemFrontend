// Navigation is a view of existing routes, not an authorization boundary.
// Keep the route/role policy testable independently from React and styling.
import {isAdminRole} from "./roles.js";

const link=(id,label,icon,path)=>({id,label,icon,path});
const group=(id,label,icon,items,empty)=>({id,label,icon,items,empty});
const tableLink=t=>link(`table-${t.id}`,t.name,"table",`/tables/${t.id}`);

export function buildSidebarGroups({user,teamId,tables=[],ready=true}){
 const role=user?.role;
 if(!role)return [];
 const admin=isAdminRole(role),top=role==="director"||role==="branchAdmin";
 // Do not display a previous team's table names while a new scope is loading.
 // The caller has already applied the agent's column permissions.
 const scoped=ready&&teamId?tables.filter(t=>t.teamId===teamId):[];
 const empty=ready?"No tables yet":"Loading…";
 const workspace=[
  link("home","Home","home","/"),
  link("tables-list","All tables","tables","/tables"),
  group("datasets","Datasets","dataset",scoped.filter(t=>t.tableType==="dataset").map(tableLink),ready?"No datasets yet":empty),
  group("generals","General tables","general",scoped.filter(t=>t.tableType==="general").map(tableLink),ready?"No general tables yet":empty),
 ];
 const organization=[
  ...(top?[group("branches","Branches","branch",[
   link("branches-all","All Branches","list","/branches/all"),
   ...(role==="director"?[link("branches-add","Add Branch","add","/branches/add")]:[]),
   link("branches-deleted","Deleted Branches","trash","/branches/deleted"),
  ])]:[]),
  group("teams","Teams","team",[
   link("teams-all","All Teams","list","/teams/all"),
   link("teams-members","Team Members","user","/teams/members"),
   ...(top?[link("teams-create","Create Team","add","/teams/add")]:[]),
   ...(admin?[link("teams-deleted","Deleted Teams","trash","/teams/deleted")]:[]),
  ]),
  ...(admin?[group("users","Users","user",[
   link("users-all","All Users","list","/users/all"),
   link("users-permissions","Permissions","lock","/users/permissions"),
   link("users-deleted","Deleted Users","trash","/users/deleted"),
  ]),link("setupTables","Setup Table","setup","/setup-table"),
     link("exportData","Export Data","export","/export")]:[]),
 ];
 return [
  {id:"workspace",label:"Workspace",items:workspace},
  {id:"organization",label:admin?"Management":"Team",items:organization},
  {id:"preferences",label:null,items:[link("appearance","Appearance","palette","/settings/appearance")]},
 ];
}

// Home and All tables should not light up for every descendant route.
// A dataset/general table link remains active on its row-history pages.
export function pathMatches(pathname,path){
 if(!pathname||!path)return false;
 return pathname===path||(path!=="/"&&path!=="/tables"&&pathname.startsWith(path+"/"));
}
export function itemActive(pathname,item){
 return pathMatches(pathname,item.path)||!!item.items?.some(child=>itemActive(pathname,child));
}
export function activeGroupIds(groups,pathname){
 const ids=[];
 for(const section of groups){
  for(const item of section.items)if(item.items&&itemActive(pathname,item))ids.push(item.id);
 }
 return ids;
}
