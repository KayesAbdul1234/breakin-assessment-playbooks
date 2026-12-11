# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## BreakIn project map

Free help for students applying to higher and degree apprenticeships. This root file holds the map, how the pieces connect, the common commands and the publishing steps. Each work area has its own `CLAUDE.md` with its rules: **read the one for the area you're working in before you start**, and stay inside that folder unless the task needs another.

| Folder | What lives there | Rules |
|---|---|---|
| `site/` | The website: home, online test practice (`site/tests/`, the one Tests tab), the Arctic Shores practice games / mock / report planner (`site/practice/`, reached from Tests), BreakIn Roles page (`site/roles/`; `site/weekly/` is only a redirect to it), shared CSS/JS (`site/assets/`; `site/employers/` is only a redirect while the employer profiles are off the site) | `site/CLAUDE.md` (design rules, local server, screenshots) |
| `assessments/` | Online test practice (numerical, situational judgement; verbal, abstract, logical next): the accuracy standard, format specs with sources, the SJT scenario bank and its checker | `assessments/CLAUDE.md` |
| `employers/` | The employer database (`employers.json`): each employer's stages, test, values, tips and Weekly listing, plus the checker that publishes it. **Profiles are off the site since 8 Dec 2026** (`profiles_live: false`); the page waits in `employers/page/` | `employers/CLAUDE.md` |
| `accounts/` | BreakIn accounts (built and QA'd 11 Dec 2026, live once Kayes OKs): Supabase schema with row-level security (`schema.sql`) and the security test (`check_security.py`). Students sign in with an email code; results, reports and where they stopped save to their account. Site side: `site/assets/account.js`, `site/account/` (Your progress), `site/privacy/` | `accounts/CLAUDE.md` |
| `newsletter/` | BreakIn Roles (called BreakIn Weekly until Dec 2026): the daily gov.uk pipeline and the Apps Script that runs sign-ups (daily or Sundays), experience reports, the daily email and the Sunday round-up | `newsletter/CLAUDE.md` |
| `private/` | Business plan, roadmap, weekly learning notes, mentee profiles, old drafts, raw video. Git-ignored, never published | `private/CLAUDE.md` |
| `.claude/skills/` | Project skills Claude Code loads by name: `mentee-test` (the message asking mentees to test a new feature), `mentee-profile` (a mentee's private coaching profile in `private/mentees/`) | each skill's `SKILL.md` |
| `Brand_assets/` | Logo/emblem and brand images. `build.py` takes the favicon from here | (use from `site/`) |
| `docs/` | **Generated** copy of `site/` that GitHub Pages and Vercel serve. Never edit by hand; hidden in the editor sidebar | n/a |
| `.github/workflows/` | Daily BreakIn Roles automation (06:00 UTC) | `newsletter/CLAUDE.md` |
| `temporary screenshots/` | Output of `screenshot.py`. Disposable, git-ignored, hidden in the sidebar | n/a |

Root files: `build.py` (builds `docs/` from `site/`), `serve.py` + `screenshot.py` (local preview tools), `vercel.json`, `README.md`.

## Task list
**Read `private/TASKS.md` first in every session.** It's Kayes's and Claude's to-do list. Update it at the end of every task, and end any reply that changes it with Kayes's open items ("Your to-do").

## How the pieces connect
A static site with no framework, no npm and no Node: every script is Python standard library, and pages are hand-written HTML/CSS/JS sharing `site/assets/breakin.css` and `site.js`.
- **Hand-edited sources → checkers → `site/data/`.** `employers/employers.json` → `employers/check_employers.py` → `site/data/employers.json` (drops `notes`). `assessments/sjt.json` → `assessments/check_tests.py` → `site/data/tests/sjt.json` (only `checked: true` scenarios; the rest go to `sjt-preview.json`, loaded on localhost only and never published). The gov.uk API → `newsletter/build_weekly.py` → `site/data/weekly/<date>.json`, `latest.json`, `index.json` and `live.json`, linking roles to database employers by `aliases`. Never hand-edit `site/data/`.
- **`build.py`** runs both checkers first (a failing record or scenario stops the build), then mirrors `site/` into `docs/`. Pages are written in Artifact format (no `<!doctype>`/`<head>`): everything up to the first `</style>` becomes `<head>`, and the skeleton, favicon (from `Brand_assets/`) and Vercel analytics are added. Pages that already start with `<!doctype>` are copied as they are.
- **Numerical questions aren't stored:** `site/tests/numerical.js` generates them and computes the answers; its `selfTest()` is the test suite.
- **Outside the repo:** `newsletter/weekly-signup.gs` runs in Google Apps Script (Kayes pastes and redeploys it), behind `formsEndpoint` in `site/assets/site.js`. Every morning the GitHub Action runs `build_weekly.py` then `build.py` and pushes to `main`.

## Services outside the repo
Kayes owns every account below and does dashboard steps himself; Claude guides, or looks through Claude in Chrome (see Workflows). **No secret key, password or API key ever goes in the repo, a chat or a page**: only the public ones listed here.

| Service | What it does for BreakIn | Where it's set | How to check it's working |
|---|---|---|---|
| **Vercel** | Serves `docs/` at https://breakin.uk on every push to `main` | Vercel project domains (308s from www and the vercel.app names) | Open breakin.uk after a push |
| **Cloudflare** | Bought breakin.uk (10 Dec 2026) and holds all its DNS: two grey-cloud CNAMEs (`@`, `www`) to Vercel, Resend's records, Email Routing's records | dash.cloudflare.com → breakin.uk → DNS | `dig +short CNAME www.breakin.uk` |
| **Cloudflare Email Routing** | Forwards mail sent to **hello@breakin.uk** to Kayes's Gmail, so students can reply to a sign-in email or ask about their data (the privacy page gives the address). Set up 11 Dec 2026; free. Receiving only: it doesn't send | Email Service → Email Routing → breakin.uk: routing rule `hello` → Send to an email → Kayes's Gmail (a verified destination address). Catch-all left off (it only brings spam) | `dig +short MX breakin.uk` shows `route1/2/3.mx.cloudflare.net`; the rule shows Active; an email from another account to hello@ arrives in Gmail |
| **Resend** | Sends the sign-in code emails from hello@breakin.uk, as Supabase's custom SMTP (Supabase's own sender allows only a few an hour). Set up 11 Dec 2026 | resend.com: domain breakin.uk verified with Cloudflare's auto-configure (its records sit on `send.breakin.uk`, so they never clash with Email Routing's records on `breakin.uk`). Supabase → Authentication → Emails → SMTP: `smtp.resend.com`, port 465, user `resend`, password = a Resend API key (kept only in Supabase) | A code email arrives in the inbox, not spam; Resend → Emails shows it Delivered |
| **Supabase** | BreakIn accounts: sign-in (6-digit email code) and the database, project `breakin` in London | `accounts/CLAUDE.md` | `python3 accounts/check_security.py` prints `ok` |
| **Google Apps Script** | BreakIn Roles sign-ups and emails, sent from Kayes's Gmail | `newsletter/CLAUDE.md` (Manage deployments → Edit → New version, never "New deployment") | A test sign-up gets the welcome email |
| **GitHub Actions** | The daily Roles build (06:00 UTC) | `.github/workflows/weekly.yml`, secret `FAA_API_KEY` | A "BreakIn Roles" run each morning in the Actions tab, and today's date in https://breakin.uk/data/live.json |

## Commands
Run from the project root. There's no linter or test runner: the checkers, `selfTest()` and the click-through test are the tests.
```sh
python3 serve.py                                         # http://localhost:3000/site/ (check first: curl the URL; don't start a second one)
python3 screenshot.py http://localhost:3000/site/tests/ --mobile   # also --dark, --top N, --from Y, --eval JS (see site/CLAUDE.md)
python3 employers/check_employers.py                     # check + publish the employer database
python3 assessments/check_tests.py                       # check + publish the SJT bank (--review rewrites private/sjt-review.md)
python3 screenshot.py http://localhost:3000/site/tests/ selftest --eval "BTNum.selfTest(5000)"   # numerical: must print ok
python3 assessments/clickthrough.py                      # plays every test mode and checks the reports (before publishing tests changes)
python3 newsletter/build_weekly.py --relink              # re-apply employers.json to this week's edition, no API call
FAA_API_KEY=... python3 newsletter/build_weekly.py       # fetch a fresh edition (--raw FILE to test from saved data)
python3 build.py                                         # checkers + site/ -> docs/
```

## Workflows
- **QA before publishing anything big** (do it, then tell Kayes what was found):
  1. Every page at desktop, `--mobile` and `--mobile --dark`, with no JS errors or sideways scrolling. Pass `--mobile --dark` as two separate words.
  2. Every link: static `href`s, plus the `https://` links inside page scripts.
  3. The checkers, the `clickthrough.py` run, `BTNum.selfTest(5000)`, `check_security.py` and `build.py`, then the built `docs/` copy.
  4. A signed-in run through the journey. Use the test accounts in `private/accounts-test.json`, and delete their data afterwards.
  5. Check that the daily Roles run happened (see GitHub Actions above).

  The built copy's 404 for `data/tests/sjt-preview.json` on localhost is expected: it's never published.
- **Claude in Chrome** (set up 11 Dec 2026): Kayes's own Chrome, with the Claude extension, connected through `/chrome`.
  - Use it to look at a dashboard (Cloudflare, Supabase, Resend, Vercel, GitHub) instead of asking Kayes for screenshots.
  - Open a new tab and only the sites Kayes names. Read with screenshots and page text.
  - Say in one line what you're opening and why, so Kayes can follow along.
  - Ask before anything that changes a setting, record or account, and never touch passwords, verification links or secret keys: those stay with Kayes. If he stops a browser step, stop and give him the steps to do himself.
  - Close the tab when finished.
- **Subagents:** only when Kayes asks, because each one starts cold and costs more. Good fits:
  - a wide sweep: QA of many pages at once, checking every employer fact against its source, research for a new test format;
  - a long job run in the background while the main work carries on.

  Give the subagent the relevant `CLAUDE.md` rules, because it doesn't see this conversation. Check what it reports before acting on it.
- **New outside service:** add a row to the table above (what it does, where it's set, how to check), and a line on the privacy page if it touches student data.

## Keeping it tidy
- New work goes into the folder it belongs to. Nothing new loose in the root.
- A new work area gets its own folder **with its own `CLAUDE.md`**, a row in the table above, and a row in `README.md` if it's public.
- Private or unpublished material goes in `private/`.
- `docs/` and `temporary screenshots/` are hidden in VS Code (`.vscode/settings.json`). They still exist, so use the terminal to look inside them.

## Publishing (GitHub Pages + Vercel)
- **Show Kayes the change on localhost first; push only after he says OK.** Work happens on a branch (e.g. `tests-review`) and is merged to `main` to go live.
- Repo: https://github.com/KayesAbdul1234/breakin-assessment-playbooks (branch `main`). **Live site: https://breakin.uk** (the address to give people). GitHub Pages also serves a copy at https://kayesabdul1234.github.io/breakin-assessment-playbooks/
- Pages serves the `docs/` folder, which must stay at the repo root (Pages can only publish from `/` or `/docs`). Edit `site/`, then run `python3 build.py`, which mirrors `site/` into `docs/` and wraps each page. `CLAUDE.md` files are never copied into `docs/`.
- Vercel deploys every push to `main` to https://breakin.uk (bought 10 Dec 2026 at Cloudflare, which holds the DNS: two CNAMEs, `@` and `www`, grey-cloud "DNS only", pointing at Vercel). www.breakin.uk, breakin-practice.vercel.app and breakin-assessment-playbooks.vercel.app all 308-redirect to it (set on the Vercel project's domains). `vercel.json` serves the prebuilt `docs/` with no build step, so always commit the rebuilt `docs/`.
- Publish: `python3 build.py && git add -A && git commit -m "..." && git push`. **`main` gets a bot commit every morning** (the daily Roles data), so to go live: `git checkout main && git pull origin main && git merge tests-review && git push origin main` (a normal merge, not `--ff-only`), then `git checkout tests-review && git merge main`. If the merge conflicts in `site/data/` or `docs/data/`, take `main`'s version (the bot's) and re-run `python3 build.py`. This folder's git uses a repo-scoped deploy key (`~/.ssh/breakin_deploy_ed25519`, set via `core.sshCommand`). Pages rebuilds in about a minute.
