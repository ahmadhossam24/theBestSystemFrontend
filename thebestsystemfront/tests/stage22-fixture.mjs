// Synthetic only. Never dial these identifiers; use a text editor as the dialer.
export const headers=['Name','Contact phone','Agent','Feedback','Agent notes'];
export function pilotRows(size, offset=0){
  return Array.from({length:size},(_,i)=>{
    const n=offset+i+1;
    // First two share a deliberately invalid, leading-zero phone identifier.
    const phone='00000'+String(n===2?1:n).padStart(6,'0');
    return ['PILOT Customer '+String(n).padStart(5,'0'),phone,'',
      n%4===0?'No Answer':n%4===1?'Accept':n%4===2?'Next time':'',
      'Synthetic training only'];
  });
}
