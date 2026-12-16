'use strict';
// The Maps tab: one Web Mercator map from the world down to municipalities.
// Regional, national and municipal values are each the release's own values
// for that level. The one exception is the World Bank regions, which the
// release does not have: the server sums their means from their countries.
(function () {
  const RAD = Math.PI / 180, TAU = 2 * Math.PI;
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const mercatorY = lat => -Math.log(Math.tan(Math.PI / 4 + Math.max(-85.05112878, Math.min(85.05112878, lat)) * RAD / 2));
  // The world view runs from just above Alaska (72°N) to just below Cape Horn
  // (57°S), so the places people live fill the frame rather than the high
  // Arctic and the Southern Ocean. Panning and zooming still reach the Arctic.
  const WORLD = [-180, -57, 180, 72];
  // Antarctica has no SPOT values and no permanent population, so it is not drawn.
  const NOT_DRAWN = {iso: 'ATA', name: 'Antarctica'};
  const SCHEMES = ['UN Region', 'UN Subregion', 'UN Intermediate region', 'OECD region', 'Income category', 'World', 'World Bank region'];
  const BIVARIATE = [['#ece7f2', '#c9b1d5', '#a275b8'], ['#f7d9a8', '#d9a3a3', '#a0628f'], ['#f8941c', '#c86b3c', '#7a3155']];
  const DEBRIS = '#698DBF', BURNED = '#F8941C';
  const cap = text => text ? text[0].toUpperCase() + text.slice(1) : '';
  // d3, which the page loads before this file (tests set it on globalThis).
  const D3 = () => (typeof window !== 'undefined' ? window : globalThis).d3;

  // ---------- map style (also used by the globe, globe-explore.js) ----------
  // Map style, in the left pane of the Maps tab and the globe. Pick a style, then that style's own choices from lists
  // that suit it, never fixed measures (Ed, 6 Dec 2026): Output and Unit for coloured areas and circles (circles need
  // totals, so no shares), what each pie splits for pies, and both measures for the two-measure map. The key and the
  // title follow the style. No help lines under the styles or the menus (Ed, 6 Dec 2026: the key and the menus say it).
  const STYLES = {choropleth: 'Coloured areas', symbols: 'Proportional circles', composition: 'Pies', bivariate: 'Two measures'};
  // Circle and pie size on the map: the old smallest setting is now the middle and the start, with far less room
  // above it (Ed, 6 Dec 2026: "the max is way too big").
  const SYMBOL_SIZE = {min: .2, max: .8, step: .05, start: .5};
  const STYLE_PICS = {
    choropleth: '<path d="M7 4h9l2 6-3 6H3V8a4 4 0 0 1 4-4Z" fill="#fbd98a"/><path d="M16 4h7a4 4 0 0 1 4 4v8h-12l3-6Z" fill="#f08a3c"/><path d="M3 16h12l-2 10H7a4 4 0 0 1-4-4Z" fill="#d6573a"/><path d="M15 16h12v6a4 4 0 0 1-4 4H13Z" fill="#6b2358"/><path d="M16 4l2 6-3 6-2 10M3 16h24" fill="none" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/>',
    symbols: '<rect x="3" y="4" width="24" height="22" rx="4" fill="#e9edf1"/><circle cx="11" cy="17.5" r="6" fill="#B84C97" fill-opacity=".8" stroke="#fff" stroke-width="1.2"/><circle cx="20.5" cy="10.5" r="4" fill="#B84C97" fill-opacity=".8" stroke="#fff" stroke-width="1.2"/><circle cx="22" cy="20.5" r="2.4" fill="#B84C97" fill-opacity=".8" stroke="#fff" stroke-width="1.2"/>',
    composition: '<circle cx="15" cy="15" r="11" fill="' + DEBRIS + '"/><path d="M15 15V4a11 11 0 0 1 9.53 16.5Z" fill="' + BURNED + '"/><path d="M15 15l9.53 5.5A11 11 0 0 1 9 24.2Z" fill="#5D9844"/><path d="M15 4v11l9.53 5.5M15 15 9 24.2" fill="none" stroke="#fff" stroke-width="1.3"/>',
    bivariate: BIVARIATE.map((row, r) => row.map((c, k) => `<rect x="${3.5 + k * 8}" y="${19.5 - r * 8}" width="7" height="7" rx="1.2" fill="${c}"/>`).join('')).join('')
  };
  // Pies: what each pie can split, into released outputs that add up to its total (checked with the 2020 national
  // means). The pie's size is the total, an output of the catalogue in the chosen Pie size unit; its slices are the
  // parts' shares. All are outputs, so they are released for municipalities too.
  const part = ([metric, label, colour]) => ({metric, label, colour});
  const PIE_SPLITS = [
    {id: 'em_fate', label: 'Debris or open burned', title: 'Plastic emissions, released as debris or open burned', output: 'plas_em',
      parts: [['plas_debris_em', 'Released as debris', DEBRIS], ['plas_burn_em', 'Open burned', BURNED]].map(part)},
    // The emission sources in the order and colours of the site's emission charts (catalog.js SOURCES).
    {id: 'em_source', label: 'Emissions by source', title: 'Plastic emissions by source', output: 'plas_em',
      parts: [['plas_uncol_em', 'Uncollected waste', '#F8941C'], ['plas_litter_em', 'Litter', '#F3CE2F'], ['plas_disp_em', 'Uncontrolled disposal', '#B84C97'],
        ['plas_collection_em', 'Collection system', '#58A9DC'], ['plas_recy_em', 'Recycling rejects', '#5D9844']].map(part)},
    // The eight shares of MSW generated that add up to 100%.
    {id: 'msw_fate', label: 'Where MSW goes', title: 'Where municipal solid waste goes', output: 'msw',
      parts: [['recy_pct_gen', 'Collected for recycling', '#5D9844'], ['compost_pct_gen', 'Composting or AD', '#A8CF86'], ['incin_pct_gen', 'Incineration', '#2F4B7C'],
        ['cont_disp_pct_gen', 'Controlled disposal', '#58A9DC'], ['uncont_disp_pct_gen', 'Uncontrolled disposal', '#F3CE2F'], ['uncol_em_pct_gen', 'Uncollected', '#F8941C'],
        ['litter_em_pct_gen', 'Littered', '#B84C97'], ['collection_em_pct_gen', 'Emitted during collection', '#4A1F4F']].map(part)},
    {id: 'pwg_type', label: 'Rigid or flexible plastic', title: 'Plastic waste generated, rigid or flexible', output: 'plastic',
      parts: [['rigid_pwg', 'Rigid', '#698DBF'], ['flex_pwg', 'Flexible', '#C9B1D5']].map(part)},
    {id: 'exposed', label: 'People exposed, by group', title: 'People exposed to open burning of plastic, by group', output: 'exposed',
      parts: [['exp_uncol_plas_ob', 'Near burning of uncollected plastic', '#F8941C'], ['exp_form_disp_plas_ob', 'Formal workers at disposal sites', '#B84C97'],
        ['exp_IRS_disp_plas_ob', 'Informal recyclers at disposal sites', '#4A1F4F']].map(part)},
  ];
  // The split pies open on, from the output chosen before.
  const SPLIT_FOR = {plas_em: 'em_fate', debris: 'em_fate', burned: 'em_fate', litter: 'em_source', uncol_em: 'em_source', collection_em: 'em_source', disposal_em: 'em_source', recycling_em: 'em_source',
    plastic: 'pwg_type', rigid: 'pwg_type', flexible: 'pwg_type', msw: 'msw_fate', coverage: 'msw_fate', uncollected: 'msw_fate', controlled: 'msw_fate', uncontrolled: 'msw_fate', compost: 'msw_fate',
    incineration: 'msw_fate', recycling: 'msw_fate', sdg: 'msw_fate', mismanaged: 'msw_fate', msw_burned: 'msw_fate', exposed: 'exposed', exposed_uncol: 'exposed', exposed_formal: 'exposed', exposed_informal: 'exposed'};
  // Two measures: rates and shares only, as two totals together mostly show where people live. Each is an output and
  // unit of the catalogue; title is how the title and key name it.
  const PAIRS = [
    ['Per person', 'msw_pc', 'msw', 'per_person', 'MSW generated', 'MSW generated per person'],
    ['Per person', 'plastic_pc', 'plastic', 'per_person', 'Plastic waste generated', 'plastic waste generated per person'],
    ['Per person', 'em_pc', 'plas_em', 'per_person', 'Plastic emissions', 'plastic emissions per person'],
    ['Per person', 'debris_pc', 'debris', 'per_person', 'Plastic released as debris', 'plastic released as debris per person'],
    ['Per person', 'burned_pc', 'burned', 'per_person', 'Open burned plastic', 'open burned plastic per person'],
    ['% of MSW generated', 'coverage', 'coverage', 'pct_gen', 'Collection coverage', 'collection coverage'],
    ['% of MSW generated', 'uncollected', 'uncollected', 'pct_gen', 'Uncollected waste', 'uncollected waste'],
    ['% of MSW generated', 'controlled', 'controlled', 'pct_gen', 'Controlled disposal', 'controlled disposal'],
    ['% of MSW generated', 'uncontrolled', 'uncontrolled', 'pct_gen', 'Uncontrolled disposal', 'uncontrolled disposal'],
    ['% of MSW generated', 'recycling', 'recycling', 'pct_gen', 'Collected for recycling', 'waste collected for recycling'],
    ['% of MSW generated', 'sdg', 'sdg', 'pct_gen', 'Managed (SDG 11.6.1)', 'waste managed in controlled facilities'],
    ['% of MSW generated', 'msw_burned', 'msw_burned', 'pct_gen', 'MSW open burned', 'MSW open burned'],
    ['% of plastic waste generated', 'em_share', 'plas_em', 'pct_pwg', 'Plastic emissions (%)', 'plastic emissions as a share of plastic waste'],
  ].map(([group, id, output, unit, label, title]) => ({group, id, output, unit, label, title}));
  const STYLE_DEFAULTS = {style: 'choropleth', split: 'em_fate', pieUnit: 'mass', pairX: 'coverage', pairY: 'em_pc'};
  // What the flat map and the globe hand each other as one turns into the other (mapglobe.js): every choice that is the
  // same on both, the card on show (without where it was clicked) and Back's steps (without their views).
  const SHARED = ['level', 'scheme', 'regionScheme', 'focus', 'country', 'selected', 'output', 'unit', 'none', ...Object.keys(STYLE_DEFAULTS), 'size', 'labels', 'water', 'legendOpen'];
  function sharedState(s) {
    const out = Object.fromEntries(SHARED.map(k => [k, s[k]]));
    out.history = s.history.map(h => ({level: h.level, scheme: h.scheme, regionScheme: h.regionScheme, focus: h.focus, country: h.country, selected: h.selected}));
    if (s.pinned) { const {x, y, box, position, ...card} = s.pinned; out.pinned = card; } else out.pinned = null;
    return out;
  }
  function takeState(s, state) {
    for (const k of SHARED) if (k in state) s[k] = state[k];
    s.history = (state.history || []).map(h => ({...h}));
    s.pinned = state.pinned ? {...state.pinned} : null;
  }
  const pieSplit = id => PIE_SPLITS.find(p => p.id === id) || PIE_SPLITS[0];
  const pairOf = id => PAIRS.find(p => p.id === id) || PAIRS[0];
  const symbolDrawn = s => s.style === 'symbols' || s.style === 'composition';
  // A unit the style can draw: circles and pies need values that add up, so not shares.
  const unitFits = (spec, style) => Boolean(spec?.available) && !(spec.kind === 'pct' && (style === 'symbols' || style === 'composition'));
  function outputFits(id, style, C, level) { return C.unitsFor(id, level).some(spec => unitFits(spec, style)); }
  // The units a pie's size can take: the split's total in any unit that adds up.
  function pieUnits(s, C, level = s.level) { return C.unitsFor(pieSplit(s.split).output, level).filter(spec => unitFits(spec, 'composition')); }
  function pairSpec(id, C, level) { const p = pairOf(id); return C.unitsFor(p.output, level).find(spec => spec.unit === p.unit && spec.available) || null; }
  // What the map's colours, circles or pies read for state s: the chosen output and unit for coloured areas and
  // circles, the split's total for pies, and the Up measure for two measures (the Across one is read alongside).
  function styleSpec(s, C, level = s.level) {
    if (s.style === 'bivariate') return pairSpec(s.pairY, C, level);
    const units = s.style === 'composition' ? pieUnits(s, C, level) : C.unitsFor(s.output, level).filter(spec => unitFits(spec, s.style));
    return units.find(spec => spec.unit === (s.style === 'composition' ? s.pieUnit : s.unit)) || units[0] || null;
  }
  function styleOutput(s) { return s.style === 'composition' ? pieSplit(s.split).output : s.style === 'bivariate' ? pairOf(s.pairY).output : s.output; }
  // Changing the style keeps what still fits: circles keep the output where it has totals; pies open on the split
  // that matches the output; two measures put the output Up where it is one of them.
  function setStyle(s, style, C) {
    if (style === s.style || !STYLES[style]) return;
    const spec = styleSpec(s, C);
    if (style === 'symbols' && !outputFits(s.output, 'symbols', C, s.level)) { s.output = C.DEFAULT.output; s.unit = C.DEFAULT.unit; }
    if (style === 'composition' && s.style !== 'bivariate' && SPLIT_FOR[s.output]) s.split = SPLIT_FOR[s.output];
    if (style === 'composition' && spec && spec.kind !== 'pct') s.pieUnit = spec.unit;
    const match = s.style !== 'composition' && spec && PAIRS.find(p => p.output === s.output && p.unit === spec.unit);
    if (style === 'bivariate' && match && match.id !== s.pairX) s.pairY = match.id;
    // None is for coloured areas only: the other styles draw the measure.
    s.style = style; s.none = false;
  }
  // When the level changes, an output the style cannot draw there gives way to plastic emissions. Returns the reason.
  function fitStyle(s, C) {
    if ((s.style !== 'choropleth' && s.style !== 'symbols') || outputFits(s.output, s.style, C, s.level)) return '';
    const shares = C.outputAvailable(s.output, s.level);
    s.output = C.DEFAULT.output; s.unit = C.DEFAULT.unit;
    return shares ? 'Circles need totals, and that output has only shares for municipalities, so the circles show plastic emissions.' : 'That output is released for countries and regions only, so the map shows plastic emissions.';
  }
  // A key for everything the style draws, so neighbouring countries reload when any choice changes.
  const styleKey = s => [s.style, s.output, s.unit, s.split, s.pieUnit, s.pairX, s.pairY, noneDrawn(s) ? 'none' : ''].join('|');
  // The released outputs a style reads beside its main values: each pie's parts, or the Across measure.
  function styleExtraMetrics(s, C) {
    if (s.style === 'composition') return pieSplit(s.split).parts.map(p => p.metric);
    const spec = s.style === 'bivariate' ? pairSpec(s.pairX, C, s.level) : null;
    return spec ? [C.source(spec).id] : [];
  }
  // A row's extra values for the style, from means: metric -> Map(id -> released mean).
  function styleExtra(s, C, row, means) {
    if (s.style === 'composition') return {parts: pieSplit(s.split).parts.map(p => means.get(p.metric)?.get(row.id) ?? null)};
    if (s.style !== 'bivariate') return {};
    const spec = pairSpec(s.pairX, C, s.level), mean = spec ? means.get(C.source(spec).id)?.get(row.id) : null;
    return {x: spec ? C.statistics({mean}, spec, row.population).mean : null};
  }
  // The two-measure map splits each measure into thirds of the places shown.
  function styleBounds(s, rows) {
    return s.style === 'bivariate' ? {xBounds: thirds(rows.map(r => r.extra?.x)), yBounds: thirds(rows.map(r => r.stats?.mean))} : {};
  }
  function bivariateColour(row, extra) {
    const x = classIndex(row?.extra?.x, extra?.xBounds || [null, null]), y = classIndex(row?.stats?.mean, extra?.yBounds || [null, null]);
    return x == null || y == null ? null : BIVARIATE[y][x];
  }
  function rowWedges(row, s) { return pieWedges(row?.extra?.parts, pieSplit(s.split).parts.map(p => p.colour)); }
  function styleTitle(s, C) {
    if (noneDrawn(s)) return noneTitle(s);
    if (s.style === 'composition') return pieSplit(s.split).title;
    if (s.style === 'bivariate') return cap(pairOf(s.pairX).title) + ' and ' + pairOf(s.pairY).title;
    return C.output(s.output).label;
  }
  // A unit as the key and menus name it ("People", not "People (people)").
  const unitName = (spec, C) => spec?.kind === 'people' ? spec.label : C.unitLabel(spec);
  // What a saved map's data holds, as drawn: each measure with its name, catalogue-style spec and released metric.
  // Pies give their total and each part (parts in tonnes, people or % of MSW generated, as released); two measures
  // give Across then Up.
  const lowerFirst = t => /^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t;
  function styleMeasures(s, C, level = s.level) {
    if (noneDrawn(s)) return [];
    const spec = styleSpec(s, C, level), named = (name, sp) => sp ? {name, spec: sp, metric: C.source(sp)} : null;
    if (s.style === 'bivariate') return [named(pairOf(s.pairX).label, pairSpec(s.pairX, C, level)), named(pairOf(s.pairY).label, spec)].filter(Boolean);
    if (s.style !== 'composition') return [named(C.output(s.output).label, spec)].filter(Boolean);
    const split = pieSplit(s.split), total = C.output(split.output);
    const unit = split.id === 'msw_fate' ? {unit: 'pct_gen', label: '% of MSW generated', suffix: '%', kind: 'pct'}
      : total.units.find(u => u.kind === 'mass' || u.kind === 'people');
    return [named(total.label, spec), ...split.parts.map(p => ({name: p.label, spec: {...unit, metric: {family: 'outputs', id: p.metric}}, metric: {family: 'outputs', id: p.metric}}))].filter(Boolean);
  }
  // The caption line of a saved map: what its colours, circles or pies show.
  function styleCaption(s, C) {
    if (noneDrawn(s)) return noneWorld(s) ? '' : 'Colours: ' + GROUPING_NAMES[noneScheme(s)][0] + (s.level === 'municipal' ? ', each municipality in a shade of its country’s colour' : '');
    const spec = s.spec || styleSpec(s, C);
    if (!spec) return '';
    if (s.style === 'bivariate') {
      const x = pairOf(s.pairX), xSpec = pairSpec(s.pairX, C, s.level);
      return 'Means. Across: ' + x.title + ' (' + pairUnit(xSpec) + '); up: ' + pairOf(s.pairY).title + ' (' + pairUnit(spec) + '); colours by thirds of the places shown';
    }
    if (s.style === 'composition') {
      const split = pieSplit(s.split);
      return 'Means. Pie area: ' + lowerFirst(C.output(split.output).label) + (spec.kind === 'people' ? '' : ' (' + spec.suffix + ')') +
        '; slices: ' + split.parts.map(p => lowerFirst(p.label)).join(', ');
    }
    return 'Means: ' + lowerFirst(C.unitLabel(spec)) + (s.style === 'symbols' ? '; circle area shows the value' : '');
  }
  const pairUnit = spec => spec ? (spec.kind === 'pct' ? spec.label : spec.suffix) : '';
  // The pane's Map style: the four styles as tiles, then the chosen style's own choices.
  function styleMarkup(s, C) {
    const level = s.level, opt = (value, label, chosen, off) => `<option value="${esc(value)}"${chosen ? ' selected' : ''}${off ? ' disabled' : ''}>${esc(label)}</option>`;
    const field = (id, label, control) => `<div class="map-style-field"><label for="${id}">${esc(label)}</label>${control}</div>`;
    const tiles = '<div class="map-style-tiles" role="radiogroup" aria-labelledby="map-style-heading">' + Object.entries(STYLES).map(([key, label]) =>
      `<label class="map-style-tile${s.style === key ? ' is-on' : ''}"><input type="radio" name="map-style" id="map-style-${key}" value="${key}"${s.style === key ? ' checked' : ''}><svg class="map-style-ic" viewBox="0 0 30 30" aria-hidden="true">${STYLE_PICS[key]}</svg><span>${esc(label)}</span></label>`).join('') + '</div>';
    let body = '';
    if (s.style === 'choropleth' || s.style === 'symbols') {
      const circles = s.style === 'symbols', spec = styleSpec(s, C);
      const outputs = C.GROUPS.map(g => '<optgroup label="' + esc(g.label) + '">' + g.outputs.map(o => {
        const fits = outputFits(o.id, s.style, C, level), why = fits ? '' : C.outputAvailable(o.id, level) ? ' (shares only)' : ' (countries and regions only)';
        return opt(o.id, o.label + why, o.id === s.output && !noneDrawn(s), !fits);
      }).join('') + '</optgroup>').join('');
      const units = C.unitsFor(s.output, level).map(u => opt(u.unit, u.missing ? u.label + ' (not in the release)' : !u.available ? u.label + ' (countries and regions only)' : circles && u.kind === 'pct' ? u.label + ' (not for circles)' : unitName(u, C),
        spec && u.unit === spec.unit, !unitFits(u, s.style))).join('');
      // Coloured areas can show no measure at all: None, first, colours the places by their groups (Ed, 7 Dec 2026).
      const none = circles ? '' : opt('none', 'None', noneDrawn(s));
      body += field('map-output', circles ? 'Circle size shows' : 'Colour shows', '<select id="map-output">' + none + outputs + '</select>') +
        (noneDrawn(s) ? '' : field('map-unit', 'Unit', '<select id="map-unit">' + units + '</select>'));
    }
    if (s.style === 'composition') {
      const split = pieSplit(s.split), units = pieUnits(s, C), spec = styleSpec(s, C);
      body += field('map-split', 'Split', '<select id="map-split">' + PIE_SPLITS.map(p => opt(p.id, p.label, p.id === split.id)).join('') + '</select>') +
        field('map-pie-unit', 'Pie size', '<select id="map-pie-unit"' + (units.length < 2 ? ' disabled' : '') + '>' + units.map(u => opt(u.unit, unitName(u, C), spec && u.unit === spec.unit)).join('') + '</select>');
    }
    if (s.style === 'bivariate') {
      const groups = [...new Set(PAIRS.map(p => p.group))];
      const pick = (which, id, label) => {
        const mine = pairOf(s[which]), other = which === 'pairX' ? s.pairY : s.pairX, taken = which === 'pairX' ? ' (already Up)' : ' (already Across)';
        return field(id, label, '<select id="' + id + '">' + groups.map(g => '<optgroup label="' + esc(g) + '">' +
          PAIRS.filter(p => p.group === g).map(p => opt(p.id, p.label + (p.id === other ? taken : ''), p.id === mine.id, p.id === other)).join('') + '</optgroup>').join('') + '</select>');
      };
      body += pick('pairX', 'map-across', 'Across (left to right)') + pick('pairY', 'map-up', 'Up (bottom to top)') +
        '<button type="button" class="map-style-swap" id="map-swap"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16M3.5 7.5 7 4l3.5 3.5M17 20V4M13.5 16.5 17 20l3.5-3.5"/></svg>Swap across and up</button>';
    }
    if (symbolDrawn(s)) body += `<label class="map-style-size" for="map-symbol-size">${s.style === 'composition' ? 'Pie size on the map' : 'Circle size on the map'}<input type="range" id="map-symbol-size" min="${SYMBOL_SIZE.min}" max="${SYMBOL_SIZE.max}" step="${SYMBOL_SIZE.step}" value="${s.size}"></label>`;
    return tiles + '<div class="map-style-panel" role="group" aria-label="' + esc(STYLES[s.style]) + ' choices">' + body + '</div>';
  }
  // Wires a pane made by styleMarkup: on.changed() after any choice, on.sized() as the size slider moves.
  function wireStyle(box, s, C, on) {
    const pick = (id, apply) => box.querySelector('#' + id)?.addEventListener('change', event => { apply(event.target.value); on.changed(); });
    box.querySelectorAll('input[name="map-style"]').forEach(input => input.addEventListener('change', () => { setStyle(s, input.value, C); on.changed(); }));
    // None keeps the measure chosen before, for when a measure is chosen again.
    pick('map-output', v => { s.none = v === 'none'; if (!s.none) s.output = v; });
    pick('map-unit', v => { s.unit = v; });
    pick('map-split', v => { s.split = v; });
    pick('map-pie-unit', v => { s.pieUnit = v; });
    pick('map-across', v => { s.pairX = v; });
    pick('map-up', v => { s.pairY = v; });
    box.querySelector('#map-swap')?.addEventListener('click', () => { [s.pairX, s.pairY] = [s.pairY, s.pairX]; on.changed(); });
    box.querySelector('#map-symbol-size')?.addEventListener('input', event => { s.size = Number(event.target.value); on.sized(); });
  }
  // Draws the pane into box, keeping the keyboard where it was. A menu is not focused again on a touch screen, where
  // that could open it again.
  function renderStyle(box, s, C, on) {
    const was = box.contains(document.activeElement) ? document.activeElement : null, touch = window.matchMedia?.('(hover: none)').matches;
    box.innerHTML = styleMarkup(s, C);
    if (was?.id && !(touch && was.tagName === 'SELECT')) box.querySelector('#' + was.id)?.focus();
    wireStyle(box, s, C, on);
  }

  // ---------- search (also used by the globe) ----------
  // Search opens on every country and territory, A to Z, so it does what Go to did (Ed, 6 Dec 2026); typing narrows
  // the list and adds regions, then municipalities from the server.
  function searchMatches(q, entities, groups, C) {
    const needle = q.toLowerCase(), out = [];
    if (!needle) return [...entities.values()].sort((a, b) => a.name.localeCompare(b.name, 'en')).map(e => ({kind: 'country', id: e.id, name: e.name}));
    for (const e of entities.values()) if (e.name.toLowerCase().includes(needle) || e.id.toLowerCase() === needle) out.push({kind: 'country', id: e.id, name: e.name});
    for (const g of groups.values()) { const name = C.groupName(g); if (g.name !== 'NA' && name.toLowerCase().includes(needle)) out.push({kind: 'group', id: g.id, name, scheme: g.scheme}); }
    return out.sort((a, b) => (a.name.toLowerCase().startsWith(needle) ? 0 : 1) - (b.name.toLowerCase().startsWith(needle) ? 0 : 1) || a.name.localeCompare(b.name)).slice(0, 10);
  }
  // The results list: with no query, the A to Z list with a letter before each new initial.
  function searchMarkup(list, q, entities) {
    const head = text => '<li class="map-search-head" role="presentation">' + esc(text) + '</li>';
    if (!list.length) return q ? '<li class="search-empty">No matches</li>' : '';
    let last = '', html = q ? '' : head('All countries and territories, A to Z');
    list.forEach((r, i) => {
      const letter = r.name.normalize('NFD').charAt(0).toUpperCase();
      if (!q && letter !== last) { html += '<li class="map-search-letter" aria-hidden="true">' + esc(letter) + '</li>'; last = letter; }
      const where = r.kind === 'municipality' ? (r.area ? r.area + ', ' : '') + r.country_name : r.kind === 'group' ? r.scheme : !q ? entities?.get(r.id)?.subregion || 'Country / territory' : 'Country / territory';
      html += `<li><button type="button" data-i="${i}"><strong>${esc(r.name)}</strong><span>${esc(where && where !== 'NA' ? where : 'Country / territory')}</span></button></li>`;
    });
    return html;
  }
  // Base looks, as on the globe (Ed, 5 Dec 2026). None needs a key. Street and
  // Satellite are Esri raster tiles under the colours, which let them show
  // through (colour is the default Colour strength; under is the base's usual
  // shade, for choosing how to write names). Esri asks for "Powered by Esri"
  // and each service's sources (its copyrightText) on the map. These legacy
  // services are due to retire in December 2029. Relief is shaded in the page
  // from free elevation tiles (relief.js) and laid over the colours; its
  // colour is the default Relief strength.
  const LOOKS = {
    plain: {label: 'Plain'},
    relief: {label: 'Relief', colour: .85},
    // Street: Esri's quiet Light Gray Canvas under the colours, and Esri's World
    // Transportation roads (a see-through layer made to lie over imagery) above
    // them, so roads show however strong the colours are (Ed, 5 Dec 2026).
    street: {label: 'Street', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/', max: 16, colour: .78, under: 233,
      roads: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/', roadsMax: 18,
      sources: 'Esri, HERE, Garmin, © OpenStreetMap contributors, and the GIS user community'},
    satellite: {label: 'Satellite', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/', max: 19, colour: .62, under: 72,
      sources: 'Esri, Vantor, Earthstar Geographics, and the GIS User Community'},
  };
  // Municipal tiles under circles and pies: a quiet base, grey where no value.
  const MUNICIPAL_BASE = [230, 233, 228], MUNICIPAL_MISSING = [205, 208, 204];

  // ---- detail and place (also used by tests) ----
  // The map has two settings, each changed in its own way (Ed, 5 Dec 2026).
  // Detail is what the colours show: regional, national or municipal. Only
  // the Detail switch, or a place card's "Show its ..." button, changes it,
  // and it never moves the map. The place is where you are: the world, a
  // group, a country or a municipality. A click, Search (which opens on
  // every country, A to Z), the trail or Whole world changes it and never
  // changes Detail; searching for a
  // municipality is the one exception, as that asks for municipal detail.
  // The entity field that puts a country in each grouping (site_api.SCHEMES).
  const SCHEME_FIELDS = {'UN Region': 'region', 'UN Subregion': 'subregion', 'UN Intermediate region': 'intermediate_region', 'OECD region': 'oecd', 'Income category': 'income', 'World Bank region': 'wb_region'};
  // A country's group in a grouping, for the trail. A country outside any
  // intermediate region is shown in its subregion on that map.
  function groupFor(entity, scheme, groups) {
    const field = SCHEME_FIELDS[scheme], name = field ? entity?.[field] : null;
    if (name && name !== 'NA') for (const g of groups) if (g.scheme === scheme && g.name === name) return g;
    return scheme === 'UN Intermediate region' ? groupFor(entity, 'UN Subregion', groups) : null;
  }
  // Income groups have their own Detail tab beside Regions, as they are not regions (Ed, 6 Dec 2026). The map draws
  // them as it draws regions, so the tab is the regional level with the income grouping; Regions goes back to the last
  // regional grouping chosen. detailOf gives the tab for the map's state s, detailMove the level and grouping a tab
  // asks for.
  const INCOME_SCHEME = 'Income category';
  // World works the same way with the World grouping (see WORLD_SCHEME below); Countries and Municipalities leave it
  // for the last regional grouping, so the trail still names each country's region.
  function detailOf(s) { return s.level !== 'regional' ? s.level : s.scheme === INCOME_SCHEME ? 'income' : s.scheme === 'World' ? 'world' : 'regional'; }
  function detailMove(s, detail) {
    const regionScheme = s.regionScheme || 'UN Region';
    if (detail === 'income') return {level: 'regional', scheme: INCOME_SCHEME};
    if (detail === 'world') return {level: 'regional', scheme: 'World'};
    if (detail === 'regional') return {level: 'regional', scheme: s.scheme === INCOME_SCHEME || s.scheme === 'World' ? regionScheme : s.scheme};
    return {level: detail, scheme: s.scheme === 'World' ? regionScheme : s.scheme};
  }
  // On the Income groups tab each group takes its colour from the Nature paper (catalog.js INCOME_COLOURS): the areas
  // in Coloured areas and the circles in Proportional circles. null for any other place or tab.
  function incomeColour(s, C, row) {
    return s.level === 'regional' && s.scheme === INCOME_SCHEME ? C.INCOME_COLOURS?.[C.incomeCode?.(row)] || null : null;
  }
  // A circle's colour: the income group's on the Income groups tab, else the brand's magenta.
  const symbolColour = (s, C, row) => incomeColour(s, C, row) || C.BRAND.magenta;
  // World has its own Detail tab, first, for the whole world as one place: it frames the whole world again, so it is
  // the way back to square one (Ed, 7 Dec 2026). Like Income groups, it is the regional level with its own grouping.
  const WORLD_SCHEME = 'World';

  // ---- Colour shows: None (also used by the globe and tests) ----
  // None leaves the measure out, and each place takes its group's colour (Ed, 7 Dec 2026): regions their own, income
  // groups the Nature paper's, countries their group's in the grouping chosen last, and municipalities their
  // country's, each a little lighter or darker so the areas show. World is one place, so with None nothing is
  // coloured and the map's own look shows: the one plain view. UN and World Bank regions keep the site's colours
  // (catalog.js, as on the Compare and Charts tabs); the finer groupings (UN subregions and intermediate regions, OECD
  // regions) take shades of the colour of the continent most of their countries are in.
  const GROUPING_NAMES = {'UN Region': ['UN regions', 'UN region'], 'UN Subregion': ['UN subregions', 'UN subregion'],
    'UN Intermediate region': ['UN intermediate regions', 'UN intermediate region'], 'OECD region': ['OECD regions', 'OECD region'],
    'World Bank region': ['World Bank regions', 'World Bank region'], 'Income category': ['Income groups', 'income group']};
  const noneDrawn = s => Boolean(s.none) && s.style === 'choropleth';
  const noneWorld = s => noneDrawn(s) && s.level === 'regional' && s.scheme === WORLD_SCHEME;
  // The grouping None colours by: the one chosen, or the last regional one at World.
  const noneScheme = s => s.scheme === WORLD_SCHEME || !GROUPING_NAMES[s.scheme] ? s.regionScheme || 'UN Region' : s.scheme;
  // Shades of one colour for n groups, darker to lighter with the hue turned a little, handed out alternately so that
  // groups next to each other in the key (and often on the map) differ most.
  function shadesOf(base, n, d3) {
    if (n < 2) return n ? [base] : [];
    const c = d3.hcl(base), order = [];
    for (let lo = 0, hi = n - 1; lo <= hi;) { order.push(lo++); if (lo <= hi) order.push(hi--); }
    return order.map(step => { const f = step / (n - 1) * 2 - 1; return d3.hcl(c.h + 10 * f, c.c * (1 - .15 * Math.abs(f)), Math.max(28, Math.min(88, c.l + 26 * f))).formatHex(); });
  }
  // A grouping's colours: {items: [{key, label, colour}] in the key's order, colour: Map(key -> colour), keyOf(entity)}.
  // A country's key is its income code or its group's name; on the UN intermediate regions' map a subregion that the UN
  // does not split everywhere is drawn whole (as site_api draws it), so its countries take the subregion.
  const palettes = new WeakMap();
  function nonePalette(scheme, entities, C, d3) {
    let cache = palettes.get(entities);
    if (!cache) palettes.set(entities, cache = new Map());
    if (cache.has(scheme)) return cache.get(scheme);
    const field = SCHEME_FIELDS[scheme], list = [...entities.values()];
    const whole = new Set(scheme === C.INTERMEDIATE ? list.filter(e => !e.intermediate_region || e.intermediate_region === 'NA').map(e => e.subregion) : []);
    const keyOf = entity => {
      if (!entity || !field) return null;
      const key = scheme === C.INTERMEDIATE && whole.has(entity.subregion) ? entity.subregion : entity[field];
      return key && key !== 'NA' ? key : null;
    };
    let items;
    if (scheme === INCOME_SCHEME) items = C.INCOME_ORDER.map(k => ({key: k, label: C.INCOME[k], colour: C.INCOME_COLOURS[k]}));
    else if (scheme === 'UN Region') items = Object.entries(C.REGION_COLOURS).map(([k, c]) => ({key: k, label: k, colour: c}));
    else if (scheme === C.WB) items = Object.entries(C.WB_COLOURS).map(([k, c]) => ({key: k, label: k, colour: c}));
    else {
      const tally = new Map();
      for (const e of list) {
        const k = keyOf(e);
        if (!k || !C.REGION_COLOURS[e.region]) continue;
        if (!tally.has(k)) tally.set(k, new Map());
        tally.get(k).set(e.region, (tally.get(k).get(e.region) || 0) + 1);
      }
      // A group none of whose countries the UN places (Kosovo alone, in the OECD's Eurasia) takes shades of lilac.
      for (const e of list) { const k = keyOf(e); if (k && !tally.has(k)) tally.set(k, new Map([['', 1]])); }
      const families = {...C.REGION_COLOURS, '': C.BRAND.lilac}, byRegion = new Map(Object.keys(families).map(r => [r, []]));
      for (const [k, counts] of tally) byRegion.get([...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0]).push(k);
      items = [];
      for (const [region, keys] of byRegion) {
        keys.sort((a, b) => a.localeCompare(b, 'en'));
        shadesOf(families[region], keys.length, d3).forEach((colour, i) => items.push({key: keys[i], label: keys[i], colour}));
      }
    }
    const out = {items, colour: new Map(items.map(i => [i.key, i.colour])), keyOf};
    cache.set(scheme, out);
    return out;
  }
  // A place's colour with None: a group's row at Regions or Income groups, else a country (by its id); null for no colour.
  function noneColour(s, C, entities, d3, place) {
    if (s.level === 'regional' && s.scheme === WORLD_SCHEME) return null;
    const palette = nonePalette(noneScheme(s), entities, C, d3);
    if (s.level === 'regional' && place.row) return palette.colour.get(place.row.scheme === INCOME_SCHEME ? C.incomeCode(place.row) : place.row.name) || null;
    return palette.colour.get(palette.keyOf(entities.get(place.country))) || null;
  }
  // A municipality's colour with None, as [r, g, b]: its country's, one of five steps lighter or darker by its code.
  const unitShades = new Map();
  function noneUnit(s, C, entities, d3, country, id) {
    const key = noneScheme(s) + '|' + country;
    if (!unitShades.has(key)) {
      if (unitShades.size > 400) unitShades.clear();
      const base = noneColour(s, C, entities, d3, {country});
      unitShades.set(key, base ? [-9, -4.5, 0, 4.5, 9].map(dl => { const c = d3.hcl(base), rgb = d3.rgb(d3.hcl(c.h, c.c, c.l + dl)); return [rgb.r, rgb.g, rgb.b].map(v => Math.round(Math.max(0, Math.min(255, v)))); }) : null);
    }
    const shades = unitShades.get(key);
    if (!shades) return MUNICIPAL_BASE;
    let h = 0;
    for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) | 0;
    return shades[(h >>> 0) % shades.length];
  }
  // The title, key and saved caption with None.
  function noneTitle(s) {
    if (s.level === 'regional' && s.scheme === WORLD_SCHEME) return 'World';
    const [many, one] = GROUPING_NAMES[noneScheme(s)];
    return s.level === 'regional' ? many : (s.level === 'municipal' ? 'Municipalities' : 'Countries') + ' by ' + one;
  }
  // A saved map's data with None: every country and territory with its group (Detail aside, as the groups are what the
  // map shows).
  function noneTable(s, C, entities) {
    const scheme = noneScheme(s), palette = nonePalette(scheme, entities, C, D3()), label = new Map(palette.items.map(i => [i.key, i.label]));
    return {grouping: cap(GROUPING_NAMES[scheme][1]), rows: [...entities.values()].filter(e => e.id !== NOT_DRAWN.iso)
      .map(e => ({id: e.id, name: e.name, group: label.get(palette.keyOf(e)) || ''})).sort((a, b) => a.name.localeCompare(b.name, 'en'))};
  }
  function noneKeyParts(s, C, entities, d3) {
    if (noneWorld(s)) return null;
    const palette = nonePalette(noneScheme(s), entities, C, d3);
    return {title: esc(GROUPING_NAMES[noneScheme(s)][0]), sub: '', body: '<div class="legend-keys legend-none">' + palette.items.map(i => `<span><i style="background:${i.colour}"></i>${esc(i.label)}</span>`).join('') + '</div>'};
  }
  // The next step down a place's card offers, if any.
  function stepFor(kind, level, municipalReleased) {
    if (kind === 'group' && level === 'regional') return 'Show its countries';
    if (kind === 'country' && level !== 'municipal' && municipalReleased) return 'Show its municipalities';
    return '';
  }
  // What a hover says a click does: it goes to the place, never changes Detail.
  function hintFor(kind, level) {
    if (kind === 'municipality') return 'Click to pin details';
    if (kind === 'country' && level === 'municipal') return 'Click to see its municipalities';
    return kind === 'group' || kind === 'country' ? 'Click to zoom to it' : '';
  }

  // ---- geometry helpers (also used by tests) ----
  // Padding is a number for every side, or {top, right, bottom, left}.
  const sides = p => typeof p === 'number' ? {top: p, right: p, bottom: p, left: p} : {top: 0, right: 0, bottom: 0, left: 0, ...p};
  // The camera that fits bounds in the frame; cx, cy is where their centre
  // lands. align 'top' puts them against the top of the frame when the frame
  // is taller than they are, rather than centring them; 'equator' (the world in
  // full screen) moves the equator as near the middle of the frame as keeps
  // them in it (and clear of what floats over the map), so a tall frame shows
  // as much Arctic as Southern Ocean and the map's edges at 85° north and south
  // sit evenly above and below.
  function fitBounds(bounds, width, height, padding = 24, align = 'middle') {
    const pad = sides(padding), w = width - pad.left - pad.right, h = height - pad.top - pad.bottom;
    if (!Array.isArray(bounds) || bounds.length !== 4 || !bounds.every(finite) || !(w > 0) || !(h > 0)) return null;
    const [west, south, rawEast, north] = bounds, east = rawEast < west ? rawEast + 360 : rawEast;
    const x0 = west * RAD, x1 = east * RAD, y0 = mercatorY(north), y1 = mercatorY(south);
    if (!(x1 > x0) || !(y1 > y0)) return null;
    const scale = Math.min(w / (x1 - x0), h / (y1 - y0)), cx = pad.left + w / 2;
    let cy = pad.top + (align === 'top' ? scale * (y1 - y0) : h) / 2;
    if (align === 'equator') cy = Math.min(Math.max(height / 2, pad.top - scale * y0), pad.top + h - scale * y1) + scale * (y0 + y1) / 2;
    return {scale, tx: cx - scale * (x0 + x1) / 2, ty: cy - scale * (y0 + y1) / 2, cx, cy};
  }
  // Fit bounds clear of the boxes that float over the map (the legend, the
  // tools, the base map credit), given in map pixels. Each box sits by a
  // corner, so the view can give up a strip along either of its two nearest
  // edges. Every combination is tried and the one that shows the place
  // largest wins, so the world moves up above a legend on a tall screen and
  // a tall country moves right of it on a wide one.
  function fitClear(bounds, width, height, padding = 24, boxes = [], gap = 8, align = 'middle') {
    let options = [sides(padding)];
    for (const b of boxes) {
      const across = b.x0 + b.x1 < width ? ['left', b.x1 + gap] : ['right', width - b.x0 + gap];
      const down = b.y0 + b.y1 < height ? ['top', b.y1 + gap] : ['bottom', height - b.y0 + gap];
      options = options.flatMap(o => [across, down].map(([side, d]) => ({...o, [side]: Math.max(o[side], d)})));
    }
    const fits = options.map(pad => ({pad, cam: fitBounds(bounds, width, height, pad, align)})).filter(f => f.cam);
    let best = null;
    for (const f of fits) if (!best || f.cam.scale > best.cam.scale) best = f;
    // The world in full screen: the largest view with the equator in the middle of the frame, where there is one
    // (on a tall screen, beside the tools rather than under them), so no flat strip of sea is left at the top alone.
    if (best && align === 'equator') {
      let even = null;
      for (const f of fits) if (Math.abs(f.cam.ty - height / 2) < .5 && (!even || f.cam.scale > even.cam.scale)) even = f;
      if (even) best = even;
    }
    // A view held to the top of the frame (the world) keeps its top edge there
    // when that costs at most 15% of its size, rather than dropping below the
    // tools and showing the Arctic it was cut to leave out.
    if (best && align === 'top') {
      const floor = .85 * best.cam.scale;
      for (const f of fits) if (f.cam.scale >= floor && (f.pad.top < best.pad.top || f.pad.top === best.pad.top && f.cam.scale > best.cam.scale)) best = f;
    }
    return best ? best.cam : fitBounds(bounds, width, height, padding, align);
  }
  // The frame height that holds the world view exactly at this width, with the
  // tools where they are, so no empty ocean is left above or below it.
  function worldHeight(width, boxes = []) {
    const cam = fitClear(WORLD, width, width * 2, 8, boxes, 8, 'top');
    return cam ? Math.ceil(cam.ty + cam.scale * mercatorY(WORLD[1]) + 8) : null;
  }
  function cameraOf(base, t) { return {scale: base.scale * t.k, tx: base.tx * t.k + t.x, ty: base.ty * t.k + t.y}; }
  function transformFor(base, cam) { const k = cam.scale / base.scale; return {k, x: cam.tx - base.tx * k, y: cam.ty - base.ty * k}; }
  function invert(cam, x, y) { return [((x - cam.tx) / cam.scale) / RAD, (2 * Math.atan(Math.exp(-(y - cam.ty) / cam.scale)) - Math.PI / 2) / RAD]; }
  // d3 keeps longitudes within ±180°, but a camera framing a country across
  // the 180° meridian (the United States, Russia, Fiji) looks at longitudes
  // past it, where the municipal squares are drawn. So for a view across the
  // meridian (narrower than most of the world) the projection turns to the
  // view's centre, and the countries, lakes and rivers land where the squares are.
  function viewMercator(geo, cam, width) {
    const west = -cam.tx / cam.scale / RAD, east = (width - cam.tx) / cam.scale / RAD, centre = (west + east) / 2;
    if (!(west < -180 || east > 180) || east - west >= 270) return geo.geoMercator().scale(cam.scale).translate([cam.tx, cam.ty]);
    const turn = centre - 360 * Math.round(centre / 360);
    return geo.geoMercator().rotate([-turn, 0]).scale(cam.scale).translate([cam.tx + cam.scale * centre * RAD, cam.ty]);
  }
  // A box of [west, south, east, north] whose longitudes may run past ±180°
  // (a view across the date line), as one or two boxes within ±180°.
  function worldBoxes(box) {
    let [w, s0, e, n] = box;
    if (!(e - w < 360)) return [[-180, s0, 180, n]];
    const k = 360 * Math.round((w + e) / 720); w -= k; e -= k;
    if (w < -180) return [[w + 360, s0, 180, n], [-180, s0, e, n]];
    if (e > 180) return [[w, s0, 180, n], [-180, s0, e - 360, n]];
    return [[w, s0, e, n]];
  }
  // Whether a point [lon, lat] is in a lake (or any polygon) of
  // {geometry: MultiPolygon, box}, counting holes (islands) as outside.
  function inPolygon(item, lon, lat) {
    const b = item.box;
    if (b && (lon < b[0] || lon > b[2] || lat < b[1] || lat > b[3])) return false;
    let inside = false;
    for (const rings of item.geometry.coordinates) for (const ring of rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i], [xj, yj] = ring[j];
        if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
      }
    }
    return inside;
  }
  // Bounds of a set of features. A shape crossing the 180° meridian falls back
  // to its largest part, so the view frames the main territory.
  function boundsOf(features, geo) {
    const all = geo.geoBounds({type: 'FeatureCollection', features});
    if (all.every(finite) && all[0][0] <= all[1][0]) return [all[0][0], all[0][1], all[1][0], all[1][1]];
    let best = null, area = -1;
    for (const feature of features) {
      const parts = feature.geometry?.type === 'MultiPolygon' ? feature.geometry.coordinates : feature.geometry?.type === 'Polygon' ? [feature.geometry.coordinates] : [];
      for (const coordinates of parts) { const polygon = {type: 'Polygon', coordinates}, a = geo.geoArea(polygon); if (a > area) { area = a; best = polygon; } }
    }
    if (!best) return null;
    const b = geo.geoBounds(best);
    return b[0][0] <= b[1][0] ? [b[0][0], b[0][1], b[1][0], b[1][1]] : [-180, b[0][1], 180, b[1][1]];
  }
  // Each country's land as boxes in projected radians (x = longitude, y =
  // Mercator, south down), one per polygon, so France's box is not stretched
  // to French Guiana. A polygon across 180° runs east past π.
  function landBoxes(features, geo) {
    const boxes = new Map();
    for (const feature of features) {
      const id = feature.properties?.spot_id; if (!id) continue;
      const parts = feature.geometry?.type === 'MultiPolygon' ? feature.geometry.coordinates : feature.geometry?.type === 'Polygon' ? [feature.geometry.coordinates] : [];
      for (const coordinates of parts) {
        const [[west, south], [rawEast, north]] = geo.geoBounds({type: 'Polygon', coordinates});
        if (![west, south, rawEast, north].every(finite)) continue;
        const east = rawEast < west ? rawEast + 360 : rawEast;
        if (!boxes.has(id)) boxes.set(id, []);
        boxes.get(id).push([west * RAD, mercatorY(north), east * RAD, mercatorY(south)]);
      }
    }
    return boxes;
  }
  // The land borders between countries, without their coasts: the stretches
  // of outline two countries share, as [{ids: [a, b], line: [[lon, lat], ...]}],
  // each stretch once. At Municipalities they are drawn over the municipal
  // areas so each country's edge shows (Ed, 5 Dec 2026); the areas draw the coasts.
  function landBorders(features) {
    // Vertices as numbers (shared corners are the same coordinates), then
    // each segment as one number, so this stays quick for the whole world.
    const vertex = new Map(); let count = 0;
    const at = c => { let row = vertex.get(c[0]); if (!row) vertex.set(c[0], row = new Map()); let v = row.get(c[1]); if (v === undefined) row.set(c[1], v = count++); return v; };
    const rings = [], sides = new Map(), edge = (a, b) => a < b ? a * 4194304 + b : b * 4194304 + a;
    for (const feature of features) {
      const id = feature.properties?.spot_id, g = feature.geometry; if (!id || !g) continue;
      for (const polygon of g.type === 'MultiPolygon' ? g.coordinates : g.type === 'Polygon' ? [g.coordinates] : []) for (const ring of polygon) {
        const ids = ring.map(at); rings.push([id, ring, ids]);
        for (let i = 1; i < ring.length; i++) {
          const k = edge(ids[i - 1], ids[i]), seen = sides.get(k);
          if (seen === undefined) sides.set(k, id); else if (seen !== id && !(Array.isArray(seen) && seen.includes(id))) sides.set(k, Array.isArray(seen) ? [...seen, id] : [seen, id]);
        }
      }
    }
    const out = [];
    for (const [id, ring, ids] of rings) {
      let run = null;
      for (let i = 1; i < ring.length; i++) {
        const on = sides.get(edge(ids[i - 1], ids[i]));
        // Each shared stretch is kept by the first of its countries by id, so it is drawn once.
        const both = Array.isArray(on) ? [...on].sort() : null;
        if (!both || both[0] !== id) { run = null; continue; }
        const tag = both.join();
        if (!run || run.tag !== tag) { run = {tag, ids: both, line: [ring[i - 1]]}; out.push(run); }
        run.line.push(ring[i]);
      }
    }
    return out.map(({ids, line}) => ({ids, line}));
  }
  // The countries with land in a camera's view, nearest the middle first
  // (distance from the middle to the nearest land box, in projected radians;
  // 0 when the middle is over it), counting the world's copies either side.
  function countriesInView(boxes, cam, width, height) {
    if (!cam || !(cam.scale > 0) || !(width > 0) || !(height > 0)) return [];
    const vx0 = -cam.tx / cam.scale, vx1 = (width - cam.tx) / cam.scale, vy0 = -cam.ty / cam.scale, vy1 = (height - cam.ty) / cam.scale;
    const cx = (vx0 + vx1) / 2, cy = (vy0 + vy1) / 2, found = [];
    for (const [id, list] of boxes) {
      let best = Infinity;
      for (const [x0, y0, x1, y1] of list) {
        if (!(y0 < vy1 && y1 > vy0)) continue;
        for (let copy = Math.floor((vx0 - x1) / TAU); copy <= Math.ceil((vx1 - x0) / TAU); copy++) {
          const a = x0 + copy * TAU, b = x1 + copy * TAU;
          if (!(a < vx1 && b > vx0)) continue;
          best = Math.min(best, Math.hypot(Math.max(a - cx, 0, cx - b), Math.max(y0 - cy, 0, cy - y1)));
        }
      }
      if (best < Infinity) found.push([best, id]);
    }
    return found.sort((p, q) => p[0] - q[0] || (p[1] < q[1] ? -1 : 1)).map(([, id]) => id);
  }
  // Colour scale over the displayed level's values: log1p for skewed masses
  // and counts, linear for percentages. A zero is a value, so it takes the
  // lightest colour of the scale; only a missing value is left grey.
  function scaleFor(values, kind) {
    const count = values.filter(finite).length, positive = values.filter(v => finite(v) && v > 0), max = positive.length ? Math.max(...positive) : 0, linear = kind === 'pct';
    const fraction = v => !(max > 0) || !finite(v) ? 0 : linear ? Math.max(0, Math.min(1, v / max)) : Math.log1p(Math.max(v, 0) / max * 100) / Math.log(101);
    const inverse = f => linear ? f * max : max * (Math.exp(f * Math.log(101)) - 1) / 100;
    return {max, count, linear, fraction, inverse};
  }
  // At Municipalities every country shares one key, built from all the
  // world's municipalities (`world` from /api/municipal/values), so a colour
  // means the same value in Germany as in Nigeria. Shares run from 0 to the
  // largest share anywhere. Masses, rates and counts step in powers of ten,
  // from below the 1st percentile of the values above zero to above the
  // largest, so places thousands of times apart are all tinted. Null where
  // the range is unavailable: the map then scales to the chosen country.
  function worldScale(world, spec) {
    const range = spec?.calculated ? world?.per_person : world?.metric;
    if (!range || !finite(range.max) || !(range.max > 0)) return null;
    if (spec.kind === 'pct') return {...scaleFor([range.max], 'pct'), count: range.count, world: true};
    if (!finite(range.low) || !(range.low > 0)) return null;
    const low = Math.floor(Math.log10(range.low) + 1e-9), high = Math.max(low + 1, Math.ceil(Math.log10(range.max) - 1e-9));
    const fraction = v => !finite(v) || v <= 0 ? 0 : Math.max(0, Math.min(1, (Math.log10(v) - low) / (high - low)));
    const inverse = f => 10 ** (low + f * (high - low));
    const steps = [];
    for (let k = low; k <= high; k++) steps.push(Number((10 ** k).toPrecision(1)));
    return {max: 10 ** high, count: range.count, linear: false, fraction, inverse, steps, world: true};
  }
  // The scale colour for a value, or null where there is no value. Zero (and
  // a tiny negative residual) sits at the start of the scale, like the 0 tick.
  function valueColour(value, scale, ramp) {
    return finite(value) && scale ? ramp(scale.fraction(value)) : null;
  }
  function symbolRadius(value, maximum, size, plotWidth) {
    const maximumRadius = finite(plotWidth) && plotWidth > 0 ? Math.min(34, plotWidth * .035) : 34;
    return finite(value) && value > 0 && finite(maximum) && maximum > 0 ? maximumRadius * size * Math.sqrt(value / maximum) : 0;
  }
  function markerScale(zoom) { return finite(zoom) && zoom > 0 ? 1 / zoom : 1; }
  // Municipal circles and pies: one mark per unit at its label point, in
  // projected radians, largest first so small marks draw on top. Points west
  // of a dateline-crossing country's west edge move one world east, as the
  // camera frames that country across 180°.
  function municipalMarks(rows, anchors, bounds) {
    const crosses = Array.isArray(bounds) && bounds.length === 4 && bounds.every(finite) && bounds[2] < bounds[0], marks = [];
    if (!anchors) return marks;
    for (const row of rows) {
      const point = anchors[row.id];
      if (!Array.isArray(point) || !point.every(finite)) continue;
      const lon = crosses && point[0] < bounds[0] ? point[0] + 360 : point[0];
      marks.push({id: row.id, row, value: row.stats?.mean, X: lon * RAD, Y: mercatorY(point[1])});
    }
    return marks.sort((a, b) => (finite(b.value) ? b.value : -1) - (finite(a.value) ? a.value : -1));
  }
  // Municipal marks start at 70% of the national size with the whole country
  // in view (thousands of units share it) and grow with the square root of the
  // zoom, up to 2.5x, so a close view is not all specks. Every mark grows by
  // the same factor, so their areas stay proportional to the values.
  function zoomGrowth(scale, fitScale) {
    if (!finite(scale) || !finite(fitScale) || !(scale > 0) || !(fitScale > 0)) return .7;
    return Math.max(.5, Math.min(2.5, .7 * Math.sqrt(scale / fitScale)));
  }
  // Pie wedges in canvas angles, from 12 o'clock clockwise as d3.pie draws, one for each part above zero, in order:
  // [{colour, start, end, share, index}]. Null when a part is missing or below zero, or all are zero. A tiny negative
  // (a rounding residual, within a millionth of the total) counts as zero.
  function pieWedges(values, colours) {
    if (!Array.isArray(values) || !values.length || !values.every(finite)) return null;
    const total = values.reduce((sum, v) => sum + Math.max(0, v), 0);
    if (!(total > 0) || values.some(v => v < -1e-6 * total)) return null;
    const top = -Math.PI / 2, out = [];
    let at = 0;
    values.forEach((v, index) => {
      const share = Math.max(0, v) / total, start = top + TAU * at;
      at += share;
      if (share > 0) out.push({colour: colours?.[index], start, end: index === values.length - 1 ? top + TAU : top + TAU * at, share, index});
    });
    if (out.length) out[out.length - 1].end = top + TAU;
    return out;
  }
  // A pie on a canvas from its wedges (pieWedges), with white lines between them once it is big enough to read, or
  // one dot in its largest part's colour when it is too small; missing fills a pie with no parts. Leaves the
  // circle as the current path, for its outline.
  function drawPie(ctx, x, y, r, wedges, missing) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
    if (!wedges) { ctx.fillStyle = missing; ctx.fill(); return; }
    if (wedges.length === 1 || r < 2.5) { ctx.fillStyle = wedges.reduce((a, b) => b.share > a.share ? b : a).colour; ctx.fill(); return; }
    for (const w of wedges) { ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r, w.start, w.end); ctx.closePath(); ctx.fillStyle = w.colour; ctx.fill(); }
    if (r >= 4) {
      ctx.beginPath();
      for (const w of wedges) { ctx.moveTo(x, y); ctx.lineTo(x + r * Math.cos(w.start), y + r * Math.sin(w.start)); }
      ctx.lineWidth = .5; ctx.strokeStyle = '#fff'; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
  }
  // The mark drawn on top at a point; small marks are drawn last.
  function markAt(drawn, x, y) {
    for (let i = drawn.length - 1; i >= 0; i--) { const d = drawn[i]; if (Math.hypot(x - d.x, y - d.y) <= Math.max(d.r, 3)) return d; }
    return null;
  }
  function thirds(values) {
    const sorted = values.filter(finite).sort((a, b) => a - b);
    const q = p => { if (!sorted.length) return null; const pos = (sorted.length - 1) * p, lo = Math.floor(pos), w = pos - lo; return sorted[lo] + (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]) * w; };
    return [q(1 / 3), q(2 / 3)];
  }
  function classIndex(value, bounds) { return !finite(value) || !bounds.every(finite) ? null : value <= bounds[0] ? 0 : value <= bounds[1] ? 1 : 2; }
  function memberIndex(rows) {
    const index = new Map();
    for (const row of rows) for (const id of row.members || []) {
      if (index.has(id) && index.get(id) !== row.id) throw Error('A country belongs to more than one displayed reporting group.');
      index.set(id, row.id);
    }
    return index;
  }
  // One display location per native entity: the centroid of its largest polygon.
  function entityAnchors(geometry, geo) {
    const largest = new Map();
    for (const feature of geometry.features || []) {
      const id = feature.properties?.spot_id;
      if (!id || !feature.geometry) continue;
      const parts = feature.geometry.type === 'MultiPolygon' ? feature.geometry.coordinates : feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : [];
      for (const coordinates of parts) {
        const polygon = {type: 'Polygon', coordinates}, area = geo.geoArea(polygon);
        if (!largest.has(id) || area > largest.get(id).area) largest.set(id, {id, area, polygon});
      }
    }
    return Array.from(largest.values(), item => ({id: item.id, location: geo.geoCentroid(item.polygon)})).filter(item => item.location.every(finite));
  }
  // A small strip: 5th–95th line, quartile box, median tick, mean dot.
  function stripSVG(stats, width = 236) {
    const values = [stats.p5, stats.q1, stats.median, stats.q3, stats.p95, stats.mean].filter(finite);
    if (values.length < 2) return '';
    let lo = Math.min(...values), hi = Math.max(...values); if (hi === lo) { hi = lo + 1; }
    const pad = 8, X = v => pad + (v - lo) / (hi - lo) * (width - 2 * pad), y = 12, parts = [];
    if (finite(stats.p5) && finite(stats.p95)) parts.push(`<line x1="${X(stats.p5)}" x2="${X(stats.p95)}" y1="${y}" y2="${y}" class="strip-range"/>`, `<line x1="${X(stats.p5)}" x2="${X(stats.p5)}" y1="${y - 5}" y2="${y + 5}" class="strip-range"/>`, `<line x1="${X(stats.p95)}" x2="${X(stats.p95)}" y1="${y - 5}" y2="${y + 5}" class="strip-range"/>`);
    if (finite(stats.q1) && finite(stats.q3)) parts.push(`<rect x="${X(stats.q1)}" y="${y - 6}" width="${Math.max(1, X(stats.q3) - X(stats.q1))}" height="12" class="strip-box"/>`);
    if (finite(stats.median)) parts.push(`<line x1="${X(stats.median)}" x2="${X(stats.median)}" y1="${y - 7}" y2="${y + 7}" class="strip-median"/>`);
    if (finite(stats.mean)) parts.push(`<circle cx="${X(stats.mean)}" cy="${y}" r="4.2" class="strip-mean"/>`);
    return `<svg class="popup-strip" viewBox="0 0 ${width} 24" width="${width}" height="24" role="img" aria-label="Spread of the released statistics">${parts.join('')}</svg>`;
  }
  async function json(url, signal) {
    const response = await fetch(url, {headers: {Accept: 'application/json'}, signal});
    if (!response.ok) { let message = 'Map data could not be loaded.'; try { message = (await response.json()).error?.message || message; } catch {} throw Error(message); }
    return response.json();
  }

  function create(options) {
    // The flat map and the globe are one view (mapglobe.js): they share the Maps tab's controls, and only the one on
    // show (live) answers them. While the globe is shown the map sleeps: its handlers on the shared controls do nothing,
    // and what it would write to them goes to stand-ins off the page (ghost), so the globe's settings stay on show.
    const C = window.SPOTCatalog, live = () => !options.live || options.live(), gate = fn => function (...a) { if (live()) return fn.apply(this, a); };
    const ghosts = new Map(), OWN = new Set(['world-map-chart', 'map-stage']);
    const ghost = (id, el) => { if (!ghosts.has(id)) ghosts.set(id, el.cloneNode(true)); return ghosts.get(id); };
    const $ = id => { const el = document.getElementById(id); return !el || OWN.has(id) || live() ? el : ghost(id, el); };
    const chart = $('world-map-chart'), stage = $('map-stage'), popup = $('map-popup');
    const entities = new Map(options.entities.map(e => [e.id, e]));
    const groupsById = new Map((options.groups || []).map(g => [g.id, g]));
    const release = options.release || {};
    // The model year and the release version are in the page footer, not by the title (Ed, 6 Dec 2026).
    const year = String(release.model_year || 2020);
    const ramp = d3.interpolateRgbBasis(C.RAMP);
    // The map opens on Relief with place names, as the globe opens on its relief look (Ed, 5 Dec 2026).
    const s = {level: 'national', scheme: 'UN Region', focus: null, country: null, output: C.DEFAULT.output, unit: C.DEFAULT.unit, ...STYLE_DEFAULTS, look: 'relief', colour: null, labels: true, water: true,
      selected: null, pinned: null, history: [], rows: [], byId: new Map(), spec: null, scale: null, extra: {}, municipal: null, tileset: null, revision: 0, loading: false, size: SYMBOL_SIZE.start, near: new Map(), nearCount: 0, world: null};
    const cache = new Map(), tilesets = new Map(), municipalCache = new Map(), anchorSets = new Map(), worldCache = new Map();
    // Municipal circles and pies are drawn on their own canvas above the tiles.
    let symbolHost = null, symbolCanvas = null, missingFill = null, drawnMarks = [], symbolsShown = false;
    let geometry = null, featuresById = new Map(), anchors = [], base = null, rendered = null, transform = d3.zoomIdentity, width = 0, height = 0;
    // The bounds the view was last fitted to, until someone pans or zooms. The
    // view is fitted again when the map or its legend changes size.
    let fitted = {bounds: WORLD, padding: 8, align: 'top'}, minK = .8, firstFit = true;
    // Over the countries and the municipal squares: lakes and rivers, then the
    // hovered or chosen outlines, then circles and pies.
    let overlay = null, overlayRoot = null, waterLayer = null, borderLayer = null, outlineLayer = null, borderLines = null, bordersDrawn = '';
    let svg = null, root = null, countryLayer = null, symbolLayer = null, paths = null, zoom = null, tiles = null, tileHost = null, basemapHost = null, roadsHost = null, reliefHost = null, relief = null, labelHost = null, frame = null, settleTimer = null, hoverToken = 0;
    // Compare places (mapcompare.js), once the map is built.
    let cmp = null;

    // ---------- data ----------
    function valuesURL(level, metric) {
      const params = new URLSearchParams({level, family: metric.family, metric: metric.id});
      if (level === 'regional') params.set('scheme', s.scheme);
      // The UN has intermediate regions only in Africa and the Americas:
      // elsewhere countries take their subregion, so each is drawn once.
      if (level === 'regional' && s.scheme === C.INTERMEDIATE) params.set('fill', 'subregion');
      return '/api/values?' + params;
    }
    function load(level, metric) {
      const url = valuesURL(level, metric);
      if (!cache.has(url)) cache.set(url, json(url).catch(error => { cache.delete(url); throw error; }));
      return cache.get(url);
    }
    async function municipalValues(country, metric) {
      const key = country + '|' + metric;
      if (!municipalCache.has(key)) {
        // Pies read up to nine outputs per country (where MSW goes), for the
        // chosen country and up to NEAR_MAX neighbours.
        if (municipalCache.size > 119) municipalCache.delete(municipalCache.keys().next().value);
        municipalCache.set(key, json('/api/municipal/values?' + new URLSearchParams({country, metric, statistic: 'Mean'})).catch(error => { municipalCache.delete(key); throw error; }));
      }
      return municipalCache.get(key);
    }
    async function tilesetFor(country) {
      if (!tilesets.has(country)) tilesets.set(country, json('/api/municipal/tileset?' + new URLSearchParams({country})).catch(() => ({available: false})));
      return tilesets.get(country);
    }

    // ---------- the whole world at Municipalities ----------
    // Every country's municipalities in one set of squares (tileset WLD), coloured
    // from one file of means for the world, so municipalities show everywhere
    // with no country chosen (Ed, 6 Dec 2026). Closer in, each country's own
    // squares take over (the neighbours, below). s.world: {key, tileset, rows
    // (id -> {id, population, stats: {mean}, extra}), list (rows in tile order), range}.
    function worldFile(path) {
      if (!worldCache.has(path)) {
        if (worldCache.size > 11) worldCache.delete(worldCache.keys().next().value);
        worldCache.set(path, json(path).catch(error => { worldCache.delete(path); throw error; }));
      }
      return worldCache.get(path);
    }
    const worldValues = metric => worldFile('/api/municipal/world/values?' + new URLSearchParams({metric}));
    async function loadWorld(spec) {
      let tileset = await tilesetFor('WLD');
      if (!tileset?.available) return null;
      const extraSpec = s.style === 'bivariate' ? pairSpec(s.pairX, C, s.level) : null;
      // Circles and pies leave the areas quiet, so only two measures need a second file.
      const metrics = [C.source(spec).id, ...(s.style === 'bivariate' ? styleExtraMetrics(s, C) : [])];
      const people = spec.calculated || extraSpec?.calculated;
      const [values, population] = await Promise.all([Promise.all(metrics.map(worldValues)), people ? worldFile('/api/municipal/world/population') : null]);
      // A deploy changed the squares' order: start again with the new tile set.
      if (values.some(v => v.token !== tileset.token) || (population && population.token !== tileset.token)) {
        tilesets.delete('WLD'); worldCache.clear();
        return null;
      }
      const means = new Map(metrics.slice(1).map((metric, k) => [metric, new Map(tileset.ids.map((id, i) => [id, values[k + 1].mean[i]]))]));
      const list = tileset.ids.map((id, i) => {
        const pop = population ? population.population[i] : null;
        const row = {id, population: pop, light: true, stats: {mean: C.statistics({mean: values[0].mean[i]}, spec, pop).mean}};
        row.extra = styleExtra(s, C, row, means);
        return row;
      });
      // Each unit's country, for None's colours.
      for (const [country, first, count] of tileset.countries || []) for (let i = first; i < first + count && i < list.length; i++) list[i].country = country;
      return {key: nearKey(), tileset, list, rows: new Map(list.map(r => [r.id, r])), range: values[0].world};
    }
    // The country a world square's unit is in (its tile set lists each country's first position).
    function worldCountry(unit) {
      const list = s.world?.tileset?.countries || [];
      let lo = 0, hi = list.length - 1;
      while (lo <= hi) { const mid = (lo + hi) >> 1, [id, first, count] = list[mid]; if (unit <= first) hi = mid - 1; else if (unit > first + count) lo = mid + 1; else return id; }
      return null;
    }
    // The country's own rows (names, every statistic) for a world unit's popup or card.
    async function countryRows(country) {
      if (country === s.country && s.municipalRows) return s.municipalRows;
      const n = s.near.get(country);
      if (n?.rows && n.key === nearKey()) return n.rows;
      const spec = s.spec, metric = C.source(spec), payload = await municipalValues(country, metric.id);
      return new Map(payload.rows.map(row => [row.id, {...row, stats: C.statistics(C.municipalStats(row.values[metric.id]), spec, row.population)}]));
    }
    const worldDrawn = () => s.level === 'municipal' && Boolean(s.world) && s.world.key === nearKey();
    function anchorsFor(country) {
      if (!anchorSets.has(country)) {
        if (anchorSets.size > 11) anchorSets.delete(anchorSets.keys().next().value);
        anchorSets.set(country, json('/api/municipal/anchors?' + new URLSearchParams({country})).catch(() => { anchorSets.delete(country); return {available: false}; }));
      }
      return anchorSets.get(country);
    }
    // What a municipal map style needs beyond its main values, as the
    // national map's loadExtras: each pie's parts or the Across measure
    // (metric -> Map(unit -> mean)), and one label point per unit for
    // circles and pies.
    async function municipalExtras(country) {
      const means = Promise.all(styleExtraMetrics(s, C).map(async metric => [metric,
        new Map(((await municipalValues(country, metric))?.rows || []).map(r => [r.id, r.values?.[metric]?.mean]))]));
      const [list, anchors] = await Promise.all([means, symbolStyle() ? anchorsFor(country) : null]);
      return {means: new Map(list), anchors};
    }
    function attachExtras(rows, extras) { for (const row of rows) row.extra = styleExtra(s, C, row, extras.means); }
    function applyMunicipalExtras(rows, extras) {
      attachExtras(rows, extras);
      s.extra = styleBounds(s, rows);
      s.marks = symbolStyle() && extras.anchors?.available ? municipalMarks(rows, extras.anchors.anchors, s.municipal?.bounds || s.tileset?.bounds) : [];
      for (const m of s.marks) m.country = s.country;
      s.marksMax = Math.max(0, ...s.marks.map(m => m.value).filter(finite));
    }

    // ---------- neighbouring countries at Municipalities ----------
    // The countries around the chosen one show their municipalities too, on
    // the chosen country's scale, so a colour means the same value across the
    // map (Ed, 5 Dec 2026). The nearest NEAR_MAX countries with land in view
    // load once the view settles; only the chosen country marks the map busy.
    // s.near: country -> {key, tileset, rows, marks}; an entry whose key is not
    // the current output, unit and style is waiting to be reloaded and is not drawn.
    // With no country chosen, the countries in view load their own squares
    // once the map is zoomed in to the world squares' last level (NEAR_ZOOM),
    // where those start to stretch; circles and pies need each country's
    // points, so they load from a continent's view (NEAR_ZOOM_MARKS).
    const NEAR_MAX = 8, NEAR_ZOOM = 6, NEAR_ZOOM_MARKS = 4, noMunicipal = new Set();
    let landBoxesById = new Map(), nearTimer = null, nearRun = 0;
    const nearKey = () => styleKey(s);
    const nearShown = id => s.level === 'municipal' && id !== s.country && s.near.get(id)?.key === nearKey();
    const viewZoom = () => base && width ? window.SPOTMunicipalTiles?.tileZoom(camera().scale, window.devicePixelRatio || 1, 20) ?? 0 : 0;
    const nearWanted = () => Boolean(s.country) || viewZoom() >= (symbolStyle() ? NEAR_ZOOM_MARKS : NEAR_ZOOM);
    const nearList = () => [...s.near].filter(([id]) => nearShown(id));
    function scheduleNear(delay = 250) { clearTimeout(nearTimer); nearTimer = setTimeout(syncNear, delay); }
    function clearNear() { clearTimeout(nearTimer); nearRun++; s.near.clear(); s.nearCount = 0; tiles?.setNeighbours([]); }
    async function loadNear(id, spec) {
      const tileset = await tilesetFor(id);
      if (!tileset?.available || tileset.country !== id) { noMunicipal.add(id); return null; }
      const metric = C.source(spec), [payload, extras] = await Promise.all([municipalValues(id, metric.id), municipalExtras(id)]);
      const rows = payload.rows.map(row => ({...row, stats: C.statistics(C.municipalStats(row.values[metric.id]), spec, row.population)}));
      attachExtras(rows, extras);
      const marks = symbolStyle() && extras.anchors?.available ? municipalMarks(rows, extras.anchors.anchors, tileset.bounds) : [];
      for (const m of marks) m.country = id;
      return {tileset, rows: new Map(rows.map(r => [r.id, r])), marks};
    }
    async function syncNear() {
      const run = ++nearRun, key = nearKey(), spec = s.spec;
      const on = s.level === 'municipal' && nearWanted() && Boolean(spec) && !s.loading && Boolean(tiles) && C.outputAvailable(styleOutput(s), 'municipal');
      const want = on ? countriesInView(landBoxesById, camera(), width, height).filter(id => id !== s.country && entities.has(id) && !noMunicipal.has(id)).slice(0, NEAR_MAX) : [];
      let gone = 0;
      for (const id of [...s.near.keys()]) if (!want.includes(id)) { s.near.delete(id); gone++; }
      // Redrawn only when a country left: the world's colours are 50,000 units.
      if (gone) showNear();
      // Two at a time, nearest first: the server reads one country at a time.
      const queue = want.filter(id => s.near.get(id)?.key !== key);
      const worker = async () => {
        while (queue.length) {
          const id = queue.shift();
          const loaded = await loadNear(id, spec).catch(() => null);
          if (run !== nearRun) return;
          if (loaded) { s.near.set(id, {key, ...loaded}); showNear(); }
        }
      };
      await Promise.all([worker(), worker()]);
    }
    // Hand the shown neighbours to the tile layer and redraw what depends on them.
    // One waiting to be reloaded keeps its loaded squares but is not drawn.
    function nearLayers() {
      tiles?.setNeighbours([...s.near].filter(([id]) => id !== s.country).map(([id, n]) => ({key: id, tileset: n.tileset})));
      s.nearCount = nearList().length;
    }
    function showNear() { nearLayers(); paintTiles(); paint(); drawMunicipalSymbols(); legend(); }
    // Hand the world's squares to the tile layer (or take them away).
    function showWorld(world) {
      s.world = world || null;
      tiles?.setWorld(s.world?.tileset || null);
      if (!s.world) tiles?.setWorldPalette(null);
    }
    const symbolStyle = () => symbolDrawn(s);
    const specNow = () => styleSpec(s, C);
    function statsOf(row) { return row ? row.stats : null; }

    // ---------- camera ----------
    // At the world and country levels the frame takes the world view's shape,
    // so no empty ocean is left under South America; any spare height goes
    // below the key. At the municipal level it fills the space, as a country
    // can be tall. Full screen fills the screen at every level. Returns whether
    // the frame changed.
    const fullBox = stage?.closest('.map-main'), isFull = () => !!fullBox?.classList.contains('is-full');
    function shape() {
      if (!stage) return false;
      const fit = !isFull() && (s.level !== 'municipal' || !s.country), was = stage.classList.contains('is-world-shaped'), last = stage.style.getPropertyValue('--world-height');
      stage.classList.toggle('is-world-shaped', fit);
      const h = fit && chart.clientWidth ? worldHeight(chart.clientWidth, overlays(false)) : null;
      if (h) stage.style.setProperty('--world-height', h + 'px');
      return was !== fit || (h ? h + 'px' : last) !== last;
    }
    function measure() {
      shape();
      const w = Math.max(1, chart.clientWidth), h = Math.max(1, chart.clientHeight), changed = w !== width || h !== height;
      width = w; height = h; base = fitBounds(WORLD, width, height, 8) || {scale: width / TAU, tx: width / 2, ty: height / 2};
      return changed;
    }
    const camera = () => cameraOf(base, transform);
    // What floats over the map, in map pixels. The legend is in the page flow
    // under the map on phones, so it only counts while it is absolute.
    function overlays(withCard = true) {
      const area = chart.getBoundingClientRect(), boxes = [];
      for (const el of [$('map-legend'), $('map-attribution-line'), stage?.querySelector('.map-tools')]) {
        if (!el || el.hidden || !el.offsetParent || getComputedStyle(el).position !== 'absolute') continue;
        const r = el.getBoundingClientRect();
        if (r.width && r.height) boxes.push({x0: r.left - area.left, x1: r.right - area.left, y0: r.top - area.top, y1: r.bottom - area.top});
      }
      // A place's card counts too, as a strip down the left side.
      const card = withCard && cardStrip();
      if (card) boxes.push(card);
      return boxes;
    }
    function viewFor(bounds, padding = 36, align = 'middle') {
      const target = fitClear(bounds, width, height, padding, overlays(), 8, align);
      if (!target) return d3.zoomIdentity;
      let t = transformFor(base, target);
      // The world view sets how far out anyone can zoom.
      if (bounds === WORLD) { minK = Math.min(.8, t.k); zoom?.scaleExtent([minK, maxZoom()]); }
      const k = Math.max(minK, Math.min(t.k, maxZoom()));
      if (k !== t.k) {
        // Keep the place centred in its clear area when the zoom is capped.
        const scale = base.scale * k, r = scale / target.scale;
        t = transformFor(base, {scale, tx: target.cx - (target.cx - target.tx) * r, ty: target.cy - (target.cy - target.ty) * r});
      }
      const view = d3.zoomIdentity.translate(t.x, t.y).scale(t.k);
      view.fit = {bounds, padding, align};
      return view;
    }
    // The world sits at the top of the frame, so any spare height goes to the
    // empty ocean in the south (where the legend is), not back to the Arctic.
    // Full screen has room all round, so there the equator goes to the middle
    // as far as the world view allows (fitBounds 'equator').
    const worldView = () => viewFor(WORLD, 8, isFull() ? 'equator' : 'top');
    function maxZoom() { return Math.max(1, 6e7 / base.scale); }
    function flyTo(t, instant) {
      if (!svg) return;
      fitted = t.fit ? {...t.fit, view: t} : null;
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      (instant || reduced ? svg : svg.transition().duration(650)).call(zoom.transform, t);
    }
    // Fit the last fitted place again, for a new map size or legend size.
    function refit(instant) {
      if (!fitted || !svg || !chart.clientWidth || !chart.clientHeight) return;
      const view = viewFor(fitted.bounds, fitted.padding, fitted.align), last = fitted.view || transform;
      if (Math.abs(view.k - last.k) < 1e-3 * last.k && Math.hypot(view.x - last.x, view.y - last.y) < 1) return;
      flyTo(view, instant || firstFit);
      firstFit = false;
    }
    function featuresFor(ids) { return ids.flatMap(id => featuresById.get(id) || []); }
    function boundsForIds(ids) { const f = featuresFor(ids); return f.length ? boundsOf(f, d3) : null; }

    // ---------- drawing ----------
    const mercatorFor = cam => viewMercator(d3, cam, width);
    function projection(cam) {
      const p = mercatorFor(cam);
      // Clip far-off shapes when zoomed in, so paths stay small and precise.
      if (cam.scale > base.scale * 4) p.clipExtent([[-width, -height], [2 * width, 2 * height]]);
      return p;
    }
    function build() {
      chart.replaceChildren();
      basemapHost = document.createElement('div'); basemapHost.className = 'map-basemap'; basemapHost.setAttribute('aria-hidden', 'true');
      tileHost = document.createElement('div'); tileHost.className = 'map-tiles-host';
      labelHost = document.createElement('div'); labelHost.className = 'map-basemap map-labels'; labelHost.setAttribute('aria-hidden', 'true');
      chart.append(basemapHost);
      svg = d3.select(chart).append('svg').attr('class', 'world-map-svg').attr('role', 'application').attr('tabindex', 0)
        .attr('aria-label', 'Map. Drag to pan, use the mouse wheel or the plus and minus buttons to zoom, click a place to zoom to it. Use Search to find a place by name.');
      // Municipal tiles sit above the coarse Natural Earth countries, so those
      // outlines never cross the detailed coastline. Pointer events still reach
      // the SVG underneath (the tile layer ignores them).
      chart.append(tileHost, labelHost);
      const defs = svg.append('defs'), pattern = defs.append('pattern').attr('id', 'map-missing').attr('width', 6).attr('height', 6).attr('patternUnits', 'userSpaceOnUse');
      pattern.append('rect').attr('width', 6).attr('height', 6).attr('fill', '#eceeea');
      pattern.append('path').attr('d', 'M-1,1l2,-2M0,6l6,-6M5,7l2,-2').attr('stroke', '#c2c7c0').attr('stroke-width', .8);
      root = svg.append('g').attr('class', 'map-root');
      countryLayer = root.append('g').attr('class', 'map-countries');
      // A second drawing over the municipal squares, in the same coordinates
      // as the countries (its group moves with theirs). Pointer events pass
      // through to the countries underneath.
      overlay = d3.create('svg').attr('class', 'map-overlay-svg').attr('aria-hidden', 'true');
      tileHost.after(overlay.node());
      overlayRoot = overlay.append('g').attr('class', 'map-root');
      waterLayer = overlayRoot.append('g').attr('class', 'map-water');
      borderLayer = overlayRoot.append('g').attr('class', 'map-borders');
      outlineLayer = overlayRoot.append('g').attr('class', 'map-outlines');
      symbolLayer = overlayRoot.append('g').attr('class', 'map-symbols');
      // Relief lies over the colours and the sea, under lakes, rivers and outlines.
      reliefHost = document.createElement('div'); reliefHost.className = 'map-relief'; reliefHost.setAttribute('aria-hidden', 'true');
      overlay.node().before(reliefHost);
      // Street's roads: above the colours, lakes and outlines, under circles, pies and place names.
      roadsHost = document.createElement('div'); roadsHost.className = 'map-basemap map-roads'; roadsHost.setAttribute('aria-hidden', 'true');
      overlay.node().after(roadsHost);
      relief = window.SPOTRelief?.create({container: reliefHost, view: () => base && width ? {camera: camera(), width, height} : null}) || null;
      // Municipal circles and pies: a canvas above the tiles and the country
      // layer, below place names. Pointer events pass through to the SVG.
      symbolHost = document.createElement('div'); symbolHost.className = 'map-symbols-host'; symbolHost.setAttribute('aria-hidden', 'true');
      symbolCanvas = document.createElement('canvas'); symbolHost.append(symbolCanvas); labelHost.before(symbolHost);
      zoom = d3.zoom().scaleExtent([minK, maxZoom()]).clickDistance(4)
        .filter(event => !event.button && (event.type === 'wheel' || !event.ctrlKey))
        .wheelDelta(event => -event.deltaY * (event.deltaMode === 1 ? .05 : event.deltaMode ? 1 : .002) * 1.6)
        .on('zoom', event => { transform = event.transform; if (event.sourceEvent) fitted = null; schedule(); clearTimeout(settleTimer); settleTimer = setTimeout(settle, 140); if (!s.pinned) hidePopup(); })
        .on('end', () => { clearTimeout(settleTimer); settleTimer = setTimeout(settle, 60); });
      svg.call(zoom).on('dblclick.zoom', null);
      svg.on('pointermove', hover).on('pointerleave', () => { if (!s.pinned) hidePopup(); setHover(null); });
      svg.on('click', click);
      svg.on('keydown', event => {
        if (event.target !== svg.node()) return;
        const keys = {'+': () => zoomBy(1.6), '=': () => zoomBy(1.6), '-': () => zoomBy(1 / 1.6), Home: goWorld, Escape: () => { unpin(); }, ArrowLeft: () => panBy(60, 0), ArrowRight: () => panBy(-60, 0), ArrowUp: () => panBy(0, 60), ArrowDown: () => panBy(0, -60)};
        if (keys[event.key]) { event.preventDefault(); keys[event.key](); }
      });
      if (window.SPOTMunicipalTiles) tiles = window.SPOTMunicipalTiles.create({container: tileHost, view: tileView,
        onIdle() { if (s.level === 'municipal') status(''); chart.setAttribute('aria-busy', 'false'); if (s.labels) { tones.clear(); schedule(); } },
        onError() { status('Some municipal map squares could not be loaded. They will retry.', true); chart.setAttribute('aria-busy', 'false'); },
        onStale(key) { if (key) { tilesets.delete(key); s.near.delete(key); scheduleNear(); } else { tilesets.delete(s.country); refresh(); } }});
    }
    function drawCountries() {
      if (!geometry || !svg) return;
      rendered = camera();
      const path = d3.geoPath(projection(rendered));
      paths = countryLayer.selectAll('path').data(geometry.features).join('path').attr('class', 'map-country').attr('d', path)
        .attr('data-spot-id', f => f.properties?.spot_id || '');
      applyRelative();
      paint();
      drawWater();
      drawSymbols();
      cmp?.draw();
    }
    function applyRelative() {
      if (!rendered || !root) return;
      const cam = camera(), k = cam.scale / rendered.scale, move = `translate(${cam.tx - rendered.tx * k},${cam.ty - rendered.ty * k}) scale(${k})`;
      root.attr('transform', move); overlayRoot?.attr('transform', move);
      symbolLayer.selectAll('g.map-symbol').attr('transform', d => `translate(${d.point[0]},${d.point[1]}) scale(${1 / k})`);
      cmp?.relative();
    }
    function settle() {
      if (!rendered || !geometry) return;
      const cam = camera(), k = cam.scale / rendered.scale, shift = Math.hypot(cam.tx - rendered.tx * k, cam.ty - rendered.ty * k);
      if (k > 1.8 || k < .55 || (cam.scale > base.scale * 4 && shift > width * .6)) drawCountries();
      else if (waterStale()) drawWater();
      if (s.level === 'municipal') scheduleNear();
      updateButtons();
    }
    function schedule() {
      if (frame !== null) return;
      frame = requestAnimationFrame(() => { frame = null; applyRelative(); drawBasemap(); tiles?.update(); drawMunicipalSymbols(); });
    }
    function tileView() {
      if (s.level !== 'municipal' || !base || !width) return null;
      return {camera: camera(), width, height, bounds: s.municipal?.bounds || s.tileset?.bounds};
    }

    // Street and Satellite: Esri raster tiles under the map, and Street's roads
    // over it. Tiles of the last zoom stay under the new ones until those have
    // loaded, so zooming never flashes the sea through, and a zoom or a flight
    // asks for tiles only once it rests on a level, not at every level it passes
    // through.
    const basemapTiles = new Map(), roadTiles = new Map();
    let basemapFrame = null, basemapZoom = null, basemapSince = 0, basemapTimer = null;
    const redrawBasemap = () => { if (basemapFrame === null) basemapFrame = requestAnimationFrame(() => { basemapFrame = null; drawBasemap(); }); };
    const lookNow = () => LOOKS[s.look] || LOOKS.plain;
    const colourStrength = () => s.colour ?? lookNow().colour ?? 1;
    function drawBasemap() {
      const look = lookNow(), raster = !!look.url;
      if (basemapHost) {
        const cam = camera(), world = cam.scale * TAU, now = performance.now();
        const view = {world, left: cam.tx - Math.PI * cam.scale, top: cam.ty - Math.PI * cam.scale, zoom: Math.max(0, Math.round(Math.log2(world / 256))), now};
        const z = raster ? Math.min(Math.max(look.max, look.roadsMax || 0), view.zoom) : null;
        if (z !== basemapZoom) { basemapZoom = z; basemapSince = now; clearTimeout(basemapTimer); if (raster) basemapTimer = setTimeout(redrawBasemap, 170); }
        layTiles(basemapHost, basemapTiles, raster ? look.url : null, look.max, s.look + '/', view);
        if (roadsHost) layTiles(roadsHost, roadTiles, look.roads || null, look.roadsMax, 'roads/', view);
      }
      chart.classList.toggle('has-basemap', raster);
      chart.dataset.look = s.look; chart.dataset.labels = s.labels ? 'on' : 'off';
      chart.style.setProperty('--map-colour', String(colourStrength()));
      chart.style.setProperty('--map-relief', String(s.look === 'relief' ? colourStrength() : 1));
      relief?.show(s.look === 'relief');
      relief?.update();
      drawLabels();
    }
    // One layer of Web Mercator tiles (url + z/y/x) as images in host, cached in
    // store under keys that start with prefix; url null empties it.
    function layTiles(host, store, url, max, prefix, v) {
      host.hidden = !url;
      const place = t => { const size = v.world / 2 ** t.z; t.img.style.cssText = `left:${v.left + t.x * size}px;top:${v.top + t.y * size}px;width:${size + .5}px;height:${size + .5}px`; };
      const settled = v.now - basemapSince > 150 || ![...store.keys()].some(key => key.startsWith(prefix)), wanted = new Set();
      if (url && settled) {
        const z = Math.min(max, v.zoom), n = 2 ** z, size = v.world / n;
        const x0 = Math.floor((0 - v.left) / size), x1 = Math.floor((width - v.left) / size), y0 = Math.max(0, Math.floor((0 - v.top) / size)), y1 = Math.min(n - 1, Math.floor((height - v.top) / size));
        for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
          const wx = ((x % n) + n) % n, key = prefix + z + '/' + x + '/' + y;
          wanted.add(key);
          let tile = store.get(key);
          if (!tile) {
            // read back by the morph into the globe on the Map + globe trial page (mapglobe.js), as the globe's own Esri
            // tiles are (globe-explore.js); the Maps tab's own tiles stay as they were
            const img = document.createElement('img'); img.alt = ''; if (window.SPOTMapGlobe) img.crossOrigin = 'anonymous'; img.decoding = 'async'; img.draggable = false;
            tile = {img, z, x, y, done: false};
            img.onload = img.onerror = () => { tile.done = true; redrawBasemap(); };
            img.src = url + z + '/' + y + '/' + wx;
            store.set(key, tile); host.append(img);
          }
          place(tile);
        }
      }
      const waiting = !settled || [...wanted].some(key => !store.get(key).done);
      for (const [key, tile] of store) {
        if (wanted.has(key)) continue;
        const sameLook = key.startsWith(prefix), size = v.world / 2 ** tile.z, x = v.left + tile.x * size, y = v.top + tile.y * size;
        if (url && waiting && sameLook && tile.done && x < width && y < height && x + size > 0 && y + size > 0) place(tile);
        else { tile.img.remove(); store.delete(key); }
      }
    }

    // Optional place names, drawn here rather than taken from map tiles: the
    // points go through the map's own projection, so names sit on their places
    // and line up with the shapes, and text is drawn at the screen's resolution
    // at every zoom. Natural Earth (public domain) gives the country label points
    // and populated places with a suggested zoom; municipal maps also name their
    // own units at the label points used for circles. Labels are placed in
    // priority order, skipping any that would overlap one already drawn.
    const LABEL_INK = '#16273a', LABEL_HALO = 'rgba(255,255,255,.88)';
    const LABEL_FONTS = {country: '600 11px Poppins, system-ui, sans-serif', capital: '600 13px Poppins, system-ui, sans-serif', city: '400 12px Poppins, system-ui, sans-serif', unit: '400 11px Poppins, system-ui, sans-serif'};
    let places = null, placesLoading = null, unitLabels = null, labelCanvas = null, labelsShown = false;
    // a saved picture draws the names sharper: pixels a page pixel (view.labels, save.js), else the screen's own
    let labelRatio = null;
    const labelWidths = new Map();
    function loadPlaces() {
      if (placesLoading) return;
      placesLoading = json('/static/assets/map_places.json').then(data => {
        const prepare = list => list.map(([name, lon, lat, low, extra]) => ({name, X: lon * RAD, Y: mercatorY(lat), low, extra}));
        places = {countries: prepare(data.countries.filter(([name]) => name !== NOT_DRAWN.name)), places: prepare(data.places)};
        document.fonts?.ready.then(() => { labelWidths.clear(); schedule(); });
        schedule();
      }).catch(() => { placesLoading = null; });
    }
    function loadUnitLabels() {
      const country = s.country, rows = s.municipalRows;
      if (!country || !rows || unitLabels?.country === country && unitLabels.rows === rows) return;
      unitLabels = {country, rows, items: []};
      anchorsFor(country).then(payload => {
        if (unitLabels?.country !== country || !payload?.available) return;
        const items = [];
        for (const row of rows.values()) {
          const point = payload.anchors?.[row.id];
          if (row.name && !/^n\.a\./i.test(row.name) && Array.isArray(point) && point.every(finite)) items.push({name: row.name, X: point[0] * RAD, Y: mercatorY(point[1]), population: finite(row.population) ? row.population : 0});
        }
        unitLabels.items = items.sort((a, b) => b.population - a.population);
        schedule();
      });
    }
    function textWidth(ctx, kind, text) {
      const key = kind + '|' + text;
      if (!labelWidths.has(key)) labelWidths.set(key, ctx.measureText(text).width);
      return labelWidths.get(key);
    }
    // A name over a dark fill is drawn white on a dark halo, otherwise dark on
    // a white halo. The fill under a place moves with it, so each sample is
    // kept until the colours change or more municipal squares finish loading.
    const tones = new Map();
    let tileColour = null;
    const luminance = (r, g, b) => [r, g, b].reduce((sum, v, i) => { v /= 255; return sum + [.2126, .7152, .0722][i] * (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); }, 0);
    function toneAt(key, x, y, area) {
      if (tones.has(key)) return tones.get(key);
      let rgb = null, known = true;
      const unit = municipalAt(x, y), look = lookNow(), o = look.url ? colourStrength() : 1, under = look.under ?? 214;
      if (unit && tileColour) { rgb = tileColour(unit.row, unit.country); if (rgb && o < 1) rgb = rgb.map(v => v * o + under * (1 - o)); }
      else {
        const el = document.elementFromPoint(area.left + x, area.top + y);
        if (!el || !chart.contains(el)) known = false;
        else if (el.classList?.contains('map-country')) {
          const style = getComputedStyle(el), c = d3.rgb(style.fill), fo = Number(style.fillOpacity);
          if (c && Number.isFinite(c.r) && fo > 0) rgb = [c.r, c.g, c.b].map(v => v * fo + under * (1 - fo));
        }
      }
      const tone = rgb && luminance(...rgb) < .225 ? 'dark' : 'light';
      if (known) tones.set(key, tone);
      return tone;
    }
    function drawLabels() {
      if (!labelHost) return;
      labelHost.hidden = !s.labels;
      if (!labelCanvas || labelCanvas.parentNode !== labelHost) { labelCanvas = document.createElement('canvas'); labelHost.replaceChildren(labelCanvas); }
      const ratio = labelRatio || window.devicePixelRatio || 1, W = Math.max(1, Math.round(width * ratio)), H = Math.max(1, Math.round(height * ratio));
      if (!s.labels) { if (labelsShown) { labelCanvas.getContext('2d').clearRect(0, 0, labelCanvas.width, labelCanvas.height); labelsShown = false; } return; }
      if (!places) { loadPlaces(); return; }
      if (s.level === 'municipal') loadUnitLabels();
      if (labelCanvas.width !== W || labelCanvas.height !== H) { labelCanvas.width = W; labelCanvas.height = H; }
      const ctx = labelCanvas.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H); ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.lineJoin = 'round'; ctx.textBaseline = 'middle'; labelsShown = true;
      const cam = camera(), z = Math.log2(cam.scale * TAU / 256), boxes = [], named = new Map(), pad = 2;
      const free = b => b.x0 >= 2 && b.y0 >= 2 && b.x1 <= width - 2 && b.y1 <= height - 2 && !boxes.some(o => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);
      // Each name in the world copy nearest the view, which matters across the date line.
      const mid = (width / 2 - cam.tx) / cam.scale, at = item => [cam.tx + cam.scale * (item.X + TAU * Math.round((mid - item.X) / TAU)), cam.ty + cam.scale * item.Y];
      // Keep names out from under the legend, the tools and the credit line.
      const area = chart.getBoundingClientRect();
      for (const el of [$('map-legend'), $('map-attribution-line'), stage?.querySelector('.map-tools')]) {
        const r = el && !el.hidden && el.offsetParent ? el.getBoundingClientRect() : null;
        if (r && r.width) boxes.push({x0: r.left - area.left - 2, x1: r.right - area.left + 2, y0: r.top - area.top - 2, y1: r.bottom - area.top + 2});
      }
      const write = (text, x, y, align, fill, tone) => {
        const dark = tone === 'dark';
        ctx.textAlign = align; ctx.strokeStyle = dark ? 'rgba(22,39,58,.72)' : LABEL_HALO; ctx.lineWidth = 2.6; ctx.strokeText(text, x, y);
        ctx.fillStyle = dark ? '#fff' : fill; ctx.fillText(text, x, y);
      };
      // Towns and cities, with a dot on the place and the name beside it.
      const placeLabel = item => {
        const [x, y] = at(item);
        if (x < -40 || y < -20 || x > width + 40 || y > height + 20) return;
        const capital = item.extra === 1, kind = capital ? 'capital' : 'city', r = capital ? 3.2 : 2.4;
        ctx.font = LABEL_FONTS[kind];
        const w = textWidth(ctx, kind, item.name), h = capital ? 17 : 15, dot = {x0: x - r - 1, x1: x + r + 1, y0: y - r - 1, y1: y + r + 1};
        if (!free(dot)) return;
        const spots = [[x + r + 4, y, 'left', x + r + 2, x + r + 6 + w], [x - r - 4, y, 'right', x - r - 6 - w, x - r - 2],
          [x, y - r - h / 2 - 1, 'center', x - w / 2 - pad, x + w / 2 + pad], [x, y + r + h / 2 + 1, 'center', x - w / 2 - pad, x + w / 2 + pad]];
        for (const [tx, ty, align, x0, x1] of spots) {
          const box = {x0, x1, y0: ty - h / 2, y1: ty + h / 2};
          if (!free(box)) continue;
          boxes.push(box, dot); named.set(item.name.toLowerCase(), [x, y]);
          ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
          ctx.fillStyle = capital ? '#fff' : LABEL_INK; ctx.fill(); ctx.lineWidth = capital ? 1.6 : 1.2; ctx.strokeStyle = capital ? LABEL_INK : '#fff'; ctx.stroke();
          if (capital) { ctx.beginPath(); ctx.arc(x, y, 1.2, 0, TAU); ctx.fillStyle = LABEL_INK; ctx.fill(); }
          // Judge the ground under the middle of the name, which may be sea beside a coastal town.
          write(item.name, tx, ty, align, LABEL_INK, toneAt(`${item.X},${item.Y},${align},${ty > y ? 1 : ty < y ? -1 : 0}`, (x0 + x1) / 2, ty, area));
          return;
        }
      };
      const shown = item => item.low <= z + 1;
      // National capitals first, then country names (spaced capitals, between
      // their suggested zooms), then other towns and cities.
      for (const item of places.places) { if (!shown(item)) break; if (item.extra === 1) placeLabel(item); }
      ctx.font = LABEL_FONTS.country; if ('letterSpacing' in ctx) ctx.letterSpacing = '1.2px';
      for (const item of places.countries) {
        if (z < item.low - .5 || z > item.extra + .5) continue;
        const [x, y] = at(item), text = item.name.toUpperCase(), w = textWidth(ctx, 'country', text);
        const box = {x0: x - w / 2 - pad, x1: x + w / 2 + pad, y0: y - 8, y1: y + 8};
        if (!free(box)) continue;
        boxes.push(box); write(text, x, y, 'center', '#3b4b5c', toneAt(item, x, y, area));
      }
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
      for (const item of places.places) { if (!shown(item)) break; if (item.extra !== 1) placeLabel(item); }
      // Municipal unit names, largest population first, centred on the unit,
      // skipping a unit named like a town just labelled beside it.
      if (s.level === 'municipal' && unitLabels?.country === s.country) {
        ctx.font = LABEL_FONTS.unit;
        for (const item of unitLabels.items) {
          const [x, y] = at(item);
          if (x < 0 || y < 0 || x > width || y > height) continue;
          const twin = named.get(item.name.toLowerCase());
          if (twin && Math.hypot(twin[0] - x, twin[1] - y) < 160) continue;
          // A wider margin than towns get keeps the area names sparse over the colours.
          const w = textWidth(ctx, 'unit', item.name), box = {x0: x - w / 2 - 30, x1: x + w / 2 + 30, y0: y - 22, y1: y + 22};
          if (!free(box)) continue;
          boxes.push({x0: box.x0 + 28, x1: box.x1 - 28, y0: box.y0 + 14, y1: box.y1 - 14}); write(item.name, x, y, 'center', '#46556a', toneAt(item, x, y, area));
        }
      }
    }

    // ---------- lakes and rivers ----------
    // Natural Earth lakes and rivers (water.js), drawn over the colours so
    // they show at every level: big ones on the world view, more as the map
    // zooms in, finer shapes once it is past WATER_DETAIL_Z. They are drawn in
    // the countries' coordinates, so they move with them while the map moves
    // and are drawn again when it settles. Rivers go under lakes, so a river's
    // end tucks under the shore.
    // Rivers are left off the world, region and big-country views (Ed, 5 Dec
    // 2026: they should only show close up). They fade in from zoom
    // RIVERS_FROM (about India filling the map, zoomed in once) to
    // RIVERS_FULL, joining a little after Natural Earth's suggested zoom
    // (RIVERS_EARLY); the largest (suggested zoom RIVERS_FLOOR) come first.
    const WATER_DETAIL_Z = 4.5, LAKES_EARLY = 1, RIVERS_EARLY = -.3, RIVERS_FLOOR = 2, RIVERS_FROM = 5.5, RIVERS_FULL = 6.8;
    const riverShow = z => { const u = Math.max(0, Math.min(1, (z - RIVERS_FROM) / (RIVERS_FULL - RIVERS_FROM))); return u * u * (3 - 2 * u); };
    // River width on screen, by Natural Earth's size rank (the largest first).
    // riverScale keeps them hairlines as they fade in and thickens them a
    // little only when zoomed right in.
    const RIVER_CLASSES = [{rank: 2, width: 1.1}, {rank: 4, width: .9}, {rank: 6, width: .75}, {rank: Infinity, width: .65}];
    const riverScale = z => Math.max(.5, Math.min(1.2, .5 + (z - 6) * .2));
    let water = null, waterLoading = false, waterDrawn = null, drawnLakes = [];
    const zoomOf = cam => Math.log2(cam.scale * TAU / 256);
    function loadWater() {
      if (water || waterLoading || !window.SPOTWater) return;
      waterLoading = true;
      window.SPOTWater.load().then(data => { water = data; drawWater(); }).catch(() => {}).finally(() => { waterLoading = false; });
    }
    // The part of the world between screen points (x0, y0) and (x1, y1) under
    // a camera, as one or two [west, south, east, north] boxes within ±180°.
    function boxBetween(cam, x0, y0, x1, y1) {
      const [w, s0] = invert(cam, x0, y1), [e, n] = invert(cam, x1, y0);
      return worldBoxes([w, Math.max(-85, s0), e, Math.min(85, n)]);
    }
    // The lakes or rivers to draw in any of the boxes (all of them with none), in their order.
    function pickIn(list, z, boxes, extra) {
      if (!boxes) return window.SPOTWater.pick(list, z, null, extra);
      const keep = new Set(boxes.flatMap(box => window.SPOTWater.pick(list, z, box, extra)));
      return list.filter(item => keep.has(item));
    }
    // Whether a municipal mark's point is in a drawn lake (a lake unit's own
    // point is), worked out once for each set of marks and lakes.
    let lakeMarks = null;
    function onLake(m) {
      if (!s.water || !drawnLakes.length) return false;
      if (!lakeMarks || lakeMarks.marks !== s.marks || lakeMarks.lakes !== drawnLakes) {
        const ids = new Set();
        for (const mark of s.marks) {
          const lon = ((mark.X / RAD + 180) % 360 + 360) % 360 - 180, lat = (2 * Math.atan(Math.exp(-mark.Y)) - Math.PI / 2) / RAD;
          if (drawnLakes.some(lake => inPolygon(lake, lon, lat))) ids.add(mark.id);
        }
        lakeMarks = {marks: s.marks, lakes: drawnLakes, ids};
      }
      return lakeMarks.ids.has(m.id);
    }
    // The lake under a screen point, if any lake is drawn there.
    function lakeAt(x, y) {
      if (!s.water || !drawnLakes.length) return null;
      const [lon, lat] = invert(camera(), x, y), wrapped = ((lon + 180) % 360 + 360) % 360 - 180;
      return drawnLakes.find(lake => inPolygon(lake, wrapped, lat)) || null;
    }
    function waterStale() {
      if (!s.water || !waterDrawn) return Boolean(s.water && water);
      return waterDrawn.rendered !== rendered || Math.abs(zoomOf(camera()) - waterDrawn.z) >= .25;
    }
    function drawWater() {
      if (!waterLayer) return;
      waterLayer.attr('display', s.water ? null : 'none');
      if (!s.water || !rendered || !base) return;
      if (!water) { loadWater(); return; }
      const SW = window.SPOTWater, cam = camera(), z = zoomOf(cam);
      // Zoomed in, the countries are clipped to three screens round the view
      // (projection()); the water keeps to the same area.
      const clipped = rendered.scale > base.scale * 4, reach = clipped ? boxBetween(rendered, -width, -height, 2 * width, 2 * height) : null;
      let lakes = water.lakes, rivers = water.rivers;
      if (z >= WATER_DETAIL_Z && water.detail) {
        const view = boxBetween(cam, -width * .25, -height * .25, width * 1.25, height * 1.25);
        if (view.every(box => SW.hasDetail(box, water.detail))) { const d = SW.detail(); lakes = [...d.lakes.values()]; rivers = [...d.rivers.values()]; }
        // Until the finer squares arrive, the world's lakes and rivers stand in.
        else Promise.all(view.map(box => SW.loadDetail(box, water.detail))).then(fresh => { if (fresh.some(Boolean) && s.water) drawWater(); });
      }
      lakes = drawnLakes = pickIn(lakes, z, reach, LAKES_EARLY);
      const show = riverShow(z);
      rivers = show > 0 ? pickIn(rivers, Math.max(RIVERS_FLOOR, z + RIVERS_EARLY), reach) : [];
      const path = d3.geoPath(projection(rendered)).digits(1), geometries = list => ({type: 'GeometryCollection', geometries: list.map(item => item.geometry)});
      const grow = riverScale(z);
      const parts = RIVER_CLASSES.map((c, i) => ({key: 'river-' + i, kind: 'river', width: c.width * grow, opacity: show,
        d: path(geometries(rivers.filter(r => r.rank <= c.rank && (i === 0 || r.rank > RIVER_CLASSES[i - 1].rank)))) || ''}));
      parts.push({key: 'lakes', kind: 'lakes', d: path(geometries(lakes)) || ''});
      waterLayer.selectAll('path').data(parts, p => p.key).join('path')
        .attr('class', p => p.kind === 'lakes' ? 'map-lakes' : 'map-river').attr('d', p => p.d)
        .attr('stroke-width', p => p.width ?? null).attr('opacity', p => p.kind === 'river' && p.opacity < 1 ? p.opacity.toFixed(2) : null);
      waterDrawn = {rendered, z};
    }
    // The hovered, chosen and active countries' outlines, drawn again over the
    // lakes and rivers so a lake never breaks an outline.
    const OUTLINES = ['active', 'hover', 'selected'];
    function drawOutlines() {
      if (!outlineLayer || !paths) return;
      drawBorders();
      const nodes = paths.nodes().filter(n => !n.classList.contains('map-country-tiled') && OUTLINES.some(c => n.classList.contains('map-country-' + c)));
      outlineLayer.selectAll('path').data(nodes).join('path').attr('d', n => n.getAttribute('d'))
        .attr('class', n => 'map-outline ' + OUTLINES.filter(c => n.classList.contains('map-country-' + c)).map(c => 'map-outline-' + c).join(' '));
    }

    // At Municipalities, the national borders of the countries whose
    // municipalities show, over the areas, so each country's edge is clear.
    // The municipal squares draw national borders too, on the units' own edges
    // (municipal_tiles.js nations); from LINES_DEEP in, where these outlines
    // drift off the areas (Ed, 7 Dec 2026), the borders the squares draw are
    // left out here: between two countries with their own squares, or two in
    // the world's squares while they show.
    const LINES_DEEP = 7;
    function drawBorders() {
      if (!borderLayer || !rendered) return;
      const own = [...(s.country && s.tileset?.available ? [s.country] : []), ...nearList().map(([id]) => id)];
      const shown = new Set(s.level !== 'municipal' ? [] : worldDrawn() ? s.world.tileset.countries.map(c => c[0]) : s.country ? own : []);
      if (shown.size && !borderLines && geometry) borderLines = landBorders(geometry.features);
      const deep = shown.size > 0 && viewZoom() >= LINES_DEEP, mine = new Set(deep ? own : []), world = deep && worldDrawn() ? shown : null;
      const drawnBySquares = ids => ids.every(id => mine.has(id)) || (world && ids.every(id => world.has(id)));
      const lines = shown.size && borderLines ? borderLines.filter(b => b.ids.some(id => shown.has(id)) && !drawnBySquares(b.ids)).map(b => b.line) : [];
      const drawn = [...shown].sort().join() + '|' + (deep ? [...mine].sort().join() + (world ? '+' : '') : '') + '|' + rendered.scale + '|' + rendered.tx + '|' + rendered.ty;
      if (drawn === bordersDrawn) return;
      bordersDrawn = drawn;
      borderLayer.selectAll('path').data(lines.length ? [lines] : []).join('path').attr('class', 'map-border-national')
        .attr('d', l => d3.geoPath(projection(rendered))({type: 'MultiLineString', coordinates: l}));
    }

    // ---------- colours ----------
    function colourOf(row) {
      if (!row) return null;
      // None: the place's group's colour, whatever the measure's value (the plain land where it has no group).
      if (noneDrawn(s)) return noneColour(s, C, entities, d3, {row, country: row.id}) || '#e6e8e4';
      if (s.style === 'bivariate' && s.level !== 'municipal') return bivariateColour(row, s.extra) || 'url(#map-missing)';
      if (s.style === 'symbols' || s.style === 'composition') return '#eef0ec';
      return valueColour(row.stats?.mean, s.scale, ramp) || 'url(#map-missing)';
    }
    function rowForFeature(feature) {
      const id = feature.properties?.spot_id;
      if (!id) return null;
      if (s.level === 'regional') return s.byId.get(s.memberOf?.get(id));
      if (s.level === 'national') return s.byId.get(id);
      return s.countryRows?.get(id) || null;
    }
    function paint() {
      tones.clear();
      if (!paths) return;
      const inFocus = id => !s.focus || s.focus.members.includes(id);
      // World with None colours nothing: the land is the map's own, plain grey under Relief, the base map itself under
      // Street and Satellite (styles.css .is-bare).
      const bare = noneWorld(s);
      chart.classList.toggle('is-bare', bare);
      paths.attr('fill', f => {
        const id = f.properties?.spot_id;
        if (!id || bare) return '#e6e8e4';
        if (s.level === 'municipal') return tiledHere(id) ? 'none' : id === s.country ? '#e2e5e0' : '#e6e8e4';
        if (s.level === 'national' && !inFocus(id)) return '#e6e8e4';
        return colourOf(rowForFeature(f)) || '#e6e8e4';
      }).classed('map-country-outside', f => s.level === 'national' && s.focus && !inFocus(f.properties?.spot_id))
        .classed('map-country-active', f => s.level === 'municipal' && Boolean(s.country) && f.properties?.spot_id === s.country)
        // The tiles draw this country's own coastline and borders; a second,
        // coarser outline would sit offset from them.
        .classed('map-country-tiled', f => s.level === 'municipal' && tiledHere(f.properties?.spot_id))
        .classed('map-country-selected', f => isSelected(f.properties?.spot_id));
      paths.filter(f => isSelected(f.properties?.spot_id)).raise();
      drawOutlines();
      cmp?.paint();
    }
    // Whether a country's municipalities are drawn by squares (its own, or the world's).
    function tiledHere(id) {
      if (!id || s.level !== 'municipal') return false;
      return (id === s.country && Boolean(s.tileset?.available)) || nearShown(id) || (worldDrawn() && worldHas(id));
    }
    function worldHas(id) {
      if (!s.world) return false;
      if (!s.world.has) s.world.has = new Set(s.world.tileset.countries.map(c => c[0]));
      return s.world.has.has(id);
    }
    function isSelected(id) {
      if (!id || !s.selected) return false;
      if (s.level === 'regional') return s.selected.kind === 'group' ? s.memberOf?.get(id) === s.selected.id : s.selected.kind === 'country' && s.selected.id === id;
      return s.level === 'national' && (s.selected.kind === 'country' ? s.selected.id : s.selected.kind === 'municipality' ? s.selected.country : null) === id;
    }
    // Redrawn every frame while panning or zooming: Brazil's 5,504 marks take
    // a few milliseconds on canvas, whereas as many SVG nodes would not keep up.
    function drawMunicipalSymbols() {
      // Neighbours' marks first, sized on the chosen country's scale; its own on top.
      const all = s.level === 'municipal' && symbolStyle() ? [...nearList().flatMap(([, n]) => n.marks), ...(s.marks || [])] : [];
      const wanted = all.length > 0 && Boolean(base);
      if (!symbolCanvas || (!wanted && !symbolsShown)) return;
      const ratio = window.devicePixelRatio || 1, W = Math.max(1, Math.round(width * ratio)), H = Math.max(1, Math.round(height * ratio));
      if (symbolCanvas.width !== W || symbolCanvas.height !== H) { symbolCanvas.width = W; symbolCanvas.height = H; }
      const ctx = symbolCanvas.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
      drawnMarks = []; symbolsShown = wanted;
      if (!wanted) return;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const cam = camera(), fit = s.country ? fitBounds(s.municipal?.bounds || s.tileset?.bounds, width, height, 36) : base;
      const grow = zoomGrowth(cam.scale, fit?.scale), pies = s.style === 'composition';
      const selectedId = s.selected?.kind === 'municipality' ? s.selected.id : null;
      let selected = null;
      if (pies && !missingFill) {
        const tile = document.createElement('canvas'), g = tile.getContext('2d'); tile.width = tile.height = 6;
        g.fillStyle = '#eceeea'; g.fillRect(0, 0, 6, 6); g.strokeStyle = '#c2c7c0'; g.lineWidth = .8;
        g.beginPath(); g.moveTo(-1, 1); g.lineTo(1, -1); g.moveTo(0, 6); g.lineTo(6, 0); g.moveTo(5, 7); g.lineTo(7, 5); g.stroke();
        missingFill = ctx.createPattern(tile, 'repeat');
      }
      const circleFill = d3.color(C.BRAND.magenta).copy({opacity: .62}).toString();
      ctx.lineJoin = 'round'; ctx.strokeStyle = '#fff';
      for (const m of all) {
        const r = symbolRadius(m.value, s.marksMax, s.size, width) * grow;
        if (!(r >= .4)) continue;
        const x = cam.tx + cam.scale * m.X, y = cam.ty + cam.scale * m.Y;
        if (x + r < 0 || y + r < 0 || x - r > width || y - r > height) continue;
        if (onLake(m)) continue;
        const mark = {x, y, r, row: m.row, country: m.country}; drawnMarks.push(mark);
        if (m.id === selectedId) selected = mark;
        if (pies) {
          if (m.wedges === undefined) m.wedges = rowWedges(m.row, s);
          drawPie(ctx, x, y, r, m.wedges, missingFill);
        } else { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = circleFill; ctx.fill(); }
        if (r >= 2) { ctx.lineWidth = r >= 4 ? 1 : .6; ctx.stroke(); }
      }
      if (selected) {
        ctx.beginPath(); ctx.arc(selected.x, selected.y, Math.max(selected.r, 3), 0, TAU);
        ctx.strokeStyle = getComputedStyle(chart).getPropertyValue('--ink').trim() || '#232a33'; ctx.lineWidth = 2.4; ctx.stroke();
      }
    }
    function drawSymbols() {
      drawMunicipalSymbols();
      if (!symbolLayer) return;
      symbolLayer.selectAll('*').remove();
      if (!rendered || s.level === 'municipal' || (s.style !== 'symbols' && s.style !== 'composition')) return;
      const p = projection(rendered), list = [];
      for (const anchor of anchors) {
        const id = s.level === 'regional' ? s.memberOf?.get(anchor.id) : anchor.id;
        const row = s.byId.get(id);
        if (!row || list.some(item => item.row === row)) continue;
        if (s.level === 'national' && s.focus && !s.focus.members.includes(id)) continue;
        const point = p(anchor.location); if (!point || !point.every(finite)) continue;
        list.push({id, row, point});
      }
      const max = Math.max(0, ...list.map(d => d.row.stats.mean).filter(finite)), k = camera().scale / rendered.scale;
      // The key's circle sizes follow the largest circle drawn.
      if (max !== s.symbolMax || width !== s.symbolWidth) { s.symbolMax = max; s.symbolWidth = width; legend(); }
      list.sort((a, b) => (b.row.stats.mean || 0) - (a.row.stats.mean || 0));
      const marks = symbolLayer.selectAll('g').data(list).join('g').attr('class', 'map-symbol').attr('transform', d => `translate(${d.point[0]},${d.point[1]}) scale(${1 / k})`);
      marks.each(function (d) {
        const mark = d3.select(this), r = symbolRadius(d.row.stats.mean, max, s.size, width);
        if (!finite(d.row.stats.mean)) { mark.append('path').attr('d', 'M-3,-3L3,3M-3,3L3,-3').attr('stroke', '#7d837b').attr('stroke-width', 1.5); return; }
        if (r <= 0) { mark.append('circle').attr('r', 2.5).attr('fill', 'white').attr('stroke', '#7d837b'); return; }
        if (s.style === 'composition') {
          const wedges = rowWedges(d.row, s);
          if (!wedges) { mark.append('circle').attr('r', r).attr('fill', 'url(#map-missing)'); return; }
          // Canvas angles from 12 o'clock are d3.arc's, less a quarter turn.
          const arc = d3.arc().innerRadius(0).outerRadius(r);
          mark.selectAll('path').data(wedges).join('path').attr('d', w => arc({startAngle: w.start + Math.PI / 2, endAngle: w.end + Math.PI / 2})).attr('fill', w => w.colour).attr('stroke', '#fff').attr('stroke-width', .5);
        } else mark.append('circle').attr('r', r).attr('fill', symbolColour(s, C, d.row)).attr('fill-opacity', .62);
        mark.append('circle').attr('class', 'map-symbol-outline').attr('r', r).attr('fill', 'none');
      });
      marks.classed('map-symbol-selected', d => s.selected && d.id === s.selected.id);
    }

    // ---------- legend ----------
    // A head (what is shown, with a button to fold the key away) and a body.
    function legendBox(box, title, sub, body) {
      const open = s.legendOpen !== false;
      box.classList.toggle('is-folded', !open);
      box.innerHTML = '<div class="legend-head"><strong class="legend-name">' + title + '</strong>' +
        '<button type="button" class="legend-toggle" aria-expanded="' + open + '" aria-controls="map-legend-body" aria-label="' + (open ? 'Hide' : 'Show') + ' the key" title="' + (open ? 'Hide' : 'Show') + ' the key">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button></div>' +
        '<div class="legend-body" id="map-legend-body"' + (open ? '' : ' hidden') + '>' + (sub ? '<p class="legend-sub">' + sub + '</p>' : '') + body + '</div>';
    }
    function legend() {
      const box = $('map-legend'); if (!box) return;
      const parts = legendParts(s, C, ramp, entities);
      if (!parts) { box.innerHTML = ''; return; }
      legendBox(box, parts.title, parts.sub, parts.body);
    }

    // ---------- popup ----------
    const popupCtx = () => ({s, C, cmp, entities, groupsById});
    function popupHTML(target, pinnedView) { return popupMarkup(target, pinnedView, popupCtx()); }
    function placePopup(x, y) {
      const w = popup.offsetWidth, h = popup.offsetHeight, sw = stage.clientWidth, sh = stage.clientHeight;
      popup.style.left = Math.max(8, Math.min(x + 16, sw - w - 8)) + 'px';
      popup.style.top = Math.max(8, Math.min(y + 14, sh - h - 8)) + 'px';
    }
    function showPopup(target, x, y) {
      if (!live()) return;
      popup.innerHTML = popupHTML(target, false); popup.hidden = false; popup.classList.remove('pinned'); placePopup(x, y);
    }
    function hidePopup() { if (!s.pinned && live()) popup.hidden = true; }
    // A clicked place's card docks in the map's top-left corner and the place
    // is framed, or moved, clear of it: a card beside the place covered it on
    // a laptop (Ed, 5 Dec 2026). On a phone the card sits under the map.
    function pin(target) {
      s.pinned = {...target, docked: true};
      if (!live()) return;
      popup.innerHTML = popupHTML(target, true); popup.hidden = false; popup.classList.add('pinned'); dockCard(); revealCard();
      popup.querySelector('.popup-close')?.addEventListener('click', unpin);
      popup.querySelector('.popup-profile')?.addEventListener('click', event => options.onProfile?.(event.currentTarget.dataset.profile));
      $('map-live').textContent = target.name + ': ' + (target.row ? popupWithUnit(target.stats?.mean, s.spec, C) : 'no released value') + ', ' + year + '.';
      const plastic = C.output(styleOutput(s)).plastic && target.row;
      if (plastic || hasFacts(target)) showDetails(target, plastic);
    }
    function unpin() { s.pinned = null; if (!live()) return; popup.hidden = true; popup.classList.remove('pinned'); popup.style.maxHeight = ''; }
    const cardFloats = () => getComputedStyle(popup).position === 'absolute';
    // The card scrolls within the map's height, so it never covers the key.
    function dockCard() {
      if (!s.pinned) return;
      const floats = cardFloats();
      popup.style.left = popup.style.top = floats ? '8px' : '';
      popup.style.maxHeight = floats && chart.clientHeight ? Math.max(160, chart.clientHeight - 16) + 'px' : '';
    }
    // The card in map pixels, as a strip down the left side (it grows as its
    // details arrive); null when it does not float over the map.
    function cardStrip() {
      if (!s.pinned || popup.hidden || !popup.offsetParent || !cardFloats()) return null;
      const r = popup.getBoundingClientRect(), area = chart.getBoundingClientRect();
      if (!r.width || r.width > area.width * .45) return null;
      return {x0: r.left - area.left, x1: r.right - area.left, y0: r.top - area.top, y1: area.height};
    }
    // The map holds still when a municipality is clicked, unless the place
    // ({x0, y0, x1, y1} in map pixels, and the point clicked) is under the
    // card: then it slides right, just clear of it.
    function clearOfCard(box) {
      const card = cardStrip(); if (!card || !box || !svg) return;
      const area = chart.getBoundingClientRect(), tools = stage.querySelector('.map-tools')?.getBoundingClientRect();
      const left = card.x1 + 16, right = (tools?.width ? tools.left - area.left : width) - 16;
      let x0 = Math.max(box.x0, 0), x1 = Math.min(box.x1, width);
      if (x0 >= card.x1 + 8 || right - left < 40) return;
      // A place wider than the room beside the card keeps the part clicked in view.
      if (x1 - x0 > right - left && finite(box.x)) { x0 = box.x - 20; x1 = box.x + 20; }
      let dx = left - x0;
      if (x1 + dx > right) dx = (left + right - x0 - x1) / 2;
      if (dx > 0.5) flyTo(d3.zoomIdentity.translate(transform.x + dx, transform.y).scale(transform.k));
    }
    // On a phone, bring the card into sight under the map.
    function revealCard() {
      if (cardFloats() || popup.hidden) return;
      requestAnimationFrame(() => {
        const r = popup.getBoundingClientRect();
        if (r.top > innerHeight - 120) chart.scrollIntoView({block: 'start', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
      });
    }
    // Facts about a pinned municipality or country, and the small charts for
    // plastic-emission outputs, from one fetch of the place's released means
    // (and its area, measured from the released boundaries).
    const placeDetails = placeLoader(json);
    async function showDetails(target, plastic) {
      const charts = $('map-popup-charts'), token = ++hoverToken;
      if (plastic && charts) charts.innerHTML = '<p class="popup-note">Loading emission details…</p>';
      try {
        const details = await placeDetails(target);
        if (token !== hoverToken || !s.pinned || s.pinned.id !== target.id) return;
        if (plastic && charts) charts.innerHTML = window.SPOTCharts ? window.SPOTCharts.emissionMix(details.outputs) : '';
        const facts = $('map-popup-facts');
        if (facts) facts.innerHTML = placeFacts(placeOf(target, details, entities), C, window.SPOTCharts);
      } catch (error) {
        if (token !== hoverToken) return;
        if (charts) charts.innerHTML = plastic ? '<p class="popup-note">' + esc(error.message) + '</p>' : '';
        const facts = $('map-popup-facts');
        if (facts) facts.innerHTML = '<p class="popup-note">' + esc(error.message) + '</p>';
      }
    }

    // ---------- pointer ----------
    let hovered = null;
    function setHover(id) {
      if (hovered === id) return; hovered = id;
      paths?.classed('map-country-hover', f => {
        const fid = f.properties?.spot_id;
        if (!id || !fid) return false;
        return s.level === 'regional' ? s.memberOf?.get(fid) === id : fid === id;
      });
      drawOutlines();
    }
    // The municipality drawn at a point: the chosen country's, a neighbour's,
    // or one in the world's squares (a light row: its mean, no name yet).
    function municipalAt(x, y) {
      if (s.level !== 'municipal' || !tiles) return null;
      const hit = tiles.hitAt(x, y);
      if (!hit) return null;
      if (hit.key === 'WLD') {
        if (!worldDrawn()) return null;
        const id = s.world.tileset.ids[hit.unit - 1], country = worldCountry(hit.unit), row = s.world.rows.get(id);
        return row && country ? {position: hit.unit, row, country, world: true} : null;
      }
      if (!hit.key && !s.municipal) return null;
      const own = !hit.key, n = own ? null : s.near.get(hit.key);
      if (own ? !s.tileset?.available : !nearShown(hit.key)) return null;
      const id = (own ? s.tileset : n.tileset).ids[hit.unit - 1], row = (own ? s.municipalRows : n.rows).get(id);
      return row ? {position: hit.unit, row, country: own ? s.country : hit.key} : null;
    }
    function targetAt(event) {
      const [x, y] = d3.pointer(event, svg.node());
      // Lakes are water, not places: the release has a few lake units (Lake
      // Michigan, split by state), and a click on a lake picks none of them.
      if (s.level === 'municipal' && lakeAt(x, y)) return {kind: 'none', x, y};
      // A circle or pie wins over the area beneath it: it can reach past its unit.
      const mark = s.level === 'municipal' ? markAt(drawnMarks, x, y) : null;
      const unit = mark ? {position: 0, row: mark.row, country: mark.country || s.country} : municipalAt(x, y);
      if (unit) return {kind: 'municipality', id: unit.row.id, name: unit.row.name, area: unit.row.admin_names?.[0], country: unit.country, row: unit.row, stats: unit.row.stats, position: unit.position, world: unit.world, x, y};
      const feature = event.target?.__data__?.properties ? event.target.__data__ : null;
      const id = feature?.properties?.spot_id;
      if (!id) return {kind: 'none', x, y};
      if (s.level === 'regional') { const gid = s.memberOf?.get(id), row = s.byId.get(gid); return row ? {kind: 'group', id: gid, name: row.name, row, stats: row.stats, x, y} : {kind: 'none', x, y}; }
      const entity = entities.get(id), row = s.level === 'national' ? s.byId.get(id) : null;
      if (s.level === 'municipal') return {kind: 'country', id, name: entity?.name || id, row: null, note: id === s.country ? 'Municipal shapes are loading or unavailable here.' : noMunicipal.has(id) ? 'Municipal shapes are unavailable here.' : 'No municipalities shown here yet.', x, y};
      return {kind: 'country', id, name: entity?.name || id, row, stats: row?.stats, x, y};
    }
    // A municipality in the world's squares has only its mean: its name and
    // statistics come from its country's own values, fetched once.
    async function fullTarget(target) {
      const row = (await countryRows(target.country)).get(target.id);
      // two measures: a country fetched only for its names has no Across measure yet, so the world's is kept
      return row ? {...target, name: row.name, area: row.admin_names?.[0], row: row.extra ? row : {...row, extra: target.row.extra}, stats: row.stats, world: false} : null;
    }
    let hoverWait = null, hoverAt = null;
    function hover(event) {
      if (!svg || s.loading) return;
      const target = targetAt(event);
      hoverAt = [target.x, target.y];
      setHover(target.kind === 'group' || target.kind === 'country' ? target.id : null);
      svg.classed('map-pointer', target.kind !== 'none');
      if (s.pinned) return;
      if (target.kind === 'none') { hoverWait = null; hidePopup(); return; }
      if (!target.world) { hoverWait = null; showPopup(target, target.x, target.y); return; }
      const key = target.id;
      if (hoverWait === key) return;
      hoverWait = key;
      showPopup({...target, name: '…'}, target.x, target.y);
      fullTarget(target).then(full => { if (full && hoverWait === key && !s.pinned && !popup.hidden) showPopup(full, ...hoverAt); }).catch(() => {});
    }
    function click(event) {
      if (event.defaultPrevented || !svg || s.loading) return;
      const target = targetAt(event);
      if (!target.world) { act(event, target); return; }
      // Where it is drawn now, before anything changes, to keep it clear of its card.
      const box = tiles?.unitBox(target.position, 'WLD') || null;
      fullTarget(target).then(full => { if (full) act(event, {...full, position: 0, box}); }).catch(error => status(error.message, true));
    }
    function act(event, target) {
      // While places are being chosen to compare (or with Shift), a click picks.
      if (cmp?.click(event, target)) return;
      if (target.kind === 'none') { unpin(); return; }
      if (target.kind === 'municipality') {
        // Where the municipality is drawn now, before anything changes, to keep it clear of its card.
        if (!('box' in target)) target.box = target.position ? tiles?.unitBox(target.position, target.country === s.country ? '' : target.country) : null;
        if (target.country === s.country) selectMunicipality(target.row, target.x, target.y, target.position, target.box); else selectNeighbourMunicipality(target);
        return;
      }
      if (target.kind === 'group') { goToGroup(target.id, 'click'); return; }
      if (target.kind === 'country' && !(s.level === 'municipal' && target.id === s.country)) goToCountry(target.id, 'click');
    }
    // A municipality across the border: its country becomes the chosen one, so
    // the scale moves to it. The map holds still, as for any municipality.
    async function selectNeighbourMunicipality(target) {
      push(); unpin();
      const {row, x, y, country, box} = target, location = invert(camera(), x, y);
      setPlace({kind: 'municipality', id: row.id, name: row.name, country});
      options.onSelect?.(country);
      syncControls();
      await refresh();
      if (s.country !== country || !s.municipalRows) return;
      const own = s.municipalRows.get(row.id) || row;
      tiles?.setSelection(s.tileset?.ids ? s.tileset.ids.indexOf(row.id) + 1 : 0);
      paintTiles(); drawMunicipalSymbols();
      pinAt({kind: 'municipality', id: own.id, name: own.name, area: own.admin_names?.[0], country, row: own, stats: own.stats, location}, x, y, box);
      crumbs(); updateButtons();
    }
    function selectMunicipality(row, x, y, position, box) {
      push();
      setPlace({kind: 'municipality', id: row.id, name: row.name, country: s.country});
      const location = invert(camera(), x, y);
      tiles?.setSelection(position || (s.tileset?.ids ? s.tileset.ids.indexOf(row.id) + 1 : 0));
      paintTiles(); drawMunicipalSymbols();
      pinAt({kind: 'municipality', id: row.id, name: row.name, area: row.admin_names?.[0], country: s.country, row, stats: row.stats, location}, x, y, box);
      crumbs(); updateButtons();
    }

    // ---------- detail and place ----------
    // Detail is s.level. The place is s.selected: null for the world, a group,
    // a country or a municipality. s.focus (a group's countries) and s.country
    // (whose municipalities show) follow from the place. At Municipalities
    // with no country, the countries stay pale and the map asks for one.
    // The UN has intermediate regions only in some subregions; a subregion
    // with countries outside them is drawn whole on that map (site_api.intermediate_cover).
    function fillsIntermediate(group) {
      return group.scheme === 'UN Subregion' && [...entities.values()].some(e => e.subregion === group.name && e.intermediate_region === 'NA');
    }
    function membersOf(group) {
      const row = s.level === 'regional' ? s.byId.get(group.id) : null, field = SCHEME_FIELDS[group.scheme];
      if (row?.members) return row.members;
      return field ? [...entities.values()].filter(e => e[field] === group.name).map(e => e.id) : [...entities.keys()];
    }
    // A country's group in the grouping chosen for Regions, for the trail:
    // the row drawn at Regions where there is one.
    function groupOf(id) {
      const drawn = s.level === 'regional' ? groupsById.get(s.memberOf?.get(id)) : null;
      return drawn || groupFor(entities.get(id), s.scheme, groupsById.values());
    }
    function setPlace(place) {
      const group = place?.kind === 'group' ? groupsById.get(place.id) : null;
      s.selected = place || null;
      s.focus = group && group.scheme !== 'World' ? {id: group.id, name: C.groupName(group), members: membersOf(group)} : null;
      s.country = place?.kind === 'country' ? place.id : place?.kind === 'municipality' ? place.country : null;
    }
    function placeView() {
      if (s.focus) return viewFor(boundsForIds(s.focus.members) || WORLD);
      if (!s.country) return worldView();
      const own = s.level === 'municipal' && s.municipal?.country_id === s.country ? s.municipal.bounds : null;
      return viewFor(own || boundsForIds([s.country]) || WORLD);
    }
    // A place's card is its pinned popup, docked in the top-left corner (an
    // overlay, so a place flown to is fitted clear of it). It offers the next
    // step down. A municipality clicked under it is moved clear.
    function pinDocked(target) { pin(target); addStep(target); }
    function pinAt(target, x, y, box) {
      pinDocked(target);
      clearOfCard(box ? {...box, x, y} : {x0: x - 20, x1: x + 20, y0: y - 20, y1: y + 20, x, y});
    }
    function addStep(target) {
      const label = stepFor(target.kind, s.level, C.outputAvailable(styleOutput(s), 'municipal')); if (!label) return;
      let box = popup.querySelector('.popup-actions');
      if (!box) { box = document.createElement('div'); box.className = 'popup-actions'; popup.append(box); }
      const button = document.createElement('button'); button.type = 'button'; button.className = 'popup-step'; button.textContent = label;
      button.addEventListener('click', stepDown);
      box.prepend(button);
    }
    function stepDown() { setLevel(s.level === 'regional' ? 'national' : 'municipal'); }
    function setLevel(next) {
      if (next === s.level) return;
      push(); unpin();
      s.level = next;
      syncControls(); refresh();
    }
    // The Detail switch: World, Regions, Income groups, Countries or Municipalities. A new grouping, as with the Grouping
    // menu, keeps a country place; a group of the old grouping is gone. World goes back to the whole world, nothing
    // picked, even when it is already the Detail (Ed, 7 Dec 2026: back to square one).
    function setDetail(detail) {
      const next = detailMove(s, detail), world = detail === 'world';
      if (next.level === s.level && next.scheme === s.scheme) { if (world) goWorld(); return; }
      push(); unpin();
      if (next.scheme !== s.scheme) { useScheme(next.scheme); if (s.selected?.kind === 'group') setPlace(null); }
      s.level = next.level;
      if (world) setPlace(null);
      syncControls();
      const done = refresh();
      if (world) done.then(() => flyTo(worldView()));
    }
    // Regions keeps the last regional grouping, for coming back from Income groups or World.
    function useScheme(scheme) { if (s.scheme !== INCOME_SCHEME && s.scheme !== WORLD_SCHEME) s.regionScheme = s.scheme; s.scheme = scheme; }

    // ---------- navigation ----------
    function snapshot() { return {level: s.level, scheme: s.scheme, regionScheme: s.regionScheme, focus: s.focus, country: s.country, selected: s.selected, transform, fit: fitted}; }
    function push() { s.history.push(snapshot()); if (s.history.length > 20) s.history.shift(); updateButtons(); }
    function restore(state) {
      Object.assign(s, {level: state.level, scheme: state.scheme, regionScheme: state.regionScheme, focus: state.focus, country: state.country, selected: state.selected});
      unpin(); syncControls(); refresh().then(() => flyTo(state.fit ? viewFor(state.fit.bounds, state.fit.padding, state.fit.align) : state.transform || placeView()));
    }
    function back() { const previous = s.history.pop(); if (previous) restore(previous); updateButtons(); }
    function goToGroup(id, how) {
      const group = groupsById.get(id); if (!group) return;
      push(); unpin();
      // A subregion drawn on the map of intermediate regions keeps that grouping; the world keeps any grouping.
      if (!(s.scheme === C.INTERMEDIATE && fillsIntermediate(group)) && group.scheme !== WORLD_SCHEME) useScheme(group.scheme);
      setPlace(group.scheme === 'World' ? null : {kind: 'group', id, name: C.groupName(group)});
      options.onSelect?.(id);
      syncControls();
      refresh().then(() => {
        let row = s.level === 'regional' ? s.byId.get(id) : null;
        // The Channel Islands are drawn within Northern Europe, which holds them.
        if (s.level === 'regional' && !row) {
          row = s.rows.find(r => r.contains?.includes(id));
          if (row) { setPlace({kind: 'group', id: row.id, name: row.name}); syncControls(); paint(); crumbs(); }
        }
        if (how !== 'trail' && row) pinDocked({kind: 'group', id: row.id, name: row.name, row, stats: row.stats});
        flyTo(placeView());
      });
    }
    function goToCountry(id, how) {
      if (!entities.has(id)) return;
      push(); unpin();
      setPlace({kind: 'country', id, name: entities.get(id).name});
      options.onSelect?.(id);
      syncControls();
      refresh().then(() => {
        const row = s.level === 'national' ? s.byId.get(id) : null;
        if (how !== 'trail' && row) pinDocked({kind: 'country', id, name: row.name, row, stats: row.stats});
        flyTo(placeView());
      });
    }
    function goWorld() {
      if (s.selected) push();
      unpin(); setPlace(null); syncControls();
      refresh().then(() => flyTo(worldView()));
    }
    async function chooseMunicipality(result) {
      push(); unpin();
      s.level = 'municipal';
      setPlace({kind: 'municipality', id: result.id, name: result.name, country: result.country});
      fitStyle(s, C);
      options.onSelect?.(result.country);
      syncControls();
      await refresh();
      const row = s.municipalRows?.get(result.id);
      const area = (await json('/api/municipal/meta').catch(() => null))?.countries?.find(c => c.id === result.country)?.areas?.find(a => a.id === result.area);
      if (row) {
        tiles?.setSelection(s.tileset?.ids ? s.tileset.ids.indexOf(row.id) + 1 : 0); paintTiles(); drawMunicipalSymbols();
        pinDocked({kind: 'municipality', id: row.id, name: row.name, area: row.admin_names?.[0], country: s.country, row, stats: row.stats});
      }
      flyTo(viewFor(area?.bounds || s.municipal?.bounds || boundsForIds([result.country]) || WORLD, 48));
    }
    function resetAll() {
      s.history = []; unpin();
      Object.assign(s, {level: 'national', scheme: 'UN Region', regionScheme: null, output: C.DEFAULT.output, unit: C.DEFAULT.unit, none: false, ...STYLE_DEFAULTS, look: 'relief', colour: null, labels: true, water: true});
      setPlace(null);
      syncControls(); attribution(); drawWater(); refresh().then(() => flyTo(worldView()));
    }
    function fit() { flyTo(placeView()); }
    function zoomBy(f) { if (svg) { fitted = null; svg.transition().duration(250).call(zoom.scaleBy, f); } }
    function panBy(x, y) { if (svg) { fitted = null; svg.call(zoom.translateBy, x / transform.k, y / transform.k); } }
    // The trail: World › the group (in the grouping chosen for Regions) ›
    // the country › the municipality. Each step goes back to that place.
    function crumbs() {
      const nav = $('map-breadcrumb'); if (!nav) return;
      const p = s.selected, country = s.country, items = [{label: 'World', go: goWorld}];
      const group = p?.kind === 'group' ? (s.focus ? groupsById.get(p.id) : null) : country ? groupOf(country) : null;
      if (group && group.scheme !== WORLD_SCHEME) items.push({label: C.groupName(group), go: () => goToGroup(group.id, 'trail')});
      if (country) items.push({label: entities.get(country)?.name || country, go: () => goToCountry(country, 'trail')});
      if (p?.kind === 'municipality') items.push({label: p.name});
      // At the whole world there is no trail: a lone "World" there read as a Detail that could not be chosen (Ed, 7 Dec
      // 2026). Further in, its first step goes back to the whole world.
      nav.hidden = items.length < 2;
      nav.replaceChildren(...items.flatMap((item, i) => {
        const el = document.createElement(item.go && i < items.length - 1 ? 'button' : 'span');
        el.textContent = item.label; if (el.tagName === 'BUTTON') { el.type = 'button'; el.addEventListener('click', item.go); } else el.setAttribute('aria-current', 'location');
        return i ? [Object.assign(document.createElement('span'), {className: 'crumb-sep', textContent: '›'}), el] : [el];
      }));
    }
    // At Municipalities with no country picked, the map asks for one.
    function askForCountry() {
      const el = $('map-prompt'), ask = s.level === 'municipal' && !s.country && Boolean(s.worldMissing);
      if (!el) return;
      const text = s.focus ? 'Click a country in ' + s.focus.name + ' to see its municipalities' : 'Click a country to see its municipalities';
      if (ask && el.textContent !== text) $('map-live').textContent = text + '.';
      el.hidden = !ask; el.textContent = ask ? text : '';
    }

    // ---------- refresh ----------
    function status(message, error) { const el = $('map-status'); if (el) { el.textContent = message || ''; el.classList.toggle('error', Boolean(error)); } }
    async function refresh() {
      const revision = ++s.revision;
      const gaveWay = fitStyle(s, C);
      if (gaveWay) { status(gaveWay); styleControls(); }
      const spec = specNow(); s.spec = spec;
      if (!spec) return;
      s.loading = true; chart.setAttribute('aria-busy', 'true'); status('Loading…');
      try {
        const metric = C.source(spec);
        if (s.level === 'municipal' && !s.country) {
          // No country picked: every country's municipalities, on the world's
          // key (or, where the world's squares are unavailable, the countries
          // stay pale and the map asks for one).
          s.municipal = null; s.municipalRows = null; s.marks = []; s.tileset = {available: false}; tiles?.setTileset(null);
          s.rows = []; s.byId = new Map(); s.countryRows = new Map(); s.scale = null; s.extra = {}; s.marksMax = 0;
          const world = C.outputAvailable(styleOutput(s), 'municipal') && tiles ? await loadWorld(spec).catch(() => null) : null;
          if (revision !== s.revision) return;
          showWorld(world); s.worldMissing = !world;
          if (world) {
            const means = world.list.map(r => r.stats.mean);
            s.scale = worldScale(world.range, spec) || scaleFor(means, spec.kind);
            s.extra = styleBounds(s, world.list);
            // Circles and pies are sized on the largest anywhere, as the colours keep one key.
            const range = spec.calculated ? world.range?.per_person : world.range?.metric;
            s.marksMax = finite(range?.max) && range.max > 0 ? range.max : Math.max(0, ...means.filter(finite));
          }
          status('');
        } else if (s.level === 'municipal') {
          const [payload, tileset, extras] = await Promise.all([municipalValues(s.country, metric.id), tilesetFor(s.country), municipalExtras(s.country)]);
          if (revision !== s.revision) return;
          s.municipal = payload; s.tileset = tileset?.available && tileset.country === s.country ? tileset : {available: false};
          const rows = payload.rows.map(row => ({...row, stats: C.statistics(C.municipalStats(row.values[metric.id]), spec, row.population)}));
          applyMunicipalExtras(rows, extras);
          s.municipalRows = new Map(rows.map(r => [r.id, r]));
          s.scale = worldScale(payload.world, spec) || scaleFor(rows.map(r => r.stats.mean), spec.kind);
          s.rows = []; s.byId = new Map(); s.countryRows = new Map();
          // The chosen country leaves the neighbours (and the last one may join them).
          s.near.delete(s.country); nearLayers();
          if (tiles) { tiles.setTileset(s.tileset); paintTiles(); }
          // The rest of the world fills in behind, on the same colours.
          if (tiles && s.world?.key !== nearKey()) loadWorld(spec).then(world => { if (revision === s.revision && s.level === 'municipal') { showWorld(world); paintTiles(); paint(); drawBorders(); } }).catch(() => {});
          if (!s.tileset.available) status('Municipal map shapes are unavailable for ' + (payload.country?.name || s.country) + '. Use Search to look up a municipality’s values, or download them from the Data tab.');
          else if (symbolStyle() && !s.marks.length) status('Circle positions are unavailable for ' + (payload.country?.name || s.country) + '. Hover the map to read values.');
          else status('');
        } else {
          s.municipal = null; s.municipalRows = null; s.marks = []; tiles?.setTileset(null); clearNear(); showWorld(null);
          const payload = await load(s.level, metric);
          if (revision !== s.revision) return;
          const rows = payload.rows.map(row => ({...row, name: s.level === 'regional' ? C.groupName(row) : row.name, stats: C.statistics(row.v, spec, row.population)}));
          s.rows = rows; s.byId = new Map(rows.map(r => [r.id, r]));
          s.memberOf = s.level === 'regional' ? memberIndex(rows) : null;
          s.scale = scaleFor(rows.map(r => r.stats.mean), spec.kind);
          await loadExtras(revision);
          if (revision !== s.revision) return;
          status('');
        }
        const busy = s.level === 'municipal' && (s.tileset?.available || (!s.country && worldDrawn()));
        s.loading = false; chart.setAttribute('aria-busy', busy ? 'true' : 'false');
        titles(); legend(); attribution(); refit(); paint(); drawSymbols(); crumbs(); updateButtons(); drawBasemap(); askForCountry();
        cmp?.refreshed();
        if (busy) { paintTiles(); tiles?.update(); } else chart.setAttribute('aria-busy', 'false');
        if (s.level === 'municipal') scheduleNear(0);
      } catch (error) {
        if (revision !== s.revision) return;
        s.loading = false; chart.setAttribute('aria-busy', 'false'); status(error.message, true);
      }
    }
    // Each pie's parts, or the Across measure, for the regions or countries.
    async function loadExtras(revision) {
      s.extra = {};
      const metrics = styleExtraMetrics(s, C);
      if (!metrics.length) return;
      const payloads = await Promise.all(metrics.map(id => load(s.level, {family: 'outputs', id})));
      if (revision !== s.revision) return;
      const means = new Map(metrics.map((id, i) => [id, new Map(payloads[i].rows.map(r => [r.id, r.v?.mean]))]));
      for (const row of s.rows) row.extra = styleExtra(s, C, row, means);
      s.extra = styleBounds(s, s.rows);
    }
    // The ramp's colours in 1,024 steps, so 50,000 units colour quickly.
    const rampSteps = Array.from({length: 1025}, (_, i) => { const c = d3.rgb(ramp(i / 1024)); return [c.r, c.g, c.b]; });
    let worldPainted = null;
    function paintTiles() {
      if (!tiles || (!s.municipalRows && !worldDrawn())) return;
      const rgb = value => finite(value) && s.scale ? rampSteps[Math.round(Math.max(0, Math.min(1, s.scale.fraction(value))) * 1024)] : MUNICIPAL_MISSING;
      // Under circles and pies the areas stay quiet (grey where no value); the
      // two-measure map colours each unit by its thirds on the two measures.
      const bivariate = row => { const fill = bivariateColour(row, s.extra); if (!fill) return MUNICIPAL_MISSING; const c = d3.rgb(fill); return [c.r, c.g, c.b]; };
      // None: each unit in a shade of its country's group colour.
      const none = noneDrawn(s);
      const colour = none ? (row, country) => noneUnit(s, C, entities, d3, country || row.country, row.id)
        : s.style === 'bivariate' ? bivariate : symbolStyle() ? row => finite(row.stats.mean) ? MUNICIPAL_BASE : MUNICIPAL_MISSING : row => rgb(row.stats.mean);
      tileColour = colour; tones.clear();
      // Places chosen to compare are tinted like the selected municipality.
      const one = s.selected?.kind === 'municipality' ? s.selected.id : null, picked = cmp?.municipalIds() || [];
      const selected = picked.length ? new Set(one ? [...picked, one] : picked) : one;
      const palette = (ids, rows, aligned, country) => window.SPOTMunicipalTiles.unitPalette(ids, rows, {colour: country ? row => colour(row, country) : colour, selected, selectedColour: [31, 42, 68], d3, aligned});
      if (s.tileset?.available && s.municipalRows) tiles.setPalette(palette(s.tileset.ids, [...s.municipalRows.values()], false, s.country));
      if (s.selected?.kind !== 'municipality') tiles.setSelection(0);
      // The world's squares, in its rows' own order (the tile set's), coloured
      // again only when what they show changes.
      const paints = worldDrawn() ? [s.world, s.scale, s.extra, s.style, selected instanceof Set ? [...selected].sort().join() : selected, none && noneScheme(s)] : [null];
      if (!worldPainted || paints.length !== worldPainted.length || paints.some((v, i) => v !== worldPainted[i])) {
        worldPainted = paints;
        tiles.setWorldPalette(paints[0] ? palette(s.world.tileset.ids, s.world.list, true) : null);
      }
      // Neighbours take the chosen country's colours (tileColour uses its scale and thirds).
      for (const [id, n] of s.near) tiles.setNeighbourPalette(id, nearShown(id) ? palette(n.tileset.ids, [...n.rows.values()], false, id) : null);
    }
    // Nothing beside the title: the key's title gives the unit and the footer the year (Ed, 6 Dec 2026).
    function titles() {
      $('map-chart-title').textContent = styleTitle(s, C);
    }

    // ---------- controls ----------
    function syncControls() {
      const detail = $('map-resolution');
      detail.dataset.value = s.level;
      detail.querySelectorAll('button[data-level]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.level === detailOf(s))));
      // Grouping is for Regions only; income groups and the world have their own tabs.
      $('map-grouping').value = s.scheme === INCOME_SCHEME || s.scheme === WORLD_SCHEME ? s.regionScheme || 'UN Region' : s.scheme;
      $('map-grouping-control').hidden = detailOf(s) !== 'regional';
      const profile = $('map-profile-link'), pid = s.selected?.kind === 'group' ? s.selected.id : s.country;
      profile.hidden = !pid;
      if (pid) { profile.textContent = (groupsById.has(pid) ? (C.incomeCode(groupsById.get(pid)) ? 'Income group profile: ' : 'Region profile: ') : 'Country profile: ') + (entities.get(pid)?.name || C.groupName(groupsById.get(pid)) || pid); profile.dataset.profile = pid; }
      styleControls(); lookControls(); askForCountry();
      // Going into or out of the municipal level changes the frame's shape.
      if (shape() && svg) applySize();
    }
    function updateButtons() {
      $('map-back').disabled = !s.history.length;
      $('map-zoom-in').disabled = transform.k >= maxZoom() * .99;
      $('map-zoom-out').disabled = transform.k <= .81;
    }
    // Map style, in the left pane: how the values are drawn, then that style's own choices (on phones the pane sits
    // above the map).
    function styleControls() {
      const box = $('map-style-box'); if (!box) return;
      renderStyle(box, s, C, {changed() { unpin(); styleControls(); refresh(); }, sized() { drawSymbols(); legend(); }});
    }
    // Layers, the stacked squares on the map: its look (Plain, Relief, Street, Satellite),
    // the look's strength, and the place names and water switches, wired once;
    // lookControls() shows the state.
    function wireLook() {
      const box = $('map-look-controls'); if (!box) return;
      box.querySelectorAll('[data-look]').forEach(button => button.addEventListener('click', gate(() => {
        if (s.look === button.dataset.look) return;
        s.look = button.dataset.look; s.colour = null; tones.clear(); lookControls(); drawBasemap(); attribution(); refit();
      })));
      $('map-colour').addEventListener('input', gate(e => { s.colour = Number(e.target.value); lookControls(); tones.clear(); drawBasemap(); }));
      $('map-labels-toggle').addEventListener('change', gate(e => { s.labels = e.target.checked; drawBasemap(); attribution(); refit(); }));
      $('map-water-toggle').addEventListener('change', gate(e => { s.water = e.target.checked; drawWater(); }));
    }
    function lookControls() {
      const box = $('map-look-controls'); if (!box) return;
      box.querySelectorAll('[data-look]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.look === s.look)));
      const strength = box.querySelector('.map-look-strength'), input = $('map-colour'), value = colourStrength();
      strength.hidden = s.look === 'plain';
      $('map-colour-label').textContent = s.look === 'relief' ? 'Relief strength' : 'Colour strength';
      input.value = String(value); input.setAttribute('aria-valuetext', Math.round(value * 100) + '%');
      $('map-labels-toggle').checked = s.labels; $('map-water-toggle').checked = s.water;
    }
    // The map's sources are on the credits page, not under the map (Ed, 6 Dec 2026:
    // the credit lines cluttered the map). Only Esri's base maps keep a line here:
    // Esri asks for "Powered by Esri" and the service's sources on the map, always
    // visible, while its Street or Satellite map shows.
    function attribution() {
      const el = $('map-attribution-line'); if (!el) return;
      el.replaceChildren();
      const look = lookNow();
      if (!look.url) return;
      const link = (href, text) => { const a = document.createElement('a'); a.href = href; a.target = '_blank'; a.rel = 'noopener'; a.textContent = text; return a; };
      el.append('Powered by ', link('https://www.esri.com', 'Esri'), (s.look === 'satellite' ? ' · Source: ' : ' · Sources: ') + look.sources);
    }
    function togglePanel(button, panel) {
      const open = panel.hidden;
      for (const [b, p] of [[$('map-tool-search'), $('map-search-panel')], [$('map-tool-layers'), $('map-layers-panel')]]) { p.hidden = true; b.setAttribute('aria-expanded', 'false'); }
      panel.hidden = !open; button.setAttribute('aria-expanded', String(open));
      // Search opens on every country and territory, A to Z.
      if (open && panel.id === 'map-search-panel') { $('map-search-input').value = ''; search(''); $('map-search-input').focus(); }
    }

    // ---------- search ----------
    let searchTimer = null, searchController = null;
    function renderResults(list, q) {
      const box = $('map-search-results');
      box.innerHTML = searchMarkup(list, q, entities);
      box.querySelectorAll('button').forEach(button => button.addEventListener('click', () => {
        const r = list[Number(button.dataset.i)];
        $('map-search-panel').hidden = true; $('map-tool-search').setAttribute('aria-expanded', 'false');
        if (cmp?.search(r)) return;
        if (r.kind === 'country') goToCountry(r.id, 'menu'); else if (r.kind === 'group') goToGroup(r.id, 'menu'); else chooseMunicipality(r);
      }));
    }
    function search(q) {
      clearTimeout(searchTimer); searchController?.abort();
      const local = searchMatches(q, entities, groupsById, C);
      renderResults(local, q);
      if (q.length < 2) return;
      searchTimer = setTimeout(async () => {
        searchController = new AbortController();
        try {
          const result = await json('/api/search?' + new URLSearchParams({q}), searchController.signal);
          const municipal = result.results.filter(r => r.kind === 'municipality');
          renderResults(local.concat(municipal).slice(0, 24), q);
        } catch (error) { if (error.name !== 'AbortError') {} }
      }, 220);
    }

    // ---------- wiring ----------
    function wire() {
      $('map-resolution').querySelectorAll('button[data-level]').forEach(button => button.addEventListener('click', gate(() => setDetail(button.dataset.level))));
      // A new grouping keeps a country place; a group of the old grouping is gone.
      $('map-grouping').addEventListener('change', gate(() => { push(); useScheme($('map-grouping').value); if (s.selected?.kind === 'group') setPlace(null); unpin(); syncControls(); refresh(); }));
      $('map-reset-all').addEventListener('click', gate(resetAll));
      $('map-profile-link').addEventListener('click', gate(event => options.onProfile?.(event.currentTarget.dataset.profile)));
      $('map-zoom-in').addEventListener('click', gate(() => zoomBy(2)));
      $('map-zoom-out').addEventListener('click', gate(() => zoomBy(.5)));
      $('map-back').addEventListener('click', gate(back));
      $('map-fit').addEventListener('click', gate(fit));
      $('map-reset').addEventListener('click', gate(goWorld));
      // Full screen: the frame changes size at once, so the map follows at once (the world view moves to the middle).
      fullView({button: $('map-full'), box: fullBox, onChange: on => { if (!live()) return; if (fitted?.bounds === WORLD) fitted.align = on ? 'equator' : 'top'; applySize(true); }});
      $('map-tool-search').addEventListener('click', gate(() => togglePanel($('map-tool-search'), $('map-search-panel'))));
      $('map-tool-layers').addEventListener('click', gate(() => togglePanel($('map-tool-layers'), $('map-layers-panel'))));
      $('map-search-input').addEventListener('input', gate(event => search(event.target.value.trim())));
      $('map-search-input').addEventListener('keydown', gate(event => { if (event.key === 'Escape') togglePanel($('map-tool-search'), $('map-search-panel')); if (event.key === 'Enter' && event.target.value.trim()) { event.preventDefault(); $('map-search-results').querySelector('button')?.click(); } }));
      let resizeTimer;
      // A new size keeps the camera, unless the view is still a fitted place:
      // then the place is fitted again, clear of the legend at its new size.
      const onResize = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(applySize, 100); };
      if (window.ResizeObserver) { const watch = new ResizeObserver(gate(onResize)); watch.observe(chart); if ($('map-legend')) watch.observe($('map-legend')); } else window.addEventListener('resize', onResize);
      // On phones, and screens with little height, the tools run along the top of the map.
      const narrow = window.matchMedia?.('(max-width: 600px), (max-height: 560px)'), orient = () => stage?.querySelector('.map-tools')?.setAttribute('aria-orientation', narrow?.matches ? 'horizontal' : 'vertical');
      orient(); narrow?.addEventListener?.('change', orient);
      $('map-legend')?.addEventListener('click', gate(event => {
        if (!event.target.closest('.legend-toggle')) return;
        s.legendOpen = s.legendOpen === false; legend(); refit();
        $('map-legend').querySelector('.legend-toggle')?.focus();
      }));
    }

    wire(); wireLook(); syncControls(); measure(); build(); crumbs(); attribution();
    cmp = window.SPOTMapCompare?.create({
      state: s, stage, chart, entities, groups: groupsById, year,
      root: () => overlayRoot, countryLayer: () => countryLayer,
      path: () => rendered ? d3.geoPath(projection(rendered)) : null,
      projection: () => rendered ? projection(rendered) : null,
      liveProjection: () => base ? mercatorFor(camera()) : null,
      zoomK: () => rendered ? camera().scale / rendered.scale : 1,
      invert: (x, y) => invert(camera(), x, y),
      features: featuresFor, allFeatures: () => geometry?.features || [], anchors: () => anchors, geometryReady: () => Boolean(geometry),
      row: id => s.byId.get(id), fill: id => colourOf(s.byId.get(id)),
      // The map's colour for a value of the chosen output, on its key, for the cards.
      tint: v => valueColour(v, s.scale, ramp),
      values: id => load(s.level, {family: 'outputs', id}),
      async municipalAnchor(country, id) { const payload = await anchorsFor(country), point = payload?.available && payload.anchors?.[id]; return Array.isArray(point) && point.every(finite) ? point : null; },
      json, status, unpin, resize: () => ensureSize(), goTo, onCompareTab: options.onCompare, live,
      repaintTiles() { paintTiles(); drawMunicipalSymbols(); },
    }) || null;
    // Opens a level for a comparison from a link, with the whole place in view.
    function goTo(level, scheme, country) {
      push(); unpin();
      s.level = level;
      if (scheme) useScheme(scheme);
      setPlace(level === 'municipal' && entities.has(country) ? {kind: 'country', id: country, name: entities.get(country).name} : null);
      syncControls();
      return refresh().then(() => flyTo(placeView(), true));
    }
    json('/static/assets/world_boundaries.geojson').then(data => {
      data.features = data.features.filter(f => f.properties?.iso_a3 !== NOT_DRAWN.iso);
      geometry = data; featuresById = new Map();
      for (const f of data.features) { const id = f.properties?.spot_id; if (!id) continue; if (!featuresById.has(id)) featuresById.set(id, []); featuresById.get(id).push(f); }
      anchors = entityAnchors(data, d3);
      landBoxesById = landBoxes(data.features, d3); borderLines = null;
      drawCountries();
      if (s.level === 'municipal') scheduleNear(0);
      cmp?.ready();
    }).catch(() => status('The map outlines could not be loaded. Values remain available in the Data tab.', true));
    refresh();

    // A new size keeps the camera, unless the view is still a fitted place.
    function applySize(keepMiddle) {
      if (!chart.clientWidth || !chart.clientHeight) return;
      const before = camera(), w0 = width, h0 = height;
      if (measure()) {
        // Full screen on or off keeps what was in the middle of the map there.
        if (keepMiddle === true) { before.tx += (width - w0) / 2; before.ty += (height - h0) / 2; }
        zoom?.scaleExtent([minK, maxZoom()]); const t = transformFor(base, before); transform = d3.zoomIdentity.translate(t.x, t.y).scale(t.k); svg?.call(zoom.transform, transform); drawCountries(); drawBasemap(); tiles?.update();
        // The last fitted view was relative to the old frame, so compare the
        // new fit with where the camera is now.
        if (fitted) fitted.view = null;
      }
      dockCard(); refit(true);
    }
    function ensureSize() {
      if (chart.clientWidth && chart.clientHeight && (chart.clientWidth !== width || chart.clientHeight !== height)) {
        measure(); zoom?.scaleExtent([minK, maxZoom()]); drawCountries(); drawBasemap(); tiles?.update();
        if (fitted) fitted.view = null;
      }
      dockCard(); refit(true);
      cmp?.ready();
    }
    const view = {
      resize: () => { if (live()) ensureSize(); },
      // From the country profile: a country's municipalities (its button asks
      // for them), or a region.
      show(id) {
        ensureSize();
        if (groupsById.has(id)) { goToGroup(id, 'menu'); return; }
        if (!entities.has(id)) return;
        if (!C.outputAvailable(styleOutput(s), 'municipal')) { goToCountry(id, 'menu'); return; }
        push(); unpin();
        s.level = 'municipal'; setPlace({kind: 'country', id, name: entities.get(id).name});
        syncControls();
        refresh().then(() => flyTo(placeView()));
      },
      // A place chosen on another tab no longer moves or marks the map: it keeps
      // its own place, so Municipalities never jumps to a country you looked
      // at elsewhere (Ed, 5 Dec 2026).
      select() {},
      state: () => ({...s}),
      // For the Save bar (save.js): the place, grouping and measures as drawn, and the caption line.
      saved: () => ({level: s.level, country: s.country, scheme: s.scheme, caption: styleCaption(s, C), measures: styleMeasures(s, C), none: noneDrawn(s) ? noneTable(s, C, entities) : null}),
      // the place names drawn at ratio pixels a page pixel (Save and download's Resolution) and read back, or null without them
      labels(ratio) {
        if (!labelCanvas || !labelsShown || !ratio) return null;
        labelRatio = Math.max(1, Math.min(4, ratio));
        try { drawLabels(); return labelsShown ? labelCanvas.toDataURL('image/png') : null; } catch { return null; }
        finally { labelRatio = null; drawLabels(); }
      },

      // ---------- the flat map and the globe as one view (mapglobe.js) ----------
      // What they hand each other: Detail and the place, the grouping, Map style and its choices, the key open or folded,
      // place names and lakes, the card on show and Back's steps (without their views: each draws its own).
      shared: () => sharedState(s),
      take(state) { takeState(s, state); },
      // the map's look (Plain, Relief, Street or Satellite) and its strength (null: the look's own), handed over from the globe
      setLook(look, colour) { if (LOOKS[look]) { s.look = look; s.colour = colour ?? null; tones.clear(); } },
      // The map stops answering the shared controls (live() is false once the globe shows) and drops what it was doing.
      sleep() {
        s.revision++; s.loading = false; clearTimeout(settleTimer); setHover(null);
        for (const [b, p] of [['map-tool-search', 'map-search-panel'], ['map-tool-layers', 'map-layers-panel']]) { $(p).hidden = true; $(b).setAttribute('aria-expanded', 'false'); }
        popup.hidden = true; popup.classList.remove('pinned'); popup.style.maxHeight = '';
        cmp?.sleep?.();
      },
      // On show again: the controls show the map's settings, and it draws the place handed over (and its card).
      wake() {
        cmp?.wake?.();
        measure(); zoom?.scaleExtent([minK, maxZoom()]); drawCountries(); drawBasemap(); tiles?.update();
        syncControls(); lookControls(); attribution(); crumbs(); titles(); updateButtons(); legend();
        const card = s.pinned;
        return refresh().then(() => { if (card && live()) { const row = card.kind === 'municipality' ? s.municipalRows?.get(card.id) : s.byId.get(card.id); pin(row ? {...card, row, stats: row.stats} : card); } });
      },
      // Lays the frame out for the map's state (its shape follows Detail and the place) and says its size.
      layout() { measure(); return {width, height}; },
      // The camera: x = tx + scale * lon, y = ty - scale * mercY(lat), in the frame's px (lon, lat in radians). base: the
      // whole world's, fitted: whether the view is a place's own framing (or the world's) rather than where someone left it.
      camera: () => ({...camera(), width, height, whole: base?.scale || 1, min: (base?.scale || 1) * minK, max: (base?.scale || 1) * maxZoom(), fitted: !!fitted}),
      // The camera for the place in view (or the whole world), as Reset or Zoom to the place frames it.
      placeCamera() { const t = placeView(); return {...cameraOf(base, t), fit: t.fit || null}; },
      // Puts the camera at once: a camera from placeCamera (fitted again on a new size), or {scale, lon, lat} for that
      // place (radians) in the middle of the frame.
      setCamera(cam) {
        if (!svg || !base) return;
        let t;
        if (cam.fit) { t = viewFor(cam.fit.bounds, cam.fit.padding, cam.fit.align); }
        else {
          const scale = Math.max(base.scale * minK, Math.min(base.scale * maxZoom(), cam.scale));
          const c = transformFor(base, {scale, tx: width / 2 - scale * cam.lon, ty: height / 2 + scale * Math.log(Math.tan(Math.PI / 4 + Math.max(-1.4844, Math.min(1.4844, cam.lat)) / 2))});
          t = d3.zoomIdentity.translate(c.x, c.y).scale(c.k);
        }
        fitted = t.fit ? {...t.fit, view: t} : null; firstFit = false;
        svg.call(zoom.transform, t); settle();
      },
      // Whether the map has drawn what it shows: its values, its municipal squares and its base map pictures.
      settled: () => !s.loading && chart.getAttribute('aria-busy') !== 'true' && !(tiles?.stats?.().inFlight) && ![...chart.querySelectorAll('.map-basemap img')].some(img => !img.complete),
    };
    api.view = view;
    return view;
  }

  // ---------- the key (also used by the globe) ----------
  // The key's head and body for the map's state s (title and sub are HTML), for the Maps tab and the globe
  // (globe-explore.js). The key has no swatch for places without a value (Ed, 6 Dec 2026: "it will be obvious"),
  // and the note on Web Mercator is on the credits page and in Methods. Circles, pies and two measures have no line
  // saying how to read them, and two measures no corner guide: the key shows it (Ed, 6 Dec 2026).
  function legendParts(s, C, ramp, entities) {
    const spec = s.spec;
    if (!spec) return null;
    const out = (title, sub, body) => ({title, sub, body});
    const notes = spec => legendNotes(spec, s, C);
    const unitTitle = esc(unitName(spec, C));
    if (s.level === 'municipal' && !s.country && !s.world) return out(noneDrawn(s) ? esc(GROUPING_NAMES[noneScheme(s)][0]) : s.style === 'bivariate' ? 'Two measures' : unitTitle, s.worldMissing ? 'Click a country to see its municipalities' : '', '');
    // None: each group's colour and name; no key at World, where nothing is coloured.
    if (noneDrawn(s)) return entities ? noneKeyParts(s, C, entities, D3()) : null;
    if (s.style === 'bivariate') {
      // A 3 x 3 grid with each measure named on its own axis (Ed, 6 Dec 2026: the key should say what both are).
      const x = pairOf(s.pairX), y = pairOf(s.pairY), xSpec = pairSpec(x.id, C, s.level);
      const labels = (b, sp) => { const pc = sp?.kind === 'pct' ? '%' : '', f = v => C.compact(v); return ['≤ ' + f(b[0]) + pc, b[0] === b[1] ? 'none' : f(b[0]) + '–' + f(b[1]) + pc, '> ' + f(b[1]) + pc]; };
      const xl = labels(s.extra?.xBounds || [null, null], xSpec), yl = labels(s.extra?.yBounds || [null, null], spec);
      let grid = '<div class="bivariate-grid"><span class="bv-head">↑ ' + esc(cap(y.title)) + ', ' + esc(pairUnit(spec)) + '</span>';
      for (const r of [2, 1, 0]) {
        grid += '<span class="bv-y">' + esc(yl[r]) + '</span>';
        for (const c of [0, 1, 2]) grid += `<span class="bv-cell" style="background:${BIVARIATE[r][c]}" title="${esc(cap(x.title) + ' ' + xl[c] + '; ' + y.title + ' ' + yl[r])}"></span>`;
      }
      grid += '<span></span>' + xl.map(l => '<span class="bv-x">' + esc(l) + '</span>').join('') + '<span class="bv-head bv-head-x">' + esc(cap(x.title)) + ' →<br>' + esc(pairUnit(xSpec)) + '</span></div>';
      const where = s.level === 'regional' ? 'groups shown' : s.level === 'municipal' ? (s.country ? 'municipalities in ' + (s.municipal?.country?.name || 'this country') : 'world’s municipalities') : 'countries shown';
      return out('Thirds of the ' + esc(where), '', grid + notes(spec));
    }
    if (s.style === 'symbols' || s.style === 'composition') {
      const pies = s.style === 'composition';
      // Sample circles at Regions and Countries; municipal circles grow as the map zooms in.
      const income = !pies && detailOf(s) === 'income';
      const sizes = s.level !== 'municipal' && finite(s.symbolMax) && s.symbolMax > 0 ? circleKey(s.symbolMax, spec, s.size, s.symbolWidth, C, pies || income) : '';
      // On the Income groups tab the circles take the groups' colours, named under the sizes.
      const keys = pies ? pieSplit(s.split).parts.map(p => `<span><i style="background:${p.colour}"></i>${esc(p.label)}</span>`).join('')
        : income ? incomeSwatches(s, C) : sizes ? '' : '<span><i class="legend-circle"></i>Circle area shows the value</span>';
      return out(unitTitle, '', sizes + (keys ? '<div class="legend-keys">' + keys + '</div>' : '') + notes(spec));
    }
    const sc = s.scale, stops = [0, .2, .4, .6, .8, 1].map(t => ramp(t)).join(',');
    // When every value shown is zero (no uncollected waste in any of
    // Germany's districts, say) the scale has no range: the key still shows
    // where 0 sits and says so.
    const allZero = sc && !(sc.max > 0) && sc.count > 0;
    // A key in powers of ten labels each step; past nine steps, every other
    // one, always keeping both ends.
    const stepTicks = steps => steps.map((v, i, all) => all.length <= 9 || i === 0 || i === all.length - 1 || (i % 2 === 0 && i < all.length - 2) ? '<span style="left:' + (i / (all.length - 1) * 100) + '%">' + (i ? '' : '≤ ') + esc(C.compact(v)) + '</span>' : '').join('');
    const ticks = sc?.steps ? stepTicks(sc.steps) : sc && sc.max > 0 ? [0, .25, .5, .75, 1].map(t => '<span style="left:' + t * 100 + '%">' + esc(C.compact(sc.inverse(t))) + '</span>').join('') : allZero ? '<span style="left:0%">0</span>' : '';
    // No line under the key's title saying how the colours are scaled (Ed, 6 Dec 2026: no explanatory text in the key; the
    // ticks show the steps), only the note that every value shown is 0 when it is.
    return out(unitTitle, allZero ? 'Every value shown is 0' : '',
      '<div class="legend-gradient" style="background:linear-gradient(to right,' + stops + ')"></div><div class="legend-ticks">' + ticks + '</div>' + notes(spec));
  }
  // The income groups for the key, low to high, each with its colour and name, and with spec its value too.
  function incomeSwatches(s, C, spec) {
    const rows = (C.INCOME_ORDER || []).map(code => (s.rows || []).find(r => C.incomeCode(r) === code)).filter(Boolean);
    const value = v => !finite(v) ? '–' : C.compact(v) + (spec.kind === 'pct' ? '%' : '');
    return rows.map(r => `<span><i style="background:${C.INCOME_COLOURS[C.incomeCode(r)]}"></i>${esc(r.name)}${spec ? ' <b>' + esc(value(r.stats?.mean)) + '</b>' : ''}</span>`).join('');
  }
  // The circle sizes for the key: up to three round values below the largest, each drawn at the size the map draws
  // it, with its label beside it.
  function niceBelow(v) { const e = 10 ** Math.floor(Math.log10(v)); for (const m of [5, 2, 1]) if (m * e <= v) return m * e; return e; }
  function circleKey(max, spec, size, width, C, pies) {
    const refs = [niceBelow(max), niceBelow(max / 8), niceBelow(max / 60)].filter((v, k, all) => v > 0 && all.indexOf(v) === k);
    const rs = refs.map(v => symbolRadius(v, max, size, width)), R = Math.max(rs[0], 2), base = 2 * R + 3, ly = [];
    refs.forEach((v, k) => { const top = base - 2 * rs[k] + 4; ly.push(k ? Math.max(top, ly[k - 1] + 13) : Math.max(top, 9)); });
    const unit = spec.kind === 'mass' ? ' t' : spec.kind === 'people' ? ' people' : spec.kind === 'pct' ? '%' : ' ' + spec.suffix;
    const h = Math.ceil(Math.max(base + 2, ly[ly.length - 1] + 4)), w = Math.ceil(2 * R + 130), ink = pies ? '#6b7682' : C.BRAND.magenta;
    return `<svg class="legend-sizes" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Circle sizes">` + refs.map((v, k) => {
      const r = rs[k], cy = base - r, x = 2 * R + 8;
      return `<circle cx="${R + 1}" cy="${cy}" r="${r}" fill="${ink}" fill-opacity=".1" stroke="${ink}"/><polyline points="${R + 1},${cy - r} ${x},${cy - r} ${x + 5},${ly[k] - 4}" fill="none" stroke="#8a97a6" stroke-dasharray="2 2"/>` +
        `<text x="${x + 9}" y="${ly[k]}">${esc(C.compact(v) + unit)}</text>`;
    }).join('') + '</svg>';
  }
  // Neighbouring countries' municipalities use the chosen country's key.
  function nearNote(s) {
    if (s.level !== 'municipal' || !s.country || !(s.nearCount > 0)) return '';
    const name = s.municipal?.country?.name || 'this country';
    return s.style === 'bivariate' ? 'The countries around ' + name + ' are split at the same thirds.'
      : s.style === 'symbols' || s.style === 'composition' ? (s.style === 'composition' ? 'Pies' : 'Circles') + ' in the countries around ' + name + ' are sized on the same scale.'
      : s.scale?.world ? '' : 'The countries around ' + name + ' use the same colours; a value above the top of the key takes its darkest colour.';
  }
  function legendNotes(spec, s, C) {
    const parts = [];
    if (spec.calculated) parts.push('Calculated from the released mean and population; no uncertainty range.');
    if (s.level === 'regional' && s.scheme === C.WB) parts.push(C.REGION_NOTE);
    if (s.level === 'regional' && s.scheme === C.INTERMEDIATE) parts.push(C.INTERMEDIATE_NOTE);
    if (s.level === 'municipal' && (s.style === 'symbols' || s.style === 'composition')) parts.push((s.style === 'composition' ? 'Pies' : 'Circles') + ' grow as you zoom in; at any zoom their areas stay proportional to the values.');
    if (nearNote(s)) parts.push(nearNote(s));
    return parts.length ? '<p class="legend-note">' + esc(parts.join(' ')) + '</p>' : '';
  }

  // ---------- the popup and place card (also used by the globe, globe-explore.js) ----------
  function statsTable(stats, spec, C) {
    const cell = v => esc(finite(v) ? popupNumber(v, spec.kind, C) : '–');
    if (stats.region) return '<p class="popup-note">' + esc(C.REGION_NOTE) + '</p>';
    if (stats.calculated) return '<p class="popup-note">Calculated from the released mean and population. The release has no percentiles for this unit.</p>';
    // The quartile columns appear only when the release has them (the
    // municipal extract does not).
    const columns = [['5th', stats.p5], ['25th', stats.q1, true], ['Median', stats.median], ['75th', stats.q3, true], ['95th', stats.p95]]
      .filter(([, v, optional]) => !optional || finite(v));
    return stripSVG(stats) + '<table class="popup-table"><thead><tr><th>' + columns.map(c => c[0]).join('</th><th>') + '</th></tr></thead><tbody><tr><td>' +
      columns.map(c => cell(c[1])).join('</td><td>') + '</td></tr></tbody></table>';
  }
  // ctx: {s (the map's state: spec, style, output, level, scheme), C (catalog.js), cmp (compare, or null), entities, groupsById}
  function popupMarkup(target, pinnedView, ctx) {
    const {s, C, cmp, entities, groupsById} = ctx;
    const spec = s.spec, stats = target.stats, kind = target.kind;
    const code = kind === 'municipality' ? target.id : kind === 'country' ? target.id : '';
    let body = '';
    if (noneDrawn(s)) {
      // None shows no value: a country or municipality names its group, in its colour.
      const country = kind === 'country' ? target.id : kind === 'municipality' ? target.country : null;
      const palette = country && !noneWorld(s) ? nonePalette(noneScheme(s), entities, C, D3()) : null, key = palette?.keyOf(entities.get(country));
      const item = key ? palette.items.find(i => i.key === key) : null;
      body = item ? '<p class="popup-split"><span><i style="background:' + item.colour + '"></i>' + esc(item.label) + '</span></p>' : '';
    }
    else if (!target.row) body = '<p class="popup-note">' + esc(target.note || 'No released value here.') + '</p>';
    else if (s.style === 'bivariate') {
      const x = pairOf(s.pairX), y = pairOf(s.pairY);
      body = '<p class="popup-label">' + esc(cap(x.title)) + ', mean</p><p class="popup-value">' + esc(popupWithUnit(target.row.extra?.x, pairSpec(x.id, C, s.level), C)) + '</p>' +
        '<p class="popup-label">' + esc(cap(y.title)) + ', mean</p><p class="popup-value">' + esc(popupWithUnit(stats.mean, spec, C)) + '</p>';
    } else if (s.style === 'composition') {
      // The total, then each part's share of it.
      const split = pieSplit(s.split), wedges = rowWedges(target.row, s);
      body = '<p class="popup-label">' + esc(split.title) + ', mean</p><p class="popup-value">' + esc(popupWithUnit(stats.mean, spec, C)) + ' <small>in all</small></p>' +
        '<p class="popup-split">' + split.parts.map((p, i) => '<span><i style="background:' + p.colour + '"></i>' + esc(p.label) + ' <b>' +
          esc(wedges ? popupNumber((wedges.find(w => w.index === i)?.share || 0) * 100, 'pct', C) + '%' : '–') + '</b></span>').join('') + '</p>';
    }
    else body = '<p class="popup-label">' + esc(C.output(s.output).label) + ', mean</p><p class="popup-value">' + esc(popupWithUnit(stats.mean, spec, C)) + '</p>' + statsTable(stats, spec, C);
    let hint = !pinnedView ? hintFor(kind, s.level) : '';
    if (cmp && !pinnedView) hint = cmp.hint(target, hint);
    // A pinned municipality or country shows facts about the place; only
    // countries and regions link to their profile.
    const facts = pinnedView && hasFacts(target) ? '<div class="popup-facts" id="map-popup-facts">' + placeFacts(placeOf(target, null, entities), C) + '</div>' : '';
    const profile = kind === 'country' || (kind === 'group' && groupsById.has(target.id)) ? '<button type="button" class="popup-profile" data-profile="' + esc(target.id) + '">' + (kind === 'group' ? (C.incomeCode(groupsById.get(target.id)) ? 'Income group profile' : 'Region profile') : 'Country profile') + ' →</button>' : '';
    // Buttons first, so they stay in view above the facts.
    const actions = pinnedView ? '<div class="popup-actions">' + profile + '</div><div class="popup-charts" id="map-popup-charts"></div>' + facts : '';
    return (pinnedView ? '<button type="button" class="popup-close" aria-label="Close">×</button>' : '') +
      '<strong class="popup-name">' + esc(target.name) + (code ? ' <span>' + esc(code) + '</span>' : '') + '</strong>' +
      (kind === 'municipality' && target.area ? '<p class="popup-context">' + esc(target.area) + ', ' + esc(entities.get(target.country)?.name || '') + '</p>' : '') +
      (kind === 'group' && target.row?.scheme && target.row.scheme !== s.scheme ? '<p class="popup-context">' + esc(target.row.scheme === 'UN Subregion' ? 'UN subregion: the UN has no intermediate regions here' : target.row.scheme) + '</p>' : '') +
      body + (hint ? '<p class="popup-hint">' + esc(hint) + '</p>' : '') + actions;
  }
  // Facts about a pinned municipality or country, and the small charts for
  // plastic-emission outputs, from one fetch of the place's released means
  // (and its area, measured from the released boundaries).
  const hasFacts = target => target.kind === 'municipality' || target.kind === 'country';
  function placeOf(target, details, entities) {
    const municipal = target.kind === 'municipality', row = target.row, entity = entities.get(target.id);
    return {population: municipal ? row?.population : entity?.population, rural: municipal ? row?.rural_share : entity?.rural_share,
      settlement: municipal ? row?.urban_class_2 : null, area: details?.area, outputs: details?.outputs, loading: !details};
  }
  // One fetch per place, kept for the last 25 places: placeLoader(json)(target) -> Promise<{outputs, area}>.
  function placeLoader(json) {
    const placeCache = new Map();
    return function placeDetails(target) {
      const id = target.id;
      if (!placeCache.has(id)) {
        if (placeCache.size > 24) placeCache.delete(placeCache.keys().next().value);
        const means = target.kind === 'municipality'
          ? json('/api/municipal/unit?' + new URLSearchParams({id})).then(p => Object.fromEntries(Object.entries(p.row.values).map(([k, v]) => [k, v.mean])))
          : json('/api/profile?' + new URLSearchParams({entity: id})).then(p => Object.fromEntries(Object.entries(p.outputs).map(([k, v]) => [k, v.Mean])));
        // A missing area (no prepared boundaries) leaves the other facts in place.
        const area = hasFacts(target) ? json('/api/municipal/area?' + new URLSearchParams({id})).then(p => p.area_km2, () => null) : null;
        placeCache.set(id, Promise.all([means, area]).then(([outputs, km2]) => ({outputs, area: km2}))
          .catch(error => { placeCache.delete(id); throw error; }));
      }
      return placeCache.get(id);
    };
  }

  // ---------- place facts (pinned popup) ----------
  // Shares show one decimal place in the popup; a small share never shows as 0.
  const oneDp = new Intl.NumberFormat('en-GB', {minimumFractionDigits: 1, maximumFractionDigits: 1});
  function popupNumber(value, kind, C) {
    if (kind !== 'pct' || !finite(value) || value === 0) return C.format(value, kind);
    return Math.abs(value) < .05 ? '< 0.1' : oneDp.format(value);
  }
  function popupWithUnit(value, spec, C) {
    if (spec?.kind !== 'pct') return C.withUnit(value, spec);
    const text = popupNumber(value, 'pct', C);
    return text === 'Unavailable' ? text : text + '%';
  }
  // Three significant figures: the prepared boundaries are simplified for
  // display, so areas are not given more precisely than that.
  function sig3(value) {
    if (!finite(value)) return 'Unavailable';
    if (value === 0) return '0';
    return value.toLocaleString('en-GB', {maximumSignificantDigits: 3});
  }
  // Degree of Urbanisation classes of the unit (UN Statistical Commission
  // method), as the release codes them.
  const SETTLEMENT = {30: 'City', 23: 'Dense town', 22: 'Semi-dense town', 21: 'Suburban or peri-urban area',
    13: 'Village', 12: 'Dispersed rural area', 11: 'Mostly uninhabited area'};
  // `place`: population and rural share (0–1) are known at once; the settlement
  // class for municipalities only; `area` (km²), `outputs` (released means by
  // output ID) and `loading` arrive with the details. Returns HTML.
  function placeFacts(place, C, charts) {
    const o = place.outputs || {}, pop = place.population, loading = place.loading;
    const wait = text => loading ? '…' : text;
    const share = v => finite(v) ? popupNumber(v, 'pct', C) + '%' : wait('Unavailable');
    const mass = v => finite(v) ? C.format(v, 'mass') + ' <span>t/year</span>' : wait('Unavailable');
    const rate = (v, unit) => finite(v) ? C.format(v, 'rate') + ' ' + unit : '';
    const area = place.area, density = finite(area) && area > 0 && finite(pop) ? pop / area : null;
    const settled = [SETTLEMENT[place.settlement], finite(place.rural) ? popupNumber(place.rural * 100, 'pct', C) + '% rural' : ''].filter(Boolean).join(' · ');
    const cells = [
      ['Population', finite(pop) ? Math.round(pop).toLocaleString('en-GB') : 'Unavailable', settled],
      ['Area', finite(area) ? sig3(area) + ' km²' : wait('Unavailable'), finite(density) ? (density < 10 ? oneDp.format(density) : Math.round(density).toLocaleString('en-GB')) + ' people/km²' : ''],
      ['Waste generated', mass(o.wg), rate(o.wg_per_cap, 'kg/person/day')],
      ['Collection coverage', share(o.col_cov_pct_gen_exc_lit), ''],
      ['Open burned', share(o.open_burn_MSW_pct_gen), finite(o.open_burn_MSW) ? C.format(o.open_burn_MSW, 'mass') + ' t/year' : ''],
      ['Waste pickers', finite(o.WP_no) ? C.format(o.WP_no, 'people') : wait('Unavailable'), finite(o.recy_inform_pct_recy) ? 'Informal: ' + popupNumber(o.recy_inform_pct_recy, 'pct', C) + '% of recycling' : ''],
      ['Plastic waste generated', mass(o.pwg), rate(o.pwg_per_cap, 'kg/person/day')],
      ['Plastic emissions', mass(o.plas_em), rate(o.plas_em_per_cap, 'kg/person/year')],
    ];
    // Values are formatted numbers with at most a <span> unit; labels and
    // notes are escaped.
    return '<dl class="popup-kv">' + cells.map(([label, value, sub]) => '<div><dt>' + esc(label) + '</dt><dd>' +
      value + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</dd></div>').join('') + '</dl>' +
      (charts && place.outputs ? charts.wasteFates(o) : '');
  }

  // ---------- full screen (the Maps tab and the globe, globe-explore.js) ----------
  // Full screen (Ed, 6 Dec 2026: the four-corners button never made the map full screen; it was Zoom to the selected
  // place, which now has a target for its icon). The map's column (title, Detail, the map, its key and Save bar) covers
  // the window, over the menu, the left pane and the footer. Where the browser has its own full screen (desktops, iPads)
  // the page asks for it too, so the browser's bars go as well; Safari on an iPhone gives that only to videos, so there
  // the column fills the window under Safari's bars. The button turns into Exit full screen; the browser's own way out,
  // Escape and leaving the tab end it too.
  const FULL_ICONS = {enter: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>', exit: '<path d="M9 4v5H4M15 4v5h5M15 20v-5h5M9 20v-5H4"/>'};
  let fullNow = null;
  function fullView({button, box, onChange}) {
    if (!button || !box || typeof document === 'undefined') return null;
    // The map and the globe share the button (mapglobe.js): one control, which tells each of them.
    if (button.spotFull) { button.spotFull.listen(onChange); return button.spotFull; }
    const told = [onChange];
    const root = document.documentElement;
    const browserFull = () => document.fullscreenElement || document.webkitFullscreenElement || null;
    const ask = root.requestFullscreen || root.webkitRequestFullscreen, leave = document.exitFullscreen || document.webkitExitFullscreen;
    const canAsk = () => !!ask && (document.fullscreenEnabled || document.webkitFullscreenEnabled) === true;
    let on = false, asked = false;
    function show() {
      const label = on ? 'Exit full screen' : 'Full screen';
      button.setAttribute('aria-label', label); button.title = label;
      const icon = button.querySelector('svg'); if (icon) icon.innerHTML = on ? FULL_ICONS.exit : FULL_ICONS.enter;
    }
    function set(next) {
      if (next === on) return;
      on = next; fullNow = on ? control : fullNow === control ? null : fullNow;
      box.classList.toggle('is-full', on); root.classList.toggle('has-full-map', on);
      show(); for (const f of told) f?.(on);
    }
    function enter() {
      set(true);
      // A refusal (or a browser that only says yes to videos) leaves the column filling the window.
      if (canAsk() && !browserFull()) { asked = true; try { ask.call(root)?.catch?.(() => { asked = false; }); } catch (error) { asked = false; } }
    }
    function exit() {
      set(false);
      if (asked && browserFull() && leave) { try { leave.call(document)?.catch?.(() => {}); } catch (error) {} }
      asked = false;
    }
    const control = {enter, exit, toggle: () => (on ? exit() : enter()), get on() { return on; }, listen: f => told.push(f)};
    button.spotFull = control;
    button.addEventListener('click', control.toggle);
    // The browser's own way out (its Escape, its X, a swipe) ends ours too. Safari on an iPad leaves its full screen
    // when you type (it guards against fake pages); typing in Search keeps the column filling the window.
    const typing = () => { const el = document.activeElement; return !!el && box.contains?.(el) && !!el.matches?.('input, select, textarea'); };
    const changed = () => { if (on && asked && !browserFull()) { asked = false; if (!typing()) exit(); } };
    document.addEventListener('fullscreenchange', changed); document.addEventListener('webkitfullscreenchange', changed);
    // Escape, where the browser's own full screen has not taken it: only once nothing else on the map is open, as
    // Escape closes those first. (Captured before their own handlers close them.)
    document.addEventListener('keydown', event => {
      if (!on || event.key !== 'Escape' || browserFull()) return;
      if (event.target.closest?.('input, select, textarea') || document.querySelector('dialog[open], .spot-share:not([hidden])')) return;
      if (box.querySelector('.map-popover:not([hidden]), .cmp-tray:not([hidden])') || box.classList.contains('is-comparing')) return;
      exit();
    }, true);
    show();
    return control;
  }
  // Leaving the map (another tab) ends full screen.
  function leaveFull() { fullNow?.exit(); }

  const api = {WORLD, SCHEME_FIELDS, landBoxes, landBorders, countriesInView, nearNote,
    STYLES, SYMBOL_SIZE, STYLE_PICS, STYLE_DEFAULTS, PIE_SPLITS, SPLIT_FOR, PAIRS, pieSplit, pairOf, pairSpec, pieUnits, outputFits, styleSpec, styleOutput, setStyle, fitStyle, styleKey,
    styleMeasures, styleCaption,
    styleExtraMetrics, styleExtra, styleBounds, SHARED, sharedState, takeState, bivariateColour, rowWedges, drawPie, styleTitle, styleMarkup, wireStyle, renderStyle, searchMatches, searchMarkup, circleKey,
    INCOME_SCHEME, WORLD_SCHEME, detailOf, detailMove, incomeColour, symbolColour, incomeSwatches,
    GROUPING_NAMES, noneDrawn, noneWorld, noneScheme, nonePalette, noneColour, noneUnit, noneTitle, noneTable, shadesOf,
    BIVARIATE, DEBRIS, BURNED, MUNICIPAL_BASE, MUNICIPAL_MISSING, popupMarkup, statsTable, placeOf, hasFacts, placeLoader, legendParts, groupFor, stepFor, hintFor, create, fitBounds, fitClear, worldHeight, cameraOf, transformFor, invert, viewMercator, worldBoxes, inPolygon, boundsOf, scaleFor, worldScale, valueColour, symbolRadius, markerScale, municipalMarks, zoomGrowth, pieWedges, markAt, thirds, classIndex, memberIndex, entityAnchors, stripSVG, placeFacts, popupWithUnit, popupNumber, sig3, SETTLEMENT, fullView, leaveFull};
  if (typeof window !== 'undefined') window.SPOTMap = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
