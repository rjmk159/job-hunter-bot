import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA_DIR = path.join(ROOT, 'data');
export const CONFIG_DIR = path.join(ROOT, 'config');
const ENV_FILE = path.join(ROOT, '.env');
const SETTINGS_FILE = path.join(CONFIG_DIR, 'settings.json');

// Secrets are saved to .env (never committed). Everything else goes to config/settings.json,
// which is safe to commit so GitHub Actions uses the same settings as the UI.
export const SECRET_KEYS = [
  'TELEGRAM_BOT_TOKEN',
  'TELEGRAM_CHAT_ID',
  'SLACK_WEBHOOK_URL',
  'SMTP_HOST',
  'SMTP_PORT',
  'SMTP_USER',
  'SMTP_PASS',
  'EMAIL_TO',
  // Radar page: job-alert emails over IMAP, optional Adzuna API
  'IMAP_HOST',
  'IMAP_USER',
  'IMAP_PASS',
  'ADZUNA_ID',
  'ADZUNA_KEY'
];

export const DEFAULTS = {
  CRON_SCHEDULES:
    '0 7 * * *;30 8 * * *;0 10 * * *;30 11 * * *;0 13 * * *;30 14 * * *;0 16 * * *;30 17 * * *;0 19 * * *;0 21 * * *',
  TZ: 'Asia/Kolkata',
  ROLE_REGEX: 'front[\\s-]?end|\\bui\\b|\\bweb\\b|react|javascript|typescript|next\\.?js|design system',
  SENIORITY_REGEX:
    'senior|\\bsr\\.?\\b|staff|lead|\\bsde[\\s-]?(3|iii)\\b|engineer[\\s-]?(3|iii)\\b|computer scientist|\\blmts\\b|\\bsmts\\b|architect|tech lead',
  EXCLUDE_REGEX:
    'principal|intern|manager|director|head of|\\bvp\\b|\\bqa\\b|sdet|test engineer|designer|recruit|android|\\bios\\b|sales|marketing|support',
  LOCATION_REGEX:
    '\\bindia\\b|bengaluru|bangalore|hyderabad|\\bpune\\b|mumbai|chennai|gurgaon|gurugram|noida|new delhi|delhi ncr|ahmedabad|kolkata|kochi|jaipur|\\bIND\\b|\\bIN -|remote.?-?.?in\\b',
  INCLUDE_FULLSTACK: 'true',
  REMOTE_ONLY: 'false',
  WORK_MODE: '',
  MAX_AGE_DAYS: '30',
  SCHEDULE_ENABLED: 'true',
  NOTIFY_EVERY_RUN: 'false',
  CONCURRENCY: '6',
  REQUEST_TIMEOUT_MS: '20000',
  UI_PORT: '4000',
  TELEGRAM_BOT_TOKEN: '',
  TELEGRAM_CHAT_ID: '',
  SLACK_WEBHOOK_URL: '',
  SMTP_HOST: '',
  SMTP_PORT: '587',
  SMTP_USER: '',
  SMTP_PASS: '',
  EMAIL_TO: '',
  IMAP_HOST: 'imap.gmail.com',
  IMAP_USER: '',
  IMAP_PASS: '',
  ADZUNA_ID: '',
  ADZUNA_KEY: ''
};

function readEnvFile() {
  const out = {};
  if (!fs.existsSync(ENV_FILE)) return out;
  for (const line of fs.readFileSync(ENV_FILE, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

function readSettingsFile() {
  try {
    return JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
  } catch {
    return {};
  }
}

// Order of precedence: real environment (e.g. GitHub secrets) > UI settings > .env > defaults.
const startupEnv = { ...process.env };
export function getSettings() {
  const fileEnv = readEnvFile();
  const ui = readSettingsFile();
  const out = {};
  for (const k of Object.keys(DEFAULTS)) {
    const pick = [k === 'TZ' ? undefined : startupEnv[k], SECRET_KEYS.includes(k) ? fileEnv[k] : ui[k], fileEnv[k], DEFAULTS[k]];
    out[k] = pick.find((v) => v !== undefined && v !== '') ?? '';
  }
  return out;
}

function safeRegex(src, fallback) {
  try {
    return new RegExp(src, 'i');
  } catch {
    console.warn(`[config] invalid regex "${src}", using default`);
    return new RegExp(fallback, 'i');
  }
}

function build(s) {
  return {
    schedules: s.CRON_SCHEDULES.split(';').map((x) => x.trim()).filter(Boolean),
    timezone: s.TZ,
    role: safeRegex(s.ROLE_REGEX, DEFAULTS.ROLE_REGEX),
    seniority: safeRegex(s.SENIORITY_REGEX, DEFAULTS.SENIORITY_REGEX),
    exclude: safeRegex(s.EXCLUDE_REGEX, DEFAULTS.EXCLUDE_REGEX),
    india: safeRegex(s.LOCATION_REGEX, DEFAULTS.LOCATION_REGEX),
    includeFullstack: s.INCLUDE_FULLSTACK === 'true',
    // any | remote | onsite  (older REMOTE_ONLY=true still works)
    workMode: ['any', 'remote', 'onsite'].includes(s.WORK_MODE) ? s.WORK_MODE : s.REMOTE_ONLY === 'true' ? 'remote' : 'any',
    maxAgeDays: Math.max(0, Number(s.MAX_AGE_DAYS) || 0), // 0 = no limit
    scheduleEnabled: s.SCHEDULE_ENABLED !== 'false',
    notifyEveryRun: s.NOTIFY_EVERY_RUN === 'true',
    concurrency: Number(s.CONCURRENCY) || 6,
    timeoutMs: Number(s.REQUEST_TIMEOUT_MS) || 20000,
    uiPort: Number(s.UI_PORT) || 4000,
    telegram: { token: s.TELEGRAM_BOT_TOKEN, chatId: s.TELEGRAM_CHAT_ID },
    slackWebhook: s.SLACK_WEBHOOK_URL,
    smtp: { host: s.SMTP_HOST, port: Number(s.SMTP_PORT) || 587, user: s.SMTP_USER, pass: s.SMTP_PASS, to: s.EMAIL_TO }
  };
}

export const config = build(getSettings());

export function reloadConfig() {
  Object.assign(config, build(getSettings()));
  return config;
}

// Save changes from the UI. Secrets go to .env, the rest to config/settings.json.
export function saveSettings(changes) {
  const clean = {};
  for (const [k, v] of Object.entries(changes)) if (k in DEFAULTS) clean[k] = String(v ?? '').trim();
  for (const k of ['ROLE_REGEX', 'SENIORITY_REGEX', 'EXCLUDE_REGEX', 'LOCATION_REGEX']) {
    if (clean[k] !== undefined) new RegExp(clean[k], 'i'); // throws a readable error if invalid
  }

  const ui = readSettingsFile();
  for (const [k, v] of Object.entries(clean)) if (!SECRET_KEYS.includes(k)) ui[k] = v;
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(ui, null, 2));

  const secrets = Object.entries(clean).filter(([k]) => SECRET_KEYS.includes(k));
  if (secrets.length) {
    let lines = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, 'utf8').split(/\r?\n/) : [];
    for (const [k, v] of secrets) {
      const i = lines.findIndex((l) => l.match(new RegExp(`^\\s*${k}\\s*=`)));
      if (i >= 0) lines[i] = `${k}=${v}`;
      else lines.push(`${k}=${v}`);
    }
    fs.writeFileSync(ENV_FILE, lines.join('\n'));
  }
  return reloadConfig();
}
