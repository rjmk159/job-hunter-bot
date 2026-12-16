// Local settings UI: http://localhost:4000 (only reachable from this computer).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, config, getSettings, saveSettings, SECRET_KEYS } from './config.js';
import { getCompanies, saveCompanies, resetCompanies, SYSTEMS } from './companies.js';
import { runOnce, progress } from './run.js';
import { loadState, saveState } from './store.js';
import { matches, fit, isIndia, isRemote, postedTime } from './filter.js';
import { telegram } from './notify.js';
import { getRadarSettings, saveRadarSettings, normalize as normalizeRadar, DEFAULTS as RADAR_DEFAULTS } from './radar/settings.js';
import { runRadar, radarProgress, loadRadarState, saveRadarState, scheduleRadar } from './radar/run.js';
import { allRadarSources } from './radar/sources.js';
import { classify as radarClassify, isRemoteJob, postedMs as radarPostedMs } from './radar/filter.js';
import { importJobs } from './radar/importers.js';
import cron from 'node-cron';

const DIST = path.join(ROOT, 'ui', 'dist');
const BASIC = path.join(ROOT, 'ui', 'basic.html');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.json': 'application/json' };

function serveStatic(res, pathname) {
  if (pathname === '/basic') return send(res, 200, fs.readFileSync(BASIC, 'utf8'), MIME['.html']);
  if (!fs.existsSync(path.join(DIST, 'index.html'))) return send(res, 200, fs.readFileSync(BASIC, 'utf8'), MIME['.html']);
  const file = path.normalize(path.join(DIST, pathname === '/' ? 'index.html' : pathname));
  if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    return send(res, 200, fs.readFileSync(path.join(DIST, 'index.html'), 'utf8'), MIME['.html']);
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
}

async function readBody(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 2_000_000) throw new Error('Request too large');
  }
  return raw ? JSON.parse(raw) : {};
}

const mask = (v) => (v ? `••••${v.slice(-4)}` : '');

export function startServer({ onSettingsChanged } = {}) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    // Block requests from other websites open in your browser.
    if (req.method !== 'GET') {
      const origin = req.headers.origin;
      if (origin && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return send(res, 403, { error: 'Forbidden' });
    }
    try {
      if (req.method === 'GET' && !url.pathname.startsWith('/api/')) return serveStatic(res, url.pathname);

      if (url.pathname === '/api/settings' && req.method === 'GET') {
        const s = getSettings();
        for (const k of SECRET_KEYS) if (/TOKEN|PASS|WEBHOOK|_KEY/.test(k)) s[k] = mask(s[k]);
        return send(res, 200, s);
      }
      if (url.pathname === '/api/settings' && req.method === 'POST') {
        const body = await readBody(req);
        for (const k of Object.keys(body)) if (String(body[k]).startsWith('••••')) delete body[k]; // unchanged secret
        saveSettings(body);
        onSettingsChanged?.();
        return send(res, 200, { ok: true });
      }

      if (url.pathname === '/api/companies' && req.method === 'GET') {
        const state = loadState();
        const list = getCompanies().map((c) => ({ ...c, discovered: state.discovery[c.name] || null }));
        return send(res, 200, { companies: list, systems: SYSTEMS });
      }
      if (url.pathname === '/api/companies' && req.method === 'POST') {
        const body = await readBody(req);
        return send(res, 200, { ok: true, count: saveCompanies(body.companies).length });
      }
      if (url.pathname === '/api/companies/reset' && req.method === 'POST') {
        return send(res, 200, { ok: true, count: resetCompanies().length });
      }

      if (url.pathname === '/api/jobs' && req.method === 'GET') {
        const state = loadState();
        const jobs = Object.values(state.jobs).map((j) => {
          const p = postedTime(j);
          return { ...j, postedTime: p.time, postedApprox: p.approx };
        }).sort(
          (a, b) => (a.status === b.status ? 0 : a.status === 'open' ? -1 : 1) || b.fit - a.fit || String(b.firstSeen).localeCompare(a.firstSeen)
        );
        const runs = (state.runs || []).slice(-30).reverse().map((r) => ({
          at: r.at,
          ok: r.ok,
          newJobs: r.newJobs,
          closed: r.closed,
          failed: r.failed?.length ?? 0,
          notFound: r.notFound?.length ?? 0,
          errors: r.failed || []
        }));
        return send(res, 200, { jobs, runs });
      }
      if (url.pathname === '/api/jobs/hide' && req.method === 'POST') {
        const { id, hidden } = await readBody(req);
        const state = loadState();
        if (state.jobs[id]) state.jobs[id].hidden = !!hidden;
        saveState(state);
        return send(res, 200, { ok: true });
      }
      if (url.pathname === '/api/jobs/applied' && req.method === 'POST') {
        const { id, applied } = await readBody(req);
        const state = loadState();
        if (!state.jobs[id]) return send(res, 404, { error: 'Job not found' });
        state.jobs[id].applied = !!applied;
        state.jobs[id].appliedAt = applied ? new Date().toISOString() : null;
        saveState(state);
        return send(res, 200, { ok: true, appliedAt: state.jobs[id].appliedAt });
      }
      if (url.pathname === '/api/jobs/reset' && req.method === 'POST') {
        const state = loadState();
        state.jobs = {};
        saveState(state);
        return send(res, 200, { ok: true });
      }

      if (url.pathname === '/api/status' && req.method === 'GET') {
        return send(res, 200, { ...progress, schedules: config.schedules, scheduleEnabled: config.scheduleEnabled, timezone: config.timezone });
      }
      if (url.pathname === '/api/run' && req.method === 'POST') {
        if (progress.running) return send(res, 409, { error: 'A run is already in progress' });
        runOnce().catch((e) => console.error('[ui] run failed:', e));
        return send(res, 200, { ok: true });
      }

      if (url.pathname === '/api/test-telegram' && req.method === 'POST') {
        await telegram('✅ Test from Job Hunter Bot settings page.');
        return send(res, 200, { ok: true });
      }
      if (url.pathname === '/api/test-filter' && req.method === 'POST') {
        const { title = '', location = '', remote = false } = await readBody(req);
        const job = { title, location, remote };
        const why = [];
        if (!isIndia(job)) why.push('location does not match');
        if (config.exclude.test(title)) why.push(`excluded by "${title.match(config.exclude)[0]}"`);
        if (!config.seniority.test(title)) why.push('no seniority keyword');
        if (!config.role.test(title) && !(config.includeFullstack && /full[\s-]?stack/i.test(title))) why.push('no role keyword');
        if (config.workMode === 'remote' && !isRemote(job)) why.push('work mode is remote only');
        if (config.workMode === 'onsite' && isRemote(job)) why.push('work mode is office/hybrid only');
        return send(res, 200, { match: matches(job), fit: fit(job), why });
      }

      // ---------- Radar page (separate sources, filters and saved jobs) ----------
      if (url.pathname === '/api/radar/settings' && req.method === 'GET') {
        const env = getSettings();
        const sources = allRadarSources.map((s) => ({ name: s.name, needs: s.needs ? s.needs() : '' }));
        return send(res, 200, { settings: getRadarSettings(), defaults: RADAR_DEFAULTS, sources, imap: !!env.IMAP_USER, adzuna: !!env.ADZUNA_ID });
      }
      if (url.pathname === '/api/radar/settings' && req.method === 'POST') {
        const v = normalizeRadar(await readBody(req));
        if (!cron.validate(v.cron)) return send(res, 400, { error: `Invalid cron expression: "${v.cron}"` });
        if (!v.include.length) return send(res, 400, { error: 'Add at least one title keyword to match' });
        const saved = saveRadarSettings(v);
        scheduleRadar();
        return send(res, 200, saved);
      }
      if (url.pathname === '/api/radar/jobs' && req.method === 'GET') {
        const st = loadRadarState();
        // re-check every saved job against the current radar settings, so a settings change shows straight away
        const jobs = Object.values(st.jobs || {}).sort((a, b) => b.firstSeen - a.firstSeen).map((j) => {
          const v = radarClassify(j);
          const p = j.postedAt || (radarPostedMs(j.posted) ? new Date(radarPostedMs(j.posted)).toISOString() : '');
          return { ...j, postedAt: p, radarMatch: v.ok, radarReason: v.reason, remote: isRemoteJob(j) };
        });
        return send(res, 200, { jobs, lastRun: st.lastRun || null, runs: (st.runs || []).slice(0, 30) });
      }
      if (url.pathname === '/api/radar/applied' && req.method === 'POST') {
        const { id, applied } = await readBody(req);
        const st = loadRadarState();
        if (!st.jobs[id]) return send(res, 404, { error: 'Job not found' });
        st.jobs[id].applied = !!applied;
        st.jobs[id].appliedAt = applied ? new Date().toISOString() : null;
        saveRadarState(st);
        return send(res, 200, { ok: true, appliedAt: st.jobs[id].appliedAt });
      }
      if (url.pathname === '/api/radar/hide' && req.method === 'POST') {
        const { id, hidden } = await readBody(req);
        const st = loadRadarState();
        if (st.jobs[id]) st.jobs[id].hidden = !!hidden;
        saveRadarState(st);
        return send(res, 200, { ok: true });
      }
      if (url.pathname === '/api/radar/status' && req.method === 'GET') {
        const s = getRadarSettings();
        return send(res, 200, { ...radarProgress, enabled: s.enabled, cron: s.cron, timezone: config.timezone });
      }
      if (url.pathname === '/api/radar/run' && req.method === 'POST') {
        if (radarProgress.running) return send(res, 409, { error: 'A radar check is already running' });
        const { mode } = await readBody(req);
        runRadar(mode === 'rescan' ? 'rescan' : 'check').catch((e) => console.error('[radar] run failed:', e));
        return send(res, 200, { ok: true });
      }
      if (url.pathname === '/api/radar/import' && req.method === 'POST') {
        const { kind = 'instahyre', data, applyFilters = false } = await readBody(req);
        if (!data) return send(res, 400, { error: 'Paste the JSON first' });
        return send(res, 200, await importJobs(kind, data, { applyFilters: !!applyFilters }));
      }
      if (url.pathname === '/api/radar/test' && req.method === 'POST') {
        const { title = '', location = '', posted = '' } = await readBody(req);
        return send(res, 200, radarClassify({ title, location, posted, url: 'x' }));
      }

      return send(res, 404, { error: 'Not found' });
    } catch (e) {
      return send(res, 400, { error: e.message });
    }
  });

  // Use the next free port if the configured one is taken (up to 10 tries).
  let port = config.uiPort;
  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE' && port < config.uiPort + 10) {
      console.warn(`[ui] port ${port} is busy, trying ${port + 1}`);
      port += 1;
      setTimeout(() => server.listen(port, '127.0.0.1'), 100);
      return;
    }
    console.error(`[ui] could not start the settings page: ${e.message}`);
    process.exit(1); // never keep running scheduled jobs without a page to control them
  });
  server.on('listening', () => console.log(`[ui] settings page: http://localhost:${port}`));
  server.listen(port, '127.0.0.1');
  return server;
}
