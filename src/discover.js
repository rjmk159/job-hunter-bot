// Finds a company's job board by itself when its system is "auto".
// Tries likely board ids on Greenhouse, Lever, Ashby and Workable and keeps the first that has jobs.
import { adapters, AUTO_SYSTEMS } from './adapters.js';
import { isIndia } from './filter.js';

const DAY = 24 * 60 * 60 * 1000;
const VERSION = AUTO_SYSTEMS.join(',');

export function slugCandidates(name) {
  const base = name
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/[^a-z0-9 .-]/g, '')
    .trim();
  const words = base.split(/[\s.]+/).filter(Boolean);
  const joined = words.join('');
  const set = new Set([
    joined,
    words.join('-'),
    words[0],
    `${joined}hq`,
    `${joined}inc`,
    `${joined}careers`,
    `${joined}jobs`,
    `${joined}technologies`,
    `${joined}india`,
    `${joined}labs`,
    `${joined}io`,
    `${joined}ai`
  ]);
  return [...set].filter((s) => s && s.length > 1);
}

export async function discover(company, state) {
  const cached = state.discovery[company.name];
  const fresh = cached && Date.now() - cached.checkedAt < (cached.system ? 30 : 7) * DAY;
  // A "none found" result is retried straight away when new board types have been added since.
  if (fresh && (cached.system || cached.v === VERSION)) return cached;
  const all = slugCandidates(company.name);
  // These systems answer for any sub-domain, so only the company's exact name is tried, to avoid look-alikes.
  const exact = all.slice(0, 2);
  for (const system of AUTO_SYSTEMS) {
    const ids = ['keka', 'trakstar', 'recruitee'].includes(system) ? exact : all;
    for (const id of ids) {
      try {
        const jobs = await adapters[system]({ id });
        // A board only counts if it has at least one India job. This stops a short
        // name like "Jar" or "Ola" from matching an unrelated foreign company.
        if (jobs && jobs.some(isIndia)) {
          const found = { system, id, checkedAt: Date.now() };
          state.discovery[company.name] = found;
          return found;
        }
      } catch {
        /* try next */
      }
    }
  }
  const none = { system: null, id: null, checkedAt: Date.now(), v: VERSION };
  state.discovery[company.name] = none;
  return none;
}
