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
 await p.goto(base+'/first-run');await p.waitForSelector('form');await p.locator('form input').first().fill('Stage19 Test');await p.locator('input[autocomplete="username"]').fill('director');await p.locator('input[type="password"]').nth(0).fill('secret1');await p.locator('input[type="password"]').nth(1).fill('secret1');await p.getByTestId('demo-checkbox').check();await p.getByTestId('demo-data-checkbox').check();await p.locator('button[type="submit"]').click();await p.getByTestId('demo-data').waitFor({timeout:60000});await button('Continue').click();await p.getByTestId('actor-bar').waitFor();
 const tables=await p.evaluate(()=>JSON.parse(localStorage.getItem('setup-tables-v2'))),d=tables.find(t=>t.name==='Rejection');
 await openTable(d.id);await waitRows(24);await p.getByText('No team view is published. Your personal filters are available.').waitFor();
 const before=await numbers(),raw=await feedback(),match=raw.filter(x=>x==='No Answer').length;assert(match>0&&match<24);
 await p.getByRole('combobox',{name:'Filter Feedback'}).selectOption('No Answer');await waitRows(match);await p.getByLabel('Team view name').fill('Follow-up calls');await p.getByLabel('Team view instruction').fill('Work on No Answer first');await button('Publish to Team').click();await p.getByText(/Published by .* revision 1/).waitFor();
 await button('Team view').click();await waitRows(24);assert((await feedback()).slice(0,match).every(x=>x==='No Answer'));assert.deepEqual([...await numbers()].sort((a,b)=>a-b),[...before].sort((a,b)=>a-b));
 await button('Personal view').click();await waitRows(match);await p.getByLabel('Team view mode').selectOption('focus');await button('Publish to Team').click();await p.getByText(/Published by .* revision 2/).waitFor();
 await signIn('nour','demo1234',d.id);await p.getByText('Follow-up calls',{exact:true}).waitFor();await waitRows(match);assert((await feedback()).every(x=>x==='No Answer'));assert.equal(await button('Publish to Team').count(),0);
 await button('Personal view').click();await waitRows(24);await p.getByRole('combobox',{name:'Filter Feedback'}).selectOption('Accept');await p.waitForFunction(()=>[...document.querySelectorAll('[data-cell-id="feedback"]')].every(e=>e.textContent==='Accept'));await button('Team view').click();await waitRows(match);
 // Edit an authorized focused row so it leaves the view only after commit.
 const edited=(await numbers())[0];const row=p.locator('tr').filter({has:p.locator(`[data-row-number="${edited}"]`)});await row.locator('[data-cell-id="feedback"]').dblclick();const editor=row.getByRole('combobox',{name:'Feedback',exact:true});await editor.selectOption('Accept');assert((await numbers()).includes(edited));await editor.press('Enter');await waitRows(match-1);assert(!(await numbers()).includes(edited));
 await button('Personal view').click();await p.getByRole('combobox',{name:'Filter Feedback'}).waitFor();assert.equal(await p.getByRole('combobox',{name:'Filter Feedback'}).inputValue(),'Accept');
 await signIn('director','secret1',d.id);await p.getByText('Follow-up calls',{exact:true}).waitFor();await button('Clear published view').click();await p.getByText('No team view is published. Your personal filters are available.').waitFor();await waitRows(24);await button('View publication history').click();await p.getByText(/Revision 3 · clear/).waitFor();assert.deepEqual(errors,[]);console.log('Stage 19 browser acceptance passed');
}finally{await browser.close();}
