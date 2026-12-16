# Job Hunter Bot: project context

Read this first. It explains what the bot does, how it is built and the rules to follow when changing it. It is written for the owner and for AI coding assistants. To have Copilot load it too, copy it to `.github/copilot-instructions.md`.

## 1. Purpose

A personal job-search bot for **Raja Junaid**, a Senior Frontend Engineer in Mumbai with 9+ years of experience (React, TypeScript, Node.js, design systems, MCP tooling).

- **Target roles:** Senior, Staff and Lead frontend roles, or frontend-heavy full-stack roles, at product companies in **India or remote-India**, around ₹55–65 LPA.
- **Not wanted:** Principal, Engineering Manager, Director, intern, QA/SDET, design, sales or support roles.
- **What it does:** checks the job boards of **368 companies** on a schedule (10 times a day, IST) and sends **new** and **closed** matching roles to Telegram, Slack or email. A local settings page (React + Material UI) is used to configure it.

**Non-negotiable rule: no invented data.** Every job comes from a company's live job-board feed. Never add a board id, job or URL that hasn't been checked. If a board can't be read, mark the company `manual` with its real career-page URL rather than guessing.

## 2. Run it

```bash
npm install          # also installs React/MUI/Vite (devDependencies) for the page
npm start            # builds the page if needed, then scheduler + page + one immediate run
npm run ui           # page and scheduler, without the immediate run
npm run once         # one full sweep, then exit (used by GitHub Actions)
npm run discover     # only look up boards for "auto" companies
npm run report       # print open roles and the manual-check list
npm run test-telegram
npm run dev:ui       # Vite hot reload on :5173, proxying /api to :4000 (run `npm run ui` alongside)
```

- **Settings page:** `http://localhost:4000`, or the next free port if 4000 is taken; the terminal prints the URL. It listens on 127.0.0.1 only.
- **Requirements:** Node ≥ 18.17 (it uses the built-in `fetch`). The only runtime dependency is `node-cron`. `nodemailer` is optional and only needed for email.

## 3. Layout

```
src/
  index.js        scheduler (node-cron) + starts the page; reschedules when settings change
  run.js          one sweep: fetch every company → filter → diff against state → save → alert
  adapters.js     one reader per job-board system → normalized jobs
  http.js         shared fetch wrapper (user agent, retries/backoff) used by the adapters
  companies.js    the 368-company list (RAW text block) + load/save/reset of the user's list
  discover.js     finds boards for companies set to "auto"
  filter.js       isIndia / isRemote / matches / fit (1–3 stars)
  config.js       settings: defaults < .env < config/settings.json < real environment variables
  store.js        data/state.json (seen jobs, discovery cache, last 200 runs) + CSV/JSON output
  notify.js       Telegram (3800-character chunks), Slack webhook, email (nodemailer)
  server.js       node:http API + static page from ui/dist (falls back to ui/basic.html)
  report.js       command-line report
  test-telegram.js
scripts/ensure-ui.js   builds ui-src → ui/dist when the build is missing or out of date (skips if Vite isn't installed)
ui-src/           React 18 + MUI v6 page (Vite). App.jsx has tabs; pages/*.jsx has one file per tab
ui/basic.html     plain fallback page with no build step (also served at /basic)
.github/workflows/job-hunt.yml   10 runs a day on GitHub Actions; commits data/ back to the repo
ecosystem.config.cjs             pm2 config
```

## 4. Data flow of one run (`run.js`)

1. `getCompanies()` returns the enabled companies, then they are processed in a pool of size `CONCURRENCY` (default 6).
2. Each company is handled by its system:
   - `manual`: listed in the report, not fetched.
   - `auto`: `discover()` finds the board first.
   - anything else: `adapters[system]({ id })`. An adapter returns `null` when the board doesn't exist (this counts as "board not found").
3. Every job returned is added to `presentIds`. Jobs passing `matches()` are added to `seenThisRun`. A job id not yet in state is **new** and gets `firstSeen` and a `fit` score.
4. **Closing logic:** an open job that is still on its board but no longer matches the filters is deleted (because the filters changed). An open job missing from a company that was read successfully is marked **closed**. If a board fails to load, its jobs are left as they were.
5. Save state, write `data/open-jobs.csv`, `data/open-jobs.json` and `data/new-YYYY-MM-DD.json`, then send alerts. Alerts only go out when something is new or closed, except on the very first run or when `NOTIFY_EVERY_RUN=true`.
6. A second run that starts while one is still going is skipped. Live progress (`done/total/current`) is shown by `GET /api/status`.

## 5. Job shape (all adapters)

```js
{ id: 'gh:figma:123', title, location, remote: boolean, postedAt: 'ISO or text', url, source: 'Greenhouse' }
```

`run.js` adds `company`, `fit`, `firstSeen`, `lastSeen`, `status` ('open' | 'closed') and `closedAt`. The page can also set `hidden` and `applied` / `appliedAt`. Ids are prefixed with the system so they are unique across boards.

## 6. Supported job-board systems (`adapters.js`)

| system | `id` format | endpoint |
|---|---|---|
| greenhouse | board token | `boards-api.greenhouse.io/v1/boards/{id}/jobs` |
| greenhouse-eu | board token | same API as greenhouse (EU boards are served there; `boards-api.eu.greenhouse.io` has no DNS record) |
| lever | company | `api.lever.co/v0/postings/{id}?mode=json` |
| ashby | company | `api.ashbyhq.com/posting-api/job-board/{id}` |
| workable | account | `apply.workable.com/api/v1/widget/accounts/{id}` (rate-limits heavily) |
| smartrecruiters | company id (case-sensitive) | `api.smartrecruiters.com/v1/companies/{id}/postings?country=in` |
| workday | `host\|tenant\|site` | `POST https://{host}/wday/cxs/{tenant}/{site}/jobs`, searched for "frontend/front end/UI/React/web + India" |
| rippling | board | `api.rippling.com/platform/api/ats/v1/board/{id}/jobs` |
| keka | sub-domain | GET `{id}.keka.com/careers/`, find the GUID in the HTML, then `/careers/api/embedjobs/default/active/{guid}` |
| trakstar | sub-domain | `{id}.hire.trakstar.com/`: server-rendered HTML, parsed with a regex |
| recruitee | sub-domain | `{id}.recruitee.com/api/offers/` |
| gem | board | `api.gem.com/job_board/v0/{id}/job_posts/` |
| freshteam | sub-domain | `{id}.freshteam.com/hire/widgets/jobs.json` (city via `branches[]`; "Sample Job" rows dropped) |
| kula | account | `careers.kula.ai/api/internal/ats_job_posts?accountName={id}&page=N&items=99` |
| apple | location code (`india-INDC`) | GET `jobs.apple.com/en-in/search?location={id}&search=…`: Apple's public search page, results read from the JSON embedded in the HTML; 6 keyword searches, 1 s apart |
| auto | (none) | the bot looks for the board itself (see §8) |
| manual | careers page URL | not fetched; shown in reports for checking by hand |

**Workday rate limit:** Workday limits by IP across all tenants. Workday requests go out one at a time, 2.5 s apart; after a 429, the remaining Workday boards are skipped and keep their existing jobs. The pause is saved in `data/workday-limit.json` (so restarts don't retry early) and grows while the block continues: 3 h, then 12 h, then 24 h; a successful read resets it. `http.js` never retries a 429 quickly: it honours `Retry-After` (max 60 s) once, otherwise gives up.

**Workday quirk:** a job's `locationsText` can be "2 Locations", which hides the cities. The adapter appends the first segment of the job's path (for example `/job/India---Bangalore/...`), so the India check still works.

**Known Workday tenants:**
- adobe.wd5 | adobe | external_experienced
- salesforce.wd12 | salesforce | External_Career_Site
- nvidia.wd5 | nvidia | NVIDIAExternalCareerSite
- intel.wd1 | intel | External
- paypal.wd1 | paypal | jobs
- mastercard.wd1 | mastercard | CorporateCareers
- crowdstrike.wd5 | crowdstrike | crowdstrikecareers
- autodesk.wd1 | autodesk | Ext
- sprinklr.wd1 | sprinklr | careers
- zendesk.wd1 | zendesk | zendesk
- uniphore.wd503 | uniphore | Uniphore
- blackline.wd108 | blackline | BlackLineCareers
- altera.wd1 | altera | altera

**To add a new system:**
1. Write the adapter so it returns `null` when the board doesn't exist and normalized jobs otherwise.
2. Add the system name to `SYSTEMS` in `companies.js`.
3. Add a colour in `ui-src/theme.js` (`systemColors`) and a help line in `CompaniesPage.jsx` (`HELP`).
4. Optionally add it to `AUTO_SYSTEMS`.

## 7. Company list (`companies.js`)

- **Format:** one line per company in the `RAW` block: `Name | system | id`.
  - The line is split only on `" | "` (with spaces), because Workday ids contain a bare `|`.
  - `manual` ids are URLs.
  - Lines starting with `#` are comments.
- **Current split (368):**
  - manual 150, greenhouse 112, ashby 33, lever 27, workday 13
  - smartrecruiters 8, trakstar 6, workable 5, kula 4
  - greenhouse-eu 3, keka 2, rippling 2, freshteam 1, gem 1, apple 1
- **Excluded on purpose:** Atlassian (owner's choice) and BrowserStack (owner's current employer).
- **Your saved list:** the page saves edits to `config/companies.json`, which replaces the defaults. `getCompanies()` still upgrades a saved company to the default board when the saved entry is `auto`, or is listed in `OUTDATED` (a known-wrong board), and the defaults now have a verified board.
- **How boards were verified (Dec 2026):** the board API was called live from a browser, and the company was accepted only if it listed India jobs. Search results go stale: PhonePe, Innovaccer, Icertis and Uniphore had moved off Greenhouse or Lever. Always confirm a board live; a search result alone isn't enough.
- **Accepted from search but not checked live:**
  - The 4 Workable boards (Darwinbox `dbox`, Cars24, Spinny, Innovaccer), because Workable returned HTTP 429 during the check.
  - The Trakstar boards (CarDekho, BookMyShow, VerSe, Capillary) and Jupiter's Keka board, because the browser blocked cross-site checks.
  - If any of these is wrong, it shows under "board not found" in Run history.

## 8. Discovery of "auto" boards (`discover.js`)

- Tries `AUTO_SYSTEMS` (greenhouse, lever, ashby, workable, rippling, keka, trakstar, recruitee) with slugs made from the company name: the full name joined, hyphenated, the first word, and suffixes such as `hq`, `inc`, `india`, `tech`, `technologies`.
- Keka, Trakstar and Recruitee answer for any sub-domain, so only the exact full-name slugs (the first two) are tried for those.
- A board is accepted only if **at least one job is in India**. This stops look-alikes (for example a US "Porter" or "Fi").
- **Cache** (`state.discovery`):
  - a board that was found is kept for 30 days;
  - "none found" is kept for 7 days, and is retried straight away when `AUTO_SYSTEMS` changes (`v` = the joined list of systems).

## 9. Filters (`filter.js`, set on the page)

`matches(job)` requires all of the following:
- the location matches `LOCATION_REGEX` (Indian cities, `\bindia\b`, `remote … in`);
- the title does **not** match `EXCLUDE_REGEX`;
- the title matches `SENIORITY_REGEX`;
- the title matches `ROLE_REGEX`, or `INCLUDE_FULLSTACK=true` and the title says full-stack;
- `WORK_MODE` is `any`, or `remote` (the role must be remote), or `onsite` (the role must not be remote). `isRemote` = the flag from the board, or "remote", "work from home" or "wfh" in the location or title. The older `REMOTE_ONLY=true` still means `remote`.
- the posting is not older than `MAX_AGE_DAYS` (default 30, 0 = no limit). Only applied when the board gives a date (`postedTime()`); jobs without one are kept.

`fit()` scores 1–3: one point each for a strong frontend word (frontend, UI, react, web platform, design system) and for Staff, Lead or Architect. Pure full-stack titles are capped at 2.

**On the page:** filter words are edited as chips. `ui-src/api.js` handles the conversion:
- `splitRegex` splits only on top-level `|`;
- `wordToRegex` escapes typed words, turns spaces into `[\s-]?`, and wraps short words in `\b`;
- `regexToLabel` makes a readable chip label;
- an empty exclude list is stored as `$^`, a pattern that never matches.

## 10. Settings and secrets (`config.js`)

- **Precedence, highest first:**
  1. real environment variables (GitHub secrets; `TZ` is ignored here);
  2. `config/settings.json` (written by the page);
  3. `.env`;
  4. `DEFAULTS`.
- **Secrets** (`TELEGRAM_*`, `SLACK_WEBHOOK_URL`, `SMTP_*`, `EMAIL_TO`) are written only to `.env`, never to `settings.json`. The API returns them masked as `••••1234`; sending the masked value back means "unchanged".
- **Committed vs not:** `config/` is safe to commit, so GitHub Actions uses the same filters. `.env`, `node_modules` and `ui/dist` are git-ignored.
- `reloadConfig()` updates the shared `config` object in place. After a save, `index.js` reschedules the cron jobs without a restart.
- `SCHEDULE_ENABLED=false` (switch on the Schedule tab) turns off the local company-board cron runs; only Run now starts them. Radar has its own schedule and switch (`cron`, `enabled` in `config/radar.json`, set in the "Radar checks" card on the Schedule tab or in Radar settings), independent of this one. It does not affect `npm run once` or the GitHub Actions schedule.
- **Start-up run:** `index.js` runs once at start-up only when scheduled runs are on and the last run was over an hour ago (pm2 restarts would otherwise trigger extra runs and alerts). `npm run once` and Run now always run.
- Only one copy of the bot runs at a time: `index.js` keeps its process id in `data/bot.pid` and a second copy exits with a message. If the page's port is busy it tries the next 10 ports, and exits rather than run schedules without a page.

## 11. Local API (`server.js`)

| Method | Path | Notes |
|---|---|---|
| GET/POST | `/api/settings` | POST validates regexes and returns an error if one is invalid |
| GET/POST | `/api/companies` | POST validates the system, a required id, the Workday id format, and duplicate names |
| POST | `/api/companies/reset` | deletes `config/companies.json` |
| GET | `/api/jobs` | `{ jobs, runs (last 30) }`; each job also gets `postedTime` (ISO) and `postedApprox` from `postedTime()` in `filter.js` |
| POST | `/api/jobs/hide` | `{ id, hidden }` |
| POST | `/api/jobs/applied` | `{ id, applied }`: sets `applied` and `appliedAt`. Applied jobs are kept even when filters stop matching them (Radar: `/api/radar/applied`, kept through rescans) |
| POST | `/api/jobs/reset` | forgets every seen job |
| GET | `/api/status` | `{ running, done, total, current, schedules, timezone }` |
| POST | `/api/run` | returns 409 if a run is already going |
| POST | `/api/test-telegram` | sends a test message |
| POST | `/api/test-filter` | `{ title, location, remote }` → `{ match, fit, why[] }` |

Non-GET requests with a foreign `Origin` header get 403. Static files are served with a path-traversal check, and unknown paths fall back to `index.html`.

## 11b. Radar page (`src/radar/`, merged from the old job-radar project, Dec 2026)

A separate search on its own **Radar** tab. It has its own sources, filters, saved jobs and schedule, and does not touch the main bot's filters, company list or `data/state.json`.
- **Files:** `settings.js` (filters in `config/radar.json`), `filter.js` (`classify` → `{ ok, reason }`, `score`), `sources.js`, `run.js` (`runRadar('check' | 'rescan')`, `scheduleRadar()`), `cli.js`. State is `data/radar-state.json` (`seen` ids for 45 days, up to 3000 `jobs`, last 30 `runs` with per-source counts).
- **Sources:** public feeds (Remotive, RemoteOK, Himalayas, OnlyFrontendJobs, Arbeitnow, Jobicy, WorkingNomads, WeWorkRemotely, CryptoJobs, RemoteOK-Web3, HN), Adzuna (needs `ADZUNA_ID`/`ADZUNA_KEY`), company boards from `config/radar-companies.json` (a separate list from `companies.js`), and **Email alerts**: job-alert emails read over IMAP (`IMAP_HOST`/`IMAP_USER`/`IMAP_PASS`; needs `npm install imapflow mailparser`).
- **Left out on purpose (§12):** job-radar's LinkedIn guest search and its Playwright readers for Naukri, Foundit, Indeed, Wellfound, Weekday, Instahyre and Cutshort. Use those sites' alert emails instead.
- **Rules:** a title must contain an `include` word (or, with `descMatch`, be a generic engineer title whose description mentions React/frontend 4+ times); no `exclude` word; not older than `maxAgeDays`; optional seniority; with `remoteOnly`, the job must look remote and not be limited to a `blockRegions` place unless it also names an `allowRegions` one (`strictRegion` rejects any other named place).
- **check** alerts Telegram about unseen matches (first run: top 15 only). **rescan** refetches everything, re-applies the filters to the saved list and sends no alerts.
- **API:** `GET/POST /api/radar/settings`, `GET /api/radar/jobs`, `POST /api/radar/hide`, `GET /api/radar/status`, `POST /api/radar/run` (`{ mode }`), `POST /api/radar/test`.
- **Import:** `importers.js` turns an Instahyre opportunities JSON (copied by the owner from their own logged-in session) into radar jobs (`ih:<id>`, source `Instahyre`, no alerts, re-import updates). Page: Radar → Import. CLI: `npm run radar:import -- file.json`. Raw exports go in `data/imports/` (git-ignored). The bot itself never logs in to Instahyre.
- **Commands:** `npm run radar` (one check), `npm run radar:rescan`, `npm run radar:import -- <file>`.

## 12. Rules and boundaries

- **Never scrape LinkedIn or Naukri.** Their terms forbid it, they block bots, and an earlier attempt was refused. Use their own job alerts instead.
- **Use only public, unauthenticated job-board feeds.** No logins, no CAPTCHA bypassing, no workarounds for rate limits beyond the existing retry and backoff.
- **No invented companies, ids or jobs** (§1). Use `manual` plus the real careers URL when unsure.
- **Keep the bot runnable without a UI build.** The plain page and the command-line commands must keep working.
- **Settings page changes:** MUI v6 with path icon imports (`@mui/icons-material/Foo`); layout with Box grid or Stack (not the `Grid` component); keep the colourful gradient theme in `theme.js`.

## 13. Testing tips

- **Adapters:** replace `globalThis.fetch` with fake responses, then call `adapters[system]({ id })` and pass the results through `matches()`.
- **A full run with no network:** fake `fetch` (return 404 for unknown URLs) and call `runOnce()` twice to see both "new" and "closed" behaviour.
- **Syntax check:** `for f in src/*.js; do node --check $f; done`.
- **Page:** `npm run build:ui`. A failed build doesn't stop the bot; it serves `ui/basic.html` instead.

## 14. Open ideas

- A reader for Oracle HCM (Icertis) and for Darwinbox career portals, if a public feed turns up.
- Per-company keyword overrides, a weekly summary message, and filtering roles by posting date.
