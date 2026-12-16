// One full sweep of every company. Run directly with `npm run once`, or on a schedule via src/index.js.
import { pathToFileURL } from 'node:url';
import { config } from './config.js';
import { getCompanies } from './companies.js';
import { adapters } from './adapters.js';
import { discover } from './discover.js';
import { matches, fit, isRemote } from './filter.js';
import { pool } from './http.js';
import { loadState, saveState, writeOutputs } from './store.js';
import { notify } from './notify.js';

let running = false;

// Live progress, read by the settings UI.
export const progress = { running: false, done: 0, total: 0, current: '', startedAt: null, lastSummary: '' };

export async function runOnce({ discoverOnly = false } = {}) {
  if (running) {
    console.log('[run] previous run still going, skipping this slot');
    return false;
  }
  running = true;
  const companies = getCompanies().filter((c) => c.enabled !== false);
  const started = new Date();
  Object.assign(progress, { running: true, done: 0, total: companies.length, current: '', startedAt: started.toISOString() });
  let lastLog = 0;
  const state = loadState();
  const now = started.toISOString();
  const seenThisRun = new Set();
  const presentIds = new Set(); // every job on the boards, matching or not
  const newJobs = [];
  const stats = { ok: 0, failed: [], notFound: [], manual: [] };
  const checkedCompanies = new Set();

  try {
    await pool(companies, config.concurrency, async (c) => {
      progress.current = c.name;
      try {
        await checkCompany(c);
      } finally {
        progress.done++;
        if (Date.now() - lastLog > 15000) {
          lastLog = Date.now();
          console.log(`[run] ${progress.done}/${progress.total} companies checked…`);
        }
      }
    });

    async function checkCompany(c) {
      let { system, id } = c;
      if (system === 'manual') {
        stats.manual.push(c);
        return;
      }
      if (system === 'auto') {
        const d = await discover(c, state);
        if (!d.system) {
          stats.notFound.push(c.name);
          return;
        }
        ({ system, id } = d);
      }
      if (discoverOnly) return;

      const adapter = system === 'greenhouse-eu' ? adapters.greenhouse : adapters[system];
      const opts = { id, region: system === 'greenhouse-eu' ? 'eu' : undefined };
      try {
        const jobs = await adapter(opts);
        if (jobs === null) {
          stats.notFound.push(`${c.name} (${system}:${id})`);
          return;
        }
        stats.ok++;
        checkedCompanies.add(c.name);
        for (const j of jobs) {
          presentIds.add(j.id);
          if (!matches(j)) continue;
          seenThisRun.add(j.id);
          const existing = state.jobs[j.id];
          if (existing) {
            existing.lastSeen = now;
            existing.status = 'open';
          } else {
            const rec = { ...j, remote: isRemote(j), company: c.name, fit: fit(j), firstSeen: now, lastSeen: now, status: 'open' };
            state.jobs[j.id] = rec;
            newJobs.push(rec);
          }
        }
      } catch (e) {
        stats.failed.push(`${c.name}: ${e.message}`);
      }
    }

    if (discoverOnly) {
      saveState(state);
      const found = Object.entries(state.discovery).filter(([, v]) => v.system);
      console.log(`Discovered ${found.length} boards:`);
      for (const [n, v] of found) console.log(`  ${n} -> ${v.system}:${v.id}`);
      console.log(`Not found (${stats.notFound.length}): ${stats.notFound.join(', ')}`);
      return;
    }

    // A job counts as closed only if its company was checked successfully this run and the job is gone.
    const closed = [];
    for (const j of Object.values(state.jobs)) {
      if (j.status === 'open' && !seenThisRun.has(j.id) && presentIds.has(j.id)) {
        if (j.applied) continue; // keep roles you applied to, even if your filters changed
        delete state.jobs[j.id]; // still posted, but your filters no longer match it
        continue;
      }
      if (j.status === 'open' && !seenThisRun.has(j.id) && checkedCompanies.has(j.company)) {
        j.status = 'closed';
        j.closedAt = now;
        closed.push(j);
      }
    }

    newJobs.sort((a, b) => b.fit - a.fit);
    const open = Object.values(state.jobs).filter((j) => j.status === 'open').length;
    const secs = Math.round((Date.now() - started) / 1000);
    const summary =
      `Run ${started.toLocaleString('en-IN', { timeZone: config.timezone })}: ` +
      `${stats.ok} boards read, ${open} matching roles open, ${newJobs.length} new, ${closed.length} closed, ` +
      `${stats.failed.length} errors, ${stats.notFound.length} boards not found, ${stats.manual.length} manual sites (${secs}s).`;

    state.runs.push({ at: now, ...stats, manual: stats.manual.length, newJobs: newJobs.length, closed: closed.length });
    saveState(state);
    writeOutputs(state, newJobs);
    // The first ever run always reports, so you know alerts work.
    await notify(newJobs, closed, summary, { always: state.runs.length === 1 || config.notifyEveryRun });
    progress.lastSummary = summary;

    console.log(summary);
    for (const j of newJobs) console.log(`  NEW [${j.fit}] ${j.company} — ${j.title} — ${j.location} — ${j.url}`);
    if (stats.failed.length) console.log('  Errors:', stats.failed.join(' | '));
  } finally {
    running = false;
    progress.running = false;
    progress.current = '';
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  runOnce({ discoverOnly: process.argv.includes('--discover-only') }).catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
