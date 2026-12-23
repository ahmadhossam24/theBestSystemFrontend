export const THEMES=[
 {id:"rose",name:"Rose",accent:"#a9365d",canvas:"#fff3f7",soft:"#fce5ee",border:"#e9becd",sidebar:"#fff8fa"},
 {id:"lavender",name:"Lavender",accent:"#6945a5",canvas:"#f7f2ff",soft:"#eee5ff",border:"#d9c9ec",sidebar:"#faf7ff"},
 {id:"peach",name:"Peach",accent:"#a34832",canvas:"#fff5ed",soft:"#ffeadb",border:"#efcbb8",sidebar:"#fffbf7"},
 {id:"sage",name:"Sage",accent:"#366b52",canvas:"#f0f7f2",soft:"#e1f1e6",border:"#c5dece",sidebar:"#f7fbf8"},
 {id:"ocean",name:"Ocean Blue",accent:"#1d4ed8",canvas:"#f1f6ff",soft:"#dbeafe",border:"#cbdcf7",sidebar:"#f8fbff"},
 {id:"graphite",name:"Graphite",accent:"#475569",canvas:"#f4f5f7",soft:"#e2e8f0",border:"#cbd5e1",sidebar:"#fafafa"}
];
export const normalizeTheme=id=>THEMES.some(t=>t.id===id)?id:"ocean";
export const themeKey=id=>"ops-theme-v1:"+id;
