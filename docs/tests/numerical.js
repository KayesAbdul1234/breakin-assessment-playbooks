/* BreakIn numerical reasoning: question generator.
   Every question is built from random data and its answer is computed, never typed. Wrong options
   are the classic mistakes (dividing by the new value, converting the wrong way, missing a step).
   BTNum.selfTest(n) regenerates n rounds and recomputes every answer a second, independent way.
   Format spec and sources: assessments/CLAUDE.md. */
window.BTNum = (() => {
  const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const sum = a => a.reduce((s, v) => s + v, 0);
  const round = (x, dp) => { const f = 10 ** dp; return Math.round((x + Number.EPSILON * Math.sign(x)) * f) / f; };
  const gcd = (a, b) => b ? gcd(b, a % b) : a;
  const commas = (v, dp) => { const s = Math.abs(v).toFixed(dp).split('.'); s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ','); return s.join('.'); };
  const neg = v => v < 0 ? '−' : '';
  // Thousands are shown with as many decimals as they need, up to 2 (e.g. £112.25k), so averages and projections are exact.
  const dps = v => Number.isInteger(round(v, 2)) ? 0 : round(v, 1) === round(v, 2) ? 1 : 2;
  const F = {
    gbp: (v, dp = 0) => neg(v) + '£' + commas(v, dp),
    gbpk: v => neg(v) + '£' + commas(v, dps(v)) + 'k',
    eur: (v, dp = 2) => neg(v) + '€' + commas(v, dp),
    usd: (v, dp = 2) => neg(v) + '$' + commas(v, dp),
    pct: v => neg(round(v, 1)) + commas(round(v, 1), 1).replace(/\.0$/, '') + '%',
    num: (v, dp = 0) => neg(v) + commas(v, dp),
    k: v => commas(v, dps(v)) + 'k',
  };

  /* ---------- Datasets ---------- */
  const REGIONS = ['North', 'South', 'East', 'West', 'Central', 'Scotland', 'Wales'];
  const OFFICES = ['Leeds', 'Bristol', 'Glasgow', 'Cardiff', 'Belfast', 'Norwich', 'Derby'];
  const ITEMS = [['Laptop', 600, 1400], ['Monitor', 120, 380], ['Office chair', 90, 260], ['Headset', 40, 140], ['Desk', 150, 420], ['Printer', 110, 330]];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const step = (v, pcts, m) => Math.max(m, Math.round(v * (1 + pick(pcts)) / m) * m);

  const DATA = {
    sales() {
      const rows = shuffle(REGIONS).slice(0, 4).map(name => { let v = R(8, 40) * 10; return { name, v: [0, 1, 2, 3].map(k => (v = k ? step(v, [-.2, -.15, -.1, .1, .15, .2, .25, .3, .4], 5) : v)) }; });
      return { kind: 'sales', title: 'Quarterly sales by region (£ thousands)', cols: ['Q1', 'Q2', 'Q3', 'Q4'], rows, chart: 'bars' };
    },
    offices() {
      const rows = shuffle(OFFICES).slice(0, 4).map(name => { const staff = R(3, 16) * 5; return { name, v: [staff, staff * R(30, 140) + R(0, 9) * 10] }; });
      return { kind: 'offices', title: 'Staff and training spend by office, last year', cols: ['Staff', 'Training spend (£)'], rows, chart: 'none' };
    },
    prices() {
      const rows = shuffle(ITEMS).slice(0, 4).map(([name, lo, hi]) => ({ name, v: [R(lo / 10, hi / 10) * 10, pick([10, 15, 20, 25, 30, 35, 40])] }));
      return { kind: 'prices', title: 'Equipment prices and current discounts', cols: ['Price before discount (£)', 'Discount'], rows, chart: 'none' };
    },
    travel() {
      const eur = pick([1.12, 1.14, 1.15, 1.16, 1.17, 1.18, 1.19]), usd = pick([1.22, 1.24, 1.25, 1.26, 1.27, 1.28, 1.31]);
      const rows = shuffle(['Flights', 'Hotel', 'Train passes', 'Meals', 'Conference fee']).slice(0, 4).map(name => ({ name, v: [R(12, 160) * 5] }));
      return { kind: 'travel', title: 'Trip budget (£) and exchange rates', cols: ['Cost (£)'], rows, rates: { eur, usd }, chart: 'none' };
    },
    visitors() {
      const start = R(0, 6), months = MONTHS.slice(start, start + 6); let v = R(20, 90);
      const vals = months.map((m, k) => (v = k ? Math.max(5, Math.round(v * (1 + pick([-.25, -.15, -.1, -.05, .05, .1, .2, .3, .4])))) : v));
      return { kind: 'visitors', title: 'Website visitors per month (thousands)', cols: months, rows: [{ name: 'Visitors', v: vals }], chart: 'line' };
    },
  };

  /* ---------- Question families ---------- */
  // Each family returns { fam, text, ans, fmt, wrong: [numbers], why, steps: [..], p: params } or null if the data doesn't suit it.
  const FAM = {
    pctChange: { label: 'Percentage change', kinds: ['sales', 'visitors'], make(d) {
      const r = pick(d.rows), a = R(0, d.cols.length - 2), b = d.kind === 'visitors' && Math.random() < .4 ? d.cols.length - 1 : a + 1;
      const x = r.v[a], y = r.v[b]; if (x === y) return null;
      const ans = (y - x) / x * 100;
      const what = d.kind === 'sales' ? `${r.name}'s sales` : 'the number of visitors';
      return { text: `By what percentage did ${what} change from ${d.cols[a]} to ${d.cols[b]}?`, ans, fmt: F.pct,
        wrong: [(y - x) / y * 100, -ans, (y - x), ans + pick([-5, 5, 10])],
        why: `Percentage change = (new − old) ÷ old × 100 = (${y} − ${x}) ÷ ${x} × 100 = ${F.pct(ans)}`,
        steps: [`Find the two values: ${d.cols[a]} = ${x}, ${d.cols[b]} = ${y}.`, `Work out the change: ${y} − ${x} = ${y - x}.`, `Divide by the starting value (${d.cols[a]}), not the new one: ${y - x} ÷ ${x} = ${round((y - x) / x, 4)}.`, `Multiply by 100: ${F.pct(ans)}.`],
        p: { row: d.rows.indexOf(r), a, b } };
    } },
    share: { label: 'Share of a total', kinds: ['sales', 'offices'], make(d) {
      const c = d.kind === 'sales' ? R(0, 3) : 0, r = pick(d.rows), col = d.rows.map(x => x.v[c]), tot = sum(col), ans = r.v[c] / tot * 100;
      const what = d.kind === 'sales' ? `${d.cols[c]} sales came from ${r.name}` : `all staff work in ${r.name}`;
      return { text: `What percentage of ${what}?`, ans, fmt: F.pct,
        wrong: [r.v[c] / (tot - r.v[c]) * 100, 25, ans + pick([-4, 4, 6]), r.v[c] / Math.max(...col) * 100],
        why: `Share = part ÷ total × 100. The total is ${col.join(' + ')} = ${tot}, so ${r.v[c]} ÷ ${tot} × 100 = ${F.pct(ans)}`,
        steps: [`Add up the whole column: ${col.join(' + ')} = ${tot}.`, `Divide ${r.name}'s figure by the total: ${r.v[c]} ÷ ${tot} = ${round(r.v[c] / tot, 4)}.`, `Multiply by 100: ${F.pct(ans)}.`],
        p: { row: d.rows.indexOf(r), c } };
    } },
    total: { label: 'Totals and differences', kinds: ['sales'], make(d) {
      const c = R(0, 3), col = d.rows.map(x => x.v[c]);
      if (Math.random() < .5) { const ans = sum(col);
        return { text: `What were total sales across all four regions in ${d.cols[c]}?`, ans, fmt: F.gbpk, wrong: [ans - pick([10, 15, 20]), ans + pick([10, 15, 25]), sum(col.slice(0, 3)), ans * 1000 / 100],
          why: `Add the ${d.cols[c]} column: ${col.join(' + ')} = ${ans}, in £ thousands`, steps: [`Use the ${d.cols[c]} column only.`, `${col.join(' + ')} = ${ans}.`, `The table is in £ thousands, so that's ${F.gbpk(ans)}.`], p: { mode: 'sum', c } }; }
      const hi = Math.max(...col), lo = Math.min(...col), ans = hi - lo; if (!ans) return null;
      return { text: `In ${d.cols[c]}, how much more did the highest-selling region sell than the lowest?`, ans, fmt: F.gbpk, wrong: [hi, ans + 5, Math.abs(ans - 10) || ans + 15, hi + lo],
        why: `Highest minus lowest in ${d.cols[c]}: ${hi} − ${lo} = ${ans}`, steps: [`Find the highest (${hi}) and lowest (${lo}) in ${d.cols[c]}.`, `Subtract: ${hi} − ${lo} = ${F.gbpk(ans)}.`], p: { mode: 'diff', c } };
    } },
    average: { label: 'Averages', kinds: ['sales', 'visitors'], make(d) {
      const r = pick(d.rows), n = r.v.length, ans = sum(r.v) / n;
      return { text: d.kind === 'sales' ? `What were ${r.name}'s average quarterly sales?` : 'What was the average number of visitors per month?', ans, fmt: d.kind === 'sales' ? F.gbpk : F.k,
        wrong: [sum(r.v) / (n - 1), (Math.max(...r.v) + Math.min(...r.v)) / 2, ans + pick([-5, 5, 10]), r.v[Math.floor(n / 2)]],
        why: `Average = total ÷ how many: (${r.v.join(' + ')}) ÷ ${n} = ${sum(r.v)} ÷ ${n} = ${round(ans, 1)}`,
        steps: [`Add all ${n} values: ${r.v.join(' + ')} = ${sum(r.v)}.`, `Divide by ${n}: ${round(ans, 1)}.`], p: { row: d.rows.indexOf(r) } };
    } },
    projection: { label: 'Projections', kinds: ['sales', 'visitors'], make(d) {
      const r = pick(d.rows), last = r.v[r.v.length - 1], g = pick([5, 8, 10, 12, 15, 20, 25]), ans = last * (1 + g / 100);
      const what = d.kind === 'sales' ? `${r.name}'s sales rise by ${g}% from ${d.cols[d.cols.length - 1]} to the next quarter` : `visitors rise by ${g}% in the month after ${d.cols[d.cols.length - 1]}`;
      return { text: `If ${what}, what will the new figure be?`, ans, fmt: d.kind === 'sales' ? F.gbpk : F.k,
        wrong: [last + g, last * g / 100, last * (1 - g / 100), r.v[0] * (1 + g / 100)],
        why: `Increase by ${g}%: ${last} × ${round(1 + g / 100, 2)} = ${round(ans, 1)}`,
        steps: [`Start from the latest figure: ${last}.`, `A ${g}% rise means multiplying by ${round(1 + g / 100, 2)}.`, `${last} × ${round(1 + g / 100, 2)} = ${round(ans, 1)}.`], p: { row: d.rows.indexOf(r), g } };
    } },
    perHead: { label: 'Per person', kinds: ['offices'], make(d) {
      const r = pick(d.rows), [staff, spend] = r.v, ans = spend / staff;
      return { text: `How much did the ${r.name} office spend on training per member of staff?`, ans, fmt: v => F.gbp(v, 2),
        wrong: [staff / spend * 1000, spend / (staff + 5), ans * 1.1, sum(d.rows.map(x => x.v[1])) / sum(d.rows.map(x => x.v[0]))],
        why: `Per person = total ÷ number of people: £${commas(spend, 0)} ÷ ${staff} = ${F.gbp(ans, 2)}`,
        steps: [`Find ${r.name}'s spend (£${commas(spend, 0)}) and staff (${staff}).`, `Divide spend by staff: ${spend} ÷ ${staff} = ${F.gbp(ans, 2)}.`], p: { row: d.rows.indexOf(r) } };
    } },
    ratio: { label: 'Ratios', kinds: ['offices'], make(d) {
      const [a, b] = shuffle(d.rows).slice(0, 2), x = a.v[0], y = b.v[0], g = gcd(x, y); if (x === y) return null;
      const ans = `${x / g}:${y / g}`, alt = [`${y / g}:${x / g}`, `${x}:${y}`, `${x / g + 1}:${y / g}`, `${x / 5}:${y / 5}`, `${x / g}:${y / g + 1}`];
      return { text: `What is the ratio of staff in ${a.name} to staff in ${b.name}, in its simplest form?`, ans, fmt: v => v, wrongText: alt,
        why: `${x}:${y}. Both divide by ${g}, giving ${ans}`, steps: [`Write the staff numbers in the order asked: ${a.name} first, so ${x}:${y}.`, `Find the biggest number that divides both: ${g}.`, `Divide both sides by ${g}: ${ans}.`], p: { a: d.rows.indexOf(a), b: d.rows.indexOf(b) } };
    } },
    discount: { label: 'Discounts', kinds: ['prices'], make(d) {
      const r = pick(d.rows), [price, off] = r.v, n = R(2, 6), ans = price * (1 - off / 100) * n;
      return { text: `How much would ${n} ${r.name.toLowerCase()}s cost in total after the discount?`, ans, fmt: v => F.gbp(v, 2),
        wrong: [price * n - off, price * off / 100 * n, price * (1 - off / 100), price * n * (1 + off / 100)],
        why: `${off}% off means paying ${100 - off}%: £${price} × ${round(1 - off / 100, 2)} × ${n} = ${F.gbp(ans, 2)}`,
        steps: [`${off}% off means you pay ${100 - off}% of the price.`, `One costs £${price} × ${round(1 - off / 100, 2)} = ${F.gbp(price * (1 - off / 100), 2)}.`, `Times ${n}: ${F.gbp(ans, 2)}.`], p: { row: d.rows.indexOf(r), n } };
    } },
    reverse: { label: 'Reverse percentages', kinds: ['prices'], make(d) {
      const r = pick(d.rows), off = r.v[1], paid = R(20, 300) * 5, ans = paid / (1 - off / 100);
      return { text: `A different item in the same sale also had ${off}% off, and a customer paid £${paid} for it. What was its price before the discount?`, ans, fmt: v => F.gbp(v, 2),
        wrong: [paid * (1 + off / 100), paid + off, paid / (off / 100), paid * (1 - off / 100)],
        why: `£${paid} is ${100 - off}% of the original price, so original = ${paid} ÷ ${round(1 - off / 100, 2)} = ${F.gbp(ans, 2)}. Adding ${off}% to £${paid} is the classic mistake`,
        steps: [`After ${off}% off, the customer pays ${100 - off}% of the original.`, `So £${paid} = ${100 - off}% of the original price.`, `Divide by ${round(1 - off / 100, 2)}: ${paid} ÷ ${round(1 - off / 100, 2)} = ${F.gbp(ans, 2)}.`], p: { row: d.rows.indexOf(r), paid } };
    } },
    convert: { label: 'Currency conversion', kinds: ['travel'], make(d) {
      const r = pick(d.rows), gbp = r.v[0], { eur, usd } = d.rates;
      if (Math.random() < .5) { const ans = gbp * eur;
        return { text: `What is the ${r.name.toLowerCase()} cost in euros?`, ans, fmt: v => F.eur(v, 2), wrong: [gbp / eur, gbp * usd, gbp + eur, ans * 1.1],
          why: `Pounds to euros: multiply by the rate. ${gbp} × ${eur} = ${F.eur(ans, 2)}`, steps: [`£1 = €${eur}, so each pound becomes ${eur} euros.`, `${gbp} × ${eur} = ${F.eur(ans, 2)}.`], p: { mode: 'toEur', row: d.rows.indexOf(r) } }; }
      const cost = R(40, 600) * 5, ans = cost / usd;
      return { text: `A taxi firm charges $${commas(cost, 0)} for transfers. How much is that in pounds?`, ans, fmt: v => F.gbp(v, 2), wrong: [cost * usd, cost / eur, cost - usd, ans * .9],
        why: `Dollars to pounds: divide by the rate. ${cost} ÷ ${usd} = ${F.gbp(ans, 2)}`, steps: [`£1 = $${usd}, so to go from dollars to pounds you divide.`, `${cost} ÷ ${usd} = ${F.gbp(ans, 2)}.`, `Check: the pound figure should be smaller than the dollar figure.`], p: { mode: 'toGbp', cost } };
    } },
    budget: { label: 'Totals and differences', kinds: ['travel'], make(d) {
      const t = sum(d.rows.map(x => x.v[0])), ans = t * d.rates.usd;
      return { text: `What is the whole trip budget in US dollars?`, ans, fmt: v => F.usd(v, 2), wrong: [t / d.rates.usd, t * d.rates.eur, t + d.rates.usd, sum(d.rows.slice(0, 3).map(x => x.v[0])) * d.rates.usd],
        why: `Total in pounds: ${d.rows.map(x => x.v[0]).join(' + ')} = £${commas(t, 0)}. Then × ${d.rates.usd} = ${F.usd(ans, 2)}`,
        steps: [`Add the costs: ${d.rows.map(x => x.v[0]).join(' + ')} = £${commas(t, 0)}.`, `Convert: £1 = $${d.rates.usd}, so multiply: ${t} × ${d.rates.usd} = ${F.usd(ans, 2)}.`], p: {} };
    } },
  };
  const FAMS = Object.keys(FAM);

  /* ---------- Build options ---------- */
  function options(q) {
    const right = typeof q.ans === 'string' ? q.ans : q.fmt(q.ans);
    const seen = new Set([right]), list = [{ s: right, ok: true }];
    // Money and counts can't be negative or zero; a percentage change can be either sign.
    const pool = q.wrongText || q.wrong.filter(v => Number.isFinite(v) && (q.fam === 'pctChange' ? v !== 0 : v > 0)).map(q.fmt);
    for (const s of pool) { if (list.length >= 5) break; if (s && !seen.has(s) && !/NaN|Infinity/.test(s)) { seen.add(s); list.push({ s, ok: false }); } }
    let guard = 0;
    while (list.length < 5 && guard++ < 50) {
      const s = typeof q.ans === 'string' ? `${R(1, 9)}:${R(1, 9)}` : q.fmt(q.ans * (1 + pick([-.3, -.2, -.12, .12, .2, .3, .45])));
      if (!seen.has(s)) { seen.add(s); list.push({ s, ok: false }); }
    }
    return shuffle(list);
  }

  function question(d, fam) {
    const fams = fam ? [fam] : shuffle(FAMS.filter(f => FAM[f].kinds.includes(d.kind)));
    for (const f of fams) {
      if (!FAM[f].kinds.includes(d.kind)) continue;
      for (let t = 0; t < 12; t++) {
        const q = FAM[f].make(d); if (!q) continue;
        // Reject answers that sit on a rounding boundary (e.g. 101.85 to 1 dp): a fair test never depends on how you round.
        if (typeof q.ans === 'number' && q.fmt(q.ans * (1 + 1e-9) + 1e-9) !== q.fmt(q.ans * (1 - 1e-9) - 1e-9)) continue;
        q.fam = f; q.label = FAM[f].label; q.opts = options(q); return q;
      }
    }
    return null;
  }
  const kindsFor = fam => fam ? FAM[fam].kinds : Object.keys(DATA);
  const dataset = fam => DATA[pick(kindsFor(fam))]();

  /* A run of questions: each dataset is used for two questions in a row (as in most tests). */
  function set(n, fam) {
    const out = [], seen = new Set(), used = {}; let d, guard = 0;
    while (out.length < n && guard++ < n * 40) {
      if (out.length % 2 === 0 && !d) d = dataset(fam);
      const q = question(d, fam);
      // No repeated questions, and no question type more than a quarter of a mixed set.
      if (!q || seen.has(q.text) || (!fam && (used[q.fam] || 0) >= Math.max(2, Math.ceil(n / 4)))) { d = dataset(fam); continue; }
      seen.add(q.text); used[q.fam] = (used[q.fam] || 0) + 1; out.push({ data: d, q });
      if (out.length % 2 === 0) d = null;
    }
    return out;
  }

  /* ---------- True / False / Cannot say (Aon-style quick-fire) ---------- */
  function statement(d) {
    const roll = Math.random();
    if (roll < .22) { // Cannot say: about something the data doesn't show
      const r = pick(d.rows);
      const s = d.kind === 'sales' ? pick([`${r.name} had more customers in ${d.cols[1]} than in ${d.cols[0]}.`, `${r.name} made a profit in ${d.cols[2]}.`, `${r.name}'s sales were higher in March than in February.`, `${r.name} will sell more next ${d.cols[0]} than this ${d.cols[0]}.`])
        : `Most visitors in ${d.cols[2]} came from the UK.`;
      return { text: s, ans: 'Cannot say', p: { t: 'cs' }, why: 'The table doesn\'t include that information, so you can\'t tell either way. Don\'t use outside knowledge or guesses.' };
    }
    const t = pick(d.kind === 'sales' ? ['higher', 'rose', 'quarter', 'total'] : ['higher', 'rose']);
    const r = pick(d.rows), a = R(0, d.cols.length - 2), b = R(a + 1, d.cols.length - 1);
    if (t === 'higher') { const v = r.v[b] > r.v[a];
      if (r.v[a] === r.v[b]) return statement(d);
      const subj = d.kind === 'sales' ? `${r.name}'s sales were` : 'There were more visitors';
      return { text: d.kind === 'sales' ? `${subj} higher in ${d.cols[b]} than in ${d.cols[a]}.` : `${subj} in ${d.cols[b]} than in ${d.cols[a]}.`, ans: v ? 'True' : 'False', p: { t, row: d.rows.indexOf(r), a, b }, why: `${d.cols[b]}: ${r.v[b]}, ${d.cols[a]}: ${r.v[a]}.` }; }
    if (t === 'rose') { const x = r.v[a], y = r.v[a + 1], ch = (y - x) / x * 100, cut = pick([5, 10, 15, 20]);
      if (Math.abs(ch - cut) < .5) return statement(d);
      const subj = d.kind === 'sales' ? `${r.name}'s sales` : 'Visitors';
      return { text: `${subj} rose by more than ${cut}% from ${d.cols[a]} to ${d.cols[a + 1]}.`, ans: ch > cut ? 'True' : 'False', p: { t, row: d.rows.indexOf(r), a, cut }, why: `(${y} − ${x}) ÷ ${x} × 100 = ${F.pct(ch)}.` }; }
    if (t === 'quarter') { const c = R(0, 3), tot = sum(d.rows.map(x => x.v[c])), sh = r.v[c] / tot * 100;
      if (Math.abs(sh - 25) < .5) return statement(d);
      return { text: `${r.name} made more than a quarter of all ${d.cols[c]} sales.`, ans: sh > 25 ? 'True' : 'False', p: { t, row: d.rows.indexOf(r), c }, why: `${r.v[c]} ÷ ${tot} × 100 = ${F.pct(sh)}, against 25%.` }; }
    const c = R(0, 3), tot = sum(d.rows.map(x => x.v[c])), cut = Math.round(tot * (1 + pick([-.08, -.04, .04, .08])) / 10) * 10;
    if (cut === tot) return statement(d);
    return { text: `Total sales across all regions in ${d.cols[c]} were more than £${cut}k.`, ans: tot > cut ? 'True' : 'False', p: { t: 'total', c, cut }, why: `${d.rows.map(x => x.v[c]).join(' + ')} = ${tot}.` };
  }
  function tfcSet(n) {
    const out = []; let d;
    while (out.length < n) { if (out.length % 5 === 0) d = DATA[pick(['sales', 'sales', 'visitors'])](); const s = statement(d); s.fam = 'tfc-' + (s.p.t === 'cs' ? 'cs' : 'calc'); s.label = s.p.t === 'cs' ? 'Spotting "cannot say"' : 'Checking statements'; out.push({ data: d, q: s }); }
    return out;
  }

  /* ---------- Self-test: recompute every answer a second way ---------- */
  function recompute(d, q) {
    const p = q.p, row = p.row != null ? d.rows[p.row].v : null, col = c => d.rows.map(x => x.v[c]);
    switch (q.fam) {
      case 'pctChange': return (row[p.b] / row[p.a] - 1) * 100;
      case 'share': return 100 * row[p.c] / col(p.c).reduce((s, v) => s + v);
      case 'total': return p.mode === 'sum' ? col(p.c).reduce((s, v) => s + v) : Math.max(...col(p.c)) - Math.min(...col(p.c));
      case 'average': return row.reduce((s, v) => s + v) / row.length;
      case 'projection': return row[row.length - 1] + row[row.length - 1] * p.g / 100;
      case 'perHead': return row[1] / row[0];
      case 'ratio': { const x = d.rows[p.a].v[0], y = d.rows[p.b].v[0]; let g = Math.min(x, y); while (x % g || y % g) g--; return `${x / g}:${y / g}`; }
      case 'discount': return row[0] * p.n - row[0] * p.n * row[1] / 100;
      case 'reverse': return p.paid * 100 / (100 - row[1]);
      case 'convert': return p.mode === 'toEur' ? row[0] * d.rates.eur : p.cost / d.rates.usd;
      case 'budget': return d.rows.reduce((s, x) => s + x.v[0], 0) * d.rates.usd;
    }
  }
  function recomputeTfc(d, q) {
    const p = q.p; if (p.t === 'cs') return 'Cannot say';
    const row = p.row != null ? d.rows[p.row].v : null;
    if (p.t === 'higher') return row[p.b] > row[p.a] ? 'True' : 'False';
    if (p.t === 'rose') return (row[p.a + 1] - row[p.a]) * 100 > p.cut * row[p.a] ? 'True' : 'False';
    if (p.t === 'quarter') return row[p.c] * 4 > d.rows.reduce((s, x) => s + x.v[p.c], 0) ? 'True' : 'False';
    if (p.t === 'total') return d.rows.reduce((s, x) => s + x.v[p.c], 0) > p.cut ? 'True' : 'False';
  }
  function selfTest(n = 2000) {
    const bad = [];
    for (let i = 0; i < n; i++) {
      for (const f of FAMS) {
        let d, q; for (let t = 0; t < 5 && !q; t++) { d = DATA[pick(FAM[f].kinds)](); q = question(d, f); }
        if (!q) { bad.push(`${f}: no question`); continue; }
        const want = recompute(d, q), wantS = typeof want === 'string' ? want : q.fmt(want);
        const ok = q.opts.filter(o => o.ok);
        if (q.opts.length !== 5) bad.push(`${f}: ${q.opts.length} options`);
        if (ok.length !== 1) bad.push(`${f}: ${ok.length} correct options`);
        else if (ok[0].s !== wantS) bad.push(`${f}: marked ${ok[0].s}, recomputed ${wantS} (${q.text})`);
        if (new Set(q.opts.map(o => o.s)).size !== q.opts.length) bad.push(`${f}: repeated option`);
        if (q.opts.some(o => !o.s || /NaN|Infinity|undefined/.test(o.s))) bad.push(`${f}: broken option`);
      }
      for (const { data, q } of tfcSet(5)) { const w = recomputeTfc(data, q); if (w !== q.ans) bad.push(`tfc ${q.p.t}: marked ${q.ans}, recomputed ${w} (${q.text})`); }
      if (bad.length > 20) break;
    }
    return bad.length ? 'FAIL\n' + [...new Set(bad)].slice(0, 20).join('\n') : `ok: ${n} rounds, ${n * FAMS.length} questions and ${n * 5} statements recomputed`;
  }

  return { set, tfcSet, question, dataset, FAM, FAMS, F, selfTest, round, sum };
})();
