'use strict';
// Save and share for each chart: the standard bar under every chart (Save PNG SVG, Data CSV Excel, More options, Share),
// as on the Global Waste Trade Data Hub, and at the bottom of the map and the globe (Ed, 6 Dec 2026). Pictures carry a
// title on top and a caption below (what is shown, source, site, licence); More options (savepanel.js) adds your own
// title, subtitle and note, parts on or off, sizes, formats and backgrounds. Data files (download.js) carry column names
// for code in CSV and plain names in Excel, with the same notes. The views draw themselves; this file only finds them.
(function () {
  const S = window.SPOTShare; if (!S) return;
  const D = window.SPOTDown;
  const q = (sel, root = document) => root.querySelector(sel);
  const text = el => el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
  const sentence = t => { t = String(t || '').trim(); return !t ? '' : /[.!?]$/.test(t) ? t : t + '.'; };
  const release = () => text(q('.release-version')) || 'V1.4.1-G-0426';
  const source = () => `Source: SPOT MFA ${release()} (Cottom, Cook and Velis 2026), modelled year 2020. SPOT Explorer, ${location.host}, CC BY 4.0.`;
  // The edition ("2020 (SPOT V1.4.1-G-0426)", or the year alone that headings now
  // carry) is left to the source line, so it is not said twice.
  const noEdition = p => String(p || '').replace(/\s*·?\s*\d{4} \(SPOT [^)]*\)\s*·?\s*/g, ' ').replace(/\s*·\s*(?:19|20)\d{2}(?=\s*(?:·|$))/g, '').trim();
  const caption = (...parts) => [...parts.map(p => sentence(noEdition(p))), source()].filter(Boolean).join(' ');
  const lower = t => /^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t; // "Plastic waste" → "plastic waste", "MSW" stays
  const place = () => text(q('#profile-name')) || 'Country profile';
  const viewTitle = k => `${place()}: ${text(q(`#pv-${k} .view-heading h2`))}`;
  const viewNote = k => caption(text(q(`#pv-${k} .view-heading > span`)), text(q(`#pv-${k} .view-note`)));
  // look: how a map's key is drawn on that background (keyLook)
  const LIGHT = [{id: 'white', label: 'White', bg: '#ffffff', look: 'light'}, {id: 'none', label: 'Transparent', bg: 'none', look: 'clear'}];
  // The globe's own dark sky (globe.css .atlas), and white or clear for slides.
  const SPACE = {fill: 'url(#ssv-space)', defs: '<defs><radialGradient id="ssv-space" cx="60%" cy="45%" r="75%"><stop offset="0" stop-color="#0c1c38"/><stop offset=".52" stop-color="#050b18"/><stop offset="1" stop-color="#010206"/></radialGradient></defs>'};
  const GLOBE_BGS = [{id: 'space', label: 'Space', bg: SPACE, dark: true, look: 'dark'}, ...LIGHT];

  // A saved map always has its key open, drawn to suit the picture's background (Ed, 6 Dec 2026: "commensurate with the
  // chosen design"): light text on a dark glass panel on Space, a pale panel on white, an outline only when transparent
  // (site.css [data-look]). Set just while the picture is made; returns how to put it back.
  function keyLook(look) {
    const legend = q('#map-legend'), card = legend?.closest('.gx-key') || null;
    if (!legend) return null;
    const body = legend.querySelector('.legend-body'), folded = legend.classList.contains('is-folded'), hidden = !!body?.hidden;
    const toggle = legend.querySelector('.legend-toggle'), shown = toggle?.style.display; // not drawn, so it takes no room
    legend.classList.remove('is-folded'); if (body) body.hidden = false; if (toggle) toggle.style.display = 'none';
    for (const e of [legend, card]) if (e && look) e.dataset.look = look;
    return () => {
      legend.classList.toggle('is-folded', folded); if (body) body.hidden = hidden; if (toggle) toggle.style.display = shown;
      for (const e of [legend, card]) if (e) delete e.dataset.look;
    };
  }
  const both = (...undos) => () => { for (const u of undos.reverse()) u?.(); };

  // The map's caption: what the Map style draws, notes on the grouping, and the sources of what is in the picture.
  //   hide: the parts left out (names, key)
  function mapNote(hide = new Set(), globe = false) {
    const view = (globe ? window.SPOTGlobeExplore?.active : window.SPOTMap?.view)?.saved?.();
    const level = q('#map-resolution')?.dataset.value, grouping = q('#map-grouping')?.value, C = window.SPOTCatalog;
    const names = !hide.has('names') && (globe ? view?.labels : q('#world-map-chart')?.dataset.labels === 'on');
    const water = globe ? view?.water : q('.map-water path') && q('.map-water').getAttribute('display') !== 'none';
    const look = globe ? view?.look : null, layers = globe ? view?.layers || {} : {};
    const rest = [level === 'regional' && grouping === C?.WB ? C.REGION_NOTE : '',
      level === 'regional' && grouping === C?.INTERMEDIATE ? C.INTERMEDIATE_NOTE : '',
      layers.fire ? 'Fires: one small fire for every 75,000 t of plastic open burned' : '',
      layers.litter ? 'Litter: where debris is emitted, drawn by Dr Angeliki Savvantoglou, Bear Bones Science' : '',
      ['Country boundaries', names ? 'place names' : '', water ? 'lakes and rivers' : '']
        .filter(Boolean).join(', ') + ': Natural Earth' + (level === 'municipal' ? '; municipal areas derived from GADM' : ''),
      look === 'satellite' ? 'Globe: NASA Blue Marble' : look === 'night' ? 'Globe: NASA Earth at Night' : look === 'relief' ? 'Relief: NASA, from GEBCO' : '',
      layers.street ? text(q('#map-attribution-line')) : ''];
    return globe ? caption(view?.caption || '', ...rest) : caption(window.SPOTMap?.view?.saved().caption || '', ...rest);
  }

  // The globe as a picture: the part of the page the globe and its key fill, not the panels beside it.
  // On a tall screen the globe floats well above its key: for the picture the key moves up under the globe (globeArrange)
  // and the picture starts just above the globe (globeCrop), so there is no band of empty sky.
  const disc = () => window.SPOTGlobeExplore?.active?.disc?.() || null;
  // The key opens for the picture (keyLook) and so can grow over the globe: it goes just under the globe whenever the whole
  // globe is in view. Zoomed in, the key stays over the map, as on screen.
  function globeArrange(look) {
    const undoLook = keyLook(look), d = disc(), key = q('#gx-key'), stage = q('#gstage'), st = stage?.getBoundingClientRect();
    if (!d || !key || !st || !key.offsetParent) return undoLook;
    // The key runs along the foot of the frame (6 Dec 2026, as on the Maps tab): for the picture it lifts out of the frame's
    // flow, and the globe's stage keeps its height, so the globe stays where it is drawn.
    let unfloat = null;
    if (getComputedStyle(key).position !== 'absolute') {
      const flex = stage.style.flex, kw = key.getBoundingClientRect();
      stage.style.flex = '0 0 ' + st.height + 'px';
      key.style.position = 'absolute'; key.style.zIndex = '4'; key.style.left = (kw.left - key.offsetParent.getBoundingClientRect().left) + 'px'; key.style.width = kw.width + 'px'; key.style.top = (kw.top - key.offsetParent.getBoundingClientRect().top) + 'px';
      unfloat = () => { stage.style.flex = flex; ['position', 'zIndex'].forEach(p => { key.style[p] = ''; }); };
    }
    const props = ['top', 'bottom', 'left', 'right', 'width', 'maxWidth'], was = unfloat ? props.map(() => '') : props.map(p => key.style[p]), par = key.offsetParent.getBoundingClientRect();
    // the card as wide as what it holds (a two-measure grid needs much less than the screen's key), centred under the globe
    const span = key.getBoundingClientRect();
    for (let i = 0; i < 3; i++) {
      const now = key.getBoundingClientRect(), w = Math.ceil(inkRight(q('#map-legend')) - now.left + 24);
      if (!(w > 0) || w > now.width - 24) break;
      key.style.right = 'auto'; key.style.maxWidth = 'none'; key.style.width = w + 'px';
    }
    const w = key.getBoundingClientRect().width;
    key.style.left = (Math.max(span.left, Math.min(span.right - w, d.x - w / 2)) - par.left) + 'px';
    if (d.y - d.r >= st.top && d.y + d.r <= st.bottom) { key.style.top = (d.y + d.r + 18 - par.top) + 'px'; key.style.bottom = 'auto'; }
    return both(undoLook, () => { props.forEach((p, i) => { key.style[p] = was[i]; }); unfloat?.(); });
  }
  // the right edge of what an element shows: its text and its swatches, ramps and pictures
  function inkRight(el) {
    if (!el) return 0;
    let right = 0;
    // the key's title on one line, as it would be with room for it
    const name = el.querySelector('.legend-name'), ws = name?.style.whiteSpace;
    if (name) { name.style.whiteSpace = 'nowrap'; const r = document.createRange(); r.selectNodeContents(name); right = r.getBoundingClientRect().right; name.style.whiteSpace = ws; }
    const range = document.createRange(), walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let t = walk.nextNode(); t; t = walk.nextNode()) {
      if (!t.textContent.trim() || t.parentElement.closest('button,[hidden]')) continue;
      range.selectNodeContents(t); const r = range.getBoundingClientRect(); if (r.width) right = Math.max(right, r.right);
    }
    for (const e of el.querySelectorAll('.bv-cell,.legend-gradient,.legend-keys i,svg')) { const r = e.getBoundingClientRect(); if (r.width && !e.closest('button')) right = Math.max(right, r.right); }
    return right;
  }
  function globeCrop() {
    const r = el => el && !el.hidden && el.offsetParent && getComputedStyle(el).display !== 'none' ? el.getBoundingClientRect() : null;
    const st = r(q('#gstage')), key = r(q('#gx-key')), tools = r(q('#globe-frame .map-tools'));
    if (!st) return null;
    let L = st.left, R = st.right, T = st.top, B = st.bottom;
    // the tools down the right are left out, and as much again on the left, so the globe stays in the middle
    if (tools && tools.left > st.left + st.width / 2) { const m = st.right - tools.left + 8; R -= m; L += m; }
    const d = disc(); if (d && d.y - d.r - 24 > T && d.y + d.r < st.bottom) T = d.y - d.r - 24;
    if (key) { B = key.bottom > st.bottom ? key.bottom + 10 : Math.min(B, key.bottom + 12); L = Math.min(L, key.left - 8); R = Math.max(R, key.right + 8); }
    return {left: L, top: T, right: R, bottom: B, width: R - L, height: B - T};
  }

  // Each chart: where its bar goes, what the picture shows, and its data.
  //   place(bar): puts the bar in the page; el, title, note (the caption), skip, collapse, fit, crop, raster: the picture;
  //   parts: [{id, label, skip}] that More options can leave out; data(fmt): its data file; formats: the quick buttons.
  const CHARTS = {
    // At the bottom of the Maps tab's map, under its key (Ed, 6 Dec 2026: "put the save chart controls at the bottom").
    map: {
      place: bar => { const stage = q('#map-stage'); if (!stage) return false; stage.after(bar); return true; }, bottom: true, label: 'Save map',
      el: () => q('#map-stage'), arrange: keyLook,
      title: () => `${text(q('#map-chart-title'))}, ${text(q('#map-breadcrumb [aria-current]')) || 'World'}`,
      // The Map style says what the colours, circles or pies show (map.js styleCaption).
      // caption(window.SPOTMap?.view?.saved().caption || '', ...) in mapNote, with the grouping notes and sources.
      note: hide => mapNote(hide),
      // Base maps and relief stay out of saved pictures (another site's tiles
      // cannot be read back), so the colours are saved at full strength. The
      // credit line goes too: the caption names the sources of what is saved.
      skip: 'button,input,select,.spot-bar,.map-tools,.map-popover,.map-popup,.cmp-tray,.map-basemap:not(.map-labels),.map-relief,.map-attribution',
      parts: [{id: 'key', label: 'Key', skip: '#map-legend'}, {id: 'names', label: 'Place names', skip: '.map-labels'}],
      prepare: async () => { const chart = q('#world-map-chart'), had = chart?.classList.contains('has-basemap'); chart?.classList.remove('has-basemap'); return async () => { if (had) chart.classList.add('has-basemap'); }; },
      data: fmt => mapData(fmt, window.SPOTMap?.view?.saved(), 'map'),
      extra: () => municipalFile(window.SPOTMap?.view?.saved()),
      formats: ['png', 'svg', 'csv', 'xlsx'],
    },
    // The globe page: under the map frame, as on the Maps tab (6 Dec 2026: the page is the Maps tab's). The picture is the
    // globe and its key on the dark sky.
    globe: {
      place: bar => { const frame = q('#globe-frame'); if (!frame || !q('#globe-cv')) return false; frame.after(bar); return true; }, bottom: true, label: 'Save globe',
      el: () => q('#globe-frame'), crop: globeCrop, arrange: globeArrange,
      title: () => `${text(q('#map-chart-title'))}, ${text(q('#map-breadcrumb [aria-current]')) || 'World'}`,
      note: hide => mapNote(hide, true),
      skip: 'button,input,select,.spot-bar,.map-tools,.map-popover,.map-popup,.cmp-tray,#card,.tip,.stage-msg,.map-prompt,.map-attribution,.art-credit,.sr-only',
      parts: [{id: 'key', label: 'Key', skip: '#map-legend'}, {id: 'names', label: 'Place names'}],
      // The WebGL globe is drawn again just as it is read, so the picture has it; place names leave the marks canvas
      // while the picture is made, when they are left out.
      raster: node => node.id === 'globe-cv' ? window.SPOTGlobeExplore?.active?.snapshot() : null,
      prepare: async hide => { const g = window.SPOTGlobeExplore?.active; return g && hide.has('names') ? g.withoutNames() : null; },
      bgs: GLOBE_BGS,
      data: fmt => mapData(fmt, window.SPOTGlobeExplore?.active?.saved(), 'globe'),
      extra: () => municipalFile(window.SPOTGlobeExplore?.active?.saved()),
      formats: ['png', 'svg', 'csv', 'xlsx'],
    },
    // The Maps tab's comparison grid (mapcompare.js): its own bar under the cards.
    mapcompare: {
      place: bar => { const host = q('#map-compare-save'); if (!host) return false; host.append(bar); return true; }, bottom: true,
      el: () => q('#map-compare-cards'),
      title: () => window.SPOTMapCompare?.active?.title() || text(q('#map-compare-title')),
      note: () => caption(...(window.SPOTMapCompare?.active?.caption() || [])),
      skip: 'button,.spot-bar',
      bgs: () => q('#globe-cv') ? GLOBE_BGS : LIGHT,
      data: fmt => {
        const t = window.SPOTMapCompare?.active?.table(); if (!t) throw Error('no comparison');
        const plain = {place_id: 'Place code', place: 'Place'};
        const cols = t.keys.map(key => {
          const numeric = t.rows.some(r => typeof r[key] === 'number') && t.rows.every(r => r[key] === '' || r[key] == null || typeof r[key] === 'number');
          return [key, plain[key] || key, numeric ? 'n' : 'text', plain[key] ? key : D.code([key, key])];
        });
        return D.make({name: base('mapcompare'), title: CHARTS.mapcompare.title(), eachRow: 'One place', shown: CHARTS.mapcompare.note().replace(source(), '').trim(), cols, rows: t.rows}, fmt);
      },
      formats: ['png', 'svg', 'csv', 'xlsx'],
    },
    summary: {
      place: bar => { const host = q('#profile-kpis'); if (!host) return false; host.after(bar); return true; }, label: 'Save summary',
      el: () => q('#profile-kpis'),
      title: () => place(),
      note: () => caption(text(q('#profile-context')), 'Means, with the 5th to 95th percentile range where shown'),
      formats: ['png', 'svg'],
    },
    flows: {host: () => q('#pv-flows'), el: () => q('#pv-flows'), title: () => viewTitle('flows'), note: () => viewNote('flows'), collapse: '.view-heading,.view-note,.chart-data,.spot-bar', data: fmt => tableData('flows', fmt), prepare: wholeFlow},
    mfa: {host: () => q('#pv-mfa'), el: () => q('#pv-mfa'), title: () => viewTitle('mfa'), note: () => viewNote('mfa'), collapse: '.view-heading,.mfa-controls,.view-note,.chart-data,.spot-bar,.mfa-tip', data: fmt => tableData('mfa', fmt), prepare: wholeMFA},
    sources: {host: () => q('#pv-sources'), el: () => q('#pv-sources'), title: () => viewTitle('sources'), note: () => viewNote('sources'), collapse: '.view-heading,.view-note,.chart-data,.spot-bar', data: fmt => tableData('sources', fmt)},
    compare: {
      // under the chart, as on every other chart
      place: bar => { const host = q('.compare-main'); if (!host) return false; const data = q('.chart-data', host); if (data) data.before(bar); else host.append(bar); return true; },
      el: () => q('.compare-main'),
      title: () => text(q('#cmp-title')),
      note: () => caption('Unit: ' + text(q('#cmp-unit-label'))),
      collapse: '.plot-heading,.compare-status,.chart-data,.spot-bar', fit: true,
      // the release's own file: every statistic at full precision, through the download form when it is on
      data: fmt => fileData(q('#cmp-download'), fmt, 'compare', CHARTS.compare.title()),
    },
    relationships: {
      place: bar => { const host = q('#rel-plot'); if (!host) return false; host.after(bar); return true; },
      el: () => q('.rel-card'),
      title: () => `${text(q('#rel-y-output')?.selectedOptions[0])} against ${lower(text(q('#rel-x-output')?.selectedOptions[0]))}`,
      note: () => caption(text(q('.rel-head p'))),
      collapse: '.rel-head,.rel-controls,.rel-more,.chart-data,#rel-status,.spot-bar,.rel-tooltip',
      data: fmt => fileData(q('#rel-csv'), fmt, null, CHARTS.relationships.title()),
    },
  };
  const base = k => 'spot-' + S.slug(CHARTS[k].title()) + '-2020';

  // The animated flow chart is saved whole: a running animation jumps to its end
  // (a stage the reader chose stays), and its options and player are left out.
  const frames = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  async function wholeFlow() {
    const widget = q('#pv-flows .spot-sankey'); if (!widget) return null;
    widget.classList.add('sk-saving'); // also stops its fades, so labels are drawn at their final strength
    const slider = q('.sk-range input', widget);
    if (slider && q('.sk-play', widget)?.getAttribute('aria-pressed') === 'true') { slider.value = slider.max; slider.dispatchEvent(new Event('input')); }
    await frames();
    return async () => { widget.classList.remove('sk-saving'); };
  }

  // The material flows are saved fully drawn, with no flow highlighted.
  async function wholeMFA() {
    const fig = q('#profile-mfa-fig'); if (!fig) return null;
    const r = q('.mfa-reveal', fig); if (r) r.setAttribute('width', '100000');
    q('svg', fig)?.classList.remove('hov'); fig.querySelectorAll('.on').forEach(el => el.classList.remove('on'));
    return null;
  }

  // ---------- data ----------
  // A profile chart's own data table, as shown, with numbers unformatted.
  function tableData(k, fmt) {
    const table = q(`#pv-${k} .chart-data table`); if (!table) throw Error('no table');
    const labels = [...table.querySelectorAll('thead th')].map(text);
    const value = t => t === '–' || t === '' || t === 'Unavailable' ? '' : /^-?[\d,]+(\.\d+)?$/.test(t) ? +t.replace(/,/g, '') : t;
    const rows = [...table.querySelectorAll('tbody tr')].map(tr => Object.fromEntries([...tr.children].map((c, i) => ['c' + i, value(text(c))])));
    // the tables' short percentile headings get their full names, and the standard CSV names (p5, median, p95)
    const STD = {'5th': ['p5', '5th percentile'], '25th': ['p25', '25th percentile'], 'Median': ['median', 'Median'], '75th': ['p75', '75th percentile'], '95th': ['p95', '95th percentile']};
    const cols = labels.map((l, i) => [`c${i}`, STD[l]?.[1] || l, rows.length && rows.every(r => r['c' + i] === '' || typeof r['c' + i] === 'number') ? 'n' : 'text', STD[l]?.[0]]);
    return D.make({name: base(k), title: viewTitle(k), eachRow: 'One row of the chart’s table', shown: viewNote(k).replace(source(), '').trim(), cols, rows}, fmt);
  }

  // A file the page already offers (Compare's release extract, Relationships' table), written again in the standard
  // form: the CSV with its code names and notes, or Excel with the same columns under plain names.
  const PLAIN = {release: 'Release', model_year: 'Modelled year', entity_id: 'Place code', entity_name: 'Place', family: 'Family', metric_id: 'Measure code',
    metric_name: 'Measure', statistic: 'Statistic', value: 'Value', unit: 'Unit', value_basis: 'Value basis', x_output: 'Across: output', x_unit: 'Across: unit',
    x_mean: 'Across: mean', y_output: 'Up: output', y_unit: 'Up: unit', y_mean: 'Up: mean', income: 'Income group', region: 'UN region', wb_region: 'World Bank region'};
  function parseCSV(t) {
    const rows = []; let row = [], cell = '', inq = false;
    t = t.replace(/^﻿/, '');
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (inq) { if (ch === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else inq = false; } else cell += ch; }
      else if (ch === '"') inq = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(r => r.length > 1 || r[0]);
  }
  async function fileData(link, fmt, gate, title) {
    if (!link || !link.getAttribute('href') || link.getAttribute('href') === '#') throw Error('no file');
    // the release's files go through the download form when the site asks for it
    const form = window.SPOTDownloads?.state;
    if (gate && form?.required && !form.registered) { link.click(); return null; }
    let raw = link.spotCSV;
    if (raw == null) { const response = await fetch(link.href, {credentials: 'same-origin'}); if (!response.ok) throw Error('file'); raw = await response.text(); }
    const [head, ...body] = parseCSV(raw);
    const rows = body.map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
    const cols = head.map(h => {
      const numeric = h !== 'model_year' && rows.length && rows.every(r => r[h] === '' || isFinite(+r[h])) && rows.some(r => r[h] !== '');
      return [h, PLAIN[h] || h.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()), h === 'model_year' ? 'year' : numeric ? 'n' : 'text', h];
    });
    rows.forEach(r => cols.forEach(c => { if (c[2] !== 'text' && r[c[0]] !== '') r[c[0]] = +r[c[0]]; }));
    const name = 'spot-' + S.slug(title) + '-2020'; // as the chart's picture
    return D.make({name, title, eachRow: 'One row of the file', cols, rows}, fmt);
  }

  // The map's values for the level shown, from the release, at full precision: each measure the Map style
  // draws (a pie's total and its parts, or both of two measures), one row per place and measure. At Municipalities,
  // the chosen country's municipalities.
  async function mapData(fmt, view, key) {
    const C = window.SPOTCatalog;
    if (!view) throw Error('no map');
    const level = view.level, measures = view.measures.filter(m => m.metric);
    if (!measures.length) throw Error('no metric');
    const several = measures.length > 1, municipal = level === 'municipal';
    if (municipal && !view.country) throw Error('no country');
    const getJSON = async url => { const r = await fetch(url, {headers: {Accept: 'application/json'}}); if (!r.ok) throw Error('values'); return r.json(); };
    const rows = [];
    if (municipal) {
      const payloads = await Promise.all(measures.map(m => getJSON('/api/municipal/values?' + new URLSearchParams({country: view.country, metric: m.metric.id, statistic: 'Mean'}))));
      const byId = payloads.map(p => new Map(p.rows.map(r => [r.id, r])));
      payloads[0].rows.forEach(first => measures.forEach((m, k) => {
        const r = byId[k].get(first.id); if (!r) return;
        const st = C.statistics(C.municipalStats(r.values?.[m.metric.id]), m.spec, r.population);
        rows.push({id: r.id, name: r.name, area: r.admin_names?.[0] || '', population: r.population ?? '', ...(several ? {measure: m.name} : {}), unit: C.unitLabel(m.spec), ...stats(st)});
      }));
    } else {
      const base = {level};
      if (level === 'regional') base.scheme = view.scheme;
      // As drawn: countries with no UN intermediate region take their subregion.
      if (level === 'regional' && base.scheme === C.INTERMEDIATE) base.fill = 'subregion';
      const payloads = await Promise.all(measures.map(m => getJSON('/api/values?' + new URLSearchParams({...base, family: m.metric.family, metric: m.metric.id}))));
      const byId = payloads.map(p => new Map(p.rows.map(r => [r.id, r])));
      payloads[0].rows.forEach(first => measures.forEach((m, k) => {
        const r = byId[k].get(first.id); if (!r) return;
        rows.push({id: r.id, name: level === 'regional' ? C.groupName?.(r) || r.name : r.name, ...(several ? {measure: m.name} : {}), unit: C.unitLabel(m.spec), ...stats(C.statistics(r.v, m.spec, r.population))});
      }));
    }
    const where = municipal ? text(q('#map-breadcrumb [aria-current]')) || view.country : '';
    const cols = [['id', municipal ? 'Municipality code' : 'Place code', 'text', 'place_id'], ['name', municipal ? 'Municipality' : level === 'regional' ? 'Region' : 'Country or territory', 'text', 'place'],
      ...(municipal ? [['area', 'First-level area', 'text', 'admin_1'], ['population', 'Population (people)', 'int', 'population']] : []),
      ...(several ? [['measure', 'Measure', 'text', 'measure']] : []), ['unit', 'Unit', 'text', 'unit'], ...D.STAT_COLS];
    return D.make({
      name: base(key), title: CHARTS[key].title(),
      eachRow: (municipal ? `One municipality of ${where}` : level === 'regional' ? `One region (${view.scheme})` : 'One country or territory') + (several ? ' and measure' : ''),
      shown: (view.caption || '') + (municipal ? '. Municipal areas derived from GADM' : ''),
      units: [...new Set(rows.map(r => r.unit))].join('; '),
      notes: level === 'regional' && view.scheme === C.WB ? [['Note', C.REGION_NOTE]] : [],
      cols, rows,
    }, fmt);
  }
  const stats = st => ({mean: st.mean ?? '', p5: st.p5 ?? '', q1: st.q1 ?? '', median: st.median ?? '', q3: st.q3 ?? '', p95: st.p95 ?? ''});
  // At Municipalities, every output of the country's municipalities, as released (through the download form when it is on).
  function municipalFile(view) {
    if (view?.level !== 'municipal' || !view.country) return [];
    return [{label: 'Every output for these municipalities, as released (CSV)', href: '/api/municipal/download?' + new URLSearchParams({country: view.country}), download: 'municipal'}];
  }

  // ---------- pictures ----------
  // The chart drawn once, with the parts left out: {cap, title, caption, bgs}.
  const backgrounds = k => { const b = CHARTS[k]?.bgs; return (typeof b === 'function' ? b() : b) || LIGHT; };
  async function shot(k, o = {}) {
    const c = CHARTS[k]; if (!c) throw Error('unknown chart');
    const hide = o.hide || new Set(), parts = (c.parts || []).filter(p => hide.has(p.id) && p.skip).map(p => p.skip);
    const undo = c.prepare ? await c.prepare(hide) : null;
    // the key is drawn for the background it will be saved on: the first one unless o.look says
    const bgs = backgrounds(k), look = o.look || bgs[0].look;
    let cap;
    try { cap = await S.capture(c.el(), {skip: [c.skip || 'button,input,select,.spot-bar,.save', ...parts].join(','), collapse: c.collapse, fit: c.fit, crop: c.crop, arrange: c.arrange ? () => c.arrange(look) : null, raster: c.raster}); }
    finally { if (undo) await undo(); }
    return {cap, title: c.title(), caption: c.note(hide), bgs, look};
  }

  // ---------- files ----------
  S.page = {
    title: k => CHARTS[k]?.title() || document.title,
    link: () => location.href,
    base,
    shot, bgs: backgrounds,
    parts: k => (CHARTS[k]?.parts || []).map(({id, label}) => ({id, label})),
    dataFormats: k => CHARTS[k]?.data ? ['csv', 'xlsx'] : [],
    data: (k, fmt) => CHARTS[k].data(fmt),
    extra: k => CHARTS[k]?.extra?.() || [],
    // the quick buttons: the picture as on screen, at twice its size, on the chart's own background
    async file(k, fmt) {
      const c = CHARTS[k]; if (!c) throw Error('unknown chart');
      if (fmt === 'csv' || fmt === 'xlsx') return c.data(fmt);
      const s = await shot(k), b = s.bgs[0];
      const pic = S.compose(s.cap, {title: s.title, caption: s.caption, bg: b.bg, dark: b.dark, scale: fmt === 'svg' ? 1 : 2});
      return [base(k) + '.' + fmt, await S.render(pic, fmt)];
    },
  };

  // ---------- bars ----------
  function attach() {
    for (const [k, c] of Object.entries(CHARTS)) {
      if (document.querySelector(`.spot-bar [data-share="${k}"]`)) continue;
      const formats = c.formats || (c.data ? ['png', 'svg', 'csv', 'xlsx'] : ['png', 'svg']);
      const bar = S.bar(k, {label: c.label, formats, compact: c.compact, bottom: c.bottom});
      if (c.place) { c.place(bar); continue; }
      const host = c.host?.(); if (!host) continue;
      const data = q('.chart-data', host); if (data) data.before(bar); else host.append(bar);
    }
  }
  let pending = false;
  const observer = new MutationObserver(() => { if (pending) return; pending = true; requestAnimationFrame(() => { pending = false; attach(); }); });
  observer.observe(document.getElementById('app-main') || document.body, {childList: true, subtree: true});
  attach();
})();
