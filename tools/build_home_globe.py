"""Turn the homepage globe preview (artifact body) into the SPOT site's trial page.

Writes web/home-globe.html, web/home-globe.css and web/home-globe.js into the repo.
The site's CSP allows only same-origin script files, so the inline script moves to a file,
three.js and the globe core are served from /static, fonts are the site's own Poppins,
and the data comes from the site's API and its world outline (not the preview's copies).
"""
import re
import sys
from pathlib import Path

SRC = Path(sys.argv[1])  # the preview page body: project files homepage-globe/index.html
REPO = Path(sys.argv[2])  # this repository. Usage: python tools/build_home_globe.py PREVIEW .
src = SRC.read_text(encoding='utf-8')


def between(text, a, b):
    i = text.index(a) + len(a)
    return text[i:text.index(b, i)]


def rep(text, a, b, n=1):
    assert text.count(a) == n, (a[:80], text.count(a))
    return text.replace(a, b)


# ---------- CSS ----------
css = between(src, '<style>\n', '</style>')
fonts = ''.join(line + '\n' for line in (REPO / 'web' / 'styles.css').read_text(encoding='utf-8').splitlines() if line.startswith('@font-face{font-family:Poppins'))
css = '/* Homepage trial: globe, fire and litter. Built from the homepage-globe preview (project files). */\n' + fonts + css
css += '''
/* zoom buttons beside Reset turning and Pause */
.hint .zb{min-width:38px;padding:4px 0;font-size:19px;line-height:1}
@media (max-width:760px){.hint{flex-wrap:wrap}.hint>span{flex:1 0 100%}}
/* masthead first, then the trial note with its settings folded under it */
.review{z-index:2}
.opts>summary{display:block}
.opts[open]{width:100%}
.opts[open]>summary{margin-bottom:8px}
/* the site menu's link to this trial page (as .trial-link in styles.css) */
.ident .trial-link{color:#fff;font-weight:600;white-space:nowrap}
.trial-link span{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:999px;background:var(--yellow);color:var(--ink);font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;vertical-align:1px}
'''

# ---------- markup ----------
body = src[src.index('</style>') + len('</style>'):src.index('<script src="https://cdnjs')].strip('\n')
LIVE = 'https://spot-explorer.onrender.com/'
body = rep(body, f'href="{LIVE}" aria-label="SPOT Explorer home"><img src="spot-wordmark.png"', 'href="/" aria-label="SPOT Explorer home"><img src="/static/assets/brand/spot-wordmark.png"')
body = rep(body, f'<a href="{LIVE}#data">Cite</a><a href="{LIVE}">Methods</a>', '<a href="/credits#cite">Cite</a><a href="/">Methods</a>')
body = body.replace(f'href="{LIVE}', 'href="/')
assert 'onrender.com' not in body
body = rep(body, '<p class="what"><b>Homepage preview: globe, fire and litter</b><br>Real 2020 results (V1.4.1-G-0426). Nothing on the live site has changed.</p>',
           '<p class="what"><b>Homepage trial: globe, fire and litter</b><br>Real 2020 results (V1.4.1-G-0426). A trial for feedback: the <a href="/">current homepage</a> is unchanged.</p>')
body = rep(body, 'aria-label="Preview settings"', 'aria-label="Trial settings"')
# the site's Globe page sits straight after Maps in the menu, as in the site masthead (Ed, 6 Dec 2026)
body = rep(body, '<a href="/#maps">Maps</a>\n', '<a href="/#maps">Maps</a>\n    <a href="/#globe">Globe</a>\n')
# the animated Methods figure (How it works, a trial page) ends the menu, 6 Dec 2026
body = rep(body, '<a href="/#data">Data</a>\n  </nav>', '<a href="/#data">Data</a>\n    <a href="/methods">How it works</a>\n  </nav>')
# Relationships is now Compare, and Compare is Charts (Ed, 7 Dec 2026): the menu and the cards, as on the explorer
body = rep(body, '<a href="/#compare">Compare</a>\n    <a href="/#relationships">Relationships</a>', '<a href="/#charts">Charts</a>\n    <a href="/#compare">Compare</a>')
body = rep(body, '<a class="card" style="--c:var(--lblue)" href="/#compare">Compare</a>\n    <a class="card" style="--c:var(--blue)" href="/#relationships">Relationships</a>',
           '<a class="card" style="--c:var(--lblue)" href="/#charts">Charts</a>\n    <a class="card" style="--c:var(--blue)" href="/#compare">Compare</a>')
# the site menu links here (New homepage, trial); show the same link, marked as the current page
body = rep(body, '<div class="ident"><a href="/credits#cite">Cite</a>', '<div class="ident"><a class="trial-link" href="/home-globe" aria-current="page">New homepage <span>trial</span></a><a href="/credits#cite">Cite</a>')
body = rep(body, '<p class="art-credit">Litter illustrations: <a href="https://bearbonesscience.com/">Dr Angeliki Savvantoglou, Bear Bones Science</a></p>',
           '<p class="art-credit" data-art-credit="Litter illustrations"></p>')
# the site masthead comes first, as on every other page; the trial note and the look settings sit under it,
# folded behind "Try other looks" at every size so the globe still fills the first screen
review = body[body.index('<div class="review gut">'):body.index('</div>\n\n<header class="mast gut">') + len('</div>\n')]
mast = body[body.index('<header class="mast gut">'):body.index('</header>') + len('</header>\n')]
body = body.replace(review + '\n' + mast, mast + review, 1)
assert body.index('<header class="mast gut">') < body.index('<div class="review gut">')
body = rep(body, '<details class="opts" id="opts" open>', '<details class="opts" id="opts">')
# zoom buttons, and municipal borders once zoomed in
body = rep(body, '<p class="hint"><span>Drag to turn it any way; with two fingers, twist or pinch. Select a country to hold it.</span><button type="button" class="ghost" id="g-reset" hidden>Reset turning</button>',
           '<p class="hint"><span>Drag to turn it; it stays where you leave it. Pinch, or use &minus; and +, to zoom in for municipal borders. Select a country or municipality for its figures.</span><button type="button" class="ghost zb" id="g-zout" aria-label="Zoom out" title="Zoom out">&minus;</button><button type="button" class="ghost zb" id="g-zin" aria-label="Zoom in" title="Zoom in">+</button><button type="button" class="ghost" id="g-reset" hidden>Reset turning</button>')
# credits for everything the globe can show: municipal borders appear once zoomed in
body = rep(body, '  <span>Boundaries: Natural Earth</span>\n  <span>Lakes and rivers: Natural Earth</span>\n',
           '  <span>Boundaries, lakes and rivers: Natural Earth</span>\n  <span>Municipal borders: GADM</span>\n')
notes = body[body.index('<section class="notes gut"'):body.index('</section>', body.index('<section class="notes gut"')) + len('</section>')]
body = body.replace(notes, '''<section class="notes gut" aria-label="About this trial page">
  <div class="notes-in">
    <div>
      <h2>About this trial page</h2>
      <ul>
        <li><b>Globe.</b> A large globe turns in space. As each country comes round, fires burn where plastic is open burned, and debris turns up as litter all over the country and spills into the sea from its coast. Countries with no coast keep all of it on the land. Lakes and rivers are shown too. Drag to turn it, select a country to hold it.</li>
        <li><b>Municipal borders.</b> Zoom in (pinch, ctrl and scroll, or the + button) and the municipal maps' own borders appear over each country. Tap a municipality for its figures; Keep turning lets go.</li>
        <li><b>Flow with fire.</b> Dots show where emissions come from and where they go: open burned plastic goes into a fire and up as smoke; debris lands on land and water.</li>
        <li><b>Drifting litter.</b> A few pieces float slowly behind the lighter parts of the page.</li>
        <li><b>Settings.</b> Try other looks, under the menu, switches to other fire and smoke looks, more or less fire and litter, and calmer motion.</li>
      </ul>
      <h3>True to the data</h3>
      <p>Fires are scattered over each country's land: one small fire for every 75,000 t open burned (rounded, and at least one for any country burning 40,000 t or more), so India has about 73 and a country near 40,000 t has one. Smoke rises from each fire. Litter shows for countries that emitted at least 30,000 t of debris, appearing faster where more is emitted and drifting further out to sea for the biggest. The two intensity sliders scale every country alike, so they stay in proportion, from about a thirtieth of the normal amount to about 30 times it. In the flow, each dot is 20,000 t and one minute is one year.</p>
    </div>
    <div>
      <h3>iPad and phones</h3>
      <p>Touch screens draw at a lower resolution, and the globe steps down further if frames slow. Everything stops when it is off screen. A swipe on the globe turns it rather than scrolling the page; two fingers move it and pinch to zoom. North stays up, and once you let go the globe stays where you left it; Reset turning brings back its natural spin. With reduced motion turned on, the globe and flow are still pictures.</p>
      <h3>To decide</h3>
      <p>The globe or the current 3D skyline for the homepage; which fire and smoke look to keep; Calm or Lively; and whether litter should drift on other pages too. Tell Ed what you think.</p>
    </div>
  </div>
</section>''')

# ---------- 6 Dec 2026: the site footer, the same on every page ----------
# Ed: one dark footer for every page, like the waste trade site's (foot.css, foot.js, share.js). It ends the page, after
# the trial notes, in place of the page's own line of credits (the map sources are on /credits).
i = body.index('<footer class="foot gut">')
body = body[:i] + body[body.index('</footer>\n', i) + len('</footer>\n'):]
assert 'class="foot' not in body
body = body.rstrip('\n') + '\n<footer class="site-foot"></footer>'
css = rep(css, '.foot{background:#fff;border-top:1px solid var(--line);padding-block:16px;font-size:13px;color:var(--muted);display:flex;flex-wrap:wrap;gap:6px 22px}\n.foot a{color:var(--ink)}\n', '')

html = '''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Homepage trial: globe · SPOT Explorer</title>
<meta name="robots" content="noindex">
<meta name="description" content="A trial SPOT Explorer homepage for feedback: plastic emitted in 2020 shown on a turning globe, with fires where plastic is open burned and litter where debris is emitted.">
<link rel="icon" type="image/png" href="/static/assets/brand/spot-icon.png">
<link rel="stylesheet" href="/static/home-globe.css">
<link rel="stylesheet" href="/static/foot.css">
<script src="/static/vendor/three-0.128.0.min.js" defer></script>
<script src="/static/globe-core.js" defer></script>
<script src="/static/municipal_tiles.js" defer></script>
<script src="/static/globe-municipal.js" defer></script>
<script src="/static/share.js" defer></script>
<script src="/static/foot.js" defer></script>
<script src="/static/globe-aliens.js" defer></script>
<script src="/static/globe-standoff.js" defer></script>
<script src="/static/home-globe.js" defer></script>
</head>
<body>
''' + body + '\n</body>\n</html>\n'

# ---------- script ----------
js = between(src, '<script src="globe-core.js"></script>\n<script>\n', '</script>')
js = rep(js, "const LIVE = 'https://spot-explorer.onrender.com/';\n", '')
js = rep(js, "const profile = r => LIVE + '?entity=' + encodeURIComponent(r.id) + '#country';", "const profile = r => '/?entity=' + encodeURIComponent(r.id) + '#country';")
js = rep(js, "ATLAS.src = 'litter-atlas.png';", "ATLAS.src = '/static/assets/globe/litter-atlas.png';")
js = rep(js, "atlas: 'litter-atlas.png', water: 'water.json',", "atlas: '/static/assets/globe/litter-atlas.png', water: '/static/assets/map_water.json', outline: '/static/assets/globe/outline/',")
old_load = js[js.index("Promise.all([fetch('countries.json')"):js.index('}).catch(err =>')]
js = js.replace(old_load, """// the site's own release values and world outline (the same Natural Earth outline as the 3D skyline)
const api = path => fetch(path, {headers: {Accept: 'application/json'}}).then(r => { if (!r.ok) throw new Error(r.status + ' for ' + path); return r.json(); });
const values = metric => api('/api/values?' + new URLSearchParams({level: 'national', family: 'outputs', metric}));
Promise.all([api('/static/assets/home_world.json'), values('plas_em'), values('plas_burn_em'), values('plas_debris_em')]).then(([geo, em, burned, debris]) => {
  const burnOf = new Map(burned.rows.map(r => [r.id, r.v.mean])), debOf = new Map(debris.rows.map(r => [r.id, r.v.mean])), fin = Number.isFinite;
  const rows = em.rows.filter(r => fin(r.v.mean)).map(r => {
    const at = geo.labels[r.id] || [];
    return {id: r.id, name: r.name, reg: r.region, em: r.v.mean, lo: r.v.p5, hi: r.v.p95, burn: fin(burnOf.get(r.id)) ? burnOf.get(r.id) : 0, deb: fin(debOf.get(r.id)) ? debOf.get(r.id) : 0, lon: fin(at[0]) ? at[0] : null, lat: fin(at[1]) ? at[1] : null};
  });
  const ranks = new Map([...rows].sort((a, b) => b.em - a.em).map((x, k) => [x.id, k + 1]));
  // a few outline shapes (Antarctica, small southern islands, disputed areas) have no country id: give them one so they paint as land
  geo.features.forEach((f, i) => { if (typeof f.properties.id !== 'string') f.properties.id = '_' + i; });
  try { mountGlobe(geo, rows, ranks); } catch (e) { console.error(e); $('globe-msg').textContent = 'The globe could not start (' + e.message + ').'; $('globe-msg').hidden = false; }
""")
# zoom in further, with zoom buttons; municipal borders (the municipal maps' own tiles) from 2x, tap one for its figures
js = rep(js, "    zoom: {min: 0.6, max: 2.2, wheel: 'pinch'},\n", "    zoom: {min: 0.6, max: 10, wheel: 'pinch'}, spriteMax: 2.2,\n")
js = rep(js, "  let api = null;\n  api = G.mount({", """  let api = null, MUNI = null, muniNext = null;
  const rowOf = new Map(rows.map(x => [x.id, x]));
  const kgp = v => v == null ? 'no data' : (v < 10 ? v.toFixed(1) : Math.round(v)) + ' kg';
  function muniReadout(h) {
    const r = rowOf.get(h.country), show = html => { facingEl.innerHTML = '<span class="k">Selected municipality</span>' + html + '<button type="button" id="unpin">Keep turning</button>'; $('unpin').onclick = () => api.select(null); };
    show('Loading its figures…');
    MUNI.row(h).then(s => {
      if (MUNI.current !== h) return;
      if (!s) { show('No figures for this municipality.'); return; }
      const where = [s.area && s.area !== s.name ? s.area : '', r ? nm(r) : ''].filter(Boolean).join(', ');
      show(`<b>${esc(s.name)}</b>${where ? ', ' + esc(where) : ''}: ${esc(mt(s.plas_em || 0))} a year, ${esc(kgp(s.plas_em_per_cap))} per person. ${esc(mt(s.plas_burn_em || 0))} open burned, ${esc(mt(s.plas_debris_em || 0))} released as debris.${r ? `<a href="${esc(profile(r))}">Open ${esc(nm(r))}'s profile</a>` : ''}`);
    }).catch(() => { if (MUNI.current === h) show('Its figures could not be loaded.'); });
  }
  api = G.mount({""")
js = rep(js, "      facing: r => { facingEl.innerHTML", "      facing: r => { if (MUNI && MUNI.current) return; facingEl.innerHTML")
js = rep(js, "      select: r => {\n        if (!r) return;\n", "      select: r => {\n        const m = muniNext; muniNext = null; if (MUNI) MUNI.pick(m);\n        if (m) { muniReadout(m); return; }\n        if (!r) return;\n")
js = rep(js, "      free: b => { resetBtn.hidden = !b; },\n", "      free: b => { resetBtn.hidden = !b; },\n      tile: th => { if (!MUNI) return false; muniNext = th.hit; api.select(api.byId.has(th.hit.country) ? th.hit.country : null); return true; },\n")
js = rep(js, "  resetBtn.onclick = () => api.resetTurning();\n", "  resetBtn.onclick = () => api.resetTurning();\n  $('g-zin').onclick = () => api.zoomBy(1.6); $('g-zout').onclick = () => api.zoomBy(1 / 1.6);\n  if (window.SPOTGlobeMunicipal) MUNI = SPOTGlobeMunicipal.auto(api, {countries: rows, minZoom: 2, mode: 'borders'});\n")
js = "'use strict';\n// Homepage trial: globe, fire and litter. Built from the homepage-globe preview; the globe itself is the shared core (globe-core.js).\n" + js.strip('\n') + '\n'
assert 'onrender.com' not in js and "'countries.json'" not in js and "'national.json'" not in js

(REPO / 'web' / 'home-globe.html').write_text(html, encoding='utf-8')
(REPO / 'web' / 'home-globe.css').write_text(css, encoding='utf-8')
# 5 Dec 2026: the lakes load with the data, so the globe's first picture is painted once with them (globe-core.js, o.water as data)
js = rep(js, "const fontsReady = (document.fonts", "let WATER_DATA = null;\nconst fontsReady = (document.fonts")
js = rep(js, "Promise.all([api('/static/assets/home_world.json'), values('plas_em'), values('plas_burn_em'), values('plas_debris_em')]).then(([geo, em, burned, debris]) => {\n",
         "const WATER = api('/static/assets/map_water.json').catch(() => null);\nPromise.all([api('/static/assets/home_world.json'), values('plas_em'), values('plas_burn_em'), values('plas_debris_em'), WATER]).then(([geo, em, burned, debris, water]) => {\n  WATER_DATA = water;\n")
js = rep(js, "water: '/static/assets/map_water.json', outline:", "water: WATER_DATA || '/static/assets/map_water.json', outline:")
(REPO / 'web' / 'home-globe.js').write_text(js, encoding='utf-8')
print('ok', len(html), len(css), len(js))
