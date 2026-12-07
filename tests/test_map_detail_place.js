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

// Income groups have their own Detail tab beside Regions, as they are not regions (Ed, 6 Dec 2026).
const C = require(path.join(root, 'web/catalog.js'));
const html = name => fs.readFileSync(path.join(root, 'web', name), 'utf8');

test('Detail has an Income groups tab beside Regions, and Grouping no longer lists income', () => {
  for (const page of ['index.html', 'globe.html']) {
    const detail = html(page).match(/<div id="map-resolution"[\s\S]*?<\/div>/)[0];
    assert.deepEqual([...detail.matchAll(/data-level="([a-z]+)"[^>]*>([^<]+)</g)].map(m => [m[1], m[2]]),
      [['regional', 'Regions'], ['income', 'Income groups'], ['national', 'Countries'], ['municipal', 'Municipalities']], page);
    const grouping = html(page).match(/<select id="map-grouping">[\s\S]*?<\/select>/)[0];
    assert.ok(!grouping.includes('Income category'), page);
  }
});

test('the Income groups tab is the regional level with the income grouping', () => {
  assert.equal(map.detailOf({level: 'regional', scheme: 'Income category'}), 'income');
  assert.equal(map.detailOf({level: 'regional', scheme: 'UN Subregion'}), 'regional');
  assert.equal(map.detailOf({level: 'national', scheme: 'Income category'}), 'national');
  assert.deepEqual(map.detailMove({level: 'national', scheme: 'UN Region'}, 'income'), {level: 'regional', scheme: 'Income category'});
  // Regions goes back to the last regional grouping, or UN regions.
  assert.deepEqual(map.detailMove({level: 'regional', scheme: 'Income category', regionScheme: 'OECD region'}, 'regional'), {level: 'regional', scheme: 'OECD region'});
  assert.deepEqual(map.detailMove({level: 'national', scheme: 'Income category'}, 'regional'), {level: 'regional', scheme: 'UN Region'});
  assert.deepEqual(map.detailMove({level: 'regional', scheme: 'UN Subregion'}, 'regional'), {level: 'regional', scheme: 'UN Subregion'});
  // Countries and Municipalities keep the grouping, for the trail.
  assert.deepEqual(map.detailMove({level: 'regional', scheme: 'Income category'}, 'national'), {level: 'national', scheme: 'Income category'});
});

test('income groups take the Nature paper\'s colours on their own tab only', () => {
  assert.deepEqual(C.INCOME_COLOURS, {LIC: '#92D33F', LMC: '#677DC7', UMC: '#AE7DC5', HIC: '#F36181'});
  const row = {id: 'income-category:lmc', name: 'Lower middle income', scheme: 'Income category', stats: {mean: 3e7}};
  assert.equal(C.incomeCode(row), 'LMC');
  assert.equal(C.incomeCode({id: 'income-category:hic', name: 'HIC', scheme: 'Income category'}), 'HIC');
  assert.equal(C.incomeCode({id: 'un-region:africa', name: 'Africa', scheme: 'UN Region'}), null);
  assert.equal(map.incomeColour({level: 'regional', scheme: 'Income category'}, C, row), '#677DC7');
  assert.equal(map.incomeColour({level: 'national', scheme: 'Income category'}, C, row), null);
  assert.equal(map.symbolColour({level: 'regional', scheme: 'Income category'}, C, row), '#677DC7');
  assert.equal(map.symbolColour({level: 'regional', scheme: 'UN Region'}, C, {id: 'x', scheme: 'UN Region'}), C.BRAND.magenta);
  // The key lists the groups low to high, each with its colour, name and value.
  const rows = ['hic', 'lic', 'umc', 'lmc'].map((code, i) => ({id: 'income-category:' + code, name: C.INCOME[code.toUpperCase()], scheme: 'Income category', stats: {mean: (i + 1) * 1e6}}));
  const key = map.incomeSwatches({rows}, C, {kind: 'mass'});
  assert.deepEqual([...key.matchAll(/background:(#[0-9A-F]{6})"><\/i>([^<]+) <b>([^<]+)</g)].map(m => [m[1], m[2], m[3]]),
    [['#92D33F', 'Low income', '2m'], ['#677DC7', 'Lower middle income', '4m'], ['#AE7DC5', 'Upper middle income', '3m'], ['#F36181', 'High income', '1m']]);
});
