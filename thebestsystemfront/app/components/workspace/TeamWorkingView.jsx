"use client";
import {useState} from 'react';
export default function TeamWorkingView({state,view,admin,editing}){
  const {published,mode,setMode,busy,error,refresh,change}=state;
  const [name,setName]=useState(''),[instruction,setInstruction]=useState(''),[publishMode,setPublishMode]=useState('prioritize');
  const [audit,setAudit]=useState(null);
  const displayed=view.teamMode?view.published:published;
  const pending=view.teamMode&&view.published.revision!==published.revision;
  const active=published.status==='active',unavailable=published.status==='unavailable',canChange=admin&&!busy&&!editing&&Number.isSafeInteger(published.revision);
  return <section className="mb-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm" aria-label="Team working view">
    <div className="flex flex-wrap items-center gap-2">
      <div role="group" aria-label="Choose displayed view" className="ops-view-toggle">
        <button aria-pressed={!view.teamMode} disabled={editing} onClick={()=>setMode('personal')}>Personal view</button>
        <button aria-pressed={view.teamMode} disabled={editing||!active} onClick={()=>setMode('team')}>Team view</button>
      </div>
      <button className="ops-grid-button" disabled={busy} onClick={()=>refresh()}>Refresh team view</button>
      {busy&&<span>Checking…</span>}
    </div>
    <div className="ops-view-banner" data-mode={view.teamMode?'team':'personal'} role="status"><strong>{view.teamMode?('Team view · '+(displayed.active?.mode==='focus'?'Focus':'Prioritize')):'Personal view · Your own filters'}</strong><p className="text-xs">{view.teamMode?(displayed.active?.mode==='focus'?'Only matching rows are displayed.':'Matching rows are listed first.'):'Search, filter and sort independently. Team publication does not change this view.'}</p></div>
    {displayed.status==='active'&&<div className="mt-2">{!view.teamMode&&<span className="text-xs font-medium text-slate-500">Published team view (not currently applied): </span>}<strong>{displayed.active.name}</strong><p className="whitespace-pre-wrap text-slate-700">{displayed.active.instruction}</p><p className="text-xs text-slate-500">Published by {displayed.active.publishedBy} · revision {displayed.revision} · {displayed.active.mode==='focus'?'Matching rows only in Team view.':'Matching rows first; other eligible rows follow.'}</p></div>}
    {unavailable&&!view.teamMode&&<p className="mt-2 text-amber-800" role="status">The team view is unavailable. Use your personal view.</p>}
    {published.status==='none'&&!view.teamMode&&<p className="mt-2 text-slate-600">No team view is published. Your personal filters are available.</p>}
    {view.teamMode&&<p className="mt-2 text-slate-600">Team ordering and filters are published. Switch to Personal view to search or sort independently.</p>}
    {pending&&!editing&&<p className="mt-2 text-xs text-amber-800">New team priorities are available. Current working order is preserved until you finish or switch views. <button className="ops-grid-button" onClick={()=>setMode('team')}>Apply latest team view</button></p>}
    {editing&&<p className="mt-2 text-xs text-slate-600">Ordering changes wait until the current edit finishes.</p>}
    {admin&&<div className="mt-3 border-t border-slate-200 pt-3">
      <p className="mb-2 text-slate-600">Build filters and sorting in Personal view, then publish them to the team. Draft changes do not affect agents. Publish only instructions intended for the whole team. Views using hidden fields are unavailable to affected agents.</p>
      <div className="flex flex-wrap items-center gap-2">
        <input className="ops-grid-button" aria-label="Team view name" placeholder="View name" maxLength={100} value={name} onChange={e=>setName(e.target.value)}/>
        <input className="ops-grid-button" aria-label="Team view instruction" placeholder="Instruction (optional)" maxLength={500} value={instruction} onChange={e=>setInstruction(e.target.value)}/>
        <select className="ops-grid-button" aria-label="Team view mode" value={publishMode} onChange={e=>setPublishMode(e.target.value)}><option value="prioritize">Prioritize</option><option value="focus">Focus</option></select>
        <button className="ops-grid-button" disabled={!canChange||view.teamMode||view.search!==view.deferredSearch||!name.trim()} onClick={()=>{if(window.confirm('Publish the current personal filters and sorting to this team?'))change({...view.personalDraft,name,instruction,mode:publishMode});}}>Publish to Team</button>
        <button className="ops-grid-button" disabled={!canChange||!active&&!unavailable} onClick={()=>{if(window.confirm('Clear the published team view? Personal filters will remain unchanged.'))change(null,true);}}>Clear published view</button>
        <button className="ops-grid-button" onClick={async()=>{if(audit){setAudit(null);return;}const r=await state.audit();setAudit(r.ok?r.value.map(e=>({revision:e.revision,type:e.type,actorName:e.actorName,at:e.at})):[]);}}>View publication history</button>
      </div>
      {audit&&<div className="mt-2 max-h-40 overflow-auto">{audit.length?audit.slice().reverse().map(e=><p key={e.revision}>Revision {e.revision} · {e.type} · {e.actorName} · {e.at}</p>):<p>No publication history available.</p>}</div>}
    </div>}
    {error&&<p className="mt-2 text-red-700" role="alert">{error}</p>}
  </section>;
}
