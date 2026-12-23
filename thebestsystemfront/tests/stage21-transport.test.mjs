import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
const url=new URL('../app/lib/data/liveEvents.js',import.meta.url).href;
const workerCode=`
const {parentPort,workerData}=require('node:worker_threads');
globalThis.window={};
(async()=>{
 const live=await import(workerData);
 live.subscribeLive(e=>parentPort.postMessage({event:e}));
 parentPort.on('message',m=>{
  if(m.mode)live.setEventFault(m.mode);
  if(m.pub)live.publishLive('rows','team',null,m.pub);
  if(m.flush)live.flushHeldEvents();
  parentPort.postMessage({ack:m.id});
 });
 parentPort.postMessage({ready:true});
})();
`;
const create=()=>new Worker(workerCode,{eval:true,workerData:url});
const a=create(),b=create();
const wait=(w,predicate,ms=2000)=>new Promise((resolve,reject)=>{
 const t=setTimeout(()=>{w.off('message',listen);reject(Error('Timeout'));},ms);
 const listen=m=>{if(predicate(m)){clearTimeout(t);w.off('message',listen);resolve(m);}};
 w.on('message',listen);
});
const values=[];b.on('message',m=>{if(m.event)values.push(m.event.revision);});
let id=0;const command=async m=>{const ack=++id;const p=wait(a,x=>x.ack===ack);a.postMessage({...m,id:ack});await p;};
const delay=ms=>new Promise(r=>setTimeout(r,ms));
try{
 await Promise.all([wait(a,x=>x.ready),wait(b,x=>x.ready)]);
 let p=wait(b,x=>x.event?.revision===1);await command({pub:1});await p;
 assert.deepEqual(values,[1]);console.log('PASS separate native BroadcastChannel participants receive invalidation');
 await command({mode:'drop',pub:2});await delay(100);assert.deepEqual(values,[1]);console.log('PASS drop mode suppresses outgoing hint');
 p=wait(b,x=>x.event?.revision===3);await command({mode:'duplicate',pub:3});await p;await delay(100);assert.deepEqual(values,[1,3,3]);console.log('PASS duplicate mode repeats only metadata hint');
 await command({mode:'hold',pub:4});await command({pub:5});await delay(100);assert.deepEqual(values,[1,3,3]);
 p=wait(b,x=>x.event?.revision===4);await command({flush:true});await p;assert.deepEqual(values,[1,3,3,5,4]);console.log('PASS held messages delivered in reverse order');
 console.log('4 Stage 21 native transport checks passed');
}finally{await Promise.all([a.terminate(),b.terminate()]);}
