import {NO_DATASET} from './rowModel.js';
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
