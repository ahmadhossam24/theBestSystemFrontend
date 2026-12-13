import {NO_DATASET,getCellValue} from './rowModel.js';
import {filterRows} from './filtering.js';
export function datasetRows(rows,datasetFilter) {
  if(!datasetFilter)return rows;
  return rows.filter(r=>datasetFilter===NO_DATASET?!r.datasetTableId:r.datasetTableId===datasetFilter);
}
export function matchingRows(rows,columns,tables,{datasetFilter,search,filters={}}={}) {
  return filterRows(datasetRows(rows,datasetFilter),columns,tables,search,filters);
}
export function paginateRows(rows,page,pageSize=10) {
  const totalPages=Math.max(1,Math.ceil(rows.length/pageSize));
  const safePage=Math.max(1,Math.min(page,totalPages));
  const pageRows=rows.slice((safePage-1)*pageSize,safePage*pageSize);
  return {totalPages,safePage,pageRows,rangeStart:rows.length===0?0:(safePage-1)*pageSize+1,rangeEnd:(safePage-1)*pageSize+pageRows.length};
}

export const ROW_NUMBER_SORT='@rowNumber';
export const DEFAULT_SORT={cellId:ROW_NUMBER_SORT,direction:'asc'};
const compare=(a,b)=>a<b?-1:a>b?1:0;
const natural=new Intl.Collator("en",{numeric:true,sensitivity:'base'});
export function normalizeSort(sort){return typeof sort?.cellId==='string'&&['asc','desc'].includes(sort.direction)?{cellId:sort.cellId,direction:sort.direction}:{...DEFAULT_SORT};}
export function effectiveSort(sort,columns){const s=normalizeSort(sort);return s.cellId===ROW_NUMBER_SORT||columns.some(c=>c.cellId===s.cellId)?s:DEFAULT_SORT;}
export function sortRows(rows,columns,tables,sort){
  const s=effectiveSort(sort,columns),col=columns.find(c=>c.cellId===s.cellId),dir=s.direction==='desc'?-1:1;
  const num=r=>Number.isSafeInteger(r.rowNumber)&&r.rowNumber>0?r.rowNumber:Infinity;
  const key=r=>col?String(getCellValue(r,col,tables)??''):num(r);
  return rows.map(row=>({row,value:key(row)})).sort((a,b)=>{
    const empty=v=>v===''||v===Infinity;
    const missing=Number(empty(a.value))-Number(empty(b.value));
    const primary=missing||(!empty(a.value)&&!empty(b.value)?(col?natural.compare(a.value,b.value):compare(a.value,b.value))*dir:0);
    return primary||compare(num(a.row),num(b.row))||compare(a.row.id,b.row.id);
  }).map(x=>x.row);
}
