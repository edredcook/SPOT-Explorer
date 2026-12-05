'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
global.window = {};
const C = require('../web/catalog.js');
window.SPOTCatalog = C;
const M = require('../web/mfa.js');
const data = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'results.json'), 'utf8'));
const processIds = new Set(data.metrics.filter(m => m.family === 'processes').map(m => m.id));
const profile = id => ({...(data.national[id] || data.aggregated[id])});
const places = [...Object.keys(data.national), ...Object.keys(data.aggregated)];
const SAMPLE = ['IND', 'USA', 'GBR', 'NGA', 'CHN', 'BRA', 'world:world'];
const near = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
// A poster-like geometry, so the layout can run without a browser.
const geometry = {H: 500, gap: 20, vgap: 2, minLink: 1.2, minH: n => n.st && n.st.mean === 0 ? 2 : 0, colX: (c, n) => 150 + c * 650 / (n - 1), colW: () => 22};
const each = fn => { for (const material of ['msw', 'plastic']) for (const level of M.LEVELS) fn(material, level, M.levelConfig(material, level)); };

test('every flow and stage names released processes, and the flow terms are the agreed ones', () => {
  each((material, level, cfg) => {
    for (const n of cfg.nodes) for (const id of [...n.ids, ...(n.total ? [n.total] : [])]) assert.ok(processIds.has(id), `${material} ${level} ${n.id}: ${id}`);
    for (const l of cfg.links) {
      for (const id of l.ids) assert.ok(processIds.has(id), `${material} ${level} ${l.name}: ${id}`);
      assert.equal(l.rest ? l.ids.length : l.ids.length > 0, l.rest ? 0 : true, `${material} ${level} ${l.name}`);
    }
    const words = [...cfg.heads, ...cfg.nodes.map(n => n.label), ...cfg.links.map(l => l.name)].join(' | ');
    assert.doesNotMatch(words, /Sent to|openly|Openly|Sent on/, `${material} ${level}`);
  });
  assert.deepEqual(M.levelConfig('msw', 'standard').heads, ['Generated', 'Collection', 'Transport', 'Control', 'Destination']);
  assert.deepEqual(M.DESTINATIONS.map(d => d.key), ['recycle', 'compost', 'incin', 'controlled', 'retained', 'burn', 'env']);
});

test('the MSW flows follow the release’s mass balance at every level', () => {
  // A stage's released mean equals what flows out of it, so no flow is missing or doubled.
  for (const id of SAMPLE) {
    const p = profile(id);
    for (const level of M.LEVELS) {
      const cfg = M.levelConfig('msw', level);
      for (const n of cfg.nodes) {
        const outs = cfg.links.filter(l => l.s === n.id);
        if (!outs.length) continue;
        const own = M.statOf(p, n.ids).mean, out = outs.reduce((a, l) => a + M.statOf(p, l.ids).mean, 0);
        assert.ok(near(own, out), `${id} ${level} ${n.id}: ${own} vs ${out}`);
      }
    }
    // Collected for recycling may show P13's range because P13 is exactly informal plus formal.
    assert.ok(near(p.processes.P13.Mean, p.processes.P14.Mean + p.processes.P15.Mean), `${id} P13`);
  }
});

test('destinations run best to worst, stages never overlap, and every place lays out', () => {
  for (const id of places) each((material, level, cfg) => {
    const L = M.layout(profile(id), material, level, geometry);
    assert.ok(L, `${id} ${material} ${level}`);
    const last = L.cols[L.ncol - 1].order.filter(n => !n.virtual);
    assert.deepEqual(last.map(n => n.id), cfg.nodes.filter(n => n.col === L.ncol - 1).map(n => n.id), `${id} ${material} ${level} order`);
    last.slice(1).forEach((n, i) => assert.ok(n.y >= last[i].y + last[i].h - 1e-6, `${id} ${material} ${level} ${n.id}`));
    for (const c of L.cols) c.order.slice(1).forEach((n, i) => assert.ok(n.y >= c.order[i].y + c.order[i].h - 1e-6, `${id} ${material} ${level} overlap`));
  });
});

test('band widths are released means on one scale, and ranges are never summed', () => {
  for (const id of SAMPLE) each((material, level) => {
    const p = profile(id), L = M.layout(p, material, level, geometry);
    for (const l of L.links) {
      assert.ok(Math.abs(l.w - Math.max(geometry.minLink, l.st.mean * L.k)) < 1e-9, `${id} ${l.name}`);
      if (l.ids.length === 1) { assert.equal(l.st.mean, p.processes[l.ids[0]].Mean); assert.equal(l.st.p95, p.processes[l.ids[0]]['95th percentile']); }
      if (l.ids.length > 1) { assert.equal(l.st.p5, null); assert.equal(l.st.p95, null); assert.equal(l.st.summed, true); }
    }
    for (const n of L.nodes) {
      if (n.st.summed || n.st.unreleased) { assert.equal(n.st.p5, null, n.id); assert.equal(n.st.p95, null, n.id); }
      // A bar is at least as tall as the bands that leave it or arrive at it.
      assert.ok(n.h + 1e-9 >= n.ins.reduce((a, l) => a + l.w, 0) && n.h + 1e-9 >= n.outs.reduce((a, l) => a + l.w, 0), `${id} ${n.id}`);
    }
  });
});

test('unpublished plastic flows are the rest of the mass balance, never negative and never given a figure', () => {
  for (const id of places) for (const level of M.LEVELS) {
    const p = profile(id), L = M.layout(p, 'plastic', level, geometry);
    const ghosts = L.all.filter(l => l.rest);
    assert.ok(ghosts.length >= 2, `${id} ${level}`);
    for (const l of ghosts) { assert.ok(l.st.mean >= 0, `${id} ${level} ${l.name}`); assert.equal(l.st.unreleased, true); }
    const rows = M.tableRows(L, p);
    for (const r of rows.filter(r => r.id === null)) assert.equal(r.stats, null, `${id} ${r.label}`);
    const rejects = rows.filter(r => /rejects/.test(r.label));
    assert.equal(rejects.length, 2);
    for (const r of rejects) { assert.equal(r.stats.p5, null); assert.ok(near(r.stats.mean, r.id.split(' + ').reduce((a, x) => a + p.processes[x].Mean, 0))); }
  }
  // Detailed plastic lists each destination's rigid and flexible parts, which add up to it.
  const p = profile('IND'), L = M.layout(p, 'plastic', 'detailed', geometry);
  for (const n of L.nodes.filter(n => n.split)) assert.ok(near(n.split.reduce((a, s) => a + s.st.mean, 0), n.st.mean), n.id);
});

test('the data table lists every flow of the level shown', () => {
  const p = profile('IND');
  each((material, level, cfg) => {
    const rows = M.tableRows(M.layout(p, material, level, geometry), p);
    assert.equal(rows.length, cfg.links.length + (material === 'plastic' ? 2 : 0), `${material} ${level}`);
    for (const r of rows) assert.ok(r.label && r.from && r.to, `${material} ${level} ${r.label}`);
  });
  const standard = M.tableRows(M.layout(p, 'msw', 'standard', geometry), p);
  assert.deepEqual(standard.map(r => r.id), M.ROUTES.map(r => M.MSW_IDS[r[0]]));
});
