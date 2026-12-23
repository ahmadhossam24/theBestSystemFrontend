export const THEMES=[
 {id:"rose",name:"Rose",accent:"#a9365d",canvas:"#fbe2ed",soft:"#fce5ee",border:"#e9becd",sidebar:"#f6cddd"},
 {id:"lavender",name:"Lavender",accent:"#6945a5",canvas:"#ede4ff",soft:"#eee5ff",border:"#d9c9ec",sidebar:"#e3d4fa"},
 {id:"peach",name:"Peach",accent:"#a34832",canvas:"#ffead9",soft:"#ffeadb",border:"#efcbb8",sidebar:"#ffdec5"},
 {id:"sage",name:"Sage",accent:"#366b52",canvas:"#e2f1e8",soft:"#e1f1e6",border:"#c5dece",sidebar:"#cde8d8"},
 {id:"ocean",name:"Ocean Blue",accent:"#1d4ed8",canvas:"#e4efff",soft:"#dbeafe",border:"#cbdcf7",sidebar:"#d4e6ff"},
 {id:"graphite",name:"Graphite",accent:"#475569",canvas:"#e9edf1",soft:"#e2e8f0",border:"#cbd5e1",sidebar:"#dce2e8"}
];
export const DEFAULT_THEME="ocean";
export const normalizeTheme=id=>THEMES.some(t=>t.id===id)?id:DEFAULT_THEME;
export const themeKey=id=>"ops-theme-v1:"+id;
export const themePalette=id=>THEMES.find(t=>t.id===normalizeTheme(id));
export function themeStyle(palette){
 return {
  "--ops-accent":palette.accent,"--ops-canvas":palette.canvas,"--ops-soft":palette.soft,
  "--ops-border":palette.border,"--ops-sidebar":palette.sidebar,"--ops-surface":"#ffffff",
  "--ops-text":"#334155","--ops-header":palette.soft,"--ops-reserved":"#e1f4e8",
  color:"#334155",colorScheme:"light"
 };
}

// A single account-scoped store supplies the picker and the authenticated shell.
// The current tab updates immediately; storage events handle other tabs.
export function createThemeStore(id,storage,eventTarget){
 const key=id==null?null:themeKey(id);
 const read=()=>{try{return key?normalizeTheme(storage?.getItem(key)):DEFAULT_THEME;}catch{return DEFAULT_THEME;}};
 let selected=read();
 const listeners=new Set();
 const publish=next=>{if(next!==selected){selected=next;for(const listener of listeners)listener();}};
 const storageChanged=event=>{if(event.key===key||event.key===null)publish(read());};
 return {
  getSnapshot:()=>selected,
  subscribe(listener){
   listeners.add(listener);
   if(listeners.size===1)eventTarget?.addEventListener("storage",storageChanged);
   return ()=>{listeners.delete(listener);if(!listeners.size)eventTarget?.removeEventListener("storage",storageChanged);};
  },
  select(id){
   if(!key||!THEMES.some(theme=>theme.id===id))return false;
   let saved=false;
   try{if(storage){storage.setItem(key,id);saved=true;}}catch{}
   publish(id);
   return saved;
  }
 };
}
