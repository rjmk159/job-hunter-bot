// Radar run: fetch every enabled radar source, keep matches not seen before, alert on Telegram.
// State lives in data/radar-state.json, separate from the main bot's data/state.json.
import fs from 'node:fs';
import path from 'node:path';
import cron from 'node-cron';
import { DATA_DIR, config } from '../config.js';
import { sendAll } from '../notify.js';
import { getRadarSettings } from './settings.js';
import { allRadarSources } from './sources.js';
import { classify, score, postedMs } from './filter.js';

const F = path.join(DATA_DIR, 'radar-state.json');
const MAX_JOBS = 3000;
const MAX_PER_MESSAGE = 15;

export const loadRadarState = () => {
  try {
    const s = JSON.parse(fs.readFileSync(F, 'utf8'));
    return { seen: {}, last: {}, jobs: {}, runs: [], ...s };
  } catch {
    return { seen: {}, last: {}, jobs: {}, runs: [], lastRun: null };
  }
};
export const saveRadarState = (s) => {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(F, JSON.stringify(s));
};

export const radarProgress = { running: false, mode: '', done: 0, total: 0, current: '' };

export const activeSources = () => {
  const off = getRadarSettings().disabledSources;
  return allRadarSources.filter((s) => !off.includes(s.name) && !(s.needs && s.needs()));
};

const slim = (j, src, now) => {
  const { text, ...rest } = j;
  return { ...rest, descMatched: classify(j).reason === 'match-via-description', source: j.source || src, score: score(j), firstSeen: now, postedAt: postedMs(j.posted) ? new Date(postedMs(j.posted)).toISOString() : '' };
};

export const radarLines = (jobs) =>
  jobs.map((j) => `• ${j.title}${j.company ? ' — ' + j.company : ''}\n   ${j.location || ''} [${j.source}]\n   ${j.url}`).join('\n\n');

// Radar message on every alert channel. New jobs always go out; with "send a summary after every run"
// (NOTIFY_EVERY_RUN on the Alerts tab) a short summary is sent even when nothing is new.
export async function radarAlert(fresh, summary, { always = config.notifyEveryRun } = {}) {
  if (!fresh.length && !always) return;
  const top = fresh.slice(0, MAX_PER_MESSAGE);
  const head = fresh.length ? `📡 Radar: ${fresh.length} new frontend job${fresh.length > 1 ? 's' : ''}` : '📡 Radar: no new jobs this check';
  const text = [head, top.length ? radarLines(top) : '', fresh.length > top.length ? `…and ${fresh.length - top.length} more on the Radar page` : '', summary]
    .filter(Boolean).join('\n\n');
  try { await sendAll(head, text); } catch (e) { console.error('[radar] alert failed:', e.message); }
}

// mode "check": only unseen jobs are new. mode "rescan": refetch everything, re-apply the current filters to the
// saved list and add every match (no alerts), so a filter change shows up straight away.
export async function runRadar(mode = 'check') {
  if (radarProgress.running) return { skipped: true };
  const sources = activeSources();
  Object.assign(radarProgress, { running: true, mode, done: 0, total: sources.length, current: '' });
  const st = loadRadarState();
  const now = Date.now();
  const firstRun = Object.keys(st.seen).length === 0;
  const fresh = [];
  const perSource = [];
  try {
    // imported jobs (Instahyre) cannot be fetched again, so a rescan keeps them; the page hides the ones outside the filters
    if (mode === 'rescan') st.jobs = Object.fromEntries(Object.entries(st.jobs).filter(([id, j]) => id.startsWith('ih:') || j.applied || classify(j).ok));
    await Promise.all(sources.map(async (src) => {
      try {
        const jobs = await src.fetch();
        st.last[src.name] = now;
        let n = 0;
        for (const j of jobs) {
          if (!j || !j.id) continue;
          const known = !!st.seen[j.id];
          st.seen[j.id] = st.seen[j.id] || now;
          if (mode === 'check' && known) continue;
          if (!classify(j).ok) continue;
          if (st.jobs[j.id]) continue;
          const job = slim(j, src.name, now);
          st.jobs[j.id] = job;
          if (mode === 'check') fresh.push(job);
          n++;
        }
        perSource.push({ name: src.name, fetched: jobs.length, added: n });
      } catch (e) {
        perSource.push({ name: src.name, fetched: 0, added: 0, error: e.message });
        console.error(`[radar] ${src.name} failed: ${e.message}`);
      } finally {
        radarProgress.done++;
        radarProgress.current = src.name;
      }
    }));

    fresh.sort((a, b) => b.score - a.score);

    // keep the newest MAX_JOBS jobs; forget seen ids after 45 days
    const ids = Object.keys(st.jobs);
    if (ids.length > MAX_JOBS) ids.filter((k) => !st.jobs[k].applied).sort((a, b) => st.jobs[a].firstSeen - st.jobs[b].firstSeen).slice(0, ids.length - MAX_JOBS).forEach((k) => delete st.jobs[k]);
    for (const [k, t] of Object.entries(st.seen)) if (now - t > 45 * 86400000) delete st.seen[k];

    const added = perSource.reduce((n, s) => n + s.added, 0);
    st.lastRun = { at: now, mode, newCount: added, sources: sources.length, errors: perSource.filter((s) => s.error).length };
    if (mode === 'check') {
      const failed = perSource.filter((s) => s.error).map((s) => s.name);
      const summary = `Radar check ${new Date(now).toLocaleString('en-IN', { timeZone: config.timezone })}: ${perSource.reduce((n, s) => n + s.fetched, 0)} postings from ${sources.length} sources, ${added} new match${added === 1 ? '' : 'es'}${failed.length ? `, failed: ${failed.join(', ')}` : ''}.`;
      await radarAlert(firstRun ? fresh.slice(0, MAX_PER_MESSAGE) : fresh, summary);
    }
    st.runs = [{ ...st.lastRun, perSource }, ...(st.runs || [])].slice(0, 30);
    saveRadarState(st);
    console.log(`[radar] ${mode} done: ${added} new from ${sources.length} sources`);
    return st.lastRun;
  } finally {
    Object.assign(radarProgress, { running: false, current: '' });
  }
}

let task = null;
export function scheduleRadar() {
  task?.stop();
  task = null;
  const s = getRadarSettings();
  if (!s.enabled) return console.log('[radar] scheduled checks are off');
  if (!cron.validate(s.cron)) return console.error(`[radar] invalid cron "${s.cron}"`);
  task = cron.schedule(s.cron, () => runRadar().catch((e) => console.error('[radar] run failed:', e)), { timezone: config.timezone });
  console.log(`[radar] schedule "${s.cron}" (${config.timezone}), ${activeSources().length} sources`);
}
