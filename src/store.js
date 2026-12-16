import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './config.js';

const STATE = path.join(DATA_DIR, 'state.json');

export function loadState() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(STATE)) return { jobs: {}, discovery: {}, runs: [] };
  try {
    return JSON.parse(fs.readFileSync(STATE, 'utf8'));
  } catch {
    return { jobs: {}, discovery: {}, runs: [] };
  }
}

export function saveState(state) {
  state.runs = (state.runs || []).slice(-200);
  const tmp = STATE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state, null, 1));
  fs.renameSync(tmp, STATE);
}

const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

export function writeOutputs(state, newJobs) {
  const active = Object.values(state.jobs)
    .filter((j) => j.status === 'open')
    .sort((a, b) => b.fit - a.fit || String(b.firstSeen).localeCompare(a.firstSeen));
  const header = ['fit', 'company', 'title', 'location', 'remote', 'posted', 'first_seen', 'last_seen', 'source', 'url'];
  const rows = active.map((j) =>
    [j.fit, j.company, j.title, j.location, j.remote ? 'yes' : '', j.postedAt, j.firstSeen, j.lastSeen, j.source, j.url]
      .map(csvCell)
      .join(',')
  );
  fs.writeFileSync(path.join(DATA_DIR, 'open-jobs.csv'), [header.join(','), ...rows].join('\n'));
  fs.writeFileSync(path.join(DATA_DIR, 'open-jobs.json'), JSON.stringify(active, null, 1));
  if (newJobs.length) {
    const day = new Date().toISOString().slice(0, 10);
    const f = path.join(DATA_DIR, `new-${day}.json`);
    const prev = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : [];
    fs.writeFileSync(f, JSON.stringify([...prev, ...newJobs], null, 1));
  }
}
