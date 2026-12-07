'use strict';
// Charts (the tab was called Compare until 7 Dec 2026): chosen places, top countries or a whole grouping, in one of four chart styles picked from tiles at
// the top of the left pane, as the Maps tab's Map style (Ed, 7 Dec 2026). Each style shows only its own choices:
// - Ranges: each row the released mean (dot), 5th–95th percentile range (line), quartiles (crosses) and median
//   (hollow square).
// - Bars, Stacked bars and Grouped bars: released means, built by bars.js, which only offers what can honestly go
//   together (parts that add up to their total, one unit and basis per axis, no sums of ranges).
// The chart sits in a frame with its key underneath, then the Save bar, as on the Maps tab.
(function () {
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const MAX = 12, MAX_MEASURES = 6;
  async function json(url) {
    const response = await fetch(url, {headers: {Accept: 'application/json'}});
    if (!response.ok) { let message = 'Results could not be loaded.'; try { message = (await response.json()).error?.message || message; } catch {} throw Error(message); }
    return response.json();
  }
  // Groupings a chart can show whole, in the order the place list gives them.
  const GROUPINGS = [['UN Region', 'UN regions'], ['UN Subregion', 'UN subregions'], ['OECD region', 'OECD regions'], ['World Bank region', 'World Bank regions'], ['Income category', 'Income groups']];
  // The split Stacked bars opens on, from the output chosen before (as the Maps tab's pies).
  const SPLIT_FOR = {plas_em: 'em_source', debris: 'em_fate', burned: 'em_fate', litter: 'em_source', uncol_em: 'em_source', collection_em: 'em_source', disposal_em: 'em_source', recycling_em: 'em_source',
    plastic: 'pwg_type', rigid: 'pwg_type', flexible: 'pwg_type', msw: 'msw_fate', coverage: 'msw_fate', uncollected: 'msw_fate', controlled: 'disposal', uncontrolled: 'disposal', compost: 'msw_fate',
    incineration: 'msw_fate', recycling: 'recycling', sdg: 'msw_fate', mismanaged: 'msw_dest', msw_burned: 'msw_burned', exposed: 'exposed', exposed_uncol: 'exposed', exposed_formal: 'exposed', exposed_informal: 'exposed'};

  function create(options) {
    const C = window.SPOTCatalog, B = window.SPOTBars, root = options.root;
    const entities = new Map(options.entities.map(e => [e.id, e])), groups = new Map((options.groups || []).map(g => [g.id, g]));
    const release = options.release || {}, edition = (release.model_year || 2020) + ' (SPOT ' + (release.version || release.model_version || '') + ')';
    // The model year goes by the heading; the release version is in the page footer.
    const year = String(release.model_year || 2020);
    // Opens on stacked bars of plastic emissions by source for the top 20 countries, largest first (Ed, 7 Dec 2026).
    const s = {style: 'stacked', mode: 'rank', output: C.DEFAULT.output, unit: C.DEFAULT.unit, places: ['IND', 'CHN', 'NGA', 'USA', 'world:world'].filter(id => entities.has(id) || groups.has(id)),
      top: '20', region: 'all', income: 'all', order: 'desc', log: false, focus: null, revision: 0, rows: [],
      range: true, split: 'em_source', stackUnit: 'mass', splitOutput: 'plas_em', groupFrom: 'em_fate', basis: 'mass:t/year',
      measures: [{output: 'debris', unit: 'mass'}, {output: 'burned', unit: 'mass'}], grouping: 'UN Region', world: true, orient: 'across', hidden: []};
    const cache = new Map();
    const nameOf = id => entities.get(id)?.name || C.groupName(groups.get(id)) || id;
    const bars = () => s.style !== 'ranges';

    root.innerHTML = `
      <aside class="analysis-controls" aria-label="Chart choices">
        <h1 class="sr-only">Charts</h1>
        <section class="control-group"><h2 class="control-heading" id="cmp-style-heading">Chart style</h2>
          <div id="cmp-style-box" class="map-style-box"></div>
        </section>
        <section class="control-group"><h2 class="control-heading">Places</h2>
          <div class="segmented wide cmp-modes" role="radiogroup" aria-label="Places">${[['selected', 'Chosen'], ['rank', 'Top countries'], ['grouping', 'Groupings']].map(([m, l]) => `<button type="button" role="radio" aria-checked="${s.mode === m}" data-mode="${m}">${l}</button>`).join('')}</div>
          <div id="cmp-selected-controls" class="cmp-mode-panel"${s.mode === 'selected' ? '' : ' hidden'}>
            <ul id="cmp-chips" class="entity-chips" aria-label="Places in the chart"></ul>
            <div class="control"><label for="cmp-add">Add a place <span class="muted">(up to ${MAX})</span></label><select id="cmp-add"></select></div>
          </div>
          <div id="cmp-rank-controls" class="cmp-mode-panel"${s.mode === 'rank' ? '' : ' hidden'}>
            <div class="control"><label for="cmp-top">Show</label><select id="cmp-top"><option value="10">Top 10</option><option value="20" selected>Top 20</option><option value="50">Top 50</option><option value="all">All countries</option></select></div>
            <div class="control"><label for="cmp-region">Region</label><select id="cmp-region"><option value="all">All regions</option></select></div>
            <div class="control"><label for="cmp-income">Income group</label><select id="cmp-income"><option value="all">All income groups</option></select></div>
            <div class="control"><label for="cmp-focus">Highlight</label><select id="cmp-focus"><option value="">None</option></select></div>
          </div>
          <div id="cmp-grouping-controls" class="cmp-mode-panel"${s.mode === 'grouping' ? '' : ' hidden'}>
            <div class="control"><label for="cmp-grouping">Grouping</label><select id="cmp-grouping">${GROUPINGS.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select></div>
            <label class="check"><input type="checkbox" id="cmp-world" checked> With the world</label>
          </div>
          <div class="control"><label for="cmp-order">Order</label><select id="cmp-order"></select></div>
          <div class="cmp-layout">
            <div class="segmented" role="radiogroup" aria-label="Bars" id="cmp-orient"><button type="button" role="radio" aria-checked="true" data-orient="across" title="Bars across"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h13M4 12h9M4 18h15"/></svg>Across</button><button type="button" role="radio" aria-checked="false" data-orient="up" title="Columns up"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 20V8M12 20V12M18 20V5"/></svg>Up</button></div>
            <label class="check" id="cmp-log-label"><input type="checkbox" id="cmp-log"> Log scale</label>
          </div>
        </section>
        <div class="control-foot"><button type="button" data-open-methods class="definitions-button"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M12 11v6M12 7.2v.1"/></svg>Definitions and methods</button></div>
      </aside>
      <div class="analysis-view compare-main">
        <div class="plot-heading"><h2 id="cmp-title">Plastic emissions</h2><span id="cmp-unit-label" class="plot-edition"></span></div>
        <div id="cmp-status" class="compare-status" role="status" aria-live="polite"></div>
        <div class="cmp-frame">
          <div id="cmp-chart" class="compare-chart" aria-busy="true"></div>
          <ul id="cmp-ranges-key" class="interval-legend cmp-frame-key" aria-label="How to read the chart">
            <li><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5" class="mk-mean"/></svg>Mean</li>
            <li><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="3.5" width="9" height="9" class="mk-median"/></svg>Median</li>
            <li><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" class="mk-quartile"/></svg>Lower and upper quartiles</li>
            <li><svg viewBox="0 0 28 16" aria-hidden="true"><path d="M2 8h24M2 4v8M26 4v8" class="mk-range"/></svg>5th to 95th percentile</li>
          </ul>
          <ul id="cmp-bar-key" class="bar-key cmp-frame-key" aria-label="Key" hidden></ul>
        </div>
        <details class="chart-data"><summary>Data <a id="cmp-download" class="download-link" href="#" data-download="compare">Download CSV ↓</a></summary>
          <div class="table-scroll"><table><caption id="cmp-caption" class="sr-only"></caption><thead id="cmp-thead"></thead><tbody id="cmp-table"></tbody></table></div></details>
      </div>`;
    const $ = id => root.querySelector('#' + id);

    // ---------- the chart style pane ----------
    const opt = (value, label, chosen, off) => `<option value="${esc(value)}"${chosen ? ' selected' : ''}${off ? ' disabled' : ''}>${esc(label)}</option>`;
    const field = (id, label, control) => `<div class="map-style-field"><label for="${id}">${esc(label)}</label>${control}</div>`;
    function outputOptions(chosen, fits = () => true) {
      return C.GROUPS.map(g => '<optgroup label="' + esc(g.label) + '">' + g.outputs.map(o => opt(o.id, o.label, o.id === chosen, !fits(o))).join('') + '</optgroup>').join('');
    }
    function unitOptions(output, chosen) {
      return C.unitsFor(output, 'national').map(spec => opt(spec.unit, spec.missing ? spec.label + ' (not in the release)' : C.unitLabel(spec), spec.unit === chosen, !spec.available)).join('');
    }
    function splitOptions(chosen, own) {
      return '<optgroup label="Parts of a total">' + B.SPLITS.map(sp => opt(sp.id, sp.label, sp.id === chosen)).join('') + '</optgroup>' +
        '<optgroup label="Countries by group">' + B.PLACE_SPLITS.map(sp => opt(sp.id, 'By ' + sp.label.replace(/^UN/, 'UN').replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase()), sp.id === chosen)).join('') + '</optgroup>' +
        (own ? '<optgroup label="Your own">' + opt('own', 'Choose measures', chosen === 'own') + '</optgroup>' : '');
    }
    const placeFits = o => o.units.some(u => (u.kind === 'mass' || u.kind === 'people') && C.available(u, 'national'));
    function stackUnitSelect(split) {
      const units = B.stackUnits(split, s.splitOutput), chosen = units.find(u => u.unit === s.stackUnit && u.available) || units[0];
      s.stackUnit = chosen.unit;
      return '<select id="cmp-stack-unit">' + units.map(u => opt(u.unit, B.unitName(u), u.unit === chosen.unit, !u.available)).join('') + '</select>';
    }
    function styleMarkup() {
      const tiles = '<div class="map-style-tiles" role="radiogroup" aria-labelledby="cmp-style-heading">' + Object.entries(B.STYLES).map(([k, label]) =>
        `<label class="map-style-tile${s.style === k ? ' is-on' : ''}"><input type="radio" name="cmp-style" value="${k}"${s.style === k ? ' checked' : ''}><svg class="map-style-ic" viewBox="0 0 30 30" aria-hidden="true">${B.STYLE_PICS[k]}</svg><span>${esc(label)}</span></label>`).join('') + '</div>';
      let body = '';
      if (s.style === 'ranges' || s.style === 'bars') {
        body += field('cmp-output', 'Output', '<select id="cmp-output">' + outputOptions(s.output) + '</select>') + field('cmp-unit', 'Unit', '<select id="cmp-unit">' + unitOptions(s.output, s.unit) + '</select>');
        if (s.style === 'bars') body += `<label class="check"><input type="checkbox" id="cmp-range"${s.range ? ' checked' : ''}> 5th to 95th percentile</label>`;
      }
      if (s.style === 'stacked' || s.style === 'grouped') {
        const which = s.style === 'stacked' ? s.split : s.groupFrom, split = which === 'own' ? null : B.splitOf(which);
        body += field('cmp-split', s.style === 'stacked' ? 'Split' : 'Side by side', '<select id="cmp-split">' + splitOptions(which, s.style === 'grouped') + '</select>');
        if (split && B.isPlace(split)) body += field('cmp-split-output', 'Measure', '<select id="cmp-split-output">' + outputOptions(s.splitOutput, placeFits) + '</select>');
        if (split) body += field('cmp-stack-unit', s.style === 'stacked' ? 'Bar length' : 'Unit', stackUnitSelect(split));
        if (!split) {
          const bases = B.bases(), basis = bases.find(b => b.id === s.basis) || bases[0], list = B.measuresIn(basis.id), mine = B.groupedMeasures(s);
          s.basis = basis.id;
          body += field('cmp-basis', 'Unit', '<select id="cmp-basis">' + bases.map(b => opt(b.id, b.label, b.id === basis.id)).join('') + '</select>');
          body += '<ul class="entity-chips cmp-measure-chips" aria-label="Measures">' + mine.map(m => `<li class="entity-chip"><i class="cmp-chip-swatch" style="background:${esc(m.colour)}"></i><span>${esc(m.label)}</span><button type="button" data-measure="${esc(m.key)}" aria-label="Remove ${esc(m.label)}"${mine.length <= 1 ? ' disabled' : ''}>×</button></li>`).join('') + '</ul>';
          const taken = new Set(mine.map(m => m.key)), groupsOf = [...new Set(list.map(m => m.group))];
          body += field('cmp-add-measure', 'Add a measure', '<select id="cmp-add-measure"' + (mine.length >= MAX_MEASURES ? ' disabled' : '') + '><option value="">Choose a measure</option>' +
            groupsOf.map(g => '<optgroup label="' + esc(g) + '">' + list.filter(m => m.group === g).map(m => opt(m.output, m.label, false, taken.has(m.output))).join('') + '</optgroup>').join('') + '</select>');
        }
      }
      return tiles + '<div class="map-style-panel" role="group" aria-label="' + esc(B.STYLES[s.style]) + ' choices">' + body + '</div>';
    }
    function setStyle(style) {
      if (style === s.style) return;
      if (style === 'stacked' && (s.style === 'ranges' || s.style === 'bars') && SPLIT_FOR[s.output]) s.split = SPLIT_FOR[s.output];
      if (style === 'grouped' && s.style === 'stacked') s.groupFrom = s.split;
      if (style === 'stacked' && s.style === 'grouped' && s.groupFrom !== 'own') s.split = s.groupFrom;
      s.style = style; s.hidden = [];
    }
    function renderStyle() {
      const box = $('cmp-style-box'), was = box.contains(document.activeElement) ? document.activeElement.id : null;
      box.innerHTML = styleMarkup();
      if (was) box.querySelector('#' + was)?.focus();
      const on = (id, apply) => box.querySelector('#' + id)?.addEventListener('change', event => { apply(event.target.value, event.target); changed(); });
      box.querySelectorAll('input[name="cmp-style"]').forEach(input => input.addEventListener('change', () => { setStyle(input.value); changed(); }));
      on('cmp-output', v => { s.output = v; const spec = C.resolve(s.output, s.unit, 'national'); if (spec) s.unit = spec.unit; });
      on('cmp-unit', v => { s.unit = v; });
      on('cmp-range', (v, el) => { s.range = el.checked; });
      on('cmp-split', v => { if (s.style === 'stacked') s.split = v; else s.groupFrom = v; s.hidden = []; });
      on('cmp-split-output', v => { s.splitOutput = v; });
      on('cmp-stack-unit', v => { s.stackUnit = v; });
      on('cmp-basis', v => { s.basis = v; s.measures = B.measuresIn(v).slice(0, 2).map(m => ({output: m.output, unit: m.unit})); s.hidden = []; });
      on('cmp-add-measure', v => { const m = B.measuresIn(s.basis).find(x => x.output === v); if (m && s.measures.length < MAX_MEASURES) s.measures = [...B.groupedMeasures(s).map(x => ({output: x.key, unit: x.spec.unit})), {output: m.output, unit: m.unit}]; });
      box.querySelectorAll('[data-measure]').forEach(b => b.addEventListener('click', () => { s.measures = s.measures.filter(m => m.output !== b.dataset.measure); s.hidden = s.hidden.filter(k => k !== b.dataset.measure); changed(); }));
    }
    function changed() { renderStyle(); layoutControls(); refresh(); }

    // ---------- places ----------
    function placesSelect(select, first) {
      select.replaceChildren(new Option(first, ''));
      const add = (label, list) => { const g = document.createElement('optgroup'); g.label = label; list.forEach(x => g.append(new Option(x.name, x.id))); select.append(g); };
      add('Countries and territories', [...entities.values()].sort((a, b) => a.name.localeCompare(b.name, 'en')));
      if (select.id === 'cmp-add') for (const scheme of ['World', 'UN Region', 'UN Subregion', 'UN Intermediate region', 'OECD region', C.WB, 'Income category'])
        add(scheme === C.WB ? 'World Bank region (calculated)' : scheme, [...groups.values()].filter(g => g.scheme === scheme && g.name !== 'NA').map(g => ({id: g.id, name: C.groupName(g, true)})).sort((a, b) => a.name.localeCompare(b.name, 'en')));
    }
    function chips() {
      // Chips say 'WB' for World Bank so each stays on one line; the title has the full name.
      $('cmp-chips').innerHTML = s.places.map(id => `<li class="entity-chip"><span title="${esc(nameOf(id))}">${esc(nameOf(id).replace(/ \(World Bank\)$/, ' (WB)'))}</span><button type="button" data-remove="${esc(id)}" aria-label="Remove ${esc(nameOf(id))}" ${s.places.length <= 1 ? 'disabled' : ''}>×</button></li>`).join('');
      $('cmp-chips').querySelectorAll('[data-remove]').forEach(b => b.addEventListener('click', () => { s.places = s.places.filter(id => id !== b.dataset.remove); chips(); refresh(); }));
      $('cmp-add').disabled = s.places.length >= MAX;
    }
    function mode(next) {
      s.mode = next;
      if (next !== 'selected' && s.order === 'chosen') s.order = 'desc';
      root.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.mode === next)));
      $('cmp-selected-controls').hidden = next !== 'selected'; $('cmp-rank-controls').hidden = next !== 'rank'; $('cmp-grouping-controls').hidden = next !== 'grouping';
      layoutControls(); refresh();
    }
    // Order, the bars' direction and the log scale: what suits the style and the places.
    function layoutControls() {
      const order = $('cmp-order'), choices = [['desc', 'Largest first'], ['asc', 'Smallest first'], ['az', 'A to Z']].concat(s.mode === 'selected' ? [['chosen', 'As chosen']] : []);
      if (!choices.some(([v]) => v === s.order)) s.order = 'desc';
      order.innerHTML = choices.map(([v, l]) => opt(v, l, v === s.order)).join('');
      $('cmp-orient').hidden = !bars(); $('cmp-log-label').hidden = bars();
      root.querySelectorAll('[data-orient]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.orient === s.orient)));
    }
    renderStyle(); placesSelect($('cmp-add'), 'Choose a place to add'); placesSelect($('cmp-focus'), 'None'); chips(); layoutControls();
    C.fillRegionFilter($('cmp-region'), [...entities.values()]);
    ['LIC', 'LMC', 'UMC', 'HIC'].forEach(code => $('cmp-income').append(new Option(C.INCOME[code], code)));
    $('cmp-add').addEventListener('change', () => { const id = $('cmp-add').value; $('cmp-add').value = ''; if (id && !s.places.includes(id) && s.places.length < MAX) { s.places.push(id); chips(); refresh(); } });
    root.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => mode(b.dataset.mode)));
    root.querySelectorAll('[data-orient]').forEach(b => b.addEventListener('click', () => { s.orient = b.dataset.orient; layoutControls(); draw(); }));
    [['cmp-top', 'top'], ['cmp-order', 'order'], ['cmp-region', 'region'], ['cmp-income', 'income'], ['cmp-focus', 'focus'], ['cmp-grouping', 'grouping']].forEach(([id, key]) => $(id).addEventListener('change', () => { s[key] = $(id).value || null; refresh(); }));
    $('cmp-world').addEventListener('change', () => { s.world = $('cmp-world').checked; refresh(); });
    $('cmp-log').addEventListener('change', () => { s.log = $('cmp-log').checked; draw(); });
    $('cmp-bar-key').addEventListener('click', event => {
      const b = event.target.closest('[data-part]'); if (!b || !s.model) return;
      const k = b.dataset.part, hidden = new Set(s.hidden);
      if (hidden.has(k)) hidden.delete(k); else if (s.model.shown.length > 1) hidden.add(k);
      s.hidden = [...hidden]; refresh();
    });

    // ---------- data ----------
    function values(level, metric, scheme) {
      const params = new URLSearchParams({level, family: metric.family, metric: metric.id}); if (scheme) params.set('scheme', scheme);
      const url = '/api/values?' + params;
      if (!cache.has(url)) { if (cache.size > 60) cache.delete(cache.keys().next().value); cache.set(url, json(url).catch(e => { cache.delete(url); throw e; })); }
      return cache.get(url);
    }
    async function refresh() {
      const revision = ++s.revision;
      $('cmp-chart').setAttribute('aria-busy', 'true'); status('Loading…');
      try {
        if (bars()) await refreshBars(revision); else await refreshRanges(revision);
      } catch (error) {
        if (revision !== s.revision) return;
        status(error.message, true); $('cmp-chart').setAttribute('aria-busy', 'false');
      }
    }
    async function refreshRanges(revision) {
      const spec = C.resolve(s.output, s.unit, 'national');
      if (!spec) return;
      const metric = C.source(spec);
      const national = await values('national', metric);
      let rows;
      if (s.mode === 'rank') {
        const inRegion = C.regionFilter(s.region);
        rows = national.rows.filter(r => inRegion(r) && (s.income === 'all' || r.income === s.income))
          .map(r => ({id: r.id, name: r.name, stats: C.statistics(r.v, spec, r.population)}));
        const ranked = C.ranks(rows, r => r.stats.mean);
        rows.forEach(r => { r.rank = ranked.ranks.get(r.id) || null; });
        rows = rows.filter(r => r.rank).sort((a, b) => s.order === 'asc' ? b.rank - a.rank : a.rank - b.rank);
        s.rankCount = ranked.count;
        const n = s.top === 'all' ? rows.length : Number(s.top), shown = rows.slice(0, n);
        if (s.focus && !shown.some(r => r.id === s.focus)) { const extra = rows.find(r => r.id === s.focus); if (extra) shown.push({...extra, extra: true}); }
        rows = s.order === 'az' ? shown.sort((a, b) => a.name.localeCompare(b.name, 'en')) : shown;
      } else {
        const ids = placeIds(), schemes = [...new Set(ids.filter(id => groups.has(id)).map(id => groups.get(id).scheme))];
        const regional = await Promise.all(schemes.map(scheme => values('regional', metric, scheme)));
        const byId = new Map(national.rows.concat(...regional.map(r => r.rows)).map(r => [r.id, r]));
        rows = ids.map(id => byId.get(id)).filter(Boolean).map(r => ({id: r.id, name: nameOf(r.id), group: groups.has(r.id), stats: C.statistics(r.v, spec, r.population)}));
        if (s.order !== 'chosen') rows = B.order(rows, s.order, r => r.stats.mean);
      }
      if (revision !== s.revision) return;
      s.rows = rows; s.spec = spec; s.metric = metric; s.model = null;
      status(''); draw(); table(); links();
    }
    // The places a chosen or grouping chart shows, as ids.
    function placeIds() {
      if (s.mode === 'grouping') {
        const list = [...groups.values()].filter(g => g.scheme === s.grouping && g.name !== 'NA').map(g => g.id);
        return (s.world && groups.has('world:world') ? ['world:world'] : []).concat(list);
      }
      return s.places;
    }
    async function refreshBars(revision) {
      const metrics = B.metricsFor(s);
      if (!metrics.length) throw Error('Choose at least one measure.');
      const ids = s.mode === 'rank' ? [] : placeIds();
      const schemes = [...new Set(ids.filter(id => groups.has(id)).map(id => groups.get(id).scheme))];
      const national = await Promise.all(metrics.map(m => values('national', m)));
      const regional = await Promise.all(schemes.flatMap(scheme => metrics.map(m => values('regional', m, scheme))));
      if (revision !== s.revision) return;
      const vals = new Map(metrics.map(m => [B.key(m), new Map()]));
      national.forEach((res, i) => res.rows.forEach(r => vals.get(B.key(metrics[i])).set(r.id, r.v)));
      regional.forEach((res, i) => res.rows.forEach(r => vals.get(B.key(metrics[i % metrics.length])).set(r.id, r.v)));
      const nation = new Map(national[0].rows.map(r => [r.id, r]));
      const regionRows = new Map(regional.flatMap(res => res.rows).map(r => [r.id, r]));
      let places;
      if (s.mode === 'rank') {
        const inRegion = C.regionFilter(s.region);
        places = national[0].rows.filter(r => inRegion(r) && (s.income === 'all' || r.income === s.income)).map(r => ({id: r.id, name: r.name, group: false, population: r.population}));
      } else {
        places = ids.map(id => {
          if (entities.has(id)) { const r = nation.get(id); return {id, name: nameOf(id), group: false, population: r?.population}; }
          const r = regionRows.get(id); return r ? {id, name: nameOf(id), group: true, population: r.population, members: r.members} : null;
        }).filter(Boolean);
      }
      const model = B.build(s, places, vals, nation);
      let rows = model.rows;
      if (s.mode === 'rank') {
        rows = B.order(rows.filter(r => finite(model.size(r))), s.order === 'asc' ? 'asc' : 'desc', model.size);
        s.rankCount = rows.length;
        const n = s.top === 'all' ? rows.length : Number(s.top), shown = rows.slice(0, n);
        if (s.focus && !shown.some(r => r.id === s.focus)) { const extra = rows.find(r => r.id === s.focus); if (extra) shown.push({...extra, extra: true}); }
        rows = s.order === 'az' ? B.order(shown, 'az') : shown;
      } else if (s.order !== 'chosen') rows = B.order(rows, s.order, model.size);
      model.rows = rows;
      s.model = model; s.rows = rows;
      status(''); draw(); table(); links();
    }
    function status(text, error) { $('cmp-status').textContent = text || ''; $('cmp-status').classList.toggle('error', Boolean(error)); }
    let blobURL = null;
    function links() {
      const a = $('cmp-download');
      if (s.model) {
        const csv = B.csv(s.model, release);
        if (blobURL) URL.revokeObjectURL(blobURL);
        blobURL = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
        // the Save bar reads the text here: the page's rules do not let it fetch a blob: link
        a.spotCSV = csv; a.href = blobURL; a.download = 'SPOT_2020_' + s.model.title.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') + '_means.csv';
        a.removeAttribute('data-download'); a.title = 'Released means as drawn';
        return;
      }
      delete a.spotCSV; a.removeAttribute('download'); a.dataset.download = 'compare';
      const ids = s.rows.map(r => r.id).slice(0, 300), m = s.metric;
      a.href = '/api/download?' + new URLSearchParams({entities: ids.join(','), family: m.family, metric: m.id, statistic: 'all'});
      a.title = s.spec.calculated ? 'The CSV holds the released mass; per person values are calculated on screen.' : s.rows.some(r => r.stats.region) ? 'All six released statistics; World Bank regions have the calculated mean only' : 'All six released statistics';
    }

    // ---------- drawing ----------
    function draw() {
      if (root.closest('[hidden]')) return;
      $('cmp-ranges-key').hidden = bars(); $('cmp-bar-key').hidden = !bars();
      if (bars()) return drawBars();
      const box = $('cmp-chart'); if (!s.spec) return;
      const spec = s.spec, out = C.output(s.output), rows = s.rows;
      $('cmp-title').textContent = out.label + (s.mode === 'rank' ? ': countries ranked' : '');
      $('cmp-unit-label').textContent = (spec.kind === 'pct' ? spec.label : spec.suffix) + (spec.calculated ? ', calculated from released means' : '') + ' · ' + year;
      if (!rows.length) { box.innerHTML = '<p class="chart-empty">No released values match these choices.</p>'; box.setAttribute('aria-busy', 'false'); return; }
      const width = Math.max(320, box.clientWidth || 800), narrow = width < 620, labelW = narrow ? 120 : 220, rankW = s.mode === 'rank' ? 34 : 0, right = 70;
      const rowH = 30, top = 14, height = top + rows.length * rowH + 30;
      const all = rows.flatMap(r => [r.stats.mean, r.stats.p5, r.stats.p95, r.stats.q1, r.stats.q3, r.stats.median]).filter(finite);
      const positive = all.filter(v => v > 0), log = s.log && positive.length > 1;
      const hi = Math.max(...all, 0) || 1, lo = log ? Math.min(...positive) : Math.min(0, ...all);
      const x = (log ? d3.scaleLog().domain([lo / 1.3, hi * 1.3]) : d3.scaleLinear().domain([lo, hi * 1.05]).nice()).range([labelW + rankW, width - right]);
      const X = v => finite(v) && (!log || v > 0) ? x(v) : null;
      const svg = d3.create('svg').attr('viewBox', `0 0 ${width} ${height}`).attr('class', 'compare-svg').attr('role', 'img')
        .attr('aria-label', `${out.label}, ${C.unitLabel(spec)}, ${rows.length} places. The data table lists every value.`);
      const ticks = log ? x.ticks(narrow ? 3 : 6).filter((t, i, a) => a.length < 8 || [1, 2, 5].includes(Number(String(t)[0]))) : x.ticks(narrow ? 3 : 6);
      svg.append('g').attr('class', 'chart-grid').selectAll('line').data(ticks).join('line').attr('x1', x).attr('x2', x).attr('y1', top - 6).attr('y2', height - 24);
      svg.append('g').attr('class', 'chart-axis').selectAll('text').data(ticks).join('text').attr('x', x).attr('y', height - 8).attr('text-anchor', 'middle').text(t => C.compact(t));
      rows.forEach((r, i) => {
        const y = top + i * rowH + rowH / 2, st = r.stats, focus = r.id === s.focus || (s.mode === 'selected' && r.id === options.getEntity?.());
        const g = svg.append('g').attr('class', 'cmp-row' + (focus ? ' focus' : '') + (r.group ? ' group' : '') + (r.extra ? ' extra' : ''));
        if (i % 2 === 0) g.append('rect').attr('x', 0).attr('y', y - rowH / 2).attr('width', width).attr('height', rowH).attr('class', 'cmp-band');
        if (rankW) g.append('text').attr('x', 0).attr('y', y + 4).attr('class', 'cmp-rank').text(r.rank ? r.rank : '');
        const short = C.shortName(r.name), label = g.append('text').attr('x', labelW + rankW - 10).attr('y', y + 4).attr('text-anchor', 'end').attr('class', 'cmp-name').text(short.length > (narrow ? 16 : 30) ? short.slice(0, narrow ? 15 : 29) + '…' : short);
        label.append('title').text(r.name);
        if (X(st.p5) !== null && X(st.p95) !== null) {
          g.append('line').attr('x1', X(st.p5)).attr('x2', X(st.p95)).attr('y1', y).attr('y2', y).attr('class', 'mk-range');
          [st.p5, st.p95].forEach(v => g.append('line').attr('x1', X(v)).attr('x2', X(v)).attr('y1', y - 5).attr('y2', y + 5).attr('class', 'mk-range'));
        }
        [st.q1, st.q3].forEach(v => { if (X(v) !== null) g.append('path').attr('d', `M${X(v) - 4},${y - 4}l8,8M${X(v) + 4},${y - 4}l-8,8`).attr('class', 'mk-quartile'); });
        if (X(st.median) !== null) g.append('rect').attr('x', X(st.median) - 4.5).attr('y', y - 4.5).attr('width', 9).attr('height', 9).attr('class', 'mk-median');
        if (X(st.mean) !== null) g.append('circle').attr('cx', X(st.mean)).attr('cy', y).attr('r', 5.5).attr('class', 'mk-mean');
        const end = Math.max(...[st.p95, st.mean, st.q3].map(X).filter(v => v !== null), labelW + rankW);
        g.append('text').attr('x', Math.min(end + 8, width - right + 6)).attr('y', y + 4).attr('class', 'cmp-value').text(finite(st.mean) ? C.format(st.mean, spec.kind) : 'Unavailable');
        g.append('title').text(`${r.name}: mean ${C.withUnit(st.mean, spec)}` + (st.calculated ? ' (calculated)' : `; median ${C.format(st.median, spec.kind)}; 5th–95th ${C.format(st.p5, spec.kind)} to ${C.format(st.p95, spec.kind)}`));
        g.on('click', () => { if (!r.group) options.onSelect?.(r.id); });
      });
      box.replaceChildren(svg.node()); box.setAttribute('aria-busy', 'false');
      const note = s.mode === 'rank' ? `Ranked by mean among ${s.rankCount} countries and territories${s.region !== 'all' || s.income !== 'all' ? ' in the chosen region and income group' : ''}. Equal means share a rank.` : '';
      const calc = (spec.calculated ? ' Calculated per person values have no range.' : '') + (rows.some(r => r.stats.region) ? ' ' + C.REGION_NOTE : '');
      if (note || calc) { const p = document.createElement('p'); p.className = 'view-note'; p.textContent = note + calc; box.append(p); }
    }
    function drawBars() {
      const box = $('cmp-chart'), model = s.model; if (!model) return;
      $('cmp-title').textContent = model.title;
      $('cmp-unit-label').textContent = model.unitLabel + ' · ' + year;
      B.draw(box, {...model, rows: model.rows.map(r => ({...r, focus: r.id === s.focus}))}, {orient: s.orient, onSelect: options.onSelect});
      box.querySelectorAll('.bar-row').forEach((g, i) => { if (model.rows[i]?.id === s.focus || model.rows[i]?.extra) g.classList.add('focus'); });
      box.setAttribute('aria-busy', 'false');
      $('cmp-bar-key').innerHTML = B.keyMarkup(model);
      $('cmp-bar-key').hidden = !$('cmp-bar-key').innerHTML;
    }
    function table() {
      if (s.model) {
        const t = B.table(s.model), k = s.model.spec?.kind, f = v => esc(finite(v) ? C.format(v, k) : '–');
        $('cmp-caption').textContent = `${s.model.title}, ${s.model.unitLabel}, ${edition}`;
        $('cmp-thead').innerHTML = '<tr><th scope="col">Place</th>' + t.cols.map(c => `<th scope="col" class="number">${esc(c)}</th>`).join('') + '</tr>';
        $('cmp-table').innerHTML = t.rows.map(r => `<tr><th scope="row">${esc(r.name)}</th>${r.cells.map(v => `<td class="number">${f(v)}</td>`).join('')}</tr>`).join('');
        return;
      }
      const k = s.spec.kind, f = v => esc(finite(v) ? C.format(v, k) : '–');
      $('cmp-caption').textContent = `${C.output(s.output).label}, ${C.unitLabel(s.spec)}, ${edition}`;
      $('cmp-thead').innerHTML = '<tr><th scope="col">Rank</th><th scope="col">Place</th><th scope="col" class="number">Mean</th><th scope="col" class="number">5th</th><th scope="col" class="number">25th</th><th scope="col" class="number">Median</th><th scope="col" class="number">75th</th><th scope="col" class="number">95th</th></tr>';
      $('cmp-table').innerHTML = s.rows.map(r => `<tr><td>${r.rank || ''}</td><th scope="row">${esc(r.name)}</th><td class="number">${f(r.stats.mean)}</td><td class="number">${f(r.stats.p5)}</td><td class="number">${f(r.stats.q1)}</td><td class="number">${f(r.stats.median)}</td><td class="number">${f(r.stats.q3)}</td><td class="number">${f(r.stats.p95)}</td></tr>`).join('');
    }

    refresh();
    return {
      resize: draw,
      select(id) { if ((entities.has(id) || groups.has(id)) && !s.places.includes(id)) { s.places = [id, ...s.places].slice(0, MAX); chips(); if (s.mode === 'selected') refresh(); } s.focus = s.focus || null; },
      // From the Maps tab's comparison: these places, chosen places mode.
      setPlaces(ids) {
        const places = [...new Set(ids)].filter(id => entities.has(id) || groups.has(id)).slice(0, MAX);
        if (!places.length) return;
        s.places = places; chips(); mode('selected');
      },
      // for the mock-up and tests
      state: s, setStyle(style) { setStyle(style); changed(); },
    };
  }

  const api = {create};
  if (typeof window !== 'undefined') window.SPOTCompare = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
