// Full-app acceptance script (not executed in the patch-building environment).
// Requires Playwright and a running local Next.js app. Uses fresh demo data only.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base=process.env.BASE||'http://localhost:3000';
const browser=await chromium.launch(),context=await browser.newContext({viewport:{width:1600,height:950},timezoneId:'Africa/Cairo'});
const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
const button=name=>p.getByRole('button',{name,exact:true});
const waitRows=n=>p.waitForFunction(n=>document.querySelectorAll('[data-row-number]').length===n,n);
const feedback=()=>p.locator('[data-cell-id="feedback"]').allTextContents();
const numbers=async()=>(await p.locator('[data-row-number]').allTextContents()).map(Number);
const openTable=async id=>{await p.goto(base+'/tables/'+id);await p.getByRole('table').waitFor();await p.getByRole('region',{name:'Team working view'}).waitFor();};
const signIn=async(user,password,id)=>{await button('Sign out').click();await p.getByTestId('login-form').waitFor();await p.getByLabel('Username',{exact:true}).fill(user);await p.getByLabel('Password',{exact:true}).fill(password);await button('Sign in').click();await p.getByTestId('actor-bar').waitFor();await openTable(id);};
try{
 await p.goto(base+'/first-run');await p.waitForSelector('form');await p.locator('form input').first().fill('Stage20 Test');await p.locator('input[autocomplete="username"]').fill('director');await p.locator('input[type="password"]').nth(0).fill('secret1');await p.locator('input[type="password"]').nth(1).fill('secret1');await p.getByTestId('demo-checkbox').check();await p.getByTestId('demo-data-checkbox').check();await p.locator('button[type="submit"]').click();await p.getByTestId('demo-data').waitFor({timeout:60000});await button('Continue').click();await p.getByTestId('actor-bar').waitFor();
 const tables=await p.evaluate(()=>JSON.parse(localStorage.getItem('setup-tables-v2'))),d=tables.find(t=>t.name==='Rejection');
 await openTable(d.id);await waitRows(24);await p.getByText('Local collaboration ready').waitFor();
 const q=await context.newPage();await q.goto(base+'/tables/'+d.id);await q.getByText('Local collaboration ready').waitFor();
 const number=(await numbers())[0],row=page=>page.locator('tr').filter({has:page.locator(`[data-row-number="${number}"]`)});
 const first=row(p),second=row(q),agentBefore=await first.locator('[data-cell-id="agent"]').innerText();
 await first.getByRole('button',{name:'Start Working',exact:true}).click();await first.getByText(/Reserved: you/).waitFor();
 await second.getByText(/Reserved:/).waitFor({timeout:12000});assert(await second.getByRole('button',{name:'Start Working',exact:true}).isDisabled());
 assert.equal(await first.locator('[data-cell-id="agent"]').innerText(),agentBefore);
 await first.locator('[data-cell-id="name"]').dblclick();const editor=first.getByRole('textbox',{name:'Name',exact:true});await editor.waitFor();const original=await editor.inputValue();
 await editor.fill('Stage20 browser changed');await editor.press('Enter');await first.getByText('Stage20 browser changed',{exact:true}).waitFor();
 await button('Undo last saved edit').click();await first.locator('[data-cell-id="name"]').getByText(original,{exact:true}).waitFor();
 await button('Finish & Next').click();await p.getByText(/Next available row selected|No next available row/).waitFor();assert.equal(await p.getByRole('button',{name:'Finish Working / Release',exact:true}).count(),0);
 await second.getByRole('button',{name:'Start Working',exact:true}).waitFor();await q.waitForFunction(n=>{const b=document.querySelector(`[data-row-number="${n}"]`)?.closest('tr')?.querySelectorAll('button');return [...(b||[])].some(x=>x.textContent==='Start Working'&&!x.disabled);},number,{timeout:12000});
 await first.locator('[data-cell-id="name"]').dblclick();await editor.waitFor();await editor.fill('Unsaved offline draft');await p.getByLabel('Simulate disconnect').check();await editor.press('Enter');await p.getByText(/Draft retained/).waitFor();assert.equal(await editor.inputValue(),'Unsaved offline draft');await p.getByLabel('Simulate disconnect').uncheck();await editor.press('Escape');
 assert.equal(await first.locator('[data-cell-id="name"]').innerText(),original);assert.deepEqual(errors,[]);console.log('Stage 20 browser acceptance passed');
}finally{await browser.close();}
