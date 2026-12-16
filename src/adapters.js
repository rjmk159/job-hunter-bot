// One adapter per job-board system. Each returns normalized jobs:
// { id, title, location, remote, postedAt, url, source }
import fs from 'node:fs';
import path from 'node:path';
import { http } from './http.js';
import { DATA_DIR } from './config.js';

const SEARCH_TERMS = ['frontend', 'front end', 'UI', 'React', 'web'];

// Workday rate-limits by IP across all its tenants, so Workday requests go out one at a time
// with a gap, and after a 429 the remaining Workday boards are skipped for a while. The pause is saved to
// data/workday-limit.json so restarts do not retry early, and it grows while the block continues:
// 3 h after the first 429, then 12 h, then 24 h. A successful Workday read resets it.
const WORKDAY_GAP_MS = 2500;
const WORKDAY_COOLDOWNS_H = [3, 12, 24];
const LIMIT_FILE = path.join(DATA_DIR, 'workday-limit.json');
const readLimit = () => { try { return JSON.parse(fs.readFileSync(LIMIT_FILE, 'utf8')); } catch { return { until: 0, strikes: 0 }; } };
const writeLimit = (v) => { try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(LIMIT_FILE, JSON.stringify(v)); } catch {} };
let workdayQueue = Promise.resolve();
function workdayRequest(url, body) {
  const next = workdayQueue.then(async () => {
    const limit = readLimit();
    if (Date.now() < limit.until) {
      const when = new Date(limit.until).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
      throw new Error(`skipped: Workday rate limit, retrying after ${when}`);
    }
    try {
      const res = await http(url, { method: 'POST', body });
      if (limit.strikes) writeLimit({ until: 0, strikes: 0 });
      return res;
    } catch (e) {
      if (e.rateLimited) {
        const strikes = (limit.strikes || 0) + 1;
        const hours = WORKDAY_COOLDOWNS_H[Math.min(strikes, WORKDAY_COOLDOWNS_H.length) - 1];
        writeLimit({ until: Date.now() + hours * 3600000, strikes, last429: new Date().toISOString() });
      }
      throw e;
    } finally {
      await new Promise((r) => setTimeout(r, WORKDAY_GAP_MS));
    }
  });
  workdayQueue = next.catch(() => {});
  return next;
}

const APPLE_SEARCHES = ['frontend', 'react', 'web', 'ui', 'javascript', 'typescript'];

export const adapters = {
  // Greenhouse public board API. EU-hosted boards (job-boards.eu.greenhouse.io) are served by the
  // same API host; boards-api.eu.greenhouse.io does not exist (no DNS record).
  async greenhouse({ id }) {
    const { status, data } = await http(`https://boards-api.greenhouse.io/v1/boards/${id}/jobs`);
    if (status === 404 || !data?.jobs) return null; // board does not exist
    return data.jobs.map((j) => ({
      id: `gh:${id}:${j.id}`,
      title: j.title,
      location: j.location?.name || '',
      remote: /remote/i.test(j.location?.name || ''),
      postedAt: j.first_published || j.updated_at || '',
      url: j.absolute_url,
      source: 'Greenhouse'
    }));
  },

  async lever({ id }) {
    const { status, data } = await http(`https://api.lever.co/v0/postings/${id}?mode=json`);
    if (status === 404 || !Array.isArray(data)) return null;
    return data.map((j) => {
      const locs = [j.categories?.location, ...(j.categories?.allLocations || [])].filter(Boolean).join('; ');
      return {
        id: `lv:${id}:${j.id}`,
        title: j.text,
        location: locs,
        remote: j.workplaceType === 'remote' || /remote/i.test(locs),
        postedAt: j.createdAt ? new Date(j.createdAt).toISOString() : '',
        url: j.hostedUrl,
        source: 'Lever'
      };
    });
  },

  async ashby({ id }) {
    const { status, data } = await http(`https://api.ashbyhq.com/posting-api/job-board/${id}`);
    if (status === 404 || !data?.jobs) return null;
    return data.jobs.map((j) => {
      const locs = [j.location, ...(j.secondaryLocations || []).map((s) => s.location)].filter(Boolean).join('; ');
      return {
        id: `ab:${id}:${j.id}`,
        title: j.title,
        location: locs,
        remote: !!j.isRemote || /remote/i.test(locs),
        postedAt: j.publishedAt || '',
        url: j.jobUrl,
        source: 'Ashby'
      };
    });
  },

  async workable({ id }) {
    const { status, data } = await http(`https://apply.workable.com/api/v1/widget/accounts/${id}`);
    if (status === 404 || !data?.jobs) return null;
    return data.jobs.map((j) => {
      const loc = [j.city, j.state, j.country].filter(Boolean).join(', ');
      return {
        id: `wk:${id}:${j.shortcode}`,
        title: j.title,
        location: loc,
        remote: !!j.telecommuting,
        postedAt: j.published_on || j.created_at || '',
        url: j.url || `https://apply.workable.com/${id}/j/${j.shortcode}/`,
        source: 'Workable'
      };
    });
  },

  // Rippling ATS (ats.rippling.com/<id>/jobs), e.g. Rippling, ThoughtSpot.
  async rippling({ id }) {
    const { status, data } = await http(`https://api.rippling.com/platform/api/ats/v1/board/${id}/jobs`);
    if (status === 404 || !Array.isArray(data)) return null;
    return data.map((j) => {
      const loc = j.workLocation?.label || '';
      return {
        id: `rp:${id}:${j.uuid}`,
        title: j.name,
        location: loc,
        remote: /remote/i.test(loc),
        postedAt: '',
        url: j.url || `https://ats.rippling.com/${id}/jobs/${j.uuid}`,
        source: 'Rippling'
      };
    });
  },

  // Apple's own careers site (jobs.apple.com). id = Apple's location code, e.g. "india-INDC". The public search page
  // carries its results as JSON in the HTML, so a few keyword searches are read (1 s apart) and merged.
  async apple({ id }) {
    const results = new Map();
    let readOne = false;
    for (const q of APPLE_SEARCHES) {
      for (let page = 1; page <= 3; page++) {
        if (readOne) await new Promise((r) => setTimeout(r, 1000));
        const url = `https://jobs.apple.com/en-in/search?location=${encodeURIComponent(id)}&search=${encodeURIComponent(q)}${page > 1 ? `&page=${page}` : ''}`;
        const { status, data } = await http(url, { headers: { Accept: 'text/html' } });
        if (status !== 200 || typeof data !== 'string') return readOne ? [...results.values()] : null;
        const m = data.match(/__staticRouterHydrationData\s*=\s*JSON\.parse\(("(?:[^"\\]|\\.)*")\)/);
        const search = m && JSON.parse(JSON.parse(m[1]))?.loaderData?.search;
        if (!search || !Array.isArray(search.searchResults)) return readOne ? [...results.values()] : null;
        readOne = true;
        for (const r of search.searchResults) {
          const loc = (r.locations || []).map((l) => l.name).filter(Boolean).join('; ') || 'India';
          results.set(r.positionId, {
            id: `apple:${r.positionId}`,
            title: (r.postingTitle || '').trim(),
            location: /india/i.test(loc) ? loc : `${loc}, India`,
            remote: false,
            postedAt: r.postDateInGMT || r.postingDate || '',
            url: `https://jobs.apple.com/en-in/details/${r.positionId}/${r.transformedPostingTitle || ''}`,
            source: 'Apple'
          });
        }
        if (page * 20 >= (search.totalRecords || 0)) break;
      }
    }
    return [...results.values()];
  },

  // Keka careers portal (<id>.keka.com/careers), used by many Indian companies, e.g. LambdaTest.
  async keka({ id }) {
    const page = await http(`https://${id}.keka.com/careers/`, { headers: { Accept: 'text/html' } });
    if (page.status !== 200 || typeof page.data !== 'string') return null;
    const guid = (page.data.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/) || [])[0];
    if (!guid) return null;
    const { data } = await http(`https://${id}.keka.com/careers/api/embedjobs/default/active/${guid}`);
    if (!Array.isArray(data)) return null;
    return data.map((j) => {
      const loc =
        (j.jobLocations || [])
          .map((l) => [l.city, l.state, l.countryName || l.country].filter(Boolean).join(', '))
          .filter(Boolean)
          .join('; ') || 'India';
      return {
        id: `kk:${id}:${j.id}`,
        title: j.title,
        location: loc,
        remote: /remote|work from home/i.test(loc),
        postedAt: j.publishedOn || '',
        url: `https://${id}.keka.com/careers/jobdetails/${j.id}`,
        source: 'Keka'
      };
    });
  },

  // Trakstar Hire (<id>.hire.trakstar.com), e.g. MoEngage, Whatfix. The page is HTML, so it is parsed.
  async trakstar({ id }) {
    const { status, data } = await http(`https://${id}.hire.trakstar.com/`, { headers: { Accept: 'text/html' } });
    if (status !== 200 || typeof data !== 'string' || !data.includes('js-job-list-opening-name')) return null;
    const jobs = [];
    const re = /<a href="\/jobs\/([a-z0-9]+)\/?"[\s\S]*?js-job-list-opening-name[\s\S]*?title="([^"]*)"[\s\S]*?js-job-list-opening-loc[\s\S]*?title="([^"]*)"/g;
    let m;
    while ((m = re.exec(data))) {
      const loc = decode(m[3]).trim();
      jobs.push({
        id: `tk:${id}:${m[1]}`,
        title: decode(m[2]).trim(),
        location: loc,
        remote: /remote/i.test(loc),
        postedAt: '',
        url: `https://${id}.hire.trakstar.com/jobs/${m[1]}/`,
        source: 'Trakstar'
      });
    }
    return jobs;
  },

  // Recruitee (<id>.recruitee.com).
  async recruitee({ id }) {
    const { status, data } = await http(`https://${id}.recruitee.com/api/offers/`);
    if (status === 404 || !data?.offers) return null;
    return data.offers.map((j) => {
      const loc = [j.city, j.state_name, j.country].filter(Boolean).join(', ') || j.location || '';
      return {
        id: `rc:${id}:${j.id}`,
        title: j.title,
        location: loc,
        remote: !!j.remote || /remote/i.test(loc),
        postedAt: j.published_at || '',
        url: j.careers_url,
        source: 'Recruitee'
      };
    });
  },

  // Gem (jobs.gem.com/<id>), e.g. Spotnana.
  async gem({ id }) {
    const { status, data } = await http(`https://api.gem.com/job_board/v0/${id}/job_posts/`);
    if (status === 404 || !Array.isArray(data)) return null;
    return data.map((j) => {
      const loc = [...new Set([j.location?.name, ...(j.offices || []).map((o) => o.location?.name)].filter(Boolean))].join('; ');
      return {
        id: `gm:${id}:${j.id}`,
        title: j.title,
        location: loc,
        remote: j.location_type === 'remote' || /remote/i.test(loc),
        postedAt: j.first_published_at || j.created_at || '',
        url: j.absolute_url,
        source: 'Gem'
      };
    });
  },

  // Freshteam (<id>.freshteam.com/jobs).
  async freshteam({ id }) {
    const { status, data } = await http(`https://${id}.freshteam.com/hire/widgets/jobs.json`);
    if (status === 404 || !Array.isArray(data?.jobs)) return null;
    const branches = new Map((data.branches || []).map((b) => [b.id, b.location || [b.city, b.state, b.country_code].filter(Boolean).join(', ')]));
    return data.jobs
      .filter((j) => !j.deleted && !/sample job/i.test(j.title))
      .map((j) => {
        const loc = [branches.get(j.branch_id), j.preferred_remote_job_locations].filter(Boolean).join('; ');
        return {
          id: `ft:${id}:${j.id}`,
          title: j.title,
          location: loc,
          remote: !!j.remote || /remote/i.test(loc),
          postedAt: j.created_at || '',
          url: j.url,
          source: 'Freshteam'
        };
      });
  },

  // Kula (careers.kula.ai/<id>), e.g. Acko, slice, Cashfree, Rocketlane.
  async kula({ id }) {
    const jobs = [];
    for (let page = 1; page <= 5; page++) {
      const { status, data } = await http(
        `https://careers.kula.ai/api/internal/ats_job_posts?accountName=${id}&page=${page}&type=ats_job_post.index&items=99`
      );
      if (status === 404 || !Array.isArray(data?.data)) return page === 1 ? null : jobs;
      for (const j of data.data) {
        const offices = j.ats_job?.offices || [];
        const loc = offices.map((o) => o.location || [o.city, o.country].filter(Boolean).join(', ')).join('; ');
        const slug = String(j.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        jobs.push({
          id: `ku:${id}:${j.id}`,
          title: j.title,
          location: loc,
          remote: j.ats_job?.workplace === 'remote' || offices.some((o) => o.remote) || /remote/i.test(loc),
          postedAt: j.launch_at || '',
          url: `https://careers.kula.ai/${id}/${j.id}-${slug}`,
          source: 'Kula'
        });
      }
      if (!data.meta || page >= data.meta.pages) break;
    }
    return jobs;
  },

  async smartrecruiters({ id }) {
    const jobs = [];
    for (let offset = 0; offset < 500; offset += 100) {
      const { status, data } = await http(
        `https://api.smartrecruiters.com/v1/companies/${id}/postings?country=in&limit=100&offset=${offset}`
      );
      if (status === 404 || !data?.content) return offset === 0 ? null : jobs;
      for (const j of data.content) {
        const loc = [j.location?.city, j.location?.region, j.location?.country].filter(Boolean).join(', ');
        jobs.push({
          id: `sr:${id}:${j.id}`,
          title: j.name,
          location: loc,
          remote: !!j.location?.remote,
          postedAt: j.releasedDate || '',
          url: `https://jobs.smartrecruiters.com/${id}/${j.id}`,
          source: 'SmartRecruiters'
        });
      }
      if (data.content.length < 100) break;
    }
    return jobs;
  },

  // Workday: id = "host|tenant|site", e.g. "adobe.wd5.myworkdayjobs.com|adobe|external_experienced"
  async workday({ id }) {
    const [host, tenant, site] = id.split('|');
    const seen = new Map();
    for (const term of SEARCH_TERMS) {
      for (let offset = 0; offset < 100; offset += 20) {
        const { status, data } = await workdayRequest(`https://${host}/wday/cxs/${tenant}/${site}/jobs`, {
          appliedFacets: {}, limit: 20, offset, searchText: `${term} India`
        });
        if (status === 404) return null;
        const list = data?.jobPostings || [];
        for (const j of list) {
          if (!j.externalPath || seen.has(j.externalPath)) continue;
          seen.set(j.externalPath, {
            id: `wd:${tenant}:${j.externalPath}`,
            title: j.title,
            // "2 Locations" hides the cities; the job path starts with the primary one (e.g. /job/India---Bangalore/...).
            location: /locations?$/i.test(j.locationsText || '')
              ? `${j.locationsText}; ${decodeURIComponent((j.externalPath.split('/')[2] || '').replace(/-+/g, ' '))}`
              : j.locationsText || '',
            remote: /remote/i.test(j.locationsText || '') || /remote/i.test(j.remoteType || ''),
            postedAt: j.postedOn || '',
            url: `https://${host}/${site}${j.externalPath}`,
            source: 'Workday'
          });
        }
        if (list.length < 20) break;
      }
    }
    return [...seen.values()];
  }
};

export const AUTO_SYSTEMS = ['greenhouse', 'lever', 'ashby', 'workable', 'rippling', 'keka', 'trakstar', 'recruitee'];

function decode(s) {
  return s.replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}
