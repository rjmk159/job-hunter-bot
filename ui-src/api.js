export async function api(path, body) {
  const res = await fetch(path, body === undefined ? {} : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}

export const stars = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
export const fmtDate = (iso) =>
  iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';

// "Posted within" choices for the jobs list (value = hours; 0 = any time).
export const POSTED_WITHIN = [
  [0, 'Any time'], [1, 'Last 1 hour'], [5, 'Last 5 hours'], [10, 'Last 10 hours'], [24, 'Last 1 day'],
  [48, 'Last 2 days'], [72, 'Last 3 days'], [168, 'Last week'], [336, 'Last 2 weeks'], [720, 'Last month']
];
export const postedWithin = (job, hours) =>
  !hours || (job.postedTime && Date.now() - new Date(job.postedTime).getTime() <= hours * 3600000);
// Sort orders for the jobs list. Open roles always come before closed ones.
export const SORTS = [
  ['relevant', 'Most relevant'],
  ['posted', 'Most recently posted'],
  ['found', 'Most recently found']
];
const ts = (iso) => (iso ? new Date(iso).getTime() || 0 : 0);
export function sortJobs(list, by) {
  const cmp = {
    relevant: (a, b) => b.fit - a.fit || ts(b.postedTime) - ts(a.postedTime),
    posted: (a, b) => ts(b.postedTime) - ts(a.postedTime) || b.fit - a.fit,
    found: (a, b) => ts(b.firstSeen) - ts(a.firstSeen) || ts(b.postedTime) - ts(a.postedTime)
  }[by] || (() => 0);
  return [...list].sort((a, b) => (a.status === b.status ? 0 : a.status === 'open' ? -1 : 1) || cmp(a, b));
}
export const timeAgo = (iso) => {
  if (!iso) return '';
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 60) return `${m}m ago`;
  if (m < 1440) return `${Math.round(m / 60)}h ago`;
  return `${Math.round(m / 1440)}d ago`;
};

// ----- keyword <-> regex helpers (filters are stored as one regex with | between words) -----

// Split "a|b|(c|d)" on top-level | only.
export function splitRegex(src = '') {
  const out = [];
  let cur = '', depth = 0, inClass = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === '\\') { cur += ch + (src[i + 1] ?? ''); i++; continue; }
    if (inClass) { if (ch === ']') inClass = false; cur += ch; continue; }
    if (ch === '[') inClass = true;
    else if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (ch === '|' && depth === 0) { if (cur) out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

// Turn a typed word into a safe regex piece. Short words get word boundaries so "ui" won't match "build".
export function wordToRegex(word) {
  const w = word.trim().toLowerCase();
  if (!w) return '';
  let r = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[\s-]+/g, '[\\s-]?');
  if (/^[a-z0-9]{1,4}$/.test(w)) r = `\\b${r}\\b`;
  return r;
}

// Make a regex piece readable for a chip label.
export function regexToLabel(r) {
  return r
    .replace(/\\b/g, '')
    .replace(/\[\\s-\]\?/g, ' ')
    .replace(/\\s\+?/g, ' ')
    .replace(/\\\.\?/g, '.')
    .replace(/\\(.)/g, '$1')
    .replace(/\.\?/g, '.')
    .trim();
}
