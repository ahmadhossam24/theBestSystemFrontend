"use client";
import {useDeferredValue,useEffect,useMemo,useState} from 'react';
import {NO_DATASET,resolveColumns} from '../../lib/data/rowModel.js';
import {activeFilters,buildFilterOptions,filterRows,filterableColumns} from '../../lib/data/filtering.js';
import {visibleColumns} from '../../lib/data/agentPerms.js';
import {withAgentOptions} from '../../lib/data/agents.js';
import {editableColumn} from '../../lib/data/tableService.js';
import {datasetRows,paginateRows,sortRows,effectiveSort} from '../../lib/data/tableView.js';
export function useTableView({tableId,table,tables,user,perms,agents,rows,scope,pageSize,sort}) {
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

  const allColumns = useMemo(() => (table ? withAgentOptions(resolveColumns(table, tables, datasetFilter), agents) : []), [table, tables, datasetFilter, agents]);
  // agents only get the columns an admin left visible; everything below (search, filters, grid) uses this list
  const columns = useMemo(() => (table ? visibleColumns(perms, user, table.id, allColumns) : []), [perms, user, table, allColumns]);
  const canEditCol = (c) => editableColumn(scope, c);
  // Excel headers are matched against the table's OWN columns (a direct upload has no dataset type).
  const importColumns = useMemo(() => (table ? withAgentOptions(resolveColumns(table, tables, null), agents) : []), [table, tables, agents]);
  const filterCols = useMemo(() => filterableColumns(columns), [columns]);

  // rows of the chosen dataset type (before search / column filters)
  const typeRows = useMemo(() => datasetRows(rows,datasetFilter), [rows,datasetFilter]);

  const filterOptions = useMemo(() => buildFilterOptions(filterCols, typeRows, tables), [filterCols, typeRows, tables]);

  const visibleRows = useMemo(
    () => sortRows(filterRows(typeRows, columns, tables, deferredSearch, filters),columns,tables,sort),
    [typeRows, columns, tables, deferredSearch, filters,sort]
  );

  const activeCount = activeFilters(filters, columns).length;
  const anythingActive = activeCount > 0 || search.trim() !== "" || datasetFilter !== "";

  useEffect(() => { setPage(1); }, [datasetFilter, deferredSearch, filters]);
  const {totalPages,safePage,pageRows,rangeStart,rangeEnd}=paginateRows(visibleRows,page,pageSize);

  const clearAll = () => {
    setSearch("");
    setFilters({});
    setDatasetFilter("");
  };

  return {sort:effectiveSort(sort,columns),datasetFilter,setDatasetFilter,datasetTables,search,setSearch,deferredSearch,filters,setFilters,filtersOpen,setFiltersOpen,page,setPage,columns,canEditCol,importColumns,filterCols,filterOptions,visibleRows,activeCount,anythingActive,totalPages,safePage,pageRows,rangeStart,rangeEnd,clearAll};
}
