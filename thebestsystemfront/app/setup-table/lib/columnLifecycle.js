import { isAdminRole } from '../../lib/org/roles.js';

export const canManageColumnScope = (actor, teams, teamId) => isAdminRole(actor?.role) && !!teamId && teams.some(t => t.id === teamId);

// Persist the intent FIRST. If either subsequent step fails, the durable
// purging marker blocks restore/export and a later save can retry idempotently.
export async function commitColumnLifecycle({ persistIntent, purge, finalize, pending }) {
  await persistIntent();
  if (!pending.length) return;
  await purge(pending);
  await finalize(pending);
}
