---
name: mentee-profile
description: Turn Kayes's notes on a mentee into their private coaching profile (pain points + experience breakdown) in private/mentees/, or update it after a session. Use when Kayes pastes notes about a mentee, a mentee's list of experiences, or says "make a profile for", "update X's profile", "prep me for my session with X".
---

# Mentee profile

Kayes coaches each mentee one to one. Before coaching, he maps two things: **where they're stuck** (pain points) and **what they've done** (experiences, and how to sell them). Mentees say this structuring is the most useful part of BreakIn, so it stays personal: this skill only helps Kayes do it faster and the same way every time.

## Where it lives (private, always)

- One folder per mentee: `private/mentees/<first-last>/`. `private/` is git-ignored.
- `profile.md` is the living profile (format below). Original files Kayes gives you (PDFs, screenshots) are kept beside it, named `YYYY-MM-<what>.pdf`.
- **Never** copy anything from a profile into `site/`, `docs/`, `employers/`, an artifact, a Claude Doc, memory or any outside service. If the website ever needs an example, write one for a made-up student.
- Update the existing `profile.md` after each session. Don't start a new file.

## Inputs

Whatever Kayes pastes: his session notes, the mentee's own list of experiences, their messages, an existing PDF sheet. Read the existing `profile.md` first if there is one.

## Rules for writing it

- **Only what the mentee said or Kayes noted.** Never invent numbers, outcomes or job titles. A missing detail (how many students, what the result was) becomes a coaching question, not a guess.
- **Career goals first.** If the notes don't say what the mentee wants long term, and why an apprenticeship rather than uni (or both), the first open question is: "What are your career goals, and is an apprenticeship or uni the better route to them?" Note the answer in the headline line. Some mentees set on apprenticeships would suit uni better (mentee feedback, Dec 5: `private/feedback/features/mentoring.md`).
- **Pain points: root cause stays "to confirm"** until the mentee has answered the diagnostic question. Then move it to confirmed and note the date.
- **"Frame as" lines** are written in the first person, for an application form: past tense, a specific action, a result. Use an `X` placeholder where a number is missing.
- **Coaching notes** push for detail: their own contribution (not just "shadowed" or "helped"), the numbers, the story behind a win (a likely STAR example), and anything unusual that makes them memorable (don't let them drop it).
- **Sensitive items** (mental health, family, money, safeguarding) get one line: "Sensitive: keep it professional and outcome-focused in applications". No detail.
- **Employer fit**: only when the mentee has target employers. Match stories to values from `employers/employers.json` where the employer has a `profile` whose fact is `confirmed: true`. Otherwise leave it out.
- **Point to BreakIn practice** only for pages that exist on the live site: `/tests/` (numerical, situational judgement), `/practice/` (Arctic Shores games), `/weekly/`. (Employer profiles are off the site since Dec 8, so don't link `/employers/`.) If the practice they need isn't built yet (e.g. interviews), say "1:1 with Kayes".
- UK English, plain words, short cells.

## Format of `profile.md`

The worked example to copy is `private/mentees/rushda-basha/profile.md`: Kayes's chosen layout for breaking down a new mentee's problem (goals, pain points, experiences, STAR stories). Keep the profile about the mentee only; their feedback on BreakIn goes in `private/feedback/`.

```markdown
# <Name>: coaching profile
Last updated: YYYY-MM-DD · Year: <12/13/gap> · Target: <level, sector> · Backup: <...>

## Headline
<One sentence: where the problem really is (e.g. "late-stage conversion, not access").>
**Strength to tell them:** <one line, specific and true>

## Pain points
| Area | What's happening | Root cause (to confirm / confirmed date) | Diagnostic question | Priority | BreakIn practice |
|---|---|---|---|---|---|
(Priority: HIGH / MEDIUM / CONTEXT. Order HIGH first.)

## Experiences
| Category | Experience | Skills shown | Frame as | Coaching notes |
|---|---|---|---|---|
(Category: Work / Competition / Volunteering / School / Personal, with a short sub-label.)

## Best STAR stories
1. <experience>: <why it's strong, which question types it answers>
(Top 3. Mark what's still missing for each: S, T, A or R.)

## Target employers
| Employer | Level | Stage reached | Next date | Notes |
|---|---|---|---|---|

## Open questions for next session
- <the diagnostic and coaching questions not yet answered, most important first>

## Session log
- YYYY-MM-DD: <what was covered, what changed, homework>
```

Leave out a section that has nothing in it yet, except **Open questions**.

## Afterwards, in the chat

Give Kayes:
1. The 3 questions to ask first next session.
2. Anything in the notes that contradicts the profile (e.g. a new goal), so he can check it.
3. The path to the file.
