'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const map = require(path.join(root, 'web/map.js'));
const d3 = require(path.join(root, 'web/vendor/d3.v7.9.0.min.js'));
const data = JSON.parse(fs.readFileSync(path.join(root, 'data/results.json'), 'utf8'));
const geometry = JSON.parse(fs.readFileSync(path.join(root, 'web/assets/world_boundaries.geojson'), 'utf8'));

test('circle area stays proportional to the published value at every size', () => {
  const values = Object.values(data.national).map(row => row.outputs.plas_em.Mean);
  const maximum = Math.max(...values);
  for (const size of [.5, 1, 2]) {
    const referenceArea = map.symbolRadius(maximum, maximum, size) ** 2;
    for (const value of values) {
      const relativeArea = map.symbolRadius(value, maximum, size) ** 2 / referenceArea;
      assert.ok(Math.abs(relativeArea - value / maximum) < 1e-12);
    }
  }
  assert.equal(map.symbolRadius(0, maximum, 1), 0);
  assert.equal(map.symbolRadius(null, maximum, 1), 0);
  assert.equal(map.symbolRadius(3, 0, 1), 0);
  assert.equal(map.symbolRadius(100, 100, 2), 2 * map.symbolRadius(100, 100, 1));
});

test('zoom separates anchors while keeping circle and pie radii fixed on screen', () => {
  for(const zoom of [1,1.5,3,6]) {
    const radius=map.symbolRadius(25,100,1.5);
    assert.ok(Math.abs(radius*map.markerScale(zoom)*zoom-radius)<1e-12);
  }
  assert.equal(map.markerScale(0),1);
  assert.equal(map.markerScale(null),1);
});

test('mobile markers shrink with plot width without changing their area ratios', () => {
  assert.ok(Math.abs(map.symbolRadius(100,100,1,350)-12.25)<1e-12);
  assert.equal(map.symbolRadius(100,100,1,1100),34);
  assert.ok(Math.abs(map.symbolRadius(100,100,2,350)-24.5)<1e-12);
  for(const width of [300,350,700,1100]) {
    const large=map.symbolRadius(100,100,1,width),small=map.symbolRadius(25,100,1,width);
    assert.ok(Math.abs(large**2/small**2-4)<1e-12);
    for(const zoom of [1,3,6])assert.ok(Math.abs(large*map.markerScale(zoom)*zoom-large)<1e-12);
  }
});

test('multi-part boundaries yield one display location per native source entity', () => {
  const anchors = map.entityAnchors(geometry, d3);
  const ids = anchors.map(anchor => anchor.id);
  assert.equal(anchors.length, 246);
  assert.equal(new Set(ids).size, 246);
  assert.deepEqual(ids.slice().sort(), data.entities.map(entity => entity.id).sort());
  for (const anchor of anchors) {
    assert.ok(anchor.location.every(Number.isFinite));
    assert.ok(Math.abs(anchor.location[0]) <= 180);
    assert.ok(Math.abs(anchor.location[1]) <= 90);
  }
  const byId = new Map(anchors.map(anchor => [anchor.id, anchor.location]));
  const france = byId.get('FRA'), usa = byId.get('USA');
  assert.ok(france[0] > -6 && france[0] < 10 && france[1] > 40 && france[1] < 55);
  assert.ok(usa[0] > -125 && usa[0] < -66 && usa[1] > 24 && usa[1] < 50);
});

test('bivariate thirds have explicit, stable boundaries and never classify missing as zero', () => {
  const boundaries = map.thirds([0,1,2,3,4,5,6,7,8,null,NaN]);
  assert.deepEqual(boundaries, [8/3,16/3]);
  assert.equal(map.classIndex(0,boundaries),0);
  assert.equal(map.classIndex(boundaries[0],boundaries),0);
  assert.equal(map.classIndex(boundaries[1],boundaries),1);
  assert.equal(map.classIndex(8,boundaries),2);
  assert.equal(map.classIndex(null,boundaries),null);
  assert.deepEqual(map.thirds([]),[null,null]);
  for(const metric of ['col_cov_pct_gen_exc_lit','plas_em_per_cap']) {
    const values=Object.values(data.national).map(row=>row.outputs[metric].Mean),cuts=map.thirds(values);
    assert.ok(cuts.every(Number.isFinite));
    assert.equal(values.filter(value=>[0,1,2].includes(map.classIndex(value,cuts))).length,246);
  }
});

test('Mercator camera fits bounds, round-trips points and matches d3.geoMercator', () => {
  const bounds = [68, 6, 98, 36], cam = map.fitBounds(bounds, 900, 600, 20);
  assert.ok(cam && cam.scale > 0);
  const projection = d3.geoMercator().scale(cam.scale).translate([cam.tx, cam.ty]);
  for (const point of [[68, 6], [98, 36], [77.2, 28.6]]) {
    const [x, y] = projection(point), back = map.invert(cam, x, y);
    assert.ok(Math.abs(back[0] - point[0]) < 1e-9 && Math.abs(back[1] - point[1]) < 1e-9);
  }
  const [x0, y0] = projection([68, 36]), [x1, y1] = projection([98, 6]);
  assert.ok(x0 >= 19.999 && x1 <= 880.001 && y0 >= 19.999 && y1 <= 580.001, 'bounds fit inside the padding');
  assert.ok(Math.abs((x1 - x0) - 860) < 1e-6 || Math.abs((y1 - y0) - 560) < 1e-6, 'one side fills the frame');
  assert.equal(map.fitBounds([0, 0, 0, 0], 900, 600), null);
  assert.equal(map.fitBounds(bounds, 30, 30, 20), null);
});

test('fitted views keep clear of the legend and tools, whichever strip keeps the place largest', () => {
  const W = 828, H = 624, legend = {x0: 10, x1: 330, y0: 469, y1: 614}, tools = {x0: 772, x1: 818, y0: 10, y1: 300};
  const inside = (cam, b, box) => {
    const p = d3.geoMercator().scale(cam.scale).translate([cam.tx, cam.ty]), [x0, y0] = p([b[0], b[3]]), [x1, y1] = p([b[2], b[1]]);
    return !(x0 < box.x1 && x1 > box.x0 && y0 < box.y1 && y1 > box.y0);
  };
  const world = [-180, -56, 180, 78], cam = map.fitClear(world, W, H, 8, [legend, tools]);
  assert.ok(inside(cam, world, legend) && inside(cam, world, tools), 'the world stays clear of both boxes');
  assert.ok(cam.scale > .9 * map.fitBounds(world, W, H, 8).scale, 'it gives up little room to do so');
  // A tall place moves beside the legend rather than shrinking above it.
  const chile = [-76, -56, -66, -17], tall = map.fitClear(chile, W, H, 36, [legend]);
  assert.ok(inside(tall, chile, legend));
  assert.ok(tall.cx > legend.x1, 'centred to the right of the legend');
  // With nothing over the map it is the plain fit.
  assert.deepEqual(map.fitClear(chile, W, H, 36, []), map.fitBounds(chile, W, H, 36));
  // Uneven padding centres the place in what is left.
  const pad = map.fitBounds(world, 1000, 600, {top: 10, right: 60, bottom: 150, left: 10});
  assert.equal(pad.cx, 10 + (1000 - 70) / 2); assert.equal(pad.cy, 10 + (600 - 160) / 2);
});

test('the world view runs from just above Alaska to just below Cape Horn and sits at the top', () => {
  const [west, south, east, north] = map.WORLD;
  assert.deepEqual([west, east], [-180, 180]);
  assert.ok(north > 71.4 && north < 74, 'Point Barrow (71.4°N) in, the high Arctic out');
  assert.ok(south < -56 && south > -60, 'Cape Horn (56°S) in, Antarctica out');
  // A frame taller than the world: the world's top edge sits on the top padding.
  const W = 1012, H = 645, legend = {x0: 10, x1: 330, y0: 490, y1: 635}, tools = {x0: 956, x1: 1002, y0: 10, y1: 314};
  const top = (cam, lat) => d3.geoMercator().scale(cam.scale).translate([cam.tx, cam.ty])([0, lat])[1];
  const tall = map.fitBounds(map.WORLD, 1000, 900, 8, 'top');
  assert.ok(Math.abs(top(tall, north) - 8) < 1e-6);
  assert.equal(tall.scale, map.fitBounds(map.WORLD, 1000, 900, 8).scale, 'aligning does not change the size');
  // On an iPad the world fills the width above the legend and beside the tools.
  const ipad = map.fitClear(map.WORLD, W, H, 8, [legend, tools], 8, 'top');
  assert.ok(Math.abs(top(ipad, north) - 8) < 1e-6, 'the top edge stays just above Alaska');
  assert.ok(top(ipad, south) <= legend.y0 - 8, 'South America ends above the legend');
  // In portrait the tools' strip would push the world down and show the Arctic
  // above it; keeping the top costs under a tenth, so the top wins.
  const portrait = map.fitClear(map.WORLD, 670, 963, 8, [{x0: 10, x1: 330, y0: 809, y1: 954}, {x0: 614, x1: 660, y0: 10, y1: 314}], 8, 'top');
  assert.ok(Math.abs(top(portrait, north) - 8) < 1e-6);
  // Centred fits are unchanged by the option.
  assert.deepEqual(map.fitClear(map.WORLD, W, H, 8, [legend, tools]), map.fitClear(map.WORLD, W, H, 8, [legend, tools], 8, 'middle'));
});

test('the map frame takes the world\'s height, so no empty sea is left under South America', () => {
  const south = map.WORLD[1], tools = w => ({x0: w - 56, x1: w - 10, y0: 10, y1: 314});
  const bottom = (cam, lat) => d3.geoMercator().scale(cam.scale).translate([cam.tx, cam.ty])([0, lat])[1];
  for (const w of [1012, 764, 1161, 1566]) {
    const h = map.worldHeight(w, [tools(w)]);
    assert.ok(h > w / 2.3 && h < w / 1.8, `about the band's 2:1 shape at ${w}px (got ${h})`);
    // Fitted into that frame, Cape Horn's latitude ends on the bottom padding.
    const cam = map.fitClear(map.WORLD, w, h, 8, [tools(w)], 8, 'top');
    assert.ok(Math.abs(h - 8 - bottom(cam, south)) <= 1, `no spare sea at ${w}px`);
  }
  // On a phone the tools run along the top, so the world sits under them.
  const phone = map.worldHeight(334, [{x0: 54, x1: 326, y0: 8, y1: 50}]);
  assert.ok(phone > 334 / 2.05 && phone < 334 / 2.05 + 70);
});

test('zoom transforms and cameras convert both ways without drift', () => {
  const base = map.fitBounds([-180, -56, 180, 78], 1000, 600, 8);
  const t = {k: 37.5, x: -1234.5, y: 456.25}, cam = map.cameraOf(base, t), back = map.transformFor(base, cam);
  for (const key of ['k', 'x', 'y']) assert.ok(Math.abs(back[key] - t[key]) < 1e-6);
});

test('a zero takes the start of the colour scale; only a missing value has no colour', () => {
  const ramp = d3.interpolateRgbBasis(['#fbe6a2', '#f3ce2f', '#f8941c', '#b84c97', '#4a1f4f']);
  for (const kind of ['pct', 'mass']) {
    const scale = map.scaleFor([0, 0, 12, 40, null], kind);
    assert.equal(map.valueColour(0, scale, ramp), ramp(0), kind + ': zero is the lightest colour');
    assert.equal(map.valueColour(-2e-14, scale, ramp), ramp(0), kind + ': a tiny negative residual reads as zero');
    assert.equal(map.valueColour(40, scale, ramp), ramp(1));
    for (const missing of [null, undefined, NaN, Infinity]) assert.equal(map.valueColour(missing, scale, ramp), null);
  }
  // Every value zero (a country with no uncollected waste at all): still coloured.
  assert.equal(map.valueColour(0, map.scaleFor([0, 0], 'pct'), ramp), ramp(0));
});

test('colour scales use log for masses, linear for percentages', () => {
  const mass = map.scaleFor([0, null, 10, 1000, NaN], 'mass'), pct = map.scaleFor([0, 25, 50], 'pct');
  assert.equal(mass.max, 1000); assert.equal(mass.linear, false); assert.equal(pct.linear, true);
  assert.equal(mass.fraction(1000), 1); assert.equal(mass.fraction(0), 0); assert.equal(mass.fraction(null), 0);
  assert.ok(mass.fraction(10) > 10 / 1000, 'log scale lifts small values');
  assert.ok(Math.abs(mass.inverse(mass.fraction(10)) - 10) < 1e-9);
  assert.equal(pct.fraction(25), .5);
  assert.equal(map.scaleFor([null, 0], 'mass').max, 0);
  assert.equal(map.scaleFor([null, 0, 0, NaN], 'pct').count, 2, 'zeros count as values');
  assert.equal(map.scaleFor([null, NaN], 'pct').count, 0);
});

test('a country belongs to one displayed group, and groups colour their released members only', () => {
  const index = map.memberIndex([{id: 'g1', members: ['A', 'B']}, {id: 'g2', members: ['C']}]);
  assert.equal(index.get('B'), 'g1'); assert.equal(index.get('C'), 'g2'); assert.equal(index.has('D'), false);
  assert.throws(() => map.memberIndex([{id: 'g1', members: ['A']}, {id: 'g2', members: ['A']}]));
  for (const scheme of ['UN Region', 'UN Subregion', 'UN Intermediate region', 'OECD region', 'Income category', 'World']) {
    const fields = {'UN Region': 'region', 'UN Subregion': 'subregion', 'UN Intermediate region': 'intermediate_region', 'OECD region': 'oecd', 'Income category': 'income'};
    const rows = data.groups.filter(g => g.scheme === scheme).map(g => ({id: g.id, members: data.entities.filter(e => !fields[scheme] || e[fields[scheme]] === g.name).map(e => e.id)}));
    assert.doesNotThrow(() => map.memberIndex(rows), scheme);
  }
});

test('the popup strip draws only the released statistics it is given', () => {
  const full = map.stripSVG({mean: 5, p5: 1, q1: 3, median: 4, q3: 6, p95: 9});
  assert.match(full, /strip-box/); assert.match(full, /strip-median/); assert.match(full, /strip-mean/);
  const municipal = map.stripSVG({mean: 5, p5: 1, q1: null, median: 4, q3: null, p95: 9});
  assert.doesNotMatch(municipal, /strip-box/); assert.match(municipal, /strip-range/);
  assert.equal(map.stripSVG({mean: 5}), '');
});

test('municipal marks sit at label points, largest first, across the dateline', () => {
  const rows = [{id: 'A', stats: {mean: 5}}, {id: 'B', stats: {mean: 50}}, {id: 'C', stats: {mean: null}}, {id: 'D', stats: {mean: 1}}];
  const anchors = {A: [0, 0], B: [-179, -16], C: [178, -17]};
  const marks = map.municipalMarks(rows, anchors, [175, -20, -178, -12]);
  assert.deepEqual(marks.map(m => m.id), ['B', 'A', 'C']);   // D has no point; C (no value) last
  const byId = Object.fromEntries(marks.map(m => [m.id, m]));
  assert.ok(Math.abs(byId.B.X - 181 * Math.PI / 180) < 1e-12);   // one world east of 180°
  assert.ok(Math.abs(byId.C.X - 178 * Math.PI / 180) < 1e-12);
  const projection = d3.geoMercator().scale(1).translate([0, 0]);
  assert.ok(Math.abs(byId.B.Y - projection([-179, -16])[1]) < 1e-9);
  // A country that does not cross 180° keeps every longitude as given.
  const plain = Object.fromEntries(map.municipalMarks(rows, anchors, [-180, -20, 180, 20]).map(m => [m.id, m]));
  assert.ok(Math.abs(plain.A.X) < 1e-12 && Math.abs(plain.A.Y) < 1e-12);
  assert.ok(Math.abs(plain.B.X + 179 * Math.PI / 180) < 1e-12);
  assert.deepEqual(map.municipalMarks(rows, null, null), []);
});

test('municipal marks grow with the square root of zoom, the same for every mark', () => {
  assert.equal(map.zoomGrowth(100, 100), .7);
  assert.ok(Math.abs(map.zoomGrowth(400, 100) - 1.4) < 1e-12);
  assert.equal(map.zoomGrowth(1e6, 100), 2.5);
  assert.equal(map.zoomGrowth(1, 100), .5);
  assert.equal(map.zoomGrowth(100, null), .7);
  for (const scale of [50, 100, 400, 3000]) {
    const g = map.zoomGrowth(scale, 100), large = map.symbolRadius(100, 100, 1) * g, small = map.symbolRadius(25, 100, 1) * g;
    assert.ok(Math.abs(large ** 2 / small ** 2 - 4) < 1e-12);
  }
});

test('pie wedges start at 12 o\'clock, debris first, and close the circle', () => {
  const [debris, burned] = map.pieWedges(1, 3);
  assert.equal(debris.start, -Math.PI / 2);
  assert.ok(Math.abs(debris.end - debris.start - Math.PI / 2) < 1e-12);
  assert.equal(burned.start, debris.end);
  assert.ok(Math.abs(burned.end - (debris.start + 2 * Math.PI)) < 1e-12);
  assert.deepEqual(map.pieWedges(0, 2).map(w => w.colour), [burned.colour]);
  assert.deepEqual(map.pieWedges(2, 0).map(w => w.colour), [debris.colour]);
  for (const bad of [[null, 1], [1, NaN], [-1, 2], [0, 0]]) assert.equal(map.pieWedges(...bad), null);
});

test('the mark drawn last wins a pointer, with a small minimum target', () => {
  const big = {x: 100, y: 100, r: 30}, small = {x: 110, y: 100, r: 1};
  assert.equal(map.markAt([big, small], 111, 101), small);
  assert.equal(map.markAt([big, small], 90, 100), big);
  assert.equal(map.markAt([big, small], 200, 200), null);
  assert.equal(map.markAt([], 0, 0), null);
});

test('popup shares show one decimal place and areas three significant figures', () => {
  global.window = global.window || {};
  const C = require(path.join(root, 'web/catalog.js'));
  assert.equal(map.popupWithUnit(47.1912, {kind: 'pct'}, C), '47.2%');
  assert.equal(map.popupWithUnit(0.04, {kind: 'pct'}, C), '< 0.1%');
  assert.equal(map.popupWithUnit(0, {kind: 'pct'}, C), '0%');
  assert.equal(map.popupWithUnit(null, {kind: 'pct'}, C), 'Unavailable');
  assert.equal(map.popupNumber(36.07, 'pct', C), '36.1');
  // Other kinds keep the catalogue's rounding.
  assert.equal(map.popupWithUnit(290517.4, {kind: 'mass'}, C), C.withUnit(290517.4, {kind: 'mass'}));
  assert.equal(map.popupNumber(0.6281, 'rate', C), '0.63');
  assert.equal(map.sig3(284618.2), '285,000');
  assert.equal(map.sig3(12.3456), '12.3');
  assert.equal(map.sig3(0.08532), '0.0853');
});

test('place facts: population, area, the main waste indicators and where the waste goes', () => {
  global.window = global.window || {};
  const C = require(path.join(root, 'web/catalog.js'));
  window.SPOTCatalog = C;
  const K = require(path.join(root, 'web/charts.js'));
  const outputs = Object.fromEntries(Object.entries(data.national.DZA.outputs).map(([k, v]) => [k, v.Mean]));
  const loading = map.placeFacts({population: 90563.8, rural: .5418, settlement: '12', loading: true}, C);
  assert.match(loading, /90,564/);
  assert.match(loading, /Dispersed rural area · 54\.2% rural/);
  assert.match(loading, /<dt>Area<\/dt><dd>…/);
  assert.doesNotMatch(loading, /Where the waste goes/);
  const html = map.placeFacts({population: 43438271, rural: .2035037, area: 2320000, outputs}, C, K);
  assert.match(html, /2,320,000 km²/);
  assert.match(html, /19 people\/km²/);
  assert.match(html, /20\.4% rural/);
  assert.match(html, /12,076,389 <span>t\/year<\/span>/);
  assert.match(html, /<dt>Collection coverage<\/dt><dd>83\.5%/);
  assert.match(html, /<dt>Waste pickers<\/dt><dd>77,301/);
  assert.match(html, /Where the waste goes/);
  // The eight destinations are the release's shares of waste generated: they sum to 100%.
  const total = K.WASTE_FATES.reduce((sum, [id]) => sum + outputs[id], 0);
  assert.ok(Math.abs(total - 100) < 1e-6, total);
  for (const [, label] of K.WASTE_FATES) assert.match(html, new RegExp(label));
  assert.match(html, /<span>Controlled disposal<\/span><b>66\.2%<\/b>/);
  assert.match(map.placeFacts({population: 0, outputs: {}}, C, K), /<dt>Waste generated<\/dt><dd>Unavailable/);
});
