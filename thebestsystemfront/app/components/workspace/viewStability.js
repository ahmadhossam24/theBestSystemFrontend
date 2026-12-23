// Explicit navigation (and access/schema changes) invalidates a frozen reservation
// view. A background publication does not. Actual edits keep their own snapshot.
export function workingSnapshot(edit,work,manualKey){
  return edit?.manualKey===manualKey?edit:work?.manualKey===manualKey?work:null;
}
