/* Click-through test driver for site/tests/, injected by assessments/clickthrough.py.
   Plays a test the way a student would (clicks, typing, keyboard), with a planned mix of right and
   wrong answers, then checks the report against what it did. Numerical answers come from the
   localhost-only window.BTQA hook in site/tests/index.html; SJT keys come from the published bank.
   Nothing is ever sent: BI.send is swapped for a recorder before any form is touched. */
window.QA = (() => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const txt = el => el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
  async function waitFor(fn, what, ms = 4000) {
    const t = performance.now();
    while (performance.now() - t < ms) { const v = fn(); if (v) return v; await sleep(15); }
    throw new Error('timed out waiting for ' + what);
  }

  // The clock can be moved forward to run a timed test out without waiting 18 minutes.
  const realNow = Date.now.bind(Date); let skew = 0; Date.now = () => realNow() + skew;
  // Forms: record what would have been sent; never touch the network.
  const sent = []; BI.send = async p => { sent.push(p); await sleep(5); return { ok: true, preview: true }; };

  let fails, where;
  const check = (cond, msg) => { if (!cond) fails.push(`${where}: ${msg}`); return !!cond; };
  const eq = (got, want, what) => check(got === want, `${what} is "${got}", expected "${want}"`);
  const fitCheck = () => { const w = document.documentElement.scrollWidth; if (w > innerWidth + 1) check(false, `page is ${w}px wide on a ${innerWidth}px screen`); };

  // keep: leave saved mistakes alone (a retry run needs the ones the run before it made).
  async function open(hash, extra, { level = 'moderate', keep = false } = {}) {
    localStorage.setItem('bt-extra', String(extra || 0)); localStorage.setItem('bt-level', level);
    if (!keep) localStorage.removeItem('bt-mistakes');
    window.BTQA = null; skew = 0;
    if (location.hash) { location.hash = ''; await waitFor(() => $('a.mode'), 'the hub'); }
    location.hash = hash;
    await waitFor(() => $('#stage .q, #stage .scen'), 'the first question');
  }
  const secs = t => { const m = t.match(/(\d+):(\d\d) left/); return m ? +m[1] * 60 + +m[2] : null; };
  // "3 of 4" lines in a report breakdown, summed.
  const sumBrk = () => $$('.brk .n').map(e => txt(e).split(' of ').map(Number)).reduce((a, [g, m]) => [a[0] + g, a[1] + m], [0, 0]);

  async function rateForm(expectWhat, expectResult) {
    const f = $('#rr'); if (!check(f, 'no "How real was it?" form on the report')) return;
    f.querySelector('button').click();
    eq(txt(f.querySelector('.note')), 'Pick a number from 1 to 5 first.', 'empty form message');
    check(!sent.length, 'an empty form was sent');
    f.querySelector('#rate4').click(); f.querySelector('button').click();
    eq(txt(f.querySelector('.note')), 'Choose the employer that sent the real test.', 'no-employer message');
    const sel = f.querySelector('#rrEmp'); sel.value = sel.options[1] ? sel.options[1].value : 'other';
    f.querySelector('#rrNote').value = 'click-through test';
    f.querySelector('button').click();
    await waitFor(() => txt($('#rr')).startsWith('Thank you'), 'the form thank-you');
    const p = sent.pop();
    check(p && p.kind === 'experience', 'form sent the wrong kind of report');
    check(p && p.test.startsWith(`How real was BreakIn's ${expectWhat}? 4/5.`), `form's test line is "${p && p.test}"`);
    check(p && p.test.includes(`(Their BreakIn result: ${expectResult})`), `form doesn't carry the result "${expectResult}"`);
  }

  const saved = t => (JSON.parse(localStorage.getItem('bt-mistakes') || '{}')[t] || []);

  /* ---------- Numerical ---------- */
  const NUM = { demo: { n: 3, fb: 'steps' }, practice: { n: 8, fb: 'why' }, standard: { n: 16, mins: 18, real: 20, hard: { mins: 17 } },
    quick: { n: 37, mins: 11, real: 12, tfc: true, hard: { mins: 10 } }, typed: { n: 12, typed: true, pace: 68, hard: { pace: 62 } } };
  const NAME = { practice: 'practice', standard: 'timed test', quick: 'quick-fire', typed: 'type your answer' };
  const WHAT = { standard: 'numerical test', practice: 'numerical test', quick: 'true / false / cannot say numerical test', typed: 'numerical test where you type the answer' };

  async function numerical(mode, { extra = 0, wrongEvery = 3, runOut = 0, level = 'moderate' } = {}) {
    const hard = level === 'hard' && mode !== 'demo';
    fails = []; where = `numerical ${mode}${hard ? ' (hard)' : ''}${extra ? ` +${extra * 100}%` : ''}${runOut ? ' (time runs out)' : ''}`;
    const D = hard && NUM[mode].hard ? { ...NUM[mode], ...NUM[mode].hard } : NUM[mode], n = D.n;
    await open('#t/numerical/' + mode, extra, { level });
    check(txt($('.room-top .t')).includes('· Hard') === hard, `title "${txt($('.room-top .t'))}" ${hard ? 'doesn\'t say' : 'says'} Hard`);
    const mins = D.mins && D.mins * (1 + extra), target = D.typed && Math.round(D.pace * (1 + extra));
    const xname = { .25: '25% extra time', .5: '50% extra time', 1: 'double time' }[extra];
    if (xname && (D.mins || D.typed)) check(txt($('.room-top .t')).endsWith(xname), `title "${txt($('.room-top .t'))}" doesn't say ${xname}`);
    if (mins) { const s = secs(txt($('#clock'))); check(s !== null && s <= mins * 60 && s >= mins * 60 - 3, `timer starts at "${txt($('#clock'))}", expected ${mins * 60} s`); }
    if (target) check(txt($('#clock')).includes(`target ${target} s`), `pace target "${txt($('#clock'))}", expected ${target} s`);
    check(!!(mins || target) === !$('#clock').hidden, `the timer is ${$('#clock').hidden ? 'hidden' : 'shown'} in a ${mins || target ? 'timed' : 'untimed'} round`);
    { // the light/dark switch works inside a test (the page header is hidden there)
      const b = $('.room-top [data-theme-btn]'), was = document.documentElement.getAttribute('data-theme');
      if (check(b, 'no light/dark switch in the test')) { const before = txt(b); b.click(); check(txt(b) !== before, 'the light/dark switch label didn\'t change'); b.click(); check(document.documentElement.getAttribute('data-theme') === (was || (before === 'Dark' ? 'light' : 'dark')), 'the light/dark switch didn\'t switch back');
        if (!was) { document.documentElement.removeAttribute('data-theme'); localStorage.removeItem('as-theme'); } }
    }

    let ok = 0, answered = 0; const wrongs = [];
    for (let i = 0; i < n; i++) {
      if (runOut && i === runOut) { skew = mins * 60000 + 1500; break; }
      const Q = await waitFor(() => window.BTQA && window.BTQA.i === i && window.BTQA, `question ${i + 1}`);
      check(txt($('#count')).startsWith(`Question ${i + 1} of ${n}`), `counter says "${txt($('#count'))}" on question ${i + 1}`);
      fitCheck();
      const right = i % wrongEvery !== wrongEvery - 1;
      if (Q.kind === 'num' || Q.kind === 'ratio') {
        const box = $('#ta'), form = $('#tf');
        if (i === 0) { // an unreadable answer is refused, not marked wrong
          box.value = 'abc'; form.requestSubmit();
          check($('#th').classList.contains('err') && window.BTQA.i === 0, 'typing "abc" wasn\'t refused');
        }
        const yours = right ? Q.right : Q.kind === 'ratio' ? '1:997' : '999999';
        box.value = yours; form.requestSubmit();
        if (!right) wrongs.push({ text: Q.text, right: Q.right, yours });
      } else {
        const k = right ? Q.opts.findIndex(o => o.ok) : Q.opts.findIndex(o => !o.ok);
        const btns = $$('#stage .opt'); eq(btns.length, Q.opts.length, `number of options on question ${i + 1}`);
        if (i === 1 && !D.fb) document.body.dispatchEvent(new KeyboardEvent('keydown', { key: String(k + 1), bubbles: true })); // keyboard: 1-5
        else btns[k].click();
        if (!right) wrongs.push({ text: Q.text, right: Q.right, yours: Q.opts[k].s });
        if (D.fb) {
          const fb = txt($('#fb .verdict'));
          if (right) eq(fb, 'Correct.', `feedback after a right answer on question ${i + 1}`);
          else check(fb === `Not quite: the answer is ${Q.right}.`, `feedback after a wrong answer is "${fb}", expected the answer ${Q.right}`);
          eq(txt($('#stage .opt.right')).replace(/^[A-E]/, ''), Q.right, `highlighted right option on question ${i + 1}`);
          if (D.fb === 'steps') check($$('#fb ol li').length > 1, `no worked steps on demo question ${i + 1}`);
          fitCheck();
          eq(txt($('#nx')), i + 1 < n ? 'Next question' : 'See your report', `button after question ${i + 1}`);
          $('#nx').click();
        }
      }
      answered++; if (right) ok++;
    }
    await waitFor(() => $('.rep'), 'the report', runOut ? 3000 : 4000);
    fitCheck();
    const pct = Math.round(ok / n * 100);
    eq(txt($('.rep h2')), mode === 'demo' ? 'Demo finished' : `${ok} of ${n} correct`, 'report heading');
    eq(txt($('.score small')), `${ok} of ${n}`, 'score ring');
    check(txt($('.score span')).startsWith(pct + '%'), `score ring shows "${txt($('.score span'))}", expected ${pct}%`);
    const st = $$('.stats dd').map(txt);
    check(st[0].startsWith(`${answered} of ${n}`), `"Answered" says "${st[0]}", expected ${answered} of ${n}`);
    check(st[1].startsWith(`${answered ? Math.round(ok / answered * 100) : 0}%`), `"Accuracy on answered" says "${st[1]}"`);
    if (runOut) check(txt($('.rep .lead')).includes(`ran out of time with ${n - answered} question`), `verdict doesn't say time ran out: "${txt($('.rep .lead'))}"`);
    if (target) check(st[2].includes(`Target ${target} s`), `time per question doesn't show the ${target} s target: "${st[2]}"`);
    if (D.real) check(st[2].includes(`about ${Math.round(D.real * 60 / n * (1 + extra))} s`) && (!extra || st[2].includes('with your extra time')), `time per question: "${st[2]}"`);
    const [bg, bm] = sumBrk(); eq(`${bg} of ${bm}`, `${ok} of ${answered}`, 'breakdown by type (summed)');
    const mist = $$('.mist li'); eq(mist.length, wrongs.length, 'number of mistakes listed');
    wrongs.forEach((w, j) => { const li = mist[j]; if (!li) return;
      eq(txt(li.querySelector('.mq')), w.text, `mistake ${j + 1} question`);
      eq(txt(li.querySelector('.corr')), w.right, `mistake ${j + 1} right answer`);
      check(txt(li.querySelector('.yours')).includes(w.yours), `mistake ${j + 1} shows "${txt(li.querySelector('.yours'))}", expected "${w.yours}"`); });
    // Every wrong answer outside the demo is saved to Your mistakes, with the question as it was shown.
    const kept = saved('num');
    if (mode === 'demo') eq(kept.length, 0, 'mistakes saved from the demo');
    else {
      eq(kept.length, wrongs.length, 'mistakes saved to Your mistakes');
      wrongs.forEach(w => check(kept.some(e => e.text === w.text && e.opts.some(o => o.ok && o.s === w.right) && e.data && e.data.rows), `mistake "${w.text}" wasn't saved with its table and answer`));
      check(kept.every(e => e.level === (hard ? 'hard' : 'moderate')), 'a saved mistake has the wrong level');
      if (wrongs.length) check($('.saved a[href="#t/numerical/retry"]'), 'the report doesn\'t link to Retry your mistakes');
    }
    if (mode !== 'demo') {
      const h = (JSON.parse(localStorage.getItem('bt-hist') || '{}')['numerical-' + mode] || [])[0];
      eq(h && h.score, `${ok} of ${n}`, 'saved history');
      eq(h && h.level, hard ? 'hard' : 'moderate', 'level in saved history');
      await rateForm(WHAT[mode], `Numerical, ${NAME[mode]}${hard ? ', hard' : ''}${xname && (D.mins || D.typed) ? ', ' + xname : ''}: ${ok} of ${n}`);
    } else check(!$('#rr'), 'the demo report shouldn\'t ask "How real was it?"');
    return { fails, summary: `${ok} of ${n} right, ${answered} answered` };
  }

  /* Retry your mistakes (numerical): a practice round with planted mistakes, then the retry round.
     Plan per mistake: 0 = right, then right on one like it (fixed); 1 = wrong (stays, tried once more);
     2 = right, then wrong on one like it (stays). */
  async function numRetry() {
    await numerical('practice', { wrongEvery: 2, level: 'hard' }); // 4 mistakes, at the hard level
    fails = []; where = 'numerical retry your mistakes';
    const before = saved('num'); if (!check(before.length === 4, `expected 4 saved mistakes, found ${before.length}`)) return { fails };
    location.hash = ''; await waitFor(() => $('a.mode'), 'the hub');
    const row = $('#mine-num'); check(row && txt(row).includes(`Your mistakes: ${before.length}`), `hub row says "${txt(row)}"`);
    check(row && row.querySelector('a[href="#t/numerical/retry"]'), 'hub row has no Retry your mistakes link');
    location.hash = '#t/numerical/retry';
    let fixed = 0; const n = before.length;
    for (let i = 0; i < n; i++) {
      const plan = i % 3;
      const Q = await waitFor(() => window.BTQA && window.BTQA.mode === 'retry' && window.BTQA.i === i && window.BTQA.step === 'again' && window.BTQA, `mistake ${i + 1}`);
      fitCheck();
      eq(txt($('#count')), `Mistake ${i + 1} of ${n}`, `counter on mistake ${i + 1}`);
      const e = before.find(x => x.text === Q.text); check(e, `mistake ${i + 1} isn't one that was saved`);
      const table = txt($('#stage .ex table'));
      check($$('#stage .opt').length === Q.opts.length, `options on mistake ${i + 1}`);
      $$('#stage .opt')[Q.opts.findIndex(o => plan === 1 ? !o.ok : o.ok)].click();
      if (plan === 1) { check(txt($('#fb')).includes('It stays on your list'), `a wrong retry doesn't say it stays: "${txt($('#fb'))}"`); $('#nx').click(); continue; }
      eq(txt($('#nx')), 'Try one like it', `button after getting mistake ${i + 1} right`); $('#nx').click();
      const L = await waitFor(() => window.BTQA && window.BTQA.i === i && window.BTQA.step === 'like' && window.BTQA, `one like mistake ${i + 1}`);
      check(BTNum.FAM[L.likeFam] && BTNum.FAM[L.likeFam].label === e.label || L.likeFam === e.fam, `"one like it" is a ${L.likeFam}, not a ${e.label} question`);
      check(L.text + txt($('#stage .ex table')) !== Q.text + table, '"one like it" repeated the same question and table');
      $$('#stage .opt')[L.opts.findIndex(o => plan === 0 ? o.ok : !o.ok)].click();
      if (plan === 0) fixed++;
      $('#nx').click();
    }
    await waitFor(() => $('.rep'), 'the retry report');
    fitCheck();
    eq(txt($('.rep h2')), `Fixed ${fixed} of ${n}`, 'retry report heading');
    const after = saved('num');
    eq(after.length, n - fixed, 'mistakes left on the list');
    check(after.every(e => before.some(b => b.id === e.id)), 'a new mistake appeared during the retry');
    check(after.filter(e => e.tries === 1).length === n - fixed, 'a mistake still on the list wasn\'t counted as tried again');
    location.hash = ''; await waitFor(() => $('a.mode'), 'the hub');
    check(txt($('#mine-num')).includes(`Your mistakes: ${n - fixed}`), `hub row after retry says "${txt($('#mine-num'))}"`);
    return { fails, summary: `fixed ${fixed} of ${n}, ${n - fixed} still on the list` };
  }

  /* ---------- Situational judgement ---------- */
  const SJT = { demo: { n: 2, key: true }, practice: { n: 6, key: true }, full: { n: 16 }, rank: { n: 16, rank: true }, rate: { n: 8, key: true, rate: true } };
  const SCALE = ['counterproductive', 'ineffective', 'fairly effective', 'effective'];
  // Rating plans: 0 = the key's rating for every response, 1 = one step out on each (half marks), 2 = the scale turned upside down.
  const rateFor = (key, plan) => plan === 0 ? key : plan === 1 ? (key === 3 ? 2 : key + 1) : 3 - key;
  const scoreRate = (pairs) => pairs.reduce((p, [g, k]) => { const d = Math.abs(g - k); return p + (d === 0 ? 1 : d === 1 ? .5 : 0); }, 0);
  let bank = null;
  async function loadBank() {
    if (bank) return bank;
    const get = u => fetch(u).then(r => r.ok ? r.json() : { scenarios: [] }).catch(() => ({ scenarios: [] }));
    const [a, b] = await Promise.all([get('../data/tests/sjt.json'), get('../data/tests/sjt-preview.json')]);
    bank = new Map([...a.scenarios, ...b.scenarios].map(s => [s.text, s]));
    return bank;
  }
  // Plans: 0 = the key's answer, 1 = second best and third (half marks), 2 = wrong way round.
  const PLAN_ML = [[1, 4], [2, 3], [3, 1]], PLAN_RANK = [[1, 2, 3, 4], [2, 1, 3, 4], [4, 3, 2, 1]];
  const scoreRank = (given) => given.reduce((p, g, r) => { const d = Math.abs(g - (r + 1)); return p + (d === 0 ? 1 : d === 1 ? .5 : 0); }, 0);

  const shownSJT = new Set(); // across runs in one browser: no situation twice until all have been seen
  async function sjt(mode, { level = 'moderate' } = {}) {
    const hard = level === 'hard' && mode !== 'demo';
    fails = []; where = `situational judgement ${mode}${hard ? ' (hard)' : ''}`;
    const D = SJT[mode], B = await loadBank();
    await open('#t/sjt/' + mode, 0, { level });
    check(txt($('.room-top .t')).includes('· Hard') === hard, `title "${txt($('.room-top .t'))}" ${hard ? 'doesn\'t say' : 'says'} Hard`);
    let missed = 0, hardN = 0;
    const n = +txt($('#count')).match(/of (\d+)/)[1]; eq(n, D.n, 'number of situations');
    let got = 0, max = 0, prev = '', pairs = 0, firstPair = null, exact = 0; const planOf = {}, wantOf = new Map();
    for (let i = 0; i < n; i++) {
      const text = await waitFor(() => { const t = txt($('#stage .scen')); return t && t !== prev && t; }, `situation ${i + 1}`); prev = text;
      const s = B.get(text); if (!check(s, `situation ${i + 1} isn't in the published bank`)) return { fails };
      if (mode !== 'demo') { check(!shownSJT.has(s.id) || shownSJT.size >= B.size, `situation "${s.id}" came up again before the others had been seen`); shownSJT.add(s.id); }
      if (s.level === 'hard') hardN++;
      eq(txt($('#count')), `Situation ${i + 1} of ${n}`, `counter on situation ${i + 1}`);
      fitCheck();
      const lis = $$('#stage .resp li'), liOfRank = r => lis.find(li => s.options[+li.dataset.k].rank === r);
      eq(lis.length, 4, `responses on situation ${i + 1}`);
      // Twins get the same plan (consistent), except the first pair's second half (inconsistent on purpose).
      let plan = i % 3;
      if (s.twin && planOf[s.twin] !== undefined) { pairs++; plan = planOf[s.twin]; if (!firstPair) { firstPair = s.id; plan = (plan + 1) % 3; } }
      planOf[s.id] = plan;
      const go = $('#go'); check(go.disabled, `"${txt(go)}" works before answering situation ${i + 1}`);
      let pts;
      if (D.rate) {
        const keyOf = li => SCALE.indexOf(s.options[+li.dataset.k].rating), given = lis.map(li => [rateFor(keyOf(li), plan), keyOf(li)]);
        check(given.every(([, k]) => k >= 0), `situation "${s.id}" has a response with no rating`);
        lis.forEach((li, j) => {
          if (i === 0 && j === 0) { // tapping the same rating twice clears it, and the button stays off until all four are rated
            const b = li.querySelector('.rt[data-v="0"]'); b.click(); b.click();
            check(b.getAttribute('aria-pressed') === 'false', 'tapping a rating again doesn\'t clear it');
          }
          li.querySelector(`.rt[data-v="${given[j][0]}"]`).click();
          if (i === 0 && j < 3) check(go.disabled, `the button works with only ${j + 1} of 4 rated`);
        });
        lis.forEach((li, j) => check(li.querySelectorAll('.rt[aria-pressed="true"]').length === 1, `response ${j + 1} on situation ${i + 1} shows more than one rating`));
        wantOf.set(i, given); exact += given.filter(([g, k]) => g === k).length;
        pts = scoreRate(given); max += 4;
      } else if (D.rank) {
        const want = PLAN_RANK[plan]; // want[r-1] = the number given to the key's rank-r response
        [1, 2, 3, 4].forEach(r => liOfRank(r).querySelector(`.rk[data-r="${want[r - 1]}"]`).click());
        pts = scoreRank(want); max += 4;
      } else {
        const [m, l] = PLAN_ML[plan];
        if (i === 0) { // picking "least" then "most" on one response moves it, and the button stays off until both are picked
          liOfRank(m).querySelector('.least').click(); liOfRank(m).querySelector('.most').click();
          check(liOfRank(m).querySelector('.least').getAttribute('aria-pressed') === 'false', 'one response can be both most and least');
          check(go.disabled, 'the button works with only "most" picked');
        } else liOfRank(m).querySelector('.most').click();
        liOfRank(l).querySelector('.least').click();
        pts = (m === 1 ? 1 : m === 2 ? .5 : 0) + (l === 4 ? 1 : l === 3 ? .5 : 0); max += 2;
      }
      check(!go.disabled, `can't submit situation ${i + 1} after answering`);
      const per = D.rank || D.rate ? 4 : 2;
      got += pts; if (pts < per) missed++; go.click();
      if (D.key) {
        eq(txt($('#hint b')), `${pts} of ${per} marks.`, `marks shown for situation ${i + 1}`);
        if (D.rate) lis.forEach((li, j) => {
          const k = wantOf.get(i)[j][1], marked = [...li.querySelectorAll('.rt.is-key')];
          check(marked.length === 1 && +marked[0].dataset.v === k, `situation ${i + 1}: the key's rating isn't the one outlined`);
          check(txt(li.querySelector('.key-r')).startsWith(SCALE[k].charAt(0).toUpperCase() + SCALE[k].slice(1) + '.'), `situation ${i + 1}: feedback says "${txt(li.querySelector('.key-r')).slice(0, 40)}"`);
          check(li.querySelector('.rt').disabled, `situation ${i + 1}: ratings can still be changed after checking`);
        });
        else lis.forEach(li => check(li.classList.contains('k' + s.options[+li.dataset.k].rank), `key colours wrong on situation ${i + 1}`));
        fitCheck();
        $('#go').click();
      }
    }
    await waitFor(() => $('.rep'), 'the report');
    fitCheck();
    const pct = max ? Math.round(got / max * 100) : 0;
    eq(txt($('.rep h2')), mode === 'demo' ? 'Demo finished' : `${got} of ${max} marks`, 'report heading');
    eq(txt($('.score small')), `${got} of ${max} marks`, 'score ring');
    check(txt($('.score span')).startsWith(pct + '%'), `score ring shows "${txt($('.score span'))}", expected ${pct}%`);
    eq($$('.stats dd')[0].firstChild.textContent.trim(), String(n), '"Situations" count');
    const [bg, bm] = sumBrk(); eq(`${bg} of ${bm}`, `${got} of ${max}`, 'breakdown by skill (summed)');
    if (D.rate) eq(txt($$('.stats dd')[1]).split(/[A-Z]/)[0].trim(), `${exact} of ${n * 4}`, '"Rated the same as the key" count');
    if (mode === 'full') {
      check(pairs > 0, 'the full test had no repeated situations');
      eq($$('.pairs > li').length, pairs, 'repeated situations listed');
      eq($$('.pairs .st.no').length, firstPair ? 1 : 0, '"Different answers" pairs');
      check(txt($$('.stats dd')[1]).startsWith(`${pairs - (firstPair ? 1 : 0)} of ${pairs}`), `"Same answer both times" says "${txt($$('.stats dd')[1])}"`);
    }
    eq($$('.mist > li').length, n, 'situations explained');
    eq(saved('sjt').length, mode === 'demo' ? 0 : missed, 'situations saved to Your mistakes');
    // Hard draws about 7 in 10 situations from the hard ones (moderate, 7 in 10 moderate), so a full test leans clearly one way.
    if (mode === 'full') check(hard ? hardN >= 7 : hardN <= 10, `${hardN} of ${n} situations were hard at the ${level} level`);
    if (mode !== 'demo') {
      const h = (JSON.parse(localStorage.getItem('bt-hist') || '{}')['sjt-' + mode] || [])[0];
      eq(h && h.score, `${pct}%`, 'saved history');
      eq(h && h.level, hard ? 'hard' : 'moderate', 'level in saved history');
      await rateForm(D.rank ? 'situational judgement test where you rank the answers' : D.rate ? 'situational judgement test where you rate each response' : 'situational judgement test',
        `Situational judgement, ${{ practice: 'practice', full: 'full test', rank: 'ranking test', rate: 'rate each response' }[mode]}${hard ? ', hard' : ''}: ${pct}%`);
    }
    return { fails, summary: `${got} of ${max} marks${pairs ? `, ${pairs} repeated pair${pairs > 1 ? 's' : ''}` : ''}${mode === 'full' ? `, ${hardN} hard` : ''}` };
  }

  /* Retry your mistakes (situational judgement): a practice round that misses some, then the retry.
     The first saved situation is answered as the key (fixed); the rest the wrong way round (they stay). */
  async function sjtRetry() {
    await sjt('practice');
    fails = []; where = 'situational judgement retry your mistakes';
    const before = saved('sjt'), B = await loadBank(), byId = new Map([...B.values()].map(s => [s.id, s]));
    if (!check(before.length >= 2, `expected at least 2 saved situations, found ${before.length}`)) return { fails };
    location.hash = ''; await waitFor(() => $('a.mode'), 'the hub');
    check(txt($('#mine-sjt')).includes(`Your mistakes: ${before.length}`), `hub row says "${txt($('#mine-sjt'))}"`);
    location.hash = '#t/sjt/retry';
    const n = Math.min(10, before.length); let prev = '';
    for (let i = 0; i < n; i++) {
      const text = await waitFor(() => { const t = txt($('#stage .scen')); return t && t !== prev && t; }, `saved situation ${i + 1}`); prev = text;
      const s = B.get(text); check(s && before.some(e => e.id === s.id), `situation ${i + 1} wasn't one of the saved mistakes`);
      check($('#stage .step'), `situation ${i + 1} doesn't say when it was missed`);
      fitCheck();
      const lis = $$('#stage .resp li'), liOfRank = r => lis.find(li => s.options[+li.dataset.k].rank === r);
      const [m, l] = i === 0 ? [1, 4] : [3, 1];
      liOfRank(m).querySelector('.most').click(); liOfRank(l).querySelector('.least').click(); $('#go').click();
      check(txt($('#hint')).includes(i === 0 ? 'off your list' : 'stays on your list'), `after situation ${i + 1}: "${txt($('#hint'))}"`);
      $('#go').click();
    }
    await waitFor(() => $('.rep'), 'the retry report');
    fitCheck();
    eq(txt($('.rep h2')), `Fixed 1 of ${n}`, 'retry report heading');
    eq(saved('sjt').length, before.length - 1, 'situations left on the list');
    check(!$('#rr'), 'the retry report shouldn\'t ask "How real was it?"');
    return { fails, summary: `fixed 1 of ${n}, ${before.length - 1} still on the list` };
  }

  /* ---------- Hub ---------- */
  async function hub() {
    fails = []; where = 'hub';
    if (location.hash) location.hash = '';
    await waitFor(() => $('a.mode'), 'the hub');
    eq($$('a.mode[data-test=numerical]').length, Object.keys(NUM).length, 'numerical modes listed');
    eq($$('a.mode[data-test=sjt]').length, Object.keys(SJT).length, 'situational judgement modes listed');
    check($('#level') && $('#level').value === (localStorage.getItem('bt-level') || 'moderate'), 'no Level setting, or it shows the wrong level');
    check(!$('#mine-num') === !saved('num').length, 'the Your mistakes row shows when the list is empty (or hides when it isn\'t)');
    fitCheck();
    return { fails, summary: 'all modes listed' };
  }

  const run = async (fn, ...a) => { try { return await fn(...a); } catch (e) { (fails = fails || []).push(`${where}: ${e.message}`); return { fails }; } };
  return { hub: () => run(hub), numerical: (m, o) => run(numerical, m, o), sjt: (m, o) => run(sjt, m, o), numRetry: () => run(numRetry), sjtRetry: () => run(sjtRetry), sent };
})();
'ready';
