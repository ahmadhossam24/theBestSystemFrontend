"use client";
// The "which team am I looking at" choice.
//   director      -> any branch, any team
//   branch admin  -> any team of his branch
//   everyone else -> fixed to their own team (no choice)
// Stored per user in localStorage, and always re-validated against the teams the user can see.
import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { getOrgService } from "./orgClient.js";
import { ORG_CHANGED } from "./session.js";
import { resolveScope } from "./scopeLogic.js";

const keyOf = (userId) => `ops-scope-v2:${userId}`;
const EVT = "ops-scope-changed";
const read = (userId) => {
  try {
    return JSON.parse(localStorage.getItem(keyOf(userId)) || "null");
  } catch {
    return null;
  }
};

export function useScope(user) {
  const svc = getOrgService();
  const [data, setData] = useState({ branches: [], teams: [], ready: false });
  const [storedState, setStoredState] = useState({id:null,value:null});
  const stored=storedState.value;
  const userId = user?.id;
  const accessKey=JSON.stringify([userId,user?.role,user?.teamId,user?.branchId]);

  const seq=useRef(0);
  const load = useCallback(async () => {
    if (!userId) return;
    const n=++seq.current;
    const [b, t] = await Promise.all([svc.listBranches(userId), svc.listTeams(userId)]);
    if(n!==seq.current)return;const next={branches:b.ok?b.value:[],teams:t.ok?t.value:[],ready:true,accessKey};setData(old=>JSON.stringify(old)===JSON.stringify(next)?old:next);
  }, [svc, userId, accessKey]);

  useEffect(() => {
    load();
    window.addEventListener(ORG_CHANGED, load);
    const timer=setInterval(load,5000);return () => {seq.current++;clearInterval(timer);window.removeEventListener(ORG_CHANGED, load);};
  }, [load]);

  useEffect(() => {
    if (!userId) return;
    const sync = () => setStoredState({id:userId,value:read(userId)});
    sync();
    window.addEventListener(EVT, sync);
    const storage=e=>{if(e.key===keyOf(userId))sync();};window.addEventListener("storage",storage);
    return () => {window.removeEventListener(EVT, sync);window.removeEventListener("storage",storage);};
  }, [userId]);

  const scope = useMemo(() => resolveScope(user, data.branches, data.teams, stored), [user, data, stored]);

  const choose = useCallback(
    ({ branchId, teamId }) => {
      if (!userId) return false;
      try {
        localStorage.setItem(keyOf(userId), JSON.stringify({ branchId, teamId }));
      } catch {return false;}
      setStoredState({id:userId,value:{branchId,teamId}});
      window.dispatchEvent(new Event(EVT));return true;
    },
    [userId]
  );

  return { ...data, ready:data.ready&&data.accessKey===accessKey&&storedState.id===userId, scope, choose };
}
