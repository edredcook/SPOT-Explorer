'use strict';
// Data files for the Save bars and the Save and download panel, the same on every page. Ported from the Global Waste
// Trade Data Hub's GWTDown (Ed, 2 and 6 December 2026), so both sites follow one standard:
//   CSV: column names for code (place_id, mean, p5 ...), opening with '#' lines: the notes, then one line per column
//        (its code name, plain name and meaning), a blank line, then the data. pandas: read_csv(f, comment="#");
//        R: readr::read_csv(f, comment = "#").
//   Excel: plain column names (Place, Mean, 5th percentile ...), numbers at full precision shown with 1,000
//        separators, the notes and the column guide on a second sheet.
// SPOTDown.make(spec, fmt) resolves to [filename, data] for fmt 'csv' or 'xlsx'.
//   spec = {name: file name without its extension, title, eachRow, shown, units?, notes?: [[label, text]], link?,
//           cols: [[key, label, fmt, code?, meaning?]], rows: [{key: value}]}
//   fmt: n (a number, at full precision), int (a count), pct (per cent), year, text; code: the CSV name (else made from
//   the label); meaning: what the column holds (else the standard meaning of its code, MEANINGS below).
(function (root) {
  const SITE = 'SPOT Explorer';
  const release = () => (typeof document !== 'undefined' && document.querySelector('.release-version')?.textContent.trim()) || 'V1.4.1-G-0426';
  const citeAs = () => root.SPOTCitation?.apa || `Cottom, J. W., Cook, E. & Velis, C. A. (2026). SPOT model - MFA Version ${release()}. Zenodo. https://doi.org/10.5281/zenodo.22231994`;
  const MEANINGS = {
    place_id: 'SPOT’s code for the place: the ISO 3166 three-letter code of a country or territory, SPOT’s code for a region or group, or the GADM-based code of a municipality.',
    place: 'Name of the place, as on the site.',
    country_id: 'ISO 3166 three-letter code of the country or territory.',
    admin_1: 'First-level administrative area the municipality is in (GADM).',
    population: 'People living there in 2020, as used by SPOT.',
    measure: 'What the row’s figures measure.',
    unit: 'Unit of the row’s figures.',
    mean: 'Mean of the model runs: the central estimate shown on the site.',
    p5: '5th percentile of the model runs: 5% of runs gave a lower value.',
    p25: '25th percentile of the model runs (the release’s lower quartile).',
    median: 'Median (50th percentile) of the model runs.',
    p75: '75th percentile of the model runs (the release’s upper quartile).',
    p95: '95th percentile of the model runs: 5% of runs gave a higher value.',
  };

  // ---------- names ----------
  const SUF = {'%': 'pct', 'per cent': 'pct', 't/year': 't_per_year', 'tonnes/year': 't_per_year', 'kg/person/year': 'kg_per_person_year', 'people': 'people', 'us$': 'usd', 'current us$': 'current_usd'};
  const STAT = {'5th_percentile': 'p5', '25th_percentile': 'p25', '75th_percentile': 'p75', '95th_percentile': 'p95'};
  const part = s => String(s == null ? '' : s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/['’]/g, '').replace(/&/g, ' and ')
    .replace(/%/g, ' pct ').replace(/\//g, ' per ').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  // the CSV name: given, or made from the label, with the unit as a suffix (Plastic emissions (t/year) -> plastic_emissions_t_per_year)
  function code(c) {
    if (c[3]) return c[3];
    const m = c[1].match(/^(.*?)\s*\(([^)]+)\)(.*)$/);
    if (!m) return part(c[1]);
    const tail = part(m[3]);
    return [part(m[1]), SUF[m[2].toLowerCase()] || part(m[2]), STAT[tail] || tail].filter(Boolean).join('_');
  }
  const meaningOf = c => c[4] || MEANINGS[code(c)] || '';

  // ---------- numbers ----------
  const num = v => v !== '' && v != null && typeof v !== 'boolean' && isFinite(+v);
  // Full precision, without float noise such as 41318.159999999996.
  function shown(v, f) {
    if (v == null || v === '' || (typeof v === 'number' && !isFinite(v))) return '';
    if (f === 'text' || f === 'year' || !num(v)) return v;
    v = +v;
    if (f === 'int') return Math.round(v);
    return +v.toPrecision(12);
  }

  // ---------- notes ----------
  function notes(s) {
    const L = [['Title', s.title], ['Each row', s.eachRow], ['Shown', s.shown], ['Units', s.units], ...(s.notes || []),
      ['Year', 'Modelled year 2020'], ['Rows', String(s.rows.length)],
      ['Source', `SPOT MFA ${release()} (Cottom, Cook and Velis 2026), Zenodo, https://doi.org/10.5281/zenodo.22231994. Method: Cottom, Cook and Velis (2024), Nature, https://doi.org/10.1038/s41586-024-07758-6`],
      ['Licence', 'CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)'], ['Cite as', citeAs()],
      ['This view', (typeof s.link === 'function' ? s.link() : s.link) || (typeof location !== 'undefined' ? location.href : '')]];
    return L.filter(([, v]) => v != null && v !== '').map(([k, v]) => [k, String(v).replace(/\s+/g, ' ').trim()]);
  }

  // ---------- CSV ----------
  const cell = v => { const t = v == null ? '' : String(v); return /[",\n\r#]/.test(t) || /^\s|\s$/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  function csv(s) {
    const out = notes(s).map(([k, v]) => '# ' + k + ',' + cell(v));
    for (const c of s.cols) out.push('# Column: ' + code(c) + ',' + cell(c[1] + (meaningOf(c) ? '. ' + meaningOf(c) : '')));
    out.push('', s.cols.map(c => cell(code(c))).join(','));
    for (const r of s.rows) out.push(s.cols.map(c => cell(shown(r[c[0]], c[2]))).join(','));
    return '﻿' + out.join('\r\n') + '\r\n';
  }

  // ---------- Excel (.xlsx, written here: a zip of a few XML parts, no library) ----------
  const x = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  const colName = i => { let t = ''; i++; while (i > 0) { const m = (i - 1) % 26; t = String.fromCharCode(65 + m) + t; i = Math.floor((i - 1) / 26); } return t; };
  // styles: 0 plain, 1 bold, 2 #,##0, 3 0.00, 4 #,##0.0, 5 title, 6 bold header with a rule, 7 wrapped text, 8 0.0### for small values,
  // 9 header of a number column (right-aligned)
  const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.0"/><numFmt numFmtId="165" formatCode="0.0###"/></numFmts>
<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts>
<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FF808080"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="10"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="2" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" wrapText="1" vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
  const strC = (r, c, v, st) => `<c r="${colName(c)}${r}" t="inlineStr"${st ? ` s="${st}"` : ''}><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  const numC = (r, c, v, st) => `<c r="${colName(c)}${r}"${st ? ` s="${st}"` : ''}><v>${v}</v></c>`;
  // big figures as whole numbers with separators, smaller ones with decimals; the cell keeps every digit
  const numStyle = v => { const a = Math.abs(v); return a >= 1000 || (a >= 1 && Number.isInteger(v)) ? 2 : a >= 10 ? 4 : a >= 1 ? 3 : v === 0 ? 2 : 8; };
  function sheet(rows, o = {}) {
    const cols = o.widths ? `<cols>${o.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
    const pane = o.freeze ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${o.freeze}" topLeftCell="A${o.freeze + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` : '<sheetViews><sheetView workbookViewId="0"/></sheetViews>';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>${pane}${cols}<sheetData>${rows.join('')}</sheetData>${o.filter ? `<autoFilter ref="${o.filter}"/>` : ''}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
  }
  function xlsxParts(s) {
    const N = notes(s), C = s.cols, H = 3, last = H + s.rows.length;
    // Data sheet: title, units, blank, header, rows
    const D = [`<row r="1">${strC(1, 0, s.title, 5)}</row>`, `<row r="2">${strC(2, 0, (s.units ? 'Units: ' + s.units + '. ' : '') + 'Notes, source, citation and what each column means: see the Notes sheet.')}</row>`];
    D.push(`<row r="${H}">${C.map((c, i) => strC(H, i, c[1], c[2] === 'text' ? 6 : 9)).join('')}</row>`);
    s.rows.forEach((r, j) => {
      const R = H + 1 + j;
      D.push(`<row r="${R}">${C.map((c, i) => {
        const v = r[c[0]], f = c[2];
        if (v == null || v === '' || (typeof v === 'number' && !isFinite(v))) return '';
        if (f === 'text' || !num(v)) return strC(R, i, v);
        if (f === 'year') return numC(R, i, +v);
        if (f === 'int') return numC(R, i, Math.round(+v), 2);
        return numC(R, i, +(+v).toPrecision(15), numStyle(+v));
      }).join('')}</row>`);
    });
    const W = C.map(c => Math.min(48, Math.max(10, c[1].length * 0.9 + 2, ...s.rows.slice(0, 200).map(r => String(r[c[0]] == null ? '' : (c[2] === 'text' ? r[c[0]] : Math.round(+r[c[0]] || 0).toLocaleString('en-GB'))).length + 3))));
    const data = sheet(D, {freeze: H, widths: W, filter: s.rows.length ? `A${H}:${colName(C.length - 1)}${last}` : null});
    // Notes sheet: the notes, then the column guide
    const Nr = [`<row r="1">${strC(1, 0, s.title, 5)}</row>`]; let r = 2;
    for (const [k, v] of N) { r++; Nr.push(`<row r="${r}">${strC(r, 0, k, 1)}${strC(r, 1, v, 7)}</row>`); }
    r += 2; Nr.push(`<row r="${r}">${strC(r, 0, 'Column', 6)}${strC(r, 1, 'Meaning', 6)}${strC(r, 2, 'Name in the CSV', 6)}</row>`);
    for (const c of C) { r++; Nr.push(`<row r="${r}">${strC(r, 0, c[1], 1)}${strC(r, 1, meaningOf(c), 7)}${strC(r, 2, code(c))}</row>`); }
    const notesS = sheet(Nr, {widths: [30, 100, 30]});
    return {
      '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
      '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
      'docProps/core.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${x(s.title)}</dc:title><dc:creator>${SITE}</dc:creator></cp:coreProperties>`,
      'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Data" sheetId="1" r:id="rId1"/><sheet name="Notes" sheetId="2" r:id="rId2"/></sheets>${s.rows.length ? `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">Data!$A$${H}:$${colName(C.length - 1)}$${last}</definedName></definedNames>` : ''}</workbook>`,
      'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
      'xl/styles.xml': STYLES,
      'xl/worksheets/sheet1.xml': data,
      'xl/worksheets/sheet2.xml': notesS,
    };
  }
  // A zip with stored (uncompressed) entries.
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zipParts(files) {
    const te = new TextEncoder(), parts = [], cen = []; let off = 0;
    for (const [name, text] of Object.entries(files)) {
      const nb = te.encode(name), db = te.encode(text), crc = crc32(db), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint32(14, crc, true); h.setUint32(18, db.length, true); h.setUint32(22, db.length, true); h.setUint16(26, nb.length, true);
      parts.push(new Uint8Array(h.buffer), nb, db);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint32(16, crc, true); c.setUint32(20, db.length, true); c.setUint32(24, db.length, true); c.setUint16(28, nb.length, true); c.setUint32(42, off, true);
      cen.push(new Uint8Array(c.buffer), nb); off += 30 + nb.length + db.length;
    }
    const size = cen.reduce((a, b) => a + b.length, 0), n = Object.keys(files).length, e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, n, true); e.setUint16(10, n, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
    return [...parts, ...cen, new Uint8Array(e.buffer)];
  }
  const zip = files => new Blob(zipParts(files), {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});

  async function make(s, fmt) {
    if (fmt === 'xlsx') return [s.name + '.xlsx', zip(xlsxParts(s))];
    return [s.name + '.csv', csv(s)];
  }
  // The standard columns of a statistic table: mean and the model runs' percentiles (rows keyed mean, p5, q1, median, q3, p95).
  const STAT_COLS = [['mean', 'Mean', 'n', 'mean'], ['p5', '5th percentile', 'n', 'p5'], ['q1', '25th percentile', 'n', 'p25'], ['median', 'Median', 'n', 'median'], ['q3', '75th percentile', 'n', 'p75'], ['p95', '95th percentile', 'n', 'p95']];
  const api = {make, csv, xlsxParts, zipParts, notes, code, shown, STAT_COLS, MEANINGS};
  root.SPOTDown = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
