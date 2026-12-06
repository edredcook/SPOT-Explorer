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
//   clip(k) -> {moves: [{id, label}], dither, film(id, o)} or null: what can be saved as an MP4 or GIF (Ed, 6 Dec 2026: clips of
//   15 seconds that loop, for slides). The chart is drawn once with its moving parts left as holes (shot(k, {clip: true})), and
//   clip.js (loaded when first wanted) plays it in the preview and makes the file, with a progress bar and Cancel.
window.SPOTSave = (function () {
  const S = window.SPOTShare; if (!S) return null;
  const esc = S.esc;
  const SIZES = [
    {id: 'screen', label: 'As on screen'},
    {id: 'slide', label: 'Slide, 16:9', w: 1920, h: 1080},
    {id: 'slide720', label: 'Slide, smaller file', w: 1280, h: 720, gif: 2 / 3, clipOnly: true},
    {id: 'print', label: 'Print, 18 cm wide at 300 dpi', w: 2126, dpi: 300, text: 1.3},
    {id: 'square', label: 'Square, for social posts', w: 1080, h: 1080},
    {id: 'card', label: 'Link preview', w: 1200, h: 630},
    {id: 'custom', label: 'Your own size'},
  ];
  const FORMATS = [['png', 'PNG'], ['jpg', 'JPEG'], ['svg', 'SVG'], ['pdf', 'PDF'], ['mp4', 'MP4', 'clip'], ['gif', 'GIF', 'clip']];
  // a clip's sizes: no print or link-preview sizes; a GIF is kept to about 960 x 540 (a GIF of a turning globe at slide size is
  // over 30 MB for 15 seconds, too big for most email), and the smaller slide is smaller again
  const NOT_CLIP = new Set(['print', 'card']), LENGTHS = [5, 10, 15];
  const even = v => Math.max(2, Math.floor(v / 2) * 2);
  const LIGHT = [{id: 'white', label: 'White', bg: '#ffffff', look: 'light'}, {id: 'none', label: 'Transparent', bg: 'none', look: 'clear'}];
  const store = {get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }};
  const prefs = Object.assign({size: 'screen', fmt: 'png', bg: null, cw: 1600, ch: '', len: 15, loop: true, moves: {}}, store.get('spot-save') || {});
  // your own words, kept for each chart title while the page is open
  const words = new Map();
  let dlg = null, k = null, shot = null, pic = null, url = null, opener = null, token = 0, hide = new Set();
  // clips: the preview playing (its stop), its turn, the clip being made (an AbortController), whether this browser makes MP4
  let stopPlay = null, playToken = 0, making = null, mp4 = null;

  const $ = sel => dlg.querySelector(sel);
  const page = () => S.page || {};
  function build() {
    dlg = document.createElement('dialog'); dlg.className = 'spot-save'; dlg.setAttribute('aria-labelledby', 'ssv-title');
    dlg.innerHTML = `<div class="ssv-in">
      <div class="ssv-hd"><h2 id="ssv-title">Save and download</h2><button type="button" class="ssv-x" aria-label="Close">×</button></div>
      <div class="ssv-body">
        <div class="ssv-preview" aria-live="polite"><div class="ssv-frame"><img alt="Preview of the picture"><canvas class="ssv-play" hidden aria-label="Preview of the clip, playing"></canvas><span class="ssv-busy">Drawing…</span></div><p class="ssv-dims"></p></div>
        <div class="ssv-opts">
          <section class="ssv-sec" aria-labelledby="ssv-pic"><h3 id="ssv-pic">Picture</h3>
            <label class="ssv-field"><span>Title</span><input type="text" name="title" autocomplete="off"></label>
            <label class="ssv-field"><span>Subtitle</span><input type="text" name="subtitle" autocomplete="off" placeholder="Optional"></label>
            <label class="ssv-field"><span>Note</span><textarea name="note" rows="2" placeholder="Optional"></textarea></label>
            <fieldset class="ssv-show"><legend>Show</legend><div class="ssv-checks"></div></fieldset>
            <fieldset class="ssv-sizes"><legend>Size</legend><div class="ssv-list"></div>
              <div class="ssv-custom" hidden><label><span>Width</span><input type="number" name="cw" min="200" max="8192" step="10" inputmode="numeric"></label><span aria-hidden="true">×</span><label><span>Height</span><input type="number" name="ch" min="100" max="8192" step="10" inputmode="numeric" placeholder="Auto"></label><span class="ssv-px">px</span></div>
            </fieldset>
            <fieldset class="ssv-seg ssv-fmt"><legend>Format</legend><div class="ssv-segs"></div><p class="ssv-hint" hidden></p></fieldset>
            <fieldset class="ssv-anim" hidden><legend>Animation</legend>
              <div class="ssv-seg ssv-moves"><div class="ssv-segs"></div></div>
              <div class="ssv-seg ssv-len"><span class="ssv-sub">Length</span><div class="ssv-segs">${LENGTHS.map(n => `<label><input type="radio" name="len" value="${n}"><span>${n} s</span></label>`).join('')}</div></div>
              <label class="ssv-check"><input type="checkbox" name="loop"><span>Loop, ending where it starts</span></label>
            </fieldset>
            <fieldset class="ssv-seg ssv-bg"><legend>Background</legend><div class="ssv-segs"></div></fieldset>
            <button type="button" class="ssv-go">Save picture</button>
            <div class="ssv-prog" hidden role="status"><div class="ssv-meter"><i></i></div><span class="ssv-ptext"></span><button type="button" class="ssv-stop">Cancel</button></div>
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
    dlg.addEventListener('close', () => { making?.abort(); halt(); if (url) { URL.revokeObjectURL(url); url = null; } opener?.focus({preventScroll: true}); });
    // a click on the backdrop closes it
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
    $('.ssv-list').innerHTML = SIZES.map(z => `<label class="ssv-radio" data-size="${z.id}"><input type="radio" name="size" value="${z.id}"><span>${esc(z.label)}</span><small data-dims="${z.id}"></small></label>`).join('');
    $('.ssv-fmt .ssv-segs').innerHTML = FORMATS.map(([id, l, kind]) => `<label data-fmt="${id}"${kind ? ' data-clip' : ''}><input type="radio" name="fmt" value="${id}"><span>${l}</span></label>`).join('');
    dlg.addEventListener('input', e => {
      const n = e.target.name;
      if (n === 'title' || n === 'subtitle' || n === 'note') { words.set(wordsKey(), {title: $('[name=title]').value, subtitle: $('[name=subtitle]').value, note: $('[name=note]').value}); later(); }
      if (n === 'cw' || n === 'ch') { prefs.cw = +$('[name=cw]').value || ''; prefs.ch = +$('[name=ch]').value || ''; keep(); later(); }
    });
    dlg.addEventListener('change', e => {
      const n = e.target.name;
      if (n === 'size') { prefs.size = e.target.value; keep(); sync(); update(); }
      if (n === 'fmt') { const was = isClip(); prefs.fmt = e.target.value; keep(); sync(); if (was !== isClip()) recapture(); else update(); }
      if (n === 'bg') { prefs.bg = e.target.value; keep(); update(); }
      if (n === 'len') { prefs.len = +e.target.value; keep(); update(); }
      if (n === 'loop') { prefs.loop = e.target.checked; keep(); update(); }
      if (n === 'move') { prefs.moves[k] = e.target.value; keep(); update(); }
      if (n === 'part') { if (e.target.checked) hide.delete(e.target.value); else hide.add(e.target.value); recapture(); }
    });
    $('.ssv-go').addEventListener('click', () => isClip() ? saveClip() : savePicture());
    $('.ssv-stop').addEventListener('click', () => making?.abort());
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
  const words2 = () => ({title: $('[name=title]').value.trim(), subtitle: $('[name=subtitle]').value.trim(), note: $('[name=note]').value.trim(), caption: shot.caption});

  // ---------- clips ----------
  const clipInfo = () => page().clip?.(k) || null;
  const isClip = () => !!clipInfo() && (prefs.fmt === 'mp4' || prefs.fmt === 'gif');
  const move = () => { const c = clipInfo(), id = prefs.moves[k]; return c?.moves.find(m => m.id === id) || c?.moves[0] || null; };
  let lib = null;
  // clip.js, loaded the first time a chart that can move is saved
  function clipLib() {
    if (window.SPOTClip) return Promise.resolve(window.SPOTClip);
    return lib || (lib = new Promise((res, rej) => {
      const el = document.createElement('script'); el.src = '/static/clip.js'; el.async = true;
      el.onload = () => window.SPOTClip ? res(window.SPOTClip) : rej(Error('clip'));
      el.onerror = () => { lib = null; rej(Error('clip')); };
      document.head.appendChild(el);
    }));
  }

  function backgrounds() { return page().bgs?.(k) || shot?.bgs || LIGHT; }
  // JPEG, PDF, MP4 and GIF have no see-through background
  const opaque = () => prefs.fmt === 'jpg' || prefs.fmt === 'pdf' || isClip();
  function bgNow() {
    const list = backgrounds();
    let b = list.find(x => x.id === prefs.bg) || list[0];
    if (opaque() && b.bg === 'none') b = list[0];
    return b;
  }
  function sizeNow() {
    let z = SIZES.find(x => x.id === prefs.size) || SIZES[0];
    if (isClip() ? NOT_CLIP.has(z.id) : z.clipOnly) z = SIZES.find(x => x.id === 'slide');
    if (z.id === 'custom') { const w = Math.max(200, Math.min(8192, +prefs.cw || 1600)), h = +prefs.ch ? Math.max(100, Math.min(8192, +prefs.ch)) : null; return {id: 'custom', w, h}; }
    return z;
  }
  // A clip's frame in pixels: even sides (as H.264 needs); MP4 up to 3840 x 2160, GIF up to about 960 x 540
  function clipSize(z = sizeNow()) {
    let w = z.w, h = z.h;
    if (!w || !h) { const p = S.compose(shot.cap, {...words2(), size: w ? {w, h: null} : null, scale: 1, text: z.text}); w = p.w; h = p.h; }
    const gif = prefs.fmt === 'gif', f = gif && z.gif ? Math.min(1, Math.sqrt(960 * 540 / (w * h))) * z.gif
      : Math.min(1, Math.sqrt((gif ? 960 * 540 : 3840 * 2160) / (w * h)), (gif ? 1280 : 3840) / Math.max(w, h));
    return {w: even(w * f), h: even(h * f), cut: f < 1};
  }
  // The picture as chosen: your words, the chart, at the chosen size.
  function composeNow(o = {}) {
    if (!shot) return null;
    const z = sizeNow(), b = bgNow(), svg = prefs.fmt === 'svg';
    if (isClip()) { const c = clipSize(z); return S.compose(shot.cap, {...words2(), bg: b.bg, dark: !!b.dark, size: {w: c.w, h: c.h}, text: z.text}); }
    return S.compose(shot.cap, {
      ...words2(), bg: b.bg, dark: !!b.dark, size: z.w ? {w: z.w, h: z.h || null} : null, scale: z.w ? 1 : (svg || o.preview ? 1 : 2), text: z.text,
    });
  }
  function sync() {
    const clip = isClip(), info = clipInfo();
    $('.ssv-custom').hidden = sizeNow().id !== 'custom';
    dlg.querySelectorAll('.ssv-list [data-size]').forEach(l => { const z = SIZES.find(x => x.id === l.dataset.size); l.hidden = clip ? NOT_CLIP.has(z.id) : !!z.clipOnly; });
    dlg.querySelectorAll('[name=size]').forEach(i => { i.checked = i.value === sizeNow().id; });
    dlg.querySelectorAll('.ssv-fmt [data-clip]').forEach(l => { l.hidden = !info; });
    const noMP4 = mp4 === false, mp4Label = dlg.querySelector('.ssv-fmt [data-fmt=mp4]');
    if (mp4Label) { mp4Label.classList.toggle('is-off', noMP4); mp4Label.querySelector('input').disabled = noMP4; mp4Label.title = noMP4 ? 'This browser cannot make videos. GIF works everywhere.' : ''; }
    dlg.querySelectorAll('[name=fmt]').forEach(i => { i.checked = i.value === prefs.fmt; });
    $('.ssv-hint').hidden = !(clip && prefs.fmt === 'mp4' && prefs.loop);
    $('.ssv-hint').textContent = 'To loop it in PowerPoint, tick Loop until Stopped on the Playback tab.';
    $('.ssv-anim').hidden = !clip;
    if (clip) {
      const m = move();
      $('.ssv-moves .ssv-segs').innerHTML = info.moves.map(x => `<label><input type="radio" name="move" value="${esc(x.id)}"${x === m ? ' checked' : ''}><span>${esc(x.label)}</span></label>`).join('');
      dlg.querySelectorAll('[name=len]').forEach(i => { i.checked = +i.value === +prefs.len; });
      $('[name=loop]').checked = prefs.loop !== false;
    }
    const list = backgrounds(), op = opaque(), b = bgNow();
    $('.ssv-bg .ssv-segs').innerHTML = list.map(x => `<label${op && x.bg === 'none' ? ` class="is-off" title="${clip ? 'Videos and GIFs' : 'JPEG and PDF'} have no transparency"` : ''}><input type="radio" name="bg" value="${x.id}"${x.id === b.id ? ' checked' : ''}${op && x.bg === 'none' ? ' disabled' : ''}><span>${esc(x.label)}</span></label>`).join('');
    $('.ssv-go').textContent = !clip ? 'Save picture' : prefs.fmt === 'gif' ? 'Save GIF' : 'Save video';
  }
  function dims() {
    if (!shot) return;
    for (const z of SIZES) {
      const el = dlg.querySelector(`[data-dims="${z.id}"]`); if (!el) continue;
      if (z.id === 'custom') { el.textContent = ''; continue; }
      let w, h;
      if (isClip()) ({w, h} = clipSize(z));
      else ({w, h} = S.compose(shot.cap, {...words2(), size: z.w ? {w: z.w, h: z.h || null} : null, scale: z.w ? 1 : prefs.fmt === 'svg' ? 1 : 2, text: z.text}));
      el.textContent = `${w.toLocaleString('en-GB')} × ${h.toLocaleString('en-GB')} px`;
    }
  }
  const nums = (w, h) => `${w.toLocaleString('en-GB')} × ${h.toLocaleString('en-GB')} px`;
  function update() {
    // a map's key is drawn for its background (save.js keyLook), so another look needs the chart drawn again
    if (shot && (bgNow().look || null) !== (shot.look || null)) { recapture(); return; }
    pic = composeNow();
    if (!pic) return;
    const z = sizeNow();
    if (isClip()) {
      const c = clipSize(z);
      $('.ssv-dims').textContent = `${nums(c.w, c.h)} · ${prefs.fmt.toUpperCase()} · ${prefs.len} s` + (prefs.loop ? ', looping' : '') + (c.cut ? ' (GIFs are kept smaller)' : '');
      dims(); play(); return;
    }
    halt();
    const [w, h] = prefs.fmt === 'svg' ? [pic.w, pic.h] : S.fitPixels(pic.w, pic.h);
    $('.ssv-dims').textContent = `${nums(w, h)} · ${FORMATS.find(f => f[0] === prefs.fmt)[1]}` + (z.dpi ? ` · ${z.dpi} dpi` : '') + (w < pic.w ? ' (as big as browsers draw)' : '');
    const preview = composeNow({preview: true});
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(new Blob([preview.svg], {type: 'image/svg+xml'}));
    const img = $('.ssv-frame img'); img.src = url; img.hidden = false;
    $('.ssv-frame').classList.toggle('is-clear', bgNow().bg === 'none');
    dims();
  }
  async function recapture() {
    const t = ++token;
    halt();
    $('.ssv-frame').classList.add('is-busy');
    try {
      const s = await page().shot(k, {hide, look: bgNow().look, clip: isClip()});
      if (t !== token) return;
      shot = s;
      const w = words.get(wordsKey());
      $('[name=title]').value = w ? w.title : s.title || '';
      $('[name=subtitle]').value = w ? w.subtitle : '';
      $('[name=note]').value = w ? w.note : '';
      sync(); update();
    } catch (err) { console.error(err); $('.ssv-dims').textContent = "Couldn't draw this chart. Try again."; }
    finally { if (t === token && !isClip()) $('.ssv-frame').classList.remove('is-busy'); }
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

  // The clip as chosen, ready for clip.js: the still layers drawn, and the chart's film. preview: for the panel (no sharper globe).
  async function clipJob(preview) {
    const info = clipInfo(), m = move(), p = composeNow();
    if (!info || !m || !p?.layers) return null;
    const parts = await Promise.all(p.layers.parts.map(x => x ? S.svgCanvas(x) : null));
    // GIF at 12.5 frames a second (8 hundredths of a second each, which GIF can hold exactly), MP4 at 30
    const fps = prefs.fmt === 'gif' ? 12.5 : 30, seconds = +prefs.len || 15, loop = prefs.loop !== false;
    const film = info.film(m.id, {seconds, loop, fps, dpr: preview ? null : p.layers.kx});
    if (!film) return null;
    return {fmt: prefs.fmt, w: p.w, h: p.h, fps, seconds, loop, parts, layers: p.layers, holes: shot.cap.holes, film, dither: info.dither || 0, base: m.id};
  }
  // the preview: the clip playing in the panel, as it will be saved
  function halt() { playToken++; if (stopPlay) { stopPlay(); stopPlay = null; } const c = dlg?.querySelector('.ssv-play'); if (c) c.hidden = true; dlg?.querySelector('.ssv-frame')?.classList.remove('is-playing'); }
  let playTimer = 0;
  function play() { clearTimeout(playTimer); halt(); const t = playToken; playTimer = setTimeout(() => start(t), 120); }
  async function start(t) {
    if (t !== playToken || making || !dlg.open) return;
    const frame = $('.ssv-frame'); frame.classList.add('is-busy');
    try {
      const C = await clipLib(); if (t !== playToken) return;
      const job = await clipJob(true); if (t !== playToken || !job) return;
      const cv = $('.ssv-play'), room = Math.min(job.w, Math.round((frame.parentElement.clientWidth || 640) * Math.min(2, devicePixelRatio || 1)));
      cv.width = room; cv.height = Math.round(room * job.h / job.w); cv.style.aspectRatio = `${job.w} / ${job.h}`;
      $('.ssv-frame img').hidden = true; cv.hidden = false; frame.classList.add('is-playing');
      stopPlay = C.play({...job, canvas: cv});
    } catch (err) { console.error(err); $('.ssv-dims').textContent = "Couldn't play this clip here. Saving may still work."; }
    finally { if (t === playToken) frame.classList.remove('is-busy'); }
  }
  async function saveClip() {
    if (!shot || making) return;
    const go = $('.ssv-go'), bar = $('.ssv-prog'), meter = bar.querySelector('i'), text = bar.querySelector('.ssv-ptext');
    halt();
    making = new AbortController();
    const what = prefs.fmt === 'gif' ? 'GIF' : 'video';
    go.hidden = true; bar.hidden = false; meter.style.width = '0%'; text.textContent = `Making the ${what}…`;
    try {
      const C = await clipLib();
      if (prefs.fmt === 'mp4' && !(await C.canMP4())) { S.note("This browser can't make videos. Choose GIF."); return; }
      const job = await clipJob(false); if (!job) throw Error('clip');
      const z = sizeNow(), name = (page().base?.(k) || 'spot-chart') + '-' + job.base + '-' + (z.id === 'screen' || z.id === 'custom' ? `${job.w}x${job.h}` : z.id) + '.' + prefs.fmt;
      const blob = await C.make({...job, signal: making.signal, onProgress(i, n) { const v = Math.round(i / n * 100); meter.style.width = v + '%'; text.textContent = `Making the ${what}… ${v}%`; }});
      S.download(name, blob);
    } catch (err) {
      if (err?.name !== 'AbortError') { console.error(err); S.note(`Couldn't make that ${what}. Try a smaller size${prefs.fmt === 'mp4' ? ' or GIF' : ''}.`); }
    } finally {
      making = null; go.hidden = false; bar.hidden = true;
      if (dlg.open && isClip()) play();
    }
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
    // a chart that moves: a clip format chosen on another chart comes back as PNG here if this one cannot move
    if (!clipInfo() && (prefs.fmt === 'mp4' || prefs.fmt === 'gif')) prefs.fmt = 'png';
    if (clipInfo() && mp4 == null) clipLib().then(C => C.canMP4()).then(ok => { mp4 = ok; if (!ok && prefs.fmt === 'mp4') { prefs.fmt = 'gif'; recapture(); } if (dlg.open) sync(); }).catch(() => { mp4 = false; });
    sync();
    dlg.showModal();
    $('[name=title]').focus({preventScroll: true});
    recapture();
  }
  return {open, close, SIZES, get prefs() { return prefs; }};
})();
