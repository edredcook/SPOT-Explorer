'use strict';
// Relationships: one released output against another across countries, using
// means. Kept to a moderate size, with the less-used options folded away.
(function () {
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  // Income groups in the Nature paper's colours (catalog.js).
  const INCOME_COLOURS = window.SPOTCatalog.INCOME_COLOURS;
  const REGION_COLOURS = {Africa: '#F8941C', Americas: '#B84C97', Asia: '#58A9DC', Europe: '#5D9844', Oceania: '#698DBF'};
  const PRESETS = {
    generation: {label: 'Generated and emitted per person', x: ['plastic', 'per_person'], y: ['plas_em', 'per_person'], logX: true, logY: true},
    coverage: {label: 'Collection and emissions', x: ['coverage', 'pct_gen'], y: ['plas_em', 'per_person'], logX: false, logY: true},
    mix: {label: 'Released as debris vs open burned', x: ['debris', 'per_person'], y: ['burned', 'per_person'], logX: true, logY: true},
    scale: {label: 'Total and per person emissions', x: ['plas_em', 'mass'], y: ['plas_em', 'per_person'], logX: true, logY: true},
  };
  async function json(url) {
    const response = await fetch(url, {headers: {Accept: 'application/json'}});
    if (!response.ok) throw Error('Country values could not be loaded.');
    return response.json();
  }

  function create(options) {
    const C = window.SPOTCatalog, root = document.getElementById('relationships-panel');
    // The model year goes by the heading; the release version is in the page footer.
    const release = options.release || {}, year = String(release.model_year || 2020);
    const s = {preset: 'generation', x: [...PRESETS.generation.x], y: [...PRESETS.generation.y], logX: true, logY: true, colour: 'income', size: 'equal', region: 'all', income: 'all', selected: null, rows: [], revision: 0};
    const cache = new Map();
    root.innerHTML = `
      <div class="rel-card">
        <div class="rel-head"><h1>Relationships</h1><p class="muted">Each circle is a country or territory, placed by its released means · ${esc(year)}</p></div>
        <div class="rel-controls">
          <div class="control"><label for="rel-preset">Comparison</label><select id="rel-preset">${Object.entries(PRESETS).map(([k, p]) => `<option value="${k}">${esc(p.label)}</option>`).join('')}<option value="custom">Choose my own axes</option></select></div>
          <fieldset class="rel-axis"><legend>Across (horizontal)</legend><select id="rel-x-output" aria-label="Horizontal output"></select><select id="rel-x-unit" aria-label="Horizontal unit"></select></fieldset>
          <fieldset class="rel-axis"><legend>Up (vertical)</legend><select id="rel-y-output" aria-label="Vertical output"></select><select id="rel-y-unit" aria-label="Vertical unit"></select></fieldset>
        </div>
        <details class="rel-more"><summary>More options</summary><div class="rel-more-grid">
          <label class="check"><input type="checkbox" id="rel-log-x" checked> Log scale across</label>
          <label class="check"><input type="checkbox" id="rel-log-y" checked> Log scale up</label>
          <div class="control"><label for="rel-colour">Colour</label><select id="rel-colour"><option value="income">Income group</option><option value="region">UN region</option><option value="wb_region">World Bank region</option></select></div>
          <div class="control"><label for="rel-size">Circle size</label><select id="rel-size"><option value="equal">All the same</option><option value="plas_em">Plastic emissions</option><option value="population">Population</option></select></div>
          <div class="control"><label for="rel-region">Region</label><select id="rel-region"><option value="all">All regions</option></select></div>
          <div class="control"><label for="rel-income">Income group</label><select id="rel-income"><option value="all">All income groups</option></select></div>
          <div class="control"><label for="rel-find">Find a country</label><select id="rel-find"><option value="">Choose…</option></select></div>
        </div></details>
        <div class="rel-legend" id="rel-legend"></div>
        <div class="rel-plot" id="rel-plot" aria-busy="true"><div id="rel-tooltip" class="rel-tooltip" role="tooltip" hidden></div></div>
        <p id="rel-status" class="view-note" role="status" aria-live="polite">Loading…</p>
        <details class="chart-data"><summary>Data <a id="rel-csv" class="download-link" href="#">Download CSV ↓</a></summary><div class="table-scroll"><table><thead><tr><th scope="col">Country / territory</th><th scope="col" class="number" id="rel-th-x"></th><th scope="col" class="number" id="rel-th-y"></th><th scope="col">Income group</th><th scope="col">UN region</th><th scope="col">World Bank region</th></tr></thead><tbody id="rel-table"></tbody></table></div></details>
      </div>`;
    const $ = id => root.querySelector('#' + id), plot = $('rel-plot'), tip = $('rel-tooltip');

    function fillOutputs(select) {
      select.replaceChildren();
      for (const group of C.GROUPS) { const og = document.createElement('optgroup'); og.label = group.label; group.outputs.forEach(o => og.append(new Option(o.label, o.id))); select.append(og); }
    }
    function fillUnits(select, axis) {
      select.replaceChildren();
      for (const spec of C.unitsFor(axis[0], 'national')) { const o = new Option(spec.missing ? spec.label + ' (not in the release)' : C.unitLabel(spec), spec.unit); o.disabled = !spec.available; select.append(o); }
      const chosen = C.resolve(axis[0], axis[1], 'national'); if (chosen) { select.value = chosen.unit; axis[1] = chosen.unit; }
    }
    function syncAxes() {
      $('rel-x-output').value = s.x[0]; $('rel-y-output').value = s.y[0]; fillUnits($('rel-x-unit'), s.x); fillUnits($('rel-y-unit'), s.y);
      $('rel-log-x').checked = s.logX; $('rel-log-y').checked = s.logY; $('rel-preset').value = s.preset;
    }
    fillOutputs($('rel-x-output')); fillOutputs($('rel-y-output')); syncAxes();
    const entities = options.entities;
    C.fillRegionFilter($('rel-region'), entities);
    ['LIC', 'LMC', 'UMC', 'HIC'].forEach(k => $('rel-income').append(new Option(C.INCOME[k], k)));
    [...entities].sort((a, b) => a.name.localeCompare(b.name, 'en')).forEach(e => $('rel-find').append(new Option(e.name, e.id)));
    $('rel-preset').addEventListener('change', () => { const p = PRESETS[$('rel-preset').value]; s.preset = $('rel-preset').value; if (p) { s.x = [...p.x]; s.y = [...p.y]; s.logX = p.logX; s.logY = p.logY; } syncAxes(); refresh(); });
    for (const axis of ['x', 'y']) {
      $(`rel-${axis}-output`).addEventListener('change', () => { s[axis][0] = $(`rel-${axis}-output`).value; s.preset = 'custom'; const spec = C.resolve(s[axis][0], s[axis][1], 'national'); if (spec) s[axis === 'x' ? 'logX' : 'logY'] = spec.kind !== 'pct'; syncAxes(); refresh(); });
      $(`rel-${axis}-unit`).addEventListener('change', () => { s[axis][1] = $(`rel-${axis}-unit`).value; s.preset = 'custom'; const spec = C.resolve(s[axis][0], s[axis][1], 'national'); if (spec) s[axis === 'x' ? 'logX' : 'logY'] = spec.kind !== 'pct'; syncAxes(); refresh(); });
    }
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
        draw();
      } catch (error) { if (revision === s.revision) { $('rel-status').textContent = error.message; plot.setAttribute('aria-busy', 'false'); } }
    }
    const colourOf = r => (s.colour === 'income' ? INCOME_COLOURS[r.income] : s.colour === 'wb_region' ? C.WB_COLOURS[r.wb_region] : REGION_COLOURS[r.region]) || '#9aa3ad';
    const axisName = (axis, spec) => C.output(axis[0]).label + ' (' + (spec.kind === 'pct' ? spec.label : spec.suffix) + (spec.calculated ? ', calculated' : '') + ')';
    function draw() {
      if (!s.xs || root.closest('[hidden]')) return;
      const inRegion = C.regionFilter(s.region);
      const filtered = s.rows.filter(r => inRegion(r) && (s.income === 'all' || r.income === s.income));
      const shown = filtered.filter(r => finite(r.x) && finite(r.y) && (!s.logX || r.x > 0) && (!s.logY || r.y > 0));
      const keys = s.colour === 'income' ? Object.keys(INCOME_COLOURS).map(k => [C.INCOME[k], INCOME_COLOURS[k]]) : s.colour === 'wb_region' ? Object.entries(C.WB_COLOURS) : Object.entries(REGION_COLOURS);
      $('rel-legend').innerHTML = keys.map(([label, colour]) => `<span><i style="background:${colour}"></i>${esc(label)}</span>`).join('') + (s.size !== 'equal' ? `<span class="muted">Circle area: ${s.size === 'population' ? 'population' : 'plastic emissions'}</span>` : '');
      const width = Math.min(900, Math.max(300, plot.clientWidth || 900)), height = Math.round(Math.min(560, Math.max(280, width * .62)));
      const left = 64, right = 20, top = 16, bottom = 52;
      tip.hidden = true; plot.querySelector('svg')?.remove();
      $('rel-status').textContent = `${shown.length} of ${filtered.length} countries and territories shown` + (shown.length < filtered.length ? '. Unavailable values, and zero or negative values on a log scale, are left out of the chart but kept in the table.' : '.');
      const svg = d3.select(plot).insert('svg', ':first-child').attr('viewBox', `0 0 ${width} ${height}`).attr('width', width).attr('height', height).attr('role', 'img')
        .attr('aria-label', `${axisName(s.x, s.xs)} across, ${axisName(s.y, s.ys)} up, means for ${shown.length} countries. The data table lists every value.`);
      if (!shown.length) { svg.append('text').attr('x', width / 2).attr('y', height / 2).attr('text-anchor', 'middle').text('No values to show for these choices'); plot.setAttribute('aria-busy', 'false'); return; }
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
      svg.append('g').attr('class', 'chart-axis').selectAll('text').data(xt).join('text').attr('x', x).attr('y', height - bottom + 16).attr('text-anchor', 'middle').text(t => C.compact(t));
      svg.append('g').attr('class', 'chart-axis').selectAll('text').data(yt).join('text').attr('x', left - 8).attr('y', t => y(t) + 4).attr('text-anchor', 'end').text(t => C.compact(t));
      svg.append('text').attr('class', 'chart-axis-title').attr('x', (left + width - right) / 2).attr('y', height - 12).attr('text-anchor', 'middle').text(axisName(s.x, s.xs) + (s.logX ? ', log scale' : ''));
      svg.append('text').attr('class', 'chart-axis-title').attr('transform', `translate(14,${(top + height - bottom) / 2}) rotate(-90)`).attr('text-anchor', 'middle').text(axisName(s.y, s.ys) + (s.logY ? ', log scale' : ''));
      const maxSize = d3.max(shown, r => finite(r.size) ? r.size : 0) || 1, radius = r => s.size === 'equal' || !finite(r.size) ? 4.2 : Math.max(2, 22 * Math.sqrt(Math.max(0, r.size) / maxSize));
      const points = svg.append('g').selectAll('g').data(shown.slice().sort((a, b) => radius(b) - radius(a))).join('g').attr('class', 'rel-point')
        .attr('transform', r => `translate(${x(r.x)},${y(r.y)})`).attr('tabindex', 0).attr('role', 'button')
        .attr('aria-label', r => `${r.name}: ${C.format(r.x, s.xs.kind)} across, ${C.format(r.y, s.ys.kind)} up`)
        .on('pointerenter pointermove focus', (event, r) => show(event, r)).on('pointerleave blur', () => { tip.hidden = true; })
        .on('click', (event, r) => choose(r.id)).on('keydown', (event, r) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(r.id); } });
      points.append('circle').attr('r', r => Math.max(8, radius(r))).attr('fill', 'transparent');
      points.append('circle').attr('class', 'rel-mark').attr('r', radius).attr('fill', colourOf).attr('fill-opacity', .75).attr('stroke', '#fff').attr('stroke-width', .7);
      const sel = shown.find(r => r.id === s.selected);
      if (sel) {
        const g = svg.append('g').attr('transform', `translate(${x(sel.x)},${y(sel.y)})`).attr('pointer-events', 'none');
        g.append('circle').attr('r', radius(sel) + 3).attr('class', 'rel-ring');
        g.append('text').attr('x', x(sel.x) > width * .7 ? -8 : 8).attr('y', -8).attr('text-anchor', x(sel.x) > width * .7 ? 'end' : 'start').attr('class', 'rel-label').text(C.shortName(sel.name));
      }
      plot.setAttribute('aria-busy', 'false');
      table(filtered);
    }
    function show(event, r) {
      tip.innerHTML = `<strong>${esc(r.name)}</strong><p>${esc(C.output(s.x[0]).label)}: <b>${esc(C.withUnit(r.x, s.xs))}</b></p><p>${esc(C.output(s.y[0]).label)}: <b>${esc(C.withUnit(r.y, s.ys))}</b></p><p class="muted">Means · click to open its profile</p>`;
      tip.hidden = false;
      const box = plot.getBoundingClientRect(), target = event.currentTarget.getBoundingClientRect();
      const px = (event.clientX ?? target.left + target.width / 2) - box.left, py = (event.clientY ?? target.top) - box.top;
      tip.style.left = Math.max(4, Math.min(px + 14, box.width - tip.offsetWidth - 4)) + 'px';
      tip.style.top = Math.max(4, Math.min(py + 12, box.height - tip.offsetHeight - 4)) + 'px';
    }
    function choose(id) { s.selected = id; draw(); options.onSelect?.(id); }
    let blobURL = null;
    function table(rows) {
      $('rel-th-x').textContent = axisName(s.x, s.xs); $('rel-th-y').textContent = axisName(s.y, s.ys);
      $('rel-table').innerHTML = rows.slice().sort((a, b) => a.name.localeCompare(b.name, 'en')).map(r => `<tr><th scope="row">${esc(r.name)}</th><td class="number">${esc(C.format(r.x, s.xs.kind))}</td><td class="number">${esc(C.format(r.y, s.ys.kind))}</td><td>${esc(C.INCOME[r.income] || r.income)}</td><td>${esc(r.region)}</td><td>${esc(r.wb_region || '')}</td></tr>`).join('');
      const q = v => v == null ? '' : '"' + String(v).replace(/"/g, '""') + '"';
      const lines = [['release', 'model_year', 'entity_id', 'entity_name', 'x_output', 'x_unit', 'x_mean', 'y_output', 'y_unit', 'y_mean', 'income', 'region', 'wb_region'],
        ...rows.map(r => [release.version || '', release.model_year || 2020, r.id, r.name, s.x[0], s.xs.suffix + (s.xs.calculated ? ' (calculated)' : ''), r.x, s.y[0], s.ys.suffix + (s.ys.calculated ? ' (calculated)' : ''), r.y, r.income, r.region, r.wb_region || ''])];
      if (blobURL) URL.revokeObjectURL(blobURL);
      const csv = '﻿' + lines.map(l => l.map(q).join(',')).join('\r\n') + '\r\n';
      blobURL = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
      // the Save bar reads the text here: the page's rules do not let it fetch a blob: link
      $('rel-csv').spotCSV = csv; $('rel-csv').href = blobURL; $('rel-csv').download = `SPOT_2020_${s.x[0]}_${s.x[1]}_vs_${s.y[0]}_${s.y[1]}_means.csv`;
    }
    refresh();
    return {resize: draw, select(id) { s.selected = id; draw(); }};
  }

  const api = {create, PRESETS};
  if (typeof window !== 'undefined') window.SPOTRelationships = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
