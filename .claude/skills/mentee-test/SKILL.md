---
name: mentee-test
description: Write the message Kayes sends his mentees asking them to test a new or changed BreakIn feature, after checking the feature is live. Use when Kayes says "message my mentees", "get the mentees to test this", "send this to students to try", or a week's build needs its student test.
---

# Mentee test message

Kayes mentors Year 12 and 13 students applying for higher and degree apprenticeships. Each week's build is tested by them (the "Student test" line in `private/learning/week-NN.md`). This skill writes the message he pastes into WhatsApp, and makes sure the thing works before 20 students click on it.

## 1. Check it's live first

- The feature must be on the live site, https://breakin.uk/. If it was just changed, confirm `python3 build.py` was run and pushed, and that the live page has the change (`curl` the live URL and look for it).
- Test it end to end yourself where you can without adding real data. Forms: post with the honeypot field `website` set, which returns `{"ok":true}` and saves nothing. Pages: screenshot at desktop and `--mobile` (see `site/CLAUDE.md`).
- Anything only Kayes can test (an email arriving, a row in his Sheet) he does once with his own details before sending. Don't send the message while any step is unconfirmed.

## 2. Write the message

In the chat, start with one line naming the audience ("For your mentees: …"), then the message between `---` lines so it's easy to copy. Rules for the message:

- From Kayes, first person, warm and short. UK English. WhatsApp formatting (`**bold**` is fine), two or three emoji at most.
- Open with what it is and why it helps *them* in one or two sentences, and say how long the test takes ("2 minutes").
- Numbered steps with full live links (never localhost, never the GitHub Pages URL). Say what should happen at each step, and what to do if it doesn't (for emails: check spam or Promotions).
- Ask for feedback with three questions: did it work (and where did it land, for emails); was anything confusing or broken; would you actually use it, and what would make it more useful.
- Optional extra ask only for those it fits (for example, the share-your-experience form for students who've already done an assessment).
- End with thanks and "honest feedback really helps".
- Ask for nothing personal beyond what the feature needs. Never mention other mentees by name.

## 3. Notes for Kayes (in the chat, after the message)

Short bullets, only what applies to this feature:
- Limits that a group of mentees could hit: 40 welcome emails a day, about 100 Gmail emails a day, 30 experience reports a day (`newsletter/weekly-signup.gs`).
- Where results appear: Subscribers tab, Experiences tab, his inbox.
- What happens next on its own (for example, the Sunday 09:00 preview and 17:00 send), and how to stop it (`HOLD` in Settings B1).

## 4. Afterwards

- Write one line in that week's `private/learning/week-NN.md` under **Student test:** saying what was sent and when.
- When Kayes passes on feedback, file it in `private/feedback/` first, following that folder's `CLAUDE.md`: the raw text in `raw/`, dated bullets in the feature's file, new ideas in `ideas.md`.
- Then summarise it in the week's notes in a few bullets (no names), tick "student tested" in the week's status line, and fill the "Student test?" column of `private/learning-log.md`. Suggest at most two changes, the ones most students hit.

## Example (Dec 5, BreakIn Weekly sign-up)

Hey everyone 👋

I've been building something for you and I'd love you to test it before I share it more widely. It takes 2 minutes.

**BreakIn Weekly** is a free email every Sunday with the newest higher and degree apprenticeships from gov.uk. It shows which roles close soon and which big-name employers are hiring.

1. Go to https://breakin.uk/roles/ (this example is from when it was BreakIn Weekly; it's now BreakIn Roles, daily or Sundays)
2. Pick how often, put your email in and press **Get BreakIn Roles**
3. You should get a welcome email with this week's list within a minute. If you can't see it, check your spam or Promotions folder and move it to your inbox.

Then reply to me with:
- Did the email arrive? Where did it land?
- Was anything confusing or broken, on the page or in the email?
- Would you actually use this? What would make it more useful for you?

If you've already done an online test or interview with an employer, there's also a "share your experience" form on the employers page: https://breakin.uk/employers/. Anything you share helps the people applying after you.

Thanks, honest feedback really helps 🙏
