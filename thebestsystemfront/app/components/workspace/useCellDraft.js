"use client";
import {useLayoutEffect,useRef,useState} from 'react';
export function useCellDraft(value,onSave,onClose,initialDraft){
  const [draft,setDraft]=useState(initialDraft??value??''),[saving,setSaving]=useState(false),[error,setError]=useState('');
  const inputRef=useRef(null), done=useRef(false);
  useLayoutEffect(()=>{const el=inputRef.current;el?.focus();if(el?.type==='text')el.select();},[]);
  const finish=async(save,move)=>{
    if(done.current)return;done.current=true;
    if(save&&draft!==value){setSaving(true);setError('');try{await onSave(draft);onClose(move);}catch(e){setError(e.message||'Save failed. Draft retained.');done.current=false;setSaving(false);}}else onClose(move);
  };
  return {draft,setDraft,inputRef,saving,error,commit:(move)=>finish(true,move),cancel:()=>finish(false,'stay')};
}
