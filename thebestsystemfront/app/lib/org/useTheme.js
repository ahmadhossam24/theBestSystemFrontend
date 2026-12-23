"use client";
import {createContext,useContext,useMemo,useSyncExternalStore} from "react";
import {createThemeStore,DEFAULT_THEME,themePalette} from "./themePrefs.js";

export const ThemeContext=createContext(null);
const serverTheme=()=>DEFAULT_THEME;
function browserStorage(){
 try{return typeof window!=="undefined"?window.localStorage:null;}catch{return null;}
}
export function useThemePreference(id){
 const store=useMemo(()=>createThemeStore(id,browserStorage(),typeof window!=="undefined"?window:null),[id]);
 const theme=useSyncExternalStore(store.subscribe,store.getSnapshot,serverTheme);
 return useMemo(()=>({theme,palette:themePalette(theme),selectTheme:store.select}),[theme,store]);
}
export function useTheme(){
 const context=useContext(ThemeContext);
 if(!context)throw new Error("Appearance must be rendered inside the authenticated app shell.");
 return context;
}
