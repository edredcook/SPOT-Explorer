'use strict';
// Map style (Ed, 6 Dec 2026): pick a style, then its own choices from lists that suit it. Pies split a released total
// into released parts that add up to it; two measures compare two rates or shares; circles draw totals only. The key,
// title and help line follow the style, and Search opens on every country A to Z in place of Go to.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const map = require(path.join(root, 'web/map.js'));
const C = require(path.join(root, 'web/catalog.js'));
const data = JSON.parse(fs.readFileSync(path.join(root, 'data/results.json'), 'utf8'));
const municipal = JSON.parse(fs.readFileSync(path.join(root, 'data/municipal/manifest.json'), 'utf8'));
const released = new Set(data.metrics.filter(m => m.family === 'outputs').map(m => m.id));
const releasedMunicipal = new Set(municipal.metric_ids);
const state = extra => ({level: 'national', scheme: 'UN Region', output: C.DEFAULT.output, unit: C.DEFAULT.unit, ...map.STYLE_DEFAULTS, size: map.SYMBOL_SIZE.start, extra: {}, ...extra});

test('pie wedges start at 12 o\'clock, keep the parts in order and close the circle', () => {
  const colours = ['a', 'b', 'c'], w = map.pieWedges([1, 0, 3], colours);
  assert.deepEqual(w.map(x => x.colour), ['a', 'c']);
  assert.deepEqual(w.map(x => x.index), [0, 2]);
  assert.equal(w[0].start, -Math.PI / 2);
  assert.ok(Math.abs(w[0].end - w[0].start - Math.PI / 2) < 1e-12);
  assert.equal(w[1].start, w[0].end);
  assert.equal(w[1].end, -Math.PI / 2 + 2 * Math.PI);
  assert.ok(Math.abs(w.reduce((sum, x) => sum + x.share, 0) - 1) < 1e-12);
  assert.deepEqual(map.pieWedges([0, 2], ['d', 'b']).map(x => x.colour), ['b']);
  // A rounding residual below zero counts as zero; a real negative or a missing part has no pie.
  assert.deepEqual(map.pieWedges([5, -1e-9], ['a', 'b']).map(x => x.colour), ['a']);
  for (const bad of [[null, 1], [1, NaN], [-1, 2], [0, 0], [], null]) assert.equal(map.pieWedges(bad, colours), null);
});

test('each pie splits a released total into released parts that add up to it, for countries and municipalities', () => {
  for (const split of map.PIE_SPLITS) {
    const s = state({style: 'composition', split: split.id});
    for (const level of ['regional', 'national', 'municipal']) {
      const units = map.pieUnits(s, C, level);
      assert.ok(units.length, split.id + ' ' + level);
      assert.ok(units.every(u => u.kind !== 'pct' && u.available), split.id);
    }
    for (const part of split.parts) {
      assert.ok(released.has(part.metric), part.metric);
      assert.ok(releasedMunicipal.has(part.metric), part.metric + ' (municipal)');
      assert.match(part.colour, /^#[0-9A-F]{6}$/i);
    }
    assert.equal(new Set(split.parts.map(p => p.colour)).size, split.parts.length, split.id + ' colours');
    const total = C.unitsFor(split.output, 'national').find(u => u.unit === 'mass' || u.unit === 'people');
    const shares = split.parts.every(p => /_pct_gen$/.test(p.metric));
    let checked = 0;
    for (const [id, row] of Object.entries(data.national)) {
      const parts = split.parts.map(p => row.outputs[p.metric]?.Mean), whole = shares ? 100 : row.outputs[total.metric.id]?.Mean;
      if (!parts.every(Number.isFinite) || !(whole > 0)) continue;
      checked++;
      const sum = parts.reduce((a, b) => a + b, 0);
      assert.ok(Math.abs(sum - whole) <= 1e-9 * whole, `${split.id} ${id}: ${sum} vs ${whole}`);
    }
    assert.ok(checked > 150, split.id + ' checked ' + checked);
  }
});

test('pies open on the split that matches the output, and every output has one', () => {
  for (const group of C.GROUPS) for (const output of group.outputs) {
    if (group.id === 'air' || output.id === 'pickers' || output.id === 'no_collection') continue;
    assert.ok(map.PIE_SPLITS.some(p => p.id === map.SPLIT_FOR[output.id]), output.id);
  }
  const s = state({output: 'uncol_em'});
  map.setStyle(s, 'composition', C);
  assert.equal(s.split, 'em_source');
  assert.equal(map.styleSpec(s, C).metric.id, 'plas_em');
  const people = state({output: 'exposed_formal', unit: 'people'});
  map.setStyle(people, 'composition', C);
  assert.equal(people.split, 'exposed');
  assert.equal(map.styleSpec(people, C).metric.id, 'exp_ob');
  // Per person, as the output was.
  const pp = state({output: 'plas_em', unit: 'per_person'});
  map.setStyle(pp, 'composition', C);
  assert.equal(map.styleSpec(pp, C).metric.id, 'plas_em_per_cap');
});

test('two measures offer released rates and shares only, the same at every level', () => {
  assert.equal(new Set(map.PAIRS.map(p => p.id)).size, map.PAIRS.length);
  for (const pair of map.PAIRS) for (const level of ['regional', 'national', 'municipal']) {
    const spec = map.pairSpec(pair.id, C, level);
    assert.ok(spec, pair.id + ' ' + level);
    assert.ok(spec.kind === 'pct' || spec.kind === 'rate', pair.id);
    assert.ok(!spec.calculated, pair.id + ' is released');
    assert.ok(released.has(spec.metric.id) && releasedMunicipal.has(spec.metric.id), pair.id);
  }
  const s = state({style: 'bivariate'});
  assert.equal(map.styleSpec(s, C).metric.id, 'plas_em_per_cap');
  assert.deepEqual(map.styleExtraMetrics(s, C), ['col_cov_pct_gen_exc_lit']);
  assert.equal(map.styleTitle(s, C), 'Collection coverage and plastic emissions per person');
  // An output that is one of the measures goes Up when the style is picked.
  const other = state({output: 'burned', unit: 'per_person'});
  map.setStyle(other, 'bivariate', C);
  assert.equal(other.pairY, 'burned_pc');
});

test('circles draw totals only and keep the output where it has one', () => {
  for (const level of ['regional', 'national', 'municipal']) for (const group of C.GROUPS) for (const output of group.outputs) {
    const spec = map.styleSpec(state({level, style: 'symbols', output: output.id, unit: 'pct_gen'}), C);
    if (spec) assert.notEqual(spec.kind, 'pct', output.id);
  }
  const coverage = state({output: 'coverage', unit: 'pct_gen'});
  map.setStyle(coverage, 'symbols', C);
  assert.equal(coverage.output, 'coverage');
  assert.equal(map.styleSpec(coverage, C).unit, 'mass');
  // Back to coloured areas, the share comes back.
  map.setStyle(coverage, 'choropleth', C);
  assert.equal(map.styleSpec(coverage, C).unit, 'pct_gen');
  const sdg = state({output: 'sdg', unit: 'pct_gen'});
  map.setStyle(sdg, 'symbols', C);
  assert.equal(sdg.output, 'plas_em');
  // At Municipalities the collected mass is not released, so circles give way to plastic emissions, and say why.
  const muni = state({level: 'municipal', style: 'symbols', output: 'coverage'});
  assert.match(map.fitStyle(muni, C), /only shares for municipalities/);
  assert.equal(muni.output, 'plas_em');
  const air = state({level: 'municipal', output: 'co2'});
  assert.match(map.fitStyle(air, C), /countries and regions only/);
  assert.equal(map.fitStyle(state({level: 'municipal', style: 'bivariate', output: 'co2'}), C), '');
});

test('the pane shows only the chosen style\'s own choices, with no help lines', () => {
  const ids = html => [...html.matchAll(/<select id="([^"]+)"/g)].map(m => m[1]);
  const pane = s => map.styleMarkup(s, C);
  assert.deepEqual(ids(pane(state())), ['map-output', 'map-unit']);
  assert.deepEqual(ids(pane(state({style: 'symbols'}))), ['map-output', 'map-unit']);
  assert.deepEqual(ids(pane(state({style: 'composition'}))), ['map-split', 'map-pie-unit']);
  assert.deepEqual(ids(pane(state({style: 'bivariate'}))), ['map-across', 'map-up']);
  for (const style of Object.keys(map.STYLES)) {
    const html = pane(state({style}));
    // No line under the styles or under the menus (Ed, 6 Dec 2026): the key and the menus say it.
    assert.doesNotMatch(html, /map-style-help|map-style-note|<small>/, style);
    assert.equal((html.match(/<label class="map-style-tile/g) || []).length, 4);
    assert.ok(!html.includes(' disabled><svg'), 'no style is greyed out');
    assert.equal(/id="map-symbol-size"/.test(html), style === 'symbols' || style === 'composition', style);
    // The size slider: the old smallest setting (0.5) is now the middle and the start, with far less room above it.
    if (style === 'symbols' || style === 'composition') assert.match(html, /id="map-symbol-size" min="0.2" max="0.8" step="0.05" value="0.5"/);
  }
  // Circles offer no shares: share-only outputs and % units are disabled and say why.
  const circles = pane(state({style: 'symbols', output: 'coverage'}));
  assert.match(circles, /value="sdg" disabled>Managed in controlled facilities \(SDG 11\.6\.1\) \(shares only\)/);
  assert.match(circles, /value="pct_gen" disabled>% of MSW generated, excluding litter \(not for circles\)/);
  // Each measure can't also be the other one.
  const two = pane(state({style: 'bivariate'}));
  assert.match(two, /value="em_pc" disabled>Plastic emissions \(already Up\)/);
  assert.match(two, /value="coverage" disabled>Collection coverage \(already Across\)/);
  assert.match(two, /id="map-swap"/);
  // Pies of people have one size unit.
  assert.match(pane(state({style: 'composition', split: 'exposed'})), /<select id="map-pie-unit" disabled><option value="people" selected>People<\/option>/);
});

test('extras carry each pie\'s parts and the Across measure, and two measures split each into thirds', () => {
  const s = state({style: 'composition', split: 'pwg_type'});
  assert.deepEqual(map.styleExtraMetrics(s, C), ['rigid_pwg', 'flex_pwg']);
  const means = new Map([['rigid_pwg', new Map([['A', 3]])], ['flex_pwg', new Map([['A', 1]])]]);
  assert.deepEqual(map.styleExtra(s, C, {id: 'A'}, means), {parts: [3, 1]});
  assert.deepEqual(map.rowWedges({extra: {parts: [3, 1]}}, s).map(w => w.colour), ['#698DBF', '#C9B1D5']);
  const two = state({style: 'bivariate'});
  const rows = [10, 20, 30, 40, 50, 60].map((x, i) => ({id: String(i), stats: {mean: 60 - x}, extra: {x}}));
  two.extra = map.styleBounds(two, rows);
  assert.equal(map.bivariateColour(rows[0], two.extra), map.BIVARIATE[2][0]);
  assert.equal(map.bivariateColour(rows[5], two.extra), map.BIVARIATE[0][2]);
  assert.equal(map.bivariateColour({stats: {mean: 1}, extra: {x: null}}, two.extra), null);
  assert.notEqual(map.styleKey(two), map.styleKey({...two, pairX: 'recycling'}));
});

test('the key names both measures on their own axes, and the pies\' parts', () => {
  const two = state({style: 'bivariate', pairX: 'recycling', pairY: 'burned_pc'});
  two.spec = map.styleSpec(two, C); two.extra = {xBounds: [5, 12], yBounds: [.2, 5]};
  const key = map.legendParts(two, C, () => '#000');
  assert.equal(key.title, 'Thirds of the countries shown');
  assert.match(key.body, /↑ Open burned plastic per person, kg\/person\/year/);
  assert.match(key.body, /Waste collected for recycling →<br>% of MSW generated/);
  assert.match(key.body, /≤ 5%/);
  // No line on how to read it and no corner guide beside the grid (Ed, 6 Dec 2026: it repeats the grid).
  assert.equal(key.sub, '');
  assert.doesNotMatch(key.body, /bv-read|High on both|Low on both/);
  const pies = state({style: 'composition', split: 'msw_fate'});
  pies.spec = map.styleSpec(pies, C); pies.symbolMax = 1e8; pies.symbolWidth = 900;
  const pieKey = map.legendParts(pies, C, () => '#000');
  for (const p of map.pieSplit('msw_fate').parts) assert.ok(pieKey.body.includes(p.label), p.label);
  assert.match(pieKey.body, /class="legend-sizes"/);
  assert.match(pieKey.body, /100m t.*10m t.*1m t/);
  // Nor for circles and pies: no "Mean · pie area shows the total" line, and no note on their size on screen.
  assert.equal(pieKey.sub, '');
  const circles = state({style: 'symbols'});
  circles.spec = map.styleSpec(circles, C); circles.symbolMax = 1e8; circles.symbolWidth = 900;
  const circleKey = map.legendParts(circles, C, () => '#000');
  assert.equal(circleKey.sub, '');
  assert.doesNotMatch(pieKey.body + circleKey.body, /keep their size on screen/);
  assert.equal(map.styleTitle(pies, C), 'Where municipal solid waste goes');
});

test('the popup gives both measures, or the total and each part\'s share', () => {
  const ctx = s => ({s, C, cmp: null, entities: new Map(), groupsById: new Map()});
  const two = state({style: 'bivariate'}); two.spec = map.styleSpec(two, C);
  const html = map.popupMarkup({kind: 'group', id: 'g', name: 'G', row: {extra: {x: 64.25}}, stats: {mean: 2.5}}, false, ctx(two));
  assert.match(html, /Collection coverage, mean<\/p><p class="popup-value">64\.3%/);
  assert.match(html, /Plastic emissions per person, mean<\/p><p class="popup-value">2\.50 kg\/person\/year/);
  const pies = state({style: 'composition'}); pies.spec = map.styleSpec(pies, C);
  const card = map.popupMarkup({kind: 'group', id: 'g', name: 'G', row: {extra: {parts: [1, 3]}}, stats: {mean: 4}}, false, ctx(pies));
  assert.match(card, /4 t <small>in all<\/small>/);
  assert.match(card, /Released as debris <b>25\.0%<\/b>/);
  assert.match(card, /Open burned <b>75\.0%<\/b>/);
});

test('Search opens on every country and territory, A to Z, in place of Go to', () => {
  const entities = new Map(data.entities.map(e => [e.id, e])), groups = new Map(data.groups.map(g => [g.id, g]));
  const all = map.searchMatches('', entities, groups, C);
  assert.equal(all.length, entities.size);
  assert.deepEqual(all.map(r => r.name), [...all.map(r => r.name)].sort((a, b) => a.localeCompare(b, 'en')));
  const html = map.searchMarkup(all, '', entities);
  assert.match(html, /All countries and territories, A to Z/);
  assert.match(html, /<li class="map-search-letter" aria-hidden="true">Z<\/li>/);
  assert.equal((html.match(/<button /g) || []).length, entities.size);
  // Typing narrows the list (from one letter) and adds regions.
  const typed = map.searchMatches('afr', entities, groups, C);
  assert.ok(typed.some(r => r.kind === 'group') && typed.length <= 10);
  assert.ok(!map.searchMarkup(typed, 'afr', entities).includes('A to Z'));
  assert.match(map.searchMarkup([], 'zzz', entities), /No matches/);
});

test('a saved map holds each measure drawn and says what they are', () => {
  const plain = state({spec: null});
  assert.deepEqual(map.styleMeasures(plain, C).map(m => [m.name, m.metric.id]), [['Plastic emissions', 'plas_em']]);
  assert.equal(map.styleCaption(plain, C), 'Means: mass (t/year)');
  assert.equal(map.styleCaption(state({style: 'symbols'}), C), 'Means: mass (t/year); circle area shows the value');
  // pies: the total, then every part, each a released output with its unit
  const pies = state({style: 'composition', split: 'msw_fate'});
  const measures = map.styleMeasures(pies, C);
  assert.deepEqual(measures.map(m => m.metric.id), ['wg', ...map.pieSplit('msw_fate').parts.map(p => p.metric)]);
  assert.ok(measures.slice(1).every(m => C.unitLabel(m.spec) === '% of MSW generated' && released.has(m.metric.id)));
  assert.match(map.styleCaption(pies, C), /^Means\. Pie area: MSW generated \(t\/year\); slices: collected for recycling, composting or AD, .*, emitted during collection$/);
  const people = state({style: 'composition', split: 'exposed', pieUnit: 'people'});
  assert.ok(map.styleMeasures(people, C).every(m => m.spec.kind === 'people'));
  assert.match(map.styleCaption(people, C), /^Means\. Pie area: people exposed to open burning of plastic; slices: near burning/);
  // two measures: Across, then Up
  const two = state({style: 'bivariate'});
  assert.deepEqual(map.styleMeasures(two, C).map(m => m.name), ['Collection coverage', 'Plastic emissions']);
  assert.equal(map.styleCaption(two, C), 'Means. Across: collection coverage (% of MSW generated, excluding litter); up: plastic emissions per person (kg/person/year); colours by thirds of the places shown');
  // the Save bar reads them from the Maps view, not from menus that come and go with the style
  const save = fs.readFileSync(path.join(root, 'web/save.js'), 'utf8');
  assert.ok(!/#map-(unit|output|place)/.test(save));
  assert.match(save, /window\.SPOTMap\?\.view\?\.saved\(\)/);
});
