"use client";
// Wraps the whole app (used by layout.js).
//   /login and /first-run   -> shown bare (no sidebar)
//   no director yet         -> everything goes to /first-run
//   not signed in           -> everything goes to /login?next=...
//   signed in               -> sidebar + page, unless the role may not open that page
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {useScope} from "../../lib/org/scope.js";
import {tableScopeMismatch} from "../../lib/org/scopeLogic.js";
import {useTables} from "../../setup-table/hooks/useTables";
import {ThemeContext,useThemePreference} from "../../lib/org/useTheme.js";
import {themeStyle} from "../../lib/org/themePrefs.js";
import Sidebar from "../sidebar.jsx";
import { getOrgService } from "../../lib/org/orgClient.js";
import { useSession } from "../../lib/org/session.js";
import { canOpenPath, isPublicPath } from "../../lib/org/routes.js";

const Loading = () => <p className="p-6 text-sm text-slate-400">Loading…</p>;

export default function AppShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const { loading, user } = useSession();
  const scopeState=useScope(user),{tables,loaded:tablesReady}=useTables();
  const appearance=useThemePreference(user?.id);
  const {theme,palette}=appearance;
  const [switching,setSwitching]=useState(false),[scopeError,setScopeError]=useState("");
  const mismatch=scopeState.ready&&tablesReady&&tableScopeMismatch(pathname,scopeState.scope,tables,scopeState.teams);
  const dataPage=pathname==="/tables"||pathname?.startsWith("/tables/");
  const changeScope=next=>{
    if(next.branchId===scopeState.scope.branchId&&next.teamId===scopeState.scope.teamId)return;
    if(!scopeState.choose(next)){setScopeError("Could not save the team selection in this browser.");return;}
    setScopeError("");setSwitching(true);router.replace("/tables");
  };
  useEffect(()=>{if(mismatch)router.replace("/tables");},[mismatch,router]);
  useEffect(()=>{if(switching&&pathname==="/tables"&&scopeState.ready){const id=setTimeout(()=>setSwitching(false),180);return()=>clearTimeout(id);}},[switching,pathname,scopeState.ready,scopeState.scope.teamId]);
  const [firstRun, setFirstRun] = useState(null);
  const pub = isPublicPath(pathname);
  const [sidebarHidden,setSidebarHidden]=useState(false);
  const prefKey=user?.id?`ops-sidebar-v1:${user.id}`:null;
  useEffect(()=>{try{setSidebarHidden(prefKey&&localStorage.getItem(prefKey)==='1');}catch{setSidebarHidden(false);}},[prefKey]);
  const toggleSidebar=()=>{const next=!sidebarHidden;setSidebarHidden(next);try{if(prefKey)localStorage.setItem(prefKey,next?'1':'0');}catch{}};

  useEffect(() => {
    let live = true;
    getOrgService().needsFirstRun().then((v) => live && setFirstRun(v));
    return () => {
      live = false;
    };
  }, [user?.id, pathname]);

  useEffect(() => {
    if (loading || firstRun === null || pub) return;
    if (firstRun) router.replace("/first-run");
    else if (!user) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [loading, firstRun, user, pub, pathname, router]);

  if (pub) return <div style={{ minHeight: "100vh", background: "#f8fafc" }}>{children}</div>;
  if (loading || firstRun === null || firstRun || !user) return <Loading />;

  return (
    <ThemeContext.Provider value={appearance}>
    <div data-theme={theme} style={{ ...themeStyle(palette), display: "flex", height: "100vh" }}>
      <div style={{display:sidebarHidden?"none":"block",flexShrink:0}}><Sidebar key={user.id} user={user} scopeState={scopeState} onScopeChange={changeScope} palette={palette} /></div>
      <main style={{ flex: 1, minWidth: 0, padding: "24px", background: palette.canvas, overflow: "auto" }}>
        <button type="button" onClick={toggleSidebar} aria-expanded={!sidebarHidden} aria-controls="ops-sidebar" className="mb-2 rounded-md border border-slate-200 bg-white px-3 py-1 text-sm text-slate-600">{sidebarHidden?"Show sidebar":"Hide sidebar"}</button>
        <div style={{ background: "var(--ops-surface)", borderTop: "4px solid "+palette.accent, borderRadius: "24px", padding: "24px", minHeight: "100%" }}>
          {scopeError&&<p role="alert" className="mb-3 rounded bg-red-50 p-2 text-red-700">{scopeError}</p>}
          {(switching||mismatch||dataPage&&(!scopeState.ready||!tablesReady)) ? <div className="ops-loading" role="status"><span className="ops-spinner"/> Loading selected team…</div> : canOpenPath(user, pathname) ? (
            children
          ) : (
            <div>
              <h1 className="text-xl font-semibold text-slate-800">No access</h1>
              <p className="mt-3 rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-500" data-testid="no-access">
                Your role ({user.role}) can't open this page.
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
    </ThemeContext.Provider>
  );
}
