'use strict';
// Charts for the country profile and the map's pinned popup. Every number
// drawn here is a released value; sums of means are used only where the
// release's mass balance makes them exact, and ranges are never summed.
(function () {
  const C = () => window.SPOTCatalog;
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const LONG = {mean: 'Mean', p5: '5th percentile', q1: 'Lower quartile', median: 'Median', q3: 'Upper quartile', p95: '95th percentile'};
  const COLOURS = {
    ink: '#4b5563', collected: '#698DBF', managed: '#58A9DC', recovered: '#5D9844', uncollected: '#C9B1D5',
    uncontrolled: '#F3CE2F', burned: '#F8941C', debris: '#B84C97', neutral: '#9aa3ad',
  };

  // Released statistics of one process or output, from /api/profile.
  function stat(profile, family, id) {
    const record = profile?.[family]?.[id];
    const out = {};
    for (const [short, long] of Object.entries(LONG)) out[short] = record && finite(record[long]) ? record[long] : null;
    return out;
  }
  function sumMeans(profile, ids) {
    if (!ids.length) return 0;
    const values = ids.map(id => stat(profile, 'processes', id).mean);
    return values.every(finite) ? values.reduce((a, b) => a + b, 0) : null;
  }
  // Compact mass for chart labels (tables keep whole tonnes).
  function tonnes(v) {
    if (!finite(v)) return 'Unavailable';
    if (v === 0) return '0 t';
    const a = Math.abs(v);
    if (a >= 1e6) return (v / 1e6).toLocaleString('en-GB', {maximumFractionDigits: a >= 1e8 ? 0 : 2}) + ' Mt';
    if (a >= 1e3) return (v / 1e3).toLocaleString('en-GB', {maximumFractionDigits: a >= 1e5 ? 0 : 1}) + ' kt';
    return a < 1 ? '< 1 t' : Math.round(v).toLocaleString('en-GB') + ' t';
  }
  function range(s, f = tonnes) { return finite(s.p5) && finite(s.p95) ? f(s.p5) + ' to ' + f(s.p95) : 'range unavailable'; }
  function empty(container, message) {
    container.replaceChildren(Object.assign(document.createElement('p'), {className: 'chart-empty', textContent: message}));
  }

  // ---------- Popup mini charts ----------
  // Shares from the release's own percentage outputs (each set sums to 100%),
  // shown to one decimal place; a small share never shows as a bare 0.
  const oneDp = new Intl.NumberFormat('en-GB', {minimumFractionDigits: 1, maximumFractionDigits: 1});
  function share(v) {
    if (!finite(v)) return 'Unavailable';
    if (v === 0) return '0%';
    return Math.abs(v) < .05 ? '< 0.1%' : oneDp.format(v) + '%';
  }
  function bar(parts, list) {
    const total = parts.reduce((a, p) => a + (finite(p.value) ? p.value : 0), 0);
    if (!(total > 0)) return '<p class="popup-note">Unavailable</p>';
    return '<div class="mini-bar">' + parts.filter(p => finite(p.value) && p.value > 0).map(p =>
      `<span style="width:${(p.value / total * 100).toFixed(2)}%;background:${p.colour}" title="${esc(p.label)}: ${esc(share(p.value))}"></span>`).join('') + '</div>' +
      '<ul class="mini-legend' + (list ? ' mini-legend-list' : '') + '">' + parts.map(p => `<li><i style="background:${p.colour}"></i><span>${esc(p.label)}</span><b>${esc(share(p.value))}</b></li>`).join('') + '</ul>';
  }
  function emissionMix(outputs) {
    const S = C().SOURCES, pick = id => Array.isArray(id) ? id.map(x => outputs[x]).reduce((a, b) => finite(a) && finite(b) ? a + b : null, 0) : outputs[id];
    const split = [{label: 'Released as debris', value: outputs.plas_debris_em_pct_em, colour: COLOURS.debris}, {label: 'Open burned', value: outputs.plas_burn_em_pct_em, colour: COLOURS.burned}];
    const sources = S.map(s => ({label: s.label, value: pick(s.id === 'recycling' ? 'plas_recy_em_pct_em' : s.total + '_pct_em'), colour: s.colour}));
    return '<p class="mini-title">Released as debris or open burned, % of plastic emissions</p>' + bar(split) +
      '<p class="mini-title">By source, % of plastic emissions</p>' + bar(sources, true);
  }

  // Where municipal solid waste goes, best to worst (as in the Material flows
  // chart), from the release's own shares of waste generated: the eight sum
  // to 100%.
  const WASTE_FATES = [
    ['recy_pct_gen', 'Collected for recycling', COLOURS.recovered],
    ['compost_pct_gen', 'Composting or AD', '#a3c98f'],
    ['incin_pct_gen', 'Incineration', COLOURS.collected],
    ['cont_disp_pct_gen', 'Controlled disposal', COLOURS.managed],
    ['uncont_disp_pct_gen', 'Uncontrolled disposal', COLOURS.uncontrolled],
    ['uncol_em_pct_gen', 'Uncollected', COLOURS.uncollected],
    ['collection_em_pct_gen', 'Emitted during collection', '#d98fc2'],
    ['litter_em_pct_gen', 'Littered', COLOURS.debris],
  ];
  function wasteFates(outputs) {
    const parts = WASTE_FATES.map(([id, label, colour]) => ({label, value: outputs?.[id], colour}));
    if (!parts.some(p => finite(p.value))) return '';
    return '<p class="mini-title">Where the waste goes, % of waste generated</p>' + bar(parts, true);
  }

  // ---------- Sankey of municipal solid waste ----------
  const SANKEY = [
    {id: 'P1', label: 'Generated', colour: COLOURS.ink},
    {id: 'P2', parent: 'P1', label: 'Littered', colour: COLOURS.debris, end: 'Released as debris'},
    {id: 'P4', parent: 'P1', label: 'Uncollected', colour: COLOURS.uncollected},
    {id: 'P5', parent: 'P1', label: 'Collected', colour: COLOURS.collected},
    {id: 'P20', parent: 'P4', label: 'Uncollected and left unburned', colour: COLOURS.debris, end: 'Released as debris'},
    {id: 'P21', parent: 'P4', label: 'Uncollected and open burned', colour: COLOURS.burned, end: 'Open burned'},
    {id: 'P6', parent: 'P5', label: 'Emitted during collection', colour: COLOURS.debris, end: 'Released as debris'},
    {id: 'P8', parent: 'P5', label: 'Disposal', colour: COLOURS.collected},
    {id: 'P9', parent: 'P5', label: 'Treatment or recovery', colour: COLOURS.recovered},
    {id: 'P11', parent: 'P8', label: 'Controlled disposal', colour: COLOURS.managed, end: 'Managed'},
    {id: 'P16', parent: 'P8', label: 'Uncontrolled disposal, left unburned', colour: COLOURS.uncontrolled},
    {id: 'P17', parent: 'P8', label: 'Open burned at uncontrolled sites', colour: COLOURS.burned, end: 'Open burned'},
    {id: 'P12i', parent: 'P9', label: 'Composting or AD', colour: COLOURS.recovered, end: 'Managed'},
    {id: 'P12ii', parent: 'P9', label: 'Incineration', colour: COLOURS.recovered, end: 'Managed'},
    {id: 'P14', parent: 'P9', label: 'Collected for recycling, informal', colour: COLOURS.recovered, end: 'Managed'},
    {id: 'P15', parent: 'P9', label: 'Collected for recycling, formal', colour: COLOURS.recovered, end: 'Managed'},
    {id: 'P18', parent: 'P16', label: 'Retained at uncontrolled sites', colour: COLOURS.uncontrolled, end: 'Retained at uncontrolled sites'},
    {id: 'P19', parent: 'P16', label: 'Released from uncontrolled sites', colour: COLOURS.debris, end: 'Released as debris'},
  ];
  const FATES = [['Managed', COLOURS.recovered], ['Retained at uncontrolled sites', COLOURS.uncontrolled], ['Open burned', COLOURS.burned], ['Released as debris', COLOURS.debris]];

  function sankey(container, profile, options = {}) {
    const nodes = SANKEY.map(n => ({...n, s: stat(profile, 'processes', n.id)}));
    const byId = new Map(nodes.map(n => [n.id, n]));
    if (!nodes.every(n => finite(n.s.mean)) || !(byId.get('P1').s.mean > 0)) { empty(container, 'The complete waste flow is not available for this place.'); return; }
    const total = byId.get('P1').s.mean;
    nodes.forEach(n => { n.children = nodes.filter(c => c.parent === n.id); n.depth = n.parent ? byId.get(n.parent).depth + 1 : 0; });
    const width = Math.max(320, container.clientWidth || 900), narrow = width < 640;
    const columns = 5, nodeW = 12, labelW = narrow ? 0 : 168, left = 8, right = labelW + 8;
    const step = (width - left - right - nodeW) / (columns - 1);
    const plotH = narrow ? 360 : 430, gap = 10, k = (plotH - gap * 7) / total;
    // Children start level with their parent; groups never overlap.
    for (let d = 0; d < columns; d++) {
      let bottom = 0;
      const column = nodes.filter(n => n.depth === d);
      for (const n of column) n.h = Math.max(1, n.s.mean * k);
      if (d === 0) { column[0].y = 34; continue; }
      const parents = nodes.filter(n => n.depth === d - 1);
      for (const parent of parents) {
        let y = Math.max(parent.y, bottom ? bottom + gap * 1.6 : 0);
        for (const child of parent.children) { child.y = y; y += child.h + gap; }
        if (parent.children.length) bottom = y - gap;
      }
    }
    nodes.forEach(n => { n.x = left + n.depth * step; });
    const height = Math.max(...nodes.map(n => n.y + n.h)) + 44;
    const svg = d3.create('svg').attr('viewBox', `0 0 ${width} ${height}`).attr('class', 'sankey-chart').attr('role', 'img')
      .attr('aria-label', `Where municipal solid waste goes in ${options.name || 'this place'}: mean tonnes per year, 2020. The table below lists every flow.`);
    const linkG = svg.append('g'), nodeG = svg.append('g'), labelG = svg.append('g');
    for (const parent of nodes) {
      let offset = parent.y;
      for (const child of parent.children) {
        const x0 = parent.x + nodeW, x1 = child.x, y0 = offset, y1 = child.y, h = child.h, mid = (x0 + x1) / 2;
        linkG.append('path').attr('class', 'sankey-link').attr('fill', child.colour).attr('fill-opacity', .56)
          .attr('d', `M${x0},${y0}C${mid},${y0} ${mid},${y1} ${x1},${y1}L${x1},${y1 + h}C${mid},${y1 + h} ${mid},${y0 + h} ${x0},${y0 + h}Z`)
          .append('title').text(`${child.label}: ${tonnes(child.s.mean)} a year (mean); 5th to 95th percentile ${range(child.s)}`);
        offset += h;
      }
    }
    nodeG.selectAll('rect').data(nodes).join('rect').attr('x', n => n.x).attr('y', n => n.y).attr('width', nodeW).attr('height', n => n.h)
      .attr('fill', n => n.colour).append('title').text(n => `${n.label}: ${tonnes(n.s.mean)} a year (mean); 5th to 95th percentile ${range(n.s)}`);
    // Labels to the right of each node, nudged apart within a column.
    if (!narrow) for (let d = 0; d < columns; d++) {
      let last = -Infinity;
      for (const n of nodes.filter(m => m.depth === d)) {
        const y = Math.max(n.y + n.h / 2, last + 27); last = y;
        const t = labelG.append('text').attr('x', n.x + nodeW + 6).attr('y', y - 3).attr('class', 'sankey-label');
        t.append('tspan').text(n.label);
        labelG.append('text').attr('x', n.x + nodeW + 6).attr('y', y + 11).attr('class', 'sankey-value')
          .text(`${tonnes(n.s.mean)} · ${C().format(n.s.mean / total * 100, 'pct')}%`);
      }
    }
    labelG.append('text').attr('x', left).attr('y', 12).attr('class', 'sankey-stage').text('Generated');
    ['Collection', 'Transport', 'Control', 'Destination'].forEach((label, i) =>
      labelG.append('text').attr('x', left + (i + 1) * step).attr('y', 12).attr('class', 'sankey-stage').text(narrow ? '' : label));
    container.replaceChildren(svg.node());
    const legend = document.createElement('ul'); legend.className = 'chart-legend';
    legend.innerHTML = FATES.map(([label, colour]) => `<li><i style="background:${colour}"></i>${esc(label)}</li>`).join('') +
      `<li><i style="background:${COLOURS.collected}"></i>Collected, in transit</li><li><i style="background:${COLOURS.uncollected}"></i>Uncollected</li>`;
    container.prepend(legend);
    return nodes.map(n => ({id: n.id, label: n.label, stats: n.s, share: n.s.mean / total * 100}));
  }

  // ---------- Simplified material flow analysis ----------
  // Destinations sit in one column on the right, best first (recycling) and
  // worst last (open burned, then released as debris); the processes keep the same order
  // from top to bottom. Every box carries the released mean and 5th to 95th
  // percentile range of the flow into it, so no label sits on a line. Boxes
  // fed by several flows list one row per flow, in the order the lines arrive.
  const MFA = {W: 1240, head: 18, cardH: 52, rowH: 20, gap: 12, destX: 954, destW: 270, top: 12};
  const NODES = {
    gen: {label: 'Generated', x: 16, y: 264, w: 168},
    col: {label: 'Collected', x: 230, y: 176, w: 172},
    uncol: {label: 'Uncollected', x: 230, y: 372, w: 172},
    treat: {label: 'Treatment or recovery', x: 462, y: 84, w: 184},
    disp: {label: 'Disposal', x: 462, y: 224, w: 184},
    uncont: {label: 'Uncontrolled disposal', x: 704, y: 304, w: 184},
  };
  const RETAINED = '#d4ad12';
  // [key, label, colour, flows arriving, top to bottom]
  const DESTINATIONS = [
    ['recycle', 'Collected for recycling', COLOURS.recovered, ['informal', 'formal']],
    ['compost', 'Composting or AD', COLOURS.recovered, ['compost']],
    ['incin', 'Incineration', COLOURS.recovered, ['incin']],
    ['controlled', 'Controlled disposal', COLOURS.managed, ['disp_cont']],
    ['retained', 'Retained at uncontrolled sites', RETAINED, ['uncont_ret']],
    ['burn', 'Open burned', COLOURS.burned, ['uncont_burn', 'uncol_burn']],
    ['env', 'Released as debris', COLOURS.debris, ['uncont_env', 'col_env', 'uncol_env', 'litter']],
  ];
  // [key, from, to, label, row label inside a destination with several inflows]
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
  // Where each flow leaves its source: stacked down the right side unless named.
  const EXITS = {
    gen: [['collected', 'uncollected'], {litter: 'bottom'}],
    col: [['col_disp', 'col_env'], {col_treat: 'top'}],
    uncol: [['uncol_burn', 'uncol_env'], {}],
    treat: [['informal', 'formal', 'compost', 'incin'], {}],
    disp: [['disp_cont', 'disp_uncont'], {}],
    uncont: [['uncont_ret', 'uncont_burn'], {uncont_env: 'bottom'}],
  };
  const INFLOW = {col: 'collected', uncol: 'uncollected', treat: 'col_treat', disp: 'col_disp', uncont: 'disp_uncont'};
  const MSW_IDS = {litter: 'P2', uncollected: 'P4', collected: 'P5', uncol_env: 'P20', uncol_burn: 'P21', col_env: 'P6', col_disp: 'P8', col_treat: 'P9',
    disp_uncont: 'P10', disp_cont: 'P11', uncont_burn: 'P17', uncont_env: 'P19', uncont_ret: 'P18', compost: 'P12i', incin: 'P12ii', informal: 'P14', formal: 'P15'};
  // Plastic: the release publishes the plastic flows that leave the system and
  // plastic collected for recycling; the other plastic flows are not released.
  const PLASTIC_IDS = {litter: 'P2a', uncol_env: 'P20a', uncol_burn: 'P21a', col_env: 'P6a', uncont_burn: 'P17a', uncont_env: 'P19a', informal: 'P14a', formal: 'P15a'};
  const REJECTS = [['Recycling rejects released as debris', ['P31aa', 'P31ab', 'P33aa', 'P33ab'], 'env'], ['Recycling rejects open burned', ['P30aa', 'P30ab', 'P32aa', 'P32ab'], 'burn']];
  const MSW_FLOWS = ROUTES.map(r => [MSW_IDS[r[0]], r[1], r[2], r[3]]);
  const PLASTIC_FLOWS = ROUTES.map(r => [PLASTIC_IDS[r[0]] || null, r[1], r[2], r[3]]);

  // Masses to three significant figures, so every box reads the same way.
  function massParts(v) {
    if (!finite(v)) return null;
    if (v === 0) return ['0', 't'];
    if (Math.abs(v) < 1) return ['< 1', 't'];
    const r = Number(v.toPrecision(3)), a = Math.abs(r);
    const [div, unit] = a >= 1e6 ? [1e6, 'Mt'] : a >= 1e3 ? [1e3, 'kt'] : [1, 't'];
    if (div === 1) return [Math.round(r).toLocaleString('en-GB'), unit];
    return [(r / div).toLocaleString('en-GB', {minimumSignificantDigits: 3, maximumSignificantDigits: 3}), unit];
  }
  const mass3 = v => { const p = massParts(v); return p ? p.join(' ') : 'Unavailable'; };
  function range3(s) {
    if (!s || !finite(s.p5) || !finite(s.p95) || (s.p5 === 0 && s.p95 === 0)) return '';
    const a = massParts(s.p5), b = massParts(s.p95);
    return a[1] === b[1] && a[0] !== '< 1' ? `${a[0]}–${b[0]} ${b[1]}` : `${a.join(' ')}–${b.join(' ')}`;
  }

  // Path through points: straight runs meet at rounded corners; a point with
  // s:true is reached by an S-curve that leaves and arrives horizontally.
  function pathD(pts, radius = 22) {
    let d = `M${pts[0].x},${pts[0].y}`;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], c = pts[i + 1];
      if (b.s) { const mx = (a.x + b.x) / 2; d += `C${mx},${a.y} ${mx},${b.y} ${b.x},${b.y}`; continue; }
      const turns = c && !c.s && (a.x === b.x) !== (b.x === c.x);
      if (!turns) { d += `L${b.x},${b.y}`; continue; }
      const l1 = Math.hypot(b.x - a.x, b.y - a.y), l2 = Math.hypot(c.x - b.x, c.y - b.y), k = Math.min(radius, l1 / 2, l2 / 2);
      d += `L${b.x - (b.x - a.x) / l1 * k},${b.y - (b.y - a.y) / l1 * k}Q${b.x},${b.y} ${b.x + (c.x - b.x) / l2 * k},${b.y + (c.y - b.y) / l2 * k}`;
    }
    return d;
  }

  // Pure layout, so it can be tested without a browser.
  function mfaLayout(profile, material) {
    const plastic = material === 'plastic', ids = plastic ? PLASTIC_IDS : MSW_IDS;
    const generated = stat(profile, 'processes', plastic ? 'P1a' : 'P1');
    if (!finite(generated.mean) || !(generated.mean > 0)) return null;
    const flows = new Map(ROUTES.map(([key, from, to, label, rowLabel]) => {
      const id = ids[key] || null, st = id ? stat(profile, 'processes', id) : null, known = Boolean(st && finite(st.mean));
      const zero = known && st.mean === 0 && !(st.p95 > 0);
      const w = !known ? 1.4 : zero ? 0 : Math.max(1.6, Math.min(22, 22 * Math.sqrt(Math.max(0, st.mean) / generated.mean)));
      const colour = !known ? '#b9bfc6' : to === 'env' ? COLOURS.debris : to === 'burn' ? COLOURS.burned : to === 'retained' || to === 'uncont' ? RETAINED
        : ['compost', 'incin', 'recycle', 'treat'].includes(to) ? COLOURS.recovered : to === 'controlled' ? COLOURS.managed : to === 'uncol' ? COLOURS.uncollected : COLOURS.collected;
      return [key, {key, id, from, to, label, rowLabel, stats: st, known, zero, drawn: !zero, w, colour}];
    }));
    // Boxes: processes at fixed places, destinations stacked best to worst.
    const boxes = {};
    for (const [key, n] of Object.entries(NODES)) {
      const f = flows.get(INFLOW[key]);
      boxes[key] = {key, ...n, h: MFA.cardH, kind: key === 'gen' ? 'source' : 'process',
        stats: key === 'gen' ? generated : f.stats, known: key === 'gen' || f.known, zero: key !== 'gen' && f.zero};
    }
    let y = MFA.top;
    for (const [key, label, colour, keys] of DESTINATIONS) {
      const rows = keys.map(k => { const f = flows.get(k); return {flow: k, label: keys.length > 1 ? f.rowLabel : '', stats: f.stats, known: f.known, zero: f.zero}; });
      if (plastic) for (const [rejectLabel, list, to] of REJECTS) if (to === key) {
        const mean = sumMeans(profile, list);
        rows.push({flow: null, label: 'Recycling rejects', title: rejectLabel, ids: list, stats: {mean, p5: null, p95: null}, known: finite(mean), zero: mean === 0, combined: true});
      }
      const h = rows.length > 1 ? 32 + MFA.rowH * rows.length : MFA.cardH;
      rows.forEach((r, i) => { r.cy = y + (rows.length > 1 ? 36 + MFA.rowH * i : h / 2); });
      boxes[key] = {key, label, colour, kind: 'destination', x: MFA.destX, y, w: MFA.destW, h, rows,
        known: rows.some(r => r.known), zero: rows.every(r => r.zero || !r.known) && rows.some(r => r.known)};
      y += h + MFA.gap;
    }
    const height = y - MFA.gap + MFA.top + 2;
    // Exit ports: drawn flows stacked down the right side, centred.
    const out = {}, inn = {};
    for (const [key, [stack, named]] of Object.entries(EXITS)) {
      const b = boxes[key], list = stack.map(k => flows.get(k)).filter(f => f.drawn);
      const total = list.reduce((a, f) => a + f.w, 0) + 3 * Math.max(0, list.length - 1);
      let at = b.y + b.h / 2 - total / 2;
      for (const f of list) { out[f.key] = {x: b.x + b.w, y: at + f.w / 2}; at += f.w + 3; }
      for (const [k, side] of Object.entries(named)) out[k] = side === 'top' ? {x: b.x + 40, y: b.y} : {x: side === 'bottom' && key === 'gen' ? b.x + 44 : b.x + b.w - 30, y: b.y + b.h};
    }
    for (const f of flows.values()) {
      const b = boxes[f.to];
      if (b.kind === 'destination') inn[f.key] = {x: b.x, y: b.rows.find(r => r.flow === f.key).cy};
      else if (f.key === 'disp_uncont') inn[f.key] = {x: b.x + 60, y: b.y};
      else inn[f.key] = {x: b.x, y: b.y + b.h / 2};
    }
    // Routes. Long leaks to the environment run in lanes beneath the boxes.
    const lane = boxes.disp.y + boxes.disp.h + 26, drop = boxes.uncont.x - 30;
    for (const f of flows.values()) {
      if (!f.drawn) continue;
      const a = out[f.key], b = inn[f.key];
      let pts;
      if (f.key === 'litter' || f.key === 'col_treat' || f.key === 'uncont_env') pts = [a, {x: a.x, y: b.y}, b];
      else if (f.key === 'disp_uncont') pts = [a, {x: b.x, y: a.y}, b];
      else if (f.key === 'col_env') pts = [a, {x: a.x + 56, y: lane, s: true}, {x: drop, y: lane}, {x: drop, y: b.y}, b];
      else if (f.key === 'uncol_env') pts = [a, {x: a.x + 80, y: b.y, s: true}, b];
      else pts = [a, {...b, s: true}];
      // Stop the line where the arrowhead starts.
      const last = pts[pts.length - 1], prev = pts[pts.length - 2], down = !last.s && prev.x === last.x;
      const len = Math.max(7, 5 + f.w * 0.35), half = Math.max(4, f.w / 2 + 2.5);
      pts[pts.length - 1] = down ? {...last, y: last.y - len} : {...last, x: last.x - len};
      f.d = pathD(pts);
      f.head = down ? `M${last.x},${last.y}L${last.x - half},${last.y - len}L${last.x + half},${last.y - len}Z` : `M${last.x},${last.y}L${last.x - len},${last.y - half}L${last.x - len},${last.y + half}Z`;
    }
    return {width: MFA.W, height, plastic, generated, flows: [...flows.values()], boxes};
  }

  function mfa(container, profile, options = {}) {
    const L = mfaLayout(profile, options.material);
    if (!L) { empty(container, 'The material flows are not available for this place.'); return; }
    const svg = d3.create('svg').attr('viewBox', `0 0 ${L.width} ${L.height + MFA.head}`).attr('class', 'mfa-chart').attr('role', 'img')
      .attr('aria-label', `Simplified material flows of ${L.plastic ? 'plastic' : 'municipal solid waste'} in ${options.name || 'this place'}, from generation to destinations ordered best to worst, with each flow’s mean and 5th to 95th percentile range. The table below lists every flow.`);
    svg.append('defs').append('filter').attr('id', 'mfa-shadow').attr('x', '-10%').attr('y', '-20%').attr('width', '120%').attr('height', '150%')
      .append('feDropShadow').attr('dx', 0).attr('dy', 1).attr('stdDeviation', 1.6).attr('flood-color', '#232a33').attr('flood-opacity', .09);
    const titleOf = f => f.known ? `${f.label}: ${mass3(f.stats.mean)} a year (mean); 5th to 95th percentile ${range3(f.stats) || 'unavailable'}` : `${f.label}: not in the published release`;
    // Thick lines first, so thinner ones cross over them on a white casing.
    // Header over the destination column; the drawing sits below it.
    svg.append('text').attr('x', MFA.destX + 2).attr('y', 14).attr('class', 'mfa-column-head').text('Destinations, best to worst ↓');
    const plot = svg.append('g').attr('transform', `translate(0,${MFA.head})`);
    const links = plot.append('g').attr('class', 'mfa-links');
    for (const f of L.flows.filter(f => f.drawn).sort((a, b) => b.w - a.w)) {
      const g = links.append('g').attr('class', `mfa-flow${f.known ? '' : ' is-unreleased'}${f.colour === COLOURS.uncollected ? ' is-pale' : ''}`);
      g.append('path').attr('d', f.d).attr('class', 'mfa-casing').attr('stroke-width', f.w + 5);
      g.append('path').attr('d', f.d).attr('class', 'mfa-line').attr('stroke', f.colour).attr('stroke-width', f.w).attr('stroke-dasharray', f.known ? null : '4 4');
      g.append('path').attr('d', f.head).attr('class', 'mfa-head').attr('fill', f.colour);
      g.append('title').text(titleOf(f));
    }
    const cards = plot.append('g').attr('class', 'mfa-boxes');
    const valueText = (t, x, stats, known, anchor, extra) => {
      const text = t.append('text').attr('x', x).attr('text-anchor', anchor);
      if (!known) { text.attr('class', 'mfa-missing').text('Not released'); return text; }
      text.append('tspan').attr('class', 'mfa-value').text(mass3(stats.mean));
      const r = extra || range3(stats);
      if (r) text.append('tspan').attr('class', 'mfa-range').attr('dx', 6).text(r);
      return text;
    };
    for (const b of Object.values(L.boxes)) {
      const g = cards.append('g').attr('transform', `translate(${b.x},${b.y})`)
        .attr('class', `mfa-card mfa-${b.kind}${b.zero ? ' is-zero' : ''}${b.known ? '' : ' is-unreleased'}`);
      // Destination tints: attributes for older browsers; styles.css mixes
      // --mfa-c with the surface so a theme can restyle them.
      const tint = b.colour ? d3.interpolateRgb('#ffffff', b.colour) : null;
      if (b.colour) g.style('--mfa-c', b.colour);
      g.append('rect').attr('width', b.w).attr('height', b.h).attr('rx', 8).attr('class', 'mfa-card-bg').attr('filter', 'url(#mfa-shadow)')
        .attr('fill', tint ? tint(.09) : null).attr('stroke', tint ? tint(.38) : null);
      if (b.colour) g.append('path').attr('class', 'mfa-accent').attr('fill', b.colour)
        .attr('d', `M4,1.07A8,8 0 0 0 0,8V${b.h - 8}A8,8 0 0 0 4,${b.h - 1.07}Z`);
      const x0 = b.colour ? 16 : 14;
      g.append('text').attr('x', x0).attr('y', 21).attr('class', 'mfa-name').text(b.label);
      if (b.kind !== 'destination') {
        valueText(g, x0, b.stats, b.known, 'start').attr('y', 40);
        g.append('title').text(b.kind === 'source' ? `Generated: ${mass3(b.stats.mean)} a year (mean); 5th to 95th percentile ${range3(b.stats) || 'unavailable'}` : titleOf(L.flows.find(f => f.key === INFLOW[b.key])));
        continue;
      }
      b.rows.forEach(r => {
        const ry = r.cy - b.y + 4;
        if (r.label) g.append('text').attr('x', x0).attr('y', ry).attr('class', 'mfa-row-label').text(r.label);
        valueText(g, b.w - 14, r.stats, r.known, 'end', r.combined ? 'sum of means' : '').attr('y', b.rows.length > 1 ? ry : 40)
          .classed('is-zero', r.zero).append('title').text(r.combined ? `${r.title}: sum of four released means; no range` : titleOf(L.flows.find(f => f.key === r.flow)));
      });
    }
    container.replaceChildren(svg.node());
    const name = key => (L.boxes[key] || {}).label;
    const rows = L.flows.map(f => ({id: f.id, label: f.label, from: name(f.from), to: name(f.to), stats: f.stats, combined: false}));
    for (const b of Object.values(L.boxes)) for (const r of b.rows || []) if (r.combined)
      rows.push({id: r.ids.join(' + '), label: r.title, from: L.boxes.recycle.label, to: b.label, stats: r.stats, combined: true});
    return rows;
  }

  // ---------- Plastic emissions by source (after Cottom et al. 2024, Fig. 4) ----------
  function hatch(defs, colour) {
    const id = 'hatch-' + colour.slice(1);
    if (!defs.select('#' + id).empty()) return `url(#${id})`;
    const p = defs.append('pattern').attr('id', id).attr('width', 6).attr('height', 6).attr('patternUnits', 'userSpaceOnUse').attr('patternTransform', 'rotate(45)');
    p.append('rect').attr('width', 6).attr('height', 6).attr('fill', '#fff');
    p.append('rect').attr('width', 3.2).attr('height', 6).attr('fill', colour);
    return `url(#${id})`;
  }
  // rows: [{name, note?, focus?, parts: [{source, kind: 'debris'|'burned', value}]}]
  function sources(container, rows, options = {}) {
    const unit = options.unit || 't/year', fmt = options.format || tonnes;
    const usable = rows.filter(r => r.parts.length && r.parts.every(p => finite(p.value)));
    if (!usable.length) { empty(container, 'The emissions by source are not available for this place.'); return; }
    const width = Math.max(320, container.clientWidth || 900), narrow = width < 640;
    const labelW = narrow ? 0 : 190, valueW = 86, rowH = narrow ? 52 : 40, top = 10, plotW = width - labelW - valueW - 12;
    const max = Math.max(...usable.map(r => r.parts.reduce((a, p) => a + p.value, 0))) || 1;
    const height = top + usable.length * rowH + 50;
    const svg = d3.create('svg').attr('viewBox', `0 0 ${width} ${height}`).attr('class', 'sources-chart').attr('role', 'img')
      .attr('aria-label', options.label || 'Plastic emissions by source. The table below lists every value.');
    const defs = svg.append('defs'), x = d3.scaleLinear().domain([0, max * 1.04]).range([labelW, labelW + plotW]);
    svg.append('g').attr('class', 'chart-grid').selectAll('line').data(x.ticks(narrow ? 3 : 5)).join('line')
      .attr('x1', d => x(d)).attr('x2', d => x(d)).attr('y1', top - 4).attr('y2', height - 42);
    svg.append('g').attr('class', 'chart-axis').selectAll('text').data(x.ticks(narrow ? 3 : 5)).join('text')
      .attr('x', d => x(d)).attr('y', height - 26).attr('text-anchor', 'middle').text(d => C().compact(d));
    svg.append('text').attr('class', 'chart-axis-title').attr('x', labelW + plotW / 2).attr('y', height - 6).attr('text-anchor', 'middle').text(unit);
    usable.forEach((r, i) => {
      const y = top + i * rowH + (narrow ? 18 : 6), g = svg.append('g').attr('class', r.focus ? 'source-row focus' : 'source-row');
      if (narrow) g.append('text').attr('x', 0).attr('y', y - 5).attr('class', 'chart-row-label').text(C().shortName(r.name));
      else g.append('text').attr('x', labelW - 10).attr('y', y + 15).attr('text-anchor', 'end').attr('class', 'chart-row-label').text(C().shortName(r.name));
      let at = 0;
      for (const p of r.parts) {
        const fill = p.kind === 'burned' ? hatch(defs, p.colour) : p.colour, w = x(at + p.value) - x(at);
        g.append('rect').attr('x', x(at)).attr('y', y).attr('width', Math.max(0, w)).attr('height', 22).attr('fill', fill).attr('stroke', p.kind === 'burned' ? p.colour : 'none').attr('stroke-width', .6)
          .append('title').text(`${r.name} · ${p.label} (${p.kind === 'burned' ? 'open burned' : 'released as debris'}): ${fmt(p.value)}`);
        at += p.value;
      }
      g.append('text').attr('x', x(at) + 6).attr('y', y + 15).attr('class', 'chart-value').text(fmt(at));
    });
    container.replaceChildren(svg.node());
  }
  function sourceLegend() {
    return '<ul class="chart-legend">' + C().SOURCES.map(s => `<li><i style="background:${s.colour}"></i>${esc(s.label)}</li>`).join('') +
      '<li class="legend-sep"><i class="swatch-solid"></i>Released as debris</li><li><i class="swatch-hatched"></i>Open burned</li></ul>';
  }

  // ---------- Nested donut: released as debris or open burned inside, sources outside ----------
  function donut(container, parts, options = {}) {
    const total = parts.reduce((a, p) => a + (finite(p.value) ? p.value : 0), 0);
    if (!(total > 0)) { empty(container, 'Unavailable'); return; }
    const size = options.size || 220, r = size / 2, svg = d3.create('svg').attr('viewBox', `0 0 ${size} ${size}`).attr('class', 'donut-chart').attr('role', 'img')
      .attr('aria-label', options.label || 'Shares of plastic emissions');
    const defs = svg.append('defs'), g = svg.append('g').attr('transform', `translate(${r},${r})`);
    const inner = [{label: 'Released as debris', value: parts.filter(p => p.kind === 'debris').reduce((a, p) => a + p.value, 0), colour: '#5d6670'},
      {label: 'Open burned', value: parts.filter(p => p.kind === 'burned').reduce((a, p) => a + p.value, 0), colour: '#5d6670', hatched: true}];
    const pie = d3.pie().sort(null).value(d => d.value);
    g.selectAll('path.inner').data(pie(inner)).join('path').attr('class', 'inner').attr('d', d3.arc().innerRadius(r * .34).outerRadius(r * .6)).attr('fill', d => d.data.hatched ? hatch(defs, d.data.colour) : d.data.colour).attr('stroke', d => d.data.hatched ? d.data.colour : '#fff')
      .append('title').text(d => `${d.data.label}: ${C().format(d.data.value / total * 100, 'pct')}%`);
    g.selectAll('path.outer').data(pie(parts)).join('path').attr('class', 'outer').attr('d', d3.arc().innerRadius(r * .64).outerRadius(r * .97))
      .attr('fill', d => d.data.kind === 'burned' ? hatch(defs, d.data.colour) : d.data.colour).attr('stroke', d => d.data.kind === 'burned' ? d.data.colour : '#fff').attr('stroke-width', .7)
      .append('title').text(d => `${d.data.label} (${d.data.kind === 'burned' ? 'open burned' : 'released as debris'}): ${C().format(d.data.value / total * 100, 'pct')}%`);
    g.append('text').attr('text-anchor', 'middle').attr('y', 5).attr('class', 'donut-centre').text(options.centre || '');
    container.replaceChildren(svg.node());
  }

  // Source parts for a place, from the release's process means.
  function sourceParts(profile, population, perPerson) {
    const parts = [];
    for (const s of C().SOURCES) for (const kind of ['debris', 'burned']) {
      const ids = s.mass[kind]; if (!ids.length) continue;
      let value = sumMeans(profile, ids);
      if (perPerson) value = finite(value) && finite(population) && population > 0 ? value * 1000 / population : null;
      parts.push({source: s.id, label: s.label, colour: s.colour, kind, value});
    }
    return parts;
  }

  const api = {stat, sumMeans, tonnes, mass3, range3, emissionMix, wasteFates, share, WASTE_FATES, sankey, mfa, mfaLayout, sources, sourceLegend, donut, sourceParts, COLOURS, SANKEY, MSW_FLOWS, PLASTIC_FLOWS, DESTINATIONS};
  if (typeof window !== 'undefined') window.SPOTCharts = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
