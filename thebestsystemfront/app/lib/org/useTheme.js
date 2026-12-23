"use client";
import {useEffect,useState} from "react";
import {normalizeTheme,themeKey} from "./themePrefs.js";
const EVENT="ops-theme-changed";
export function useTheme(id){
 const [state,setState]=useState({id:null,theme:"ocean"});
 useEffect(()=>{const load=()=>{let theme="ocean";try{if(id)theme=normalizeTheme(localStorage.getItem(themeKey(id)));}catch{}setState({id,theme});};
 load();window.addEventListener(EVENT,load);const storage=e=>{if(e.key===themeKey(id))load();};window.addEventListener("storage",storage);
 return()=>{window.removeEventListener(EVENT,load);window.removeEventListener("storage",storage);};},[id]);
 return state.id===id?state.theme:"ocean";
}
export function chooseTheme(id,theme){if(!id)return;localStorage.setItem(themeKey(id),normalizeTheme(theme));window.dispatchEvent(new Event(EVENT));}
