"use client";
import {useEffect,useRef} from "react";
// Native modal occupies the top layer even inside long/scrolled parent dialogs.
// Browser provides focus containment and inert background. Cancel restores previous focus.
export default function FocusedConfirmation({title,busy,onCancel,children}){
 const ref=useRef(null);
 useEffect(()=>{const el=ref.current,previous=document.activeElement;el.showModal();return()=>{el.close();if(previous?.isConnected&&!previous.disabled)previous.focus({preventScroll:true});};},[]);
 return <dialog ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();if(!busy)onCancel();}} className="ops-confirmation"><h3 className="mb-3 text-lg font-semibold">{title}</h3><div className="space-y-3 text-sm">{children}</div></dialog>;
}
