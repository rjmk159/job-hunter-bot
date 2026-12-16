// Radar settings: its own filters, separate from the main bot's. Stored in config/radar.json (no secrets).
import fs from 'node:fs';
import path from 'node:path';
import { CONFIG_DIR } from '../config.js';

const F = path.join(CONFIG_DIR, 'radar.json');

export const DEFAULTS = {
  enabled: true,                    // scheduled radar checks on/off ("Check now" always works)
  include: ['frontend', 'front-end', 'front end', 'ui engineer', 'ui developer', 'ui lead', 'ui/ux engineer', 'react', 'reactjs', 'react.js'],
  exclude: ['intern', 'internship', 'trainee', 'junior', 'jr', 'fresher', 'graduate', 'php', 'wordpress', '.net', 'ruby', 'android', 'ios', 'devops', 'qa', 'sdet', 'engineering manager', 'manager, engineering', 'product manager', 'program manager', 'project manager', 'account manager', 'director', 'designer', 'react native', 'early career', 'new grad', 'campus'],
  descMatch: true,                  // generic titles ("Software Engineer") pass if the description is React/frontend-heavy
  maxAgeDays: 30,                   // ignore postings older than this (when the source gives a date); 0 = no limit
  strictRegion: true,               // a remote job naming a place not in the allow list is region-locked
  fullstack: false,                 // allow "full stack" titles that don't say frontend
  remoteOnly: true,
  blockRegions: ['us', 'usa', 'united states', 'canada', 'uk', 'united kingdom', 'europe', 'emea', 'eu', 'germany', 'france', 'spain', 'poland', 'netherlands', 'latam', 'latin america', 'brazil', 'mexico', 'australia', 'new zealand', 'israel', 'africa', 'singapore', 'dubai', 'uae'],
  allowRegions: ['india', 'worldwide', 'anywhere', 'apac', 'asia', 'global', 'mumbai', 'bangalore', 'bengaluru', 'pune', 'hyderabad', 'delhi', 'noida', 'gurgaon', 'gurugram', 'chennai'],
  seniority: 'any',                 // any | senior | lead
  web3Boost: false,
  disabledSources: [],
  cron: '*/30 * * * *'
};

const list = (v) => [...new Set((Array.isArray(v) ? v : String(v || '').split(',')).map((x) => String(x).trim().toLowerCase()).filter(Boolean))];

export function normalize(s = {}) {
  const d = { ...DEFAULTS, ...s };
  return {
    enabled: d.enabled !== false,
    include: list(d.include), exclude: list(d.exclude), blockRegions: list(d.blockRegions), allowRegions: list(d.allowRegions),
    fullstack: !!d.fullstack, strictRegion: !!d.strictRegion, maxAgeDays: Math.max(0, Math.min(3650, +d.maxAgeDays || 0)),
    descMatch: !!d.descMatch, remoteOnly: !!d.remoteOnly, web3Boost: !!d.web3Boost,
    seniority: ['any', 'senior', 'lead'].includes(d.seniority) ? d.seniority : 'any',
    disabledSources: Array.isArray(d.disabledSources) ? d.disabledSources.map(String) : [],
    cron: String(d.cron || DEFAULTS.cron).trim()
  };
}

let cache = { m: -1, v: null };
export function getRadarSettings() {
  try {
    const m = fs.existsSync(F) ? fs.statSync(F).mtimeMs : 0;
    if (cache.v && cache.m === m) return cache.v;
    cache = { m, v: normalize(m ? JSON.parse(fs.readFileSync(F, 'utf8')) : {}) };
  } catch {
    cache = { m: -1, v: normalize({}) };
  }
  return cache.v;
}

export function saveRadarSettings(s) {
  const v = normalize(s);
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  fs.writeFileSync(F, JSON.stringify(v, null, 2));
  cache = { m: -1, v: null };
  return v;
}
