// Independent tab login and reload-stable lease ownership, for the local demo only.
export const ACTOR_KEY='ops-demo-actor-v3', TAB_KEY='ops-demo-tab-v3';
export function selectTabId(storage,navigation,uuid){
  const prior=storage.getItem(TAB_KEY);
  const id=prior&&['reload','back_forward'].includes(navigation)?prior:uuid();
  storage.setItem(TAB_KEY,id);return id;
}
let tabId,initializing;
export function initializeDemoTab(){
  if(initializing)return initializing;
  initializing=(async()=>{
    const storage=sessionStorage, nav=performance.getEntriesByType('navigation')[0]?.type;
    let id=selectTabId(storage,nav,()=>crypto.randomUUID());
    // Cloned sessionStorage must not confer ownership. Hold a document-scoped
    // Web Lock for the chosen ID; a duplicate tab gets its own ID.
    if(navigator.locks){
      const claim=key=>new Promise((resolve,reject)=>{
        navigator.locks.request('ops-demo-tab:'+key,{ifAvailable:true},lock=>{
          resolve(!!lock);if(lock)return new Promise(()=>{});
        }).catch(reject);
      });
      try{if(!await claim(id)){id=crypto.randomUUID();storage.setItem(TAB_KEY,id);await claim(id);}}catch{
        // Do not inherit an ownership ID if the browser rejected the collision check.
        id=crypto.randomUUID();storage.setItem(TAB_KEY,id);
      }
    }
    tabId=id;return id;
  })();
  return initializing;
}
export function currentTabId(){return tabId;}
export function readDemoActor(){try{return sessionStorage.getItem(ACTOR_KEY)||null;}catch{return null;}}
export function writeDemoActor(id){if(id)sessionStorage.setItem(ACTOR_KEY,id);else sessionStorage.removeItem(ACTOR_KEY);}
