# CLAUDE.md: BreakIn Roles (`newsletter/`)

New higher and degree apprenticeships from the gov.uk Find an apprenticeship API, checked every morning, shown on `/roles/`, and emailed to subscribers. **Called BreakIn Weekly until 11 Dec 2026** (Kayes: new roles come out daily). Students choose at sign-up: **"Each day there are new roles"** (`daily`) or **"Sundays only"** (`weekly`). Internal names keep the old word (this folder, `build_weekly.py`, `weekly-signup.gs`, `data/weekly/`, the Sheet "BreakIn Weekly subscribers") so nothing already running breaks; everything students see says BreakIn Roles. `/weekly/` redirects to `/roles/` (`vercel.json` plus `site/weekly/index.html`).

## How a day works
1. **06:00 UTC every day**: the GitHub Action (`.github/workflows/weekly.yml`) runs `build_weekly.py`, rebuilds `docs/` and pushes to `main`. `data/weekly/latest.json` now has **New today** (roles whose gov.uk reference wasn't open at the previous run; see `refs.json`), new in the last 7 days, and closing soon.
2. **08:00 UK** (retry 11:00): `sendDaily` emails today's new roles to `daily` subscribers, **only if there are any** (no new roles, no email; weekends are usually empty). If today's data hasn't reached the site by 11:00, Kayes gets one email about it.
3. **Sunday 09:00 UK**: a preview of the round-up to Kayes. **Sunday 17:00**: the round-up to `weekly` subscribers (the 8 soonest closing, 8 new degree roles from the week, big-name employers).
4. `HOLD` in cell B1 of the Settings tab pauses every email until it's deleted. Settings B2 = last round-up sent, B4 = last daily email sent.

Every email has one-click links to switch daily/Sundays and to unsubscribe (`doGet`). Signing up again with the other choice also switches it. Subscribers are in the Subscribers tab: column F `Frequency` (`daily` or `weekly`; blank, from before Dec 2026, means `weekly`).

There is no separate email page: `weekly-signup.gs` builds every email from `latest.json`.

## Files
- `build_weekly.py`: fetches every open Level 4+ role and writes `site/data/weekly/<date>.json` (daily editions kept 14 days, Sunday editions kept for good), `latest.json`, `index.json`, `refs.json` (the references open on each of the last 4 run days) and `site/data/live.json`. Standard library only. Don't hand-edit what it writes. Test without the API: `--raw FILE --date YYYY-MM-DD` on a copy of the project (it writes into `site/data/`).
- Big-name employers come from the employer database, `employers/employers.json` (each employer's `listing` block; see `employers/CLAUDE.md`). Refresh those monthly. Gov.uk roles from database employers get an `eid` so the site and email link them to the employer's profile.
- After changing the database mid-week, `python3 newsletter/build_weekly.py --relink` re-applies it to the current edition without calling the API.
- `weekly-signup.gs`: Google Apps Script attached to a private Google Sheet in Kayes's account. Handles the website's sign-up form (with the daily/Sundays choice), the employers page's "share your experience" reports (Experiences tab, plus an email to Kayes), the welcome email (this week's list, sent straight away), the daily email, the Sunday preview and round-up, and the one-click switch and unsubscribe links. Subscriber emails live only in that Sheet. Never copy them into this repo.

## Rules
- `FAA_API_KEY` comes from the environment (a GitHub Actions secret in CI). Never write it into a file or commit it.
- Collect only an email address. No names, ages or schools on the sign-up form.
- After changing `weekly-signup.gs`, Kayes pastes it into the Apps Script editor, **runs `setup` once** (keeps all data; adds new columns and resets the timers), then Deploy > Manage deployments > Edit > **New version**, so the web app URL stays the same. Never "New deployment": it changes the URL and breaks the sign-up forms.
- Gmail allows about 100 emails a day from a personal account, and every `daily` subscriber uses one on each day with new roles (plus welcome emails). The script refuses to send and emails Kayes if a send would go over; well before ~80 daily subscribers, move the list to an email service (MailerLite or Kit, or Resend once it's set up for accounts).
- The page that shows this data is `site/roles/index.html`. For changes to how it looks, follow `site/CLAUDE.md`.

## One-time setup of the sign-up form (Kayes, about 5 minutes)
1. Create a Google Sheet called "BreakIn Weekly subscribers". Extensions > Apps Script.
2. Delete what's in `Code.gs`, paste all of `newsletter/weekly-signup.gs`, save.
3. Project Settings (gear icon): set Time zone to "(GMT+00:00) London".
4. In the editor, pick `setup` in the function menu and press Run. Allow the permissions it asks for (Sheets, Gmail, fetch URLs, triggers).
5. Deploy > New deployment > type "Web app". Execute as: Me. Who has access: Anyone. Deploy and copy the Web app URL (ends in `/exec`).
6. Give the URL to Claude, which puts it in `formsEndpoint` in `site/assets/site.js` and publishes. The sign-up forms (home, Roles) and the share-your-experience form (employers page) appear once that's set.
