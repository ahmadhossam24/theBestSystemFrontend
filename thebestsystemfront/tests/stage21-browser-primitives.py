"""Real local-browser transport/storage test; does not require Next.js/React.
Run with Python Playwright and an installed Chromium (CHROMIUM_PATH optional).
Serves only the project directory on loopback; uses a disposable browser context.
"""
import functools
import http.server
import os
import pathlib
import threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_args): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/README-STAGE-20.md"
INIT = """async () => {
 const ses=await import('/app/lib/org/demoSession.js');
 const live=await import('/app/lib/data/liveEvents.js');
 const db=await import('/app/lib/data/db.js');
 const {browserTableService:svc}=await import('/app/lib/data/browserTableService.js');
 const {unwrap}=await import('/app/lib/data/tableService.js');
 const {emptyPerms}=await import('/app/lib/data/agentPerms.js');
 const tab=await ses.initializeDemoTab();
 const columns=['name','contactPhone','agent','uploadDate','feedback'].map(key=>({key,label:key,origin:'fixed',type:key==='uploadDate'?'date':key==='feedback'?'choices':'text',readOnly:key==='uploadDate',options:['Accepted','No Answer']}));
 const d={id:'dataset',name:'Dataset',teamId:'team',tableType:'dataset',columns};
 const ctx=(id,role='superAgent')=>({user:{id,role,teamId:'team',displayName:id},sessionId:tab,tables:[d],teams:[{id:'team'}],perms:emptyPerms(),globalsByTeam:{}});
 window.h={ses,live,db,svc,unwrap,ctx,tab,events:[],rows:[]};
 live.subscribeLive(e=>h.events.push(e));
 return {tab,actor:ses.readDemoActor(),locks:!!navigator.locks};
}"""
try:
    with sync_playwright() as pw:
        options = {"headless": True}
        if os.environ.get("CHROMIUM_PATH"): options["executable_path"] = os.environ["CHROMIUM_PATH"]
        browser = pw.chromium.launch(**options)
        context = browser.new_context()
        a, b = context.new_page(), context.new_page()
        for page in (a, b): page.goto(url)
        ai, bi = a.evaluate(INIT), b.evaluate(INIT)
        assert ai["tab"] != bi["tab"]
        a.evaluate("h.ses.writeDemoActor('agent-a')")
        b.evaluate("h.ses.writeDemoActor('agent-b')")
        assert a.evaluate("h.ses.readDemoActor()") == "agent-a"
        print("PASS independent document tab identities and sessionStorage logins")
        row = a.evaluate("""async()=>h.unwrap(await h.svc.mutate(h.ctx('admin','teamAdmin'),{type:'import',tableId:'dataset',fileName:'demo',submissionId:'browser21',records:[{values:{name:'Browser row'}}]})).rows[0]""")
        b.wait_for_function("h.events.some(e=>e.kind==='rows'&&e.teamId==='team')")
        assert b.evaluate("async()=>h.unwrap(await h.svc.query(h.ctx('agent-b'),'dataset'))[0].values.name") == "Browser row"
        print("PASS actual BroadcastChannel after real IndexedDB commit, independent tab refetch")
        lease = a.evaluate("""async id=>h.unwrap(await h.svc.lease(h.ctx('agent-a'),{tableId:'dataset',rowId:id,kind:'reservation',action:'acquire',token:'r'})).lease""", row["id"])
        b.wait_for_function("h.events.some(e=>e.kind==='leases')")
        assert b.evaluate("""async id=>(await h.svc.lease(h.ctx('agent-b'),{tableId:'dataset',rowId:id,kind:'reservation',action:'acquire',token:'b'})).ok""", row["id"]) is False
        a.reload()
        restored = a.evaluate(INIT)
        assert restored["tab"] == ai["tab"], (restored, ai)
        assert restored["actor"] == "agent-a"
        assert a.evaluate("""async()=>h.unwrap(await h.svc.leases(h.ctx('agent-a'),'dataset'))[0].token""") == lease["token"]
        print("PASS actual page refresh recovers same lease token and ownership")
        with a.expect_popup() as popup:
            a.evaluate("(url)=>window.open(url,'_blank')", url)
        clone = popup.value
        clone.wait_for_load_state()
        ci = clone.evaluate(INIT)
        assert ci["tab"] != ai["tab"], (ci, ai)
        assert clone.evaluate("""async l=>(await h.svc.lease(h.ctx('agent-a'),{...l,tableId:'dataset',action:'release'})).ok""", lease) is False
        clone.evaluate("h.ses.writeDemoActor(null)")
        assert a.evaluate("h.ses.readDemoActor()") == "agent-a"
        clone.close()
        print("PASS opener-cloned sessionStorage does not inherit reservation authority")
        # Watcher uses the committed revision, not the arrival order of the hints.
        b.evaluate("""async()=>{h.w=h.live.createRevisionWatcher({read:()=>h.db.readLiveRevision('team','rows'),refresh:async()=>{h.rows=h.unwrap(await h.svc.query(h.ctx('agent-b'),'dataset'));}});await h.w.check();}""")
        a.evaluate("h.live.setEventFault('drop')")
        a.evaluate("""async l=>{h.unwrap(await h.svc.lease(h.ctx('agent-a'),{...l,tableId:'dataset',action:'release'}));const lock=h.unwrap(await h.svc.lease(h.ctx('agent-a'),{tableId:'dataset',rowId:l.rowId,kind:'edit',cellId:'name',action:'acquire',token:'e'}));h.unwrap(await h.svc.mutate(h.ctx('agent-a'),{type:'edit',tableId:'dataset',rowId:l.rowId,cellId:'name',value:'After lost message',token:'e',expectedVersion:lock.row.version}));}""", lease)
        assert b.evaluate("h.rows[0].values.name") == "Browser row"
        b.evaluate("async()=>h.w.check()")
        assert b.evaluate("h.rows[0].values.name") == "After lost message"
        print("PASS missed event recovered from durable revision in real browser")
        a.evaluate("h.live.setEventFault('normal')")
        browser.close()
        print("5 real Chromium primitive checks passed")
finally:
    server.shutdown()
