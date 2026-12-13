// Pure grid helpers. Cell references are IDs, never persisted positional indices.
export const PAGE_SIZES=[10,50,100,200];
export const DEFAULT_PREFS={pageSize:50,density:'normal',widths:{}};
export const clampWidth=n=>Math.max(90,Math.min(600,Math.round(n)));
export function normalizePrefs(raw){
  const widths=Object.create(null);
  for(const [k,v] of Object.entries(raw?.widths||{}))if(typeof v==='number'&&Number.isFinite(v))widths[k]=clampWidth(v);
  return {pageSize:PAGE_SIZES.includes(raw?.pageSize)?raw.pageSize:50,density:raw?.density==='compact'?'compact':'normal',widths,sort:typeof raw?.sort?.cellId==='string'&&['asc','desc'].includes(raw.sort.direction)?{cellId:raw.sort.cellId,direction:raw.sort.direction}:{cellId:'@rowNumber',direction:'asc'}};
}
export const widthFor=(prefs,id)=>Object.hasOwn(prefs.widths,id)&&typeof prefs.widths[id]==='number'?prefs.widths[id]:160;
export const prefsKey=(userId,tableId)=>`ops-grid-v1:${JSON.stringify([userId,tableId])}`;
export const sameCell=(a,b)=>!!a&&!!b&&a.rowId===b.rowId&&a.cellId===b.cellId;
export const cellKey=ref=>JSON.stringify([ref.rowId,ref.cellId]);
export function locate(rows,cols,ref){return {r:rows.findIndex(x=>x.id===ref?.rowId),c:cols.findIndex(x=>x.cellId===ref?.cellId)};}
export function rangeBounds(rows,cols,a,b){
  const x=locate(rows,cols,a),y=locate(rows,cols,b);
  if([x.r,x.c,y.r,y.c].some(n=>n<0))return null;
  return {r0:Math.min(x.r,y.r),r1:Math.max(x.r,y.r),c0:Math.min(x.c,y.c),c1:Math.max(x.c,y.c)};
}
export function moveCell(rows,cols,ref,key,shift=false){
  let {r,c}=locate(rows,cols,ref);
  if(r<0||c<0)return null;
  if(key==='Tab'){
    const i=r*cols.length+c+(shift?-1:1);
    if(i<0||i>=rows.length*cols.length)return null;
    r=Math.floor(i/cols.length);c=i%cols.length;
  }else{
    if(key==='ArrowUp')r--;else if(key==='ArrowDown'||key==='Enter')r+=key==='Enter'&&shift?-1:1;
    else if(key==='ArrowLeft')c--;else if(key==='ArrowRight')c++;else return null;
    r=Math.max(0,Math.min(rows.length-1,r));c=Math.max(0,Math.min(cols.length-1,c));
  }
  return {rowId:rows[r].id,cellId:cols[c].cellId};
}
export function pageForRow(rows,rowId,size,fallback=1){const i=rows.findIndex(r=>r.id===rowId);return i<0?fallback:Math.floor(i/size)+1;}
// Quote fields containing delimiters; preserve plain single-cell values exactly.
export function toTSV(matrix){
  if(matrix.length===1&&matrix[0].length===1)return String(matrix[0][0]??'');
  return matrix.map(row=>row.map(v=>{const s=String(v??'');return /[\t\r\n"]/.test(s)?`"${s.replaceAll('"','""')}"`:s;}).join('\t')).join('\n');
}
export function validateSinglePaste(text,col,old){
  if(typeof text!=='string'||/[\t\r\n]/.test(text))return {ok:false,message:'Paste one cell at a time (no tabs or line breaks).'};
  if(col.type==='choices'&&text!==''&&text!==old&&!col.options?.includes(text))return {ok:false,message:'Choose a value from the column options.'};
  if(col.type==='date'&&text!==''){
    const date=new Date(`${text}T00:00:00Z`);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(text)||!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==text)return {ok:false,message:'Enter a valid date (YYYY-MM-DD).'};
  }
  return {ok:true,value:text};
}
