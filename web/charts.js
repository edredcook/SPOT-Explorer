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
    const split = [{label: 'Debris', value: outputs.plas_debris_em_pct_em, colour: COLOURS.debris}, {label: 'Openly burned', value: outputs.plas_burn_em_pct_em, colour: COLOURS.burned}];
    const sources = S.map(s => ({label: s.label, value: pick(s.id === 'recycling' ? 'plas_recy_em_pct_em' : s.total + '_pct_em'), colour: s.colour}));
    return '<p class="mini-title">Debris and burning, % of plastic emissions</p>' + bar(split) +
      '<p class="mini-title">By source, % of plastic emissions</p>' + bar(sources, true);
  }

  // ---------- Sankey of municipal solid waste ----------
  const SANKEY = [
    {id: 'P1', label: 'MSW generated', colour: COLOURS.ink},
    {id: 'P2', parent: 'P1', label: 'Uncollected litter', colour: COLOURS.debris, end: 'Released as debris'},
    {id: 'P4', parent: 'P1', label: 'Uncollected waste', colour: COLOURS.uncollected},
    {id: 'P5', parent: 'P1', label: 'Collected', colour: COLOURS.collected},
    {id: 'P20', parent: 'P4', label: 'Left unburned', colour: COLOURS.debris, end: 'Released as debris'},
    {id: 'P21', parent: 'P4', label: 'Openly burned', colour: COLOURS.burned, end: 'Openly burned'},
    {id: 'P6', parent: 'P5', label: 'Lost from collection', colour: COLOURS.debris, end: 'Released as debris'},
    {id: 'P8', parent: 'P5', label: 'Sent to disposal', colour: COLOURS.collected},
    {id: 'P9', parent: 'P5', label: 'Sent to treatment or recovery', colour: COLOURS.recovered},
    {id: 'P11', parent: 'P8', label: 'Controlled disposal', colour: COLOURS.managed, end: 'Managed'},
    {id: 'P16', parent: 'P8', label: 'Uncontrolled, not burned', colour: COLOURS.uncontrolled},
    {id: 'P17', parent: 'P8', label: 'Uncontrolled, openly burned', colour: COLOURS.burned, end: 'Openly burned'},
    {id: 'P12i', parent: 'P9', label: 'Composting and AD', colour: COLOURS.recovered, end: 'Managed'},
    {id: 'P12ii', parent: 'P9', label: 'Incineration', colour: COLOURS.recovered, end: 'Managed'},
    {id: 'P14', parent: 'P9', label: 'Informal recycling collection', colour: COLOURS.recovered, end: 'Managed'},
    {id: 'P15', parent: 'P9', label: 'Formal recycling collection', colour: COLOURS.recovered, end: 'Managed'},
    {id: 'P18', parent: 'P16', label: 'Retained at the site', colour: COLOURS.uncontrolled, end: 'Retained at uncontrolled sites'},
    {id: 'P19', parent: 'P16', label: 'Released from the site', colour: COLOURS.debris, end: 'Released as debris'},
  ];
  const FATES = [['Managed', COLOURS.recovered], ['Retained at uncontrolled sites', COLOURS.uncontrolled], ['Openly burned', COLOURS.burned], ['Released as debris', COLOURS.debris]];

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
    labelG.append('text').attr('x', left).attr('y', 12).attr('class', 'sankey-stage').text('Generation');
    ['Collection', 'First destination', 'Treatment and disposal', 'Uncontrolled sites'].forEach((label, i) =>
      labelG.append('text').attr('x', left + (i + 1) * step).attr('y', 12).attr('class', 'sankey-stage').text(narrow ? '' : label));
    container.replaceChildren(svg.node());
    const legend = document.createElement('ul'); legend.className = 'chart-legend';
    legend.innerHTML = FATES.map(([label, colour]) => `<li><i style="background:${colour}"></i>${esc(label)}</li>`).join('') +
      `<li><i style="background:${COLOURS.collected}"></i>Collected, in transit</li><li><i style="background:${COLOURS.uncollected}"></i>Uncollected</li>`;
    container.prepend(legend);
    return nodes.map(n => ({id: n.id, label: n.label, stats: n.s, share: n.s.mean / total * 100}));
  }

  // ---------- Simplified material flow analysis ----------
  // Fixed layout: environmental sinks along the top, managed fates on the
  // right. Each flow: [process id(s), from, to, label, route, [sx, sy], [tx, ty], [label x, y]].
  const BOX_H = 46;
  const BOX = {
    gen: {x: 10, y: 290, w: 140, label: 'Generation'},
    uncol: {x: 180, y: 150, w: 130, label: 'Uncollected'},
    col: {x: 200, y: 420, w: 140, label: 'Collection'},
    disp: {x: 430, y: 340, w: 140, label: 'Disposal'},
    treat: {x: 430, y: 520, w: 170, label: 'Treatment and recovery'},
    uncont: {x: 650, y: 250, w: 170, label: 'Uncontrolled disposal'},
    env: {x: 360, y: 10, w: 230, label: 'Land and water (debris)', sink: true},
    burn: {x: 700, y: 10, w: 200, label: 'Open burning', sink: true},
    retained: {x: 940, y: 250, w: 180, label: 'Retained at the site', sink: true},
    controlled: {x: 940, y: 360, w: 180, label: 'Controlled disposal', sink: true},
    compost: {x: 940, y: 445, w: 180, label: 'Composting and AD', sink: true},
    incin: {x: 940, y: 505, w: 180, label: 'Incineration', sink: true},
    recycle: {x: 940, y: 565, w: 180, label: 'Recycling', sink: true},
  };
  const ROUTES = [
    ['litter', 'gen', 'env', 'Litter', 'upRight', [60, 290], [360, 30], [100, 120]],
    ['uncollected', 'gen', 'uncol', 'Uncollected', 'h', [150, 302], [180, 173], [165, 236]],
    ['collected', 'gen', 'col', 'Collected', 'h', [150, 324], [200, 443], [175, 380]],
    ['uncol_env', 'uncol', 'env', 'Left unburned', 'v', [260, 150], [470, 56], [365, 103]],
    ['uncol_burn', 'uncol', 'burn', 'Openly burned', 'elbowUp', [310, 173], [760, 56], [540, 173]],
    ['col_env', 'col', 'env', 'Collection losses', 'v', [320, 420], [390, 56], [355, 300]],
    ['col_disp', 'col', 'disp', 'To disposal', 'h', [340, 433], [430, 363], [450, 425]],
    ['col_treat', 'col', 'treat', 'To treatment or recovery', 'h', [340, 455], [430, 543], [290, 505]],
    ['disp_uncont', 'disp', 'uncont', 'Uncontrolled', 'h', [570, 352], [650, 273], [610, 318]],
    ['disp_cont', 'disp', 'controlled', 'Controlled', 'h', [570, 375], [940, 383], [760, 400]],
    ['uncont_burn', 'uncont', 'burn', 'Openly burned', 'v', [790, 250], [830, 56], [850, 150]],
    ['uncont_env', 'uncont', 'env', 'Released', 'v', [680, 250], [560, 56], [620, 120]],
    ['uncont_ret', 'uncont', 'retained', 'Retained', 'h', [820, 273], [940, 273], [875, 310]],
    ['compost', 'treat', 'compost', 'Composting, AD', 'h', [600, 530], [940, 468], [770, 478]],
    ['incin', 'treat', 'incin', 'Incineration', 'h', [600, 543], [940, 528], [770, 530]],
    ['informal', 'treat', 'recycle', 'Informal recycling', 'h', [600, 553], [940, 582], [770, 580]],
    ['formal', 'treat', 'recycle', 'Formal recycling', 'h', [600, 560], [940, 594], [770, 612]],
  ];
  const MSW_IDS = {litter: 'P2', uncollected: 'P4', collected: 'P5', uncol_env: 'P20', uncol_burn: 'P21', col_env: 'P6', col_disp: 'P8', col_treat: 'P9',
    disp_uncont: 'P10', disp_cont: 'P11', uncont_burn: 'P17', uncont_env: 'P19', uncont_ret: 'P18', compost: 'P12i', incin: 'P12ii', informal: 'P14', formal: 'P15'};
  // Plastic: the release publishes the plastic flows that leave the system and
  // plastic collected for recycling; the other plastic flows are not released.
  const PLASTIC_IDS = {litter: 'P2a', uncol_env: 'P20a', uncol_burn: 'P21a', col_env: 'P6a', uncont_burn: 'P17a', uncont_env: 'P19a', informal: 'P14a', formal: 'P15a'};
  const REJECTS = [['Sorting rejects released', ['P31aa', 'P31ab', 'P33aa', 'P33ab'], 'debris'], ['Sorting rejects openly burned', ['P30aa', 'P30ab', 'P32aa', 'P32ab'], 'burned']];
  const MSW_FLOWS = ROUTES.map(r => [MSW_IDS[r[0]], r[1], r[2], r[3]]);
  const PLASTIC_FLOWS = ROUTES.map(r => [PLASTIC_IDS[r[0]] || null, r[1], r[2], r[3]]);

  function route(type, [sx, sy], [tx, ty], cut) {
    if (type === 'h') { const ex = tx - cut, mx = (sx + ex) / 2; return {d: `M${sx},${sy}C${mx},${sy} ${mx},${ty} ${ex},${ty}`, tip: [tx, ty], dir: 'right'}; }
    if (type === 'v') { const ey = ty + cut, my = (sy + ey) / 2; return {d: `M${sx},${sy}C${sx},${my} ${tx},${my} ${tx},${ey}`, tip: [tx, ty], dir: 'up'}; }
    if (type === 'elbowUp') { const ey = ty + cut; return {d: `M${sx},${sy}C${tx},${sy} ${tx},${sy} ${tx},${ey}`, tip: [tx, ty], dir: 'up'}; }
    const ex = tx - cut; return {d: `M${sx},${sy}C${sx},${ty} ${sx},${ty} ${ex},${ty}`, tip: [tx, ty], dir: 'right'};
  }
  function arrowHead([x, y], dir, length, half) {
    return dir === 'up' ? `M${x},${y}L${x - half},${y + length}L${x + half},${y + length}Z` : `M${x},${y}L${x - length},${y - half}L${x - length},${y + half}Z`;
  }
  function mfa(container, profile, options = {}) {
    const plastic = options.material === 'plastic', ids = plastic ? PLASTIC_IDS : MSW_IDS;
    const generated = stat(profile, 'processes', plastic ? 'P1a' : 'P1');
    if (!finite(generated.mean) || !(generated.mean > 0)) { empty(container, 'The material flows are not available for this place.'); return; }
    const W = 1130, H = plastic ? 690 : 640;
    const svg = d3.create('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'mfa-chart').attr('role', 'img')
      .attr('aria-label', `Simplified material flows of ${plastic ? 'plastic' : 'municipal solid waste'} in ${options.name || 'this place'}, with each flow’s mean and 5th to 95th percentile range. The table below lists every flow.`);
    const links = svg.append('g'), boxes = svg.append('g'), labels = svg.append('g'), rows = [];
    for (const [key, from, to, label, type, source, target, at] of ROUTES) {
      const id = ids[key] || null, st = id ? stat(profile, 'processes', id) : null, known = st && finite(st.mean);
      const w = known ? Math.max(1.6, Math.min(22, 22 * Math.sqrt(Math.max(0, st.mean) / generated.mean))) : 1.4;
      const length = Math.max(8, w * .55 + 6), half = Math.max(5, w * .8), p = route(type, source, target, length);
      const colour = !known ? '#c4c9cf' : to === 'env' ? COLOURS.debris : to === 'burn' ? COLOURS.burned : to === 'retained' || to === 'uncont' ? '#d4ad12' : ['compost', 'incin', 'recycle', 'treat'].includes(to) ? COLOURS.recovered : to === 'controlled' ? COLOURS.managed : COLOURS.collected;
      const title = known ? `${label}: ${tonnes(st.mean)} a year (mean); 5th to 95th percentile ${range(st)}` : `${label}: not in the published release`;
      links.append('path').attr('d', p.d).attr('fill', 'none').attr('stroke', colour).attr('stroke-opacity', known ? .6 : 1).attr('stroke-width', w)
        .attr('stroke-dasharray', known ? null : '4 4').append('title').text(title);
      links.append('path').attr('d', arrowHead(p.tip, p.dir, length, half)).attr('fill', known ? colour : '#aab0b7').append('title').text(title);
      const line1 = known ? `${label}: ${tonnes(st.mean)}` : `${label}: not released`, line2 = known && finite(st.p5) ? `${tonnes(st.p5)} to ${tonnes(st.p95)}` : '';
      const wide = Math.max(line1.length * 5.9, line2.length * 5.3) + 10, g = labels.append('g').attr('transform', `translate(${at[0]},${at[1]})`);
      g.append('rect').attr('x', -wide / 2).attr('y', -11).attr('width', wide).attr('height', line2 ? 27 : 16).attr('rx', 3).attr('class', 'mfa-label-bg');
      g.append('text').attr('text-anchor', 'middle').attr('y', 1).attr('class', known ? 'mfa-flow-name' : 'mfa-flow-missing').text(line1);
      if (line2) g.append('text').attr('text-anchor', 'middle').attr('y', 13).attr('class', 'mfa-flow-range').text(line2);
      rows.push({id, label, from: BOX[from].label, to: BOX[to].label, stats: st, combined: false});
    }
    for (const [key, b] of Object.entries(BOX)) {
      const g = boxes.append('g').attr('transform', `translate(${b.x},${b.y})`);
      g.append('rect').attr('width', b.w).attr('height', BOX_H).attr('rx', b.sink ? 23 : 6).attr('class', b.sink ? 'mfa-sink' : 'mfa-box');
      g.append('text').attr('x', b.w / 2).attr('y', key === 'gen' ? 20 : 28).attr('text-anchor', 'middle').attr('class', 'mfa-box-label').text(b.label);
      if (key === 'gen') g.append('text').attr('x', b.w / 2).attr('y', 36).attr('text-anchor', 'middle').attr('class', 'mfa-flow-range').text(tonnes(generated.mean) + ' a year');
    }
    if (plastic) REJECTS.forEach(([label, list, kind], i) => {
      const mean = sumMeans(profile, list), y = 632 + i * 22;
      labels.append('circle').attr('cx', BOX.recycle.x + 8).attr('cy', y - 4).attr('r', 5).attr('fill', kind === 'debris' ? COLOURS.debris : COLOURS.burned);
      labels.append('text').attr('x', BOX.recycle.x + 18).attr('y', y).attr('class', 'mfa-flow-name').text(`${label}: ${tonnes(mean)}`)
        .append('title').text(`${label}: sum of four released means; no range`);
      rows.push({id: list.join(' + '), label, from: BOX.recycle.label, to: kind === 'debris' ? BOX.env.label : BOX.burn.label, stats: {mean, p5: null, p95: null}, combined: true});
    });
    container.replaceChildren(svg.node());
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
          .append('title').text(`${r.name} · ${p.label} (${p.kind === 'burned' ? 'openly burned' : 'debris'}): ${fmt(p.value)}`);
        at += p.value;
      }
      g.append('text').attr('x', x(at) + 6).attr('y', y + 15).attr('class', 'chart-value').text(fmt(at));
    });
    container.replaceChildren(svg.node());
  }
  function sourceLegend() {
    return '<ul class="chart-legend">' + C().SOURCES.map(s => `<li><i style="background:${s.colour}"></i>${esc(s.label)}</li>`).join('') +
      '<li class="legend-sep"><i class="swatch-solid"></i>Debris</li><li><i class="swatch-hatched"></i>Openly burned</li></ul>';
  }

  // ---------- Nested donut: debris and burning inside, sources outside ----------
  function donut(container, parts, options = {}) {
    const total = parts.reduce((a, p) => a + (finite(p.value) ? p.value : 0), 0);
    if (!(total > 0)) { empty(container, 'Unavailable'); return; }
    const size = options.size || 220, r = size / 2, svg = d3.create('svg').attr('viewBox', `0 0 ${size} ${size}`).attr('class', 'donut-chart').attr('role', 'img')
      .attr('aria-label', options.label || 'Shares of plastic emissions');
    const defs = svg.append('defs'), g = svg.append('g').attr('transform', `translate(${r},${r})`);
    const inner = [{label: 'Debris', value: parts.filter(p => p.kind === 'debris').reduce((a, p) => a + p.value, 0), colour: '#5d6670'},
      {label: 'Openly burned', value: parts.filter(p => p.kind === 'burned').reduce((a, p) => a + p.value, 0), colour: '#5d6670', hatched: true}];
    const pie = d3.pie().sort(null).value(d => d.value);
    g.selectAll('path.inner').data(pie(inner)).join('path').attr('class', 'inner').attr('d', d3.arc().innerRadius(r * .34).outerRadius(r * .6)).attr('fill', d => d.data.hatched ? hatch(defs, d.data.colour) : d.data.colour).attr('stroke', d => d.data.hatched ? d.data.colour : '#fff')
      .append('title').text(d => `${d.data.label}: ${C().format(d.data.value / total * 100, 'pct')}%`);
    g.selectAll('path.outer').data(pie(parts)).join('path').attr('class', 'outer').attr('d', d3.arc().innerRadius(r * .64).outerRadius(r * .97))
      .attr('fill', d => d.data.kind === 'burned' ? hatch(defs, d.data.colour) : d.data.colour).attr('stroke', d => d.data.kind === 'burned' ? d.data.colour : '#fff').attr('stroke-width', .7)
      .append('title').text(d => `${d.data.label} (${d.data.kind === 'burned' ? 'openly burned' : 'debris'}): ${C().format(d.data.value / total * 100, 'pct')}%`);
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

  const api = {stat, sumMeans, tonnes, emissionMix, sankey, mfa, sources, sourceLegend, donut, sourceParts, COLOURS, SANKEY, MSW_FLOWS, PLASTIC_FLOWS};
  if (typeof window !== 'undefined') window.SPOTCharts = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
