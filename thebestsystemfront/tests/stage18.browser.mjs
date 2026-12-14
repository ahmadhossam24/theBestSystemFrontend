// Unexecuted full-app acceptance script. Requires a running Next.js app and Playwright.
// Fresh isolated browser context. Never point this at production data.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base=process.env.BASE||'http://localhost:3000';
const browser=await chromium.launch(),context=await browser.newContext({viewport:{width:1600,height:950},timezoneId:'Africa/Cairo'});
const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
const waitRows=n=>p.waitForFunction(n=>document.querySelectorAll('[data-row-number]').length===n,n);
const numbers=async()=>(await p.locator('[data-row-number]').allTextContents()).map(Number);
const gridRow=n=>p.locator('tr').filter({has:p.locator(`[data-row-number="${n}"]`)});
const openTable=async id=>{await p.goto(base+'/tables/'+id);await p.getByRole('table').waitFor();};
const transfer=async(n,target)=>{await gridRow(n).getByRole('checkbox',{name:'Select row'}).check();await p.getByRole('combobox',{name:'Transfer to table'}).selectOption(target);await p.getByRole('button',{name:'Transfer',exact:true}).click();await p.getByRole('button',{name:'Confirm transfer',exact:true}).click();await p.getByText(/Transferred to/).waitFor();};
try{
 await p.goto(base+'/first-run');await p.waitForSelector('form');await p.locator('form input').first().fill('Stage18 Test');await p.locator('input[autocomplete="username"]').fill('director');await p.locator('input[type="password"]').nth(0).fill('secret1');await p.locator('input[type="password"]').nth(1).fill('secret1');await p.getByTestId('demo-checkbox').check();await p.getByTestId('demo-data-checkbox').check();await p.locator('button[type="submit"]').click();await p.getByTestId('demo-data').waitFor({timeout:60000});await p.getByRole('button',{name:'Continue'}).click();await p.getByTestId('actor-bar').waitFor();
 const tables=await p.evaluate(()=>JSON.parse(localStorage.getItem('setup-tables-v2'))),d=tables.find(t=>t.name==='Rejection'),g=tables.find(t=>t.teamId===d.teamId&&t.name==='Accepts');
 await openTable(g.id);await waitRows(8);const n=(await numbers())[0];await transfer(n,'@trash');await waitRows(7);
 await openTable(d.id);await waitRows(24);assert((await numbers()).includes(n));await p.getByRole('combobox',{name:'Filter Current destination'}).selectOption('Trash');await waitRows(1);assert.deepEqual(await numbers(),[n]);await transfer(n,g.id);await waitRows(0);await p.getByRole('button',{name:'Clear all',exact:true}).click();await waitRows(24);
 await openTable(g.id);await waitRows(8);await transfer(n,'@trash');await waitRows(7);await p.getByRole('button',{name:'Team Trash',exact:true}).click();const trash=p.getByRole('dialog',{name:'Team Trash'});await trash.getByRole('button',{name:'Restore',exact:true}).click();await trash.getByRole('combobox',{name:'Restore destination'}).selectOption(g.id);await trash.getByRole('button',{name:'Confirm restore'}).click();await trash.getByText('No records match this view.').waitFor();await trash.getByRole('button',{name:'Close',exact:true}).click();await waitRows(8);
 // Age one dataset-only row using its stored timestamps (test fixture only).
 await openTable(d.id);await waitRows(24);
 const aged=await p.evaluate(async ({id})=>{const req=indexedDB.open('ops-data-v1',3);const db=await new Promise((ok,fail)=>{req.onsuccess=()=>ok(req.result);req.onerror=fail;});const tx=db.transaction('rows','readwrite'),store=tx.objectStore('rows'),r=store.index('byDataset').getAll(id);const result=await new Promise((ok,fail)=>{r.onsuccess=()=>ok(r.result);r.onerror=fail;});const row=result.find(x=>!x.generalTableId&&!x.trash);const old=new Date(Date.now()-150*86400000).toISOString();row.createdAt=old;row.values.uploadDate=old.slice(0,10)+' 09:00';store.put(row);await new Promise((ok,fail)=>{tx.oncomplete=ok;tx.onabort=fail;});db.close();return row.rowNumber;},{id:d.id});
 await p.reload();await waitRows(23);assert(!(await numbers()).includes(aged));await p.getByRole('button',{name:'Historical data',exact:true}).click();const history=p.getByRole('dialog',{name:'Historical data'});await history.getByRole('cell',{name:String(aged),exact:true}).waitFor();await history.getByRole('button',{name:'History',exact:true}).click();await history.getByText(`History · Row #${aged}`).waitFor();await history.getByRole('button',{name:'Close',exact:true}).click();assert.deepEqual(errors,[]);console.log('Stage 18 browser acceptance passed');
}finally{await browser.close();}
