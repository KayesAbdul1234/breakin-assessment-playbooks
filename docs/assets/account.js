/* BreakIn accounts (accounts/CLAUDE.md). Loaded on every page, after site.js and before the page's own script.
   - Sign-in: email + a one-time code (Supabase Auth). Talks to Supabase with plain fetch: no library, no npm.
   - Never required: every page works signed out and keeps saving on the device, as before.
   - Signed in, the device's saved progress (the storage names in KEYS) is mirrored to the account, one row per
     name in the `progress` table, and every finished test or game is added to `attempts` with its report.
     A save that fails waits in an outbox and is retried, so a result is never lost.
   - Only the public (publishable) key is here. It is safe only because of row-level security (schema.sql). */
(() => {
  const CFG = { url: 'https://ivrlzrzimsciqbjfajwf.supabase.co', key: 'sb_publishable_Hqpc1dT0PXEbqe17HNWzjg_bqsRtkLJ' };
  // Storage names mirrored to the account. Each becomes a row in `progress` (key = the name).
  const KEYS = ['bt-hist', 'bt-mistakes', 'bt-level', 'bt-extra', 'bt-sjt-seen', 'bi-resume',
    'breakin-as-progress-v1', 'breakin-as-mock-v1', 'breakin-as-report-v1'];
  const SKEY = 'bi-session', MKEY = 'bi-sync', AKEY = 'bi-attempts', OKEY = 'bi-outbox', NKEY = 'bi-name';
  const ROOT = new URL('..', document.currentScript ? document.currentScript.src : location.href).href; // the site root
  const ls = window.localStorage;
  const rawSet = Storage.prototype.setItem, rawRemove = Storage.prototype.removeItem;
  const read = (k, d) => { try { const v = ls.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const write = (k, v) => { try { rawSet.call(ls, k, JSON.stringify(v)); } catch (e) {} };
  const drop = k => { try { rawRemove.call(ls, k); } catch (e) {} };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const newId = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  const listeners = new Set(), emit = () => { listeners.forEach(f => { try { f(api.state()); } catch (e) {} }); window.dispatchEvent(new CustomEvent('bi:account')); };

  /* ---------- Watch the device's saves ----------
     The pages save with localStorage as they always have. Writing one of KEYS stamps when it changed and,
     when signed in, sends it to the account a moment later. */
  const meta = () => read(MKEY, {});
  let quiet = false;
  function touched(k) { if (quiet) return; const m = meta(); m[k] = Date.now(); write(MKEY, m); if (session()) schedulePush(k); }
  Storage.prototype.setItem = function (k, v) { rawSet.call(this, k, v); if (this === ls && KEYS.includes(k)) touched(k); };
  Storage.prototype.removeItem = function (k) { rawRemove.call(this, k); if (this === ls && KEYS.includes(k)) touched(k); };

  /* ---------- Talking to Supabase ---------- */
  const session = () => read(SKEY, null);
  async function call(method, path, body, { auth = true, prefer } = {}) {
    const h = { apikey: CFG.key, 'Content-Type': 'application/json' };
    if (auth) { const t = await token(); if (!t) throw Object.assign(new Error('signed out'), { status: 401 }); h.Authorization = 'Bearer ' + t; }
    if (prefer) h.Prefer = prefer;
    const r = await fetch(CFG.url + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await r.text(); let data = null; try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
    if (!r.ok) throw Object.assign(new Error((data && (data.msg || data.message || data.error_description)) || 'request failed'), { status: r.status, data });
    return data;
  }
  function keep(s) {   // store a session from /verify or /token
    if (!s || !s.access_token) return null;
    const v = { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at || Math.floor(Date.now() / 1000) + (s.expires_in || 3600),
      user: { id: s.user.id, email: s.user.email, created_at: s.user.created_at } };
    write(SKEY, v); return v;
  }
  let refreshing = null;
  async function token() {
    const s = session(); if (!s) return null;
    if (s.expires_at * 1000 - 60000 > Date.now()) return s.access_token;
    if (!refreshing) refreshing = (async () => {
      try { return keep(await call('POST', '/auth/v1/token?grant_type=refresh_token', { refresh_token: s.refresh_token }, { auth: false })).access_token; }
      catch (e) {
        const now = session();   // another tab may have refreshed it first
        if (now && now.refresh_token !== s.refresh_token) return now.access_token;
        if (e.status >= 400 && e.status < 500) { drop(SKEY); emit(); }   // the sign-in ended: back to signed out, device data kept
        return null;
      } finally { setTimeout(() => { refreshing = null; }, 0); }
    })();
    return refreshing;
  }

  /* ---------- Progress: device <-> account ---------- */
  const pending = new Set(); let pushTimer = null;
  function schedulePush(k) { pending.add(k); clearTimeout(pushTimer); pushTimer = setTimeout(flushPush, 1200); }
  function valueOf(k) {
    let v = read(k, null);
    // The mock keeps a small picture of each mistake. If that makes it too big to store, send it without them.
    if (v && k === 'breakin-as-mock-v1' && JSON.stringify(v).length > 120000) {
      v = JSON.parse(JSON.stringify(v)); [v.run, v.last].forEach(r => r && Object.values(r.res || {}).forEach(x => (x.mistakes || []).forEach(m => delete m.v)));
    }
    return v;
  }
  async function flushPush() {
    const keys = [...pending]; pending.clear(); if (!keys.length || !session()) return;
    const m = meta(), rows = keys.map(k => ({ key: k, data: { v: valueOf(k), t: m[k] || Date.now() } })).filter(r => JSON.stringify(r.data).length < 400000);
    try { await call('POST', '/rest/v1/progress?on_conflict=user_id,key', rows, { prefer: 'resolution=merge-duplicates,return=minimal' }); setStatus('saved'); }
    catch (e) { keys.forEach(k => pending.add(k)); setStatus('offline'); }
  }
  // Pull the account's copy; newer than the device's wins. Returns true if anything on the device changed.
  async function pull() {
    const rows = await call('GET', '/rest/v1/progress?select=key,data');
    const m = meta(); let changed = false; const seen = new Set();
    for (const r of rows || []) {
      if (!KEYS.includes(r.key)) continue; seen.add(r.key);
      const t = (r.data && r.data.t) || 0;
      if (t > (m[r.key] || 0)) { quiet = true; if (r.data.v == null) drop(r.key); else write(r.key, r.data.v); quiet = false; m[r.key] = t; changed = true; }
      else if (t < (m[r.key] || 0)) pending.add(r.key);
    }
    KEYS.forEach(k => { if (!seen.has(k) && ls.getItem(k) != null) pending.add(k); });
    write(MKEY, m); if (pending.size) flushPush();
    return changed;
  }
  // At sign-in: combine what's here with what's in the account, so nothing is lost either way.
  const MERGE = {
    'bt-hist': (a, b) => { const o = { ...b }; for (const k in a) o[k] = [...(a[k] || []), ...(b[k] || [])].filter((x, i, l) => l.findIndex(y => y.date === x.date) === i).sort((x, y) => y.date - x.date).slice(0, 5); return o; },
    'bt-mistakes': (a, b) => { const o = {}; ['num', 'sjt'].forEach(t => { o[t] = [...(a[t] || []), ...(b[t] || [])].filter((x, i, l) => l.findIndex(y => y.id === x.id) === i).sort((x, y) => (y.at || 0) - (x.at || 0)).slice(0, 60); }); return o; },
    'bt-sjt-seen': (a, b) => [...new Set([...(a || []), ...(b || [])])],
    'breakin-as-progress-v1': (a, b) => { const o = { ...b }; for (const id in a) { const p = a[id], q = b[id] || { plays: [] };
      o[id] = { ...q, ...p, ready: !!(p.ready || q.ready), plays: [...(q.plays || []), ...(p.plays || [])].filter((x, i, l) => l.findIndex(y => y.t === x.t && y.m === x.m) === i).sort((x, y) => x.t - y.t).slice(-30) }; } return o; },
  };
  async function importDevice() {
    const rows = await call('GET', '/rest/v1/progress?select=key,data'), remote = {}; (rows || []).forEach(r => remote[r.key] = r.data || {});
    const m = meta(), now = Date.now();
    quiet = true;
    KEYS.forEach(k => {
      const here = read(k, null), there = remote[k];
      if (here == null && !there) return;
      let v;
      if (here != null && there && there.v != null && MERGE[k]) v = MERGE[k](here, there.v);
      else if (here != null && there && there.v != null) v = (m[k] || 0) >= (there.t || 0) ? here : there.v;
      else v = here != null ? here : there.v;
      if (v == null) drop(k); else write(k, v);
      m[k] = now; pending.add(k);
    });
    quiet = false; write(MKEY, m);
    // Results taken on this device before signing in go to the account too (their ids stop any doubling up).
    const out = read(OKEY, []), have = new Set(out.map(a => a.client_id));
    read(AKEY, []).forEach(a => { if (!have.has(a.client_id)) out.push(a); }); write(OKEY, out);
    await flushPush(); await flushOutbox();
  }

  /* ---------- Finished tests and games ---------- */
  function attempt(a) {
    const rec = { client_id: newId(), test: a.test, mode: a.mode, level: a.level || null,
      score: Number.isFinite(a.score) && a.score >= 0 && a.score <= 100 ? Math.round(a.score * 100) / 100 : null,
      score_text: a.score_text ? String(a.score_text).slice(0, 40) : null, report: a.report || {}, taken_at: new Date().toISOString() };
    const list = read(AKEY, []); list.unshift(rec); write(AKEY, list.slice(0, 25));
    if (session()) { const out = read(OKEY, []); out.push(rec); write(OKEY, out); flushOutbox(); }
    return rec.client_id;
  }
  let flushing = false;
  async function flushOutbox() {
    if (flushing || !session()) return; flushing = true;
    try {
      let out = read(OKEY, []);
      for (const rec of out.slice()) {
        try { await call('POST', '/rest/v1/attempts?on_conflict=user_id,client_id', rec, { prefer: 'resolution=ignore-duplicates,return=minimal' }); }
        catch (e) { if (!e.status || e.status >= 500 || e.status === 401 || e.status === 429) { setStatus('offline'); break; } console.warn('BreakIn: a result could not be saved and was dropped', e.status, e.data); }
        out = read(OKEY, []).filter(x => x.client_id !== rec.client_id); write(OKEY, out);
      }
      if (!read(OKEY, []).length) setStatus('saved');
    } finally { flushing = false; }
  }
  async function attempts() {   // newest first: the account's (when signed in) plus anything not yet sent
    const local = read(AKEY, []), out = read(OKEY, []);
    if (!session()) return local.map(a => ({ ...a, here: true }));
    try {
      const rows = await call('GET', '/rest/v1/attempts?select=client_id,test,mode,level,score,score_text,taken_at,report&order=taken_at.desc&limit=300');
      const ids = new Set(rows.map(r => r.client_id));
      return [...out.filter(a => !ids.has(a.client_id)), ...rows].sort((a, b) => b.taken_at.localeCompare(a.taken_at));
    } catch (e) { return local.map(a => ({ ...a, here: true })); }
  }
  async function report(cid) {
    const here = [...read(OKEY, []), ...read(AKEY, [])].find(a => a.client_id === cid); if (here) return here;
    if (!session()) return null;
    try { const r = await call('GET', `/rest/v1/attempts?select=client_id,test,mode,level,score,score_text,taken_at,report&client_id=eq.${encodeURIComponent(cid)}`); return r[0] || null; } catch (e) { return null; }
  }

  /* ---------- Signing in and out ---------- */
  async function sendCode(email) { await call('POST', '/auth/v1/otp', { email, create_user: true }, { auth: false }); }
  async function verify(email, code) {
    const s = keep(await call('POST', '/auth/v1/verify', { type: 'email', email, token: code }, { auth: false }));
    if (!s) throw new Error('no session');
    // Every sign-in combines the device with the account (not "newest wins"), so practice done while signed out is kept.
    try { await importDevice(); } catch (e) {}
    await loadName(); emit(); window.dispatchEvent(new CustomEvent('bi:sync'));
    return s;
  }
  async function loadName() {
    const s = session(); if (!s) return null;
    try { const r = await call('GET', `/rest/v1/profiles?select=first_name&id=eq.${s.user.id}`); const n = (r[0] && r[0].first_name) || ''; write(NKEY, n); return n; } catch (e) { return read(NKEY, ''); }
  }
  async function setName(name) {
    const s = session(); if (!s) return;
    name = String(name || '').trim().slice(0, 40) || null;
    await call('PATCH', `/rest/v1/profiles?id=eq.${s.user.id}`, { first_name: name }, { prefer: 'return=minimal' });
    write(NKEY, name || ''); emit();
  }
  // Signing out takes this student's saved progress off the device too (it stays in their account), so the
  // next person on a shared computer starts fresh. Anything not yet sent goes first.
  async function signOut({ force = false } = {}) {
    if (session()) { await flushPush(); await flushOutbox(); }
    if (!force && (read(OKEY, []).length || pending.size)) return { unsaved: true };
    const s = session();
    if (s) { try { await fetch(CFG.url + '/auth/v1/logout', { method: 'POST', headers: { apikey: CFG.key, Authorization: 'Bearer ' + s.access_token } }); } catch (e) {} }
    clearDevice(); emit(); window.dispatchEvent(new CustomEvent('bi:sync'));
    return { ok: true };
  }
  function clearDevice() { quiet = true; [...KEYS, SKEY, MKEY, AKEY, OKEY, NKEY].forEach(drop); quiet = false; }
  async function deleteAccount() { await call('POST', '/rest/v1/rpc/delete_my_account', {}); clearDevice(); emit(); window.dispatchEvent(new CustomEvent('bi:sync')); }

  /* ---------- Look ----------
     Self-contained styles (the practice page has its own copy of the tokens, without breakin.css), using the
     shared tokens with fallbacks. */
  const css = `
  .bi-acct{appearance:none;display:inline-flex;align-items:center;gap:8px;font:700 13px/1 var(--f-body,system-ui);color:#fff;background:var(--btn,#4a1866);border:0;border-radius:999px;padding:9px 15px;cursor:pointer;text-decoration:none;box-shadow:0 6px 16px -8px rgba(216,46,110,.6);transition:transform .3s var(--spring,ease)}
  .bi-acct:active{transform:scale(.96)}
  @media (hover:hover) and (pointer:fine){.bi-acct:hover{transform:translateY(-1px)}}
  /* The initial. Written as .topbar .nav a.bi-me so the nav's own link styles (muted text, padding, a white fill on
     the current page) can't override it: white letter on a plum-to-magenta disc, at least 5.5:1 contrast. */
  .topbar .nav a.bi-me,.topbar .nav a.bi-me:hover,.topbar .nav a.bi-me[aria-current="page"]{display:inline-grid;place-items:center;width:38px;height:38px;padding:0;border-radius:50%;
    background:linear-gradient(135deg,#5a1f7a 0%,#8a2585 55%,#b8236a 100%);color:#fff;font:800 16px/1 var(--f-display,system-ui);text-decoration:none;
    box-shadow:0 0 0 2px var(--bg,#fff),0 0 0 3.5px color-mix(in srgb,var(--magenta,#d82e6e) 45%,transparent),0 6px 14px -6px rgba(74,24,102,.55);transition:transform .3s var(--spring,ease);flex:none}
  .topbar .nav a.bi-me:active{transform:scale(.94);opacity:1}
  .topbar .nav a.bi-me[aria-current="page"]{box-shadow:0 0 0 2px var(--bg,#fff),0 0 0 4.5px var(--magenta,#d82e6e)}
  @media (hover:hover) and (pointer:fine){.topbar .nav a.bi-me:hover{transform:translateY(-1px)}}
  .bi-me .vh,.bi-sheet .vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap}
  .bi-sheet{border:0;padding:0;margin:auto;width:min(440px,calc(100vw - 32px));max-height:calc(100dvh - 32px);border-radius:28px;background:var(--surface,#fff);color:var(--ink,#1b1a3d);box-shadow:0 2px 4px rgba(0,0,0,.06),0 24px 60px -20px rgba(42,15,60,.45),0 50px 120px -50px rgba(216,46,110,.4);overflow:auto;overscroll-behavior:contain}
  .bi-sheet::backdrop{background:rgba(27,10,38,.48);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
  .bi-sheet[open]{animation:biIn .42s var(--spring,cubic-bezier(.34,1.56,.64,1))}
  .bi-sheet[open]::backdrop{animation:biFade .3s ease}
  @keyframes biIn{from{opacity:0;transform:translateY(14px) scale(.96)}to{opacity:1;transform:none}}
  @keyframes biFade{from{opacity:0}to{opacity:1}}
  .bi-in{position:relative;padding:36px 32px 30px}
  .bi-x{position:absolute;top:14px;right:14px;appearance:none;width:40px;height:40px;border-radius:50%;border:0;background:var(--surface-2,#f4eef7);color:var(--muted,#5f5975);cursor:pointer;display:grid;place-items:center;transition:transform .25s var(--spring,ease)}
  .bi-x:hover{color:var(--ink,#1b1a3d)} .bi-x:active{transform:scale(.92)}
  .bi-x svg{width:14px;height:14px;stroke:currentColor;stroke-width:2.2;stroke-linecap:round}
  .bi-badge{width:52px;height:52px;border-radius:16px;display:grid;place-items:center;background:var(--surface-2,#f4eef7);margin-bottom:22px}
  .bi-badge i{width:34px;height:34px;background:url(${ROOT}assets/emblem.png) center/contain no-repeat}
  .bi-badge.ok{background:color-mix(in srgb,var(--good,#1c7a4d) 14%,transparent);color:var(--good,#1c7a4d)}
  .bi-badge.ok svg{width:26px;height:26px;stroke:currentColor;stroke-width:2.6;fill:none;stroke-linecap:round;stroke-linejoin:round}
  .bi-sheet h2{font:800 27px/1.1 var(--f-display,system-ui);letter-spacing:-.03em;margin:0;color:var(--ink,#1b1a3d);text-wrap:balance}
  .bi-sheet .bi-lead{margin:10px 0 0;color:var(--muted,#5f5975);font:400 15.5px/1.6 var(--f-body,system-ui);text-wrap:pretty}
  .bi-sheet .bi-lead b{color:var(--ink,#1b1a3d);font-weight:700;word-break:break-all}
  .bi-form{margin-top:24px;display:grid;gap:12px}
  .bi-form label{font:700 13.5px var(--f-body,system-ui);color:var(--ink,#1b1a3d)}
  .bi-field{width:100%;font:500 17px/1.2 var(--f-body,system-ui);color:var(--ink,#1b1a3d);background:var(--bg,#fbf8fc);border:1.5px solid var(--line,#e8dfed);border-radius:14px;padding:15px 16px;outline:none;transition:border-color .2s ease,box-shadow .2s ease;min-height:54px}
  .bi-field:focus{border-color:var(--magenta,#d82e6e);box-shadow:0 0 0 4px color-mix(in srgb,var(--magenta,#d82e6e) 16%,transparent)}
  .bi-field[aria-invalid="true"]{border-color:#c0392b}
  .bi-code{font:700 30px/1 var(--f-display,system-ui);letter-spacing:.32em;text-align:center;font-variant-numeric:tabular-nums;padding:16px 8px 16px calc(8px + .32em)}
  .bi-code::placeholder{color:var(--line,#e8dfed);letter-spacing:.32em}
  .bi-go{appearance:none;width:100%;min-height:54px;border:0;border-radius:14px;background:var(--btn,#4a1866);color:#fff;font:700 16px var(--f-body,system-ui);cursor:pointer;margin-top:4px;box-shadow:0 1px 0 rgba(255,255,255,.18) inset,0 10px 24px -10px rgba(216,46,110,.6);transition:transform .3s var(--spring,ease),opacity .2s ease}
  .bi-go:active{transform:scale(.98)} .bi-go:disabled{opacity:.6;cursor:progress}
  .bi-err{margin:0;font:600 14px/1.5 var(--f-body,system-ui);color:#c0392b}
  :root[data-theme="dark"] .bi-err{color:#ff8a7a}
  .bi-err:empty{display:none}
  .bi-fine{margin:18px 0 0;font:400 13px/1.55 var(--f-body,system-ui);color:var(--muted,#5f5975)}
  .bi-fine a{color:var(--accent-ink,#4a1866);font-weight:600}
  .bi-links{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:16px}
  .bi-link{appearance:none;background:none;border:0;padding:6px 0;font:600 14px var(--f-body,system-ui);color:var(--accent-ink,#4a1866);cursor:pointer;text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:1px}
  .bi-link:disabled{color:var(--muted,#5f5975);text-decoration:none;cursor:default}
  .bi-skip{display:block;margin:12px auto 0}
  .bi-toast{position:fixed;left:50%;bottom:calc(20px + env(safe-area-inset-bottom,0px));transform:translate(-50%,20px);opacity:0;z-index:50;background:var(--ink,#1b1a3d);color:var(--bg,#fff);font:600 14px var(--f-body,system-ui);padding:11px 18px;border-radius:999px;box-shadow:0 12px 30px -10px rgba(0,0,0,.5);transition:opacity .25s ease,transform .4s var(--spring,ease);pointer-events:none;white-space:nowrap}
  .bi-toast.on{opacity:1;transform:translate(-50%,0)}
  @media (max-width:560px){
    .bi-sheet{width:100vw;max-width:100vw;margin:auto 0 0;border-radius:28px 28px 0 0;max-height:92dvh}
    .bi-sheet[open]{animation:biUp .46s cubic-bezier(.23,1,.32,1)}
    @keyframes biUp{from{transform:translateY(100%)}to{transform:none}}
    .bi-in{padding:30px 22px calc(26px + env(safe-area-inset-bottom,0px))}
    .bi-in::before{content:"";position:absolute;top:10px;left:50%;width:40px;height:5px;margin-left:-20px;border-radius:9px;background:var(--line,#e8dfed)}
    .bi-sheet h2{font-size:25px}
    .bi-acct{padding:8px 13px}
  }
  @media (prefers-reduced-motion:reduce){.bi-sheet[open],.bi-sheet[open]::backdrop{animation:biFade .2s ease}.bi-toast{transition:opacity .2s ease}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  /* ---------- The button at the top of every page ---------- */
  const initial = () => { const n = read(NKEY, ''), s = session(); return ((n || (s && s.user.email) || '?').trim()[0] || '?').toUpperCase(); };
  function renderButtons() {
    const s = session(), here = location.pathname.replace(/\/index\.html$/, '/').endsWith('/account/');
    document.querySelectorAll('.topbar .nav').forEach(nav => {
      let b = nav.querySelector('[data-bi-acct]'); if (b) b.remove();
      if (s) { b = document.createElement('a'); b.className = 'bi-me'; b.href = ROOT + 'account/'; b.title = 'Your progress';
        if (here) b.setAttribute('aria-current', 'page');
        b.innerHTML = `<span aria-hidden="true">${esc(initial())}</span><span class="vh">Your progress</span>`; }
      else { b = document.createElement('button'); b.type = 'button'; b.className = 'bi-acct'; b.textContent = 'Sign in'; b.dataset.biSignin = ''; }
      b.dataset.biAcct = ''; nav.appendChild(b);
    });
  }

  /* ---------- The sign-in sheet ---------- */
  let dlg = null, email = '', resendAt = 0, resendTimer = null;
  const X = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12"/></svg>';
  function sheet() {
    if (dlg) return dlg;
    dlg = document.createElement('dialog'); dlg.className = 'bi-sheet'; dlg.setAttribute('aria-labelledby', 'biH');
    document.body.appendChild(dlg);
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); });   // a tap outside the card
    dlg.addEventListener('close', () => { clearInterval(resendTimer); document.documentElement.style.overflow = ''; pend(null); });
    return dlg;
  }
  function close() { if (dlg && dlg.open) dlg.close(); }
  // Waiting for a code: kept for 10 minutes in this tab, so a phone reloading the page while the student is in their
  // email app opens the code step again instead of starting over.
  function pend(v) { try { v ? sessionStorage.setItem('bi-pending', JSON.stringify(v)) : sessionStorage.removeItem('bi-pending'); } catch (e) {} }
  function pending0() { try { const p = JSON.parse(sessionStorage.getItem('bi-pending') || 'null'); return p && Date.now() - p.at < 600000 ? p : null; } catch (e) { return null; } }
  function open(opts = {}) {
    if (session()) { location.href = ROOT + 'account/'; return; }
    sheet(); stepEmail(opts);
    if (!dlg.open) { dlg.showModal(); document.documentElement.style.overflow = 'hidden'; }
  }
  function frame(inner) { dlg.innerHTML = `<div class="bi-in"><button class="bi-x" type="button" aria-label="Close">${X}</button>${inner}</div>`; dlg.querySelector('.bi-x').onclick = close; }
  function stepEmail(opts = {}) {
    frame(`<div class="bi-badge" aria-hidden="true"><i></i></div>
      <h2 id="biH">${esc(opts.title || 'Keep your progress')}</h2>
      <p class="bi-lead">${esc(opts.lead || 'Sign in and every result, report and mistake is saved to your account, on your phone and your laptop.')}</p>
      <form class="bi-form" novalidate>
        <label for="biEmail">Email</label>
        <input class="bi-field" id="biEmail" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" placeholder="you@example.com" value="${esc(email)}" required>
        <p class="bi-err" id="biErr" role="alert"></p>
        <button class="bi-go" type="submit">Email me a code</button>
      </form>
      <p class="bi-fine">No password. Every test and game still works without signing in. <a href="${ROOT}privacy/">What we keep</a></p>`);
    const f = dlg.querySelector('form'), inp = f.querySelector('input'), err = f.querySelector('#biErr'), go = f.querySelector('.bi-go');
    inp.addEventListener('input', () => { inp.removeAttribute('aria-invalid'); err.textContent = ''; });
    f.onsubmit = async e => {
      e.preventDefault(); const v = inp.value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { inp.setAttribute('aria-invalid', 'true'); err.textContent = 'That email doesn\'t look right. Check for a typo.'; inp.focus(); return; }
      go.disabled = true; go.textContent = 'Sending…';
      try { await sendCode(v); email = v; resendAt = Date.now() + 60000; pend({ email, at: Date.now(), resendAt }); stepCode(); }
      catch (x) { go.disabled = false; go.textContent = 'Email me a code';
        err.textContent = x.status === 429 ? 'Too many codes asked for just now. Wait a minute, then try again.' : !x.status ? 'No connection. Check your internet and try again.' : 'Couldn\'t send a code to that email. Check it and try again.'; }
    };
    setTimeout(() => inp.focus(), 60);
  }
  function stepCode() {
    frame(`<div class="bi-badge" aria-hidden="true"><i></i></div>
      <h2 id="biH">Check your email</h2>
      <p class="bi-lead">We sent a code to <b>${esc(email)}</b>. It can take a minute to arrive. If it isn't there, look in spam.</p>
      <form class="bi-form" novalidate>
        <label for="biCode">Code from the email</label>
        <input class="bi-field bi-code" id="biCode" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="6" placeholder="······" required>
        <p class="bi-err" id="biErr" role="alert"></p>
        <button class="bi-go" type="submit">Sign in</button>
      </form>
      <div class="bi-links"><button class="bi-link" type="button" id="biBack">Use a different email</button><button class="bi-link" type="button" id="biResend"></button></div>`);
    const f = dlg.querySelector('form'), inp = f.querySelector('input'), err = f.querySelector('#biErr'), go = f.querySelector('.bi-go'), rs = dlg.querySelector('#biResend');
    const tick = () => { const s = Math.ceil((resendAt - Date.now()) / 1000); rs.disabled = s > 0; rs.textContent = s > 0 ? `Send a new code in ${s}s` : 'Send a new code'; };
    tick(); clearInterval(resendTimer); resendTimer = setInterval(tick, 1000);
    rs.onclick = async () => { rs.disabled = true; try { await sendCode(email); resendAt = Date.now() + 60000; pend({ email, at: Date.now(), resendAt }); err.textContent = ''; toast('New code sent'); } catch (x) { err.textContent = 'Couldn\'t send a new code. Wait a minute and try again.'; } tick(); };
    dlg.querySelector('#biBack').onclick = () => stepEmail();
    let busy = false;
    const submit = async () => {
      const v = inp.value.replace(/\D/g, '');
      if (busy) return;
      if (v.length < 6) { inp.setAttribute('aria-invalid', 'true'); err.textContent = 'Type the whole code from the email.'; inp.focus(); return; }
      busy = true; go.disabled = true; go.textContent = 'Signing in…';
      try { await verify(email, v); pend(null); stepDone(); }
      catch (x) { busy = false; go.disabled = false; go.textContent = 'Sign in'; inp.setAttribute('aria-invalid', 'true'); inp.select();
        err.textContent = !x.status ? 'No connection. Check your internet and try again.' : 'That code didn\'t work. It may have a typo or be out of date: check it, or send a new one.'; }
    };
    // The code is 6 digits: typed, pasted or filled in from the email, the sixth signs straight in.
    inp.addEventListener('input', () => { inp.removeAttribute('aria-invalid'); err.textContent = ''; inp.value = inp.value.replace(/\D/g, '').slice(0, 6);
      if (inp.value.length === 6) submit(); });
    f.onsubmit = e => { e.preventDefault(); submit(); };
    setTimeout(() => inp.focus(), 60);
  }
  // After signing in: in the middle of a test, a game or a report, stay put (nothing lost); from anywhere else, go to
  // the home page (Kayes, 11 Dec 2026). The welcome message is carried across the page change.
  function finish(msg) {
    close();
    const midTask = /\/(tests|practice)\//.test(location.pathname) && location.hash.length > 1;
    if (midTask) { toast(msg); const me = document.querySelector('.bi-me'); if (me) me.focus({ preventScroll: true }); return; }
    try { sessionStorage.setItem('bi-flash', msg); } catch (e) {}
    location.href = ROOT;
  }
  function stepDone() {
    const named = read(NKEY, '');
    if (named) { finish(`Signed in. Welcome back, ${named}`); return; }
    frame(`<div class="bi-badge ok" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>
      <h2 id="biH">You're signed in</h2>
      <p class="bi-lead">From now on, everything you do on BreakIn is saved to your account. What should we call you?</p>
      <form class="bi-form" novalidate>
        <label for="biName">First name <span style="font-weight:500;color:var(--muted,#5f5975)">(optional)</span></label>
        <input class="bi-field" id="biName" autocomplete="given-name" maxlength="40" autocapitalize="words">
        <p class="bi-err" id="biErr" role="alert"></p>
        <button class="bi-go" type="submit">Done</button>
      </form>
      <button class="bi-link bi-skip" type="button" id="biSkip">Skip</button>`);
    const f = dlg.querySelector('form'), inp = f.querySelector('input');
    f.onsubmit = async e => { e.preventDefault(); const n = inp.value.trim();
      if (n) { try { await setName(n); } catch (x) { f.querySelector('#biErr').textContent = 'Couldn\'t save your name just now. You can add it later on Your progress.'; return; } }
      finish(n ? `Signed in. Hi, ${n}` : 'Signed in'); };
    dlg.querySelector('#biSkip').onclick = () => finish('Signed in');
    setTimeout(() => inp.focus(), 60);
  }

  let toastEl = null, toastT = null;
  function toast(msg) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'bi-toast'; toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), 2600);
  }
  let status = 'idle'; function setStatus(s) { if (s !== status) { status = s; emit(); } }

  // Anything with data-bi-signin opens the sheet (data-bi-title / data-bi-lead change its words).
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-bi-signin]'); if (!b) return;
    e.preventDefault(); open({ title: b.dataset.biTitle, lead: b.dataset.biLead });
  });
  window.addEventListener('storage', e => { if (e.key === SKEY || e.key === NKEY) { renderButtons(); emit(); } });
  window.addEventListener('online', () => { flushPush(); flushOutbox(); });
  // Coming back to the tab fetches what other devices saved meanwhile (at most every 20 s).
  let lastPull = 0;
  async function sync() {
    if (!session() || Date.now() - lastPull < 20000) return; lastPull = Date.now();
    try { if (await pull()) window.dispatchEvent(new CustomEvent('bi:sync')); } catch (e) {}
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && pending.size) flushPush();
    if (document.visibilityState === 'visible') { sync(); flushOutbox(); }
  });

  /* What to carry on with, shared by the home page, the tests hub and Your progress. */
  const NAMES = {
    tests: { numerical: 'Numerical reasoning', sjt: 'Situational judgement', mock: 'Arctic Shores mock' },
    modes: { practice: 'Practice', standard: 'Timed test', quick: 'Quick-fire', typed: 'Type your answer', full: 'Full length', rank: 'Ranking test', rate: 'Rate each response' },
    games: { direction: 'Direction', balloon: 'Balloon', tiles: 'Tiles', order: 'Order', tickets: 'Tickets', expressions: 'Expressions', security: 'Security', balance: 'Balance', patterns: 'Patterns', team: 'Team Sales', predict: 'Predict', energy: 'Energy', analysis: 'Analysis', token: 'Token' },
  };
  const strip = h => String(h ?? '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/ (pairs|situations) above/g, ' $1 in that report').replace(/\s+/g, ' ').trim();
  const ago = t => window.BI && BI.ago ? BI.ago(t) : '';
  const clock = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
  function resumeItems() {
    const r = read('bi-resume', {}) || {}, mock = (read('breakin-as-mock-v1', {}) || {}).run, out = [], fresh = c => c && Date.now() - c.at < 14 * 864e5;
    if (fresh(r.numerical)) { const c = r.numerical; out.push({ test: 'numerical', at: c.at, h: `Numerical reasoning: ${c.name.toLowerCase()}${c.lv === 'hard' ? ', Hard' : ''}`, done: c.ans.length, n: c.n,
      w: `Question <b>${c.ans.length + 1} of ${c.n}</b>${c.timed ? ` · ${clock(c.left)} left on the clock` : ''}`, href: ROOT + 'tests/#t/numerical/resume', again: ROOT + `tests/#t/numerical/${c.mode}` }); }
    if (fresh(r.sjt)) { const c = r.sjt; out.push({ test: 'sjt', at: c.at, h: `Situational judgement: ${c.name.toLowerCase()}${c.lv === 'hard' ? ', Hard' : ''}`, done: c.res.length, n: c.ids.length,
      w: `Situation <b>${c.res.length + 1} of ${c.ids.length}</b>`, href: ROOT + 'tests/#t/sjt/resume', again: ROOT + `tests/#t/sjt/${c.mode}` }); }
    if (mock && Array.isArray(mock.set) && mock.i < mock.set.length) out.push({ test: 'mock', at: mock.start || Date.now(), h: 'Arctic Shores mock assessment', done: mock.i, n: mock.set.length,
      w: `Game <b>${mock.i + 1} of ${mock.set.length}</b>, ${esc(NAMES.games[mock.set[mock.i]] || 'the next game')}`, href: ROOT + 'practice/#mock', mock: true });
    return out.map(c => ({ ...c, k: c.mock ? 'Mock in progress' : `You stopped ${ago(c.at)}`, p: c.n ? c.done / c.n : 0 }));
  }
  function dropResume(test) { const r = read('bi-resume', {}) || {}; delete r[test]; Object.keys(r).length ? ls.setItem('bi-resume', JSON.stringify(r)) : ls.removeItem('bi-resume'); }
  const nameOf = a => NAMES.tests[a.test] || (a.report && a.report.name) || NAMES.games[a.test] || a.test;
  function nextStep(list) {   // the advice from the latest test report (else game), as one step
    const isGame = a => !!NAMES.games[a.test];
    const a = list.find(x => x.report && x.report.next && !isGame(x) && x.test !== 'mock') || list.find(x => x.report && x.report.next && isGame(x));
    if (!a) return null;
    const g = isGame(a), nx = a.report.next;
    return { a, k: `Your next step, from your ${nameOf(a).toLowerCase()} report on ${new Date(a.taken_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`,
      say: strip(g ? nx : nx.say), btn: g ? `Play ${nameOf(a)}` : nx.btn || 'Keep going', href: g ? ROOT + `practice/#play-${a.test}` : nx.href && nx.href.startsWith('#t/') ? ROOT + 'tests/' + nx.href : ROOT + 'tests/' };
  }

  const api = {
    url: ROOT, names: NAMES, strip, resumeItems, dropResume, nextStep, nameOf,
    where: () => session() ? 'to your account' : 'on this device',
    state: () => { const s = session(); return { signedIn: !!s, email: s ? s.user.email : null, name: read(NKEY, ''), since: s ? s.user.created_at : null, status, unsent: read(OKEY, []).length }; },
    signedIn: () => !!session(),
    open, close, toast, attempt, attempts, report, setName, signOut, deleteAccount, sync: () => { lastPull = 0; return sync(); },
    onChange(f) { listeners.add(f); return () => listeners.delete(f); },
    // A one-line note for a report: where it's saved, with a way to sign in.
    savedNote(what = 'this report') {
      return session() ? `Saved to your account. <a href="${ROOT}account/">See your progress</a>`
        : `Saved on this device only. <button class="bi-link" type="button" data-bi-signin data-bi-title="Keep ${esc(what)}" data-bi-lead="Sign in and it's saved to your account with the rest of your progress, on any phone or laptop.">Sign in</button> to keep it everywhere.`;
    },
  };
  window.BIAccount = api;

  const start = () => {
    renderButtons(); onChangeButtons();
    try { const f = sessionStorage.getItem('bi-flash'); if (f) { sessionStorage.removeItem('bi-flash'); setTimeout(() => toast(f), 300); } } catch (e) {}
    const p = !session() && pending0();
    if (p) { email = p.email; resendAt = p.resendAt || 0; sheet(); stepCode(); dlg.showModal(); document.documentElement.style.overflow = 'hidden'; }
    if (session()) { flushOutbox(); sync(); loadName().then(() => renderButtons()); }
  };
  function onChangeButtons() { api.onChange(() => renderButtons()); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
