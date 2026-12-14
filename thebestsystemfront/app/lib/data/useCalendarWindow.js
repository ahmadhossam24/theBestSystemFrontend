"use client";
import {useEffect,useState} from 'react';
import {activeWindow} from './lifecycle.js';
// Recheck on month boundary, resume and focus. Browser timers may be suspended in background tabs.
export function useCalendarWindow(){
  const [key,setKey]=useState(()=>activeWindow().from);
  useEffect(()=>{const check=()=>setKey(activeWindow().from);const timer=setInterval(check,1000);document.addEventListener('visibilitychange',check);window.addEventListener('focus',check);return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',check);window.removeEventListener('focus',check);};},[]);
  return key;
}
