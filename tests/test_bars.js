'use strict';
// The Charts tab's bar charts (web/bars.js): only things that add up are stacked, one basis per axis, and the
// values drawn are the release's own means.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../web/catalog.js');
const B = require('../web/bars.js');
const data = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'results.json'), 'utf8'));
const metricIds = new Set(data.metrics.map(m => m.family + ':' + m.id));
const places = {...data.national, ...data.aggregated};
const mean = (place, m) => places[place]?.[m.family]?.[m.id]?.Mean;
const sum = (place, ms) => ms.reduce((t, m) => t == null || !Number.isFinite(mean(place, m)) ? null : t + mean(place, m), 0);
const close = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

test('every split reads released metrics', () => {
  for (const split of B.SPLITS) for (const p of split.parts) for (const m of [...p.mass, ...(p.share || []), ...(p.perPerson ? [p.perPerson] : [])])
    assert.ok(metricIds.has(B.key(m)), `${split.id} ${p.label} reads ${B.key(m)}`);
});

test('the parts of every split add up to its total for every country and region', () => {
  for (const split of B.SPLITS) {
    const total = split.total ? split.total.mass : C.output(split.output).units.filter(u => u.kind === 'mass' || u.kind === 'people').map(u => C.source(u)).slice(0, 1);
    assert.equal(total.length, 1, split.id);
    let checked = 0;
    for (const place of Object.keys(places)) {
      const whole = sum(place, total), parts = split.parts.map(p => sum(place, p.mass));
      if (whole == null || parts.some(v => v == null)) continue;
      assert.ok(close(parts.reduce((a, b) => a + b, 0), whole), `${split.id} at ${place}: ${parts.reduce((a, b) => a + b, 0)} vs ${whole}`);
      checked++;
    }
    assert.ok(checked > 200, `${split.id} checked at ${checked} places`);
  }
});

test('released shares of a split add up to 100% and released per person values to the total per person', () => {
  for (const split of B.SPLITS) {
    if (split.parts.every(p => p.share)) for (const place of Object.keys(places)) {
      const shares = split.parts.map(p => sum(place, p.share));
      if (shares.some(v => v == null)) continue;
      assert.ok(Math.abs(shares.reduce((a, b) => a + b, 0) - 100) < 1e-9, `${split.id} shares at ${place}`);
    }
    if (split.parts.every(p => p.perPerson)) for (const place of Object.keys(places)) {
      const total = mean(place, {family: 'outputs', id: 'plas_em_per_cap'}), parts = split.parts.map(p => mean(place, p.perPerson));
      if (!Number.isFinite(total) || parts.some(v => !Number.isFinite(v))) continue;
      assert.ok(close(parts.reduce((a, b) => a + b, 0), total), `${split.id} per person at ${place}`);
    }
  }
});

test('a split never holds a total and its own part, or the same metric twice', () => {
  for (const split of B.SPLITS) {
    const ids = split.parts.flatMap(p => p.mass.map(B.key));
    assert.equal(new Set(ids).size, ids.length, split.id);
  }
});

test('released regional means are their countries summed, so countries can be split by group', () => {
  const field = {'UN Region': 'region', 'Income category': 'income', World: null};
  for (const g of data.groups) {
    if (!(g.scheme in field)) continue;
    const members = data.entities.filter(e => field[g.scheme] == null || e[field[g.scheme]] === g.name).map(e => e.id);
    const m = {family: 'outputs', id: 'plas_em'};
    assert.ok(close(members.reduce((t, id) => t + (mean(id, m) || 0), 0), mean(g.id, m)), g.id);
  }
});

test('splits by place come in tonnes or people, never per person', () => {
  for (const split of B.PLACE_SPLITS) {
    const units = B.stackUnits(split, 'plas_em');
    assert.deepEqual(units.map(u => u.unit), ['mass', 'share']);
    assert.ok(units.find(u => u.unit === 'share').calculated);
    assert.equal(B.stackUnits(split, 'pickers')[0].kind, 'people');
  }
  for (const group of B.placeOutputs()) for (const o of group.outputs) assert.ok(B.placeSpec(o.id), o.id);
});

test('people are not given per person', () => {
  const units = B.stackUnits(B.splitOf('exposed'));
  assert.equal(units.find(u => u.unit === 'per_person').available, false);
});

test('grouped measures keep the basis of the first and drop the rest', () => {
  const s = {measures: [{output: 'coverage', unit: 'pct_gen'}, {output: 'recycling', unit: 'pct_gen'}, {output: 'debris', unit: 'pct_em'}]};
  // coverage is a share of MSW generated excluding litter: a different basis from recycling's
  const kept = B.groupedMeasures(s);
  assert.deepEqual(kept.map(m => m.key), ['coverage']);
  const t = B.groupedMeasures({measures: [{output: 'recycling', unit: 'pct_gen'}, {output: 'incineration', unit: 'pct_gen'}, {output: 'debris', unit: 'pct_em'}]});
  assert.deepEqual(t.map(m => m.key), ['recycling', 'incineration']);
  for (const b of B.bases()) for (const m of B.measuresIn(b.id)) assert.equal(B.basisOf(m.spec), b.id);
});

// a tiny copy of what compare.js passes to build: released statistics by metric and place
function valuesFor(metrics, ids) {
  return new Map(metrics.map(m => [B.key(m), new Map(ids.map(id => {
    const v = places[id]?.[m.family]?.[m.id];
    return [id, v ? {mean: v.Mean, p5: v['5th percentile'], p95: v['95th percentile']} : null];
  }))]));
}
const nation = new Map(data.entities.map(e => [e.id, e]));
const place = id => { const e = nation.get(id), g = data.groups.find(x => x.id === id); return e ? {id, name: e.name, population: e.population} : {id, name: g.name, group: true, population: g.population, members: g.id === 'world:world' ? data.entities.map(x => x.id) : null}; };

test('stacked bars draw the released means, and their totals are the released totals', () => {
  const s = {style: 'stacked', split: 'em_source', stackUnit: 'mass', hidden: []};
  const ids = ['IND', 'NGA', 'world:world'], metrics = B.metricsFor(s);
  const model = B.build(s, ids.map(place), valuesFor(metrics, ids), nation);
  for (const r of model.rows) assert.ok(close(r.total, mean(r.id, {family: 'outputs', id: 'plas_em'})), r.id);
  assert.equal(model.spec.unit, 'mass');
  assert.equal(model.title, 'Plastic emissions by source');
});

test('shares use the released shares where the release has them', () => {
  const s = {style: 'stacked', split: 'em_fate', stackUnit: 'share', hidden: []};
  const metrics = B.metricsFor(s);
  assert.deepEqual(metrics.map(B.key).sort(), ['outputs:plas_burn_em_pct_em', 'outputs:plas_debris_em_pct_em']);
  const model = B.build(s, [place('IND')], valuesFor(metrics, ['IND']), nation);
  assert.ok(close(model.rows[0].values.p0, mean('IND', {family: 'outputs', id: 'plas_debris_em_pct_em'})));
  assert.equal(model.spec.calculated, false);
});

test('a split by income group adds each bar\'s countries, and adds up to the bar', () => {
  const s = {style: 'stacked', split: 'by_income', splitOutput: 'plas_em', stackUnit: 'mass', hidden: []};
  const metrics = B.metricsFor(s), ids = data.entities.map(e => e.id).concat('world:world');
  const model = B.build(s, [place('world:world')], valuesFor(metrics, ids), nation);
  const r = model.rows[0];
  assert.ok(close(r.total, mean('world:world', {family: 'outputs', id: 'plas_em'})));
  for (const code of C.INCOME_ORDER) assert.ok(close(r.values[code], mean('income-category:' + code.toLowerCase(), {family: 'outputs', id: 'plas_em'})), code);
});

test('hiding a part takes it out of the total and the ranking', () => {
  const s = {style: 'stacked', split: 'em_fate', stackUnit: 'mass', hidden: ['p1']};
  const metrics = B.metricsFor(s);
  const model = B.build(s, [place('IND')], valuesFor(metrics, ['IND']), nation);
  assert.ok(close(model.rows[0].total, mean('IND', {family: 'outputs', id: 'plas_debris_em'})));
  assert.deepEqual(model.shown.map(x => x.key), ['p0']);
});

test('single bars keep the released range; per person values calculated from means have none', () => {
  const ids = ['IND'];
  let s = {style: 'bars', output: 'plas_em', unit: 'mass', range: true};
  let model = B.build(s, ids.map(place), valuesFor(B.metricsFor(s), ids), nation);
  assert.ok(model.range); assert.ok(model.rows[0].lo < model.rows[0].values.v && model.rows[0].values.v < model.rows[0].hi);
  s = {style: 'bars', output: 'litter', unit: 'per_person', range: true};
  model = B.build(s, ids.map(place), valuesFor(B.metricsFor(s), ids), nation);
  assert.equal(model.range, false);
});

test('rows order largest first, smallest first or A to Z, with unavailable values last', () => {
  const rows = [{name: 'B', v: 2}, {name: 'A', v: null}, {name: 'C', v: 5}];
  assert.deepEqual(B.order(rows, 'desc', r => r.v).map(r => r.name), ['C', 'B', 'A']);
  assert.deepEqual(B.order(rows, 'asc', r => r.v).map(r => r.name), ['B', 'C', 'A']);
  assert.deepEqual(B.order(rows, 'az').map(r => r.name), ['A', 'B', 'C']);
});
