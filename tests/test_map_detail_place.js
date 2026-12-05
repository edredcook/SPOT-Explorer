'use strict';
// The Maps tab's two settings: Detail (what the colours show) and the place
// (where you are). A click goes to a place and never changes Detail.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const map = require(path.join(root, 'web/map.js'));
const data = JSON.parse(fs.readFileSync(path.join(root, 'data/results.json'), 'utf8'));
const entity = id => data.entities.find(e => e.id === id);

test('the trail finds a country\'s group in the grouping shown', () => {
  assert.equal(map.groupFor(entity('KEN'), 'UN Region', data.groups).name, 'Africa');
  assert.equal(map.groupFor(entity('KEN'), 'UN Subregion', data.groups).name, 'Sub-Saharan Africa');
  assert.equal(map.groupFor(entity('KEN'), 'UN Intermediate region', data.groups).name, 'Eastern Africa');
  assert.equal(map.groupFor(entity('KEN'), 'Income category', data.groups).id, 'income-category:lmc');
  // No group of its own in the whole-world grouping.
  assert.equal(map.groupFor(entity('KEN'), 'World', data.groups), null);
});

test('a country outside any intermediate region is placed in its subregion', () => {
  assert.equal(entity('IND').intermediate_region, 'NA');
  const group = map.groupFor(entity('IND'), 'UN Intermediate region', data.groups);
  assert.equal(group.scheme, 'UN Subregion');
  assert.equal(group.name, 'Southern Asia');
});

test('every grouping but the world names each country\'s group by an entity field', () => {
  const schemes = new Set(data.groups.map(g => g.scheme));
  schemes.delete('World');
  for (const scheme of schemes) {
    const field = map.SCHEME_FIELDS[scheme];
    assert.ok(field, scheme);
    const names = new Set(data.groups.filter(g => g.scheme === scheme).map(g => g.name));
    for (const e of data.entities) assert.ok(e[field] === 'NA' || names.has(e[field]), `${e.id} ${scheme} ${e[field]}`);
  }
  // The server's list of groupings and fields (site_api.SCHEMES) agrees.
  const server = fs.readFileSync(path.join(root, 'site_api.py'), 'utf8');
  for (const [scheme, field] of Object.entries(map.SCHEME_FIELDS)) assert.ok(server.includes(`'${scheme}': '${field}'`), scheme);
});

test('a place card offers one step finer, and only as a choice', () => {
  assert.equal(map.stepFor('group', 'regional', true), 'Show its countries');
  assert.equal(map.stepFor('country', 'national', true), 'Show its municipalities');
  // Already at municipal detail, or an output with no municipal release: no step.
  assert.equal(map.stepFor('country', 'municipal', true), '');
  assert.equal(map.stepFor('country', 'national', false), '');
  // A group seen at Countries detail is already showing its countries.
  assert.equal(map.stepFor('group', 'national', true), '');
  assert.equal(map.stepFor('municipality', 'municipal', true), '');
});

test('a hover never promises that a click changes the detail', () => {
  for (const level of ['regional', 'national']) {
    for (const kind of ['group', 'country']) assert.equal(map.hintFor(kind, level), 'Click to zoom to it');
  }
  // At municipal detail, clicking another country is how you get its municipalities.
  assert.equal(map.hintFor('country', 'municipal'), 'Click to see its municipalities');
  assert.equal(map.hintFor('municipality', 'municipal'), 'Click to pin details');
  assert.equal(map.hintFor('none', 'national'), '');
});

test('the map code no longer falls back to another tab\'s country or to India', () => {
  const source = fs.readFileSync(path.join(root, 'web/map.js'), 'utf8');
  assert.ok(!source.includes('getEntity'), 'municipal detail must not borrow the country chosen on another tab');
  assert.ok(!/'IND'/.test(source), 'no default country for municipal detail');
});
