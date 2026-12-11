# CLAUDE.md: BreakIn accounts (`accounts/`)

Student accounts, so each student's test results, reports, mistakes and Arctic Shores progress are saved to their account and follow them between phone and laptop. Decided by Kayes on 10 Dec 2026, from mentee feedback (progress across sessions; keep the report). **Status: database and security test written; waiting on Kayes's Supabase project and Resend account. Not live.**

## How it works
- **Supabase** (London region) holds the accounts and the database. The site stays static on Vercel; pages talk to Supabase directly with its JavaScript library (loaded from a CDN, pinned version with an integrity hash; no npm).
- **Sign-in:** email + **6-digit code** (Supabase email OTP). No passwords for students. Codes rather than magic links, because a link tapped in a phone's mail app opens in that app's own browser.
- **Emails** (the codes) come from `hello@breakin.uk` through **Resend** (Supabase's built-in email sends only a few an hour). DNS records for it sit in Cloudflare with the rest of breakin.uk.
- **Never required:** every test and game works signed out, saving on the device as before. Signing in copies the device history into the account once.
- **What's stored:** email (Supabase Auth), optional first name, every finished test or game with the full report it was drawn from, the "Your mistakes" list, the practice page's progress. Nothing else: no school, age or phone number.

## Files
- `schema.sql`: tables, limits and the security rules. Run once in the Supabase SQL Editor (safe to re-run). Tables: `profiles`, `attempts` (never edited after saving; `UNIQUE(user_id, client_id)` stops a retried save duplicating), `mistakes`, `game_progress`. Every table has **row-level security**: a student can only read or change their own rows; signed-out visitors get nothing. `delete_my_account()` deletes the caller's account and, by cascade, everything of theirs.
- `check_security.py`: signs in two test accounts and proves the rules hold (one can't read, change, delete or forge the other's data; signed-out gets nothing; bad values refused; saved scores can't be edited). Needs `private/accounts-test.json` (URL, public key, test logins; never committed). **Run it after any change to `schema.sql` and before every publish that touches accounts. It must print `ok`.**

## Rules
- **The secret key never leaves the Supabase dashboard.** Only the URL and the public (anon/publishable) key go in the site code. The public key is safe only because of row-level security, so every new table gets RLS and a policy in `schema.sql`, plus a check in `check_security.py`, in the same change.
- Store the least data that does the job. A new field needs a reason and a line on the privacy page (`site/privacy/`).
- A saved report is the report: save the exact data the on-screen report was drawn from, and redraw it with the same code, so reopening shows what the student saw.
- Never lose a result: if a save fails, it waits in the browser's outbox and retries.
- Kayes, as admin, can see all data in the Supabase dashboard; the privacy page says so. Don't build an in-site view of other students' data without a new decision from Kayes.
- Changes go through localhost and Kayes's OK, like every site change (root `CLAUDE.md`).
