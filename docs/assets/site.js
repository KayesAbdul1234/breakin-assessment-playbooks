/* Shared by every BreakIn page except the practice games (which carry their own copy).
   Theme toggle: the saved choice ('as-theme') is shared with the practice page. */
(() => {
  // Any button with data-theme-btn works too (the test room has one, as the page header is hidden during a test).
  const root = document.documentElement, BTN = '#themeBtn,[data-theme-btn]';
  try { const s = localStorage.getItem('as-theme'); if (s) root.setAttribute('data-theme', s); } catch (e) {}
  const sysDark = () => window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const curDark = () => { const t = root.getAttribute('data-theme'); return t ? t === 'dark' : sysDark(); };
  const sync = () => document.querySelectorAll(BTN).forEach(b => { b.textContent = curDark() ? 'Light' : 'Dark'; b.setAttribute('aria-label', curDark() ? 'Switch to light mode' : 'Switch to dark mode'); });
  sync();
  document.addEventListener('click', e => {
    if (!e.target.closest || !e.target.closest(BTN)) return;
    const nx = curDark() ? 'light' : 'dark';
    root.setAttribute('data-theme', nx);
    try { localStorage.setItem('as-theme', nx); } catch (e) {}
    sync();
  });
  window.BITheme = { sync };
})();

/* Helpers for pages that render role data */
window.BI = {
  // The Google Apps Script web app URL (newsletter/weekly-signup.gs, ends in /exec). It receives
  // BreakIn Roles sign-ups (called BreakIn Weekly until Dec 2026) and "share your experience" reports.
  // Until it's set, both forms stay hidden.
  formsEndpoint: 'https://script.google.com/macros/s/AKfycbzUMQOOV-kRDn01BT6Ws9ZXB0FzLYMF5HFVALkia8EnokB-AdurHk7f51RNanxiY7TZ/exec',
  esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
  today: () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); },
  date: s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); },
  daysLeft: s => Math.round((BI.date(s) - BI.today()) / 864e5),
  short: s => BI.date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
  long: s => BI.date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
  // "just now", "20 min ago", "3 hours ago", "yesterday", "4 days ago", then a date.
  ago: t => { const m = Math.round((Date.now() - new Date(t)) / 60000);
    return m < 2 ? 'just now' : m < 60 ? `${m} min ago` : m < 120 ? 'an hour ago' : m < 1440 ? `${Math.round(m / 60)} hours ago` : m < 2880 ? 'yesterday' : m < 10080 ? `${Math.round(m / 1440)} days ago` : 'on ' + new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); },
};

/* Forms post JSON to the Apps Script web app. On this Mac's preview (localhost) with no endpoint
   yet, forms show and pretend to work, saving nothing. */
BI.formsPreview = () => !BI.formsEndpoint && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
BI.formsReady = () => !!BI.formsEndpoint || BI.formsPreview();
BI.send = async payload => BI.formsPreview()
  ? new Promise(r => setTimeout(() => r({ ok: true, preview: true }), 600))
  : (await fetch(BI.formsEndpoint, { method: 'POST', body: JSON.stringify(payload) })).json();

/* BreakIn Roles sign-up: every <form data-signup>, with a daily / Sundays choice (name=freq) */
BI.initSignup = () => document.querySelectorAll('form[data-signup]').forEach(f => {
  if (!BI.formsReady() || f.dataset.ready) return;
  f.dataset.ready = '1';
  f.hidden = false;
  const input = f.querySelector('input[type=email]'), btn = f.querySelector('button'), note = f.querySelector('.su-note');
  const idle = note.textContent, label = btn.textContent;
  const say = (msg, err) => { note.textContent = msg; note.classList.toggle('err', !!err); };
  input.addEventListener('input', () => { if (note.classList.contains('err')) say(idle); input.removeAttribute('aria-invalid'); });
  f.addEventListener('submit', async ev => {
    ev.preventDefault();
    const email = input.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      input.setAttribute('aria-invalid', 'true'); input.focus();
      return say('That email doesn\'t look right. Check for a typo and try again.', true);
    }
    btn.disabled = true; btn.textContent = 'Signing you up…'; say(idle);
    try {
      const picked = f.querySelector('input[name=freq]:checked'), freq = picked ? picked.value : 'weekly';
      const out = await BI.send({ email, freq, source: f.dataset.signup, website: f.website.value });
      if (!out.ok) throw new Error(out.error || 'failed');
      const how = freq === 'daily' ? 'each day there are new roles' : 'every Sunday';
      const msg = out.already && out.changed ? ['Done, switched.', `BreakIn Roles now comes to ${BI.esc(email)} ${how}.`]
        : out.already ? ['You\'re already on the list.', `BreakIn Roles comes to ${BI.esc(email)} ${how}.`]
        : ['You\'re in.', `This week's list is on its way to ${BI.esc(email)}. Then it comes ${how}.`];
      f.classList.add('done');
      f.innerHTML = `<p class="su-done" role="status" tabindex="-1"><b>${msg[0]}</b> ${msg[1]}${out.preview ? ' <i>(Preview on this Mac: nothing was saved or sent.)</i>' : ''}</p>`;
      f.querySelector('.su-done').focus();
    } catch (e) {
      btn.disabled = false; btn.textContent = label;
      say('Couldn\'t sign you up just now. Check your connection and try again.', true);
    }
  });
});
BI.initSignup();
