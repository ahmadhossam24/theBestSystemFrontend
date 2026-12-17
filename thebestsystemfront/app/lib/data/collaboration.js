// Local lease semantics. A session ID alone never authorizes an edit: its token must match.
export const TTL={reservation:300000,edit:60000};
export const versionOf=r=>r?.version??0;
export const cellStamp=e=>JSON.stringify([e.ownerTableId||null,e.columnKey]);
export const live=(leases,now)=>leases.filter(l=>l.expiresAt>now);
export const ownsLease=(l,auth)=>!!auth&&l.actorId===auth.actorId&&l.sessionId===auth.sessionId;
export function leaseChange(leases,cmd,now){
  const active=live(leases,now),{kind,rowId,actorId,sessionId,token}=cmd;
  if(!TTL[kind]||!rowId||!actorId||!sessionId||!token)throw Error('Invalid lease request.');
  const existing=active.find(l=>l.rowId===rowId&&l.kind===kind);
  if(cmd.action==='release'||cmd.action==='renew'){
    if(!existing||!ownsLease(existing,cmd)||existing.token!==token)throw Error('Lease expired or ownership changed.');
    return cmd.action==='release'?null:{...existing,expiresAt:now+TTL[kind]};
  }
  if(cmd.action!=='acquire')throw Error('Unknown lease action.');
  if(existing)throw Error('This row is already reserved or editing.');
  if(active.some(l=>l.rowId===rowId&&!ownsLease(l,cmd)))throw Error('Another session is working on this row.');
  if(kind==='reservation'&&active.some(l=>l.kind===kind&&l.actorId===actorId))throw Error('Finish or release your current reservation first.');
  return {id:JSON.stringify([rowId,kind]),kind,rowId,actorId,sessionId,token,teamId:cmd.teamId,by:cmd.by,expiresAt:now+TTL[kind]};
}
export function checkWrite(leases,rowIds,auth,now){
  const active=live(leases,now).filter(l=>rowIds.includes(l.rowId));
  if(active.some(l=>auth?.action?.includes('archive')||auth?.action?.includes('restore')||!ownsLease(l,auth)||l.kind==='edit'&&l.token!==auth?.token||l.kind==='reservation'&&l.token!==auth?.reservationToken))throw Error('Row is reserved or locked. Finish active work first.');
  if(auth?.action==='edit'||auth?.action==='undo'){
    const lock=active.find(l=>l.kind==='edit'&&l.rowId===rowIds[0]);
    if(!lock||!ownsLease(lock,auth)||lock.token!==auth.token)throw Error('Edit lock expired or ownership changed.');
  }
}
export function bumpVersion(row,old,events){
  const stamps={...old?.cellStamps};
  for(const e of events)if(e.rowId===row.id&&['edit','bulk-edit','undo'].includes(e.type))stamps[cellStamp(e)]=e.id;
  return {...row,version:versionOf(old)+1,cellStamps:stamps};
}
export function nextAvailable(ids,current,leases,auth,now){
  return ids.slice(ids.indexOf(current)+1).find(id=>!live(leases,now).some(l=>l.rowId===id&&!ownsLease(l,auth)))||null;
}
