'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const down = require(path.resolve(__dirname, '..', 'web/download.js'));

const spec = {
  name: 'spot_plastic_emissions_world_2020', title: 'Plastic emissions, 2020', eachRow: 'A country or territory',
  shown: 'Plastic emissions', units: 't/year', link: 'https://example.org/#maps',
  cols: [['id', 'Place code', 'text', 'place_id'], ['name', 'Place', 'text', 'place'], ['value', 'Plastic emissions (t/year)', 'n'], ...down.STAT_COLS],
  rows: [{id: 'GBR', name: 'United Kingdom', value: 41318.159999999996, mean: 41318.16, p5: 1, q1: 2, median: 3, q3: 4, p95: 5},
         {id: 'CIV', name: 'Côte d’Ivoire, "test"', value: 0, mean: 0, p5: null, q1: '', median: 0, q3: 0, p95: 0}],
};

test('CSV column names are for code and Excel column names are plain', () => {
  assert.equal(down.code(['k', 'Plastic emissions (t/year) 95th percentile']), 'plastic_emissions_t_per_year_p95');
  assert.equal(down.code(['k', 'GDP (current US$)']), 'gdp_current_usd');
  assert.deepEqual(spec.cols.map(down.code), ['place_id', 'place', 'plastic_emissions_t_per_year', 'mean', 'p5', 'p25', 'median', 'p75', 'p95']);
  const parts = down.xlsxParts(spec), data = parts['xl/worksheets/sheet1.xml'];
  for (const label of ['Place code', 'Plastic emissions (t/year)', '5th percentile', '25th percentile', '95th percentile']) assert.match(data, new RegExp('>' + label.replace(/[()]/g, '\\$&') + '<'));
  assert.doesNotMatch(data, />p25</);
});

test('the CSV opens with a # notes block, one line per column, then the code-named header', () => {
  const text = down.csv(spec);
  assert.equal(text[0], '﻿');
  const lines = text.slice(1).split('\r\n');
  const blank = lines.indexOf('');
  assert.ok(lines.slice(0, blank).every(l => l.startsWith('# ')));
  assert.ok(lines.includes('# Title,"Plastic emissions, 2020"'));
  assert.ok(lines.some(l => l.startsWith('# Column: p25,25th percentile. ')));
  assert.ok(lines.some(l => l.startsWith('# Licence,CC BY 4.0')));
  assert.equal(lines[blank + 1], 'place_id,place,plastic_emissions_t_per_year,mean,p5,p25,median,p75,p95');
  assert.equal(lines[blank + 2], 'GBR,United Kingdom,41318.16,41318.16,1,2,3,4,5');
  assert.equal(lines[blank + 3], 'CIV,"Côte d’Ivoire, ""test""",0,0,,,0,0,0');
});

test('the workbook has a Data sheet and a Notes sheet with the column guide', () => {
  const parts = down.xlsxParts(spec);
  assert.match(parts['xl/workbook.xml'], /<sheet name="Data"[^>]*\/><sheet name="Notes"/);
  const notes = parts['xl/worksheets/sheet2.xml'];
  assert.match(notes, />Name in the CSV</);
  assert.match(notes, />plastic_emissions_t_per_year</);
  assert.match(notes, />Cite as</);
  // a known zero stays a zero; a missing value stays empty
  const data = parts['xl/worksheets/sheet1.xml'];
  assert.match(data, /<c r="C5" s="2"><v>0<\/v><\/c>/);
  assert.doesNotMatch(data, /r="E5"/);
});

test('the zip is well formed: one local header and one central entry per part', () => {
  const files = down.xlsxParts(spec), n = Object.keys(files).length;
  const bytes = Buffer.concat(down.zipParts(files).map(b => Buffer.from(b)));
  const count = sig => { let k = 0; for (let i = 0; i <= bytes.length - 4; i++) if (bytes.readUInt32LE(i) === sig) k++; return k; };
  assert.equal(bytes.readUInt32LE(0), 0x04034b50);
  assert.equal(count(0x02014b50), n);
  const end = bytes.length - 22;
  assert.equal(bytes.readUInt32LE(end), 0x06054b50);
  assert.equal(bytes.readUInt16LE(end + 10), n);
});

test('make names the file by its format', async () => {
  assert.equal((await down.make(spec, 'csv'))[0], 'spot_plastic_emissions_world_2020.csv');
  assert.equal(down.shown(41318.159999999996, 'n'), 41318.16);
  assert.equal(down.shown(2.6, 'int'), 3);
});
