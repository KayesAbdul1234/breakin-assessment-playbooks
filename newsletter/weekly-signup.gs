/**
 * BreakIn Roles (called BreakIn Weekly until Dec 2026): sign-ups, the daily email and the
 * Sunday round-up.
 *
 * Runs as a Google Apps Script attached to a private Google Sheet in Kayes's account.
 * Nothing here is published: subscriber emails live only in that Sheet, and every
 * email is sent from Kayes's own Gmail.
 *
 *   - The website's "Get BreakIn Roles" form POSTs an email address and a choice here (doPost):
 *     'daily' (an email each day there are new roles) or 'weekly' (Sundays only). The address is
 *     added to the Subscribers tab and gets a welcome email with this week's list straight away.
 *     Signing up again with the other choice switches it.
 *   - Every day 08:00 (retry 11:00): today's new roles go to 'daily' subscribers (sendDaily),
 *     only if there are any. If the day's data never arrives, Kayes gets one email about it.
 *   - Sunday 09:00: a preview of the Sunday round-up goes to Kayes only (sendPreview).
 *   - Sunday 17:00: the round-up goes to 'weekly' subscribers (sendWeekly).
 *   - HOLD in cell B1 of the Settings tab pauses every email until it's deleted.
 *   - Every email has one-click links to switch daily/Sundays and to unsubscribe (doGet).
 *   - The employers page's "Share your experience" form POSTs here too (kind: 'experience').
 *     Each report goes into the Experiences tab and Kayes gets an email. Nothing from a report
 *     reaches the website until Kayes asks Claude to add it to employers/employers.json.
 *
 * The roles come from the live site's data/weekly/latest.json, which the GitHub Action
 * rebuilds every morning at 06:00 UTC. Setup steps: newsletter/CLAUDE.md.
 * After pasting a new version: run setup() once (it keeps the data, adds any new columns and
 * resets the timers), then Deploy > Manage deployments > Edit > New version.
 */

const SITE = 'https://breakin.uk';
const MAX_WELCOMES_PER_DAY = 40;   // keeps a burst of fake sign-ups from using up the Gmail quota
const SHOW = 8;                    // roles per section in the Sunday email; the website has the full list
const SHOW_DAILY = 25;             // new roles in the daily email
const NAME = 'BreakIn Roles';
const MAX_REPORTS_PER_DAY = 30;    // experience reports; more than this in a day is almost certainly spam

/* ---------- One-time setup: run this once from the editor ---------- */

function setup() {
  const ss = SpreadsheetApp.getActive();
  const subs = ss.getSheetByName('Subscribers') || ss.insertSheet('Subscribers');
  if (subs.getLastRow() === 0) {
    subs.appendRow(['Email', 'Joined', 'Status', 'Source', 'Token', 'Frequency']);
    subs.setFrozenRows(1);
  } else if (subs.getRange(1, 6).getValue() !== 'Frequency') {
    subs.getRange(1, 6).setValue('Frequency');                       // older sheets: blank means Sundays only
  }
  experiencesSheet_();
  const set = ss.getSheetByName('Settings') || ss.insertSheet('Settings');
  set.getRange('A1').setValue('Pause');
  set.getRange('A2').setValue('Last Sunday round-up sent');
  set.getRange('A3:B3').setValues([['How it works', 'Type HOLD in B1 to pause every email (daily and Sunday). Delete it to start again.']]);
  set.getRange('A4').setValue('Last daily email sent');
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sendDaily').timeBased().everyDays(1).atHour(8).create();
  ScriptApp.newTrigger('sendDailyRetry').timeBased().everyDays(1).atHour(11).create();
  ScriptApp.newTrigger('sendPreview').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(9).create();
  ScriptApp.newTrigger('sendWeekly').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(17).create();
}

/* ---------- Website form ---------- */

function doPost(e) {
  let body = {};
  try { body = JSON.parse(e.postData.contents); } catch (err) { body = e.parameter || {}; }
  const email = String(body.email || '').trim().toLowerCase();
  const source = String(body.source || '').slice(0, 20);
  const freq = body.freq === 'daily' ? 'daily' : 'weekly';

  PropertiesService.getScriptProperties().setProperty('url', ScriptApp.getService().getUrl()); // the live /exec URL, for unsubscribe links
  if (body.website) return json_({ ok: true });                       // honeypot: bots fill it, people never see it
  if (body.kind === 'experience') return saveExperience_(body);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) {
    return json_({ ok: false, error: 'email' });
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = subsSheet_();
    const rows = sheet.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][0]).toLowerCase() === email) {
        const was = rows[i][5] === 'daily' ? 'daily' : 'weekly';
        sheet.getRange(i + 1, 6).setValue(freq);
        if (rows[i][2] === 'active') return json_({ ok: true, already: true, freq, changed: was !== freq });
        sheet.getRange(i + 1, 3).setValue('active');                  // rejoining after unsubscribing
        welcome_(email, rows[i][4], freq);
        return json_({ ok: true, freq });
      }
    }
    const token = Utilities.getUuid();
    sheet.appendRow([email, new Date(), 'active', source, token, freq]);
    welcome_(email, token, freq);
    return json_({ ok: true, freq });
  } finally {
    lock.releaseLock();
  }
}

/* ---------- "Share your experience" reports ---------- */

function experiencesSheet_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName('Experiences');
  if (!sh) {
    sh = ss.insertSheet('Experiences');
    sh.appendRow(['Received', 'Employer', 'Employer id', 'Programme', 'Season', 'Furthest stage', 'Online test', 'Questions asked', 'Advice', 'Status']);
    sh.setFrozenRows(1);
  }
  return sh;
}

function saveExperience_(b) {
  const clip = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
  const r = {
    employer: clip(b.employer, 80), id: clip(b.employer_id, 40), programme: clip(b.programme, 120),
    season: clip(b.season, 20), stage: clip(b.stage, 80), test: clip(b.test, 300),
    questions: clip(b.questions, 3000), advice: clip(b.advice, 1500),
  };
  if (!r.employer || !r.stage || !(r.questions || r.test || r.advice)) return json_({ ok: false, error: 'missing' });

  const cache = CacheService.getScriptCache();
  const key = 'reports-' + Utilities.formatDate(new Date(), 'Europe/London', 'yyyy-MM-dd');
  const n = Number(cache.get(key) || 0);
  if (n >= MAX_REPORTS_PER_DAY) return json_({ ok: false, error: 'busy' });
  cache.put(key, String(n + 1), 21600);

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    experiencesSheet_().appendRow([new Date(), r.employer, r.id, r.programme, r.season, r.stage, r.test, r.questions, r.advice, 'new']);
  } finally {
    lock.releaseLock();
  }
  const owner = Session.getEffectiveUser().getEmail();
  MailApp.sendEmail(owner, `BreakIn: new experience report for ${r.employer}`,
    [`Employer: ${r.employer}${r.programme ? ` (${r.programme})` : ''}`, `Season: ${r.season}`, `Got as far as: ${r.stage}`,
     r.test ? `\nOnline test:\n${r.test}` : '', r.questions ? `\nQuestions asked:\n${r.questions}` : '', r.advice ? `\nAdvice:\n${r.advice}` : '',
     '\nIt\'s in the Experiences tab of the BreakIn subscribers sheet. Nothing goes on the website until you ask Claude to add it.'
    ].filter(Boolean).join('\n'), { name: 'BreakIn' });
  return json_({ ok: true });
}

/* ---------- Links in every email: switch daily/Sundays, unsubscribe ---------- */

function doGet(e) {
  const p = (e && e.parameter) || {};
  const token = p.u, to = p.f === 'daily' || p.f === 'weekly' ? p.f : null;
  let found = false;
  if (token) {
    const sheet = subsSheet_();
    const rows = sheet.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) {
      if (rows[i][4] === token) {
        if (to) { sheet.getRange(i + 1, 6).setValue(to); sheet.getRange(i + 1, 3).setValue('active'); }
        else sheet.getRange(i + 1, 3).setValue('unsubscribed');
        found = true; break;
      }
    }
  }
  const msg = !found
    ? `<h1>Link not recognised</h1><p>This link didn't match anyone on the list. Reply to any ${NAME} email and Kayes will sort it out by hand.</p>`
    : to === 'daily' ? `<h1>Done: every day there are new roles</h1><p>You'll get an email by 9am on each day new higher and degree apprenticeships appear on gov.uk. No new roles, no email.</p>`
    : to === 'weekly' ? `<h1>Done: Sundays only</h1><p>You'll get one round-up every Sunday: new roles from the week, what's about to close, and big-name employers.</p>`
    : `<h1>You're unsubscribed</h1><p>You won't get ${NAME} any more. If you change your mind, sign up again on the website.</p>`;
  return HtmlService.createHtmlOutput(
    `<div style="font-family:Arial,sans-serif;max-width:480px;margin:60px auto;padding:0 20px;color:#1b1a3d;line-height:1.6">${msg}` +
    `<p><a href="${SITE}/roles/" style="color:#4a1866;font-weight:bold">See today's roles on BreakIn</a></p></div>`
  ).setTitle(NAME);
}

/* ---------- Every day: new roles, to 'daily' subscribers ---------- */

function sendDailyRetry() { sendDaily(true); }

function sendDaily(isRetry) {
  const set = SpreadsheetApp.getActive().getSheetByName('Settings');
  if (held_(set)) return;
  const today = Utilities.formatDate(new Date(), 'Europe/London', 'yyyy-MM-dd');
  if (set.getRange('B4').getValue() === today) return;                 // already sent today
  const ed = latest_();
  if (ed.date !== today) {                                             // today's data isn't on the site yet
    const props = PropertiesService.getScriptProperties();
    if (isRetry === true && props.getProperty('alerted') !== today) {
      props.setProperty('alerted', today);
      MailApp.sendEmail(Session.getEffectiveUser().getEmail(), `${NAME}: today's roles didn't arrive`,
        `The newest data on the site is dated ${ed.date}, so no daily email went out today. ` +
        'Check the GitHub Action (Actions tab, "BreakIn Roles") and run it again if it failed. Tomorrow\'s email will include anything missed.');
    }
    return;
  }
  set.getRange('B4').setValue(today);
  if (!(ed.new_today || []).length) return;                            // no new roles, no email
  const people = activeSubscribers_('daily');
  if (!enoughQuota_(people.length, 'daily email')) return;
  people.forEach(p => {
    MailApp.sendEmail({ to: p.email, subject: dailySubject_(ed), htmlBody: dailyHtml_(ed, p.token), body: dailyText_(ed, p.token), name: NAME });
  });
}

/* ---------- Sunday: the round-up, to 'weekly' subscribers ---------- */

function sendPreview() {
  const ed = latest_();
  const owner = Session.getEffectiveUser().getEmail();
  const n = activeSubscribers_('weekly').length, nd = activeSubscribers_('daily').length;
  if (!fresh_(ed)) {
    MailApp.sendEmail(owner, `${NAME}: no new edition this week`,
      `The newest edition on the site is dated ${ed.date}, so nothing will go out at 17:00. ` +
      'Check the GitHub Action (Actions tab, "BreakIn Roles") and run it again if it failed.');
    return;
  }
  const note = `<div style="font-family:Arial,sans-serif;font-size:13px;background:#fff4d6;color:#5c3b00;padding:12px 16px;border-radius:8px;margin:0 0 16px">` +
    `<b>Preview, only you got this.</b> The Sunday round-up goes to ${n} subscriber${n === 1 ? '' : 's'} at 17:00 ` +
    `(${nd} more get the daily email instead). To stop it, type HOLD in cell B1 of the Settings tab.</div>`;
  MailApp.sendEmail({ to: owner, subject: '[Preview] ' + subject_(ed), htmlBody: note + emailHtml_(ed, null, false), body: emailText_(ed, null), name: NAME });
}

function sendWeekly() {
  const set = SpreadsheetApp.getActive().getSheetByName('Settings');
  if (held_(set)) return;
  const ed = latest_();
  if (!fresh_(ed) || set.getRange('B2').getValue() === ed.date) return; // nothing new, or already sent
  const people = activeSubscribers_('weekly');
  if (!enoughQuota_(people.length, 'Sunday round-up')) return;
  people.forEach(p => {
    MailApp.sendEmail({ to: p.email, subject: subject_(ed), htmlBody: emailHtml_(ed, p.token, false), body: emailText_(ed, p.token), name: NAME });
  });
  set.getRange('B2').setValue(ed.date);
}

/* ---------- Helpers ---------- */

function held_(set) { return String(set.getRange('B1').getValue()).trim().toUpperCase() === 'HOLD'; }

function enoughQuota_(n, what) {
  const left = MailApp.getRemainingDailyQuota();
  if (left >= n) return true;
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), `${NAME}: the ${what} was NOT sent`,
    `Gmail allows ${left} more emails today but ${n} subscribers are due the ${what}. ` +
    'Time to move the list to an email service (MailerLite or Kit). Ask Claude.');
  return false;
}

function welcome_(email, token, freq) {
  const cache = CacheService.getScriptCache();
  const key = 'welcomes-' + Utilities.formatDate(new Date(), 'Europe/London', 'yyyy-MM-dd');
  const sent = Number(cache.get(key) || 0);
  if (sent >= MAX_WELCOMES_PER_DAY) return;                            // still subscribed; they get the next email
  cache.put(key, String(sent + 1), 21600);
  let ed = null;
  try { ed = latest_(); } catch (err) { /* site unreachable: send a plain welcome */ }
  const plain = `You're on ${NAME}. ${freq === 'daily' ? 'You\'ll get an email each day new roles appear.' : 'Your first round-up arrives on Sunday.'}`;
  const html = ed ? emailHtml_(ed, token, freq) : `<p style="font-family:Arial,sans-serif">${plain}</p>`;
  MailApp.sendEmail({ to: email, subject: `You're on ${NAME}: here's this week's list`, htmlBody: html,
    body: ed ? emailText_(ed, token) : plain, name: NAME });
}

function latest_() {
  const res = UrlFetchApp.fetch(SITE + '/data/weekly/latest.json?t=' + Date.now(), { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('latest.json returned ' + res.getResponseCode());
  return JSON.parse(res.getContentText());
}

function fresh_(ed) {
  const age = (Date.now() - parseDate_(ed.date).getTime()) / 864e5;
  return age < 4;
}

function unsubUrl_(token, to) {
  const base = PropertiesService.getScriptProperties().getProperty('url') || ScriptApp.getService().getUrl();
  return `${base}?u=${encodeURIComponent(token)}${to ? '&f=' + to : ''}`;
}

function subsSheet_() { return SpreadsheetApp.getActive().getSheetByName('Subscribers'); }

function activeSubscribers_(freq) {          // 'daily' or 'weekly' (a blank Frequency means weekly)
  return subsSheet_().getDataRange().getValues().slice(1)
    .filter(r => r[2] === 'active' && r[0] && (r[5] === 'daily' ? 'daily' : 'weekly') === freq)
    .map(r => ({ email: r[0], token: r[4] }));
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function parseDate_(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
function daysLeft_(s) { const t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((parseDate_(s) - t) / 864e5); }
function short_(s) { return Utilities.formatDate(parseDate_(s), 'Europe/London', 'd MMM'); }
function long_(s) { return Utilities.formatDate(parseDate_(s), 'Europe/London', 'd MMMM yyyy'); }
function esc_(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function subject_(ed) {
  const c = ed.counts;
  return `${NAME}: ${c.new_degree + c.new_higher} new roles this week, ${long_(ed.date)}`;
}

function picks_(ed) {
  return {
    soon: ed.closing_soon.filter(r => daysLeft_(r.closes) >= 0).slice(0, SHOW),
    soonAll: ed.closing_soon.filter(r => daysLeft_(r.closes) >= 0).length,
    degree: ed.new_degree.slice(0, SHOW),
    employers: ed.employers.slice(0, 6),
  };
}

/* The email. Inline styles only, because Gmail strips <style>. */
function emailHtml_(ed, token, welcomeFreq) {       // welcomeFreq: 'daily'/'weekly' for a welcome email, else false
  const INK = '#1b1a3d', MUTED = '#5f5975', LINE = '#e8dfed', PLUM = '#4a1866', MAG = '#b01f58';
  const F = 'font-family:Arial,Helvetica,sans-serif;';
  const c = ed.counts, p = picks_(ed), web = `${SITE}/roles/?d=${ed.date}`;
  const role = r => {
    const left = daysLeft_(r.closes);
    const when = left <= 7 ? `<b style="color:${MAG}">Closes ${short_(r.closes)}${left === 0 ? ' (today)' : ''}</b>` : `Closes ${short_(r.closes)}`;
    return `<tr><td style="padding:12px 16px;border-top:1px solid ${LINE};${F}">` +
      `<a href="${esc_(r.url)}" style="font-size:15px;font-weight:bold;line-height:1.35;color:${PLUM};text-decoration:none">${esc_(r.title)}</a>` +
      `<div style="font-size:13px;line-height:1.5;color:${INK};margin-top:2px">${esc_([r.employer, r.location].filter(Boolean).join(', '))}</div>` +
      `<div style="font-size:12px;line-height:1.5;color:${MUTED}">Level ${r.level}. ${when}</div></td></tr>`;
  };
  const emp = x => `<tr><td style="padding:12px 16px;border-top:1px solid ${LINE};${F}">` +
    `<a href="${esc_(x.url)}" style="font-size:15px;font-weight:bold;color:${PLUM};text-decoration:none">${esc_(x.name)}</a>` +
    `<div style="font-size:13px;line-height:1.5;color:${INK}">${esc_(x.programme)}</div>` +
    `<div style="font-size:12px;line-height:1.5;color:${MUTED}">Closes: ${esc_(x.closes)}` +
    (x.profile ? ` &nbsp;·&nbsp; <a href="${SITE}/employers/#${esc_(x.id)}" style="color:${MAG};font-weight:bold">How they hire</a>` : '') +
    `</div></td></tr>`;
  const block = (title, sub, rows) => rows.length ? (
    `<tr><td style="padding:26px 24px 8px;${F}"><div style="font-size:20px;font-weight:bold;color:${INK}">${title}</div>` +
    `<div style="font-size:13px;color:${MUTED};margin-top:4px;line-height:1.5">${sub}</div></td></tr>` +
    `<tr><td style="padding:4px 20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" ` +
    `style="background:#ffffff;border:1px solid ${LINE};border-radius:10px;border-collapse:separate">${rows.join('')}</table></td></tr>`) : '';

  const hello = welcomeFreq === 'daily'
    ? `You're on the list. Each day new higher and degree apprenticeships appear on gov.uk, you'll get them by email that morning. Here's this week's list to start.`
    : welcomeFreq
    ? `You're on the list. Every Sunday you'll get new higher and degree apprenticeships and what's about to close. Here's this week's.`
    : `<b>${c.new_degree}</b> degree-level and <b>${c.new_higher}</b> higher apprenticeships went live on gov.uk this week.`;
  const foot = footer_(token, welcomeFreq === 'daily' ? 'daily' : 'weekly', MUTED);

  return `<!doctype html><html><body style="margin:0;padding:0;background:#f4eef7">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4eef7"><tr><td align="center" style="padding:20px 10px">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fbf8fc;border-radius:14px">` +
    `<tr><td style="background:#2a0f3c;border-radius:14px 14px 0 0;padding:26px 24px;${F}">` +
    `<div style="font-size:12px;font-weight:bold;color:#d6c3e2">${NAME}: the week's round-up</div>` +
    `<div style="font-size:26px;font-weight:bold;color:#ffffff;margin-top:6px;line-height:1.2">${long_(ed.date)}</div>` +
    `<div style="font-size:15px;color:#f7f0fa;margin-top:10px;line-height:1.55">${hello}</div></td></tr>` +
    block('Closing in the next 14 days', `The ${p.soon.length} soonest of ${p.soonAll}. Apply before the date, not on it.`, p.soon.map(role)) +
    block('New degree apprenticeships', `Level 6 and 7, posted this week. ${c.new_degree > SHOW ? `${SHOW} of ${c.new_degree} shown.` : ''}`, p.degree.map(role)) +
    block('Big-name employers', esc_(ed.tip || 'Most recruit on their own sites, so they don\'t appear on gov.uk.'), p.employers.map(emp)) +
    `<tr><td align="center" style="padding:24px 24px 6px"><a href="${web}" style="display:inline-block;background:${MAG};color:#ffffff;${F}` +
    `font-size:15px;font-weight:bold;text-decoration:none;padding:13px 26px;border-radius:999px">See all ${c.new_degree + c.new_higher} new roles</a></td></tr>` +
    `<tr><td align="center" style="padding:4px 24px 20px;${F}font-size:13px;color:${MUTED}">Got an online test coming up? ` +
    `<a href="${SITE}/practice/" style="color:${PLUM};font-weight:bold">Practise the games</a></td></tr>` +
    `<tr><td style="padding:18px 24px 26px;border-top:1px solid ${LINE};${F}font-size:12px;line-height:1.6;color:${MUTED}">` +
    `You signed up for ${NAME} on the BreakIn website. Roles come from gov.uk's Find an apprenticeship service; always check the advert before applying.<br>${foot}</td></tr>` +
    `</table></td></tr></table></body></html>`;
}

function emailText_(ed, token) {
  const c = ed.counts, p = picks_(ed);
  const line = r => `- ${r.title} (${r.employer}), Level ${r.level}, closes ${short_(r.closes)}\n  ${r.url}`;
  return [
    `${NAME}: the week's round-up, ${long_(ed.date)}`,
    `${c.new_degree} degree-level and ${c.new_higher} higher apprenticeships went live on gov.uk this week.`,
    '', 'CLOSING IN THE NEXT 14 DAYS', ...p.soon.map(line),
    '', 'NEW DEGREE APPRENTICESHIPS', ...p.degree.map(line),
    '', `See all new roles: ${SITE}/roles/?d=${ed.date}`,
    token ? `\nGet an email each day there are new roles instead: ${unsubUrl_(token, 'daily')}\nUnsubscribe: ${unsubUrl_(token)}` : '',
  ].join('\n');
}

/* The footer links: switch to the other choice, and unsubscribe. */
function footer_(token, freq, MUTED) {
  if (!token) return 'Switch and unsubscribe links go here';
  const other = freq === 'daily'
    ? `<a href="${unsubUrl_(token, 'weekly')}" style="color:${MUTED}">Sundays only instead</a>`
    : `<a href="${unsubUrl_(token, 'daily')}" style="color:${MUTED}">Get an email each day there are new roles</a>`;
  return `${other} &nbsp;·&nbsp; <a href="${unsubUrl_(token)}" style="color:${MUTED}">Unsubscribe</a>`;
}

/* ---------- The daily email: today's new roles, then a few closing in the next 3 days ---------- */

function sinceText_(ed) {
  if (!ed.since) return 'today';
  const gap = Math.round((parseDate_(ed.date) - parseDate_(ed.since)) / 864e5);
  return gap <= 1 ? 'since yesterday' : `since ${short_(ed.since)}`;
}

function dailySubject_(ed) {
  const n = ed.new_today.length, deg = ed.new_today.filter(r => r.level >= 6).length;
  return `${NAME}: ${n} new apprenticeship${n === 1 ? '' : 's'}${deg ? ` (${deg} degree)` : ''}, ${short_(ed.date)}`;
}

function dailyHtml_(ed, token) {
  const INK = '#1b1a3d', MUTED = '#5f5975', LINE = '#e8dfed', PLUM = '#4a1866', MAG = '#b01f58';
  const F = 'font-family:Arial,Helvetica,sans-serif;';
  const n = ed.new_today.length, shown = ed.new_today.slice(0, SHOW_DAILY);
  const soon = ed.closing_soon.filter(r => { const d = daysLeft_(r.closes); return d >= 0 && d <= 3; });
  const role = r => {
    const left = daysLeft_(r.closes);
    const when = left <= 7 ? `<b style="color:${MAG}">Closes ${short_(r.closes)}${left === 0 ? ' (today)' : ''}</b>` : `Closes ${short_(r.closes)}`;
    return `<tr><td style="padding:12px 16px;border-top:1px solid ${LINE};${F}">` +
      `<a href="${esc_(r.url)}" style="font-size:15px;font-weight:bold;line-height:1.35;color:${PLUM};text-decoration:none">${esc_(r.title)}</a>` +
      `<div style="font-size:13px;line-height:1.5;color:${INK};margin-top:2px">${esc_([r.employer, r.location].filter(Boolean).join(', '))}</div>` +
      `<div style="font-size:12px;line-height:1.5;color:${MUTED}">Level ${r.level}${r.level >= 6 ? ' (degree)' : ''}. ${when}</div></td></tr>`;
  };
  const block = (title, sub, rows) => rows.length ? (
    `<tr><td style="padding:22px 24px 8px;${F}"><div style="font-size:19px;font-weight:bold;color:${INK}">${title}</div>` +
    (sub ? `<div style="font-size:13px;color:${MUTED};margin-top:4px;line-height:1.5">${sub}</div>` : '') + `</td></tr>` +
    `<tr><td style="padding:4px 20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" ` +
    `style="background:#ffffff;border:1px solid ${LINE};border-radius:10px;border-collapse:separate">${rows.join('')}</table></td></tr>`) : '';
  return `<!doctype html><html><body style="margin:0;padding:0;background:#f4eef7">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4eef7"><tr><td align="center" style="padding:20px 10px">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fbf8fc;border-radius:14px">` +
    `<tr><td style="background:#2a0f3c;border-radius:14px 14px 0 0;padding:24px;${F}">` +
    `<div style="font-size:12px;font-weight:bold;color:#d6c3e2">${NAME}: new today</div>` +
    `<div style="font-size:24px;font-weight:bold;color:#ffffff;margin-top:6px;line-height:1.25">${n} new higher and degree apprenticeship${n === 1 ? '' : 's'} ${sinceText_(ed)}</div>` +
    `<div style="font-size:14px;color:#f7f0fa;margin-top:8px;line-height:1.55">${long_(ed.date)}. Degree roles first, then the biggest intakes. Apply early: many close before the date on the advert.</div></td></tr>` +
    block(n > SHOW_DAILY ? `The first ${SHOW_DAILY} of ${n}` : 'New on gov.uk', '', shown.map(role)) +
    block('Closing in the next 3 days', `${soon.length} role${soon.length === 1 ? '' : 's'}. Don't leave it to the last day.`, soon.slice(0, 5).map(role)) +
    `<tr><td align="center" style="padding:24px 24px 6px"><a href="${SITE}/roles/" style="display:inline-block;background:${MAG};color:#ffffff;${F}` +
    `font-size:15px;font-weight:bold;text-decoration:none;padding:13px 26px;border-radius:999px">See every role on BreakIn</a></td></tr>` +
    `<tr><td align="center" style="padding:4px 24px 20px;${F}font-size:13px;color:${MUTED}">Got an online test coming up? ` +
    `<a href="${SITE}/tests/" style="color:${PLUM};font-weight:bold">Practise the tests</a></td></tr>` +
    `<tr><td style="padding:18px 24px 26px;border-top:1px solid ${LINE};${F}font-size:12px;line-height:1.6;color:${MUTED}">` +
    `You get this because you chose an email each day there are new roles. No new roles, no email. Roles come from gov.uk's Find an apprenticeship service; always check the advert before applying.<br>${footer_(token, 'daily', MUTED)}</td></tr>` +
    `</table></td></tr></table></body></html>`;
}

function dailyText_(ed, token) {
  const line = r => `- ${r.title} (${r.employer}), Level ${r.level}, closes ${short_(r.closes)}\n  ${r.url}`;
  const soon = ed.closing_soon.filter(r => { const d = daysLeft_(r.closes); return d >= 0 && d <= 3; });
  return [
    `${NAME}: ${ed.new_today.length} new ${sinceText_(ed)}, ${long_(ed.date)}`,
    '', ...ed.new_today.slice(0, SHOW_DAILY).map(line),
    soon.length ? '\nCLOSING IN THE NEXT 3 DAYS' : '', ...soon.slice(0, 5).map(line),
    '', `See every role: ${SITE}/roles/`,
    token ? `\nSundays only instead: ${unsubUrl_(token, 'weekly')}\nUnsubscribe: ${unsubUrl_(token)}` : '',
  ].join('\n');
}
