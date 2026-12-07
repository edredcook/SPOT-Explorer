'use strict';
// The Compare tab (it was called Relationships): one released output against another, using means, for regions, income
// groups, countries or one country's municipalities. Laid out as the Maps tab is (Ed, 7 Dec 2026): the pane has the
// chart styles as tiles, then the presets, then the measures and each style's own choices; above the chart, Detail
// switches between Regions, Income groups, Countries and Municipalities; the chart fills a frame with its key along the
// foot, and the Save bar sits under the frame.
(function () {
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  // Income groups in the Nature paper's colours (catalog.js).
  const INCOME_COLOURS = window.SPOTCatalog.INCOME_COLOURS;
  const REGION_COLOURS = {Africa: '#F8941C', Americas: '#B84C97', Asia: '#58A9DC', Europe: '#5D9844', Oceania: '#698DBF'};
  // Municipalities by the release's degree of urbanisation (urban_class_1: 3 cities, 2 towns and suburbs, 1 rural areas).
  const SETTLEMENT = {3: ['Cities', '#2F4B7C'], 2: ['Towns and suburbs', '#F8941C'], 1: ['Rural areas', '#5D9844']};
  const ONE_COLOUR = '#3d6fa5';
  // Ready-made comparisons (Presets, under the chart styles); tile is the button's short name.
  const PRESETS = {
    generation: {label: 'Generated and emitted per person', tile: 'Waste and emissions', x: ['plastic', 'per_person'], y: ['plas_em', 'per_person'], logX: true, logY: true},
    coverage: {label: 'Collection and emissions', tile: 'Collection and emissions', x: ['coverage', 'pct_gen'], y: ['plas_em', 'per_person'], logX: false, logY: true},
    mix: {label: 'Released as debris vs open burned', tile: 'Debris and burning', x: ['debris', 'per_person'], y: ['burned', 'per_person'], logX: true, logY: true},
    scale: {label: 'Total and per person emissions', tile: 'Total and per person', x: ['plas_em', 'mass'], y: ['plas_em', 'per_person'], logX: true, logY: true},
  };
  // Chart styles, as the Maps tab's map styles (Ed, 7 Dec 2026: "those tiles should be for the style as for the maps").
  //   scatter: a circle for each place; bubbles: circles sized by a third measure; thirds: coloured by thirds of each
  //   measure, in the Maps tab's two-measure colours; clouds: shading where each group's places gather.
  const STYLES = {scatter: 'Scatter', bubbles: 'Bubbles', thirds: 'Thirds', clouds: 'Clouds'};
  const LEVELS = [['regional', 'Regions'], ['income', 'Income groups'], ['national', 'Countries'], ['municipal', 'Municipalities']];
  const GROUPINGS = ['UN Region', 'UN Subregion', 'UN Intermediate region', 'OECD region', 'World Bank region'];
  const GROUPING_PLURAL = {'UN Region': 'UN regions', 'UN Subregion': 'UN subregions', 'UN Intermediate region': 'UN intermediate regions', 'OECD region': 'OECD regions', 'World Bank region': 'World Bank regions'};
  const SIZES = [['population', 'Population'], ['plas_em', 'Plastic emissions'], ['plastic', 'Plastic waste generated'], ['msw', 'MSW generated']];
  const COLOURS = {national: [['income', 'Income group'], ['region', 'UN region'], ['wb_region', 'World Bank region']], municipal: [['settlement', 'Settlement'], ['none', 'One colour']]};
  const SWAP_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16M3.5 7.5 7 4l3.5 3.5M17 20V4M13.5 16.5 17 20l3.5-3.5"/></svg>';
  const RESET_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.6 13.2A7.5 7.5 0 1 0 6.8 6.6L4.5 8.9"/><path d="M4.5 4.4v4.5H9"/></svg>';
  const INFO_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M12 11v6M12 7.2v.1"/></svg>';
  async function json(url) {
    const response = await fetch(url, {headers: {Accept: 'application/json'}});
    if (!response.ok) { let message = 'Values could not be loaded.'; try { message = (await response.json()).error?.message || message; } catch {} throw Error(message); }
    return response.json();
  }
  // What the chart opens on, and what Reset chart goes back to.
  const START = {style: 'scatter', level: 'national', scheme: 'UN Region', preset: 'generation', colour: 'income', mcolour: 'settlement', size: 'population', region: 'all', income: 'all'};
  const lowerFirst = t => /^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t; // "Plastic waste" → "plastic waste", "MSW" stays

  // Each style's little picture, drawn like the Maps tab's style pictures.
  function stylePic(key, bivariate) {
    const bg = '<rect x="2" y="3" width="26" height="24" rx="4" fill="#e9edf1"/><path d="M4.5 5v19.5H27" fill="none" stroke="#8a97a6" stroke-width="1.2"/>';
    const dot = (x, y, r, fill, o = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" fill-opacity="${o}" stroke="#fff" stroke-width=".8"/>`;
    const inc = ['LIC', 'LMC', 'UMC', 'HIC'].map(k => INCOME_COLOURS[k]);
    if (key === 'scatter') return bg + [[7, 18, 0], [11, 14, 0], [14, 11, 1], [18, 9, 1], [21, 13, 2], [23, 20, 3], [25, 23, 3]].map(([x, y, i]) => dot(x, y, 2.3, inc[i])).join('');
    if (key === 'bubbles') return bg + dot(10, 16, 4.6, inc[1], .8) + dot(19, 10, 3.2, inc[2], .8) + dot(22, 20, 2, inc[3], .8) + dot(14, 21, 1.6, inc[0], .8);
    if (key === 'thirds') return bg + '<path d="M12.5 5v19.5M19.5 5v19.5M4.5 18h22.5M4.5 11.5h22.5" stroke="#a9b6c4" stroke-width=".8" stroke-dasharray="1.6 1.4" fill="none"/>' +
      [[8, 21, 0, 0], [15, 21, 0, 1], [9, 14, 1, 0], [16, 15, 1, 1], [23, 14, 1, 2], [16, 8, 2, 1], [24, 8, 2, 2]].map(([x, y, r, c]) => dot(x, y, 2.4, bivariate[r][c])).join('');
    return bg + `<ellipse cx="12" cy="13" rx="7" ry="5.5" fill="${inc[1]}" fill-opacity=".28" stroke="${inc[1]}" stroke-width=".8"/><ellipse cx="21" cy="19" rx="6" ry="4.5" fill="${inc[3]}" fill-opacity=".28" stroke="${inc[3]}" stroke-width=".8"/>` +
      [[10, 12, 1], [13, 14, 1], [14, 11, 1], [20, 19, 3], [23, 18, 3], [21, 21, 3]].map(([x, y, i]) => dot(x, y, 1.6, inc[i])).join('');
  }

  function create(options) {
    const C = window.SPOTCatalog, M = window.SPOTMap || {}, root = document.getElementById('relationships-panel');
    const BIVARIATE = M.BIVARIATE || [['#ece7f2', '#c9b1d5', '#a275b8'], ['#f7d9a8', '#d9a3a3', '#a0628f'], ['#f8941c', '#c86b3c', '#7a3155']];
    const release = options.release || {}, entities = options.entities;
    const entityById = new Map(entities.map(e => [e.id, e]));
    const preset = key => ({preset: key, x: [...PRESETS[key].x], y: [...PRESETS[key].y], logX: PRESETS[key].logX, logY: PRESETS[key].logY});
    const s = {...START, ...preset(START.preset), country: null, selected: null, rows: [], revision: 0};
    const cache = new Map();
    // The level the catalogue and the API know: income groups are a regional grouping.
    const apiLevel = () => s.level === 'income' ? 'regional' : s.level;
    // The pane, top to bottom (Ed, 7 Dec 2026): the level's own choice (Grouping at Regions, Country at Municipalities,
    // as the Maps tab's Grouping), Chart style, Presets, the measures with Swap and the style's own choices, More options,
    // and Definitions and methods at the foot. On the right: the title, Detail and Reset chart, the chart's frame with its
    // key, and the Save bar. No lines of explanation (Ed, 6 Dec 2026): the menus, axes and key say what the chart shows.
    root.innerHTML = `
      <aside class="analysis-controls rel-pane" aria-label="Chart choices">
        <section id="rel-grouping-control" class="control-group" hidden>
          <h2 class="control-heading">Regions</h2>
          <div class="control"><label for="rel-grouping">Grouping</label><select id="rel-grouping">${GROUPINGS.map(g => `<option>${esc(g)}</option>`).join('')}</select></div>
        </section>
        <section id="rel-country-control" class="control-group" hidden>
          <h2 class="control-heading">Municipalities</h2>
          <div class="control"><label for="rel-country">Country or territory</label><select id="rel-country">${[...entities].sort((a, b) => a.name.localeCompare(b.name, 'en')).map(e => `<option value="${esc(e.id)}">${esc(e.name)}</option>`).join('')}</select></div>
        </section>
        <section class="control-group">
          <h2 class="control-heading" id="rel-style-heading">Chart style</h2>
          <div class="map-style-tiles" role="radiogroup" aria-labelledby="rel-style-heading">${Object.entries(STYLES).map(([k, label]) =>
            `<label class="map-style-tile"><input type="radio" name="rel-style" value="${k}"><svg class="map-style-ic" viewBox="0 0 30 30" aria-hidden="true">${stylePic(k, BIVARIATE)}</svg><span>${esc(label)}</span></label>`).join('')}</div>
        </section>
        <section class="control-group">
          <h2 class="control-heading" id="rel-preset-heading">Presets</h2>
          <div class="rel-presets" role="radiogroup" aria-labelledby="rel-preset-heading">${Object.entries(PRESETS).map(([k, p]) =>
            `<button type="button" role="radio" aria-checked="false" data-preset="${k}" title="${esc(p.label)}">${esc(p.tile)}</button>`).join('')}</div>
          <div class="map-style-panel rel-axes" role="group" aria-label="Measures">
            <div class="map-style-field"><label for="rel-x-output">Across (left to right)</label><select id="rel-x-output"></select><select id="rel-x-unit" aria-label="Across unit"></select></div>
            <div class="map-style-field"><label for="rel-y-output">Up (bottom to top)</label><select id="rel-y-output"></select><select id="rel-y-unit" aria-label="Up unit"></select></div>
            <button type="button" class="map-style-swap" id="rel-swap">${SWAP_ICON}Swap across and up</button>
            <div id="rel-style-opts" class="rel-style-opts"></div>
          </div>
        </section>
        <details class="rel-more control-group">
          <summary class="control-heading">More options</summary>
          <div class="map-style-panel">
            <div class="map-style-field" data-at="national"><label for="rel-region">Region</label><select id="rel-region"><option value="all">All regions</option></select></div>
            <div class="map-style-field" data-at="national"><label for="rel-income">Income group</label><select id="rel-income"><option value="all">All income groups</option></select></div>
            <div class="map-style-field"><label for="rel-find">Highlight</label><select id="rel-find"></select></div>
            <label class="check"><input type="checkbox" id="rel-log-x" checked> Log scale across</label>
            <label class="check"><input type="checkbox" id="rel-log-y" checked> Log scale up</label>
          </div>
        </details>
        <div class="control-foot">
          <button type="button" data-open-methods data-methods-section="definitions" class="definitions-button">${INFO_ICON}Definitions and methods</button>
        </div>
      </aside>
      <div class="analysis-view rel-main">
        <div class="plot-heading rel-heading"><h1 id="rel-title">Plastic emissions against plastic waste generated</h1></div>
        <div class="map-where-bar">
          <div id="rel-detail" class="map-detail" role="group" aria-label="Detail">${LEVELS.map(([k, label]) => `<button type="button" data-level="${k}" aria-pressed="false">${esc(label)}</button>`).join('')}</div>
          <button id="rel-reset" type="button" class="map-reset-all" title="Reset all choices: a scatter of countries, plastic emissions against plastic waste generated, per person">${RESET_ICON}Reset chart</button>
        </div>
        <div id="rel-status" class="map-status" role="status" aria-live="polite">Loading…</div>
        <div class="rel-stage" id="rel-stage">
          <div class="rel-plot" id="rel-plot" aria-busy="true"><div id="rel-tooltip" class="rel-tooltip" role="tooltip" hidden></div></div>
          <div class="rel-key" id="rel-legend"></div>
        </div>
        <a id="rel-csv" href="#" hidden></a>
      </div>`;
    const $ = id => root.querySelector('#' + id), plot = $('rel-plot'), tip = $('rel-tooltip');

    // ---------- the pane ----------
    function fillOutputs(select) {
      const level = apiLevel(), chosen = select.value;
      select.replaceChildren();
      for (const group of C.GROUPS) {
        const og = document.createElement('optgroup'); og.label = group.label;
        group.outputs.forEach(o => { const ok = C.outputAvailable(o.id, level), opt = new Option(o.label + (ok ? '' : ' (countries and regions only)'), o.id); opt.disabled = !ok; og.append(opt); });
        select.append(og);
      }
      if (chosen) select.value = chosen;
    }
    // Per person (kg/person/day) is Per person (kg/day) here, so it fits the pane; the axis gives the unit in full.
    const unitText = spec => spec.kind === 'rate' && /^kg\/person\//.test(spec.suffix) ? `${spec.label} (kg/${spec.suffix.split('/')[2]})${spec.calculated ? ', calculated' : ''}` : C.unitLabel(spec);
    function fillUnits(select, axis) {
      select.replaceChildren();
      for (const spec of C.unitsFor(axis[0], apiLevel())) {
        const o = new Option(spec.missing ? spec.label + ' (not in the release)' : !spec.available ? unitText(spec) + ' (countries and regions only)' : unitText(spec), spec.unit);
        o.disabled = !spec.available; select.append(o);
      }
      const chosen = C.resolve(axis[0], axis[1], apiLevel()); if (chosen) { select.value = chosen.unit; axis[1] = chosen.unit; }
    }
    // A preset is shown as chosen while the axes are its own, so a swap back, or choosing its measures by hand, finds it.
    const same = (a, b) => a[0] === b[0] && a[1] === b[1];
    const matching = () => Object.keys(PRESETS).find(k => same(PRESETS[k].x, s.x) && same(PRESETS[k].y, s.y)) || 'custom';
    // Clouds need groups of places: countries (by income or region) or municipalities (by settlement).
    const styleFits = style => style !== 'clouds' || s.level === 'national' || s.level === 'municipal';
    // An output not released for municipalities gives way to the opening preset's, at that level.
    function fitAxes() {
      for (const axis of ['x', 'y']) if (!C.outputAvailable(s[axis][0], apiLevel())) s[axis] = [...PRESETS[START.preset][axis]];
      if (!styleFits(s.style)) s.style = 'scatter';
    }
    function styleOptions() {
      const field = (id, label, choices, value) => `<div class="map-style-field"><label for="${id}">${esc(label)}</label><select id="${id}">${choices.map(([k, l]) => `<option value="${k}"${k === value ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
      let html = '';
      const colours = COLOURS[s.level];
      if (colours && s.style !== 'thirds') html += s.level === 'municipal' ? field('rel-mcolour', s.style === 'clouds' ? 'Groups' : 'Colour', s.style === 'clouds' ? colours.slice(0, 1) : colours, s.style === 'clouds' ? 'settlement' : s.mcolour)
        : field('rel-colour', s.style === 'clouds' ? 'Groups' : 'Colour', colours, s.colour);
      if (s.style === 'bubbles') html += field('rel-size', 'Circle size', SIZES, s.size);
      const box = $('rel-style-opts'); box.innerHTML = html; box.hidden = !html;
      box.querySelector('#rel-colour')?.addEventListener('change', e => { s.colour = e.target.value; draw(); });
      box.querySelector('#rel-mcolour')?.addEventListener('change', e => { s.mcolour = e.target.value; draw(); });
      box.querySelector('#rel-size')?.addEventListener('change', e => { s.size = e.target.value; refresh(); });
    }
    function syncControls() {
      fitAxes();
      fillOutputs($('rel-x-output')); fillOutputs($('rel-y-output'));
      $('rel-x-output').value = s.x[0]; $('rel-y-output').value = s.y[0]; fillUnits($('rel-x-unit'), s.x); fillUnits($('rel-y-unit'), s.y);
      $('rel-log-x').checked = s.logX; $('rel-log-y').checked = s.logY; s.preset = matching();
      root.querySelectorAll('[data-preset]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.preset === s.preset)));
      root.querySelectorAll('input[name="rel-style"]').forEach(input => {
        const ok = styleFits(input.value), tile = input.closest('.map-style-tile');
        input.checked = input.value === s.style; input.disabled = !ok;
        tile.classList.toggle('is-on', input.checked); tile.classList.toggle('is-off', !ok);
        tile.title = ok ? '' : 'Countries and municipalities only';
      });
      root.querySelectorAll('#rel-detail [data-level]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.level === s.level)));
      $('rel-detail').dataset.value = s.level;
      $('rel-grouping-control').hidden = s.level !== 'regional'; $('rel-grouping').value = s.scheme;
      $('rel-country-control').hidden = s.level !== 'municipal'; if (s.country) $('rel-country').value = s.country;
      root.querySelectorAll('.rel-more [data-at]').forEach(f => { f.hidden = f.dataset.at !== s.level; });
      $('rel-region').value = s.region; $('rel-income').value = s.income;
      $('rel-title').textContent = `${C.output(s.y[0]).label} against ${lowerFirst(C.output(s.x[0]).label)}`;
      styleOptions();
    }
    C.fillRegionFilter($('rel-region'), entities);
    C.INCOME_ORDER.forEach(k => $('rel-income').append(new Option(C.INCOME[k], k)));
    syncControls();
    root.querySelectorAll('input[name="rel-style"]').forEach(input => input.addEventListener('change', () => { s.style = input.value; syncControls(); refresh(); }));
    root.querySelectorAll('[data-preset]').forEach(b => b.addEventListener('click', () => { Object.assign(s, preset(b.dataset.preset)); syncControls(); refresh(); }));
    const logFor = axis => { const spec = C.resolve(s[axis][0], s[axis][1], apiLevel()); if (spec) s[axis === 'x' ? 'logX' : 'logY'] = spec.kind !== 'pct'; };
    for (const axis of ['x', 'y']) {
      $(`rel-${axis}-output`).addEventListener('change', () => { s[axis][0] = $(`rel-${axis}-output`).value; logFor(axis); syncControls(); refresh(); });
      $(`rel-${axis}-unit`).addEventListener('change', () => { s[axis][1] = $(`rel-${axis}-unit`).value; logFor(axis); syncControls(); refresh(); });
    }
    $('rel-swap').addEventListener('click', () => { [s.x, s.y, s.logX, s.logY] = [s.y, s.x, s.logY, s.logX]; syncControls(); refresh(); });
    root.querySelectorAll('#rel-detail [data-level]').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.level === s.level) return;
      s.level = b.dataset.level;
      if (s.level === 'municipal' && !s.country) s.country = entityById.has(s.selected) ? s.selected : 'IND';
      syncControls(); refresh();
    }));
    $('rel-grouping').addEventListener('change', () => { s.scheme = $('rel-grouping').value; refresh(); });
    $('rel-country').addEventListener('change', () => { s.country = $('rel-country').value; refresh(); });
    $('rel-reset').addEventListener('click', () => { Object.assign(s, START, preset(START.preset)); syncControls(); refresh(); });
    $('rel-log-x').addEventListener('change', () => { s.logX = $('rel-log-x').checked; draw(); });
    $('rel-log-y').addEventListener('change', () => { s.logY = $('rel-log-y').checked; draw(); });
    ['region', 'income'].forEach(k => $('rel-' + k).addEventListener('change', () => { s[k] = $('rel-' + k).value; draw(); }));
    $('rel-find').addEventListener('change', () => { const id = $('rel-find').value; if (id) choose(id); });

    // ---------- values ----------
    function cached(url) {
      if (!cache.has(url)) cache.set(url, json(url).catch(e => { cache.delete(url); throw e; }));
      return cache.get(url);
    }
    // One measure for every place at the level: [{id, name, population, value, ...what colours and groups need}].
    async function measure(spec) {
      const metric = C.source(spec);
      if (s.level === 'municipal') {
        const data = await cached('/api/municipal/values?' + new URLSearchParams({country: s.country, metric: metric.id, statistic: 'Mean'}));
        return data.rows.map(r => ({id: r.id, name: r.name, population: r.population, urban: r.urban_class_1, area: (r.admin_names || [])[0] || '',
          value: C.statistics(C.municipalStats(r.values?.[metric.id]), spec, r.population).mean}));
      }
      if (s.level === 'national') {
        const data = await cached('/api/values?' + new URLSearchParams({level: 'national', family: metric.family, metric: metric.id}));
        return data.rows.map(r => ({id: r.id, name: r.name, income: r.income, region: r.region, wb_region: r.wb_region, population: r.population,
          value: C.statistics(r.v, spec, r.population).mean}));
      }
      const scheme = s.level === 'income' ? C.INCOME_SCHEME : s.scheme;
      // UN intermediate regions as the map shows them: countries with none take their subregion, so each is counted once
      const data = await cached('/api/values?' + new URLSearchParams({level: 'regional', scheme, family: metric.family, metric: metric.id, ...(scheme === C.INTERMEDIATE ? {fill: 'subregion'} : {})}));
      return data.rows.filter(r => r.name !== 'NA').map(r => ({id: r.id, name: C.groupName(r, true), scheme: r.scheme, code: C.incomeCode(r), population: r.population,
        value: C.statistics(r.v, spec, r.population).mean}));
    }
    async function refresh() {
      const revision = ++s.revision, level = apiLevel(), xs = C.resolve(s.x[0], s.x[1], level), ys = C.resolve(s.y[0], s.y[1], level);
      if (!xs || !ys) return;
      plot.setAttribute('aria-busy', 'true'); $('rel-status').classList.remove('error');
      if (s.level === 'municipal') $('rel-status').textContent = 'Loading municipalities…';
      try {
        const sizeSpec = s.style === 'bubbles' && s.size !== 'population' ? C.resolve(s.size, 'mass', level) : null;
        const [xr, yr, zr] = await Promise.all([measure(xs), measure(ys), sizeSpec ? measure(sizeSpec) : null]);
        if (revision !== s.revision) return;
        const yBy = new Map(yr.map(r => [r.id, r.value])), zBy = zr ? new Map(zr.map(r => [r.id, r.value])) : null;
        s.xs = xs; s.ys = ys; s.sizeSpec = sizeSpec; s.drawn = {level: s.level, scheme: s.scheme, country: s.country, style: s.style, size: s.size};
        s.rows = xr.map(r => ({...r, x: r.value, y: yBy.get(r.id), size: s.style !== 'bubbles' ? null : zBy ? zBy.get(r.id) : r.population}));
        fillFind();
        $('rel-status').textContent = '';
        draw();
      } catch (error) {
        if (revision !== s.revision) return;
        $('rel-status').textContent = error.message; $('rel-status').classList.add('error'); plot.setAttribute('aria-busy', 'false');
      }
    }
    function fillFind() {
      const select = $('rel-find'), noun = {regional: 'a region', income: 'an income group', national: 'a country', municipal: 'a municipality'}[s.level];
      select.replaceChildren(new Option(`Choose ${noun}…`, ''));
      [...s.rows].sort((a, b) => a.name.localeCompare(b.name, 'en')).forEach(r => select.append(new Option(r.name + (s.level === 'municipal' && r.area && r.area !== r.name ? ` (${r.area})` : ''), r.id)));
      select.value = s.rows.some(r => r.id === s.selected) ? s.selected : '';
    }

    // ---------- colours and the key ----------
    // The colours of the places at this level, and what they mean: {title, items: [[label, colour]], of(row)}; null when
    // every place takes one colour.
    function colouring() {
      if (s.level === 'income') return {title: 'Income group', items: C.INCOME_ORDER.map(k => [C.INCOME[k], INCOME_COLOURS[k]]), of: r => INCOME_COLOURS[r.code]};
      if (s.level === 'regional') {
        if (s.scheme === 'UN Region') return {title: 'UN region', items: Object.entries(REGION_COLOURS), of: r => REGION_COLOURS[r.name]};
        if (s.scheme === C.WB) return {title: 'World Bank region', items: Object.entries(C.WB_COLOURS), of: r => C.WB_COLOURS[r.name]};
        return null;
      }
      if (s.level === 'municipal') return s.mcolour === 'none' && s.style !== 'clouds' ? null : {title: 'Settlement', items: Object.values(SETTLEMENT), of: r => SETTLEMENT[r.urban]?.[1], group: r => SETTLEMENT[r.urban]?.[0]};
      if (s.colour === 'income') return {title: 'Income group', items: C.INCOME_ORDER.map(k => [C.INCOME[k], INCOME_COLOURS[k]]), of: r => INCOME_COLOURS[r.income], group: r => r.income};
      if (s.colour === 'wb_region') return {title: 'World Bank region', items: Object.entries(C.WB_COLOURS), of: r => C.WB_COLOURS[r.wb_region], group: r => r.wb_region};
      return {title: 'UN region', items: Object.entries(REGION_COLOURS), of: r => REGION_COLOURS[r.region], group: r => r.region};
    }
    const sizeName = () => SIZES.find(([k]) => k === s.size)?.[1] || 'Population';
    const sizeUnit = v => s.size === 'population' ? C.compact(v) + ' people' : C.compact(v) + ' t/year';
    // The key along the foot of the frame, as on the Maps tab.
    function key(colours, extra) {
      let html = '';
      if (s.style === 'thirds') {
        const labels = (b, sp) => { const pc = sp?.kind === 'pct' ? '%' : '', f = v => C.compact(v); return ['≤ ' + f(b[0]) + pc, b[0] === b[1] ? 'none' : f(b[0]) + '–' + f(b[1]) + pc, '> ' + f(b[1]) + pc]; };
        const xl = labels(extra.xb, s.xs), yl = labels(extra.yb, s.ys);
        let grid = `<div class="bivariate-grid"><span class="bv-head">↑ ${esc(C.output(s.y[0]).label)}</span>`;
        for (const r of [2, 1, 0]) { grid += `<span class="bv-y">${esc(yl[r])}</span>`; for (const c of [0, 1, 2]) grid += `<span class="bv-cell" style="background:${BIVARIATE[r][c]}"></span>`; }
        grid += '<span></span>' + xl.map(l => `<span class="bv-x">${esc(l)}</span>`).join('') + `<span class="bv-head bv-head-x">${esc(C.output(s.x[0]).label)} →</span></div>`;
        const of = {regional: 'regions', income: 'income groups', national: 'countries', municipal: 'municipalities'}[s.level];
        html = `<p class="rel-key-name">Thirds of the ${of} shown</p>${grid}`;
      } else if (colours) {
        html = `<p class="rel-key-name">${esc(colours.title)}</p><ul class="rel-key-list">${colours.items.map(([label, colour]) => `<li><i style="background:${colour}"></i>${esc(label)}</li>`).join('')}</ul>`;
      }
      if (s.style === 'bubbles' && extra.samples?.length) {
        const big = extra.samples[0].r, w = big * 2 + 4;
        const circles = extra.samples.map(({r}) => `<circle cx="${big + 2}" cy="${big * 2 + 2 - r}" r="${r}" fill="none" stroke="#5b6b7d" stroke-width="1"/>`).join('');
        const labels = extra.samples.map(({v}) => `<li>${esc(sizeUnit(v))}</li>`).join('');
        html += `<div class="rel-key-size"><p class="rel-key-name">Circle area: ${esc(lowerFirst(sizeName()))}</p><svg width="${w}" height="${big * 2 + 4}" aria-hidden="true">${circles}</svg><ul class="rel-key-sizes">${labels}</ul></div>`;
      }
      $('rel-legend').innerHTML = html;
    }

    // ---------- the chart ----------
    const axisName = (axis, spec) => C.output(axis[0]).label + ' (' + (spec.kind === 'pct' ? spec.label : spec.suffix) + (spec.calculated ? ', calculated' : '') + ')';
    const nice1 = v => { const p = 10 ** Math.floor(Math.log10(v)); return Math.max(1, Math.round(v / p)) * p; };
    function draw() {
      if (!s.xs || !s.drawn || root.closest('[hidden]')) return;
      $('rel-status').classList.remove('error');
      const national = s.level === 'national', inRegion = C.regionFilter(s.region);
      const filtered = national ? s.rows.filter(r => inRegion(r) && (s.income === 'all' || r.income === s.income)) : s.rows;
      const shown = filtered.filter(r => finite(r.x) && finite(r.y) && (!s.logX || r.x > 0) && (!s.logY || r.y > 0));
      // The chart fills its frame (the frame fills the page on a wide screen, and keeps a shape of its own on a phone).
      const width = Math.max(260, Math.floor(plot.clientWidth)), height = Math.max(220, Math.floor(plot.clientHeight));
      const left = 64, right = 22, top = 18, bottom = 54;
      tip.hidden = true; plot.querySelector('svg')?.remove();
      const svg = d3.select(plot).insert('svg', ':first-child').attr('viewBox', `0 0 ${width} ${height}`).attr('width', width).attr('height', height).attr('role', 'img')
        .attr('aria-label', `${axisName(s.x, s.xs)} across, ${axisName(s.y, s.ys)} up, means for ${shown.length} of ${filtered.length} ${{regional: 'regions', income: 'income groups', national: 'countries and territories', municipal: 'municipalities'}[s.level]}.`);
      table(filtered);
      const colours = colouring();
      if (!shown.length) { key(colours, {}); svg.append('text').attr('class', 'rel-empty').attr('x', width / 2).attr('y', height / 2).attr('text-anchor', 'middle').text('No values to show for these choices'); plot.setAttribute('aria-busy', 'false'); return; }
      const scale = (values, log, range, spec) => {
        let lo = d3.min(values), hi = d3.max(values);
        if (log) { if (lo === hi) { lo /= 2; hi *= 2; } return d3.scaleLog().domain([lo / 1.4, hi * 1.4]).range(range); }
        if (lo === hi) hi = lo + 1;
        const sc = d3.scaleLinear().domain([Math.min(0, lo), hi * 1.05]).nice().range(range), [d0, d1] = sc.domain();
        return spec.kind === 'pct' && hi <= 100 && d1 > 100 ? sc.domain([d0, 100]) : sc; // a share stops at 100%
      };
      // bubbles keep clear of the axes: the biggest is drawn whole
      const maxR = s.style === 'bubbles' ? Math.max(14, Math.min(40, Math.min(width, height) / 14)) : 0;
      const x = scale(shown.map(r => r.x), s.logX, [left + maxR, width - right - maxR], s.xs), y = scale(shown.map(r => r.y), s.logY, [height - bottom - maxR, top + maxR], s.ys);
      // a log scale is marked at 1, 2 and 5 of each tenfold; over a narrow range (one country's municipalities) at more steps
      const ticks = (sc, log, n) => {
        if (!log) return sc.ticks(n);
        const all = sc.ticks(n), main = all.filter(t => [1, 2, 5].includes(Math.round(t / 10 ** Math.floor(Math.log10(t)))));
        return main.length >= 3 ? main : all.filter((t, i) => i % Math.ceil(all.length / n) === 0);
      };
      const xt = ticks(x, s.logX, Math.max(3, Math.floor(width / 110))), yt = ticks(y, s.logY, Math.max(3, Math.floor(height / 70)));
      svg.append('defs').append('clipPath').attr('id', 'rel-clip').append('rect').attr('x', left).attr('y', top).attr('width', width - left - right).attr('height', height - top - bottom);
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

      // circles: a little bigger on a big chart, smaller when there are thousands
      const many = shown.length > 600, base = many ? 2.4 : shown.length <= 40 ? Math.max(5, Math.min(7.5, Math.min(width, height) / 80)) : Math.max(4.2, Math.min(6, Math.min(width, height) / 110));
      const extra = {};
      let radius = () => base, fill = r => colours?.of(r) || ONE_COLOUR, opacity = many ? .6 : .78;
      if (s.style === 'bubbles') {
        const sized = shown.filter(r => finite(r.size) && r.size > 0), max = d3.max(sized, r => r.size) || 1;
        radius = r => finite(r.size) && r.size > 0 ? Math.max(1.5, maxR * Math.sqrt(r.size / max)) : 1.5; opacity = .62;
        const top1 = nice1(max * .9);
        extra.samples = [top1, nice1(top1 / 5), nice1(top1 / 25)].filter((v, i, a) => a.indexOf(v) === i).map(v => ({v, r: maxR * Math.sqrt(v / max)}));
      }
      if (s.style === 'thirds') {
        const thirds = M.thirds || (values => { const v = values.filter(finite).sort((a, b) => a - b), q = p => v[Math.round((v.length - 1) * p)]; return [q(1 / 3), q(2 / 3)]; });
        const index = M.classIndex || ((v, b) => v <= b[0] ? 0 : v <= b[1] ? 1 : 2);
        extra.xb = thirds(shown.map(r => r.x)); extra.yb = thirds(shown.map(r => r.y));
        fill = r => BIVARIATE[index(r.y, extra.yb)][index(r.x, extra.xb)];
        const lines = svg.append('g').attr('class', 'rel-thirds');
        extra.xb.forEach(v => lines.append('line').attr('x1', x(v)).attr('x2', x(v)).attr('y1', top).attr('y2', height - bottom));
        extra.yb.forEach(v => lines.append('line').attr('y1', y(v)).attr('y2', y(v)).attr('x1', left).attr('x2', width - right));
      }
      if (s.style === 'clouds' && colours?.group) {
        // where each group's places gather: the density of its circles, shaded in its colour
        const bw = Math.max(12, Math.min(width, height) / 24), clouds = svg.append('g').attr('class', 'rel-clouds').attr('clip-path', 'url(#rel-clip)');
        const groups = d3.group(shown, colours.group);
        for (const [name, rows] of groups) {
          if (!name || rows.length < 3) continue;
          const colour = colours.of(rows[0]), density = d3.contourDensity().x(r => x(r.x)).y(r => y(r.y)).size([width, height]).bandwidth(bw).thresholds(6)(rows);
          clouds.append('g').selectAll('path').data(density.slice(1)).join('path').attr('d', d3.geoPath()).attr('fill', colour).attr('fill-opacity', .1).attr('stroke', colour).attr('stroke-opacity', .45).attr('stroke-width', .8);
        }
        radius = () => many ? 1.8 : 3.2; opacity = .85;
      }
      key(colours, extra);
      const order = s.style === 'bubbles' ? shown.slice().sort((a, b) => radius(b) - radius(a)) : shown;
      const points = svg.append('g').selectAll('g').data(order).join('g').attr('class', 'rel-point')
        .attr('transform', r => `translate(${x(r.x)},${y(r.y)})`).attr('tabindex', many ? -1 : 0).attr('role', 'button')
        .attr('aria-label', r => `${r.name}: ${C.format(r.x, s.xs.kind)} across, ${C.format(r.y, s.ys.kind)} up`)
        .on('pointerenter pointermove focus', (event, r) => show(event, r)).on('pointerleave blur', () => { tip.hidden = true; })
        .on('click', (event, r) => choose(r.id)).on('keydown', (event, r) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(r.id); } });
      if (!many) points.append('circle').attr('r', r => Math.max(8, radius(r))).attr('fill', 'transparent');
      points.append('circle').attr('class', 'rel-mark').attr('r', radius).attr('fill', fill).attr('fill-opacity', opacity)
        .attr('stroke', s.style === 'thirds' ? 'rgba(20,38,59,.4)' : '#fff').attr('stroke-width', many ? .3 : s.style === 'thirds' ? .6 : .7);
      // Regions and income groups are few: each is named beside its circle, where there is room
      const named = s.level === 'regional' || s.level === 'income' ? shown.slice() : [];
      const sel = shown.find(r => r.id === s.selected);
      if (sel && !named.includes(sel)) named.push(sel);
      // a name keeps off the other names and off the other named circles; failing that, off the other names only, unless
      // the key already names each place by its colour (income groups, UN regions, World Bank regions)
      const overlaps = (a, b) => b[0] < a[2] && a[0] < b[2] && b[1] < a[3] && a[1] < b[3];
      const marks = named.map(r => { const px = x(r.x), py = y(r.y), rr = radius(r); return {r, box: [px - rr, py - rr, px + rr, py + rr]}; });
      const boxes = [];
      for (const r of named) {
        const px = x(r.x), py = y(r.y), rr = radius(r), label = C.shortName(r.name), w = label.length * 6.6 + 6, h = 14;
        if (r === sel) svg.append('circle').attr('cx', px).attr('cy', py).attr('r', rr + 3).attr('class', 'rel-ring').attr('pointer-events', 'none');
        const k = rr * .72; // a corner of the circle
        const spots = [[px + k + 4, py - k - 2, 'start'], [px - k - 4, py - k - 2, 'end'], [px + k + 4, py + k + 12, 'start'], [px - k - 4, py + k + 12, 'end'], [px, py - rr - 5, 'middle'], [px, py + rr + 15, 'middle']]
          .map(([lx, ly, anchor]) => { const bx = anchor === 'start' ? lx : anchor === 'end' ? lx - w : lx - w / 2; return {lx, ly, anchor, box: [bx, ly - h + 3, bx + w, ly + 3]}; })
          .filter(({box}) => box[0] >= left && box[2] <= width - right && box[1] >= top - 4 && box[3] <= height - bottom);
        const free = spot => r === sel || !boxes.some(b => overlaps(spot.box, b));
        const spot = spots.find(sp => free(sp) && !marks.some(m => m.r !== r && overlaps(sp.box, m.box))) || (colours && r !== sel ? null : spots.find(free));
        if (!spot) continue;
        boxes.push(spot.box);
        svg.append('text').attr('x', spot.lx).attr('y', spot.ly).attr('text-anchor', spot.anchor).attr('class', 'rel-label' + (r === sel ? ' is-chosen' : '')).attr('pointer-events', 'none').text(label);
      }
      plot.setAttribute('aria-busy', 'false');
    }
    function show(event, r) {
      const where = s.level === 'municipal' && r.area && r.area !== r.name ? `<p class="muted">${esc(r.area)}</p>` : '';
      const size = s.style === 'bubbles' && finite(r.size) ? `<p>${esc(sizeName())}: <b>${esc(sizeUnit(r.size))}</b></p>` : '';
      tip.innerHTML = `<strong>${esc(r.name)}</strong>${where}<p>${esc(C.output(s.x[0]).label)}: <b>${esc(C.withUnit(r.x, s.xs))}</b></p><p>${esc(C.output(s.y[0]).label)}: <b>${esc(C.withUnit(r.y, s.ys))}</b></p>${size}`;
      tip.hidden = false;
      const box = plot.getBoundingClientRect(), target = event.currentTarget.getBoundingClientRect();
      const px = (event.clientX ?? target.left + target.width / 2) - box.left, py = (event.clientY ?? target.top) - box.top;
      tip.style.left = Math.max(4, Math.min(px + 14, box.width - tip.offsetWidth - 4)) + 'px';
      tip.style.top = Math.max(4, Math.min(py + 12, box.height - tip.offsetHeight - 4)) + 'px';
    }
    // A country, region or income group becomes the site's chosen place, as a click on the map makes it; a municipality
    // is marked on this chart only.
    function choose(id) { s.selected = id; $('rel-find').value = id; draw(); if (s.level !== 'municipal') options.onSelect?.(id); }
    // The data behind the chart, for the Save bar's CSV and Excel: every place at the level (with the region and income
    // group chosen, for countries), including those the chart leaves out (no value, or zero on a log scale).
    let blobURL = null;
    function table(rows) {
      const q = v => v == null ? '' : '"' + String(v).replace(/"/g, '""') + '"';
      const unit = spec => spec.suffix + (spec.calculated ? ' (calculated)' : '');
      const level = s.level, bubbles = s.style === 'bubbles';
      const head = ['release', 'model_year', 'level', ...(level === 'regional' ? ['grouping'] : []), ...(level === 'municipal' ? ['country'] : []), 'place_id', 'place',
        'x_output', 'x_unit', 'x_mean', 'y_output', 'y_unit', 'y_mean', ...(bubbles ? ['size_measure', 'size_value'] : []),
        ...(level === 'national' ? ['income', 'region', 'wb_region'] : []), ...(level === 'municipal' ? ['first_level_area', 'settlement'] : [])];
      const levelName = {regional: 'Regions', income: 'Income groups', national: 'Countries and territories', municipal: 'Municipalities'}[level];
      const lines = [head, ...rows.slice().sort((a, b) => a.name.localeCompare(b.name, 'en')).map(r => [release.version || '', release.model_year || 2020, levelName,
        ...(level === 'regional' ? [s.scheme] : []), ...(level === 'municipal' ? [entityById.get(s.country)?.name || s.country] : []), r.id, r.name,
        s.x[0], unit(s.xs), r.x, s.y[0], unit(s.ys), r.y, ...(bubbles ? [s.size === 'population' ? 'population (people)' : s.size + ' (t/year)', r.size] : []),
        ...(level === 'national' ? [r.income, r.region, r.wb_region || ''] : []), ...(level === 'municipal' ? [r.area, SETTLEMENT[r.urban]?.[0] || ''] : [])])];
      if (blobURL) URL.revokeObjectURL(blobURL);
      const csv = '﻿' + lines.map(l => l.map(q).join(',')).join('\r\n') + '\r\n';
      blobURL = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
      // the Save bar reads the text here: the page's rules do not let it fetch a blob: link
      $('rel-csv').spotCSV = csv; $('rel-csv').href = blobURL; $('rel-csv').download = `SPOT_2020_${s.x[0]}_${s.x[1]}_vs_${s.y[0]}_${s.y[1]}_means.csv`;
    }
    // What a saved picture says under the chart, and its title (the Save bar, save.js).
    function caption() {
      const what = {regional: `a region (${s.scheme})`, income: 'an income group', national: 'a country or territory', municipal: `a municipality of ${entityById.get(s.country)?.name || s.country}`}[s.level];
      const how = {scatter: '', bubbles: `; circle area shows ${lowerFirst(sizeName())}`, thirds: '; colours show thirds of the places shown on each measure', clouds: '; shading shows where each group’s places gather'}[s.style];
      return `Each circle is ${what}, placed by its released means${how}`;
    }
    function savedTitle() {
      const where = {regional: GROUPING_PLURAL[s.scheme] || 'regions', income: 'income groups', national: 'countries', municipal: `municipalities of ${entityById.get(s.country)?.name || s.country}`}[s.level];
      return `${$('rel-title').textContent}, ${where}`;
    }
    // Redrawn whenever the frame changes size: the window, the pane on a phone, full screen.
    let frame = 0;
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(draw); }).observe(plot);
    refresh();
    const view = {resize: draw, caption, title: savedTitle,
      // the site's chosen place: marked here, and at Municipalities the chart moves to its country
      select(id) {
        s.selected = id;
        if (s.level === 'municipal' && entityById.has(id) && id !== s.country) { s.country = id; syncControls(); refresh(); return; }
        if ($('rel-find').querySelector(`option[value="${CSS.escape(id)}"]`)) $('rel-find').value = id;
        draw();
      }};
    api.active = view;
    return view;
  }

  const api = {create, PRESETS, STYLES, LEVELS};
  if (typeof window !== 'undefined') window.SPOTRelationships = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
