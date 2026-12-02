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
