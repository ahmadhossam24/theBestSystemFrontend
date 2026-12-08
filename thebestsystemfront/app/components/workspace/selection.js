// Pure ID-based row selection; no range clipboard UI until Stage 15.
export function rangeIds(rows, anchor, rowId, shift) {
  if (!shift || !anchor || anchor===rowId) return [rowId];
  const a=rows.findIndex(r=>r.id===anchor), b=rows.findIndex(r=>r.id===rowId);
  return a<0||b<0?[rowId]:rows.slice(Math.min(a,b),Math.max(a,b)+1).map(r=>r.id);
}
export function updateSelection(prev,ids,checked) {
  const next=new Set(prev);for(const id of ids) checked?next.add(id):next.delete(id);return next;
}
