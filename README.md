# BreakIn

Free help for students applying to higher and degree apprenticeships, built around the employers they're applying to.

| Page | What it is |
|---|---|
| `/` | Home: "where are you right now?" journey and roles closing soon |
| `/practice/` | All 14 Arctic Shores practice games, a full mock and a report planner |
| `/weekly/` | BreakIn Weekly: new L4+ roles from gov.uk, closing soon, big-name employers, with an archive |
| `/employers/` | How each employer hires: stages in order, the online test, values, tips, mentees' questions and live roles |

The games are practice versions built from candidate reports and prep guides. They are not the real test, and BreakIn is not affiliated with Arctic Shores or any employer.

## Project layout

| Path | What it is |
|---|---|
| `site/` | Page sources in Artifact format (no `<!doctype>`/`<head>` wrapper); shared styles in `site/assets/` |
| `site/data/` | Generated data: role data from the Weekly pipeline (`weekly/`, `live.json`) and the published employer database (`employers.json`) |
| `employers/employers.json` | The employer database, edited by hand; `employers/check_employers.py` checks it and publishes it (build.py runs it) |
| `newsletter/build_weekly.py` | Fetches the gov.uk Find an apprenticeship API and builds the edition data |
| `newsletter/weekly-signup.gs` | Google Apps Script: the sign-up and experience forms' backend and the Sunday email (setup in `newsletter/CLAUDE.md`) |
| `.github/workflows/weekly.yml` | Runs the pipeline every Sunday at 07:00 UTC and publishes |
| `docs/` | The built site that GitHub Pages and Vercel serve. Generated, don't edit by hand |
| `build.py` | Mirrors `site/` into `docs/`, wrapping each page into a full HTML document |
| `serve.py` / `screenshot.py` | Local dev server and headless Chrome screenshots |
| `CLAUDE.md` (root, `site/`, `newsletter/`, `employers/`) | Working notes for each area; never copied into `docs/` |

## Making a change

```sh
python3 serve.py                                                     # preview at http://localhost:3000/site/
python3 screenshot.py http://localhost:3000/site/ --mobile           # check it
FAA_API_KEY=... python3 newsletter/build_weekly.py                   # optional: refresh this week's roles
python3 build.py
git add -A && git commit -m "Describe the change" && git push
```
