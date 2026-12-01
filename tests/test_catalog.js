'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../web/catalog.js');
const data = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'results.json'), 'utf8'));
const metricIds = new Set(data.metrics.map(m => m.family + ':' + m.id));

test('every unit in the output menu names a released metric, or is marked missing or calculated', () => {
  for (const group of C.GROUPS) for (const output of group.outputs) {
    assert.ok(output.units.length, output.id);
    for (const spec of output.units) {
      if (spec.missing) continue;
      const source = C.source(spec);
      assert.ok(metricIds.has(source.family + ':' + source.id), `${output.id} ${spec.unit} reads ${source.family}:${source.id}`);
      if (spec.calculated) assert.equal(spec.kind, 'rate');
    }
  }
});

test('one menu entry per output, with units kept separate', () => {
  const ids = C.GROUPS.flatMap(g => g.outputs.map(o => o.id));
  assert.equal(new Set(ids).size, ids.length);
  const controlled = C.output('controlled');
  assert.deepEqual(controlled.units.map(u => u.unit), ['pct_gen', 'pct_disp', 'mass', 'per_person']);
  assert.equal(C.resolve('controlled', 'pct_gen', 'national').metric.id, 'cont_disp_pct_gen');
});

test('dioxin and PCB outputs stay off the menus until their unit is confirmed', () => {
  const sources = C.GROUPS.flatMap(g => g.outputs.flatMap(o => o.units.filter(u => !u.missing).map(u => C.source(u).id)));
  assert.ok(!sources.some(id => /PCDD|PCB/.test(id)));
});

test('municipal maps only offer released outputs; processes and coefficients stay national and regional', () => {
  assert.equal(C.outputAvailable('plas_em', 'municipal'), true);
  assert.equal(C.outputAvailable('co2', 'municipal'), false);
  assert.equal(C.outputAvailable('co2', 'national'), true);
  assert.equal(C.resolve('controlled', 'mass', 'municipal').unit, 'pct_gen', 'falls back to a released unit');
  assert.equal(C.resolve('flexible', 'pct_plastic', 'national').unit, 'mass', 'missing units are never chosen');
});

test('calculated per person values divide the released mean by the released population, and keep no range', () => {
  const spec = C.resolve('rigid', 'per_person', 'national');
  assert.equal(spec.calculated, true);
  const stats = C.statistics({mean: 2000, p5: 1000, q1: 1500, median: 1900, q3: 2500, p95: 3000}, spec, 1000000);
  assert.equal(stats.mean, 2);
  assert.equal(stats.p5, null); assert.equal(stats.p95, null); assert.equal(stats.calculated, true);
  assert.equal(C.statistics({mean: 5}, spec, 0).mean, null);
  const released = C.statistics({mean: 1, p5: 0, q1: .5, median: .9, q3: 1.4, p95: 2}, C.resolve('plas_em', 'per_person', 'national'), 10);
  assert.deepEqual([released.mean, released.p5, released.q3], [1, 0, 1.4]);
});

test('display rounding keeps zero, small values and unavailable distinct', () => {
  assert.equal(C.format(0, 'mass'), '0');
  assert.equal(C.format(.4, 'mass'), '< 1');
  assert.equal(C.format(1234.6, 'mass'), '1,235');
  assert.equal(C.format(.004, 'pct'), '< 0.01');
  assert.equal(C.format(12.345, 'rate'), '12.35');
  assert.equal(C.format(1e-12, 'rate'), '≈ 0');
  assert.equal(C.format(null, 'mass'), 'Unavailable');
  assert.equal(C.format(NaN, 'pct'), 'Unavailable');
  assert.equal(C.withUnit(12.5, {kind: 'pct'}), '12.50%');
});

test('ranks are competition ranks on means and leave unavailable values unranked', () => {
  const r = C.ranks([{id: 'a', v: 3}, {id: 'b', v: 5}, {id: 'c', v: 3}, {id: 'd', v: null}], x => x.v);
  assert.deepEqual([...r.ranks], [['b', 1], ['a', 2], ['c', 2]]);
  assert.equal(r.count, 3);
  assert.equal(C.ordinal(1), '1st'); assert.equal(C.ordinal(12), '12th'); assert.equal(C.ordinal(23), '23rd'); assert.equal(C.ordinal(111), '111th');
});

test('income groups and unassigned groups have readable names', () => {
  assert.equal(C.groupName({scheme: 'Income category', name: 'LMC'}), 'Lower middle income');
  assert.equal(C.groupName({scheme: 'UN Region', name: 'NA'}), 'Not assigned (UN Region)');
  assert.equal(C.groupName({scheme: 'UN Region', name: 'Asia'}), 'Asia');
});

test('World Bank regions are named as such, except in lists headed by their scheme', () => {
  const ssa = {scheme: 'World Bank region', name: 'Sub-Saharan Africa'};
  assert.equal(C.groupName(ssa), 'Sub-Saharan Africa (World Bank)');
  assert.equal(C.groupName(ssa, true), 'Sub-Saharan Africa');
  assert.equal(C.groupName({scheme: 'UN Subregion', name: 'Sub-Saharan Africa'}), 'Sub-Saharan Africa');
  assert.equal(C.shortName('Sub-Saharan Africa (World Bank)'), 'Sub-Saharan Africa (WB)');
  assert.equal(C.shortName('Middle East, North Africa, Afghanistan & Pakistan (World Bank)'), 'MENA, Afg. & Pakistan (WB)');
});

test('World Bank region values keep the mean only and say why', () => {
  const v = {mean: 10, p5: null, q1: null, median: null, q3: null, p95: null, calculated: true};
  const mass = C.resolve('plas_em', 'mass', 'national'), perPerson = C.resolve('rigid', 'per_person', 'national');
  const stats = C.statistics(v, mass, 1000);
  assert.equal(stats.mean, 10); assert.equal(stats.median, null); assert.equal(stats.region, true); assert.equal(stats.calculated, true);
  assert.equal(C.calculatedNote(stats), C.REGION_NOTE);
  assert.equal(C.statistics(v, perPerson, 1000).mean, 10, 'calculated per person: mean × 1,000 ÷ population');
  const released = C.statistics({mean: 1, p5: 0, q1: .5, median: 1, q3: 1.5, p95: 2}, mass, 1);
  assert.equal(released.region, false); assert.equal(released.calculated, false); assert.equal(released.p95, 2);
});

test('region filters keep UN and World Bank regions with the same name apart', () => {
  const sudan = {region: 'Africa', wb_region: 'Sub-Saharan Africa'}, india = {region: 'Asia', wb_region: 'South Asia'};
  assert.equal(C.regionFilter('all')(sudan), true);
  assert.equal(C.regionFilter('wb_region:Sub-Saharan Africa')(sudan), true);
  assert.equal(C.regionFilter('region:Sub-Saharan Africa')(sudan), false);
  assert.equal(C.regionFilter('region:Asia')(india), true);
  assert.equal(C.regionFilter('wb_region:South Asia')(sudan), false);
});

test('short chart names cover released names only, and are shorter', () => {
  const groups = Array.isArray(data.groups) ? data.groups : Object.values(data.groups);
  const worldBank = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'world_bank_regions.json'), 'utf8')).regions
    .map(r => C.groupName({scheme: C.WB, name: r.name}));
  const released = new Set([...data.entities.map(e => e.name), ...groups.map(g => g.name), ...worldBank]);
  for (const [full, short] of Object.entries(C.SHORT_NAMES)) {
    assert.ok(released.has(full), `${full} is a released or World Bank region name`);
    assert.ok(short.length < full.length && short.length <= 26, short);
  }
  assert.equal(C.shortName('Democratic Republic of the Congo'), 'Dem. Rep. Congo');
  assert.equal(C.shortName('India'), 'India');
  const longest = Math.max(...[...released].map(n => C.shortName(n).length));
  assert.ok(longest <= 26, `longest chart label is ${longest} characters`);
});
