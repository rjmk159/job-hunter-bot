# Job Hunter Bot

Checks the job boards of 310 companies 10 times a day for **Senior / Staff / Lead frontend roles in India (or remote India)**. It skips Principal, Manager, Director and intern roles. When a new matching job appears, it sends you an alert on Telegram, Slack or email. It also notices when a role closes.

## What it reads

| Source | Companies | How |
|---|---|---|
| Greenhouse, Lever, Ashby, SmartRecruiters, Workday | ~158 | Board ids already known, read through each board's public JSON API |
| Auto-discovered, for companies you add without a board (tries Greenhouse, Lever, Ashby, Workable, Rippling, Keka, Trakstar, Recruitee) | ~106 | On its first run the bot looks for the company's board on Greenhouse, Lever, Ashby and Workable. A board is only accepted if it lists India jobs. The result is cached for 7 days if no board was found, 30 days if one was |
| Manual | 46 | Custom career sites such as Google, Amazon, Microsoft, Flipkart and Swiggy. These have no public API, so the link is printed by `npm run report` for you to check yourself |

**LinkedIn and Naukri are not scraped.** Their terms forbid it and they block bots. Use their own saved-search alerts alongside this bot.

## Settings page (Material UI)

```bash
npm install      # also downloads React + Material UI for the page
npm start        # builds the page the first time, then runs the bot
```
Open **http://localhost:4000**. The page has these tabs:

- **Jobs**: colour-coded stats, search, a Remote / Office filter, fit and status filters. You can hide roles you don't want and download a CSV.
- **Job titles & filters**: chip editors for role words (blue), seniority words (purple), exclude words (red) and locations (pink). There's a **Full-stack roles** switch, a **Remote / Office / Both** choice, and a tester that shows whether a title would match and why not.
- **Companies**: a colour chip for each job-board system, with counts and search. You can switch a company on or off, edit or remove it, or **Add company**, one at a time or many at once (one per line).
- **Schedule**: run-time chips, weekdays only, timezone. Changes apply without a restart.
- **Alerts**: Telegram, Slack and email settings, with a test button.
- **Run history**: the last 30 runs, with errors.
- **Run now** (top right): starts a sweep, with a live progress bar.

The page is only reachable from your own computer. Secrets are saved to `.env`. Everything else goes to `config/settings.json` and `config/companies.json`. If you use GitHub Actions, push the `config` folder after making changes.

If the page build fails, the bot still runs and serves a simpler page at the same address, and you can always reach it at `/basic`. To work on the page itself, run `npm run dev:ui` (hot reload at http://localhost:5173, while `npm run ui` runs alongside it).

## Setup (5 minutes)

```bash
npm install
cp .env.example .env        # then fill in alert settings
npm run discover            # optional: find boards for the "auto" companies now
npm run once                # one full sweep
npm run report              # open roles + manual-check links
```

### Alerts
- **Telegram** (recommended): message @BotFather → `/newbot` → copy the token into `TELEGRAM_BOT_TOKEN`. Send your bot any message, then open `https://api.telegram.org/bot<TOKEN>/getUpdates` and copy `chat.id` into `TELEGRAM_CHAT_ID`.
- **Slack**: an incoming-webhook URL goes in `SLACK_WEBHOOK_URL`.
- **Email**: fill in the `SMTP_*` and `EMAIL_TO` settings. For Gmail, use an app password.

### Filters (`.env`)
`ROLE_REGEX`, `SENIORITY_REGEX` and `EXCLUDE_REGEX` decide what counts as a match. Set `INCLUDE_FULLSTACK=false` for pure frontend roles only, and `REMOTE_ONLY=true` for remote roles only.

## Running it 10 times a day

**Option A: your machine with pm2** (it has to stay on)
```bash
npm i -g pm2
pm2 start ecosystem.config.cjs
pm2 save && pm2 startup     # restart on reboot
pm2 logs job-hunter
```
The schedule is `CRON_SCHEDULES` in `.env`: 7:00, 8:30, 10:00, 11:30, 13:00, 14:30, 16:00, 17:30, 19:00 and 21:00 IST. The bot also runs once as soon as it starts.

**Option B: GitHub Actions** (free, no machine needed)
1. Push this folder to a **private** GitHub repo.
2. Under Settings → Secrets → Actions, add `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`.
3. The workflow `.github/workflows/job-hunt.yml` runs at the same 10 IST times. It commits `data/` back to the repo so each run knows which jobs it has already seen. Use "Run workflow" to trigger it manually. GitHub can delay scheduled runs by a few minutes at busy times.

## Output (`data/`)
- `open-jobs.csv` / `open-jobs.json`: every matching role open right now, best fit first (★★★ = Staff/Lead frontend).
- `new-YYYY-MM-DD.json`: roles first seen that day.
- `state.json`: memory between runs (seen jobs, discovered boards, run history).

## Adding or fixing a company
Edit `src/companies.js`. Each line is `Name | system | id`, for example:
```
Swiggy | manual | https://careers.swiggy.com/
Notion | ashby | notion
Adobe | workday | adobe.wd5.myworkdayjobs.com|adobe|external_experienced
```
For a Workday id, open the company's job page. The URL `https://HOST/en-US/SITE/...` gives `HOST|TENANT|SITE`. The tenant is usually the company's name.

## Known limits
- 108 companies (Google, Amazon, Microsoft, Zepto, Swiggy, Lenskart and others) post jobs only on their own career sites, which have no public feed. They are marked "manual" with their career-page link, and `npm run report` and the Companies tab list them for you to check yourself.
- If a company moves to a different job board, it shows up as "boards not found" in the run summary. Fix its line in `companies.js`.
- Visa and ServiceNow use SmartRecruiters ids that could not be confirmed, so they may return nothing. Check them manually if so.
- Walmart and Akamai's Workday sites returned errors during testing, so they are listed as manual.
