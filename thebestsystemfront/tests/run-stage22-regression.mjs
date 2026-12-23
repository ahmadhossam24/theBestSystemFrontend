// Run sequentially: previous runners use temporary directories under tests/.
import {cpSync,existsSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const here=path.dirname(fileURLToPath(import.meta.url));
const run=file=>{
  console.log('\n=== '+file+' ===');
  const r=spawnSync(process.execPath,[path.join(here,file)],{cwd:here,stdio:'inherit'});
  if(r.status!==0)throw Error(file+' failed (exit '+r.status+')');
};
const org=path.join(here,'org'),data=path.join(here,'data');
if(existsSync(org)||existsSync(data))throw Error('tests/org or tests/data exists. Inspect before running; these names are reserved for test copies.');
run('run-tests.mjs');
for(let i=13;i<=21;i++)run('run-stage'+i+'.mjs');
run('stage21-transport.test.mjs');
try{
  cpSync(path.join(here,'../app/lib/org'),org,{recursive:true});
  cpSync(path.join(here,'../app/lib/data'),data,{recursive:true});
  for(const name of ['seed','routes','perms.data','export'])run(name+'.test.mjs');
}finally{rmSync(org,{recursive:true,force:true});rmSync(data,{recursive:true,force:true});}
console.log('Accumulated regression suites passed.');
