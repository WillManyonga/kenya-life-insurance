// Business-line dashboards: claims ratios, market share, business mix, insurer profile.
// Reads data/lines.json (built by src/kli/dashboard.py). Every ratio is a sum over a sum,
// never an average of ratios. Figures are IRA's year-to-date, unaudited, KSh thousands.
(function () {
  let L, P = [], LINES = [], INS = [], ready = false, bmode = 's', mline = 'group_life';
  const DEFAULT_CO = 'sanlam_life';
  const MEASURE = {
    lr: { label: 'Loss ratio (claims ÷ net premium)', num: ['cl'], den: 'np', lowerIsBetter: true },
    po: { label: 'Paid out per KSh 100 gross premium', num: ['tb'], den: 'gp', lowerIsBetter: true },
    cr: { label: 'Cost to run per KSh 100 gross premium', num: ['co', 'me'], den: 'gp', lowerIsBetter: true },
  };
  const SERIES = n => css(`--series-${(n % 8) + 1}`);
  const lineColor = id => SERIES(LINES.findIndex(l => l.id === id));
  const short = window.short || (n => n);

  // ---------- data access ----------
  const val = (s, line, m, k) => { const a = L.streams[s].lines[line]?.[m]; return a ? a[k] : null; };
  const filed = (s, k) => !L.streams[s].not_filed.includes(k) && !(L.streams[s].suspect || []).includes(k);
  const gp = (s, line, k) => val(s, line, 'gp', k);
  function sum(line, m, k, only) {
    let t = 0, any = false;
    for (const s of only || INS) { if (!filed(s, k)) continue; const v = val(s, line, m, k); if (v != null) { t += v; any = true; } }
    return any ? t : null;
  }
  // For risk lines the loss ratio counts claims; for savings lines (and the total) the benefits paid
  // are mostly annuities, maturities and surrenders, so the loss ratio counts all benefits.
  const SAVINGS = new Set(['annuities', 'pensions', 'investments', 'total']);
  const MIN = 50000; // KSh 50m (figures are in thousands): below this a company's ratio is not shown
  function ratioOf(getter, mkey, line, minDen = 0) {
    const M = MEASURE[mkey]; const d = getter(M.den); if (!d || d <= minDen) return null;
    const num = mkey === 'lr' && SAVINGS.has(line) ? ['tb'] : M.num;
    return num.reduce((a, m) => a + (getter(m) || 0), 0) / d;
  }
  const mRatio = (line, k, mk) => ratioOf(m => sum(line, m, k), mk, line);
  const sRatio = (s, line, k, mk) => filed(s, k) ? ratioOf(m => val(s, line, m, k), mk, line, MIN) : null;
  const q4 = y => P.indexOf(`${y}Q4`);
  const fullYears = () => [...new Set(P.filter(p => p.endsWith('Q4')).map(p => +p.slice(0, 4)))];
  function cumulative(line, mk, y0, y1, s) {
    const ks = fullYears().filter(y => y >= y0 && y <= y1).map(q4);
    return ratioOf(m => ks.reduce((a, k) => a + ((s ? (filed(s, k) ? val(s, line, m, k) : 0) : sum(line, m, k)) || 0), 0), mk, line, s ? MIN : 0);
  }
  const sameLastYear = k => { const [y, q] = P[k].split('Q'); return P.indexOf(`${+y - 1}Q${q}`); };
  const share = (s, line, k) => { const t = sum(line, 'gp', k); const v = filed(s, k) ? gp(s, line, k) : null; return t && v != null ? v / t : null; };
  function ranked(line, k) { return INS.filter(s => filed(s, k) && (gp(s, line, k) || 0) > 0).sort((a, b) => gp(b, line, k) - gp(a, line, k)); }
  const name = s => L.streams[s].name;
  const label = p => p.endsWith('Q4') ? p.slice(0, 4) : `${p.slice(0, 4)} ${['', 'Q1', 'H1', '9M', ''][+p.slice(5)]}`;
  const bn = v => v == null ? 'n/a' : v >= 1e6 ? (v / 1e6).toFixed(v >= 1e7 ? 1 : 2) + 'bn' : (v / 1e3).toFixed(0) + 'm';
  const bns = v => v == null ? 'n/a' : (v < 0 ? '−' : '') + bn(Math.abs(v));
  const per100 = v => v == null || !isFinite(v) ? 'n/a' : (v * 100).toFixed(1);
  const pp = v => v == null || !isFinite(v) ? 'n/a' : (v >= 0 ? '+' : '') + (v * 100).toFixed(1) + '%';

  // ---------- small chart helpers ----------
  function lineChart(svg, xs, series, opt = {}) {
    svg.innerHTML = ''; const W = opt.w || 640, H = opt.h || 240, Lm = 40, R = opt.r || 70, T = 12, B = 26;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const all = series.flatMap(s => s.values).filter(v => v != null && isFinite(v));
    if (!all.length) { el('text', { x: W / 2, y: H / 2, 'text-anchor': 'middle' }, svg).textContent = 'No data'; return; }
    const yt = ticks(Math.min(0, ...all), Math.max(...all) || (Math.min(...all) < 0 ? 0 : 1), 4), xp = i => Lm + (xs.length < 2 ? 0 : i / (xs.length - 1)) * (W - Lm - R);
    const yp = v => H - B - (v - yt[0]) / (yt.at(-1) - yt[0]) * (H - T - B);
    yt.forEach(v => { el('line', { x1: Lm, x2: W - R, y1: yp(v), y2: yp(v), stroke: css('--grid') }, svg); el('text', { x: Lm - 6, y: yp(v) + 4, 'text-anchor': 'end' }, svg).textContent = opt.fmt ? opt.fmt(v) : v; });
    const every = Math.ceil(xs.length / 10);
    xs.forEach((x, i) => { if ((i % every === 0 && xs.length - 1 - i >= every * 0.6) || i === xs.length - 1) el('text', { x: xp(i), y: H - 8, 'text-anchor': 'middle' }, svg).textContent = x; });
    series.forEach(s => {
      let d = '', pen = false;
      s.values.forEach((v, i) => { if (v == null || !isFinite(v)) { pen = false; return; } d += (pen ? 'L' : 'M') + xp(i) + ' ' + yp(v); pen = true; });
      el('path', { d, fill: 'none', stroke: s.color, 'stroke-width': s.width || 2, 'stroke-dasharray': s.dash || '', 'stroke-linejoin': 'round' }, svg);
      const ok = v => v != null && isFinite(v);   // a value with no neighbour draws no line: mark it with a dot
      s.values.forEach((v, i) => { if (ok(v) && !ok(s.values[i - 1]) && !ok(s.values[i + 1])) el('circle', { cx: xp(i), cy: yp(v), r: 2.5, fill: s.color }, svg); });
    });
    // end labels, nudged apart so they never overlap
    const ends = series.map(s => { const last = s.values.reduce((a, v, i) => v != null && isFinite(v) ? i : a, -1); return last < 0 || !s.label ? null : { s, x: xp(last) + 6, y: yp(s.values[last]) + 4 }; })
      .filter(Boolean).sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 13) ends[i].y = ends[i - 1].y + 13;
    ends.forEach(e => { el('text', { x: e.x, y: e.y, style: `fill:${css('--text-primary')}` }, svg).textContent = e.s.label; });
    // hover: one hit column per x
    xs.forEach((x, i) => {
      const r = el('rect', { x: xp(i) - (W - Lm - R) / xs.length / 2, y: T, width: (W - Lm - R) / Math.max(1, xs.length - 1), height: H - T - B, fill: 'transparent' }, svg);
      r.onmousemove = e => tip(e, `<b>${x}</b><br>` + series.map(s => `<i class="sw" style="background:${s.color}"></i>${s.name}: ${opt.fmt ? opt.fmt(s.values[i]) : s.values[i]}`).join('<br>'));
      r.onmouseleave = untip;
    });
  }
  function stack100(svg, rows, keys, colors, opt = {}) {
    // rows: [{label, parts:{key:value}}] -> horizontal 100% bars
    svg.innerHTML = ''; const W = 1150, Lm = opt.left || 170, R = 10, rowH = 26, T = 4, H = T + rows.length * rowH + 22;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); const x = f => Lm + f * (W - Lm - R);
    [0, .25, .5, .75, 1].forEach(f => { el('text', { x: x(f), y: H - 6, 'text-anchor': 'middle' }, svg).textContent = (f * 100) + '%'; });
    rows.forEach((r, i) => {
      const y = T + i * rowH, tot = keys.reduce((a, k) => a + Math.max(0, r.parts[k] || 0), 0);
      el('text', { x: Lm - 8, y: y + 15, 'text-anchor': 'end', style: `fill:${css('--text-primary')};${r.bold ? 'font-weight:600' : ''}` }, svg).textContent = r.label.length > 34 ? r.label.slice(0, 33) + '…' : r.label;
      let acc = 0; if (!tot) return;
      keys.forEach((k, j) => {
        const f = Math.max(0, r.parts[k] || 0) / tot; if (!f) return;
        const b = el('rect', { x: x(acc) + 1, y: y + 3, width: Math.max(0, x(acc + f) - x(acc) - 2), height: rowH - 8, fill: colors[j], rx: 2 }, svg);
        b.onmousemove = e => tip(e, `<b>${r.label}</b><br>${opt.names[j]}: ${(f * 100).toFixed(1)}% (${opt.fmt ? opt.fmt(r.parts[k]) : 'KSh ' + bn(r.parts[k])})`); b.onmouseleave = untip;
        if (f > .07) el('text', { x: x(acc + f / 2), y: y + 15.5, 'text-anchor': 'middle', style: `fill:${j === 3 ? '#0b0b0b' : '#fff'};font-size:10px` }, svg).textContent = Math.round(f * 100) + '%';
        acc += f;
      });
    });
  }
  function divColor(diff, lowerIsBetter) {
    // blue = better than market, red = worse; grey at par; saturates at 25 points
    if (diff == null) return 'transparent';
    const good = lowerIsBetter ? diff < 0 : diff > 0, t = Math.min(1, Math.abs(diff) / .25);
    const a = hex(css('--div-mid')), b = hex(good ? css('--series-1') : css('--series-8'));
    return `rgb(${a.map((c, i) => Math.round(c + (b[i] - c) * t)).join(',')})`;
  }
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const card = (grid, cls, html) => { const d = document.createElement('div'); d.className = 'card ' + (cls || ''); d.innerHTML = html; grid.appendChild(d); return d; };
  const legend = items => `<div class="legend">${items.map(([c, t]) => `<span><i class="sw" style="background:${c}"></i>${t}</span>`).join('')}</div>`;

  // ---------- profit bridges (waterfalls) ----------
  // Revenue-account bridge, any business line: net premium and fees, less benefits, commission
  // and expenses = underwriting result; plus net investment income; less the increase in the
  // life fund (the balancing item to the surplus IRA prints as transferred to profit and loss).
  // Profit bridge, company level: IRA's profit and loss account, in its pre-2024 layout or its
  // IFRS 17 layout from 2024. Each bridge is built insurer by insurer and then summed, and the
  // last "other" step is whatever closes the bridge to the printed total.
  const yearOf = k => +P[k].slice(0, 4);
  const plv = (s, m, k) => { const a = L.streams[s].pl?.[m]; return a ? a[k] : null; };
  function revBridge(s, line, k) {
    if (!filed(s, k)) return null;
    const g = m => val(s, line, m, k), np = g('np'); if (np == null || (np === 0 && !g('tb'))) return null;
    const prem = np + (g('fi') || 0), uw = prem - (g('tb') || 0) - (g('co') || 0) - (g('me') || 0), inv = (g('ii') || 0) - (g('ie') || 0);
    let tp = g('tp'), res;
    if (tp != null) res = tp - uw - inv; else { res = g('fc') != null && g('fb') != null ? -(g('fc') - g('fb')) : 0; tp = uw + inv + res; }
    const noinv = !g('ii') && (g('fb') || 0) > 1e6 ? 1 : 0; // a life fund over KSh 1bn earning nothing: IRA printed no investment income
    return { prem, tb: g('tb') || 0, co: g('co') || 0, me: g('me') || 0, uw, inv, res, tp, gp: g('gp') || 0, noinv };
  }
  function plBridge(s, k) {
    if (!filed(s, k)) return null;
    const g = m => plv(s, m, k) || 0, pbt = plv(s, 'pbt', k); if (pbt == null) return null;
    if (yearOf(k) >= 2024) {
      if (plv(s, 'ir', k) == null) return null;
      const isr = g('ir') - g('ise') - g('nre'), fin = g('nii') - g('fie') + g('fir');
      return { a: g('ir'), b: g('ise'), c: g('nre'), sub1: isr, d: g('nii'), e: g('fie') - g('fir'), oth: pbt - isr - fin, pbt, tax: g('tax'), pat: pbt - g('tax') };
    }
    const sur = g('pfr') - g('lfr'), known = sur + g('pii') + g('oi') - g('pme');
    return { a: sur, d: g('pii'), f: g('oi'), b: g('pme'), oth: pbt - known, pbt, tax: g('tax'), pat: pbt - g('tax') };
  }
  function sumBridges(fn, scope, ks) {
    const out = {}; let n = 0;
    for (const k of ks) for (const s of scope ? [scope] : INS) {
      const b = fn(s, k); if (!b) continue; n++;
      for (const key in b) out[key] = (out[key] || 0) + b[key];
    }
    return n ? out : null;
  }
  const revSteps = b => [
    { label: 'Net premium and fees', v: b.prem, t: 'total' }, { label: 'Benefits paid', v: -b.tb }, { label: 'Net commission', v: -b.co },
    { label: 'Management expenses', v: -b.me }, { label: 'Underwriting result', t: 'sub' }, { label: 'Investment income, net', v: b.inv },
    { label: 'Increase in life fund', v: b.res }, { label: 'Surplus to P&L', t: 'sub', key: true }];
  const plSteps = (b, ifrs) => ifrs ? [
    { label: 'Insurance revenue', v: b.a, t: 'total' }, { label: 'Service expense', v: -b.b }, { label: 'Reinsurance', v: -b.c },
    { label: 'Service result', t: 'sub' }, { label: 'Investment income', v: b.d }, { label: 'Finance expense', v: -b.e },
    { label: 'Other', v: b.oth }, { label: 'Profit before tax', t: 'sub', key: true }, { label: 'Tax', v: -b.tax }, { label: 'Profit after tax', t: 'sub' }] : [
    { label: 'Revenue account surplus', v: b.a, t: 'total' }, { label: 'Investment income', v: b.d }, { label: 'Other income', v: b.f },
    { label: 'Expenses', v: -b.b }, { label: 'Other', v: b.oth }, { label: 'Profit before tax', t: 'sub', key: true },
    { label: 'Tax', v: -b.tax }, { label: 'Profit after tax', t: 'sub' }];

  function waterfall(svg, steps, base, baseLabel) {
    svg.innerHTML = ''; const n = steps.length, W = 640, H = 280, Lm = 4, R = 4, T = 30, B = 62;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    let run = 0; const bars = steps.map(s => {
      let lo, hi, v;
      if (s.t === 'total') { v = s.v; lo = Math.min(0, v); hi = Math.max(0, v); run = v; }
      else if (s.t === 'sub') { v = run; lo = Math.min(0, run); hi = Math.max(0, run); }
      else { v = s.v || 0; lo = Math.min(run, run + v); hi = Math.max(run, run + v); run += v; }
      return { ...s, v, lo, hi, end: run };
    });
    const ymin = Math.min(0, ...bars.map(b => b.lo)), ymax = Math.max(0, ...bars.map(b => b.hi)) || 1;
    const y = v => T + (ymax - v) / (ymax - ymin) * (H - T - B), slot = (W - Lm - R) / n, bw = slot * .58;
    el('line', { x1: Lm, x2: W - R, y1: y(0), y2: y(0), stroke: css('--text-muted') }, svg);
    const tot = css('--text-primary'), neg = css('--series-2'), pos = css('--series-1');
    bars.forEach((b, i) => {
      const x = Lm + i * slot + (slot - bw) / 2, isT = b.t === 'total' || b.t === 'sub', col = isT ? tot : b.v < 0 ? neg : pos;
      const h = Math.max(2, y(b.lo) - y(b.hi));
      if (i < n - 1) { const nx = Lm + (i + 1) * slot + (slot - bw) / 2; el('line', { x1: x + bw, x2: nx, y1: y(b.end), y2: y(b.end), stroke: css('--text-muted'), 'stroke-dasharray': '2 3' }, svg); }
      const r = el('rect', { x, y: y(b.hi), width: bw, height: h, rx: 3, fill: col }, svg);
      const per = base ? ` · ${(b.v / base * 100).toFixed(1)} per KSh 100 ${baseLabel}` : '';
      r.onmousemove = e => tip(e, `<b>${b.label}</b><br>KSh ${bns(b.v)}${per}`); r.onmouseleave = untip;
      const txt = (isT ? '' : b.v >= 0 ? '+' : '−') + bn(Math.abs(b.v)).replace('bn', '').replace(/m$/, 'm');
      const below = b.hi <= 0 && b.lo < 0;
      el('text', { x: x + bw / 2, y: below ? y(b.lo) + 13 : y(b.hi) - 5, 'text-anchor': 'middle', style: `fill:${isT ? css('--text-primary') : col};font-weight:700;font-size:${n > 8 ? 10.5 : 11.5}px` }, svg).textContent = isT && b.v < 0 ? '−' + txt : txt;
      const words = b.label.split(' '), l1 = [], l2 = [];
      words.forEach(w => ((l1.join(' ') + ' ' + w).length <= (n > 8 ? 11 : 13) && !l2.length ? l1 : l2).push(w));
      [l1.join(' '), l2.join(' ')].filter(Boolean).forEach((t, j) => el('text', { x: x + bw / 2, y: H - B + 30 + j * 12, 'text-anchor': 'middle', style: `font-size:${n > 8 ? 9.5 : 10.5}px;fill:${b.key || isT ? css('--text-primary') : css('--text-secondary')};${b.key ? 'font-weight:700' : ''}` }, svg).textContent = t);
    });
    el('text', { x: W - R, y: 11, 'text-anchor': 'end', style: 'font-size:9.5px' }, svg).textContent = 'KSh bn unless marked m · orange takes away · blue adds';
  }

  // Builds the two bridge cards into a grid. scope: insurer stream id or null for the market.
  // ks: period indices to add up (one year-to-date return, or several full years).
  function bridgeCards(grid, scope, ks, periodLabel) {
    const who = scope ? name(scope) : 'All insurers';
    const c1 = card(grid, '', `<h2>Profit bridge, revenue account: ${who}</h2><p class="note">${periodLabel}. From premium to the surplus transferred to profit and loss.</p>
      <label style="max-width:260px">Business line<select class="bl">${LINES.map(l => `<option value="${l.id}" ${l.id === 'total' ? 'selected' : ''}>${l.label}</option>`).join('')}</select></label>`);
    const s1 = document.createElementNS(NS, 'svg'); c1.appendChild(s1); const t1 = document.createElement('div'); c1.appendChild(t1);
    const draw1 = () => {
      const line = c1.querySelector('.bl').value, b = sumBridges((s, k) => revBridge(s, line, k), scope, ks);
      if (!b) { s1.innerHTML = ''; t1.innerHTML = '<p class="note">No revenue account for this line and period.</p>'; return; }
      const steps = revSteps(b); waterfall(s1, steps, b.prem, 'net premium');
      const m = scope ? sumBridges((s, k) => revBridge(s, line, k), null, ks) : null;
      let run = 0; const rows = steps.map(st => { const v = st.t === 'total' ? (run = st.v) : st.t === 'sub' ? run : (run += st.v, st.v); return [st.label, v]; });
      let mrun = 0; const mrows = m ? revSteps(m).map(st => st.t === 'total' ? (mrun = st.v) : st.t === 'sub' ? mrun : (mrun += st.v, st.v)) : [];
      t1.innerHTML = `<p class="note">Underwriting margin <b>${per100(b.uw / b.prem)}</b> and surplus margin <b>${per100(b.tp / b.prem)}</b> per KSh 100 of net premium${m ? ` (market ${per100(m.uw / m.prem)} and ${per100(m.tp / m.prem)})` : ''}. The life-fund step also absorbs any difference between IRA's printed surplus and the items above.${b.noinv ? ` <b>Caution:</b> ${scope ? 'IRA printed no investment income for this insurer' : `${b.noinv} return(s) in this total show no investment income on a life fund over KSh 1bn`} in this period, so the life-fund step carries the gap.` : ''}</p>
        <details><summary>Table view</summary>${table(['Step', 'KSh', 'Per KSh 100 net premium', ...(m ? ['Market per 100'] : [])], rows.map(([l, v], i) => [l, bns(v), per100(v / b.prem), ...(m ? [per100(mrows[i] / m.prem)] : [])]))}</details>`;
    };
    c1.querySelector('.bl').onchange = draw1; draw1();

    const c2 = card(grid, '', `<h2>Profit bridge, profit and loss: ${who}</h2><p class="note">${periodLabel}. Company level, all long-term business.</p>`);
    const ifrs = new Set(ks.map(k => yearOf(k) >= 2024));
    if (ifrs.size > 1) { c2.insertAdjacentHTML('beforeend', '<p class="note">IRA changed the profit and loss layout to IFRS 17 in 2024, so a bridge cannot add years on both sides of the change. Choose years up to 2023, or from 2024.</p>'); return; }
    const isI = [...ifrs][0], b = sumBridges(plBridge, scope, ks);
    if (!b) { c2.insertAdjacentHTML('beforeend', '<p class="note">No profit and loss account for this period.</p>'); return; }
    const s2 = document.createElementNS(NS, 'svg'); c2.appendChild(s2);
    const steps = plSteps(b, isI), gpT = sumBridges((s, k) => revBridge(s, 'total', k), scope, ks)?.gp;
    waterfall(s2, steps, gpT, 'gross premium');
    const m = scope ? sumBridges(plBridge, null, ks) : null, mg = scope ? sumBridges((s, k) => revBridge(s, 'total', k), null, ks)?.gp : null;
    let run = 0; const rows = steps.map(st => [st.label, st.t === 'total' ? (run = st.v) : st.t === 'sub' ? run : (run += st.v, st.v)]);
    c2.insertAdjacentHTML('beforeend', `<p class="note">Profit before tax <b>${per100(gpT ? b.pbt / gpT : null)}</b> per KSh 100 of gross premium${m && mg ? ` (market ${per100(m.pbt / mg)})` : ''}. ${isI ? 'IFRS 17 layout: insurance revenue replaces premium, and the finance expense is the interest credited to policyholders.' : 'Pre-2024 layout: the revenue-account surplus is the starting point.'} "Other" closes the bridge to the printed profit.</p>
      <details><summary>Table view</summary>${table(['Step', 'KSh', 'Per KSh 100 gross premium'], rows.map(([l, v]) => [l, bns(v), per100(gpT ? v / gpT : null)]))}</details>`);
  }
  // ---------- underwriting margin, top insurers ----------
  // Margin = 100% − net combined ratio, with the explorer's usual definition: (claims, or all
  // benefits for savings lines and the total, + net commission + management expenses) ÷ net
  // premium. Insurers with under KSh 50m of net premium in the period are left out, as elsewhere.
  function uwOf(s, line, ks, minPrem = MIN) {
    const o = { prem: 0, ben: 0, co: 0, me: 0, gp: 0 }; let any = false;
    for (const k of ks) {
      if (!filed(s, k)) continue; const g = m => val(s, line, m, k) || 0; if (!val(s, line, 'np', k)) continue;
      any = true; o.prem += g('np'); o.ben += SAVINGS.has(line) ? g('tb') : g('cl'); o.co += g('co'); o.me += g('me'); o.gp += g('gp');
    }
    if (!any || o.prem < minPrem) return null; o.uw = o.prem - o.ben - o.co - o.me; return o;
  }
  function marginCard(grid, ks, periodLabel, sel, topn) {
    const c = card(grid, 'wide', `<h2 class="mh"></h2>
      <label style="max-width:240px">Business line<select class="ml">${LINES.map(l => `<option value="${l.id}">${l.label}</option>`).join('')}</select></label>
      <div class="legend lg"></div>
      <div class="mg" style="display:grid;grid-template-columns:minmax(0,1fr) 220px;gap:16px;align-items:start"></div>
      <p class="note">${periodLabel}. Margin = 100% − net combined ratio, where combined = (claims + net commission + management expenses) ÷ net premium; for savings lines and the total, all benefits replace claims. Insurers with under KSh 50m of net premium are left out.</p><div class="mt"></div>`);
    c.querySelector('.ml').value = mline;
    const draw = () => {
      const line = mline = c.querySelector('.ml').value;
      const all = INS.map(s => ({ s, b: uwOf(s, line, ks) })).filter(r => r.b);
      all.sort((a, b) => b.b.gp - a.b.gp);
      let rows = all.slice(0, topn);
      if (sel && !rows.some(r => r.s === sel)) { const r = all.find(r => r.s === sel); if (r) rows = [...rows, r]; }
      const mg = r => r.b.uw / r.b.prem, losers = rows.filter(r => mg(r) < 0).length, allLose = all.filter(r => mg(r) < 0).length;
      const mkt = INS.map(z => uwOf(z, line, ks, 0)).filter(Boolean).reduce((a, b) => ({ prem: a.prem + b.prem, uw: a.uw + b.uw }), { prem: 0, uw: 0 }), lineLab = LINES.find(l => l.id === line).label.toLowerCase();
      c.querySelector('.mh').textContent = rows.length ? `${losers} of the top ${Math.min(topn, all.length)}${rows.length > topn ? ' (plus your selection)' : ''} lose money on underwriting` : 'Underwriting margin';
      const box = c.querySelector('.mg'); box.innerHTML = ''; c.querySelector('.mt').innerHTML = '';
      if (!rows.length) { box.innerHTML = '<p class="note">No revenue accounts for this line and period.</p>'; return; }
      // Drawn like the other bar charts: 640-wide viewBox, 11px secondary text, light grid, axis below.
      const svg = document.createElementNS(NS, 'svg'), n = rows.length, W = 940, Lw = 200, Rw = 64, T = 22;
      const rowH = Math.max(24, Math.min(30, 360 / n)), H = T + n * rowH + 24; box.appendChild(svg);
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      const ms = rows.map(mg), span = Math.max(.1, Math.min(1, Math.max(...ms)) - Math.max(-1, Math.min(0, ...ms)));
      const step = span > 1 ? .25 : span > .4 ? .1 : .05, lo = Math.min(-step, Math.floor(Math.max(-1, Math.min(...ms)) / step) * step), hi = Math.max(step, Math.ceil(Math.min(1, Math.max(...ms)) / step) * step);
      const x = v => Lw + (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * (W - Lw - Rw), mid = x(0), top = Math.max(-lo, hi);
      for (let v = lo; v <= hi + 1e-9; v += step) {
        el('line', { x1: x(v), x2: x(v), y1: T, y2: H - 22, stroke: css('--grid') }, svg);
        el('text', { x: x(v), y: H - 6, 'text-anchor': 'middle' }, svg).textContent = `${v > 1e-9 ? '+' : ''}${Math.round(v * 100)}%`;
      }
      el('text', { x: mid - 8, y: 12, 'text-anchor': 'end' }, svg).textContent = '← Loss';
      el('text', { x: mid + 8, y: 12 }, svg).textContent = 'Profit →';
      el('text', { x: W, y: 12, 'text-anchor': 'end' }, svg).textContent = 'Combined ratio';
      rows.forEach((r, i) => {
        const y = T + i * rowH, m = mg(r), on = !sel || r.s === sel, col = m < 0 ? css('--series-2') : css('--series-1');
        el('text', { x: Lw - 8, y: y + rowH / 2 + 4, 'text-anchor': 'end', style: `${on ? `fill:${css('--text-primary')}` : ''};${sel && on ? 'font-weight:600' : ''}` }, svg).textContent = `${i + 1 <= topn ? i + 1 + '. ' : ''}${short(name(r.s))}`;
        const bh = Math.min(14, rowH - 10), bar = el('rect', { x: Math.min(mid, x(m)), y: y + (rowH - bh) / 2, width: Math.max(1.5, Math.abs(x(m) - mid)), height: bh, rx: 2, fill: col, 'fill-opacity': on ? .85 : .3 }, svg);
        bar.onmousemove = e => tip(e, `<b>${name(r.s)}</b><br>Net combined ratio ${((1 - m) * 100).toFixed(1)}%<br>Underwriting result KSh ${bns(r.b.uw)} on net premium KSh ${bn(r.b.prem)}${(m < lo || m > hi) ? '<br>Bar cut off at the axis limit' : ''}`); bar.onmouseleave = untip;
        el('text', { x: W, y: y + rowH / 2 + 4, 'text-anchor': 'end', style: `${on ? `fill:${css('--text-primary')}` : ''};${sel && on ? 'font-weight:600' : ''}` }, svg).textContent = `${((1 - m) * 100).toFixed(1)}%`;
      });
      el('line', { x1: mid, x2: mid, y1: T, y2: H - 22, stroke: css('--text-muted') }, svg);
      const lossTot = all.filter(r => mg(r) < 0).reduce((a, r) => a + r.b.uw, 0);
      box.insertAdjacentHTML('beforeend', `<div style="display:flex;flex-direction:column;gap:10px">
        <div class="tile"><b>${allLose} of ${all.length}</b><span>insurers with an underwriting loss on ${lineLab}</span></div>
        <div class="tile"><b>${mkt.prem ? ((1 - mkt.uw / mkt.prem) * 100).toFixed(1) + '%' : 'n/a'}</b><span>market net combined ratio, all insurers</span></div>
        <div class="tile"><b>KSh ${bn(Math.abs(lossTot))}</b><span>underwriting losses of the loss-makers</span></div>
        <p class="note" style="margin:0">Left of the line: claims, commission and expenses exceed net premium.${SAVINGS.has(line) ? ' For savings business, benefits include maturities and surrenders, so the margin before investment income is naturally negative.' : ''}</p></div>`);
      const lg = c.querySelector('.lg'); lg.innerHTML = `<span><i class="sw" style="background:${css('--series-2')};opacity:.85"></i>Underwriting loss</span><span><i class="sw" style="background:${css('--series-1')};opacity:.85"></i>Underwriting profit</span><span>Top ${Math.min(topn, all.length)} by ${lineLab} premium</span>`;
      c.querySelector('.mt').innerHTML = `<details><summary>Table view</summary>${table(['Insurer', 'Net premium KSh', 'Underwriting result KSh', 'Net combined ratio', 'Margin'], rows.map(r => [name(r.s), bn(r.b.prem), bns(r.b.uw), ((1 - mg(r)) * 100).toFixed(1) + '%', (mg(r) * 100).toFixed(1) + '%']))}</details>`;
    };
    c.querySelector('.ml').onchange = draw; draw();
  }
  const EXTRA = {};
  window.KLI = {
    // for site/extra.js: shared helpers, and a way to add a tab with its own filter bar
    h: { waterfall, card, legend, lineChart, stack100, table, bn, bns, pp, divColor, el, css, tip, untip, short, NS, ticks },
    addTab: (id, fn) => { EXTRA[id] = fn; if (active === id || (location.hash || '').slice(1) === id) show(id); },
    ready: () => ready, go: t => show(t),
    periodsForYears: (y0, y1) => fullYears().filter(y => y >= y0 && y <= y1).map(q4),
    latest: () => P.length - 1, label: k => label(P[k]),
    streams: () => INS.map(s => [s, name(s)]),
    marginCard: (grid, ks, lab, sel, topn) => marginCard(grid, ks, lab, L.streams[sel] ? sel : null, topn),
    bridgeCards: (grid, scope, ks, lab) => bridgeCards(grid, L.streams[scope] ? scope : null, ks, lab),
  };

  // ---------- state ----------
  const st = () => ({ k: +$('lp').value, y0: +$('ly0').value, y1: +$('ly1').value, co: $('lco').value, mk: $('lm').value });

  // ---------- Claims by business line ----------
  function drawClaims() {
    const { k, y0, y1, co, mk } = st(), M = MEASURE[mk], g = $('claimsGrid'); g.innerHTML = '';
    const yrs = fullYears().filter(y => y >= y0 && y <= y1), ks = yrs.map(q4);
    const head = card(g, 'wide', `<h2>${M.label}: market by business line, ${yrs[0]}–${yrs.at(-1)}</h2>
      <p class="note">Each panel: the market (blue) and ${short(name(co))} (orange, dashed), full-year figures. The cumulative figure is total claims over total premium across the whole window, so large years weigh more. Claims as IRA prints them look net of reinsurance (group life claims are about a third of gross premium but two thirds of net), so the loss ratio uses net premium. For annuities, pensions, investments and the total, the loss ratio counts all benefits paid (annuities, maturities, surrenders, bonuses). A company's ratio is not shown where its premium in the line is under KSh 50m.</p>
      <div class="mini" id="cMinis"></div>`);
    const minis = head.querySelector('#cMinis');
    LINES.forEach(l => {
      const box = document.createElement('div'); minis.appendChild(box);
      const cm = cumulative(l.id, mk, y0, y1), cs = cumulative(l.id, mk, y0, y1, co);
      box.innerHTML = `<h2 style="font-size:13px">${l.label}</h2><p class="note" style="margin:0">Cumulative: market <b>${per100(cm)}</b> · ${short(name(co))} <b>${per100(cs)}</b> · ${label(P[k])} snapshot: market <b>${per100(mRatio(l.id, k, mk))}</b></p>`;
      const svg = document.createElementNS(NS, 'svg'); box.appendChild(svg);
      lineChart(svg, yrs.map(String), [
        { name: 'Market', values: ks.map(kk => { const v = mRatio(l.id, kk, mk); return v == null ? null : v * 100; }), color: css('--series-1'), label: 'Market' },
        { name: short(name(co)), values: ks.map(kk => { const r = sRatio(co, l.id, kk, mk); return r == null ? null : r * 100; }), color: css('--series-2'), dash: '5 3', label: short(name(co)).split(' ')[0] },
      ], { w: 380, h: 210, fmt: v => v == null || !isFinite(v) ? 'n/a' : v.toFixed(0), r: 64 });
    });

    // lollipop panels: the 12 biggest writers of each line, as in Kwanusu's motor/medical view
    const LIM = mk === 'cr' ? 80 : 150;
    let overAll = [];
    const panels = LINES.filter(l => l.id !== 'total').map(l => {
      const m = mRatio(l.id, k, mk), writers = ranked(l.id, k).filter(s => (gp(s, l.id, k) || 0) >= MIN);
      const top = writers.slice(0, 12); if (!top.includes(co) && writers.includes(co)) top.push(co);
      const vals = top.map(s => sRatio(s, l.id, k, mk) * 100).filter(v => isFinite(v));
      const max = Math.max(LIM, Math.min(250, Math.ceil(Math.max(0, ...vals) / 50) * 50));
      const x = v => Math.max(0, Math.min(100, v / max * 100));
      const rows = top.map(s => {
        const r = sRatio(s, l.id, k, mk), v = r == null ? null : r * 100, over = v != null && v > 100;
        if (over) overAll.push(`${short(name(s))} (${l.label.toLowerCase()}, ${v.toFixed(0)})`);
        const label = v == null ? '' : `<span class="v" style="left:calc(${x(v)}% + ${v > max * .85 ? '-44px' : '9px'});${over ? 'color:var(--bad-ink)' : ''}">${v > max ? '›' : ''}${v.toFixed(1)}</span>`;
        return `<div class="lrow" title="${name(s)}: ${per100(r)} per KSh 100; premium KSh ${bn(gp(s, l.id, k))}"><span class="nm" style="${s === co ? 'color:var(--series-2)' : ''}">${short(name(s))}</span><span class="wr">${bn(gp(s, l.id, k))}</span>
          <span class="track"><span class="mk" style="left:${x(m * 100)}%"></span>${mk !== 'cr' ? `<span class="ref" style="left:${x(100)}%"></span>` : ''}${v == null ? '' : `<span class="stem" style="width:${x(v)}%"></span><span class="dot${over && mk !== 'cr' ? ' over' : ''}" style="left:${x(v)}%"></span>${label}`}</span></div>`;
      }).join('');
      const ticksH = [0, 50, 100, 150, 200, 250].filter(t => t <= max).map(t => `<span style="left:${x(t)}%">${t}</span>`).join('');
      return `<div class="lp"><h3>${l.label}</h3><p class="avg">Market ${per100(m)} · ${writers.length} insurers write it</p>
        <div class="lrow"><span class="nm" style="font-weight:400;color:var(--text-muted)">Insurer</span><span class="wr">Written</span><span class="axis">${ticksH}</span></div>${rows}</div>`;
    }).join('');
    const lc = card(g, 'wide', '');
    const headline = mk === 'cr' ? `Cost to run per KSh 100 of gross premium, ${label(P[k])}` :
      overAll.length ? `Benefits outran premiums at ${overAll.length} of the biggest writers, ${label(P[k])}` : `No big writer paid out more than its premium, ${label(P[k])}`;
    lc.innerHTML = `<h2>${headline}</h2><p class="note">${M.label} for the 12 biggest writers of each line by gross premium (plus ${short(name(co))}, in orange, if outside them). ${overAll.length && mk !== 'cr' ? 'Above 100: ' + overAll.slice(0, 6).join('; ') + (overAll.length > 6 ? '…' : '') + '.' : ''}</p>
      ${legend([[css('--series-7'), 'Ratio per KSh 100'], [css('--series-8'), 'Above 100: more paid out than premium']])}<p class="note" style="margin:0 0 10px">Solid line: 100. Dashed line: the market average for the line. Grey figure: the insurer's gross premium in the line. Insurers writing under KSh 50m in a line are left out.</p><div class="lolli">${panels}</div>`;

    // snapshot + cumulative table
    const ly = sameLastYear(k);
    const rows = LINES.map(l => [l.label, bn(sum(l.id, 'gp', k)), per100(mRatio(l.id, k, mk)), ly >= 0 ? per100(mRatio(l.id, ly, mk)) : 'n/a',
      per100(cumulative(l.id, mk, y0, y1)), per100(sRatio(co, l.id, k, mk)), per100(cumulative(l.id, mk, y0, y1, co))]);
    card(g, 'wide', `<h2>Snapshot ${label(P[k])} and cumulative ${y0}–${y1}</h2><p class="note">${M.label}, per KSh 100. Snapshot periods are year to date.</p>` +
      table(['Business line', `Market premium ${label(P[k])} (KSh)`, `Market ${label(P[k])}`, ly >= 0 ? `Market ${label(P[ly])}` : 'Last year', `Market cumulative`, `${short(name(co))} ${label(P[k])}`, `${short(name(co))} cumulative`], rows));

    // heatmap insurers x lines
    const top = ranked('total', k).slice(0, 18);
    const hdr = ['Insurer', ...LINES.map(l => l.label)];
    const body = top.map(s => {
      const cells = LINES.map(l => {
        const p = gp(s, l.id, k) || 0, r = p >= 50000 ? sRatio(s, l.id, k, mk) : null, m = mRatio(l.id, k, mk);
        const bg = divColor(r == null || m == null ? null : r - m, M.lowerIsBetter);
        const strong = r != null && m != null && Math.abs(r - m) > .15;
        return `<td style="background:${bg};${strong ? 'color:#fff' : ''}" title="${name(s)} · ${l.label}: ${per100(r)} vs market ${per100(m)} (premium KSh ${bn(p)})">${r == null ? '·' : per100(r)}</td>`;
      }).join('');
      return `<tr class="${s === co ? 'hl' : ''}"><td>${name(s)}</td>${cells}</tr>`;
    }).join('');
    const mrow = `<tr class="hl"><td>Market (all ${ranked('total', k).length} insurers)</td>${LINES.map(l => `<td>${per100(mRatio(l.id, k, mk))}</td>`).join('')}</tr>`;
    card(g, 'wide', `<h2>Who runs better or worse than the market, ${label(P[k])}</h2>
      <p class="note">${M.label}, per KSh 100. Blue: better than the market in that line; red: worse; grey: close to the market. A dot means the insurer wrote less than KSh 50m in the line, too little for a meaningful ratio. Insurers ranked by total premium.</p>
      <table class="heat"><tr>${hdr.map(h => `<th>${h}</th>`).join('')}</tr>${body}${mrow}</table>`);
  }

  // ---------- Market share ----------
  function drawShare() {
    const { k, y0, y1, co } = st(), g = $('shareGrid'); g.innerHTML = '';
    const yrs = fullYears().filter(y => y >= y0 && y <= y1), ks = yrs.map(q4);
    const latestPeers = ranked('total', k).filter(s => s !== co).slice(0, 5);
    const c1 = card(g, 'wide', `<h2>Market share of gross premium, ${yrs[0]}–${yrs.at(-1)}</h2>
      <p class="note">${short(name(co))} against the five largest insurers in ${label(P[k])}. Full-year gross premium; change the highlighted insurer above.</p>`);
    const svg = document.createElementNS(NS, 'svg'); c1.appendChild(svg);
    const ser = [co, ...latestPeers].map((s, i) => ({ name: short(name(s)), label: short(name(s)), color: SERIES(i), width: i === 0 ? 3 : 1.5, dash: i === 0 ? '' : '',
      values: ks.map(kk => { const v = share(s, 'total', kk); return v == null ? null : v * 100; }) }));
    lineChart(svg, yrs.map(String), ser, { w: 1100, h: 340, fmt: v => v == null || !isFinite(v) ? 'n/a' : v.toFixed(1) + '%', r: 120 });

    // share and rank table across years
    const all = ranked('total', k);
    const rows = all.slice(0, 20).concat(all.includes(co) && all.indexOf(co) >= 20 ? [co] : []).map(s => {
      const cells = ks.map(kk => { const r = ranked('total', kk), sh = share(s, 'total', kk); return sh == null || sh === 0 ? '–' : `${(sh * 100).toFixed(1)}% <span class="note">#${r.indexOf(s) + 1}</span>`; });
      const a = share(s, 'total', ks[0]), b = share(s, 'total', ks.at(-1));
      const ch = a != null && b != null ? (b - a) * 100 : null;
      return `<tr class="${s === co ? 'hl' : ''}"><td>${name(s)}</td>${cells.map(c => `<td>${c}</td>`).join('')}<td class="${ch > 0 ? 'delta-good' : ch < 0 ? 'delta-bad' : ''}">${ch == null ? '–' : (ch > 0 ? '+' : '') + ch.toFixed(1) + ' pts'}</td><td>${(share(s, 'total', k) * 100 || 0).toFixed(1)}%</td></tr>`;
    }).join('');
    card(g, 'wide', `<h2>Share and rank by year</h2><p class="note">Share of insurers' gross premium (life reinsurers excluded); # is the rank that year. Ordered by ${label(P[k])} premium.</p>
      <table><tr><th>Insurer</th>${yrs.map(y => `<th>${y}</th>`).join('')}<th>Change</th><th>${label(P[k])}</th></tr>${rows}</table>`);

    // highlighted insurer's share by business line over time
    const lines = LINES.filter(l => l.id !== 'total');
    const c3 = card(g, '', `<h2>${short(name(co))}: share of each business line</h2><p class="note">Share of the market's premium in each line, full years.</p>${legend(lines.map(l => [lineColor(l.id), l.label]))}`);
    const s3 = document.createElementNS(NS, 'svg'); c3.appendChild(s3);
    lineChart(s3, yrs.map(String), lines.map(l => ({ name: l.label, color: lineColor(l.id), values: ks.map(kk => { const v = share(co, l.id, kk); return v == null ? null : v * 100; }) })), { h: 260, fmt: v => v == null || !isFinite(v) ? 'n/a' : v.toFixed(1) + '%', r: 20 });

    // movers: biggest share gains and losses over the window
    const mv = INS.map(s => { const a = share(s, 'total', ks[0]), b = share(s, 'total', ks.at(-1)); return { s, d: a != null && b != null ? b - a : null }; }).filter(x => x.d != null).sort((a, b) => b.d - a.d);
    card(g, '', `<h2>Biggest share movers, ${yrs[0]}–${yrs.at(-1)}</h2>` +
      table(['Insurer', `${yrs[0]}`, `${yrs.at(-1)}`, 'Change'], [...mv.slice(0, 5), ...mv.slice(-5)].map(x => [name(x.s), (share(x.s, 'total', ks[0]) * 100).toFixed(1) + '%', (share(x.s, 'total', ks.at(-1)) * 100).toFixed(1) + '%',
        `<span class="${x.d > 0 ? 'delta-good' : 'delta-bad'}">${x.d > 0 ? '+' : ''}${(x.d * 100).toFixed(1)} pts</span>`])));
  }

  // ---------- Business mix ----------
  function drawMix() {
    const { k, y0, y1, co } = st(), g = $('mixGrid'); g.innerHTML = '';
    const lines = LINES.filter(l => l.id !== 'total'), keys = lines.map(l => l.id), cols = lines.map(l => lineColor(l.id)), names = lines.map(l => l.label);
    const yrs = fullYears().filter(y => y >= y0 && y <= y1);
    const periods = [...yrs.map(q4), k].filter((v, i, a) => a.indexOf(v) === i);
    const c1 = card(g, 'wide', `<h2>Share of market premium by business type</h2><p class="note">Each bar is one year's gross premium split by line (latest bar is ${label(P[k])} year to date).</p>${legend(lines.map(l => [lineColor(l.id), l.label]))}`);
    const s1 = document.createElementNS(NS, 'svg'); c1.appendChild(s1);
    stack100(s1, periods.map(kk => ({ label: `${label(P[kk])} · KSh ${bn(sum('total', 'gp', kk))}`, parts: Object.fromEntries(keys.map(id => [id, sum(id, 'gp', kk)])) })), keys, cols, { names, left: 170 });

    const top = ranked('total', k).slice(0, 15); if (!top.includes(co) && ranked('total', k).includes(co)) top.push(co);
    const c2 = card(g, 'wide', `<h2>What the largest insurers write, ${label(P[k])}</h2><p class="note">Each insurer's premium split by business line, ordered by total premium.</p>${legend(lines.map(l => [lineColor(l.id), l.label]))}`);
    const s2 = document.createElementNS(NS, 'svg'); c2.appendChild(s2);
    stack100(s2, [...top.map(s => ({ label: `${ranked('total', k).indexOf(s) + 1}. ${name(s)}`, bold: s === co, parts: Object.fromEntries(keys.map(id => [id, filed(s, k) ? gp(s, id, k) : 0])) })),
      { label: 'All insurers', bold: true, parts: Object.fromEntries(keys.map(id => [id, sum(id, 'gp', k)])) }], keys, cols, { names, left: 260 });

    const ks = yrs.map(q4), n = yrs.length - 1;
    card(g, 'wide', `<h2>Premium by business line, KSh</h2>` + table(['Business line', ...yrs.map(String), `CAGR ${yrs[0]}–${yrs.at(-1)}`],
      LINES.map(l => { const a = sum(l.id, 'gp', ks[0]), b = sum(l.id, 'gp', ks.at(-1)); return [l.label, ...ks.map(kk => bn(sum(l.id, 'gp', kk))), a > 0 && b > 0 && n > 0 ? pp(Math.pow(b / a, 1 / n) - 1) : 'n/a']; })));
  }

  // ---------- Insurer profile ----------
  function drawProfile() {
    const { k, co, mk } = st(), g = $('profileGrid'), ly = sameLastYear(k); g.innerHTML = '';
    const r = ranked('total', k), rank = r.indexOf(co) + 1, prem = filed(co, k) ? gp(co, 'total', k) : null, prev = ly >= 0 ? gp(co, 'total', ly) : null;
    const po = sRatio(co, 'total', k, 'po'), cr = sRatio(co, 'total', k, 'cr'), lr = sRatio(co, 'total', k, 'lr');
    const mpo = mRatio('total', k, 'po'), mcr = mRatio('total', k, 'cr'), mlr = mRatio('total', k, 'lr');
    const fb = val(co, 'total', 'fb', k), fc = val(co, 'total', 'fc', k), pbt = L.streams[co].pbt[k];
    const vs = (a, b) => a == null || b == null ? '' : `<span class="${a <= b ? 'delta-good' : 'delta-bad'}"> (market ${per100(b)})</span>`;
    $('profileTiles').innerHTML = [
      [`KSh ${bn(prem)}`, `Gross premium ${label(P[k])} · #${rank || '–'} of ${r.length} · ${prem ? (share(co, 'total', k) * 100).toFixed(1) : '–'}% share`],
      [prev ? pp(prem / prev - 1) : 'n/a', `Growth on ${ly >= 0 ? label(P[ly]) : 'last year'} (market ${ly >= 0 ? pp(sum('total', 'gp', k) / sum('total', 'gp', ly) - 1) : 'n/a'})`],
      [per100(lr), `Loss ratio${vs(lr, mlr)}`], [per100(po), `Paid out per KSh 100 gross${vs(po, mpo)}`], [per100(cr), `Cost to run per KSh 100 gross${vs(cr, mcr)}`],
      [`KSh ${bn(fc)}`, `Life fund · ${fb ? pp(fc / fb - 1) : 'n/a'} this year (market ${pp(sum('total', 'fc', k) / sum('total', 'fb', k) - 1)})`],
      [pbt == null ? 'n/a' : `KSh ${bn(pbt)}`, `Profit before tax${+P[k].slice(0, 4) >= 2024 ? ' (IFRS 17)' : ''}`],
    ].map(([b, s]) => `<div class="tile"><b>${b}</b><span>${s}</span></div>`).join('');

    { const { y0, y1 } = st(), cum = bmode === 'c';
      const w = card(g, 'wide', `<h2>Profit bridges: where ${name(co)}'s premium goes</h2>
        <label style="max-width:320px">Period<select id="bmode"><option value="s">Snapshot: ${label(P[k])}${P[k].endsWith('Q4') ? '' : ' (year to date)'}</option><option value="c">Cumulative: ${y0}–${y1} full years</option></select></label>
        <div class="grid" style="margin-top:12px"></div>`);
      w.querySelector('#bmode').value = bmode;
      queueMicrotask(() => g.appendChild(w)); // bridges go last, after the profile's other charts
      w.querySelector('#bmode').onchange = e => { bmode = e.target.value; drawProfile(); };
      const ks = cum ? fullYears().filter(y => y >= y0 && y <= y1).map(q4) : [k];
      bridgeCards(w.querySelector('.grid'), co, ks, cum ? `Full years ${y0}–${y1} added together` : `${label(P[k])}${P[k].endsWith('Q4') ? ', full year' : ', year to date'}`); }

    const lines = LINES.filter(l => l.id !== 'total');
    const rows = lines.map(l => {
      const p = gp(co, l.id, k) || 0, pl = ly >= 0 ? gp(co, l.id, ly) : null, rl = ranked(l.id, k), ri = rl.indexOf(co) + 1;
      const rr = p >= 50000 ? sRatio(co, l.id, k, mk) : null, mr = mRatio(l.id, k, mk);
      const w = prem ? Math.max(0, p / prem) : 0;
      return `<tr><td>${l.label}</td><td style="text-align:left"><span style="display:inline-block;height:10px;border-radius:2px;background:${lineColor(l.id)};width:${Math.round(w * 160)}px;vertical-align:-1px"></span> KSh ${bn(p)} · ${(w * 100).toFixed(0)}%</td>
        <td>${pl ? pp(p / pl - 1) : '–'}</td><td>${ri ? `#${ri} of ${rl.length}` : '–'}</td><td>${p ? (share(co, l.id, k) * 100).toFixed(1) + '%' : '–'}</td>
        <td style="background:${divColor(rr == null || mr == null ? null : rr - mr, true)}">${per100(rr)}</td><td>${per100(mr)}</td></tr>`;
    }).join('');
    card(g, 'wide', `<h2>${name(co)}: what it writes, ${label(P[k])}</h2><p class="note">${MEASURE[mk].label} by line against the market (blue better, red worse).</p>
      <table><tr><th>Line</th><th style="text-align:left">Premium and share of book</th><th>vs ${ly >= 0 ? label(P[ly]) : 'last year'}</th><th>Rank</th><th>Market share</th><th>${mk.toUpperCase()}</th><th>Market</th></tr>${rows}</table>`);

    const yrs = fullYears(), ks = yrs.map(q4);
    const c2 = card(g, '', `<h2>Market share and loss ratio over time</h2>${legend([[css('--series-1'), 'Market share %'], [css('--series-2'), 'Loss ratio %, all business']])}<p class="note">Two separate charts, so each keeps its own scale.</p>`);
    const a = document.createElementNS(NS, 'svg'), b = document.createElementNS(NS, 'svg'); c2.appendChild(a); c2.appendChild(b);
    lineChart(a, yrs.map(String), [{ name: 'Share', values: ks.map(kk => (share(co, 'total', kk) || 0) * 100 || null), color: css('--series-1') }], { h: 160, fmt: v => v == null || !isFinite(v) ? 'n/a' : v.toFixed(1) + '%', r: 20 });
    lineChart(b, yrs.map(String), [{ name: short(name(co)), values: ks.map(kk => { const v = sRatio(co, 'total', kk, 'lr'); return v == null ? null : v * 100; }), color: css('--series-2'), label: '' },
      { name: 'Market', values: ks.map(kk => mRatio('total', kk, 'lr') * 100), color: css('--text-muted'), dash: '4 3', label: 'Market' }], { h: 160, fmt: v => v == null || !isFinite(v) ? 'n/a' : v.toFixed(0), r: 50 });

    // peer table in the style of the Kwanusu life table
    const top = r.slice(0, 12); if (!top.includes(co) && rank) top.push(co);
    const shade = (v, m) => `background:${divColor(v == null || m == null ? null : v - m, true)}`;
    const shadeUp = (v, m) => `background:${divColor(v == null || m == null ? null : m - v, true)}`;
    const peer = top.map(s => {
      const p = gp(s, 'total', k), po2 = sRatio(s, 'total', k, 'po'), cr2 = sRatio(s, 'total', k, 'cr'), f1 = val(s, 'total', 'fc', k), f0 = val(s, 'total', 'fb', k), fg = f0 ? f1 / f0 - 1 : null;
      return `<tr class="${s === co ? 'hl' : ''}"><td>${r.indexOf(s) + 1}. ${name(s)}</td><td>${bn(p)}</td><td style="${shade(po2, mpo)}">${per100(po2)}</td><td style="${shade(cr2, mcr)}">${per100(cr2)}</td><td>${bn(f1)}</td><td style="${shadeUp(fg, sum('total', 'fc', k) / sum('total', 'fb', k) - 1)}">${pp(fg)}</td></tr>`;
    }).join('');
    card(g, '', `<h2>Peers, ${label(P[k])}</h2><p class="note">Blue better than the market, red worse. Paid out = claims, surrenders, bonuses, annuities. Cost = commissions + management expenses.</p>
      <table><tr><th>Insurer</th><th>Premium</th><th>Paid out /100</th><th>Cost /100</th><th>Life fund</th><th>Fund growth</th></tr>${peer}
      <tr class="hl"><td>All ${r.length} insurers</td><td>${bn(sum('total', 'gp', k))}</td><td>${per100(mpo)}</td><td>${per100(mcr)}</td><td>${bn(sum('total', 'fc', k))}</td><td>${pp(sum('total', 'fc', k) / sum('total', 'fb', k) - 1)}</td></tr></table>`);
  }

  // ---------- wiring ----------
  const DRAW = { claims: drawClaims, share: drawShare, mix: drawMix, profile: drawProfile };
  let active = 'overview';
  function show(tab) {
    active = tab;
    document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
    document.querySelectorAll('section[id^=tab-]').forEach(s => s.hidden = s.id !== 'tab-' + tab);
    if (window.onTab) window.onTab(tab);
    $('lbar').hidden = tab === 'overview' || !!EXTRA[tab];
    $('lm').parentElement.hidden = tab === 'share' || tab === 'mix';
    if (EXTRA[tab]) { EXTRA[tab](); }
    else if (tab !== 'overview') { if (ready) DRAW[tab](); }
    try { history.replaceState(null, '', '#' + tab); } catch (e) {}
  }
  document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => show(b.dataset.tab));
  fetch('data/lines.json').then(r => r.json()).then(d => {
    L = d; P = d.periods; LINES = d.lines; INS = Object.keys(d.streams);
    $('lp').innerHTML = P.map((p, i) => `<option value="${i}">${label(p)}${p.endsWith('Q4') ? ' (full year)' : ' (year to date)'}</option>`).reverse().join('');
    const fy = fullYears();
    $('ly0').innerHTML = fy.map(y => `<option>${y}</option>`).join(''); $('ly1').innerHTML = $('ly0').innerHTML;
    $('ly0').value = fy[0]; $('ly1').value = fy.at(-1);
    const k = P.length - 1;
    $('lco').innerHTML = ranked('total', k).map(s => `<option value="${s}">${name(s)}</option>`).join('');
    if (L.streams[DEFAULT_CO]) $('lco').value = DEFAULT_CO;
    ['lp', 'ly0', 'ly1', 'lco', 'lm'].forEach(id => $(id).addEventListener('change', () => DRAW[active] && DRAW[active]()));
    ready = true;
    if (window.renderOverview) window.renderOverview();
    const h = (location.hash || '').slice(1); if (DRAW[h] || EXTRA[h]) show(h);
    window.addEventListener('hashchange', () => { const t = location.hash.slice(1); if (DRAW[t] || EXTRA[t] || t === 'overview') show(t); });
  }).catch(e => { $('claimsGrid').textContent = 'Could not load data/lines.json: ' + e; });
})();
