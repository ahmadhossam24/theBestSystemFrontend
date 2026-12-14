"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useTables } from "../../../../setup-table/hooks/useTables";
import { useSession } from "../../../../lib/org/session.js";
import { useScope } from "../../../../lib/org/scope.js";
import { usePerms } from "../../../../lib/data/permStore";
import { openTable } from "../../../../lib/data/tableService.js";
import { browserTableService as service } from "../../../../lib/data/browserTableService.js";
import {useCalendarWindow} from "../../../../lib/data/useCalendarWindow.js";
import { describeEvent, formatStamp } from "../../../../lib/data/history";

export default function RowHistoryPage() {
  const { tableId, rowId } = useParams();
  const { tables, globalsByTeam, loaded } = useTables();
  const { user } = useSession();
  const { teams, ready: teamsReady } = useScope(user);
  const { perms, ready: permsReady } = usePerms();
  const ctx={tables,globalsByTeam,user,teams,perms};
  const ready=loaded&&teamsReady&&permsReady&&!!user;
  const table=ready?openTable(ctx,tableId)?.table:undefined;
  const windowKey=useCalendarWindow();
  const lifecycleToken=JSON.stringify([tableId,rowId,ctx,windowKey]);
  const [state,setState]=useState({status:'loading',token:''});
  useEffect(()=>{
    if(!table)return;
    let cancelled=false;
    service.history(ctx,tableId,rowId).then(result=>{
      if(!cancelled)setState({status:result.ok?'ready':result.code==='not_found'?'missing':'error',result,token:lifecycleToken});
    });
    return()=>{cancelled=true;};
  },[lifecycleToken,ready]);
  const current=state.token===lifecycleToken?state:{status:'loading'};
  const row=table&&current.status==='ready'?current.result.value:null;
  const events=row?.events||[];
  const historyReady=current.status==='ready'||current.status==='missing';
  const backHref=table?`/tables/${table.id}${row?.rowNumber?`?team=${encodeURIComponent(table.teamId)}&row=${row.rowNumber}`:""}`:'/';

  return (
    <div>
      <Link href={backHref} className="mb-4 inline-block text-sm font-medium text-slate-500 hover:text-slate-700">
        ← Back{table ? ` to ${table.name}` : ""}
      </Link>

      <h1 className="text-xl font-semibold text-slate-800">Transaction history</h1>
      {table && row && (
        <p className="mb-6 mt-1 text-sm text-slate-400">
          {row.rowNumber?`Row #${row.rowNumber}`:`Row ${rowId}`}{row.header?` · ${row.header}`:""}
        </p>
      )}

      {ready && !table && <p className="mt-4 text-sm text-slate-400" data-testid="table-missing">This table isn&apos;t available to you.</p>}
      {(!ready || (table && current.status === "loading")) && <p className="mt-4 text-sm text-slate-400">Loading…</p>}
      {table && current.status === "error" && <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{current.result.message}</p>}
      {table && historyReady && !row && <p className="mt-4 text-sm text-slate-400">This row no longer exists.</p>}

      {table && historyReady && row && (
        <ol className="relative border-l border-slate-200 pl-6">
          {events.map((e) => (
            <li key={e.id} className="mb-6 last:mb-0">
              <span className="absolute -translate-x-[31px] mt-1.5 h-2.5 w-2.5 rounded-full bg-blue-500" />
              <p className="text-sm text-slate-700">
                {describeEvent(e)} <span className="text-slate-400">at {formatStamp(e.at)}</span>
              </p>
              {e.tableName && <p className="text-xs text-slate-400">in {e.tableName}</p>}
            </li>
          ))}
          {events.length === 0 && <p className="text-sm text-slate-400">No history recorded for this row yet.</p>}
        </ol>
      )}
    </div>
  );
}
