// Two tabs from IRA's register, both read from data/register.json (written by tools/register.py):
//   Registered insurers and reinsurers: insurers and reinsurers by year;
//   Brokers and other firms: brokers, medical insurance providers, adjusters, assessors and so on, one type at a time.
// Uses the shared chart helpers from lines.js (window.KLI.h) so the look matches the other tabs.
(function () {
  const $ = id => document.getElementById(id), wait = f => (window.KLI && KLI.h ? f() : setTimeout(() => wait(f), 50));
  wait(() => {
    const H = KLI.h, { card, legend } = H, esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), n0 = v => v.toLocaleString('en-GB');
    const tilesOf = l => l.map(([v, t]) => `<div class="tile"><b>${v}</b><span>${t}</span></div>`).join('');
    const good = t => `<span class="delta-good">${t}</span>`, bad = t => `<span class="delta-bad">${t}</span>`;
    let J = null;
    const src = i => { const [l, u] = J.sources[i]; return /^https?:/.test(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(l)}</a>` : esc(l); };
    const sources = l => [...new Set(l.map(r => r.s))].map(src).join('; ');

    // bars by year: solid parts are companies listed by name, the dashed part is what the published count adds
    function bars(box, vals, cur, parts, pick) {
      const W = 1150, Hh = 220, L = 44, Rm = 10, T = 18, B = 26, s = document.createElementNS(H.NS, 'svg'); box.appendChild(s); s.setAttribute('viewBox', `0 0 ${W} ${Hh}`);
      const yt = H.ticks(0, Math.max(1, ...vals.map(v => v.sum + v.more)), 4), slot = (W - L - Rm) / vals.length, bw = slot * .5, yp = v => Hh - B - v / yt.at(-1) * (Hh - T - B);
      yt.forEach(v => { H.el('line', { x1: L, x2: W - Rm, y1: yp(v), y2: yp(v), stroke: H.css('--grid') }, s); H.el('text', { x: L - 6, y: yp(v) + 4, 'text-anchor': 'end' }, s).textContent = n0(v); });
      vals.forEach((v, i) => {
        const x = L + i * slot + (slot - bw) / 2, sel = v.y === cur, g = H.el('g', { style: 'cursor:pointer', 'data-year': v.y }, s); let a = 0;
        H.el('rect', { x: L + i * slot, y: 0, width: slot, height: Hh, fill: 'transparent' }, g);
        parts.forEach(([k, , c]) => { const n = v.n[k] || 0; if (!n) return; H.el('rect', { x, y: yp(a + n), width: bw, height: Math.max(1, yp(a) - yp(a + n) - (a ? 2 : 0)), fill: H.css(c), 'fill-opacity': sel ? 1 : .7, rx: 2 }, g); a += n; });
        if (v.more) { H.el('rect', { x, y: yp(a + v.more), width: bw, height: Math.max(1, yp(a) - yp(a + v.more) - 2), fill: 'none', stroke: H.css('--text-muted'), 'stroke-dasharray': '3 3', rx: 2 }, g); a += v.more; }
        if (a) H.el('text', { x: x + bw / 2, y: yp(a) - 5, 'text-anchor': 'middle', style: `fill:${H.css('--text-primary')}` }, g).textContent = n0(a);
        H.el('text', { x: x + bw / 2, y: Hh - 8, 'text-anchor': 'middle', style: sel ? `fill:${H.css('--text-primary')};font-weight:600` : '' }, g).textContent = v.y;
        g.onmousemove = e => H.tip(e, `<b>${v.y}</b><br>${v.tip}`); g.onmouseleave = H.untip; g.onclick = () => pick(v.y);
      });
    }

    // ================================================================ registered insurers and reinsurers
    const IT = [['life', 'Long-term', '--series-1'], ['composite', 'Composite', '--series-3'], ['reinsurer', 'Reinsurers', '--series-4'], ['general', 'General', '--series-2'], ['microinsurer', 'Microinsurers', '--series-5']];
    const NAME = { life: 'Long-term', composite: 'Composite (long-term and general)', general: 'General', reinsurer: 'Reinsurer', microinsurer: 'Microinsurer' };
    const VIEW = { core: ['life', 'composite', 'reinsurer'], life: ['life'], composite: ['composite'], reinsurer: ['reinsurer'], general: ['general', 'microinsurer'], all: ['life', 'composite', 'reinsurer', 'general', 'microinsurer'] };
    const WHAT = { core: 'Life insurers and reinsurers', life: 'Long-term insurers', composite: 'Composite insurers', reinsurer: 'Reinsurers', general: 'General insurers and microinsurers', all: 'Insurers and reinsurers' };
    const CLASS = { '31': 'life assurance', '32': 'annuities', '33a': 'personal pension', '33b': 'deposit administration', '34': 'group life', '35': 'group credit', '36': 'permanent health', '37a': 'unit-linked investments', '37b': 'non-linked investments' };
    const NONLIFE = { '01': 'aviation', '02': 'engineering', '03': 'fire domestic', '04': 'fire industrial', '05': 'liability', '06': 'marine', '07': 'motor private', '08': 'motor commercial', '09': 'personal accident', '10': 'theft', '11': "workmen's compensation", '12': 'medical', '13': 'microinsurance', '14': 'miscellaneous' };
    const classes = c => c.split(', ').map(k => `<span title="${CLASS[k] || NONLIFE[k] || ''}">${esc(k)}</span>`).join(', ');
    const st = { y: null, t: 'core', q: '' };
    function drawInsurers() {
      const g = $('regGrid'); g.innerHTML = ''; $('regTiles').innerHTML = '';
      if (!J) { g.innerHTML = '<p class="note">The register has not been built yet.</p>'; return; }
      const ts = VIEW[st.t], all = J.rows.filter(r => ts.includes(r.t)), yrs = [...new Set(all.map(r => r.y))].sort(), y = +st.y, prev = yrs.filter(v => v < y).at(-1), next = yrs.find(v => v > y);
      // among life companies a composite that splits stays one company, under its name in this explorer
      const life = !ts.includes('general'), key = r => life && r.x && r.t !== 'reinsurer' ? r.x : r.t === 'reinsurer' ? 're|' + r.e : r.t === 'microinsurer' ? 'mi|' + r.e : r.e, of = v => all.filter(r => r.y === v), keys = v => new Set(v ? of(v).map(key) : []);
      const cur = of(y), pk = keys(prev), nk = keys(next), isNew = r => prev && !pk.has(key(r)), leaves = r => next && !nk.has(key(r)), pr = t => J.cnt[y]?.[t]?.n, parts = IT.filter(p => ts.includes(p[0]));
      $('regTiles').innerHTML = tilesOf([[cur.length, `${WHAT[st.t]} registered in ${y}`], ...(parts.length > 1 ? parts.map(([t, l]) => [cur.filter(r => r.t === t).length, `${l}${t === 'life' || t === 'composite' || t === 'general' ? ' insurers' : ''}${pr(t) != null ? ` · IRA's count ${pr(t)}` : ''}`]) : []),
        [prev ? cur.filter(isNew).length : 'n/a', prev ? `New since ${prev}` : 'First year in the register'], [next ? cur.filter(leaves).length : 'n/a', next ? `Not listed in ${next}` : 'Latest year']]);

      const c1 = card(g, 'wide', `<h2>${WHAT[st.t]} by year</h2>${parts.length > 1 ? legend(parts.map(p => [H.css(p[2]), p[1]])) : ''}`);
      bars(c1, yrs.map(v => { const l = of(v), n = {}; parts.forEach(([t]) => n[t] = l.filter(r => r.t === t).length); return { y: v, n, sum: l.length, more: 0, tip: parts.map(([t, l2]) => `${l2} ${n[t]}${J.cnt[v]?.[t] ? ` (IRA's count ${J.cnt[v][t].n})` : ''}`).join('<br>') }; }), y, parts, v => { st.y = v; $('ry').value = v; drawInsurers(); });
      c1.insertAdjacentHTML('beforeend', `<p class="note">From the directory of insurers in each IRA annual report, and IRA's licence lists for 2019, 2025 and 2026. Click a bar to open that year.</p>`);

      const q = st.q.toLowerCase(), rows = cur.filter(r => !q || (r.n + ' ' + (r.x || '')).toLowerCase().includes(q)).sort((a, b) => a.n.localeCompare(b.n)), hasX = cur.some(r => r.x), hasC = cur.some(r => r.k);
      const status = r => isNew(r) ? good(`New since ${prev}`) : leaves(r) ? bad(`Not listed in ${next}`) : '';
      const c2 = card(g, 'wide tl', `<h2>${WHAT[st.t]} registered in ${y}</h2>` + H.table(['Company', 'Type', ...(hasX ? ['In the explorer as'] : []), 'Change', ...(hasC ? ['Authorised classes'] : [])], rows.map(r => [esc(r.n), NAME[r.t], ...(hasX ? [r.x ? esc(r.x) : ''] : []), status(r), ...(hasC ? [r.k ? classes(r.k) : ''] : [])])));
      const used = new Set(cur.flatMap(r => (r.k || '').split(', ')));
      c2.insertAdjacentHTML('beforeend', `<p class="note">Source: ${sources(cur)}.${hasX ? ' Life companies are matched to the explorer, so a renamed company appears under its current name; the explorer has no figures for reinsurers' + (life ? '' : ' and general insurers') + '.' : ''}${hasC ? ' Classes: ' + Object.entries({ ...CLASS, ...NONLIFE }).filter(([k]) => used.has(k)).sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => `${k} ${v}`).join(', ') + '.' : ''}</p>`);

      const ch = yrs.slice(1).map((v, i) => { const a = of(yrs[i]), b = of(v), ak = new Set(a.map(key)), bk = new Set(b.map(key)); return [`${yrs[i]} → ${v}`, b.filter(r => !ak.has(key(r))).map(r => esc(r.n)).join('; ') || '–', a.filter(r => !bk.has(key(r))).map(r => esc(r.n)).join('; ') || '–']; });
      card(g, 'wide tl wrapl', `<h2>Entries and exits between years</h2>` + H.table(['Years', 'Listed for the first time or again', 'No longer listed'], ch.reverse()) + '<p class="note">Known renames are joined. A merger, or a rename that is not known, shows as one entry and one exit.</p>');
    }

    // ================================================================ brokers and other firms
    const INS = ['insurers', 'micro', 'reinsurers', 'contact_office'], fs = { y: null, t: 'broker', q: '' }; let FT = [], FY = [];
    const firms = (v, t) => J.rows.filter(r => r.y === v && r.t === t), cnt = (v, t) => J.cnt[v]?.[t]?.n;
    const full = (v, t) => { const n = firms(v, t).length, p = cnt(v, t); return n > 0 && !(p && n < .85 * p); };   // a list short of the published count is not compared
    function drawFirms() {
      const g = $('firmGrid'); g.innerHTML = ''; $('firmTiles').innerHTML = '';
      if (!J) { g.innerHTML = '<p class="note">The register has not been built yet.</p>'; return; }
      const t = fs.t, lab = FT.find(x => x[0] === t)[1], agents = !J.rows.some(r => r.t === t), y = +fs.y, cur = firms(y, t), p = cnt(y, t), ok = full(y, t), prev = ok && FY.filter(v => v < y && full(v, t)).at(-1), next = ok && FY.find(v => v > y && full(v, t));
      const pk = new Set(prev ? firms(prev, t).map(r => r.e) : []), nk = new Set(next ? firms(next, t).map(r => r.e) : []), isNew = r => prev && !pk.has(r.e), leaves = r => next && !nk.has(r.e), set = o => { Object.assign(fs, o); $('fy').value = fs.y; $('ft').value = fs.t; drawFirms(); };
      $('firmTiles').innerHTML = tilesOf([...(agents ? [] : [[cur.length || '–', cur.length ? `${lab} listed by name, ${y}` : `No names available for ${y}`]]), [p != null ? n0(p) : 'n/a', p != null ? `IRA's count at the end of ${y}` : `No IRA count for ${y}`],
        ...(prev ? [[cur.filter(isNew).length, `New since ${prev}`]] : []), ...(next ? [[cur.filter(leaves).length, `Not listed in ${next}`]] : [])]);

      const c1 = card(g, 'wide', `<h2>${lab} by year</h2>${legend([...(agents ? [] : [[H.css('--series-1'), 'Listed by name']])])}`);
      c1.querySelector('.legend').insertAdjacentHTML('beforeend', `<span><i class="sw" style="border:1px dashed ${H.css('--text-muted')}"></i>${agents ? "IRA's count" : "Further firms in IRA's count, names not available"}</span>`);
      bars(c1, FY.map(v => { const n = firms(v, t).length, q = cnt(v, t); return { y: v, n: { a: n }, sum: n, more: Math.max(0, (q || 0) - n), tip: `${agents ? '' : `Listed by name ${n || 'none'}<br>`}IRA's count ${q != null ? n0(q) : 'not available'}` }; }), y, [['a', '', '--series-1']], v => set({ y: v }));
      c1.insertAdjacentHTML('beforeend', '<p class="note">Click a bar to open that year.</p>');

      const q = fs.q.toLowerCase(), rows = cur.filter(r => !q || r.n.toLowerCase().includes(q)).sort((a, b) => a.n.localeCompare(b.n)), first = {};
      J.rows.forEach(r => { if (r.t === t && !(first[r.e] <= r.y)) first[r.e] = r.y; });
      const comp = prev || next, c2 = card(g, 'wide tl', `<h2>${lab}, ${y}${q && cur.length ? `: ${rows.length} of ${cur.length}` : ''}</h2>` + (cur.length ? `<div class="rgscroll">${H.table(['Company', 'First year in this data', ...(comp ? ['Change'] : [])], rows.map(r => [esc(r.n), first[r.e], ...(comp ? [[isNew(r) ? good(`New since ${prev}`) : '', leaves(r) ? bad(`Not listed in ${next}`) : ''].filter(Boolean).join(', ')] : [])]))}</div>` : `<p class="note">${agents ? 'Agents are shown as numbers only; most are individuals.' : `Only the number is available for ${y}.`}</p>`));
      c2.insertAdjacentHTML('beforeend', `<p class="note">${cur.length ? `Names: ${sources(cur)}. ` : ''}${p != null ? `Count: ${src(J.cnt[y][t].s)}. ` : ''}${cur.length && !ok ? "This list was issued before all licences were renewed, so it is shorter than IRA's count and is not compared with other years." : ''}</p>`);

      const c3 = card(g, 'wide', `<h2>All types: numbers by year</h2>` + H.table(['Type', ...FY.map(v => v === y ? `<u>${v}</u>` : v)], FT.map(([k, l]) => [`<a href="#" data-t="${k}"${k === t ? ' style="font-weight:600"' : ''}>${esc(l)}</a>`, ...FY.map(v => { const n = firms(v, k).length, m = cnt(v, k); return n ? `<b style="font-weight:600">${n}</b>` : m != null ? `<span style="color:var(--text-muted)">${n0(m)}</span>` : ''; })])) + `<p class="note">Dark: companies listed by name. Grey: IRA's count, where no names are available. Click a type to open it.</p>`);
      c3.querySelectorAll('a[data-t]').forEach(a => a.onclick = e => { e.preventDefault(); set({ t: a.dataset.t }); });
    }

    fetch('data/register.json').then(r => r.ok ? r.json() : null).catch(() => null).then(d => {
      if (d) {
        J = { sources: d.sources, cnt: {}, rows: d.rows.map(([y, t, n, e, x, b, s, k]) => ({ y, t, n, e, x, s, k })) };
        d.counts.forEach(([y, t, n, s]) => (J.cnt[y] = J.cnt[y] || {})[t] = { n, s });
        FT = d.types.filter(x => !INS.includes(x[2])); const keys = new Set(FT.map(x => x[0]));
        FY = [...new Set([...d.rows, ...d.counts].filter(r => keys.has(r[1])).map(r => r[0]))].sort((a, b) => a - b);
        const iy = [...new Set(J.rows.filter(r => VIEW.core.includes(r.t)).map(r => r.y))].sort((a, b) => a - b), opt = l => l.slice().reverse().map(v => `<option>${v}</option>`).join('');
        $('ry').innerHTML = opt(iy); st.y = iy.at(-1); $('fy').innerHTML = opt(FY); fs.y = FY.at(-1); $('ft').innerHTML = FT.map(([k, l]) => `<option value="${k}">${esc(l)}${k === 'agent' ? ' (numbers only)' : ''}</option>`).join('');
        [['ry', st, 'y', drawInsurers], ['rt', st, 't', drawInsurers], ['fy', fs, 'y', drawFirms], ['ft', fs, 't', drawFirms]].forEach(([id, o, k, f]) => $(id).onchange = e => { o[k] = e.target.value; f(); });
        $('rq').oninput = e => { st.q = e.target.value; drawInsurers(); }; $('fq').oninput = e => { fs.q = e.target.value; drawFirms(); };
      }
      KLI.addTab('registry', drawInsurers); KLI.addTab('firms', drawFirms);
    });
  });
})();
