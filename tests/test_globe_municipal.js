'use strict';
// Municipal areas on the globe: the Maps tab's unit tiles, coloured, bordered and outlined in the page.
const test = require('node:test'), assert = require('node:assert/strict'), zlib = require('node:zlib');
const tiles = require('../web/municipal_tiles.js'), muni = require('../web/globe-municipal.js');
const TILE = 512;

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function chunk(type, data) { const out = Buffer.alloc(12 + data.length); out.writeUInt32BE(data.length, 0); out.write(type, 4, 'latin1'); data.copy(out, 8); let c = 0xffffffff; for (const b of out.subarray(4, 8 + data.length)) c = CRC[(c ^ b) & 255] ^ (c >>> 8); out.writeUInt32BE((c ^ 0xffffffff) >>> 0, 8 + data.length); return out; }
// greyscale PNG of a 512 px tile from value(x, y), 8 or 16 bit, no filtering
function png(depth, value) {
  const bpp = depth / 8, raw = Buffer.alloc((TILE * bpp + 1) * TILE);
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) { const at = y * (TILE * bpp + 1) + 1 + x * bpp; if (depth === 16) raw.writeUInt16BE(value(x, y), at); else raw[at] = value(x, y); }
  const head = Buffer.alloc(13); head.writeUInt32BE(TILE, 0); head.writeUInt32BE(TILE, 4); head[8] = depth;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
// unit A (1) on the left, B (2) on the right, nothing in the bottom quarter; a border down the middle
const UNITS = png(16, (x, y) => y >= 384 ? 0 : x < 256 ? 1 : 2), BORDERS = png(8, x => x === 255 || x === 256 ? 200 : 0);
// coverage: level 0 has its one tile; level 1 only tile (1, 0); levels from 2 on: x 4-5 (wrapping past the last column) by y 3
const bits = list => Buffer.from(list).toString('base64');
const COVERAGE = [[0, 0, 1, 1, bits([128])], [1, 0, 1, 1, bits([128])], [3, 1, 2, 1, bits([192])]];
const TILESET = {available: true, country: 'TST', token: 'abc', path: '/api/municipal/tiles/abc/TST', max_zoom: 20, bounds: [-10, -5, 10, 15], ids: ['TST.1_1', 'TST.2_1'], coverage: COVERAGE};

function fakeGlobe() {
  const g = {defs: [], redraws: []};
  g.addTiles = def => { g.defs.push(def); return {redraw: f => g.redraws.push(f), show: b => { g.shown = b; }, remove: () => { g.removed = true; }, stats: () => ({}), visible: true}; };
  return g;
}
function serve(requests) {
  return async url => {
    requests.push(url);
    if (url.startsWith('/api/municipal/tileset?country=TST')) return new Response(JSON.stringify(TILESET), {status: 200});
    if (url.startsWith('/api/municipal/tileset')) return new Response(JSON.stringify({available: false}), {status: 200});
    if (url === TILESET.path + '/units/5/16/15.png') return new Response(UNITS, {status: 200});
    if (url === TILESET.path + '/borders/5/16/15.png') return new Response(BORDERS, {status: 200});
    return new Response(null, {status: 204});
  };
}
const at = (img, x, y) => [...img.data.subarray((y * TILE + x) * 4, (y * TILE + x) * 4 + 4)];

test('areas use the tile set, colour each unit, find white borders and pick the unit under a point', async () => {
  const requests = []; global.fetch = serve(requests);
  const g = fakeGlobe(), colour = id => id === 'TST.1_1' ? [10, 20, 30] : null;
  const C = muni.layer(g, {country: 'TST', colour, minZoom: 2.2, tiles});
  assert.equal(await C.ready, C);
  const def = g.defs[0];
  assert.equal(def.id, 'muni:TST'); assert.deepEqual(def.bounds, TILESET.bounds); assert.equal(def.minZoom, 2.2); assert.equal(def.maxLevel, 12);
  assert.equal(await def.load(5, 0, 0, new AbortController().signal), null, 'an empty tile draws nothing');
  const data = await def.load(5, 16, 15, new AbortController().signal);
  assert.ok(requests.includes(TILESET.path + '/units/5/16/15.png'));
  assert.ok(!requests.some(u => u.includes('/borders/')), 'one request per square: borders come from the unit tile');
  const img = def.paint(data);
  assert.deepEqual(at(img, 100, 100), [10, 20, 30, 255]);
  assert.deepEqual(at(img, 400, 100), [205, 206, 205, 255], 'no value: grey');
  const edge = at(img, 255, 100); assert.ok(edge[0] > 100 && edge[3] === 255, 'borders blend to white');
  assert.deepEqual(at(img, 254, 100), [10, 20, 30, 255], 'borders are two texels wide, on the units\' edge');
  assert.equal(at(img, 100, 450)[3], 0, 'outside the units stays clear');
  assert.deepEqual(at(img, 100, 384), [...at(img, 100, 383).slice(0, 3), 0], 'clear pixels beside a unit take its colour');
  assert.deepEqual(def.pick(data, 0.1, 0.1), {id: 'TST.1_1', unit: 1, country: 'TST'});
  assert.deepEqual(def.pick(data, 0.9, 0.1), {id: 'TST.2_1', unit: 2, country: 'TST'});
  assert.equal(def.pick(data, 0.5, 0.9), null);
  assert.equal(C.idOf(2), 'TST.2_1'); assert.ok(C.has('TST.1_1'));
});

test('a chosen unit gets an orange edge inside and a white halo outside, and only its tiles are repainted', async () => {
  global.fetch = serve([]);
  const g = fakeGlobe(), C = muni.layer(g, {country: 'TST', colour: () => [10, 20, 30], tiles});
  await C.ready;
  const def = g.defs[0], data = await def.load(5, 16, 15, new AbortController().signal);
  C.select('TST.1_1');
  assert.equal(C.selected, 'TST.1_1');
  const only = g.redraws.pop();
  assert.equal(only(data), true); assert.equal(only({has: new Uint8Array(3)}), false);
  const img = def.paint(data);
  assert.deepEqual(at(img, 253, 100), [233, 137, 54, 255], 'orange edge');
  assert.deepEqual(at(img, 257, 100), [255, 255, 255, 255], 'white halo on the neighbour');
  const inside = at(img, 100, 100); assert.ok(inside[0] > 10 && inside[0] < 233, 'tinted inside');
  assert.deepEqual(at(img, 400, 100), [10, 20, 30, 255], 'other units unchanged');
  C.select(null);
  assert.deepEqual(at(def.paint(data), 253, 100), [10, 20, 30, 255]);
});

test('borders mode draws only white lines, and a country without areas gives none', async () => {
  global.fetch = serve([]);
  const g = fakeGlobe(), C = muni.layer(g, {country: 'TST', mode: 'borders', borderAlpha: 0.5, tiles});
  await C.ready;
  const def = g.defs[0], img = def.paint(await def.load(5, 16, 15, new AbortController().signal));
  assert.deepEqual(at(img, 100, 100), [255, 255, 255, 0]);
  assert.deepEqual(at(img, 256, 100), [255, 255, 255, Math.round(178 * 0.75) * 0.5 | 0]);
  const none = muni.layer(fakeGlobe(), {country: 'XXX', tiles});
  assert.equal(await none.ready, null);
});

test('the tile set\'s coverage map keeps the globe from asking for squares with nothing in them', async () => {
  global.fetch = serve([]);
  const g = fakeGlobe(), C = muni.layer(g, {country: 'TST', tiles});
  await C.ready;
  const covers = g.defs[0].covers;
  assert.equal(covers(0, 0, 0), true);
  assert.equal(covers(1, 1, 0), true); assert.equal(covers(1, 0, 0), false); assert.equal(covers(1, 1, 1), false);
  assert.equal(covers(2, 3, 1), true); assert.equal(covers(2, 0, 1), true, 'columns wrap round the world');
  assert.equal(covers(2, 1, 1), false); assert.equal(covers(2, 3, 2), false);
  assert.equal(covers(4, 13, 5), true, 'finer squares use their ancestor on the last level');
  assert.equal(covers(4, 9, 5), false);
  assert.equal(muni.coverOf({}), null, 'no coverage map: every square in the bounds may be asked for');
});

test('borders found from the unit tile are fainter around tiny units and take the stronger side where units meet', () => {
  // unit 1 fills the tile except a 10 x 10 island of unit 2 and a 6 x 6 hole (no unit)
  const idx = new Uint16Array(TILE * TILE).fill(1);
  for (let y = 100; y < 110; y++) for (let x = 100; x < 110; x++) idx[y * TILE + x] = 2;
  for (let y = 300; y < 306; y++) for (let x = 300; x < 306; x++) idx[y * TILE + x] = 0;
  const b = muni.edges(idx, 2), full = Math.round(178 * 0.75);
  assert.equal(b[50 * TILE + 50], 0, 'inside a unit');
  assert.equal(b[100 * TILE + 105], full, 'the small unit\'s edge takes the big unit\'s full strength');
  assert.equal(b[99 * TILE + 105], full);
  assert.equal(b[299 * TILE + 302], full, 'the big unit\'s edge beside a gap');
  assert.equal(b[300 * TILE + 302], 0, 'nothing drawn in the gap');
  const tiny = new Uint16Array(TILE * TILE);
  for (let y = 200; y < 208; y++) for (let x = 200; x < 208; x++) tiny[y * TILE + x] = 1;
  assert.equal(muni.edges(tiny, 1)[200 * TILE + 203], 178 * 0.75 * 0.25 + 0.5 | 0, 'a unit 8 texels across: a quarter');
  assert.equal(muni.edges(new Uint16Array(TILE * TILE).fill(1), 1), null, 'one unit everywhere: no borders');
});

test('the world\'s layer: a palette of its own, under the countries, leaving out the units another layer draws', async () => {
  const requests = []; global.fetch = serve(requests);
  const g = fakeGlobe(), pack = muni.pack;
  // unit 1 left out (alpha 0: its country's own squares draw it), unit 2 coloured
  const palette = ids => { const p = new Uint32Array(ids.length + 1); p[2] = pack(40, 50, 60, 255); return p; };
  const C = muni.layer(g, {country: 'TST', palette, order: -1, tiles});
  assert.equal(await C.ready, C);
  const def = g.defs[0];
  assert.equal(def.order, -1, 'drawn under the countries\' own squares');
  const data = await def.load(5, 16, 15, new AbortController().signal), img = def.paint(data);
  assert.equal(at(img, 100, 100)[3], 0, 'a unit left out stays clear');
  assert.equal(at(img, 255, 100)[3], 0, 'and gets no border of its own');
  assert.deepEqual(at(img, 400, 100), [40, 50, 60, 255]);
  assert.equal(def.pick(data, 0.1, 0.1), null, 'a unit left out is not picked: the layer over it answers');
  assert.deepEqual(def.pick(data, 0.9, 0.1), {id: 'TST.2_1', unit: 2, country: 'TST'});
  const only = d => d.has[1] === 1;
  C.recolour(null, only);
  assert.equal(g.redraws.at(-1), only, 'repaints only the squares the filter picks');
});

test('national borders: two countries\' squares of the same place ink where they meet, and stop when one goes', async () => {
  // TSU's units start two texels below TST's (y 386 on; TST's end at 383): a gap its line bridges
  const OTHER = {...TILESET, country: 'TSU', path: '/api/municipal/tiles/abc/TSU', ids: ['TSU.1_1']};
  const SOUTH = png(16, (x, y) => y >= 386 ? 1 : 0);
  const base = serve([]);
  global.fetch = async url => {
    if (url.startsWith('/api/municipal/tileset?country=TSU')) return new Response(JSON.stringify(OTHER), {status: 200});
    if (url === OTHER.path + '/units/5/16/15.png') return new Response(SOUTH, {status: 200});
    return base(url);
  };
  const g = fakeGlobe(), colour = () => [200, 200, 200];
  const A = muni.layer(g, {country: 'TST', colour, nations: true, tiles}), B = muni.layer(g, {country: 'TSU', colour, nations: true, tiles});
  await A.ready; await B.ready;
  const da = g.defs.find(d => d.id === 'muni:TST'), db = g.defs.find(d => d.id === 'muni:TSU');
  const a = await da.load(5, 16, 15, new AbortController().signal);
  assert.ok(at(da.paint(a), 100, 383)[0] > 200, 'alone, its edge is only the white unit border (a coast)');
  const b = await db.load(5, 16, 15, new AbortController().signal);
  const again = g.redraws.at(-1);
  assert.equal(again(a), true, 'the other country\'s square arriving repaints this one\'s square of the same place');
  assert.equal(again(b), false);
  const img = da.paint(a);
  assert.deepEqual(at(img, 100, 383), [200 * 0.2 + 38 * 0.8 | 0, 200 * 0.2 + 48 * 0.8 | 0, 200 * 0.2 + 61 * 0.8 | 0, 255], 'its edge is inked');
  assert.deepEqual(at(img, 100, 384), [38, 48, 61, 204], 'and the gap beside it');
  assert.deepEqual(at(img, 100, 300), [200, 200, 200, 255], 'inside, the unit\'s own colour');
  assert.deepEqual(at(db.paint(b), 100, 386).slice(0, 3), [200 * 0.2 + 38 * 0.8 | 0, 200 * 0.2 + 48 * 0.8 | 0, 200 * 0.2 + 61 * 0.8 | 0], 'the other country inks its own edge');
  db.unload(b);
  assert.equal(g.redraws.at(-1)(a), true, 'the other square let go: this one is repainted');
  assert.ok(at(da.paint(a), 100, 383)[0] > 200, 'and its edge is a coast again');
});
