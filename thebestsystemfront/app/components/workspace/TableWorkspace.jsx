"use client";
import {useEffect,useState,useCallback,useRef,Suspense} from 'react';
import {useTeamAgents} from '../../lib/data/agents.js';
import {useTableRows} from '../../lib/data/useTableRows.js';
import {bulkColumns} from '../../lib/data/bulk.js';
import {transferTargets} from '../../lib/data/transfer.js';
import {countSampleRows,deleteSampleRows} from '../../lib/data/db.js';
import TeamWorkingView from './TeamWorkingView';
import {useTeamWorkingView} from './useTeamWorkingView.js';
import {useTableView} from './useTableView.js';
import {useRowSelection} from './useRowSelection.js';
import {useTableCommands} from './useTableCommands.js';
import TableToolbar from './TableToolbar';
import TableViewControls from './TableViewControls';
import DataGrid from './DataGrid';
import BatchManager from './BatchManager';
import {browserTableService as service} from '../../lib/data/browserTableService.js';
import LifecycleManager from './LifecycleManager';
import {historicalAccess} from '../../lib/org/historicalAccess.js';
import {TRASH_ID} from '../../lib/data/lifecycle.js';
import {unwrap,openTable} from '../../lib/data/tableService.js';
import RowNavigator from './RowNavigator';
import {useGridPreferences} from './useGridPreferences.js';
import BulkEditBar from '../BulkEditBar';
import {readAll} from '../../setup-table/hooks/useTables';
import {readDemoActor} from '../../lib/org/demoSession.js';
import {getOrgService} from '../../lib/org/orgClient.js';
import {setEventFault,flushHeldEvents} from '../../lib/data/liveEvents.js';
import {normalizePerms} from '../../lib/data/agentPerms.js';
import {useCollaboration,sessionId} from './useCollaboration.js';
import TablePagination from '../TablePagination';

function useMemoContext(base){const ref=useRef(null);if(ref.current?.base!==base)ref.current={base,ctx:{...base,sessionId:sessionId(),validateLive:async()=>{if(readDemoActor()!==base.user.id)throw Error('Session changed. Sign in again.');const org=getOrgService(),current=await org.getUser(base.user.id);if(!current||current.role!==base.user.role||current.teamId!==base.user.teamId||current.branchId!==base.user.branchId||JSON.stringify(historicalAccess(current))!==JSON.stringify(historicalAccess(base.user)))throw Error('Account access changed. Review and retry.');const teams=await org.listTeams(base.user.id);if(!teams.ok||JSON.stringify(teams.value.map(t=>t.id).sort())!==JSON.stringify(base.teams.map(t=>t.id).sort()))throw Error('Team access changed. Review and retry.');},validateStored:()=>{
  if(readDemoActor()!==base.user.id)throw Error('Session changed. Sign in again.');
  const fresh=readAll(),perms=normalizePerms(JSON.parse(localStorage.getItem('ops-perms-v2')||'null'));
  if(JSON.stringify(fresh.tables)!==JSON.stringify(base.tables)||JSON.stringify(fresh.globalsByTeam)!==JSON.stringify(base.globalsByTeam)||JSON.stringify(perms)!==JSON.stringify(base.perms))throw Error('Schema or permissions changed. Refresh and review.');
}}};return ref.current.ctx;}
export default function TableWorkspace({scope,ctx:baseCtx}) {
  const ctx=useMemoContext(baseCtx);
  const {table,tables,caps,user,perms}=scope,tableId=table.id,isGeneral=table.tableType==='general';
  const team=ctx.teams.find(t=>t.id===table.teamId);
  const agents=useTeamAgents(user.id,table.teamId);
  const lifecycleToken=JSON.stringify([table.columns,tables.map(t=>[t.id,t.columns,t.deletedColumns]),ctx.globalsByTeam[table.teamId]?.deletedColumns,perms,user.role]);
  const {rows,setRows,loading,error,reload,windowKey}=useTableRows(table,ctx,lifecycleToken);
  const collab=useCollaboration(ctx,table,rows);
  const [prefs,setPrefs]=useGridPreferences(user.id,tableId);
  const teamView=useTeamWorkingView(ctx,scope);
  const [editingSnapshot,setEditingSnapshot]=useState(null),[workSnapshot,setWorkSnapshot]=useState(null);
  const view=useTableView({tableId,table,tables,user,perms,agents,rows,scope,pageSize:prefs.pageSize,sort:prefs.sort,teamView,ctx,editingSnapshot,workSnapshot,securityKey:lifecycleToken});
  useEffect(()=>{
    if(!collab.own){setWorkSnapshot(null);return;}
    if(rows.some(r=>r.id===collab.own.rowId)&&(!workSnapshot||workSnapshot.rowId!==collab.own.rowId||workSnapshot.manualKey!==view.manualKey)){
      setWorkSnapshot({rowId:collab.own.rowId,ids:view.visibleRows.map(r=>r.id),teamMode:view.teamMode,published:view.published,manualKey:view.manualKey});
    }
  },[collab.own?.rowId,view.manualKey,rows,workSnapshot]);
  const selection=useRowSelection({tableId,...view});
  const commands=useTableCommands({ctx,table,team,view,selection,setRows,reload,loading,collab});
  const {notice,actionError,bulkBusy,editCell}=commands;
  const {selected,selectAllMatching,clearSelection}=selection;
  const {columns,visibleRows,safePage,totalPages,rangeStart,rangeEnd,setPage}=view;
  const [jump,setJump]=useState(null),[batchDialog,setBatchDialog]=useState(null),[lifecycle,setLifecycle]=useState(null);
  const currentCtx=useRef(ctx);currentCtx.current=ctx;
  const duplicatePreview=useCallback(records=>service.duplicatePreview(currentCtx.current,tableId,records).then(unwrap),[tableId]);
  const [leftoverSamples,setLeftoverSamples]=useState(0),[sampleError,setSampleError]=useState('');
  // Legacy test-only cleanup, director only because it spans every table/team.
  useEffect(()=>{if(user.role==='director')countSampleRows().then(setLeftoverSamples,()=>{});},[user.role]);
  return <div>
    <TableToolbar {...commands} table={table} isGeneral={isGeneral} caps={caps} loading={loading} visibleRows={visibleRows} rows={rows} importColumns={view.importColumns} team={team} user={user} duplicatePreview={duplicatePreview} onBatches={()=>setBatchDialog({})}/>
    <div className="mb-3 flex flex-wrap items-center gap-2 text-sm"><span className="text-slate-500">Active rows: current and previous calendar months (Cairo).</span>{caps.export&&<>{caps.historical.view&&<button className="ops-grid-button" onClick={()=>setLifecycle('historical')}>Historical data</button>}<button className="ops-grid-button" onClick={()=>setLifecycle('trash')}>Team Trash</button></>}</div>
    {lifecycle&&caps.export&&(lifecycle==='trash'||caps.historical.view)&&<LifecycleManager key={lifecycle+JSON.stringify(caps.historical)} kind={lifecycle} table={table} ctx={ctx} onClose={()=>setLifecycle(null)} onChanged={async()=>{clearSelection();await reload();}}/>}
    <TeamWorkingView state={teamView} view={view} admin={caps.import} editing={!!editingSnapshot}/>
    {!view.teamMode&&<fieldset disabled={!!editingSnapshot}><TableViewControls isGeneral={isGeneral} view={view}/></fieldset>}
    <fieldset disabled={!!editingSnapshot}><Suspense fallback={null}><RowNavigator scope={scope} ctx={ctx} view={view} rows={rows} loading={loading} onJump={setJump}/></Suspense></fieldset>
    {notice && <p role="status" className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{notice}</p>}
    {user.role==='director'&&leftoverSamples>0&&<p className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
      {leftoverSamples.toLocaleString()} fake test rows from earlier testing are still stored.
      <button onClick={async()=>{try{await deleteSampleRows();setLeftoverSamples(0);await reload();}catch(e){setSampleError(e.message);}}} className="font-medium underline">Remove them</button>
    </p>}
    {selected.size>0&&<BulkEditBar columns={caps.bulkEdit?bulkColumns(columns):[]} selected={selected.size} totalMatching={visibleRows.length} onSelectAll={selectAllMatching} onClear={clearSelection} onApply={commands.applyBulk} targets={caps.transfer?[...transferTargets(tables,table).filter(t=>openTable(ctx,t.id)),...(isGeneral?[{id:TRASH_ID,name:'Trash (system)'}]:[])]:[]} onTransfer={commands.transferSelected} busy={bulkBusy}/>}
    {caps.import&&!isGeneral&&selected.size>0&&<button className="ops-grid-button mb-3" disabled={loading||bulkBusy} onClick={()=>setBatchDialog({ids:[...selected]})}>Archive selected dataset rows ({selected.size})</button>}
    {batchDialog&&caps.import&&<BatchManager key={JSON.stringify(caps.historical)} table={table} ctx={ctx} initialIds={batchDialog.ids} onClose={()=>setBatchDialog(null)} onChanged={async()=>{clearSelection();await reload();}}/>}
    {(error||actionError||sampleError)&&<p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error||actionError||sampleError}</p>}
    <DataGrid workOrder={workSnapshot?.ids} onReload={reload} collab={collab} undo={commands.undo} onWorkChange={r=>{if(!r)setWorkSnapshot(null);}} table={table} tables={tables} rows={rows} loading={loading} view={view} selection={selection} editCell={editCell} scope={{...scope,team}} prefs={prefs} setPrefs={setPrefs} jump={jump} windowKey={windowKey} onEditingChange={ref=>setEditingSnapshot(ref?{rowId:ref.rowId,ids:view.visibleRows.map(r=>r.id),teamMode:view.teamMode,published:view.published,manualKey:view.manualKey}:null)}/>
    <details className="mt-2 text-xs text-slate-500"><summary>Demo collaboration diagnostics</summary><div className="flex flex-wrap gap-2"><label>Outgoing events <select aria-label="Event delivery mode" onChange={e=>setEventFault(e.target.value)}><option value="normal">Normal</option><option value="drop">Drop</option><option value="duplicate">Duplicate</option><option value="hold">Hold</option></select></label><button className="ops-grid-button" onClick={flushHeldEvents}>Deliver held events in reverse</button></div></details>
    <TablePagination page={safePage} totalPages={totalPages} rangeStart={rangeStart} rangeEnd={rangeEnd} total={visibleRows.length} onPageChange={setPage}/>
  </div>;
}
