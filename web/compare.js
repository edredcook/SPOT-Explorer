'use strict';
// Charts (the tab was called Compare until 7 Dec 2026): chosen places side by side, or every country ranked. Each row
// shows the released mean (dot), 5th–95th percentile range (line),
// quartiles (crosses) and median (hollow square).
(function () {
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const MAX = 12;
  async function json(url) {
    const response = await fetch(url, {headers: {Accept: 'application/json'}});
    if (!response.ok) { let message = 'Results could not be loaded.'; try { message = (await response.json()).error?.message || message; } catch {} throw Error(message); }
    return response.json();
  }

  function create(options) {
    const C = window.SPOTCatalog, root = options.root;
    const entities = new Map(options.entities.map(e => [e.id, e])), groups = new Map((options.groups || []).map(g => [g.id, g]));
    const release = options.release || {}, edition = (release.model_year || 2020) + ' (SPOT ' + (release.version || release.model_version || '') + ')';
    // The model year goes by the heading; the release version is in the page footer.
    const year = String(release.model_year || 2020);
    const s = {mode: 'selected', output: C.DEFAULT.output, unit: C.DEFAULT.unit, places: ['IND', 'CHN', 'NGA', 'USA', 'world:world'].filter(id => entities.has(id) || groups.has(id)),
      top: '20', region: 'all', income: 'all', order: 'desc', log: false, focus: null, revision: 0, rows: []};
    const cache = new Map();
    const nameOf = id => entities.get(id)?.name || C.groupName(groups.get(id)) || id;

    root.innerHTML = `
      <aside class="analysis-controls" aria-label="Comparison choices">
        <h1 class="sr-only">Charts</h1>
        <section class="control-group"><h2 class="control-heading">What</h2>
          <div class="control"><label for="cmp-output">Output</label><select id="cmp-output"></select></div>
          <div class="control"><label for="cmp-unit">Unit</label><select id="cmp-unit"></select></div>
        </section>
        <section class="control-group"><h2 class="control-heading">Which places</h2>
          <div class="segmented wide" role="radiogroup" aria-label="Comparison"><button type="button" role="radio" aria-checked="true" data-mode="selected">Chosen places</button><button type="button" role="radio" aria-checked="false" data-mode="rank">Rank all countries</button></div>
          <div id="cmp-selected-controls">
            <ul id="cmp-chips" class="entity-chips" aria-label="Places in the comparison"></ul>
            <div class="control"><label for="cmp-add">Add a country, territory or region <span class="muted">(up to ${MAX})</span></label><select id="cmp-add"></select></div>
          </div>
          <div id="cmp-rank-controls" hidden>
            <div class="control"><label for="cmp-top">Show</label><select id="cmp-top"><option value="10">Top 10</option><option value="20" selected>Top 20</option><option value="50">Top 50</option><option value="all">All countries</option></select></div>
            <div class="control"><label for="cmp-order">Order</label><select id="cmp-order"><option value="desc">Highest first</option><option value="asc">Lowest first</option></select></div>
            <div class="control"><label for="cmp-region">Region</label><select id="cmp-region"><option value="all">All regions</option></select></div>
            <div class="control"><label for="cmp-income">Income group</label><select id="cmp-income"><option value="all">All income groups</option></select></div>
            <div class="control"><label for="cmp-focus">Highlight</label><select id="cmp-focus"><option value="">None</option></select></div>
          </div>
        </section>
        <label class="check"><input type="checkbox" id="cmp-log"> Log scale</label>
        <div class="control-foot"><button type="button" data-open-methods class="definitions-button"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M12 11v6M12 7.2v.1"/></svg>Definitions and methods</button></div>
      </aside>
      <div class="analysis-view compare-main">
        <div class="plot-heading"><h2 id="cmp-title">Plastic emissions</h2><span id="cmp-unit-label" class="plot-edition"></span></div>
        <ul class="interval-legend" aria-label="How to read the chart">
          <li><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5" class="mk-mean"/></svg>Mean</li>
          <li><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="3.5" width="9" height="9" class="mk-median"/></svg>Median</li>
          <li><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" class="mk-quartile"/></svg>Lower and upper quartiles</li>
          <li><svg viewBox="0 0 28 16" aria-hidden="true"><path d="M2 8h24M2 4v8M26 4v8" class="mk-range"/></svg>5th to 95th percentile</li>
        </ul>
        <div id="cmp-status" class="compare-status" role="status" aria-live="polite"></div>
        <div id="cmp-chart" class="compare-chart" aria-busy="true"></div>
        <details class="chart-data"><summary>Data <a id="cmp-download" class="download-link" href="#" data-download="compare">Download CSV ↓</a></summary>
          <div class="table-scroll"><table><caption id="cmp-caption" class="sr-only"></caption><thead><tr><th scope="col">Rank</th><th scope="col">Place</th><th scope="col" class="number">Mean</th><th scope="col" class="number">5th</th><th scope="col" class="number">25th</th><th scope="col" class="number">Median</th><th scope="col" class="number">75th</th><th scope="col" class="number">95th</th></tr></thead><tbody id="cmp-table"></tbody></table></div></details>
      </div>`;
    const $ = id => root.querySelector('#' + id);

    // ---------- controls ----------
    function outputs() {
      const select = $('cmp-output'); select.replaceChildren();
      for (const group of C.GROUPS) { const og = document.createElement('optgroup'); og.label = group.label; group.outputs.forEach(o => og.append(new Option(o.label, o.id))); select.append(og); }
      select.value = s.output;
    }
    function units() {
      const select = $('cmp-unit'); select.replaceChildren();
      for (const spec of C.unitsFor(s.output, 'national')) {
        const o = new Option(spec.missing ? spec.label + ' (not in the release)' : C.unitLabel(spec), spec.unit); o.disabled = !spec.available; select.append(o);
      }
      const chosen = C.resolve(s.output, s.unit, 'national'); if (chosen) { select.value = chosen.unit; s.unit = chosen.unit; }
    }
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
      root.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.mode === next)));
      $('cmp-selected-controls').hidden = next !== 'selected'; $('cmp-rank-controls').hidden = next !== 'rank';
      refresh();
    }
    outputs(); units(); placesSelect($('cmp-add'), 'Choose a place to add'); placesSelect($('cmp-focus'), 'None'); chips();
    C.fillRegionFilter($('cmp-region'), [...entities.values()]);
    ['LIC', 'LMC', 'UMC', 'HIC'].forEach(code => $('cmp-income').append(new Option(C.INCOME[code], code)));
    $('cmp-output').addEventListener('change', () => { s.output = $('cmp-output').value; units(); refresh(); });
    $('cmp-unit').addEventListener('change', () => { s.unit = $('cmp-unit').value; refresh(); });
    $('cmp-add').addEventListener('change', () => { const id = $('cmp-add').value; $('cmp-add').value = ''; if (id && !s.places.includes(id) && s.places.length < MAX) { s.places.push(id); chips(); refresh(); } });
    root.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => mode(b.dataset.mode)));
    [['cmp-top', 'top'], ['cmp-order', 'order'], ['cmp-region', 'region'], ['cmp-income', 'income'], ['cmp-focus', 'focus']].forEach(([id, key]) => $(id).addEventListener('change', () => { s[key] = $(id).value || null; refresh(); }));
    $('cmp-log').addEventListener('change', () => { s.log = $('cmp-log').checked; draw(); });

    // ---------- data ----------
    function values(level, metric, scheme) {
      const params = new URLSearchParams({level, family: metric.family, metric: metric.id}); if (scheme) params.set('scheme', scheme);
      const url = '/api/values?' + params;
      if (!cache.has(url)) { if (cache.size > 24) cache.delete(cache.keys().next().value); cache.set(url, json(url).catch(e => { cache.delete(url); throw e; })); }
      return cache.get(url);
    }
    async function refresh() {
      const revision = ++s.revision, spec = C.resolve(s.output, s.unit, 'national');
      if (!spec) return;
      const metric = C.source(spec);
      $('cmp-chart').setAttribute('aria-busy', 'true'); status('Loading…');
      try {
        const national = await values('national', metric);
        let rows;
        if (s.mode === 'selected') {
          const schemes = [...new Set(s.places.filter(id => groups.has(id)).map(id => groups.get(id).scheme))];
          const regional = await Promise.all(schemes.map(scheme => values('regional', metric, scheme)));
          const byId = new Map(national.rows.concat(...regional.map(r => r.rows)).map(r => [r.id, r]));
          rows = s.places.map(id => byId.get(id)).filter(Boolean).map(r => ({id: r.id, name: nameOf(r.id), group: groups.has(r.id), stats: C.statistics(r.v, spec, r.population)}));
        } else {
          const inRegion = C.regionFilter(s.region);
          rows = national.rows.filter(r => inRegion(r) && (s.income === 'all' || r.income === s.income))
            .map(r => ({id: r.id, name: r.name, stats: C.statistics(r.v, spec, r.population)}));
          const ranked = C.ranks(rows, r => r.stats.mean);
          rows.forEach(r => { r.rank = ranked.ranks.get(r.id) || null; });
          rows = rows.filter(r => r.rank).sort((a, b) => s.order === 'desc' ? a.rank - b.rank : b.rank - a.rank);
          s.rankCount = ranked.count;
          const n = s.top === 'all' ? rows.length : Number(s.top), shown = rows.slice(0, n);
          if (s.focus && !shown.some(r => r.id === s.focus)) { const extra = rows.find(r => r.id === s.focus); if (extra) shown.push({...extra, extra: true}); }
          rows = shown;
        }
        if (revision !== s.revision) return;
        s.rows = rows; s.spec = spec; s.metric = metric;
        status(''); draw(); table(); links();
      } catch (error) {
        if (revision !== s.revision) return;
        status(error.message, true); $('cmp-chart').setAttribute('aria-busy', 'false');
      }
    }
    function status(text, error) { $('cmp-status').textContent = text || ''; $('cmp-status').classList.toggle('error', Boolean(error)); }
    function links() {
      const ids = s.rows.map(r => r.id).slice(0, 300), m = s.metric;
      $('cmp-download').href = '/api/download?' + new URLSearchParams({entities: ids.join(','), family: m.family, metric: m.id, statistic: 'all'});
      $('cmp-download').title = s.spec.calculated ? 'The CSV holds the released mass; per person values are calculated on screen.' : s.rows.some(r => r.stats.region) ? 'All six released statistics; World Bank regions have the calculated mean only' : 'All six released statistics';
    }

    // ---------- drawing ----------
    function draw() {
      const box = $('cmp-chart'); if (!s.spec || root.closest('[hidden]')) return;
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
    function table() {
      const k = s.spec.kind, f = v => esc(finite(v) ? C.format(v, k) : '–');
      $('cmp-caption').textContent = `${C.output(s.output).label}, ${C.unitLabel(s.spec)}, ${edition}`;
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
    };
  }

  const api = {create};
  if (typeof window !== 'undefined') window.SPOTCompare = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
