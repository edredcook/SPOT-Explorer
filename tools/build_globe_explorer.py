"""Turn the globe-with-layers preview (artifact body) into the SPOT site's Globe page.

Usage: python tools/build_globe_explorer.py PREVIEW_INDEX_HTML .

Writes web/globe.html, web/globe.css and web/globe.js. globe.js also runs inside the Map + globe
trial page (web/map-globe.html, tools/build_map_globe_page.py), where web/mapglobe.js loads it the
first time the globe is wanted (16 Dec 2026). The site's CSP allows only
same-origin script files, so the inline script moves to a file; three.js and the
shared globe core are served from /static; fonts are the site's own Poppins.
Country figures come from the site's /api/values (the release itself), the world
outline is the site's home_world.json, and municipalities load one country at a
time from /api/municipal/globe, placed at the same label points the municipal
maps use. Facility symbols come from SPOT's results (web/globe-facilities.js): each stands for
the waste a place sends to one kind of facility, by country, first-level area or municipality as
you zoom in. They are symbols, not real facility sites.
"""
import sys
from pathlib import Path

SRC = Path(sys.argv[1])
REPO = Path(sys.argv[2])
src = SRC.read_text(encoding='utf-8')
LIVE = 'https://spot-explorer.onrender.com/'
A = '/static/assets/globe/'
# Facility symbols (drawings, badges, pins) are shelved (Ed, 5 Dec 2026): the page leaves out their panel, script and drawings.
# The code stays (web/globe-facilities.js and below): set True to bring them back.
FACILITIES = False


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
# facilities: symbols from SPOT's results, not real sites
body = rep(body, 'and drawings mark sample waste facilities.', 'and drawings show where each place\'s waste goes.')
body = rep(body, '<h2>Waste facilities <span class="tag">Sample positions</span></h2>', '<h2>Waste facilities <span class="tag">Symbols, not real sites</span></h2>')
body = rep(body, '<p class="note">Not real sites. Each country gets a rough number by population, income group and SPOT emissions, placed 5 to 40 km from its towns, to show how real data would look.</p>',
           '<p class="note">Each drawing stands for the waste a place sends to that kind of facility in SPOT\'s 2020 results, sized by tonnes a year. Zoomed out they add up by country; zoom in and nearby municipalities add up into groups, which split until each municipality stands alone. <b>They stand at the middle of each place: where the real facilities are is not shown.</b> Incineration appears only in China, the one country where SPOT\'s results give it separately.</p>')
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
        <li><b>Where waste goes.</b> Facility drawings show the waste each country, group of nearby municipalities or single municipality sends to disposal, incineration, composting or AD, and recycling. Tap one for the figures.</li>
        <li><b>Municipalities.</b> Zoom in to a country and its municipalities appear with their borders, shaded by kg emitted per person as on the municipal maps, or as dots sized by tonnes emitted. Tap one for its figures, or find it by name.</li>
        <li><b>Globe looks.</b> Relief adds shaded mountains and the sea floor; Satellite is NASA's Blue Marble; Night is NASA's Earth at Night, where city lights show where people, and their waste, are. Painted is the plain globe. The images are of the whole earth, so they soften when you zoom right in.</li>
      </ul>
    </div>
    <div>
      <h3>Where waste goes: symbols, not real facilities</h3>
      <p>The facility drawings show where SPOT's 2020 results send each place's waste: controlled disposal, uncontrolled disposal (dumpsites), incineration, composting or anaerobic digestion (AD), and collection for recycling. Each drawing is sized by the tonnes a year it stands for. Zoomed out, a country's drawings stand together below its name with national totals. Zoom in to a country and its municipalities take over, where its municipal results allow: nearby municipalities add up into one group, named after the biggest, a few drawings apart on screen, so every tonne is still shown, and the groups split as you zoom in until each municipality stands alone. Where drawings would still pile up, the bigger places show first and the rest appear as you zoom in.</p>
      <p><b>They are not real facilities.</b> SPOT models how much waste goes where, not where facilities are, so each drawing stands at the middle of its place. Municipal tonnes are waste generated times the share sent there, so they are approximate. SPOT's 2020 results give incineration separately only for China; for other countries it is not split out from controlled disposal. A map of real sites would need facility data, such as Climate TRACE (landfills and dumpsites), OpenStreetMap, national registers such as the US EPA's landfill and composting lists, and the EU's industrial emissions register.</p>
      <h3>Drawings</h3>
      <p>Litter and facilities are drawn by Dr Angeliki Savvantoglou of Bear Bones Science. The incinerator, recycling shed, composting and anaerobic digestion plant and dumpsite come from Fig. 1 of Cottom, Cook &amp; Velis (2024), <i>Nature</i> (CC BY 4.0); the landfill is her "Landfill with water" scene.</p>
    </div>
  </div>
</section>''')
foot = cut(body, '<footer class="foot gut">', '</footer>')
# The map's sources are on the credits page (only Esri's street map is credited under the key while
# it shows, globe-explore.js attribution()), so the footer only gives the release and the way to the full list.
body = body.replace(foot, '''<footer class="foot gut">
  <span>SPOT MFA V1.4.1-G-0426, results for 2020, CC BY 4.0</span>
  <a href="/credits">Credits and sources</a>
</footer>''')

html = '''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Globe · SPOT Explorer</title>
<meta name="robots" content="noindex">
<meta name="description" content="Plastic emitted in 2020 on a globe you can turn and zoom: fires where plastic is open burned, litter where debris is emitted, municipalities, and where each place's waste goes.">
<link rel="icon" type="image/png" href="/static/assets/brand/spot-icon.png">
<link rel="stylesheet" href="/static/globe.css">
<script src="/static/vendor/three-0.128.0.min.js" defer></script>
<script src="/static/globe-core.js" defer></script>
<script src="/static/municipal_tiles.js" defer></script>
<script src="/static/globe-municipal.js" defer></script>
<script src="/static/globe-facilities.js" defer></script>
<script src="/static/foot.js" defer></script>
<script src="/static/globe-aliens.js" defer></script>
<script src="/static/globe-standoff.js" defer></script>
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
# No highlighted names for the biggest emitters (Ed, 6 Dec 2026): the core's boxed labels on the top 8 showed whenever
# Place names was off. Places are named only by the ordinary place names (globe-explore.js names()).
js = rep(js, "spriteZoom: 0.5, spriteMax: 6, topLabels: 8, name: nm,", "spriteZoom: 0.5, spriteMax: 6, topLabels: 0, name: nm,")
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
# ---------- facilities from SPOT's results (web/globe-facilities.js) in place of the illustrative sample sites ----------
# Each symbol stands for the waste a place sends to one kind of facility, sized by tonnes: by country zoomed out, then by
# first-level area and municipality as a country's municipal results load. Not real facility sites.
js = rep(js, cut(js, '// facility layers: colours validated', '];\n'), """// facility kinds: where SPOT's 2020 results send each place's waste (colours validated for colour-blind separation on the
// dark panel; each pin also has its own glyph). col: the municipal share of waste generated; proc: the national tonnes.
const LAYERS = [
  {k: 'inc', name: 'Incineration', one: 'Incineration', low: 'incineration', col: 'incin_pct_gen', proc: 'P12ii', c: '#C2549E', art: 0, fig1: true},
  {k: 'lf', name: 'Controlled disposal', one: 'Controlled disposal', low: 'controlled disposal', col: 'cont_disp_pct_gen', proc: 'P11', c: '#2E9E78', art: 1},
  {k: 'dump', name: 'Uncontrolled disposal', one: 'Uncontrolled disposal', low: 'uncontrolled disposal', col: 'uncont_disp_pct_gen', proc: 'P10', c: '#B8742C', art: 2, fig1: true},
  {k: 'rec', name: 'Collected for recycling', one: 'Collected for recycling', low: 'collection for recycling', col: 'recy_pct_gen', proc: 'P13', c: '#3D8FC6', art: 3, fig1: true},
  {k: 'comp', name: 'Composting or AD', one: 'Composting or AD', low: 'composting or AD', col: 'compost_pct_gen', proc: 'P12i', c: '#8AA62E', art: 4, fig1: true}
];
""")
js = rep(js, 'let FAC = null, ALL = [], curZoom = 1;\n', 'let FX = null, curZoom = 1;\n')
js = rep(js, cut(js, '// drawings are thinned where they would pile up:', '(s.dm >= gap || s === keep)); }\n'), """// facility symbols (globe-facilities.js): drawings, badges or pins, a little smaller on small globes
const FXSTYLE = {
  draw: {size: 38, grid: DRAW_GRID, cellOf: li => [LAYERS[li].art, 1], anchor: ANCHOR, lean: 0.85, hit: [0.14, 0.3, 0.86, 0.86], width: 0.45},
  art: {size: 28, grid: [16, 4], cellOf: li => [8 + li, 0], anchor: [0.5, 0.5], lean: 0, hit: [0.04, 0.04, 0.96, 0.96], width: 0.8},
  pins: {size: 20, grid: [16, 4], cellOf: li => [li, 0], anchor: [0.5, 0.5], lean: 0, hit: [0.04, 0.04, 0.96, 0.96], width: 0.85}
};
let facK = 1, fxAt = 0, fxTimer = 0;
const fxStyle = () => { const st = FXSTYLE[S.mstyle] || FXSTYLE.draw; return Object.assign({}, st, {size: Math.round(st.size * facK)}); };
const isFac = hit => !!FX && FX.isFac(hit);
const fxKeep = () => isFac(selSite) ? selSite.site : null;
// which places show at this zoom (the chosen symbol always does, picked out again if its country's layer changed)
function facFilter() {
  if (!FX) return;
  const keep = fxKeep(); FX.update(keep);
  if (keep && !selSite.layer.visible) { const h = FX.find(keep); if (h) { selSite = h; api.highlight(h); } }
}
function facZoom() { if (!FX) return; clearTimeout(fxTimer); const now = performance.now(); if (now - fxAt > 120) { fxAt = now; facFilter(); } else fxTimer = setTimeout(() => { fxAt = performance.now(); facFilter(); }, 130); }
""")
js = rep(js, cut(js, 'function applyLayers() {\n', '\n}\n'), """function applyLayers() {
  if (!FX) return;
  const keep = fxKeep(); FX.rebuild();
  if (keep) { const h = FX.find(keep); if (h) { selSite = h; api.highlight(h); facFilter(); } else closeCard(); }
}""")
js = rep(js, cut(js, 'function styleMarkers() {\n', '\n}\n'), 'function styleMarkers() { applyLayers(); panelIcons(); }')
js = rep(js, cut(js, '// drawings shrink a little on small globes, and thin out more so a phone isn\'t covered\nlet facK = 1;\nfunction facSize(r) {', '\n}\n'),
         "// facility symbols shrink a little on small globes\nfunction facSize(r) { const k = Math.max(0.62, Math.min(1.1, r / 380)); if (Math.abs(k - facK) > 0.04) { facK = k; applyLayers(); } }")
# readout and cards: where each place's waste goes
js = rep(js, cut(js, 'function siteCounts(id) {\n', '\n}\n'), """const pct = v => v >= 10 ? Math.round(v) + '%' : v >= 0.1 ? v.toFixed(1) + '%' : v > 0 ? '<0.1%' : '0%';
// the switched-on kind that takes most of a country's waste
function siteCounts(id) {
  const r = rowsById && rowsById.get(id); if (!r || !r.wg || !r.t) return '';
  let bi = -1; LAYERS.forEach((L, i) => { if (L.on && r.t[i] > 0 && (bi < 0 || r.t[i] > r.t[bi])) bi = i; });
  return bi < 0 ? '' : 'Biggest share of its waste: ' + LAYERS[bi].low + ', ' + pct(100 * r.t[bi] / r.wg);
}
// a facility symbol's place: a country, several nearby municipalities added up, or one municipality
const munis = n => n.toLocaleString('en-GB') + (n === 1 ? ' municipality' : ' municipalities');
function placeName(p) {
  const r = rowsById.get(p.iso), cn = r ? nm(r) : p.iso;
  if (p.level === 0) return cn;
  if (p.level === 1) return p.whole ? p.a1 + ', ' + cn : p.name + ' and ' + (p.n - 1) + ' nearby, ' + cn;
  return p.name + ', ' + cn;
}
const placeScope = p => p.level === 0 ? 'whole country' : p.level === 1 ? (p.whole ? 'all ' + munis(p.n) + ' of ' + p.a1 : munis(p.n) + (p.a1 ? ' in ' + p.a1 : '')) : 'one municipality' + (p.a1 ? ' in ' + p.a1 : '');
// tonnes and share of waste generated sent to each kind of facility (tonnes and shares: SPOT's 2020 means); SPOT's
// 2020 results split incineration out for China only, so elsewhere it reads 'not split out', not 0 t
const flowAmount = (p, K, v) => !v && K.proc === 'P12ii' && p.iso !== 'CHN' ? 'Not split out <small></small>' : esc(tn(v)) + ' <small>' + esc(pct(p.wg ? 100 * v / p.wg : 0)) + '</small>';
const flowList = (p, li) => `<dl class="stats flows">${LAYERS.map((K, i) => `<dt><i style="background:${K.c}"></i>${i === li ? '<b>' + esc(K.name) + '</b>' : esc(K.name)}</dt><dd>${flowAmount(p, K, p.t[i])}</dd>`).join('')}</dl>`;
""")
js = rep(js, "${sc ? '. Sample sites: ' + esc(sc) : ''}", "${sc ? '. ' + esc(sc) : ''}")
js = rep(js, "    <p class=\"real\">${sc ? 'Sample sites shown here: ' + esc(sc) + '.' : 'No sample sites shown here.'} 5–95% range of emissions: ${esc(mt(r.lo))} to ${esc(mt(r.hi))}.</p>",
         "    ${r.t ? '<p class=\"flows-h\">Where its waste goes, a year</p>' + flowList(r, -1) : ''}\n    <p class=\"real\">5–95% range of emissions: ${esc(mt(r.lo))} to ${esc(mt(r.hi))}.</p>")
js = rep(js, "  const sc = siteCounts(r.id);\n  openCard(`<p class=\"kind\">Country,", "  openCard(`<p class=\"kind\">Country,")
js = rep(js, cut(js, 'function siteCard(hit) {\n', '\n}\n'), """function siteCard(hit) {
  const L = layerOf(hit), s = hit.site, p = s.p, r = rowsById.get(p.iso), li = LAYERS.indexOf(L);
  const cap = CREDIT + (L.fig1 ? FIG1 : '');
  const what = p.level === 0 ? 'the country generates' : p.level === 1 ? 'its ' + munis(p.n) + ' generate' : 'the municipality generates';
  openCard(`<figure><img src="${artURL[L.k]}" alt=""><figcaption>${cap}</figcaption></figure>
    <p class="kind"><i style="background:${L.c}"></i>${esc(L.one)} · ${esc(placeScope(p))}</p>
    <h2>${esc(placeName(p))}</h2>
    <p class="lead">About <b>${esc(tn(s.t))}</b> of waste a year, ${esc(pct(s.share))} of all the waste ${esc(what)}.</p>
    <p class="flows-h">Where its waste goes, a year</p>
    ${flowList(p, li)}
    <p class="warn">A symbol, not a real facility. It stands at the middle of ${p.level === 0 ? 'the country' : p.level === 1 ? 'these municipalities' : 'the municipality'} and is sized by tonnes; SPOT models where waste goes, not where the facilities are.${p.level === 1 ? ' Zoom in to split them up.' : ''}</p>
    <p class="real">SPOT's 2020 results, mean of model runs${p.level ? '; municipal tonnes are waste generated times the share sent there, so they are approximate' : ''}.</p>
    ${r ? `<a class="go" href="${esc(profile(r))}">Open ${esc(nm(r))}'s profile</a>` : ''}`);
}""")
js = rep(js, """  tip.innerHTML = `<b>Sample ${esc(L.low)}</b><span>near ${esc(s.near || '')}${s.near ? ', ' : ''}${esc(r ? nm(r) : s.iso)}. Not a real site.</span>`; }""",
         """  tip.innerHTML = `<b>${esc(L.one)}</b><span>${esc(placeName(s.p))}. About ${esc(tn(s.t))} a year, ${esc(pct(s.share))} of its waste.</span>`; }""")
js = rep(js, "  else { const L = layerOf(hit), s = hit.site, r = rowsById.get(s.iso);\n  tip.innerHTML", "  else { const L = layerOf(hit), s = hit.site;\n  tip.innerHTML")
# national tonnes for each kind (the release's own process values), in place of the sample sites
js = rep(js, "const values = metric => getJSON('/api/values?' + new URLSearchParams({level: 'national', family: 'outputs', metric}));\n",
         "const values = metric => getJSON('/api/values?' + new URLSearchParams({level: 'national', family: 'outputs', metric}));\nconst processes = metric => getJSON('/api/values?' + new URLSearchParams({level: 'national', family: 'processes', metric}));\n")
js = rep(js, "getJSON('" + A + "sample-sites.json'), ", "Promise.all(['P1', ...LAYERS.map(L => L.proc)].map(processes)), ")
js = rep(js, ".then(([geo, sites, em, burned, debris, perCap, uncol, noCol]) => {", ".then(([geo, flows, em, burned, debris, perCap, uncol, noCol]) => {")
js = rep(js, cut(js, '  SITES = sites;\n', " sample sites';\n  });\n"), """  // waste generated and the tonnes sent to each kind of facility, and the world totals for the panel
  const WG = of(flows[0]), FL = flows.slice(1).map(of);
  rows.forEach(r => { r.wg = mean(WG, r.id); r.t = FL.map(m => mean(m, r.id)); });
  const big = t => t >= 1e9 ? (t / 1e9).toFixed(2) + ' Gt' : mt(t);
  LAYERS.forEach((L, li) => {
    const has = rows.filter(r => r.t[li] >= 1), tot = has.reduce((a, r) => a + r.t[li], 0);
    $('n-' + L.k).textContent = !has.length ? 'None in SPOT\\'s results' : big(tot) + ' a year, ' + (has.length === 1 ? nm(has[0]) + ' only' : 'in ' + has.length + ' countries');
  });
""")
js = rep(js, "let SITES = null, api = null, ranks = null, rowsById = null, counts = {};", "let api = null, ranks = null, rowsById = null;")
js = rep(js, "// the site's own release values and world outline; facility sites are illustrative samples\n", "// the site's own release values and world outline, and the tonnes each country sends to each kind of facility\n")
js = rep(js, "const was = facGap(curZoom); curZoom = z; if (facGap(z) !== was) facFilter();", "curZoom = z; facZoom();")
js = rep(js, "} selSite = hit; api.highlight(hit); api.select(hit.site.iso); if (!selRow", "} selSite = hit; api.highlight(hit); facFilter(); api.select(hit.site.iso); if (!selRow")
js = rep(js, cut(js, '  LAYERS.forEach((L, i) => { L.m = api.addMarkers({id: L.k, sites: L.sites, cell: PIN(i)', '  styleMarkers(); api.relayout();\n'),
         "  FX = SPOTGlobeFacilities.create(api, {kinds: LAYERS, countries: rows, style: fxStyle});\n  facFilter(); panelIcons(); api.relayout();\n")
# municipal results carry where each unit's waste goes; facility symbols need them even with municipalities switched off
js = rep(js, "    L.sites = sites; L.byId = new Map(sites.map(s => [s.id, s]));\n",
         "    L.sites = sites; L.byId = new Map(sites.map(s => [s.id, s]));\n    if (FX) FX.addCountry(iso, d.rows.map(q => { const u = {}; d.columns.forEach((c, i) => { u[c] = q[i]; }); u.a1 = u.area; return u; }));\n")
js = rep(js, "if (!api || !S.muni || curZoom < 2.2", "if (!api || !(S.muni || LAYERS.some(K => K.on)) || curZoom < 2.2")
js = rep(js, "LAYERS.forEach(L => { $('L-' + L.k).onchange = e => { L.on = e.target.checked; applyLayers(); refreshFacing(); }; });",
         "LAYERS.forEach(L => { $('L-' + L.k).onchange = e => { L.on = e.target.checked; applyLayers(); refreshFacing(); if (L.on) muniSoon(); }; });")
css += """/* facility cards: where a place's waste goes */
.card .lead{font-size:14px;line-height:1.45}
.card .flows-h{font-size:12px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--muted);margin-bottom:-4px}
.stats.flows dt{display:flex;align-items:center;gap:7px}
.stats.flows dt i{width:10px;height:10px;border-radius:50%;flex:none}
.stats.flows dd small{font-weight:500;color:var(--muted);margin-left:4px;display:inline-block;min-width:4.2em;text-align:right}
"""
for gone in ('FAC', 'facGap', 'facSpacing', 'sample-sites', 'SITES', 'counts[', 'Sample', 'sites.layers', 'PIN(i), size'):
    assert gone not in js, gone

js = "'use strict';\n// Globe explorer. Built from the globe-layers preview by tools/build_globe_explorer.py; the globe itself is the shared core (globe-core.js).\n" + js.strip('\n') + '\n'
for gone in ('onrender.com', "'countries.json'", "'national.json'", "'municipal.json'", 'MUNI.', 'MSITES'):
    assert gone not in js, gone


# ---------- 5 Dec 2026: lighter and quicker ----------
# Fires and litter start switched off on this page (the trial homepage keeps them on). The lakes and the default look load
# alongside the data, so the globe's first picture is painted once with them (see globe-core.js, o.water and o.look).
js = rep(js, "const S = {fire: true, fstyle: 'blaze', smoke: 'grey', litter: true,", "const S = {fire: false, fstyle: 'blaze', smoke: 'grey', litter: false,")
html = rep(html, '<input type="checkbox" id="o-fire" checked>', '<input type="checkbox" id="o-fire">')
html = rep(html, '<input type="checkbox" id="o-litter" checked>', '<input type="checkbox" id="o-litter">')
# the world outlines, lakes and the Relief look start downloading with the scripts rather than after them
# (the fetches below pick these up; images match on url, fetches on url + crossorigin)
html = rep(html, '<script src="/static/globe.js" defer></script>\n', '''<script src="/static/globe.js" defer></script>
<link rel="preload" href="/static/assets/home_world.json" as="fetch" crossorigin>
<link rel="preload" href="/static/assets/map_water.json" as="fetch" crossorigin>
<link rel="preload" href="/static/assets/globe/looks/relief.jpg" as="image">
<link rel="preload" href="/static/assets/globe/looks/sea.jpg" as="image">
''')
js = rep(js, "Promise.all([getJSON('/static/assets/home_world.json'), Promise.all(['P1', ...LAYERS.map(L => L.proc)].map(processes)), ...['plas_em', 'plas_burn_em', 'plas_debris_em', 'plas_em_per_cap', 'uncol_em_pct_gen', 'people_no_col'].map(values)]).then(([geo, flows, em, burned, debris, perCap, uncol, noCol]) => {",
  """// the lakes and the chosen look load alongside the data, so the globe's first picture already has them and is painted once
// (a slow look waits at most 4 s; the globe then starts without it and takes it when it comes)
const WATER = getJSON('/static/assets/map_water.json').catch(() => null);
const FIRST_LOOK = Promise.race([LOOKS[S.look]().catch(() => null), new Promise(ok => setTimeout(() => ok(undefined), 4000))]);
Promise.all([getJSON('/static/assets/home_world.json'), Promise.all(['P1', ...LAYERS.map(L => L.proc)].map(processes)), ...['plas_em', 'plas_burn_em', 'plas_debris_em', 'plas_em_per_cap', 'uncol_em_pct_gen', 'people_no_col'].map(values), WATER, FIRST_LOOK]).then(([geo, flows, em, burned, debris, perCap, uncol, noCol, waterData, preLook]) => {""")
js = rep(js, "geo, rows, settings: S, place, water: '/static/assets/map_water.json',", "geo, rows, settings: S, place, water: waterData || '/static/assets/map_water.json', look: preLook || null,")
js = rep(js, "  if (S.look !== 'painted') applyLook();\n", "  if (S.look !== 'painted' && !preLook) applyLook();\n")

if not FACILITIES:
    html = rep(html, '<script src="/static/globe-facilities.js" defer></script>\n', '')
    html = rep(html, "municipalities, and where each place's waste goes.\">", "and municipalities, lakes and rivers.\">")
    html = rep(html, "<p style=\"font-size:14px;color:var(--mist);margin-top:6px\">SPOT's 2020 fires and litter, with waste facilities you can switch on and off.</p>",
               "<p style=\"font-size:14px;color:var(--mist);margin-top:6px\">SPOT's 2020 results, down to each municipality, with fires and litter to switch on.</p>")
    html = rep(html, "<p class=\"sub\">SPOT's 2020 fires and litter, with waste facilities you can switch on and off.</p>",
               "<p class=\"sub\">SPOT's 2020 results, down to each municipality, with fires and litter to switch on.</p>")
    html = rep(html, 'aria-label="Turning globe. Fires show where plastic is open burned, litter where debris is emitted, and drawings show where each place\'s waste goes. Drag',
               'aria-label="Turning globe of SPOT\'s 2020 results. Switch on fires to show where plastic is open burned and litter where debris is emitted. Drag')
    html = rep(html, '<section class="atlas" id="atlas" aria-label="Globe of plastic emissions and waste facilities">', '<section class="atlas" id="atlas" aria-label="Globe of plastic emissions">')
    html = rep(html, cut(html, '    <div class="grp">\n      <h2>Waste facilities', '</div>\n    <div class="grp">\n      <h2>Municipalities'), '    <div class="grp">\n      <h2>Municipalities')
    html = rep(html, '<p class="art-credit" data-art-credit="Litter and facility illustrations"></p>', '<p class="art-credit" data-art-credit="Litter illustrations"></p>')
    html = rep(html, cut(html, '    <p class="art-credit">Four facilities from Fig. 1', '</p>\n'), '')
    html = rep(html, "        <li><b>SPOT's 2020 results.</b> Fires burn where", "        <li><b>Fires and litter.</b> Switch on Open burning and Debris in the panel. Fires burn where")
    html = rep(html, cut(html, '        <li><b>Where waste goes.</b>', '</li>\n'), '')
    html = rep(html, cut(html, '      <h3>Where waste goes: symbols, not real facilities</h3>', '</p>\n    </div>'),
               '''      <h3>Lakes and rivers</h3>
      <p>Lakes show at every zoom. Rivers stay off the world and country views and fade in as you zoom in past about 3x, thin at first and a little bolder close up. Both are drawn over the municipal areas, since nobody lives on the water. Lakes and rivers come from Natural Earth.</p>
      <h3>Where waste goes</h3>
      <p>Tap a country for where its waste goes in SPOT's 2020 results: controlled and uncontrolled disposal, incineration (given separately for China only), composting or anaerobic digestion (AD), and collection for recycling.</p>
      <h3>Drawings</h3>
      <p>Litter is drawn by Dr Angeliki Savvantoglou of Bear Bones Science.</p>
    </div>''')
    js = rep(js, "'use strict';\n", "'use strict';\n// Facility symbols are shelved (5 Dec 2026): their code stays below, off. tools/build_globe_explorer.py FACILITIES brings them back.\nconst FACILITIES = false;\n")
    js = rep(js, "const ART = new Image(); ART.src = '/static/assets/globe/facility-drawings.png';", "const ART = new Image(); if (FACILITIES) ART.src = '/static/assets/globe/facility-drawings.png';")
    js = rep(js, "$('fac').innerHTML = LAYERS.map(", "if ($('fac')) $('fac').innerHTML = LAYERS.map(")
    wire = cut(js, "LAYERS.forEach(L => { $('L-' + L.k).onchange", "$('all-off').onclick = () => { setAll(false); refreshFacing(); closeCard(); };\n")
    js = rep(js, wire, '\nif (FACILITIES) {\n' + wire + '}\n')
    js = rep(js, "    $('n-' + L.k).textContent = !has.length", "    if ($('n-' + L.k)) $('n-' + L.k).textContent = !has.length")
    js = rep(js, "  FX = SPOTGlobeFacilities.create(", "  if (FACILITIES && window.SPOTGlobeFacilities) FX = SPOTGlobeFacilities.create(")
    js = rep(js, "if (!api || !(S.muni || LAYERS.some(K => K.on))", "if (!api || !(S.muni || (FX && LAYERS.some(K => K.on)))")

# ---------- 5 Dec 2026 (afternoon): the Maps tab's ways on the globe ----------
# Ed: the globe should work like the flat map, with the same ways to select, the same cards and the same ways to compare,
# and the flat map's circles, pies, two-variable map, street base map and place names too. The Maps tab's controls, key,
# popups, place cards, Search, layers panel and Compare places come over with their own ids and styles (web/globe-explore.js,
# web/globe-maps.css from tools/globe_maps_css.py); the panel keeps the globe's own layers. Facility symbols stay shelved.
# (6 Dec 2026, evening: the page now loads the Maps tab's own styles.css and site.css, so globe-maps.css has gone.)
html = rep(html, '<link rel="stylesheet" href="/static/globe.css">\n', '<link rel="stylesheet" href="/static/globe-maps.css">\n<link rel="stylesheet" href="/static/globe.css">\n')
html = rep(html, '<script src="/static/vendor/three-0.128.0.min.js" defer></script>\n',
           '<script src="/static/vendor/three-0.128.0.min.js" defer></script>\n<script src="/static/vendor/d3.v7.9.0.min.js" defer></script>\n<script src="/static/share.js" defer></script>\n'
           '<script src="/static/catalog.js" defer></script>\n<script src="/static/charts.js" defer></script>\n<script src="/static/water.js" defer></script>\n'
           '<script src="/static/mapcompare.js" defer></script>\n<script src="/static/map.js" defer></script>\n')
html = rep(html, '<script src="/static/globe.js" defer></script>\n', '<script src="/static/globe-explore.js" defer></script>\n<script src="/static/globe.js" defer></script>\n<script src="/static/save.js" defer></script>\n')
html = rep(html, '<section class="atlas" id="atlas" aria-label="Globe of plastic emissions">', '<section class="atlas map-main" id="atlas" aria-label="Globe of plastic emissions">')
html = rep(html, 'aria-label="Turning globe of SPOT\'s 2020 results. Switch on fires to show where plastic is open burned and litter where debris is emitted. Drag or use the arrow keys to turn it, scroll or press plus and minus to zoom."',
           'aria-label="Turning globe of SPOT\'s 2020 results, coloured like the Maps tab. Click a place to go to it and open its card; use Search to find a place by name. Drag or use the arrow keys to turn it, scroll or press plus and minus to zoom."')
# the heading over the globe, as above the flat map: what is shown, Compare places, then Detail, the trail and Reset globe
html = rep(html, '  <div class="gstage" id="gstage">\n', """  <div class="gx-head" id="gx-head">
    <div class="gx-title">
      <h2 id="map-chart-title">Plastic emissions</h2>
      <span id="map-edition" class="plot-edition"></span>
      <div class="cmp-head">
        <button id="map-compare" type="button" class="map-compare-open" aria-pressed="false" aria-controls="map-compare-tray">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="7.5" height="14" rx="1.5"/><rect x="13.5" y="5" width="7.5" height="14" rx="1.5"/></svg>
          <span>Compare places</span><span class="cmp-new" hidden>New</span>
        </button>
        <span id="map-compare-actions" class="cmp-head-actions" hidden></span>
      </div>
    </div>
    <div class="map-where-bar">
      <div id="map-resolution" class="map-detail" role="group" aria-label="Detail" data-value="national">
        <button type="button" data-level="regional" aria-pressed="false">Regions</button>
        <button type="button" data-level="national" aria-pressed="true" title="Countries and territories">Countries</button>
        <button type="button" data-level="municipal" aria-pressed="false">Municipalities</button>
      </div>
      <nav id="map-breadcrumb" class="map-breadcrumb" aria-label="Where you are"></nav>
      <button id="map-reset-all" type="button" class="map-reset-all" title="Reset all choices: the whole world, plastic emissions, by country"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.6 13.2A7.5 7.5 0 1 0 6.8 6.6L4.5 8.9"/><path d="M4.5 4.4v4.5H9"/></svg>Reset globe</button>
    </div>
    <div id="map-status" class="map-status" role="status" aria-live="polite"></div>
  </div>
  <div class="gstage" id="gstage">
""")
# circles, pies, the numbers of places to compare and place names, drawn over the globe; the Maps tab's tools and panels
html = rep(html, '    <div class="glabels" id="glabels"></div>\n', """    <canvas class="gx-marks" id="gx-marks" aria-hidden="true"></canvas>
    <div class="glabels" id="glabels"></div>
    <div class="map-tools" role="toolbar" aria-label="Globe tools" aria-orientation="vertical">
      <button id="map-tool-search" type="button" class="map-tool" aria-label="Search places" aria-expanded="false" aria-controls="map-search-panel" title="Search">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/></svg>
      </button>
      <button id="map-tool-layers" type="button" class="map-tool" aria-label="Map style and layers" aria-expanded="false" aria-controls="map-layers-panel" title="Layers">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l8.5 4.5L12 13 3.5 8.5z"/><path d="M3.5 12.5L12 17l8.5-4.5"/><path d="M3.5 16.5L12 21l8.5-4.5"/></svg>
      </button>
      <span class="map-tool-gap" aria-hidden="true"></span>
      <button id="map-zoom-in" type="button" class="map-tool" aria-label="Zoom in" title="Zoom in">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
      </button>
      <button id="map-zoom-out" type="button" class="map-tool" aria-label="Zoom out" title="Zoom out">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>
      </button>
      <span class="map-tool-gap" aria-hidden="true"></span>
      <button id="map-back" type="button" class="map-tool" aria-label="Back to the previous view" title="Back" disabled>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 6l-6 6 6 6M4.5 12H20"/></svg>
      </button>
      <button id="map-fit" type="button" class="map-tool" aria-label="Zoom to the selected place" title="Zoom to the selected place">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>
      </button>
      <button id="map-reset" type="button" class="map-tool" aria-label="Show the whole world" title="Whole world">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c-3 3.2-3 13.8 0 17M12 3.5c3 3.2 3 13.8 0 17"/></svg>
      </button>
    </div>
    <div id="map-search-panel" class="map-popover map-search-panel" role="dialog" aria-label="Search places" hidden>
      <label for="map-search-input">Find a country, region or municipality</label>
      <input id="map-search-input" type="search" autocomplete="off" spellcheck="false" placeholder="For example Kenya, Lagos or Eastern Asia">
      <ul id="map-search-results" class="map-search-results"></ul>
    </div>
    <div id="map-layers-panel" class="map-popover map-layers-panel" role="dialog" aria-label="Map style and layers" hidden></div>
    <p id="map-prompt" class="map-prompt" hidden></p>
""")
# the place card and hover popup, the key with the base map credit, the places chosen to compare and their grid
html = rep(html, '  <div class="card" id="card" hidden role="dialog" aria-label="Details"></div>\n', """  <div class="card" id="card" hidden role="dialog" aria-label="Details"></div>
  <div id="map-popup" class="map-popup" hidden></div>
  <div class="gx-key" id="gx-key">
    <div id="map-compare-tray" class="cmp-tray" role="region" aria-label="Places to compare" hidden></div>
    <div id="map-legend" class="map-legend"></div>
    <p id="map-attribution-line" class="map-attribution"></p>
    <p class="art-credit gx-credit" data-art-credit="Litter illustrations"></p>
  </div>
  <section id="map-compare-grid" class="cmp-grid" aria-labelledby="map-compare-title" hidden>
    <div class="cmp-grid-head">
      <div class="cmp-grid-intro"><h2 id="map-compare-title" tabindex="-1">Comparing places</h2></div>
      <div class="cmp-grid-actions">
        <button type="button" class="button" data-cmp-back>← Back to the globe</button>
        <span id="map-compare-save" class="cmp-grid-save"></span>
        <button type="button" id="map-compare-tab" class="plain-button" data-cmp-tab>Open in the Compare tab</button>
      </div>
    </div>
    <div id="map-compare-cards" class="cmp-cards"></div>
  </section>
  <p class="sr-only" id="map-live" aria-live="polite"></p>
""")
# zoom and Reset view move to the tools, as on the Maps tab (Whole world sets the globe turning again); Pause stays.
# The litter drawings' credit moves into the key, beneath the globe.
html = rep(html, '    </div>\n    <p class="art-credit" data-art-credit="Litter illustrations"></p>\n  </div>\n', '    </div>\n  </div>\n')
html = rep(html, """      <button type="button" class="ghost sq" id="z-out" aria-label="Zoom out">&minus;</button>
      <button type="button" class="ghost sq" id="z-in" aria-label="Zoom in">+</button>
      <button type="button" class="ghost" id="g-reset" hidden>Reset view</button>
""", '')
# the panel: Where and What first, as on the Maps tab; then the globe's look and its own layers
html = rep(html, """    <div class="grp look">
      <div class="seg" data-k="look\"""", """    <div class="grp gx-ctl">
      <h2>Where</h2>
      <label for="map-place">Go to</label>
      <select id="map-place"></select>
      <div id="map-grouping-control" class="gx-field" hidden>
        <label for="map-grouping">Grouping</label>
        <select id="map-grouping">
          <option>UN Region</option><option>UN Subregion</option><option>UN Intermediate region</option>
          <option>OECD region</option><option>World Bank region</option><option>Income category</option><option>World</option>
        </select>
      </div>
    </div>
    <div class="grp gx-ctl">
      <h2>What</h2>
      <label for="map-output">Output</label>
      <select id="map-output"></select>
      <label for="map-unit">Unit</label>
      <select id="map-unit"></select>
      <button id="map-profile-link" type="button" class="gx-profile" hidden>Country profile</button>
    </div>
    <div class="grp look">
      <div class="seg" data-k="look\"""")
html = rep(html, '<h2>SPOT results, 2020 <span class="tag real">Real data</span></h2>', '<h2>On the globe</h2>')
html = rep(html, cut(html, '      <div class="shade">\n', '      </div>\n      <details class="fx">'), '      <details class="fx">')
html = rep(html, cut(html, '    <div class="grp">\n      <h2>Municipalities', '    </div>\n    <div class="grp goto">'), '    <div class="grp goto">')
# Reset sits at the top, beside Detail and the trail, as on the Maps tab (Ed, 5 Dec 2026)
html = rep(html, cut(html, '    <div class="grp goto">', '    </div>\n  </aside>'), '  </aside>')
html = rep(html, """<div class="intro"><h1>Plastic waste on the globe</h1><p class="sub">SPOT's 2020 results, down to each municipality, with fires and litter to switch on.</p></div>""",
           """<div class="intro"><h1>Plastic waste on the globe</h1><p class="sub">SPOT's 2020 results, as on the Maps tab, on a globe you can turn, with fires and litter to switch on.</p></div>""")
html = rep(html, """<p style="font-size:14px;color:var(--mist);margin-top:6px">SPOT's 2020 results, down to each municipality, with fires and litter to switch on.</p>""",
           """<p style="font-size:14px;color:var(--mist);margin-top:6px">SPOT's 2020 results, as on the Maps tab, on a globe you can turn, with fires and litter to switch on.</p>""")
html = rep(html, """        <li><b>Turn it and zoom in.</b> Drag or flick the globe to turn it, and zoom with a pinch, the mouse wheel or the + and &minus; buttons, from the whole earth down to a single town. North stays up, and the globe stays where you leave it until you press Reset view. Arrow keys and + and &minus; work too.</li>
""", """        <li><b>Like the Maps tab.</b> Output and Unit say what the colours show, and Detail shows regions, countries or a country's municipalities. Click a place to fly to it and open its card, or use Go to, Search (the magnifying glass) or the trail above the globe. Layers (the stacked squares) switch to circles, pies or the two-variable map; place names, lakes and rivers and the street map are switches in the panel. Compare places puts up to six side by side.</li>
        <li><b>Place names.</b> Countries, cities and towns are named as on the Maps tab, with more as you zoom in, and zoomed in each country in view keeps its name.</li>
        <li><b>Turn it and zoom in.</b> Drag or flick the globe to turn it, and zoom with a pinch, the mouse wheel or the + and &minus; buttons, from the whole earth down to a single town. North stays up, and the globe stays where you leave it until you press Whole world. Arrow keys and + and &minus; work too.</li>
""")
html = rep(html, cut(html, '        <li><b>Municipalities.</b>', '</li>\n'), "        <li><b>Municipalities.</b> Choose Municipalities under Detail, then click a country: its municipalities appear with their borders, coloured as on the municipal maps. Click one for its figures, or find it with Search.</li>\n")
html = rep(html, ' Shade countries by plastic emitted per person or by the share of waste that is not collected.', '')
html = rep(html, cut(html, '      <h3>Where waste goes</h3>', '</p>\n'), '')

# Place names and the street map are switches in the panel, beside lakes and rivers, as the Maps tab has them in its
# pane (globe-explore.js wires them); the Layers panel keeps only how the values are drawn.
lakes_row = cut(html, '      <label class="lay" style="--c:#4f9bd9">', '<span class="sw"></span></label>\n')
html = rep(html, lakes_row, '      <label class="lay" style="--c:#8fb3d9"><svg class="ic" viewBox="0 0 30 30" aria-hidden="true"><circle cx="8.5" cy="20" r="3.2" fill="none" stroke="#fff" stroke-width="2"/><path d="M14 9h12M14 14h8" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><path d="M15 20h7" stroke="#8fa3ba" stroke-width="2.4" stroke-linecap="round"/></svg><span class="nm">Place names<small>Countries, cities and municipalities</small></span><input type="checkbox" id="map-labels-toggle" checked><span class="sw"></span></label>\n' + lakes_row + '      <label class="lay" style="--c:#a7b4c2"><svg class="ic" viewBox="0 0 30 30" aria-hidden="true"><rect x="4" y="5" width="22" height="20" rx="3" fill="#dcdcd8"/><path d="M4 19 26 9M11 5l6 20" stroke="#fff" stroke-width="2.6"/></svg><span class="nm">Street map<small>Esri’s roads over the colours, more as you zoom in</small></span><input type="checkbox" id="map-basemap-toggle"><span class="sw"></span></label>\n')

js = rep(js, "let api = null, ranks = null, rowsById = null;", "let api = null, ranks = null, rowsById = null, EX = null;")
js = rep(js, "$('o-water').onchange = e => { S.water = e.target.checked; api && api.refresh('water'); };", "$('o-water').onchange = e => { S.water = e.target.checked; api && api.refresh('water'); if (EX) EX.setWater(S.water); };")
js = rep(js, "if (n === lookSeq) { api.setLook(lk); ", "if (n === lookSeq) { api.setLook(lk); if (EX) EX.looked(); ")
js = rep(js, "  shade: () => shade(),\n  mshow: () => { if (isMuni(selSite)) closeCard(); muniShow(); }\n", '')
js = rep(js, cut(js, 'function shade() {\n', '\n}\n'), '')
js = rep(js, "  card.hidden = true; facingEl.hidden = false; selSite = null; selRow = null; areaPick();\n", "  card.hidden = true; facingEl.hidden = false; selSite = null; selRow = null;\n")
js = rep(js, "function place(W, H) {\n  let pl;\n", "function place(W, H) {\n  // with the Maps tab's ways on (globe-explore.js): clear of the panel, the heading, the tools, the key and a place's card\n  if (EX) { const p = EX.place(W, H); facSize(p.r); return p; }\n  let pl;\n")
js = rep(js, "WATER, FIRST_LOOK]).then(([geo, flows, em, burned, debris, perCap, uncol, noCol, waterData, preLook]) => {", "WATER, FIRST_LOOK, getJSON('/api/meta')]).then(([geo, flows, em, burned, debris, perCap, uncol, noCol, waterData, preLook, meta]) => {")
js = rep(js, "  rows.filter(r => r.em >= 5000 && r.lon != null).sort((a, b) => nm(a).localeCompare(nm(b))).forEach(r => $('goto').add(new Option(nm(r), r.id)));\n", '')
js = rep(js, "      free: b => { $('g-reset').hidden = !b; },\n", '')
js = rep(js, "      zoom: z => { $('zoomv').textContent = z.toFixed(1) + 'x'; curZoom = z; facZoom(); muniSoon(); },", "      zoom: z => { $('zoomv').textContent = z.toFixed(1) + 'x'; curZoom = z; facZoom(); if (EX) EX.zoomed(); },")
js = rep(js, "      marker: hit => { tip.hidden = true; areaPick(); if (!hit) {", "      marker: hit => { tip.hidden = true; if (!hit) {")
js = rep(js, "      hover: (hit, x, y, th) => showTip(hit || areaHit(th), x, y),\n      tile: th => { const hit = areaHit(th); if (!hit) return false; tip.hidden = true; selSite = hit; api.highlight(null); areaPick(th.hit.country, th.hit.id); api.select(th.hit.country); return true; },\n",
         "      hover: (hit, x, y) => showTip(hit, x, y),\n      // clicks and taps go the Maps tab's way (globe-explore.js); the circles, pies and names over the globe follow it\n      tap: ev => EX ? EX.tap(ev) : false,\n      frame: () => { if (EX) EX.frame(); },\n")
js = rep(js, "  if (!api) return;\n  api.markerTexture(atlasCv);\n", """  if (!api) return;
  // the Maps tab's ways on the globe: Detail, Place, the key, cards, Compare, styles, base map and place names
  if (window.SPOTGlobeExplore && window.d3 && window.SPOTMap && window.SPOTCatalog) {
    try { EX = SPOTGlobeExplore.create({api, geo, meta, water: S.water, look: () => S.look, strength: () => S.look === 'satellite' || S.look === 'night' ? lookK() : 1, paused: () => pauseBtn.textContent === 'Play', onWater: b => { S.water = b; $('o-water').checked = b; api.refresh('water'); }}); }
    catch (e) { EX = null; msg.textContent = 'The globe\\'s map controls did not start (' + e.message + ').'; msg.hidden = false; }
  }
  api.markerTexture(atlasCv);
""")
js = rep(js, "  muniSoon(); setInterval(muniWatch, 600);\n", '')
js = rep(js, "  if (S.shade !== 'off') shade();\n", '')
js = rep(js, cut(js, "  $('goto').onchange = e => {\n", '  };\n'), '')
js = rep(js, cut(js, '/* ---------- municipalities: real 2020 figures at approximate positions ---------- */\n', "document.addEventListener('click', e => { if (!e.target.closest('.find')) findList.hidden = true; });\n"), '')
js = rep(js, "$('z-in').onclick = () => api && api.zoomBy(1.5);\n$('z-out').onclick = () => api && api.zoomBy(1 / 1.5);\n$('g-reset').onclick = () => { if (!api) return; closeCard(); $('goto').value = ''; api.resetTurning(); $('g-reset').hidden = true; };\n", '')
for gone in ('muniWatch', 'areaHit', "$('goto')", "$('g-reset')", "$('z-in')", 'findList', 'function shade'):
    assert gone not in js, gone
for gone in ('id="goto"', 'id="mfind"', 'id="o-muni"', 'id="g-reset"', 'data-k="shade"'):
    assert gone not in html, gone
css += r"""/* ---------- 5 Dec 2026 (afternoon): the Maps tab's ways on the globe (globe-maps.css has their own rules) ---------- */
.spot-share .ss-link input{background:#f4f7fa}
.atlas{font-size:14px;line-height:1.5}
.atlas button:disabled{cursor:not-allowed;opacity:.45}
.gx-marks{pointer-events:none}
/* the panel's Maps controls */
.gx-ctl{gap:4px}
.gx-ctl label{font-size:13px;color:var(--mist);margin-top:4px}
.gx-ctl select{background:#0e1b2e;color:#fff;border:1px solid #5b6d82;border-radius:7px;padding:7px 10px;font-size:14px;min-height:40px;width:100%}
.gx-ctl select:disabled{opacity:.55}
.gx-ctl optgroup{color:var(--ink);background:#fff}
.gx-ctl option{color:var(--ink);background:#fff}
.gx-field{display:flex;flex-direction:column;gap:4px}
.gx-profile{margin-top:8px;align-self:flex-start;border:1px solid #9fb2c7;border-radius:7px;background:transparent;color:#fff;font-size:13px;font-weight:600;padding:6px 12px;min-height:36px}
.gx-profile:hover{background:rgba(255,255,255,.1)}
/* the heading over the globe: what is shown, Compare places, Detail, the trail and Reset globe (white, as above the flat map) */
.gx-head{position:absolute;z-index:4;top:16px;left:calc(max(3vw,16px) + 352px);right:calc(max(3vw,16px) + 60px);max-width:860px;background:#fff;color:var(--ink);border-radius:10px;padding:10px 14px 9px;box-shadow:0 6px 24px rgba(0,0,0,.35);display:flex;flex-direction:column;gap:6px}
.gx-title{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 12px}
.gx-title h2{font-size:22px;line-height:1.2;font-weight:700;letter-spacing:-.01em}
.gx-title .cmp-head{margin-left:auto}
.gx-head .map-detail button{min-height:32px;padding:3px 11px}
.gx-head .map-reset-all{min-height:32px}
.gx-head .map-status{margin:-2px 0 0}
/* the Maps tab's tools down the right of the globe, and their search and layers panels */
.gstage .map-tools{top:16px;right:max(3vw,16px,env(safe-area-inset-right,0px));z-index:5}
.gstage .map-popover{top:16px;right:calc(max(3vw,16px) + 56px);z-index:6;max-height:calc(100% - 140px)}
.gstage .map-prompt{top:auto;bottom:calc(var(--key-h,90px) + 24px)}
/* the hover popup follows the pointer; a place's card docks top left of the globe, below the heading */
.atlas .map-popup{z-index:7}
.atlas .map-popup.docked{left:calc(max(3vw,16px) + 352px)!important;top:var(--dock-top,122px)!important;max-height:calc(100% - var(--dock-top,122px) - var(--key-h,90px) - 26px);width:300px}
/* the key along the bottom of the globe, with the base map credit and the places chosen to compare */
.gx-key{position:absolute;z-index:4;left:calc(max(3vw,16px) + 352px);right:calc(max(3vw,16px) + 92px);bottom:14px;max-width:860px;display:flex;flex-direction:column;border-radius:10px;overflow:hidden;box-shadow:0 6px 24px rgba(0,0,0,.35)}
.gx-key:not(:has(> :not([hidden]):not(:empty))){display:none}
.gx-key .cmp-tray{border-top:0;border-bottom:1px solid #b6c6d4}
.gx-key .map-legend{border-top:0}
/* a narrow key (iPads and small laptops) puts its title above the scale, as the Maps tab does on phones */
.gx-key{container:gxkey/inline-size}
@container gxkey (max-width:700px){.gx-key .map-legend{display:block}.gx-key .legend-head{max-width:none;margin:-4px -2px 2px 0}}
.gx-key .gx-credit{margin:0;max-width:none;text-align:left;background:var(--white);color:var(--muted);border-radius:0;padding:0 14px 7px;font-size:11px}
.gx-key .map-attribution:empty{display:none}
.gx-head,.gx-key,.atlas .map-popup,.gstage .map-popover,.gstage .map-prompt{color:var(--ink)}
.atlas.has-names .glab:not(.sel){display:none}
/* Pause and the zoom readout sit bottom right, beside the key; what faces you sits just above the key (the globe keeps
   clear of it: globe-explore.js box()) */
.gtool .btns{flex-direction:column;align-items:flex-end;gap:6px}
.atlas.has-card .facing,.atlas.is-comparing .facing{display:none}
.facing{bottom:calc(var(--key-h,90px) + 22px);left:calc(max(3vw,16px) + 352px);right:auto;max-width:min(780px,calc(100% - max(3vw,16px) * 2 - 452px));background:rgba(1,2,6,.62);border-radius:7px;padding:3px 10px;line-height:1.45}
/* Compare places: the grid of cards over the globe */
.atlas .cmp-grid{position:absolute;z-index:6;top:16px;bottom:16px;left:calc(max(3vw,16px) + 352px);right:max(3vw,16px,env(safe-area-inset-right,0px));margin:0;padding:16px 18px 18px;background:var(--paper);color:var(--ink);border-radius:10px;box-shadow:0 6px 28px rgba(0,0,0,.45);overflow:auto}
.atlas.is-comparing .gx-head,.atlas.is-comparing .gx-key,.atlas.is-comparing .gstage .map-tools,.atlas.is-comparing .gtool,.atlas.is-comparing .map-popup{visibility:hidden}
@media(max-width:1380px){.facing{right:auto;bottom:calc(var(--key-h,90px) + 22px)}}
/* on a short screen (an iPad on its side) the globe needs the room: cards and the popup say what a place is */
@media(min-width:900px) and (max-height:860px){.facing{display:none}}
@media(max-width:1180px){.facing{right:auto;bottom:calc(var(--key-h,90px) + 22px)}}
@media(max-width:899px){
  .atlas{gap:10px}
  .gx-head{position:static;margin-inline:max(3vw,16px);max-width:none;box-shadow:none}
  .gstage .map-tools{top:8px;right:8px}
  .gstage .map-popover{top:56px;right:8px;left:8px;max-height:calc(100% - 64px)}
  .gx-key{position:static;order:2;margin-inline:max(3vw,16px);max-width:none;box-shadow:none}
  .m-intro{order:-1}.gx-head{order:0}.gstage{order:1}
  .gtool{position:static;order:3}
  .facing{max-width:none;background:none;border-radius:0;padding:0 max(3vw,16px)}
  .gtool .btns{flex-direction:row;align-items:center}
  .atlas .map-popup.docked{position:fixed;left:0!important;right:0;top:auto!important;bottom:0;width:auto;max-width:none;max-height:46svh;border-radius:12px 12px 0 0;z-index:9;padding-bottom:calc(14px + env(safe-area-inset-bottom,0px))}
  .atlas .cmp-grid{position:static;order:2;margin-inline:max(3vw,16px);box-shadow:none}
  .atlas.is-comparing .gstage,.atlas.is-comparing .gx-key,.atlas.is-comparing .gtool{display:none}
  .gstage .map-prompt{bottom:12px}
}
"""

# ---------- 6 Dec 2026: the globe laid out as the Maps tab ----------
# Ed: on the flat map, layers and features go under Layers (the stacked squares) and the ways of drawing the values in
# the left pane; the globe's layout should match, without the intro over its panel. So the panel holds Where, What and
# Map style (globe-explore.js fills it, as map.js does the Maps tab's), and Layers holds the globe's look, then fires,
# litter, place names, lakes and rivers and the street map, drawn as the Maps tab's switches on white.
html = rep(html, "    <div class=\"intro\"><h1>Plastic waste on the globe</h1><p class=\"sub\">SPOT's 2020 results, as on the Maps tab, on a globe you can turn, with fires and litter to switch on.</p></div>\n", '')
html = rep(html, cut(html, '  <div class="m-intro gut">', '</div>\n'), '')
html = rep(html, '<h2 id="map-chart-title">Plastic emissions</h2>', '<h1 id="map-chart-title">Plastic emissions</h1>')
html = rep(html, '<aside class="panel" id="panel" aria-label="Layers and display">', '<aside class="panel" id="panel" aria-label="Globe choices">')
look = cut(html, '    <div class="grp look">\n', '</div>\n    </div>\n')
layers = cut(html, '    <div class="grp">\n      <h2>On the globe</h2>\n', '      </details>\n    </div>\n')
html = rep(html, look + layers, """    <div class="grp gx-ctl gx-style">
      <h2 id="map-style-heading">Map style</h2>
      <div id="map-style-box" class="map-style-box"></div>
    </div>
""")
looks = between(look, '<span>Globe look</span>', '</div>')
rows = between(layers, '      <h2>On the globe</h2>\n', '      <details class="fx">')
fx = cut(layers, '      <details class="fx">', '      </details>\n')
names = cut(rows, '      <label class="lay" style="--c:#8fb3d9">', '</label>\n')
rows = rep(rows, names, '      <label class="lay"><svg class="ic" viewBox="0 0 30 30" aria-hidden="true"><circle cx="8.5" cy="20" r="3.2" fill="#fff" stroke="#14263b" stroke-width="2"/><path d="M14 9h12M14 14h8" stroke="#14263b" stroke-width="2.4" stroke-linecap="round"/><path d="M15 20h7" stroke="#8a97a6" stroke-width="2.4" stroke-linecap="round"/></svg><span class="nm">Place names<small>Countries, cities and municipalities</small></span><input type="checkbox" id="map-labels-toggle" checked><span class="sw"></span></label>\n')
rows = rows.replace('<label class="lay"', '<label class="map-layer"').replace('<svg class="ic"', '<svg class="map-layer-ic"').replace('<span class="nm">', '<span class="map-layer-name">')
rows = rows.replace('<input type="checkbox" id=', '<input type="checkbox" role="switch" id=').replace('<span class="sw"></span>', '<span class="map-switch" aria-hidden="true"></span>')
assert 'class="lay"' not in rows and rows.count('role="switch"') == 5, rows


def indent(block):
    return ''.join('    ' + line + '\n' for line in block.rstrip('\n').split('\n'))


html = rep(html, '    <div id="map-layers-panel" class="map-popover map-layers-panel" role="dialog" aria-label="Map style and layers" hidden></div>\n',
           '    <div id="map-layers-panel" class="map-popover map-layers-panel gx-layers" role="dialog" aria-label="Globe look and layers" hidden>\n'
           '      <div class="map-look-controls">\n'
           '        <section class="map-look-group">\n'
           '          <h2 class="map-look-heading">Globe look</h2>\n'
           '          <div class="map-look-seg" data-k="look" role="group" aria-label="Globe look">' + looks + '</div>\n'
           '        </section>\n'
           '        <section class="map-look-group">\n'
           '          <h2 class="map-look-heading">On the globe</h2>\n'
           + indent(rows + fx) +
           '        </section>\n'
           '      </div>\n'
           '    </div>\n')
html = rep(html, 'aria-label="Map style and layers" aria-expanded="false" aria-controls="map-layers-panel" title="Layers"',
           'aria-label="Globe look and layers" aria-expanded="false" aria-controls="map-layers-panel" title="Layers"')
html = rep(html, "Layers (the stacked squares) switch to circles, pies or the two-variable map; place names, lakes and rivers and the street map are switches in the panel.",
           "Map style, in the panel, draws the values as coloured areas, circles, pies or the two-variable map. Layers (the stacked squares) has the globe's look and switches for fires, litter, place names, lakes and rivers and the street map.")
html = rep(html, '<li><b>Fires and litter.</b> Switch on Open burning and Debris in the panel.', '<li><b>Fires and litter.</b> Switch on Open burning and Debris under Layers.')
html = rep(html, '<li><b>Globe looks.</b> Relief adds', '<li><b>Globe looks.</b> Choose one under Layers. Relief adds')
for gone in ('class="intro"', 'm-intro', 'class="lay"', 'class="grp look"', 'Plastic waste on the globe</h1>'):
    assert gone not in html, gone
# the look buttons are the Maps tab's (.map-look-seg), set by the same code as the globe's other button rows
js = rep(js, "document.querySelectorAll('.seg').forEach(g => {", "document.querySelectorAll('.seg, .map-look-seg[data-k]').forEach(g => {")
css = rep(css, '.panel h1{font-size:26px;line-height:1.1;letter-spacing:-.02em;font-weight:700}\n.panel .sub{font-size:14px;color:var(--mist);margin-top:6px}\n', '')
css = rep(css, '  .panel .intro{display:none}\n  .m-intro{order:1}\n', '')
css = rep(css, '@media(min-width:900px){.m-intro{display:none}}\n', '')
css = rep(css, '  .m-intro{order:-1}.gx-head{order:0}.gstage{order:1}\n', '  .gx-head{order:0}.gstage{order:1}\n')
css = rep(css, '.gx-title h2{font-size:22px;', '.gx-title h1{font-size:22px;')
css += """/* ---------- 6 Dec 2026: laid out as the Maps tab (Ed): Map style in the panel, the globe's look and layers under Layers ---------- */
/* the panel holds Where, What and Map style, so it is as tall as they are */
.panel{bottom:auto;max-height:calc(100% - 32px)}
.panel>.grp:first-child{border-top:0;padding-top:0}
.gx-style{gap:6px}
.gx-style .map-style-opt{color:#fff}
.gx-style .map-style-opt:hover{background:rgba(255,255,255,.07)}
.gx-style .map-style-opt input{accent-color:#fff}
.gx-style .map-style-opt.is-disabled{color:#7f8ea0}
.gx-style .map-style-opt.is-disabled:hover{background:none}
.gx-style .map-style-size{color:var(--mist)}
.gx-style .map-style-size input{accent-color:var(--lblue)}
/* Layers beside the globe, on white as on the Maps tab, with the fire, smoke and litter settings folded below */
.gx-layers{width:330px}
.gx-layers .fx{border-color:var(--line);margin-top:2px}
.gx-layers .fx summary{color:var(--ink)}
.gx-layers .fx summary:hover{background:#eef2f6}
.gx-layers .fx label{color:var(--muted)}
.gx-layers .fx select{width:140px;background:#fff;color:var(--ink);border-color:#a9b6c4}
.gx-layers .fx .rng input{width:108px;accent-color:var(--ink)}
.gx-layers .fx .rng output{color:var(--ink)}
@media(max-width:899px){.panel{max-height:none}.gx-layers{width:auto}}
"""
# ---------- 6 Dec 2026: Map style with each style's own choices, and no Go to ----------
# Ed: pick a style, then choose what it shows from lists that suit it (Output and Unit for coloured areas and circles,
# the split for pies, both measures for two measures); Go to is gone, as Search opens on every country A to Z. So the
# panel holds Grouping (at Regions only) and Map style, which globe-explore.js fills as map.js fills the Maps tab's.
html = rep(html, """    <div class="grp gx-ctl">
      <h2>Where</h2>
      <label for="map-place">Go to</label>
      <select id="map-place"></select>
      <div id="map-grouping-control" class="gx-field" hidden>
        <label for="map-grouping">Grouping</label>
        <select id="map-grouping">
          <option>UN Region</option><option>UN Subregion</option><option>UN Intermediate region</option>
          <option>OECD region</option><option>World Bank region</option><option>Income category</option><option>World</option>
        </select>
      </div>
    </div>
    <div class="grp gx-ctl">
      <h2>What</h2>
      <label for="map-output">Output</label>
      <select id="map-output"></select>
      <label for="map-unit">Unit</label>
      <select id="map-unit"></select>
      <button id="map-profile-link" type="button" class="gx-profile" hidden>Country profile</button>
    </div>
    <div class="grp gx-ctl gx-style">
      <h2 id="map-style-heading">Map style</h2>
      <div id="map-style-box" class="map-style-box"></div>
    </div>
""", """    <div id="map-grouping-control" class="grp gx-ctl" hidden>
      <h2>Regions</h2>
      <label for="map-grouping">Grouping</label>
      <select id="map-grouping">
        <option>UN Region</option><option>UN Subregion</option><option>UN Intermediate region</option>
        <option>OECD region</option><option>World Bank region</option><option>Income category</option><option>World</option>
      </select>
    </div>
    <div class="grp gx-ctl gx-style">
      <h2 id="map-style-heading">Map style</h2>
      <div id="map-style-box" class="map-style-box"></div>
      <button id="map-profile-link" type="button" class="gx-profile" hidden>Country profile</button>
    </div>
""")
html = rep(html, "Output and Unit say what the colours show, and Detail shows regions, countries or a country's municipalities. Click a place to fly to it and open its card, or use Go to, Search (the magnifying glass) or the trail above the globe. Map style, in the panel, draws the values as coloured areas, circles, pies or the two-variable map.",
           "Map style, in the panel, draws the values as coloured areas, circles, pies or two measures, each with its own choices, and Detail shows regions, countries or a country's municipalities. Click a place to fly to it and open its card, or use Search (the magnifying glass, which opens on every country A to Z) or the trail above the globe.")
assert 'map-place' not in html and 'Go to' not in html
css += """/* ---------- 6 Dec 2026: Map style tiles and each style's own choices, on the globe's dark panel ---------- */
.panel>.grp[hidden]+.grp{border-top:0;padding-top:0}
.gx-style .map-style-tile{margin:0;background:rgba(255,255,255,.04);border-color:#5b6d82;color:#fff;font-size:13px}
.gx-style .map-style-tile:hover{border-color:#9fb2c7}
.gx-style .map-style-tile.is-on{border-color:#fff;box-shadow:0 2px 0 #fff;background:rgba(255,255,255,.1)}
.gx-style .map-style-tile:has(input:focus-visible){outline-color:var(--lblue)}
.gx-style .map-style-panel{background:rgba(255,255,255,.04);border-color:#3b4d63}
.gx-style .map-style-field>label{margin:0;color:#fff;font-weight:600}
.gx-style .map-style-swap{background:transparent;color:#fff;border-color:#9fb2c7}
.gx-style .map-style-swap:hover{background:rgba(255,255,255,.1)}
.gx-style .map-style-size{margin:0}
"""
# ---------- 6 Dec 2026: Angeliki's litter credit only while her litter drawings are on the globe ----------
# Her credit goes beneath her graphics, so it shows only while Debris (the litter) is switched on (Ed, 6 Dec 2026).
html = rep(html, '    <p class="art-credit gx-credit" data-art-credit="Litter illustrations"></p>\n',
           '    <p class="art-credit gx-credit" id="gx-litter-credit" data-art-credit="Litter illustrations" hidden></p>\n')
js = rep(js, "$('o-litter').onchange = e => { S.litter = e.target.checked; if (!S.litter) BURST.clear(); api && api.refresh('litter'); };",
         "$('o-litter').onchange = e => { S.litter = e.target.checked; $('gx-litter-credit').hidden = !S.litter; if (!S.litter) BURST.clear(); api && api.refresh('litter'); };")
# ---------- 6 Dec 2026: no year by the title, the site's credit bar as the footer, Globe after Maps ----------
# The year is in the footer, so not beside the title (Ed: "remove 2020 from the title as it's already below"). The footer
# is the explorer's credit bar (foot.js renderBar: release, results for 2020, licence, credits, Please cite as, Share this
# page; its rules come over in globe-maps.css). In the menu, Globe comes straight after Maps, as on every page.
html = rep(html, '      <span id="map-edition" class="plot-edition"></span>\n', '')
html = rep(html, '''<footer class="foot gut">
  <span>SPOT MFA V1.4.1-G-0426, results for 2020, CC BY 4.0</span>
  <a href="/credits">Credits and sources</a>
</footer>''', '<footer class="app-foot" data-app-foot aria-label="Credits and sharing"></footer>')
css = rep(css, '.foot{background:#fff;border-top:1px solid var(--line);padding-block:16px;font-size:13px;color:var(--muted);display:flex;flex-wrap:wrap;gap:6px 22px}\n.foot a{color:var(--ink)}\n', '')
css = rep(css, '.art-credit+.art-credit{margin-top:-4px}\n.foot a{color:inherit}\n', '.art-credit+.art-credit{margin-top:-4px}\n')
css += '.app-foot{padding-inline:max(3vw,16px)}\n'
html = rep(html, '    <a href="/#data">Data</a>\n    <a href="/globe" aria-current="page">Globe</a>\n', '    <a href="/#data">Data</a>\n')
html = rep(html, '    <a href="/#maps">Maps</a>\n', '    <a href="/#maps">Maps</a>\n    <a href="/globe" aria-current="page">Globe</a>\n')
# the animated Methods figure (How it works, a trial page) ends the menu, 6 Dec 2026
html = rep(html, '    <a href="/#data">Data</a>\n  </nav>', '    <a href="/#data">Data</a>\n    <a href="/methods">How it works</a>\n  </nav>')
# ---------- 6 Dec 2026: the Save bar at the foot of the globe, with More options ----------
# Ed: "put the save chart controls at the bottom, along with some options to personalise, different formats and sizes,
# download a csv or excel". save.js puts the bar under the key (Save PNG SVG, Data CSV Excel, More options, Share);
# More options is the Save and download panel (savepanel.js), and data files are built by download.js. When comparing,
# the cards' bar goes under the cards.
html = rep(html, '<script src="/static/share.js" defer></script>\n', '<script src="/static/share.js" defer></script>\n<script src="/static/download.js" defer></script>\n<script src="/static/savepanel.js" defer></script>\n')
html = rep(html, """        <span id="map-compare-save" class="cmp-grid-save"></span>
        <button type="button" id="map-compare-tab" class="plain-button" data-cmp-tab>Open in the Compare tab</button>
      </div>
    </div>
    <div id="map-compare-cards" class="cmp-cards"></div>
""", """        <button type="button" id="map-compare-tab" class="plain-button" data-cmp-tab>Open in the Compare tab</button>
      </div>
    </div>
    <div id="map-compare-cards" class="cmp-cards"></div>
    <div id="map-compare-save" class="cmp-grid-save"></div>
""")
css += """/* the Save bar at the foot of the key, on the key's white */
.gx-key .spot-bar{margin:0;padding:6px 14px 8px;background:var(--white,#fff);border-top:1px solid #e1e8ef;color:var(--ink)}
.gx-key .spot-bar:has(+ .map-attribution:not(:empty)){padding-bottom:4px}
/* a saved globe's key (save.js keyLook): a dark glass panel on Space, a pale one on white, an outline when transparent */
.gx-key[data-look]{box-shadow:none}
.gx-key[data-look] .map-legend{border:0;border-radius:0;background:transparent}
.gx-key[data-look=dark]{background:rgba(10,22,42,.78);border:1px solid rgba(178,200,226,.3)}
.gx-key[data-look=light]{background:#f2f5f8;border:1px solid #dbe3ec}
.gx-key[data-look=clear]{background:transparent;border:1px solid rgba(22,39,58,.25)}
"""
css += '/* the menu gained How it works (6 Dec 2026): tighten it between 1200 and 1400px so it still fits on one row */\n@media(min-width:1201px) and (max-width:1400px){.mast{gap:16px}.tabs a,.ident a{padding:0 10px}.mast>.trial-link~.ident{margin-left:-10px}}\n@media(min-width:1201px) and (max-width:1280px){.mast{gap:10px}.tabs a,.ident a{padding:0 8px}.mast>.trial-link{padding:0 8px}.mast>.trial-link~.ident{margin-left:-8px}}\n'
# ---------- 6 Dec 2026 (evening): the Maps tab's own page, with the globe in the map's place ----------
# Ed: "the two pages should look the same, the main difference is one has a flat map and the other a globe", so moving
# from one to the other is like the map changing form. The page is now the Maps tab's markup with the Maps tab's own
# stylesheets (styles.css and site.css, in place of globe-maps.css): the same menu, the left pane with Map style and
# Definitions and methods, the title with Compare places, Detail, the trail and Reset, the tools down the right of the
# map frame, the key along the foot of the frame and the Save bar beneath it. The frame holds the globe on black, starry
# space. The notes under the globe, the line about what faces you and the Pause button and zoom readout beside the key
# have gone (Ed crossed them out); Pause is a tool at the foot of the tools column.
INDEX = (REPO / 'web' / 'index.html').read_text(encoding='utf-8')
import re  # noqa: E402

# the menu: the explorer's own, with links in place of its tabs (Globe after Maps, How it works last), the same Cite and
# Methods (dialogs, as on the explorer: foot.js opens them) and the trial homepage link
head = cut(INDEX, '<header class="app-header">', '</header>')
tabs = [t for t in re.findall(r'data-app-tab="([a-z]+)">([^<]+)</button>', head) if t[0] != 'globe']
assert [t for t, _ in tabs] == ['maps', 'country', 'compare', 'relationships', 'data'], tabs
# (7 Dec 2026: the tabs keep their keys, but the address uses their names, as app.js's HASH: Charts is /#charts and
# Compare, the scatter that was Relationships, /#compare)
TAB_HASH = {'compare': 'charts', 'relationships': 'compare'}
links = [('/#maps', 'Maps'), ('/globe', 'Globe'), ('/map-globe', 'Map + globe <span class="tab-trial">trial</span>')] + [('/#' + TAB_HASH.get(t, t), name) for t, name in tabs[1:]] + [('/methods', 'How it works')]
nav = ('  <div class="app-navrow">\n  <nav class="app-tabs" aria-label="Views">\n'
       + ''.join(f'    <a class="app-tablink" href="{h}"{" aria-current=\"page\"" if h == "/globe" else ""}>{n}</a>\n' for h, n in links)
       + '  </nav>\n  </div>\n')
head = rep(head, cut(head, '  <div class="app-navrow">', '  </div>\n  <div class="app-identity">'), nav + '  <div class="app-identity">')
assert 'role="tab' not in head and 'data-app-tab' not in head
# the left pane, the title row and Detail with Reset: the Maps tab's own, word for word but for the globe's names
pane = cut(INDEX, '    <aside class="analysis-controls map-controls" aria-label="Map choices">', '    </aside>')
pane = re.sub(r'\n *<!--.*?-->', '', pane, flags=re.S)
pane = rep(pane, '<aside class="analysis-controls map-controls" aria-label="Map choices">', '<aside class="analysis-controls map-controls" id="panel" aria-label="Globe choices">')
title = cut(INDEX, '      <div class="plot-heading">', '      <div id="map-status" class="map-status" role="status" aria-live="polite">Loading map…</div>')
title = rep(title, 'Reset map</button>', 'Reset globe</button>')
title = rep(title, '<div id="map-status" class="map-status" role="status" aria-live="polite">Loading map…</div>', '<div id="map-status" class="map-status" role="status" aria-live="polite"></div>')
# what the frame holds: the globe, then over it the Maps tab's tools (with Pause), Search and Layers, the prompt and the
# popup; the key and its credits along the foot
tools = cut(html, '    <div class="map-tools" role="toolbar" aria-label="Globe tools" aria-orientation="vertical">', '    </div>\n    <div id="map-search-panel"')[:-len('\n    <div id="map-search-panel"')]
tools = rep(tools, """      <button id="map-reset" type="button" class="map-tool" aria-label="Show the whole world" title="Whole world">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c-3 3.2-3 13.8 0 17M12 3.5c3 3.2 3 13.8 0 17"/></svg>
      </button>
""", """      <button id="map-reset" type="button" class="map-tool" aria-label="Show the whole world" title="Whole world">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c-3 3.2-3 13.8 0 17M12 3.5c3 3.2 3 13.8 0 17"/></svg>
      </button>
      <span class="map-tool-gap" aria-hidden="true"></span>
      <button id="g-pause" type="button" class="map-tool gx-pause" aria-pressed="false" aria-label="Pause the globe" title="Pause">
        <svg class="ic-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6v12M15 6v12"/></svg>
        <svg class="ic-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>
      </button>
""")
# Full screen (Ed, 6 Dec 2026: "I haven't managed to make the full screen work on any device"): the four corners were
# Zoom to the selected place, which now has a target for its icon, and Full screen is the last tool, after Pause; both
# buttons are the Maps tab's own (index.html), and map.js fullView works them (wired by globe-explore.js)
own = lambda tool: re.sub(r'\n {4}', '\n', cut(INDEX, f'<button id="{tool}"', '</button>'))
tools = rep(tools, cut(tools, '<button id="map-fit"', '</button>'), own('map-fit'))
tools = rep(tools, '<svg class="ic-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>\n      </button>\n',
            '<svg class="ic-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>\n      </button>\n      ' + own('map-full') + '\n')
panels = cut(html, '    <div id="map-search-panel"', '      </div>\n    </div>\n    <p id="map-prompt"')[:-len('\n    <p id="map-prompt"')]
canvas = cut(html, '    <canvas id="globe-cv"', '></canvas>')
grid = cut(html, '  <section id="map-compare-grid"', '  </section>')
grid = '\n'.join(('  ' + line) if line else line for line in grid.split('\n'))
ind = lambda t: '\n'.join(('  ' + line) if line else line for line in t.split('\n'))
dialogs = cut(INDEX, '<dialog id="cite-dialog"', '</dialog>') + '\n\n' + cut(INDEX, '<dialog id="methods-dialog"', '</dialog>')
body = f"""<body class="globe-page">
<a class="skip-link" href="#app-main">Skip to content</a>
{head}

<main id="app-main" class="app-main">
<section class="app-tab-panel" aria-label="Globe">
  <div class="analysis-card map-workspace">
{pane}

    <div class="analysis-view map-main" id="atlas">
{title}
      <div class="map-stage globe-frame" id="globe-frame">
        <div class="gstage" id="gstage">
  {ind(canvas)}
          <canvas class="gx-marks" id="gx-marks" aria-hidden="true"></canvas>
          <div class="glabels" id="glabels"></div>
          <div class="tip" id="tip" hidden></div>
          <div class="card" id="card" hidden role="dialog" aria-label="Details"></div>
          <p class="stage-msg" id="globe-msg">Loading the globe…</p>
        </div>
{ind(tools)}
{ind(panels)}
        <p id="map-prompt" class="map-prompt" hidden></p>
        <div id="map-popup" class="map-popup" hidden></div>
        <div class="gx-key" id="gx-key">
          <div id="map-compare-tray" class="cmp-tray" role="region" aria-label="Places to compare" hidden></div>
          <div id="map-legend" class="map-legend"></div>
          <p id="map-attribution-line" class="map-attribution"></p>
          <p class="art-credit gx-credit" id="gx-litter-credit" data-art-credit="Litter illustrations" hidden></p>
        </div>
      </div>
{grid}
      <p class="sr-only" id="map-live" aria-live="polite"></p>
    </div>
  </div>
</section>
</main>
<footer class="site-foot"></footer>

<!-- Cite and Methods, as on the explorer -->
{dialogs}

<canvas id="burst" aria-hidden="true"></canvas>
</body>
</html>
"""
html = html[:html.index('<body>')] + body
html = rep(html, '<link rel="stylesheet" href="/static/globe-maps.css">\n<link rel="stylesheet" href="/static/globe.css">\n',
           '<link rel="stylesheet" href="/static/styles.css">\n<link rel="stylesheet" href="/static/site.css">\n<link rel="stylesheet" href="/static/foot.css">\n<link rel="stylesheet" href="/static/globe.css">\n')
for gone in ('About the globe', 'class="facing"', 'id="zoomv"', 'class="gtool"', 'class="mast', 'gx-head', 'class="notes', 'globe-maps.css'):
    assert gone not in html, gone
# the script: Pause is a tool (pressed while paused), nothing says what faces you, and there is no zoom readout
js = rep(js, "      zoom: z => { $('zoomv').textContent = z.toFixed(1) + 'x'; curZoom = z; facZoom(); if (EX) EX.zoomed(); },", "      zoom: z => { curZoom = z; facZoom(); if (EX) EX.zoomed(); },")
js = rep(js, "const facingEl = $('facing'), tip = $('tip'), card = $('card');", "// nothing on the page says what faces you now (Ed, 6 Dec 2026): the line is written off the page\nconst facingEl = document.createElement('p'), tip = $('tip'), card = $('card');")
js = rep(js, "paused: () => pauseBtn.textContent === 'Play',", "paused: () => pauseBtn.getAttribute('aria-pressed') === 'true',")
js = rep(js, """pauseBtn.onclick = () => { if (!api) return; const p = api.pause(); pauseBtn.textContent = p ? 'Play' : 'Pause'; };
if (matchMedia('(prefers-reduced-motion: reduce)').matches) pauseBtn.textContent = 'Play';""", """const showPaused = p => { pauseBtn.setAttribute('aria-pressed', String(p)); pauseBtn.title = p ? 'Play' : 'Pause'; pauseBtn.setAttribute('aria-label', p ? 'Set the globe going again' : 'Pause the globe'); };
pauseBtn.onclick = () => { if (!api) return; showPaused(api.pause()); };
if (matchMedia('(prefers-reduced-motion: reduce)').matches) showPaused(true);""")
assert "'zoomv'" not in js and "$('facing')" not in js
# the stars: a little brighter, more of them, twinkling and now and then glinting (Ed: "make the stars a little bit brighter
# and maybe more twinkly"; globe-core.js o.stars)
js = rep(js, "zoom: {min: 0.7, max: 50, wheel: 'always'}, spriteZoom: 0.5,", "zoom: {min: 0.7, max: 50, wheel: 'always'}, stars: {gain: 1.8, twinkle: 1, size: 1.35, more: 4}, spriteZoom: 0.5,")
# the sea: the Maps tab's (styles.css --sea), so the flat map and the globe are one sea (Ed, 6 Dec 2026: "the sea is a
# different colour on each map"); the globe darkens it a little towards the poles and edges its coasts in a paler line
# (globe-core.js o.sea). Change --sea and these together.
GLOBE_SEA = {'open': '#72a0cf', 'mid': '#6493c4', 'pole': '#4d7cad', 'shore': 'rgba(196,218,240,.45)', 'lake': '#72a0cf'}
_sea = re.search(r'--sea:(#[0-9a-f]{6})', (REPO / 'web' / 'styles.css').read_text(encoding='utf-8')).group(1)
assert GLOBE_SEA['open'] == GLOBE_SEA['lake'] == _sea, ('the globe sea differs from the Maps tab sea', _sea)
_sea_js = '{' + ', '.join(f"{k}: '{v}'" for k, v in GLOBE_SEA.items()) + '}'
js = rep(js, "stars: {gain: 1.8, twinkle: 1, size: 1.35, more: 4}, spriteZoom: 0.5,", "stars: {gain: 1.8, twinkle: 1, size: 1.35, more: 4}, sea: " + _sea_js + ", spriteZoom: 0.5,")
# relief as on the Maps tab (Ed, 6 Dec 2026: "In the globe, the oceans don't have relief and on the flat map we have the
# opportunity to control relief intensity"): one grey picture shades the land and the sea floor the way relief.js does
# (tools/make_globe_relief.py; sea.jpg, a blurred depth tone, has gone), and the look's strength slider is the Maps tab's:
# Relief strength for Relief, Colour strength over Satellite and Night (how strongly the colours lie over the picture, as
# over the flat map's Satellite), none for Painted. Each look starts at its own strength, as on the Maps tab.
html = rep(html, '<link rel="preload" href="/static/assets/globe/looks/sea.jpg" as="image">\n', '')
# (a WebP picture: the sea floor makes it far busier than the land-only relief.jpg was, and WebP keeps it near a megabyte)
html = rep(html, '<link rel="preload" href="/static/assets/globe/looks/relief.jpg" as="image">', '<link rel="preload" href="/static/assets/globe/looks/relief.webp" as="image">')
html = rep(html, '<button type="button" data-v="night">Night</button></div>\n',
           '<button type="button" data-v="night">Night</button></div>\n'
           '          <label class="map-look-strength" for="g-strength"><span id="g-strength-label">Relief strength</span>'
           '<input type="range" id="g-strength" min="0" max="1" step=".05" value=".85"></label>\n')
js = rep(js, """const LOOKS = {
  painted: () => Promise.resolve(null),
  relief: () => Promise.all([loadImg('/static/assets/globe/looks/relief.jpg'), loadImg('/static/assets/globe/looks/sea.jpg')]).then(([relief, sea]) => ({relief, sea, reliefK: 0.85, seaK: 0.9})),
  satellite: () => loadImg('/static/assets/globe/looks/satellite.jpg').then(image => ({image, overlay: 0.62,""", """// each look's strength: Relief strength, or the Colour strength over a picture (the Maps tab's defaults); the slider sets it
const STRENGTH = {relief: 0.85, satellite: 0.62, night: 0.45};
let strength = null;
const lookK = () => strength != null ? strength : STRENGTH[S.look];
const LOOKS = {
  painted: () => Promise.resolve(null),
  // land and sea floor in one picture, as the Maps tab's relief (tools/make_globe_relief.py)
  relief: () => loadImg('/static/assets/globe/looks/relief.webp').then(relief => ({relief, sea: relief, reliefK: lookK(), seaK: lookK()})),
  satellite: () => loadImg('/static/assets/globe/looks/satellite.jpg').then(image => ({image, overlay: lookK(),""")
js = rep(js, "night: () => loadImg('/static/assets/globe/looks/night.jpg').then(image => ({image, overlay: 0.45,",
         "night: () => loadImg('/static/assets/globe/looks/night.jpg').then(image => ({image, overlay: lookK(),")
js = rep(js, """const segHooks = {
  look: () => applyLook(),""", """// the strength slider, as the Maps tab's: hidden for Painted, named for the look, back to the look's own strength on a change
const strengthIn = $('g-strength'), strengthBox = strengthIn.closest('.map-look-strength');
function strengthControl() {
  const v = lookK() ?? 1;
  strengthBox.hidden = S.look === 'painted';
  $('g-strength-label').textContent = S.look === 'relief' ? 'Relief strength' : 'Colour strength';
  strengthIn.value = String(v); strengthIn.setAttribute('aria-valuetext', Math.round(v * 100) + '%');
}
// the globe's picture is painted again for a new strength: once the slider rests a moment, and when it is let go
let strengthTimer = 0;
strengthIn.addEventListener('input', () => { strength = +strengthIn.value; strengthControl(); clearTimeout(strengthTimer); strengthTimer = setTimeout(applyLook, 120); });
strengthIn.addEventListener('change', () => { clearTimeout(strengthTimer); applyLook(); });
strengthControl();
const segHooks = {
  look: () => { strength = null; strengthControl(); applyLook(); },""")
# ---------- 7 Dec 2026: Relationships is now Compare, and Compare is Charts (Ed) ----------
# The menu and Methods come from the explorer's page (above); the compare cards' link to the tab of places side by side
# names it and goes to /?places=A,B#charts (globe-explore.js).
html = rep(html, 'data-cmp-tab>Open in the Compare tab</button>', 'data-cmp-tab>Open in the Charts tab</button>')
# ---------- 16 Dec 2026: the same script in the Map + globe trial, where the flat map rolls up into it (Ed) ----------
# Ed: "build that map globe flattening feature ... retain all the functionality and everything from the map and the globe,
# but make them able to merge seamlessly from one to the other", then "add it as another tab until we are sure it's
# working". On the trial page (map-globe.html) the globe lives in the Maps tab's frame beside the flat map: mapglobe.js loads
# this script the first time the globe is wanted, hands it the map's settings (window.SPOTGlobeHost), and the two take turns
# answering the tab's controls; there the script finds the tab's own controls (lakes and rivers is the map's switch, the
# globe's look buttons those in the Layers panel). With no host, on this page, it runs as before.
H = 'window.SPOTGlobeHost'
js = rep(js, "const S = {fire: false, fstyle: 'blaze', smoke: 'grey', litter: false, amount: 'lively', shade: 'off', mstyle: 'draw', fireI: 50, litI: 50, water: true, look: 'relief', muni: true, mshow: 'areas'};\n",
         "const S = {fire: false, fstyle: 'blaze', smoke: 'grey', litter: false, amount: 'lively', shade: 'off', mstyle: 'draw', fireI: 50, litI: 50, water: true, look: 'relief', muni: true, mshow: 'areas'};\n"
         f"// the Maps tab hands over its look and switches (mapglobe.js), and says when the globe is on show\nconst HOST = {H} || null, onShow = () => !HOST || HOST.live();\nif (HOST) {{ S.look = HOST.look || S.look; S.water = HOST.water !== false; }}\n")
js = rep(js, "$('o-water').onchange = e => { S.water = e.target.checked; api && api.refresh('water'); if (EX) EX.setWater(S.water); };",
         "const waterIn = $('o-water') || $('map-water-toggle');\nwaterIn.addEventListener('change', e => { if (!onShow()) return; S.water = e.target.checked; api && api.refresh('water'); if (EX) EX.setWater(S.water); });")
js = rep(js, "let strength = null;\n", "let strength = HOST && HOST.strength != null ? HOST.strength : null;\n")
js = rep(js, "document.querySelectorAll('.seg, .map-look-seg[data-k]').forEach(g => {", "document.querySelectorAll('.gx-layers .seg, .map-look-seg[data-k]').forEach(g => {")
js = rep(js, "  if (wide()) {\n    const pr = $('panel').getBoundingClientRect()", "  if (wide() && $('panel')) {\n    const pr = $('panel').getBoundingClientRect()")
js = rep(js, "    try { EX = SPOTGlobeExplore.create({api, geo, meta, water: S.water, look: () => S.look,",
         "    try { EX = SPOTGlobeExplore.create({api, geo, meta, water: S.water, look: () => S.look, live: HOST && HOST.live, initial: HOST && HOST.state, onProfile: HOST && HOST.onProfile, onCompare: HOST && HOST.onCompare,")
js = rep(js, "onWater: b => { S.water = b; $('o-water').checked = b; api.refresh('water'); }}); }",
         "onWater: b => { S.water = b; waterIn.checked = b; api.refresh('water'); }}); }")
js = rep(js, "  if (S.look !== 'painted' && !preLook) applyLook();\n",
         "  if (S.look !== 'painted' && !preLook) applyLook();\n"
         "  // for the Maps tab (mapglobe.js): the globe, its controls, and its look and switches to set as the map hands over\n"
         "  if (HOST) HOST.ready({api, EX, S,\n"
         "    look: () => ({look: S.look, strength}),\n"
         "    setLook(look, k) { if (LOOKS[look]) S.look = look; strength = k != null ? k : null; document.querySelectorAll('.map-look-seg[data-k=look] button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === S.look))); strengthControl(); return applyLook(); },\n"
         "    setWater(b) { if (S.water === !!b) return; S.water = !!b; waterIn.checked = S.water; api.refresh('water'); if (EX) EX.setWater(S.water); },\n"
         "    pause: p => { showPaused(api.pause(p)); },\n"
         "    closeCard});\n")
js = rep(js, "addEventListener('keydown', e => { if (e.key === 'Escape' && !card.hidden) closeCard(); });",
         "addEventListener('keydown', e => { if (e.key === 'Escape' && !card.hidden && onShow()) closeCard(); });")
js = rep(js, "}).catch(err => { $('globe-msg').textContent = 'The data files did not load (' + err.message + ').'; });",
         "}).catch(err => { $('globe-msg').textContent = 'The data files did not load (' + err.message + ').'; if (HOST) HOST.failed(err); });")
# the look as it lands, so the Maps tab can wait for it before the globe's picture is taken
js = rep(js, "function applyLook() { if (!api) return; const k = S.look, n = ++lookSeq; LOOKS[k]().then(", "function applyLook() { if (!api) return Promise.resolve(); const k = S.look, n = ++lookSeq; return LOOKS[k]().then(")
assert "$('o-water')." not in js
# the styles: the Maps tab's own do the page; these are the globe's own parts only (tools/globe_page.css)
css = (REPO / 'tools' / 'globe_page.css').read_text(encoding='utf-8')
(REPO / 'web' / 'globe.html').write_text(html, encoding='utf-8')
(REPO / 'web' / 'globe.css').write_text(css, encoding='utf-8')
(REPO / 'web' / 'globe.js').write_text(js, encoding='utf-8')
print('ok', len(html), len(css), len(js))
