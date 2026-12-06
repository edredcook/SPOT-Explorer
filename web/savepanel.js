'use strict';
// The Save and download panel (Ed, 6 Dec 2026): opened by More options on a chart's Save bar (share.js bar).
// Pictures: your own title, subtitle and note, parts of the chart on or off, a size (as on screen, a slide, print at
// 300 dpi, a square or a link preview, or your own), PNG, JPEG, SVG or PDF, on white or transparent. Data: CSV with
// column names for code, or Excel with plain column names (download.js), as on the Global Waste Trade Data Hub.
// The page says what each chart can do through SPOTShare.page (save.js):
//   shot(k, {hide, look}) -> {cap, title, caption, bgs?, look?}: the chart drawn once (SPOTShare.capture) with its key drawn
//   for the background's look, its title and caption; bgs(k): the chart's backgrounds
//   parts(k) -> [{id, label}]: parts that can be left out; data(k, fmt) -> [name, data]; dataFormats(k) -> ['csv', 'xlsx'];
//   extra(k) -> [{label, href, download}]: more files; base(k) -> the file name without its extension.
window.SPOTSave = (function () {
  const S = window.SPOTShare; if (!S) return null;
  const esc = S.esc;
  const SIZES = [
    {id: 'screen', label: 'As on screen'},
    {id: 'slide', label: 'Slide, 16:9', w: 1920, h: 1080},
    {id: 'print', label: 'Print, 18 cm wide at 300 dpi', w: 2126, dpi: 300, text: 1.3},
    {id: 'square', label: 'Square, for social posts', w: 1080, h: 1080},
    {id: 'card', label: 'Link preview', w: 1200, h: 630},
    {id: 'custom', label: 'Your own size'},
  ];
  const FORMATS = [['png', 'PNG'], ['jpg', 'JPEG'], ['svg', 'SVG'], ['pdf', 'PDF']];
  const LIGHT = [{id: 'white', label: 'White', bg: '#ffffff', look: 'light'}, {id: 'none', label: 'Transparent', bg: 'none', look: 'clear'}];
  const store = {get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }};
  const prefs = Object.assign({size: 'screen', fmt: 'png', bg: null, cw: 1600, ch: ''}, store.get('spot-save') || {});
  // your own words, kept for each chart title while the page is open
  const words = new Map();
  let dlg = null, k = null, shot = null, pic = null, url = null, opener = null, token = 0, hide = new Set();

  const $ = sel => dlg.querySelector(sel);
  const page = () => S.page || {};
  function build() {
    dlg = document.createElement('dialog'); dlg.className = 'spot-save'; dlg.setAttribute('aria-labelledby', 'ssv-title');
    dlg.innerHTML = `<div class="ssv-in">
      <div class="ssv-hd"><h2 id="ssv-title">Save and download</h2><button type="button" class="ssv-x" aria-label="Close">×</button></div>
      <div class="ssv-body">
        <div class="ssv-preview" aria-live="polite"><div class="ssv-frame"><img alt="Preview of the picture"><span class="ssv-busy">Drawing…</span></div><p class="ssv-dims"></p></div>
        <div class="ssv-opts">
          <section class="ssv-sec" aria-labelledby="ssv-pic"><h3 id="ssv-pic">Picture</h3>
            <label class="ssv-field"><span>Title</span><input type="text" name="title" autocomplete="off"></label>
            <label class="ssv-field"><span>Subtitle</span><input type="text" name="subtitle" autocomplete="off" placeholder="Optional"></label>
            <label class="ssv-field"><span>Note</span><textarea name="note" rows="2" placeholder="Optional"></textarea></label>
            <fieldset class="ssv-show"><legend>Show</legend><div class="ssv-checks"></div></fieldset>
            <fieldset class="ssv-sizes"><legend>Size</legend><div class="ssv-list"></div>
              <div class="ssv-custom" hidden><label><span>Width</span><input type="number" name="cw" min="200" max="8192" step="10" inputmode="numeric"></label><span aria-hidden="true">×</span><label><span>Height</span><input type="number" name="ch" min="100" max="8192" step="10" inputmode="numeric" placeholder="Auto"></label><span class="ssv-px">px</span></div>
            </fieldset>
            <fieldset class="ssv-seg ssv-fmt"><legend>Format</legend><div class="ssv-segs"></div></fieldset>
            <fieldset class="ssv-seg ssv-bg"><legend>Background</legend><div class="ssv-segs"></div></fieldset>
            <button type="button" class="ssv-go">Save picture</button>
          </section>
          <section class="ssv-sec ssv-data" aria-labelledby="ssv-data"><h3 id="ssv-data">Data</h3>
            <div class="ssv-files"></div>
            <p class="ssv-extra"></p>
          </section>
        </div>
      </div>
    </div>`;
    document.body.appendChild(dlg);
    $('.ssv-x').addEventListener('click', close);
    dlg.addEventListener('close', () => { if (url) { URL.revokeObjectURL(url); url = null; } opener?.focus({preventScroll: true}); });
    // a click on the backdrop closes it
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
    $('.ssv-list').innerHTML = SIZES.map(z => `<label class="ssv-radio"><input type="radio" name="size" value="${z.id}"><span>${esc(z.label)}</span><small data-dims="${z.id}"></small></label>`).join('');
    $('.ssv-fmt .ssv-segs').innerHTML = FORMATS.map(([id, l]) => `<label><input type="radio" name="fmt" value="${id}"><span>${l}</span></label>`).join('');
    dlg.addEventListener('input', e => {
      const n = e.target.name;
      if (n === 'title' || n === 'subtitle' || n === 'note') { words.set(wordsKey(), {title: $('[name=title]').value, subtitle: $('[name=subtitle]').value, note: $('[name=note]').value}); later(); }
      if (n === 'cw' || n === 'ch') { prefs.cw = +$('[name=cw]').value || ''; prefs.ch = +$('[name=ch]').value || ''; keep(); later(); }
    });
    dlg.addEventListener('change', e => {
      const n = e.target.name;
      if (n === 'size') { prefs.size = e.target.value; keep(); sync(); update(); }
      if (n === 'fmt') { prefs.fmt = e.target.value; keep(); sync(); update(); }
      if (n === 'bg') { prefs.bg = e.target.value; keep(); update(); }
      if (n === 'part') { if (e.target.checked) hide.delete(e.target.value); else hide.add(e.target.value); recapture(); }
    });
    $('.ssv-go').addEventListener('click', savePicture);
    $('.ssv-files').addEventListener('click', async e => {
      const b = e.target.closest('[data-fmt]'); if (!b) return;
      b.disabled = true;
      try { const r = await page().data(k, b.dataset.fmt); if (r) S.download(r[0], r[1]); }
      catch (err) { console.error(err); S.note("Couldn't build that file. Try the other format."); }
      finally { b.disabled = false; }
    });
  }
  const keep = () => store.set('spot-save', prefs);
  let timer = 0;
  const later = () => { clearTimeout(timer); timer = setTimeout(update, 180); };
  const wordsKey = () => k + '|' + (shot?.title || '');

  function backgrounds() { return page().bgs?.(k) || shot?.bgs || LIGHT; }
  function bgNow() {
    const list = backgrounds(), opaque = prefs.fmt === 'jpg' || prefs.fmt === 'pdf';
    let b = list.find(x => x.id === prefs.bg) || list[0];
    if (opaque && b.bg === 'none') b = list[0];
    return b;
  }
  function sizeNow() {
    const z = SIZES.find(x => x.id === prefs.size) || SIZES[0];
    if (z.id === 'custom') { const w = Math.max(200, Math.min(8192, +prefs.cw || 1600)), h = +prefs.ch ? Math.max(100, Math.min(8192, +prefs.ch)) : null; return {id: 'custom', w, h}; }
    return z;
  }
  // The picture as chosen: your words, the chart, at the chosen size.
  function composeNow(o = {}) {
    if (!shot) return null;
    const z = sizeNow(), b = bgNow(), svg = prefs.fmt === 'svg';
    return S.compose(shot.cap, {
      title: $('[name=title]').value.trim(), subtitle: $('[name=subtitle]').value.trim(), note: $('[name=note]').value.trim(), caption: shot.caption,
      bg: b.bg, dark: !!b.dark, size: z.w ? {w: z.w, h: z.h || null} : null, scale: z.w ? 1 : (svg || o.preview ? 1 : 2), text: z.text,
    });
  }
  function sync() {
    $('.ssv-custom').hidden = prefs.size !== 'custom';
    dlg.querySelectorAll('[name=size]').forEach(i => { i.checked = i.value === prefs.size; });
    dlg.querySelectorAll('[name=fmt]').forEach(i => { i.checked = i.value === prefs.fmt; });
    const list = backgrounds(), opaque = prefs.fmt === 'jpg' || prefs.fmt === 'pdf', b = bgNow();
    $('.ssv-bg .ssv-segs').innerHTML = list.map(x => `<label${opaque && x.bg === 'none' ? ' class="is-off" title="JPEG and PDF have no transparency"' : ''}><input type="radio" name="bg" value="${x.id}"${x.id === b.id ? ' checked' : ''}${opaque && x.bg === 'none' ? ' disabled' : ''}><span>${esc(x.label)}</span></label>`).join('');
  }
  function dims() {
    if (!shot) return;
    for (const z of SIZES) {
      const el = dlg.querySelector(`[data-dims="${z.id}"]`); if (!el) continue;
      if (z.id === 'custom') { el.textContent = ''; continue; }
      const p = S.compose(shot.cap, {title: $('[name=title]').value.trim(), subtitle: $('[name=subtitle]').value.trim(), note: $('[name=note]').value.trim(), caption: shot.caption,
        size: z.w ? {w: z.w, h: z.h || null} : null, scale: z.w ? 1 : prefs.fmt === 'svg' ? 1 : 2, text: z.text});
      el.textContent = `${p.w.toLocaleString('en-GB')} × ${p.h.toLocaleString('en-GB')} px`;
    }
  }
  function update() {
    // a map's key is drawn for its background (save.js keyLook), so another look needs the chart drawn again
    if (shot && (bgNow().look || null) !== (shot.look || null)) { recapture(); return; }
    pic = composeNow();
    if (!pic) return;
    const [w, h] = prefs.fmt === 'svg' ? [pic.w, pic.h] : S.fitPixels(pic.w, pic.h), z = sizeNow();
    $('.ssv-dims').textContent = `${w.toLocaleString('en-GB')} × ${h.toLocaleString('en-GB')} px · ${FORMATS.find(f => f[0] === prefs.fmt)[1]}` + (z.dpi ? ` · ${z.dpi} dpi` : '') + (w < pic.w ? ' (as big as browsers draw)' : '');
    const preview = composeNow({preview: true});
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(new Blob([preview.svg], {type: 'image/svg+xml'}));
    const img = $('.ssv-frame img'); img.src = url;
    $('.ssv-frame').classList.toggle('is-clear', bgNow().bg === 'none');
    dims();
  }
  async function recapture() {
    const t = ++token;
    $('.ssv-frame').classList.add('is-busy');
    try {
      const s = await page().shot(k, {hide, look: bgNow().look});
      if (t !== token) return;
      shot = s;
      const w = words.get(wordsKey());
      $('[name=title]').value = w ? w.title : s.title || '';
      $('[name=subtitle]').value = w ? w.subtitle : '';
      $('[name=note]').value = w ? w.note : '';
      sync(); update();
    } catch (err) { console.error(err); $('.ssv-dims').textContent = "Couldn't draw this chart. Try again."; }
    finally { if (t === token) $('.ssv-frame').classList.remove('is-busy'); }
  }
  async function savePicture() {
    const b = $('.ssv-go'); if (!shot) return;
    b.disabled = true;
    try {
      const p = composeNow(), z = sizeNow(), base = (page().base?.(k) || 'spot-chart') + (z.id === 'screen' ? '' : '-' + (z.id === 'custom' ? `${p.w}x${p.h}` : z.id));
      const blob = await S.render(p, prefs.fmt, {dpi: z.dpi, title: $('[name=title]').value.trim() || shot.title, subject: shot.caption});
      S.download(base + '.' + prefs.fmt, blob);
    } catch (err) { console.error(err); S.note("Couldn't build that picture. Try another size or format."); }
    finally { b.disabled = false; }
  }
  function close() { if (dlg?.open) dlg.close(); }
  function open(key, from) {
    if (!S.page?.shot) return;
    if (!dlg) build();
    k = key; opener = from || null; shot = null; hide = new Set(); token++;
    const P = page(), parts = P.parts?.(k) || [], formats = P.dataFormats?.(k) || [];
    $('.ssv-show').hidden = !parts.length;
    $('.ssv-checks').innerHTML = parts.map(p => `<label class="ssv-check"><input type="checkbox" name="part" value="${esc(p.id)}" checked><span>${esc(p.label)}</span></label>`).join('');
    $('.ssv-data').hidden = !formats.length;
    $('.ssv-files').innerHTML = formats.map(f => f === 'xlsx'
      ? '<button type="button" class="ssv-file" data-fmt="xlsx"><b>Excel</b><span>Plain column names</span></button>'
      : '<button type="button" class="ssv-file" data-fmt="csv"><b>CSV</b><span>Column names for code</span></button>').join('');
    const extra = P.extra?.(k) || [];
    $('.ssv-extra').hidden = !extra.length;
    $('.ssv-extra').innerHTML = extra.map(x => `<a href="${esc(x.href)}"${x.download ? ` data-download="${esc(x.download)}"` : ''}>${esc(x.label)}</a>`).join(' · ');
    $('[name=cw]').value = prefs.cw || 1600; $('[name=ch]').value = prefs.ch || '';
    $('.ssv-dims').textContent = ''; $('.ssv-frame img').removeAttribute('src');
    sync();
    dlg.showModal();
    $('[name=title]').focus({preventScroll: true});
    recapture();
  }
  return {open, close, SIZES, get prefs() { return prefs; }};
})();
