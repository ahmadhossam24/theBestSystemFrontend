"""Isolated Chromium test of actual IndexedDB migration and cross-tab allocation.
Requires Python playwright and a locally installed Chromium (CHROMIUM env optional).
Does not run the Next.js UI. Uses a fresh browser context and local HTTP origin.
"""
import functools, http.server, os, pathlib, threading
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/app/lib/data/'
try:
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
        ctx=browser.new_context();a=ctx.new_page();b=ctx.new_page()
        for page in [a,b]:page.goto(url)
        a.evaluate('''async()=>{const req=indexedDB.open('ops-data-v1',1);req.onupgradeneeded=()=>{const s=req.result.createObjectStore('rows',{keyPath:'id'});s.createIndex('byDataset','datasetTableId');s.createIndex('byGeneral','generalTableId');s.createIndex('bySample','sample');req.result.createObjectStore('history',{keyPath:'id'}).createIndex('byRow','rowId');};const db=await new Promise((r,j)=>{req.onsuccess=()=>r(req.result);req.onerror=()=>j(req.error)});const tx=db.transaction('rows','readwrite');tx.objectStore('rows').put({id:'old',datasetTableId:'d',createdAt:'2026-12-01T00:00:00Z'});await new Promise((r,j)=>{tx.oncomplete=r;tx.onabort=()=>j(tx.error)});db.close();}''')
        for page in [a,b]:page.evaluate('''async()=>{window.storage=await import('./db.js');window.tables=[{id:'d',teamId:'t',tableType:'dataset'}];await storage.ensureRowNumbers(tables);}''')
        assert a.evaluate("async()=> (await storage.getRow('old')).rowNumber")==1
        print('PASS Chromium v1 migration through two tabs')
        # Start without awaiting in each tab so transactions may overlap.
        for page,prefix in [(a,'a'),(b,'b')]:page.evaluate('''prefix=>{const rows=Array.from({length:30},(_,i)=>({id:prefix+i,datasetTableId:'d'}));window.job=storage.putRows(rows,rows.map(r=>({id:'h'+r.id,rowId:r.id})),tables);}''',prefix)
        nums=[*a.evaluate('async()=> (await job).map(r=>r.rowNumber)'),*b.evaluate('async()=> (await job).map(r=>r.rowNumber)')]
        assert sorted(nums)==list(range(2,62));print('PASS Chromium 60 unique numbers allocated across tabs')
        assert a.evaluate('''async()=>{try{await storage.putRows([{id:'bad',datasetTableId:'d'}],[{rowId:'bad'}],tables);return false;}catch{return !(await storage.getRow('bad'));}}''')
        assert b.evaluate("async()=> (await storage.putRows([{id:'next',datasetTableId:'d'}],[],tables))[0].rowNumber")==62
        print('PASS Chromium rollback preserves sequence high-water and next allocation')
        browser.close()
finally:server.shutdown();server.server_close()
