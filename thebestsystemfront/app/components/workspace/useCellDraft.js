"use client";
import {useLayoutEffect,useRef,useState} from 'react';
// Editor mounted only for the active cell. Keep draft independent of incoming values.
export function useCellDraft(value,onSave,onClose){
  const [draft,setDraft]=useState(value??'');
  const inputRef=useRef(null), done=useRef(false);
  useLayoutEffect(()=>{const el=inputRef.current;el?.focus();if(el?.type==='text')el.select();},[]);
  const finish=(save,move)=>{
    if(done.current)return;done.current=true;
    if(save&&draft!==value)onSave(draft);
    onClose(move);
  };
  return {draft,setDraft,inputRef,commit:(move)=>finish(true,move),cancel:()=>finish(false,'stay')};
}
