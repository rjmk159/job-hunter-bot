import { config } from './config.js';

const FULLSTACK = /full[\s-]?stack/i;
const STRONG_FE = /front[\s-]?end|\bui\b|react|web platform|design system/i;

export function isIndia(job) {
  return config.india.test(job.location || '');
}

export const isRemote = (job) => !!job.remote || /remote|work from home|\bwfh\b/i.test(`${job.location || ''} ${job.title || ''}`);

export function matches(job) {
  const t = job.title || '';
  if (!isIndia(job)) return false;
  if (config.exclude.test(t)) return false;
  if (!config.seniority.test(t)) return false;
  const roleOk = config.role.test(t) || (config.includeFullstack && FULLSTACK.test(t));
  if (!roleOk) return false;
  if (config.workMode === 'remote' && !isRemote(job)) return false;
  if (config.workMode === 'onsite' && isRemote(job)) return false;
  // too old: only when the board gives a posting date (jobs without one are kept)
  if (config.maxAgeDays > 0 && String(job.postedAt || '').trim()) {
    const p = postedTime(job);
    if (p.time && Date.now() - Date.parse(p.time) > config.maxAgeDays * 86400000) return false;
  }
  return true;
}

// Simple fit score for sorting alerts: 3 = high, 2 = medium, 1 = low.
export function fit(job) {
  const t = job.title || '';
  let s = 1;
  if (STRONG_FE.test(t)) s++;
  if (/staff|lead|architect|senior staff/i.test(t)) s++;
  if (FULLSTACK.test(t) && !STRONG_FE.test(t)) s = Math.min(s, 2);
  return Math.min(3, s);
}

// When a job was posted, as { time: ISO string, approx: boolean }.
// Uses the board's date; Workday gives text such as "Posted 3 Days Ago", counted back from
// when the job was last read (lastSeen). Boards with no date fall back to firstSeen (approx).
export function postedTime(job) {
  const raw = String(job.postedAt || '').trim();
  const base = new Date(job.lastSeen || job.firstSeen || Date.now()).getTime();
  const day = 86400000;
  if (raw) {
    const t = /^posted\b/i.test(raw) ? NaN : Date.parse(raw);
    if (!Number.isNaN(t)) return { time: new Date(t).toISOString(), approx: false };
    if (/today|just posted/i.test(raw)) return { time: new Date(base).toISOString(), approx: true };
    if (/yesterday/i.test(raw)) return { time: new Date(base - day).toISOString(), approx: true };
    const m = raw.match(/(\d+)\s*(\+)?\s*(hour|day|week|month)s?/i);
    if (m) {
      const unit = { hour: 3600000, day, week: 7 * day, month: 30 * day }[m[3].toLowerCase()];
      const n = Number(m[1]) + (m[2] ? 1 : 0); // "30+ days" counts as 31, so it is older than a month
      return { time: new Date(base - n * unit).toISOString(), approx: true };
    }
  }
  return job.firstSeen ? { time: job.firstSeen, approx: true } : { time: '', approx: true };
}
