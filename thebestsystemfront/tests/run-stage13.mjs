import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const dir=path.dirname(fileURLToPath(import.meta.url));
const tmp=path.join(dir,'stage13-app');
rmSync(tmp,{recursive:true,force:true});
try {
  mkdirSync(tmp,{recursive:true});
  cpSync(path.join(dir,'../app/lib'),path.join(tmp,'lib'),{recursive:true});
  cpSync(path.join(dir,'../app/setup-table/lib'),path.join(tmp,'setup-table/lib'),{recursive:true});
  const r=spawnSync(process.execPath,[path.join(dir,'stage13.test.mjs')],{stdio:'inherit',cwd:dir});
  process.exitCode=r.status??1;
} finally {rmSync(tmp,{recursive:true,force:true});}
