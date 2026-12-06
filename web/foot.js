'use strict';
// Shared by the explorer, the Globe page and the credits page: the release
// citation, the page footer (last updated, cite, credits), the persistent credit
// bar, the Cite and Methods dialogs and the small caption that credits Angeliki
// beneath her graphics.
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

  // GWT-style page footer: <footer class="site-foot" data-updated="YYYY-MM-DD">
  function renderFoot(f) {
    const upd = new Date((f.dataset.updated || '2026-12-01') + 'T00:00:00Z');
    f.innerHTML = `<div class="sf-left">
        <h2>Last updated</h2><p class="sf-upd"><time datetime="${upd.toISOString().slice(0, 10)}">${longDate(upd)}</time></p>
        <h2>Cite as</h2><div class="sf-cite">${CITATION.apaHTML}</div>
        <div class="sf-actions"><button type="button" class="sf-copy">Copy citation</button><a href="/credits#cite">Method paper and other formats</a></div>
      </div>
      <div class="sf-right"><h2>Credits</h2><dl class="sf-credits">
        <div><dt>Created by</dt><dd><a href="/credits#team">Josh Cottom, Ed Cook and Costas Velis</a></dd></div>
        <div><dt>Results</dt><dd><a href="https://doi.org/${ZENODO.doi}" target="_blank" rel="noopener">SPOT MFA V1.4.1-G-0426</a>, for 2020, on Zenodo</dd></div>
        <div><dt>Method</dt><dd><a href="https://doi.org/10.1038/s41586-024-07758-6" target="_blank" rel="noopener">Cottom, Cook and Velis (2024), <i>Nature</i></a></dd></div>
        <div><dt>Maps</dt><dd><a href="/credits#src-naturalearth">Natural Earth</a>; municipal areas <a href="/credits#src-gadm">GADM</a></dd></div>
        <div><dt>Built with</dt><dd><a href="/credits#built">D3 and Claude, by Anthropic</a></dd></div>
        <div><dt>Licence</dt><dd><a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener license">CC BY 4.0</a></dd></div>
        <div><dt>Sources</dt><dd><a href="/credits#sources">All sources and credits</a></dd></div>
      </dl></div>`;
    const btn = f.querySelector('.sf-copy');
    btn.addEventListener('click', () => copy(btn, CITATION.apa, 'Copy citation'));
  }

  // The thin bar under the explorer and the Globe page: Share this page, plus the
  // release version and year (shown here, not by the titles), the licence and
  // "Please cite as" on Maps, Compare and the globe (Ed, 6 Dec 2026). site.css
  // hides the credit and citation lines on tabs with the full footer, so each
  // piece of it appears once on every page.
  function renderBar(b) {
    b.innerHTML = `<p class="af-credit"><span><a href="https://doi.org/${ZENODO.doi}" target="_blank" rel="noopener">SPOT MFA <span class="release-version">V1.4.1-G-0426</span></a>, results for 2020, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener license">CC BY 4.0</a></span>
        <span><a href="/credits">Credits and sources</a></span></p>
      <div class="af-share"><h2>Share this page</h2><div class="sps-row" data-share-row></div></div>
      <p class="af-cite"><b>Please cite as:</b> ${CITATION.apaHTML} <button type="button" class="af-copy">Copy</button></p>`;
    const btn = b.querySelector('.af-copy');
    btn.addEventListener('click', () => copy(btn, CITATION.apa, 'Copy'));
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
    document.querySelectorAll('[data-app-foot]').forEach(renderBar);
    document.querySelectorAll('[data-cite-card]').forEach(renderCiteCard);
    setupDialogs(); renderCite();
    window.SPOTShare?.row && document.querySelectorAll('[data-share-row]').forEach(window.SPOTShare.row);
  }
  window.SPOTCitation = CITATION;
  window.SPOTFoot = {CITATION, ZENODO, longDate, artCredit};
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();
