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
  const poss = n => n + (/s$/.test(n) ? '\'' : '\'s'); // Wales' sales, Finance's rate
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

  /* Every table comes in two levels. h (hard): figures that aren't round (347, not 350), awkward
     percentages and rates, so the arithmetic can't be done in your head. A table carries hard: true,
     and the question families read it from there, so a question always matches its table. */
  const DATA = {
    sales(h) {
      const rows = shuffle(REGIONS).slice(0, 5).map(name => { let v = h ? R(83, 412) : R(8, 40) * 10;
        return { name, v: [0, 1, 2, 3].map(k => (v = k ? step(v, h ? [-.23, -.17, -.12, -.07, .06, .11, .14, .19, .23, .31] : [-.2, -.15, -.1, .1, .15, .2, .25, .3, .4], h ? 1 : 5) : v)) }; });
      return { kind: 'sales', hard: !!h, title: 'Quarterly sales by region (£ thousands)', cols: ['Q1', 'Q2', 'Q3', 'Q4'], rows, chart: 'bars' };
    },
    offices(h) {
      const rows = shuffle(OFFICES).slice(0, 5).map(name => { const staff = h ? R(14, 86) : R(3, 16) * 5; return { name, v: [staff, staff * R(30, 140) + (h ? R(1, 99) : R(0, 9) * 10)] }; });
      return { kind: 'offices', hard: !!h, title: 'Staff and training spend by office, last year', cols: ['Staff', 'Training spend (£)'], rows, chart: 'none' };
    },
    prices(h) {
      const rows = shuffle(ITEMS).slice(0, 4).map(([name, lo, hi]) => ({ name, v: [h ? R(lo, hi) : R(lo / 10, hi / 10) * 10, h ? pick([12, 15, 18, 22, 24, 28, 32, 35, 45]) : pick([10, 15, 20, 25, 30, 35, 40])] }));
      return { kind: 'prices', hard: !!h, title: 'Equipment prices and current discounts', cols: ['Price before discount (£)', 'Discount'], rows, chart: 'none' };
    },
    travel(h) {
      const eur = h ? pick([1.1634, 1.1472, 1.1859, 1.1386, 1.1721]) : pick([1.12, 1.14, 1.15, 1.16, 1.17, 1.18, 1.19]);
      const usd = h ? pick([1.2483, 1.2716, 1.2391, 1.3058, 1.2624]) : pick([1.22, 1.24, 1.25, 1.26, 1.27, 1.28, 1.31]);
      const rows = shuffle(['Flights', 'Hotel', 'Train passes', 'Meals', 'Conference fee']).slice(0, 4).map(name => ({ name, v: [h ? R(57, 812) : R(12, 160) * 5] }));
      return { kind: 'travel', hard: !!h, title: 'Trip budget (£) and exchange rates', cols: ['Cost (£)'], rows, rates: { eur, usd }, chart: 'none' };
    },
    visitors(h) {
      const start = R(0, 6), months = MONTHS.slice(start, start + 6); let v = h ? R(118, 486) : R(20, 90);
      const vals = months.map((m, k) => (v = k ? Math.max(5, Math.round(v * (1 + pick(h ? [-.21, -.13, -.08, -.04, .06, .09, .17, .24, .33] : [-.25, -.15, -.1, -.05, .05, .1, .2, .3, .4])))) : v));
      return { kind: 'visitors', hard: !!h, title: 'Website visitors per month (thousands)', cols: months, rows: [{ name: 'Visitors', v: vals }], chart: 'line' };
    },

    /* Five more layouts. colFmt says how the page shows each column: pct, gbp, gbp2, num. */
    // A budget split into shares of a total, this year and next: a pie chart in real tests.
    budget(h) {
      const cats = shuffle(['Training', 'Marketing', 'IT and software', 'Travel', 'Office costs', 'Events', 'Research']).slice(0, 5);
      const split = () => { for (;;) { const s = [0, 1, 2, 3].map(() => h ? R(7, 31) : R(2, 6) * 5), last = 100 - sum(s);
        if (last >= (h ? 7 : 10) && last <= (h ? 34 : 35)) return [...s, last]; } };
      const a = split(), b = split();
      const t1 = h ? R(263, 917) : R(20, 60) * 10, t2 = h ? Math.round(t1 * (1 + pick([-.09, -.06, .04, .07, .12, .15]))) : Math.round(t1 * (1 + pick([-.1, .05, .1, .15, .2])) / 10) * 10;
      return { kind: 'budget', hard: !!h, title: 'How the department budget is split', cols: ['This year', 'Next year'], rows: cats.map((name, k) => ({ name, v: [a[k], b[k]] })),
        totals: [t1, t2], colFmt: ['pct', 'pct'], chart: 'pie' };
    },
    // Units sold and price per unit, two years: revenue = units × price.
    units(h) {
      const rows = shuffle(['Smart speakers', 'Phone cases', 'Chargers', 'Headphones', 'Tablets', 'Smart watches']).slice(0, 5).map(name => {
        const u1 = h ? R(1150, 8890) : R(10, 60) * 100, u2 = h ? Math.round(u1 * (1 + pick([-.14, -.07, .05, .09, .16, .22]))) : Math.round(u1 * (1 + pick([-.2, -.1, .1, .2, .25, .3])) / 100) * 100;
        const p1 = h ? R(19, 185) + pick([0, .5]) : R(2, 30) * 5, p2 = h ? p1 + pick([-3, -1.5, 1, 2.5, 4, 6]) : p1 + pick([-5, 5, 10]);
        return { name, v: [u1, u2, p1, Math.max(5, p2)] }; });
      return { kind: 'units', hard: !!h, title: 'Units sold and price per unit', cols: ['Units 2024', 'Units 2025', 'Price 2024 (£)', 'Price 2025 (£)'], rows, colFmt: ['num', 'num', 'gbp', 'gbp'], chart: 'none' };
    },
    // Hourly pay, basic and overtime hours. Overtime is paid at a multiple of the hourly rate.
    staffing(h) {
      const rows = shuffle(['Apprentice', 'Technician', 'Team leader', 'Engineer', 'Analyst', 'Coordinator']).slice(0, 5).map(name => ({ name,
        v: [h ? R(1137, 3289) / 100 : R(22, 60) / 2, h ? pick([32, 35, 37.5, 40]) : pick([30, 35, 37, 40]), h ? R(1, 9) + pick([0, .5]) : R(1, 8)] }));
      return { kind: 'staffing', hard: !!h, title: 'Pay and hours in a typical week', cols: ['Hourly rate (£)', 'Basic hours', 'Overtime hours'], rows,
        ot: h ? pick([1.25, 1.5, 1.75]) : 1.5, colFmt: ['gbp2', 'num', 'num'], chart: 'none' };
    },
    // A staff survey: how many were asked in each department, and the share who were satisfied.
    survey(h) {
      const rows = shuffle(['Sales', 'Finance', 'IT', 'Operations', 'HR', 'Customer service', 'Marketing']).slice(0, 5).map(name => {
        if (!h) return { name, v: [R(2, 15) * 20, R(8, 19) * 5] }; // n × % ÷ 100 is always a whole number
        const n = R(37, 412), c = R(Math.ceil(n * .38), Math.floor(n * .93)); return { name, v: [n, round(c / n * 100, 1)] }; });
      return { kind: 'survey', hard: !!h, title: 'Staff survey: how satisfied are people at work?', cols: ['Staff surveyed', 'Satisfied (%)'], rows, colFmt: ['num', 'pct'], chart: 'none' };
    },
    // One figure over six years: a line chart.
    costs(h) {
      const y0 = R(2018, 2020), years = [0, 1, 2, 3, 4, 5].map(k => String(y0 + k)); let v = h ? R(61, 238) : R(12, 30) * 5;
      const vals = years.map((y, k) => (v = k ? step(v, h ? [-.17, -.11, -.06, .04, .08, .13, .18] : [-.2, -.1, -.05, .05, .1, .15, .2], h ? 1 : 5) : v));
      return { kind: 'costs', hard: !!h, title: 'Energy costs per year (£ thousands)', cols: years, rows: [{ name: 'Energy costs', v: vals }], chart: 'line' };
    },
  };
  const KINDS = Object.keys(DATA);
  const gbpx = v => F.gbp(v, Number.isInteger(round(v, 2)) ? 0 : 2); // £1,240 or £1,240.50
  const mult = p => round(1 + p / 100, 4); // 12.5% rise → 1.125 (not rounded to 1.13)

  /* ---------- Question families ---------- */
  // Each family returns { fam, text, ans, fmt, wrong: [numbers], why, steps: [..], p: params } or null if the data doesn't suit it.
  const FAM = {
    pctChange: { label: 'Percentage change', kinds: ['sales', 'visitors'], make(d) {
      const r = pick(d.rows), a = R(0, d.cols.length - 2), b = d.kind === 'visitors' && Math.random() < .4 ? d.cols.length - 1 : a + 1;
      const x = r.v[a], y = r.v[b]; if (x === y) return null;
      const ans = (y - x) / x * 100;
      const what = d.kind === 'sales' ? `${poss(r.name)} sales` : 'the number of visitors';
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
        steps: [`Add up the whole column: ${col.join(' + ')} = ${tot}.`, `Divide ${poss(r.name)} figure by the total: ${r.v[c]} ÷ ${tot} = ${round(r.v[c] / tot, 4)}.`, `Multiply by 100: ${F.pct(ans)}.`],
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
      return { text: d.kind === 'sales' ? `What were ${poss(r.name)} average quarterly sales?` : 'What was the average number of visitors per month?', ans, fmt: d.kind === 'sales' ? F.gbpk : F.k,
        wrong: [[sum(r.v) / (n - 1), `divide by ${n - 1} instead of ${n}`], [(Math.max(...r.v) + Math.min(...r.v)) / 2, 'average only the highest and lowest'], ans + pick([-5, 5, 10]), [r.v[Math.floor(n / 2)], 'take a middle value instead of adding them all up']],
        why: `Average = total ÷ how many: (${r.v.join(' + ')}) ÷ ${n} = ${sum(r.v)} ÷ ${n} = ${(d.kind === 'sales' ? F.gbpk : F.k)(ans)}`,
        steps: [`Add all ${n} values: ${r.v.join(' + ')} = ${sum(r.v)}.`, `Divide by ${n}: ${(d.kind === 'sales' ? F.gbpk : F.k)(ans)}.`], p: { row: d.rows.indexOf(r) } };
    } },
    projection: { label: 'Projections', kinds: ['sales', 'visitors'], make(d) {
      const r = pick(d.rows), last = r.v[r.v.length - 1], g = pick(d.hard ? [3.5, 6, 7.5, 9, 12.5, 14, 17.5] : [5, 8, 10, 12, 15, 20, 25]), ans = last * (1 + g / 100);
      const what = d.kind === 'sales' ? `${poss(r.name)} sales rise by ${g}% from ${d.cols[d.cols.length - 1]} to the next quarter` : `visitors rise by ${g}% in the month after ${d.cols[d.cols.length - 1]}`;
      return { text: `If ${what}, what will the new figure be?`, ans, fmt: d.kind === 'sales' ? F.gbpk : F.k,
        wrong: [[last + g, `add ${g} instead of ${g}%`], [last * g / 100, 'work out the increase but forget to add it on'], [last * (1 - g / 100), 'take the percentage off instead of adding it'], [r.v[0] * (1 + g / 100), 'start from the first figure instead of the latest']],
        why: `Increase by ${g}%: ${last} × ${mult(g)} = ${(d.kind === 'sales' ? F.gbpk : F.k)(ans)}`,
        steps: [`Start from the latest figure: ${last}.`, `A ${g}% rise means multiplying by ${mult(g)}.`, `${last} × ${mult(g)} = ${(d.kind === 'sales' ? F.gbpk : F.k)(ans)}.`], p: { row: d.rows.indexOf(r), g } };
    } },
    perHead: { label: 'Per person', kinds: ['offices'], make(d) {
      const r = pick(d.rows), [staff, spend] = r.v, ans = spend / staff;
      return { text: `How much did the ${r.name} office spend on training per member of staff?`, ans, fmt: v => F.gbp(v, 2),
        wrong: [[staff / spend * 1000, 'divide staff by spend, the wrong way round'], spend / (staff + 5), ans * 1.1, [sum(d.rows.map(x => x.v[1])) / sum(d.rows.map(x => x.v[0])), 'work out the figure for all offices together']],
        why: `Per person = total ÷ number of people: £${commas(spend, 0)} ÷ ${staff} = ${F.gbp(ans, 2)}`,
        steps: [`Find ${poss(r.name)} spend (£${commas(spend, 0)}) and staff (${staff}).`, `Divide spend by staff: ${spend} ÷ ${staff} = ${F.gbp(ans, 2)}.`], p: { row: d.rows.indexOf(r) } };
    } },
    ratio: { label: 'Ratios', kinds: ['offices'], make(d) {
      const [a, b] = shuffle(d.rows).slice(0, 2), x = a.v[0], y = b.v[0], g = gcd(x, y); if (x === y || (d.hard && g < 2)) return null;
      const ans = `${x / g}:${y / g}`, alt = [{ s: `${y / g}:${x / g}`, m: `put the offices in the wrong order (${a.name} comes first)` }, { s: `${x}:${y}`, m: 'stop before simplifying' }, `${x / g + 1}:${y / g}`, x % 5 || y % 5 || g === 5 ? `${x / g + 2}:${y / g + 1}` : { s: `${x / 5}:${y / 5}`, m: 'divide by 5 but not by the biggest number that goes into both' }, `${x / g}:${y / g + 1}`];
      return { text: `What is the ratio of staff in ${a.name} to staff in ${b.name}, in its simplest form?`, ans, fmt: v => v, wrongText: alt,
        why: `${x}:${y}. Both divide by ${g}, giving ${ans}`, steps: [`Write the staff numbers in the order asked: ${a.name} first, so ${x}:${y}.`, `Find the biggest number that divides both: ${g}.`, `Divide both sides by ${g}: ${ans}.`], p: { a: d.rows.indexOf(a), b: d.rows.indexOf(b) } };
    } },
    discount: { label: 'Discounts', kinds: ['prices'], make(d) {
      const r = pick(d.rows), [price, off] = r.v, n = d.hard ? R(3, 9) : R(2, 6), ans = price * (1 - off / 100) * n;
      return { text: `How much would ${n} ${r.name.toLowerCase()}s cost in total after the discount?`, ans, fmt: v => F.gbp(v, 2),
        wrong: [[price * n - off, `take off £${off} instead of ${off}%`], [price * off / 100 * n, 'work out the discount itself instead of the price after it'], [price * (1 - off / 100), `stop at the price of one instead of ${n}`], [price * n * (1 + off / 100), 'add the discount instead of taking it off']],
        why: `${off}% off means paying ${100 - off}%: £${price} × ${mult(-off)} × ${n} = ${F.gbp(ans, 2)}`,
        steps: [`${off}% off means you pay ${100 - off}% of the price.`, `One costs £${price} × ${mult(-off)} = ${F.gbp(price * (1 - off / 100), 2)}.`, `Times ${n}: ${F.gbp(ans, 2)}.`], p: { row: d.rows.indexOf(r), n } };
    } },
    reverse: { label: 'Reverse percentages', kinds: ['prices'], make(d) {
      const r = pick(d.rows), off = r.v[1], paid = d.hard ? R(101, 1499) : R(20, 300) * 5, ans = paid / (1 - off / 100);
      return { text: `A different item in the same sale also had ${off}% off, and a customer paid £${commas(paid, 0)} for it. What was its price before the discount?`, ans, fmt: v => F.gbp(v, 2),
        wrong: [[paid * (1 + off / 100), `add ${off}% to the price paid. That's the classic mistake: ${off}% of the original isn't ${off}% of the sale price`], [paid + off, `add £${off} instead of working with percentages`], [paid / (off / 100), `divide by ${off}% instead of ${100 - off}%`], [paid * (1 - off / 100), 'take the discount off a second time']],
        why: `£${commas(paid, 0)} is ${100 - off}% of the original price, so original = ${paid} ÷ ${mult(-off)} = ${F.gbp(ans, 2)}. Adding ${off}% to £${commas(paid, 0)} is the classic mistake`,
        steps: [`After ${off}% off, the customer pays ${100 - off}% of the original.`, `So £${commas(paid, 0)} = ${100 - off}% of the original price.`, `Divide by ${mult(-off)}: ${paid} ÷ ${mult(-off)} = ${F.gbp(ans, 2)}.`], p: { row: d.rows.indexOf(r), paid } };
    } },
    convert: { label: 'Currency conversion', kinds: ['travel'], make(d) {
      const r = pick(d.rows), gbp = r.v[0], { eur, usd } = d.rates;
      if (Math.random() < .5) { const ans = gbp * eur;
        return { text: `What is the budget for ${TRIP[r.name]} in euros?`, ans, fmt: v => F.eur(v, 2), wrong: [[gbp / eur, 'divide by the rate instead of multiplying'], [gbp * usd, 'use the dollar rate instead of the euro rate'], gbp + eur, ans * 1.1],
          why: `Pounds to euros: multiply by the rate. ${gbp} × ${eur} = ${F.eur(ans, 2)}`, steps: [`£1 = €${eur}, so each pound becomes ${eur} euros.`, `${gbp} × ${eur} = ${F.eur(ans, 2)}.`], p: { mode: 'toEur', row: d.rows.indexOf(r) } }; }
      const cost = d.hard ? R(203, 2987) : R(40, 600) * 5, ans = cost / usd;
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
        steps: [`Discounted ${A.name.toLowerCase()}: £${A.v[0]} × ${mult(-A.v[1])} = ${gbp(unitA)}. Times ${nA}: ${gbp(costA)}.`, `Money left: £${commas(budget, 0)} − ${gbp(costA)} = ${gbp(left)}.`, `Discounted ${B.name.toLowerCase()}: £${B.v[0]} × ${mult(-B.v[1])} = ${gbp(unitB)}.`, `${gbp(left)} ÷ ${gbp(unitB)} = ${round(left / unitB, 2)}. Round down: ${ans}.`],
        p: { a: ia, b: ib, nA, budget } };
    } },
    convertAfterRise: { label: 'Currency, two steps', multi: true, kinds: ['travel'], make(d) {
      const r = pick(d.rows), gbp = r.v[0], g = pick(d.hard ? [3.5, 6, 7.5, 9, 12.5, 14] : [5, 8, 10, 12, 15, 20]), { eur, usd } = d.rates, ans = gbp * (1 + g / 100) * eur;
      return { text: `If the budget for ${TRIP[r.name]} rises by ${g}%, what will it be in euros?`, ans, fmt: v => F.eur(v, 2),
        wrong: [[gbp * eur, `convert without adding the ${g}% first`], [gbp * (1 + g / 100) / eur, 'divide by the rate instead of multiplying'], [gbp * eur + g, `add ${g} instead of ${g}%`], [gbp * (1 + g / 100) * usd, 'use the dollar rate instead of the euro rate']],
        why: `Rise first: £${gbp} × ${mult(g)} = ${F.gbp(gbp * (1 + g / 100), 2)}. Then pounds to euros, multiply by ${eur}: ${F.eur(ans, 2)}`,
        steps: [`Increase by ${g}%: £${gbp} × ${mult(g)} = ${F.gbp(gbp * (1 + g / 100), 2)}.`, `£1 = €${eur}, so multiply by ${eur}.`, `${round(gbp * (1 + g / 100), 2)} × ${eur} = ${F.eur(ans, 2)}.`],
        p: { row: d.rows.indexOf(r), g } };
    } },

    /* ----- Budget split (pie chart) ----- */
    pieAmount: { label: 'Pie charts', kinds: ['budget'], make(d) {
      const k = R(0, 4), r = d.rows[k], [t1, t2] = d.totals, s1 = r.v[0], s2 = r.v[1], ans = t2 * s2 / 100;
      if (s1 === s2) return null;
      return { text: `How much is planned for ${r.name.toLowerCase()} next year?`, ans, fmt: F.gbpk,
        wrong: [[t1 * s2 / 100, 'use this year\'s total budget'], [t2 * s1 / 100, 'use this year\'s share'], [t2 / s2, 'divide the total by the percentage instead of multiplying'], ans * 1.1],
        why: `${r.name} gets ${s2}% of next year's £${commas(t2, 0)}k: ${t2} × ${s2} ÷ 100 = ${F.gbpk(ans)}`,
        steps: [`Use next year's column (${s2}%) and next year's total (£${commas(t2, 0)}k).`, `${s2}% of ${t2} = ${t2} × ${s2} ÷ 100.`, `= ${F.gbpk(ans)}.`], p: { k } };
    } },
    pieDiff: { label: 'Pie charts', kinds: ['budget'], make(d) {
      const [a, b] = shuffle([0, 1, 2, 3, 4]), A = d.rows[a], B = d.rows[b], t = d.totals[0], gap = A.v[0] - B.v[0];
      if (gap <= 0) return null;
      const ans = t * gap / 100;
      return { text: `This year, how much more is spent on ${A.name.toLowerCase()} than on ${B.name.toLowerCase()}?`, ans, fmt: F.gbpk,
        wrong: [[gap, 'give the gap in percentage points as if it were £ thousands'], [d.totals[1] * gap / 100, 'use next year\'s total'], [t * A.v[0] / 100, `give the whole ${A.name.toLowerCase()} figure instead of the difference`], ans * .9],
        why: `The gap is ${A.v[0]}% − ${B.v[0]}% = ${gap} percentage points of £${commas(t, 0)}k: ${t} × ${gap} ÷ 100 = ${F.gbpk(ans)}`,
        steps: [`This year: ${A.name} ${A.v[0]}%, ${B.name} ${B.v[0]}%.`, `Difference: ${gap} percentage points.`, `${gap}% of the £${commas(t, 0)}k total: ${t} × ${gap} ÷ 100 = ${F.gbpk(ans)}.`], p: { a, b } };
    } },
    pieSpendChange: { label: 'Percentage points vs per cent', multi: true, kinds: ['budget'], make(d) {
      const k = R(0, 4), r = d.rows[k], [t1, t2] = d.totals, [s1, s2] = r.v, m1 = t1 * s1 / 100, m2 = t2 * s2 / 100;
      if (s1 === s2 || Math.abs(m2 - m1) < 1e-9) return null;
      const ans = (m2 - m1) / m1 * 100;
      return { text: `By what percentage does the money spent on ${r.name.toLowerCase()} change from this year to next?`, ans, fmt: F.pct,
        wrong: [[s2 - s1, 'give the change in percentage points of the share'], [(s2 - s1) / s1 * 100, 'compare the shares but forget the total budget changes too'], [(t2 - t1) / t1 * 100, 'use the change in the whole budget'], [-ans, 'get the direction the wrong way round']],
        why: `This year: ${s1}% of £${commas(t1, 0)}k = ${F.gbpk(m1)}. Next year: ${s2}% of £${commas(t2, 0)}k = ${F.gbpk(m2)}. Change: (${round(m2, 2)} − ${round(m1, 2)}) ÷ ${round(m1, 2)} × 100 = ${F.pct(ans)}. The share alone isn't enough, because the total changes too`,
        steps: [`Money this year: ${t1} × ${s1} ÷ 100 = ${F.gbpk(m1)}.`, `Money next year: ${t2} × ${s2} ÷ 100 = ${F.gbpk(m2)}.`, `Change: ${round(m2, 2)} − ${round(m1, 2)} = ${sn(round(m2 - m1, 2))}.`, `Divide by this year's figure and multiply by 100: ${F.pct(ans)}.`, `The shares moved ${sn(s2 - s1)} percentage points, but that isn't the change in money: the total changed as well.`],
        p: { k } };
    } },

    /* ----- Units and prices ----- */
    revenue: { label: 'Revenue', kinds: ['units'], make(d) {
      const k = R(0, 4), r = d.rows[k], [u1, u2, p1, p2] = r.v, ans = u2 * p2;
      return { text: `How much revenue did ${r.name.toLowerCase()} bring in during 2025?`, ans, fmt: gbpx,
        wrong: [[u2 * p1, 'use the 2024 price'], [u1 * p2, 'use the 2024 units'], [u1 * p1, 'use the 2024 figures'], ans * 1.1],
        why: `Revenue = units × price: ${F.num(u2)} × £${p2} = ${gbpx(ans)}`, steps: [`2025 units: ${F.num(u2)}. 2025 price: £${p2}.`, `Revenue = units × price = ${u2} × ${p2} = ${gbpx(ans)}.`], p: { k } };
    } },
    revenueChange: { label: 'Revenue', multi: true, kinds: ['units'], make(d) {
      const k = R(0, 4), r = d.rows[k], [u1, u2, p1, p2] = r.v, r1 = u1 * p1, r2 = u2 * p2;
      if (u1 === u2 || p1 === p2 || r1 === r2) return null;
      const ans = (r2 - r1) / r1 * 100;
      return { text: `By what percentage did revenue from ${r.name.toLowerCase()} change from 2024 to 2025?`, ans, fmt: F.pct,
        wrong: [[(u2 - u1) / u1 * 100, 'use only the change in units sold'], [(p2 - p1) / p1 * 100, 'use only the change in price'], [((u2 - u1) / u1 + (p2 - p1) / p1) * 100, 'add the two percentage changes together'], [(r2 - r1) / r2 * 100, 'divide by the 2025 revenue instead of 2024']],
        why: `2024: ${F.num(u1)} × £${p1} = ${gbpx(r1)}. 2025: ${F.num(u2)} × £${p2} = ${gbpx(r2)}. (${r2} − ${r1}) ÷ ${r1} × 100 = ${F.pct(ans)}`,
        steps: [`Revenue 2024: ${u1} × ${p1} = ${gbpx(r1)}.`, `Revenue 2025: ${u2} × ${p2} = ${gbpx(r2)}.`, `Change: ${sn(round(r2 - r1, 2))}.`, `Divide by the 2024 revenue and multiply by 100: ${F.pct(ans)}.`, `Adding the units change to the price change is close, but not exact.`],
        p: { k } };
    } },
    topRevenue: { label: 'Revenue', multi: true, kinds: ['units'], make(d) {
      const rev = d.rows.map(x => x.v[1] * x.v[3]), order = rev.map((v, k) => k).sort((a, b) => rev[b] - rev[a]);
      if (rev[order[1]] > rev[order[0]] * .98) return null; // a clear winner, at least 2% ahead
      const top = d.rows[order[0]], mostUnits = d.rows.reduce((m, x) => x.v[1] > m.v[1] ? x : m), list = d.rows.map((x, k) => `${x.name} ${gbpx(rev[k])}`).join(', ');
      return { text: 'Which product brought in the most revenue in 2025?', ans: top.name, fmt: v => v,
        wrongText: d.rows.filter(x => x !== top).map(x => x === mostUnits ? { s: x.name, m: 'pick the product that sold the most units, not the one that brought in the most money' } : x.name),
        why: `Units × price for 2025: ${list}. ${top.name} is highest${mostUnits !== top ? `. ${mostUnits.name} sold the most units, but at a lower price` : ''}`,
        steps: ['For each product, multiply 2025 units by the 2025 price.', `That gives: ${list}.`, `The highest is ${top.name}.`], p: {} };
    } },

    /* ----- Pay and hours ----- */
    weeklyPay: { label: 'Pay and overtime', multi: true, kinds: ['staffing'], make(d) {
      const k = R(0, 4), r = d.rows[k], [rate, basic, ot] = r.v, x = d.ot, ans = rate * basic + rate * ot * x;
      return { text: `Overtime is paid at ${x} times the hourly rate. How much does the ${r.name.toLowerCase()} earn in a typical week, including overtime?`, ans, fmt: v => F.gbp(v, 2),
        wrong: [[rate * (basic + ot), 'pay the overtime at the normal rate'], [rate * (basic + ot) * x, `pay every hour at ${x} times the rate`], [rate * basic, 'leave out the overtime'], [rate * basic + ot * x, `add the overtime hours × ${x} without multiplying by the rate`]],
        why: `Basic: ${basic} × £${rate} = ${F.gbp(rate * basic, 2)}. Overtime: ${ot} × £${rate} × ${x} = ${F.gbp(rate * ot * x, 2)}. Total ${F.gbp(ans, 2)}`,
        steps: [`Basic pay: ${basic} hours × £${rate} = ${F.gbp(rate * basic, 2)}.`, `Overtime rate: £${rate} × ${x} = ${F.gbp(rate * x, 4).replace(/0+$/, '').replace(/\.$/, '')} an hour.`, `Overtime pay: ${ot} × that = ${F.gbp(rate * ot * x, 2)}.`, `Add them: ${F.gbp(ans, 2)}.`], p: { k } };
    } },
    wageBill: { label: 'Pay and overtime', kinds: ['staffing'], make(d) {
      const each = d.rows.map(x => x.v[0] * x.v[1]), ans = sum(each), otAll = sum(d.rows.map(x => x.v[0] * x.v[2] * d.ot));
      return { text: 'One person works in each role. What is their total basic pay for a week, not counting overtime?', ans, fmt: v => F.gbp(v, 2),
        wrong: [[ans + otAll, 'include the overtime'], [ans - each[4], 'leave out one of the five roles'], [sum(d.rows.map(x => x.v[0])) * 37.5, 'use 37.5 hours for everyone instead of each person\'s basic hours'], ans * 1.05],
        why: `Rate × basic hours for each role, then add: ${each.map(v => F.gbp(v, 2)).join(' + ')} = ${F.gbp(ans, 2)}`,
        steps: ['For each role, multiply the hourly rate by the basic hours.', `That gives ${each.map(v => F.gbp(v, 2)).join(', ')}.`, `Add them: ${F.gbp(ans, 2)}.`], p: {} };
    } },
    splitRatio: { label: 'Splitting in a ratio', kinds: ['staffing'], make(d) {
      const [a, b] = shuffle([0, 1, 2, 3, 4]), A = d.rows[a], B = d.rows[b], hA = A.v[1], hB = B.v[1];
      if (hA === hB) return null;
      const pool = d.hard ? R(431, 2987) : R(6, 40) * 50, ans = pool * hA / (hA + hB);
      return { text: `A bonus of £${commas(pool, 0)} is shared between the ${A.name.toLowerCase()} and the ${B.name.toLowerCase()} in the ratio of their basic hours. How much does the ${A.name.toLowerCase()} get?`, ans, fmt: v => F.gbp(v, 2),
        wrong: [[pool / 2, 'split it equally'], [pool * hB / (hA + hB), `work out the ${B.name.toLowerCase()}'s share instead`], [pool * hA / hB / 2, 'divide by the other person\'s hours instead of the total'], ans * 1.08],
        why: `The ratio is ${hA}:${hB}, so ${hA + hB} parts in all. The ${A.name.toLowerCase()} gets ${hA} ÷ ${hA + hB} of £${commas(pool, 0)} = ${F.gbp(ans, 2)}`,
        steps: [`Ratio of basic hours: ${hA}:${hB}.`, `Total parts: ${hA} + ${hB} = ${hA + hB}.`, `${poss(A.name)} share: £${pool} × ${hA} ÷ ${hA + hB} = ${F.gbp(ans, 2)}.`], p: { a, b, pool } };
    } },
    payRise: { label: 'Pay and overtime', multi: true, kinds: ['staffing'], make(d) {
      const k = R(0, 4), r = d.rows[k], [rate, basic] = r.v, g = pick(d.hard ? [2.5, 3.5, 4.2, 5.5, 6.5] : [2, 3, 4, 5, 10]), ans = rate * (1 + g / 100) * basic * 52;
      return { text: `If the ${r.name.toLowerCase()}'s hourly rate rises by ${g}%, what will their basic pay be for a 52-week year?`, ans, fmt: v => F.gbp(v, 2),
        wrong: [[rate * basic * 52, `forget the ${g}% rise`], [(rate + g) * basic * 52, `add £${g} to the rate instead of ${g}%`], [rate * (1 + g / 100) * basic * 48, 'count a year as 48 weeks (4 a month)'], [rate * (1 + g / 100) * basic, 'stop at one week']],
        why: `New rate: £${rate} × ${mult(g)} = ${F.gbp(rate * (1 + g / 100), 4).replace(/0+$/, '').replace(/\.$/, '')}. × ${basic} hours × 52 weeks = ${F.gbp(ans, 2)}`,
        steps: [`New hourly rate: £${rate} × ${mult(g)}.`, `Weekly basic pay: new rate × ${basic} hours.`, `For the year: × 52 = ${F.gbp(ans, 2)}.`], p: { k, g } };
    } },

    /* ----- Survey ----- */
    countFromPct: { label: 'Percentages of a group', kinds: ['survey'], make(d) {
      const k = R(0, 4), r = d.rows[k], [n, p] = r.v, ans = Math.round(n * p / 100);
      return { text: `How many of the staff surveyed in ${r.name} said they were satisfied?`, ans, fmt: v => F.num(v), int: true,
        wrong: [[n - ans, 'work out the number who were not satisfied'], [Math.round(n * p / 1000), 'move the decimal point the wrong way'], [Math.round(p * 100 / n), 'divide the percentage by the number surveyed']],
        why: `${p}% of ${n} = ${n} × ${p} ÷ 100 = ${ans}`, steps: [`${r.name}: ${n} surveyed, ${p}% satisfied.`, `${n} × ${p} ÷ 100 = ${round(n * p / 100, 2)}.`, `That's ${ans} people.`], p: { k } };
    } },
    weightedAvg: { label: 'Weighted averages', multi: true, kinds: ['survey'], make(d) {
      const ns = d.rows.map(x => x.v[0]), ps = d.rows.map(x => x.v[1]), happy = d.rows.map(x => x.v[0] * x.v[1] / 100), ans = sum(happy) / sum(ns) * 100, plain = sum(ps) / ps.length;
      if (Math.abs(plain - ans) < .3) return null; // the trap has to give a different answer
      return { text: 'Across all five departments, what percentage of the staff surveyed said they were satisfied?', ans, fmt: F.pct,
        wrong: [[plain, 'average the five percentages, but each department surveyed a different number of people'], [Math.max(...ps), 'take the highest department'], ans + pick([-4, 4]), ans - 2],
        why: `Satisfied in each department: ${happy.map(v => round(v, 1)).join(' + ')} = ${round(sum(happy), 1)} out of ${sum(ns)} surveyed. ${round(sum(happy), 1)} ÷ ${sum(ns)} × 100 = ${F.pct(ans)}. Averaging the five percentages gives ${F.pct(plain)}, which is wrong because the departments are different sizes`,
        steps: ['Work out how many were satisfied in each department: surveyed × % ÷ 100.', `That gives ${happy.map(v => round(v, 1)).join(', ')}: ${round(sum(happy), 1)} in total.`, `Total surveyed: ${ns.join(' + ')} = ${sum(ns)}.`, `${round(sum(happy), 1)} ÷ ${sum(ns)} × 100 = ${F.pct(ans)}.`], p: {} };
    } },
    relGap: { label: 'Percentage points vs per cent', kinds: ['survey'], make(d) {
      const [a, b] = shuffle([0, 1, 2, 3, 4]), A = d.rows[a], B = d.rows[b], pA = A.v[1], pB = B.v[1];
      if (pA - pB < 3) return null;
      const ans = (pA - pB) / pB * 100;
      return { text: `${poss(A.name)} satisfaction rate is higher than ${poss(B.name)}. By what percentage is it higher?`, ans, fmt: F.pct,
        wrong: [[pA - pB, 'give the gap in percentage points instead of a percentage'], [(pA - pB) / pA * 100, `divide by ${poss(A.name)} rate instead of ${poss(B.name)}`], [pA / pB * 100, 'stop at A ÷ B × 100 without taking away 100%'], ans + pick([-3, 3])],
        why: `${pA}% − ${pB}% is a gap of ${round(pA - pB, 1)} percentage points. As a percentage of ${poss(B.name)} rate: ${round(pA - pB, 1)} ÷ ${pB} × 100 = ${F.pct(ans)}`,
        steps: [`Gap: ${pA} − ${pB} = ${round(pA - pB, 1)} percentage points.`, `Compare with the rate you're measuring against (${B.name}, ${pB}%): ${round(pA - pB, 1)} ÷ ${pB}.`, `× 100 = ${F.pct(ans)}.`], p: { a, b } };
    } },
    surveyedFrom: { label: 'Reverse percentages', kinds: ['survey'], make(d) {
      // Pick the answer first, so it's a whole number of people.
      const p = d.hard ? pick([12.5, 37.5, 62.5, 87.5, 68, 76]) : pick([40, 45, 55, 60, 65, 70, 75, 80]), step8 = d.hard ? (p % 1 ? 8 : 25) : 20;
      const ans = R(3, 30) * step8, c = Math.round(ans * p / 100);
      return { text: `In a sixth department, ${c} people said they were satisfied: ${p}% of the staff surveyed there. How many staff were surveyed?`, ans, fmt: v => F.num(v), int: true,
        wrong: [[Math.round(c * (1 + p / 100)), `add ${p}% to ${c}`], [Math.round(c * p / 100), `work out ${p}% of ${c}`], [Math.round(c / (1 - p / 100)), `divide by the ${round(100 - p, 1)}% who weren't satisfied`]],
        why: `${c} is ${p}% of the total, so total = ${c} ÷ ${p / 100} = ${ans}`, steps: [`${c} people = ${p}% of the staff surveyed.`, `So 1% = ${c} ÷ ${p}.`, `100% = ${c} ÷ ${p} × 100 = ${ans}.`], p: { c, pc: p } };
    } },

    /* ----- Costs over time (line chart) ----- */
    avgChange: { label: 'Average change', kinds: ['costs'], make(d) {
      const v = d.rows[0].v, n = v.length, ans = (v[n - 1] - v[0]) / (n - 1);
      if (Math.abs(ans) < 1) return null; // under £1k a year is too small to read as a trend
      return { text: `What was the average yearly change in energy costs from ${d.cols[0]} to ${d.cols[n - 1]}?`, ans, fmt: F.gbpk,
        wrong: [[(v[n - 1] - v[0]) / n, `divide by ${n} years instead of ${n - 1} changes`], [v[n - 1] - v[0], 'give the total change'], [sum(v) / n, 'work out the average cost, not the average change'], [-ans, 'get the direction the wrong way round']],
        why: `From ${d.cols[0]} to ${d.cols[n - 1]} there are ${n - 1} yearly changes. (${v[n - 1]} − ${v[0]}) ÷ ${n - 1} = ${F.gbpk(ans)}`,
        steps: [`Change over the whole period: ${v[n - 1]} − ${v[0]} = ${sn(v[n - 1] - v[0])}.`, `${n} years means ${n - 1} changes, not ${n}.`, `${sn(v[n - 1] - v[0])} ÷ ${n - 1} = ${F.gbpk(ans)} a year.`], p: {} };
    } },
    twoRises: { label: 'Two rises in a row', multi: true, kinds: ['costs'], make(d) {
      const v = d.rows[0].v, last = v[v.length - 1], y = +d.cols[d.cols.length - 1], a = pick(d.hard ? [4.5, 6, 7.5, 8.2, 11] : [5, 10, 15, 20]), b = pick(d.hard ? [3.5, 5.5, 9, 12.5] : [5, 10, 20, 25]), ans = last * (1 + a / 100) * (1 + b / 100);
      return { text: `If costs rise by ${a}% in ${y + 1} and then by a further ${b}% in ${y + 2}, what will they be in ${y + 2}?`, ans, fmt: F.gbpk,
        wrong: [[last * (1 + (a + b) / 100), 'add the two percentages together instead of applying one after the other'], [last * (1 + a / 100), 'apply only the first rise'], [v[0] * (1 + a / 100) * (1 + b / 100), `start from ${d.cols[0]} instead of ${y}`], [last + a + b, 'add the percentages as £ thousands']],
        why: `${last} × ${mult(a)} × ${mult(b)} = ${F.gbpk(ans)}. The second rise is on the already-raised figure, so it isn't the same as a ${a + b}% rise`,
        steps: [`Start from ${y}: ${last}.`, `${y + 1}: × ${mult(a)} = ${round(last * (1 + a / 100), 3)}.`, `${y + 2}: × ${mult(b)} = ${F.gbpk(ans)}.`, `Don't add ${a}% and ${b}%: the second rise applies to the higher figure.`], p: { a, b } };
    } },
    largestFall: { label: 'Comparing falls', multi: true, kinds: ['costs'], make(d) {
      const v = d.rows[0].v, ch = v.slice(1).map((x, k) => (x - v[k]) / v[k] * 100), order = ch.map((c, k) => k).sort((x, y) => ch[x] - ch[y]);
      if (ch[order[0]] >= 0 || ch[order[1]] - ch[order[0]] < 1) return null; // a clear biggest fall, by at least a point
      const years = d.cols.slice(1), top = years[order[0]], absK = v.slice(1).map((x, k) => x - v[k]).reduce((m, x, k, a) => x < a[m] ? k : m, 0);
      const list = years.map((y, k) => `${y} ${F.pct(ch[k])}`).join(', ');
      return { text: 'In which year did energy costs fall by the largest percentage?', ans: top, fmt: x => x, choices: years,
        wrongText: years.filter(y => y !== top).map(y => y === years[absK] ? { s: y, m: 'pick the biggest fall in pounds instead of in percentage terms' } : y),
        why: `Change on the year before: ${list}. ${top} fell most in percentage terms${years[absK] !== top ? `. ${years[absK]} had the biggest fall in pounds, from a higher starting figure` : ''}`,
        steps: ['For each year, work out (this year − last year) ÷ last year × 100.', `That gives: ${list}.`, `The biggest fall is ${top}.`], p: {} };
    } },
  };
  // A two-step family that also counts as multi-step (price after discount, then times how many).
  FAM.discount.multi = true;
  // Answers that can be negative (a fall).
  FAM.pctChange.signed = FAM.totalChange.signed = FAM.pieSpendChange.signed = FAM.revenueChange.signed = FAM.avgChange.signed = true;
  const FAMS = Object.keys(FAM);

  /* ---------- Build options ---------- */
  function options(q) {
    const right = typeof q.ans === 'string' ? q.ans : q.fmt(q.ans);
    const seen = new Set([right]), list = [{ s: right, ok: true }];
    // Money and counts can't be negative or zero; a percentage change can be either sign.
    // A wrong answer can be [value, mistake]: the mistake is shown to anyone who picks (or types) it.
    // A wrong option must be clearly apart from the answer, so rounding along the way can never make it
    // "right": at least 0.3 percentage points for a percentage, 1% of an amount, or a whole one for counts.
    const isPct = q.fmt === F.pct, gap = typeof q.ans !== 'number' ? 0 : q.int ? 1 : isPct ? .3 : Math.abs(q.ans) * .01;
    const apart = v => typeof q.ans !== 'number' || Math.abs(v - q.ans) >= gap - 1e-9;
    const ok = v => Number.isFinite(v) && (FAM[q.fam].signed ? v !== 0 : v > 0) && apart(v) && /[1-9]/.test(q.fmt(v)); // never shows as 0%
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
    while (list.length < 5 && guard++ < 80) {
      // Whole-number answers (how many can you buy?) get near neighbours; others a nearby value,
      // scaled or (for answers near zero, where scaling barely moves them) shifted.
      // Shifting by a few units only suits percentages (near zero, scaling barely moves them); amounts are scaled.
      const near = isPct && (guard > 25 || Math.random() < .3) ? q.ans + pick([-3, -2, -1.5, -1, 1, 1.5, 2, 3]) * (guard > 50 ? 2 : 1)
        : q.ans * (1 + pick(q.hard ? [-.09, -.06, -.04, .04, .06, .09] : [-.3, -.2, -.12, .12, .2, .3, .45]));
      const v = typeof q.ans === 'string' ? null : q.int ? q.ans + pick(q.hard ? [-2, -1, 1, 2] : [-3, -2, -1, 1, 2, 3, 4]) * (guard > 50 ? 2 : 1) : near;
      const s = v === null ? `${R(1, 9)}:${R(1, 9)}` : ok(v) ? q.fmt(v) : null;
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
        // ...and never one that shows as nothing at all (a change of "0%", "£0k").
        if (typeof q.ans === 'number' && !/[1-9]/.test(q.fmt(q.ans))) continue;
        q.fam = f; q.label = FAM[f].label; q.hard = !!d.hard; q.opts = options(q); return q;
      }
    }
    return null;
  }
  // Practising one type practises every family with that label (e.g. both kinds of total).
  const poolFor = fam => fam ? FAMS.filter(f => FAM[f].label === FAM[fam].label) : null;
  // kinds/cap: in a mixed test, no kind of table (sales, offices, prices, trip, visitors) more than cap times.
  const dataset = (pool, preferMulti, kinds, cap, hard) => {
    const fams = pool || FAMS, multi = fams.filter(f => FAM[f].multi);
    const from = preferMulti && multi.length ? multi : fams;
    let ks = [...new Set(from.flatMap(f => FAM[f].kinds))];
    if (kinds) { const open = ks.filter(k => (kinds[k] || 0) < cap); if (open.length) ks = open; }
    return DATA[pick(ks)](hard);
  };

  /* A run of questions: each table is used for two questions in a row (as in most tests).
     multiShare: the share of questions that should be multi-step (the timed test uses 0.6).
     A mixed set spreads itself out like a real test: at most 2 questions of a type (or n/8), at most
     n/8 tables of each kind, and never the same type twice on one table. */
  // level: 'moderate' (default) or 'hard' (awkward figures, closer wrong answers).
  function set(n, fam, multiShare = 0, level) {
    const hard = level === 'hard', pool = poolFor(fam), out = [], seen = new Set(), used = {}, kinds = {};
    const famCap = Math.max(2, Math.ceil(n / 8)), kindCap = Math.max(1, Math.ceil(n / 8));
    let d = null, guard = 0;
    while (out.length < n && guard++ < n * 40) {
      const preferMulti = Math.random() < multiShare, last = out[out.length - 1];
      let allow = pool || FAMS.filter(f => (used[f] || 0) < famCap);
      if (!pool && d && last && last.data === d) allow = allow.filter(f => f !== last.q.fam);
      if (!d) d = dataset(allow, preferMulti, pool ? null : kinds, kindCap, hard);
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
      const s = d.kind === 'sales' ? pick([`${r.name} had more customers in ${b} than in ${a}.`, `${r.name} made a profit in ${d.cols[2]}.`, `${poss(r.name)} sales were higher in March than in February.`,
          `${r.name} will sell more next ${d.cols[0]} than this ${d.cols[0]}.`, `${r.name} sold more items in ${b} than in ${a}.`, `${poss(r.name)} ${b} sales were higher than in ${b} last year.`,
          `${r.name} has more staff than ${other.name}.`, `${poss(r.name)} sales rose in ${b} because its prices went up.`])
        : pick([`Most visitors in ${d.cols[2]} came from the UK.`, `More visitors bought something in ${b} than in ${a}.`, `There were more first-time visitors in ${b} than in ${a}.`,
          `Visitors spent longer on the site in ${b} than in ${a}.`, `The site had more visitors in ${b} than in ${b} last year.`, `The busiest single day was in ${b}.`]);
      return { text: s, ans: 'Cannot say', p: { t: 'cs' }, why: 'The table doesn\'t include that information, so you can\'t tell either way. Don\'t use outside knowledge or guesses.' };
    }
    const t = pick(d.kind === 'sales' ? ['higher', 'rose', 'quarter', 'total'] : ['higher', 'rose']);
    const r = pick(d.rows), a = R(0, d.cols.length - 2), b = R(a + 1, d.cols.length - 1);
    if (t === 'higher') { const v = r.v[b] > r.v[a];
      if (r.v[a] === r.v[b]) return statement(d);
      const subj = d.kind === 'sales' ? `${poss(r.name)} sales were` : 'There were more visitors';
      return { text: d.kind === 'sales' ? `${subj} higher in ${d.cols[b]} than in ${d.cols[a]}.` : `${subj} in ${d.cols[b]} than in ${d.cols[a]}.`, ans: v ? 'True' : 'False', p: { t, row: d.rows.indexOf(r), a, b }, why: `${d.cols[b]}: ${r.v[b]}, ${d.cols[a]}: ${r.v[a]}.` }; }
    if (t === 'rose') { const x = r.v[a], y = r.v[a + 1], ch = (y - x) / x * 100, cut = d.hard ? Math.max(1, Math.round(ch) + pick([-2, -1, 1, 2])) : pick([5, 10, 15, 20]);
      if (Math.abs(ch - cut) < .5) return statement(d);
      const subj = d.kind === 'sales' ? `${poss(r.name)} sales` : 'Visitors';
      return { text: `${subj} rose by more than ${cut}% from ${d.cols[a]} to ${d.cols[a + 1]}.`, ans: ch > cut ? 'True' : 'False', p: { t, row: d.rows.indexOf(r), a, cut }, why: `(${y} − ${x}) ÷ ${x} × 100 = ${F.pct(ch)}.` }; }
    if (t === 'quarter') { const c = R(0, 3), tot = sum(d.rows.map(x => x.v[c])), sh = r.v[c] / tot * 100;
      // Hard: a fifth, a quarter or a third, whichever is closest to the real share.
      const [word, den] = d.hard ? [['a fifth', 5], ['a quarter', 4], ['a third', 3]].sort((x, y) => Math.abs(sh - 100 / x[1]) - Math.abs(sh - 100 / y[1]))[0] : ['a quarter', 4];
      if (Math.abs(sh - 100 / den) < .5) return statement(d);
      return { text: `${r.name} made more than ${word} of all ${d.cols[c]} sales.`, ans: sh > 100 / den ? 'True' : 'False', p: { t, row: d.rows.indexOf(r), c, den }, why: `${r.v[c]} ÷ ${tot} × 100 = ${F.pct(sh)}, against ${F.pct(100 / den)}.` }; }
    const c = R(0, 3), tot = sum(d.rows.map(x => x.v[c])), cut = d.hard ? Math.round(tot * (1 + pick([-.03, -.02, .02, .03]))) : Math.round(tot * (1 + pick([-.08, -.04, .04, .08])) / 10) * 10;
    if (cut === tot) return statement(d);
    return { text: `Total sales across all regions in ${d.cols[c]} were more than £${cut}k.`, ans: tot > cut ? 'True' : 'False', p: { t: 'total', c, cut }, why: `${d.rows.map(x => x.v[c]).join(' + ')} = ${tot}.` };
  }
  // Five statements per table, never the same statement twice in a test.
  function tfcSet(n, level) {
    const out = [], seen = new Set(); let d, guard = 0;
    while (out.length < n && guard++ < n * 50) {
      if (out.length % 5 === 0 && (!out.length || out[out.length - 1].data === d)) d = DATA[pick(['sales', 'sales', 'visitors'])](level === 'hard');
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
    return near(v) || (sp.suf === 'k' && Math.abs(v) >= 1000 && near(v / 1000)); // £245,500 for £245.5k is fine too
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
      // The new layouts, each worked a second way.
      case 'pieAmount': return d.rows[p.k].v[1] / 100 * d.totals[1];
      case 'pieDiff': return (d.rows[p.a].v[0] * d.totals[0] - d.rows[p.b].v[0] * d.totals[0]) / 100;
      case 'pieSpendChange': { const x = d.rows[p.k].v; return (d.totals[1] * x[1]) / (d.totals[0] * x[0]) * 100 - 100; }
      case 'revenue': { const x = d.rows[p.k].v; return x[3] * x[1]; }
      case 'revenueChange': { const x = d.rows[p.k].v; return (x[1] / x[0]) * (x[3] / x[2]) * 100 - 100; }
      case 'topRevenue': { let best = null, bv = -Infinity; for (const x of d.rows) if (x.v[1] * x.v[3] > bv) { bv = x.v[1] * x.v[3]; best = x.name; } return best; }
      case 'weeklyPay': { const [rate, basic, ot] = d.rows[p.k].v; return rate * (basic + ot * d.ot); }
      case 'wageBill': return d.rows.reduce((s, x) => s + x.v[1] * x.v[0], 0);
      case 'splitRatio': { const a = d.rows[p.a].v[1], b = d.rows[p.b].v[1]; return p.pool - p.pool * b / (a + b); }
      case 'payRise': { const [rate, basic] = d.rows[p.k].v; return 52 * basic * rate + 52 * basic * rate * p.g / 100; }
      case 'countFromPct': { const [n, pc] = d.rows[p.k].v; return Math.round(pc * n / 100); }
      case 'weightedAvg': return 100 * d.rows.reduce((s, x) => s + x.v[0] * x.v[1], 0) / 100 / d.rows.reduce((s, x) => s + x.v[0], 0);
      case 'relGap': return 100 * d.rows[p.a].v[1] / d.rows[p.b].v[1] - 100;
      case 'surveyedFrom': return Math.round(p.c * 100 / p.pc);
      case 'avgChange': { const v = d.rows[0].v; let t = 0; for (let k = 1; k < v.length; k++) t += v[k] - v[k - 1]; return t / (v.length - 1); }
      case 'twoRises': { const v = d.rows[0].v, x = v[v.length - 1]; const y1 = x + x * p.a / 100; return y1 + y1 * p.b / 100; }
      case 'largestFall': { const v = d.rows[0].v; let k0 = 1; for (let k = 1; k < v.length; k++) if (v[k] / v[k - 1] < v[k0] / v[k0 - 1]) k0 = k; return d.cols[k0]; }
    }
  }
  function recomputeTfc(d, q) {
    const p = q.p; if (p.t === 'cs') return 'Cannot say';
    const row = p.row != null ? d.rows[p.row].v : null;
    if (p.t === 'higher') return row[p.b] > row[p.a] ? 'True' : 'False';
    if (p.t === 'rose') return (row[p.a + 1] - row[p.a]) * 100 > p.cut * row[p.a] ? 'True' : 'False';
    if (p.t === 'quarter') return row[p.c] * p.den > d.rows.reduce((s, x) => s + x.v[p.c], 0) ? 'True' : 'False';
    if (p.t === 'total') return d.rows.reduce((s, x) => s + x.v[p.c], 0) > p.cut ? 'True' : 'False';
  }
  function selfTest(n = 2000) {
    const bad = [];
    for (let i = 0; i < n; i++) {
      const hard = i % 2 === 1; // every other round at the hard level
      for (const f0 of FAMS) {
        const f = f0; let d, q; for (let t = 0; t < 30 && !q; t++) { d = DATA[pick(FAM[f].kinds)](hard); q = question(d, [f]); }
        if (!q) { bad.push(`${f}${hard ? ' (hard)' : ''}: no question`); continue; }
        if (q.hard !== hard) bad.push(`${f}: question level doesn't match its table`);
        if (JSON.stringify(d) !== JSON.stringify(JSON.parse(JSON.stringify(d)))) bad.push(`${f}: table can't be saved`);
        const want = recompute(d, q), wantS = typeof want === 'string' ? want : q.fmt(want);
        const ok = q.opts.filter(o => o.ok);
        if (q.opts.length !== 5) bad.push(`${f}: ${q.opts.length} options`);
        if (ok.length !== 1) bad.push(`${f}: ${ok.length} correct options`);
        else if (ok[0].s !== wantS) bad.push(`${f}: marked ${ok[0].s}, recomputed ${wantS} (${q.text})`);
        if (new Set(q.opts.map(o => o.s)).size !== q.opts.length) bad.push(`${f}: repeated option`);
        if (q.opts.some(o => !o.s || /NaN|Infinity|undefined/.test(o.s))) bad.push(`${f}: broken option`);
        if (typeof want === 'number' && q.opts.some(o => !o.ok && checkTyped(q, o.s) === true)) bad.push(`${f}: a wrong option is within rounding of the answer`);
        // Typed answers: the right answer is accepted as shown and as a plain number; a near miss isn't.
        if (typeof want === 'string') { if (checkTyped(q, want) !== true) bad.push(`${f}: typed "${want}" not accepted`); }
        else {
          const sp = spec(q), miss = q.int ? want + 1 : want + (want < 0 ? -1 : 1) * Math.max(sp.tol * 3, 0.05);
          if (checkTyped(q, wantS) !== true) bad.push(`${f}: typed "${wantS}" not accepted`);
          if (checkTyped(q, String(round(want, q.int ? 0 : 2))) !== true) bad.push(`${f}: typed ${round(want, 2)} not accepted (answer ${want})`);
          if (checkTyped(q, String(miss)) !== false) bad.push(`${f}: near miss ${miss} accepted (answer ${want})`);
        }
      }
      const lv = hard ? 'hard' : 'moderate', ts = tfcSet(37, lv); if (ts.length !== 37 || new Set(ts.map(x => x.q.text)).size !== 37) bad.push(`quick-fire (${lv}): ${ts.length} statements, ${new Set(ts.map(x => x.q.text)).size} different`);
      for (const { data, q } of tfcSet(5, lv)) { const w = recomputeTfc(data, q); if (w !== q.ans) bad.push(`tfc ${q.p.t} (${lv}): marked ${q.ans}, recomputed ${w} (${q.text})`); }
      if (bad.length > 20) break;
    }
    // Every practice round and timed test gets its full number of questions, with no repeats.
    const kindsSeen = new Set();
    for (let i = 0; i < 40; i++) for (const lv of ['moderate', 'hard']) {
      for (const f of FAMS) { const got = set(8, f, 0, lv); if (got.length !== 8) bad.push(`practise ${f} (${lv}): only ${got.length} of 8 questions`); }
      const t = set(16, null, lv === 'hard' ? .95 : .85, lv); if (t.length !== 16) bad.push(`timed test (${lv}): only ${t.length} of 16 questions`);
      if (t.some(x => x.q.hard !== (lv === 'hard'))) bad.push(`timed test (${lv}): a question at the wrong level`);
      t.forEach(x => kindsSeen.add(x.data.kind));
    }
    if (kindsSeen.size !== KINDS.length) bad.push(`timed tests only used ${[...kindsSeen].join(', ')}`);
    return bad.length ? 'FAIL\n' + [...new Set(bad)].slice(0, 20).join('\n') : `ok: ${n} rounds at both levels, ${n * FAMS.length} questions (${FAMS.length} types, ${KINDS.length} layouts) and ${n * 5} statements recomputed`;
  }

  return { set, tfcSet, question, spec, checkTyped, typedMistake, FAM, FAMS, KINDS, F, selfTest, round, sum };
})();
