'use strict';
// The Maps tab's two settings: Detail (what the colours show) and the place
// (where you are). A click goes to a place and never changes Detail.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const map = require(path.join(root, 'web/map.js'));
const data = JSON.parse(fs.readFileSync(path.join(root, 'data/results.json'), 'utf8'));
const entity = id => data.entities.find(e => e.id === id);

test('the trail finds a country\'s group in the grouping shown', () => {
  assert.equal(map.groupFor(entity('KEN'), 'UN Region', data.groups).name, 'Africa');
  assert.equal(map.groupFor(entity('KEN'), 'UN Subregion', data.groups).name, 'Sub-Saharan Africa');
  assert.equal(map.groupFor(entity('KEN'), 'UN Intermediate region', data.groups).name, 'Eastern Africa');
  assert.equal(map.groupFor(entity('KEN'), 'Income category', data.groups).id, 'income-category:lmc');
  // No group of its own in the whole-world grouping.
  assert.equal(map.groupFor(entity('KEN'), 'World', data.groups), null);
});

test('a country outside any intermediate region is placed in its subregion', () => {
  assert.equal(entity('IND').intermediate_region, 'NA');
  const group = map.groupFor(entity('IND'), 'UN Intermediate region', data.groups);
  assert.equal(group.scheme, 'UN Subregion');
  assert.equal(group.name, 'Southern Asia');
});

test('every grouping but the world names each country\'s group by an entity field', () => {
  const schemes = new Set(data.groups.map(g => g.scheme));
  schemes.delete('World');
  for (const scheme of schemes) {
    const field = map.SCHEME_FIELDS[scheme];
    assert.ok(field, scheme);
    const names = new Set(data.groups.filter(g => g.scheme === scheme).map(g => g.name));
    for (const e of data.entities) assert.ok(e[field] === 'NA' || names.has(e[field]), `${e.id} ${scheme} ${e[field]}`);
  }
  // The server's list of groupings and fields (site_api.SCHEMES) agrees.
  const server = fs.readFileSync(path.join(root, 'site_api.py'), 'utf8');
  for (const [scheme, field] of Object.entries(map.SCHEME_FIELDS)) assert.ok(server.includes(`'${scheme}': '${field}'`), scheme);
});

test('a place card offers one step finer, and only as a choice', () => {
  assert.equal(map.stepFor('group', 'regional', true), 'Show its countries');
  assert.equal(map.stepFor('country', 'national', true), 'Show its municipalities');
  // Already at municipal detail, or an output with no municipal release: no step.
  assert.equal(map.stepFor('country', 'municipal', true), '');
  assert.equal(map.stepFor('country', 'national', false), '');
  // A group seen at Countries detail is already showing its countries.
  assert.equal(map.stepFor('group', 'national', true), '');
  assert.equal(map.stepFor('municipality', 'municipal', true), '');
});

test('a hover never promises that a click changes the detail', () => {
  for (const level of ['regional', 'national']) {
    for (const kind of ['group', 'country']) assert.equal(map.hintFor(kind, level), 'Click to zoom to it');
  }
  // At municipal detail, clicking another country is how you get its municipalities.
  assert.equal(map.hintFor('country', 'municipal'), 'Click to see its municipalities');
  assert.equal(map.hintFor('municipality', 'municipal'), 'Click to pin details');
  assert.equal(map.hintFor('none', 'national'), '');
});

test('the map code no longer falls back to another tab\'s country or to India', () => {
  const source = fs.readFileSync(path.join(root, 'web/map.js'), 'utf8');
  assert.ok(!source.includes('getEntity'), 'municipal detail must not borrow the country chosen on another tab');
  assert.ok(!/'IND'/.test(source), 'no default country for municipal detail');
});

// Income groups have their own Detail tab beside Regions, as they are not regions (Ed, 6 Dec 2026).
const C = require(path.join(root, 'web/catalog.js'));
const html = name => fs.readFileSync(path.join(root, 'web', name), 'utf8');

test('Detail has World first and an Income groups tab beside Regions, and Grouping lists neither', () => {
  // the globe shares the Maps tab's Detail and Grouping (mapglobe.js, 16 Dec 2026)
  for (const page of ['index.html']) {
    const detail = html(page).match(/<div id="map-resolution"[\s\S]*?<\/div>/)[0];
    assert.deepEqual([...detail.matchAll(/data-level="([a-z]+)"[^>]*>([^<]+)</g)].map(m => [m[1], m[2]]),
      [['world', 'World'], ['regional', 'Regions'], ['income', 'Income groups'], ['national', 'Countries'], ['municipal', 'Municipalities']], page);
    const grouping = html(page).match(/<select id="map-grouping">[\s\S]*?<\/select>/)[0];
    assert.ok(!grouping.includes('Income category'), page);
    assert.ok(!grouping.includes('<option>World</option>'), page);
  }
});

// World can be chosen, as the whole world in one, and takes the map back to the whole world (Ed, 7 Dec 2026).
test('the World tab is the regional level with the World grouping, and leaving it restores the last regional grouping', () => {
  assert.equal(map.detailOf({level: 'regional', scheme: 'World'}), 'world');
  assert.deepEqual(map.detailMove({level: 'national', scheme: 'UN Region'}, 'world'), {level: 'regional', scheme: 'World'});
  assert.deepEqual(map.detailMove({level: 'regional', scheme: 'World', regionScheme: 'OECD region'}, 'regional'), {level: 'regional', scheme: 'OECD region'});
  assert.deepEqual(map.detailMove({level: 'regional', scheme: 'World'}, 'regional'), {level: 'regional', scheme: 'UN Region'});
  // Countries and Municipalities take the last regional grouping, so the trail names each country's region.
  assert.deepEqual(map.detailMove({level: 'regional', scheme: 'World', regionScheme: 'World Bank region'}, 'national'), {level: 'national', scheme: 'World Bank region'});
  assert.deepEqual(map.detailMove({level: 'regional', scheme: 'World'}, 'municipal'), {level: 'municipal', scheme: 'UN Region'});
  for (const file of ['map.js', 'globe-explore.js']) {
    const source = html(file);
    // Choosing World, even again, goes back to the whole world with nothing picked.
    assert.match(source, /if \(next\.level === s\.level && next\.scheme === s\.scheme\) \{ if \(world\) goWorld\(\); return; \}/, file);
    assert.match(source, /if \(world\) setPlace\(null\);/, file);
    // No lone, unclickable "World" in the trail at the whole world.
    assert.match(source, /nav\.hidden = items\.length < 2;/, file);
  }
});

test('the Income groups tab is the regional level with the income grouping', () => {
  assert.equal(map.detailOf({level: 'regional', scheme: 'Income category'}), 'income');
  assert.equal(map.detailOf({level: 'regional', scheme: 'UN Subregion'}), 'regional');
  assert.equal(map.detailOf({level: 'national', scheme: 'Income category'}), 'national');
  assert.deepEqual(map.detailMove({level: 'national', scheme: 'UN Region'}, 'income'), {level: 'regional', scheme: 'Income category'});
  // Regions goes back to the last regional grouping, or UN regions.
  assert.deepEqual(map.detailMove({level: 'regional', scheme: 'Income category', regionScheme: 'OECD region'}, 'regional'), {level: 'regional', scheme: 'OECD region'});
  assert.deepEqual(map.detailMove({level: 'national', scheme: 'Income category'}, 'regional'), {level: 'regional', scheme: 'UN Region'});
  assert.deepEqual(map.detailMove({level: 'regional', scheme: 'UN Subregion'}, 'regional'), {level: 'regional', scheme: 'UN Subregion'});
  // Countries and Municipalities keep the grouping, for the trail.
  assert.deepEqual(map.detailMove({level: 'regional', scheme: 'Income category'}, 'national'), {level: 'national', scheme: 'Income category'});
});

test('income groups take the Nature paper\'s colours on their own tab only', () => {
  assert.deepEqual(C.INCOME_COLOURS, {LIC: '#92D33F', LMC: '#677DC7', UMC: '#AE7DC5', HIC: '#F36181'});
  const row = {id: 'income-category:lmc', name: 'Lower middle income', scheme: 'Income category', stats: {mean: 3e7}};
  assert.equal(C.incomeCode(row), 'LMC');
  assert.equal(C.incomeCode({id: 'income-category:hic', name: 'HIC', scheme: 'Income category'}), 'HIC');
  assert.equal(C.incomeCode({id: 'un-region:africa', name: 'Africa', scheme: 'UN Region'}), null);
  assert.equal(map.incomeColour({level: 'regional', scheme: 'Income category'}, C, row), '#677DC7');
  assert.equal(map.incomeColour({level: 'national', scheme: 'Income category'}, C, row), null);
  assert.equal(map.symbolColour({level: 'regional', scheme: 'Income category'}, C, row), '#677DC7');
  assert.equal(map.symbolColour({level: 'regional', scheme: 'UN Region'}, C, {id: 'x', scheme: 'UN Region'}), C.BRAND.magenta);
  // The key lists the groups low to high, each with its colour, name and value.
  const rows = ['hic', 'lic', 'umc', 'lmc'].map((code, i) => ({id: 'income-category:' + code, name: C.INCOME[code.toUpperCase()], scheme: 'Income category', stats: {mean: (i + 1) * 1e6}}));
  const key = map.incomeSwatches({rows}, C, {kind: 'mass'});
  assert.deepEqual([...key.matchAll(/background:(#[0-9A-F]{6})"><\/i>([^<]+) <b>([^<]+)</g)].map(m => [m[1], m[2], m[3]]),
    [['#92D33F', 'Low income', '2m'], ['#677DC7', 'Lower middle income', '4m'], ['#AE7DC5', 'Upper middle income', '3m'], ['#F36181', 'High income', '1m']]);
});

// Colour shows None: the places in their groups' colours, no measure (Ed, 7 Dec 2026).
const d3 = require(path.join(root, 'web/vendor/d3.v7.9.0.min.js'));
globalThis.d3 = d3;
const entities = new Map(data.entities.map(e => [e.id, e]));
const ramp = d3.interpolateRgbBasis(C.RAMP);

test('with a measure, the Income groups tab shades each group by its value, as Regions does', () => {
  const rows = ['lic', 'lmc', 'umc', 'hic'].map((code, i) => ({id: 'income-category:' + code, name: code.toUpperCase(), scheme: 'Income category', stats: {mean: (i + 1) * 1e6}}));
  const s = {level: 'regional', scheme: 'Income category', style: 'choropleth', none: false, rows, spec: {kind: 'mass', label: 'Mass', suffix: 't/year', unit: 'mass'},
    scale: map.scaleFor(rows.map(r => r.stats.mean), 'mass')};
  const key = map.legendParts(s, C, ramp, entities);
  assert.match(key.body, /legend-gradient/);
  assert.doesNotMatch(key.body, /#92D33F/);
  // Circles keep the groups' colours: their size shows the measure.
  assert.equal(map.symbolColour(s, C, rows[0]), '#92D33F');
});

test('None colours regions and income groups by their own colours, and World not at all', () => {
  const none = scheme => ({level: 'regional', scheme, style: 'choropleth', none: true});
  const colour = (scheme, row) => map.noneColour(none(scheme), C, entities, d3, {row});
  assert.equal(colour('UN Region', {name: 'Africa', scheme: 'UN Region'}), C.REGION_COLOURS.Africa);
  assert.equal(colour('World Bank region', {name: 'South Asia', scheme: 'World Bank region'}), C.WB_COLOURS['South Asia']);
  assert.equal(colour('Income category', {id: 'income-category:lic', name: 'LIC', scheme: 'Income category'}), '#92D33F');
  assert.equal(colour('World', {name: 'World', scheme: 'World'}), null);
  assert.ok(map.noneWorld(none('World')));
  assert.equal(map.legendParts({...none('World'), spec: {kind: 'mass'}}, C, ramp, entities), null);
  assert.equal(map.noneTitle(none('World')), 'World');
  assert.equal(map.noneTitle(none('Income category')), 'Income groups');
  // The key lists the groups, each with its colour and name, and no values.
  const key = map.legendParts({...none('Income category'), spec: {kind: 'mass'}}, C, ramp, entities);
  assert.equal(key.title, 'Income groups');
  assert.deepEqual([...key.body.matchAll(/background:(#[0-9A-F]{6})"><\/i>([^<]+)</g)].map(m => [m[1], m[2]]),
    [['#92D33F', 'Low income'], ['#677DC7', 'Lower middle income'], ['#AE7DC5', 'Upper middle income'], ['#F36181', 'High income']]);
  // None is for coloured areas only.
  assert.ok(!map.noneDrawn({...none('UN Region'), style: 'symbols'}));
});

test('finer groupings take distinct shades of their continent\'s colour', () => {
  for (const scheme of ['UN Subregion', 'UN Intermediate region', 'OECD region']) {
    const palette = map.nonePalette(scheme, entities, C, d3), colours = palette.items.map(i => i.colour);
    assert.equal(new Set(colours).size, colours.length, scheme + ': one colour each');
    // Every country with a group in the grouping has a colour.
    for (const e of entities.values()) if (palette.keyOf(e)) assert.ok(palette.colour.has(palette.keyOf(e)), scheme + ' ' + e.id);
  }
  const sub = map.nonePalette('UN Subregion', entities, C, d3);
  const hue = c => d3.hcl(c).h, near = (a, b) => Math.abs(((a - b + 540) % 360) - 180) < 20;
  for (const name of ['Eastern Africa', 'Northern Africa', 'Sub-Saharan Africa']) if (sub.colour.has(name)) assert.ok(near(hue(sub.colour.get(name)), hue(C.REGION_COLOURS.Africa)), name);
  // On the intermediate regions' map, a subregion the UN does not split everywhere is drawn whole, Channel Islands and all.
  const mid = map.nonePalette('UN Intermediate region', entities, C, d3);
  assert.equal(mid.keyOf(entities.get('IND')), 'Southern Asia');
  assert.equal(mid.keyOf(entities.get('KEN')), 'Eastern Africa');
  assert.equal(mid.keyOf(entities.get('JEY')), 'Northern Europe');
  assert.ok(!mid.colour.has('Channel Islands'));
});

test('with None, countries take their group\'s colour and municipalities a shade of their country\'s', () => {
  const s = {level: 'national', scheme: 'Income category', style: 'choropleth', none: true};
  assert.equal(map.noneColour(s, C, entities, d3, {row: {id: 'KEN'}, country: 'KEN'}), '#677DC7');
  assert.equal(map.noneTitle(s), 'Countries by income group');
  // After World, countries follow the last regional grouping.
  const fromWorld = {...s, scheme: 'World', regionScheme: 'UN Region'};
  assert.equal(map.noneColour(fromWorld, C, entities, d3, {row: {id: 'KEN'}, country: 'KEN'}), C.REGION_COLOURS.Africa);
  const m = {...s, level: 'municipal', scheme: 'UN Region'}, base = d3.rgb(C.REGION_COLOURS.Africa);
  const shades = new Set(['KEN.1_1', 'KEN.2_1', 'KEN.3_1', 'KEN.4_1', 'KEN.5_1', 'KEN.6_1', 'KEN.7_1'].map(id => map.noneUnit(m, C, entities, d3, 'KEN', id).join()));
  assert.ok(shades.size > 1, 'neighbouring municipalities differ');
  for (const rgb of shades) { const [r, g, b] = rgb.split(',').map(Number); assert.ok(Math.abs(r - base.r) + Math.abs(g - base.g) + Math.abs(b - base.b) < 90, rgb); }
  assert.equal(map.noneTitle(m), 'Municipalities by UN region');
  // The saved data: every country with its group.
  const table = map.noneTable(s, C, entities);
  assert.equal(table.grouping, 'Income group');
  assert.deepEqual(table.rows.find(r => r.id === 'KEN'), {id: 'KEN', name: 'Kenya', group: 'Lower middle income'});
  assert.ok(!table.rows.some(r => r.id === 'ATA'));
});

test('Colour shows offers None first, which hides the unit and keeps the measure for later', () => {
  const s = {level: 'national', scheme: 'UN Region', output: 'plas_em', unit: 'mass', style: 'choropleth', split: 'em_fate', pieUnit: 'mass', pairX: 'coverage', pairY: 'em_pc', none: false};
  const markup = map.styleMarkup(s, C);
  assert.match(markup, /<select id="map-output"><option value="none">None<\/option><optgroup/);
  assert.match(markup, /id="map-unit"/);
  const off = map.styleMarkup({...s, none: true}, C);
  assert.match(off, /<option value="none" selected>None<\/option>/);
  assert.doesNotMatch(off, /value="plas_em" selected/);
  assert.doesNotMatch(off, /id="map-unit"/);
  assert.equal(map.styleTitle({...s, none: true}, C), 'Countries by UN region');
  assert.deepEqual(map.styleMeasures({...s, none: true}, C), []);
  // Circles have no None: choosing them shows the measure again.
  const t = {...s, none: true};
  map.setStyle(t, 'symbols', C);
  assert.equal(t.none, false);
  assert.equal(t.output, 'plas_em');
  assert.doesNotMatch(map.styleMarkup(t, C), /value="none"/);
});
