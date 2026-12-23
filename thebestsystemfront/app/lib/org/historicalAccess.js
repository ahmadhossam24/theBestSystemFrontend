// Missing grants deliberately mean denied. Directors are intrinsically authorized;
// only branch and team admins can receive grants. Placement remains independent.
export const historicGrantRole=role=>role==='branchAdmin'||role==='teamAdmin';
export function historicalAccess(user){
  if(!user||user.deletedAt)return {view:false,export:false};
  if(user.role==='director')return {view:true,export:true};
  const view=historicGrantRole(user.role)&&user.historicalAccess?.view===true;
  return {view,export:view&&user.historicalAccess?.export===true};
}
