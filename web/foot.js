'use strict';
// Shared by every page: the release citation, the site footer (share, cite, data,
// licence, contact, built with), the Cite and Methods dialogs and the small caption
// that credits Angeliki beneath her graphics.
(function () {
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const ZENODO = {record: '22231994', doi: '10.5281/zenodo.22231994'};
  // Zenodo's suggested APA citation for the release, as shown on the record
  // on 30 November 2026. Refresh it with each new release.
  const CITATION = {
    apa: 'Cottom, J. W., Cook, E., & Velis, C. (2026). SPOT MFA V1.4.1-G-0426 (Versions V1.4.1-G-0426) [Figure]. Zenodo. https://doi.org/10.5281/zenodo.22231994',
    apaHTML: 'Cottom, J. W., Cook, E., &amp; Velis, C. (2026). <i>SPOT MFA V1.4.1-G-0426</i> (Versions V1.4.1-G-0426) [Figure]. Zenodo. <a href="https://doi.org/10.5281/zenodo.22231994" target="_blank" rel="noopener">https://doi.org/10.5281/zenodo.22231994</a>',
    method: 'Cottom, J. W., Cook, E., & Velis, C. A. (2024). A local-to-global emissions inventory of macroplastic pollution. Nature, 633, 101–108. https://doi.org/10.1038/s41586-024-07758-6',
    short: 'Cottom, Cook and Velis (2026), SPOT MFA V1.4.1-G-0426, Zenodo, doi:10.5281/zenodo.22231994. Licence: CC BY 4.0',
  };
  const BEAR_BONES = 'https://bearbonesscience.com/';
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const longDate = d => `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;

  async function copy(button, text, label) {
    try { await navigator.clipboard.writeText(text); button.textContent = 'Copied'; }
    catch { button.textContent = 'Select the text and copy it'; }
    clearTimeout(button.t); button.t = setTimeout(() => { button.textContent = label; }, 2000);
  }

  // ---------- the site footer, the same on every page (Ed, 6 Dec 2026) ----------
  // Laid out like the Global Waste Trade Data Observatory's footer, in SPOT's navy: Share this page, then the
  // citation (a style menu, Copy citation, the date and reference-manager files), Data, Licence, Contact and
  // Built with, and the site's own pages. Each page holds an empty <footer class="site-foot"></footer>; foot.css
  // styles it. Change UPDATED when the site changes; it is the one date for every page.
  const UPDATED = '2026-12-06';
  const DOI_URL = `https://doi.org/${ZENODO.doi}`;
  const REL = {title: 'SPOT MFA V1.4.1-G-0426', version: 'V1.4.1-G-0426', year: 2026, publisher: 'Zenodo',
    authors: [['Cottom', 'J. W.'], ['Cook', 'E.'], ['Velis', 'C.']]};
  const MS = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
  const MV = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const link = `<a href="${DOI_URL}" target="_blank" rel="noopener">${DOI_URL}</a>`;
  // The release in each style. APA is Zenodo's own suggestion; the others are built from the same record.
  const STYLES = {
    apa: ['APA 7', () => CITATION.apaHTML],
    harvard: ['Harvard', () => `Cottom, J.W., Cook, E. and Velis, C. (${REL.year}) <i>${REL.title}</i>. Version ${REL.version}. ${REL.publisher}. Available at: ${link}.`],
    chicago: ['Chicago', () => `Cottom, J. W., E. Cook, and C. Velis. <i>${REL.title}</i>. Version ${REL.version}. ${REL.publisher}, ${REL.year}. ${link}.`],
    mla: ['MLA 9', () => `Cottom, J. W., et al. <i>${REL.title}</i>. Version ${REL.version}, ${REL.publisher}, ${REL.year}, ${link}.`],
    vancouver: ['Vancouver', () => { const d = new Date(); return `Cottom JW, Cook E, Velis C. ${REL.title} [Internet]. Version ${REL.version}. ${REL.publisher}; ${REL.year} [cited ${d.getFullYear()} ${MV[d.getMonth()]} ${d.getDate()}]. Available from: ${link}`; }],
    ieee: ['IEEE', () => `J. W. Cottom, E. Cook, and C. Velis, “${REL.title},” ${REL.publisher}, ${REL.year}. doi: ${ZENODO.doi}.`],
  };
  // Files for reference managers: RIS (Zotero, Mendeley, EndNote, RefWorks), BibTeX, EndNote tagged and CSL-JSON.
  const FILES = {
    ris: ['RIS', 'ris', 'application/x-research-info-systems', () => ['TY  - DATA', ...REL.authors.map(([f, g]) => `AU  - ${f}, ${g}`), `TI  - ${REL.title}`, `PY  - ${REL.year}`, `ET  - ${REL.version}`, `PB  - ${REL.publisher}`, `DO  - ${ZENODO.doi}`, `UR  - ${DOI_URL}`, 'N1  - Licence: CC BY 4.0', 'ER  - ', ''].join('\r\n')],
    bib: ['BibTeX', 'bib', 'application/x-bibtex', () => `@misc{cottom${REL.year}spot,\n  author    = {${REL.authors.map(([f, g]) => `${f}, ${g}`).join(' and ')}},\n  title     = {{${REL.title}}},\n  year      = {${REL.year}},\n  publisher = {${REL.publisher}},\n  version   = {${REL.version}},\n  doi       = {${ZENODO.doi}},\n  url       = {${DOI_URL}},\n  note      = {Licence: CC BY 4.0}\n}\n`],
    enw: ['EndNote', 'enw', 'application/x-endnote-refer', () => ['%0 Dataset', ...REL.authors.map(([f, g]) => `%A ${f}, ${g}`), `%T ${REL.title}`, `%D ${REL.year}`, `%7 ${REL.version}`, `%I ${REL.publisher}`, `%R ${ZENODO.doi}`, `%U ${DOI_URL}`, '%Z Licence: CC BY 4.0', ''].join('\r\n')],
    csl: ['CSL-JSON', 'json', 'application/vnd.citationstyles.csl+json', () => JSON.stringify([{id: `cottom${REL.year}spot`, type: 'dataset', title: REL.title, author: REL.authors.map(([family, given]) => ({family, given})), issued: {'date-parts': [[REL.year]]}, publisher: REL.publisher, version: REL.version, DOI: ZENODO.doi, URL: DOI_URL, license: 'CC BY 4.0'}], null, 2) + '\n'],
  };
  const store = {get() { try { return localStorage.getItem('spot-cite'); } catch { return null; } }, set(v) { try { localStorage.setItem('spot-cite', v); } catch {} }};
  function saveFile(name, type, text) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], {type: type + ';charset=utf-8'})); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  function renderFoot(f) {
    const upd = new Date(UPDATED + 'T00:00:00Z');
    f.innerHTML = `<div class="sf-in">
      <section class="sf-share" aria-label="Share this page"><h2>Share this page</h2><div class="sps-row" data-share-row></div></section>
      <div class="sf-mid">
        <section class="sf-cite" aria-label="Please cite as"><h2>Please cite as</h2><p class="sf-cite-text"></p>
          <div class="sf-row"><select class="sf-style" aria-label="Citation style">${Object.entries(STYLES).map(([k, [label]]) => `<option value="${k}">${label}</option>`).join('')}</select><button type="button" class="sf-btn" data-copy-cite>Copy citation</button><span class="sf-upd">Last updated <time datetime="${UPDATED}">${longDate(upd)}</time></span></div>
          <div class="sf-dl"><span class="sf-lab">Download</span>${Object.entries(FILES).map(([k, [label, ext]]) => `<button type="button" data-cite-file="${k}" title="${label} (.${ext})">${label}</button>`).join('')}</div></section>
        <div><h2>Data</h2><ul><li><a href="${DOI_URL}" target="_blank" rel="noopener">SPOT release, Zenodo</a></li>
          <li class="sf-more"><button type="button" aria-expanded="false">Other sources</button><div class="sf-pop" hidden><a href="https://doi.org/10.1038/s41586-024-07758-6" target="_blank" rel="noopener">Method paper, <i>Nature</i></a><a href="/credits#sources">Maps and other sources</a></div></li></ul></div>
        <div><h2>Licence</h2><p><a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener license">CC BY 4.0</a></p></div>
        <div><h2>Contact</h2><p><span class="tbc">to confirm</span></p></div>
        <div><h2>Built with</h2><p>Claude, by Anthropic</p></div>
      </div>
      <nav class="sf-nav" aria-label="About this site"><a href="/credits">Credits</a><a href="/methods">How it works</a><a href="/privacy">Privacy</a></nav>
    </div>`;
    const text = f.querySelector('.sf-cite-text'), sel = f.querySelector('.sf-style'), btn = f.querySelector('[data-copy-cite]');
    const draw = key => { sel.value = key; text.innerHTML = STYLES[key][1](); };
    draw(STYLES[store.get()] ? store.get() : 'apa');
    sel.addEventListener('change', () => { store.set(sel.value); draw(sel.value); });
    btn.addEventListener('click', () => copy(btn, text.textContent, 'Copy citation'));
    f.querySelector('.sf-dl').addEventListener('click', e => {
      const b = e.target.closest('[data-cite-file]'); if (!b) return;
      const [, ext, type, make] = FILES[b.dataset.citeFile];
      saveFile(`spot_mfa_${REL.version.toLowerCase()}_citation.${ext}`, type, make());
    });
    const more = f.querySelector('.sf-more>button'), pop = f.querySelector('.sf-pop');
    more.addEventListener('click', () => { pop.hidden = !pop.hidden; more.setAttribute('aria-expanded', String(!pop.hidden)); });
  }

  // "Please cite as" on the credits page.
  function renderCiteCard(box) {
    box.innerHTML = `<p class="cite-label">The results (Zenodo’s suggested citation, APA)</p>
      <div class="cc-row"><p class="cite-text">${CITATION.apaHTML}</p><button type="button" class="sf-copy" data-copy="apa">Copy</button></div>
      <p class="cite-label">The method</p>
      <div class="cc-row"><p class="cite-text">${esc(CITATION.method).replace('https://doi.org/10.1038/s41586-024-07758-6', '<a href="https://doi.org/10.1038/s41586-024-07758-6" target="_blank" rel="noopener">https://doi.org/10.1038/s41586-024-07758-6</a>')}</p><button type="button" class="sf-copy" data-copy="method">Copy</button></div>
      <p class="cite-more">Other formats: ${[['BibTeX', 'bibtex'], ['CSL JSON', 'csl'], ['DataCite XML', 'datacite-xml'], ['Citation File Format', 'cff']].map(([l, k]) => `<a href="https://zenodo.org/records/${ZENODO.record}/export/${k}" target="_blank" rel="noopener">${l}</a>`).join(' · ')}</p>`;
    box.querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', () => copy(b, CITATION[b.dataset.copy], 'Copy')));
  }

  // Angeliki is credited beneath each graphic she made, not in the page footer.
  // Put <p class="art-credit" data-art-credit="Illustration"></p> straight after
  // the graphic (the attribute names what it is: Illustration, Icons, Graphic),
  // or call SPOTFoot.artCredit('Icons') from a view that draws its own markup.
  const artCredit = (what = 'Illustration') => `${esc(what)} by <a href="/credits#illustrations">Dr Angeliki Savvantoglou</a>, <a href="${BEAR_BONES}" target="_blank" rel="noopener">Bear Bones Science</a>`;

  // ---------- the Cite and Methods dialogs, on the explorer and the Globe page (moved here from app.js, 6 Dec 2026) ----------
  function setupDialogs() {
    let previous = null;
    const open = (dialog, section) => {
      if (!dialog) return;
      previous = document.activeElement; dialog.showModal();
      if (section) dialog.querySelector('#' + section)?.scrollIntoView({block: 'start'});
    };
    document.addEventListener('click', event => {
      const methods = event.target.closest('[data-open-methods]'), cite = event.target.closest('[data-open-cite]'), close = event.target.closest('[data-close-dialog]');
      if (methods) open(document.getElementById('methods-dialog'), methods.dataset.methodsSection);
      if (cite) open(document.getElementById('cite-dialog'));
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

  function ready() {
    document.querySelectorAll('footer.site-foot').forEach(renderFoot);
    document.querySelectorAll('[data-art-credit]').forEach(p => { p.innerHTML = artCredit(p.dataset.artCredit || undefined); });
    document.querySelectorAll('[data-cite-card]').forEach(renderCiteCard);
    setupDialogs(); renderCite();
    window.SPOTShare?.row && document.querySelectorAll('[data-share-row]').forEach(window.SPOTShare.row);
  }
  window.SPOTCitation = CITATION;
  window.SPOTFoot = {CITATION, ZENODO, longDate, artCredit, STYLES, FILES};
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();
