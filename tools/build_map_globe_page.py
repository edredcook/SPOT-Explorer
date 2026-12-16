"""Builds web/map-globe.html, the Map + globe trial page (Ed, 16 Dec 2026), from the site's own page web/index.html.

The trial page is the explorer with its Maps tab joined to the globe: the map rolls up into the globe and flattens back
(web/mapglobe.js and web/globe-morph.js), and every control of the Maps tab works on both. The site's Maps tab and the
Globe page (/globe) stay as they are until the trial is shown to work ("instead of replacing the two existing tabs,
could you add it as another tab until we are sure it's working"). The globe itself is web/globe.js, built by
tools/build_globe_explorer.py, which runs on its own page and here.

Run from the repository's root after changing web/index.html:  python3 tools/build_map_globe_page.py
Change this tool or index.html, not web/map-globe.html.
"""
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / 'web' / 'index.html', ROOT / 'web' / 'map-globe.html'


def rep(s, old, new):
    """Replaces old, which must be in the page exactly once, so a change to index.html stops the build loudly."""
    if s.count(old) != 1:
        sys.exit(f'build_map_globe_page: expected one {old[:70]!r} in index.html, found {s.count(old)}')
    return s.replace(old, new)


# The globe in the map's frame: its canvas, the marks and names drawn over it, the tip and the place card; then the
# canvas the bend is drawn on (web/globe-morph.js) while one turns into the other.
GSTAGE = '''\
        <!-- The globe (globe.js, loaded the first time it is wanted): the same place and settings as the map, rolled up (mapglobe.js) -->
        <div class="gstage" id="gstage">
          <canvas id="globe-cv" tabindex="0" aria-label="Turning globe of SPOT's 2020 results, coloured like the Maps tab. Click a place to go to it and open its card; use Search to find a place by name. Drag or use the arrow keys to turn it, scroll or press plus and minus to zoom."></canvas>
          <canvas class="gx-marks" id="gx-marks" aria-hidden="true"></canvas>
          <div class="glabels" id="glabels"></div>
          <div class="tip" id="tip" hidden></div>
          <div class="card" id="card" hidden role="dialog" aria-label="Details"></div>
          <p class="stage-msg" id="globe-msg">Loading the globe…</p>
        </div>
        <canvas class="map-morph" id="map-morph" aria-hidden="true" hidden></canvas>
'''

# Roll up into a globe / Flatten into a map, at the top of the map tools
MORPH_TOOL = '''\
          <button id="map-morph-toggle" type="button" class="map-tool map-morph-tool" aria-label="Roll the map up into a globe" title="Roll up into a globe">
            <svg class="ic-globe" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c-3 3.2-3 13.8 0 17M12 3.5c3 3.2 3 13.8 0 17"/></svg>
            <svg class="ic-flat" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6.5l5.5-2 7 2 5.5-2v13l-5.5 2-7-2-5.5 2z"/><path d="M8.5 4.5v13M15.5 6.5v13"/></svg>
          </button>
          <span class="map-tool-gap" aria-hidden="true"></span>
'''

# the globe's Pause, beside Full screen
PAUSE = '''\
          <button id="g-pause" type="button" class="map-tool gx-pause" data-only="globe" aria-pressed="false" aria-label="Pause the globe" title="Pause">
            <svg class="ic-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6v12M15 6v12"/></svg>
            <svg class="ic-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>
          </button>
'''

# the globe's own looks, beside the map's
GLOBE_LOOK = '''\
            <section class="map-look-group" data-only="globe">
              <h2 class="map-look-heading">Globe look</h2>
              <div class="map-look-seg" data-k="look" role="group" aria-label="Globe look"><button type="button" data-v="painted">Painted</button><button type="button" data-v="relief">Relief</button><button type="button" data-v="satellite">Satellite</button><button type="button" data-v="night">Night</button></div>
            <label class="map-look-strength" for="g-strength"><span id="g-strength-label">Relief strength</span><input type="range" id="g-strength" min="0" max="1" step=".05" value=".85"></label>
            </section>
'''

# the globe's fires and litter, above the switches both share
FIRE_LITTER = '''\
              <label class="map-layer" data-only="globe" style="--c:#E4572E"><svg class="map-layer-ic" viewBox="0 0 30 30" aria-hidden="true"><path d="M15 3c1.7 5.2 8 8.4 8 15.3A8 8 0 0 1 7 18.3c0-3.4 1.8-5.8 3.7-7.6.2 2.5 1.4 3.9 2.8 4.5C13 11.4 13.9 7.2 15 3Z" fill="#F8941C"/><path d="M15 14.4c1 2.3 4.1 3.7 4.1 6.9a4.1 4.1 0 0 1-8.2 0c0-1.8 1-3 2-3.9.3 1.1.9 1.8 1.6 2.1-.2-2 .1-3.6.5-5.1Z" fill="#F3CE2F"/></svg><span class="map-layer-name">Open burning<small id="fire-note">One small fire for every 75,000 t burned</small></span><input type="checkbox" role="switch" id="o-fire"><span class="map-switch" aria-hidden="true"></span></label>
              <label class="map-layer" data-only="globe" style="--c:#698DBF"><svg class="map-layer-ic" viewBox="0 0 30 30" aria-hidden="true"><path d="M12 4h6v3.4l2.3 3.4V25a2.3 2.3 0 0 1-2.3 2.3h-6A2.3 2.3 0 0 1 9.7 25V10.8L12 7.4Z" fill="#b9dcf0" stroke="#fff" stroke-width="1.3"/><rect x="11.4" y="2.4" width="7.2" height="3" rx="1" fill="#3f6bb5"/><rect x="9.9" y="15" width="10.2" height="4.6" fill="#fff"/></svg><span class="map-layer-name">Debris<small>Litter turning up on land and spilling into the sea</small></span><input type="checkbox" role="switch" id="o-litter"><span class="map-switch" aria-hidden="true"></span></label>
'''

# the globe's street map switch and the fire, smoke and litter styles, after the switches both share
STREET_FX = '''\
              <label class="map-layer" data-only="globe" style="--c:#a7b4c2"><svg class="map-layer-ic" viewBox="0 0 30 30" aria-hidden="true"><rect x="4" y="5" width="22" height="20" rx="3" fill="#dcdcd8"/><path d="M4 19 26 9M11 5l6 20" stroke="#fff" stroke-width="2.6"/></svg><span class="map-layer-name">Street map<small>Esri’s roads over the colours, more as you zoom in</small></span><input type="checkbox" role="switch" id="map-basemap-toggle"><span class="map-switch" aria-hidden="true"></span></label>
              <details class="fx" data-only="globe">
                <summary>Fire, smoke and litter style</summary>
                <div class="fx-in">
                  <label for="o-fstyle"><span>Fire</span><select id="o-fstyle"></select></label>
                  <label class="rng" for="o-fi"><span>Fire intensity</span><input type="range" id="o-fi" min="0" max="100" step="1" value="50"><output id="o-fi-v" for="o-fi">&times;1</output></label>
                  <label for="o-smoke"><span>Smoke</span><select id="o-smoke"></select></label>
                  <label class="rng" for="o-li"><span>Litter intensity</span><input type="range" id="o-li" min="0" max="100" step="1" value="50"><output id="o-li-v" for="o-li">&times;1</output></label>
                  <div class="seg" data-k="amount" role="group" aria-label="Amount of motion"><span>Motion</span><button type="button" data-v="calm">Calm</button><button type="button" data-v="lively">Lively</button></div>
                </div>
              </details>
'''


def build(html):
    # the head: a trial page, kept out of search engines, with the globe's styles and the scripts that join the two
    html = rep(html, '<title>SPOT Explorer</title>\n',
               '<title>Map + globe (trial) · SPOT Explorer</title>\n<meta name="robots" content="noindex">\n')
    html = rep(html, '<link rel="stylesheet" href="/static/foot.css">\n',
               '<link rel="stylesheet" href="/static/foot.css">\n<link rel="stylesheet" href="/static/mapglobe.css">\n')
    html = rep(html, '<script src="/static/map.js" defer></script>\n',
               '<script src="/static/map.js" defer></script>\n<script src="/static/globe-morph.js" defer></script>\n'
               '<script src="/static/mapglobe.js" defer></script>\n')

    # the menu: this page's Maps tab is the trial's; the site's Maps tab and Globe page come before it
    html = rep(html, 'data-app-tab="maps">Maps</button>', 'data-app-tab="maps">Map + globe <span class="tab-trial">trial</span></button>')
    html = rep(html, '  <a class="app-tablink" href="/globe">Globe</a>\n', '')
    trial = html[html.index('  <a class="app-tablink" href="/map-globe"'):]
    html = rep(html, trial[:trial.index('</a>\n') + 5],
               '  <a class="app-tablink app-tablink-first" href="/#maps">Maps</a>\n'
               '  <a class="app-tablink app-tablink-first" href="/globe">Globe</a>\n')

    # the Maps tab: #atlas says which of the two shows (data-view=map|globe)
    html = rep(html, '<div class="analysis-view map-main">', '<div class="analysis-view map-main" id="atlas" data-view="map">')
    html = rep(html, '</svg>Reset map</button>', '</svg>Reset <span data-only="map">map</span><span data-only="globe">globe</span></button>')
    html = rep(html, '        <div id="map-compare-tray"', GSTAGE + '        <div id="map-compare-tray"')
    html = rep(html, '          <button id="map-tool-search"', MORPH_TOOL + '          <button id="map-tool-search"')
    html = rep(html, '          <button id="map-full"', PAUSE + '          <button id="map-full"')

    # Layers: one panel, each part shown with the map, the globe or both
    html = rep(html, 'class="map-popover map-layers-panel" role="dialog"', 'class="map-popover map-layers-panel gx-layers" role="dialog"')
    html = rep(html, '            <section class="map-look-group">\n              <h2 class="map-look-heading">Map look</h2>',
               '            <section class="map-look-group" data-only="map">\n              <h2 class="map-look-heading">Map look</h2>')
    html = rep(html, '            <section class="map-look-group">\n              <h2 class="map-look-heading">On the map</h2>\n',
               GLOBE_LOOK + '            <section class="map-look-group">\n              <h2 class="map-look-heading">'
               '<span data-only="map">On the map</span><span data-only="globe">On the globe</span></h2>\n' + FIRE_LITTER)
    water = html[html.index('id="map-water-toggle"'):]
    water = water[:water.index('</label>\n') + 9]
    html = rep(html, water, water + STREET_FX)

    # the key, and the litter drawings' credit while Debris shows
    html = rep(html, '        <div id="map-legend" class="map-legend"></div>\n        <p id="map-attribution-line" class="map-attribution"></p>\n',
               '        <div class="gx-key" id="gx-key">\n          <div id="map-legend" class="map-legend"></div>\n'
               '          <p id="map-attribution-line" class="map-attribution"></p>\n'
               '          <p class="art-credit gx-credit" id="gx-litter-credit" data-art-credit="Litter illustrations" hidden></p>\n'
               '        </div>\n')
    html = rep(html, 'data-cmp-back>← Back to map</button>', 'data-cmp-back>← Back to <span data-only="map">map</span><span data-only="globe">globe</span></button>')

    # the alien visitors' burst (globe-aliens.js) draws over the whole page
    html = rep(html, '</body>\n', '\n<canvas id="burst" aria-hidden="true"></canvas>\n</body>\n')
    return html


if __name__ == '__main__':
    out = build(SRC.read_text(encoding='utf-8'))
    OUT.write_text(out, encoding='utf-8')
    print('ok', OUT.relative_to(ROOT), len(out))
