"use client";
import {useEffect,useRef,useState,useMemo} from 'react';
import {rangeIds,updateSelection} from './selection.js';
export function useRowSelection({tableId,visibleRows,pageRows,datasetFilter,deferredSearch,filters,viewKey}) {
  const [stored,setSelected]=useState(()=>new Set());
  const anchorRef=useRef(null);
  useEffect(()=>{setSelected(new Set());anchorRef.current=null;},[tableId,datasetFilter,deferredSearch,filters,viewKey]);
  useEffect(()=>{const available=new Set(visibleRows.map(r=>r.id));setSelected(old=>{const next=new Set([...old].filter(id=>available.has(id)));return next.size===old.size?old:next;});},[visibleRows]);
  const selected=useMemo(()=>{const available=new Set(visibleRows.map(r=>r.id));return new Set([...stored].filter(id=>available.has(id)));},[stored,visibleRows]);
  const pageAllSelected = pageRows.length > 0 && pageRows.every((r) => selected.has(r.id));
  const pageSomeSelected = pageRows.some((r) => selected.has(r.id));

  // Plain click toggles one row. Shift-click ticks/unticks everything between the
  // last-clicked row and this one (across pages, in the order currently shown).
  const toggleRow = (rowId, checked, shift) => {
    const ids = rangeIds(visibleRows, anchorRef.current, rowId, shift);
    anchorRef.current = rowId; // set here, never inside the updater (React runs updaters twice in dev)
    setSelected(prev => updateSelection(prev,ids,checked));
  };

  const togglePage = (checked) => {
    const ids = pageRows.map((r) => r.id);
    setSelected(prev => updateSelection(prev,ids,checked));
  };

  const selectAllMatching = () => setSelected(new Set(visibleRows.map((r) => r.id)));
  const clearSelection = () => {
    setSelected(new Set());
    anchorRef.current = null;
  };

  return {selected,pageAllSelected,pageSomeSelected,toggleRow,togglePage,selectAllMatching,clearSelection};
}
