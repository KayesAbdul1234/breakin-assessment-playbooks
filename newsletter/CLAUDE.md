# CLAUDE.md: BreakIn Weekly (`newsletter/`)

The weekly list of new higher and degree apprenticeships: built from the gov.uk Find an apprenticeship API, shown on `/weekly/`, and emailed to subscribers every Sunday.

## How a Sunday works
1. **07:00 UTC**: the GitHub Action (`.github/workflows/weekly.yml`) runs `build_weekly.py`, rebuilds `docs/` and pushes. The site's `data/weekly/latest.json` now has this week's roles.
2. **09:00 UK**: `weekly-signup.gs` emails Kayes a preview, showing how many subscribers will get it.
3. **17:00 UK**: it sends the email to every active subscriber, unless cell B1 of the Settings tab says `HOLD`.

There is no separate email page. The email is built by `weekly-signup.gs` from `latest.json`: the 8 soonest closing roles, 8 new degree roles and the big-name employers, with a button to the full list on `/weekly/`.

## Files
- `build_weekly.py`: fetches new Level 4+ roles and writes `site/data/weekly/<date>.json`, `latest.json`, `index.json` and `site/data/live.json`. Standard library only. Don't hand-edit what it writes.
- Big-name employers come from the employer database, `employers/employers.json` (each employer's `listing` block; see `employers/CLAUDE.md`). Refresh those monthly. Gov.uk roles from database employers get an `eid` so the site and email link them to the employer's profile.
- After changing the database mid-week, `python3 newsletter/build_weekly.py --relink` re-applies it to the current edition without calling the API.
- `weekly-signup.gs`: Google Apps Script attached to a private Google Sheet in Kayes's account. Handles the website's sign-up form, the employers page's "share your experience" reports (Experiences tab, plus an email to Kayes), the welcome email (this week's list, sent straight away), the Sunday preview and send, and one-click unsubscribe. Subscriber emails live only in that Sheet. Never copy them into this repo.

## Rules
- `FAA_API_KEY` comes from the environment (a GitHub Actions secret in CI). Never write it into a file or commit it.
- Collect only an email address. No names, ages or schools on the sign-up form.
- After changing `weekly-signup.gs`, Kayes pastes it into the Apps Script editor and uses Deploy > Manage deployments > Edit > New version, so the web app URL stays the same.
- Gmail allows about 100 emails a day from a personal account. The script refuses to send and emails Kayes if the list outgrows that; that's the point to move the list to MailerLite or Kit.
- The page that shows this data is `site/weekly/index.html`. For changes to how it looks, follow `site/CLAUDE.md`.

## One-time setup of the sign-up form (Kayes, about 5 minutes)
1. Create a Google Sheet called "BreakIn Weekly subscribers". Extensions > Apps Script.
2. Delete what's in `Code.gs`, paste all of `newsletter/weekly-signup.gs`, save.
3. Project Settings (gear icon): set Time zone to "(GMT+00:00) London".
4. In the editor, pick `setup` in the function menu and press Run. Allow the permissions it asks for (Sheets, Gmail, fetch URLs, triggers).
5. Deploy > New deployment > type "Web app". Execute as: Me. Who has access: Anyone. Deploy and copy the Web app URL (ends in `/exec`).
6. Give the URL to Claude, which puts it in `formsEndpoint` in `site/assets/site.js` and publishes. The sign-up forms (home, Weekly) and the share-your-experience form (employers page) appear once that's set.
