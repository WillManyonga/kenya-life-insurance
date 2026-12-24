// Non-life pages: overview, business lines, market share, insurer profile, underwriting result.
// Reads data/general.json (built by src/kli/generalsite.py). KSh thousands, year to date, unaudited.
// Ratios are sums over sums: claims incurred, net commission and management expenses over net earned premium.
(function () {
  const $ = id => document.getElementById(id);
  const wait = f => (window.KLI && KLI.h ? f() : setTimeout(() => wait(f), 50));
  wait(() => {
    const H = KLI.h, { card, legend, lineChart, stack100, table, bn, bns, pp, divColor, el, css, tip, untip, NS, waterfall } = H;
    let D, P, CL, LAB, G = {}, IDS = [], ENT = [];
    const MIN = 50000;   // KSh 50m of earned premium: below this a company's ratio is not shown
    const GROUPS = [['Medical', ['medical']], ['Motor', ['motor_private', 'motor_commercial', 'motor_psv']], ['Fire and engineering', ['fire_domestic', 'fire_industrial', 'engineering']],
      ['Liability and workmen\'s comp.', ['liability', 'workmens_compensation']], ['Marine and aviation', ['marine', 'aviation']], ['Accident, theft, other', ['personal_accident', 'theft', 'miscellaneous']]];
    const pc = (v, d = 1) => v == null || !isFinite(v) ? 'n/a' : (v * 100).toFixed(d) + '%';
    const short = s => H.short(name(s)), name = s => G[s] ? G[s].n : s;
    const label = p => p.endsWith('Q4') ? p.slice(0, 4) : `${p.slice(0, 4)} ${['', 'Q1', 'H1', '9M'][+p.slice(5)]}`;
    const svgIn = c => { const s = document.createElementNS(NS, 'svg'); c.appendChild(s); return s; };
    const S = () => ({ k: +$('nP').value, y0: +$('nY0').value, y1: +$('nY1').value, cl: $('nCl').value, co: $('nCo').value, usd: $('nCur').value === 'USD' });
    const q4 = y => P.indexOf(`${y}Q4`), yrs = () => { const { y0, y1 } = S(); return P.filter(p => p.endsWith('Q4')).map(p => +p.slice(0, 4)).filter(y => y >= y0 && y <= y1); };
    const ly = k => P.indexOf(`${+P[k].slice(0, 4) - 1}${P[k].slice(4)}`);

    // ---------- data access ----------
    // A group is one line on the page: today's company with those it absorbed, or each company on its own.
    // Jubilee Insurance wrote medical and other business until 2019: joined, its medical goes to Jubilee Health and the rest to SanlamAllianz General.
    function regroup() {
      const joined = !!$('nJoin').value, seg = $('nSeg').value; G = {};
      ENT = Object.keys(D.entities).filter(e => D.entities[e].g === seg);
      const add = (id, n, e, f) => (G[id] = G[id] || { n, parts: [] }).parts.push([e, f]);
      ENT.forEach(e => {
        const x = D.entities[e];
        if (joined && e === 'jubilee_composite') { add('jubilee_health', D.streams.jubilee_health, e, c => c === 'medical'); add('sanlam_allianz', D.streams.sanlam_allianz, e, c => c !== 'medical'); }
        else if (joined) add(x.s, D.streams[x.s], e, null); else add(e, x.n, e, null);
      });
      IDS = Object.keys(G);
    }
    const raw = (e, cl, m, k) => { const a = D.entities[e].l[cl]?.[m]; return k < 0 || !a ? null : a[k]; };
    const parts = CLS => CLS.filter(c => c !== 'total');
    function val(s, cl, m, k) {
      if (k < 0) return null; let t = 0, any = false;
      for (const [e, f] of G[s].parts) {
        let v;
        if (!f) v = raw(e, cl, m, k);
        else if (cl !== 'total') v = f(cl) ? raw(e, cl, m, k) : null;
        else {   // a share of the composite: add up its classes, if IRA printed this measure by class
          if (raw(e, 'total', 'gp', k) == null) continue;
          if (!(D.byclass[m] || [])[k] && m !== 'uw') return null;
          const vs = parts(CL).filter(f).map(c => raw(e, c, m, k)).filter(x => x != null); v = vs.length ? vs.reduce((a, b) => a + b, 0) : null;
        }
        if (v != null) { t += v; any = true; }
      }
      return any ? t : null;
    }
    const mkt = (cl, m, k) => { let t = 0, any = false; for (const e of ENT) { const v = raw(e, cl, m, k); if (v != null) { t += v; any = true; } } return any ? t : null; };
    const get = (s, cl, k) => s ? m => val(s, cl, m, k) : m => mkt(cl, m, k);
    // every part of a combined ratio must have been printed for the period
    const hasM = (m, cl, k) => cl === 'total' ? mkt('total', m, k) != null : !!(D.byclass[m] || [])[k];
    function ratio(s, cl, ks, ms, min = s ? MIN : 0) {
      let n = 0, d = 0;
      for (const k of [].concat(ks)) { if (k < 0 || ![...ms, 'ne'].every(m => hasM(m, cl, k))) return null; if (s && cl === 'total' && G[s].parts.some(([e, f]) => f && raw(e, 'total', 'gp', k) != null) && ![...ms, 'ne'].every(m => D.byclass[m][k])) return null; const g = get(s, cl, k); const e = g('ne'); if (e == null) continue; d += e; ms.forEach(m => n += g(m) || 0); }
      return d > min ? n / d : null;
    }
    const LR = ['ci'], CR = ['ci', 'co', 'me'];
    const gp = (s, cl, k) => s ? val(s, cl, 'gp', k) : mkt(cl, 'gp', k);
    const share = (s, cl, k) => { if (gaps(s, k).length) return null; const t = mkt(cl, 'gp', k), v = gp(s, cl, k); return t && v != null ? v / t : null; };
    // a return IRA did not print, from a company that reports before and after: growth and share would mislead
    const gaps = (s, k) => { const es = s ? G[s].parts.map(x => x[0]) : ENT; return D.flags.filter(f => f[2] === 'no figures' && f[0] === P[k] && es.includes(f[1])).map(f => f[1]); };
    const growth = (s, cl, k) => { if (s && ly(k) >= 0 && (gaps(s, k).length || gaps(s, ly(k)).length)) return null; const a = gp(s, cl, ly(k)), b = gp(s, cl, k); return a > 0 && b != null ? b / a - 1 : null; };
    const ranked = (cl, k) => IDS.filter(s => (gp(s, cl, k) || 0) > 0).sort((a, b) => gp(b, cl, k) - gp(a, cl, k));
    const plv = (s, m, k) => { let t = 0, any = false; for (const [e, f] of s ? G[s].parts : ENT.map(e => [e])) { const v = D.entities[e].p[m]?.[k]; if (v != null) { if (f) return null; t += v; any = true; } } return any ? t : null; };
    const money = (v, k) => { if (v == null) return null; if (!S().usd) return v / 1e6; const r = D.fx[P[k].slice(0, 4)]; return r ? v / 1000 / r : null; };
    const unit = () => S().usd ? 'US$ m' : 'KSh bn';
    const f1 = v => v == null || !isFinite(v) ? 'n/a' : v.toLocaleString('en-GB', { maximumFractionDigits: Math.abs(v) < 10 ? 2 : 1, minimumFractionDigits: 1 });
    const lineLab = cl => cl === 'total' ? 'all non-life business' : LAB[cl].toLowerCase().replace('psv', 'PSV');
    const top = (cl, k, n) => { const r = ranked(cl, k), t = r.slice(0, n), { co } = S(); if (r.includes(co) && !t.includes(co)) t.push(co); return t; };
    const tiles = xs => `<div class="tiles">${xs.map(([v, t]) => `<div class="tile"><b>${v}</b><span>${t}</span></div>`).join('')}</div>`;

    // ---------- charts ----------
    function columns(svg, xs, vals, o = {}) {   // vertical bars, one series, negatives allowed
      const W = 640, Hh = o.h || 270, L = 50, R = 8, T = 16, B = 26, ok = vals.filter(v => v != null); svg.innerHTML = ''; svg.setAttribute('viewBox', `0 0 ${W} ${Hh}`);
      if (!ok.length) { el('text', { x: W / 2, y: Hh / 2, 'text-anchor': 'middle' }, svg).textContent = 'No data'; return; }
      const yt = H.ticks(Math.min(0, ...ok), Math.max(...ok, Math.min(...ok) < 0 ? 0 : .001), 4), y = v => Hh - B - (v - yt[0]) / (yt.at(-1) - yt[0]) * (Hh - T - B), bw = (W - L - R) / xs.length;
      yt.forEach(v => { el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: css('--grid') }, svg); el('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end' }, svg).textContent = o.axis ? o.axis(v) : v; });
      xs.forEach((x, i) => {
        el('text', { x: L + i * bw + bw / 2, y: Hh - 8, 'text-anchor': 'middle' }, svg).textContent = x; const v = vals[i]; if (v == null) return;
        const b = el('rect', { x: L + i * bw + bw * .2, y: Math.min(y(0), y(v)), width: bw * .6, height: Math.max(1.5, Math.abs(y(v) - y(0))), rx: 3, fill: v < 0 ? css('--series-2') : css('--series-1') }, svg);
        b.onmousemove = e => tip(e, `<b>${x}</b><br>${o.tip ? o.tip(v, i) : v}`); b.onmouseleave = untip;
        el('text', { x: L + i * bw + bw / 2, y: v < 0 ? y(v) + 12 : y(v) - 4, 'text-anchor': 'middle' }, svg).textContent = o.fmt ? o.fmt(v) : v;
      });
    }
    function hbars(svg, rows, o = {}) {   // rows: {label, v, v2, hi, tip}; v2 is the earlier period; negatives run left
      const W = o.w || 640, L = o.left || 190, R = 62, T = 6, two = rows.some(r => r.v2 != null), rh = two ? 32 : 24, Hh = T + rows.length * rh + 22; svg.innerHTML = ''; svg.setAttribute('viewBox', `0 0 ${W} ${Hh}`);
      const all = rows.flatMap(r => [r.v, r.v2]).filter(v => v != null), lo = Math.min(0, ...all), hi = Math.max(0, ...all, lo ? 0 : .001), t = H.ticks(lo, hi, 4), pad = lo < 0 ? 52 : 0;
      const x = v => L + pad + (v - t[0]) / (t.at(-1) - t[0]) * (W - L - R - pad);
      t.forEach(v => { el('line', { x1: x(v), x2: x(v), y1: T, y2: Hh - 20, stroke: css(v === 0 ? '--text-muted' : '--grid') }, svg); el('text', { x: x(v), y: Hh - 5, 'text-anchor': 'middle' }, svg).textContent = o.axis ? o.axis(v) : v; });
      const any = rows.some(r => r.hi);
      rows.forEach((r, i) => {
        const y = T + i * rh, bh = two ? 11 : 14, on = !any || r.hi;
        el('text', { x: L - 8, y: y + rh / 2 + 4, 'text-anchor': 'end', style: r.hi ? `fill:${css('--text-primary')};font-weight:600` : '' }, svg).textContent = r.label;
        [[r.v, r.v < 0 ? '--series-2' : '--series-1', two ? 3 : 5], [r.v2, '--text-muted', 16]].forEach(([v, c, dy], j) => {
          if (v == null) return; const b = el('rect', { x: Math.min(x(0), x(v)), y: y + dy, width: Math.max(1.5, Math.abs(x(v) - x(0))), height: bh, rx: 2, fill: css(c), 'fill-opacity': on ? (j ? .6 : .95) : (j ? .3 : .45) }, svg);
          b.onmousemove = e => tip(e, r.tip || `<b>${r.label}</b><br>${o.fmt ? o.fmt(v) : v}`); b.onmouseleave = untip;
          el('text', { x: v < 0 ? x(v) - 4 : x(v) + 4, y: y + dy + bh - 2, 'text-anchor': v < 0 ? 'end' : 'start', style: r.hi && !j ? `fill:${css('--text-primary')};font-weight:600` : '' }, svg).textContent = o.fmt ? o.fmt(v) : v;
        });
      });
    }
    function ratioStack(svg, xs, rows) {   // claims + commission + expenses, stacked, with the 100% line
      const W = 640, Hh = 270, L = 44, R = 10, T = 20, B = 26, keys = ['ci', 'co', 'me'], cols = ['--series-1', '--series-4', '--series-2'].map(css), names = ['Claims', 'Commission', 'Expenses'];
      svg.innerHTML = ''; svg.setAttribute('viewBox', `0 0 ${W} ${Hh}`);
      const tot = rows.map(r => r ? keys.reduce((a, m) => a + Math.max(0, r[m]), 0) : 0), yt = H.ticks(0, Math.max(1.1, ...tot), 5), y = v => Hh - B - v / yt.at(-1) * (Hh - T - B), bw = (W - L - R) / xs.length;
      yt.forEach(v => { el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: css('--grid') }, svg); el('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end' }, svg).textContent = Math.round(v * 100) + '%'; });
      rows.forEach((r, i) => {
        el('text', { x: L + i * bw + bw / 2, y: Hh - 8, 'text-anchor': 'middle' }, svg).textContent = xs[i]; if (!r) return; let acc = 0;
        keys.forEach((m, j) => {
          const v = Math.max(0, r[m]); if (!v) return; const h = y(acc) - y(acc + v);
          const b = el('rect', { x: L + i * bw + bw * .18, y: y(acc + v) + 1, width: bw * .64, height: Math.max(0, h - 2), rx: 2, fill: cols[j] }, svg);
          b.onmousemove = e => tip(e, `<b>${xs[i]}</b><br>${names.map((n, q) => `<i class="sw" style="background:${cols[q]}"></i>${n} ${pc(r[keys[q]])}`).join('<br>')}<br>Combined ratio ${pc(r.ci + r.co + r.me)}`); b.onmouseleave = untip;
          if (h > 15) el('text', { x: L + i * bw + bw / 2, y: y(acc + v / 2) + 4, 'text-anchor': 'middle', style: `fill:${j === 1 ? '#0b0b0b' : '#fff'};font-size:10px` }, svg).textContent = Math.round(v * 100); acc += v;
        });
        el('text', { x: L + i * bw + bw / 2, y: y(acc) - 4, 'text-anchor': 'middle', style: `fill:${css('--text-primary')};font-weight:600` }, svg).textContent = Math.round((r.ci + r.co + r.me) * 100) + '%';
      });
      el('line', { x1: L, x2: W - R, y1: y(1), y2: y(1), stroke: css('--text-primary'), 'stroke-dasharray': '4 3' }, svg);
      return legend(names.map((n, i) => [cols[i], n]));
    }
    const three = (s, cl, k) => { const r = CR.map(m => ratio(s, cl, k, [m])); return r.some(v => v == null) ? null : { ci: r[0], co: r[1], me: r[2] }; };
    const shade = (v, m, low = true) => v == null || m == null ? '' : `background:${divColor(v - m, low)}`;
    const flagNote = k => { const f = D.flags.filter(x => x[0] === P[k] && ENT.includes(x[1])); return f.length ? ` IRA's ${label(P[k])} tables need care for: ${f.map(x => `${H.short(D.entities[x[1]].n)} (${x[2]})`).join(', ')}.` : ''; };
    const gapNote = (s, k) => { const n = e => H.short(D.entities[e].n), a = gaps(s, k), b = ly(k) >= 0 ? gaps(s, ly(k)) : []; return (a.length ? ` IRA printed no ${label(P[k])} figures for ${a.map(n).join(', ')}.` : '') + (b.length ? ` No ${label(P[ly(k)])} figures were printed for ${b.map(n).join(', ')}, so growth ${s ? 'is not shown' : 'for the market is overstated'}.` : ''); };
    const COM26 = k => P[k] === '2026Q2' ? ' For Q2 2026 IRA\'s commission table by class disagrees with the revenue accounts of 28 companies, so commission and underwriting results by class are approximate; company totals use the revenue accounts.' : '';

    // ---------- overview ----------
    function overview() {
      const { k, y0, y1, cl, co } = S(), g = $('tab-nl-overview'), ys = yrs(), L = label(P[k]), r = ranked(cl, k), tot = gp(null, cl, k), what = $('nSeg').value === 'insurer' ? 'insurers' : 'reinsurers';
      const uw = mkt(cl, 'uw', k), pbt = cl === 'total' ? plv(null, 'pbt', k) : null, M = v => { const x = money(v, k); return x == null ? 'n/a' : `${x < 0 ? '−' : ''}${S().usd ? 'US$ ' : 'KSh '}${f1(Math.abs(x))}${S().usd ? 'm' : 'bn'}`; };
      g.innerHTML = tiles([[M(tot), `Gross premium, ${lineLab(cl)}, ${L}`], [pp(growth(null, cl, k)), 'Growth on the same period a year before'], [r.length, `${what[0].toUpperCase() + what.slice(1)} writing it`],
        [pc(tot ? r.slice(0, 5).reduce((a, s) => a + gp(s, cl, k), 0) / tot : null), 'Share of the five largest'], [pc(ratio(null, cl, k, LR)), 'Claims ratio'], [pc(ratio(null, cl, k, CR)), 'Combined ratio'],
        [M(uw), 'Underwriting result'], ...(cl === 'total' ? [[M(pbt), 'Profit before tax']] : [])]) + '<div class="grid"></div>';
      const gr = g.querySelector('.grid');
      let c = card(gr, '', `<h2>Gross premium by year, ${unit()}</h2>`), vals = ys.map(y => money(gp(null, cl, q4(y)), q4(y)));
      columns(svgIn(c), ys, vals, { fmt: v => f1(v), axis: v => v, tip: v => `${f1(v)} ${unit()}` });
      c.insertAdjacentHTML('beforeend', `<p class="note">${lineLab(cl)[0].toUpperCase() + lineLab(cl).slice(1)}, direct premium plus inward reinsurance, all ${what}. ${S().usd ? 'US dollar rates are yearly averages, held to ' + Math.max(...Object.keys(D.fx)) + '. ' : ''}2017 is from IRA's annual workbook, as no Q4 2017 quarterly workbook was published.${gapNote(null, k)}</p>`);
      c = card(gr, '', '<h2>What each KSh 100 of earned premium was spent on</h2>'); const s2 = svgIn(c);
      const lg = ratioStack(s2, ys, ys.map(y => three(null, cl, q4(y)))); s2.insertAdjacentHTML('beforebegin', lg);
      c.insertAdjacentHTML('beforeend', `<p class="note">Above the 100% line, ${what} lose money on underwriting before investment income.${cl !== 'total' ? ' By class, the split starts in 2018.' : ''}</p>`);
      const n = top(cl, k, 12), lk = ly(k);
      c = card(gr, '', `<h2>Largest ${what}, ${unit()}</h2>${legend([[css('--series-1'), L], [css('--text-muted'), lk >= 0 ? label(P[lk]) : 'Year before']])}`);
      hbars(svgIn(c), n.map(s => ({ label: `${r.indexOf(s) + 1}. ${short(s)}`, v: money(gp(s, cl, k), k), v2: lk >= 0 ? money(gp(s, cl, lk), lk) : null, tip: `<b>${name(s)}</b><br>${L}: ${M(gp(s, cl, k))}<br>Growth ${pp(growth(s, cl, k))}<br>Share ${pc(share(s, cl, k))}` })), { fmt: f1 });
      c = card(gr, '', `<h2>Growth and underwriting margin, ${y0}–${y1}</h2>`); bubble(svgIn(c), cl, y0, y1, co);
      c.insertAdjacentHTML('beforeend', `<p class="note">Bubble size is ${y1} premium. Growth is the yearly average; margin is 100% less the combined ratio over the whole period. The 15 largest by ${y1} premium${cl === 'total' ? '' : ' in this line'}; companies without premium in both years are left out.</p>`);
      const CC = parts(CL).filter(x => mkt(x, 'gp', k)).sort((a, b) => mkt(b, 'gp', k) - mkt(a, 'gp', k));
      c = card(gr, 'wide', `<h2>Business lines, ${L}</h2>`);
      c.insertAdjacentHTML('beforeend', `<div class="scx">${table(['Line', `Gross premium (${unit()})`, 'Share', 'Growth', 'Kept after reinsurance', 'Claims ratio', 'Combined ratio', `Underwriting result (${unit()})`], [...CC, 'total'].map(x => {
        const ne = mkt(x, 'np', k), t = mkt('total', 'gp', k); return [x === 'total' ? `<b>${LAB[x]}</b>` : LAB[x], f1(money(mkt(x, 'gp', k), k)), pc(mkt(x, 'gp', k) / t), pp(growth(null, x, k)), hasM('np', x, k) ? pc(ne / mkt(x, 'gp', k), 0) : 'n/a', pc(ratio(null, x, k, LR)), pc(ratio(null, x, k, CR)), f1(money(mkt(x, 'uw', k), k))]; }))}</div>
        <p class="note">Claims are net of reinsurance, over net earned premium.${COM26(k)}${flagNote(k)}</p>`);
    }
    function bubble(svg, cl, y0, y1, co) {
      const W = 640, Hh = 400, L = 52, R = 24, T = 34, B = 40, ks = yrs().map(q4).filter(k => CR.every(m => hasM(m, cl, k)) && hasM('ne', cl, k)); svg.setAttribute('viewBox', `0 0 ${W} ${Hh}`);
      const rows = top(cl, q4(y1), 15).map(s => { const a = gp(s, cl, q4(y0)), b = gp(s, cl, q4(y1)), r = ratio(s, cl, ks, CR); return { s, b, x: a > 0 && b > 0 && y1 > y0 ? Math.pow(b / a, 1 / (y1 - y0)) - 1 : null, y: r == null ? null : Math.max(-.6, 1 - r) }; }).filter(r => r.x != null && r.y != null);
      if (!rows.length) { el('text', { x: W / 2, y: Hh / 2, 'text-anchor': 'middle' }, svg).textContent = 'Choose two different years'; return; }
      const e = (a, b) => [a - (b - a) * .1, b + (b - a) * .1], xs = rows.map(r => r.x), ys = rows.map(r => r.y), xt = H.ticks(...e(Math.min(0, ...xs), Math.max(.01, ...xs)), 5), yt = H.ticks(...e(Math.min(0, ...ys), Math.max(.01, ...ys)), 5);
      const X = v => L + (v - xt[0]) / (xt.at(-1) - xt[0]) * (W - L - R), Y = v => Hh - B - (v - yt[0]) / (yt.at(-1) - yt[0]) * (Hh - T - B), mx = Math.max(...rows.map(r => r.b));
      yt.forEach(v => { el('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: css(Math.abs(v) < 1e-9 ? '--text-muted' : '--grid') }, svg); el('text', { x: L - 6, y: Y(v) + 4, 'text-anchor': 'end' }, svg).textContent = Math.round(v * 100) + '%'; });
      xt.forEach(v => { if (Math.abs(v) < 1e-9) el('line', { x1: X(v), x2: X(v), y1: T, y2: Hh - B, stroke: css('--text-muted'), 'stroke-dasharray': '3 3' }, svg); el('text', { x: X(v), y: Hh - B + 16, 'text-anchor': 'middle' }, svg).textContent = Math.round(v * 100) + '%'; });
      el('text', { x: (L + W - R) / 2, y: Hh - 6, 'text-anchor': 'middle' }, svg).textContent = 'Premium growth a year'; el('text', { x: L, y: 14 }, svg).textContent = 'Underwriting margin';
      const placed = [], labels = [];
      rows.sort((a, b) => b.b - a.b).forEach(r => {
        const on = r.s === co, rad = 5 + 22 * Math.sqrt(r.b / mx), c = el('circle', { cx: X(r.x), cy: Y(r.y), r: rad, fill: css(on ? '--series-2' : '--series-1'), 'fill-opacity': .55, stroke: css('--surface-1'), 'stroke-width': 2 }, svg);
        c.onmousemove = ev => tip(ev, `<b>${name(r.s)}</b><br>Growth ${pp(r.x)} a year<br>Underwriting margin ${pc(r.y)}${r.y <= -.6 ? ' or worse' : ''}<br>Premium ${y1}: KSh ${bn(r.b)}`); c.onmouseleave = untip;
        labels.push(() => { const t = short(r.s), w = t.length * 6; for (const yy of [Y(r.y) - rad - 4, Y(r.y) + rad + 12, Y(r.y) + 4]) {
          const bx = [X(r.x) - w / 2, yy - 10, X(r.x) + w / 2, yy + 2]; if (bx[0] < L || bx[2] > W || placed.some(q => bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1])) continue;
          placed.push(bx); el('text', { x: X(r.x), y: yy, 'text-anchor': 'middle', style: `fill:${css('--text-primary')};pointer-events:none;${on ? 'font-weight:600' : ''}` }, svg).textContent = t; break;
        } });
      });
      labels.forEach(f => f());
    }

    // ---------- business lines ----------
    function lines() {
      const { k, co } = S(), g = $('tab-nl-lines'), ys = yrs(), L = label(P[k]); g.innerHTML = '<div class="grid"></div>'; const gr = g.firstChild;
      const CC = ['total', ...parts(CL).filter(x => mkt(x, 'gp', k)).sort((a, b) => mkt(b, 'gp', k) - mkt(a, 'gp', k))], kk = ys.map(q4);
      let c = card(gr, 'wide', `<h2>Claims ratio by business line, ${ys[0]}–${ys.at(-1)}</h2>${legend([[css('--series-1'), 'Market'], [css('--series-2'), name(co)]])}<p class="note">Claims incurred for each KSh 100 of earned premium, both net of reinsurance, full years. Lines are cut off at 0 and 200. By class IRA's figures start in 2017.</p><div class="mini"></div>`);
      const cut = v => v == null ? null : Math.max(0, Math.min(200, v * 100));
      CC.forEach(x => { const d = document.createElement('div'); c.querySelector('.mini').appendChild(d);
        d.innerHTML = `<h2 style="font-size:13px">${LAB[x]}</h2><p class="note" style="margin:0">${L}: market <b>${pc(ratio(null, x, k, LR))}</b> · ${short(co)} <b>${pc(ratio(co, x, k, LR))}</b></p>`;
        lineChart(svgIn(d), ys.map(String), [{ name: 'Market', values: kk.map(q => cut(ratio(null, x, q, LR))), color: css('--series-1'), label: 'Market' }, { name: short(co), values: kk.map(q => cut(ratio(co, x, q, LR))), color: css('--series-2'), dash: '5 3', label: short(co).split(' ')[0] }], { w: 380, h: 190, r: 88, fmt: v => v == null || !isFinite(v) ? 'n/a' : v.toFixed(0) }); });
      const t = top('total', k, 20), big = CC.slice(1);
      c = card(gr, 'wide', `<h2>Claims ratio by insurer and line, ${L}</h2>`);
      c.insertAdjacentHTML('beforeend', `<div class="scx"><table class="heat"><tr><th></th>${['total', ...big].map(x => `<th style="text-align:center">${LAB[x].replace('Motor commercial', 'Motor comm.').replace("Workmen's compensation", 'Work. comp.')}</th>`).join('')}</tr>${t.map(s => `<tr class="${s === co ? 'hl' : ''}"><td style="white-space:nowrap">${short(s)}</td>${['total', ...big].map(x => { const v = ratio(s, x, k, LR); return `<td style="${shade(v, ratio(null, x, k, LR))}">${v == null ? '·' : Math.round(v * 100)}</td>`; }).join('')}</tr>`).join('')}<tr class="hl"><td>Market</td>${['total', ...big].map(x => { const v = ratio(null, x, k, LR); return `<td>${v == null ? '·' : Math.round(v * 100)}</td>`; }).join('')}</tr></table></div>
        <p class="note">Claims incurred per 100 of earned premium. Blue is lower than the market in that line, red higher. A dot means under KSh 50m of earned premium, too little for a ratio. The 20 largest by premium.</p>`);
      c = card(gr, 'wide', `<h2>What each company writes, ${L}</h2>`); const cols = [1, 2, 3, 4, 7, 5].map(i => css(`--series-${i}`)), names = GROUPS.map(x => x[0]); c.insertAdjacentHTML('beforeend', legend(names.map((n, i) => [cols[i], n])));
      const mix = f => Object.fromEntries(GROUPS.map(([n, cs]) => [n, cs.reduce((a, x) => a + (f(x) || 0), 0)]));
      stack100(svgIn(c), [{ label: 'All companies', bold: true, parts: mix(x => mkt(x, 'gp', k)) }, ...top('total', k, 20).map(s => ({ label: short(s), bold: s === co, parts: mix(x => val(s, x, 'gp', k)) }))], names, cols, { names, left: 190 });
      c.insertAdjacentHTML('beforeend', '<p class="note">Share of gross premium.</p>');
    }

    // ---------- market share ----------
    function shares() {
      const { k, cl, co } = S(), g = $('tab-nl-share'), ys = yrs(), L = label(P[k]), r = ranked(cl, k), lk = ly(k), r0 = lk >= 0 ? ranked(cl, lk) : []; g.innerHTML = '<div class="grid"></div>'; const gr = g.firstChild;
      const big = r.slice(0, 6), six = big.includes(co) || !r.includes(co) ? big : [...big.slice(0, 5), co], colr = [1, 3, 4, 7, 5, 6].map(i => css(`--series-${i}`)); let ci = 0;
      const ser = six.map(s => ({ name: short(s), color: s === co ? css('--series-2') : colr[ci++], width: s === co ? 3 : 2, label: short(s), values: ys.map(y => { const v = share(s, cl, q4(y)); return v == null ? null : v * 100; }) }));
      let c = card(gr, 'wide', `<h2>Share of gross premium, ${lineLab(cl)}</h2>${legend(ser.map(s => [s.color, s.name]))}`);
      lineChart(svgIn(c), ys.map(String), ser, { w: 1150, h: 300, r: 150, fmt: v => v == null || !isFinite(v) ? 'n/a' : v.toFixed(1) + '%' });
      c.insertAdjacentHTML('beforeend', `<p class="note">The six largest in ${L}${six.includes(co) && !big.includes(co) ? ' (the sixth replaced by the highlighted company)' : ''}, full years. ${$('nJoin').value ? 'Merged companies are joined: SanlamAllianz General includes Sanlam General, Jubilee Allianz General, Allianz Kenya and, before 2020, Jubilee Insurance\'s non-medical business; MUA includes Saham. Choose "Shown separately" to see each on its own.' : 'Merged companies are shown separately, as IRA printed them.'}</p>`);
      c = card(gr, '', `<h2>League table, ${L}</h2>`);
      c.insertAdjacentHTML('beforeend', `<div class="rgscroll">${`<table><thead><tr>${['Company', 'Premium', 'Share', 'Change in share', 'Growth', 'Places moved'].map(x => `<th>${x}</th>`).join('')}</tr></thead>${r.map((s, i) => { const a = share(s, cl, k), b = lk >= 0 ? share(s, cl, lk) : null, m = r0.indexOf(s) < 0 ? null : r0.indexOf(s) - i; return `<tr class="${s === co ? 'hl' : ''}"><td>${i + 1}. ${name(s)}</td><td>${bn(gp(s, cl, k))}</td><td>${pc(a)}</td><td>${b == null || a == null ? (ly(k) >= 0 && gaps(s, ly(k)).length ? 'n/a' : 'new') : `${a - b >= 0 ? '+' : ''}${((a - b) * 100).toFixed(1)} pts`}</td><td>${pp(growth(s, cl, k))}</td><td>${m == null ? 'new' : m > 0 ? `up ${m}` : m < 0 ? `down ${-m}` : 'same'}</td></tr>`; }).join('')}</table>`}</div><p class="note">KSh; compared with the same period a year before.${flagNote(k)}${gapNote(null, k)}</p>`);
      const hhi = y => { const t = mkt(cl, 'gp', q4(y)); return t ? IDS.reduce((a, s) => a + Math.pow((gp(s, cl, q4(y)) || 0) / t, 2), 0) * 10000 : null; }, topn = (y, n) => { const t = mkt(cl, 'gp', q4(y)); return t ? ranked(cl, q4(y)).slice(0, n).reduce((a, s) => a + gp(s, cl, q4(y)), 0) / t * 100 : null; };
      c = card(gr, '', '<h2>How concentrated the market is</h2>');
      lineChart(svgIn(c), ys.map(String), [{ name: 'Largest 5', values: ys.map(y => topn(y, 5)), color: css('--series-1'), label: 'Largest 5' }, { name: 'Largest 10', values: ys.map(y => topn(y, 10)), color: css('--series-7'), label: 'Largest 10' }], { h: 230, r: 84, fmt: v => v == null || !isFinite(v) ? 'n/a' : v.toFixed(0) + '%' });
      c.insertAdjacentHTML('beforeend', `<p class="note">Share of gross premium. Concentration index (HHI) ${ys.at(-1)}: ${Math.round(hhi(ys.at(-1))).toLocaleString('en-GB')}; under 1,500 is usually read as competitive.</p>`);
      const CC = parts(CL).filter(x => mkt(x, 'gp', k)).sort((a, b) => mkt(b, 'gp', k) - mkt(a, 'gp', k)), tt = top('total', k, 15), base = css('--series-1');
      c = card(gr, 'wide', `<h2>Share of each business line, ${L}</h2>`);
      c.insertAdjacentHTML('beforeend', `<div class="scx"><table class="heat"><tr><th></th>${CC.map(x => `<th style="text-align:center">${LAB[x].replace('Motor commercial', 'Motor comm.').replace("Workmen's compensation", 'Work. comp.')}</th>`).join('')}</tr>${tt.map(s => `<tr class="${s === co ? 'hl' : ''}"><td style="white-space:nowrap">${short(s)}</td>${CC.map(x => { const v = share(s, x, k); return `<td style="background:color-mix(in srgb,${base} ${Math.round(Math.min(1, (v || 0) / .3) * 60)}%,transparent)">${!v || v < .0005 ? '·' : (v * 100).toFixed(1)}</td>`; }).join('')}</tr>`).join('')}</table></div><p class="note">Percent of the line's gross premium; darker is a larger share. The 15 largest companies.</p>`);
    }

    // ---------- insurer profile ----------
    function profile() {
      const { k, co } = S(), g = $('tab-nl-profile'), ys = yrs(), L = label(P[k]), kk = ys.map(q4), r = ranked('total', k), i = r.indexOf(co);
      const v = m => val(co, 'total', m, k), sh = share(co, 'total', k), lr = ratio(co, 'total', k, LR), cr = ratio(co, 'total', k, CR), mcr = ratio(null, 'total', k, CR), pbt = plv(co, 'pbt', k);
      g.innerHTML = `<h2 style="font-size:18px;margin:0 0 10px">${name(co)}, ${L}</h2>` + (v('gp') ? tiles([['KSh ' + bn(v('gp')), 'Gross premium'], [pp(growth(co, 'total', k)), 'Growth on a year before'], [i < 0 ? 'n/a' : `#${i + 1} · ${pc(sh)}`, 'Rank and market share'], [v('np') == null ? 'n/a' : pc(v('np') / v('gp'), 0), 'Kept after reinsurance'],
        [pc(lr), `Claims ratio (market ${pc(ratio(null, 'total', k, LR))})`], [pc(cr), `Combined ratio (market ${pc(mcr)})`], ['KSh ' + bns(v('uw')), 'Underwriting result'], ['KSh ' + bns(pbt), 'Profit before tax']]) : `<p class="note">IRA printed no premium for this company in ${L}. Choose another period.</p>`) + (gapNote(co, k) ? `<p class="note" style="margin:-8px 0 14px">${gapNote(co, k)}</p>` : '') + '<div class="grid"></div>';
      const gr = g.querySelector('.grid');
      let c = card(gr, '', '<h2>Gross premium by year, KSh bn</h2>'); const miss = ys.filter(y => gaps(co, q4(y)).length); columns(svgIn(c), ys.map(y => miss.includes(y) ? y + ' *' : y), kk.map(q => { const x = gp(co, 'total', q); return x == null ? null : x / 1e6; }), { fmt: f1, axis: x => x, tip: x => `KSh ${f1(x)}bn` }); if (miss.length) c.insertAdjacentHTML('beforeend', `<p class="note">* Incomplete: IRA printed no figures for ${[...new Set(miss.flatMap(y => gaps(co, q4(y))))].map(e => H.short(D.entities[e].n)).join(', ')}.</p>`);
      c = card(gr, '', `<h2>Combined ratio against the market</h2>${legend([[css('--series-1'), 'Market'], [css('--series-2'), short(co)]])}`);
      lineChart(svgIn(c), ys.map(String), [{ name: 'Market', values: kk.map(q => { const x = ratio(null, 'total', q, CR); return x == null ? null : x * 100; }), color: css('--series-1'), label: 'Market' }, { name: short(co), values: kk.map(q => { const x = ratio(co, 'total', q, CR); return x == null ? null : Math.min(250, x * 100); }), color: css('--series-2'), label: short(co).split(' ')[0] }], { h: 250, r: 84, fmt: x => x == null || !isFinite(x) ? 'n/a' : x.toFixed(0) + '%' });
      c.insertAdjacentHTML('beforeend', '<p class="note">Claims, commission and expenses over earned premium. Above 100% is an underwriting loss. Shown up to 250%.</p>');
      const CC = parts(CL).filter(x => gp(co, x, k)).sort((a, b) => gp(co, b, k) - gp(co, a, k));
      c = card(gr, 'wide', `<h2>Business lines, ${L}</h2>`);
      c.insertAdjacentHTML('beforeend', CC.length ? `<div class="scx"><table><tr>${['Line', 'Premium', 'Of its business', 'Growth', 'Share of the line', 'Rank', 'Claims ratio', 'Market', 'Combined ratio', 'Market', 'Underwriting result'].map(x => `<th>${x}</th>`).join('')}</tr>${[...CC, 'total'].map(x => { const a = ratio(co, x, k, LR), b = ratio(null, x, k, LR), d = ratio(co, x, k, CR), e = ratio(null, x, k, CR), rk = ranked(x, k).indexOf(co); return `<tr class="${x === 'total' ? 'hl' : ''}"><td>${LAB[x]}</td><td>${bn(gp(co, x, k))}</td><td>${pc(gp(co, x, k) / v('gp'))}</td><td>${pp(growth(co, x, k))}</td><td>${pc(share(co, x, k))}</td><td>${rk < 0 ? 'n/a' : rk + 1}</td><td style="${shade(a, b)}">${pc(a)}</td><td>${pc(b)}</td><td style="${shade(d, e)}">${pc(d)}</td><td>${pc(e)}</td><td>${bns(val(co, x, 'uw', k))}</td></tr>`; }).join('')}</table></div><p class="note">KSh. Blue is better than the market, red worse. Ratios need KSh 50m of earned premium.${COM26(k)}</p>` : '<p class="note">No business lines printed for this period.</p>');
      c = card(gr, '', '<h2>Underwriting result by year, KSh bn</h2>'); columns(svgIn(c), ys, kk.map(q => { const x = val(co, 'total', 'uw', q); return x == null ? null : x / 1e6; }), { fmt: x => x.toFixed(2), axis: x => +x.toFixed(2), tip: x => `KSh ${x.toFixed(2)}bn` });
      c = card(gr, '', '<h2>Profit before tax by year, KSh bn</h2>'); columns(svgIn(c), ys, kk.map(q => { const x = plv(co, 'pbt', q); return x == null ? null : x / 1e6; }), { fmt: x => x.toFixed(2), axis: x => +x.toFixed(2), tip: x => `KSh ${x.toFixed(2)}bn` });
      const comp = $('nJoin').value && G[co].parts.some(x => x[1]);
      c.insertAdjacentHTML('beforeend', `<p class="note">After investment income. IRA's profit and loss layout moved to IFRS 17 in 2024, so years on either side are not strictly comparable.${comp ? ' Years to 2019 are blank because Jubilee Insurance printed one profit for medical and other business together.' : ''}</p>`);
      const es = new Set(G[co].parts.map(x => x[0])), ev = D.events.filter((e, i, a) => (es.has(e[2]) || es.has(e[3])) && a.findIndex(q => q[4] === e[4]) === i), fl = D.flags.filter(f => es.has(f[1]));
      c = card(gr, 'wide', '<h2>Names, mergers and returns to treat with care</h2>');
      c.insertAdjacentHTML('beforeend', `<div class="tl"><p class="note">Companies in this line: ${[...es].map(e => `<b>${D.entities[e].n}</b>${D.entities[e].t ? ' – ' + D.entities[e].t : ''}`).join('; ')}</p>${ev.length ? table(['Date', 'Event', 'What happened', 'Source'], ev.map(e => [e[0], e[1], e[4], e[5]])) : ''}${fl.length ? '<p class="note" style="margin-top:12px">Returns to treat with care:</p>' + table(['Period', 'Company', 'What IRA printed', 'Detail'], fl.map(f => [label(f[0]), H.short(D.entities[f[1]].n), f[2], f[3]])) : '<p class="note">No unusual returns found.</p>'}</div>`);
    }

    // ---------- underwriting result ----------
    function uwPage() {
      const { k, cl, co } = S(), g = $('tab-nl-uw'), ys = yrs(), L = label(P[k]), kk = ys.map(q4), G2 = 'KSh '; g.innerHTML = '<div class="grid"></div>'; const gr = g.firstChild;
      const bridge = (s, who) => {
        const f = get(s, cl, k), c = card(gr, '', `<h2>From premium to underwriting result: ${who}</h2>`), gross = f('gp'), np = f('np'), ne = f('ne');
        if (gross == null || np == null || ne == null || !CR.every(m => hasM(m, cl, k))) { c.insertAdjacentHTML('beforeend', `<p class="note">IRA did not print every step for ${lineLab(cl)} in ${L}.</p>`); return; }
        const st = [{ label: 'Gross premium', v: gross, t: 'total' }, { label: 'Reinsurance', v: np - gross }, { label: 'Not yet earned', v: ne - np }, { label: 'Earned premium', t: 'sub' }, { label: 'Claims', v: -(f('ci') || 0) }, { label: 'Commission', v: -(f('co') || 0) }, { label: 'Expenses', v: -(f('me') || 0) }, { label: 'Underwriting result', t: 'sub', key: true }];
        waterfall(svgIn(c), st, ne, 'earned premium'); const r = three(s, cl, k);
        c.insertAdjacentHTML('beforeend', `<p class="note">${LAB[cl]}, ${L}. ${r ? `Per KSh 100 earned: claims ${(r.ci * 100).toFixed(1)}, commission ${(r.co * 100).toFixed(1)}, expenses ${(r.me * 100).toFixed(1)}; combined <b>${pc(r.ci + r.co + r.me)}</b>.` : ''}${COM26(k)}</p>`);
      };
      bridge(null, `all ${$('nSeg').value}s`); bridge(co, short(co));
      const CC = parts(CL).filter(x => mkt(x, 'uw', k) != null).sort((a, b) => mkt(b, 'uw', k) - mkt(a, 'uw', k));
      let c = card(gr, '', `<h2>Where the market makes and loses money, ${L}</h2>`); hbars(svgIn(c), CC.map(x => ({ label: LAB[x], v: mkt(x, 'uw', k) / 1e6, hi: x === cl, tip: `<b>${LAB[x]}</b><br>KSh ${bns(mkt(x, 'uw', k))}<br>Combined ratio ${pc(ratio(null, x, k, CR))}` })), { fmt: v => v.toFixed(2), axis: v => +v.toFixed(2) });
      c.insertAdjacentHTML('beforeend', '<p class="note">Underwriting result by business line, KSh bn.</p>');
      c = card(gr, '', `<h2>Underwriting result by year, KSh bn</h2>`); columns(svgIn(c), ys, kk.map(q => { const x = mkt(cl, 'uw', q); return x == null ? null : x / 1e6; }), { h: 300, fmt: x => x.toFixed(1), axis: x => +x.toFixed(2), tip: x => `KSh ${x.toFixed(2)}bn` });
      c.insertAdjacentHTML('beforeend', `<p class="note">${LAB[cl]}, all ${$('nSeg').value}s.</p>`);
      const all = ranked(cl, k).map(s => ({ s, r: ratio(s, cl, k, CR), u: val(s, cl, 'uw', k) })).filter(x => x.r != null), lose = all.filter(x => x.r > 1), show = all.slice(0, 20); if (!show.some(x => x.s === co)) { const x = all.find(q => q.s === co); if (x) show.push(x); }
      c = card(gr, 'wide', `<h2>${lose.length} of ${all.length} companies lost money on underwriting, ${L}</h2>`);
      hbars(svgIn(c), show.map(x => ({ label: short(x.s), v: Math.max(-1, 1 - x.r) * 100, hi: x.s === co, tip: `<b>${name(x.s)}</b><br>Combined ratio ${pc(x.r)}<br>Underwriting result KSh ${bns(x.u)}` })), { w: 1150, left: 210, fmt: v => v <= -100 ? '< −100%' : `${v > 0 ? '+' : ''}${v.toFixed(1)}%`, axis: v => v + '%' });
      c.insertAdjacentHTML('beforeend', `<p class="note">Underwriting margin: 100% less the combined ratio, ${lineLab(cl)}. The 20 largest with at least KSh 50m of earned premium${show.length > 20 ? ', and the highlighted company' : ''}.${flagNote(k)}</p>`);
      const rows = ranked('total', k).slice().map(s => ({ s, u: val(s, 'total', 'uw', k), i: val(s, 'total', 'ii', k), p: plv(s, 'pbt', k) }));
      c = card(gr, 'wide', `<h2>Underwriting, investment income and profit, all lines, ${L}</h2>`);
      c.insertAdjacentHTML('beforeend', `<div class="rgscroll"><table><thead><tr>${['Company', 'Gross premium', 'Claims ratio', 'Commission ratio', 'Expense ratio', 'Combined ratio', 'Underwriting result', 'Investment income', 'Profit before tax'].map(x => `<th>${x}</th>`).join('')}</tr></thead>${[...rows.map(x => { const t = three(x.s, 'total', k); return `<tr class="${x.s === co ? 'hl' : ''}"><td>${name(x.s)}</td><td>${bn(gp(x.s, 'total', k))}</td><td>${pc(t?.ci)}</td><td>${pc(t?.co)}</td><td>${pc(t?.me)}</td><td>${t ? pc(t.ci + t.co + t.me) : 'n/a'}</td><td>${bns(x.u)}</td><td>${bns(x.i)}</td><td>${bns(x.p)}</td></tr>`; }), (() => { const t = three(null, 'total', k); return `<tr class="hl"><td>All companies</td><td>${bn(mkt('total', 'gp', k))}</td><td>${pc(t?.ci)}</td><td>${pc(t?.co)}</td><td>${pc(t?.me)}</td><td>${t ? pc(t.ci + t.co + t.me) : 'n/a'}</td><td>${bns(mkt('total', 'uw', k))}</td><td>${bns(mkt('total', 'ii', k))}</td><td>${bns(plv(null, 'pbt', k))}</td></tr>`; })()].join('')}</table></div>
        <p class="note">KSh. Investment income is the part IRA prints in the revenue account; profit before tax is from the profit and loss account and includes the rest.</p>`);
    }

    // ---------- wiring ----------
    const DRAW = { 'nl-overview': overview, 'nl-lines': lines, 'nl-share': shares, 'nl-profile': profile, 'nl-uw': uwPage }; let cur = 'nl-overview';
    const open = t => { cur = t; $('nClL').hidden = t === 'nl-lines' || t === 'nl-profile'; $('nCurL').hidden = t !== 'nl-overview'; DRAW[t](); };
    function fillCo(keep) {
      const k = +$('nP').value, r = ranked('total', k), rest = IDS.filter(s => !r.includes(s)).sort((a, b) => name(a).localeCompare(name(b)));
      $('nCo').innerHTML = r.map(s => `<option value="${s}">${name(s)}</option>`).join('') + (rest.length ? `<optgroup label="No premium in ${label(P[k])}">${rest.map(s => `<option value="${s}">${name(s)}</option>`).join('')}</optgroup>` : '');
      $('nCo').value = IDS.includes(keep) ? keep : r[0] || IDS[0];
    }
    fetch('data/general.json').then(r => r.json()).then(d => {
      D = d; P = d.periods; CL = d.classes.map(c => c[0]); LAB = Object.fromEntries(d.classes);
      const fy = P.filter(p => p.endsWith('Q4')).map(p => +p.slice(0, 4));
      $('nP').innerHTML = P.map((p, i) => `<option value="${i}">${label(p)}${p.endsWith('Q4') ? ' (full year)' : ' (year to date)'}</option>`).reverse().join(''); $('nP').value = P.indexOf(`${fy.at(-1)}Q4`);
      $('nY0').innerHTML = $('nY1').innerHTML = fy.map(y => `<option>${y}</option>`).join(''); $('nY0').value = fy[0]; $('nY1').value = fy.at(-1);
      $('nCl').innerHTML = ['total', ...parts(CL)].map(c => `<option value="${c}">${LAB[c]}</option>`).join('');
      $('nupto').textContent = `Latest IRA data: ${P.at(-1).slice(0, 4)} Q${P.at(-1).slice(5)}.`;
      regroup(); fillCo('sanlam_allianz');
      ['nP', 'nSeg', 'nJoin'].forEach(id => $(id).addEventListener('change', () => { const c = $('nCo').value; if (id !== 'nP') regroup(); fillCo(c); open(cur); }));
      ['nY0', 'nY1', 'nCl', 'nCo', 'nCur'].forEach(id => $(id).addEventListener('change', () => open(cur)));
      Object.keys(DRAW).forEach(t => KLI.addTab(t, () => open(t)));
    }).catch(e => { $('tab-nl-overview').textContent = 'Could not load data/general.json: ' + e; Object.keys(DRAW).forEach(t => KLI.addTab(t, () => {})); });
  });
})();
