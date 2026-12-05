'use strict';
// Page shell: tabs, the shared current place, dialogs, the cite box and the
// Data tab. Each view lives in its own module.
(function () {
  const $ = id => document.getElementById(id);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const TABS = ['maps', 'country', 'compare', 'relationships', 'data'];
  const ALIASES = {'world-map': 'maps', downloads: 'data', profiles: 'country', rankings: 'compare'};
  const ZENODO = {record: '22231994', doi: '10.5281/zenodo.22231994'};
  // Zenodo's suggested APA citation for the release lives in foot.js, shared
  // with the credits page. Refresh it there with each new release.
  const CITATION = window.SPOTCitation;
  const state = {meta: null, entity: 'IND', tab: 'home', views: {}};

  async function api(path) {
    const response = await fetch(path, {headers: {Accept: 'application/json'}});
    if (!response.ok) { let message = 'Results could not be loaded. Please try again.'; try { message = (await response.json()).error?.message || message; } catch {} throw Error(message); }
    return response.json();
  }
  function status(message, error) { const el = $('global-status'); el.textContent = message || ''; el.classList.toggle('error', Boolean(error)); }

  // ---------- tabs ----------
  // Home has no tab of its own: the SPOT logo opens it, and it owns the bare URL.
  function showTab(name, focus) {
    if (name !== 'home' && !TABS.includes(name)) name = 'home';
    state.tab = name;
    document.querySelectorAll('[data-app-tab]').forEach((b, i) => { const on = b.dataset.appTab === name; b.setAttribute('aria-selected', String(on)); b.tabIndex = on || (name === 'home' && i === 0) ? 0 : -1; if (on && focus) b.focus(); });
    ['home', ...TABS].forEach(tab => { $('tab-' + tab).hidden = tab !== name; });
    if (name === 'home') state.views.home?.show(); else state.views.home?.hide();
    const url = new URL(location.href); url.hash = name === 'home' ? '' : name; history.replaceState(null, '', url);
    requestAnimationFrame(() => {
      const view = {maps: state.views.map, country: state.views.profile, compare: state.views.compare, relationships: state.views.relationships}[name];
      view?.resize?.();
    });
  }
  function setupTabs() {
    document.querySelectorAll('[data-app-tab]').forEach(b => b.addEventListener('click', () => showTab(b.dataset.appTab)));
    $('app-tabs').addEventListener('keydown', event => {
      const tabs = [...document.querySelectorAll('[data-app-tab]')], i = tabs.indexOf(event.target);
      const next = {ArrowRight: (i + 1) % tabs.length, ArrowLeft: (i - 1 + tabs.length) % tabs.length, Home: 0, End: tabs.length - 1}[event.key];
      if (i >= 0 && next !== undefined) { event.preventDefault(); showTab(tabs[next].dataset.appTab, true); }
    });
    document.querySelector('.app-brand')?.addEventListener('click', event => { event.preventDefault(); showTab('home'); });
    const fromHash = () => { const requested = location.hash.slice(1); showTab(ALIASES[requested] || requested || 'home'); };
    window.addEventListener('hashchange', fromHash);
    fromHash();
  }

  // ---------- dialogs ----------
  function setupDialogs() {
    let previous = null;
    const open = (dialog, section) => {
      previous = document.activeElement; dialog.showModal();
      if (section) dialog.querySelector('#' + section)?.scrollIntoView({block: 'start'});
    };
    document.addEventListener('click', event => {
      const methods = event.target.closest('[data-open-methods]'), cite = event.target.closest('[data-open-cite]'), close = event.target.closest('[data-close-dialog]');
      if (methods) open($('methods-dialog'), methods.dataset.methodsSection);
      if (cite) open($('cite-dialog'));
      if (close) close.closest('dialog')?.close();
    });
    document.querySelectorAll('dialog').forEach(dialog => {
      dialog.addEventListener('close', () => previous?.focus?.());
      dialog.addEventListener('click', event => {
        if (event.target !== dialog) return;
        const r = dialog.getBoundingClientRect();
        if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
      });
    });
  }

  // ---------- cite ----------
  function renderCite() {
    const exports = [['BibTeX', 'bibtex'], ['CSL JSON', 'csl'], ['DataCite XML', 'datacite-xml'], ['Citation File Format', 'cff']];
    document.querySelectorAll('[data-cite-box]').forEach(box => {
      box.innerHTML = `<p class="cite-label">Zenodo’s suggested citation (APA)</p>
        <p class="cite-text">${CITATION.apaHTML}</p>
        <div class="cite-actions"><button type="button" class="button button-primary" data-copy="apa">Copy citation</button>
          <span class="cite-exports">Download as ${exports.map(([label, key]) => `<a href="https://zenodo.org/records/${ZENODO.record}/export/${key}" target="_blank" rel="noopener">${esc(label)}</a>`).join(' · ')} · <a href="https://doi.org/${ZENODO.doi}" target="_blank" rel="noopener">other styles on Zenodo ↗</a></span></div>
        <p class="cite-label">Please also cite the method</p>
        <p class="cite-text">${esc(CITATION.method).replace('https://doi.org/10.1038/s41586-024-07758-6', '<a href="https://doi.org/10.1038/s41586-024-07758-6" target="_blank" rel="noopener">https://doi.org/10.1038/s41586-024-07758-6</a>')}</p>
        <div class="cite-actions"><button type="button" class="button" data-copy="method">Copy</button></div>
        <p class="cite-status small muted" role="status" aria-live="polite"></p>`;
      box.querySelectorAll('[data-copy]').forEach(button => button.addEventListener('click', async () => {
        const text = CITATION[button.dataset.copy], note = box.querySelector('.cite-status');
        try { await navigator.clipboard.writeText(text); note.textContent = 'Copied.'; }
        catch { note.textContent = 'Copy is blocked in this browser. Select the text and copy it instead.'; }
      }));
    });
  }

  // ---------- data tab ----------
  // Region schemes in the order Compare lists them, with plain labels. A
  // region's name carries its scheme, so the OECD region 'China' is not
  // mistaken for the country once chosen.
  const DATA_SCHEMES = [['World', 'World'], ['UN Region', 'UN region'], ['UN Subregion', 'UN subregion'], ['UN Intermediate region', 'UN intermediate region'],
    ['World Bank region', 'World Bank region'], ['Income category', 'Income group'], ['OECD region', 'OECD region']];
  function dataPlaceName(group) {
    const C = window.SPOTCatalog, label = (DATA_SCHEMES.find(([scheme]) => scheme === group.scheme) || [])[1];
    return ['World', 'Income category'].includes(group.scheme) || !label ? C.groupName(group, true) : `${C.groupName(group, true)} (${label})`;
  }
  function setupData() {
    const select = $('data-country-select'), meta = state.meta;
    const add = (label, list) => { const g = document.createElement('optgroup'); g.label = label; list.forEach(x => g.append(new Option(x.name, x.id))); select.append(g); };
    const byName = (a, b) => a.name.localeCompare(b.name, 'en'), INCOME_ORDER = ['LIC', 'LMC', 'UMC', 'HIC'];
    add('Countries and territories', meta.entities.slice().sort(byName));
    // One list per kind of region; income groups run from low to high.
    for (const [scheme, label] of DATA_SCHEMES) {
      const list = (meta.groups || []).filter(g => g.scheme === scheme && g.name !== 'NA');
      list.sort(scheme === 'Income category' ? (a, b) => INCOME_ORDER.indexOf(a.name) - INCOME_ORDER.indexOf(b.name) : byName);
      const heading = scheme === 'World' ? 'World' : label + 's' + (scheme === 'World Bank region' ? ' (calculated)' : '');
      if (list.length) add(heading, list.map(g => ({id: g.id, name: dataPlaceName(g)})));
    }
    select.addEventListener('change', () => setEntity(select.value, 'data'));
    $('entity-count').textContent = meta.entities.length.toLocaleString('en-GB');
  }
  function updateData() {
    const id = state.entity, meta = state.meta, entity = meta.entities.find(e => e.id === id), group = (meta.groups || []).find(g => g.id === id);
    const name = entity?.name || (group ? dataPlaceName(group) : id);
    $('data-country-select').value = id;
    document.querySelectorAll('.download-country').forEach(n => { n.textContent = name; });
    // Say 'Country results' only when a country is selected.
    const kind = entity ? 'Country' : group?.scheme === 'World' ? 'World' : group?.scheme === 'Income category' ? 'Income group' : 'Region';
    document.querySelectorAll('[data-download-kind]').forEach(n => { n.textContent = `${kind} ${n.dataset.downloadKind}`; });
    $('country-download').href = '/api/download?' + new URLSearchParams({entities: id, family: 'all', metric: 'all', statistic: 'all'});
    // World Bank regions are not in the release: say what their files hold.
    $('data-region-note').hidden = !group?.calculated;
    $('country-download-detail').textContent = group?.calculated
      ? 'Every output and process: means calculated from the countries’ released means'
      : 'Every released output, process and coefficient: mean, median and the 5th, 25th, 75th and 95th percentiles';
    $('snapshot-download').href = '/api/snapshot?' + new URLSearchParams({entity: id});
    const municipal = $('municipal-download');
    municipal.hidden = !entity;
    if (entity) municipal.href = '/api/municipal/download?' + new URLSearchParams({country: id});
  }

  // ---------- shared current place ----------
  function setEntity(id, from) {
    const meta = state.meta;
    if (!meta.entities.some(e => e.id === id) && !(meta.groups || []).some(g => g.id === id)) return;
    state.entity = id;
    const url = new URL(location.href); url.searchParams.set('entity', id); history.replaceState(null, '', url);
    if (from !== 'profile') state.views.profile?.load(id);
    if (from !== 'compare') state.views.compare?.select(id);
    if (from !== 'relationships') state.views.relationships?.select(id);
    if (from !== 'map') state.views.map?.select(id);
    updateData();
  }

  async function init() {
    if (window.SPOTHome) state.views.home = window.SPOTHome.create({onProfile: id => { if (state.meta) setEntity(id, 'home'); showTab('country'); }});
    setupTabs(); setupDialogs(); renderCite();
    try {
      const meta = state.meta = await api('/api/meta');
      const version = meta.release?.version || meta.release?.model_version;
      if (version) document.querySelectorAll('.release-version').forEach(n => { n.textContent = version; });
      const requested = new URLSearchParams(location.search).get('entity');
      state.entity = meta.entities.some(e => e.id === requested) || (meta.groups || []).some(g => g.id === requested) ? requested : 'IND';
      setupData(); updateData();
      const common = {entities: meta.entities, groups: meta.groups || [], release: meta.release};
      if (!window.d3) throw Error('The charting library did not load. Refresh the page to try again.');
      state.views.profile = window.SPOTProfile.create({...common, root: $('profile-root'),
        onChange: id => setEntity(id, 'profile'),
        onMap: id => { showTab('maps'); state.views.map?.show?.(id); }});
      state.views.compare = window.SPOTCompare.create({...common, root: $('compare-root'), getEntity: () => state.entity,
        onSelect: id => { setEntity(id, 'compare'); showTab('country'); }});
      // the Globe page's Compare places opens the Compare tab as /?places=A,B#compare
      const placesWanted = new URLSearchParams(location.search).get('places');
      if (placesWanted) state.views.compare.setPlaces?.(placesWanted.split(','));
      state.views.relationships = window.SPOTRelationships.create({...common, onSelect: id => setEntity(id, 'relationships')});
      state.views.map = window.SPOTMap.create({...common, getEntity: () => state.entity,
        onSelect: id => setEntity(id, 'map'),
        onCompare: ids => { state.views.compare?.setPlaces?.(ids); showTab('compare'); },
        onProfile: id => { setEntity(id, 'map'); state.views.profile.load(id); showTab('country'); }});
      state.views.profile.load(state.entity);
      state.views.relationships.select(state.entity);
      window.SPOTDownloads?.init();
      status('');
      showTab(state.tab);
    } catch (error) { status(error.message, true); }
    let timer;
    window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(() => showTab(state.tab), 160); });
  }
  window.SPOTApp = {showTab, setEntity};
  init();
})();
