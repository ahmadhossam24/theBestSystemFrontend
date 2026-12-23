// Stage 19: pure view contracts. Team views are presentation rules, never authorization.
import {openTable,displayColumns,success,failure} from './tableService.js';
import {NO_DATASET} from './rowModel.js';
import {DESTINATION_CELL,activeMembership,activeWindow,historicalMatch} from './lifecycle.js';
import {EMPTY,filterRows,buildFilterOptions,filterableColumns} from './filtering.js';
import {datasetRows,sortRows,ROW_NUMBER_SORT} from './tableView.js';
const invalid=()=>failure('invalid','Invalid team view. Check the filters, sort and instruction.');
const unavailable=()=>({status:'unavailable'});
const text=(s,max)=>typeof s==='string'&&s.length<=max;
const schema=(col)=>JSON.stringify([col.type,col.ownerTableId||null,[...(col.options||[])].sort(),[...(col.allowedDestinationIds||[])].sort()]);
function datasetAllowed(ctx,scope,id){
  if(!id)return true;
  if(scope.table.tableType!=='general'||!displayColumns(scope,null).some(c=>c.cellId==='datasetType'))return false;
  return id===NO_DATASET||scope.tables.some(t=>t.id===id&&t.tableType==='dataset'&&openTable(ctx,t.id));
}
function dependenciesAllowed(ctx,scope,ids){
  // Derived destination/dataset labels must have identical meaning to the publisher.
  if(ids.includes(DESTINATION_CELL)&&scope.tables.some(t=>t.tableType==='general'&&!openTable(ctx,t.id)))return false;
  if(ids.includes('datasetType')&&scope.tables.some(t=>t.tableType==='dataset'&&!openTable(ctx,t.id)))return false;
  return true;
}
export function buildTeamView(ctx,scope,draft,rows=[],agentNames=[]){
  if(!scope?.caps.import||!draft||!['prioritize','focus'].includes(draft.mode)||!text(draft.name,100)||!draft.name.trim()||!text(draft.instruction,500)||!text(draft.search,200)||!text(draft.datasetFilter,200)||!datasetAllowed(ctx,scope,draft.datasetFilter))return invalid();
  const columns=displayColumns(scope,draft.datasetFilter),byId=new Map(columns.map(c=>[c.cellId,c]));
  const sort=draft.sort;
  if(!sort||!['asc','desc'].includes(sort.direction)||(sort.cellId!==ROW_NUMBER_SORT&&!byId.has(sort.cellId)))return invalid();
  if(!draft.filters||typeof draft.filters!=='object'||Array.isArray(draft.filters))return invalid();
  const options=buildFilterOptions(filterableColumns(columns),datasetRows(rows,draft.datasetFilter),scope.tables);
  const filters=Object.create(null);
  for(const [id,value] of Object.entries(draft.filters)){
    if(value===''||value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>['from','to'].includes(k))&&(value.from===undefined||value.from==='')&&(value.to===undefined||value.to===''))continue;
    const col=byId.get(id);if(!col)return invalid();
    if(col.type==='choices'&&typeof value==='string'&&id!=='datasetType'){
      const o=options[id];if(value!==EMPTY&&!o?.options.includes(value)&&!o?.orphans.includes(value)&&!(id==='agent'&&agentNames.includes(value)))return invalid();filters[id]=value;
    }else if(col.type==='date'&&value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>['from','to'].includes(k))){
      const {from='',to=''}=value;if(!text(from,10)||!text(to,10))return invalid();try{historicalMatch('2000-01-01',{from,to});}catch{return invalid();}filters[id]={from,to};
    }else return invalid();
  }
  const search=draft.search.trim(),searchCells=search?columns.map(c=>c.cellId):[];
  const deps=[...new Set([...Object.keys(filters),...searchCells,...(sort.cellId===ROW_NUMBER_SORT?[]:[sort.cellId]),...(draft.datasetFilter?['datasetType']:[])])];
  if(!dependenciesAllowed(ctx,scope,deps)||deps.some(id=>!byId.has(id)))return invalid();
  return success({name:draft.name.trim(),instruction:draft.instruction.trim(),mode:draft.mode,datasetFilter:draft.datasetFilter,search,searchCells,filters:{...filters},sort:{cellId:sort.cellId,direction:sort.direction},dependencies:deps.map(id=>[id,schema(byId.get(id))])});
}
export function projectTeamView(ctx,scope,record){
  if(!scope)return unavailable();
  if(!record)return {status:'none',revision:0};
  if(record.teamId!==scope.table.teamId||record.tableId!==scope.table.id)return unavailable();
  if(!record.active)return {status:'none',revision:record.revision};
  const v=record.active;
  if(!datasetAllowed(ctx,scope,v.datasetFilter))return scope.caps.import?{...unavailable(),revision:record.revision}:unavailable();
  const byId=new Map(displayColumns(scope,v.datasetFilter).map(c=>[c.cellId,c]));
  if(!dependenciesAllowed(ctx,scope,v.dependencies.map(([id])=>id))||v.dependencies.some(([id,signature])=>!byId.has(id)||schema(byId.get(id))!==signature))return scope.caps.import?{...unavailable(),revision:record.revision}:unavailable();
  return {status:'active',revision:record.revision,teamId:record.teamId,tableId:record.tableId,active:v};
}
export function evaluateTeamView(rows,columns,tables,v,table,now=new Date()){
  // A view uses one business-calendar boundary for the entire snapshot.
  const window=activeWindow(now);
  const eligible=rows.filter(r=>(!r.teamId||r.teamId===table.teamId)&&activeMembership(r,table,window));
  const filtered=filterRows(datasetRows(eligible,v.datasetFilter),columns,tables,'',v.filters);
  const matches=new Set(filterRows(filtered,columns.filter(c=>v.searchCells.includes(c.cellId)),tables,v.search,{}).map(r=>r.id));
  const sorted=sortRows(eligible,columns,tables,v.sort);
  return v.mode==='focus'?sorted.filter(r=>matches.has(r.id)):[...sorted.filter(r=>matches.has(r.id)),...sorted.filter(r=>!matches.has(r.id))];
}
// While editing, retain the last displayed IDs/order, but use fresh values and
// never retain rows that lost mandatory membership. New matches wait until exit.
export function stableEditingRows(next,eligible,priorIds){
  if(!priorIds)return next;const byId=new Map(eligible.map(r=>[r.id,r]));return priorIds.map(id=>byId.get(id)).filter(Boolean);
}
