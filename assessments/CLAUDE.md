# CLAUDE.md: Online assessments (`assessments/`)

General practice for the online tests apprenticeship employers send: numerical reasoning and situational judgement now, then verbal, abstract and logical (roadmap Stage 4). Not tied to one employer: most employers use the same few test types from a handful of providers (SHL, Aon/cut-e, Talogy, Kenexa, Saville, Cappfinity). Each test still shows which BreakIn employers use that kind of test.

The page is `site/tests/` (design rules in `site/CLAUDE.md`). This folder holds the accuracy standard, the format specs, the situational judgement bank and its checker.

## Files
- `sjt.json`: the situational judgement scenarios. **Edit by hand.** Each has a full answer key (rank 1–4) and a reason for every option.
- `check_tests.py`: checks `sjt.json` and writes `site/data/tests/sjt.json`. `build.py` runs it, so a broken scenario stops the build. Only scenarios with `"checked": true` (Kayes has approved the key) are published; unchecked ones are written to `site/data/tests/sjt-preview.json`, which the page loads only on localhost.
- Numerical questions aren't stored: `site/tests/numerical.js` generates them from random data and computes every answer. `selfTest()` in that file regenerates thousands of questions and recomputes each answer a second, independent way. Run it after any change (see below).

## The accuracy standard (every test, before it goes live)
1. **Format matches the real test; content is always ours.** Question count, time, answer format and what the screen asks you to do come from the provider's own published information first, then mentees, then prep sites (marked as such below). Never copy a provider's questions, wording, screens or branding, and never call a BreakIn test by a provider's product name: say "SHL-style" at most.
2. **Answers are computed or checked, never typed by hand.** Numerical and (later) abstract questions are generated and their answers computed; `selfTest()` must pass. Verbal answers get a second worked solution. Situational judgement keys are approved by Kayes (`checked: true`) before they publish.
3. **Harder and faster.** Timers are about 10% tighter than the real test (Kayes's rule for all practice).
4. **Every test has:** a demo with walkthroughs, untimed practice with instant feedback and a worked answer, a timed test in the real format, and a feedback report that says what to practise next.
5. **No dead ends.** Only list a test on the site once all of that works. Don't link a provider-specific practice from an employer page unless that provider is confirmed for the employer.
6. **"How real was it?"** Mentees who sit the real test rate BreakIn's version 1–5. Anything under 4 gets reworked.

## Format specs

### Numerical reasoning
| Format | Real test | BreakIn version | Source |
|---|---|---|---|
| SHL-style standard | Up to 16 questions, 20 minutes, multiple choice with five options (A–E), adaptive. Percentages, fractions, decimals, proportions, basic geometry and probability; data in charts, graphs and tables; all information given in the question. No number sequences, statistics or unit conversions | 16 questions, **18 minutes**, five options, tables and charts, calculator allowed. Not adaptive (v1) | SHL Verify Numerical Ability fact sheet (2018), service.shl.com |
| SHL-style interactive | Up to 10 questions, 18 minutes; answers by dragging bars or filling tables | Not built yet (v2) | SHL Verify Interactive fact sheet (search summary; PDF not readable) and prep sites |
| Aon (cut-e) style "scales numerical" | About 37 statements in 12 minutes; each statement about the data is True, False or Cannot say | **37 statements, 11 minutes**, True / False / Cannot say | Prep sites only (assessmentday.co.uk/cut-e.htm): confirm with mentees |
| Others (Kenexa, Saville, Cappfinity) | Kenexa: about 17–25 min multiple choice; Saville Swift: under a minute per question; Cappfinity: untimed but response time counts, pick / type / rank answers | Covered by the two formats above for now | Prep sites only |

Question families (each has a worked method): percentage change, reverse percentage (original price before a discount), share of a total, per-person amount, ratio, currency conversion with a given rate, average, difference and total, projection by a percentage. Distractors are the classic mistakes (dividing by the new value, converting the wrong way, forgetting a step), not random numbers.

### Situational judgement
| Format | Real test | BreakIn version | Source |
|---|---|---|---|
| Most and least effective | A work scenario with 4 (sometimes 5) responses; pick the most and the least effective. Usually untimed, scored against an expert key, with partial credit in some tests | 4 responses, pick most and least. Untimed, with time taken shown. Practice: 6 scenarios. Full test: 16 scenarios | EPSO sample test instructions (europa.eu); prep sites (assessmentday.co.uk, practiceaptitudetests.com) |
| Rate or rank each response | Rate each response on a scale (e.g. counter-productive to very effective) or rank them all | Not built yet: the key already ranks all four, so it can be added | Prep sites |

Scoring: 1 mark for picking the keyed most effective, 0.5 for the second best; 1 for the keyed least effective, 0.5 for the second worst. Report shows a score per competency (teamwork, customer focus, integrity, prioritising, communication, learning from feedback, resilience, safety).

Scenarios are set where school leavers start: offices, engineering sites, shops and customer service, tech teams, finance, transport and the public sector. Never name a real employer in a scenario.

## Checking
- `python3 assessments/check_tests.py`: checks the SJT bank and publishes it (also run by `build.py`).
- Numerical self-test, with the local server running (`python3 serve.py`):
  `python3 screenshot.py http://localhost:3000/site/tests/ selftest --eval "BTNum.selfTest(5000)"` must print `ok`.
- Then click through each mode at desktop and `--mobile` (see `site/CLAUDE.md`).

## Kayes's SJT check
`python3 assessments/check_tests.py --review` writes `private/sjt-review.md`: every unchecked scenario with its key and reasons, for Kayes to read. When he approves one, set its `"checked": true`. If he disagrees with a key, change the ranks and reasons as he says, then mark it checked.
