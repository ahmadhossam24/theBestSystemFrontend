"use client";
import {useEffect,useRef,useState} from 'react';
import {useRouter,useSearchParams} from 'next/navigation';
import {browserTableService as service} from '../../lib/data/browserTableService.js';
import {parseRowNumber} from '../../lib/data/rowIdentity.js';

// Lookup is scoped to the current team and authorized tables. Personal filters
// are never silently reset. A copied link is a lookup request, not permission.
export default function RowNavigator({scope,ctx,view,rows,loading,onJump}){
  const router=useRouter(),params=useSearchParams();
  const [number,setNumber]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[pending,setPending]=useState(null),[other,setOther]=useState(null);
  const sequence=useRef(0),latest=useRef({ctx,view,rows});latest.current={ctx,view,rows};
  const teamId=scope.table.teamId,tableId=scope.table.id;
  const autoKey=params.toString();
  const handled=useRef(null);
  useEffect(()=>()=>{sequence.current++;handled.current=null;},[]);
  async function go(raw,team=teamId){
    const n=parseRowNumber(raw),mine=++sequence.current;setPending(null);setOther(null);setNotice('');setBusy(false);
    if(!n){setNotice('Enter a positive whole row number.');return;}
    if(team!==teamId){setNotice('This row reference is for another team.');return;}
    setBusy(true);
    const requestCtx=latest.current.ctx;
    const result=await service.findRow(requestCtx,tableId,n,team);
    if(mine!==sequence.current)return;
    setBusy(false);
    if(requestCtx!==latest.current.ctx){setNotice('Access or table settings changed. Try the lookup again.');return;}
    if(!result.ok){setNotice(result.message);return;}
    const hit=result.value;
    if(hit.tableId!==tableId){setOther(hit);setNotice(`Row #${n} is available in another table in this team.`);return;}
    setPending(hit);
  }
  useEffect(()=>{if(loading||handled.current===autoKey)return;handled.current=autoKey;const raw=params.get('row');if(raw!==null){setNumber(raw);go(raw,params.get('team')||teamId);}},[autoKey,loading,teamId]);
  const pendingVisible=pending&&view.visibleRows.some(r=>r.id===pending.rowId);
  useEffect(()=>{if(pendingVisible&&!loading&&view.search===view.deferredSearch){onJump({rowId:pending.rowId});setNotice(`Row #${pending.rowNumber} located.`);setPending(null);}},[pendingVisible,pending,loading,onJump,view.search,view.deferredSearch]);
  const missing=pending&&!loading&&!rows.some(r=>r.id===pending.rowId);
  useEffect(()=>{if(missing){setPending(null);setNotice('Row no longer available here. Try the lookup again.');}},[missing]);
  const excluded=pending&&!pendingVisible&&!loading&&!missing;
  return <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
    <form className="flex items-center gap-2" onSubmit={e=>{e.preventDefault();if(!loading&&!busy)go(number);}}>
      <label htmlFor="go-row-number" className="text-slate-600">Go to row #</label>
      <input id="go-row-number" aria-label="Go to row number" inputMode="numeric" value={number} onChange={e=>setNumber(e.target.value)} className="w-24 rounded-lg border border-slate-200 px-2 py-1.5" placeholder="344"/>
      <button className="ops-grid-button" disabled={busy||loading}>Go</button>
    </form>
    {excluded&&<><span className="text-slate-600">Row #{pending.rowNumber} is not in the current view.</span><button className="ops-grid-button" onClick={()=>view.teamMode?view.openPersonal():view.clearAll()}>{view.teamMode?"Open Personal view":"Clear personal filters and go"}</button><button className="ops-grid-button" onClick={()=>setPending(null)}>Cancel</button></>}
    {other&&<button className="ops-grid-button" onClick={()=>router.push(`/tables/${encodeURIComponent(other.tableId)}?${new URLSearchParams({team:teamId,row:String(other.rowNumber)})}`)}>Open matching table</button>}
    <span role="status" className="text-xs text-slate-600">{busy?'Finding row…':notice}</span>
  </div>;
}
