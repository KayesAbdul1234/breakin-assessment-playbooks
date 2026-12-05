# CLAUDE.md: Employer database (`employers/`)

BreakIn's core asset: one record per employer, saying how they hire. It feeds the employer profiles (`site/employers/`), the big-name employers in BreakIn Weekly, the "How X hires" links on gov.uk roles, and later the test finder, the application reviewer and the interview packs.

## Files
- `employers.json`: the database. **The only file to edit by hand.**
- `check_employers.py`: checks every record and writes `site/data/employers.json` (the published copy, without `notes`). `build.py` runs it, so a broken record stops the build. Run it yourself after editing: `python3 employers/check_employers.py`.

## A record
- `id` (kebab-case, used in URLs: `/employers/#british-airways`), `name`, `sector`.
- `aliases`: lowercase names as gov.uk writes the employer. A gov.uk employer whose name *starts with* one of these is linked to this record (`Amazon UK Services` matches `amazon`). Check a new alias doesn't catch other employers.
- `listing`: what BreakIn Weekly shows (`group` is `employers` or `law`). Refresh monthly from the Amazing Apprenticeships Higher & Degree listing, then update `listing_checked` at the top.
- `profile`: the employer's page, or `null` (Weekly listing only). Holds `summary`, `levels`, `where`, `closes`, `apply_url`, `stages`, `values`, `tips`, `reported_questions`, `sources`, `checked`, `mentor_checked`.
  - Each stage has `"confirmed": true`, and the checker rejects anything else. A stage (or any detail in it, such as a deadline or a month) goes on the site only when the employer's own current page or an approved mentee report says so. If only third-party guides, candidate reviews or old pages say it, it goes in `notes` and stays off the site. If too little can be confirmed to give the stages in order, set `profile` to `null` (Weekly listing only) and keep the draft in `notes`, as with McDonald's (Dec 2026).
  - `practice` on a stage is one of the keys of `PRACTICE` in `check_employers.py`. A practice tied to one test provider (`arctic-shores`) goes only on a stage whose provider is named by the employer or a mentee. Never link a provider's practice because a test is "games-based" or "psychometric". Give a key a `url` there when that practice is built, and every profile links to it. Until then the profile shows that key's `prep` advice. Situational judgement (`strengths`) gets `"url": "tests/#sjt"` once Kayes has checked the SJT keys and they're live.
  - `reported_questions`: `{"stage", "question", "year"}`, only from mentee reports that Kayes has approved.
  - `mentor_checked`: the date Kayes read and approved the profile. Until then the page doesn't claim a mentor check.
- `notes`: private working notes (what to confirm, conflicting sources). Never published.

## Rules
- **Only verified facts reach students** (Kayes, 5 Dec 2026): nothing on a profile is marked "not confirmed"; it's confirmed or it isn't there. Every fact comes from a source in `sources` (the employer's own page first, gov.uk listings next). Never invent a test provider, a value or a deadline. If you can't find it, leave it out and add a line to `notes`.
- Add mentees' experience reports only when Kayes asks. They arrive in the Experiences tab of his private Google Sheet (see `newsletter/CLAUDE.md`). No names, schools or anything that identifies a mentee.
- Keep the wording plain English for school leavers and parents.
- When adding or changing employers: edit `employers.json` → `python3 employers/check_employers.py` → `python3 newsletter/build_weekly.py --relink` (so this week's Weekly picks it up) → `python3 build.py` → screenshot `/site/employers/#<id>`.
