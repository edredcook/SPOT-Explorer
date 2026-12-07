'use strict';
// Bar charts for the Charts tab (compare.js): single bars, stacked bars and grouped bars of released means, built by
// choosing from lists that only offer what can honestly go together (Ed, 7 Dec 2026):
// - A stack is one of the splits below, whose parts add up exactly to their total in the 2020 release (checked for
//   every country and region, tests/test_bars.js), or a split by place: each bar's countries by income group or
//   region. So a stack never holds a total and its own parts, or two parts that overlap.
// - Stacks add means only: ranges are never summed. Per person values and shares cannot be added across places, so
//   splits by place come in tonnes or people, and their shares are of each bar's own total.
// - Grouped bars share one unit and one basis: % of MSW generated and % of plastic emissions never share an axis.
// - Places that overlap (a region and one of its countries) can sit side by side; they are never added together.
(function () {
  const inNode = typeof module !== 'undefined' && module.exports;
  const C = inNode ? require('./catalog.js') : window.SPOTCatalog;
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  // 'o:plas_em' -> {family: 'outputs', id: 'plas_em'}
  const FAM = {o: 'outputs', p: 'processes', c: 'coefficients'};
  const M = ref => ({family: FAM[ref[0]], id: ref.slice(2)});
  const key = m => m.family + ':' + m.id;
  const lower = t => /^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t;
  // a lighter version of a colour, for the debris half of a source
  function tint(hex, by = .45) {
    const n = parseInt(hex.slice(1), 16), mix = c => Math.round(c + (255 - c) * by);
    return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(c => mix(c).toString(16).padStart(2, '0')).join('');
  }

  // ---------- what can be stacked ----------
  // part: [label, colour, masses (summed), released per person (or null: calculated), released shares (summed, or null:
  // calculated from means)]. A split: its total (the catalogue output it splits), how its shares are named, its parts.
  const P = (label, colour, mass, perPerson = null, share = null) => ({label, colour, mass: [].concat(mass).map(M), perPerson: perPerson && M(perPerson), share: share && [].concat(share).map(M)});
  const DEBRIS = '#698DBF', BURNED = '#F8941C';
  const SRC = {uncol: '#F8941C', litter: '#F3CE2F', disp: '#B84C97', col: '#58A9DC', recy: '#5D9844'};
  const SPLITS = [
    {id: 'em_fate', label: 'Debris or open burned', title: 'Plastic emissions, released as debris or open burned', output: 'plas_em', shareOf: '% of plastic emissions', perDay: false,
      parts: [P('Released as debris', DEBRIS, 'o:plas_debris_em', 'o:plas_debris_em_per_cap', 'o:plas_debris_em_pct_em'),
        P('Open burned', BURNED, 'o:plas_burn_em', 'o:plas_burn_em_per_cap', 'o:plas_burn_em_pct_em')]},
    {id: 'em_source', label: 'Emissions by source', title: 'Plastic emissions by source', output: 'plas_em', shareOf: '% of plastic emissions',
      parts: [P('Uncollected waste', SRC.uncol, 'o:plas_uncol_em', null, 'o:plas_uncol_em_pct_em'), P('Litter', SRC.litter, 'o:plas_litter_em', null, 'o:plas_litter_em_pct_em'),
        P('Uncontrolled disposal', SRC.disp, 'o:plas_disp_em', null, 'o:plas_disp_em_pct_em'), P('Collection system', SRC.col, 'o:plas_collection_em', null, 'o:plas_collection_em_pct_em'),
        P('Recycling rejects', SRC.recy, 'o:plas_recy_em', null, 'o:plas_recy_em_pct_em')]},
    {id: 'em_source_fate', label: 'By source, debris or burned', title: 'Plastic emissions by source, released as debris or open burned', output: 'plas_em', shareOf: '% of plastic emissions',
      parts: [P('Uncollected waste, open burned', SRC.uncol, 'p:P21a', null, 'o:plas_uncol_ob_em_pct_em'), P('Uncollected waste, debris', tint(SRC.uncol), 'p:P20a', null, 'o:plas_uncol_deb_em_pct_em'),
        P('Litter, debris', SRC.litter, 'p:P2a', null, 'o:plas_litter_deb_em_pct_em'),
        P('Uncontrolled disposal, open burned', SRC.disp, 'p:P17a', null, 'o:plas_disp_ob_em_pct_em'), P('Uncontrolled disposal, debris', tint(SRC.disp), 'p:P19a', null, 'o:plas_disp_deb_em_pct_em'),
        P('Collection system, debris', SRC.col, 'p:P6a', null, 'o:plas_collection_deb_em_pct_em'),
        P('Recycling rejects, open burned', SRC.recy, ['p:P30aa', 'p:P30ab', 'p:P32aa', 'p:P32ab'], null, ['o:plas_inf_ob_em_pct_em', 'o:plas_form_ob_em_pct_em']),
        P('Recycling rejects, debris', tint(SRC.recy), ['p:P31aa', 'p:P31ab', 'p:P33aa', 'p:P33ab'], null, ['o:plas_inf_deb_em_pct_em', 'o:plas_form_deb_em_pct_em'])]},
    {id: 'em_rigid', label: 'Rigid or flexible, debris or burned', title: 'Plastic emissions, rigid or flexible, released as debris or open burned', output: 'plas_em', shareOf: '% of plastic emissions',
      parts: [P('Rigid, debris', '#3E6BA8', 'o:rigid_plas_deb_em', null, 'o:rigid_plas_deb_em_pct_em'), P('Flexible, debris', '#9DB8DE', 'o:flex_plas_deb_em', null, 'o:flex_plas_deb_em_pct_em'),
        P('Rigid, open burned', '#D9730D', 'o:rigid_plas_ob_em', null, 'o:rigid_plas_ob_em_pct_em'), P('Flexible, open burned', '#FBC27A', 'o:flex_plas_ob_em', null, 'o:flex_plas_ob_em_pct_em')]},
    // The eight shares of MSW generated that add up to 100%, as on the Maps tab's pies.
    {id: 'msw_fate', label: 'Where MSW goes', title: 'Where municipal solid waste goes', output: 'msw', shareOf: '% of MSW generated',
      parts: [P('Collected for recycling', '#5D9844', 'p:P13', null, 'o:recy_pct_gen'), P('Composting or AD', '#A8CF86', 'p:P12i', null, 'o:compost_pct_gen'),
        P('Incineration', '#2F4B7C', 'p:P12ii', null, 'o:incin_pct_gen'), P('Controlled disposal', '#58A9DC', 'p:P11', null, 'o:cont_disp_pct_gen'),
        P('Uncontrolled disposal', '#F3CE2F', 'p:P10', null, 'o:uncont_disp_pct_gen'), P('Uncollected', '#F8941C', 'p:P4', null, 'o:uncol_em_pct_gen'),
        P('Littered', '#B84C97', 'p:P2', null, 'o:litter_em_pct_gen'), P('Emitted during collection', '#4A1F4F', 'p:P6', null, 'o:collection_em_pct_gen')]},
    // The destinations of the Material flows chart (mfa.js), best first.
    {id: 'msw_dest', label: 'Where MSW ends up', title: 'Where municipal solid waste ends up', output: 'msw', shareOf: '% of MSW generated',
      parts: [P('Collected for recycling', '#5D9844', ['p:P14', 'p:P15']), P('Composting or AD', '#A8CF86', 'p:P12i'), P('Incineration', '#2F4B7C', 'p:P12ii'),
        P('Controlled disposal', '#58A9DC', 'p:P11'), P('Retained at uncontrolled sites', '#cfa60c', 'p:P18'), P('Open burned', '#F8941C', ['p:P17', 'p:P21']),
        P('Released as debris', '#B84C97', ['p:P19', 'p:P6', 'p:P20', 'p:P2'])]},
    {id: 'disposal', label: 'Controlled or uncontrolled disposal', title: 'MSW disposed, in controlled or uncontrolled sites', total: {label: 'MSW disposed', mass: [M('p:P8')]}, shareOf: '% of MSW disposed',
      parts: [P('Controlled disposal', '#58A9DC', 'p:P11', null, 'o:cont_disp_pct_disp'), P('Uncontrolled disposal', '#F3CE2F', 'p:P10', null, 'o:uncont_disp_pct_disp')]},
    {id: 'recycling', label: 'Formal or informal recycling', title: 'MSW collected for recycling, by the formal or informal sector', output: 'recycling', shareOf: '% collected for recycling',
      parts: [P('Formal sector', '#5D9844', 'p:P15', null, 'o:recy_form_pct_recy'), P('Informal sector', '#A8CF86', 'p:P14', null, 'o:recy_inform_pct_recy')]},
    {id: 'msw_burned', label: 'Where MSW is open burned', title: 'MSW open burned, by where it burns', output: 'msw_burned', shareOf: '% of MSW open burned',
      parts: [P('Uncollected', '#F8941C', 'p:P21'), P('At uncontrolled sites', '#B84C97', 'p:P17'), P('Recycling rejects', '#5D9844', ['p:P30aa', 'p:P30ab', 'p:P32aa', 'p:P32ab'])]},
    {id: 'pwg_type', label: 'Rigid or flexible plastic', title: 'Plastic waste generated, rigid or flexible', output: 'plastic', shareOf: '% of plastic waste generated',
      parts: [P('Rigid', '#698DBF', 'o:rigid_pwg'), P('Flexible', '#C9B1D5', 'o:flex_pwg')]},
    {id: 'exposed', label: 'People exposed, by group', title: 'People exposed to open burning of plastic, by group', output: 'exposed', shareOf: '% of people exposed', people: true,
      parts: [P('Near burning of uncollected plastic', '#F8941C', 'o:exp_uncol_plas_ob'), P('Formal workers at disposal sites', '#B84C97', 'o:exp_form_disp_plas_ob'),
        P('Informal recyclers at disposal sites', '#4A1F4F', 'o:exp_IRS_disp_plas_ob')]},
  ];
  // Splits by place: each bar's countries, by the group they belong to. The bars' own released means are the sum of
  // their countries' means, so the segments add up to the bar.
  const REGION_COLOURS = C.REGION_COLOURS;
  const PLACE_SPLITS = [
    {id: 'by_income', label: 'Income group', field: 'income', keys: () => C.INCOME_ORDER, name: k => C.INCOME[k], colour: k => C.INCOME_COLOURS[k]},
    {id: 'by_region', label: 'UN region', field: 'region', keys: () => Object.keys(REGION_COLOURS), name: k => k, colour: k => REGION_COLOURS[k]},
    {id: 'by_wb', label: 'World Bank region', field: 'wb_region', keys: () => Object.keys(C.WB_COLOURS), name: k => k, colour: k => C.WB_COLOURS[k]},
  ];
  const NOT_ASSIGNED = {key: 'NA', label: 'Not assigned', colour: '#b9c0c8'};
  const splitOf = id => SPLITS.find(sp => sp.id === id) || PLACE_SPLITS.find(sp => sp.id === id) || SPLITS[1];
  const isPlace = split => Boolean(split.field);
  // Outputs a split by place can split: those released as tonnes or people.
  function placeOutputs() {
    return C.GROUPS.map(g => ({label: g.label, outputs: g.outputs.filter(o => o.units.some(u => (u.kind === 'mass' || u.kind === 'people') && C.available(u, 'national')))})).filter(g => g.outputs.length);
  }
  const placeSpec = outputId => C.output(outputId).units.find(u => (u.kind === 'mass' || u.kind === 'people') && C.available(u, 'national')) || null;

  // The units a stack can take: its parts in tonnes (or people), per person, or as shares of the total.
  const MASS = {unit: 'mass', label: 'Mass', suffix: 't/year', kind: 'mass'};
  const PEOPLE = {unit: 'people', label: 'People', suffix: 'people', kind: 'people'};
  function stackUnits(split, outputId) {
    if (isPlace(split)) {
      const spec = placeSpec(outputId), base = spec?.kind === 'people' ? PEOPLE : MASS;
      return [{...base, available: true}, {unit: 'share', label: '% of each bar', suffix: '%', kind: 'pct', calculated: true, available: true}];
    }
    const base = split.people ? PEOPLE : MASS, released = split.parts.every(p => p.share), perPerson = split.parts.every(p => p.perPerson);
    return [{...base, available: true},
      {unit: 'per_person', label: 'Per person', suffix: 'kg/person/year', kind: 'rate', calculated: !perPerson, available: !split.people},
      {unit: 'share', label: split.shareOf, suffix: '%', kind: 'pct', calculated: !released, available: true}];
  }
  // As the menus name a unit: short enough for the pane (the title's unit line gives the full unit and says when it is calculated).
  const unitName = spec => spec.kind === 'people' ? 'People' : spec.kind === 'pct' ? spec.label : spec.unit === 'per_person' ? 'Per person' : spec.label + ' (' + spec.suffix + ')';

  // ---------- grouped bars: one unit and one basis ----------
  // A basis is what the axis counts: tonnes a year, kg a person a day or a year, people, or a share of one total.
  const basisOf = spec => spec.kind === 'pct' ? 'pct:' + spec.label : spec.kind + ':' + spec.suffix;
  function bases() {
    const out = new Map();
    for (const g of C.GROUPS) for (const o of g.outputs) for (const u of o.units) {
      if (!C.available(u, 'national')) continue;
      const b = basisOf(u);
      if (!out.has(b)) out.set(b, {id: b, label: u.kind === 'pct' ? u.label : u.kind === 'people' ? 'People' : u.label + ' (' + u.suffix + ')', kind: u.kind, count: 0});
      out.get(b).count++;
    }
    return [...out.values()].filter(b => b.count > 1);
  }
  // The outputs released (or calculated) in one basis, as [{output, unit, label, spec}].
  function measuresIn(basis) {
    const out = [];
    for (const g of C.GROUPS) for (const o of g.outputs) for (const u of o.units) if (C.available(u, 'national') && basisOf(u) === basis) out.push({output: o.id, unit: u.unit, label: o.label, group: g.label, spec: u});
    return out;
  }
  // ---------- what to fetch ----------
  // Every released metric a chart needs, as {family, id}; the caller fetches each for countries and the groups shown.
  function metricsFor(s) {
    if (s.style === 'grouped' && s.groupFrom !== 'own') return metricsFor({...s, style: 'stacked', split: s.groupFrom});
    const list = [];
    if (s.style === 'bars') { const spec = C.resolve(s.output, s.unit, 'national'); if (spec) list.push(C.source(spec)); }
    if (s.style === 'stacked') {
      const split = splitOf(s.split);
      if (isPlace(split)) { const spec = placeSpec(s.splitOutput); if (spec) list.push(C.source(spec)); }
      else {
        const unit = stackUnits(split).find(u => u.unit === s.stackUnit && u.available) || stackUnits(split)[0];
        for (const p of split.parts) list.push(...(unit.unit === 'share' && p.share ? p.share : unit.unit === 'per_person' && p.perPerson ? [p.perPerson] : p.mass));
        if (unit.unit === 'share' && split.parts.some(p => !p.share)) list.push(...split.parts.flatMap(p => p.mass));
      }
    }
    if (s.style === 'grouped') for (const m of groupedMeasures(s)) list.push(C.source(m.spec));
    const seen = new Set();
    return list.filter(m => m && !seen.has(key(m)) && seen.add(key(m)));
  }
  // The reader's own grouped measures, all in the basis of the first.
  function groupedMeasures(s) {
    const list = (s.measures || []).map(m => ({m, spec: C.resolve(m.output, m.unit, 'national')})).filter(x => x.spec && x.spec.unit === x.m.unit);
    const basis = list.length ? basisOf(list[0].spec) : null;
    return list.filter(x => basisOf(x.spec) === basis).map((x, i) => ({key: x.m.output, label: C.output(x.m.output).label, colour: GROUP_COLOURS[i % GROUP_COLOURS.length], spec: x.spec}));
  }
  // Colours for the reader's own grouped measures, in order: distinct and from the SPOT palette.
  const GROUP_COLOURS = ['#2F4B7C', '#F8941C', '#58A9DC', '#B84C97', '#5D9844', '#F3CE2F'];
  // ---------- the chart's model ----------
  // values: Map('family:id' -> Map(place id -> released statistics {mean, p5, p95, ...})); places: [{id, name, group,
  // population, members}]; nation: Map(country id -> entity, for splits by place). Returns {series, rows, spec, title, ...}.
  function build(s, places, values, nation) {
    const get = (m, id) => values.get(key(m))?.get(id) || null;
    const mean = (m, id) => { const v = get(m, id)?.mean; return finite(v) ? v : null; };
    const sum = (ms, id) => { let t = 0; for (const m of ms) { const v = mean(m, id); if (v == null) return null; t += v; } return t; };
    const perPerson = (v, place) => v != null && finite(place.population) && place.population > 0 ? v * 1000 / place.population : null;
    let series = [], spec, title, rows;
    if (s.style === 'bars') {
      spec = C.resolve(s.output, s.unit, 'national');
      title = C.output(s.output).label;
      series = [{key: 'v', label: title, colour: '#698DBF'}];
      rows = places.map(pl => {
        const st = C.statistics(get(C.source(spec), pl.id), spec, pl.population);
        return {...pl, values: {v: st.mean}, lo: st.p5, hi: st.p95, calculated: st.calculated};
      });
    } else if (s.style === 'stacked' || (s.style === 'grouped' && s.groupFrom !== 'own')) {
      const split = splitOf(s.style === 'stacked' ? s.split : s.groupFrom);
      if (isPlace(split)) {
        const out = placeSpec(s.splitOutput), m = out && C.source(out), units = stackUnits(split, s.splitOutput);
        spec = units.find(u => u.unit === s.stackUnit) || units[0];
        const keys = split.keys();
        series = keys.map(k => ({key: k, label: split.name(k), colour: split.colour(k)}));
        title = C.output(s.splitOutput).label + ' by ' + lower(split.label);
        let extra = false;
        rows = places.map(pl => {
          const members = pl.members || [pl.id], parts = {};
          for (const id of members) {
            const country = nation.get(id), v = mean(m, id), k = keys.includes(country?.[split.field]) ? country[split.field] : 'NA';
            if (v == null) continue;
            parts[k] = (parts[k] || 0) + v;
          }
          if (parts.NA) extra = true;
          const total = Object.values(parts).reduce((a, b) => a + b, 0);
          if (spec.unit === 'share') for (const k in parts) parts[k] = total > 0 ? parts[k] / total * 100 : null;
          return {...pl, values: parts};
        });
        if (extra) series.push({...NOT_ASSIGNED});
      } else {
        const units = stackUnits(split);
        spec = units.find(u => u.unit === s.stackUnit && u.available) || units[0];
        series = split.parts.map((p, i) => ({key: 'p' + i, label: p.label, colour: p.colour}));
        title = split.title;
        rows = places.map(pl => {
          const parts = {};
          const masses = split.parts.map(p => sum(p.mass, pl.id)), total = masses.every(v => v != null) ? masses.reduce((a, b) => a + b, 0) : null;
          split.parts.forEach((p, i) => {
            let v;
            if (spec.unit === 'share') v = p.share ? sum(p.share, pl.id) : total > 0 && masses[i] != null ? masses[i] / total * 100 : null;
            else if (spec.unit === 'per_person') v = p.perPerson ? mean(p.perPerson, pl.id) : perPerson(masses[i], pl);
            else v = masses[i];
            parts['p' + i] = v;
          });
          return {...pl, values: parts};
        });
      }
    } else {
      const measures = groupedMeasures(s);
      spec = measures[0]?.spec || null;
      series = measures.map(x => ({key: x.key, label: x.label, colour: x.colour}));
      title = measures.length <= 3 ? measures.map((x, i) => i ? lower(x.label) : x.label).join(measures.length === 2 ? ' and ' : ', ').replace(/, ([^,]*)$/, ' and $1') : measures.length + ' measures compared';
      rows = places.map(pl => {
        const values = {};
        for (const x of measures) values[x.key] = C.statistics(get(C.source(x.spec), pl.id), x.spec, pl.population).mean;
        return {...pl, values};
      });
    }
    const hidden = new Set(s.hidden || []);
    const shown = series.filter(x => !hidden.has(x.key));
    for (const r of rows) {
      const vals = shown.map(x => r.values[x.key]).filter(finite);
      r.total = vals.length ? vals.reduce((a, b) => a + b, 0) : null;
      r.max = vals.length ? Math.max(...vals) : null;
      r.first = finite(r.values[shown[0]?.key]) ? r.values[shown[0].key] : null;
    }
    const share = spec?.unit === 'share';
    // what a bar is ranked by: its length, or for shares (every bar 100%) the first part shown
    const size = r => s.style === 'grouped' ? r.first : share && s.style === 'stacked' ? r.first : s.style === 'bars' ? r.values.v : r.total;
    return {style: s.style, series, shown, rows, spec, share, title, size, range: s.style === 'bars' && s.range && rows.some(r => finite(r.lo)),
      unitLabel: spec ? (spec.kind === 'pct' ? spec.label : spec.kind === 'people' ? 'People' : spec.suffix) + (spec.calculated ? ', calculated from released means' : '') : ''};
  }

  // Orders rows: largest first, smallest first, A to Z or as chosen.
  function order(rows, how, size) {
    const out = rows.slice();
    if (how === 'az') out.sort((a, b) => a.name.localeCompare(b.name, 'en'));
    else if (how === 'desc' || how === 'asc') out.sort((a, b) => {
      const x = size(a), y = size(b);
      if (!finite(x) || !finite(y)) return finite(x) ? -1 : finite(y) ? 1 : 0;
      return how === 'desc' ? y - x : x - y;
    });
    return out;
  }

  // ---------- drawing ----------
  // Bars across (labels in a column on the left, as the Ranges chart) or columns up. Values at the end of each bar
  // (stacks: the total), the key is the caller's (keyMarkup).
  function draw(box, model, opts = {}) {
    const d3 = opts.d3 || (typeof window !== 'undefined' ? window.d3 : null);
    const {rows, shown, spec} = model;
    if (!rows.length || !shown.length) { box.innerHTML = '<p class="chart-empty">No released values match these choices.</p>'; return; }
    const stacked = model.style === 'stacked', grouped = model.style === 'grouped';
    const fmt = v => C.format(v, spec.kind) + (spec.kind === 'pct' ? '%' : '');
    const short = v => spec.kind === 'pct' ? C.compact(v) + '%' : C.compact(v);
    const width = Math.max(300, box.clientWidth || 800), narrow = width < 620, up = opts.orient === 'up';
    const extent = r => stacked ? r.total : grouped ? r.max : Math.max(r.values.v ?? 0, model.range && finite(r.hi) ? r.hi : 0);
    const top = Math.max(...rows.map(extent).filter(finite), 0) || 1;
    const max = model.share && stacked ? 100 : top;
    const tip = (r, x) => { const v = r.values[x.key]; return `${r.name} · ${x.label}: ${finite(v) ? fmt(v) + (spec.kind === 'pct' ? '' : ' ' + (spec.kind === 'people' ? 'people' : spec.suffix)) : 'Unavailable'}`; };
    const svg = d3.create('svg').attr('class', 'compare-svg bar-svg').attr('role', 'img').attr('aria-label', `${model.title}, ${model.unitLabel}, ${rows.length} places. The data table lists every value.`);
    const segments = r => {
      let at = 0;
      return shown.map(x => { const v = r.values[x.key]; const seg = {x, v, from: at, to: at + (finite(v) ? v : 0)}; if (finite(v)) at += v; return seg; });
    };
    const labelOf = r => C.shortName(r.name);
    if (!up) {
      const labelW = narrow ? 112 : 210, right = model.share && stacked ? 18 : 74, n = shown.length;
      const barH = grouped ? (n <= 2 ? 16 : n <= 4 ? 13 : 11) : 18, rowH = grouped ? n * barH + 12 : 30, head = 8;
      const height = head + rows.length * rowH + 28;
      const x = d3.scaleLinear().domain([0, max]).range([labelW, width - right]);
      if (!(model.share && stacked)) x.nice();
      svg.attr('viewBox', `0 0 ${width} ${height}`);
      const ticks = x.ticks(narrow ? 3 : 6);
      svg.append('g').attr('class', 'chart-grid').selectAll('line').data(ticks).join('line').attr('x1', x).attr('x2', x).attr('y1', head - 4).attr('y2', height - 24);
      svg.append('g').attr('class', 'chart-axis').selectAll('text').data(ticks).join('text').attr('x', x).attr('y', height - 8).attr('text-anchor', 'middle').text(short);
      rows.forEach((r, i) => {
        const y0 = head + i * rowH, mid = y0 + rowH / 2;
        const g = svg.append('g').attr('class', 'cmp-row bar-row' + (r.group ? ' group' : ''));
        if (i % 2 === 0) g.append('rect').attr('x', 0).attr('y', y0).attr('width', width).attr('height', rowH).attr('class', 'cmp-band');
        const label = labelOf(r), lim = narrow ? 15 : 28;
        g.append('text').attr('x', labelW - 10).attr('y', mid + 4).attr('text-anchor', 'end').attr('class', 'cmp-name').text(label.length > lim ? label.slice(0, lim - 1) + '…' : label).append('title').text(r.name);
        if (stacked || model.style === 'bars') {
          const segs = model.style === 'bars' ? [{x: shown[0], v: r.values.v, from: 0, to: r.values.v ?? 0}] : segments(r);
          for (const sg of segs) if (finite(sg.v) && sg.v > 0) g.append('rect').attr('class', 'bar-seg').attr('x', x(sg.from)).attr('y', mid - barH / 2).attr('width', Math.max(.5, x(sg.to) - x(sg.from))).attr('height', barH).attr('fill', sg.x.colour).append('title').text(tip(r, sg.x));
          if (model.range && finite(r.lo) && finite(r.hi)) {
            g.append('line').attr('class', 'bar-range').attr('x1', x(r.lo)).attr('x2', x(r.hi)).attr('y1', mid).attr('y2', mid);
            [r.lo, r.hi].forEach(v => g.append('line').attr('class', 'bar-range').attr('x1', x(v)).attr('x2', x(v)).attr('y1', mid - 5).attr('y2', mid + 5));
          }
          const total = model.style === 'bars' ? r.values.v : r.total;
          if (!(model.share && stacked)) {
            const end = Math.max(x(finite(total) ? total : 0), model.range && finite(r.hi) ? x(r.hi) : 0);
            g.append('text').attr('class', 'cmp-value').attr('x', Math.min(end + 6, width - right + 8)).attr('y', mid + 4).text(finite(total) ? fmt(total) : 'Unavailable');
          }
        } else {
          shown.forEach((sx, k) => {
            const v = r.values[sx.key], yy = y0 + 6 + k * barH;
            if (finite(v) && v > 0) g.append('rect').attr('class', 'bar-seg').attr('x', x(0)).attr('y', yy + .5).attr('width', Math.max(.5, x(v) - x(0))).attr('height', barH - 1.5).attr('fill', sx.colour).append('title').text(tip(r, sx));
            if (barH >= 11) g.append('text').attr('class', 'bar-value').attr('x', x(finite(v) ? v : 0) + 5).attr('y', yy + barH / 2 + 3.5).text(finite(v) ? fmt(v) : '–');
          });
        }
        g.on('click', () => { if (!r.group) opts.onSelect?.(r.id); });
      });
      box.replaceChildren(svg.node());
      return;
    }
    // columns up
    const left = 56, topPad = 22, height = Math.max(300, Math.min(520, Math.round(width * .5)));
    const slots = (width - left - 10) / rows.length, many = rows.length > 8 || slots < 90, bottom = many ? (narrow ? 92 : 110) : 34;
    const x = d3.scaleBand().domain(rows.map(r => r.id)).range([left, width - 10]).paddingInner(grouped ? .22 : .28).paddingOuter(.12);
    const y = d3.scaleLinear().domain([0, max]).range([height - bottom, topPad]);
    if (!(model.share && stacked)) y.nice();
    svg.attr('viewBox', `0 0 ${width} ${height}`);
    const ticks = y.ticks(5);
    svg.append('g').attr('class', 'chart-grid').selectAll('line').data(ticks).join('line').attr('x1', left).attr('x2', width - 10).attr('y1', y).attr('y2', y);
    svg.append('g').attr('class', 'chart-axis').selectAll('text').data(ticks).join('text').attr('x', left - 8).attr('y', t => y(t) + 4).attr('text-anchor', 'end').text(short);
    const bw = x.bandwidth();
    rows.forEach(r => {
      const g = svg.append('g').attr('class', 'cmp-row bar-row' + (r.group ? ' group' : '')), x0 = x(r.id);
      if (stacked || model.style === 'bars') {
        const segs = model.style === 'bars' ? [{x: shown[0], v: r.values.v, from: 0, to: r.values.v ?? 0}] : segments(r);
        for (const sg of segs) if (finite(sg.v) && sg.v > 0) g.append('rect').attr('class', 'bar-seg').attr('x', x0).attr('y', y(sg.to)).attr('width', bw).attr('height', Math.max(.5, y(sg.from) - y(sg.to))).attr('fill', sg.x.colour).append('title').text(tip(r, sg.x));
        if (model.range && finite(r.lo) && finite(r.hi)) {
          const cx = x0 + bw / 2;
          g.append('line').attr('class', 'bar-range').attr('x1', cx).attr('x2', cx).attr('y1', y(r.lo)).attr('y2', y(r.hi));
          [r.lo, r.hi].forEach(v => g.append('line').attr('class', 'bar-range').attr('x1', cx - 5).attr('x2', cx + 5).attr('y1', y(v)).attr('y2', y(v)));
        }
        const total = model.style === 'bars' ? r.values.v : r.total;
        if (!(model.share && stacked) && bw >= 26) g.append('text').attr('class', 'cmp-value').attr('x', x0 + bw / 2).attr('y', y(Math.max(finite(total) ? total : 0, model.range && finite(r.hi) ? r.hi : 0)) - 6).attr('text-anchor', 'middle').text(finite(total) ? short(total) : '');
      } else {
        const inner = d3.scaleBand().domain(shown.map(sx => sx.key)).range([0, bw]).padding(.08);
        shown.forEach(sx => {
          const v = r.values[sx.key];
          if (finite(v) && v > 0) g.append('rect').attr('class', 'bar-seg').attr('x', x0 + inner(sx.key)).attr('y', y(v)).attr('width', inner.bandwidth()).attr('height', Math.max(.5, y(0) - y(v))).attr('fill', sx.colour).append('title').text(tip(r, sx));
        });
      }
      const label = labelOf(r), lx = x0 + bw / 2, ly = height - bottom + 14;
      const t = g.append('text').attr('class', 'cmp-name').attr('y', ly).text(label.length > 22 ? label.slice(0, 21) + '…' : label);
      if (many) t.attr('transform', `translate(${lx},${ly}) rotate(-40)`).attr('x', 0).attr('y', 0).attr('text-anchor', 'end').attr('dy', '.35em');
      else t.attr('x', lx).attr('text-anchor', 'middle');
      t.append('title').text(r.name);
      g.on('click', () => { if (!r.group) opts.onSelect?.(r.id); });
    });
    box.replaceChildren(svg.node());
  }

  // The key under the chart: one switch per part or measure (shown or hidden), and the range when drawn.
  function keyMarkup(model) {
    if (model.style === 'bars') return model.range ? '<li class="bar-key-range"><svg viewBox="0 0 28 16" aria-hidden="true"><path d="M2 8h24M2 4v8M26 4v8"/></svg>5th to 95th percentile</li>' : '';
    return model.series.map(x => `<li><button type="button" class="bar-key-item" data-part="${esc(x.key)}" aria-pressed="${model.shown.includes(x) ? 'true' : 'false'}"><i style="background:${esc(x.colour)}"></i>${esc(x.label)}</button></li>`).join('');
  }

  // The data table and file: one row per place, a column per part or measure (and the total for stacks).
  function table(model) {
    const cols = model.style === 'bars' ? [{key: 'v', label: model.title}] : model.shown;
    const total = model.style === 'stacked' && !model.share;
    return {cols: cols.map(c => c.label).concat(total ? ['Total'] : []).concat(model.range ? ['5th percentile', '95th percentile'] : []),
      rows: model.rows.map(r => ({id: r.id, name: r.name, cells: cols.map(c => r.values[c.key] ?? null).concat(total ? [r.total] : []).concat(model.range ? [r.lo ?? null, r.hi ?? null] : [])}))};
  }
  function csv(model, release) {
    const t = table(model), q = v => v == null ? '' : /[",\n\r]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
    const unit = model.unitLabel;
    const head = ['release', 'model_year', 'place_id', 'place_name', 'unit', ...t.cols.map(c => c.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''))];
    const lines = [head, ...t.rows.map(r => [release?.version || '', release?.model_year || 2020, r.id, r.name, unit, ...r.cells])];
    return '﻿' + lines.map(l => l.map(q).join(',')).join('\r\n') + '\r\n';
  }

  const STYLE_PICS = {
    ranges: '<path d="M5 8h14M5 6v4M19 6v4M9 16h16M9 14v4M25 14v4M4 24h10M4 22v4M14 22v4" stroke="#4f5f72" stroke-width="1.6" fill="none"/><circle cx="12" cy="8" r="2.6" fill="#F8941C"/><circle cx="17" cy="16" r="2.6" fill="#F8941C"/><circle cx="8" cy="24" r="2.6" fill="#F8941C"/>',
    bars: '<rect x="4" y="5" width="20" height="5" rx="1" fill="#698DBF"/><rect x="4" y="12.5" width="14" height="5" rx="1" fill="#698DBF"/><rect x="4" y="20" width="9" height="5" rx="1" fill="#698DBF"/>',
    stacked: '<rect x="4" y="5" width="9" height="5" fill="#F8941C"/><rect x="13" y="5" width="7" height="5" fill="#B84C97"/><rect x="20" y="5" width="5" height="5" fill="#58A9DC"/><rect x="4" y="12.5" width="7" height="5" fill="#F8941C"/><rect x="11" y="12.5" width="5" height="5" fill="#B84C97"/><rect x="16" y="12.5" width="3" height="5" fill="#58A9DC"/><rect x="4" y="20" width="4" height="5" fill="#F8941C"/><rect x="8" y="20" width="4" height="5" fill="#B84C97"/><rect x="12" y="20" width="2" height="5" fill="#58A9DC"/>',
    grouped: '<rect x="4" y="4" width="18" height="3.4" fill="#2F4B7C"/><rect x="4" y="7.8" width="12" height="3.4" fill="#F8941C"/><rect x="4" y="14" width="13" height="3.4" fill="#2F4B7C"/><rect x="4" y="17.8" width="20" height="3.4" fill="#F8941C"/><rect x="4" y="24" width="8" height="3.4" fill="#2F4B7C"/>',
  };
  // Tile order (Ed, 7 Dec 2026): Stacked bars, Grouped bars, Bars, then Ranges.
  const STYLES = {stacked: 'Stacked bars', grouped: 'Grouped bars', bars: 'Bars', ranges: 'Ranges'};

  const api = {SPLITS, PLACE_SPLITS, STYLES, STYLE_PICS, splitOf, isPlace, placeOutputs, placeSpec, stackUnits, unitName, bases, basisOf, measuresIn,
    metricsFor, groupedMeasures, build, order, draw, keyMarkup, table, csv, key, M};
  if (typeof window !== 'undefined') window.SPOTBars = api;
  if (inNode) module.exports = api;
})();
