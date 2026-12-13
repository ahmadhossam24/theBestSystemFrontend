// Full application acceptance script. Run with root app dependencies, Playwright and Chromium.
import {chromium} from 'playwright';
import * as XLSX from 'xlsx';
import assert from 'node:assert/strict';
const base=process.env.BASE||'http://localhost:3000';
const browser=await chromium.launch(),context=await browser.newContext({viewport:{width:1600,height:950},timezoneId:'Africa/Cairo'});
const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
const waitRows=n=>p.waitForFunction(n=>document.querySelectorAll('[data-row-number]').length===n,n);
const numbers=async()=>(await p.locator('[data-row-number]').allTextContents()).map(Number);
const open=async()=>{await p.getByTestId('manage-batches').click();await p.getByRole('dialog',{name:'Upload batches'}).waitFor();};
const close=async()=>p.getByRole('dialog',{name:'Upload batches'}).getByRole('button',{name:'Close',exact:true}).click();
const confirm=async()=>{const pre=p.getByTestId('archive-preview');await pre.waitFor();const legacy=pre.getByRole('checkbox');if(await legacy.count())await legacy.check();await pre.getByRole('button',{name:'Confirm',exact:true}).click();await p.getByText(/dataset rows changed\. General tables were not modified/).waitFor();};
try{
 await p.goto(base+'/first-run');await p.waitForSelector('form');await p.locator('form input').first().fill('Stage17 Test');await p.locator('input[autocomplete="username"]').fill('director');await p.locator('input[type="password"]').nth(0).fill('secret1');await p.locator('input[type="password"]').nth(1).fill('secret1');await p.getByTestId('demo-checkbox').check();await p.getByTestId('demo-data-checkbox').check();await p.locator('button[type="submit"]').click();await p.getByTestId('demo-data').waitFor({timeout:60000});await p.getByRole('button',{name:'Continue'}).click();await p.getByTestId('actor-bar').waitFor();
 const tables=await p.evaluate(()=>JSON.parse(localStorage.getItem('setup-tables-v2'))),d=tables.find(t=>t.name==='Rejection'),g=tables.find(t=>t.teamId===d.teamId&&t.name==='Accepts');
 const url=base+'/tables/'+d.id;await p.goto(url);await waitRows(24);const original=await numbers();
 const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['Name','Contact phone'],['Test A','0012345678'],['Test B','00 12345678']]),'Leads');const buffer=XLSX.write(wb,{type:'buffer',bookType:'xlsx'});
 await p.getByTestId('import-file').setInputFiles({name:'stage17.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer});await p.getByTestId('duplicate-warning').waitFor();assert((await p.getByTestId('duplicate-warning').innerText()).includes('2 incoming'));await p.getByRole('button',{name:'Import 2 rows',exact:true}).click();await waitRows(26);const imported=(await numbers()).filter(n=>!original.includes(n));assert.equal(imported.length,2);
 await p.locator('tr').filter({has:p.locator(`[data-row-number="${imported[0]}"]`)}).getByRole('checkbox',{name:'Select row'}).check();await p.getByRole('button',{name:/Archive selected dataset rows/}).click();await confirm();await close();await waitRows(25);
 await open();const batch=p.locator('article').filter({hasText:'stage17.xlsx'});await batch.getByRole('checkbox').check();await p.getByRole('button',{name:/Archive selected batches/}).click();await confirm();await close();await waitRows(24);
 await p.goto(base+'/tables/'+g.id);await waitRows(8);await p.goto(url);await waitRows(24);
 await open();await p.locator('article').filter({hasText:'stage17.xlsx'}).getByRole('checkbox').check();await p.getByRole('button',{name:/Restore selected batches/}).click();await confirm();await close();await waitRows(25);assert(!(await numbers()).includes(imported[0]));
 await open();await p.getByRole('combobox',{name:'Individual archive filter'}).selectOption('excluded');await p.getByRole('checkbox',{name:`Select row ${imported[0]}`}).check();await p.getByRole('button',{name:/Restore rows/}).click();await confirm();await close();await waitRows(26);assert.deepEqual(await numbers(),[...original,...imported]);
 await p.reload();await waitRows(26);assert.deepEqual(errors,[]);console.log('Stage 17 browser acceptance passed');
}finally{await browser.close();}
