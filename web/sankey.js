'use strict';
// "Where the waste goes": an animated flow chart for the country profile.
// Band widths are the release's mean masses for one place (2020). Means add up
// through the network, so every node's inflow equals its outflow; percentile
// ranges do not add up and are shown only for single released flows.
// Play reveals the flow stage by stage, and choosing another place morphs the
// bands from the old shares to the new ones. Both are display transitions,
// not extra model results.
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const STAGES = ['Generated', 'Collected or not', 'Sent on', 'At uncontrolled sites', 'Where it ended up'];
  // Colours are stylesheet tokens, so site themes restyle the chart. Waste in
  // transit is neutral; colour marks where it ends up.
  const NODES = [
    {id: 'gen', stage: 0, label: 'Generated', process: 'P1', colour: '--sk-transit'},
    {id: 'collected', stage: 1, label: 'Collected', process: 'P5', colour: '--sk-transit'},
    {id: 'uncollected', stage: 1, label: 'Uncollected', process: 'P4', colour: '--sk-uncollected'},
    {id: 'recovery', stage: 2, label: 'Sent to treatment or recovery', process: 'P9', colour: '--green'},
    {id: 'disposal', stage: 2, label: 'Sent to disposal', process: 'P8', colour: '--sk-transit'},
    {id: 'uncontrolled', stage: 3, label: 'Sent to uncontrolled disposal', process: 'P10', colour: '--yellow'},
    // Final fates, best at the top and worst at the bottom.
    {id: 'formal', stage: 4, fate: 'managed', label: 'Collected for recycling, formal', process: 'P15', colour: '--green'},
    {id: 'informal', stage: 4, fate: 'managed', label: 'Collected for recycling, informal', process: 'P14', colour: '--green'},
    {id: 'compost', stage: 4, fate: 'managed', label: 'Sent to composting or AD', process: 'P12i', colour: '--green'},
    {id: 'incineration', stage: 4, fate: 'managed', label: 'Sent to incineration', process: 'P12ii', colour: '--green'},
    {id: 'controlled', stage: 4, fate: 'managed', label: 'Sent to controlled disposal', process: 'P11', colour: '--light-blue'},
    {id: 'retained', stage: 4, fate: 'retained', label: 'Retained at uncontrolled sites', process: 'P18', colour: '--yellow'},
    {id: 'burned', stage: 4, fate: 'burned', label: 'Open burned', colour: '--orange'},
    {id: 'debris', stage: 4, fate: 'debris', label: 'Released as debris', colour: '--magenta'},
  ];
  // One band per released process: the mass that flows from source to target.
  const LINKS = [
    {id: 'P5', source: 'gen', target: 'collected', label: 'Collected'},
    {id: 'P4', source: 'gen', target: 'uncollected', label: 'Uncollected'},
    {id: 'P2', source: 'gen', target: 'debris', label: 'Littered'},
    {id: 'P9', source: 'collected', target: 'recovery', label: 'Sent to treatment or recovery'},
    {id: 'P8', source: 'collected', target: 'disposal', label: 'Sent to disposal'},
    {id: 'P6', source: 'collected', target: 'debris', label: 'Lost during collection'},
    {id: 'P21', source: 'uncollected', target: 'burned', label: 'Uncollected and open burned'},
    {id: 'P20', source: 'uncollected', target: 'debris', label: 'Uncollected and left unburned'},
    {id: 'P15', source: 'recovery', target: 'formal', label: 'Collected for recycling, formal'},
    {id: 'P14', source: 'recovery', target: 'informal', label: 'Collected for recycling, informal'},
    {id: 'P12i', source: 'recovery', target: 'compost', label: 'Sent to composting or AD'},
    {id: 'P12ii', source: 'recovery', target: 'incineration', label: 'Sent to incineration'},
    {id: 'P11', source: 'disposal', target: 'controlled', label: 'Sent to controlled disposal'},
    {id: 'P10', source: 'disposal', target: 'uncontrolled', label: 'Sent to uncontrolled disposal'},
    {id: 'P18', source: 'uncontrolled', target: 'retained', label: 'Retained at uncontrolled sites'},
    {id: 'P17', source: 'uncontrolled', target: 'burned', label: 'Open burned at uncontrolled sites'},
    {id: 'P19', source: 'uncontrolled', target: 'debris', label: 'Released from uncontrolled sites'},
  ];
  const FATES = [
    {id: 'managed', label: 'Managed', colour: '--green'},
    {id: 'retained', label: 'Retained at uncontrolled sites', colour: '--yellow'},
    {id: 'burned', label: 'Open burned', colour: '--orange'},
    {id: 'debris', label: 'Released as debris', colour: '--magenta'},
  ];
  const KEY = [['Collected, in transit', '--sk-transit'], ['Uncollected', '--sk-uncollected'], ['Sent to treatment or recovery', '--green'], ['Sent to controlled disposal', '--light-blue'],
    ['Retained at uncontrolled sites', '--yellow'], ['Open burned', '--orange'], ['Released as debris', '--magenta']];
  const LONG = {mean: 'Mean', p5: '5th percentile', median: 'Median', p95: '95th percentile'};
  const NODE_W = 12, TOP = 58, GAP = 14, MAX_H = 600, MIN_W = 720, LINE = 14;

  function stat(profile, id) {
    const record = profile?.processes?.[id], out = {};
    for (const [k, long] of Object.entries(LONG)) out[k] = record && finite(record[long]) ? record[long] : null;
    return out;
  }
  // Released statistics of every band and node; null when the flow is incomplete.
  function values(profile) {
    const links = {}, nodes = {};
    for (const l of LINKS) links[l.id] = stat(profile, l.id);
    const total = stat(profile, 'P1');
    if (!LINKS.every(l => finite(links[l.id].mean)) || !(total.mean > 0)) return null;
    for (const n of NODES) {
      const ins = LINKS.filter(l => l.target === n.id), sum = ins.reduce((a, l) => a + links[l.id].mean, 0);
      nodes[n.id] = n.id === 'gen' ? total : n.process ? stat(profile, n.process) : {mean: sum, p5: null, median: null, p95: null, summed: ins.map(l => l.id)};
    }
    return {total: total.mean, nodes, links};
  }

  function wrapWords(text, limit) {
    const words = String(text).split(/\s+/), lines = []; let line = '';
    words.forEach(word => { if (line && (line + ' ' + word).length > limit) { lines.push(line); line = word; } else line += (line ? ' ' : '') + word; });
    if (line) lines.push(line);
    return lines;
  }

  // Geometry for one place. Each column is stacked in a fixed order and nodes
  // get room for their labels. Band widths are mean mass / generated mass * k.
  function layout(v, width) {
    width = Math.max(MIN_W, width);
    const labelW = Math.min(220, Math.max(180, width * .19)), x0 = 16;
    const step = (width - x0 - NODE_W - labelW) / (STAGES.length - 1);
    const nodes = NODES.map((n, index) => ({...n, index, mean: v.nodes[n.id].mean, share: v.nodes[n.id].mean / v.total}));
    const byId = new Map(nodes.map(n => [n.id, n]));
    const links = LINKS.map((l, index) => ({...l, index, mean: v.links[l.id].mean, share: v.links[l.id].mean / v.total, s: byId.get(l.source), t: byId.get(l.target)}));
    nodes.forEach(n => {
      n.x = x0 + n.stage * step; n.out = links.filter(l => l.s === n); n.in = links.filter(l => l.t === n);
      const room = n.stage === STAGES.length - 1 ? labelW - 12 : step - NODE_W - 16;
      n.lines = wrapWords(n.label, Math.max(12, Math.floor(room / 6.6)));
      n.labelH = n.lines.length * LINE + 18;
    });
    const columns = STAGES.map((_, stage) => nodes.filter(n => n.stage === stage));
    const used = (c, k) => c.reduce((a, n) => a + Math.max(n.share * k, n.labelH), 0) + GAP * (c.length - 1);
    let lo = 0, hi = MAX_H;
    for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (Math.max(...columns.map(c => used(c, mid))) <= MAX_H) lo = mid; else hi = mid; }
    const k = lo, H = Math.max(...columns.map(c => used(c, k)));
    nodes.forEach(n => { n.h = n.share * k; n.slot = Math.max(n.h, n.labelH); });
    columns.forEach(c => { let y = TOP + (H - used(c, k)) / 2; c.forEach(n => { n.top = y; y += n.slot + GAP; }); });
    const centre = n => n.top + n.slot / 2;
    const resolve = c => {
      let y = TOP; c.forEach(n => { n.top = Math.max(n.top, y); y = n.top + n.slot + GAP; });
      let bottom = TOP + H; for (let i = c.length - 1; i >= 0; i--) { c[i].top = Math.min(c[i].top, bottom - c[i].slot); bottom = c[i].top - GAP; }
    };
    // Columns stay centred, as in the SHAPE explorer. Only the uncontrolled-site
    // column, which has one node, moves towards the flows it joins.
    for (let pass = 0; pass < 8; pass++) for (const c of [columns[3]]) {
      c.forEach(n => {
        let weight = 0, sum = 0;
        for (const l of n.in) { weight += l.share; sum += l.share * centre(l.s); }
        for (const l of n.out) { weight += l.share; sum += l.share * centre(l.t); }
        if (weight > 0) n.top = sum / weight - n.slot / 2;
      });
      resolve(c);
    }
    nodes.forEach(n => { n.cy = centre(n); n.y = n.cy - n.h / 2; });
    // Bands leave a node in the order of their targets and arrive in the order
    // they left their sources, which keeps crossings to a minimum.
    nodes.forEach(n => {
      n.out.sort((a, b) => a.t.cy - b.t.cy || a.index - b.index);
      let y = n.y; n.out.forEach(l => { l.sy = y; y += l.share * k; });
    });
    nodes.forEach(n => {
      n.in.sort((a, b) => a.sy - b.sy || a.index - b.index);
      let y = n.y; n.in.forEach(l => { l.ty = y; y += l.share * k; });
    });
    return {
      width, height: TOP + H + 18, step, x0, k,
      nodes: nodes.map(n => ({id: n.id, x: n.x, y: n.y, h: n.h, cy: n.cy, lines: n.lines, mean: n.mean, share: n.share})),
      links: links.map(l => ({id: l.id, x1: l.s.x + NODE_W, x2: l.t.x, sy: l.sy, ty: l.ty, w: l.share * k, mean: l.mean, share: l.share})),
    };
  }

  // Display interpolation between two layouts of the same width.
  const mix = (a, b, t) => a + (b - a) * t;
  function lerp(a, b, t) {
    const pick = (list, other) => list.map((x, i) => { const y = other[i], out = {...y}; for (const key of Object.keys(y)) if (finite(x[key]) && finite(y[key])) out[key] = mix(x[key], y[key], t); return out; });
    return {...b, height: mix(a.height, b.height, t), nodes: pick(a.nodes, b.nodes), links: pick(a.links, b.links)};
  }
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  // Each fate's share of the total, and the fates downstream of every band.
  function fateShares(v) {
    const out = Object.fromEntries(FATES.map(f => [f.id, 0]));
    NODES.filter(n => n.fate).forEach(n => { out[n.fate] += v.nodes[n.id].mean / v.total; });
    return out;
  }
  function downstream() {
    const memo = new Map();
    const fates = id => {
      if (memo.has(id)) return memo.get(id);
      const n = NODES.find(m => m.id === id), set = new Set(n.fate ? [n.fate] : []);
      LINKS.filter(l => l.source === id).forEach(l => fates(l.target).forEach(f => set.add(f)));
      memo.set(id, set); return set;
    };
    return new Map(LINKS.map(l => [l.id, fates(l.target)]));
  }

  // Table rows for the profile's Data section, in flow order.
  function rows(v) {
    const total = v.total, row = (id, label, s) => ({id, label, stats: s, share: s.mean / total * 100});
    return [row('P1', 'Generated', v.nodes.gen), ...LINKS.map(l => row(l.id, l.label, v.links[l.id]))];
  }

  let serial = 0;
  function mount(container, options = {}) {
    const C = window.SPOTCatalog, K = window.SPOTCharts;
    const tonnes = K.tonnes, pct = x => C.format(x * 100, 'pct');
    const short = x => { const p = x * 100; return p <= 0 ? '0' : p < .05 ? '< 0.1' : p >= 100 ? '100' : p > 99.95 ? '> 99.9' : p < 9.95 || p > 99.5 ? p.toFixed(1) : String(Math.round(p)); };
    const uid = 'spot-sankey-' + (++serial), fateOf = downstream();
    const media = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : {matches: false};
    let shown = null, target = null, data = null, key, width = 0, els = null, name = '';
    let reveal = STAGES.length - 1, playing = false, played = false, playStart = 0, morph = null, frame = null, focus = 'all', labels = 'mass', dragging = false;

    const make = (tag, cls, parent, text) => { const el = document.createElement(tag); if (cls) el.className = cls; if (text !== undefined) el.textContent = text; if (parent) parent.appendChild(el); return el; };
    const svgEl = (tag, attrs, parent, text) => { const el = document.createElementNS(NS, tag); Object.entries(attrs || {}).forEach(([k, v]) => el.setAttribute(k, String(v))); if (text !== undefined) el.textContent = text; if (parent) parent.appendChild(el); return el; };

    container.replaceChildren();
    const widget = make('div', 'spot-sankey', container);
    const body = make('div', 'sk-layout', widget);
    const aside = make('aside', 'sk-selectors', body); aside.setAttribute('aria-label', 'Flow chart options');
    const field = (label, choices, onChange) => {
      const wrap = make('label', 'sk-field', aside, label), select = make('select', '', wrap);
      choices.forEach(([value, text]) => { make('option', '', select, text).value = value; });
      select.addEventListener('change', () => onChange(select.value)); return select;
    };
    const focusSelect = field('Flow focus', [['all', 'All routes'], ...FATES.map(f => [f.id, f.label])], v => setFocus(v));
    const labelSelect = field('Labels', [['mass', 'Mass a year'], ['share', 'Share of waste generated']], v => { labels = v; render(); });
    const reset = make('button', 'sk-reset', aside, 'Reset options'); reset.type = 'button';
    make('p', 'sk-sidebar-note', aside, 'A flow focus highlights the routes that end in one fate and keeps the rest as faint context. Selecting a final fate in the chart does the same.');
    const display = make('div', 'sk-display', body);
    const context = make('p', 'sk-context', display);
    const time = make('div', 'sk-time', display);
    const counter = make('p', 'sk-counter', time), big = make('strong', 'sk-big', counter), bigNote = make('span', 'sk-big-note', counter);
    const playButton = make('button', 'sk-play', time, 'Play'); playButton.type = 'button'; playButton.setAttribute('aria-pressed', 'false');
    const range = make('label', 'sk-range', display); make('span', '', range, STAGES[0]);
    const slider = make('input', '', range); make('span', '', range, STAGES[STAGES.length - 1]);
    Object.assign(slider, {type: 'range', min: 0, max: STAGES.length - 1, step: 'any', value: reveal}); slider.setAttribute('aria-label', 'Stage of the flow to show');
    const summary = make('p', 'sk-summary', display);
    const plot = make('div', 'sk-plot', display);
    const tooltip = make('div', 'sk-tooltip', display); tooltip.hidden = true; tooltip.setAttribute('role', 'tooltip');
    const legend = make('ul', 'sk-key', display); legend.setAttribute('aria-label', 'Colours');
    KEY.forEach(([label, colour]) => { const li = make('li', '', legend); make('i', '', li).style.background = `var(${colour})`; li.append(label); });
    make('p', 'sk-caption', display, 'Band widths are mean tonnes a year, on one scale within each place. Open burned and released as debris add up the bands that end there; percentile ranges do not add up, so they appear only in the tips of single flows.');
    const actions = make('div', 'sk-exports', display), svgButton = make('button', '', actions, 'Download SVG'); svgButton.type = 'button';
    const empty = make('p', 'chart-empty', widget, 'The complete waste flow is not available for this place.'); empty.hidden = true;

    reset.addEventListener('click', () => { labels = 'mass'; labelSelect.value = 'mass'; setFocus('all'); finish(); });
    playButton.addEventListener('click', () => playing ? stop() : play());
    slider.addEventListener('pointerdown', () => { dragging = true; });
    slider.addEventListener('change', () => { dragging = false; });
    slider.addEventListener('input', () => { stop(); reveal = Number(slider.value); render(); });
    svgButton.addEventListener('click', exportSVG);
    const onVisibility = () => { if (document.hidden && playing) finish(); };
    document.addEventListener('visibilitychange', onVisibility);

    function tip(event, text, el) {
      tooltip.textContent = text; tooltip.hidden = false;
      const box = display.getBoundingClientRect(), r = el.getBoundingClientRect();
      const x = event && event.clientX > 0 ? event.clientX : r.left + r.width / 2, y = event && event.clientY > 0 ? event.clientY : r.bottom;
      tooltip.style.left = Math.max(4, Math.min(box.width - tooltip.offsetWidth - 4, x - box.left + 14)) + 'px';
      tooltip.style.top = Math.max(0, y - box.top + 14) + 'px';
    }
    function bindTip(el, text) {
      el.addEventListener('pointerenter', e => tip(e, text(), el));
      el.addEventListener('pointermove', e => tip(e, text(), el));
      el.addEventListener('pointerleave', () => { tooltip.hidden = true; });
    }
    const rangeText = s => finite(s.p5) && finite(s.p95) ? `5th to 95th percentile: ${tonnes(s.p5)} to ${tonnes(s.p95)}` : '';
    function linkText(id) {
      const l = LINKS.find(x => x.id === id), s = data.links[id], from = NODES.find(n => n.id === l.source), to = NODES.find(n => n.id === l.target);
      return [`${l.label} (${id})`, `${from.label} → ${to.label}`, `${tonnes(s.mean)} a year (mean) · ${pct(s.mean / data.total)}% of MSW generated`, rangeText(s)].filter(Boolean).join('\n');
    }
    function nodeText(id) {
      const n = NODES.find(x => x.id === id), s = data.nodes[id];
      const extra = s.summed ? `Sum of the means of ${s.summed.join(', ')}. Ranges do not add up; each band's tip gives its own range.` : rangeText(s);
      return [`${n.label}${n.process ? ` (${n.process})` : ''}`, `${tonnes(s.mean)} a year (mean) · ${pct(s.mean / data.total)}% of MSW generated`, extra].filter(Boolean).join('\n');
    }

    // ---------- drawing ----------
    function build(g) {
      plot.replaceChildren(); tooltip.hidden = true;
      const svg = svgEl('svg', {class: 'sankey-chart', viewBox: `0 0 ${g.width} ${g.height}`, role: 'img'}, plot);
      const defs = svgEl('defs', {}, svg), clip = svgEl('clipPath', {id: uid + '-reveal'}, defs);
      const clipRect = svgEl('rect', {x: 0, y: 0, width: g.width, height: 4000}, clip);
      const headings = STAGES.map((label, i) => {
        const x = g.x0 + i * g.step;
        svgEl('line', {class: 'sk-rule', x1: x, y1: 34, x2: x + (i === STAGES.length - 1 ? 170 : g.step - 22), y2: 34}, svg);
        return {x, el: svgEl('text', {class: 'sankey-stage', x, y: 24}, svg, label)};
      });
      const linkG = svgEl('g', {'clip-path': `url(#${uid}-reveal)`}, svg), nodeG = svgEl('g', {'clip-path': `url(#${uid}-reveal)`}, svg), labelG = svgEl('g', {}, svg);
      const links = new Map(LINKS.map(l => {
        const el = svgEl('path', {class: 'sankey-link', 'data-flow': l.id}, linkG);
        el.style.fill = `var(${NODES.find(n => n.id === l.target).colour})`;
        bindTip(el, () => linkText(l.id)); return [l.id, el];
      }));
      const nodes = new Map(NODES.map(n => {
        const group = svgEl('g', {class: 'sk-node' + (n.fate ? ' sk-final' : ''), 'data-node': n.id}, nodeG);
        const rect = svgEl('rect', {x: 0, width: NODE_W, rx: 1}, group), zero = svgEl('line', {class: 'sk-zero', 'stroke-width': 2}, group);
        rect.style.fill = zero.style.stroke = `var(${n.colour})`;
        const label = svgEl('g', {class: 'sk-label' + (n.fate ? ' sk-final' : ''), 'data-node': n.id}, labelG);
        const title = svgEl('text', {class: 'sankey-label'}, label), value = svgEl('text', {class: 'sankey-value'}, label);
        [group, label].forEach(el => {
          bindTip(el, () => nodeText(n.id));
          if (n.fate) el.addEventListener('click', () => setFocus(focus === n.fate ? 'all' : n.fate));
        });
        return [n.id, {group, rect, zero, label, title, value}];
      }));
      els = {svg, clipRect, headings, links, nodes};
    }

    const revealX = (g, p) => g.x0 + NODE_W + p * g.step;
    const r2 = x => Math.round(x * 100) / 100;
    function ribbon(l) {
      const m = r2((l.x1 + l.x2) / 2), a = r2(l.sy), b = r2(l.ty), w = r2(Math.max(l.w, .6));
      return `M${r2(l.x1)},${a}C${m},${a} ${m},${b} ${r2(l.x2)},${b}L${r2(l.x2)},${r2(b + w)}C${m},${r2(b + w)} ${m},${r2(a + w)} ${r2(l.x1)},${r2(a + w)}Z`;
    }
    function headline(stage, g) {
      const share = id => g.links.find(l => l.id === id).share, mean = id => g.nodes.find(n => n.id === id).mean;
      const fates = {managed: 0, retained: 0, burned: 0, debris: 0};
      g.nodes.forEach(n => { const f = NODES.find(m => m.id === n.id).fate; if (f) fates[f] += n.share; });
      return [
        [tonnes(mean('gen')), 'of municipal solid waste generated a year'],
        [short(share('P5')) + '%', `collected · ${short(share('P4'))}% uncollected · ${short(share('P2'))}% littered`],
        [short(share('P9')) + '%', `sent to treatment or recovery · ${short(share('P8'))}% sent to disposal · ${short(share('P6'))}% lost during collection`],
        [short(share('P10')) + '%', 'sent to uncontrolled disposal sites'],
        [short(fates.managed) + '%', `managed · ${short(fates.retained)}% retained at uncontrolled sites · ${short(fates.burned)}% open burned · ${short(fates.debris)}% released as debris`],
      ][stage];
    }
    function render() {
      if (!shown || !els) return;
      const g = shown, X = revealX(g, reveal), stage = Math.min(STAGES.length - 1, Math.floor(reveal + 1e-6));
      els.svg.setAttribute('viewBox', `0 0 ${g.width} ${r2(g.height)}`);
      els.clipRect.setAttribute('width', r2(X + .5));
      els.headings.forEach(h => h.el.classList.toggle('is-ahead', X < h.x + NODE_W - .5));
      g.links.forEach(l => {
        const el = els.links.get(l.id);
        el.setAttribute('d', ribbon(l));
        el.style.visibility = l.mean > 0 ? '' : 'hidden';
        el.classList.toggle('is-faded', focus !== 'all' && !fateOf.get(l.id).has(focus));
      });
      g.nodes.forEach(n => {
        const e = els.nodes.get(n.id), def = NODES.find(m => m.id === n.id), lx = n.x + NODE_W + 7;
        e.rect.setAttribute('x', r2(n.x)); e.rect.setAttribute('y', r2(n.y)); e.rect.setAttribute('height', r2(Math.max(0, n.h)));
        e.zero.setAttribute('x1', r2(n.x)); e.zero.setAttribute('x2', r2(n.x + NODE_W)); e.zero.setAttribute('y1', r2(n.cy)); e.zero.setAttribute('y2', r2(n.cy));
        e.zero.style.visibility = n.h < .75 ? '' : 'hidden';
        const block = n.lines.length * LINE + 12, y0 = n.cy - block / 2 + 10;
        if (e.title.childNodes.length !== n.lines.length || e.title.textContent !== n.lines.join('')) { e.title.replaceChildren(); n.lines.forEach(line => svgEl('tspan', {}, e.title, line)); }
        [...e.title.childNodes].forEach((t, i) => { t.setAttribute('x', r2(lx)); t.setAttribute('y', r2(y0 + i * LINE)); });
        e.value.setAttribute('x', r2(lx)); e.value.setAttribute('y', r2(y0 + n.lines.length * LINE + 1));
        e.value.textContent = labels === 'share' ? `${pct(n.share)}% of generated` : `${tonnes(n.mean)}/year`;
        const faded = focus !== 'all' && (def.fate ? def.fate !== focus : !LINKS.some(l => (l.source === n.id || l.target === n.id) && fateOf.get(l.id).has(focus)));
        e.group.classList.toggle('is-faded', faded); e.label.classList.toggle('is-faded', faded);
        e.label.classList.toggle('is-ahead', X < n.x + NODE_W - .5);
      });
      const [value, text] = headline(stage, g);
      big.textContent = value; bigNote.textContent = text;
      summary.replaceChildren(Object.assign(document.createElement('strong'), {textContent: `Generated: ${tonnes(g.nodes[0].mean)}/year`}));
      context.textContent = `${name || 'This place'} · Municipal solid waste · Means, ${options.edition || '2020'}`;
      if (!dragging) slider.value = reveal;
      slider.setAttribute('aria-valuetext', `${STAGES[stage]}: ${value} ${text}`);
      els.svg.setAttribute('aria-label', `Where municipal solid waste goes in ${name || 'this place'}: mean tonnes a year, 2020. ${headline(4, g).join(' ')}. The data table below lists every flow.`);
    }
    function setFocus(next) {
      focus = next; focusSelect.value = next;
      render();
    }

    // ---------- animation ----------
    const visible = () => widget.isConnected && widget.offsetParent !== null && !document.hidden;
    const HOLD0 = 450, TRAVEL = 800, SEGMENT = 1450;
    const revealAt = ms => {
      const travel = media.matches ? 1 : TRAVEL; ms -= HOLD0;
      if (ms <= 0) return 0;
      const i = Math.floor(ms / SEGMENT), rest = ms - i * SEGMENT;
      return Math.min(STAGES.length - 1, i + (rest < travel ? ease(rest / travel) : 1));
    };
    const timeFor = p => { let lo = 0, hi = HOLD0 + SEGMENT * STAGES.length; for (let i = 0; i < 32; i++) { const mid = (lo + hi) / 2; if (revealAt(mid) < p) lo = mid; else hi = mid; } return hi; };
    function loop(now) {
      frame = null; let again = false;
      if (morph) {
        const t = morph.duration ? Math.min(1, (now - morph.start) / morph.duration) : 1;
        shown = t >= 1 ? morph.to : lerp(morph.from, morph.to, ease(t));
        if (t >= 1) morph = null; else again = true;
      }
      if (playing) {
        if (!visible()) finish();
        else { reveal = revealAt(now - playStart); if (reveal >= STAGES.length - 1) stop(); else again = true; }
      }
      render();
      if (again) frame = requestAnimationFrame(loop);
    }
    const kick = () => { if (frame === null) frame = requestAnimationFrame(loop); };
    function play() {
      if (!shown || playing) return;
      if (reveal >= STAGES.length - 1) reveal = 0;
      playing = true; playStart = performance.now() - timeFor(reveal);
      playButton.textContent = 'Pause'; playButton.setAttribute('aria-pressed', 'true'); kick();
    }
    function stop() { playing = false; playButton.textContent = 'Play'; playButton.setAttribute('aria-pressed', 'false'); }
    function finish() { stop(); reveal = STAGES.length - 1; render(); }

    // ---------- export ----------
    function exportSVG() {
      if (!els) return;
      const clone = els.svg.cloneNode(true), source = [els.svg, ...els.svg.querySelectorAll('*')], copy = [clone, ...clone.querySelectorAll('*')];
      const props = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-linejoin', 'paint-order', 'opacity', 'visibility', 'font-family', 'font-size', 'font-weight', 'letter-spacing', 'text-transform'];
      source.forEach((el, i) => {
        if (!(el instanceof SVGElement) || ['defs', 'clipPath'].includes(el.tagName)) return;
        const style = getComputedStyle(el);
        copy[i].removeAttribute('class'); copy[i].removeAttribute('clip-path');
        copy[i].setAttribute('style', props.map(p => `${p}:${style.getPropertyValue(p)}`).join(';'));
      });
      clone.querySelector('defs')?.remove();
      const [w, h] = [shown.width, shown.height + 40];
      clone.setAttribute('xmlns', NS); clone.setAttribute('width', w); clone.setAttribute('height', h); clone.setAttribute('viewBox', `0 -40 ${w} ${h}`);
      const head = svgEl('text', {x: 2, y: -18, style: `font:600 15px ${getComputedStyle(widget).fontFamily};fill:${getComputedStyle(widget).color}`}, null, `Where municipal solid waste goes · ${name} · mean tonnes a year, ${options.edition || '2020'}`);
      clone.insertBefore(svgEl('rect', {x: 0, y: -40, width: w, height: h, fill: '#fff'}), clone.firstChild);
      clone.insertBefore(head, clone.children[1]);
      const blob = new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n', new XMLSerializer().serializeToString(clone)], {type: 'image/svg+xml;charset=utf-8'});
      const url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = `SPOT_waste_flows_${String(key || 'place').replace(/[^A-Za-z0-9_-]+/g, '_')}.svg`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    // ---------- public ----------
    function update(profile, opts = {}) {
      const v = values(profile);
      name = opts.name || '';
      if (!v) { stop(); morph = null; shown = target = data = els = null; width = 0; key = opts.key; plot.replaceChildren(); body.hidden = true; empty.hidden = false; return null; }
      body.hidden = false; empty.hidden = true;
      const w = Math.max(MIN_W, Math.round(plot.clientWidth || container.clientWidth - 240 || 900)), next = layout(v, w);
      const animate = shown && els && w === width && opts.key !== key && !media.matches;
      if (!els || w !== width) { build(next); width = w; }
      data = v; target = next;
      if (animate) { morph = {from: shown, to: next, start: performance.now(), duration: 700}; kick(); }
      else { morph = null; shown = next; render(); }
      key = opts.key;
      if (!played && !media.matches && visible()) { played = true; reveal = 0; render(); play(); }
      return rows(v);
    }
    function destroy() { stop(); if (frame !== null) cancelAnimationFrame(frame); document.removeEventListener('visibilitychange', onVisibility); widget.remove(); }
    return {update, play, pause: stop, destroy, state: () => ({reveal, playing, focus, labels, key})};
  }

  const api = {mount, layout, values, rows, fateShares, STAGES, NODES, LINKS, FATES, KEY};
  if (typeof window !== 'undefined') window.SPOTSankey = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
