// Stage 18. Calendar dates in the team's business timezone; no rolling 60-day window.
export const TRASH_ID='@trash';
export const DESTINATION_CELL='@currentDestination';
const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'});
export function cairoDay(value){
  if(value==null||value==='')return null;
  const d=value instanceof Date?value:new Date(value);
  if(!Number.isFinite(d.getTime()))return null;
  const p=Object.fromEntries(formatter.formatToParts(d).map(x=>[x.type,x.value]));return `${p.year}-${p.month}-${p.day}`;
}
function validDay(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s||''))return null;const d=new Date(s+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s?s:null;}
export function activeWindow(now=new Date()){
  const today=cairoDay(now);if(!today)throw Error('Invalid business clock.');
  const [y,m]=today.split('-').map(Number);const first=(offset)=>new Date(Date.UTC(y,m-1+offset,1)).toISOString().slice(0,10);
  return {from:first(-1),until:first(1)};
}
export function uploadDay(row){return cairoDay(row.createdAt)||validDay(String(row.values?.uploadDate||'').slice(0,10));}
export function membershipDay(row,table){return table.tableType==='dataset'?uploadDay(row):cairoDay(row.generalEnteredAt);}
export function inWindow(day,window){return !!day&&day>=window.from&&day<window.until;}
export function activeMembership(row,table,now=new Date()){ 
  const member=table.tableType==='dataset'?row.datasetTableId===table.id&&!row.datasetBatchArchived&&!row.datasetExcluded:!row.trash&&row.generalTableId===table.id;
  return member&&inWindow(membershipDay(row,table),now?.from&&now?.until?now:activeWindow(now));
}
export function historicalMatch(day,{from='',to='',includeUnknown=false}={}){
  if((from&&!validDay(from))||(to&&!validDay(to))||(from&&to&&from>to))throw Error('Invalid historical date range.');
  if(!day)return includeUnknown===true;
  return (!from||day>=from)&&(!to||day<=to);
}
// Only an upload to the current general table or a matching latest transfer proves entry.
// Never infer entry from updatedAt or from a dataset upload.
export function migrateGeneralEntry(row,events){
  if(!row.generalTableId||Object.hasOwn(row,'generalEnteredAt'))return row;
  const changes=events.filter(e=>e.type==='transfer'||e.type==='trash'||e.type==='restoreTrash').sort((a,b)=>String(b.at).localeCompare(String(a.at)));
  const latest=changes[0];
  const ambiguous=latest&&changes[1]?.at===latest.at;
  const uploads=events.filter(e=>e.type==='upload'&&e.tableId===row.generalTableId);
  const evidence=latest?(!ambiguous&&latest.toTableId===row.generalTableId?latest.at:null):uploads.length===1?uploads[0].at:null;
  return {...row,generalEnteredAt:cairoDay(evidence)?evidence:null,generalEntrySource:cairoDay(evidence)?'history':'unknown'};
}
export function destinationLabel(row,tables,allowedIds){
  if(row.trash)return 'Trash';if(!row.generalTableId)return 'None';
  if(allowedIds&&!allowedIds.includes(row.generalTableId))return 'Restricted destination';
  const name=tables.find(t=>t.id===row.generalTableId)?.name;return name?(['Trash','None','Restricted destination','Unavailable destination'].includes(name)?`${name} (table)`:name):'Unavailable destination';
}
export const destinationSignature=row=>JSON.stringify([row.id,row.generalTableId||null,row.generalEnteredAt??null,row.trash||null,!!row.datasetBatchArchived,row.datasetExcluded||null]);
export const transferToken=(tableId,targetId,rows)=>JSON.stringify([tableId,targetId,rows.map(destinationSignature).sort()]);

// Trash has both a lifecycle timestamp and the prior general membership timestamp.
// A recent Trash event cannot make an older/unknown membership exportable as active.
export function activeTrash(row,window){
  return !!row.trash&&inWindow(cairoDay(row.trash.at),window)&&inWindow(cairoDay(row.trash.previousEnteredAt),window);
}
export function activeBatchRow(row,batch,window){
  return inWindow(uploadDay(row),window)&&(!batch||inWindow(cairoDay(batch.uploadedAt),window));
}
