import {cpSync,mkdirSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const here=path.dirname(fileURLToPath(import.meta.url)),tmp=path.join(here,'stage22-app');
rmSync(tmp,{recursive:true,force:true});
try{
  mkdirSync(tmp,{recursive:true});
  cpSync(path.join(here,'../app/lib'),path.join(tmp,'lib'),{recursive:true});
  cpSync(path.join(here,'../app/components/workspace'),path.join(tmp,'workspace'),{recursive:true});
  const cases=process.argv.includes('--view-only')?[[5000,10],[20000,20]]:process.argv.includes('--small')?[[5000,10]]:[[5000,10],[20000,20]];
  for(const [size,actors] of cases){
    const r=spawnSync(process.execPath,[path.join(here,'stage22.test.mjs'),String(size),String(actors),...(process.argv.includes('--view-only')?['--view-only']:[])],{stdio:'inherit',cwd:here});
    if(r.status!==0){process.exitCode=r.status??1;break;}
  }
}finally{rmSync(tmp,{recursive:true,force:true});}
