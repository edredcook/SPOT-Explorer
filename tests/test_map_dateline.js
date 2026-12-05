'use strict';
// Views across the 180° meridian (a country such as the United States framed
// whole, Alaska to Maine) and lakes over municipal areas on the Maps tab.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const map = require(path.join(root, 'web/map.js'));
const d3 = require(path.join(root, 'web/vendor/d3.v7.9.0.min.js'));
const RAD = Math.PI / 180;

// The United States' municipal bounds run from the Aleutians (172.5°E) east to Maine (67°W).
const USA = [172.494824, 18.963916, -66.987012, 71.407666];

test('a view across the date line draws countries and lakes where the municipal squares are', () => {
  const width = 846, height = 432, cam = map.fitBounds(USA, width, height, 36);
  const centre = map.invert(cam, width / 2, height / 2)[0];
  assert.ok(centre > 180, 'the camera looks past 180°');
  const p = map.viewMercator(d3, cam, width);
  // Lake Michigan, and Chicago: the squares put them at their longitude plus 360°.
  for (const [lon, lat] of [[-87, 44], [-87.6, 41.9], [-149.9, 61.2]]) {
    const [x, y] = p([lon, lat]);
    assert.ok(Math.abs(x - (cam.tx + cam.scale * (lon + 360) * RAD)) < 0.01, `x for ${lon}`);
    assert.ok(Math.abs(y - (cam.ty - cam.scale * Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2)))) < 0.01, `y for ${lat}`);
    assert.ok(x > 0 && x < width, `${lon} is on screen`);
  }
});

test('ordinary views keep the plain projection', () => {
  const width = 846;
  for (const bounds of [[-180, -57, 180, 72], [2.7, 4.3, 14.6, 13.9], [-125, 24, -66, 50]]) {
    const cam = map.fitBounds(bounds, width, 500, 24), p = map.viewMercator(d3, cam, width);
    assert.deepEqual(p.rotate(), [0, 0, 0]);
    assert.deepEqual(p.translate(), [cam.tx, cam.ty]);
  }
});

test('boxes past ±180° become one or two boxes within it', () => {
  assert.deepEqual(map.worldBoxes([10, 0, 20, 5]), [[10, 0, 20, 5]]);
  assert.deepEqual(map.worldBoxes([250, 30, 290, 50]), [[-110, 30, -70, 50]]);
  assert.deepEqual(map.worldBoxes([170, 30, 200, 50]), [[170, 30, 180, 50], [-180, 30, -160, 50]]);
  assert.deepEqual(map.worldBoxes([-200, 30, -170, 50]), [[160, 30, 180, 50], [-180, 30, -170, 50]]);
  assert.deepEqual(map.worldBoxes([-300, -80, 400, 80]), [[-180, -80, 180, 80]]);
});

test('a click on a lake is found in the lake, an island in it is not', () => {
  const water = JSON.parse(fs.readFileSync(path.join(root, 'web/assets/map_water.json'), 'utf8'));
  const SW = require(path.join(root, 'web/water.js')), lakes = SW.decode(water).lakes;
  const michigan = lakes.find(l => l.name === 'Lake Michigan'), superior = lakes.find(l => l.name === 'Lake Superior');
  assert.ok(michigan && superior);
  assert.ok(map.inPolygon(michigan, -87, 43.5), 'middle of Lake Michigan');
  assert.ok(!map.inPolygon(michigan, -87.6, 41.85), 'Chicago is on land');
  assert.ok(!map.inPolygon(michigan, -84.5, 43), 'Lower Michigan is on land');
  assert.ok(map.inPolygon(superior, -87, 47.5), 'middle of Lake Superior');
  assert.ok(!map.inPolygon(superior, -88.9, 48), 'Isle Royale is an island');
});

test('the Maps tab uses these for its drawing, lake clicks and circles', () => {
  const source = fs.readFileSync(path.join(root, 'web/map.js'), 'utf8');
  assert.match(source, /const mercatorFor = cam => viewMercator\(d3, cam, width\);/);
  assert.match(source, /function projection\(cam\) \{\n\s+const p = mercatorFor\(cam\);/);
  assert.match(source, /liveProjection: \(\) => base \? mercatorFor\(camera\(\)\) : null/);
  assert.match(source, /return worldBoxes\(\[w, Math\.max\(-85, s0\), e, Math\.min\(85, n\)\]\);/);
  assert.match(source, /if \(s\.level === 'municipal' && lakeAt\(x, y\)\) return \{kind: 'none', x, y\};/);
  assert.match(source, /if \(onLake\(m\)\) continue;/);
});
