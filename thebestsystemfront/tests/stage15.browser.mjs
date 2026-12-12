// Run against a local dev/production server with Playwright installed.
// New isolated context, demo data only. No fixture files required.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base=process.env.BASE||'http://localhost:3000';
const browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:1600,height:950},timezoneId:'Africa/Cairo',permissions:['clipboard-read','clipboard-write']});
const p=await context.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
const grid=p.locator('.ops-grid-table');const cell=(key,n=0)=>grid.locator(`[data-cell-id="${key}"]`).nth(n);
const size=p.getByRole('combobox',{name:'Rows per page'});
const waitRows=n=>p.waitForFunction(n=>document.querySelectorAll('.ops-grid-table tbody tr:has([data-row-id])').length===n,n);
const waitValue=(key,value,n=0)=>p.waitForFunction(({key,value,n})=>document.querySelectorAll(`[data-cell-id="${key}"]`)[n]?.textContent===value,{key,value,n});
const clipboard=()=>p.evaluate(()=>navigator.clipboard.readText());
const paste=(loc,value)=>loc.evaluate((el,value)=>{const d=new DataTransfer();d.setData('text/plain',value);el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}));},value);
let n=0;async function check(name,fn){await fn();n++;console.log('PASS',name);}
try{
 await p.goto(base+'/first-run');await p.waitForSelector('form');await p.locator('form input').first().fill('Stage15 Test');await p.locator('input[autocomplete="username"]').fill('director');await p.locator('input[type="password"]').nth(0).fill('secret1');await p.locator('input[type="password"]').nth(1).fill('secret1');await p.getByTestId('demo-checkbox').check();await p.getByTestId('demo-data-checkbox').check();await p.locator('button[type="submit"]').click();await p.getByTestId('demo-data').waitFor({timeout:60000});await p.getByRole('button',{name:'Continue'}).click();await p.getByTestId('actor-bar').waitFor();
 const tables=await p.evaluate(()=>JSON.parse(localStorage.getItem('setup-tables-v2')));const table=tables.find(t=>t.name==='Rejection');const other=tables.find(t=>t.teamId===table.teamId&&t.name==='Leads');const url=base+'/tables/'+table.id;
 await p.goto(url);await waitRows(24);
 await check('default 50; 10 rows per page; next and previous; final page',async()=>{assert.equal(await size.inputValue(),'50');await size.selectOption('10');await waitRows(10);await p.getByRole('button',{name:'Next',exact:true}).click();await waitRows(10);assert((await p.locator('.ops-grid-table tbody tr:first-child td:first-child').innerText()).includes('11'));await p.getByRole('button',{name:'Next',exact:true}).click();await waitRows(4);await p.getByRole('button',{name:'Prev',exact:true}).click();await waitRows(10);});
 await check('page-size change keeps selected row visible',async()=>{const c=cell('name',1);await c.click();const id=await c.getAttribute('data-row-id');await size.selectOption('50');await waitRows(24);assert.equal(await grid.locator(`[data-row-id="${id}"].ops-grid-active`).count(),1);});
 await check('cell keyboard navigation and cross-page range selection',async()=>{await size.selectOption('10');const prev=p.getByRole('button',{name:'Prev',exact:true});while(await prev.isEnabled())await prev.click();await waitRows(10);const first=cell('contactPhone',9);await first.click();const expected=await first.innerText();await p.keyboard.press('Shift+ArrowDown');await waitRows(10);assert.equal(await p.locator('.ops-grid-active').getAttribute('data-cell-id'),'contactPhone');await p.getByRole('button',{name:/Copy cells/}).click();assert((await clipboard()).startsWith(expected+'\n'));});
 await check('single copy preserves leading zero and does not open editor',async()=>{const c=cell('contactPhone');await c.click();assert.equal(await c.locator('input').count(),0);await p.keyboard.press('Control+c');assert.equal(await clipboard(),await c.innerText());assert(/^01/.test(await clipboard()));});
 await check('keyboard edit commits, moves focus, escape cancels',async()=>{const c=cell('agentNotes');await c.click();await p.keyboard.press('Enter');const editor=c.locator('input');await editor.fill('stage15 test note');await editor.press('Enter');await waitValue('agentNotes','stage15 test note');assert.equal(await p.locator('.ops-grid-active').getAttribute('data-cell-id'),'agentNotes');await c.dblclick();await c.locator('input').fill('cancel this');await c.locator('input').press('Escape');await waitValue('agentNotes','stage15 test note');});
 await check('paste into one permitted cell, reject multi-cell and invalid choice',async()=>{const c=cell('agentNotes');await c.click();await paste(c,'paste one');await waitValue('agentNotes','paste one');await paste(c,'bad\tother');await p.getByText('Paste one cell at a time', {exact:false}).waitFor();assert.equal(await c.innerText(),'paste one');const f=cell('feedback');await f.click();const old=await f.innerText();await paste(f,'invalid stage15 choice');await p.getByText('Choose a value from the column options.').waitFor();assert.equal(await f.innerText(),old);});
 await check('read-only system cell rejects paste and edit',async()=>{const c=cell('uploadDate');await c.dblclick();assert.equal(await c.locator('input').count(),0);await paste(c,'2026-12-08');await p.getByText('This cell is read-only or unavailable.').waitFor();});
 await check('compact, resize and page-size persist by table',async()=>{await size.selectOption('100');await p.getByRole('checkbox',{name:'Compact'}).check();const handle=p.getByRole('separator',{name:'Resize Name',exact:true});await handle.focus();await p.keyboard.press('ArrowRight');assert.equal(await handle.getAttribute('aria-valuenow'),'170');await p.reload();await waitRows(24);assert.equal(await size.inputValue(),'100');assert(await p.getByRole('checkbox',{name:'Compact'}).isChecked());assert.equal(await handle.getAttribute('aria-valuenow'),'170');await p.goto(base+'/tables/'+other.id);await waitRows(12);assert.equal(await size.inputValue(),'50');assert(!(await p.getByRole('checkbox',{name:'Compact'}).isChecked()));});
 await check('sidebar collapse and reopen',async()=>{await p.getByRole('button',{name:'Hide sidebar'}).click();assert.equal(await p.locator('.sidebar').isVisible(),false);await p.getByRole('button',{name:'Show sidebar'}).click();await p.locator('.sidebar').waitFor();});
 // Optional browser benchmark, only in this isolated disposable demo context.
 if(process.env.STAGE15_BENCH==='1'){
   // Use Leads so the later Rejection permission check still has exactly 24 rows.
   await p.goto(base+'/tables/'+other.id);await waitRows(12);await size.selectOption('200');
   let added=0;
   for(const target of [5000,20000]){
     await p.evaluate(({tableId,start,end})=>new Promise((resolve,reject)=>{
       const req=indexedDB.open('ops-data-v1');req.onerror=()=>reject(req.error);req.onsuccess=()=>{
         const db=req.result,tx=db.transaction('rows','readwrite'),store=tx.objectStore('rows');
         tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>{db.close();reject(tx.error)};
         for(let i=start;i<end;i++)store.put({id:`stage15-bench-${String(i).padStart(6,'0')}`,datasetTableId:tableId,generalTableId:null,values:{name:`Synthetic Stage15 ${i}`,contactPhone:`010${String(i).padStart(8,'0')}`,agentNotes:'synthetic benchmark',feedback:i%2?'Accept':'No Answer'},extras:{},createdAt:'2026-12-08T10:00:00Z',updatedAt:'2026-12-08T10:00:00Z'});
       };
     }),{tableId:other.id,start:added,end:target});added=target;
     const begin=performance.now();await p.reload();await waitRows(200);const rendered=performance.now()-begin;
     const start=performance.now();await p.getByRole('textbox',{name:'Search all columns'}).fill('Synthetic Stage15 19999');await waitRows(target===20000?1:0);const search=performance.now()-start;
     console.log(`BROWSER BENCH ${target} synthetic + 12 demo rows: reload to 200 rendered rows ${rendered.toFixed(1)} ms; search to settled results ${search.toFixed(1)} ms`);
   }
 }
 // Sales A demo agent: contact phone hidden, feedback read-only, notes editable.
 await p.getByTestId('sign-out').click();await p.waitForURL('**/login**');await p.getByRole('textbox',{name:'Username'}).fill('sara');await p.locator('input[aria-label="Password"]').fill('demo1234');await p.getByRole('button',{name:'Sign in'}).click();await p.getByTestId('actor-bar').waitFor();await p.goto(url);await waitRows(24);
 await check('agent preference isolation and hidden/read-only protection',async()=>{assert.equal(await size.inputValue(),'50');assert.equal(await grid.locator('[data-cell-id="contactPhone"]').count(),0);const f=cell('feedback');await f.dblclick();assert.equal(await f.locator('select,input').count(),0);await paste(f,'Accept');await p.getByText('This cell is read-only or unavailable.').waitFor();});
 assert.deepEqual(errors,[]);console.log(`${n} Stage 15 browser checks passed`);
}finally{await browser.close();}
