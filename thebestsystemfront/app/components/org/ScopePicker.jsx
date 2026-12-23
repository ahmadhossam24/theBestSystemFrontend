"use client";
// Same role-dependent scope chooser; only the presentation is changed.
export default function ScopePicker({user,scope,branches,teams,choose}){
  const team=teams.find(t=>t.id===scope.teamId);
  if(scope.locked){
    return <div className="ops-scope-card" data-testid="scope-fixed">
      <span className="ops-scope-kicker">Working in</span>
      <div className="ops-scope-team">{team?.name||"No team assigned"}</div>
      {team?.branchName&&<div className="ops-scope-branch">{team.branchName}</div>}
    </div>;
  }
  const teamsOfBranch=teams.filter(t=>t.branchId===scope.branchId);
  const branch=branches.find(b=>b.id===scope.branchId);
  return <div className="ops-scope-card" data-testid="scope-picker">
    <span className="ops-scope-kicker">Working in</span>
    <div className="ops-scope-selects">
      {user.role==="director"?<label className="ops-scope-field">
        <span>Branch</span>
        <select aria-label="Scope branch" className="ops-scope-select" value={scope.branchId||""}
          onChange={e=>{
            const first=teams.find(t=>t.branchId===e.target.value);
            choose({branchId:e.target.value,teamId:first?.id||null});
          }}>
          {!branches.length&&<option value="">No branches</option>}
          {branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </label>:<div className="ops-scope-branch">{branch?.name||branches[0]?.name}</div>}
      <label className="ops-scope-field">
        <span>Team</span>
        <select aria-label="Scope team" className="ops-scope-select" value={scope.teamId||""}
          disabled={!teamsOfBranch.length}
          onChange={e=>choose({branchId:scope.branchId,teamId:e.target.value})}>
          {!teamsOfBranch.length&&<option value="">No teams</option>}
          {teamsOfBranch.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </label>
    </div>
  </div>;
}
