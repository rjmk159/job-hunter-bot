// Radar matching rules (ported from job-radar): title include/exclude words, optional description match,
// age limit, seniority, and remote-region checks. Independent of the main bot's filter.js.
import { getRadarSettings } from './settings.js';

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');
const mk = (words) => (words.length ? new RegExp(words.map((w) => `(?<![a-z0-9])${esc(w)}(?![a-z0-9])`).join('|'), 'i') : /(?!)/);
const GENERIC = /software (engineer|developer)|product engineer|design engineer|web (engineer|developer)|\bsde\b|\bmts\b|member of technical staff|application (engineer|developer)|(engineer|developer)\b/i;
const FE_WORDS = /react|front[\s-]?end|\bui\b/gi;
// Remote is read from the location; the title only counts when it says remote outright (a company called
// "Quest Global" or "Asia Pay" in the title is not a remote job). An onsite/hybrid location without "remote" is not remote.
const REMOTE_LOC = /\bremote\b|worldwide|anywhere|work from home|\bwfh\b|distributed|\bapac\b|\basia\b|\bglobal\b/i;
const REMOTE_TITLE = /\bremote\b|work from home|\bwfh\b/i;
const OFFICE = /\b(onsite|on-site|in-office|office|hybrid)\b/i;
const looksRemote = (loc = '', t = '') => (REMOTE_LOC.test(loc) && !(OFFICE.test(loc) && !/\bremote\b/i.test(loc))) || REMOTE_TITLE.test(t);
const GENERIC_LOC = /\b(remote(ly)?|hybrid|on[-\s]?site|work from home|wfh|anywhere|full[-\s]?time|part[-\s]?time|contract|permanent|hires?|in|only|based|friendly|first|the|and|or|of|within|from|distributed|flexible|globally|time ?zones?|ist|utc|gmt|[+\-–—()\/,.|:;]+)\b|[+\-–—()\/,.|:;&]/gi;

export function postedMs(p) {
  if (!p) return null;
  const n = /^\d{10,13}$/.test(String(p)) ? +p : Date.parse(p);
  if (!n || isNaN(n)) return null;
  return n < 1e12 ? n * 1000 : n;
}
const ageDays = (p) => {
  const t = postedMs(p);
  return t === null ? null : (Date.now() - t) / 86400000;
};

let memo = { key: '', s: null, re: null };
function rules() {
  const s = getRadarSettings();
  const key = JSON.stringify(s);
  if (memo.key !== key) memo = { key, s, re: { inc: mk(s.include), exc: mk(s.exclude), block: mk(s.blockRegions), allow: mk(s.allowRegions) } };
  return memo;
}

export const seniority = (t) =>
  /staff|principal|lead|architect|head of/i.test(t) ? 'lead/staff' : /senior|\bsr\b\.?|sde[- ]?(2|3)|\bii\b|iii/i.test(t) ? 'senior' : '';

// -> { ok, reason }
export function classify(j) {
  const { s, re } = rules();
  const t = j.title || '', loc = j.location || '';
  if (!t || !j.url) return { ok: false, reason: 'bad-data' };
  let viaDesc = false;
  if (!re.inc.test(t)) {
    // saved jobs no longer carry their description; keep the earlier description match if that option is still on
    if (!j.text && j.descMatched && s.descMatch) viaDesc = true;
    else {
    const hits = s.descMatch && j.text && GENERIC.test(t) && !/full[\s-]?stack|backend|back-end|infrastructure|security|data|machine learning|\bml\b|platform|devops|sre/i.test(t) ? (j.text.match(FE_WORDS) || []).length : 0;
    if (hits < 4) return { ok: false, reason: 'title-not-matching-include' };
    viaDesc = true;
    }
  }
  if (!s.fullstack && /full[\s-]?stack/i.test(t) && !/front/i.test(t)) return { ok: false, reason: 'fullstack-not-frontend' };
  if (re.exc.test(t)) return { ok: false, reason: 'excluded-title-word' };
  if (s.maxAgeDays > 0) {
    const a = ageDays(j.posted);
    if (a !== null && a > s.maxAgeDays) return { ok: false, reason: 'stale' };
  }
  const lvl = seniority(t);
  if (s.seniority === 'senior' && !lvl) return { ok: false, reason: 'below-seniority' };
  if (s.seniority === 'lead' && lvl !== 'lead/staff') return { ok: false, reason: 'below-seniority' };
  if (s.remoteOnly && !j.remoteTrusted) {
    const lt = `${loc} ${t}`;
    if (!looksRemote(loc, t)) return { ok: false, reason: 'not-remote' };
    if (re.block.test(lt) && !re.allow.test(lt)) return { ok: false, reason: 'remote-region-locked' };
    if (s.strictRegion && !re.allow.test(lt)) {
      const left = loc.replace(GENERIC_LOC, ' ').replace(/\s+/g, ' ').trim();
      if (left.length > 1) return { ok: false, reason: 'remote-region-locked' };
    }
  }
  return { ok: true, reason: viaDesc ? 'match-via-description' : 'match' };
}

// Remote as the radar sees it: trusted source flag, or a remote word in the location or title.
export const isRemoteJob = (j) => !!j.remoteTrusted || looksRemote(j.location || '', j.title || '');

export function score(j) {
  let s = 0;
  const lvl = seniority(j.title || '');
  if (lvl === 'lead/staff') s += 3;
  else if (lvl === 'senior') s += 2;
  if (/react/i.test(j.title)) s += 1;
  if (getRadarSettings().web3Boost && (/web3|crypto|protocol|defi|blockchain/i.test(`${j.company} ${j.title}`) || j.web3)) s += 1;
  if (/india|apac|asia|worldwide|anywhere/i.test(j.location || '')) s += 1;
  return s;
}
