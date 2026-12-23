// One explicitly reviewed draft per actor/table/tab. Storage contains only the
// edited cell, not a copy of the business row, token, other cells or customer identity.
const key=(actor,table,tab)=>JSON.stringify(['ops-draft-v1',actor,table,tab]);
export function readDraft(storage,actor,table,tab){
  try{const d=JSON.parse(storage.getItem(key(actor,table,tab)));return d&&typeof d.rowId==='string'&&typeof d.cellId==='string'&&Number.isSafeInteger(d.version)&&typeof d.value==='string'?d:null;}catch{return null;}
}
export function storeDraft(storage,actor,table,tab,draft){
  const k=key(actor,table,tab);
  try{if(!draft||draft.value===draft.original)storage.removeItem(k);else storage.setItem(k,JSON.stringify({rowId:draft.rowId,cellId:draft.cellId,version:draft.version,value:String(draft.value??'')}));return true;}catch{return false;}
}
export function reviewDraft(draft,rows,columns,canEdit,versionOf){
  if(!draft)return null;
  const row=rows.find(r=>r.id===draft.rowId),column=columns.find(c=>c.cellId===draft.cellId);
  if(!row||!column||!canEdit(column))return null;
  return {row,column,changed:versionOf(row)!==draft.version};
}
