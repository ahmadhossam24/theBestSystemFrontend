"use client";
import {useEffect,useState,Suspense} from 'react';
import {useTeamAgents} from '../../lib/data/agents.js';
import {useTableRows} from '../../lib/data/useTableRows.js';
import {bulkColumns} from '../../lib/data/bulk.js';
import {transferTargets} from '../../lib/data/transfer.js';
import {countSampleRows,deleteSampleRows} from '../../lib/data/db.js';
import {useTableView} from './useTableView.js';
import {useRowSelection} from './useRowSelection.js';
import {useTableCommands} from './useTableCommands.js';
import TableToolbar from './TableToolbar';
import TableViewControls from './TableViewControls';
import DataGrid from './DataGrid';
import RowNavigator from './RowNavigator';
import {useGridPreferences} from './useGridPreferences.js';
import BulkEditBar from '../BulkEditBar';
import TablePagination from '../TablePagination';

export default function TableWorkspace({scope,ctx}) {
  const {table,tables,caps,user,perms}=scope,tableId=table.id,isGeneral=table.tableType==='general';
  const team=ctx.teams.find(t=>t.id===table.teamId);
  const agents=useTeamAgents(user.id,table.teamId);
  const lifecycleToken=JSON.stringify([table.columns,tables.map(t=>[t.id,t.columns,t.deletedColumns]),ctx.globalsByTeam[table.teamId]?.deletedColumns,perms,user.role]);
  const {rows,setRows,loading,error,reload}=useTableRows(table,ctx,lifecycleToken);
  const [prefs,setPrefs]=useGridPreferences(user.id,tableId);
  const view=useTableView({tableId,table,tables,user,perms,agents,rows,scope,pageSize:prefs.pageSize,sort:prefs.sort});
  const selection=useRowSelection({tableId,...view});
  const commands=useTableCommands({ctx,table,team,view,selection,setRows,reload,loading});
  const {notice,actionError,bulkBusy,editCell}=commands;
  const {selected,selectAllMatching,clearSelection}=selection;
  const {columns,visibleRows,safePage,totalPages,rangeStart,rangeEnd,setPage}=view;
  const [jump,setJump]=useState(null);
  const [leftoverSamples,setLeftoverSamples]=useState(0),[sampleError,setSampleError]=useState('');
  // Legacy test-only cleanup, director only because it spans every table/team.
  useEffect(()=>{if(user.role==='director')countSampleRows().then(setLeftoverSamples,()=>{});},[user.role]);
  return <div>
    <TableToolbar {...commands} table={table} isGeneral={isGeneral} caps={caps} loading={loading} visibleRows={visibleRows} rows={rows} importColumns={view.importColumns} team={team} user={user}/>
    <TableViewControls isGeneral={isGeneral} view={view}/>
    <Suspense fallback={null}><RowNavigator scope={scope} ctx={ctx} view={view} rows={rows} loading={loading} onJump={setJump}/></Suspense>
    {notice && <p role="status" className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{notice}</p>}
    {user.role==='director'&&leftoverSamples>0&&<p className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
      {leftoverSamples.toLocaleString()} fake test rows from earlier testing are still stored.
      <button onClick={async()=>{try{await deleteSampleRows();setLeftoverSamples(0);await reload();}catch(e){setSampleError(e.message);}}} className="font-medium underline">Remove them</button>
    </p>}
    {selected.size>0&&<BulkEditBar columns={caps.bulkEdit?bulkColumns(columns):[]} selected={selected.size} totalMatching={visibleRows.length} onSelectAll={selectAllMatching} onClear={clearSelection} onApply={commands.applyBulk} targets={caps.transfer?transferTargets(tables,table):[]} onTransfer={commands.transferSelected} busy={bulkBusy}/>}
    {(error||actionError||sampleError)&&<p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error||actionError||sampleError}</p>}
    <DataGrid table={table} tables={tables} rows={rows} loading={loading} view={view} selection={selection} editCell={editCell} scope={{...scope,team}} prefs={prefs} setPrefs={setPrefs} jump={jump}/>
    <TablePagination page={safePage} totalPages={totalPages} rangeStart={rangeStart} rangeEnd={rangeEnd} total={visibleRows.length} onPageChange={setPage}/>
  </div>;
}
