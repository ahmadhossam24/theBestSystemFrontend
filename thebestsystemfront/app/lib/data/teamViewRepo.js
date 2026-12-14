// Independent additive browser store, avoiding migration of existing row data.
// The transaction compares the revision AND appends the audit event atomically.
export function createTeamViewRepo(factory=globalThis.indexedDB,name='ops-team-views-v1'){
  let opening;
  const open=()=>opening||=(new Promise((resolve,reject)=>{const r=factory.open(name,1);r.onupgradeneeded=()=>{r.result.createObjectStore('views',{keyPath:['teamId','tableId']});const audit=r.result.createObjectStore('audit',{keyPath:['teamId','tableId','revision']});audit.createIndex('byTable',['teamId','tableId']);};r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>{db.close();opening=null;};resolve(db);};r.onerror=()=>{opening=null;reject(r.error);};}));
  const read=async(teamId,tableId)=>{const db=await open();return new Promise((resolve,reject)=>{const r=db.transaction('views').objectStore('views').get([teamId,tableId]);r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(r.error);});};
  const change=async({teamId,tableId,expectedRevision,active,actor,at})=>{const db=await open();return new Promise((resolve,reject)=>{
    const tx=db.transaction(['views','audit'],'readwrite'),store=tx.objectStore('views'),r=store.get([teamId,tableId]);let result;
    tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(tx.error||Error('Team view transaction aborted.'));
    r.onsuccess=()=>{const previous=r.result,revision=previous?.revision||0;if(revision!==expectedRevision){result={conflict:true};return;}
      if(!active&&!previous?.active){result={record:previous||null,unchanged:true};return;}
      const record={teamId,tableId,revision:revision+1,active:active?{...active,publishedAt:at,publishedBy:actor.name}:null};
      try{store.put(record);tx.objectStore('audit').add({teamId,tableId,revision:record.revision,type:active?'publish':'clear',actorId:actor.id,actorName:actor.name,at,active:record.active});result={record};}catch(e){tx.abort();reject(e);}
    };
  });};
  const audit=async(teamId,tableId)=>{const db=await open();return new Promise((resolve,reject)=>{const r=db.transaction('audit').objectStore('audit').index('byTable').getAll([teamId,tableId]);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});};
  return {read,change,audit};
}
