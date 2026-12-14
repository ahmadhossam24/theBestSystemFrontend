// Permanent team-local identity. No positional or phone-number identity.
export const validRowNumber = n => Number.isSafeInteger(n) && n > 0;
export function parseRowNumber(value) {
  const text=String(value??'').trim().replace(/^#/, '');
  return /^\d+$/.test(text)&&validRowNumber(Number(text))?Number(text):null;
}
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const timestamp=value=>{const raw=String(value||'').trim().replace(' ','T');if(!raw)return NaN;return Date.parse(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(raw)?raw+'Z':raw);};
const legacyDate=r=>{const created=timestamp(r.createdAt);if(Number.isFinite(created))return created;const upload=timestamp(r.values?.uploadDate);return Number.isFinite(upload)?upload:Infinity;};
export function planRowNumbers(existing,incoming,tables,counters={}) {
  const teamByTable=new Map(tables.map(t=>[t.id,t.teamId]));
  const teams=new Set(teamByTable.values());
  const teamOf=r=>{
    const known=[r.datasetTableId,r.generalTableId].map(id=>teamByTable.get(id)).filter(Boolean);
    const distinct=new Set([...known,...(r.teamId?[r.teamId]:[])]);
    if(known.length&&distinct.size>1)throw Error('Inconsistent row team membership. No numbers were assigned.');
    return known[0]||(teams.has(r.teamId)?r.teamId:null);
  };
  const high=new Map([...teams].map(t=>[t,0]));
  for(const t of teams){const n=Object.hasOwn(counters,t)?counters[t]:0;if(!Number.isSafeInteger(n)||n<0)throw Error('Invalid row sequence.');high.set(t,n);}
  const occupied=new Set(), old=new Map(existing.map(r=>[r.id,r])), migrated=new Map(), legacy=[];
  for(const row of existing){const teamId=teamOf(row);if(!teamId)continue;
    if(row.rowNumber==null){legacy.push({...row,teamId});continue;}
    if(!validRowNumber(row.rowNumber))throw Error('Invalid permanent row number.');
    const key=JSON.stringify([teamId,row.rowNumber]);if(occupied.has(key))throw Error('Duplicate permanent row number.');occupied.add(key);
    high.set(teamId,Math.max(high.get(teamId)||0,row.rowNumber));
    if(row.teamId!==teamId)migrated.set(row.id,{...row,teamId});
  }
  function allocate(row,teamId){const rowNumber=(high.get(teamId)||0)+1;if(!validRowNumber(rowNumber))throw Error('Row sequence exhausted.');high.set(teamId,rowNumber);return {...row,teamId,rowNumber};}
  legacy.sort((a,b)=>cmp(legacyDate(a),legacyDate(b))||cmp(a.id,b.id));
  for(const row of legacy)migrated.set(row.id,allocate(row,row.teamId));
  const seen=new Set();
  const committed=incoming.map(row=>{
    if(!row.id||seen.has(row.id))throw Error('Duplicate or missing row ID in write.');seen.add(row.id);
    const teamId=teamOf(row);if(!teamId)throw Error('Cannot determine row team.');
    if((![row.datasetTableId,row.generalTableId].some(Boolean)&&!row.trash)||[row.datasetTableId,row.generalTableId].some(id=>id&&teamByTable.get(id)!==teamId))throw Error('Row membership is outside its team catalog.');
    if(row.trash&&(row.generalTableId||teamByTable.has(row.trash.previousTableId)&&teamByTable.get(row.trash.previousTableId)!==teamId))throw Error("Invalid Trash membership.");
    const previous=migrated.get(row.id)||old.get(row.id);
    if(previous){if(teamOf(previous)!==teamId||!validRowNumber(previous.rowNumber))throw Error('Cannot change row identity.');
      if(row.rowNumber!=null&&row.rowNumber!==previous.rowNumber)throw Error('Cannot change permanent row number.');
      return {...row,teamId,rowNumber:previous.rowNumber};}
    if(row.rowNumber!=null)throw Error('New rows cannot supply a permanent number.');
    return allocate(row,teamId);
  });
  return {migrated:[...migrated.values()].filter(r=>!seen.has(r.id)),committed,counters:Object.fromEntries(high)};
}
export function rowReference(team,row){return `${team?.name||row.teamId} · Row #${row.rowNumber} [team: ${row.teamId}]`;}
export function rowLinkPath(table,row){return `/tables/${encodeURIComponent(table.id)}?${new URLSearchParams({team:table.teamId,row:String(row.rowNumber)})}`;}
