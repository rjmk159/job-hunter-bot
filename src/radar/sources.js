// Radar sources (ported from job-radar). Each source: { name, fetch: async () => [{ id, title, company, url, location, posted, text? }] }
// Only public, unauthenticated feeds and APIs, plus your own job-alert emails over IMAP.
// LinkedIn guest search and the Playwright readers for Naukri/Foundit/Indeed/Wellfound/Weekday/Instahyre/Cutshort were
// left out on purpose (see CLAUDE.md §12): use those sites' own job-alert emails, which the "Email alerts" source reads.
import fs from 'node:fs';
import path from 'node:path';
import { CONFIG_DIR, config, getSettings } from '../config.js';
import { getRadarSettings } from './settings.js';

const UA = { 'User-Agent': 'Mozilla/5.0 (job-hunter-bot radar; personal job search)', Accept: 'application/json,text/html,*/*' };
const strip = (h = '') => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, as = 'json') {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(config.timeoutMs || 20000) });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${new URL(url).host}`);
  return as === 'json' ? r.json() : r.text();
}
const getJSON = (u) => get(u, 'json');
const getText = (u) => get(u, 'text');

const rss = (xml) => [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
  const g = (t) => (m[1].match(new RegExp(`<${t}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${t}>`)) || [])[1] || '';
  return { title: strip(g('title')), url: strip(g('link')), guid: g('guid') || g('link'), posted: g('pubDate'), raw: m[1] };
});

// ---------- public job feeds ----------
const apiSources = [
  { name: 'Remotive', fetch: async () => {
    const d = await getJSON('https://remotive.com/api/remote-jobs?category=software-dev&limit=200');
    return d.jobs.map((j) => ({ id: `remotive:${j.id}`, title: j.title, company: j.company_name, url: j.url, location: j.candidate_required_location, posted: j.publication_date }));
  } },
  { name: 'RemoteOK', fetch: async () => (await getJSON('https://remoteok.com/api')).filter((j) => j.id).map((j) => ({
    id: `remoteok:${j.id}`, title: j.position, company: j.company, url: j.url, location: j.location || 'remote', posted: j.date })) },
  { name: 'Himalayas', fetch: async () => {
    const out = [];
    for (const q of ['frontend engineer', 'react engineer', 'ui engineer', 'frontend developer']) {
      for (const page of [1, 2]) {
        try {
          const d = await getJSON(`https://himalayas.app/jobs/api/search?q=${encodeURIComponent(q)}&sort=recent&page=${page}`);
          for (const j of d.jobs || []) out.push({ id: `himalayas:${j.guid || j.applicationLink}`, title: j.title, company: j.companyName, url: j.applicationLink || j.guid,
            location: (j.locationRestrictions || []).join(', ') || 'worldwide remote', posted: j.pubDate });
        } catch (e) { console.error('[radar] Himalayas', q, page, e.message); }
        await sleep(800);
      }
    }
    return out;
  } },
  { name: 'OnlyFrontendJobs', fetch: async () => rss(await getText('https://www.onlyfrontendjobs.com/feed.xml')).map((j) => {
    const cats = [...j.raw.matchAll(/<category>(?:<!\[CDATA\[)?\s*([^<\]]*)/g)].map((m) => m[1].trim());
    const mode = cats.find((c) => /^(remote|onsite|hybrid)/i.test(c)) || '';
    const loc = cats.filter((c) => c !== mode).join(', ');
    const [title, company = ''] = j.title.split(/\s+[—–]\s+(?=[^—–]+$)/); // feed titles are "Role — Company"
    return { id: `ofj:${j.guid}`, title: title.replace(/\s*\([^()]*\)\s*$/, ''), company: company.trim(), url: j.url, location: /remote/i.test(mode) ? `remote ${loc}`.trim() : `${mode} ${loc}`.trim(), posted: j.posted };
  }) },
  { name: 'Arbeitnow', fetch: async () => (await getJSON('https://www.arbeitnow.com/api/job-board-api')).data.map((j) => ({
    id: `arbeitnow:${j.slug}`, title: j.title, company: j.company_name, url: j.url, location: j.remote ? `remote ${j.location || ''}`.trim() : j.location, posted: j.created_at })) },
  { name: 'Jobicy', fetch: async () => (await getJSON('https://jobicy.com/api/v2/remote-jobs?count=50&industry=dev')).jobs.map((j) => ({
    id: `jobicy:${j.id}`, title: j.jobTitle, company: j.companyName, url: j.url, location: j.jobGeo, posted: j.pubDate })) },
  { name: 'WorkingNomads', fetch: async () => (await getJSON('https://www.workingnomads.com/api/exposed_jobs/')).map((j) => ({
    id: `wn:${j.url}`, title: j.title, company: j.company_name, url: j.url, location: j.location || 'remote', posted: j.pub_date })) },
  { name: 'WeWorkRemotely', fetch: async () => rss(await getText('https://weworkremotely.com/categories/remote-front-end-programming-jobs.rss'))
    .map((j) => { const [company, ...t] = j.title.split(': '); return { id: `wwr:${j.guid}`, title: t.join(': ') || j.title, company, url: j.url, location: 'remote', posted: j.posted }; }) },
  { name: 'CryptoJobs', fetch: async () => rss(await getText('https://www.cryptojobs.com/jobs/feed')).map((j) => {
    const tag = (t) => (j.raw.match(new RegExp(`<${t}>(?:<!\\[CDATA\\[)?\\s*([^<\\]]*)`)) || [])[1]?.trim() || '';
    const wf = tag('workFlexibility'), loc = tag('location') || tag('jobLocation');
    return { id: `cj:${j.guid}`, title: j.title, company: tag('company') || tag('companyName') || 'CryptoJobs', url: j.url, location: /remote/i.test(wf) ? `remote ${loc}`.trim() : loc, posted: j.posted, web3: true };
  }) },
  { name: 'RemoteOK-Web3', fetch: async () => {
    const out = [];
    for (const tag of ['web3', 'crypto', 'blockchain', 'defi']) {
      try {
        (await getJSON(`https://remoteok.com/api?tag=${tag}`)).filter((j) => j.id).forEach((j) => out.push({
          id: `remoteok:${j.id}`, title: j.position, company: j.company, url: j.url, location: j.location || 'remote', posted: j.date, web3: true }));
      } catch (e) { console.error('[radar] RemoteOK-Web3', tag, e.message); }
      await sleep(1200);
    }
    return out;
  } },
  { name: 'Adzuna', needs: () => (getSettings().ADZUNA_ID ? '' : 'add ADZUNA_ID and ADZUNA_KEY to .env'), fetch: async () => {
    const { ADZUNA_ID, ADZUNA_KEY } = getSettings();
    if (!ADZUNA_ID) return [];
    const out = [];
    for (const what of ['frontend developer', 'react developer', 'ui engineer']) {
      const d = await getJSON(`https://api.adzuna.com/v1/api/jobs/in/search/1?app_id=${encodeURIComponent(ADZUNA_ID)}&app_key=${encodeURIComponent(ADZUNA_KEY)}&results_per_page=50&what=${encodeURIComponent(what)}&max_days_old=3&sort_by=date`);
      for (const j of d.results || []) out.push({ id: `adz:${j.id}`, title: strip(j.title), company: j.company?.display_name || '', url: j.redirect_url,
        location: `${j.location?.display_name || ''}${/remote|work from home|wfh/i.test(`${j.title} ${j.description}`) ? ' remote' : ''}`, posted: j.created });
    }
    return out;
  } },
  { name: 'HN-WhoIsHiring', fetch: hnWhoIsHiring }
];

// ---------- Hacker News "Ask HN: Who is hiring?" ----------
// Only top-level comments (one per company) of the latest monthly hiring threads; not "Who wants to be hired"
// posts by job seekers. Convention: first line is "Company | Role | Location | Remote | ...".
const unhtml = (h = '') => String(h).replace(/<p>/g, '\n').replace(/<[^>]+>/g, ' ')
  .replace(/&#x2F;/g, '/').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const HN_ROLE = /engineer|developer|frontend|front[\s-]?end|full[\s-]?stack|\bui\b|react|software|swe\b|architect|lead|staff/i;
const HN_PLACE_WORDS = /remote|onsite|on-site|in-office|hybrid|wfh|anywhere|worldwide|global|timezone|\butc|\bgmt|\b(us|usa|uk|eu|emea|apac|latam)\b|india|europe|america|asia/i;
const isHnPlace = (x) => HN_PLACE_WORDS.test(x) || /[A-Z][a-z]+,\s*[A-Z]/.test(x);
const HN_NOT_PLACE = /full[\s-]?time|part[\s-]?time|contract|intern|salary|\$|€|£|equity|visa|https?:/i;
async function hnWhoIsHiring() {
  const threads = await getJSON('https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring&hitsPerPage=6');
  const ids = threads.hits.filter((h) => /who is hiring/i.test(h.title)).slice(0, 2).map((h) => Number(h.objectID));
  const out = [];
  for (const story of ids) {
    for (let page = 0; page < 5; page++) {
      const r = await getJSON(`https://hn.algolia.com/api/v1/search?tags=comment,story_${story}&hitsPerPage=1000&page=${page}`);
      for (const h of r.hits) {
        if (h.parent_id !== story || !h.comment_text) continue; // replies and job seekers' threads
        const text = unhtml(h.comment_text);
        const first = text.split('\n')[0].trim();
        const parts = first.split(/\s+\|\s+|\s+\|\s*|\s*\|\s+/).map((x) => x.trim()).filter(Boolean);
        if (parts.length < 2) continue;
        const company = parts[0].slice(0, 60);
        const rest = parts.slice(1);
        const role = rest.filter((x) => HN_ROLE.test(x) && !isHnPlace(x)).join(' · ') || rest[0];
        const location = rest.filter((x) => isHnPlace(x) && !HN_NOT_PLACE.test(x) && x !== role).join(' | ');
        out.push({
          id: `hn:${h.objectID}`, title: role.slice(0, 140), company, location: location || 'unspecified',
          url: `https://news.ycombinator.com/item?id=${h.objectID}`, posted: h.created_at, text: text.slice(0, 6000)
        });
      }
      if (page + 1 >= r.nbPages) break;
    }
  }
  return out;
}

// ---------- company boards (config/radar-companies.json, separate from the main company list) ----------
const unesc = (h = '') => strip(String(h).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')).slice(0, 6000);
const COMPANIES_FILE = path.join(CONFIG_DIR, 'radar-companies.json');
export const radarCompanies = () => { try { return JSON.parse(fs.readFileSync(COMPANIES_FILE, 'utf8')); } catch { return {}; } };

const ats = {
  greenhouse: async (c) => (await getJSON(`https://boards-api.greenhouse.io/v1/boards/${c}/jobs?content=true`)).jobs.map((j) => ({
    text: unesc(j.content), id: `gh:${c}:${j.id}`, title: j.title, company: c, url: j.absolute_url, location: j.location?.name || '', posted: j.updated_at })),
  lever: async (c) => (await getJSON(`https://api.lever.co/v0/postings/${c}?mode=json`)).map((j) => ({
    text: (j.descriptionPlain || '').slice(0, 6000), id: `lv:${c}:${j.id}`, title: j.text, company: c, url: j.hostedUrl, location: j.categories?.location || j.workplaceType || '', posted: j.createdAt })),
  ashby: async (c) => (await getJSON(`https://api.ashbyhq.com/posting-api/job-board/${c}`)).jobs.map((j) => ({
    text: (j.descriptionPlain || strip(j.descriptionHtml || '')).slice(0, 6000), id: `ab:${c}:${j.id}`, title: j.title, company: c, url: j.jobUrl, location: j.location || (j.isRemote ? 'remote' : ''), posted: j.publishedAt })),
  smartrecruiters: async (c) => (await getJSON(`https://api.smartrecruiters.com/v1/companies/${c}/postings?limit=100&q=frontend`)).content.map((j) => ({
    id: `sr:${c}:${j.id}`, title: j.name, company: c, url: `https://jobs.smartrecruiters.com/${c}/${j.id}`, location: [j.location?.city, j.location?.country].filter(Boolean).join(', '), posted: j.releasedDate })),
  workable: async (c) => (await getJSON(`https://apply.workable.com/api/v1/widget/accounts/${c}`)).jobs.map((j) => ({
    id: `wk:${c}:${j.shortcode}`, title: j.title, company: c, url: j.url, location: [j.city, j.country].filter(Boolean).join(', '), posted: j.published_on })),
  recruitee: async (c) => (await getJSON(`https://${c}.recruitee.com/api/offers/`)).offers.map((j) => ({
    id: `rc:${c}:${j.id}`, title: j.title, company: c, url: j.careers_url, location: j.location || '', posted: j.published_at }))
};

const atsSources = Object.entries(ats).map(([sys, fn]) => ({
  name: `ATS:${sys}`,
  fetch: async () => {
    const C = radarCompanies();
    const w3 = new Set((C.web3 || []).map((x) => String(x).toLowerCase()));
    const out = [];
    // a few at a time, so one board system is not hit by 60 requests at once
    const slugs = C[sys] || [];
    for (let i = 0; i < slugs.length; i += 4) {
      const res = await Promise.allSettled(slugs.slice(i, i + 4).map(async (c) => (await fn(c)).map((j) => (w3.has(String(c).toLowerCase()) ? { ...j, web3: true } : j))));
      for (const r of res) if (r.status === 'fulfilled') out.push(...r.value);
    }
    return out;
  }
}));

// ---------- your own job-alert emails (IMAP) ----------
const SITES = {
  'naukri.com': 'Naukri', 'foundit.in': 'Foundit', 'monsterindia.com': 'Foundit', 'instahyre.com': 'Instahyre',
  'linkedin.com': 'LinkedIn Alert', 'wellfound.com': 'Wellfound', 'angel.co': 'Wellfound', 'cutshort.io': 'Cutshort',
  'indeed.com': 'Indeed Alert', 'glassdoor.com': 'Glassdoor', 'weekday.works': 'Weekday', 'hirist.tech': 'Hirist', 'iimjobs.com': 'IIMJobs'
};
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');

const mailSource = {
  name: 'Email alerts',
  needs: () => (getSettings().IMAP_USER ? '' : 'add IMAP_USER and IMAP_PASS to .env'),
  fetch: async () => {
    const env = getSettings();
    if (!env.IMAP_USER) return [];
    let ImapFlow, simpleParser;
    try { ({ ImapFlow } = await import('imapflow')); ({ simpleParser } = await import('mailparser')); }
    catch { throw new Error('run: npm install imapflow mailparser'); }
    const client = new ImapFlow({ host: env.IMAP_HOST || 'imap.gmail.com', port: 993, secure: true, auth: { user: env.IMAP_USER, pass: env.IMAP_PASS }, logger: false });
    const include = getRadarSettings().include;
    const titleRe = new RegExp(include.map(escRe).join('|') || '(?!)', 'i');
    const out = [];
    await client.connect();
    const lock = await client.getMailboxLock('INBOX');
    try {
      const since = new Date(Date.now() - 3 * 86400000);
      for (const [domain, label] of Object.entries(SITES)) {
        const uids = await client.search({ since, from: domain });
        for (const uid of (uids || []).slice(-25)) {
          const msg = await client.fetchOne(uid, { source: true });
          const mail = await simpleParser(msg.source);
          const html = mail.html || '';
          const seen = new Set();
          for (const m of html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
            const text = strip(m[2]).replace(/&nbsp;/g, ' ');
            if (text.length < 8 || text.length > 140 || !titleRe.test(text) || !/^https?:/i.test(m[1])) continue;
            const url = m[1].replace(/&amp;/g, '&');
            const key = url.split('?')[0];
            if (seen.has(key)) continue;
            seen.add(key);
            // alerts are set up with a remote/WFH filter on each site, so their jobs count as remote
            out.push({ id: `mail:${label}:${key}`, title: text, company: '', url, location: 'remote', posted: String(mail.date || ''), source: label, remoteTrusted: true });
          }
        }
      }
    } finally {
      lock.release();
      await client.logout();
    }
    return out;
  }
};

export const allRadarSources = [...apiSources, mailSource, ...atsSources];
