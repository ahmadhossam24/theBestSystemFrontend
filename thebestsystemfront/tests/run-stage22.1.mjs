import {cpSync,mkdirSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),tmp=path.join(here,'stage22-refinements-app');
try{
 mkdirSync(tmp,{recursive:true});
 cpSync(path.join(here,'../app/lib'),path.join(tmp,'lib'),{recursive:true});
 const r=spawnSync(process.execPath,[path.join(here,'stage22.1.test.mjs')],{cwd:here,stdio:'inherit'});process.exitCode=r.status??1;
}finally{rmSync(tmp,{recursive:true,force:true});}
