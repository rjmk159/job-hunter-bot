// Long-running bot: scheduled runs + the local settings UI.
import cron from 'node-cron';
import { config } from './config.js';
import { runOnce } from './run.js';
import { startServer } from './server.js';
import { loadState } from './store.js';
import { scheduleRadar } from './radar/run.js';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './config.js';

// Only one copy of the bot may run: a second copy would keep its own schedule that the page cannot switch off.
const LOCK = path.join(DATA_DIR, 'bot.pid');
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
fs.mkdirSync(DATA_DIR, { recursive: true });
const other = Number(fs.existsSync(LOCK) ? fs.readFileSync(LOCK, 'utf8') : 0);
if (other && other !== process.pid && alive(other)) {
  console.error(`[bot] another copy is already running (process ${other}). Stop it first (Ctrl-C in its terminal, or: kill ${other}).`);
  process.exit(1);
}
fs.writeFileSync(LOCK, String(process.pid));
const unlock = () => { try { if (fs.readFileSync(LOCK, 'utf8') === String(process.pid)) fs.unlinkSync(LOCK); } catch {} };
process.on('exit', unlock);
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => process.exit(0));

let tasks = [];

function schedule() {
  for (const t of tasks) t.stop();
  tasks = [];
  if (!config.scheduleEnabled) {
    console.log('[bot] scheduled runs are off; only "Run now" will start a run.');
    return;
  }
  console.log(`[bot] schedule (${config.timezone}):`);
  for (const expr of config.schedules) {
    if (!cron.validate(expr)) {
      console.error(`[bot] skipping invalid schedule "${expr}"`);
      continue;
    }
    console.log(`  - ${expr}`);
    tasks.push(
      cron.schedule(expr, () => runOnce().catch((e) => console.error('[bot] run failed:', e)), {
        timezone: config.timezone
      })
    );
  }
}

schedule();
startServer({ onSettingsChanged: () => { schedule(); scheduleRadar(); } });
scheduleRadar(); // Radar page: its own sources and schedule (config/radar.json)

// One immediate run at start-up, unless: --no-initial-run, scheduled runs are switched off, or the last run was
// less than an hour ago (pm2 restarts and crashes would otherwise trigger extra runs and alerts).
const lastRunAt = (() => { try { const r = loadState().runs || []; return r.length ? Date.parse(r[r.length - 1].at) || 0 : 0; } catch { return 0; } })();
if (process.argv.includes('--no-initial-run')) {
  // asked not to
} else if (!config.scheduleEnabled) {
  console.log('[bot] no start-up run: scheduled runs are switched off (use Run now)');
} else if (Date.now() - lastRunAt < 60 * 60 * 1000) {
  console.log(`[bot] no start-up run: the last run was ${Math.round((Date.now() - lastRunAt) / 60000)} min ago`);
} else {
  runOnce().catch((e) => console.error('[bot] first run failed:', e));
}
