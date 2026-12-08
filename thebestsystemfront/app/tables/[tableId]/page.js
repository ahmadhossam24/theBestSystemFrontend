"use client";
import {useMemo} from 'react';
import Link from 'next/link';
import {useParams} from 'next/navigation';
import {useTables} from '../../setup-table/hooks/useTables';
import {useSession} from '../../lib/org/session.js';
import {useScope} from '../../lib/org/scope.js';
import {usePerms} from '../../lib/data/permStore';
import {openTable} from '../../lib/data/tableService.js';
import TableWorkspace from '../../components/workspace/TableWorkspace';

export default function TablePage(){
  const {tableId}=useParams();
  const {tables,globalsByTeam,loaded}=useTables();
  const {user}=useSession();
  const {teams,ready:teamsReady}=useScope(user);
  const {perms,ready:permsReady}=usePerms();
  const ctx=useMemo(()=>({tables,globalsByTeam,user,teams,perms}),[tables,globalsByTeam,user,teams,perms]);
  const scope=useMemo(()=>loaded&&teamsReady&&permsReady?openTable(ctx,tableId):null,[ctx,tableId,loaded,teamsReady,permsReady]);
  if(!loaded||!user||!teamsReady||!permsReady)return <p className="text-sm text-slate-400">Loading…</p>;
  if(!scope)return <div>
    <h1 className="text-xl font-semibold text-slate-800">Table not found</h1>
    <p className="mt-1 text-sm text-slate-400" data-testid="table-missing">It may have been deleted, or it belongs to a team you can't open.</p>
    <Link href="/" className="mt-4 inline-block text-sm font-medium text-blue-600 hover:underline">Back home</Link>
  </div>;
  return <TableWorkspace key={`${user.id}:${tableId}`} scope={scope} ctx={ctx}/>;
}
