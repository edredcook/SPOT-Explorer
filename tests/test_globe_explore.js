'use strict';
// The globe's copy of the Maps tab's ways (web/globe-explore.js): where to look for a
// place, and how far to zoom so it fits beside its card, as the flat map does.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const d3 = require(path.join(root, 'web/vendor/d3.v7.9.0.min.js'));
const gx = require(path.join(root, 'web/globe-explore.js'));

const square = (lon, lat, half) => ({type: 'Feature', geometry: {type: 'Polygon', coordinates: [[
  [lon - half, lat - half], [lon - half, lat + half], [lon + half, lat + half], [lon + half, lat - half], [lon - half, lat - half]]]}});
// An orthographic globe of radius r px at zoom 1: a point theta radians from the middle is r * zoom * sin(theta) px away.
const flat = r => (theta, zoom) => r * zoom * Math.sin(Math.min(theta, Math.PI / 2));

test('a place is looked at from the middle of its main land, not a far-off island', () => {
  const mainland = square(20, 0, 5), island = square(120, 0, 0.2);
  const v = gx.viewOf([{...mainland, geometry: {type: 'MultiPolygon', coordinates: [mainland.geometry.coordinates, island.geometry.coordinates]}}], d3);
  assert.ok(Math.abs(v.lon - 20) < 0.5 && Math.abs(v.lat) < 0.5, JSON.stringify(v));
  // its land reaches about the corner of the square from there (5 degrees each way: about 7 degrees)
  assert.ok(v.reach > 6.5 * Math.PI / 180 && v.reach < 7.3 * Math.PI / 180, String(v.reach));
  assert.equal(gx.viewOf([], d3), null);
});

test('the zoom fits a place within the room given, up to the closest zoom', () => {
  const span = flat(300), reach = 5 * Math.PI / 180;
  const z = gx.zoomFor(reach, 200, span);
  assert.ok(Math.abs(span(reach, z) - 200) < 0.5, String(z));
  // the whole world, or most of it, shows the whole globe
  assert.equal(gx.zoomFor(Math.PI / 2, 200, span), 1);
  assert.equal(gx.zoomFor(1e-9, 200, span), 40);
  assert.equal(gx.zoomFor(1e-9, 200, span, 12), 12);
  // a place too big for the room at zoom 1 stays at 1
  assert.equal(gx.zoomFor(1, 100, span), 1);
  // no perspective to go by: the whole globe
  assert.equal(gx.zoomFor(reach, 200, null), 1);
});

test('the zoom follows the perspective it is given: a closer camera needs less zoom', () => {
  const reach = 5 * Math.PI / 180, ortho = flat(300), close = (t, z) => ortho(t, z) * (1 + z / 4);
  assert.ok(gx.zoomFor(reach, 200, close) < gx.zoomFor(reach, 200, ortho));
});

test('place names come in at the flat map\'s levels for the same size on screen', () => {
  // a world 256 px round is level 0; each doubling is a level
  assert.ok(Math.abs(gx.mapZoom(256 / (2 * Math.PI))) < 1e-9);
  assert.ok(Math.abs(gx.mapZoom(4 * 256 / (2 * Math.PI)) - 2) < 1e-9);
});

test('a country\'s outline rings come from its polygons and multipolygons', () => {
  const a = square(0, 0, 1), b = square(10, 10, 1);
  const rings = gx.ringsOf([a, {...b, geometry: {type: 'MultiPolygon', coordinates: [b.geometry.coordinates, a.geometry.coordinates]}}]);
  assert.equal(rings.length, 3);
  assert.deepEqual(rings[0][0], [-1, -1]);
});

test('the highest places come first, ten at most, leaving out places with no value or nothing', () => {
  const rows = [['a', 5], ['b', null], ['c', 12], ['d', 0], ['e', NaN], ['f', 7]].map(([id, v]) => ({id, v}));
  assert.deepEqual(gx.topOf(rows, r => r.v).map(r => r.id), ['c', 'f', 'a']);
  assert.deepEqual(gx.topOf(rows, r => r.v, 2).map(r => r.id), ['c', 'f']);
  const many = Array.from({length: 30}, (_, i) => ({id: i, v: i + 1}));
  assert.equal(gx.topOf(many, r => r.v).length, gx.TOP_N);
  assert.equal(gx.topOf(many, r => r.v)[0].id, 29);
  // a Map's values work as well as a list
  assert.deepEqual(gx.topOf(new Map(rows.map(r => [r.id, r])).values(), r => r.v, 1).map(r => r.id), ['c']);
  assert.deepEqual(gx.topOf(null, r => r.v), []);
});
