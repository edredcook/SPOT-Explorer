'use strict';
// Material flows with uncertainty (Country profile): a proportional Sankey of
// municipal solid waste, or of its plastic, from generation on the left to
// destinations on the right, best at the top and worst at the bottom.
// Band widths are released means. Labels give the mean and the 5th to 95th
// percentile range of the flow into each stage. A stage fed by several released
// flows shows the sum of their means without a range, because ranges are never
// summed. Plastic flows the release does not publish are drawn hatched grey, as
// the rest of the mass balance, without a figure.
// One layout, three looks (Poster with four backgrounds, Ribbons, Cards and
// icons) and three levels of detail (Simple, Standard, Detailed).
(function () {
  const inNode = typeof module !== 'undefined' && module.exports;
  const K = inNode ? require('./charts.js') : window.SPOTCharts;
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

  // ---------- the agreed flow terms ----------
  const STAGES = {gen: 'Generated', col: 'Collected', uncol: 'Uncollected', treat: 'Treatment or recovery', disp: 'Disposal', uncont: 'Uncontrolled disposal'};
  // Destinations, best first. routes: the flows arriving, top to bottom.
  // total: a released process equal to the sum of the routes, so its range can be shown.
  const DESTINATIONS = [
    {key: 'recycle', label: 'Collected for recycling', c: 'rec', routes: ['informal', 'formal'], total: 'P13', icon: 'recycle'},
    {key: 'compost', label: 'Composting or AD', c: 'rec', routes: ['compost'], icon: 'compost'},
    {key: 'incin', label: 'Incineration', c: 'rec', routes: ['incin'], icon: 'incin'},
    {key: 'controlled', label: 'Controlled disposal', c: 'ctrl', routes: ['disp_cont'], icon: 'controlled'},
    {key: 'retained', label: 'Retained at uncontrolled sites', c: 'ret', routes: ['uncont_ret'], icon: 'retained'},
    {key: 'burn', label: 'Open burned', c: 'burn', routes: ['uncont_burn', 'uncol_burn'], icon: 'burn'},
    {key: 'env', label: 'Released as debris', c: 'deb', routes: ['uncont_env', 'col_env', 'uncol_env', 'litter'], icon: 'env'},
  ];
  // [key, from, to, label, label as a row inside a destination with several inflows]
  const ROUTES = [
    ['litter', 'gen', 'env', 'Littered', 'Littered'],
    ['uncollected', 'gen', 'uncol', 'Uncollected'],
    ['collected', 'gen', 'col', 'Collected'],
    ['uncol_env', 'uncol', 'env', 'Uncollected and left unburned', 'Uncollected'],
    ['uncol_burn', 'uncol', 'burn', 'Uncollected and open burned', 'Uncollected'],
    ['col_env', 'col', 'env', 'Emitted during collection', 'Emitted during collection'],
    ['col_disp', 'col', 'disp', 'Disposal'],
    ['col_treat', 'col', 'treat', 'Treatment or recovery'],
    ['disp_uncont', 'disp', 'uncont', 'Uncontrolled disposal'],
    ['disp_cont', 'disp', 'controlled', 'Controlled disposal'],
    ['uncont_burn', 'uncont', 'burn', 'Open burned at uncontrolled sites', 'At uncontrolled sites'],
    ['uncont_env', 'uncont', 'env', 'Released from uncontrolled sites', 'From uncontrolled sites'],
    ['uncont_ret', 'uncont', 'retained', 'Retained at uncontrolled sites'],
    ['compost', 'treat', 'compost', 'Composting or AD'],
    ['incin', 'treat', 'incin', 'Incineration'],
    ['informal', 'treat', 'recycle', 'Collected for recycling, informal', 'Informal'],
    ['formal', 'treat', 'recycle', 'Collected for recycling, formal', 'Formal'],
  ];
  const MSW_IDS = {litter: 'P2', uncollected: 'P4', collected: 'P5', uncol_env: 'P20', uncol_burn: 'P21', col_env: 'P6', col_disp: 'P8', col_treat: 'P9',
    disp_uncont: 'P10', disp_cont: 'P11', uncont_burn: 'P17', uncont_env: 'P19', uncont_ret: 'P18', compost: 'P12i', incin: 'P12ii', informal: 'P14', formal: 'P15'};
  // Plastic: the release publishes the plastic flows that leave the system and
  // plastic collected for recycling; the other plastic flows are not released.
  const PLASTIC_IDS = {litter: 'P2a', uncol_env: 'P20a', uncol_burn: 'P21a', col_env: 'P6a', uncont_burn: 'P17a', uncont_env: 'P19a', informal: 'P14a', formal: 'P15a'};
  // Sorting rejects come later from plastic collected for recycling: listed, not drawn.
  const REJECTS = [['Recycling rejects open burned', ['P30aa', 'P30ab', 'P32aa', 'P32ab'], 'burn'], ['Recycling rejects released as debris', ['P31aa', 'P31ab', 'P33aa', 'P33ab'], 'env']];
  const ROUTE = Object.fromEntries(ROUTES.map(([key, from, to, label, row]) => [key, {key, from, to, label, row: row || label}]));
  const IN = {col: 'collected', uncol: 'uncollected', treat: 'col_treat', disp: 'col_disp', uncont: 'disp_uncont'};
  const NOT_RELEASED = 'Not released for plastic';
  const ABOUT = {
    col: 'The release does not publish collected plastic, so this band is the plastic generated less the littered and uncollected plastic. It has no figure.',
    other: 'Controlled disposal, incineration, composting or AD, and plastic retained at uncontrolled sites. The release does not publish these plastic flows, so this band is the rest of the collected plastic. It has no figure.',
  };

  // ---------- three levels of detail ----------
  const N = (id, col, label, c, ids, extra = {}) => ({id, col, label, c, ids, ...extra});
  const L = (s, t, ids, name, extra = {}) => ({s, t, ids, name, ...extra});
  const lower = t => t.replace(/^[A-Z](?=[a-z])/, ch => ch.toLowerCase());
  const names = keys => keys.map((k, i) => i ? lower(ROUTE[k].label) : ROUTE[k].label).join(', and ');
  const dest = key => DESTINATIONS.find(d => d.key === key);
  const fateOf = route => DESTINATIONS.find(d => d.routes.includes(route));
  const LEVELS = ['simple', 'standard', 'detailed'];

  function msw(level) {
    const id = k => MSW_IDS[k];
    const gen = N('gen', 0, STAGES.gen, 'gen', ['P1'], {icon: 'gen'});
    const stage = (k, col) => N(k, col, STAGES[k], k, [id(IN[k])], {icon: k});
    const fate = (d, col, extra = {}) => N(d.key, col, d.label, d.c, d.routes.map(id), {icon: d.icon, ...extra});
    if (level === 'simple') {
      const managed = DESTINATIONS.slice(0, 4);
      return {heads: ['Generated', 'Collection', 'Destination'],
        nodes: [gen, stage('col', 1), stage('uncol', 1),
          N('man', 2, 'Managed', 'rec', managed.flatMap(d => d.routes.map(id)), {icon: 'managed', parts: managed.map(d => [d.label, d.total ? [d.total] : d.routes.map(id)])}),
          ...['retained', 'burn', 'env'].map(k => fate(dest(k), 2))],
        links: [['gen', 'col', ['collected']], ['gen', 'uncol', ['uncollected']], ['gen', 'env', ['litter']],
          ['col', 'man', ['col_treat', 'disp_cont']], ['col', 'retained', ['uncont_ret']], ['col', 'burn', ['uncont_burn']], ['col', 'env', ['col_env', 'uncont_env']],
          ['uncol', 'burn', ['uncol_burn']], ['uncol', 'env', ['uncol_env']]].map(([s, t, keys]) => L(s, t, keys.map(id), names(keys)))};
    }
    if (level === 'standard') {
      return {heads: ['Generated', 'Collection', 'Transport', 'Control', 'Destination'],
        nodes: [gen, stage('col', 1), stage('uncol', 1), stage('treat', 2), stage('disp', 2), stage('uncont', 3),
          ...DESTINATIONS.map(d => fate(d, 4, {total: d.total, rows: d.routes.length > 1 ? d.routes.map(r => [ROUTE[r].row, id(r)]) : null}))],
        links: ROUTES.map(([k, s, t, name]) => L(s, t, [id(k)], name))};
    }
    // Detailed: every process of the release, each leaf its own destination.
    const inner = [['P1', 0, STAGES.gen, 'gen'], ['P3', 1, 'Not littered', 'mid'], ['P5', 2, STAGES.col, 'col'], ['P4', 2, STAGES.uncol, 'uncol'],
      ['P7', 3, 'Collected and delivered', 'col'], ['P9', 4, STAGES.treat, 'treat'], ['P8', 4, STAGES.disp, 'disp'],
      ['P13', 5, dest('recycle').label, 'treat'], ['P10', 5, STAGES.uncont, 'uncont'], ['P16', 6, 'Uncontrolled disposal, left unburned', 'uncont']];
    const leaves = DESTINATIONS.flatMap(d => d.routes).map(k => N(id(k), 7, ROUTE[k].label, fateOf(k).c, [id(k)], {icon: fateOf(k).icon}));
    const nodes = [...inner.map(([p, col, label, c]) => N(p, col, label, c, [p], {icon: {P1: 'gen', P5: 'col', P4: 'uncol', P9: 'treat', P8: 'disp', P10: 'uncont'}[p]})), ...leaves];
    const label = p => nodes.find(n => n.id === p).label;
    const tree = {P1: ['P3', 'P2'], P3: ['P5', 'P4'], P5: ['P7', 'P6'], P4: ['P21', 'P20'], P7: ['P9', 'P8'], P9: ['P13', 'P12i', 'P12ii'],
      P8: ['P11', 'P10'], P13: ['P14', 'P15'], P10: ['P16', 'P17'], P16: ['P18', 'P19']};
    return {heads: ['Generated', 'Not littered', 'Collection', 'Delivered', 'Transport', 'Control', 'Left unburned', 'Destination'], nodes,
      links: Object.entries(tree).flatMap(([s, ts]) => ts.map(t => L(s, t, [t], label(t))))};
  }

  function plastic(level) {
    const P = PLASTIC_IDS, gen = N('gen', 0, STAGES.gen, 'gen', ['P1a'], {icon: 'gen'});
    const other = col => N('other', col, 'Other destinations', 'ghost', [], {unreleased: true, about: ABOUT.other});
    if (level !== 'detailed') {
      const rows = level === 'standard';
      const fate = (k, extra = {}) => { const d = dest(k); return N(k, 2, d.label, d.c, d.routes.map(r => P[r]), {icon: d.icon, rows: rows ? d.routes.map(r => [ROUTE[r].row, P[r]]) : null, ...extra}); };
      return {heads: ['Generated', 'Collection', 'Destination'],
        nodes: [gen, N('col', 1, STAGES.col, 'col', [], {icon: 'col', unreleased: true, about: ABOUT.col}), N('uncol', 1, STAGES.uncol, 'uncol', [P.uncol_env, P.uncol_burn], {icon: 'uncol'}),
          fate('recycle'), other(2), fate('burn'), fate('env')],
        links: [L('gen', 'col', [], STAGES.col, {rest: true}), L('gen', 'uncol', [P.uncol_env, P.uncol_burn], STAGES.uncol), L('gen', 'env', [P.litter], ROUTE.litter.label),
          ...(rows ? ['informal', 'formal'].map(k => L('col', 'recycle', [P[k]], ROUTE[k].label)) : [L('col', 'recycle', [P.informal, P.formal], dest('recycle').label)]),
          L('col', 'other', [], 'Other destinations', {rest: true}), L('col', 'burn', [P.uncont_burn], ROUTE.uncont_burn.label),
          ...(rows ? ['col_env', 'uncont_env'].map(k => L('col', 'env', [P[k]], ROUTE[k].label)) : [L('col', 'env', [P.col_env, P.uncont_env], names(['col_env', 'uncont_env']))]),
          L('uncol', 'burn', [P.uncol_burn], ROUTE.uncol_burn.label), L('uncol', 'env', [P.uncol_env], ROUTE.uncol_env.label)]};
    }
    // Detailed: every released plastic destination on its own, with its rigid and flexible parts.
    const LEAVES = ['informal', 'formal', null, 'uncont_burn', 'uncol_burn', 'uncont_env', 'col_env', 'uncol_env', 'litter'];
    const leaf = k => k ? N(k, 2, ROUTE[k].label, fateOf(k).c, [P[k]], {icon: fateOf(k).icon, split: [['Rigid', P[k] + 'a'], ['Flexible', P[k] + 'b']]}) : other(2);
    const from = {informal: 'col', formal: 'col', uncont_burn: 'col', uncont_env: 'col', col_env: 'col', uncol_burn: 'uncol', uncol_env: 'uncol', litter: 'gen'};
    return {heads: ['Generated', 'Collection', 'Destination'],
      nodes: [gen, N('col', 1, STAGES.col, 'col', [], {icon: 'col', unreleased: true, about: ABOUT.col}), N('uncol', 1, STAGES.uncol, 'uncol', [P.uncol_env, P.uncol_burn], {icon: 'uncol'}), ...LEAVES.map(leaf)],
      links: [L('gen', 'col', [], STAGES.col, {rest: true}), L('gen', 'uncol', [P.uncol_env, P.uncol_burn], STAGES.uncol),
        ...LEAVES.map(k => k ? L(from[k], k, [P[k]], ROUTE[k].label) : L('col', 'other', [], 'Other destinations', {rest: true}))]};
  }
  const levelConfig = (material, level) => (material === 'plastic' ? plastic : msw)(LEVELS.includes(level) ? level : 'standard');

  // ---------- released statistics ----------
  // One id keeps its released mean and range; several are a sum of means, with no range.
  function statOf(profile, ids) {
    if (ids.length === 1) { const s = K.stat(profile, 'processes', ids[0]); return {mean: s.mean, p5: s.p5, p95: s.p95}; }
    const mean = K.sumMeans(profile, ids);
    return {mean, p5: null, p95: null, summed: true};
  }

  // ---------- layout: fixed columns, fixed order, long flows through pass-through lanes ----------
  // o: {W, H, gap, vgap, minLink, minH(n), colX(c, ncol), colW(c, ncol)}. Pure, so it can be tested without a browser.
  function layout(profile, material, level, o) {
    const cfg = levelConfig(material, level);
    const gen0 = statOf(profile, cfg.nodes[0].ids);
    if (!finite(gen0.mean) || !(gen0.mean > 0)) return null;
    const nodes = cfg.nodes.map((n, i) => {
      const total = n.total && material !== 'plastic' ? statOf(profile, [n.total]) : null;
      const st = n.unreleased ? null : total && finite(total.mean) ? total : statOf(profile, n.ids);
      return {...n, i, st, ins: [], outs: []};
    });
    const byId = new Map(nodes.map(n => [n.id, n]));
    const all = cfg.links.map((d, i) => ({...d, i, source: byId.get(d.s), target: byId.get(d.t), st: d.rest ? null : statOf(profile, d.ids)}));
    const ncol = Math.max(...nodes.map(n => n.col)) + 1;
    // Unpublished plastic: a stage is what flows into it; a remainder is the stage less its released outflows.
    for (let c = 0; c < ncol; c++) for (const n of nodes.filter(m => m.col === c)) {
      if (n.unreleased) n.st = {mean: all.filter(l => l.target === n).reduce((a, l) => a + (l.st.mean || 0), 0), p5: null, p95: null, unreleased: true};
      const outs = all.filter(l => l.source === n), rest = outs.filter(l => l.rest);
      if (!rest.length) continue;
      const known = outs.filter(l => !l.rest).reduce((a, l) => a + (finite(l.st.mean) ? l.st.mean : 0), 0);
      for (const l of rest) l.st = {mean: Math.max(0, n.st.mean - known) / rest.length, p5: null, p95: null, unreleased: true};
    }
    const gen = nodes[0].st.mean;
    for (const n of nodes) {
      n.missing = !finite(n.st.mean);
      n.share = finite(n.st.mean) ? n.st.mean / gen * 100 : null;
      if (n.rows) n.rows = n.rows.map(([label, id]) => ({label, id, st: statOf(profile, [id])}));
      if (n.parts) n.parts = n.parts.map(([label, ids]) => ({label, st: statOf(profile, ids)}));
      if (n.split) n.split = n.split.map(([label, id]) => ({label, st: statOf(profile, [id])}));
    }
    const mass = n => finite(n.st.mean) ? n.st.mean : 0;
    const cols = Array.from({length: ncol}, () => []);
    nodes.forEach(n => cols[n.col].push(n));
    const links = [];
    for (const l of all) {
      l.share = finite(l.st.mean) ? l.st.mean / gen * 100 : null;
      if (!(l.st.mean > 0)) continue;
      l.hops = [l.source]; l.colour = l.target.c;
      l.row = l.target.rows ? l.target.rows.findIndex(r => r.id === l.ids[0]) : -1;
      for (let c = l.source.col + 1; c < l.target.col; c++) { const v = {virtual: true, col: c, link: l, st: l.st}; cols[c].push(v); l.hops.push(v); }
      l.hops.push(l.target); l.source.outs.push(l); l.target.ins.push(l); links.push(l);
    }
    const every = cols.flat();
    // Scale: the tightest column, with each box at least its minimum height, fills H.
    // H grows when the minimum boxes alone would not leave room for the flows.
    const minH = n => n.virtual ? 0 : o.minH(n);
    const gapsOf = col => Math.max(0, col.filter(n => !n.virtual).length - 1) * o.gap + col.filter(n => n.virtual).length * o.vgap;
    const value = n => n.virtual ? n.st.mean : mass(n);
    const H = Math.max(o.H, ...cols.map(c => gapsOf(c) + c.reduce((a, n) => a + minH(n), 0) + 140));
    let k = Math.min(...cols.map(c => (H - gapsOf(c)) / Math.max(1, c.reduce((a, n) => a + value(n), 0))));
    for (let it = 0; it < 8; it++) {
      k = Math.min(...cols.map(c => {
        let fixed = 0, vary = 0;
        for (const n of c) { if (value(n) * k < minH(n)) fixed += minH(n); else vary += value(n); }
        return vary > 0 ? (H - gapsOf(c) - fixed) / vary : Infinity;
      }));
      k = Math.max(k, 1e-12);
    }
    links.forEach(l => { l.w = Math.max(o.minLink, l.st.mean * k); });
    for (const n of every) {
      if (n.virtual) { n.h = n.link.w; continue; }
      const sIn = n.ins.reduce((a, l) => a + l.w, 0), sOut = n.outs.reduce((a, l) => a + l.w, 0);
      n.h = Math.max(mass(n) * k, sIn, sOut, minH(n));
    }
    every.forEach(n => { n.x = o.colX(n.col, ncol); n.w = o.colW(n.col, ncol); });
    // Order within each column, fixed once. Each stage and pass-through is ranked by
    // where its mass ends up (destinations are ranked best to worst); ties go by where
    // it came from. Real stages keep their set order; pass-throughs slot in between.
    cols[ncol - 1].forEach((n, i) => { n.rank = i; });
    for (let c = ncol - 2; c >= 0; c--) {
      for (const n of cols[c]) {
        if (n.virtual) { const h = n.link.hops; n.rank = h[h.indexOf(n) + 1].rank; continue; }
        const w = n.outs.reduce((a, l) => a + l.st.mean, 0);
        n.rank = w ? n.outs.reduce((a, l) => a + l.st.mean * l.hops[1].rank, 0) / w : NaN;
      }
      // A stage with nothing flowing through takes the average place of where it would lead.
      const real = cols[c].filter(n => !n.virtual);
      real.forEach((n, i) => {
        if (finite(n.rank)) return;
        const r = cfg.links.filter(d => d.s === n.id).map(d => byId.get(d.t).rank).filter(finite);
        n.rank = r.length ? r.reduce((x, y) => x + y, 0) / r.length : i ? real[i - 1].rank + 1e-3 : -1;
      });
    }
    cols[0].order = cols[0].slice();
    for (let c = 1; c < ncol; c++) {
      const prev = new Map(cols[c - 1].order.map((n, i) => [n, i]));
      const from = n => {
        if (n.virtual) { const h = n.link.hops; return prev.get(h[h.indexOf(n) - 1]); }
        const w = n.ins.reduce((a, l) => a + l.st.mean, 0);
        return w ? n.ins.reduce((a, l) => a + l.st.mean * prev.get(l.hops[l.hops.length - 2]), 0) / w : 0;
      };
      const list = cols[c].slice().sort((a, b) => (a.rank - b.rank) || (from(a) - from(b)));
      const real = cols[c].filter(n => !n.virtual);
      let ri = 0; for (let i = 0; i < list.length; i++) if (!list[i].virtual) list[i] = real[ri++];
      cols[c].order = list;
    }
    const idx = new Map(); cols.forEach(c => c.order.forEach((n, i) => idx.set(n, i)));
    const gapBetween = (a, b) => !a.virtual && !b.virtual ? o.gap : a.virtual && b.virtual && a.link.source === b.link.source && a.link.target === b.link.target ? 0 : o.vgap;
    // Start: destinations spread over the full height; other columns centred and compact.
    for (const c of cols) {
      const list = c.order, gaps = list.slice(1).map((n, i) => gapBetween(list[i], n)), tot = list.reduce((a, n) => a + n.h, 0);
      const spare = H - tot - gaps.reduce((a, g) => a + g, 0), justify = c === cols[ncol - 1] && list.length > 1;
      let y = justify ? 0 : Math.max(0, spare / 2);
      list.forEach((n, i) => { if (i) y += gaps[i - 1] + (justify ? Math.max(0, spare) / (list.length - 1) : 0); n.y = y; y += n.h; });
    }
    const centre = n => n.y + n.h / 2;
    const neighbours = (n, dir) => {
      if (n.virtual) { const h = n.link.hops, i = h.indexOf(n); return [[h[i + dir], n.link.w]]; }
      return (dir > 0 ? n.outs : n.ins).map(l => [dir > 0 ? l.hops[1] : l.hops[l.hops.length - 2], l.w]);
    };
    const resolve = c => {
      const list = c.order;
      for (let i = 1; i < list.length; i++) list[i].y = Math.max(list[i].y, list[i - 1].y + list[i - 1].h + gapBetween(list[i - 1], list[i]));
      const last = list[list.length - 1];
      if (last.y + last.h > H) { last.y = H - last.h; for (let i = list.length - 2; i >= 0; i--) list[i].y = Math.min(list[i].y, list[i + 1].y - list[i].h - gapBetween(list[i], list[i + 1])); }
      if (list[0].y < 0) { list[0].y = 0; for (let i = 1; i < list.length; i++) list[i].y = Math.max(list[i].y, list[i - 1].y + list[i - 1].h + gapBetween(list[i - 1], list[i])); }
    };
    const pull = (n, dir, a) => { const nb = neighbours(n, dir), w = nb.reduce((s, [, x]) => s + x, 0); if (w) n.y += (nb.reduce((s, [m, x]) => s + centre(m) * x, 0) / w - centre(n)) * a; };
    cols.forEach(resolve);
    for (let it = 0; it < 40; it++) {
      const a = .8 * Math.pow(.94, it);
      for (let c = ncol - 2; c >= 1; c--) { cols[c].forEach(n => pull(n, 1, a)); resolve(cols[c]); }
      for (let c = 1; c < ncol - 1; c++) { cols[c].forEach(n => pull(n, -1, a)); resolve(cols[c]); }
    }
    // Generation sits level with what it feeds.
    { const g = cols[0][0]; pull(g, 1, 1); g.y = Math.max(0, Math.min(H - g.h, g.y)); }
    // Slots: flows leave and arrive stacked, in the order of where they go or come from.
    for (const n of every) {
      if (n.virtual) continue;
      const outs = n.outs.slice().sort((a, b) => idx.get(a.hops[1]) - idx.get(b.hops[1]));
      const ins = n.ins.slice().sort((a, b) => (a.row >= 0 && b.row >= 0) ? a.row - b.row : idx.get(a.hops[a.hops.length - 2]) - idx.get(b.hops[b.hops.length - 2]));
      let y = n.y + (n.h - outs.reduce((s, l) => s + l.w, 0)) / 2; for (const l of outs) { l.y0 = y; y += l.w; }
      y = n.y + (n.h - ins.reduce((s, l) => s + l.w, 0)) / 2; for (const l of ins) { l.y1 = y; y += l.w; }
    }
    // Ribbon outlines through every hop: curves between columns, straight through lanes.
    for (const l of links) {
      const pts = [{x: l.source.x + l.source.w, y: l.y0}];
      for (const h of l.hops.slice(1)) { if (h.virtual) pts.push({x: h.x, y: h.y, c: true}, {x: h.x + h.w, y: h.y}); else pts.push({x: h.x, y: l.y1, c: true}); }
      const seg = (q, p, dy) => Math.abs(p.y - q.y) > .01 ? `C${(q.x + p.x) / 2},${q.y + dy} ${(q.x + p.x) / 2},${p.y + dy} ${p.x},${p.y + dy}` : `L${p.x},${p.y + dy}`;
      let d = `M${pts[0].x},${pts[0].y}`;
      for (let i = 1; i < pts.length; i++) d += seg(pts[i - 1], pts[i], 0);
      d += `L${pts[pts.length - 1].x},${pts[pts.length - 1].y + l.w}`;
      for (let i = pts.length - 2; i >= 0; i--) d += seg(pts[i + 1], pts[i], l.w);
      l.d = d + 'Z';
      l.mid = {x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 + l.w / 2};
      l.x0 = pts[0].x; l.x1 = pts[pts.length - 1].x;
    }
    return {nodes, links, all, cols, ncol, H, gen, heads: cfg.heads, k, material, level};
  }

  // The data table: every flow of the level, released values only.
  function tableRows(Lay, profile) {
    const rows = Lay.all.map(l => ({id: l.rest ? null : l.ids.join(' + '), label: l.name, from: l.source.label, to: l.target.label,
      stats: l.rest ? null : l.st, combined: !!l.st.summed}));
    if (Lay.material === 'plastic') for (const [label, ids, to] of REJECTS) {
      rows.push({id: ids.join(' + '), label, from: dest('recycle').label, to: dest(to).label, stats: statOf(profile, ids), combined: true});
    }
    return rows;
  }

  // ---------- numbers ----------
  const mass = v => finite(v) ? K.mass3(v) : 'Unavailable';
  const range = s => s && !s.summed && !s.unreleased ? K.range3(s) : '';
  function pct(v) { if (!finite(v)) return ''; if (!(v > 0)) return '0%'; if (v < .1) return '< 0.1%'; return (v < 9.95 ? v.toFixed(1) : String(Math.round(v))) + '%'; }
  function wrap(t, n) {
    const out = []; let line = '';
    for (const w of t.split(' ')) { if ((line + ' ' + w).trim().length > n && line) { out.push(line); line = w; } else line = (line + ' ' + w).trim(); }
    if (line) out.push(line); return out;
  }
  function spread(items, lo, hi) {
    items.sort((a, b) => a.want - b.want);
    items.forEach(it => { it.y = it.want - it.h / 2; });
    for (let i = 1; i < items.length; i++) items[i].y = Math.max(items[i].y, items[i - 1].y + items[i - 1].h);
    const last = items[items.length - 1];
    if (last && last.y + last.h > hi) { last.y = hi - last.h; for (let i = items.length - 2; i >= 0; i--) items[i].y = Math.min(items[i].y, items[i + 1].y - items[i].h); }
    if (items[0] && items[0].y < lo) { items[0].y = lo; for (let i = 1; i < items.length; i++) items[i].y = Math.max(items[i].y, items[i - 1].y + items[i - 1].h); }
    return items;
  }
  const splitText = n => n.split ? n.split.map((p, i) => `${i ? lower(p.label) : p.label} ${mass(p.st.mean)}`).join(' · ') : '';
  function mix(hex, t) {
    const n = parseInt(hex.slice(1), 16), c = [n >> 16, n >> 8 & 255, n & 255].map(v => Math.round(255 + (v - 255) * t));
    return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
  }

  // ---------- looks and backgrounds ----------
  const COL = {gen: '#16273a', mid: '#8a99ab', col: '#698DBF', uncol: '#b49ccc', treat: '#5D9844', disp: '#56789f', uncont: '#e3bb1e', rec: '#5D9844', ctrl: '#58A9DC', ret: '#cfa60c', burn: '#F8941C', deb: '#B84C97'};
  // Darker versions of each stage colour, for big figures on light backgrounds.
  const INK = {gen: '#16273a', mid: '#4d5b6b', col: '#3d5f8f', uncol: '#6f4f93', treat: '#3b7428', disp: '#3f5f86', uncont: '#7d6200', rec: '#3b7428', ctrl: '#1d6aa1', ret: '#7d6200', burn: '#a35100', deb: '#8f2b6e', ghost: '#5d6b7b'};
  const THEMES = {
    white: {label: 'White', bg: '#ffffff', ink: '#16273a', mute: '#5d6b7b', gen: '#16273a', mid: '#8a99ab', ghost: '#b8c2cd', op: .9},
    band: {label: 'Navy band', bg: '#ffffff', ink: '#16273a', mute: '#5d6b7b', gen: '#16273a', mid: '#8a99ab', ghost: '#b8c2cd', op: .9, band: '#13233a'},
    mist: {label: 'Mist', bg: '#e2e9f1', ink: '#16273a', mute: '#4f5e70', gen: '#16273a', mid: '#8a99ab', ghost: '#a9b5c2', op: .92, pad: true},
    navy: {label: 'Navy', bg: '#13233a', ink: '#f3f6fa', mute: '#9fb0c4', gen: '#dbe3ec', mid: '#aab8c8', ghost: '#62738a', op: .92, pad: true, dark: true},
  };
  const LOOKS = {
    poster: {label: 'Poster', note: 'Band widths are the mean mass. Big figures are shares of all waste generated, with the mean tonnes a year and the 5th to 95th percentile range beneath.'},
    ribbons: {label: 'Ribbons', note: 'Ribbon widths are the mean mass. Each label gives the mean tonnes a year, then the 5th to 95th percentile range in grey.'},
    cards: {label: 'Cards and icons', note: 'Card and ribbon sizes follow the mean mass, and small stages keep a readable card. Figures on the ribbons are shares of all waste generated.'},
  };
  const ICON_DIR = '/static/assets/mfa/';
  const icons = new Map(); // name -> data URI, so saved pictures carry the icons
  function loadIcons(list) {
    if (inNode || typeof fetch === 'undefined') return Promise.resolve();
    return Promise.all(list.filter(k => !icons.has(k)).map(k => fetch(ICON_DIR + k + '.webp').then(r => r.ok ? r.blob() : null).then(b => b && new Promise(res => {
      const f = new FileReader(); f.onload = () => { icons.set(k, f.result); res(); }; f.onerror = () => res(); f.readAsDataURL(b);
    })).catch(() => null)));
  }
  const iconHref = k => icons.get(k) || ICON_DIR + k + '.webp';

  // Geometry for each look: margins, bar widths, gaps and the minimum box heights.
  function options(look, level, W, ncol, T) {
    const detailed = level === 'detailed', pad = T.pad ? 18 : 0, colour = n => n.c === 'gen' || n.c === 'mid' || n.c === 'ghost' ? T[n.c] : COL[n.c];
    const H = {simple: 380, standard: 500, detailed: 600}[level];
    if (look === 'cards') {
      const left = 6, right = 6, dw = detailed ? 150 : 300, mw = detailed ? 104 : ncol > 3 ? 164 : 176, gw = detailed ? 112 : 150;
      const widths = c => c === 0 ? gw : c === ncol - 1 ? dw : mw;
      const total = Array.from({length: ncol}, (_, c) => widths(c)).reduce((a, b) => a + b, 0), gapX = (W - left - right - total) / (ncol - 1);
      const iconsOn = !detailed;
      return {H: H + (detailed ? 150 : 80), gap: detailed ? 8 : 12, vgap: 3, minLink: 1, colour, icons: iconsOn, pad: 0, detailed,
        minH: n => cardMin(n, detailed, iconsOn, n.col === ncol - 1), colW: c => widths(c),
        colX: c => left + Array.from({length: c}, (_, i) => widths(i)).reduce((a, b) => a + b, 0) + c * gapX};
    }
    const ribbons = look === 'ribbons', left = (ribbons ? 132 : 150) + pad, right = (detailed ? (ribbons ? 244 : 290) : 300) + pad;
    const nw = ribbons ? (detailed ? 10 : 12) : (detailed ? 16 : 22);
    return {H, gap: detailed ? 14 : ribbons ? 18 : 20, vgap: ribbons ? 3 : 2, minLink: ribbons ? 1 : 1.2, colour, pad, detailed,
      minH: n => n.st && n.st.mean === 0 ? 2 : 0, colW: () => nw, colX: (c, n) => left + c * (W - left - right - nw) / (n - 1)};
  }

  // ---------- drawing ----------
  let uid = 0;
  function render(fig, profile, opts = {}) {
    const look = LOOKS[opts.look] ? opts.look : 'poster', level = LEVELS.includes(opts.level) ? opts.level : 'standard';
    const material = opts.material === 'plastic' ? 'plastic' : 'msw', T = look === 'poster' ? THEMES[opts.bg] || THEMES.white : THEMES.white;
    const W = Math.max(980, Math.floor(opts.width || fig.clientWidth || 1100));
    const ncol = levelConfig(material, level).heads.length;
    const o = options(look, level, W, ncol, T);
    const Lay = layout(profile, material, level, o);
    if (!Lay) return null;
    Lay.nodes.forEach(n => { n.colour = o.colour(n); });
    Lay.links.forEach(l => { l.colour = l.target.colour; l.ghost = !!l.st.unreleased; });
    const id = 'mfa' + (++uid), detailed = level === 'detailed', top = (T.band ? 50 : 34) + (T.pad ? 14 : 0);
    const labels = look === 'ribbons' ? labelsRibbons(Lay, T, detailed) : look === 'poster' ? labelsPoster(Lay, T, detailed) : null;
    const Hs = top + Math.max(Lay.H, labels ? labels.maxY : 0) + 14 + (T.pad ? 14 : 0);
    const what = material === 'plastic' ? 'plastic in municipal solid waste' : 'municipal solid waste';
    let s = `<svg class="mfa-chart" viewBox="0 0 ${W} ${Hs}" width="${W}" height="${Hs}" role="img" aria-label="${esc(`Material flows of ${what} in ${opts.name || 'this place'}, from generation to destinations ordered best to worst. Band widths are mean tonnes a year. The table below lists every flow.`)}"><defs>`;
    if (look === 'ribbons') for (const l of Lay.links) s += `<linearGradient id="${id}-g${l.i}" gradientUnits="userSpaceOnUse" x1="${l.x0}" x2="${l.x1}" y1="0" y2="0"><stop offset="0" stop-color="${['gen', 'mid'].includes(l.source.c) || l.source.c === 'ghost' ? l.colour : l.source.colour}"/><stop offset=".55" stop-color="${l.colour}"/></linearGradient>`;
    s += `<pattern id="${id}-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="${T.ghost}" fill-opacity=".35"/><rect width="3" height="7" fill="${T.ghost}"/></pattern>`;
    s += `<clipPath id="${id}-reveal"><rect class="mfa-reveal" x="0" y="-20" width="${opts.animate ? 0 : W}" height="${Hs + 40}"/></clipPath></defs>`;
    // Background, and the navy band behind the stage heads.
    s += `<rect width="${W}" height="${Hs}" rx="${T.pad ? 12 : 0}" fill="${T.bg}"/>`;
    if (T.band) s += `<path d="M0,10a10,10 0 0 1 10,-10H${W - 10}a10,10 0 0 1 10,10V40H0Z" fill="${T.band}"/>`;
    const headY = T.band ? 25 : (T.pad ? 14 : 0) + 14, headCol = T.band ? '#dfe7f0' : T.mute;
    Lay.heads.forEach((h, c) => {
      const n = Lay.cols[c].find(m => !m.virtual), last = c === Lay.ncol - 1, end = (c === 0 && look !== 'cards') || (last && look === 'cards' && detailed);
      s += `<text x="${end ? n.x + n.w : n.x}" y="${headY}" font-size="12.5" font-weight="600" letter-spacing=".02em" fill="${headCol}" text-anchor="${end ? 'end' : 'start'}">${esc(h)}</text>`;
    });
    s += `<g transform="translate(0,${top})">`;
    s += `<g class="mfa-ribbons" clip-path="url(#${id}-reveal)"${look === 'ribbons' ? ' style="mix-blend-mode:multiply"' : ''}>`;
    for (const l of Lay.links.slice().sort((a, b) => b.w - a.w)) {
      const fill = l.ghost ? `url(#${id}-hatch)` : look === 'ribbons' ? `url(#${id}-g${l.i})` : l.colour;
      const op = l.ghost ? .9 : look === 'ribbons' ? .5 : look === 'cards' ? .55 : T.op;
      s += `<path class="mfa-rib" data-l="${l.i}" d="${l.d}" fill="${fill}" opacity="${op}"${look === 'poster' ? ` stroke="${T.bg}" stroke-width=".9"` : ''}/>`;
    }
    s += '</g>';
    if (look === 'cards') s += ribbonTags(Lay) + cards(Lay, o, detailed, T);
    else for (const n of Lay.nodes) {
      const zero = n.st.mean === 0;
      s += `<rect class="mfa-node" data-n="${esc(n.id)}" x="${n.x}" y="${n.y}" width="${n.w}" height="${Math.max(n.h, 2)}" rx="${look === 'poster' ? 3 : 2}" fill="${n.st.unreleased ? `url(#${id}-hatch)` : n.colour}" opacity="${zero ? .35 : 1}"/>`;
    }
    if (labels) s += labels.svg;
    s += '</g></svg>';
    fig.innerHTML = s;
    fig.dataset.look = look; fig.dataset.bg = look === 'poster' ? (opts.bg in THEMES ? opts.bg : 'white') : 'white';
    // where each column of bands ends (chart units) and the chart's width, for a saved clip that grows the bands column by column (save.js)
    fig.spotStages = {W, ends: Lay.cols.map(col => { const n = col.find(m => !m.virtual); return n ? n.x + n.w : 0; })};
    if (opts.animate) reveal(fig, W);
    if (!inNode) wire(fig, Lay);
    if (look === 'cards') loadIcons([...new Set(Lay.nodes.map(n => n.icon).filter(Boolean))]).then(() => fig.querySelectorAll('image[data-icon]').forEach(im => im.setAttribute('href', iconHref(im.dataset.icon))));
    return {rows: tableRows(Lay, profile), layout: Lay};
  }

  function reveal(fig, W) {
    const r = fig.querySelector('.mfa-reveal'); if (!r) return;
    const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || typeof requestAnimationFrame === 'undefined') { r.setAttribute('width', W); return; }
    const t0 = performance.now(), dur = 750;
    const step = t => { const p = Math.max(0, Math.min(1, (t - t0) / dur)), e = 1 - Math.pow(1 - p, 3); r.setAttribute('width', W * e); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  // ---------- Ribbons: labels beside slim bars ----------
  function labelsRibbons(Lay, T, detailed) {
    let svg = '', maxY = Lay.H;
    const ink = T.ink, mute = T.mute, halo = `paint-order="stroke" stroke="${T.bg}" stroke-width="4" stroke-linejoin="round"`, fs = detailed ? 11.5 : 12.5, last = Lay.ncol - 1;
    for (let c = 0; c < last; c++) {
      const items = spread(Lay.cols[c].filter(n => !n.virtual).map(n => ({n, want: n.y + n.h / 2, h: detailed ? 40 : 38})), -10, Lay.H + 40);
      for (const it of items) {
        const n = it.n, left = c === 0, x = left ? n.x - 10 : n.x + n.w + 7, a = left ? 'end' : 'start', zero = n.st.mean === 0;
        const name = detailed ? wrap(n.label, 18) : [n.label];
        let y = it.y + 13 - (name.length - 1) * 6;
        svg += `<g class="mfa-lab" data-n="${esc(n.id)}">`;
        name.forEach((t, i) => { svg += `<text x="${x}" y="${y + i * 13}" text-anchor="${a}" font-size="${fs}" font-weight="600" fill="${zero ? mute : ink}" ${halo}>${esc(t)}</text>`; });
        y += (name.length - 1) * 13 + 16;
        if (n.st.unreleased) { svg += `<text x="${x}" y="${y}" text-anchor="${a}" font-size="${fs - 1}" font-style="italic" fill="${mute}" ${halo}>${NOT_RELEASED}</text></g>`; continue; }
        const r = range(n.st), stack = detailed || left;
        svg += `<text x="${x}" y="${y}" text-anchor="${a}" ${halo}><tspan font-size="${fs + .5}" font-weight="700" fill="${zero ? mute : ink}">${esc(mass(n.st.mean))}</tspan>${r && !stack ? `<tspan dx="6" font-size="${fs - 1}" fill="${mute}">${esc(r)}</tspan>` : ''}</text>`;
        if (r && stack) svg += `<text x="${x}" y="${y + 13}" text-anchor="${a}" font-size="${fs - 1.5}" fill="${mute}" ${halo}>${esc(r)}</text>`;
        svg += '</g>';
      }
    }
    // Destinations: a label column, pulled apart where needed, with a short leader.
    const dest = Lay.cols[last].filter(n => !n.virtual), rowH = 17, x = dest[0].x + dest[0].w + 16;
    const items = spread(dest.map(n => ({n, want: n.y + n.h / 2, h: n.st.mean === 0 ? 22 : n.rows ? 22 + rowH * n.rows.length + 6 : (detailed ? 37 : 40) + (n.split ? 13 : 0)})), -6, Lay.H + 120);
    for (const it of items) {
      const n = it.n, zero = n.st.mean === 0, cy = n.y + n.h / 2, ly = it.y + (zero ? 11 : n.rows ? 12 : 13);
      svg += `<g class="mfa-lab" data-n="${esc(n.id)}">`;
      svg += `<path d="M${n.x + n.w + 2},${cy}C${x - 8},${cy} ${n.x + n.w + 6},${ly - 4} ${x - 4},${ly - 4}" fill="none" stroke="${n.colour}" stroke-width="1.2" opacity="${zero ? .35 : .8}"/>`;
      svg += `<text x="${x}" y="${ly}" font-size="${detailed ? 12 : 13}" font-weight="600" fill="${zero ? mute : ink}">${esc(n.label)}${zero ? `<tspan dx="8" font-weight="500" fill="${mute}">0 t</tspan>` : ''}</text>`;
      if (n.st.unreleased) svg += `<text x="${x}" y="${ly + 17}" font-size="11.5" font-style="italic" fill="${mute}">${NOT_RELEASED}</text>`;
      else if (n.rows && !zero) {
        n.rows.forEach((r, i) => {
          const y = ly + 18 + i * rowH, z = r.st.mean === 0;
          svg += `<text x="${x}" y="${y}" font-size="12" fill="${mute}">${esc(r.label)}</text><text x="${x + 202}" y="${y}" text-anchor="end" font-size="12.5" font-weight="700" fill="${z ? mute : ink}">${esc(mass(r.st.mean))}</text>`;
          if (range(r.st)) svg += `<text x="${x + 208}" y="${y}" font-size="11.5" fill="${mute}">${esc(range(r.st))}</text>`;
        });
      } else if (!zero) {
        const r = range(n.st);
        svg += `<text x="${x}" y="${ly + 17}"><tspan font-size="13" font-weight="700" fill="${ink}">${esc(mass(n.st.mean))}</tspan>${r ? `<tspan dx="6" font-size="11.5" fill="${mute}">${esc(r)}</tspan>` : ''}</text>`;
        if (n.split) svg += `<text x="${x}" y="${ly + 31}" font-size="10.5" fill="${mute}">${esc(splitText(n))}</text>`;
      }
      svg += '</g>';
      maxY = Math.max(maxY, it.y + it.h);
    }
    return {svg, maxY};
  }

  // ---------- Poster: big shares beside thick bars ----------
  function labelsPoster(Lay, T, detailed) {
    let svg = '', maxY = Lay.H;
    const ink = T.ink, mute = T.mute, halo = `paint-order="stroke" stroke="${T.bg}" stroke-width="5" stroke-linejoin="round"`, bigInk = n => T.dark ? n.colour : INK[n.c] || ink;
    const last = Lay.ncol - 1, big = detailed ? 17 : 22;
    for (let c = 0; c < last; c++) {
      const items = spread(Lay.cols[c].filter(n => !n.virtual).map(n => ({n, want: n.y + n.h / 2, h: detailed ? 50 : 56})), -10, Lay.H + 40);
      for (const it of items) {
        const n = it.n, left = c === 0, x = left ? n.x - 12 : n.x + n.w + 8, a = left ? 'end' : 'start', zero = n.st.mean === 0;
        const name = detailed ? wrap(n.label, 18) : [n.label];
        let y = it.y + big - 2;
        svg += `<g class="mfa-lab" data-n="${esc(n.id)}">`;
        if (n.st.unreleased) {
          name.forEach((t, i) => { svg += `<text x="${x}" y="${y - big + 16 + i * 13}" text-anchor="${a}" font-size="${detailed ? 11 : 12.5}" font-weight="600" fill="${ink}" ${halo}>${esc(t)}</text>`; });
          svg += `<text x="${x}" y="${y - big + 16 + name.length * 13 + 2}" text-anchor="${a}" font-size="${detailed ? 10.5 : 11.5}" font-style="italic" fill="${mute}" ${halo}>${NOT_RELEASED}</text></g>`;
          continue;
        }
        svg += `<text x="${x}" y="${y}" text-anchor="${a}" font-size="${big}" font-weight="700" fill="${zero ? mute : ink}" ${halo}>${c === 0 ? '100%' : esc(pct(n.share))}</text>`;
        name.forEach((t, i) => { svg += `<text x="${x}" y="${y + 16 + i * 13}" text-anchor="${a}" font-size="${detailed ? 11 : 12.5}" font-weight="500" fill="${ink}" ${halo}>${esc(t)}</text>`; });
        y += 16 + (name.length - 1) * 13 + 15;
        const r = range(n.st);
        svg += `<text x="${x}" y="${y}" text-anchor="${a}" font-size="${detailed ? 10.5 : 11.5}" fill="${mute}" ${halo}>${esc(mass(n.st.mean))}${r && !detailed && !left ? ' · ' + esc(r) : ''}</text>`;
        if (r && left && !detailed) svg += `<text x="${x}" y="${y + 14}" text-anchor="${a}" font-size="11.5" fill="${mute}" ${halo}>${esc(r)}</text>`;
        svg += '</g>';
      }
    }
    const dest = Lay.cols[last].filter(n => !n.virtual), x = dest[0].x + dest[0].w + 14, rowH = 16, tx = x + (detailed ? 58 : 72);
    const items = spread(dest.map(n => ({n, want: n.y + n.h / 2, h: n.st.mean === 0 ? 26 : n.rows ? 46 + rowH * n.rows.length : (detailed ? 38 : 48) + (n.split ? 13 : 0)})), -8, Lay.H + 120);
    for (const it of items) {
      const n = it.n, zero = n.st.mean === 0, cy = n.y + n.h / 2, ly = it.y + (zero ? 17 : big);
      svg += `<g class="mfa-lab" data-n="${esc(n.id)}">`;
      svg += `<path d="M${n.x + n.w + 1},${cy}C${x - 6},${cy} ${n.x + n.w + 4},${ly - 7} ${x - 3},${ly - 7}" fill="none" stroke="${n.colour}" stroke-width="1.4" opacity="${zero ? .35 : .9}"/>`;
      if (zero) { svg += `<text x="${x}" y="${ly}" font-size="12.5" fill="${mute}"><tspan font-weight="700">0%</tspan><tspan dx="8">${esc(n.label)}</tspan></text></g>`; maxY = Math.max(maxY, it.y + it.h); continue; }
      if (n.st.unreleased) {
        svg += `<text x="${x}" y="${ly - 7}" font-size="${detailed ? 12 : 13}" font-weight="600" fill="${ink}">${esc(n.label)}</text><text x="${x}" y="${ly + 9}" font-size="11.5" font-style="italic" fill="${mute}">${NOT_RELEASED}</text></g>`;
        maxY = Math.max(maxY, it.y + it.h); continue;
      }
      const r = range(n.st);
      svg += `<text x="${x}" y="${ly}" font-size="${big}" font-weight="700" fill="${bigInk(n)}">${esc(pct(n.share))}</text>`;
      svg += `<text x="${tx}" y="${ly - (detailed ? 4 : 7)}" font-size="${detailed ? 12 : 13}" font-weight="600" fill="${ink}">${esc(n.label)}</text>`;
      svg += `<text x="${tx}" y="${ly + 9}" font-size="11.5" fill="${mute}">${esc(mass(n.st.mean))}${r ? ' · ' + esc(r) : ''}</text>`;
      if (n.split) svg += `<text x="${tx}" y="${ly + 22}" font-size="10.5" fill="${mute}">${esc(splitText(n))}</text>`;
      if (n.rows) n.rows.forEach((rw, i) => {
        const y = ly + 26 + i * rowH;
        svg += `<text x="${tx}" y="${y}" font-size="11.5" fill="${mute}">${esc(rw.label)}</text><text x="${x + 262}" y="${y}" text-anchor="end" font-size="11.5" font-weight="600" fill="${rw.st.mean === 0 ? mute : ink}">${esc(mass(rw.st.mean))}</text>`;
      });
      svg += '</g>';
      maxY = Math.max(maxY, it.y + it.h);
    }
    return {svg, maxY};
  }

  // ---------- Cards and icons ----------
  // Card content: icon row (name, mean, range), then one row per inflow on destinations.
  const WIDE = new Set(['uncont']);
  const cardLines = (n, detailed, icon, isDest) => detailed ? wrap(n.label, 15) : wrap(n.label, isDest ? 24 : icon ? 12 : 18);
  function cardContent(n, detailed, iconsOn, isDest) {
    const zero = n.st && n.st.mean === 0, icon = iconsOn && n.icon && !zero, lines = cardLines(n, detailed, icon, isDest).length;
    if (zero) return 13 + (lines - 1) * 12.5 + (detailed ? 13 : 16);
    const head = Math.max(icon ? 46 : 0, (lines - 1) * 12.5 + (detailed ? 13 + 14 + 12 : 15 + 18 + 15));
    return head + (isDest && n.rows && !detailed ? 8 + n.rows.length * 17 : 0);
  }
  const cardMin = (n, detailed, iconsOn, isDest) => cardContent(n, detailed, iconsOn, isDest) + (detailed ? 12 : 16);
  function cards(Lay, o, detailed, T) {
    let s = '';
    const ink = T.ink, mute = T.mute;
    for (const n of Lay.nodes) {
      const zero = n.st.mean === 0, isDest = n.col === Lay.ncol - 1, icon = o.icons && n.icon && !zero, ghost = n.st.unreleased;
      const base = ghost ? '#8a99ab' : n.colour, tint = mix(base, .1), edge = mix(base, zero ? .3 : .75);
      s += `<g class="mfa-lab" data-n="${esc(n.id)}" opacity="${zero ? .7 : 1}">`;
      s += `<rect class="mfa-node" data-n="${esc(n.id)}" x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="10" fill="#fff" stroke="${edge}" stroke-width="1.5"${ghost ? ' stroke-dasharray="5 4"' : ''}/>`;
      const top = n.y + (n.h - cardContent(n, detailed, o.icons, isDest)) / 2;
      let tx = n.x + 11;
      if (icon) {
        const iw = 46, wide = WIDE.has(n.icon);
        s += `<rect x="${n.x + 8}" y="${top}" width="${iw}" height="${iw}" rx="8" fill="${tint}"/><image data-icon="${esc(n.icon)}" href="${esc(iconHref(n.icon))}" x="${n.x + 11}" y="${top + 3}" width="${iw - 6}" height="${iw - 6}" preserveAspectRatio="${wide ? 'xMidYMid slice' : 'xMidYMid meet'}"/>`;
        tx = n.x + 8 + iw + 9;
      }
      const lines = cardLines(n, detailed, icon, isDest);
      let y = top + (detailed ? 10 : 12);
      lines.forEach((t, i) => { s += `<text x="${tx}" y="${y + i * 12.5}" font-size="${detailed ? 10.5 : 12}" font-weight="600" fill="${zero ? mute : ink}">${esc(t)}</text>`; });
      y += (lines.length - 1) * 12.5 + (detailed ? 13 : 18);
      if (zero) { s += `<text x="${tx}" y="${y}" font-size="${detailed ? 11 : 13}" font-weight="600" fill="${mute}">0 t</text></g>`; continue; }
      if (ghost) { s += `<text x="${tx}" y="${y - (detailed ? 0 : 3)}" font-size="${detailed ? 9.5 : 11}" font-style="italic" fill="${mute}">${detailed ? 'Not released' : NOT_RELEASED}</text></g>`; continue; }
      const r = isDest && n.rows ? '' : range(n.st);
      s += `<text x="${tx}" y="${y}" font-size="${detailed ? 11.5 : 15}" font-weight="700" fill="${ink}">${esc(mass(n.st.mean))}</text>`;
      if (r) s += `<text x="${tx}" y="${y + (detailed ? 12 : 15)}" font-size="${detailed ? 9.5 : 11}" fill="${mute}">${esc(r)}</text>`;
      if (isDest && n.rows && !detailed) {
        const rowsTop = top + Math.max(46, (lines.length - 1) * 12.5 + 48) + 18;
        n.rows.forEach((rw, i) => {
          const ry = rowsTop + i * 17;
          s += `<text x="${n.x + 12}" y="${ry}" font-size="11.5" fill="${mute}">${esc(rw.label)}</text><text x="${n.x + n.w - 82}" y="${ry}" text-anchor="end" font-size="12" font-weight="700" fill="${rw.st.mean === 0 ? mute : ink}">${esc(mass(rw.st.mean))}</text>`;
          if (range(rw.st)) s += `<text x="${n.x + n.w - 76}" y="${ry}" font-size="10.5" fill="${mute}">${esc(range(rw.st))}</text>`;
        });
      }
      s += '</g>';
    }
    return s;
  }
  function ribbonTags(Lay) {
    let s = '';
    for (const l of Lay.links) {
      if (l.ghost || l.w < 16 || !(l.share >= 2) || l.hops[1].x - l.x0 < 60) continue;
      s += `<text class="mfa-lab" data-l="${l.i}" x="${l.mid.x}" y="${l.mid.y + 4}" text-anchor="middle" font-size="12" font-weight="700" fill="#16273a" paint-order="stroke" stroke="rgba(255,255,255,.85)" stroke-width="3.5" stroke-linejoin="round">${esc(pct(l.share))}</text>`;
    }
    return s;
  }

  // ---------- hover or tap: highlight a flow or a stage, with its range ----------
  function rangeBar(st) {
    if (!st || st.summed || st.unreleased || !finite(st.p5) || !finite(st.p95) || !(st.p95 > 0)) return '';
    const w = 220, max = st.p95 * 1.08, x = v => 4 + v / max * (w - 8);
    return `<svg width="${w}" height="20" aria-hidden="true"><line x1="4" x2="${w - 4}" y1="10" y2="10" stroke="#e1e7ee" stroke-width="2"/><rect x="${x(st.p5)}" y="5" width="${Math.max(2, x(st.p95) - x(st.p5))}" height="10" rx="5" fill="#c6d2df"/><rect x="${x(st.mean) - 1.5}" y="2" width="3" height="16" rx="1.5" fill="#16273a"/></svg>`;
  }
  function statHtml(st, about) {
    if (st.unreleased) return `<span class="mfa-tip-r">${esc(about || 'Not released for plastic, so this band is the rest of the mass balance and has no figure.')}</span>`;
    if (!finite(st.mean)) return '<span class="mfa-tip-r">Unavailable</span>';
    const r = range(st);
    return `<div class="mfa-tip-v">${esc(mass(st.mean))}<span class="mfa-tip-r"> a year</span></div>` +
      (st.summed ? '<span class="mfa-tip-r">Sum of released means, so no range</span>' : `<span class="mfa-tip-r">5th to 95th percentile ${esc(r || 'not released')}</span>${rangeBar(st)}`);
  }
  function wire(fig, Lay) {
    const svg = fig.querySelector('svg');
    let tip = fig.querySelector('.mfa-tip');
    if (!tip) { tip = document.createElement('div'); tip.className = 'mfa-tip'; tip.setAttribute('aria-hidden', 'true'); }
    fig.appendChild(tip);
    const share = v => finite(v) && v > 0 ? ` · ${pct(v)} of generation` : '';
    const show = (e, html) => {
      tip.innerHTML = html; tip.classList.add('on');
      const r = fig.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
      let x = e.clientX - r.left + 14, y = e.clientY - r.top + 14;
      if (x + tw > fig.clientWidth) x = e.clientX - r.left - tw - 14;
      if (y + th > fig.clientHeight) y = e.clientY - r.top - th - 10;
      tip.style.left = Math.max(0, x) + 'px'; tip.style.top = Math.max(0, y) + 'px';
    };
    const clear = () => { svg.classList.remove('hov'); svg.querySelectorAll('.on').forEach(el => el.classList.remove('on')); tip.classList.remove('on'); };
    const list = items => items && items.length ? `<span class="mfa-tip-r mfa-tip-list">${items.map(p => `${esc(p.label)} ${esc(mass(p.st.mean))}`).join(' · ')}</span>` : '';
    const flowHtml = l => `<b>${esc(l.name)}</b><span class="mfa-tip-r">${esc(l.source.label)} to ${esc(lower(l.target.label))}${l.st.unreleased ? '' : esc(share(l.share))}</span>${statHtml(l.st, l.target.about)}`;
    const nodeHtml = n => `<b>${esc(n.label)}</b>${n.st.unreleased ? '' : `<span class="mfa-tip-r">${n.col ? esc(share(n.share).slice(3)) : 'All waste generated'}</span>`}${statHtml(n.st, n.about)}${list(n.parts || n.split || n.rows)}`;
    const pick = e => {
      const t = e.target.closest && e.target.closest('[data-l],[data-n]');
      if (!t) { clear(); return; }
      svg.classList.add('hov'); svg.querySelectorAll('.on').forEach(el => el.classList.remove('on'));
      if (t.dataset.l !== undefined) {
        const l = Lay.links.find(x => String(x.i) === t.dataset.l); if (!l) return;
        svg.querySelectorAll(`[data-l="${l.i}"]`).forEach(el => el.classList.add('on'));
        svg.querySelectorAll('.mfa-lab[data-n]').forEach(el => { if (el.dataset.n === l.source.id || el.dataset.n === l.target.id) el.classList.add('on'); });
        show(e, flowHtml(l));
      } else {
        const n = Lay.nodes.find(x => x.id === t.dataset.n); if (!n) return;
        for (const l of [...n.ins, ...n.outs]) svg.querySelectorAll(`[data-l="${l.i}"]`).forEach(el => el.classList.add('on'));
        svg.querySelectorAll('.mfa-lab[data-n]').forEach(el => { if (el.dataset.n === n.id) el.classList.add('on'); });
        show(e, nodeHtml(n));
      }
    };
    svg.addEventListener('pointermove', pick);
    svg.addEventListener('pointerdown', pick);
    svg.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') clear(); });
  }

  // What the chart shows, for the note above it.
  function note(look, material, level, rows) {
    const parts = ['Destinations run from best at the top to worst at the bottom.', LOOKS[look] ? LOOKS[look].note : LOOKS.poster.note,
      'Stages fed by several flows show the sum of the released means, without a range.'];
    if (material === 'plastic') {
      const rej = (rows || []).filter(r => r.combined && /rejects/.test(r.label));
      parts.push('The release publishes the plastic flows that leave the waste system and plastic collected for recycling. Hatched grey bands are the rest of the plastic, which the release does not split, so they have no figure.');
      if (rej.length) parts.push(`Recycling rejects come later from plastic collected for recycling (${rej.map(r => `${lower(r.label.replace('Recycling rejects ', ''))} ${mass(r.stats.mean)}`).join(', ')}, sums of released means), so they are in the table rather than drawn.`);
    }
    return parts.join(' ');
  }

  const api = {LEVELS, LOOKS, THEMES, STAGES, DESTINATIONS, ROUTES, MSW_IDS, PLASTIC_IDS, REJECTS, levelConfig, layout, tableRows, render, note, statOf};
  if (typeof window !== 'undefined') window.SPOTMFA = api;
  if (inNode) module.exports = api;
})();
