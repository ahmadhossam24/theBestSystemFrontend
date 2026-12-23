"use client";
import {useState} from "react";
import {useSession} from "../../lib/org/session.js";
import {THEMES} from "../../lib/org/themePrefs.js";
import {chooseTheme,useTheme} from "../../lib/org/useTheme.js";
export default function Appearance(){
 const {user}=useSession(),theme=useTheme(user?.id),[error,setError]=useState("");
 return <section><h1 className="text-xl font-semibold mb-2">Appearance</h1><p className="text-sm text-slate-500 mb-5">Choose your own color theme. Other users are not affected.</p>
 {error&&<p role="alert" className="text-red-600">{error}</p>}
 <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="group" aria-label="Color theme">{THEMES.map(t=><button key={t.id} aria-pressed={theme===t.id} onClick={()=>{try{chooseTheme(user.id,t.id);setError("");}catch{setError("Theme could not be saved in this browser.");}}} className="ops-theme-choice rounded-xl p-3 text-left" style={{border:"2px solid "+(theme===t.id?t.accent:t.border)}}><span className="block rounded-lg overflow-hidden mb-3" style={{background:t.canvas,border:"1px solid "+t.border}}><span className="block h-6" style={{background:t.accent}}/><span className="flex gap-2 p-2"><span className="w-1/4 rounded h-16" style={{background:t.sidebar,border:"1px solid "+t.border}}/><span className="flex-1 grid gap-1">{[1,2,3].map(i=><span key={i} className="h-4 rounded" style={{background:i===2?t.soft:"#ffffff",border:"1px solid "+t.border}}/>)}</span></span></span><span className="font-semibold">{t.name}</span>{theme===t.id&&<span className="float-right text-sm">Selected ✓</span>}</button>)}</div></section>;
}
