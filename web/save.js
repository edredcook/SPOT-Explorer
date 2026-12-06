'use strict';
// Save and share for each chart: the standard bar (Save chart PNG SVG CSV, Share)
// under every chart, as on the Global Waste Trade Data Hub. Pictures carry a
// title on top and a caption below (what is shown, source, site, licence).
// CSVs carry the same lines under the rows. The views draw themselves; this
// file only finds them, so it needs no changes in the view modules.
(function () {
  const S = window.SPOTShare; if (!S) return;
  const q = (sel, root = document) => root.querySelector(sel);
  const text = el => el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
  const sentence = t => { t = String(t || '').trim(); return !t ? '' : /[.!?]$/.test(t) ? t : t + '.'; };
  const cite = () => 'Cite as: ' + (window.SPOTCitation?.short || 'SPOT MFA V1.4.1-G-0426, Zenodo, doi:10.5281/zenodo.22231994');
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

  // Each chart: where its bar goes, what the picture shows, and its data.
  const CHARTS = {
    map: {
      host: () => q('.map-main .plot-heading'), compact: true,
      el: () => q('#map-stage'),
      title: () => `${text(q('#map-chart-title'))}, ${text(q('#map-breadcrumb [aria-current]')) || 'World'}`,
      // The Map style says what the colours, circles or pies show (map.js styleCaption).
      note: () => caption(window.SPOTMap?.view?.saved().caption || '',
        q('#map-resolution')?.dataset.value === 'regional' && q('#map-grouping')?.value === window.SPOTCatalog?.WB ? window.SPOTCatalog.REGION_NOTE : '',
        q('#map-resolution')?.dataset.value === 'regional' && q('#map-grouping')?.value === window.SPOTCatalog?.INTERMEDIATE ? window.SPOTCatalog.INTERMEDIATE_NOTE : '',
        ['Country boundaries', q('#world-map-chart')?.dataset.labels === 'on' ? 'place names' : '', q('.map-water path') && q('.map-water').getAttribute('display') !== 'none' ? 'lakes and rivers' : '']
          .filter(Boolean).join(', ') + ': Natural Earth' + (q('#map-resolution')?.dataset.value === 'municipal' ? '; municipal areas derived from GADM' : '')),
      // Base maps and relief stay out of saved pictures (another site's tiles
      // cannot be read back), so the colours are saved at full strength. The
      // credit line goes too: the caption names the sources of what is saved.
      skip: 'button,input,select,.spot-bar,.map-tools,.map-popover,.map-popup,.cmp-tray,.map-basemap:not(.map-labels),.map-relief,.map-attribution',
      prepare: async () => { const chart = q('#world-map-chart'), had = chart?.classList.contains('has-basemap'); chart?.classList.remove('has-basemap'); return async () => { if (had) chart.classList.add('has-basemap'); }; },
      csv: mapCSV,
    },
    // The Maps tab's comparison grid (mapcompare.js): its own bar, cards only.
    mapcompare: {
      host: () => q('#map-compare-save'), compact: true,
      el: () => q('#map-compare-cards'),
      title: () => window.SPOTMapCompare?.active?.title() || text(q('#map-compare-title')),
      note: () => caption(...(window.SPOTMapCompare?.active?.caption() || [])),
      skip: 'button,.spot-bar',
      csv: () => {
        const t = window.SPOTMapCompare?.active?.table(); if (!t) throw Error('no comparison');
        return S.csv(t.keys, t.rows, [CHARTS.mapcompare.title(), CHARTS.mapcompare.note(), cite()]);
      },
    },
    summary: {
      host: () => q('#profile-kpis'), after: true, label: 'Save summary', formats: ['png', 'svg'],
      el: () => q('#profile-kpis'),
      title: () => place(),
      note: () => caption(text(q('#profile-context')), 'Means, with the 5th to 95th percentile range where shown'),
    },
    flows: {host: () => q('#pv-flows'), el: () => q('#pv-flows'), title: () => viewTitle('flows'), note: () => viewNote('flows'), collapse: '.view-heading,.view-note,.chart-data,.spot-bar', csv: () => tableCSV('flows'), prepare: wholeFlow},
    mfa: {host: () => q('#pv-mfa'), el: () => q('#pv-mfa'), title: () => viewTitle('mfa'), note: () => viewNote('mfa'), collapse: '.view-heading,.mfa-controls,.view-note,.chart-data,.spot-bar,.mfa-tip', csv: () => tableCSV('mfa'), prepare: wholeMFA},
    sources: {host: () => q('#pv-sources'), el: () => q('#pv-sources'), title: () => viewTitle('sources'), note: () => viewNote('sources'), collapse: '.view-heading,.view-note,.chart-data,.spot-bar', csv: () => tableCSV('sources')},
    compare: {
      host: () => q('.compare-main .plot-heading'), compact: true,
      el: () => q('.compare-main'),
      title: () => text(q('#cmp-title')),
      note: () => caption('Unit: ' + text(q('#cmp-unit-label'))),
      collapse: '.plot-heading,.compare-status,.chart-data,.spot-bar', fit: true,
      // the release's own file: every statistic at full precision, through the download form when it is on
      csv: () => { q('#cmp-download')?.click(); return null; },
    },
    relationships: {
      host: () => q('#rel-plot'), after: true,
      el: () => q('.rel-card'),
      title: () => `${text(q('#rel-y-output')?.selectedOptions[0])} against ${lower(text(q('#rel-x-output')?.selectedOptions[0]))}`,
      note: () => caption(text(q('.rel-head p'))),
      collapse: '.rel-head,.rel-controls,.rel-more,.chart-data,#rel-status,.spot-bar,.rel-tooltip',
      csv: () => { q('#rel-csv')?.click(); return null; },
    },
  };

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
  function tableCSV(k) {
    const table = q(`#pv-${k} .chart-data table`); if (!table) throw Error('no table');
    const keys = [...table.querySelectorAll('thead th')].map(text);
    const value = t => t === '–' || t === '' ? '' : /^-?[\d,]+(\.\d+)?$/.test(t) ? t.replace(/,/g, '') : t;
    const rows = [...table.querySelectorAll('tbody tr')].map(tr => Object.fromEntries([...tr.children].map((c, i) => [keys[i], value(text(c))])));
    return S.csv(keys, rows, [viewTitle(k), viewNote(k), cite()]);
  }
  // The map's values for the level shown, from the release, at full precision: each measure the Map style
  // draws (a pie's total and its parts, or both of two measures), one row per place and measure.
  async function mapCSV() {
    const C = window.SPOTCatalog, view = window.SPOTMap?.view?.saved();
    if (!view) throw Error('no map');
    const level = view.level;
    if (level === 'municipal') {
      // one country's municipalities: the release extract, through the download form when it is on
      const country = view.country;
      if (!country) throw Error('no country');
      const a = document.createElement('a'); a.href = '/api/municipal/download?' + new URLSearchParams({country}); a.dataset.download = 'municipal'; a.hidden = true;
      document.body.append(a); a.click(); a.remove(); return null;
    }
    const measures = view.measures.filter(m => m.metric);
    if (!measures.length) throw Error('no metric');
    const base = {level};
    if (level === 'regional') base.scheme = view.scheme;
    // As drawn: countries with no UN intermediate region take their subregion.
    if (level === 'regional' && base.scheme === C.INTERMEDIATE) base.fill = 'subregion';
    const payloads = await Promise.all(measures.map(async m => {
      const response = await fetch('/api/values?' + new URLSearchParams({...base, family: m.metric.family, metric: m.metric.id}), {headers: {Accept: 'application/json'}});
      if (!response.ok) throw Error('values');
      return response.json();
    }));
    const several = measures.length > 1;
    const keys = ['id', 'name', ...(several ? ['measure'] : []), 'unit', 'mean', 'p5', 'q1', 'median', 'q3', 'p95'];
    const rows = [], byId = payloads.map(p => new Map(p.rows.map(r => [r.id, r])));
    payloads[0].rows.forEach(first => measures.forEach((m, k) => {
      const r = byId[k].get(first.id); if (!r) return;
      const st = C.statistics(r.v, m.spec, r.population), unit = C.unitLabel(m.spec);
      rows.push({id: r.id, name: r.name, ...(several ? {measure: m.name} : {}), unit, mean: st.mean ?? '', p5: st.p5 ?? '', q1: st.q1 ?? '', median: st.median ?? '', q3: st.q3 ?? '', p95: st.p95 ?? ''});
    }));
    return S.csv(keys, rows, [CHARTS.map.title(), CHARTS.map.note(), cite()]);
  }

  // ---------- files ----------
  S.page = {
    title: k => CHARTS[k]?.title() || document.title,
    link: () => location.href,
    async file(k, fmt) {
      const c = CHARTS[k]; if (!c) throw Error('unknown chart');
      const base = 'spot-' + S.slug(c.title()) + '-2020';
      if (fmt === 'csv') { const data = await c.csv(); return data == null ? null : [base + '.csv', data]; }
      const undo = c.prepare ? await c.prepare() : null;
      let svg;
      try { svg = await S.domSVG(c.el(), {title: c.title(), note: c.note(), skip: c.skip, collapse: c.collapse, fit: c.fit}); }
      finally { if (undo) await undo(); }
      return fmt === 'svg' ? [base + '.svg', svg] : [base + '.png', await S.svgToPNG(svg)];
    },
  };

  // ---------- bars ----------
  function attach() {
    for (const [k, c] of Object.entries(CHARTS)) {
      if (document.querySelector(`.spot-bar [data-share="${k}"]`)) continue;
      const host = c.host(); if (!host) continue;
      const bar = S.bar(k, {label: c.label, formats: c.formats || (c.csv ? ['png', 'svg', 'csv'] : ['png', 'svg']), compact: c.compact});
      if (c.after) host.after(bar);
      else if (c.compact) host.append(bar);
      else { const data = q('.chart-data', host); if (data) data.before(bar); else host.append(bar); }
    }
  }
  let pending = false;
  const observer = new MutationObserver(() => { if (pending) return; pending = true; requestAnimationFrame(() => { pending = false; attach(); }); });
  observer.observe(document.getElementById('app-main') || document.body, {childList: true, subtree: true});
  attach();
})();
