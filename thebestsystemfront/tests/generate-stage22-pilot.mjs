// Run from the complete frontend project, which has xlsx installed.
import {createRequire} from 'node:module';
const XLSX=createRequire(import.meta.url)('xlsx');
import {mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {headers,pilotRows} from './stage22-fixture.mjs';
const dir=resolve(process.argv[2]||'stage22-pilot-data');
mkdirSync(dir,{recursive:true});
for(const [file,size,offset] of [['pilot-5000.xlsx',5000,0],['pilot-20000.xlsx',20000,0],['pilot-extra-10.xlsx',10,20000]]){
  const w=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(w,XLSX.utils.aoa_to_sheet([headers,...pilotRows(size,offset)]),'Synthetic customers');
  XLSX.writeFile(w,join(dir,file));
  console.log(file,size,'synthetic rows');
}
