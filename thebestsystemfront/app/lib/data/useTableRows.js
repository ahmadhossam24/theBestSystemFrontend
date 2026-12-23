"use client";
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {browserTableService as service} from './browserTableService.js';
import {activeWindow,activeMembership} from './lifecycle.js';
import {useCalendarWindow} from './useCalendarWindow.js';
import {useLiveRows} from './useLiveRows.js';
import {unwrap} from './tableService.js';
// Workspace keyed by actor/table; permission/schema changes invalidate pending reads.
export function useTableRows(table,ctx,lifecycleToken='') {
  const [rows,setRows]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
  const latest=useRef(0), context=useRef(ctx);context.current=ctx;
  const tableId=table.id;
  const reload=useCallback(async(showLoading=true)=>{
    const mine=++latest.current;if(showLoading)setLoading(true);
    try{const data=unwrap(await service.query(context.current,tableId));if(mine===latest.current){setRows(old=>JSON.stringify(old)===JSON.stringify(data)?old:data);setError('');}}
    catch(e){if(mine===latest.current)setError(e.message||'Could not read rows.');if(!showLoading)throw e;}
    finally{if(mine===latest.current)setLoading(false);}
  },[tableId]);
  const windowKey=useCalendarWindow();
  useLiveRows(table.teamId,tableId,reload);
  useEffect(()=>{reload();return()=>{latest.current++;};},[reload,lifecycleToken,windowKey]);
  const eligible=useMemo(()=>{const window=activeWindow();return rows.filter(r=>activeMembership(r,table,window));},[rows,table,windowKey]);
  return {rows:eligible,setRows,loading,error,reload,windowKey};
}
