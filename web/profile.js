'use strict';
// Country profile: key numbers, where the waste goes (Sankey), simplified
// material flows with uncertainty, and plastic emissions by source.
(function () {
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const ICONS = {
    bin: '<path d="M5 7h14M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/><path d="M10 11v6M14 11v6"/>',
    bottle: '<path d="M10 3h4v3l1.5 2.5V20a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1V8.5L10 6z"/><path d="M8.5 12h7"/>',
    truck: '<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
    site: '<path d="M3 19h18M5 19l4-8 3 4 2-3 5 7"/><path d="M8 7l2-2 2 2"/>',
    check: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    wave: '<path d="M3 15c2 0 2-2 4.5-2S10 15 12 15s2.5-2 4.5-2 2.5 2 4.5 2"/><path d="M3 19c2 0 2-2 4.5-2S10 19 12 19s2.5-2 4.5-2 2.5 2 4.5 2"/><path d="M9 4l2 4M14 3v5M17 5l-2 4"/>',
    pie: '<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M14.5 2.8A9 9 0 0 1 21.2 9.5H14.5z"/>',
    pin: '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  };
  const icon = name => `<svg class="kpi-icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

  async function json(url, signal) {
    const response = await fetch(url, {headers: {Accept: 'application/json'}, signal});
    if (!response.ok) { let message = 'Results could not be loaded.'; try { message = (await response.json()).error?.message || message; } catch {} throw Error(message); }
    return response.json();
  }

  function create(options) {
    const C = window.SPOTCatalog, K = window.SPOTCharts, root = options.root;
    const entities = new Map(options.entities.map(e => [e.id, e])), groups = new Map((options.groups || []).map(g => [g.id, g]));
    // The model year goes by the headings; the release version is in the page footer.
    const release = options.release || {}, year = String(release.model_year || 2020);
    const s = {id: null, profile: null, view: 'flows', material: 'msw', basis: 'mass', revision: 0, controller: null};
    // Material flows: look, background (poster only) and detail, remembered on this device.
    const M = window.SPOTMFA, MFA_KEY = 'spot-mfa-view';
    s.mfa = {look: 'poster', bg: 'white', level: 'standard'};
    try { const saved = JSON.parse(localStorage.getItem(MFA_KEY) || '{}'); if (M.LOOKS[saved.look]) s.mfa.look = saved.look; if (M.THEMES[saved.bg]) s.mfa.bg = saved.bg; if (M.LEVELS.includes(saved.level)) s.mfa.level = saved.level; } catch {}
    const seg = (label, key, items, current) => `<div class="mfa-ctl"${key === 'bg' ? ' id="mfa-bg-ctl"' : ''}><span id="mfa-${key}-label">${label}</span><div class="segmented" role="radiogroup" aria-labelledby="mfa-${key}-label">${items.map(([v, text]) => `<button type="button" role="radio" aria-checked="${v === current}" data-mfa-${key}="${v}">${esc(text)}</button>`).join('')}</div></div>`;
    const mfaControls = seg('Look', 'look', Object.entries(M.LOOKS).map(([k, l]) => [k, l.label]), s.mfa.look) +
      seg('Background', 'bg', Object.entries(M.THEMES).map(([k, t]) => [k, t.label]), s.mfa.bg) +
      seg('Detail', 'level', M.LEVELS.map(k => [k, k[0].toUpperCase() + k.slice(1)]), s.mfa.level);
    const ranks = new Map(), profiles = new Map();
    let municipalMeta = null;

    root.innerHTML = `
      <div class="profile-head">
        <div class="profile-title"><h1 id="profile-name">Country profile</h1><p id="profile-context" class="profile-context"></p></div>
        <form id="profile-form" class="place-panel" aria-labelledby="place-panel-title">
          <h2 id="place-panel-title" class="place-panel-title">Profile</h2>
          <div class="place-panel-body">
            <div class="place-top">
              <div class="segmented place-level" role="radiogroup" aria-label="Kind of place">
                <button type="button" role="radio" aria-checked="true" data-level="country">Country</button><button type="button" role="radio" aria-checked="false" data-level="region">Region</button><button type="button" role="radio" aria-checked="false" data-level="income">Income group</button><button type="button" role="radio" aria-checked="false" data-level="world">World</button>
              </div>
              <button id="profile-map" type="button" class="secondary-button">Show on map</button>
            </div>
            <div class="place-fields">
              <label class="place-field" data-levels="country">Region<select id="profile-filter-region"></select></label>
              <label class="place-field" data-levels="country">Income group<select id="profile-filter-income"></select></label>
              <label class="place-field" data-levels="region">Grouping<select id="profile-scheme"></select></label>
              <label class="place-field place-main" data-levels="country region income"><span><span id="profile-select-label">Country or territory</span> <span id="profile-count" class="place-count"></span></span><select id="profile-select"></select></label>
            </div>
          </div>
        </form>
      </div>
      <dl id="profile-facts" class="profile-facts"></dl>
      <div id="profile-kpis" class="kpi-grid" aria-busy="true"></div>
      <div class="profile-card">
        <div class="sub-tabs" role="tablist" aria-label="Profile charts">
          <button role="tab" id="pt-flows" aria-controls="pv-flows" aria-selected="true" data-view="flows">Where the waste goes</button>
          <button role="tab" id="pt-mfa" aria-controls="pv-mfa" aria-selected="false" tabindex="-1" data-view="mfa">Material flows</button>
          <button role="tab" id="pt-sources" aria-controls="pv-sources" aria-selected="false" tabindex="-1" data-view="sources">Plastic emissions by source</button>
        </div>
        <div id="pv-flows" role="tabpanel" aria-labelledby="pt-flows" class="profile-view">
          <div class="view-heading"><h2>Where municipal solid waste goes</h2><span>Mean tonnes a year · ${esc(year)}</span></div>
          <p class="view-note">Follow municipal solid waste from where it is generated, through collection, to its destination. Destinations run from best at the top to worst at the bottom.</p>
          <div id="profile-sankey" class="chart-box"></div>
          <details class="chart-data"><summary>Data</summary><div class="table-scroll"><table><thead><tr><th scope="col">Flow</th><th scope="col">ID</th><th scope="col" class="number">Mean (t/year)</th><th scope="col" class="number">5th</th><th scope="col" class="number">Median</th><th scope="col" class="number">95th</th><th scope="col" class="number">% of generated</th></tr></thead><tbody id="profile-sankey-table"></tbody></table></div></details>
        </div>
        <div id="pv-mfa" role="tabpanel" aria-labelledby="pt-mfa" class="profile-view" hidden>
          <div class="view-heading"><h2>Material flows with uncertainty</h2><span>Mean, with the 5th to 95th percentile range · ${esc(year)}</span>
            <div class="segmented" role="radiogroup" aria-label="Material"><button type="button" role="radio" aria-checked="true" data-material="msw">All MSW</button><button type="button" role="radio" aria-checked="false" data-material="plastic">Plastic</button></div></div>
          <div class="mfa-controls">${mfaControls}<span class="mfa-hint">Hover or tap a band for its range</span></div>
          <p class="view-note" id="mfa-note"></p>
          <div id="profile-mfa" class="chart-box mfa-scroll"><div id="profile-mfa-fig" class="mfa-fig"></div></div>
          <p class="art-credit" id="mfa-credit" hidden></p>
          <details class="chart-data"><summary>Data</summary><div class="table-scroll"><table><thead><tr><th scope="col">Flow</th><th scope="col">From</th><th scope="col">To</th><th scope="col">ID</th><th scope="col" class="number">Mean (t/year)</th><th scope="col" class="number">5th</th><th scope="col" class="number">95th</th></tr></thead><tbody id="profile-mfa-table"></tbody></table></div></details>
        </div>
        <div id="pv-sources" role="tabpanel" aria-labelledby="pt-sources" class="profile-view" hidden>
          <div class="view-heading"><h2>Plastic emissions by source</h2><span id="sources-unit">Mean tonnes a year · ${esc(year)}</span>
            <div class="segmented" role="radiogroup" aria-label="Unit"><button type="button" role="radio" aria-checked="true" data-basis="mass">Mass</button><button type="button" role="radio" aria-checked="false" data-basis="per_person">Per person</button></div></div>
          <div id="profile-sources-legend"></div>
          <div class="sources-layout"><div id="profile-sources" class="chart-box"></div><figure class="donut-box"><div id="profile-donut"></div><figcaption>Inner ring: released as debris or open burned. Outer ring: sources.</figcaption></figure></div>
          <p class="view-note" id="sources-note"></p>
          <details class="chart-data"><summary>Data</summary><div class="table-scroll"><table><thead><tr><th scope="col">Place</th><th scope="col">Source</th><th scope="col" class="number">Released as debris</th><th scope="col" class="number">Open burned</th><th scope="col" class="number">Total</th></tr></thead><tbody id="profile-sources-table"></tbody></table></div></details>
        </div>
      </div>`;
    const $ = id => root.querySelector('#' + id);

    // ---------- place panel ----------
    // Pick a kind of place (country, region, income group or the world), then
    // the place. Countries can be narrowed by a UN or World Bank region and by
    // income group.
    const select = $('profile-select'), filterRegion = $('profile-filter-region'), filterIncome = $('profile-filter-income'), schemeSelect = $('profile-scheme');
    const SCHEMES = [['UN Region', 'UN regions'], ['UN Subregion', 'UN subregions'], ['UN Intermediate region', 'UN intermediate regions'], ['OECD region', 'OECD regions'], [C.WB, 'World Bank regions']];
    const SCHEME_FIELDS = {'UN Region': 'region', 'UN Subregion': 'subregion', 'UN Intermediate region': 'intermediate_region', 'OECD region': 'oecd', [C.WB]: 'wb_region'};
    const INCOME_ORDER = ['LIC', 'LMC', 'UMC', 'HIC'];
    const byName = (a, b) => a.name.localeCompare(b.name, 'en');
    const groupList = scheme => [...groups.values()].filter(g => g.scheme === scheme && g.name !== 'NA');
    const incomeGroups = groupList('Income category').sort((a, b) => INCOME_ORDER.indexOf(a.name) - INCOME_ORDER.indexOf(b.name));
    const fill = (el, items) => el.replaceChildren(...items.map(([value, text]) => new Option(text, value)));
    C.fillRegionFilter(filterRegion, [...entities.values()]);
    fill(filterIncome, [['all', 'All incomes'], ...incomeGroups.map(g => [g.name, C.groupName(g)])]);
    fill(schemeSelect, SCHEMES.filter(([scheme]) => groupList(scheme).length));
    const levelOf = id => entities.has(id) ? 'country' : {World: 'world', 'Income category': 'income'}[groups.get(id)?.scheme] || 'region';
    const picker = {level: 'country', region: 'all', income: 'all', scheme: 'UN Subregion', lastCountry: null};
    function choices() {
      if (picker.level === 'country') { const inRegion = C.regionFilter(picker.region); return [...entities.values()].filter(e => inRegion(e) && (picker.income === 'all' || e.income === picker.income)).sort(byName).map(e => [e.id, e.name]); }
      if (picker.level === 'income') return incomeGroups.map(g => [g.id, C.groupName(g)]);
      if (picker.level === 'world') return groupList('World').map(g => [g.id, C.groupName(g)]);
      return groupList(picker.scheme).sort(byName).map(g => [g.id, C.groupName(g, true)]);
    }
    function syncPicker() {
      root.querySelectorAll('[data-level]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.level === picker.level)));
      root.querySelectorAll('.place-field').forEach(f => { f.hidden = !f.dataset.levels.split(' ').includes(picker.level); });
      $('profile-select-label').textContent = {country: 'Country or territory', region: 'Region', income: 'Income group'}[picker.level] || '';
      filterRegion.value = picker.region; filterIncome.value = picker.income; schemeSelect.value = picker.scheme;
      const list = choices(); fill(select, list);
      if (list.some(([id]) => id === s.id)) select.value = s.id;
      $('profile-count').textContent = picker.level !== 'country' ? '' : `(${list.length === entities.size ? list.length : `${list.length} of ${entities.size}`})`;
      return list;
    }
    // Keep the picker in step with the place shown, wherever it was chosen.
    function matchPicker(id) {
      picker.level = levelOf(id);
      if (picker.level === 'country') {
        const e = entities.get(id); picker.lastCountry = id;
        if (!C.regionFilter(picker.region)(e)) picker.region = 'all';
        if (picker.income !== 'all' && e.income !== picker.income) picker.income = 'all';
      } else if (picker.level === 'region') picker.scheme = groups.get(id).scheme;
      syncPicker();
    }
    function choose(id) { if (id && id !== s.id) { load(id); options.onChange?.(id); } }
    function chooseFirst() { const list = syncPicker(); if (!list.some(([id]) => id === s.id) && list.length) choose(list[0][0]); }
    // Switching kind keeps the context: a country's subregion or income group,
    // or the last country shown.
    function setLevel(level) {
      const current = entities.get(s.id) || entities.get(picker.lastCountry), related = kind => current && [...groups.values()].find(g => kind === 'income' ? g.scheme === 'Income category' && g.name === current.income : g.scheme === picker.scheme && g.name === current[SCHEME_FIELDS[picker.scheme]]);
      const target = level === 'country' ? picker.lastCountry : level === 'world' ? groupList('World')[0]?.id : related(level)?.id;
      picker.level = level; syncPicker();
      if (target && choices().some(([id]) => id === target)) choose(target); else chooseFirst();
    }
    root.querySelectorAll('[data-level]').forEach(b => b.addEventListener('click', () => setLevel(b.dataset.level)));
    filterRegion.addEventListener('change', () => { picker.region = filterRegion.value; chooseFirst(); });
    filterIncome.addEventListener('change', () => { picker.income = filterIncome.value; chooseFirst(); });
    schemeSelect.addEventListener('change', () => { picker.scheme = schemeSelect.value; const current = s.id; setLevel('region'); if (current === s.id) chooseFirst(); });
    select.addEventListener('change', () => choose(select.value));
    $('profile-context').addEventListener('click', event => { const b = event.target.closest('[data-place]'); if (b) choose(b.dataset.place); });
    syncPicker();
    $('profile-map').addEventListener('click', () => options.onMap?.(s.id));
    root.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => view(b.dataset.view)));
    root.querySelector('.sub-tabs').addEventListener('keydown', event => {
      const tabs = [...root.querySelectorAll('[data-view]')], i = tabs.indexOf(event.target);
      const next = {ArrowRight: (i + 1) % tabs.length, ArrowLeft: (i - 1 + tabs.length) % tabs.length, Home: 0, End: tabs.length - 1}[event.key];
      if (i >= 0 && next !== undefined) { event.preventDefault(); view(tabs[next].dataset.view); tabs[next].focus(); }
    });
    root.querySelectorAll('[data-material]').forEach(b => b.addEventListener('click', () => { s.material = b.dataset.material; radio('[data-material]', s.material, 'material'); drawMFA(); }));
    for (const key of ['look', 'bg', 'level']) {
      const attr = 'mfa' + key[0].toUpperCase() + key.slice(1);
      root.querySelectorAll(`[data-mfa-${key}]`).forEach(b => b.addEventListener('click', () => {
        s.mfa[key] = b.dataset[attr]; radio(`[data-mfa-${key}]`, s.mfa[key], attr);
        try { localStorage.setItem(MFA_KEY, JSON.stringify(s.mfa)); } catch {}
        drawMFA();
      }));
    }
    root.querySelectorAll('[data-basis]').forEach(b => b.addEventListener('click', () => { s.basis = b.dataset.basis; radio('[data-basis]', s.basis, 'basis'); drawSources(); }));
    function radio(selector, value, key) { root.querySelectorAll(selector).forEach(b => b.setAttribute('aria-checked', String(b.dataset[key] === value))); }
    function view(name) {
      s.view = name;
      root.querySelectorAll('[data-view]').forEach(b => { const on = b.dataset.view === name; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
      ['flows', 'mfa', 'sources'].forEach(v => { $('pv-' + v).hidden = v !== name; });
      draw();
    }

    // ---------- data ----------
    const place = id => entities.get(id) || groups.get(id);
    const nameOf = id => entities.get(id)?.name || C.groupName(groups.get(id)) || id;
    function profileOf(id, signal) {
      if (!profiles.has(id)) { if (profiles.size > 12) profiles.delete(profiles.keys().next().value); profiles.set(id, json('/api/profile?' + new URLSearchParams({entity: id}), signal).catch(e => { profiles.delete(id); throw e; })); }
      return profiles.get(id);
    }
    function nationalValues(metric) {
      if (!ranks.has(metric)) ranks.set(metric, json('/api/values?' + new URLSearchParams({level: 'national', family: 'outputs', metric})).then(p => {
        const rows = p.rows.map(r => ({id: r.id, mean: r.v.mean}));
        return C.ranks(rows, r => r.mean);
      }).catch(e => { ranks.delete(metric); throw e; }));
      return ranks.get(metric);
    }
    async function rankText(id, metric) {
      if (!entities.has(id)) return '';
      try { const r = await nationalValues(metric), n = r.ranks.get(id); return n ? `${C.ordinal(n)} highest of ${r.count}` : ''; } catch { return ''; }
    }

    // ---------- key numbers ----------
    function O(id) { return K.stat(s.profile, 'outputs', id); }
    function card({iconName, title, value, unit, sub, range, rank, id, wide, stage}) {
      return `<article class="kpi${stage ? ' kpi-' + stage : ''}${wide ? ' kpi-wide' : ''}"${id ? ` id="${id}"` : ''}>${icon(iconName)}<div class="kpi-body"><h3>${esc(title)}</h3>
        <p class="kpi-value">${esc(value)}${unit ? ` <span>${esc(unit)}</span>` : ''}</p>${sub ? `<p class="kpi-sub">${sub}</p>` : ''}
        ${range ? `<p class="kpi-range">${esc(range)}</p>` : ''}${rank !== undefined ? `<p class="kpi-rank" data-rank="${esc(rank)}"></p>` : ''}</div></article>`;
    }
    const pct = v => C.format(v, 'pct');
    const rangeOf = (st, kind, suffix = '') => finite(st.p5) && finite(st.p95) ? `5th–95th: ${C.format(st.p5, kind)}${suffix} to ${C.format(st.p95, kind)}${suffix}` : '';
    function kpis() {
      const id = s.id, wgp = O('wg_per_cap'), wg = O('wg'), pwgp = O('pwg_per_cap'), pwg = O('pwg'), share = K.stat(s.profile, 'coefficients', 'C0');
      const cov = O('col_cov_pct_gen_exc_lit'), cont = O('cont_disp_pct_gen'), sdg = O('man_cont_pct_gen'), em = O('plas_em'), emp = O('plas_em_per_cap');
      const sourceShares = C.SOURCES.map(src => ({label: src.label, value: O(src.total + '_pct_em').mean, total: O(src.total).mean})).filter(x => finite(x.value)).sort((a, b) => b.value - a.value);
      const top = sourceShares[0];
      const html = [
        card({iconName: 'bin', stage: 'generation', title: 'MSW generated', value: C.format(wgp.mean, 'rate'), unit: 'kg/person/day', sub: esc(C.format(wg.mean, 'mass') + ' t a year in total'), range: rangeOf(wgp, 'rate'), rank: 'wg_per_cap'}),
        card({iconName: 'bottle', stage: 'generation', title: 'Plastic waste generated', value: C.format(pwgp.mean, 'rate'), unit: 'kg/person/day', sub: esc(C.format(pwg.mean, 'mass') + ' t a year' + (finite(share.mean) ? ', ' + pct(share.mean) + '% of MSW' : '')), range: rangeOf(pwgp, 'rate'), rank: 'pwg_per_cap'}),
        card({iconName: 'truck', stage: 'collection', title: 'Collection coverage', value: pct(cov.mean) + '%', sub: 'of MSW generated, excluding litter', range: rangeOf(cov, 'pct', '%')}),
        card({iconName: 'site', stage: 'managed', title: 'Controlled disposal', value: pct(cont.mean) + '%', sub: 'of MSW generated', range: rangeOf(cont, 'pct', '%')}),
        card({iconName: 'check', stage: 'managed', title: 'Managed in controlled facilities', value: pct(sdg.mean) + '%', sub: 'of MSW generated (SDG 11.6.1)', range: rangeOf(sdg, 'pct', '%')}),
        card({iconName: 'wave', stage: 'emissions', title: 'Plastic emissions', value: C.format(em.mean, 'mass'), unit: 't a year', sub: esc(C.format(emp.mean, 'rate') + ' kg/person/year'), range: rangeOf(em, 'mass', ' t'), rank: 'plas_em'}),
        card({iconName: 'pie', stage: 'emissions', title: 'Largest source of plastic emissions', value: top ? top.label : 'Unavailable', sub: top ? esc(pct(top.value) + '% of plastic emissions, ' + C.format(top.total, 'mass') + ' t a year') : ''}),
        entities.has(id) ? card({iconName: 'pin', stage: 'emissions', title: 'Highest-emitting municipality', value: '…', id: 'kpi-municipal', sub: '<span class="muted">Loading municipal results…</span>'}) : '',
      ].join('');
      $('profile-kpis').innerHTML = html; $('profile-kpis').setAttribute('aria-busy', 'false');
      const revision = s.revision;
      root.querySelectorAll('[data-rank]').forEach(async el => {
        const text = await rankText(id, el.dataset.rank);
        if (revision === s.revision) el.textContent = text ? (el.dataset.rank === 'plas_em' ? 'Total: ' : 'Per person: ') + text + ' countries and territories' : '';
      });
      if (entities.has(id)) highestMunicipality(id, revision);
    }
    async function highestMunicipality(id, revision) {
      const el = () => $('kpi-municipal');
      try {
        const [total, perPerson] = await Promise.all(['plas_em', 'plas_em_per_cap'].map(metric => json('/api/municipal/values?' + new URLSearchParams({country: id, metric, statistic: 'Mean'}))));
        if (revision !== s.revision || !el()) return;
        const best = (payload, metric) => payload.rows.filter(r => finite(r.values[metric]?.mean)).sort((a, b) => b.values[metric].mean - a.values[metric].mean)[0];
        const a = best(total, 'plas_em'), b = best(perPerson, 'plas_em_per_cap'), area = r => r.admin_names?.[0] && r.admin_names[0] !== r.name ? ', ' + r.admin_names[0] : '';
        const count = total.rows.length;
        el().querySelector('.kpi-value').textContent = a ? a.name : 'Unavailable';
        el().querySelector('.kpi-sub').innerHTML = (a ? `By total: <b>${esc(a.name + area(a))}</b>, ${esc(C.format(a.values.plas_em.mean, 'mass'))} t a year.` : '') +
          (b ? `<br>Per person: <b>${esc(b.name + area(b))}</b>, ${esc(C.format(b.values.plas_em_per_cap.mean, 'rate'))} kg/person/year.` : '') +
          `<br><span class="muted">Of ${esc(count.toLocaleString('en-GB'))} municipal areas.</span>`;
      } catch {
        if (revision === s.revision && el()) { el().querySelector('.kpi-value').textContent = 'Unavailable'; el().querySelector('.kpi-sub').textContent = 'Municipal results could not be loaded.'; }
      }
    }
    async function facts() {
      const p = place(s.id), pop = p?.population, rural = p?.rural_share;
      const items = [['Population', finite(pop) ? Math.round(pop).toLocaleString('en-GB') : 'Unavailable'],
        ['Urban population', finite(rural) ? C.format((1 - rural) * 100, 'pct') + '%' : 'Unavailable'],
        ['Rural population', finite(rural) ? C.format(rural * 100, 'pct') + '%' : 'Unavailable']];
      if (entities.has(s.id)) items.push(['Municipal areas', '…']);
      $('profile-facts').innerHTML = items.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
      if (!entities.has(s.id)) return;
      try {
        municipalMeta = municipalMeta || await json('/api/municipal/meta');
        const row = municipalMeta.countries?.find(c => c.id === s.id), dd = $('profile-facts').querySelector(':scope > div:last-child > dd');
        if (dd) dd.textContent = row ? Number(row.units ?? row.count).toLocaleString('en-GB') : 'Unavailable';
      } catch { const dd = $('profile-facts').querySelector(':scope > div:last-child > dd'); if (dd) dd.textContent = 'Unavailable'; }
    }

    // ---------- charts ----------
    const cell = v => finite(v) ? Math.round(v).toLocaleString('en-GB') : '–';
    let flowChart = null;
    function drawFlows() {
      flowChart = flowChart || window.SPOTSankey.mount($('profile-sankey'), {edition: year});
      const rows = flowChart.update(s.profile, {key: s.id, name: nameOf(s.id)});
      $('profile-sankey-table').innerHTML = (rows || []).map(r => `<tr><th scope="row">${esc(r.label)}</th><td>${esc(r.id)}</td><td class="number">${cell(r.stats.mean)}</td><td class="number">${cell(r.stats.p5)}</td><td class="number">${cell(r.stats.median)}</td><td class="number">${cell(r.stats.p95)}</td><td class="number">${esc(C.format(r.share, 'pct'))}</td></tr>`).join('');
    }
    let mfaShown = '';
    function drawMFA() {
      const fig = $('profile-mfa-fig'), shown = [s.id, s.material, s.mfa.look, s.mfa.level].join('|');
      $('mfa-bg-ctl').hidden = s.mfa.look !== 'poster';
      const out = M.render(fig, s.profile, {name: nameOf(s.id), material: s.material, look: s.mfa.look, bg: s.mfa.bg, level: s.mfa.level,
        width: $('profile-mfa').clientWidth, animate: shown !== mfaShown});
      mfaShown = shown;
      if (!out) fig.innerHTML = '<p class="chart-empty">The material flows are not available for this place.</p>';
      const rows = out ? out.rows : [];
      $('mfa-note').textContent = M.note(s.mfa.look, s.material, s.mfa.level, rows);
      // Angeliki's icons carry her credit straight beneath them.
      const credit = $('mfa-credit'), icons = out && s.mfa.look === 'cards' && s.mfa.level !== 'detailed';
      credit.hidden = !icons;
      credit.innerHTML = icons && window.SPOTFoot ? window.SPOTFoot.artCredit('Icons') + '. Composting drawing from Fig. 1 of Cottom, Cook and Velis (2024), <i>Nature</i>, CC BY 4.0.' : '';
      $('profile-mfa-table').innerHTML = rows.map(r => `<tr><th scope="row">${esc(r.label)}</th><td>${esc(r.from)}</td><td>${esc(r.to)}</td><td>${esc(r.id || 'not released')}</td><td class="number">${r.stats ? cell(r.stats.mean) : '–'}</td><td class="number">${r.stats ? cell(r.stats.p5) : '–'}</td><td class="number">${r.stats ? cell(r.stats.p95) : '–'}</td></tr>`).join('');
    }
    function contextIds(id) {
      const e = entities.get(id), out = [];
      if (e) {
        const sub = [...groups.values()].find(g => g.scheme === 'UN Subregion' && g.name === e.subregion);
        const inc = [...groups.values()].find(g => g.scheme === 'Income category' && g.name.toUpperCase() === String(e.income).toUpperCase());
        if (sub && e.subregion !== 'NA') out.push(sub.id);
        if (inc && e.income !== 'NA') out.push(inc.id);
      }
      const world = [...groups.values()].find(g => g.scheme === 'World');
      if (world && world.id !== id) out.push(world.id);
      return out;
    }
    // A country's World Bank region, for the links under its name.
    function worldBankId(id) {
      const e = entities.get(id);
      return e?.wb_region ? [...groups.values()].find(g => g.scheme === C.WB && g.name === e.wb_region)?.id : null;
    }
    async function drawSources() {
      const perPerson = s.basis === 'per_person', focus = place(s.id), revision = s.revision;
      $('sources-unit').textContent = (perPerson ? 'kg/person/year, calculated from released means' : 'Mean tonnes a year') + ' · ' + year;
      $('profile-sources-legend').innerHTML = K.sourceLegend();
      const focusParts = K.sourceParts(s.profile, focus?.population, perPerson);
      let rows;
      if (!perPerson) {
        rows = C.SOURCES.map(src => ({name: src.label, parts: focusParts.filter(p => p.source === src.id)})).filter(r => r.parts.length)
          .sort((a, b) => b.parts.reduce((x, p) => x + (p.value || 0), 0) - a.parts.reduce((x, p) => x + (p.value || 0), 0));
      } else {
        rows = [{name: nameOf(s.id), focus: true, parts: focusParts}];
        const context = await Promise.all(contextIds(s.id).map(async gid => { try { const pr = await profileOf(gid); return {name: C.groupName(groups.get(gid)), parts: K.sourceParts(pr, groups.get(gid).population, true)}; } catch { return null; } }));
        if (revision !== s.revision || s.basis !== 'per_person') return;
        rows = rows.concat(context.filter(Boolean));
      }
      K.sources($('profile-sources'), rows, {unit: perPerson ? 'kg/person/year' : 't/year', format: perPerson ? v => C.format(v, 'rate') : K.tonnes,
        label: `Plastic emissions by source in ${nameOf(s.id)}, ${perPerson ? 'kg per person per year, calculated' : 'mean tonnes per year'}. Solid bars are plastic released as debris and hatched bars are open burned plastic.`});
      K.donut($('profile-donut'), focusParts.filter(p => finite(p.value)), {centre: perPerson ? C.format(focusParts.reduce((a, p) => a + (p.value || 0), 0), 'rate') + ' kg' : K.tonnes(focusParts.reduce((a, p) => a + (p.value || 0), 0)), label: 'Shares of plastic emissions by source, released as debris or open burned'});
      $('sources-note').textContent = perPerson
        ? 'Per person values divide the released mean masses by the released population, so they have no range. The other rows give context: the subregion, the income group and the world.'
        : 'Plastic released as debris (solid) and open burned (hatched) from each source, as released means. Recycling rejects cover informal and formal sorting.';
      const fmt = perPerson ? v => C.format(v, 'rate') : v => C.format(v, 'mass');
      // one row per place and source: by mass the bars are the sources of the one place, per person each bar is a place
      const placeRows = perPerson ? rows : [{name: nameOf(s.id), parts: focusParts}];
      $('profile-sources-table').innerHTML = placeRows.flatMap(r => C.SOURCES.map(src => {
        const d = r.parts.find(p => p.source === src.id && p.kind === 'debris')?.value, b = r.parts.find(p => p.source === src.id && p.kind === 'burned')?.value;
        const total = finite(d) ? d + (finite(b) ? b : 0) : null;
        return `<tr><th scope="row">${esc(r.name)}</th><td>${esc(src.label)}</td><td class="number">${esc(fmt(d))}</td><td class="number">${src.mass.burned.length ? esc(fmt(b)) : '–'}</td><td class="number">${esc(fmt(total))}</td></tr>`;
      })).join('');
    }
    function draw() {
      if (!s.profile || root.closest('[hidden]')) return;
      if (s.view === 'flows') drawFlows(); else if (s.view === 'mfa') drawMFA(); else drawSources();
    }

    async function load(id) {
      if (!place(id)) return;
      s.controller?.abort(); const controller = new AbortController(); s.controller = controller;
      const revision = ++s.revision; s.id = id; matchPicker(id);
      const p = place(id);
      $('profile-name').textContent = groups.has(id) ? C.groupName(p) : p.name;
      // A country's subregion, World Bank region and income group are one click away.
      const link = gid => groups.has(gid) ? `<button type="button" class="link-button" data-place="${esc(gid)}">${esc(C.groupName(groups.get(gid)))}</button>` : '';
      const relatedIds = entities.has(id) ? contextIds(id).filter(gid => groups.get(gid)?.scheme !== 'World') : [];
      if (worldBankId(id)) relatedIds.splice(1, 0, worldBankId(id));
      // A World Bank region is not in the release, so say how it was made.
      const members = p.calculated ? [...entities.values()].filter(e => e.wb_region === p.name).length : 0;
      const how = p.calculated ? `means calculated from its ${members} countries and territories, with no ranges <span style="white-space:nowrap">(<button type="button" class="link-button" data-open-methods data-methods-section="world-bank-regions">method</button>)</span>` : '';
      $('profile-context').innerHTML = [esc(entities.has(id) ? id : p.scheme), how, ...relatedIds.map(link), esc(year)].filter(Boolean).join(' · ');
      $('profile-map').textContent = entities.has(id) ? 'Show municipalities on the map' : 'Show on the map';
      $('profile-kpis').setAttribute('aria-busy', 'true');
      try {
        const profile = await profileOf(id, controller.signal);
        if (revision !== s.revision) return;
        s.profile = profile; kpis(); facts(); draw();
      } catch (error) {
        if (error.name === 'AbortError' || revision !== s.revision) return;
        $('profile-kpis').innerHTML = `<p class="chart-empty">${esc(error.message)}</p>`; $('profile-kpis').setAttribute('aria-busy', 'false');
      }
    }
    return {load, resize: draw, current: () => s.id};
  }

  const api = {create};
  if (typeof window !== 'undefined') window.SPOTProfile = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
