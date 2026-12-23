"use client";
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import Link from 'next/link';
import EditableCell from '../EditableCell';
import {activeMembership} from '../../lib/data/lifecycle.js';
import {versionOf,ownsLease} from '../../lib/data/collaboration.js';
import {getCellValue} from '../../lib/data/rowModel.js';
import {ROW_NUMBER_SORT,sortRows} from '../../lib/data/tableView.js';
import {rowReference,rowLinkPath} from '../../lib/data/rowIdentity.js';
import {projectCells} from '../../lib/data/tableService.js';
import {PAGE_SIZES,clampWidth,widthFor,sameCell,cellKey,rangeBounds,moveCell,pageForRow,toTSV,validateSinglePaste} from './gridLogic.js';
import {readDraft,storeDraft,reviewDraft} from './recoveryDrafts.js';
import './grid.css';
export default function DataGrid({table,tables,rows,loading,view,selection,editCell,scope,prefs,setPrefs,jump,windowKey,onEditingChange,collab,undo,onWorkChange,onReload,workOrder}){
  const {columns,canEditCol,pageRows,visibleRows,safePage,setPage,datasetFilter,deferredSearch,filters,sort,teamMode,viewKey}=view;
  const {selected,pageAllSelected,pageSomeSelected,togglePage,toggleRow}=selection;
  const [active,setActive]=useState(null),[anchor,setAnchor]=useState(null),[editing,setEditing]=useState(null),[message,setMessage]=useState('');
  const currentView=useRef({key:view.manualKey,columns,canEditCol});currentView.current={key:view.manualKey,columns,canEditCol};
  const lockRef=useRef(null),acquiring=useRef(false),liveRef=useRef(true);
  const needsReview=useRef(false);
  const draftRef=useRef(null),[expiredDraft,setExpiredDraft]=useState(null);
  const [recovered,setRecovered]=useState(()=>typeof window==='undefined'?null:readDraft(sessionStorage,collab.auth.actorId,table.id,collab.auth.sessionId));
  const [recoverRequest,setRecoverRequest]=useState(null);
  const saveRecovery=d=>{
    const value=d?{rowId:d.row.id,cellId:d.cellId,version:versionOf(d.row),original:d.original,value:d.value}:null;
    if(!storeDraft(sessionStorage,collab.auth.actorId,table.id,collab.auth.sessionId,value))setMessage('Draft could not be stored for reload; keep this tab open.');
    setRecovered(value&&value.value!==value.original?{rowId:value.rowId,cellId:value.cellId,version:value.version,value:String(value.value??'')}:null);
  };
  useEffect(()=>{if(collab.offline&&draftRef.current)needsReview.current=true;},[collab.offline]);
  const review=reviewDraft(recovered,rows,columns,canEditCol,versionOf);
  const refs=useRef(new Map()),pendingFocus=useRef(null),scroll=useRef(null),resize=useRef(null),pendingScroll=useRef(null);
  const releaseEdit=()=>{const lock=lockRef.current;lockRef.current=null;if(lock)collab.release(lock).catch(()=>{});};
  useEffect(()=>{liveRef.current=true;return()=>{liveRef.current=false;releaseEdit();};},[]);
  useEffect(()=>{if(!editing&&!acquiring.current)releaseEdit();},[editing]);
  useEffect(()=>{const warn=e=>{if(draftRef.current&&draftRef.current.value!==draftRef.current.original){e.preventDefault();e.returnValue='';}};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[]);
  useEffect(()=>{if(collab.ready&&!collab.own)onWorkChange?.(null);else if(collab.own){const row=rows.find(r=>r.id===collab.own.rowId);if(row)onWorkChange?.(row);}},[collab.ready,collab.own?.id]);
  const scrollAnchor=useRef(null);
  useLayoutEffect(()=>{
    const el=scroll.current;if(!el)return;
    const capture=()=>{const top=el.getBoundingClientRect().top;const row=[...el.querySelectorAll('tbody tr[data-live-row]')].find(r=>r.getBoundingClientRect().bottom>top);scrollAnchor.current=row?{id:row.dataset.liveRow,offset:row.getBoundingClientRect().top-top,page:safePage,key:view.manualKey}:null;};
    const old=scrollAnchor.current;
    if(old&&old.page===safePage&&old.key===view.manualKey&&!pendingFocus.current){const row=[...el.querySelectorAll('tbody tr[data-live-row]')].find(r=>r.dataset.liveRow===old.id);if(row)el.scrollTop+=row.getBoundingClientRect().top-el.getBoundingClientRect().top-old.offset;}
    capture();el.addEventListener('scroll',capture,{passive:true});return()=>el.removeEventListener('scroll',capture);
  },[pageRows,safePage,view.manualKey]);
  const rowIndex=useMemo(()=>new Map(visibleRows.map((r,i)=>[r.id,i])),[visibleRows]);
  const colIndex=useMemo(()=>new Map(columns.map((c,i)=>[c.cellId,i])),[columns]);
  const bounds=useMemo(()=>rangeBounds(visibleRows,columns,anchor,active),[visibleRows,columns,anchor,active]);
  const activeOnPage=active&&pageRows.some(r=>r.id===active.rowId)&&colIndex.has(active.cellId);
  const first=pageRows.length&&columns.length?{rowId:pageRows[0].id,cellId:columns[0].cellId}:null;
  const tabCell=activeOnPage?active:first;
  useEffect(()=>{setActive(null);setAnchor(null);setEditing(null);onEditingChange?.(null);setMessage('');pendingFocus.current=null;},[view.gridResetKey]);
  useLayoutEffect(()=>{const d=draftRef.current;if(d&&editing&&!activeMembership(d.row,table)&&columns.some(c=>c.cellId===d.cellId&&canEditCol(c))&&d.value!==d.original){setExpiredDraft(d);draftRef.current=null;setMessage('The active date window changed. Your unsaved draft was not written.');}},[windowKey,editing,columns]);
  useEffect(()=>{if(expiredDraft&&!columns.some(c=>c.cellId===expiredDraft.cellId&&canEditCol(c)))setExpiredDraft(null);},[columns,expiredDraft]);
  // Clear stale endpoints on schema/permission changes, never use old hidden columns.
  useEffect(()=>{if(active&&(!rowIndex.has(active.rowId)||!colIndex.has(active.cellId))){setActive(null);setAnchor(null);setEditing(null);onEditingChange?.(null);}else if(anchor&&(!rowIndex.has(anchor.rowId)||!colIndex.has(anchor.cellId)))setAnchor(active);},[rowIndex,colIndex,active,anchor]);
  useEffect(()=>{if(editing&&!columns.some(c=>c.cellId===editing.cellId&&canEditCol(c))){setEditing(null);draftRef.current=null;onEditingChange?.(null);}},[editing,columns,canEditCol]);
  useLayoutEffect(()=>{if(scroll.current){const id=pendingScroll.current;pendingScroll.current=null;if(id&&columns.length){refs.current.get(cellKey({rowId:id,cellId:columns[0].cellId}))?.scrollIntoView({block:'nearest',inline:'nearest'});}else if(!pendingFocus.current){scroll.current.scrollTop=0;}}},[safePage,prefs.pageSize]);
  useLayoutEffect(()=>{if(pendingFocus.current){const el=refs.current.get(cellKey(pendingFocus.current));if(el){el.focus({preventScroll:true});pendingFocus.current=null;el.scrollIntoView({block:'nearest',inline:'nearest'});}else if(!rowIndex.has(pendingFocus.current.rowId)||!colIndex.has(pendingFocus.current.cellId)){pendingFocus.current=null;}else{const needed=pageForRow(visibleRows,pendingFocus.current.rowId,prefs.pageSize,safePage);if(needed!==safePage)setPage(needed);}}});
  const focusCell=(ref,extend=false)=>{
    if(!ref)return;setActive(ref);if(!extend)setAnchor(ref);else if(!anchor)setAnchor(active||ref);
    pendingFocus.current=ref;const page=pageForRow(visibleRows,ref.rowId,prefs.pageSize,safePage);if(page!==safePage)setPage(page);
    const el=refs.current.get(cellKey(ref));if(el&&page===safePage){el.focus({preventScroll:true});pendingFocus.current=null;el.scrollIntoView({block:'nearest',inline:'nearest'});}
  };
  // Navigation waits for the requested row to be in the filtered result.
  const handledJump=useRef(null);
  useEffect(()=>{if(jump&&jump!==handledJump.current&&!loading&&columns.length&&rowIndex.has(jump.rowId)&&!editing){handledJump.current=jump;focusCell({rowId:jump.rowId,cellId:columns[0].cellId});}},[jump,loading,rowIndex,columns,editing]);
  const [goReserved,setGoReserved]=useState(null),[finishNext,setFinishNext]=useState(null);
  const goToWork=()=>{
    const id=collab.own?.rowId;if(!id)return;
    if(rowIndex.has(id)&&columns.length){focusCell({rowId:id,cellId:columns[0].cellId});return;}
    if(rows.some(r=>r.id===id)&&window.confirm('Open Personal view and clear its filters to locate your reserved row?')){setGoReserved(id);view.clearAll();}
  };
  useEffect(()=>{if(goReserved&&rowIndex.has(goReserved)&&columns.length&&view.search===view.deferredSearch){focusCell({rowId:goReserved,cellId:columns[0].cellId});setGoReserved(null);}},[goReserved,rowIndex,columns,view.search,view.deferredSearch]);
  useEffect(()=>{
    if(!recoverRequest||editing||!collab.ready||collab.offline||view.search!==view.deferredSearch||!rowIndex.has(recoverRequest.rowId))return;
    const col=columns.find(c=>c.cellId===recoverRequest.cellId);
    setRecoverRequest(null);if(col&&canEditCol(col)){focusCell({rowId:recoverRequest.rowId,cellId:col.cellId});startEdit({rowId:recoverRequest.rowId,cellId:col.cellId},col,recoverRequest);}
  },[recoverRequest,rowIndex,columns,editing,collab.ready,collab.offline,view.search,view.deferredSearch]);
  const changeSort=cellId=>{if(editing||teamMode){setMessage('Switch to Personal view to sort, after finishing the edit.');return;}view.openPersonal();const next={cellId,direction:sort.cellId===cellId&&sort.direction==='asc'?'desc':'asc'};setPrefs(p=>({...p,sort:next}));setAnchor(active);const sorted=sortRows(visibleRows,columns,tables,next);pendingScroll.current=active?.rowId;setPage(pageForRow(sorted,active?.rowId,prefs.pageSize,1));};
  const sortLabel=id=>sort.cellId===id?(sort.direction==='asc'?'ascending':'descending'):'none';
  const sortMark=id=>sort.cellId===id?(sort.direction==='asc'?' ↑':' ↓'):' ↕';
  const copyReference=async(row,link=false)=>{const team=scope.team||{id:table.teamId};const value=link?new URL(rowLinkPath(table,row),window.location.origin).href:rowReference(team,row);try{await navigator.clipboard.writeText(value);setMessage(link?'Row link copied.':'Row reference copied.');}catch{setMessage(`Clipboard unavailable. ${value}`);}};
  const startEdit=async(ref,col,restore)=>{if(loading||editing||acquiring.current||!canEditCol(col)||collab.offline||!collab.ready)return;if(recovered&&!restore){setMessage('Review or discard your recovered draft before editing another cell.');return;}acquiring.current=true;
    try{const row=visibleRows.find(r=>r.id===ref.rowId);if(!row)return;const result=await collab.acquire(row,'edit',col,datasetFilter);if(!liveRef.current||currentView.current.key!==view.manualKey||!currentView.current.columns.some(c=>c.cellId===ref.cellId&&currentView.current.canEditCol(c))){await collab.release(result.lease);return;}
      if(versionOf(row)!==versionOf(result.row)){await collab.release(result.lease);onReload?.(false).catch(()=>{});throw Error('Row changed; the latest value is loading. Review and retry.');}
      lockRef.current=result.lease;setActive(ref);setAnchor(ref);setEditing(ref);onEditingChange?.(ref);const original=getCellValue(result.row,col,tables);needsReview.current=false;draftRef.current={row:result.row,cellId:ref.cellId,original,value:restore?.value??original,reviewMode:!!restore};if(restore)saveRecovery(draftRef.current);setMessage(restore?'Draft loaded into the editor. Review, then Enter to save or Escape to discard.':'');
    }catch(e){setMessage(e.message);}finally{acquiring.current=false;}
  };
  const startWork=async(row,copy)=>{if(editing||acquiring.current)return;acquiring.current=true;try{const phoneCol=columns.find(c=>c.key==='contactPhone'&&!c.ownerTableId)||columns.find(c=>c.key==='landline'&&!c.ownerTableId);const alt=columns.find(c=>c.key==='landline'&&!c.ownerTableId);const phone=phoneCol&&(getCellValue(row,phoneCol,tables)||alt&&getCellValue(row,alt,tables));if(copy&&!phone)throw Error('No visible phone number to copy.');const result=await collab.acquire(row,'reservation');if(!liveRef.current){await collab.release(result.lease);return;}onWorkChange?.(row);if(columns.length)focusCell({rowId:row.id,cellId:phoneCol?.cellId||columns[0].cellId});setMessage(`Working on row #${row.rowNumber}. Assignment unchanged.`);if(copy&&currentView.current.key===view.manualKey&&currentView.current.columns.some(c=>c.cellId===phoneCol?.cellId)){const fresh=phoneCol&&(getCellValue(result.row,phoneCol,tables)||alt&&getCellValue(result.row,alt,tables));try{await navigator.clipboard.writeText(String(fresh));setMessage('Number copied. Reservation active.');}catch{setMessage('Reservation active; clipboard failed. Copy the visible phone manually.');}}}catch(e){setMessage(e.message);}finally{acquiring.current=false;}};
  const finishWork=async(next)=>{
    if(editing||acquiring.current||!collab.own)return;acquiring.current=true;
    const id=collab.own.rowId,ids=workOrder?.includes(id)?workOrder:visibleRows.map(r=>r.id);
    try{await collab.release(collab.own);onWorkChange?.(null);const leases=await collab.refresh();
      if(next)setFinishNext({id,ids,leases});else setMessage('Reservation released.');
    }catch(e){setMessage(e.message);}finally{acquiring.current=false;}
  };
  useEffect(()=>{
    if(!finishNext||collab.own||workOrder)return;
    const eligible=new Set(view.ordered.map(r=>r.id));
    const ids=finishNext.ids.filter(id=>id===finishNext.id||eligible.has(id));
    const target=ids.includes(finishNext.id)?collab.next(ids,finishNext.id,finishNext.leases):null;
    setFinishNext(null);
    if(target&&rowIndex.has(target)&&columns.length){focusCell({rowId:target,cellId:columns[0].cellId});setMessage('Next available row selected. Start Working to reserve it.');}
    else setMessage('Finished. No next available row in the refreshed view.');
  },[finishNext,collab.own,workOrder,view.ordered,rowIndex,columns]);
  const closeEditor=(ref)=>{
    const fn=(move)=>{releaseEdit();if(move==='keep'){saveRecovery(draftRef.current);move='stay';}else saveRecovery(null);draftRef.current=null;needsReview.current=false;onEditingChange?.(null);setEditing(old=>sameCell(old,ref)?null:old);if(move){const next=move==='stay'?ref:moveCell(visibleRows,columns,ref,move.key,move.shift);focusCell(next||ref);pendingFocus.current=next||ref;}};
    fn.canMove=(key,shift)=>!!moveCell(visibleRows,columns,ref,key,shift);return fn;
  };
  const clipboardMatrix=(wholeRows=false)=>{
    const rs=wholeRows?visibleRows.filter(r=>selected.has(r.id)):bounds?visibleRows.slice(bounds.r0,bounds.r1+1):[];
    const ids=wholeRows?columns.map(c=>c.cellId):bounds?columns.slice(bounds.c0,bounds.c1+1).map(c=>c.cellId):[];
    return projectCells(scope,rs,datasetFilter,ids);
  };
  const copy=async wholeRows=>{const matrix=clipboardMatrix(wholeRows);if(!matrix.length||!matrix[0]?.length)return;try{await navigator.clipboard.writeText(toTSV(matrix));setMessage('Copied to clipboard.');}catch{setMessage(wholeRows?'Clipboard access failed. Focus a checked row’s checkbox and press Ctrl+C (or Cmd+C).':'Clipboard access failed. Focus the grid and press Ctrl+C (or Cmd+C).');}};
  const onCopy=e=>{const checkbox=e.target.closest('input[type=checkbox]');if(!checkbox&&e.target.closest('input,select,textarea,button,a'))return;const matrix=clipboardMatrix(!!checkbox);if(!matrix.length||!matrix[0]?.length)return;e.preventDefault();e.clipboardData.setData('text/plain',toTSV(matrix));setMessage('Copied selection.');};
  const onPaste=async(e,ref,row,col)=>{if(e.target.closest('input,select,textarea'))return;e.preventDefault();if(recovered||loading||!canEditCol(col)){setMessage(recovered?'Review or discard the recovered draft before pasting.':'This cell is read-only or unavailable.');return;}if(bounds&&(bounds.r0!==bounds.r1||bounds.c0!==bounds.c1)){setMessage('Select a single editable cell before pasting.');return;}const result=validateSinglePaste(e.clipboardData.getData('text/plain'),col,getCellValue(row,col,tables));if(!result.ok){setMessage(result.message);return;}let lock;try{const acquired=await collab.acquire(row,'edit',col,datasetFilter);lock=acquired.lease;if(versionOf(row)!==versionOf(acquired.row))throw Error('Row changed. Refresh before pasting.');await editCell(acquired.row,col,result.value,lock);setMessage('Saved.');}catch(e){setMessage(e.message);saveRecovery({row,cellId:col.cellId,original:getCellValue(row,col,tables),value:result.value});}finally{if(lock)await collab.release(lock).catch(()=>{});}};
  const onKey=(e,ref,col)=>{
    if(e.target!==e.currentTarget)return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();if(!editing)undo();return;}if(e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.key==='F2'||e.key==='Enter'&&!e.shiftKey){if(canEditCol(col)&&!loading){e.preventDefault();startEdit(ref,col);return;}if(e.key==='F2')return;}
    if(e.key==='Escape'){e.preventDefault();setAnchor(ref);return;}
    const next=moveCell(visibleRows,columns,ref,e.key,e.shiftKey);if(next){e.preventDefault();focusCell(next,e.shiftKey&&e.key.startsWith('Arrow'));}
  };
  const changeSize=size=>{const id=activeOnPage?active.rowId:pageRows[0]?.id;pendingScroll.current=id;setPage(pageForRow(visibleRows,id,size,1));setPrefs(p=>({...p,pageSize:size}));};
  const setWidth=(id,width)=>setPrefs(p=>({...p,widths:{...p.widths,[id]:clampWidth(width)}}));
  const beginResize=(e,c)=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);resize.current={id:c.cellId,x:e.clientX,w:widthFor(prefs,c.cellId)};};
  return <div className="ops-grid-wrap">
    <div className="ops-grid-controls flex flex-wrap items-center gap-2 mb-2 text-sm text-slate-600">
      <label>Rows per page <select aria-label="Rows per page" disabled={!!editing} value={prefs.pageSize} onChange={e=>changeSize(Number(e.target.value))} className="ops-grid-button">{PAGE_SIZES.map(n=><option key={n} value={n}>{n}</option>)}</select></label>
      <label><input type="checkbox" checked={prefs.density==='compact'} onChange={e=>setPrefs(p=>({...p,density:e.target.checked?'compact':'normal'}))}/> Compact</label>
      <button className="ops-grid-button" onClick={()=>copy(false)} disabled={!bounds}>Copy cells{bounds?` (${bounds.r1-bounds.r0+1} × ${bounds.c1-bounds.c0+1})`:""}</button>
      <button className="ops-grid-button" onClick={()=>copy(true)} disabled={!selected.size}>Copy selected rows{selected.size?` (${selected.size})`:""}</button>
      <button className="ops-grid-button" onClick={()=>setPrefs(p=>({...p,widths:{}}))}>Reset widths</button>
      <span className="text-xs text-slate-500">Click to select · Shift-click or Shift+arrows for range · Enter/F2 to edit · Click row # to copy reference</span>
    </div>
    <div className="flex flex-wrap gap-2 items-center text-sm mb-2"><button className="ops-grid-button" onClick={()=>{collab.refresh().catch(()=>{});onReload?.();}} disabled={!!editing}>Refresh rows / locks</button>{active&&rowIndex.has(active.rowId)&&<><button className="ops-grid-button" disabled={!!editing||!collab.ready||!!collab.own||collab.blocked(active.rowId)||collab.offline} onClick={()=>startWork(visibleRows[rowIndex.get(active.rowId)],false)}>Start Working (selected row)</button><button className="ops-grid-button" disabled={!!editing||!collab.ready||!!collab.own||collab.blocked(active.rowId)||collab.offline} onClick={()=>startWork(visibleRows[rowIndex.get(active.rowId)],true)}>Copy & Work (selected row)</button></>}<button className="ops-grid-button" onClick={undo} disabled={!!editing||collab.offline}>Undo last saved edit</button><label onMouseDown={e=>e.preventDefault()}><input type="checkbox" checked={collab.simulated} onChange={e=>collab.setOffline(e.target.checked)}/> Simulate disconnect</label><span role="status">{collab.offline?'Disconnected — writes paused':collab.ready?'Live demo connected':'Checking locks…'}</span>{collab.own&&<><strong>{collab.own.rowNumber||rows.find(r=>r.id===collab.own.rowId)?.rowNumber?`Working on #${collab.own.rowNumber||rows.find(r=>r.id===collab.own.rowId)?.rowNumber}`:'Working on a row in another view'}</strong>{rows.some(r=>r.id===collab.own.rowId)?<button className="ops-grid-button" disabled={!!editing} onClick={goToWork}>Go to reserved row</button>:collab.own.workTableId&&collab.own.rowNumber?<Link className="ops-grid-button" href={`/tables/${encodeURIComponent(collab.own.workTableId)}?row=${collab.own.rowNumber}&team=${encodeURIComponent(table.teamId)}`}>Go to reserved row</Link>:null}<button className="ops-grid-button" disabled={!!editing||collab.offline} onClick={()=>finishWork(false)}>Finish Working / Release</button><button className="ops-grid-button" disabled={!!editing||collab.offline} onClick={()=>finishWork(true)}>Finish & Next</button></>}</div>
    <p role="status" className="text-xs text-slate-600 min-h-4">{message||collab.error}</p>
    {!editing&&recovered&&<div className="mb-2 rounded border border-amber-300 bg-amber-50 p-2 text-sm" role="status">
      {review?<><strong>Recovered unsaved draft · row #{review.row.rowNumber} · {review.column.label}</strong><p>Current saved value: {String(getCellValue(review.row,review.column,tables)??'')}</p><p>Draft: {recovered.value}</p>{review.changed&&<p>The row changed since this draft was created. Review the current value before applying.</p>}<button className="ops-grid-button" disabled={collab.offline||!collab.ready||loading} onClick={()=>{if(window.confirm('Load this draft into a new editor with a fresh lock? Nothing will be saved until you commit the edit.')){if(!rowIndex.has(recovered.rowId))view.clearAll();setRecoverRequest(recovered);}}}>Review in editor</button></>:<p>Unsaved draft retained but its row or field is not available in this view. Open the appropriate authorized view or discard it.</p>}
      <button className="ops-grid-button ml-2" onClick={()=>saveRecovery(null)}>Discard recovered draft</button>
    </div>}
    {expiredDraft&&rows.some(r=>r.id===expiredDraft.row.id)&&columns.some(c=>c.cellId===expiredDraft.cellId&&canEditCol(c))&&<div className="mb-2 rounded border border-amber-300 bg-amber-50 p-2 text-sm">Row #{expiredDraft.row.rowNumber}: Unsaved draft (not saved): <span className="whitespace-pre-wrap">{String(expiredDraft.value)}</span> <button className="ops-grid-button" onClick={()=>setExpiredDraft(null)}>Dismiss</button></div>}
    <div ref={scroll} className={`ops-grid-scroll ${prefs.density==='compact'?'ops-grid-compact':''}`}>
      <table className="ops-grid-table text-left" style={{width:130+columns.reduce((n,c)=>n+(widthFor(prefs,c.cellId)),0)+260}} onCopy={onCopy} aria-label={table.name}>
        <colgroup><col style={{width:130}}/>{columns.map(c=><col key={c.cellId} style={{width:widthFor(prefs,c.cellId)}}/>)}<col style={{width:260}}/></colgroup>
        <thead><tr><th className="ops-grid-ref" aria-sort={sortLabel(ROW_NUMBER_SORT)}><input type="checkbox" aria-label="Select all rows on this page" checked={pageAllSelected} ref={el=>{if(el)el.indeterminate=!pageAllSelected&&pageSomeSelected;}} onChange={e=>togglePage(e.target.checked)} disabled={!pageRows.length}/> <span title="Permanent team-wide row number"><button type="button" onClick={()=>changeSort(ROW_NUMBER_SORT)} disabled={!!editing||teamMode} aria-label="Sort by row number">Row #{sortMark(ROW_NUMBER_SORT)}</button></span></th>
          {columns.map(c=><th key={c.cellId} title={c.label} aria-sort={sortLabel(c.cellId)} className={c.fromDataset?'ops-grid-dataset':''}><button type="button" className="ops-grid-sort" disabled={!!editing||teamMode} onClick={()=>changeSort(c.cellId)} aria-label={`Sort by ${c.label}`}>{c.label}{sortMark(c.cellId)}</button>{c.fromDataset&&<small>from {c.datasetName}</small>}<span role="separator" aria-orientation="vertical" aria-label={`Resize ${c.label}`} aria-valuemin={90} aria-valuemax={600} aria-valuenow={widthFor(prefs,c.cellId)} tabIndex={0} className="ops-grid-resize" onPointerDown={e=>beginResize(e,c)} onPointerMove={e=>{if(resize.current?.id===c.cellId&&e.currentTarget.hasPointerCapture(e.pointerId))setWidth(c.cellId,resize.current.w+e.clientX-resize.current.x);}} onLostPointerCapture={()=>{resize.current=null;}} onKeyDown={e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();setWidth(c.cellId,(widthFor(prefs,c.cellId))+(e.key==='ArrowLeft'?-10:10));}}}/></th>)}<th className="ops-grid-actions">Actions</th></tr></thead>
        <tbody>{pageRows.map((row)=><tr key={row.id} data-live-row={row.id} className={[selected.has(row.id)?'ops-grid-row-selected':'',collab.own?.rowId===row.id&&collab.own.expiresAt>Date.now()&&ownsLease(collab.own,collab.auth)?'ops-grid-own-reservation':''].join(' ')}>
          <td className="ops-grid-ref"><input type="checkbox" aria-label="Select row" checked={selected.has(row.id)} onChange={e=>toggleRow(row.id,e.target.checked,e.nativeEvent.shiftKey)}/> <button type="button" className="ops-grid-row-number" title="Copy permanent row reference" aria-label={`Copy row ${row.rowNumber} reference`} data-row-number={row.rowNumber} disabled={!row.rowNumber} onClick={()=>copyReference(row)}>{row.rowNumber??"—"}</button></td>
          {columns.map((c,j)=>{const ref={rowId:row.id,cellId:c.cellId},k=cellKey(ref),v=getCellValue(row,c,tables),editable=canEditCol(c),isEditing=editable&&sameCell(editing,ref),r=rowIndex.get(row.id),inRange=bounds&&r>=bounds.r0&&r<=bounds.r1&&j>=bounds.c0&&j<=bounds.c1;
            const opts=c.type==='choices'?[...new Set(['',...(c.options||[]),v])]:[];
            return <td key={c.cellId} ref={el=>{if(el)refs.current.set(k,el);else refs.current.delete(k);}} tabIndex={sameCell(tabCell,ref)?0:-1} aria-label={`${c.label}: ${v||'empty'}${editable?'':' (read-only)'}`} className={`ops-grid-cell ${inRange?'ops-grid-range':''} ${sameCell(active,ref)?'ops-grid-active':''}`} title={String(v??'')} onFocus={e=>{if(e.target===e.currentTarget&&!sameCell(active,ref)&&!pendingFocus.current){setActive(ref);setAnchor(ref);}}} onPointerDown={e=>{if(e.button===0&&!isEditing&&!e.target.closest('input,select,textarea'))e.preventDefault();}} onClick={e=>{if(!e.target.closest('input,select,textarea')&&!isEditing){focusCell(ref,e.shiftKey);}}} onDoubleClick={e=>{if(!e.target.closest('input,select,textarea'))startEdit(ref,c);}} onKeyDown={e=>onKey(e,ref,c)} onPaste={e=>onPaste(e,ref,row,c)} data-cell-id={c.cellId} data-row-id={row.id}>
              {isEditing?<EditableCell label={c.label} value={draftRef.current?.original??v} initialDraft={draftRef.current?.value} type={c.type==='choices'?'select':c.type==='date'?'date':'text'} options={opts} onDraftChange={v=>{if(draftRef.current){draftRef.current.value=v;saveRecovery(draftRef.current);}}} reviewMode={draftRef.current?.reviewMode} onSave={nv=>{if(needsReview.current)throw Error('Connection was interrupted. Keep the draft, then review it with a fresh lock.');return editCell(draftRef.current.row,c,nv,lockRef.current);}} onClose={closeEditor(ref)} onError={setMessage}/>:<span className={`ops-grid-value ${editable?'text-slate-700':'text-slate-500'}`}>{v===''||v==null?<span className="text-slate-300">—</span>:v}</span>}
            </td>;})}
          <td className="text-center ops-grid-actions"><div className="text-xs">{collab.leases.filter(l=>l.rowId===row.id).map(l=><span key={l.id} className="block text-amber-700">{l.kind==='edit'?'Editing':'Reserved'}: {ownsLease(l,collab.auth)?'you':l.by} ({Math.max(0,Math.ceil((l.expiresAt-Date.now())/1000))}s)</span>)}</div><button className="ops-grid-button" disabled={!!editing||!collab.ready||!!collab.own||collab.blocked(row.id)||collab.offline} onClick={()=>startWork(row,false)}>Start Working</button> <button className="ops-grid-button" disabled={!!editing||!collab.ready||!!collab.own||collab.blocked(row.id)||collab.offline} onClick={()=>startWork(row,true)}>Copy & Work</button><br/><Link href={`/tables/${table.id}/history/${row.id}`} title="Transaction history" aria-label="Transaction history">🕒</Link> <button type="button" title="Copy row link" aria-label={`Copy row ${row.rowNumber} link`} disabled={!row.rowNumber} onClick={()=>copyReference(row,true)}>🔗</button></td>
        </tr>)}{!pageRows.length&&<tr><td colSpan={columns.length+2} className="text-center text-slate-400 py-10">{loading?'Loading rows…':rows.length?'No rows match your search or filters.':'No rows in this table yet.'}</td></tr>}</tbody>
      </table>
    </div>
  </div>;
}
