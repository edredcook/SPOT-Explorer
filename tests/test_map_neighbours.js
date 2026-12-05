'use strict';
// At Municipalities the countries around the chosen one show their
// municipalities too, on the chosen country's scale (Ed, 5 Dec 2026). These
// cover which countries count as "in view" on the flat map.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const map = require(path.join(root, 'web/map.js'));
const d3 = require(path.join(root, 'web/vendor/d3.v7.9.0.min.js'));
const world = JSON.parse(fs.readFileSync(path.join(root, 'web/assets/world_boundaries.geojson'), 'utf8'));
const boxes = map.landBoxes(world.features, d3);
const RAD = Math.PI / 180;

function cameraOn(bounds, width, height, k = 1) {
  const base = map.fitBounds(bounds, width, height);
  return map.cameraOf(base, {k, x: width / 2 - k * width / 2, y: height / 2 - k * height / 2});
}

test('land boxes keep one box per polygon, in projected radians', () => {
  // Kenya's mainland holds Nairobi (36.8 E, 1.3 S); its small islands are boxes of their own.
  const kenya = boxes.get('KEN');
  assert.ok(kenya.length > 1);
  const nairobi = kenya.filter(([x0, , x1]) => x0 < 36.8 * RAD && x1 > 36.8 * RAD);
  assert.equal(nairobi.length, 1);
  // South is down, so the northern edge has the smaller y; the box spans the equator.
  assert.ok(nairobi[0][1] < 0 && nairobi[0][3] > 0);
  // Alaska and Hawaii are their own boxes, so the mainland's is not stretched.
  assert.ok(boxes.get('USA').length > 2);
  assert.ok(boxes.get('USA').some(([w, , e]) => e - w < 60 * RAD));
});

test('a polygon across 180 degrees runs east past pi', () => {
  // d3 wants the outer ring clockwise.
  const island = {type: 'Feature', properties: {spot_id: 'XXX'}, geometry: {type: 'Polygon', coordinates: [[[179, -17], [179, -16], [-179, -16], [-179, -17], [179, -17]]]}};
  const [[w, , e]] = map.landBoxes([island], d3).get('XXX');
  assert.ok(Math.abs(w - 179 * RAD) < 1e-9 && Math.abs(e - 181 * RAD) < 1e-9);
  for (const list of boxes.values()) for (const [w, n, e, s] of list) { assert.ok(e >= w); assert.ok(s >= n); }
});

test('the countries in view are listed nearest the middle first', () => {
  const width = 1000, height = 700, camera = cameraOn([33.9, -4.7, 41.9, 5.0], width, height);
  const ids = map.countriesInView(boxes, camera, width, height);
  assert.equal(ids[0], 'KEN');
  for (const id of ['UGA', 'TZA', 'SOM', 'ETH']) assert.ok(ids.includes(id), id + ' should be in view');
  for (const id of ['BRA', 'DEU', 'IND']) assert.ok(!ids.includes(id), id + ' should be out of view');
  // A closer view drops the countries at the edge.
  const close = map.countriesInView(boxes, cameraOn([33.9, -4.7, 41.9, 5.0], width, height, 4), width, height);
  assert.ok(close.length < ids.length);
  assert.equal(close[0], 'KEN');
});

test('a view across 180 degrees finds countries on both sides', () => {
  const width = 900, height = 600, camera = cameraOn([170, -25, 190, -10], width, height);
  const ids = map.countriesInView(boxes, camera, width, height);
  assert.ok(ids.includes('FJI'));
  assert.ok(ids.includes('VUT') || ids.includes('NCL'));
});

test('no view, no countries', () => {
  assert.deepEqual(map.countriesInView(boxes, null, 900, 600), []);
  assert.deepEqual(map.countriesInView(boxes, {tx: 0, ty: 0, scale: 0}, 900, 600), []);
  assert.deepEqual(map.countriesInView(boxes, {tx: 0, ty: 0, scale: 100}, 0, 600), []);
});

test('the key says the neighbours share its colours only while some show', () => {
  const s = {level: 'municipal', country: 'KEN', nearCount: 3, style: 'choropleth', municipal: {country: {name: 'Kenya'}}};
  assert.match(map.nearNote(s), /countries around Kenya use the same colours/);
  assert.match(map.nearNote({...s, style: 'symbols'}), /Circles in the countries around Kenya/);
  assert.match(map.nearNote({...s, style: 'bivariate'}), /same thirds/);
  assert.equal(map.nearNote({...s, nearCount: 0}), '');
  assert.equal(map.nearNote({...s, level: 'national'}), '');
  assert.equal(map.nearNote({...s, country: null}), '');
});

test('land borders keep the stretches two countries share, once each, and no coasts', () => {
  const borders = map.landBorders(world.features);
  const pairs = new Set(borders.map(b => b.ids.join('-')));
  for (const pair of ['KEN-UGA', 'KEN-TZA', 'ETH-KEN', 'KEN-SOM', 'DEU-POL', 'ESP-FRA', 'CAN-USA']) assert.ok(pairs.has(pair), pair);
  // Islands have no land borders.
  for (const id of ['MDG', 'ISL', 'NZL', 'JPN']) assert.ok(!borders.some(b => b.ids.includes(id)), id);
  // Kenya's coast (east of 39.5 E, south of 1.5 S) is not a border.
  const kenya = borders.filter(b => b.ids.includes('KEN')).flatMap(b => b.line);
  assert.ok(kenya.length > 100);
  assert.ok(!kenya.some(([lon, lat]) => lon > 39.6 && lat < -2.2 && lat > -4.4));
  // No stretch is drawn twice.
  const seen = new Set();
  for (const {line} of borders) for (let i = 1; i < line.length; i++) {
    const a = line[i - 1].join(), b = line[i].join(), key = a < b ? a + ' ' + b : b + ' ' + a;
    assert.ok(!seen.has(key), 'segment drawn twice: ' + key);
    seen.add(key);
  }
});
