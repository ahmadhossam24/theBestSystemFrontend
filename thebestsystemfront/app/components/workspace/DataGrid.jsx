"use client";
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import Link from 'next/link';
import EditableCell from '../EditableCell';
import {getCellValue} from '../../lib/data/rowModel.js';
import {projectCells} from '../../lib/data/tableService.js';
import {PAGE_SIZES,clampWidth,widthFor,sameCell,cellKey,rangeBounds,moveCell,pageForRow,toTSV,validateSinglePaste} from './gridLogic.js';
import './grid.css';
export default function DataGrid({table,tables,rows,loading,view,selection,editCell,scope,prefs,setPrefs}){
  const {columns,canEditCol,pageRows,visibleRows,rangeStart,safePage,setPage,datasetFilter,deferredSearch,filters}=view;
  const {selected,pageAllSelected,pageSomeSelected,togglePage,toggleRow}=selection;
  const [active,setActive]=useState(null),[anchor,setAnchor]=useState(null),[editing,setEditing]=useState(null),[message,setMessage]=useState('');
  const refs=useRef(new Map()),pendingFocus=useRef(null),scroll=useRef(null),resize=useRef(null),pendingScroll=useRef(null);
  const rowIndex=useMemo(()=>new Map(visibleRows.map((r,i)=>[r.id,i])),[visibleRows]);
  const colIndex=useMemo(()=>new Map(columns.map((c,i)=>[c.cellId,i])),[columns]);
  const bounds=useMemo(()=>rangeBounds(visibleRows,columns,anchor,active),[visibleRows,columns,anchor,active]);
  const activeOnPage=active&&pageRows.some(r=>r.id===active.rowId)&&colIndex.has(active.cellId);
  const first=pageRows.length&&columns.length?{rowId:pageRows[0].id,cellId:columns[0].cellId}:null;
  const tabCell=activeOnPage?active:first;
  useEffect(()=>{setActive(null);setAnchor(null);setEditing(null);setMessage('');pendingFocus.current=null;},[datasetFilter,deferredSearch,filters]);
  // Clear stale endpoints on schema/permission changes, never use old hidden columns.
  useEffect(()=>{if(active&&(!rowIndex.has(active.rowId)||!colIndex.has(active.cellId))){setActive(null);setAnchor(null);setEditing(null);}else if(anchor&&(!rowIndex.has(anchor.rowId)||!colIndex.has(anchor.cellId)))setAnchor(active);},[rowIndex,colIndex,active,anchor]);
  useLayoutEffect(()=>{if(scroll.current){const id=pendingScroll.current;pendingScroll.current=null;if(id&&columns.length){refs.current.get(cellKey({rowId:id,cellId:columns[0].cellId}))?.scrollIntoView({block:'nearest',inline:'nearest'});}else if(!pendingFocus.current){scroll.current.scrollTop=0;}}},[safePage,prefs.pageSize]);
  useLayoutEffect(()=>{if(pendingFocus.current){const el=refs.current.get(cellKey(pendingFocus.current));if(el){el.focus({preventScroll:true});pendingFocus.current=null;el.scrollIntoView({block:'nearest',inline:'nearest'});}else if(!rowIndex.has(pendingFocus.current.rowId)||!colIndex.has(pendingFocus.current.cellId)){pendingFocus.current=null;}}});
  const focusCell=(ref,extend=false)=>{
    if(!ref)return;setActive(ref);if(!extend)setAnchor(ref);else if(!anchor)setAnchor(active||ref);
    pendingFocus.current=ref;const page=pageForRow(visibleRows,ref.rowId,prefs.pageSize,safePage);if(page!==safePage)setPage(page);
    const el=refs.current.get(cellKey(ref));if(el&&page===safePage){el.focus({preventScroll:true});pendingFocus.current=null;el.scrollIntoView({block:'nearest',inline:'nearest'});}
  };
  const startEdit=(ref,col)=>{if(loading||!canEditCol(col))return;setActive(ref);setAnchor(ref);setEditing(ref);};
  const closeEditor=(ref)=>{
    const fn=(move)=>{setEditing(old=>sameCell(old,ref)?null:old);if(move){const next=move==='stay'?ref:moveCell(visibleRows,columns,ref,move.key,move.shift);focusCell(next||ref);pendingFocus.current=next||ref;}};
    fn.canMove=(key,shift)=>!!moveCell(visibleRows,columns,ref,key,shift);return fn;
  };
  const clipboardMatrix=(wholeRows=false)=>{
    const rs=wholeRows?visibleRows.filter(r=>selected.has(r.id)):bounds?visibleRows.slice(bounds.r0,bounds.r1+1):[];
    const ids=wholeRows?columns.map(c=>c.cellId):bounds?columns.slice(bounds.c0,bounds.c1+1).map(c=>c.cellId):[];
    return projectCells(scope,rs,datasetFilter,ids);
  };
  const copy=async wholeRows=>{const matrix=clipboardMatrix(wholeRows);if(!matrix.length||!matrix[0]?.length)return;try{await navigator.clipboard.writeText(toTSV(matrix));setMessage('Copied to clipboard.');}catch{setMessage(wholeRows?'Clipboard access failed. Focus a checked row’s checkbox and press Ctrl+C (or Cmd+C).':'Clipboard access failed. Focus the grid and press Ctrl+C (or Cmd+C).');}};
  const onCopy=e=>{const checkbox=e.target.closest('input[type=checkbox]');if(!checkbox&&e.target.closest('input,select,textarea,button,a'))return;const matrix=clipboardMatrix(!!checkbox);if(!matrix.length||!matrix[0]?.length)return;e.preventDefault();e.clipboardData.setData('text/plain',toTSV(matrix));setMessage('Copied selection.');};
  const onPaste=(e,ref,row,col)=>{if(e.target.closest('input,select,textarea'))return;e.preventDefault();if(loading||!canEditCol(col)){setMessage('This cell is read-only or unavailable.');return;}if(bounds&&(bounds.r0!==bounds.r1||bounds.c0!==bounds.c1)){setMessage('Select a single editable cell before pasting.');return;}const result=validateSinglePaste(e.clipboardData.getData('text/plain'),col,getCellValue(row,col,tables));if(!result.ok){setMessage(result.message);return;}setMessage('');editCell(row,col,result.value);};
  const onKey=(e,ref,col)=>{
    if(e.target!==e.currentTarget||e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.key==='F2'||e.key==='Enter'&&!e.shiftKey){if(canEditCol(col)&&!loading){e.preventDefault();startEdit(ref,col);return;}if(e.key==='F2')return;}
    if(e.key==='Escape'){e.preventDefault();setAnchor(ref);return;}
    const next=moveCell(visibleRows,columns,ref,e.key,e.shiftKey);if(next){e.preventDefault();focusCell(next,e.shiftKey&&e.key.startsWith('Arrow'));}
  };
  const changeSize=size=>{const id=activeOnPage?active.rowId:pageRows[0]?.id;pendingScroll.current=id;setPage(pageForRow(visibleRows,id,size,1));setPrefs(p=>({...p,pageSize:size}));};
  const setWidth=(id,width)=>setPrefs(p=>({...p,widths:{...p.widths,[id]:clampWidth(width)}}));
  const beginResize=(e,c)=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);resize.current={id:c.cellId,x:e.clientX,w:widthFor(prefs,c.cellId)};};
  return <div className="ops-grid-wrap">
    <div className="ops-grid-controls flex flex-wrap items-center gap-2 mb-2 text-sm text-slate-600">
      <label>Rows per page <select aria-label="Rows per page" value={prefs.pageSize} onChange={e=>changeSize(Number(e.target.value))} className="ops-grid-button">{PAGE_SIZES.map(n=><option key={n} value={n}>{n}</option>)}</select></label>
      <label><input type="checkbox" checked={prefs.density==='compact'} onChange={e=>setPrefs(p=>({...p,density:e.target.checked?'compact':'normal'}))}/> Compact</label>
      <button className="ops-grid-button" onClick={()=>copy(false)} disabled={!bounds}>Copy cells{bounds?` (${bounds.r1-bounds.r0+1} × ${bounds.c1-bounds.c0+1})`:""}</button>
      <button className="ops-grid-button" onClick={()=>copy(true)} disabled={!selected.size}>Copy selected rows{selected.size?` (${selected.size})`:""}</button>
      <button className="ops-grid-button" onClick={()=>setPrefs(p=>({...p,widths:{}}))}>Reset widths</button>
      <span className="text-xs text-slate-500">Click to select · Shift-click or Shift+arrows for range · Enter/F2 or double-click to edit</span>
    </div>
    <p role="status" className="text-xs text-slate-600 min-h-4">{message}</p>
    <div ref={scroll} className={`ops-grid-scroll ${prefs.density==='compact'?'ops-grid-compact':''}`}>
      <table className="ops-grid-table text-left" style={{width:100+columns.reduce((n,c)=>n+(widthFor(prefs,c.cellId)),0)+72}} onCopy={onCopy} aria-label={table.name}>
        <colgroup><col style={{width:100}}/>{columns.map(c=><col key={c.cellId} style={{width:widthFor(prefs,c.cellId)}}/>)}<col style={{width:72}}/></colgroup>
        <thead><tr><th className="ops-grid-ref"><input type="checkbox" aria-label="Select all rows on this page" checked={pageAllSelected} ref={el=>{if(el)el.indeterminate=!pageAllSelected&&pageSomeSelected;}} onChange={e=>togglePage(e.target.checked)} disabled={!pageRows.length}/> <span title="Temporary position in the current view; not a permanent reference">Pos.</span></th>
          {columns.map(c=><th key={c.cellId} title={c.label} className={c.fromDataset?'ops-grid-dataset':''}><span>{c.label}</span>{c.fromDataset&&<small>from {c.datasetName}</small>}<span role="separator" aria-orientation="vertical" aria-label={`Resize ${c.label}`} aria-valuemin={90} aria-valuemax={600} aria-valuenow={widthFor(prefs,c.cellId)} tabIndex={0} className="ops-grid-resize" onPointerDown={e=>beginResize(e,c)} onPointerMove={e=>{if(resize.current?.id===c.cellId&&e.currentTarget.hasPointerCapture(e.pointerId))setWidth(c.cellId,resize.current.w+e.clientX-resize.current.x);}} onLostPointerCapture={()=>{resize.current=null;}} onKeyDown={e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();setWidth(c.cellId,(widthFor(prefs,c.cellId))+(e.key==='ArrowLeft'?-10:10));}}}/></th>)}<th>Actions</th></tr></thead>
        <tbody>{pageRows.map((row,i)=><tr key={row.id} className={selected.has(row.id)?'ops-grid-row-selected':''}>
          <td className="ops-grid-ref"><input type="checkbox" aria-label="Select row" checked={selected.has(row.id)} onChange={e=>toggleRow(row.id,e.target.checked,e.nativeEvent.shiftKey)}/> <span>{rangeStart+i}</span></td>
          {columns.map((c,j)=>{const ref={rowId:row.id,cellId:c.cellId},k=cellKey(ref),v=getCellValue(row,c,tables),editable=canEditCol(c),isEditing=editable&&sameCell(editing,ref),r=rowIndex.get(row.id),inRange=bounds&&r>=bounds.r0&&r<=bounds.r1&&j>=bounds.c0&&j<=bounds.c1;
            const opts=c.type==='choices'?[...new Set(['',...(c.options||[]),v])]:[];
            return <td key={c.cellId} ref={el=>{if(el)refs.current.set(k,el);else refs.current.delete(k);}} tabIndex={sameCell(tabCell,ref)?0:-1} aria-label={`${c.label}: ${v||'empty'}${editable?'':' (read-only)'}`} className={`ops-grid-cell ${inRange?'ops-grid-range':''} ${sameCell(active,ref)?'ops-grid-active':''}`} title={String(v??'')} onFocus={e=>{if(e.target===e.currentTarget&&!sameCell(active,ref)&&!pendingFocus.current){setActive(ref);setAnchor(ref);}}} onPointerDown={e=>{if(e.button===0&&!isEditing&&!e.target.closest('input,select,textarea'))e.preventDefault();}} onClick={e=>{if(!e.target.closest('input,select,textarea')&&!isEditing){focusCell(ref,e.shiftKey);}}} onDoubleClick={e=>{if(!e.target.closest('input,select,textarea'))startEdit(ref,c);}} onKeyDown={e=>onKey(e,ref,c)} onPaste={e=>onPaste(e,ref,row,c)} data-cell-id={c.cellId} data-row-id={row.id}>
              {isEditing?<EditableCell label={c.label} value={v} type={c.type==='choices'?'select':c.type==='date'?'date':'text'} options={opts} onSave={nv=>editCell(row,c,nv)} onClose={closeEditor(ref)} onError={setMessage}/>:<span className={`ops-grid-value ${editable?'text-slate-700':'text-slate-500'}`}>{v===''||v==null?<span className="text-slate-300">—</span>:v}</span>}
            </td>;})}
          <td className="text-center"><Link href={`/tables/${table.id}/history/${row.id}`} title="Transaction history" aria-label="Transaction history">🕒</Link></td>
        </tr>)}{!pageRows.length&&<tr><td colSpan={columns.length+2} className="text-center text-slate-400 py-10">{loading?'Loading rows…':rows.length?'No rows match your search or filters.':'No rows in this table yet.'}</td></tr>}</tbody>
      </table>
    </div>
  </div>;
}
