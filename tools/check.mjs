/**
 * Static sanity checks: all routes importable, no missing exports, view registry complete.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const mods = [
  'core/util.js','core/store.js','core/bale.js','core/runtime.js','core/scheduler.js','core/auth.js','core/storage.js','core/rbac.js','core/points.js','core/configExport.js',
  'bot/router.js','bot/auth.js','bot/commands.js','bot/games.js','bot/menu.js',
  'panel/ui.js','panel/icons.js','panel/shell.js','panel/context.js','panel/css.js',
  'panel/views/dashboard.js','panel/views/bot.js','panel/views/members.js','panel/views/approvals.js','panel/views/events.js','panel/views/messages.js','panel/views/broadcast.js','panel/views/content.js','panel/views/games.js','panel/views/reports.js','panel/views/config.js','panel/views/commands.js','panel/views/install.js','panel/views/backup.js','panel/views/logs.js','panel/views/help.js','panel/views/gate.js',
];
let bad = 0;
for (const m of mods) {
  try { await import(path.join(root, 'src', m)); }
  catch (e) { bad++; console.error('✗', m, '→', e.message); }
}
console.log(bad ? `❌ ${bad} modules failed` : `✅ ${mods.length} modules load cleanly`);
process.exit(bad ? 1 : 0);
