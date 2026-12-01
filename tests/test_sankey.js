'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
global.window = {};
const S = require('../web/sankey.js');
const data = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'results.json'), 'utf8'));
const processIds = new Set(data.metrics.filter(m => m.family === 'processes').map(m => m.id));
const profile = id => ({...(data.national[id] || data.aggregated[id])});
const PLACES = ['IND', 'GBR', 'NGA', 'USA', 'world:world'];
const close = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));

test('every band and node is a released process', () => {
  for (const l of S.LINKS) assert.ok(processIds.has(l.id), l.id);
  for (const n of S.NODES) if (n.process) assert.ok(processIds.has(n.process), n.process);
});

test('mass balances: each node takes in what it passes on, and the fates add up to generation', () => {
  for (const id of PLACES) {
    const v = S.values(profile(id));
    assert.ok(v, id);
    for (const n of S.NODES) {
      const ins = S.LINKS.filter(l => l.target === n.id).reduce((a, l) => a + v.links[l.id].mean, 0);
      const outs = S.LINKS.filter(l => l.source === n.id).reduce((a, l) => a + v.links[l.id].mean, 0);
      if (n.stage > 0) assert.ok(close(ins, v.nodes[n.id].mean), `${id} ${n.id} in`);
      if (n.stage < S.STAGES.length - 1) assert.ok(close(outs, v.nodes[n.id].mean), `${id} ${n.id} out`);
    }
    const fates = S.fateShares(v);
    assert.ok(close(Object.values(fates).reduce((a, b) => a + b, 0), 1), `${id} fates`);
  }
});

test('final fates run best to worst, and merged fates carry no summed range', () => {
  const finals = S.NODES.filter(n => n.stage === S.STAGES.length - 1).map(n => n.fate);
  const order = S.FATES.map(f => f.id);
  for (let i = 1; i < finals.length; i++) assert.ok(order.indexOf(finals[i]) >= order.indexOf(finals[i - 1]), finals.join());
  const v = S.values(profile('IND'));
  for (const id of ['burned', 'debris']) { assert.equal(v.nodes[id].p5, null); assert.ok(v.nodes[id].summed.length > 1); }
});

test('layout: band widths follow the means, bands fill their nodes, and nodes in a column never overlap', () => {
  for (const id of PLACES) for (const width of [760, 1200]) {
    const g = S.layout(S.values(profile(id)), width), byId = new Map(g.nodes.map(n => [n.id, n]));
    for (const l of g.links) assert.ok(close(l.w, l.share * g.k), `${id} ${l.id} width`);
    for (const n of S.NODES) {
      const node = byId.get(n.id), outs = g.links.filter(l => S.LINKS.find(x => x.id === l.id).source === n.id);
      if (outs.length) {
        assert.ok(Math.abs(Math.min(...outs.map(l => l.sy)) - node.y) < 1e-6, `${id} ${n.id} top`);
        assert.ok(Math.abs(Math.max(...outs.map(l => l.sy + l.w)) - (node.y + node.h)) < 1e-6, `${id} ${n.id} bottom`);
      }
    }
    for (let stage = 0; stage < S.STAGES.length; stage++) {
      const column = S.NODES.filter(n => n.stage === stage).map(n => byId.get(n.id));
      for (let i = 1; i < column.length; i++) assert.ok(column[i].y >= column[i - 1].y + column[i - 1].h, `${id} ${column[i].id} overlaps`);
      for (const n of column) assert.ok(n.y >= 0 && n.y + n.h <= g.height, `${id} ${n.id} inside`);
    }
  }
});

test('an incomplete flow gives no chart rather than a partial one', () => {
  const p = profile('IND'), processes = {...p.processes};
  delete processes.P19;
  assert.equal(S.values({...p, processes}), null);
});

test('table rows list generation then every band once, with shares of generation', () => {
  const rows = S.rows(S.values(profile('NGA')));
  assert.equal(rows.length, S.LINKS.length + 1);
  assert.equal(rows[0].id, 'P1'); assert.ok(close(rows[0].share, 100));
  assert.equal(new Set(rows.map(r => r.id)).size, rows.length);
});
