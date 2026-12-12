import {cpSync,mkdirSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const here=path.dirname(fileURLToPath(import.meta.url)),tmp=path.join(here,'stage15-app');
rmSync(tmp,{recursive:true,force:true});
try{
  mkdirSync(tmp,{recursive:true});
  cpSync(path.join(here,'../app/lib'),path.join(tmp,'lib'),{recursive:true});
  cpSync(path.join(here,'../app/components/workspace/gridLogic.js'),path.join(tmp,'gridLogic.js'));
  const result=spawnSync(process.execPath,[path.join(here,'stage15.test.mjs')],{stdio:'inherit',cwd:here});
  process.exitCode=result.status??1;
}finally{rmSync(tmp,{recursive:true,force:true});}
