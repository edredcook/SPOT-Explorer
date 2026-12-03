'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const water = require(path.join(root, 'web/water.js'));
const d3 = require(path.join(root, 'web/vendor/d3.v7.9.0.min.js'));
const world = JSON.parse(fs.readFileSync(path.join(root, 'web/assets/map_water.json'), 'utf8'));

test('steps decode back to degrees', () => {
  assert.deepEqual(water.line([1000, -500, 25, 25, -50, 0], 100), [[10, -5], [10.25, -4.75], [9.75, -4.75]]);
});

test('every lake encloses only itself, so none floods the map', () => {
  const data = water.decode(world);
  assert.equal(data.lakes.length, world.lakes.length);
  for (const lake of data.lakes) {
    const area = d3.geoArea(lake.geometry);
    assert.ok(area > 0 && area < 0.01, `${lake.name}: ${area}`);
    const [w, s, e, n] = lake.box;
    assert.ok(w <= e && s <= n && w >= -180 && e <= 180, lake.name);
  }
});

test('the map reads lakes and rivers up to its zoom and inside its view', () => {
  const data = water.decode(world);
  const big = water.pick(data.rivers, 2), more = water.pick(data.rivers, 4);
  assert.ok(big.length > 20 && big.length < more.length);
  assert.ok(big.every(r => r.min <= 2));
  assert.ok(water.pick(data.rivers, 1, null, 1).length === big.length);
  const africa = water.pick(data.lakes, 3, [10, -20, 45, 10]);
  assert.ok(africa.some(l => l.name === 'Lake Victoria'));
  assert.ok(!africa.some(l => l.name === 'Lake Baikal'));
});

test('a view needs only the detail squares it touches', () => {
  const info = world.detail;
  // India and its neighbours: four 30-degree squares.
  assert.deepEqual(water.cellKeys([68, 8, 97, 37], info).sort(), ['8_3', '8_4', '9_3', '9_4'].filter(k => info.cells.includes(k)));
  // Open ocean holds none, and the edges of the world stay in range.
  assert.deepEqual(water.cellKeys([-140, -50, -130, -40], info), []);
  for (const key of water.cellKeys([-180, -85, 180, 85], info)) assert.ok(info.cells.includes(key));
  assert.equal(water.cellKeys([0, 0, 1, 1], null).length, 0);
});
