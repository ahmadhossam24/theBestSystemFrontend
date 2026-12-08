import { getRowsForTable, getRow, getHistory, putRows } from './db.js';
import { createTableService } from './tableService.js';
// Browser-only adapter. Notifications are same-instance, not cross-tab or server events.
export const browserTableService = createTableService({queryRows:getRowsForTable,getRow,getHistory,commit:putRows});
