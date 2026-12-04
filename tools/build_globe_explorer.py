"""Turn the globe-with-layers preview (artifact body) into the SPOT site's Globe page.

Usage: python tools/build_globe_explorer.py PREVIEW_INDEX_HTML .

Writes web/globe.html, web/globe.css and web/globe.js. The site's CSP allows only
same-origin script files, so the inline script moves to a file; three.js and the
shared globe core are served from /static; fonts are the site's own Poppins.
Country figures come from the site's /api/values (the release itself), the world
outline is the site's home_world.json, and municipalities load one country at a
time from /api/municipal/globe, placed at the same label points the municipal
maps use. Facility sites stay illustrative samples (web/assets/globe/sample-sites.json).
"""
import sys
from pathlib import Path

SRC = Path(sys.argv[1])
REPO = Path(sys.argv[2])
src = SRC.read_text(encoding='utf-8')
LIVE = 'https://spot-explorer.onrender.com/'
A = '/static/assets/globe/'


def between(text, a, b):
    i = text.index(a) + len(a)
    return text[i:text.index(b, i)]


def rep(text, a, b, n=1):
    assert text.count(a) == n, (a[:90], text.count(a))
    return text.replace(a, b)


def cut(text, a, b):
    """The span from a up to and including b."""
    i = text.index(a)
    return text[i:text.index(b, i) + len(b)]


# ---------- CSS ----------
css = between(src, '<style>\n', '</style>')
fonts = ''.join(line + '\n' for line in (REPO / 'web' / 'styles.css').read_text(encoding='utf-8').splitlines() if line.startswith('@font-face{font-family:Poppins'))
css = '/* Globe explorer. Built from the globe-layers preview (project files) by tools/build_globe_explorer.py. */\n' + fonts + css
css += '.art-credit+.art-credit{margin-top:-4px}\n.foot a{color:inherit}\n'
# no review bar on the site: the controls live in the dark layer panel, and the globe fills the page below the masthead
css = rep(css, cut(css, '/* review bar */\n', '.rng output{'), '/* display controls, in the layer panel */\n.rng output{')
css = rep(css, '.ctl select{border:1px solid #9fadbd;border-radius:6px;background:#fff;padding:5px 8px;font-size:13px;font-weight:500;color:var(--ink);min-height:34px}\n', '')
css = rep(css, 'height:clamp(600px,calc(100svh - 172px),1040px)', 'height:clamp(560px,calc(100svh - 60px),1040px)')
css = rep(css, '.shade .seg{flex-wrap:wrap}\n.shade .seg>span{color:var(--mist);font-size:14px;width:100%;margin:0 0 6px}\n.shade .seg button{', '.panel .seg{flex-wrap:wrap}\n.panel .seg>span{color:var(--mist);font-size:14px;width:100%;margin:0 0 6px}\n.panel .seg button{')
css = rep(css, '.shade .seg button[aria-pressed=true]{', '.panel .seg button[aria-pressed=true]{')
css = rep(css, '  .tabs a:not([aria-current]),.ident a:not(.acct){display:none}\n', '  .ident a:not(.acct){display:none}\n')
css += '''/* the site menu's link to the trial homepage (as .trial-link in styles.css) */
.mast>.trial-link{margin-left:auto;display:flex;align-items:center;align-self:stretch;padding:0 12px;font-size:14px;font-weight:600;color:#fff;text-decoration:none;white-space:nowrap}
.mast>.trial-link:hover{background:#1f3550}
.mast>.trial-link~.ident{margin-left:-14px}
.tabs a{white-space:nowrap;flex:none}
.trial-link span{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:999px;background:var(--yellow);color:var(--ink);font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;vertical-align:1px}
.grp.look{border-top:0;padding-top:0}
.look .seg button{flex:1 1 auto}
.panel .seg.inline>span,.fx .seg>span{width:auto;margin:0 auto 0 0}
.panel .seg.inline{margin-top:2px}
.fx{border:1px solid var(--edge);border-radius:8px;margin-top:6px}
.fx summary{cursor:pointer;padding:8px 10px;font-size:13.5px;font-weight:500;color:#dfe7f0;border-radius:8px}
.fx summary:hover{background:rgba(255,255,255,.06)}
.fx-in{display:flex;flex-direction:column;gap:10px;padding:4px 10px 12px}
.fx label{display:flex;align-items:center;gap:10px;font-size:13.5px;color:var(--mist)}
.fx label>span{flex:1 1 auto}
.fx select{width:150px;flex:none;background:#0e1b2e;color:#fff;border:1px solid #5b6d82;border-radius:6px;padding:5px 8px;font-size:13px;min-height:34px}
.fx .rng input{width:118px;flex:none;margin:0;accent-color:var(--lblue)}
.fx .rng output{min-width:2.8em;text-align:right;color:#fff}
/* narrower screens: the menu's views move to a second row, as on the rest of the site */
@media(max-width:1200px){
  .mast{flex-wrap:wrap;gap:0 18px}
  .brand,.ident,.mast>.trial-link{min-height:52px}
  .tabs{order:3;flex:1 0 100%;margin-inline:-12px;overflow-x:auto;scrollbar-width:none;border-top:1px solid rgba(255,255,255,.12)}
  .tabs a{min-height:42px;padding:0 12px}
}
@media(min-width:900px) and (max-width:1200px){.atlas{height:clamp(560px,calc(100svh - 100px),1040px)}}
@media(max-width:899px){
  .mast>.trial-link{order:4;flex:1 0 100%;justify-content:center;min-height:40px;margin-inline:calc(-1 * max(3vw,16px));border-top:1px solid rgba(255,255,255,.12);background:#1f3550}
  .mast>.trial-link~.ident{margin-left:auto}
}
'''

# ---------- markup ----------
body = src[src.index('</style>') + len('</style>'):src.index('<script src="https://cdnjs')].strip('\n')
body = rep(body, f'href="{LIVE}" aria-label="SPOT Explorer home"><img src="spot-wordmark.png"', 'href="/" aria-label="SPOT Explorer home"><img src="/static/assets/brand/spot-wordmark.png"')
body = rep(body, f'<div class="ident"><a href="{LIVE}#data">Cite</a>', '<div class="ident"><a href="/credits#cite">Cite</a>')
body = rep(body, '<a href="#" aria-current="page">Globe</a>', '<a href="/globe" aria-current="page">Globe</a>')
body = body.replace(f'href="{LIVE}', 'href="/')
assert 'onrender.com' not in body
# the site masthead stays at the top of the page: the preview's review bar goes, and its
# controls move into the layer panel beside what they change
review = cut(body, '<div class="review gut">', '\n</div>\n')
for part in ('id="o-fstyle"', 'id="o-fi"', 'id="o-smoke"', 'id="o-li"', 'data-k="look"', 'data-k="amount"', 'data-k="mstyle"'):
    assert part in review, part
body = body.replace(review + '\n', '')
assert 'class="review' not in body and 'class="ctl"' not in body
# the menu matches the rest of the site, with the trial homepage before Cite
body = rep(body, '  <div class="ident"><a href="/credits#cite">Cite</a>', '  <a class="trial-link" href="/home-globe" title="A trial homepage with a turning globe, for feedback">New homepage <span>trial</span></a>\n  <div class="ident"><a href="/credits#cite">Cite</a>')
body = rep(body, '<aside class="panel" id="panel" aria-label="Layers">', '<aside class="panel" id="panel" aria-label="Layers and display">')
body = rep(body, '<p class="sub">SPOT\'s 2020 fires and litter, with waste facilities you can switch on and off.</p></div>\n',
           '''<p class="sub">SPOT's 2020 fires and litter, with waste facilities you can switch on and off.</p></div>
    <div class="grp look">
      <div class="seg" data-k="look" role="group" aria-label="Globe look"><span>Globe look</span><button type="button" data-v="painted">Painted</button><button type="button" data-v="relief">Relief</button><button type="button" data-v="satellite">Satellite</button><button type="button" data-v="night">Night</button></div>
    </div>
''')
body = rep(body, '<div class="ramp" id="ramp" hidden><div class="bar" id="ramp-bar"></div><div class="ticks" id="ramp-ticks"></div><span id="ramp-unit"></span></div>\n      </div>\n',
           '''<div class="ramp" id="ramp" hidden><div class="bar" id="ramp-bar"></div><div class="ticks" id="ramp-ticks"></div><span id="ramp-unit"></span></div>
      </div>
      <details class="fx">
        <summary>Fire, smoke and litter style</summary>
        <div class="fx-in">
          <label for="o-fstyle"><span>Fire</span><select id="o-fstyle"></select></label>
          <label class="rng" for="o-fi"><span>Fire intensity</span><input type="range" id="o-fi" min="0" max="100" step="1" value="50"><output id="o-fi-v" for="o-fi">&times;1</output></label>
          <label for="o-smoke"><span>Smoke</span><select id="o-smoke"></select></label>
          <label class="rng" for="o-li"><span>Litter intensity</span><input type="range" id="o-li" min="0" max="100" step="1" value="50"><output id="o-li-v" for="o-li">&times;1</output></label>
          <div class="seg" data-k="amount" role="group" aria-label="Amount of motion"><span>Motion</span><button type="button" data-v="calm">Calm</button><button type="button" data-v="lively">Lively</button></div>
        </div>
      </details>
''')
body = rep(body, '<div id="fac"></div>\n',
           '<div id="fac"></div>\n      <div class="seg inline" data-k="mstyle" role="group" aria-label="Show facilities as"><span>Show as</span><button type="button" data-v="draw">Drawings</button><button type="button" data-v="art">Badges</button><button type="button" data-v="pins">Pins</button></div>\n')
# facilities: illustrative samples
body = rep(body, '<h2>Waste facilities <span class="tag">Sample positions</span></h2>', '<h2>Waste facilities <span class="tag">Illustrative samples</span></h2>')
body = rep(body, '<p class="note">Not real sites. Each country gets a rough number by population, income group and SPOT emissions, placed 5 to 40 km from its towns, to show how real data would look.</p>',
           '<p class="note"><b>Illustrative only: these are not real facilities.</b> Each country gets a rough number by population, income group and SPOT emissions, placed 5 to 40 km from its towns, to show how a real facility map would look.</p>')
# municipalities: real figures at the municipal maps' own label points, loaded per country
body = rep(body, '<small id="m-note">Loading 50,576 municipalities…</small>', '<small id="m-note">Appear as you zoom in to a country</small>')
body = rep(body, '<div class="find"><label for="mfind">Find a municipality</label><input id="mfind" type="search" autocomplete="off" placeholder="Type a name, e.g. Lagos" aria-controls="mfind-list">',
           '<div class="find"><label for="mfind">Find a place</label><input id="mfind" type="search" autocomplete="off" placeholder="A country or municipality, e.g. Lagos" aria-controls="mfind-list">')
note = cut(body, '<p class="note">Figures are SPOT\'s 2020 municipal results. Positions are approximate', '</p>')
body = body.replace(note, '<p class="note">SPOT\'s 2020 municipal results (mean of model runs) for about 50,000 municipalities. Areas are the <a href="/#maps">municipal maps\'</a> own boundaries, drawn as map pictures; each dot sits at the middle of its municipality. A country\'s municipalities load when you zoom in to it.</p>')
# municipal areas (the municipal maps' own tiles, coloured in the page) or dots
body = rep(body, '<div class="mramp"><span>Dots show from 2.4x. Colour: kg emitted per person a year. Size: tonnes emitted.</span>',
           '<div class="seg inline" data-k="mshow" role="group" aria-label="Show municipalities as"><span>Show as</span><button type="button" data-v="areas">Areas</button><button type="button" data-v="dots">Dots</button></div>\n      <div class="mramp"><span>Colour: kg emitted per person a year. Areas show from 2.2x with their borders; dots, sized by tonnes emitted, from 2.4x.</span>')
# credit captions beneath her drawings, as elsewhere on the site
body = rep(body, '<p class="art-credit">Litter and facility illustrations: <a href="https://bearbonesscience.com/">Dr Angeliki Savvantoglou, Bear Bones Science</a>. Four facilities from Fig. 1 of Cottom, Cook &amp; Velis (2024), Nature, CC BY 4.0</p>',
           '<p class="art-credit" data-art-credit="Litter and facility illustrations"></p>\n    <p class="art-credit">Four facilities from Fig. 1 of <a href="https://doi.org/10.1038/s41586-024-07758-6">Cottom, Cook &amp; Velis (2024), <i>Nature</i></a>, CC BY 4.0</p>')
notes = cut(body, '<section class="notes gut"', '</section>')
body = body.replace(notes, '''<section class="notes gut" aria-label="About this page">
  <div class="notes-in">
    <div>
      <h2>About the globe</h2>
      <ul>
        <li><b>Turn it and zoom in.</b> Drag or flick the globe to turn it, and zoom with a pinch, the mouse wheel or the + and &minus; buttons, from the whole earth down to a single town. North stays up, and the globe stays where you leave it until you press Reset view. Arrow keys and + and &minus; work too.</li>
        <li><b>SPOT's 2020 results.</b> Fires burn where plastic is open burned: one small fire for every 75,000 t (at least one for any country burning 40,000 t or more). Debris turns up as litter over each country and spills into the sea from its coast. Shade countries by plastic emitted per person or by the share of waste that is not collected.</li>
        <li><b>Municipalities.</b> Zoom in to a country and its municipalities appear with their borders, shaded by kg emitted per person as on the municipal maps, or as dots sized by tonnes emitted. Tap one for its figures, or find it by name.</li>
        <li><b>Globe looks.</b> Relief adds shaded mountains and the sea floor; Satellite is NASA's Blue Marble; Night is NASA's Earth at Night, where city lights show where people, and their waste, are. Painted is the plain globe. The images are of the whole earth, so they soften when you zoom right in.</li>
      </ul>
    </div>
    <div>
      <h3>The waste facilities are illustrative</h3>
      <p>The incinerators, landfills, dumpsites, recycling and composting sites on this globe are <b>samples, not real facilities</b>. They show how a facility layer would look. Each country gets a rough number from its population, income group and SPOT emissions, and each site sits 5 to 40 km from one of its towns. There is no single open map of the world's waste facilities yet; possible sources include Climate TRACE (landfills and dumpsites), OpenStreetMap, national registers such as the US EPA's landfill and composting lists, and the EU's industrial emissions register.</p>
      <h3>Drawings</h3>
      <p>Litter and facilities are drawn by Dr Angeliki Savvantoglou of Bear Bones Science. The incinerator, recycling shed, composting and anaerobic digestion plant and dumpsite come from Fig. 1 of Cottom, Cook &amp; Velis (2024), <i>Nature</i> (CC BY 4.0); the landfill is her "Landfill with water" scene.</p>
    </div>
  </div>
</section>''')
foot = cut(body, '<footer class="foot gut">', '</footer>')
body = body.replace(foot, '''<footer class="foot gut">
  <span>SPOT MFA V1.4.1-G-0426, results for 2020, CC BY 4.0</span>
  <span>Boundaries, lakes and rivers: Natural Earth; municipal areas: GADM</span>
  <span>Relief, sea floor, satellite and night images: NASA (Visible Earth, Blue Marble, Earth at Night)</span>
  <a href="/credits">Credits and sources</a>
</footer>''')

html = '''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Globe · SPOT Explorer</title>
<meta name="robots" content="noindex">
<meta name="description" content="Plastic emitted in 2020 on a globe you can turn and zoom: fires where plastic is open burned, litter where debris is emitted, municipalities, and illustrative waste facility layers.">
<link rel="icon" type="image/png" href="/static/assets/brand/spot-icon.png">
<link rel="stylesheet" href="/static/globe.css">
<script src="/static/vendor/three-0.128.0.min.js" defer></script>
<script src="/static/globe-core.js" defer></script>
<script src="/static/municipal_tiles.js" defer></script>
<script src="/static/globe-municipal.js" defer></script>
<script src="/static/foot.js" defer></script>
<script src="/static/globe-aliens.js" defer></script>
<script src="/static/globe.js" defer></script>
</head>
<body>
''' + body + '\n</body>\n</html>\n'

# ---------- script ----------
js = between(src, '<script src="globe-core.js"></script>\n<script>\n', '</script>')
js = rep(js, "const LIVE = 'https://spot-explorer.onrender.com/';\n", '')
js = rep(js, "const profile = r => LIVE + '?entity=' + encodeURIComponent(r.id) + '#country';", "const profile = r => '/?entity=' + encodeURIComponent(r.id) + '#country';")
js = rep(js, "ART.src = 'facility-drawings.png';", f"ART.src = '{A}facility-drawings.png';")
js = rep(js, "LITTER.src = 'litter-atlas.png';", f"LITTER.src = '{A}litter-atlas.png';")
js = js.replace("loadImg('looks/", f"loadImg('{A}looks/")
assert "'looks/" not in js
js = rep(js, "place, water: 'water.json',", f"place, water: '/static/assets/map_water.json', outline: '/static/assets/globe/outline/', atlas: '{A}litter-atlas.png',")
# country figures from the site's API (the release's own values) and the site's world outline
old_load = cut(js, "Promise.all(['countries.json', 'national.json', 'sample-sites.json']", '.then(([geo, rows, sites]) => {')
js = js.replace(old_load, """// the site's own release values and world outline; facility sites are illustrative samples
const getJSON = path => fetch(path, {headers: {Accept: 'application/json'}}).then(r => { if (!r.ok) throw new Error(r.status + ' for ' + path); return r.json(); });
const values = metric => getJSON('/api/values?' + new URLSearchParams({level: 'national', family: 'outputs', metric}));
// a rough area in square degrees (scaled by latitude), to pick a country's zoom
const ringArea = ring => { let a = 0, la = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { a += (ring[j][0] - ring[i][0]) * (ring[j][1] + ring[i][1]); la += ring[i][1]; } return Math.abs(a / 2) * Math.cos(la / ring.length * Math.PI / 180); };
const featArea = g => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []).reduce((s, p) => s + ringArea(p[0]), 0);
Promise.all([getJSON('/static/assets/home_world.json'), getJSON('""" + A + """sample-sites.json'), ...['plas_em', 'plas_burn_em', 'plas_debris_em', 'plas_em_per_cap', 'uncol_em_pct_gen', 'people_no_col'].map(values)]).then(([geo, sites, em, burned, debris, perCap, uncol, noCol]) => {
  const fin = Number.isFinite, of = d => new Map(d.rows.map(r => [r.id, r.v])), B = of(burned), D = of(debris), P = of(perCap), U = of(uncol), N = of(noCol);
  const mean = (m, id) => { const v = m.get(id); return v && fin(v.mean) ? v.mean : 0; };
  const rows = em.rows.filter(r => fin(r.v.mean)).map(r => {
    const at = geo.labels[r.id] || [];
    return {id: r.id, name: r.name, pop: r.population, inc: r.income, reg: r.subregion, em: r.v.mean, lo: r.v.p5, hi: r.v.p95, burn: mean(B, r.id), deb: mean(D, r.id), pc: mean(P, r.id), unc: mean(U, r.id), nocol: mean(N, r.id), lon: fin(at[0]) ? at[0] : null, lat: fin(at[1]) ? at[1] : null};
  });
  // a few outline shapes (Antarctica, small islands, disputed areas) have no country id: give them one so they paint as land
  geo.features.forEach((f, i) => { if (typeof f.properties.id !== 'string') f.properties.id = '_' + i; f.properties.a = featArea(f.geometry); });
""")
js = rep(js, "  const areas = new Map(geo.features.map(f => [f.properties.id, f.properties.a]));\n",
         "  const areas = new Map(); geo.features.forEach(f => areas.set(f.properties.id, (areas.get(f.properties.id) || 0) + f.properties.a));\n")
js = rep(js, "let FAC = null, ALL = [], curZoom = 1, MUNI = null, MSITES = [];", "let FAC = null, ALL = [], curZoom = 1;\nconst MLAY = new Map(); // country id -> {m: dot layer, sites} once its municipalities have loaded")
js = rep(js, "if (MUNI) MUNI.edge(k === 'night' ? '#f4f1ea' : 'shade');", "MLAY.forEach(L => L.m && L.m.edge(k === 'night' ? '#f4f1ea' : 'shade'));")
js = rep(js, "const isMuni = hit => !!hit && hit.layer === MUNI;", "const isMuni = hit => !!hit && !!hit.layer && String(hit.layer.id).startsWith('muni:');")
js = rep(js, "zoom: z => { $('zoomv').textContent = z.toFixed(1) + 'x'; const was = facGap(curZoom); curZoom = z; if (facGap(z) !== was) facFilter(); },",
         "zoom: z => { $('zoomv').textContent = z.toFixed(1) + 'x'; const was = facGap(curZoom); curZoom = z; if (facGap(z) !== was) facFilter(); muniSoon(); },")
js = rep(js, "  loadMuni();\n", "  muniSoon(); setInterval(muniWatch, 600);\n")
js = rep(js, "look: 'relief', muni: true};", "look: 'relief', muni: true, mshow: 'areas'};")
js = rep(js, "  shade: () => shade()\n};", "  shade: () => shade(),\n  mshow: () => { if (isMuni(selSite)) closeCard(); muniShow(); }\n};")
js = rep(js, "  card.hidden = true; facingEl.hidden = false; selSite = null; selRow = null;\n", "  card.hidden = true; facingEl.hidden = false; selSite = null; selRow = null; areaPick();\n")
js = rep(js, "      marker: hit => { tip.hidden = true; if (!hit) {", "      marker: hit => { tip.hidden = true; areaPick(); if (!hit) {")
js = rep(js, "      hover: (hit, x, y) => showTip(hit, x, y),\n",
         "      hover: (hit, x, y, th) => showTip(hit || areaHit(th), x, y),\n"
         "      tile: th => { const hit = areaHit(th); if (!hit) return false; tip.hidden = true; selSite = hit; api.highlight(null); areaPick(th.hit.country, th.hit.id); api.select(th.hit.country); return true; },\n")
warn = cut(js, "<p class=\"warn\">Figures are SPOT's 2020 results (mean of model runs). The dot's position is approximate", '</p>')
js = js.replace(warn, "<p class=\"real\">SPOT's 2020 results (mean of model runs)${hit.area ? '. Its area is outlined in orange on the globe.' : s.lon == null ? '. Its map point is not available here.' : '. The dot marks the middle of the municipality.'}</p>")
muni = cut(js, "const nrm = t => String(t)", "document.addEventListener('click', e => { if (!e.target.closest('.find')) findList.hidden = true; });")
js = js.replace(muni, r"""// one country's municipalities at a time, from the site's municipal results, placed at the municipal maps' label points
const MNEED = new Set(), MFAIL = new Set();
let mBusy = 0, mTimer = 0;
const MCOLS = ['id', 'name', 'a1', 'pop', 'em', 'burn', 'deb', 'pc', 'cov', 'nocol', 'lon', 'lat'];
function muniNote() {
  const n = [...MLAY.values()].reduce((s, L) => s + L.shown, 0), k = [...MLAY.values()].filter(L => L.shown).length;
  $('m-note').textContent = n ? n.toLocaleString('en-GB') + ' municipalities shown, in ' + k + (k === 1 ? ' country' : ' countries') : 'Appear as you zoom in to a country';
}
function loadCountry(iso) {
  if (MLAY.has(iso)) return MLAY.get(iso).ready;
  const L = {shown: 0, sites: [], m: null};
  // the municipal maps' own areas (map pictures of which unit owns each pixel, coloured here), where the country has them.
  // Their tile set loads alongside the figures; they show once the figures are in
  let area = null;
  if (api && window.SPOTGlobeMunicipal) {
    L.areaPending = true;
    area = SPOTGlobeMunicipal.layer(api, {country: iso, colour: id => { const s = L.byId && L.byId.get(id); return s ? mColour(s) : null; }, minZoom: 2.2, visible: false});
    L.areaReady = area.ready.then(a => { L.area = a; L.areaPending = false; if (a && L.byId) L.shown = Math.max(L.shown, a.tileset.ids.length); muniShow(); muniNote(); return a; });
  }
  L.ready = getJSON('/api/municipal/globe?country=' + encodeURIComponent(iso)).then(d => {
    const sites = d.rows.map(q => { const s = {iso}; MCOLS.forEach((c, i) => { s[c] = q[i]; }); return s; });
    sites.sort((a, b) => (b.em || 0) - (a.em || 0));
    L.sites = sites; L.byId = new Map(sites.map(s => [s.id, s]));
    const placed = sites.filter(s => Number.isFinite(s.lon) && Number.isFinite(s.lat));
    if (placed.length && api) {
      L.m = api.addMarkers({id: 'muni:' + iso, sites: placed, dots: {color: mColour, size: mSize, edge: S.look === 'night' ? '#f4f1ea' : 'shade', alpha: 0.9}, minZoom: 2.4, zoomPow: 0.45, zoomMax: 30, visible: false});
      L.m.pts.renderOrder = 7; L.shown = placed.length;
    }
    if (area) area.recolour();
    if (L.area) L.shown = Math.max(L.shown, L.area.tileset.ids.length);
    muniShow(); muniNote();
    return L;
  }).catch(e => { MLAY.delete(iso); MFAIL.add(iso); if (area) area.remove(); throw e; });
  MLAY.set(iso, L);
  return L.ready;
}
// load the countries in view once zoomed in and settled, nearest the middle first, two at a time
let mLast = '';
function muniWatch() {
  if (!api || !S.muni || curZoom < 2.2 || document.hidden || !rowsById) return;
  const cv = $('globe-cv'), w = cv.clientWidth, h = cv.clientHeight, cx = w / 2, cy = h / 2, want = [];
  rowsById.forEach(r => {
    if (r.lon == null || MLAY.has(r.id) || MFAIL.has(r.id) || r.pop < 1000) return;
    const p = api.project(api.ll(r.lon, r.lat), 1);
    if (!p.front || p.x < -w * 0.35 || p.x > w * 1.35 || p.y < -h * 0.35 || p.y > h * 1.35) return;
    want.push([Math.hypot(p.x - cx, p.y - cy), r.id]);
  });
  // and big countries whose middle is off screen but whose land is in view
  if (api.inView) api.inView(7).forEach(v => { const r = rowsById.get(v.id); if (r && !MLAY.has(r.id) && !MFAIL.has(r.id) && r.pop >= 1000 && !want.some(x => x[1] === r.id)) want.push([v.d, r.id]); });
  want.sort((a, b) => a[0] - b[0]);
  // only once the view has held still for a moment, so flying across the world loads nothing on the way
  const key = want.slice(0, 3).map(x => x[1]).join() + '@' + Math.round(curZoom * 4);
  if (key !== mLast) { mLast = key; return; }
  for (const [, iso] of want) {
    if (mBusy >= 2) break;
    mBusy++; loadCountry(iso).catch(() => {}).finally(() => { mBusy--; });
  }
}
const muniSoon = () => { clearTimeout(mTimer); mTimer = setTimeout(muniWatch, 250); };
// areas where a country has them (dots otherwise), or dots everywhere
function muniShow() {
  MLAY.forEach(L => { const areas = S.mshow === 'areas' && !!(L.area || L.areaPending); if (L.m) L.m.show(S.muni && !areas); if (L.area) L.area.show(S.muni && S.mshow === 'areas' && !!L.byId); });
}
// the chosen area, outlined in orange
let areaSel = null;
function areaPick(iso, id) {
  if (areaSel && (areaSel.iso !== iso || areaSel.id !== id)) { const A = MLAY.get(areaSel.iso); if (A && A.area) A.area.select(null); }
  areaSel = id ? {iso, id} : null;
  if (id) { const A = MLAY.get(iso); if (A && A.area) A.area.select(id); }
}
const areaHit = th => { const h = th && th.hit, L = h && MLAY.get(h.country), s = L && L.byId && L.byId.get(h.id); return s ? {layer: {id: 'muni:' + h.country}, i: -1, site: s, area: true} : null; };
$('o-muni').onchange = e => { S.muni = e.target.checked; muniShow(); if (!S.muni && isMuni(selSite)) closeCard(); if (S.muni) muniSoon(); };
const findIn = $('mfind'), findList = $('mfind-list');
let found = [], findSeq = 0, findTimer = 0;
function goCountry(iso) {
  const r = rowsById.get(iso); if (!r || r.lon == null) return;
  const z = Math.max(1.3, Math.min(5.5, 5.2 - 1.1 * Math.log10((areaOf(iso) || 10) + 1)));
  closeCard(); selSite = null; api.highlight(null); api.flyTo(r.lon, r.lat, z); api.select(r.id); $('g-reset').hidden = false;
  if ([...$('goto').options].some(o => o.value === iso)) $('goto').value = iso;
}
function goMuni(res) {
  findList.hidden = true; findIn.value = res.name;
  if (!S.muni) { S.muni = true; $('o-muni').checked = true; muniShow(); }
  loadCountry(res.country).then(L => (L.areaReady || Promise.resolve()).then(() => L)).then(L => {
    const s = L.sites.find(x => x.id === res.id);
    if (!s) { goCountry(res.country); return; }
    const i = L.m ? L.m.sites.indexOf(s) : -1, hit = {layer: L.m, i, site: s};
    if (S.mshow === 'areas' && L.area && L.area.has(s.id)) {
      const ah = {layer: {id: 'muni:' + res.country}, i: -1, site: s, area: true}, r = rowsById.get(res.country);
      selSite = ah; api.highlight(null); areaPick(res.country, s.id);
      if (s.lon != null) api.flyTo(s.lon, s.lat, 9); else if (r && r.lon != null) api.flyTo(r.lon, r.lat, 4);
      api.select(res.country); muniCard(ah); $('g-reset').hidden = false;
      $('goto').value = [...$('goto').options].some(o => o.value === res.country) ? res.country : '';
      return;
    }
    if (i >= 0) { selSite = hit; api.highlight(hit); api.flyTo(s.lon, s.lat, 14); }
    else { selSite = null; api.highlight(null); const r = rowsById.get(res.country); if (r && r.lon != null) api.flyTo(r.lon, r.lat, 4); }
    api.select(res.country); muniCard(hit); $('g-reset').hidden = false;
    $('goto').value = [...$('goto').options].some(o => o.value === res.country) ? res.country : '';
  }).catch(() => goCountry(res.country));
}
findIn.oninput = () => {
  clearTimeout(findTimer);
  const q = findIn.value.trim();
  if (q.length < 2) { findList.hidden = true; return; }
  findTimer = setTimeout(() => {
    const n = ++findSeq;
    getJSON('/api/search?' + new URLSearchParams({q})).then(d => {
      if (n !== findSeq) return;
      found = d.results.filter(x => (x.kind === 'country' && rowsById.has(x.id)) || x.kind === 'municipality').slice(0, 10);
      findList.innerHTML = found.length ? found.map((x, i) => x.kind === 'country'
        ? `<li><button type="button" data-i="${i}">${esc(x.name)}<small>Country or territory</small></button></li>`
        : `<li><button type="button" data-i="${i}">${esc(x.name)}<small>${esc(x.area ? x.area + ', ' : '')}${esc(x.country_name)}</small></button></li>`).join('')
        : '<li><small style="padding:7px 8px;display:block">No place by that name</small></li>';
      findList.hidden = false;
    }).catch(() => { findList.innerHTML = '<li><small style="padding:7px 8px;display:block">Search is not available just now</small></li>'; findList.hidden = false; });
  }, 220);
};
findList.onclick = e => { const b = e.target.closest('button[data-i]'); if (!b) return; const x = found[+b.dataset.i]; if (!x) return; if (x.kind === 'country') { findList.hidden = true; findIn.value = x.name; goCountry(x.id); } else goMuni(x); };
findIn.onkeydown = e => { if (e.key === 'Enter') { const b = findList.querySelector('button[data-i]'); if (b) { e.preventDefault(); b.click(); } } if (e.key === 'Escape') findList.hidden = true; };
document.addEventListener('click', e => { if (!e.target.closest('.find')) findList.hidden = true; });""")
# Go to a country uses the summed outline areas
js = rep(js, "  const areas = new Map(); geo.features.forEach(", "  const areas = AREAS; geo.features.forEach(")
js = rep(js, "let FAC = null, ALL = [], curZoom = 1;\n", "let FAC = null, ALL = [], curZoom = 1;\nconst AREAS = new Map(), areaOf = id => AREAS.get(id);\n")
js = "'use strict';\n// Globe explorer. Built from the globe-layers preview by tools/build_globe_explorer.py; the globe itself is the shared core (globe-core.js).\n" + js.strip('\n') + '\n'
for gone in ('onrender.com', "'countries.json'", "'national.json'", "'municipal.json'", 'MUNI.', 'MSITES'):
    assert gone not in js, gone

(REPO / 'web' / 'globe.html').write_text(html, encoding='utf-8')
(REPO / 'web' / 'globe.css').write_text(css, encoding='utf-8')
(REPO / 'web' / 'globe.js').write_text(js, encoding='utf-8')
print('ok', len(html), len(css), len(js))
