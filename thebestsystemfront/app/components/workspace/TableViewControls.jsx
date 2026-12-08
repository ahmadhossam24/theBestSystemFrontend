"use client";
import ColumnFilters from '../ColumnFilters';
import {NO_DATASET} from '../../lib/data/rowModel.js';
const inputCls="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-700 outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100";
export default function TableViewControls({isGeneral,view}) {
  const {search,setSearch,datasetFilter,setDatasetFilter,datasetTables,filterCols,filtersOpen,setFiltersOpen,activeCount,anythingActive,clearAll,filterOptions,filters,setFilters}=view;
  return (<>
      {/* search + dataset type + filters toggle */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search all columns…"
          aria-label="Search all columns"
          className={`${inputCls} w-64`}
        />
        {isGeneral && (
          <select
            value={datasetFilter}
            onChange={(e) => setDatasetFilter(e.target.value)}
            aria-label="Dataset type"
            className={inputCls}
          >
            <option value="">All dataset types</option>
            {datasetTables.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
            <option value={NO_DATASET}>No dataset type</option>
          </select>
        )}
        {filterCols.length > 0 && (
          <button
            onClick={() => setFiltersOpen((o) => !o)}
            aria-expanded={filtersOpen}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
          >
            Filters{activeCount > 0 ? ` (${activeCount})` : ""} {filtersOpen ? "▴" : "▾"}
          </button>
        )}
        {anythingActive && (
          <button onClick={clearAll} className="text-xs font-medium text-blue-600 hover:underline">
            Clear all
          </button>
        )}
        {isGeneral && !datasetFilter && (
          <span className="text-xs text-slate-400">Pick a dataset type to also see that dataset&apos;s extra columns.</span>
        )}
      </div>

      {filtersOpen && filterCols.length > 0 && (
        <div className="mb-4">
          <ColumnFilters
            columns={filterCols}
            options={filterOptions}
            filters={filters}
            onChange={(cellId, value) => setFilters((f) => ({ ...f, [cellId]: value }))}
          />
        </div>
      )}

  </>);
}
