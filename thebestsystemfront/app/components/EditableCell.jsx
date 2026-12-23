"use client";
import {validateSinglePaste} from './workspace/gridLogic.js';
import {useCellDraft} from './workspace/useCellDraft.js';
// Only rendered during edit mode; display/focus/range state belongs to the grid.
export default function EditableCell({value,type='text',options=[],onSave,onClose,label,onError,onDraftChange,initialDraft,reviewMode=false}){
  const {draft,setDraft,inputRef,saving,error,commit,cancel}=useCellDraft(value,onSave,onClose,initialDraft);
  const props={ref:inputRef,value:draft,disabled:saving,'aria-label':label,onChange:e=>{setDraft(e.target.value);onDraftChange?.(e.target.value); },onBlur:()=>{if(!reviewMode)commit(null);},onPaste:e=>{const text=e.clipboardData.getData('text/plain');const result=validateSinglePaste(text,{type:type==='select'?'choices':type,options},value);if(!result.ok){e.preventDefault();onError?.(result.message);}else if(type!=='text'){e.preventDefault();setDraft(result.value);onDraftChange?.(result.value);onError?.('');}},onKeyDown:e=>{
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();cancel();}
    if(e.key==='Enter'||e.key==='Tab'){
      e.stopPropagation();
      // For Tab at the grid boundary, let the browser leave the grid.
      if(e.key==='Enter'||onClose.canMove?.(e.key,e.shiftKey)){e.preventDefault();commit({key:e.key,shift:e.shiftKey});}
    }
  },className:'w-full min-w-0 rounded-sm border border-blue-400 bg-white px-1 py-0.5 text-sm text-slate-800 outline-none ring-1 ring-blue-400'};
  return <>{type==='select'?<select {...props}>{options.map(opt=><option key={opt} value={opt}>{opt||'— Select —'}</option>)}</select>:<input {...props} type={type==='date'?'date':'text'}/>} {reviewMode&&!saving&&<button onMouseDown={e=>e.preventDefault()} onClick={()=>commit('stay')}>Save reviewed draft</button>}{saving&&<small>Saving…</small>}{error&&<div role="alert" className="text-red-700 whitespace-normal">{error} Draft retained. <button onMouseDown={e=>e.preventDefault()} onClick={()=>commit('stay')}>Retry</button> · <button onMouseDown={e=>e.preventDefault()} onClick={()=>onClose('keep')}>Keep draft and close</button> · <button onMouseDown={e=>e.preventDefault()} onClick={cancel}>Discard</button></div>}</>;
}
