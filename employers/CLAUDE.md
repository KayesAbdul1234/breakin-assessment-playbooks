# CLAUDE.md: Employer database (`employers/`)

BreakIn's core asset: one record per employer, saying how they hire. It feeds the employer profiles (`site/employers/`), the big-name employers in BreakIn Weekly, the "How X hires" links on gov.uk roles, and later the test finder, the application reviewer and the interview packs.

## Profiles are off the site (since 8 Dec 2026)
Kayes took the employer profiles off the site until every fact can be shown to come from the employer's own site (or an approved mentee report). A line-by-line review on 8 Dec found facts that hadn't been checked: Caterpillar and Airbus values written from memory, Nestlé never checked against its own pages (its site blocks automated checks), sentences no source says ("these five come up most", "interviewers know them well", "come up at its assessment centres"), Capgemini's conflicting stage order, and no profile approved by Kayes (`mentor_checked` all null). The Weekly's big-name listing (from Amazing Apprenticeships, a third-party site) is a separate thing and stayed on.

What's switched off, and how:
- `"profiles_live": false` at the top of `employers.json`. The checker still checks every profile but publishes `profile: null`, and `build_weekly.py` marks no Weekly card as having a profile. That hides the Weekly's "How X hires" / "How they hire" links (page and Sunday email) and the "BreakIn employers whose online test includes…" line on Tests.
- The page itself moved to `employers/page/index.html` (unchanged, not published). `site/employers/index.html` is a redirect to home, so links in emails already sent don't 404.
- Removed by hand: the "Employers" nav link on home, Tests, Practice and Weekly; on home, "How each employer hires" (Applying panel) and "Which test does your employer send?" (Online test panel); the "or their BreakIn profile" link in the Tests SJT mentor tip; "See how each one hires" under the Weekly's big-name employers. The Tests "Sat the real test?" dropdown now lists every database employer instead of profiles only.

### Bringing the profiles back
1. Before anything goes live, check every profile line by line against its sources. Fix or delete what no source says, and have Kayes approve each one (`mentor_checked`). Only approved profiles should go back: add a check to `check_employers.py` that publishes a profile only if `mentor_checked` is set.
2. Set `"profiles_live": true` (or delete the key, along with `_profiles_live`).
3. `git mv employers/page/index.html site/employers/index.html` (this replaces the redirect).
4. Put the removed links back. They're all in commit history: `git log -S 'BreakIn profile' -- site/tests/index.html` finds the removal commit, and its diff shows every line.
5. `python3 employers/check_employers.py && python3 newsletter/build_weekly.py --relink && python3 build.py`, screenshot, show Kayes on localhost, then push.
6. Update this section, the root `CLAUDE.md`, `site/CLAUDE.md` and `README.md` (the `/employers/` row).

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
