"use client";

import Link from "next/link";
import {usePathname} from "next/navigation";
import {useEffect,useMemo,useState} from "react";
import {
  FaHome,FaTable,FaDatabase,FaLayerGroup,FaCodeBranch,FaUsers,FaUser,
  FaList,FaPlusCircle,FaTrashAlt,FaLock,FaFileExcel,FaPalette,FaSlidersH,
  FaChevronDown,FaHeadset,FaSignOutAlt,
} from "react-icons/fa";
import "./sidebar.css";
import {useTables} from "../setup-table/hooks/useTables";
import {useSession} from "../lib/org/session.js";
import {buildSidebarGroups,pathMatches,itemActive,activeGroupIds} from "../lib/org/sidebarNav.js";
import ScopePicker from "./org/ScopePicker.jsx";
import {usePerms} from "../lib/data/permStore";
import {tableVisibleTo} from "../lib/data/agentPerms";
import {resolveColumns} from "../lib/data/rowModel";
import {RoleBadge} from "./org/ui.jsx";

const ICONS={
  home:FaHome,tables:FaTable,dataset:FaDatabase,general:FaLayerGroup,table:FaTable,
  branch:FaCodeBranch,team:FaUsers,user:FaUser,list:FaList,add:FaPlusCircle,
  trash:FaTrashAlt,lock:FaLock,setup:FaSlidersH,export:FaFileExcel,palette:FaPalette,
};

function NavLabel({item}){
  const Icon=ICONS[item.icon];
  return <><Icon className="ops-nav-icon" aria-hidden="true"/><span className="ops-nav-label" title={item.label}>{item.label}</span></>;
}

function NavItem({item,pathname,expanded,onToggle,nested=false}){
  const active=itemActive(pathname,item);
  const cls="ops-nav-link"+(nested?" ops-nav-child":"");
  if(!item.items){
    return <li><Link href={item.path} className={cls+(active?" is-current":"")}
      aria-current={pathMatches(pathname,item.path)?"page":undefined} data-testid={`sidebar-link-${item.id}`}>
      <NavLabel item={item}/>
    </Link></li>;
  }
  const open=!!expanded[item.id],id=`sidebar-items-${item.id}`;
  return <li className="ops-nav-group">
    <button type="button" className={cls+" ops-nav-toggle"+(active?" has-current":"")}
      aria-expanded={open} aria-controls={id} onClick={()=>onToggle(item.id)}
      data-testid={`sidebar-group-${item.id}`}>
      <NavLabel item={item}/>
      <FaChevronDown className="ops-nav-chevron" aria-hidden="true"/>
    </button>
    <ul id={id} className="ops-nav-children" hidden={!open}>
      {open&&(item.items.length?item.items.map(child=><NavItem key={child.id} item={child}
        pathname={pathname} expanded={expanded} onToggle={onToggle} nested/>):<li className="ops-nav-empty">{item.empty}</li>)}
    </ul>
  </li>;
}

function initials(name){
  return String(name||"").trim().split(/\s+/).filter(Boolean).slice(0,2).map(word=>Array.from(word)[0]).join("").toUpperCase()||"?";
}

export default function Sidebar({user,scopeState,onScopeChange,palette}){
  const pathname=usePathname();
  const {signOut}=useSession();
  const {branches,teams,scope,ready}=scopeState;
  const {tables:teamTables,loaded}=useTables(ready?scope.teamId||null:null);
  const {perms}=usePerms();
  const tables=useMemo(()=>user.role==="agent"?
    teamTables.filter(t=>tableVisibleTo(perms,user,t,resolveColumns(t,teamTables,null))):teamTables,
    [teamTables,perms,user]);
  const groups=useMemo(()=>buildSidebarGroups({user,teamId:scope.teamId,tables,ready:ready&&loaded}),
    [user,scope.teamId,tables,ready,loaded]);
  const [expanded,setExpanded]=useState({datasets:true,generals:true});
  const activeGroups=activeGroupIds(groups,pathname).join("|");
  // Auto-expand the current route when navigating, without reopening groups
  // that the user has manually collapsed on ordinary data/permission refreshes.
  useEffect(()=>{
    if(!activeGroups)return;
    setExpanded(prev=>{
      const ids=activeGroups.split("|");
      if(ids.every(id=>prev[id]))return prev;
      return {...prev,...Object.fromEntries(ids.map(id=>[id,true]))};
    });
  },[pathname,activeGroups]);
  const toggle=id=>setExpanded(prev=>({...prev,[id]:!prev[id]}));

  return <aside id="ops-sidebar" className="sidebar" style={{backgroundColor:palette?.sidebar,borderColor:palette?.border}}>
    <div className="sidebar-brand" style={{backgroundColor:palette?.accent,borderColor:palette?.border}}>
      <span className="ops-brand-mark"><FaHeadset aria-hidden="true"/></span>
      <h1 style={palette?{color:"#fff"}:undefined}>The Best</h1>
    </div>
    <div className="ops-sidebar-scope">
      {ready?<ScopePicker user={user} scope={scope} branches={branches} teams={teams} choose={onScopeChange}/>:
        <div className="ops-scope-loading" role="status">Loading teams…</div>}
    </div>
    <nav className="sidebar-nav" aria-label="Main navigation">
      {groups.map(section=><div className={`ops-nav-section ops-nav-section-${section.id}`} key={section.id}>
        {section.label&&<h2 className="ops-nav-heading">{section.label}</h2>}
        <ul className="ops-nav-list">
          {section.items.map(item=><NavItem key={item.id} item={item} pathname={pathname}
            expanded={expanded} onToggle={toggle}/>)}
        </ul>
      </div>)}
    </nav>
    <footer className="ops-sidebar-account" data-testid="actor-bar">
      <div className="ops-account-profile">
        <span className="ops-account-avatar" aria-hidden="true">{initials(user.displayName)}</span>
        <div className="ops-account-details">
          <strong data-testid="actor-name" title={user.displayName}>{user.displayName}</strong>
          <RoleBadge role={user.role}/>
        </div>
      </div>
      <button type="button" onClick={signOut} className="ops-sign-out" data-testid="sign-out">
        <FaSignOutAlt aria-hidden="true"/> <span>Sign out</span>
      </button>
    </footer>
  </aside>;
}
