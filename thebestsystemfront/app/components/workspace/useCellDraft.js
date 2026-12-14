"use client";
import {useLayoutEffect,useRef,useState} from 'react';
// Editor mounted only for the active cell. Keep draft independent of incoming values.
export function useCellDraft(value,onSave,onClose){
  const [draft,setDraft]=useState(value??''),[saving,setSaving]=useState(false);
  const inputRef=useRef(null), done=useRef(false);
  useLayoutEffect(()=>{const el=inputRef.current;el?.focus();if(el?.type==='text')el.select();},[]);
  const finish=async(save,move)=>{
    if(done.current)return;done.current=true;
    if(save&&draft!==value){setSaving(true);try{await onSave(draft);}finally{onClose(move);}}else onClose(move);
  };
  return {draft,setDraft,inputRef,saving,commit:(move)=>finish(true,move),cancel:()=>finish(false,'stay')};
}
