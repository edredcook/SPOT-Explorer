'use strict';
// Waste facility symbols on the globe: placed from SPOT's flows, consolidated by zoom.
const test = require('node:test'), assert = require('node:assert/strict');
const F = require('../web/globe-facilities.js');

const KINDS = [
  {k: 'incin', col: 'incin_pct_gen', on: true},
  {k: 'cont', col: 'cont_disp_pct_gen', on: true},
  {k: 'uncont', col: 'uncont_disp_pct_gen', on: true},
  {k: 'recy', col: 'recy_pct_gen', on: true},
  {k: 'compost', col: 'compost_pct_gen', on: true}
];
const STYLE = {size: 38, grid: [16, 4], cellOf: li => [8 + li, 0], anchor: [0.5, 1], lean: 0, hit: 0.8, width: 0.45};
const sum = a => a.reduce((x, y) => x + y, 0);

// a globe that records its marker layers; the camera sits D globe radii from the middle
function fakeGlobe(D) {
  const layers = [];
  return {
    layers,
    camera: {fov: 45, position: {length: () => D}},
    renderer: {domElement: {clientHeight: 900}},
    move(d) { D = d; },
    addMarkers(def) {
      const L = {id: def.id, def, sites: def.sites, on: def.sites.map(() => false), visible: def.visible,
        filter(fn) { L.on = L.sites.map(fn); }, show(b) { L.visible = b; }, remove() { L.removed = true; }};
      layers.push(L);
      return L;
    }
  };
}
// a 6 x 6 grid of municipalities 1.5 degrees apart in central India, the biggest in the south-west corner
function units() {
  const out = [];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
    out.push({id: 'IND.' + i + '.' + j, name: 'Town ' + i + '-' + j, a1: i < 3 ? 'West' : 'East', lon: 75 + 1.5 * i, lat: 18 + 1.5 * j,
      wg: 400000 - 10000 * (i * 6 + j), incin_pct_gen: 0, cont_disp_pct_gen: 0, uncont_disp_pct_gen: 60, recy_pct_gen: 15, compost_pct_gen: 4});
  }
  out.push({id: 'IND.none', name: 'Nowhere', a1: 'East', lon: null, lat: null, wg: 5000, uncont_disp_pct_gen: 100});
  out.push({id: 'IND.empty', name: 'Empty', a1: 'East', lon: 80, lat: 30, wg: 0});
  return out;
}
const INDIA = {id: 'IND', name: 'India', lon: 79, lat: 22, wg: 180e6, t: [0, 0, 113e6, 25e6, 7.4e6]};
const CHINA = {id: 'CHN', name: 'China', lon: 104, lat: 35, wg: 330e6, t: [185e6, 90e6, 20e6, 30e6, 6e6]};

test('a kind shows at a place only when switched on and big enough', () => {
  const p = {level: 2, wg: 200000, t: [0, 2500, 900, 150000, 1000000]};
  assert.deepEqual(F.symbolsFor(p, KINDS).map(s => s.li), [1, 3, 4]);         // 900 t is under 1,000 t
  const small = {level: 2, wg: 5e6, t: [0, 1500, 0, 0, 0]};
  assert.deepEqual(F.symbolsFor(small, KINDS), []);                             // 1,500 t but 0.03% of the waste
  const big = {level: 0, wg: 400e6, t: [0, 1.2e6, 0, 0, 0]};
  assert.deepEqual(F.symbolsFor(big, KINDS).map(s => s.li), [1]);               // under 1% but over 1 Mt
  const off = KINDS.map((K, i) => Object.assign({}, K, {on: i !== 3}));
  assert.deepEqual(F.symbolsFor(p, off).map(s => s.li), [1, 4]);
  const s = F.symbolsFor(p, KINDS)[1];
  assert.equal(s.p, p); assert.equal(s.t, 150000); assert.equal(s.share, 75);
});

test('symbol sizes grow a step for each tenfold more tonnes, within limits', () => {
  assert.equal(F.scaleOf(1000), 0.6);
  assert.equal(F.scaleOf(10), 0.6);
  assert.ok(Math.abs(F.scaleOf(1e5) - 0.92) < 1e-9);
  assert.ok(Math.abs(F.scaleOf(1e8) - 1.4) < 1e-9);
  assert.equal(F.scaleOf(1e10), 1.4);
});

test('a row of symbols is centred on its place, and a country row stands below its label', () => {
  const p = {level: 1, wg: 1e6, t: [0, 1e5, 1e5, 1e5, 0]}, syms = F.symbolsFor(p, KINDS);
  const w = F.row(syms, 0.5);
  assert.ok(Math.abs(sum(syms.map(s => s.ox))) < 1e-9);
  assert.ok(syms[0].ox < syms[1].ox && syms[1].ox < syms[2].ox);
  assert.ok(w > 3 * syms[0].sc * 0.5);
  assert.ok(syms.every(s => s.oy === 0));
  const c = {level: 0, wg: 1e6, t: [0, 1e5, 0, 0, 0]}, cs = F.symbolsFor(c, KINDS);
  F.row(cs, 0.5);
  assert.ok(cs[0].oy > 0);
});

test('municipalities become places with tonnes from their shares; unplaced ones keep no position', () => {
  const m = F.munisOf('IND', units(), KINDS);
  assert.equal(m.length, 37);                                                  // no place without waste
  assert.equal(m[0].id, 'IND.0.0');
  assert.deepEqual(m[0].t, [0, 0, 240000, 60000, 16000]);
  assert.equal(m[0].level, 2); assert.equal(m[0].iso, 'IND'); assert.equal(m[0].a1, 'West');
  assert.ok(m[0].u);
  assert.equal(m.find(p => p.id === 'IND.none').u, undefined);
});

test('nearby municipalities add up into one place named after the biggest, keeping every tonne', () => {
  const m = F.munisOf('IND', units(), KINDS), placed = m.filter(p => p.u);
  const alone = F.gather(m, 0.5 * Math.PI / 180, 'a');                         // closer than their spacing
  assert.equal(alone.length, 36);
  assert.ok(alone.every(p => p.level === 2));
  assert.notEqual(alone[0], placed[0]);                                        // a copy, so bands rank places apart
  const few = F.gather(m, 2 * Math.PI / 180, 'b');                             // takes neighbours, not the next but one
  assert.ok(few.length > 4 && few.length < 36);
  const first = few[0];
  assert.equal(first.level, 1); assert.equal(first.name, 'Town 0-0'); assert.equal(first.id, 'IND.0.0@b');
  assert.equal(first.a1, 'West'); assert.equal(first.whole, false);
  assert.ok(first.n > 1);
  const all = F.gather(m, 30 * Math.PI / 180, 'c');                            // everything in one place
  assert.equal(all.length, 1);
  assert.equal(all[0].n, 36); assert.equal(all[0].a1, '');                       // two first-level areas
  KINDS.forEach((K, k) => {
    const want = sum(placed.map(p => p.t[k]));
    assert.ok(Math.abs(sum(few.map(p => p.t[k])) - want) < 1e-6, K.k);
    assert.ok(Math.abs(all[0].t[k] - want) < 1e-6, K.k);
  });
  assert.ok(all[0].lon > 75 && all[0].lon < 82.5 && all[0].lat > 18 && all[0].lat < 25.5);
  const west = F.gather(m.filter(p => p.a1 === 'West'), 30 * Math.PI / 180, 'd');
  assert.equal(west[0].whole, true); assert.equal(west[0].a1, 'West');
});

test('the biggest places have room first, and the fitting share is by tonnes', () => {
  const m = F.munisOf('IND', units(), KINDS), places = F.prepare(F.gather(m, 1e-4, 'x'), KINDS, 0.45);
  assert.equal(places.length, 36);
  assert.equal(places[0].dm, Infinity);
  assert.ok(places.slice(1).every(p => p.dm > 1.3 * Math.PI / 180 && p.dm < 1.55 * Math.PI / 180)); // 1.5 degrees, less east-west
  assert.equal(F.fitShare(places, 1e-4), 1);
  const s = F.fitShare(places, 1);                                             // nothing fits but the biggest
  assert.ok(Math.abs(s - places[0].sum / sum(places.map(p => p.sum))) < 1e-9);
});

test('bands of scale step by root 2 from M0', () => {
  assert.equal(F.bandOf(100), 0); assert.equal(F.bandOf(F.M0), 0);
  assert.equal(F.bandOf(2 * F.M0), 2); assert.equal(F.bandOf(2.9 * F.M0), 3);
  assert.equal(F.bandScale(2), 2 * F.M0);
  assert.equal(F.grow(0), 1); assert.ok(F.grow(4) > 1); assert.equal(F.grow(40), 1.6);
});

test('zoomed out a country shows its own symbols; zoomed in its municipalities take over', () => {
  const g = fakeGlobe(4), fx = F.create(g, {kinds: KINDS, countries: [INDIA, CHINA], style: () => STYLE});
  const world = g.layers[0];
  assert.equal(world.def.zoomPow, 0);
  assert.equal(world.sites.length, 3 + 5);                                     // India: 3 kinds, China: 5
  const s0 = world.sites[0];
  assert.equal(world.def.upright.scale(s0), s0.sc);
  assert.deepEqual(world.def.upright.offset(s0), [s0.ox, s0.oy]);
  assert.deepEqual(world.def.upright.cellOf(s0), [8 + s0.li, 0]);
  assert.ok(fx.isFac({layer: world})); assert.ok(!fx.isFac({layer: {id: 'muni:IND'}})); assert.ok(!fx.isFac(null));

  fx.addCountry('IND', units());
  assert.equal(fx.levelOf('IND'), 0);                                          // far away: the country's own row
  assert.ok(world.sites.every((s, i) => world.on[i]));

  g.move(1.05); fx.update(null);                                               // close: municipalities, one by one
  const b = fx.levelOf('IND'), c = fx.countries.get('IND'), shown = c.shown;
  assert.ok(b > 0);
  assert.ok(shown.visible && shown.id.startsWith('fac:IND:'));
  assert.ok(shown.sites.every(s => s.p.level === 2));
  assert.equal(shown.sites.filter((s, i) => shown.on[i]).length, 36 * 3);
  assert.ok(world.sites.every((s, i) => world.on[i] === (s.p.iso !== 'IND')));  // India's own row steps aside
  assert.ok(shown.def.size > STYLE.size);                                       // symbols grow as you zoom in

  // the chosen symbol is found again after a rebuild, and old layers go
  const pick = {layer: shown, i: 4, site: shown.sites[4]};
  fx.rebuild();
  assert.ok(world.removed && shown.removed);
  const again = fx.find(pick.site);
  assert.ok(again && again.layer !== shown && again.layer.visible);
  assert.equal(again.site.p.id, pick.site.p.id); assert.equal(again.site.li, pick.site.li);

  g.move(4); fx.update(again.site);                                            // back out: the country's row again
  assert.equal(fx.levelOf('IND'), 0);
  assert.equal(again.layer.visible, false);
  const back = fx.find(again.site);
  assert.equal(back, null);                                                    // that municipality is gone from view
  const w2 = g.layers.find(L => L.id.startsWith('fac:world:') && !L.removed);
  assert.ok(w2.sites.some((s, i) => s.p.iso === 'IND' && w2.on[i]));
});

test('a country whose municipalities have no positions keeps its own symbols', () => {
  const g = fakeGlobe(1.05), fx = F.create(g, {kinds: KINDS, countries: [INDIA], style: () => STYLE});
  fx.addCountry('IND', units().map(u => Object.assign({}, u, {lon: null, lat: null})));
  assert.equal(fx.levelOf('IND'), 0);
  assert.equal(g.layers.length, 1);
});
