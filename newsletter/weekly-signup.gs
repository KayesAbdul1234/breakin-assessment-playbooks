/**
 * BreakIn Weekly: sign-ups and the Sunday email.
 *
 * Runs as a Google Apps Script attached to a private Google Sheet in Kayes's account.
 * Nothing here is published: subscriber emails live only in that Sheet, and every
 * email is sent from Kayes's own Gmail.
 *
 *   - The website's "Get it every Sunday" form POSTs an email address here (doPost).
 *     The address is added to the Subscribers tab and gets a welcome email with this
 *     week's list straight away.
 *   - Sunday 09:00: a preview of this week's email goes to Kayes only (sendPreview).
 *   - Sunday 17:00: the email goes to every subscriber (sendWeekly), unless the
 *     Settings tab says HOLD.
 *   - Every email has a one-click unsubscribe link (doGet).
 *   - The employers page's "Share your experience" form POSTs here too (kind: 'experience').
 *     Each report goes into the Experiences tab and Kayes gets an email. Nothing from a report
 *     reaches the website until Kayes asks Claude to add it to employers/employers.json.
 *
 * The roles come from the live site's data/weekly/latest.json, which the GitHub Action
 * rebuilds every Sunday at 07:00 UTC. Setup steps: newsletter/CLAUDE.md.
 */

const SITE = 'https://breakin-practice.vercel.app';
const MAX_WELCOMES_PER_DAY = 40;   // keeps a burst of fake sign-ups from using up the Gmail quota
const SHOW = 8;                    // roles per section in the email; the website has the full list
const MAX_REPORTS_PER_DAY = 30;    // experience reports; more than this in a day is almost certainly spam

/* ---------- One-time setup: run this once from the editor ---------- */

function setup() {
  const ss = SpreadsheetApp.getActive();
  const subs = ss.getSheetByName('Subscribers') || ss.insertSheet('Subscribers');
  if (subs.getLastRow() === 0) {
    subs.appendRow(['Email', 'Joined', 'Status', 'Source', 'Token']);
    subs.setFrozenRows(1);
  }
  experiencesSheet_();
  const set = ss.getSheetByName('Settings') || ss.insertSheet('Settings');
  if (set.getLastRow() === 0) {
    set.getRange('A1:B3').setValues([
      ['This week', ''],
      ['Last edition sent', ''],
      ['How it works', 'Type HOLD in B1 to stop this Sunday\'s email. It clears itself after Sunday.'],
    ]);
  }
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sendPreview').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(9).create();
  ScriptApp.newTrigger('sendWeekly').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(17).create();
}

/* ---------- Website form ---------- */

function doPost(e) {
  let body = {};
  try { body = JSON.parse(e.postData.contents); } catch (err) { body = e.parameter || {}; }
  const email = String(body.email || '').trim().toLowerCase();
  const source = String(body.source || '').slice(0, 20);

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
        if (rows[i][2] === 'active') return json_({ ok: true, already: true });
        sheet.getRange(i + 1, 3).setValue('active');                  // rejoining after unsubscribing
        welcome_(email, rows[i][4]);
        return json_({ ok: true });
      }
    }
    const token = Utilities.getUuid();
    sheet.appendRow([email, new Date(), 'active', source, token]);
    welcome_(email, token);
    return json_({ ok: true });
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
     '\nIt\'s in the Experiences tab of the BreakIn Weekly subscribers sheet. Nothing goes on the website until you ask Claude to add it.'
    ].filter(Boolean).join('\n'), { name: 'BreakIn' });
  return json_({ ok: true });
}

/* ---------- Unsubscribe link ---------- */

function doGet(e) {
  const token = e && e.parameter && e.parameter.u;
  let done = false;
  if (token) {
    const sheet = subsSheet_();
    const rows = sheet.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) {
      if (rows[i][4] === token) { sheet.getRange(i + 1, 3).setValue('unsubscribed'); done = true; break; }
    }
  }
  const msg = done
    ? '<h1>You\'re unsubscribed</h1><p>You won\'t get BreakIn Weekly any more. If you change your mind, sign up again on the website.</p>'
    : '<h1>Link not recognised</h1><p>This unsubscribe link didn\'t match anyone on the list. Reply to any BreakIn Weekly email and Kayes will take you off by hand.</p>';
  return HtmlService.createHtmlOutput(
    `<div style="font-family:Arial,sans-serif;max-width:480px;margin:60px auto;padding:0 20px;color:#1b1a3d;line-height:1.6">${msg}` +
    `<p><a href="${SITE}/" style="color:#4a1866;font-weight:bold">Go to BreakIn</a></p></div>`
  ).setTitle('BreakIn Weekly');
}

/* ---------- Sunday ---------- */

function sendPreview() {
  const ed = latest_();
  const owner = Session.getEffectiveUser().getEmail();
  const n = activeSubscribers_().length;
  if (!fresh_(ed)) {
    MailApp.sendEmail(owner, 'BreakIn Weekly: no new edition this week',
      `The newest edition on the site is dated ${ed.date}, so nothing will go out at 17:00. ` +
      'Check the GitHub Action (Actions tab, "BreakIn Weekly") and run it again if it failed.');
    return;
  }
  const note = `<div style="font-family:Arial,sans-serif;font-size:13px;background:#fff4d6;color:#5c3b00;padding:12px 16px;border-radius:8px;margin:0 0 16px">` +
    `<b>Preview, only you got this.</b> It goes to ${n} subscriber${n === 1 ? '' : 's'} at 17:00. ` +
    `To stop it, type HOLD in cell B1 of the Settings tab.</div>`;
  MailApp.sendEmail({ to: owner, subject: '[Preview] ' + subject_(ed), htmlBody: note + emailHtml_(ed, null, false), body: emailText_(ed, null), name: 'BreakIn Weekly' });
}

function sendWeekly() {
  const set = SpreadsheetApp.getActive().getSheetByName('Settings');
  const hold = String(set.getRange('B1').getValue()).trim().toUpperCase() === 'HOLD';
  const ed = latest_();
  if (hold) { set.getRange('B1').setValue(''); return; }               // skip this week, then clear the hold
  if (!fresh_(ed) || set.getRange('B2').getValue() === ed.date) return; // nothing new, or already sent

  const people = activeSubscribers_();
  if (MailApp.getRemainingDailyQuota() < people.length) {
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'BreakIn Weekly was NOT sent',
      `Gmail allows ${MailApp.getRemainingDailyQuota()} more emails today but there are ${people.length} subscribers. ` +
      'Time to move the list to an email service (MailerLite or Kit).');
    return;
  }
  people.forEach(p => {
    MailApp.sendEmail({ to: p.email, subject: subject_(ed), htmlBody: emailHtml_(ed, p.token, false), body: emailText_(ed, p.token), name: 'BreakIn Weekly' });
  });
  set.getRange('B2').setValue(ed.date);
}

/* ---------- Helpers ---------- */

function welcome_(email, token) {
  const cache = CacheService.getScriptCache();
  const key = 'welcomes-' + Utilities.formatDate(new Date(), 'Europe/London', 'yyyy-MM-dd');
  const sent = Number(cache.get(key) || 0);
  if (sent >= MAX_WELCOMES_PER_DAY) return;                            // still subscribed; they get Sunday's email
  cache.put(key, String(sent + 1), 21600);
  let ed = null;
  try { ed = latest_(); } catch (err) { /* site unreachable: send a plain welcome */ }
  const html = ed
    ? emailHtml_(ed, token, true)
    : `<p style="font-family:Arial,sans-serif">You're on BreakIn Weekly. Your first list arrives on Sunday.</p>`;
  MailApp.sendEmail({ to: email, subject: 'You\'re on BreakIn Weekly: here\'s this week\'s list', htmlBody: html,
    body: ed ? emailText_(ed, token) : 'You\'re on BreakIn Weekly. Your first list arrives on Sunday.', name: 'BreakIn Weekly' });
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

function unsubUrl_(token) {
  const base = PropertiesService.getScriptProperties().getProperty('url') || ScriptApp.getService().getUrl();
  return `${base}?u=${encodeURIComponent(token)}`;
}

function subsSheet_() { return SpreadsheetApp.getActive().getSheetByName('Subscribers'); }

function activeSubscribers_() {
  return subsSheet_().getDataRange().getValues().slice(1)
    .filter(r => r[2] === 'active' && r[0])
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
  return `BreakIn Weekly: ${c.new_degree + c.new_higher} new roles, ${long_(ed.date)}`;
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
function emailHtml_(ed, token, isWelcome) {
  const INK = '#1b1a3d', MUTED = '#5f5975', LINE = '#e8dfed', PLUM = '#4a1866', MAG = '#b01f58';
  const F = 'font-family:Arial,Helvetica,sans-serif;';
  const c = ed.counts, p = picks_(ed), web = `${SITE}/weekly/?d=${ed.date}`;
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

  const hello = isWelcome
    ? `You're on the list. Every Sunday you'll get new higher and degree apprenticeships and what's about to close. Here's this week's.`
    : `<b>${c.new_degree}</b> degree-level and <b>${c.new_higher}</b> higher apprenticeships went live on gov.uk this week.`;
  const unsub = token ? `<a href="${unsubUrl_(token)}" style="color:${MUTED}">Unsubscribe</a>` : 'Unsubscribe link goes here';

  return `<!doctype html><html><body style="margin:0;padding:0;background:#f4eef7">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4eef7"><tr><td align="center" style="padding:20px 10px">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fbf8fc;border-radius:14px">` +
    `<tr><td style="background:#2a0f3c;border-radius:14px 14px 0 0;padding:26px 24px;${F}">` +
    `<div style="font-size:12px;font-weight:bold;color:#d6c3e2">BreakIn Weekly</div>` +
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
    `You signed up for BreakIn Weekly on the BreakIn website. Roles come from gov.uk's Find an apprenticeship service; always check the advert before applying. ${unsub}</td></tr>` +
    `</table></td></tr></table></body></html>`;
}

function emailText_(ed, token) {
  const c = ed.counts, p = picks_(ed);
  const line = r => `- ${r.title} (${r.employer}), Level ${r.level}, closes ${short_(r.closes)}\n  ${r.url}`;
  return [
    `BreakIn Weekly, ${long_(ed.date)}`,
    `${c.new_degree} degree-level and ${c.new_higher} higher apprenticeships went live on gov.uk this week.`,
    '', 'CLOSING IN THE NEXT 14 DAYS', ...p.soon.map(line),
    '', 'NEW DEGREE APPRENTICESHIPS', ...p.degree.map(line),
    '', `See all new roles: ${SITE}/weekly/?d=${ed.date}`,
    token ? `\nUnsubscribe: ${unsubUrl_(token)}` : '',
  ].join('\n');
}
