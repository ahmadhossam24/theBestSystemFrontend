"use client";
import {useState,useEffect} from 'react';
import {normalizePrefs,prefsKey,DEFAULT_PREFS} from './gridLogic.js';
export function useGridPreferences(userId,tableId){
  const key=prefsKey(userId,tableId);
  const [prefs,setPrefs]=useState(()=>{try{return normalizePrefs(JSON.parse(localStorage.getItem(key)));}catch{return normalizePrefs(DEFAULT_PREFS);}});
  useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(prefs));}catch{/* preferences are optional */}},[key,prefs]);
  return [prefs,setPrefs];
}
