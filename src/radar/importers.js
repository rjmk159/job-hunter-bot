// Imports job lists that you copy out of a site yourself (no logins or scraping by the bot).
// Instahyre: open instahyre.com while logged in, copy the JSON of your matched opportunities
// (/api/v1/candidate_opportunities/...), and paste it into Radar → Import.
import { classify, score } from './filter.js';
import { loadRadarState, saveRadarState, radarAlert } from './run.js';

const stripUtm = (u = '') => u.replace(/([?&])utm_[^=&]+=[^&]*/g, '$1').replace(/[?&]+$/, '').replace('?&', '?');

export function parseInstahyre(input) {
  const data = typeof input === 'string' ? JSON.parse(input) : input;
  const list = Array.isArray(data) ? data : data?.objects;
  if (!Array.isArray(list)) throw new Error('This does not look like Instahyre opportunities JSON (no "objects" list).');
  const out = [];
  for (const o of list) {
    const j = o?.job;
    if (!j?.id || !j.title || o.is_active === false || j.is_active === false || j.is_internship) continue;
    const locs = String(j.locations || '');
    const wfh = /work from home|remote/i.test(locs);
    out.push({
      id: `ih:${j.id}`,
      title: j.title,
      company: o.employer?.company_name || j.hiring_company_name || '',
      location: wfh ? `Remote (India) · ${locs}` : `${locs}, India`,
      url: j.is_sourced && j.sourced_apply_url ? stripUtm(j.sourced_apply_url) : `https://www.instahyre.com${j.opportunity_url || `/job-${j.id}/`}`,
      posted: o.reviewed_at || '', // when Instahyre matched it to you (Instahyre does not give a posting date here)
      source: 'Instahyre',
      // only Instahyre's work-from-home roles count as remote; office roles go through the normal remote rules
      remoteTrusted: wfh,
      keywords: (j.keywords || []).slice(0, 12),
      strongMatch: !!o.is_strong_match
    });
  }
  return out;
}

// Adds imported jobs to the radar list and sends one Radar message about the newly added ones (notify: false to skip). applyFilters=true keeps only jobs that pass the radar rules
// (title words, excludes, seniority, age); location/remote rules are skipped because the site already matched you.
export async function importJobs(kind, input, { applyFilters = false, notify = true } = {}) {
  if (kind !== 'instahyre') throw new Error(`Unknown import type "${kind}"`);
  const jobs = parseInstahyre(input);
  const st = loadRadarState();
  const now = Date.now();
  let added = 0, updated = 0, filtered = 0;
  const fresh = [];
  for (const j of jobs) {
    const verdict = classify(j);
    if (applyFilters && !verdict.ok) { filtered++; continue; }
    st.seen[j.id] = st.seen[j.id] || now;
    const prev = st.jobs[j.id];
    const postedMs = Date.parse(j.posted);
    st.jobs[j.id] = {
      ...j, score: score(j) + (j.strongMatch ? 1 : 0), firstSeen: prev?.firstSeen || now, hidden: prev?.hidden || false,
      postedAt: postedMs ? new Date(postedMs).toISOString() : '', radarMatch: verdict.ok, radarReason: verdict.reason
    };
    if (prev) updated++;
    else { added++; fresh.push(st.jobs[j.id]); }
  }
  st.lastImport = { at: now, kind, total: jobs.length, added, updated, filtered };
  saveRadarState(st);
  if (notify && fresh.length) {
    // jobs that pass the radar title rules first, then Instahyre's strong matches
    fresh.sort((a, b) => b.radarMatch - a.radarMatch || b.score - a.score);
    const label = { instahyre: 'Instahyre' }[kind] || kind;
    await radarAlert(fresh, `Imported from ${label}: ${added} new, ${updated} already known, ${fresh.filter((j) => j.radarMatch).length} of the new ones pass your radar title rules.`, { always: false });
  }
  return st.lastImport;
}
