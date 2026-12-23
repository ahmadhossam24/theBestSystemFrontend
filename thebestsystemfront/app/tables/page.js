"use client";
import Link from "next/link";
import {useSession} from "../lib/org/session.js";
import {useScope} from "../lib/org/scope.js";
import {useTables} from "../setup-table/hooks/useTables";
import {usePerms} from "../lib/data/permStore";
import {openTable} from "../lib/data/tableService.js";
export default function TeamTableList(){
  const {user}=useSession(),{scope,teams,ready}=useScope(user),{tables,loaded,globalsByTeam}=useTables(),{perms,ready:permsReady}=usePerms();
  if(!user||!ready||!loaded||!permsReady)return <p role="status" className="ops-loading"><span className="ops-spinner"/>Loading tables…</p>;
  const team=teams.find(t=>t.id===scope.teamId);
  const accessible=tables.filter(t=>t.teamId===scope.teamId&&openTable({user,tables,teams,perms,globalsByTeam},t.id));
  return <section><h1 className="text-xl font-semibold">Tables{team?" — "+team.name:""}</h1><p className="mt-1 mb-5 text-sm text-slate-500">{team?"Choose a dataset or general table.":"Choose a team in the sidebar."}</p>
    {team&&["dataset","general"].map(type=><div key={type} className="mb-6"><h2 className="mb-2 font-semibold">{type==="dataset"?"Datasets":"General tables"}</h2><ul className="divide-y rounded-lg border border-slate-200">{accessible.filter(t=>t.tableType===type).map(t=><li key={t.id}><Link href={"/tables/"+encodeURIComponent(t.id)} className="block px-4 py-3 ops-table-link">{t.name} <span className="float-right" aria-hidden="true">→</span></Link></li>)}</ul>{!accessible.some(t=>t.tableType===type)&&<p className="py-2 text-sm text-slate-500">No available tables.</p>}</div>)}
  </section>;
}
