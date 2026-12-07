'use strict';
// The Compare tab (it was called Relationships): one released output against another across countries, using means.
// Laid out as the Maps tab is (Ed, 7 Dec 2026): the choices in the left pane, the chart in a frame with its key along
// the foot, the Save bar under the frame.
(function () {
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  // Income groups in the Nature paper's colours (catalog.js).
  const INCOME_COLOURS = window.SPOTCatalog.INCOME_COLOURS;
  const REGION_COLOURS = {Africa: '#F8941C', Americas: '#B84C97', Asia: '#58A9DC', Europe: '#5D9844', Oceania: '#698DBF'};
  // The comparisons offered as tiles, as the Maps tab offers its map styles; tile is the tile's short name.
  const PRESETS = {
    generation: {label: 'Generated and emitted per person', tile: 'Waste and emissions', x: ['plastic', 'per_person'], y: ['plas_em', 'per_person'], logX: true, logY: true},
    coverage: {label: 'Collection and emissions', tile: 'Collection and emissions', x: ['coverage', 'pct_gen'], y: ['plas_em', 'per_person'], logX: false, logY: true},
    mix: {label: 'Released as debris vs open burned', tile: 'Debris and burning', x: ['debris', 'per_person'], y: ['burned', 'per_person'], logX: true, logY: true},
    scale: {label: 'Total and per person emissions', tile: 'Total and per person', x: ['plas_em', 'mass'], y: ['plas_em', 'per_person'], logX: true, logY: true},
  };
  // Each tile's little picture: a few circles in the income groups' colours, laid out as that comparison tends to fall.
  const TILE_DOTS = {
    generation: [[6, 18, 0], [10, 14, 0], [13, 11, 1], [17, 9, 1], [20, 12, 2], [22, 20, 3], [24, 23, 3]],
    coverage: [[6, 8, 0], [10, 10, 0], [13, 9, 1], [17, 13, 1], [20, 16, 2], [23, 20, 3], [25, 23, 3]],
    mix: [[6, 22, 3], [9, 19, 3], [13, 16, 2], [16, 13, 1], [20, 10, 1], [23, 8, 0], [25, 6, 0]],
    scale: [[6, 20, 3], [9, 9, 0], [13, 15, 1], [16, 7, 1], [19, 18, 2], [22, 11, 0], [25, 21, 3]],
  };
  const tilePic = k => '<rect x="2" y="3" width="26" height="24" rx="4" fill="#e9edf1"/><path d="M4.5 5v19.5H27" fill="none" stroke="#8a97a6" stroke-width="1.2"/>' +
    TILE_DOTS[k].map(([x, y, i]) => `<circle cx="${x + 1}" cy="${y}" r="2.3" fill="${INCOME_COLOURS[['LIC', 'LMC', 'UMC', 'HIC'][i]]}" stroke="#fff" stroke-width=".8"/>`).join('');
  async function json(url) {
    const response = await fetch(url, {headers: {Accept: 'application/json'}});
    if (!response.ok) throw Error('Country values could not be loaded.');
    return response.json();
  }
  // What the chart opens on, and what Reset chart goes back to.
  const START = {preset: 'generation', colour: 'income', size: 'equal', region: 'all', income: 'all'};
  const KEY_NAMES = {income: 'Income group', region: 'UN region', wb_region: 'World Bank region'};
  const SWAP_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16M3.5 7.5 7 4l3.5 3.5M17 20V4M13.5 16.5 17 20l3.5-3.5"/></svg>';
  const RESET_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.6 13.2A7.5 7.5 0 1 0 6.8 6.6L4.5 8.9"/><path d="M4.5 4.4v4.5H9"/></svg>';
  const INFO_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M12 11v6M12 7.2v.1"/></svg>';

  function create(options) {
    const C = window.SPOTCatalog, root = document.getElementById('relationships-panel');
    const release = options.release || {};
    const preset = key => ({preset: key, x: [...PRESETS[key].x], y: [...PRESETS[key].y], logX: PRESETS[key].logX, logY: PRESETS[key].logY});
    const s = {...START, ...preset(START.preset), selected: null, rows: [], revision: 0};
    const cache = new Map();
    // The pane: the comparison, then its two measures in a panel as the Maps tab's Two measures style has them, then the
    // less-used options folded away; Definitions and methods at the foot. The chart's title, frame, key and Save bar on
    // the right. No lines of explanation (Ed, 6 Dec 2026): the menus, axes and key say what the chart shows.
    root.innerHTML = `
      <aside class="analysis-controls rel-pane" aria-label="Chart choices">
        <section class="control-group">
          <h2 class="control-heading" id="rel-preset-heading">Comparison</h2>
          <div class="map-style-tiles" role="radiogroup" aria-labelledby="rel-preset-heading">${Object.entries(PRESETS).map(([k, p]) =>
            `<label class="map-style-tile" title="${esc(p.label)}"><input type="radio" name="rel-preset" value="${k}"><svg class="map-style-ic" viewBox="0 0 30 30" aria-hidden="true">${tilePic(k)}</svg><span>${esc(p.tile)}</span></label>`).join('')}</div>
          <div class="map-style-panel rel-axes" role="group" aria-label="Measures">
            <div class="map-style-field"><label for="rel-x-output">Across (left to right)</label><select id="rel-x-output"></select><select id="rel-x-unit" aria-label="Across unit"></select></div>
            <div class="map-style-field"><label for="rel-y-output">Up (bottom to top)</label><select id="rel-y-output"></select><select id="rel-y-unit" aria-label="Up unit"></select></div>
            <button type="button" class="map-style-swap" id="rel-swap">${SWAP_ICON}Swap across and up</button>
          </div>
        </section>
        <details class="rel-more control-group">
          <summary class="control-heading">More options</summary>
          <div class="map-style-panel">
            <div class="map-style-field"><label for="rel-colour">Colour</label><select id="rel-colour"><option value="income">Income group</option><option value="region">UN region</option><option value="wb_region">World Bank region</option></select></div>
            <div class="map-style-field"><label for="rel-size">Circle size</label><select id="rel-size"><option value="equal">All the same</option><option value="plas_em">Plastic emissions</option><option value="population">Population</option></select></div>
            <div class="map-style-field"><label for="rel-region">Region</label><select id="rel-region"><option value="all">All regions</option></select></div>
            <div class="map-style-field"><label for="rel-income">Income group</label><select id="rel-income"><option value="all">All income groups</option></select></div>
            <div class="map-style-field"><label for="rel-find">Find a country</label><select id="rel-find"><option value="">Choose…</option></select></div>
            <label class="check"><input type="checkbox" id="rel-log-x" checked> Log scale across</label>
            <label class="check"><input type="checkbox" id="rel-log-y" checked> Log scale up</label>
          </div>
        </details>
        <div class="control-foot">
          <button type="button" data-open-methods data-methods-section="definitions" class="definitions-button">${INFO_ICON}Definitions and methods</button>
        </div>
      </aside>
      <div class="analysis-view rel-main">
        <div class="plot-heading rel-heading">
          <h1 id="rel-title">Plastic emissions against plastic waste generated</h1>
          <button id="rel-reset" type="button" class="map-reset-all" title="Reset all choices: plastic emissions against plastic waste generated, per person">${RESET_ICON}Reset chart</button>
        </div>
        <div id="rel-status" class="map-status" role="status" aria-live="polite">Loading…</div>
        <div class="rel-stage" id="rel-stage">
          <div class="rel-plot" id="rel-plot" aria-busy="true"><div id="rel-tooltip" class="rel-tooltip" role="tooltip" hidden></div></div>
          <div class="rel-key" id="rel-legend"></div>
        </div>
        <a id="rel-csv" href="#" hidden></a>
      </div>`;
    const $ = id => root.querySelector('#' + id), plot = $('rel-plot'), tip = $('rel-tooltip');

    function fillOutputs(select) {
      select.replaceChildren();
      for (const group of C.GROUPS) { const og = document.createElement('optgroup'); og.label = group.label; group.outputs.forEach(o => og.append(new Option(o.label, o.id))); select.append(og); }
    }
    // Per person (kg/person/day) is Per person (kg/day) here, so it fits the pane; the axis gives the unit in full.
    const unitText = spec => spec.kind === 'rate' && /^kg\/person\//.test(spec.suffix) ? `${spec.label} (kg/${spec.suffix.split('/')[2]})${spec.calculated ? ', calculated' : ''}` : C.unitLabel(spec);
    function fillUnits(select, axis) {
      select.replaceChildren();
      for (const spec of C.unitsFor(axis[0], 'national')) { const o = new Option(spec.missing ? spec.label + ' (not in the release)' : unitText(spec), spec.unit); o.disabled = !spec.available; select.append(o); }
      const chosen = C.resolve(axis[0], axis[1], 'national'); if (chosen) { select.value = chosen.unit; axis[1] = chosen.unit; }
    }
    // A comparison that matches the axes is shown as chosen, so a swap back, or choosing its measures by hand, finds it.
    const same = (a, b) => a[0] === b[0] && a[1] === b[1];
    const matching = () => Object.keys(PRESETS).find(k => same(PRESETS[k].x, s.x) && same(PRESETS[k].y, s.y)) || 'custom';
    function syncControls() {
      $('rel-x-output').value = s.x[0]; $('rel-y-output').value = s.y[0]; fillUnits($('rel-x-unit'), s.x); fillUnits($('rel-y-unit'), s.y);
      $('rel-log-x').checked = s.logX; $('rel-log-y').checked = s.logY; s.preset = matching();
      // a tile is on while the axes are its comparison's; choosing other measures leaves none on, as the menus say what is shown
      root.querySelectorAll('input[name="rel-preset"]').forEach(input => { input.checked = input.value === s.preset; input.closest('.map-style-tile').classList.toggle('is-on', input.checked); });
      for (const k of ['colour', 'size', 'region', 'income']) $('rel-' + k).value = s[k];
      $('rel-title').textContent = `${C.output(s.y[0]).label} against ${lowerFirst(C.output(s.x[0]).label)}`;
    }
    fillOutputs($('rel-x-output')); fillOutputs($('rel-y-output'));
    const entities = options.entities;
    C.fillRegionFilter($('rel-region'), entities);
    ['LIC', 'LMC', 'UMC', 'HIC'].forEach(k => $('rel-income').append(new Option(C.INCOME[k], k)));
    [...entities].sort((a, b) => a.name.localeCompare(b.name, 'en')).forEach(e => $('rel-find').append(new Option(e.name, e.id)));
    syncControls();
    root.querySelectorAll('input[name="rel-preset"]').forEach(input => input.addEventListener('change', () => { Object.assign(s, preset(input.value)); syncControls(); refresh(); }));
    const logFor = axis => { const spec = C.resolve(s[axis][0], s[axis][1], 'national'); if (spec) s[axis === 'x' ? 'logX' : 'logY'] = spec.kind !== 'pct'; };
    for (const axis of ['x', 'y']) {
      $(`rel-${axis}-output`).addEventListener('change', () => { s[axis][0] = $(`rel-${axis}-output`).value; logFor(axis); syncControls(); refresh(); });
      $(`rel-${axis}-unit`).addEventListener('change', () => { s[axis][1] = $(`rel-${axis}-unit`).value; logFor(axis); syncControls(); refresh(); });
    }
    $('rel-swap').addEventListener('click', () => { [s.x, s.y, s.logX, s.logY] = [s.y, s.x, s.logY, s.logX]; syncControls(); refresh(); });
    $('rel-reset').addEventListener('click', () => { Object.assign(s, START, preset(START.preset)); $('rel-find').value = ''; syncControls(); refresh(); });
    $('rel-log-x').addEventListener('change', () => { s.logX = $('rel-log-x').checked; draw(); });
    $('rel-log-y').addEventListener('change', () => { s.logY = $('rel-log-y').checked; draw(); });
    ['colour', 'size', 'region', 'income'].forEach(k => $('rel-' + k).addEventListener('change', () => { s[k] = $('rel-' + k).value; k === 'size' ? refresh() : draw(); }));
    $('rel-find').addEventListener('change', () => { const id = $('rel-find').value; if (id) choose(id); });

    function load(spec) {
      const metric = C.source(spec), url = '/api/values?' + new URLSearchParams({level: 'national', family: metric.family, metric: metric.id});
      if (!cache.has(url)) cache.set(url, json(url).catch(e => { cache.delete(url); throw e; }));
      return cache.get(url);
    }
    async function refresh() {
      const revision = ++s.revision, xs = C.resolve(s.x[0], s.x[1], 'national'), ys = C.resolve(s.y[0], s.y[1], 'national');
      if (!xs || !ys) return;
      plot.setAttribute('aria-busy', 'true');
      try {
        const [xp, yp, sp] = await Promise.all([load(xs), load(ys), s.size === 'plas_em' ? load(C.resolve('plas_em', 'mass', 'national')) : null]);
        if (revision !== s.revision) return;
        const yBy = new Map(yp.rows.map(r => [r.id, r])), sBy = sp ? new Map(sp.rows.map(r => [r.id, r.v.mean])) : null;
        s.xs = xs; s.ys = ys;
        s.rows = xp.rows.map(r => ({id: r.id, name: r.name, income: r.income, region: r.region, wb_region: r.wb_region, population: r.population,
          x: C.statistics(r.v, xs, r.population).mean, y: C.statistics(yBy.get(r.id)?.v, ys, r.population).mean,
          size: s.size === 'population' ? r.population : sBy ? sBy.get(r.id) : null}));
        $('rel-status').textContent = '';
        draw();
      } catch (error) {
        if (revision !== s.revision) return;
        $('rel-status').textContent = error.message; $('rel-status').classList.add('error'); plot.setAttribute('aria-busy', 'false');
      }
    }
    const colourOf = r => (s.colour === 'income' ? INCOME_COLOURS[r.income] : s.colour === 'wb_region' ? C.WB_COLOURS[r.wb_region] : REGION_COLOURS[r.region]) || '#9aa3ad';
    const axisName = (axis, spec) => C.output(axis[0]).label + ' (' + (spec.kind === 'pct' ? spec.label : spec.suffix) + (spec.calculated ? ', calculated' : '') + ')';
    // The key along the foot of the frame, as on the Maps tab: what the colours show, then what the circles' size shows.
    function key() {
      const keys = s.colour === 'income' ? Object.keys(INCOME_COLOURS).map(k => [C.INCOME[k], INCOME_COLOURS[k]]) : s.colour === 'wb_region' ? Object.entries(C.WB_COLOURS) : Object.entries(REGION_COLOURS);
      const sized = s.size === 'equal' ? '' : `<p class="rel-key-size"><span class="rel-key-name">Circle area</span>${s.size === 'population' ? 'Population' : 'Plastic emissions'}</p>`;
      $('rel-legend').innerHTML = `<p class="rel-key-name">${esc(KEY_NAMES[s.colour])}</p><ul class="rel-key-list">${keys.map(([label, colour]) => `<li><i style="background:${colour}"></i>${esc(label)}</li>`).join('')}</ul>${sized}`;
    }
    function draw() {
      if (!s.xs || root.closest('[hidden]')) return;
      $('rel-status').classList.remove('error');
      key();
      const inRegion = C.regionFilter(s.region);
      const filtered = s.rows.filter(r => inRegion(r) && (s.income === 'all' || r.income === s.income));
      const shown = filtered.filter(r => finite(r.x) && finite(r.y) && (!s.logX || r.x > 0) && (!s.logY || r.y > 0));
      // The chart fills its frame (the frame fills the page on a wide screen, and keeps a shape of its own on a phone).
      const width = Math.max(260, Math.floor(plot.clientWidth)), height = Math.max(220, Math.floor(plot.clientHeight));
      const left = 64, right = 22, top = 18, bottom = 54;
      tip.hidden = true; plot.querySelector('svg')?.remove();
      const svg = d3.select(plot).insert('svg', ':first-child').attr('viewBox', `0 0 ${width} ${height}`).attr('width', width).attr('height', height).attr('role', 'img')
        .attr('aria-label', `${axisName(s.x, s.xs)} across, ${axisName(s.y, s.ys)} up, means for ${shown.length} of ${filtered.length} countries and territories.`);
      table(filtered);
      if (!shown.length) { svg.append('text').attr('class', 'rel-empty').attr('x', width / 2).attr('y', height / 2).attr('text-anchor', 'middle').text('No values to show for these choices'); plot.setAttribute('aria-busy', 'false'); return; }
      const scale = (values, log, range) => {
        let lo = d3.min(values), hi = d3.max(values);
        if (log) { if (lo === hi) { lo /= 2; hi *= 2; } return d3.scaleLog().domain([lo / 1.4, hi * 1.4]).range(range); }
        if (lo === hi) hi = lo + 1;
        return d3.scaleLinear().domain([Math.min(0, lo), hi * 1.05]).nice().range(range);
      };
      const x = scale(shown.map(r => r.x), s.logX, [left, width - right]), y = scale(shown.map(r => r.y), s.logY, [height - bottom, top]);
      const ticks = (sc, log, n) => log ? sc.ticks(n).filter(t => [1, 2, 5].includes(Math.round(t / 10 ** Math.floor(Math.log10(t))))) : sc.ticks(n);
      const xt = ticks(x, s.logX, Math.max(3, Math.floor(width / 110))), yt = ticks(y, s.logY, Math.max(3, Math.floor(height / 70)));
      svg.append('g').attr('class', 'chart-grid').selectAll('line').data(yt).join('line').attr('x1', left).attr('x2', width - right).attr('y1', y).attr('y2', y);
      svg.append('g').attr('class', 'chart-grid').selectAll('line').data(xt).join('line').attr('y1', top).attr('y2', height - bottom).attr('x1', x).attr('x2', x);
      svg.append('g').attr('class', 'chart-axis').selectAll('text').data(xt).join('text').attr('x', x).attr('y', height - bottom + 17).attr('text-anchor', 'middle').text(t => C.compact(t));
      svg.append('g').attr('class', 'chart-axis').selectAll('text').data(yt).join('text').attr('x', left - 8).attr('y', t => y(t) + 4).attr('text-anchor', 'end').text(t => C.compact(t));
      const xTitle = svg.append('text').attr('class', 'chart-axis-title').attr('x', (left + width - right) / 2).attr('y', height - 12).attr('text-anchor', 'middle').text(axisName(s.x, s.xs) + (s.logX ? ', log scale' : ''));
      const yTitle = svg.append('text').attr('class', 'chart-axis-title').attr('transform', `translate(15,${(top + height - bottom) / 2}) rotate(-90)`).attr('text-anchor', 'middle').text(axisName(s.y, s.ys) + (s.logY ? ', log scale' : ''));
      // a long axis title is set a little smaller on a narrow chart, so it stays whole
      const fit = (node, room) => { let size = 12; while (node.getComputedTextLength?.() > room && size > 9) { size -= .5; node.style.fontSize = size + 'px'; } };
      const cx = (left + width - right) / 2;
      fit(xTitle.node(), 2 * Math.min(cx, width - cx) - 8); fit(yTitle.node(), height - bottom - top + 24);
      // circles grow a little with the chart, so a big frame does not leave them lost in it
      const base = Math.max(4.2, Math.min(6, Math.min(width, height) / 110));
      const maxSize = d3.max(shown, r => finite(r.size) ? r.size : 0) || 1, radius = r => s.size === 'equal' || !finite(r.size) ? base : Math.max(2, base * 5.2 * Math.sqrt(Math.max(0, r.size) / maxSize));
      const points = svg.append('g').selectAll('g').data(shown.slice().sort((a, b) => radius(b) - radius(a))).join('g').attr('class', 'rel-point')
        .attr('transform', r => `translate(${x(r.x)},${y(r.y)})`).attr('tabindex', 0).attr('role', 'button')
        .attr('aria-label', r => `${r.name}: ${C.format(r.x, s.xs.kind)} across, ${C.format(r.y, s.ys.kind)} up`)
        .on('pointerenter pointermove focus', (event, r) => show(event, r)).on('pointerleave blur', () => { tip.hidden = true; })
        .on('click', (event, r) => choose(r.id)).on('keydown', (event, r) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(r.id); } });
      points.append('circle').attr('r', r => Math.max(8, radius(r))).attr('fill', 'transparent');
      points.append('circle').attr('class', 'rel-mark').attr('r', radius).attr('fill', colourOf).attr('fill-opacity', .78).attr('stroke', '#fff').attr('stroke-width', .7);
      const sel = shown.find(r => r.id === s.selected);
      if (sel) {
        const g = svg.append('g').attr('transform', `translate(${x(sel.x)},${y(sel.y)})`).attr('pointer-events', 'none');
        g.append('circle').attr('r', radius(sel) + 3).attr('class', 'rel-ring');
        g.append('text').attr('x', x(sel.x) > width * .7 ? -9 : 9).attr('y', -9).attr('text-anchor', x(sel.x) > width * .7 ? 'end' : 'start').attr('class', 'rel-label').text(C.shortName(sel.name));
      }
      plot.setAttribute('aria-busy', 'false');
    }
    function show(event, r) {
      tip.innerHTML = `<strong>${esc(r.name)}</strong><p>${esc(C.output(s.x[0]).label)}: <b>${esc(C.withUnit(r.x, s.xs))}</b></p><p>${esc(C.output(s.y[0]).label)}: <b>${esc(C.withUnit(r.y, s.ys))}</b></p>`;
      tip.hidden = false;
      const box = plot.getBoundingClientRect(), target = event.currentTarget.getBoundingClientRect();
      const px = (event.clientX ?? target.left + target.width / 2) - box.left, py = (event.clientY ?? target.top) - box.top;
      tip.style.left = Math.max(4, Math.min(px + 14, box.width - tip.offsetWidth - 4)) + 'px';
      tip.style.top = Math.max(4, Math.min(py + 12, box.height - tip.offsetHeight - 4)) + 'px';
    }
    function choose(id) { s.selected = id; draw(); options.onSelect?.(id); }
    // The data behind the chart, for the Save bar's CSV and Excel: every country in the region and income group chosen,
    // with those the chart leaves out (no value, or zero on a log scale).
    let blobURL = null;
    function table(rows) {
      const q = v => v == null ? '' : '"' + String(v).replace(/"/g, '""') + '"';
      const lines = [['release', 'model_year', 'entity_id', 'entity_name', 'x_output', 'x_unit', 'x_mean', 'y_output', 'y_unit', 'y_mean', 'income', 'region', 'wb_region'],
        ...rows.slice().sort((a, b) => a.name.localeCompare(b.name, 'en')).map(r => [release.version || '', release.model_year || 2020, r.id, r.name, s.x[0], s.xs.suffix + (s.xs.calculated ? ' (calculated)' : ''), r.x, s.y[0], s.ys.suffix + (s.ys.calculated ? ' (calculated)' : ''), r.y, r.income, r.region, r.wb_region || ''])];
      if (blobURL) URL.revokeObjectURL(blobURL);
      const csv = '﻿' + lines.map(l => l.map(q).join(',')).join('\r\n') + '\r\n';
      blobURL = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
      // the Save bar reads the text here: the page's rules do not let it fetch a blob: link
      $('rel-csv').spotCSV = csv; $('rel-csv').href = blobURL; $('rel-csv').download = `SPOT_2020_${s.x[0]}_${s.x[1]}_vs_${s.y[0]}_${s.y[1]}_means.csv`;
    }
    // Redrawn whenever the frame changes size: the window, the pane on a phone, full screen.
    let frame = 0;
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(draw); }).observe(plot);
    refresh();
    return {resize: draw, select(id) { s.selected = id; draw(); }};
  }
  const lowerFirst = t => /^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t; // "Plastic waste" → "plastic waste", "MSW" stays

  const api = {create, PRESETS};
  if (typeof window !== 'undefined') window.SPOTRelationships = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
