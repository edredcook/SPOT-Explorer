'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
global.window = {};
const C = require('../web/catalog.js');
window.SPOTCatalog = C;
const K = require('../web/charts.js');
const data = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'results.json'), 'utf8'));
const processIds = new Set(data.metrics.filter(m => m.family === 'processes').map(m => m.id));
const profile = id => ({...(data.national[id] || data.aggregated[id])});

test('the Sankey uses released processes, and each split adds up exactly to its parent mean', () => {
  for (const node of K.SANKEY) assert.ok(processIds.has(node.id), node.id);
  for (const id of ['IND', 'GBR', 'NGA', 'world:world']) {
    const p = profile(id), mean = pid => p.processes[pid].Mean;
    for (const parent of K.SANKEY.filter(n => K.SANKEY.some(c => c.parent === n.id))) {
      const children = K.SANKEY.filter(c => c.parent === parent.id).reduce((a, c) => a + mean(c.id), 0);
      assert.ok(Math.abs(children - mean(parent.id)) <= 1e-6 * Math.max(1, mean(parent.id)), `${id} ${parent.id}`);
    }
  }
});

test('MFA flows name released processes; plastic flows the release does not publish stay unnamed', () => {
  for (const [id] of K.MSW_FLOWS) assert.ok(processIds.has(id), id);
  for (const [id] of K.PLASTIC_FLOWS) if (id) assert.ok(processIds.has(id), id);
  assert.ok(K.PLASTIC_FLOWS.some(([id]) => id === null));
});

test('emissions by source add up to the released plastic emissions, in mass and per person', () => {
  for (const id of ['IND', 'USA', 'BRA']) {
    const p = profile(id), entity = data.entities.find(e => e.id === id);
    const mass = K.sourceParts(p, entity.population, false).reduce((a, x) => a + x.value, 0);
    const released = p.outputs.plas_em.Mean;
    assert.ok(Math.abs(mass - released) <= 1e-6 * released, `${id} mass`);
    for (const s of C.SOURCES) {
      const parts = K.sourceParts(p, entity.population, false).filter(x => x.source === s.id).reduce((a, x) => a + x.value, 0);
      assert.ok(Math.abs(parts - p.outputs[s.total].Mean) <= 1e-6 * Math.max(1, parts), `${id} ${s.id}`);
    }
    const perPerson = K.sourceParts(p, entity.population, true).reduce((a, x) => a + x.value, 0);
    assert.ok(Math.abs(perPerson - p.outputs.plas_em_per_cap.Mean) / p.outputs.plas_em_per_cap.Mean < 1e-3, `${id} per person`);
  }
});

test('released statistics are copied, and missing ones stay null', () => {
  const s = K.stat(profile('IND'), 'processes', 'P1');
  assert.equal(s.mean, data.national.IND.processes.P1.Mean);
  assert.equal(s.p95, data.national.IND.processes.P1['95th percentile']);
  assert.deepEqual(K.stat(profile('IND'), 'processes', 'nope'), {mean: null, p5: null, q1: null, median: null, q3: null, p95: null});
  assert.equal(K.sumMeans(profile('IND'), ['P2', 'nope']), null);
  assert.equal(K.tonnes(0), '0 t'); assert.equal(K.tonnes(.3), '< 1 t'); assert.equal(K.tonnes(2500000), '2.5 Mt');
});

test('popup mini charts read the release’s own percentage outputs', () => {
  const outputs = Object.fromEntries(Object.entries(data.national.IND.outputs).map(([k, v]) => [k, v.Mean]));
  const html = K.emissionMix(outputs);
  assert.match(html, /Debris/); assert.match(html, /Uncollected waste/);
  assert.doesNotMatch(html, /NaN|undefined/);
  // Shares show one decimal place.
  assert.doesNotMatch(html, /(>|: )\d+\.\d{2,}%/);
  const one = K.emissionMix({plas_debris_em_pct_em: 17.649, plas_burn_em_pct_em: 82.351});
  assert.match(one, /<b>17\.6%<\/b>/); assert.match(one, /<b>82\.4%<\/b>/);
});
