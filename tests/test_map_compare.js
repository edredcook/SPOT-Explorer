'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const compare = require(path.join(root, 'web/mapcompare.js'));
const d3 = require(path.join(root, 'web/vendor/d3.v7.9.0.min.js'));
const geometry = JSON.parse(fs.readFileSync(path.join(root, 'web/assets/world_boundaries.geojson'), 'utf8'));
const data = JSON.parse(fs.readFileSync(path.join(root, 'data/results.json'), 'utf8'));
const features = id => geometry.features.filter(f => f.properties?.spot_id === id);

test('the grid keeps two or three cards in a row, four as a square and six in two rows', () => {
  const wide = 1100, laptop = 840, phone = 358;
  assert.deepEqual([2, 3, 4, 5, 6].map(n => compare.columns(n, wide)), [2, 3, 4, 3, 3]);
  assert.deepEqual([2, 3, 4, 5, 6].map(n => compare.columns(n, laptop)), [2, 3, 2, 3, 3]);
  assert.deepEqual([2, 3, 4, 5, 6].map(n => compare.columns(n, phone)), [2, 2, 2, 2, 2]);
  assert.equal(compare.columns(3, 120), 1);
});

test('card figures read as words and keep a known zero apart from a missing value', () => {
  const [emissions, perPerson, waste, coverage] = compare.STATS;
  assert.equal(compare.formatStat(emissions, 9_420_000), '9.42 million t a year');
  assert.equal(compare.formatStat(emissions, 14_000_000), '14 million t a year');
  assert.equal(compare.formatStat(emissions, 46_694), '47 thousand t a year');
  assert.equal(compare.formatStat(emissions, 751), '751 t a year');
  assert.equal(compare.formatStat(perPerson, 6.63), '6.63 kg a year');
  assert.equal(compare.formatStat(perPerson, 17.24), '17.2 kg a year');
  assert.equal(compare.formatStat(waste, .986), '0.99 kg a day');
  assert.equal(compare.formatStat(coverage, 87.29), '87.3%');
  assert.equal(compare.formatStat(coverage, 0), '0%');
  assert.equal(compare.formatStat(coverage, null), 'Unavailable');
  assert.equal(compare.people(1.42e9), '1.42 billion people');
  assert.equal(compare.people(213e6), '213 million people');
});

test('every figure on a card is a released output for countries, groups and municipalities', () => {
  const national = Object.values(data.national)[0].outputs;
  for (const stat of compare.STATS) assert.ok(stat.id in national, stat.id);
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'data/municipal/manifest.json'), 'utf8'));
  for (const stat of compare.STATS) assert.ok(manifest.metric_ids.includes(stat.id), stat.id);
});

test('a comparison link keeps at most six places, each once', () => {
  assert.deepEqual(compare.parseList('IND, CHN,IND,,NGA'), ['IND', 'CHN', 'NGA']);
  assert.equal(compare.parseList('A,B,C,D,E,F,G,H').length, compare.MAX);
  assert.deepEqual(compare.parseList(null), []);
});

test('a card outline keeps the mainland and leaves far-off territories out', () => {
  const usa = compare.mainland(features('USA'), d3), fra = compare.mainland(features('FRA'), d3);
  const centres = g => g.coordinates.map(c => d3.geoCentroid({type: 'Polygon', coordinates: c}));
  // No Hawaii (about 155°W) in the United States' outline, no French Guiana in France's.
  assert.ok(centres(usa).every(([lon]) => lon > -150 || lon < -179), 'Hawaii dropped');
  assert.ok(centres(fra).every(([lon, lat]) => lat > 30), 'French Guiana dropped');
  assert.ok(centres(usa).some(([lon, lat]) => lon > -125 && lon < -67 && lat > 25 && lat < 49), 'the lower 48 stay');
  assert.equal(compare.mainland([], d3), null);
});

test('small outlines drop points closer than the gap but keep every shape closed', () => {
  const projection = d3.geoMercator().fitExtent([[6, 6], [294, 114]], {type: 'FeatureCollection', features: features('IND')});
  const full = d3.geoPath(projection)({type: 'FeatureCollection', features: features('IND')});
  const thin = compare.thinPath(d3, projection, .7)({type: 'FeatureCollection', features: features('IND')});
  assert.ok(thin.length < full.length / 2, `${thin.length} vs ${full.length}`);
  assert.equal((thin.match(/M/g) || []).length, (thin.match(/Z/g) || []).length);
});

// Countries in a group, by the entity field that names it (World Bank regions from the crosswalk).
const wb = JSON.parse(fs.readFileSync(path.join(root, 'data/world_bank_regions.json'), 'utf8'));
const wbName = Object.fromEntries(wb.regions.map(r => [r.code, r.name]));
const membersOf = (field, name) => data.entities.filter(e => (field === 'wb_region' ? wbName[wb.countries[e.id]] : e[field]) === name).map(e => e.id);
const groupFeatures = (field, name) => membersOf(field, name).flatMap(features);
const BOX = [310, 141], WORLD_SCALE = d3.geoMercator().fitExtent([[6, 6], [BOX[0] - 6, BOX[1] - 6]], {type: 'MultiPoint', coordinates: [[-179.9, -57], [179.9, 72]]}).scale();

test('a region card frames the region, not the world, and leaves far-off islands out', () => {
  const ssa = compare.focus(groupFeatures('wb_region', 'Sub-Saharan Africa'), d3);
  // The Prince Edward Islands (47°S) and Tristan da Cunha do not stretch the frame south of the Cape.
  assert.ok(ssa.south > -36 && ssa.south < -34, `south ${ssa.south}`);
  assert.ok(ssa.centre > 0 && ssa.centre < 40 && ssa.half < 45, `centre ${ssa.centre}, half ${ssa.half}`);
  const view = compare.regionView(groupFeatures('wb_region', 'Sub-Saharan Africa'), d3, ...BOX);
  assert.ok(view.zoomed && view.P.scale() > 2.2 * WORLD_SCALE, `zoom ${view.P.scale() / WORLD_SCALE}`);
  // Western Africa, say, comes out bigger still.
  assert.ok(compare.regionView(groupFeatures('intermediate_region', 'Western Africa'), d3, ...BOX).P.scale() > 6 * WORLD_SCALE);
});

test('a region across the date line stays in one piece, turned to its middle', () => {
  const eap = compare.focus(groupFeatures('wb_region', 'East Asia & Pacific'), d3);
  // From China and Mongolia to New Zealand and Fiji: centred in the western Pacific, not on 0°.
  assert.ok(eap.centre > 110 && eap.centre < 160, `centre ${eap.centre}`);
  assert.ok(eap.half < 70, `half ${eap.half}`);
  assert.ok(eap.south > -50 && eap.north < 56, `${eap.south} to ${eap.north}`);
  const view = compare.regionView(groupFeatures('wb_region', 'East Asia & Pacific'), d3, ...BOX);
  assert.ok(view.zoomed && view.P.scale() > 1.3 * WORLD_SCALE, `zoom ${view.P.scale() / WORLD_SCALE}`);
  // Japan and New Zealand are both in the frame, on the same side of the date line.
  for (const id of ['JPN', 'NZL']) {
    const [x, y] = view.P(d3.geoCentroid(compare.mainland(features(id), d3)));
    assert.ok(x > 0 && x < BOX[0] && y > 0 && y < BOX[1], `${id} at ${x}, ${y}`);
  }
});

test('a group spread round the world shows the whole world, and island regions get dots', () => {
  assert.equal(compare.regionView(groupFeatures('income', 'HIC'), d3, ...BOX).zoomed, false);
  const polynesia = groupFeatures('subregion', 'Polynesia'), view = compare.regionView(polynesia, d3, ...BOX);
  assert.ok(view.zoomed);
  assert.ok(compare.isles(polynesia, d3, view.P, ...BOX).length >= 5, 'a dot for each small island group');
  // Regions with land to see get no dots.
  const africa = groupFeatures('wb_region', 'Sub-Saharan Africa');
  assert.deepEqual(compare.isles(africa, d3, compare.regionView(africa, d3, ...BOX).P, ...BOX), []);
});

test('the context panel reads people and dollars as words', () => {
  assert.equal(compare.count(1.15e9), '1.15 billion');
  assert.equal(compare.count(253_727.5), '254 thousand');
  assert.equal(compare.count(undefined), 'Unavailable');
  assert.equal(compare.usd(2_724_001_478_305), 'US$2.72 trillion');
  assert.equal(compare.usd(14_996_414_166_715), 'US$15 trillion');
  assert.equal(compare.usd(598_586_817_817), 'US$599 billion');
  assert.equal(compare.usd(7_734_497_456), 'US$7.73 billion');
  assert.equal(compare.usd(40_815.13), 'US$40,800');
  assert.equal(compare.usd(1_642.4), 'US$1,640');
  assert.equal(compare.usd(252.7), 'US$253');
  assert.equal(compare.usd(null), 'Unavailable');
});

test('a municipality card gives its area and keeps its shape clear of the number, the button and its country', () => {
  assert.equal(compare.km2(285_000.4), '285,000 km²');
  assert.equal(compare.km2(48.27), '48.3 km²');
  assert.equal(compare.km2(0.1234), '0.123 km²');
  assert.equal(compare.km2(null), 'Unavailable');
  for (const [w, h] of [[442, 160], [157, 84], [354, 160]]) {
    const {main, locator} = compare.unitLayout(w, h);
    assert.ok(main.x >= 24, 'clear of the number');
    assert.ok(main.x + main.w <= locator.x, 'beside its country');
    assert.ok(locator.y >= h * .3, 'clear of the remove button');
    assert.equal(locator.x + locator.w, w);
    assert.equal(locator.y + locator.h, h);
    assert.ok(main.w >= 16 && main.h >= 16);
  }
});

// Ed (6 Dec 2026): "these colours are not correctly showing" on the cards with two measures. Every card shows its
// place as the map does: the map's colour, or for circles and pies the plain land with the place's circle or pie.
test('a card pie is the map pie: slices from the top, clockwise, white between them and round it', () => {
  const map = require(path.join(root, 'web/map.js'));
  const wedges = map.pieWedges([1, 3], ['#698DBF', '#F8941C']);
  const svg = compare.pieSVG(wedges, 10, 10, 8);
  // a quarter debris from the top to 3 o'clock, then three quarters open burned back to the top
  assert.match(svg, /<path d="M10.00,10.00L10.00,2.00A8.00,8.00 0 0 1 18.00,10.00Z" fill="#698DBF"/);
  assert.match(svg, /<path d="M10.00,10.00L18.00,10.00A8.00,8.00 0 1 1 10.00,2.00Z" fill="#F8941C"/);
  assert.match(svg, /<circle [^>]*fill="none" stroke="#fff"/);
  // one part only is one round slice; no parts, nothing
  assert.match(compare.pieSVG(map.pieWedges([5, 0], ['#698DBF', '#F8941C']), 7, 7, 6.5), /^<circle [^>]*fill="#698DBF"/);
  assert.equal(compare.pieSVG(null, 7, 7, 6.5), '');
  // circles and pies stand on the map's plain land, circles in its see-through magenta
  const catalog = fs.readFileSync(path.join(root, 'web/catalog.js'), 'utf8');
  assert.match(catalog, /magenta: '#B84C97'/);
  assert.equal(compare.CIRCLE, 'rgba(184, 76, 151, 0.62)');
  assert.match(fs.readFileSync(path.join(root, 'web/map.js'), 'utf8'), new RegExp(`return '${compare.LAND}';`));
});

test('a two-measure card shows the key\'s nine squares with its own square ringed', () => {
  const map = require(path.join(root, 'web/map.js'));
  const svg = compare.gridSwatch(0, 1, map.BIVARIATE);
  for (const row of map.BIVARIATE) for (const colour of row) assert.ok(svg.includes(`fill="${colour}"`), colour);
  // low across, middle up: the left square of the middle row
  assert.match(svg, /<rect class="cmp-bv-on" x="0.3" y="7.3"/);
  assert.doesNotMatch(compare.gridSwatch(null, 2, map.BIVARIATE), /cmp-bv-on/);
});

test('cards carry no explanatory words: no "Colour:" caption, no fixed measure names, no GDP source', () => {
  const source = fs.readFileSync(path.join(root, 'web/mapcompare.js'), 'utf8');
  for (const text of ['Colour: ', 'as on the map</span>', 'collection coverage and plastic emissions per person', "'GDP from the World Bank"]) assert.ok(!source.includes(text), text);
  // the saved picture's caption still names the GDP source
  assert.match(source, /World Bank, World Development Indicators, current US\$/);
  // card lakes are the map's sea colour
  assert.match(fs.readFileSync(path.join(root, 'web/styles.css'), 'utf8'), /\.cmp-sil \.cmp-lake\{fill:var\(--sea\)/);
});
