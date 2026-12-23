"use client";
import {useDeferredValue,useEffect,useMemo,useState} from 'react';
import {NO_DATASET,resolveColumns} from '../../lib/data/rowModel.js';
import {activeFilters,buildFilterOptions,filterRows,filterableColumns} from '../../lib/data/filtering.js';
import {withAgentOptions} from '../../lib/data/agents.js';
import {editableColumn,displayColumns} from '../../lib/data/tableService.js';
import {evaluateTeamView,projectTeamView,stableEditingRows} from '../../lib/data/teamViews.js';
import {workingSnapshot} from './viewStability.js';
import {datasetRows,paginateRows,sortRows,effectiveSort} from '../../lib/data/tableView.js';
export function useTableView({tableId,table,tables,user,perms,agents,rows,scope,pageSize,sort,teamView,ctx,editingSnapshot,workSnapshot,securityKey}) {
  const [datasetFilter, setDatasetFilter] = useState(""); // "" = all, NO_DATASET, or a dataset table id
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [filters, setFilters] = useState({});
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [page, setPage] = useState(1);
  const datasetTables = useMemo(() => tables.filter((t) => t.tableType === "dataset"), [tables]);

  useEffect(() => { setDatasetFilter(""); setSearch(""); setFilters({}); setPage(1); }, [tableId]);
  // A dataset type that was deleted can't stay selected.
  useEffect(() => {
    if (datasetFilter && datasetFilter !== NO_DATASET && !datasetTables.some((t) => t.id === datasetFilter)) {
      setDatasetFilter("");
    }
  }, [datasetFilter, datasetTables]);

  // agents only get the columns an admin left visible; everything below (search, filters, grid) uses this list
  // Preserve the applied revision through an authorized edit. Revalidate it
  // synchronously on permission/schema change; a revoked view never stays pinned.
  const gridResetKey=JSON.stringify([teamView.mode,teamView.modeRevision,datasetFilter,deferredSearch,filters,securityKey]);
  const manualKey=JSON.stringify([gridResetKey,sort]);
  const snapshot=workingSnapshot(editingSnapshot,workSnapshot,manualKey);
  const published=teamView.published;
  const pinned=snapshot?.published?.status==='active'?projectTeamView(ctx,scope,snapshot.published):null;
  const effectivePublished=snapshot?.teamMode&&pinned?.status==='active'?pinned:published;
  const teamMode=teamView.mode==='team'&&effectivePublished.status==='active'&&(!snapshot||snapshot.teamMode);
  const shared=teamMode?effectivePublished.active:null;
  const appliedDataset=shared?shared.datasetFilter:datasetFilter;
  const columns = useMemo(() => (table ? withAgentOptions(displayColumns(scope,appliedDataset),agents) : []), [table,tables,perms,user,appliedDataset,agents]);
  const canEditCol = (c) => editableColumn(scope, c);
  // Excel headers are matched against the table's OWN columns (a direct upload has no dataset type).
  const importColumns = useMemo(() => (table ? withAgentOptions(resolveColumns(table, tables, null), agents) : []), [table, tables, agents]);
  const filterCols = useMemo(() => filterableColumns(columns), [columns]);

  // rows of the chosen dataset type (before search / column filters)
  const typeRows = useMemo(() => datasetRows(rows,datasetFilter), [rows,datasetFilter]);

  const filterOptions = useMemo(() => buildFilterOptions(filterCols, typeRows, tables), [filterCols, typeRows, tables]);

  const personalRows = useMemo(
    () => sortRows(filterRows(typeRows, columns, tables, deferredSearch, filters),columns,tables,sort),
    [typeRows, columns, tables, deferredSearch, filters,sort]
  );

  const ordered=useMemo(()=>shared?evaluateTeamView(rows,columns,tables,shared,table):personalRows,[shared,rows,columns,tables,table,personalRows]);
  const preserve=snapshot&&snapshot.teamMode===teamMode&&(!teamMode||pinned?.status==='active');
  const visibleRows=useMemo(()=>stableEditingRows(ordered,rows,preserve?snapshot.ids:null),[ordered,rows,preserve,snapshot]);
  const viewKey=teamMode?'team':'personal';
  const activeCount = activeFilters(filters, columns).length;
  const anythingActive = activeCount > 0 || search.trim() !== "" || datasetFilter !== "";

  useEffect(() => { setPage(1); }, [datasetFilter, deferredSearch, filters,viewKey]);
  const editIndex=preserve&&editingSnapshot?visibleRows.findIndex(r=>r.id===editingSnapshot.rowId):-1;
  const {totalPages,safePage,pageRows,rangeStart,rangeEnd}=paginateRows(visibleRows,editIndex>=0?Math.floor(editIndex/pageSize)+1:page,pageSize);

  const personalSet=setter=>value=>{teamView.setMode('personal');setter(value);};
  const clearAll = () => {
    teamView.setMode('personal');
    setSearch("");
    setFilters({});
    setDatasetFilter("");
  };

  return {gridResetKey,manualKey,ordered,teamMode,openPersonal:()=>teamView.setMode('personal'),viewKey,published:effectivePublished,personalDraft:{datasetFilter,search,filters:Object.fromEntries(activeFilters(filters,columns).map(f=>[f.col.cellId,filters[f.col.cellId]])),sort:effectiveSort(sort,columns)},sort:shared?shared.sort:effectiveSort(sort,columns),datasetFilter:appliedDataset,setDatasetFilter:personalSet(setDatasetFilter),datasetTables,search,setSearch:personalSet(setSearch),deferredSearch,filters,setFilters:personalSet(setFilters),filtersOpen,setFiltersOpen,page,setPage,columns,canEditCol,importColumns,filterCols,filterOptions,visibleRows,activeCount,anythingActive,totalPages,safePage,pageRows,rangeStart,rangeEnd,clearAll};
}
