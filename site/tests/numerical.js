/* BreakIn numerical reasoning: question generator.
   Every question is built from random data and its answer is computed, never typed. Wrong options
   are the classic mistakes (dividing by the new value, converting the wrong way, missing a step).
   Families marked multi take three or more steps, like most real SHL-style questions; the timed
   test leans on them. BTNum.selfTest(n) regenerates n rounds and recomputes every answer a second,
   independent way, and checks the typed-answer marking (spec, checkTyped) accepts the right answer
   however it's written and rejects a near miss.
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
  const sn = v => neg(v) + Math.abs(v); // a signed number in working, with a real minus sign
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
  const TRIP = { Flights: 'flights', Hotel: 'the hotel', 'Train passes': 'train passes', Meals: 'meals', 'Conference fee': 'the conference fee' };
  const step = (v, pcts, m) => Math.max(m, Math.round(v * (1 + pick(pcts)) / m) * m);

  const DATA = {
    sales() {
      const rows = shuffle(REGIONS).slice(0, 5).map(name => { let v = R(8, 40) * 10; return { name, v: [0, 1, 2, 3].map(k => (v = k ? step(v, [-.2, -.15, -.1, .1, .15, .2, .25, .3, .4], 5) : v)) }; });
      return { kind: 'sales', title: 'Quarterly sales by region (£ thousands)', cols: ['Q1', 'Q2', 'Q3', 'Q4'], rows, chart: 'bars' };
    },
    offices() {
      const rows = shuffle(OFFICES).slice(0, 5).map(name => { const staff = R(3, 16) * 5; return { name, v: [staff, staff * R(30, 140) + R(0, 9) * 10] }; });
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
        wrong: [[(y - x) / y * 100, 'divide by the new value instead of the starting one'], [-ans, 'get the direction the wrong way round'], [(y - x), 'stop at the difference and never turn it into a percentage'], ans + pick([-5, 5, 10])],
        why: `Percentage change = (new − old) ÷ old × 100 = (${y} − ${x}) ÷ ${x} × 100 = ${F.pct(ans)}`,
        steps: [`Find the two values: ${d.cols[a]} = ${x}, ${d.cols[b]} = ${y}.`, `Work out the change: ${y} − ${x} = ${sn(y - x)}.`, `Divide by the starting value (${d.cols[a]}), not the new one: ${sn(y - x)} ÷ ${x} = ${sn(round((y - x) / x, 4))}.`, `Multiply by 100: ${F.pct(ans)}.`],
        p: { row: d.rows.indexOf(r), a, b } };
    } },
    share: { label: 'Share of a total', kinds: ['sales', 'offices'], make(d) {
      const c = d.kind === 'sales' ? R(0, 3) : 0, r = pick(d.rows), col = d.rows.map(x => x.v[c]), tot = sum(col), ans = r.v[c] / tot * 100;
      const what = d.kind === 'sales' ? `${d.cols[c]} sales came from ${r.name}` : `all staff work in ${r.name}`;
      return { text: `What percentage of ${what}?`, ans, fmt: F.pct,
        wrong: [[r.v[c] / (tot - r.v[c]) * 100, 'divide by everyone else instead of the whole total'], 25, ans + pick([-4, 4, 6]), [r.v[c] / Math.max(...col) * 100, 'divide by the biggest figure instead of the total']],
        why: `Share = part ÷ total × 100. The total is ${col.join(' + ')} = ${tot}, so ${r.v[c]} ÷ ${tot} × 100 = ${F.pct(ans)}`,
        steps: [`Add up the whole column: ${col.join(' + ')} = ${tot}.`, `Divide ${r.name}'s figure by the total: ${r.v[c]} ÷ ${tot} = ${round(r.v[c] / tot, 4)}.`, `Multiply by 100: ${F.pct(ans)}.`],
        p: { row: d.rows.indexOf(r), c } };
    } },
    total: { label: 'Totals and differences', kinds: ['sales'], make(d) {
      const c = R(0, 3), col = d.rows.map(x => x.v[c]);
      if (Math.random() < .5) { const ans = sum(col);
        return { text: `What were total sales across all five regions in ${d.cols[c]}?`, ans, fmt: F.gbpk, wrong: [ans - pick([10, 15, 20]), ans + pick([10, 15, 25]), [sum(col.slice(0, 4)), 'leave out one of the five regions'], ans * 1000 / 100],
          why: `Add the ${d.cols[c]} column: ${col.join(' + ')} = ${ans}, in £ thousands`, steps: [`Use the ${d.cols[c]} column only.`, `${col.join(' + ')} = ${ans}.`, `The table is in £ thousands, so that's ${F.gbpk(ans)}.`], p: { mode: 'sum', c } }; }
      const hi = Math.max(...col), lo = Math.min(...col), ans = hi - lo; if (!ans) return null;
      return { text: `In ${d.cols[c]}, how much more did the highest-selling region sell than the lowest?`, ans, fmt: F.gbpk, wrong: [[hi, 'give the highest figure instead of the difference'], ans + 5, Math.abs(ans - 10) || ans + 15, [hi + lo, 'add the two instead of subtracting']],
        why: `Highest minus lowest in ${d.cols[c]}: ${hi} − ${lo} = ${ans}`, steps: [`Find the highest (${hi}) and lowest (${lo}) in ${d.cols[c]}.`, `Subtract: ${hi} − ${lo} = ${F.gbpk(ans)}.`], p: { mode: 'diff', c } };
    } },
    average: { label: 'Averages', kinds: ['sales', 'visitors'], make(d) {
      const r = pick(d.rows), n = r.v.length, ans = sum(r.v) / n;
      return { text: d.kind === 'sales' ? `What were ${r.name}'s average quarterly sales?` : 'What was the average number of visitors per month?', ans, fmt: d.kind === 'sales' ? F.gbpk : F.k,
        wrong: [[sum(r.v) / (n - 1), `divide by ${n - 1} instead of ${n}`], [(Math.max(...r.v) + Math.min(...r.v)) / 2, 'average only the highest and lowest'], ans + pick([-5, 5, 10]), [r.v[Math.floor(n / 2)], 'take a middle value instead of adding them all up']],
        why: `Average = total ÷ how many: (${r.v.join(' + ')}) ÷ ${n} = ${sum(r.v)} ÷ ${n} = ${(d.kind === 'sales' ? F.gbpk : F.k)(ans)}`,
        steps: [`Add all ${n} values: ${r.v.join(' + ')} = ${sum(r.v)}.`, `Divide by ${n}: ${(d.kind === 'sales' ? F.gbpk : F.k)(ans)}.`], p: { row: d.rows.indexOf(r) } };
    } },
    projection: { label: 'Projections', kinds: ['sales', 'visitors'], make(d) {
      const r = pick(d.rows), last = r.v[r.v.length - 1], g = pick([5, 8, 10, 12, 15, 20, 25]), ans = last * (1 + g / 100);
      const what = d.kind === 'sales' ? `${r.name}'s sales rise by ${g}% from ${d.cols[d.cols.length - 1]} to the next quarter` : `visitors rise by ${g}% in the month after ${d.cols[d.cols.length - 1]}`;
      return { text: `If ${what}, what will the new figure be?`, ans, fmt: d.kind === 'sales' ? F.gbpk : F.k,
        wrong: [[last + g, `add ${g} instead of ${g}%`], [last * g / 100, 'work out the increase but forget to add it on'], [last * (1 - g / 100), 'take the percentage off instead of adding it'], [r.v[0] * (1 + g / 100), 'start from the first figure instead of the latest']],
        why: `Increase by ${g}%: ${last} × ${round(1 + g / 100, 2)} = ${(d.kind === 'sales' ? F.gbpk : F.k)(ans)}`,
        steps: [`Start from the latest figure: ${last}.`, `A ${g}% rise means multiplying by ${round(1 + g / 100, 2)}.`, `${last} × ${round(1 + g / 100, 2)} = ${(d.kind === 'sales' ? F.gbpk : F.k)(ans)}.`], p: { row: d.rows.indexOf(r), g } };
    } },
    perHead: { label: 'Per person', kinds: ['offices'], make(d) {
      const r = pick(d.rows), [staff, spend] = r.v, ans = spend / staff;
      return { text: `How much did the ${r.name} office spend on training per member of staff?`, ans, fmt: v => F.gbp(v, 2),
        wrong: [[staff / spend * 1000, 'divide staff by spend, the wrong way round'], spend / (staff + 5), ans * 1.1, [sum(d.rows.map(x => x.v[1])) / sum(d.rows.map(x => x.v[0])), 'work out the figure for all offices together']],
        why: `Per person = total ÷ number of people: £${commas(spend, 0)} ÷ ${staff} = ${F.gbp(ans, 2)}`,
        steps: [`Find ${r.name}'s spend (£${commas(spend, 0)}) and staff (${staff}).`, `Divide spend by staff: ${spend} ÷ ${staff} = ${F.gbp(ans, 2)}.`], p: { row: d.rows.indexOf(r) } };
    } },
    ratio: { label: 'Ratios', kinds: ['offices'], make(d) {
      const [a, b] = shuffle(d.rows).slice(0, 2), x = a.v[0], y = b.v[0], g = gcd(x, y); if (x === y) return null;
      const ans = `${x / g}:${y / g}`, alt = [{ s: `${y / g}:${x / g}`, m: `put the offices in the wrong order (${a.name} comes first)` }, { s: `${x}:${y}`, m: 'stop before simplifying' }, `${x / g + 1}:${y / g}`, { s: `${x / 5}:${y / 5}`, m: 'divide by 5 but not by the biggest number that goes into both' }, `${x / g}:${y / g + 1}`];
      return { text: `What is the ratio of staff in ${a.name} to staff in ${b.name}, in its simplest form?`, ans, fmt: v => v, wrongText: alt,
        why: `${x}:${y}. Both divide by ${g}, giving ${ans}`, steps: [`Write the staff numbers in the order asked: ${a.name} first, so ${x}:${y}.`, `Find the biggest number that divides both: ${g}.`, `Divide both sides by ${g}: ${ans}.`], p: { a: d.rows.indexOf(a), b: d.rows.indexOf(b) } };
    } },
    discount: { label: 'Discounts', kinds: ['prices'], make(d) {
      const r = pick(d.rows), [price, off] = r.v, n = R(2, 6), ans = price * (1 - off / 100) * n;
      return { text: `How much would ${n} ${r.name.toLowerCase()}s cost in total after the discount?`, ans, fmt: v => F.gbp(v, 2),
        wrong: [[price * n - off, `take off £${off} instead of ${off}%`], [price * off / 100 * n, 'work out the discount itself instead of the price after it'], [price * (1 - off / 100), `stop at the price of one instead of ${n}`], [price * n * (1 + off / 100), 'add the discount instead of taking it off']],
        why: `${off}% off means paying ${100 - off}%: £${price} × ${round(1 - off / 100, 2)} × ${n} = ${F.gbp(ans, 2)}`,
        steps: [`${off}% off means you pay ${100 - off}% of the price.`, `One costs £${price} × ${round(1 - off / 100, 2)} = ${F.gbp(price * (1 - off / 100), 2)}.`, `Times ${n}: ${F.gbp(ans, 2)}.`], p: { row: d.rows.indexOf(r), n } };
    } },
    reverse: { label: 'Reverse percentages', kinds: ['prices'], make(d) {
      const r = pick(d.rows), off = r.v[1], paid = R(20, 300) * 5, ans = paid / (1 - off / 100);
      return { text: `A different item in the same sale also had ${off}% off, and a customer paid £${commas(paid, 0)} for it. What was its price before the discount?`, ans, fmt: v => F.gbp(v, 2),
        wrong: [[paid * (1 + off / 100), `add ${off}% to the price paid. That's the classic mistake: ${off}% of the original isn't ${off}% of the sale price`], [paid + off, `add £${off} instead of working with percentages`], [paid / (off / 100), `divide by ${off}% instead of ${100 - off}%`], [paid * (1 - off / 100), 'take the discount off a second time']],
        why: `£${commas(paid, 0)} is ${100 - off}% of the original price, so original = ${paid} ÷ ${round(1 - off / 100, 2)} = ${F.gbp(ans, 2)}. Adding ${off}% to £${commas(paid, 0)} is the classic mistake`,
        steps: [`After ${off}% off, the customer pays ${100 - off}% of the original.`, `So £${commas(paid, 0)} = ${100 - off}% of the original price.`, `Divide by ${round(1 - off / 100, 2)}: ${paid} ÷ ${round(1 - off / 100, 2)} = ${F.gbp(ans, 2)}.`], p: { row: d.rows.indexOf(r), paid } };
    } },
    convert: { label: 'Currency conversion', kinds: ['travel'], make(d) {
      const r = pick(d.rows), gbp = r.v[0], { eur, usd } = d.rates;
      if (Math.random() < .5) { const ans = gbp * eur;
        return { text: `What is the budget for ${TRIP[r.name]} in euros?`, ans, fmt: v => F.eur(v, 2), wrong: [[gbp / eur, 'divide by the rate instead of multiplying'], [gbp * usd, 'use the dollar rate instead of the euro rate'], gbp + eur, ans * 1.1],
          why: `Pounds to euros: multiply by the rate. ${gbp} × ${eur} = ${F.eur(ans, 2)}`, steps: [`£1 = €${eur}, so each pound becomes ${eur} euros.`, `${gbp} × ${eur} = ${F.eur(ans, 2)}.`], p: { mode: 'toEur', row: d.rows.indexOf(r) } }; }
      const cost = R(40, 600) * 5, ans = cost / usd;
      return { text: `A taxi firm charges $${commas(cost, 0)} for transfers. How much is that in pounds?`, ans, fmt: v => F.gbp(v, 2), wrong: [[cost * usd, 'multiply by the rate instead of dividing'], [cost / eur, 'use the euro rate instead of the dollar rate'], cost - usd, ans * .9],
        why: `Dollars to pounds: divide by the rate. ${cost} ÷ ${usd} = ${F.gbp(ans, 2)}`, steps: [`£1 = $${usd}, so to go from dollars to pounds you divide.`, `${cost} ÷ ${usd} = ${F.gbp(ans, 2)}.`, `Check: the pound figure should be smaller than the dollar figure.`], p: { mode: 'toGbp', cost } };
    } },
    budget: { label: 'Currency conversion', kinds: ['travel'], make(d) {
      const t = sum(d.rows.map(x => x.v[0])), ans = t * d.rates.usd;
      return { text: `What is the whole trip budget in US dollars?`, ans, fmt: v => F.usd(v, 2), wrong: [[t / d.rates.usd, 'divide by the rate instead of multiplying'], [t * d.rates.eur, 'use the euro rate instead of the dollar rate'], t + d.rates.usd, [sum(d.rows.slice(0, 3).map(x => x.v[0])) * d.rates.usd, 'leave out one of the costs']],
        why: `Total in pounds: ${d.rows.map(x => x.v[0]).join(' + ')} = £${commas(t, 0)}. Then × ${d.rates.usd} = ${F.usd(ans, 2)}`,
        steps: [`Add the costs: ${d.rows.map(x => x.v[0]).join(' + ')} = £${commas(t, 0)}.`, `Convert: £1 = $${d.rates.usd}, so multiply: ${t} × ${d.rates.usd} = ${F.usd(ans, 2)}.`], p: {} };
    } },

    /* Multi-step families: closer to real SHL-style questions, which usually need three or more steps. */
    totalChange: { label: 'Change in a total', multi: true, kinds: ['sales'], make(d) {
      const a = R(0, 2), b = R(a + 1, 3), ca = d.rows.map(x => x.v[a]), cb = d.rows.map(x => x.v[b]), ta = sum(ca), tb = sum(cb);
      if (ta === tb) return null;
      const ans = (tb - ta) / ta * 100, avgOfPcts = sum(d.rows.map(x => (x.v[b] - x.v[a]) / x.v[a] * 100)) / d.rows.length;
      return { text: `By what percentage did total sales across all five regions change from ${d.cols[a]} to ${d.cols[b]}?`, ans, fmt: F.pct,
        wrong: [[(tb - ta) / tb * 100, 'divide by the new total instead of the starting one'], [avgOfPcts, "average the five regions' percentage changes"], [-ans, 'get the direction the wrong way round'], ans + pick([-3, 3, 6])],
        why: `Totals: ${d.cols[a]} = ${ta}, ${d.cols[b]} = ${tb}. (${tb} − ${ta}) ÷ ${ta} × 100 = ${F.pct(ans)}. Averaging each region's percentage change gives the wrong answer, because the regions are different sizes`,
        steps: [`Add up the ${d.cols[a]} column: ${ca.join(' + ')} = ${ta}.`, `Add up the ${d.cols[b]} column: ${cb.join(' + ')} = ${tb}.`, `Change: ${tb} − ${ta} = ${sn(tb - ta)}.`, `Divide by the starting total and multiply by 100: ${sn(tb - ta)} ÷ ${ta} × 100 = ${F.pct(ans)}.`, `Don't average the five regions' percentage changes: bigger regions count for more.`],
        p: { a, b } };
    } },
    biggestRise: { label: 'Comparing growth', multi: true, kinds: ['sales'], make(d) {
      const a = R(0, 2), b = R(a + 1, 3), ch = d.rows.map(x => (x.v[b] - x.v[a]) / x.v[a] * 100), order = ch.map((c, k) => k).sort((x, y) => ch[y] - ch[x]);
      if (ch[order[0]] <= 0 || ch[order[0]] - ch[order[1]] < 1) return null; // a clear winner, by at least one percentage point
      const top = d.rows[order[0]], list = d.rows.map((x, k) => `${x.name} ${F.pct(ch[k])}`).join(', ');
      const absTop = d.rows.reduce((m, x) => x.v[b] - x.v[a] > m.v[b] - m.v[a] ? x : m);
      return { text: `Which region's sales grew by the largest percentage from ${d.cols[a]} to ${d.cols[b]}?`, ans: top.name, fmt: v => v,
        wrongText: d.rows.filter(x => x !== top).map(x => x === absTop ? { s: x.name, m: 'pick the biggest rise in pounds instead of in percentage terms' } : x.name),
        why: `Percentage change for each region: ${list}. ${top.name} grew most${absTop !== top ? `. ${absTop.name} had the biggest rise in pounds, but not in percentage terms` : ''}`,
        steps: [`For each region, work out (${d.cols[b]} − ${d.cols[a]}) ÷ ${d.cols[a]} × 100.`, `That gives: ${list}.`, `The largest is ${top.name} (${F.pct(ch[order[0]])}).`, `The biggest rise in pounds isn't always the biggest percentage rise: always divide by the starting figure.`],
        p: { a, b } };
    } },
    lowestPerHead: { label: 'Comparing per person', multi: true, kinds: ['offices'], make(d) {
      const per = d.rows.map(x => x.v[1] / x.v[0]), order = per.map((c, k) => k).sort((x, y) => per[x] - per[y]);
      if (per[order[1]] < per[order[0]] * 1.03) return null; // a clear lowest, at least 3% below the next
      const low = d.rows[order[0]], list = d.rows.map((x, k) => `${x.name} ${F.gbp(per[k], 2)}`).join(', '), leastSpend = d.rows.reduce((m, x) => x.v[1] < m.v[1] ? x : m);
      return { text: `Which office spent the least on training per member of staff?`, ans: low.name, fmt: v => v,
        wrongText: d.rows.filter(x => x !== low).map(x => x === leastSpend ? { s: x.name, m: 'pick the smallest total spend instead of the smallest per person' } : x.name),
        why: `Spend ÷ staff for each office: ${list}. ${low.name} is lowest. The office with the smallest total isn't always the lowest per person`,
        steps: [`For each office, divide training spend by staff.`, `That gives: ${list}.`, `The lowest is ${low.name} (${F.gbp(per[order[0]], 2)} per person).`],
        p: {} };
    } },
    budgetCount: { label: 'Budgets', multi: true, kinds: ['prices'], make(d) {
      const [ia, ib] = shuffle([0, 1, 2, 3]), A = d.rows[ia], B = d.rows[ib], nA = R(2, 5), k = R(3, 12);
      // Work in pence so the answer is exact: £price × (100 − discount) is the discounted price in pence.
      const unitA = A.v[0] * (100 - A.v[1]), unitB = B.v[0] * (100 - B.v[1]), costA = nA * unitA;
      const budget = Math.ceil((costA + k * unitB + Math.random() * unitB * .9) / 5000) * 50, left = budget * 100 - costA, ans = Math.floor(left / unitB);
      if (ans < 1) return null;
      const pl = r => r.name.toLowerCase() + 's', gbp = p => F.gbp(p / 100, 2);
      return { text: `A team has £${commas(budget, 0)} to spend in the sale. It buys ${nA} ${pl(A)} first. How many ${pl(B)} can it then buy with what's left?`, ans, fmt: v => F.num(v), int: true,
        wrong: [[Math.floor(left / (B.v[0] * 100)), `forget the discount on the ${pl(B)}`], [Math.floor((budget * 100 - nA * A.v[0] * 100) / unitB), `forget the discount on the ${pl(A)}`], Math.ceil(left / unitB) === ans ? ans + 1 : [Math.ceil(left / unitB), "round up, but you can't buy part of one"], [Math.floor(budget * 100 / unitB), `forget to pay for the ${pl(A)} first`]],
        why: `${A.name}s: £${A.v[0]} with ${A.v[1]}% off = ${gbp(unitA)} each, × ${nA} = ${gbp(costA)}. Left: £${commas(budget, 0)} − ${gbp(costA)} = ${gbp(left)}. ${B.name}s: £${B.v[0]} with ${B.v[1]}% off = ${gbp(unitB)} each. ${gbp(left)} ÷ ${gbp(unitB)} = ${round(left / unitB, 2)}, so ${ans} (you can't buy part of one)`,
        steps: [`Discounted ${A.name.toLowerCase()}: £${A.v[0]} × ${round(1 - A.v[1] / 100, 2)} = ${gbp(unitA)}. Times ${nA}: ${gbp(costA)}.`, `Money left: £${commas(budget, 0)} − ${gbp(costA)} = ${gbp(left)}.`, `Discounted ${B.name.toLowerCase()}: £${B.v[0]} × ${round(1 - B.v[1] / 100, 2)} = ${gbp(unitB)}.`, `${gbp(left)} ÷ ${gbp(unitB)} = ${round(left / unitB, 2)}. Round down: ${ans}.`],
        p: { a: ia, b: ib, nA, budget } };
    } },
    convertAfterRise: { label: 'Currency, two steps', multi: true, kinds: ['travel'], make(d) {
      const r = pick(d.rows), gbp = r.v[0], g = pick([5, 8, 10, 12, 15, 20]), { eur, usd } = d.rates, ans = gbp * (1 + g / 100) * eur;
      return { text: `If the budget for ${TRIP[r.name]} rises by ${g}%, what will it be in euros?`, ans, fmt: v => F.eur(v, 2),
        wrong: [[gbp * eur, `convert without adding the ${g}% first`], [gbp * (1 + g / 100) / eur, 'divide by the rate instead of multiplying'], [gbp * eur + g, `add ${g} instead of ${g}%`], [gbp * (1 + g / 100) * usd, 'use the dollar rate instead of the euro rate']],
        why: `Rise first: £${gbp} × ${round(1 + g / 100, 2)} = ${F.gbp(gbp * (1 + g / 100), 2)}. Then pounds to euros, multiply by ${eur}: ${F.eur(ans, 2)}`,
        steps: [`Increase by ${g}%: £${gbp} × ${round(1 + g / 100, 2)} = ${F.gbp(gbp * (1 + g / 100), 2)}.`, `£1 = €${eur}, so multiply by ${eur}.`, `${round(gbp * (1 + g / 100), 2)} × ${eur} = ${F.eur(ans, 2)}.`],
        p: { row: d.rows.indexOf(r), g } };
    } },
  };
  // A two-step family that also counts as multi-step (price after discount, then times how many).
  FAM.discount.multi = true;
  // Answers that can be negative (a fall).
  FAM.pctChange.signed = FAM.totalChange.signed = true;
  const FAMS = Object.keys(FAM);

  /* ---------- Build options ---------- */
  function options(q) {
    const right = typeof q.ans === 'string' ? q.ans : q.fmt(q.ans);
    const seen = new Set([right]), list = [{ s: right, ok: true }];
    // Money and counts can't be negative or zero; a percentage change can be either sign.
    // A wrong answer can be [value, mistake]: the mistake is shown to anyone who picks (or types) it.
    const ok = v => Number.isFinite(v) && (FAM[q.fam].signed ? v !== 0 : v > 0);
    const pool = q.wrongText ? q.wrongText.map(w => typeof w === 'string' ? { s: w } : w)
      : q.wrong.map(w => Array.isArray(w) ? { v: w[0], m: w[1] } : { v: w }).filter(w => ok(w.v)).map(w => ({ s: q.fmt(w.v), v: w.v, m: w.m }));
    for (const w of pool) {
      if (!w.s || /NaN|Infinity/.test(w.s)) continue;
      // Two mistakes can land on the same number: name both.
      const same = list.find(o => !o.ok && o.s === w.s);
      if (same) { if (w.m && same.m !== w.m) same.m = same.m ? `${same.m}, or ${w.m}` : w.m; continue; }
      if (list.length >= 5 || seen.has(w.s)) continue;
      seen.add(w.s); list.push({ s: w.s, ok: false, v: w.v, m: w.m });
    }
    let guard = 0;
    while (list.length < 5 && guard++ < 50) {
      // Whole-number answers (how many can you buy?) get near neighbours; others a nearby percentage.
      const v = typeof q.ans === 'string' ? null : q.int ? q.ans + pick([-3, -2, -1, 1, 2, 3, 4]) : q.ans * (1 + pick([-.3, -.2, -.12, .12, .2, .3, .45]));
      const s = v === null ? `${R(1, 9)}:${R(1, 9)}` : (FAM[q.fam].signed ? v !== 0 : v > 0) ? q.fmt(v) : null;
      if (s && !seen.has(s)) { seen.add(s); list.push({ s, ok: false }); }
    }
    return shuffle(list);
  }

  // pool: the families allowed (all of them if null). preferMulti: try multi-step families first.
  function question(d, pool, preferMulti) {
    let fams = shuffle((pool || FAMS).filter(f => FAM[f].kinds.includes(d.kind)));
    if (preferMulti) fams = [...fams.filter(f => FAM[f].multi), ...fams.filter(f => !FAM[f].multi)];
    for (const f of fams) {
      for (let t = 0; t < 12; t++) {
        const q = FAM[f].make(d); if (!q) continue;
        // Reject answers that sit on a rounding boundary (e.g. 101.85 to 1 dp): a fair test never depends on how you round.
        if (typeof q.ans === 'number' && q.fmt(q.ans * (1 + 1e-9) + 1e-9) !== q.fmt(q.ans * (1 - 1e-9) - 1e-9)) continue;
        q.fam = f; q.label = FAM[f].label; q.opts = options(q); return q;
      }
    }
    return null;
  }
  // Practising one type practises every family with that label (e.g. both kinds of total).
  const poolFor = fam => fam ? FAMS.filter(f => FAM[f].label === FAM[fam].label) : null;
  // kinds/cap: in a mixed test, no kind of table (sales, offices, prices, trip, visitors) more than cap times.
  const dataset = (pool, preferMulti, kinds, cap) => {
    const fams = pool || FAMS, multi = fams.filter(f => FAM[f].multi);
    const from = preferMulti && multi.length ? multi : fams;
    let ks = [...new Set(from.flatMap(f => FAM[f].kinds))];
    if (kinds) { const open = ks.filter(k => (kinds[k] || 0) < cap); if (open.length) ks = open; }
    return DATA[pick(ks)]();
  };

  /* A run of questions: each table is used for two questions in a row (as in most tests).
     multiShare: the share of questions that should be multi-step (the timed test uses 0.6).
     A mixed set spreads itself out like a real test: at most 2 questions of a type (or n/8), at most
     n/8 tables of each kind, and never the same type twice on one table. */
  function set(n, fam, multiShare = 0) {
    const pool = poolFor(fam), out = [], seen = new Set(), used = {}, kinds = {};
    const famCap = Math.max(2, Math.ceil(n / 8)), kindCap = Math.max(1, Math.ceil(n / 8));
    let d = null, guard = 0;
    while (out.length < n && guard++ < n * 40) {
      const preferMulti = Math.random() < multiShare, last = out[out.length - 1];
      let allow = pool || FAMS.filter(f => (used[f] || 0) < famCap);
      if (!pool && d && last && last.data === d) allow = allow.filter(f => f !== last.q.fam);
      if (!d) d = dataset(allow, preferMulti, pool ? null : kinds, kindCap);
      const q = question(d, allow, preferMulti);
      // No repeated questions: the same words about the same table. (Some types always use the same words, so the table counts too.)
      const key = q && q.text + '|' + JSON.stringify(d.rows);
      if (!q || seen.has(key)) { d = null; continue; }
      if (!last || last.data !== d) kinds[d.kind] = (kinds[d.kind] || 0) + 1;
      seen.add(key); used[q.fam] = (used[q.fam] || 0) + 1; out.push({ data: d, q });
      if (out.length % 2 === 0) d = null;
    }
    return out;
  }

  /* ---------- True / False / Cannot say (Aon-style quick-fire) ---------- */
  function statement(d) {
    const roll = Math.random();
    if (roll < .22) { // Cannot say: about something the data doesn't show
      // The tempting ones sound like the table: they're about a period where the figure did rise, so "True" feels right.
      const r = pick(d.rows), up = [0, 1, 2].filter(k => r.v[k + 1] > r.v[k]), k = up.length ? pick(up) : 0, a = d.cols[k], b = d.cols[k + 1];
      const other = pick(d.rows.filter(x => x !== r));
      const s = d.kind === 'sales' ? pick([`${r.name} had more customers in ${b} than in ${a}.`, `${r.name} made a profit in ${d.cols[2]}.`, `${r.name}'s sales were higher in March than in February.`,
          `${r.name} will sell more next ${d.cols[0]} than this ${d.cols[0]}.`, `${r.name} sold more items in ${b} than in ${a}.`, `${r.name}'s ${b} sales were higher than in ${b} last year.`,
          `${r.name} has more staff than ${other.name}.`, `${r.name}'s sales rose in ${b} because its prices went up.`])
        : pick([`Most visitors in ${d.cols[2]} came from the UK.`, `More visitors bought something in ${b} than in ${a}.`, `There were more first-time visitors in ${b} than in ${a}.`,
          `Visitors spent longer on the site in ${b} than in ${a}.`, `The site had more visitors in ${b} than in ${b} last year.`, `The busiest single day was in ${b}.`]);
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
  // Five statements per table, never the same statement twice in a test.
  function tfcSet(n) {
    const out = [], seen = new Set(); let d, guard = 0;
    while (out.length < n && guard++ < n * 50) {
      if (out.length % 5 === 0 && (!out.length || out[out.length - 1].data === d)) d = DATA[pick(['sales', 'sales', 'visitors'])]();
      const s = statement(d);
      if (seen.has(s.text)) continue;
      seen.add(s.text); s.fam = 'tfc-' + (s.p.t === 'cs' ? 'cs' : 'calc'); s.label = s.p.t === 'cs' ? 'Spotting "cannot say"' : 'Checking statements'; out.push({ data: d, q: s });
    }
    return out;
  }

  /* ---------- Typed answers (Cappfinity-style: no options to pick from) ---------- */
  // How a typed answer is read: what unit it's in, how close it must be, and the hint under the box.
  // Close enough = right to the precision asked for, allowing for rounding along the way
  // (0.1 percentage points, or 0.1% of a money amount). Whole numbers must be exact.
  function spec(q) {
    if (typeof q.ans === 'string') return /^\d+:\d+$/.test(q.ans) ? { kind: 'ratio', hint: 'Type a ratio in its simplest form, like 3:2.' } : { kind: 'pick', hint: 'Choose one.' };
    const s = q.fmt(q.ans), pre = (s.match(/[£€$]/) || [''])[0], suf = /%$/.test(s) ? '%' : /k$/.test(s) ? 'k' : '';
    const signed = !!FAM[q.fam].signed, tol = q.int ? 0 : suf === '%' ? 0.1 : Math.max(0.01, Math.abs(q.ans) * 0.001);
    const money = { '£': ['pounds', 'penny'], '€': ['euros', 'cent'], '$': ['dollars', 'cent'] }[pre];
    const hint = q.int ? 'Type a whole number.'
      : suf === '%' ? `Type a percentage to 1 decimal place.${signed ? ' Use a minus sign for a fall.' : ''}`
      : suf === 'k' ? `Type it in ${pre ? pre + ' ' : ''}thousands, as the table shows it, to 2 decimal places if needed.`
      : money ? `Type it in ${money[0]}, to the nearest ${money[1]}.` : 'Type a number.';
    return { kind: 'num', pre, suf, tol, signed, hint };
  }
  // Reads what someone typed: ignores £ € $ % k, commas and spaces; any dash counts as a minus.
  function readNum(s) {
    s = String(s).trim().replace(/[−–—]/g, '-').replace(/[£€$,\s]/g, '').replace(/[%kK]$/, '');
    return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? parseFloat(s) : NaN;
  }
  // true / false, or null if it isn't an answer at all (so the page can ask again instead of marking it).
  function checkTyped(q, typed) {
    const sp = spec(q), t = String(typed == null ? '' : typed).trim();
    if (!t) return null;
    if (sp.kind === 'pick') return t === q.ans;
    if (sp.kind === 'ratio') { const m = t.match(/^(\d+)\s*(?::|to)\s*(\d+)$/i); return m ? `${+m[1]}:${+m[2]}` === q.ans : null; }
    const v = readNum(t); if (!Number.isFinite(v)) return null;
    const near = x => Math.abs(x - q.ans) <= sp.tol + 1e-9;
    return near(v) || (sp.suf === 'k' && near(v / 1000)); // £245,500 for £245.5k is fine too
  }

  // The known mistake a typed answer matches, if any (e.g. typing the sale price plus 30%).
  function typedMistake(q, typed) {
    const o = (q.opts || []).find(o => !o.ok && o.m && (typeof q.ans === 'string' ? o.s === String(typed).trim() : Number.isFinite(o.v) && checkTyped({ ...q, ans: o.v }, typed)));
    return o ? o.m : null;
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
      case 'totalChange': { const ta = col(p.a).reduce((s, v) => s + v), tb = col(p.b).reduce((s, v) => s + v); return 100 * tb / ta - 100; }
      case 'biggestRise': { let best = null, bv = -Infinity; for (const x of d.rows) { const v = x.v[p.b] / x.v[p.a]; if (v > bv) { bv = v; best = x.name; } } return best; }
      case 'lowestPerHead': { let best = null, bv = Infinity; for (const x of d.rows) { const v = x.v[1] / x.v[0]; if (v < bv) { bv = v; best = x.name; } } return best; }
      case 'budgetCount': { const A = d.rows[p.a].v, B = d.rows[p.b].v; return Math.floor((p.budget - p.nA * A[0] * (1 - A[1] / 100)) / (B[0] * (1 - B[1] / 100)) + 1e-9); }
      case 'convertAfterRise': return (row[0] + row[0] * p.g / 100) * d.rates.eur;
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
        let d, q; for (let t = 0; t < 20 && !q; t++) { d = DATA[pick(FAM[f].kinds)](); q = question(d, [f]); }
        if (!q) { bad.push(`${f}: no question`); continue; }
        const want = recompute(d, q), wantS = typeof want === 'string' ? want : q.fmt(want);
        const ok = q.opts.filter(o => o.ok);
        if (q.opts.length !== 5) bad.push(`${f}: ${q.opts.length} options`);
        if (ok.length !== 1) bad.push(`${f}: ${ok.length} correct options`);
        else if (ok[0].s !== wantS) bad.push(`${f}: marked ${ok[0].s}, recomputed ${wantS} (${q.text})`);
        if (new Set(q.opts.map(o => o.s)).size !== q.opts.length) bad.push(`${f}: repeated option`);
        if (q.opts.some(o => !o.s || /NaN|Infinity|undefined/.test(o.s))) bad.push(`${f}: broken option`);
        // Typed answers: the right answer is accepted as shown and as a plain number; a near miss isn't.
        if (typeof want === 'string') { if (checkTyped(q, want) !== true) bad.push(`${f}: typed "${want}" not accepted`); }
        else {
          const sp = spec(q), miss = q.int ? want + 1 : want + (want < 0 ? -1 : 1) * Math.max(sp.tol * 3, 0.05);
          if (checkTyped(q, wantS) !== true) bad.push(`${f}: typed "${wantS}" not accepted`);
          if (checkTyped(q, String(round(want, q.int ? 0 : 2))) !== true) bad.push(`${f}: typed ${round(want, 2)} not accepted (answer ${want})`);
          if (checkTyped(q, String(miss)) !== false) bad.push(`${f}: near miss ${miss} accepted (answer ${want})`);
        }
      }
      const ts = tfcSet(37); if (ts.length !== 37 || new Set(ts.map(x => x.q.text)).size !== 37) bad.push(`quick-fire: ${ts.length} statements, ${new Set(ts.map(x => x.q.text)).size} different`);
      for (const { data, q } of tfcSet(5)) { const w = recomputeTfc(data, q); if (w !== q.ans) bad.push(`tfc ${q.p.t}: marked ${q.ans}, recomputed ${w} (${q.text})`); }
      if (bad.length > 20) break;
    }
    // Every practice round and timed test gets its full number of questions, with no repeats.
    for (let i = 0; i < 40; i++) {
      for (const f of FAMS) { const got = set(8, f); if (got.length !== 8) bad.push(`practise ${f}: only ${got.length} of 8 questions`); }
      const t = set(16, null, .6); if (t.length !== 16) bad.push(`timed test: only ${t.length} of 16 questions`);
    }
    return bad.length ? 'FAIL\n' + [...new Set(bad)].slice(0, 20).join('\n') : `ok: ${n} rounds, ${n * FAMS.length} questions and ${n * 5} statements recomputed`;
  }

  return { set, tfcSet, question, spec, checkTyped, typedMistake, FAM, FAMS, F, selfTest, round, sum };
})();
