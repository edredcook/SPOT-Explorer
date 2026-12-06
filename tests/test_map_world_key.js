'use strict';
// At Municipalities every country shares one colour key built from all the
// world's municipalities, so a colour means the same value in every country
// (Ed, 6 Dec 2026). Before, each country had its own key: Germany's
// municipalities (top 86 t of plastic emissions) looked darker than Nigeria's
// (top 306,000 t).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const map = require(path.join(root, 'web/map.js'));
const C = require(path.join(root, 'web/catalog.js'));
const d3 = require(path.join(root, 'web/vendor/d3.v7.9.0.min.js'));
const ranges = JSON.parse(fs.readFileSync(path.join(root, 'data/municipal_ranges.json'), 'utf8'));
const world = metric => ({metric: ranges.metrics[metric], per_person: ranges.per_person[metric] || null});
const spec = (output, unit) => C.resolve(output, unit, 'municipal');
const ramp = d3.interpolateRgbBasis(['#fbe6a2', '#f3ce2f', '#f8941c', '#b84c97', '#4a1f4f']);

test('masses step in powers of ten across the whole world range', () => {
  const scale = map.worldScale(world('plas_em'), spec('plas_em', 'mass'));
  assert.equal(scale.world, true);
  assert.deepEqual(scale.steps, [.1, 1, 10, 100, 1e3, 1e4, 1e5, 1e6]);
  assert.equal(scale.fraction(.1), 0); assert.equal(scale.fraction(1e6), 1);
  assert.ok(Math.abs(scale.fraction(1e3) - 4 / 7) < 1e-12, 'each step takes an equal share of the key');
  assert.ok(Math.abs(scale.inverse(scale.fraction(86)) - 86) < 1e-9);
  assert.equal(scale.fraction(0), 0, 'zero takes the lightest colour');
  assert.equal(scale.fraction(.01), 0, 'values below the first step take the lightest colour');
  // Germany's largest municipality (86 t) is pale but tinted, well below Nigeria's (306,000 t).
  assert.ok(scale.fraction(86) > .35 && scale.fraction(86) < .5);
  assert.ok(scale.fraction(306499) > .9);
  assert.notEqual(map.valueColour(86, scale, ramp), map.valueColour(306499, scale, ramp));
});

test('the key is the same whichever country is chosen', () => {
  const a = map.worldScale(world('plas_em'), spec('plas_em', 'mass')), b = map.worldScale(world('plas_em'), spec('plas_em', 'mass'));
  for (const v of [0, .5, 86, 3890, 306499]) assert.equal(map.valueColour(v, a, ramp), map.valueColour(v, b, ramp));
});

test('released and calculated per-person units read their own world range', () => {
  const released = map.worldScale(world('plas_em_per_cap'), spec('plas_em', 'per_person'));
  assert.deepEqual(released.steps, [.01, .1, 1, 10, 100]);
  const calculated = spec('litter', 'per_person');
  assert.equal(calculated.calculated, true);
  const scale = map.worldScale(world('plas_litter_em'), calculated);
  const r = ranges.per_person.plas_litter_em;
  assert.ok(scale.steps[0] <= r.low && scale.steps.at(-1) >= r.max, 'the calculated unit uses mass per person, not mass');
});

test('shares run linearly from zero to the largest share anywhere', () => {
  const scale = map.worldScale(world('uncol_em_pct_gen'), spec('uncollected', 'pct_gen'));
  assert.equal(scale.linear, true); assert.equal(scale.steps, undefined);
  assert.equal(scale.max, ranges.metrics.uncol_em_pct_gen.max);
  assert.equal(scale.fraction(0), 0); assert.equal(scale.fraction(ranges.metrics.uncol_em_pct_gen.max), 1);
});

test('without a world range the map falls back to the chosen country', () => {
  assert.equal(map.worldScale(null, spec('plas_em', 'mass')), null);
  assert.equal(map.worldScale({metric: null, per_person: null}, spec('plas_em', 'mass')), null);
  assert.equal(map.worldScale({metric: {count: 3, max: 0, low: null}}, spec('plas_em', 'mass')), null);
});

test('every municipal output has a usable world range', () => {
  for (const group of C.GROUPS) for (const output of group.outputs) for (const unit of C.unitsFor(output.id, 'municipal')) {
    if (!unit.available) continue;
    const metric = C.source(unit).id, scale = map.worldScale(world(metric), unit);
    assert.ok(scale, output.id + ' ' + unit.unit);
    if (scale.steps) assert.ok(scale.steps.length >= 2 && scale.steps.length <= 11, output.id + ' ' + unit.unit + ': ' + scale.steps.length + ' steps');
  }
});

test('the key labels each step of ten, with no line under its title', () => {
  const s = {level: 'municipal', country: 'NGA', nearCount: 4, style: 'choropleth', spec: spec('plas_em', 'mass'), municipal: {country: {name: 'Nigeria'}}};
  s.scale = map.worldScale(world('plas_em'), s.spec);
  const parts = map.legendParts(s, C, ramp);
  // Ed, 6 Dec 2026: no explanatory text in the key (it said "Mean · one key for municipalities worldwide, ..." or
  // "colours scaled to all countries (log scale)")
  assert.equal(parts.sub, '');
  for (const level of ['national', 'regional']) assert.equal(map.legendParts({...s, level, scale: {...s.scale, world: false, steps: null, max: 10, count: 3, inverse: t => t * 10}}, C, ramp).sub, '', level);
  const labels = [...parts.body.matchAll(/<span style="left:[^"]+">([^<]*)<\/span>/g)].map(m => m[1]);
  assert.deepEqual(labels, ['≤ 0.1', '1', '10', '100', '1k', '10k', '100k', '1m']);
  assert.doesNotMatch(parts.body, /countries around Nigeria use the same colours/, 'no need to say the neighbours share the key');
  // Circles and the two-variable map still scale to the chosen country, and say so.
  assert.match(map.nearNote({...s, style: 'symbols'}), /Circles in the countries around Nigeria/);
});

test('a key with many steps labels every other one and keeps both ends', () => {
  const s = {level: 'municipal', country: 'IND', nearCount: 0, style: 'choropleth', spec: spec('recycling_em', 'mass'), municipal: {country: {name: 'India'}}};
  s.scale = map.worldScale({metric: {count: 9, low: .0005, max: 11171}}, s.spec);
  assert.equal(s.scale.steps.length, 10);
  const body = map.legendParts(s, C, ramp).body;
  const labels = [...body.matchAll(/<span style="left:[^"]+">([^<]*)<\/span>/g)].map(m => m[1]);
  assert.deepEqual(labels, ['≤ 0.0001', '0.01', '1', '100', '100k']);
});
