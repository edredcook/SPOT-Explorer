"""Routes added for the redesigned explorer: released values per level,
search, municipal extracts, and the optional download form."""
from __future__ import annotations

import csv
import gzip
import io
import json
import os
from pathlib import Path
import re
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.setdefault('SPOT_AUTH_LOCAL_PREVIEW', '1')
from app import create_app  # noqa: E402
import downloads  # noqa: E402

BUNDLE = json.loads((ROOT / 'data' / 'results.json').read_text(encoding='utf-8'))
APP = create_app()


class FakeTables:
    def __init__(self, ready=True, fail=False):
        self._ready, self.fail, self.saved, self.events, self.unsubscribed = ready, fail, [], [], []

    def ready(self):
        return self._ready

    def register(self, record):
        if self.fail:
            raise downloads.StoreError('down')
        self.saved.append(record)
        return '00000000-0000-4000-8000-%012d' % len(self.saved)

    def event(self, registration_id, kind, detail, release):
        self.events.append((registration_id, kind, detail, release))

    def unsubscribe(self, registration_id):
        self.unsubscribed.append(registration_id)


class ValuesTests(unittest.TestCase):
    def setUp(self):
        self.client = APP.test_client()

    def test_national_values_copy_every_released_statistic(self):
        body = self.client.get('/api/values?level=national&family=outputs&metric=plas_em').get_json()
        self.assertEqual(len(body['rows']), len(BUNDLE['entities']))
        india = next(r for r in body['rows'] if r['id'] == 'IND')
        source = BUNDLE['national']['IND']['outputs']['plas_em']
        self.assertEqual(india['v'], {'mean': source['Mean'], 'p5': source['5th percentile'], 'q1': source['Lower quartile'],
                                      'median': source['Median'], 'q3': source['Upper quartile'], 'p95': source['95th percentile']})
        self.assertEqual(india['region'], 'Asia')

    def test_regional_values_are_the_released_group_values_with_their_members(self):
        body = self.client.get('/api/values?level=regional&scheme=UN+Region&family=processes&metric=P1').get_json()
        asia = next(r for r in body['rows'] if r['name'] == 'Asia')
        self.assertEqual(asia['v']['mean'], BUNDLE['aggregated'][asia['id']]['processes']['P1']['Mean'])
        self.assertIn('IND', asia['members'])
        self.assertTrue(all(r['scheme'] == 'UN Region' for r in body['rows']))

    def test_values_reject_unknown_choices(self):
        for query in ('level=municipal', 'metric=nope', 'family=nope', 'level=regional&scheme=Nope', 'extra=1', 'metric=plas_em&metric=wg'):
            self.assertEqual(self.client.get('/api/values?' + query).status_code, 400, query)

    def test_large_json_is_gzipped_when_accepted(self):
        response = self.client.get('/api/values?level=national', headers={'Accept-Encoding': 'gzip'})
        self.assertEqual(response.headers.get('Content-Encoding'), 'gzip')
        self.assertEqual(len(json.loads(gzip.decompress(response.data))['rows']), len(BUNDLE['entities']))


class SearchTests(unittest.TestCase):
    def setUp(self):
        self.client = APP.test_client()

    def test_search_finds_countries_groups_and_ranks_exact_matches_first(self):
        results = self.client.get('/api/search?q=india').get_json()['results']
        self.assertEqual(results[0], {'kind': 'country', 'id': 'IND', 'name': 'India'})
        self.assertTrue(any(r['kind'] == 'group' for r in self.client.get('/api/search?q=asia').get_json()['results']))

    def test_search_validates_length(self):
        self.assertEqual(self.client.get('/api/search?q=a').status_code, 400)
        self.assertEqual(self.client.get('/api/search?q=' + 'a' * 81).status_code, 400)


@unittest.skipUnless((ROOT / 'data' / 'municipal').exists(), 'municipal extract not present')
class MunicipalExtractTests(unittest.TestCase):
    def setUp(self):
        self.client = APP.test_client()

    def test_municipal_csv_has_one_row_per_unit_and_output(self):
        response = self.client.get('/api/municipal/download?country=MLT')
        self.assertEqual(response.status_code, 200)
        self.assertIn('attachment', response.headers['Content-Disposition'])
        rows = list(csv.DictReader(io.StringIO(response.get_data(as_text=True).lstrip('﻿'))))
        metrics = {r['metric_id'] for r in rows}
        units = {r['municipality_id'] for r in rows}
        self.assertIn('plas_em', metrics)
        self.assertEqual(len(rows), len(metrics) * len(units))
        self.assertEqual({r['release'] for r in rows}, {'V1.4.1-G-0426'})

    def test_municipal_csv_has_all_six_released_statistics(self):
        response = self.client.get('/api/municipal/download?country=ABW')
        self.assertIn('SPOT_V1.4.1-G-0426_ABW_municipal_results.csv', response.headers['Content-Disposition'])
        reader = csv.DictReader(io.StringIO(response.get_data(as_text=True).lstrip('﻿')))
        self.assertEqual(reader.fieldnames[-7:], ['mean', '5th_percentile', '25th_percentile', 'median',
                                                  '75th_percentile', '95th_percentile', 'unit'])
        rows = list(reader)
        # Aruba is one municipality, so its values are the released national ones.
        national = BUNDLE['national']['ABW']['outputs']
        quartiles = APP.extensions['municipal_store']._quartile_index() is not None
        columns = {'mean': 'Mean', '5th_percentile': '5th percentile', 'median': 'Median', '95th_percentile': '95th percentile'}
        if quartiles:
            columns.update({'25th_percentile': 'Lower quartile', '75th_percentile': 'Upper quartile'})
        for row in rows:
            for column, statistic in columns.items():
                released = national[row['metric_id']][statistic]
                if released is None:
                    self.assertEqual(row[column], '')
                else:
                    self.assertAlmostEqual(float(row[column]), released, delta=1e-9 * max(1, abs(released)))

    def test_municipal_unit_validates_ids(self):
        self.assertEqual(self.client.get('/api/municipal/unit?id=XXX.1').status_code, 400)
        self.assertEqual(self.client.get('/api/municipal/download?country=XXX').status_code, 400)


class DownloadFormTests(unittest.TestCase):
    def setUp(self):
        self.client = APP.test_client()
        self.saved_store = APP.extensions.get('spot_download_store')
        APP.config['SPOT_DOWNLOAD_FORM'] = True

    def tearDown(self):
        APP.extensions['spot_download_store'] = self.saved_store
        APP.config.pop('SPOT_DOWNLOAD_FORM', None)

    def form(self, **changes):
        data = {'name': 'Ada Lovelace', 'email': 'ADA@example.org', 'organisation': 'Analytical Engines',
                'sector': 'Research or academia', 'purpose': 'Teaching', 'release_emails': True}
        data.update(changes)
        return self.client.post('/api/downloads/register', json=data, headers={'Origin': 'http://localhost'})

    def test_downloads_stay_open_without_the_tables(self):
        APP.extensions['spot_download_store'] = None
        self.assertEqual(self.client.get('/api/downloads/status').get_json(), {'required': False, 'registered': False})
        self.assertEqual(self.client.get('/api/download?entities=IND&family=outputs&metric=plas_em&statistic=Mean').status_code, 200)
        APP.extensions['spot_download_store'] = FakeTables(ready=False)
        self.assertEqual(self.client.get('/api/snapshot?entity=IND').status_code, 200)

    def test_form_is_needed_once_then_downloads_are_recorded(self):
        tables = FakeTables()
        APP.extensions['spot_download_store'] = tables
        self.assertEqual(self.client.get('/api/download?entities=IND&family=outputs&metric=plas_em&statistic=Mean').status_code, 401)
        self.assertEqual(self.client.get('/api/values?level=national').status_code, 200, 'charts never need the form')
        response = self.form()
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.get_json()['registered'])
        self.assertEqual(tables.saved[0]['email'], 'ada@example.org')
        self.assertTrue(tables.saved[0]['release_emails'])
        self.assertEqual(tables.saved[0]['release'], 'V1.4.1-G-0426')
        self.assertIn('HttpOnly', response.headers['Set-Cookie'])
        download = self.client.get('/api/download?entities=IND&family=outputs&metric=plas_em&statistic=Mean')
        self.assertEqual(download.status_code, 200)
        self.assertIn('private', download.headers['Cache-Control'])
        self.assertTrue(self.client.get('/api/downloads/status').get_json()['registered'])

    def test_form_validation_and_origin(self):
        APP.extensions['spot_download_store'] = FakeTables()
        self.assertEqual(self.form(email='not-an-email').status_code, 400)
        self.assertEqual(self.form(name=' ').status_code, 400)
        self.assertEqual(self.form(sector='Pirate').status_code, 400)
        self.assertEqual(self.form(purpose='x' * 1001).status_code, 400)
        cross = self.client.post('/api/downloads/register', json={}, headers={'Origin': 'https://evil.example'})
        self.assertEqual(cross.status_code, 403)

    def test_store_outage_never_blocks_a_download(self):
        APP.extensions['spot_download_store'] = FakeTables(fail=True)
        response = self.form()
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.get_json()['registered'])
        self.assertEqual(self.client.get('/api/snapshot?entity=IND').status_code, 200)

    def test_unsubscribe_needs_a_signed_link(self):
        tables = FakeTables()
        APP.extensions['spot_download_store'] = tables
        self.assertEqual(self.client.get('/downloads/unsubscribe?t=forged').status_code, 400)
        from itsdangerous import URLSafeTimedSerializer
        token = URLSafeTimedSerializer(APP.secret_key, salt='spot-unsubscribe').dumps({'u': '00000000-0000-4000-8000-000000000001'})
        self.assertEqual(self.client.get('/downloads/unsubscribe', query_string={'t': token}).status_code, 200)
        self.assertEqual(tables.unsubscribed, ['00000000-0000-4000-8000-000000000001'])

    def test_admin_pages_need_the_owner(self):
        self.assertEqual(self.client.get('/admin/downloads').status_code, 403)
        self.assertEqual(self.client.get('/admin/downloads.csv').status_code, 403)

    def test_privacy_page(self):
        response = self.client.get('/privacy')
        self.assertEqual(response.status_code, 200)
        self.assertNotIn('{{contact}}', response.get_data(as_text=True))


class PageTests(unittest.TestCase):
    def test_page_loads_only_existing_scripts_and_styles(self):
        client = APP.test_client()
        html = client.get('/').get_data(as_text=True)
        import re
        for asset in re.findall(r'(?:src|href)="(/static/[^"]+)"', html):
            self.assertEqual(client.get(asset).status_code, 200, asset)
        for ident in ('map-style-heading', 'map-style-box', 'map-tool-search', 'map-tool-layers', 'map-popup', 'map-legend', 'profile-root', 'compare-root', 'download-dialog', 'cite-dialog'):
            self.assertIn(f'id="{ident}"', html)
        self.assertIn('href="/credits"', html)
        # one footer for the whole explorer, after the tabs (Ed, 6 Dec 2026), not one per tab plus a bar
        self.assertEqual(html.count('class="site-foot"'), 1)
        self.assertIn('</main>\n<footer class="site-foot"></footer>', html)
        self.assertNotIn('data-app-foot', html)

    def test_maps_tab_has_a_detail_switch_beside_the_trail_and_search_not_go_to(self):
        # Detail (what the colours show) is a switch above the map, beside the trail, with income groups
        # beside Regions (Ed, 6 Dec 2026: they are not regions). The old Level menu is gone, and so is Go to (Ed, 6 Dec 2026:
        # what is it for now?): Search, on the map, opens on every country A to Z.
        html = APP.test_client().get('/').get_data(as_text=True)
        import re
        bar = re.search(r'<div class="map-where-bar">(.*?)</nav>', html, re.S)
        self.assertIsNotNone(bar)
        # World comes first, the whole world as one place, and goes back to it (Ed, 7 Dec 2026).
        self.assertEqual(re.findall(r'data-level="(\w+)"', bar.group(1)), ['world', 'regional', 'income', 'national', 'municipal'])
        self.assertIn('id="map-breadcrumb"', bar.group(1))
        self.assertNotIn('id="map-place"', html)
        self.assertNotIn('<label for="map-place">', html)
        self.assertIn('id="map-tool-search"', html)
        script = (ROOT / 'web' / 'map.js').read_text(encoding='utf-8')
        self.assertIn('All countries and territories, A to Z', script)
        self.assertNotIn('populatePlaces', script)
        self.assertIn('id="map-prompt"', html)
        self.assertNotIn('<select id="map-resolution">', html)
        self.assertNotIn('Country / territory</label>', html)

    def test_reset_sits_at_the_top_beside_the_trail_and_detail_has_no_label(self):
        # Ed (5 Dec 2026): the small "Detail" cell is unnecessary, and Reset is important enough to sit at the top,
        # not at the foot of the side pane. Same on the Maps tab and the Globe page.
        import re
        client = APP.test_client()
        for url, label in (('/', 'Reset map'), ('/globe', 'Reset globe')):
            html = client.get(url).get_data(as_text=True)
            bar = re.search(r'<div class="map-where-bar">(.*?)</div>\s*<div id="map-status"', html, re.S)
            self.assertIsNotNone(bar, url)
            self.assertIn('id="map-reset-all"', bar.group(1), url)
            self.assertIn(label + '</button>', bar.group(1), url)
            self.assertEqual(html.count('id="map-reset-all"'), 1, url)
            self.assertNotIn('map-detail-label', html, url)
            self.assertIn('class="map-detail" role="group" aria-label="Detail"', html, url)

    def test_credits_page_names_the_illustrator_and_loads_its_assets(self):
        client = APP.test_client()
        response = client.get('/credits')
        self.assertEqual(response.status_code, 200)
        html = response.get_data(as_text=True)
        import re
        for asset in re.findall(r'(?:src|href)="(/static/[^"]+)"', html):
            self.assertEqual(client.get(asset).status_code, 200, asset)
        self.assertIn('Dr Angeliki Savvantoglou', html)
        self.assertIn('href="https://bearbonesscience.com/"', html)
        for ident in ('illustrations', 'cite', 'licence', 'team', 'sources', 'built', 'src-naturalearth', 'src-gadm'):
            self.assertIn(f'id="{ident}"', html)
        self.assertNotIn('<script>', html)  # the CSP allows only the site's own script files

    def test_illustrator_is_credited_beneath_her_graphics_not_in_footers(self):
        # Angeliki gets a caption straight under the graphics she made, and her section
        # on /credits; the page footer and the Maps/Compare bar no longer name her.
        foot = (ROOT / 'web' / 'foot.js').read_text(encoding='utf-8')
        footer = foot[foot.index('function renderFoot'):foot.index('function renderCiteCard')]
        self.assertNotIn('Savvantoglou', footer)
        self.assertNotIn('Illustrations', footer)
        self.assertIn("document.querySelectorAll('[data-art-credit]')", foot)
        self.assertIn('window.SPOTFoot = {CITATION, ZENODO, longDate, artCredit,', foot)  # exported for views that draw their own markup
        html = APP.test_client().get('/credits').get_data(as_text=True)
        last_icon = html.rindex('/static/assets/credits/')
        caption = html.index('class="art-credit"')
        self.assertLess(last_icon, caption)
        self.assertLess(caption, html.index('Her work for SPOT'))
        self.assertIn('class="tbc"', html[caption:html.index('</p>', caption)])

    def test_social_card_exists(self):
        response = APP.test_client().get('/static/assets/brand/social-card.jpg')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.mimetype, 'image/jpeg')
        response.close()


class HomeTests(unittest.TestCase):
    """The Home page's 3D skyline: its files, its outline map and the site's script rule."""

    def test_home_owns_the_bare_url_and_its_files_are_served(self):
        client = APP.test_client()
        response = client.get('/')
        html = response.get_data(as_text=True)
        for ident in ('tab-home', 'home-map', 'home-total', 'home-figures', 'home-tour'):
            self.assertIn(f'id="{ident}"', html)
        self.assertIn('id="tab-maps"', html)
        home = (ROOT / 'web' / 'home.js').read_text(encoding='utf-8')
        deck = re.search(r"'(/static/vendor/deck\.gl-[0-9.]+\.min\.js)'", home)
        self.assertIsNotNone(deck, 'home.js names the vendored deck.gl file')
        for asset in ('/static/home.js', deck.group(1), '/static/assets/home_world.json'):
            self.assertEqual(client.get(asset).status_code, 200, asset)
        # deck.gl is served from the site itself, so scripts stay same-origin only.
        self.assertIn("script-src 'self';", response.headers['Content-Security-Policy'])

    def test_clips_load_their_video_code_only_when_saving(self):
        # Ed (6 Dec 2026): Save and download makes MP4 videos and animated GIFs. Mediabunny (MPL-2.0)
        # writes the MP4s and the site's own gif.js the GIFs; both load from the site itself (scripts
        # stay same-origin), and only once a clip is saved, so pages load no faster or slower.
        client = APP.test_client()
        clip = (ROOT / 'web' / 'clip.js').read_text(encoding='utf-8')
        version = re.search(r"mediabunny-([0-9.]+)\.min\.mjs", clip)
        self.assertIsNotNone(version, 'clip.js names the vendored Mediabunny module')
        module = client.get(f'/static/vendor/mediabunny-{version.group(1)}.min.mjs')
        self.assertEqual(module.status_code, 200)
        self.assertTrue(module.headers['Content-Type'].startswith('text/javascript'), 'a module must be served as JavaScript')
        self.assertIn(f"mediabunny-{version.group(1)}.worker.js'", clip)
        self.assertEqual(client.get(f'/static/vendor/mediabunny-{version.group(1)}.worker.js').status_code, 200)
        self.assertIn("new Worker('/static/gif.js')", clip)
        self.assertEqual(client.get('/static/gif.js').status_code, 200)
        self.assertIn("'/static/clip.js'", (ROOT / 'web' / 'savepanel.js').read_text(encoding='utf-8'))
        for page in ('/', '/globe'):
            html = client.get(page).get_data(as_text=True)
            self.assertIn('/static/savepanel.js', html, page)
            for lazy in ('/static/clip.js', '/static/gif.js', 'mediabunny'):
                self.assertNotIn(lazy, html, page)
        # its licence travels with it, and the credits page names it
        self.assertEqual(client.get('/static/vendor/MEDIABUNNY_LICENSE.txt').status_code, 200)
        credits = client.get('/credits').get_data(as_text=True)
        for text in ('id="src-mediabunny"', 'Mediabunny', f'version {version.group(1)}', 'Mozilla Public License 2.0', '/static/vendor/MEDIABUNNY_LICENSE.txt'):
            self.assertIn(text, credits)

    def test_save_panel_resolution_sharpens_pictures_and_clips(self):
        # Ed (6 Dec 2026): "an option to turn the resolution up and down - to make some of these a bit sharper", for
        # MP4 and GIF too, minding file sizes. Resolution multiplies the size's pixels with the layout kept; what the page
        # draws itself (the globe, its names and circles, the Maps tab's names) is drawn again that sharp; clips say
        # about how big their file will be, and a big GIF says what the MP4 would be.
        web = ROOT / 'web'
        panel = (web / 'savepanel.js').read_text(encoding='utf-8')
        for text in ("<legend>Resolution</legend>", "[[.5, '½×'], [1, '1×'], [2, '2×'], [3, '3×']]", "prefs.fmt === 'svg' || sizeNow().id === 'custom'",
                     'function clipBytes', 'GIF_MAX = 1920 * 1080', 'mp4Max()', 'class="ssv-warn"', 'shot.cap.sharp', "ratio: wantRatio", 'resTag()'):
            self.assertIn(text, panel)
        self.assertIn('o.raster?.(node, o.ratio)', (web / 'share.js').read_text(encoding='utf-8'))
        self.assertIn('still(d) {', (web / 'globe-core.js').read_text(encoding='utf-8'))
        explore = (web / 'globe-explore.js').read_text(encoding='utf-8')
        self.assertIn('snapshot(ratio) {', explore)
        self.assertIn('marks(ratio) {', explore)
        self.assertIn('labels(ratio) {', (web / 'map.js').read_text(encoding='utf-8'))
        save = (web / 'save.js').read_text(encoding='utf-8')
        self.assertEqual(save.count('rate: {mp4: '), 4, 'every clip says how big its files come out')
        self.assertIn('mp4Max', (web / 'clip.js').read_text(encoding='utf-8'))
        self.assertIn('.ssv-warn{', (web / 'site.css').read_text(encoding='utf-8'))

    def test_map_base_looks_are_allowed_and_credited(self):
        # The Maps tab's Street and Satellite looks are Esri tiles (images); its
        # Relief look fetches Terrain Tiles on AWS and shades them on the page.
        response = APP.test_client().get('/')
        policy = response.headers['Content-Security-Policy']
        self.assertIn('img-src', policy)
        self.assertIn('https://server.arcgisonline.com', policy.split('img-src', 1)[1].split(';', 1)[0])
        connect = policy.split('connect-src', 1)[1].split(';', 1)[0]
        for source in ("'self'", 'https://elevation-tiles-prod.s3.amazonaws.com', 'https://s3.amazonaws.com'):
            self.assertIn(source, connect)
        html = response.get_data(as_text=True)
        self.assertIn('/static/relief.js', html)
        self.assertLess(html.index('/static/relief.js'), html.index('/static/map.js'))
        credits = APP.test_client().get('/credits').get_data(as_text=True)
        for text in ('Esri World Imagery', 'Vantor', 'Terrain Tiles', 'Geological Survey'):
            self.assertIn(text, credits)
        script = (ROOT / 'web' / 'map.js').read_text(encoding='utf-8')
        for url in ('World_Light_Gray_Base/MapServer/tile/', 'World_Imagery/MapServer/tile/'):
            self.assertIn(url, script)

    def test_map_key_has_no_unavailable_swatch_and_the_title_no_unit(self):
        # Ed (6 Dec 2026): "get rid of the 'unavailable' tile in the legend, I think it will be obvious".
        # The key is shared by the Maps tab and the globe (map.js legendParts).
        script = (ROOT / 'web' / 'map.js').read_text(encoding='utf-8')
        key = script[script.index('  function legendParts('):script.index('  // ---------- the popup and place card')]
        self.assertNotIn('Unavailable', key)
        self.assertNotIn('legend-missing', key)
        self.assertIn('Circle area shows the value', key)
        # and "remove the t/year from the top as it is already shown in the legend", then "remove 2020 from the
        # title as it's already below": nothing beside the title on either page; the key's title (unitLabel) and a
        # saved map's caption still name the unit, and the footer the year
        globe = (ROOT / 'web' / 'globe-explore.js').read_text(encoding='utf-8')
        for js in (script, globe):
            self.assertNotIn('map-edition', js)
            self.assertNotIn('spec.suffix) + (spec.calculated', js)
        client = APP.test_client()
        for page in ('/', '/globe'):
            self.assertNotIn('map-edition', client.get(page).get_data(as_text=True), page)
        self.assertIn('const unitTitle = esc(unitName(spec, C));', key)
        self.assertIn("const unitName = (spec, C) => spec?.kind === 'people' ? spec.label : C.unitLabel(spec);", script)
        save = (ROOT / 'web' / 'save.js').read_text(encoding='utf-8')
        self.assertIn("caption(window.SPOTMap?.view?.saved().caption || ''", save)
        self.assertIn("return 'Means: ' + lowerFirst(C.unitLabel(spec))", script)

    def test_map_sources_are_on_the_credits_page_with_only_esri_under_the_map(self):
        # Ed (6 Dec 2026): the credit lines under the maps cluttered them; move them to the
        # credits page. Esri asks for "Powered by Esri" and its sources on the map while its
        # Street or Satellite map shows, so that line stays, and only then. Terrain Tiles,
        # NASA, Natural Earth, GADM and the note on Web Mercator are on /credits. Saved maps
        # leave the line out; their caption names the sources.
        script = (ROOT / 'web' / 'map.js').read_text(encoding='utf-8')
        line = script[script.index('    function attribution() {'):script.index('    function togglePanel(')]
        for text in ('if (!look.url) return;', "'Powered by '", 'https://www.esri.com', "' · Source: '", "' · Sources: '", 'look.sources'):
            self.assertIn(text, line)
        for text in ('Mapzen', 'Terrain Tiles', 'Natural Earth', 'GADM', 'Map data'):
            self.assertNotIn(text, line)
        self.assertNotIn('Web Mercator map: areas far from the equator', script)
        self.assertIn('attribution(); refit();', script)
        # it opens, and resets, on Relief with place names, as the globe opens on its relief look
        self.assertEqual(script.count("...STYLE_DEFAULTS, look: 'relief', colour: null, labels: true, water: true"), 2)
        self.assertIn("const STYLE_DEFAULTS = {style: 'choropleth',", script)
        save = (ROOT / 'web' / 'save.js').read_text(encoding='utf-8')
        self.assertIn(".map-relief,.map-attribution,", save)
        self.assertIn('municipal areas derived from GADM', save)
        globe = (ROOT / 'web' / 'globe-explore.js').read_text(encoding='utf-8')
        line = globe[globe.index('    function attribution() {'):globe.index('    // ---------- the key ----------')]
        for text in ('if (!s.basemap) return;', "'Powered by '", 'BASEMAP_SOURCES'):
            self.assertIn(text, line)
        for text in ('NASA', 'Natural Earth', 'GADM', 'Map data'):
            self.assertNotIn(text, line)
        self.assertNotIn('LOOK_CREDITS', globe)
        page = (ROOT / 'web' / 'globe.html').read_text(encoding='utf-8')
        self.assertIn('<p id="map-attribution-line" class="map-attribution"></p>', page)
        self.assertNotIn('NASA (Visible Earth', page)
        home = (ROOT / 'web' / 'home-globe.html').read_text(encoding='utf-8')
        # the trial homepage's own source line went with its old footer (one footer for every page, 6 Dec 2026)
        self.assertNotIn('Boundaries, lakes and rivers: Natural Earth', home)
        self.assertNotIn('Municipal borders: GADM', home)
        # everything the lines said is on the credits page
        credits = APP.test_client().get('/credits').get_data(as_text=True)
        for text in ('<dt>Globe looks</dt>', 'GEBCO', 'Blue Marble', 'Earth at Night', 'Populated Places', 'street map on the globe',
                     'Terrain Tiles on AWS', 'Mapzen', 'USGS, NOAA, Copernicus', 'href="https://registry.opendata.aws/terrain-tiles"',
                     'href="https://www.naturalearthdata.com"', 'href="https://gadm.org"', 'powered by Esri', 'Esri, HERE, Garmin', 'Esri, Vantor, Earthstar Geographics',
                     '<dt>Map projection</dt>', 'Web Mercator on the Maps tab: areas far from the equator look larger than they are'):
            self.assertIn(text, credits)

    def test_map_style_sits_in_the_left_pane_and_look_and_layers_under_layers_on_both_pages(self):
        # Ed (6 Dec 2026): on the flat map, layers and features go to the right-hand menu (Layers, the stacked squares)
        # and the visualisation styles to the left; the globe's layout matches, without the intro over its panel.
        html = APP.test_client().get('/').get_data(as_text=True)
        pane = html[html.index('<aside class="analysis-controls map-controls"'):html.index('</aside>', html.index('map-controls'))]
        self.assertIn('<h2 class="control-heading" id="map-style-heading">Map style</h2>', pane)
        self.assertIn('<div id="map-style-box" class="map-style-box"></div>', pane)
        for gone in ('Map look', 'data-look', 'map-colour', 'On the map', 'map-labels-toggle', 'map-water-toggle'):
            self.assertNotIn(gone, pane)
        layers = html[html.index('<div id="map-layers-panel"'):html.index('<p id="map-prompt"')]
        self.assertIn('aria-label="Map look and layers"', layers)
        for text in ('<h2 class="map-look-heading">Map look</h2>', 'data-look="plain"', 'data-look="relief" aria-pressed="true"', 'data-look="street"',
                     'data-look="satellite"', 'id="map-colour"', '<h2 class="map-look-heading">On the map</h2>', 'id="map-labels-toggle" checked',
                     'id="map-water-toggle" checked'):
            self.assertIn(text, layers)
        self.assertLess(layers.index('Map look'), layers.index('On the map'))
        self.assertIn('Map look, under Layers (the stacked squares on the map)', html)
        script = (ROOT / 'web' / 'map.js').read_text(encoding='utf-8')
        controls = script[script.index('    function styleControls() {'):script.index('    function wireLook() {')]
        self.assertIn("$('map-style-box')", controls)
        self.assertIn('renderStyle(box, s, C, {', controls)
        self.assertNotIn('map-layers-panel', controls)
        # the look stays in Layers on phones too: nothing moves it about
        self.assertNotIn("window.matchMedia('(max-width:600px)')", script)
        self.assertNotIn('layersPanel', script)
        for key in ('choropleth', 'symbols', 'composition', 'bivariate'):
            self.assertIn(key + ': ', script[script.index('  const STYLE_PICS = {'):script.index('  const PIE_SPLITS = [')])
        self.assertIn('STYLE_PICS, STYLE_DEFAULTS, PIE_SPLITS, SPLIT_FOR, PAIRS,', script)
        globe = (ROOT / 'web' / 'globe.html').read_text(encoding='utf-8')
        side = re.search(r'<aside class="analysis-controls map-controls" id="panel".*?</aside>', globe, re.S).group(0)
        self.assertIn('aria-label="Globe choices"', side)
        self.assertIn('<h2 class="control-heading" id="map-style-heading">Map style</h2>', side)
        self.assertIn('<div id="map-style-box" class="map-style-box"></div>', side)
        self.assertNotIn('<h2>What</h2>', side)
        self.assertNotIn('id="map-place"', side)
        self.assertLess(side.index('<h2 class="control-heading">Regions</h2>'), side.index('Map style'))
        for gone in ('Plastic waste on the globe', 'class="intro"', 'Globe look', 'On the globe', 'o-fire', 'o-litter', 'o-water', 'map-labels-toggle', 'map-basemap-toggle', 'class="fx"'):
            self.assertNotIn(gone, side)
        self.assertNotIn('m-intro', globe)
        self.assertIn('<h1 id="map-chart-title">Plastic emissions</h1>', globe)
        glayers = globe[globe.index('<div id="map-layers-panel"'):globe.index('<p id="map-prompt"')]
        self.assertIn('aria-label="Globe look and layers"', glayers)
        for text in ('<h2 class="map-look-heading">Globe look</h2>', '<div class="map-look-seg" data-k="look"', 'data-v="painted"', 'data-v="night"',
                     '<h2 class="map-look-heading">On the globe</h2>', 'id="o-fire"', 'id="o-litter"', 'id="map-labels-toggle" checked', 'id="o-water" checked',
                     'id="map-basemap-toggle"', '<details class="fx">'):
            self.assertIn(text, glayers)
        self.assertEqual(glayers.count('class="map-layer"'), 5)
        self.assertEqual(glayers.count('role="switch"'), 5)
        self.assertLess(glayers.index('map-labels-toggle'), glayers.index('o-water'))
        self.assertIn("document.querySelectorAll('.gx-layers .seg, .map-look-seg[data-k]')", (ROOT / 'web' / 'globe.js').read_text(encoding='utf-8'))
        explore = (ROOT / 'web' / 'globe-explore.js').read_text(encoding='utf-8')
        controls = explore[explore.index('    function styleControls() {'):explore.index('    function setWater(b)')]
        self.assertIn("$('map-style-box')", controls)
        self.assertIn('M.renderStyle(box, s, C, {', controls)
        # no note under the circle and pie choices (Ed, 6 Dec 2026)
        self.assertNotIn('map-style-note', controls)
        self.assertNotIn('layersPanel', explore)
        self.assertIn('wireSwitches(); syncSwitches(); syncControls();', explore)
        self.assertNotIn('populatePlaces', explore)
        self.assertIn('setPlace(null); basemap(); syncSwitches();', explore)
        css = (ROOT / 'web' / 'styles.css').read_text(encoding='utf-8')
        for rule in ('.map-style-tile{', '.map-style-panel{', '.map-look-seg{', '.map-layer{', '.map-switch{', '.map-look-group{'):
            self.assertIn(rule, css)

    def test_street_look_shows_roads_over_the_colours(self):
        # Ed (5 Dec 2026): the street map showed nothing under the colours. Street keeps Esri's quiet
        # Light Gray Canvas under them and lays Esri World Transportation's see-through roads over
        # them (above lakes and outlines, under circles and names), on the Maps tab and the globe.
        roads = 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/'
        script = (ROOT / 'web' / 'map.js').read_text(encoding='utf-8')
        self.assertIn(f"roads: '{roads}', roadsMax: 18", script)
        self.assertIn("roadsHost.className = 'map-basemap map-roads'", script)
        self.assertIn('overlay.node().after(roadsHost);', script)
        self.assertLess(script.index('overlay.node().after(roadsHost);'), script.index('labelHost.before(symbolHost);'))
        self.assertIn("layTiles(roadsHost, roadTiles, look.roads || null, look.roadsMax, 'roads/', view);", script)
        globe = (ROOT / 'web' / 'globe-explore.js').read_text(encoding='utf-8')
        self.assertIn(f"const ROADS_URL = '{roads}';", globe)
        self.assertIn("roads = api.addTiles({id: 'roads', order: 3, water: false,", globe)
        self.assertIn('if (roads) roads.show(s.basemap);', globe)
        policy = APP.test_client().get('/').headers['Content-Security-Policy']
        self.assertIn('https://server.arcgisonline.com', policy.split('img-src', 1)[1].split(';', 1)[0])
        credits = APP.test_client().get('/credits').get_data(as_text=True)
        self.assertIn('World Light Gray Canvas Base; World Transportation; World Imagery', credits)
        save = (ROOT / 'web' / 'save.js').read_text(encoding='utf-8')
        self.assertIn('.map-basemap:not(.map-labels)', save)  # the roads stay out of saved pictures, like the base maps

    def test_release_details_appear_once_per_page(self):
        # The page footer carries the citation, version and credits, so the home page has
        # no source line of its own, the Data tab no second citation block, and the bar
        # under the explorer hides its credit line on tabs that show the footer.
        html = APP.test_client().get('/').get_data(as_text=True)
        self.assertNotIn('home-source', html)
        self.assertNotIn('Column height', html)
        self.assertNotIn('id="cite-title"', html)
        cards = re.findall(r'<a class="home-card"[^>]*>([^<]*)</a>', html)
        self.assertEqual(cards, ['Maps', 'Country profile', 'Charts', 'Compare', 'Data', 'Globe'])
        # the footer says "Please cite as" with the release citation once, and the old white bar is gone
        foot = (ROOT / 'web' / 'foot.js').read_text(encoding='utf-8')
        footer = foot[foot.index('function renderFoot'):foot.index('function renderCiteCard')]
        self.assertEqual(footer.count('<h2>Please cite as</h2>'), 1)
        self.assertNotIn('renderBar', foot)
        self.assertNotIn('af-cite', (ROOT / 'web' / 'site.css').read_text(encoding='utf-8'))
        self.assertNotIn('data-updated', html)  # one "Last updated" date for the whole site, in foot.js
        self.assertEqual(len(re.findall(r"const UPDATED = '\d{4}-\d\d-\d\d';", foot)), 1)

    def test_every_page_ends_with_the_one_dark_footer(self):
        # Ed (6 Dec 2026): one footer on every page, dark like the masthead, modelled on the
        # waste trade site's: Share this page, Please cite as (style menu, Copy, downloads),
        # Data, Licence, Contact, Built with, then Credits, How it works and Privacy.
        client = APP.test_client()
        for path in ('/', '/globe', '/home-globe', '/methods', '/credits', '/privacy', '/account'):
            html = client.get(path).get_data(as_text=True)
            self.assertEqual(html.count('<footer'), 1, path)
            self.assertEqual(html.count('<footer class="site-foot"></footer>'), 1, path)
            for old in ('app-foot', 'pageshare', 'class="foot gut"', 'Published national results'):
                self.assertNotIn(old, html, path)
            assets = re.findall(r'(?:src|href)="(/static/[^"]+)"', html)
            self.assertIn('/static/foot.css', assets, path)
            self.assertIn('/static/foot.js', assets, path)
            if path == '/account':
                self.assertNotIn('/static/share.js', assets)  # its links can carry invitation tokens
            else:
                self.assertLess(assets.index('/static/share.js'), assets.index('/static/foot.js'), path)
        foot = (ROOT / 'web' / 'foot.js').read_text(encoding='utf-8')
        footer = foot[foot.index('function renderFoot'):foot.index('function renderCiteCard')]
        for text in ('Share this page', 'data-share-row', 'Please cite as', 'Copy citation', 'Last updated', 'Download',
                     '<h2>Data</h2>', 'Other sources', '<h2>Licence</h2>', '<h2>Contact</h2>', '<h2>Built with</h2>',
                     'Claude, by Anthropic', 'href="/credits"', 'href="/methods"', 'href="/privacy"'):
            self.assertIn(text, footer)
        for style in ('apa:', 'harvard:', 'chicago:', 'mla:', 'vancouver:', 'ieee:'):
            self.assertIn(style, foot)
        for file in ('ris:', 'bib:', 'enw:', 'csl:'):
            self.assertIn(file, foot)
        css = (ROOT / 'web' / 'foot.css').read_text(encoding='utf-8')
        self.assertIn('background:#16273a', css)  # the masthead's navy
        self.assertIn('linear-gradient(90deg,#F8941C 0 20%', css)  # and its rainbow line

    def test_globe_comes_straight_after_maps_in_every_menu(self):
        # Ed (6 Dec 2026): "Put the globe tab after the flat map". On the explorer the link stays outside the tablist
        # (it is not a tab) and CSS places it second.
        client = APP.test_client()
        menu = lambda html: [m for m in re.findall(r'href="(?:/#|#|/)?(maps|globe|country|charts|compare|relationships|data)"', html)]
        for page in ('/globe', '/home-globe', '/credits'):
            html = client.get(page).get_data(as_text=True)
            nav = html[html.index('<nav'):html.index('</nav>')]
            self.assertEqual(menu(nav), ['maps', 'globe', 'country', 'charts', 'compare', 'data'], page)
        css = (ROOT / 'web' / 'styles.css').read_text(encoding='utf-8')
        for rule in ('.app-navrow>.app-tabs{display:contents}', '.app-navrow>.app-tablink{order:1}', '.app-navrow>.app-tabs>[data-app-tab]:not(:first-child){order:2}'):
            self.assertIn(rule, css)
        home = client.get('/').get_data(as_text=True)
        self.assertIn('data-app-tab="maps">Maps</button>', home[home.index('<nav id="app-tabs"'):].split('</button>')[0] + '</button>')

    def test_relationships_is_now_compare_and_compare_is_charts(self):
        # Ed (7 Dec 2026): "Let's call it 'compare' instead of 'relationships'", and the old Compare tab "Charts" for now.
        # The panels keep their keys; the menus, cards and addresses use the new names, and old links still land.
        client = APP.test_client()
        home = client.get('/').get_data(as_text=True)
        tabs = re.findall(r'data-app-tab="([a-z]+)">([^<]+)</button>', home[home.index('<nav id="app-tabs"'):home.index('</nav>')])
        self.assertEqual(tabs, [('maps', 'Maps'), ('country', 'Country profile'), ('compare', 'Charts'), ('relationships', 'Compare'), ('data', 'Data')])
        for page in ('/', '/globe', '/home-globe', '/methods', '/credits'):
            html = client.get(page).get_data(as_text=True)
            self.assertNotIn('>Relationships<', html, page)
            self.assertNotIn('#relationships"', html, page)
        for page in ('/', '/globe'):
            self.assertIn('data-cmp-tab>Open in the Charts tab</button>', client.get(page).get_data(as_text=True))
        app = (ROOT / 'web' / 'app.js').read_text(encoding='utf-8')
        self.assertIn("const HASH = {compare: 'charts', relationships: 'compare'};", app)
        self.assertIn("const FROM_HASH = {charts: 'compare', compare: 'relationships'};", app)
        self.assertIn("if (requested === 'compare' && new URLSearchParams(location.search).has('places')) return 'compare';", app)
        self.assertIn("'#charts'; }),", (ROOT / 'web' / 'globe-explore.js').read_text(encoding='utf-8'))

    def test_compare_tab_is_laid_out_like_the_maps_tab(self):
        # Ed (7 Dec 2026): the selectors in the left pane and the page designed like Maps and the Globe. The pane has the
        # chart styles as tiles (as the Maps tab's Map style), then Presets, then Across and Up with Swap and the style's
        # own choices, More options and Definitions and methods at its foot. Above the chart, Detail switches between
        # Regions, Income groups, Countries and Municipalities, as on Maps. The chart is in a frame with its key along the
        # foot and the Save bar beneath. No lines of explanation, no year by the title.
        home = APP.test_client().get('/').get_data(as_text=True)
        self.assertIn('<section id="tab-relationships" class="app-tab-panel" role="tabpanel"', home)  # full height, as Maps
        self.assertIn('<div id="relationships-panel" class="analysis-card rel-workspace"></div>', home)
        rel = (ROOT / 'web' / 'relationships.js').read_text(encoding='utf-8')
        pane = rel[rel.index('<aside class="analysis-controls rel-pane"'):rel.index('</aside>')]
        order = ('id="rel-style-heading">Chart style', 'class="map-style-tiles" role="radiogroup"', 'id="rel-preset-heading">Presets',
                 'class="rel-presets" role="radiogroup"', 'id="rel-x-output"', 'id="rel-y-output"', 'id="rel-swap"', 'id="rel-style-opts"',
                 '<details class="rel-more control-group">', 'class="control-foot"', 'Definitions and methods')
        for part in order:
            self.assertIn(part, pane)
        self.assertEqual([pane.index(p) for p in order], sorted(pane.index(p) for p in order))
        # the styles, and the levels in the Maps tab's order and words
        styles = re.search(r"const STYLES = \{([^}]*)\}", rel).group(1)
        self.assertEqual(re.findall(r"'(\w+)'", styles), ['Scatter', 'Bubbles', 'Thirds', 'Clouds'])
        levels = re.search(r"const LEVELS = \[(.*?)\];", rel).group(1)
        self.assertEqual(re.findall(r"\['(\w+)', '([^']+)'\]", levels),
                         [('regional', 'Regions'), ('income', 'Income groups'), ('national', 'Countries'), ('municipal', 'Municipalities')])
        maps = home[home.index('<div id="map-resolution"'):]
        # (the Maps tab also has World first, which a chart of one point would not need)
        self.assertEqual(re.findall(r'data-level="(\w+)"', maps[:maps.index('</div>')]), ['world', 'regional', 'income', 'national', 'municipal'])
        main = rel[rel.index('<div class="analysis-view rel-main">'):]
        for a, b in (('id="rel-title"', 'class="map-where-bar"'), ('id="rel-detail" class="map-detail"', 'id="rel-reset" type="button" class="map-reset-all"'),
                     ('class="map-where-bar"', 'id="rel-stage"'), ('id="rel-plot"', 'id="rel-legend"')):
            self.assertLess(main.index(a), main.index(b))
        # municipalities come one country at a time, from the municipal values the Maps tab reads
        self.assertIn("'/api/municipal/values?' + new URLSearchParams({country: s.country", rel)
        for gone in ('Each circle is a country', 'countries and territories shown', 'class="chart-data"', 'click to open its profile', 'year)}</'):
            self.assertNotIn(gone, rel)
        # the Save bar sits under the frame and takes the chart's own title and caption, which name the places shown
        save = (ROOT / 'web' / 'save.js').read_text(encoding='utf-8')
        self.assertIn("relationships: {\n      place: bar => { const stage = q('#rel-stage'); if (!stage) return false; stage.after(bar); return true; }, bottom: true,", save)
        self.assertIn("title: () => window.SPOTRelationships?.active?.title() || text(q('#rel-title')),", save)
        self.assertIn("note: () => caption(window.SPOTRelationships?.active?.caption()", save)

    def test_map_globe_trial_sits_beside_maps_and_the_globe(self):
        # Ed (16 Dec 2026): the map that rolls up into the globe and flattens back is a trial tab of its own, "instead of
        # replacing the two existing tabs ... until we are sure it's working". /map-globe is the explorer built from
        # index.html with its Maps tab joined to the globe; the Maps tab and /globe stay as they were.
        client = APP.test_client()
        response = client.get('/map-globe')
        self.assertEqual(response.status_code, 200)
        html = response.get_data(as_text=True)
        self.assertIn('<meta name="robots" content="noindex">', html)
        self.assertIn('<title>Map + globe (trial) · SPOT Explorer</title>', html)
        # the page is the build's, from the site's own page
        sys.path.insert(0, str(ROOT / 'tools'))
        try:
            import build_map_globe_page
        finally:
            sys.path.pop(0)
        index = (ROOT / 'web' / 'index.html').read_text(encoding='utf-8')
        self.assertEqual(html, build_map_globe_page.build(index))
        # the site's own pages keep their Maps tab and Globe page, and link the trial after Globe
        self.assertEqual(client.get('/globe').status_code, 200)
        for page in (index, client.get('/globe').get_data(as_text=True)):
            for gone in ('id="map-morph"', 'id="atlas" data-view', 'mapglobe.js', 'globe-morph.js', 'mapglobe.css'):
                self.assertNotIn(gone, page)
            links = re.findall(r'<a class="app-tablink[^"]*" href="([^"]+)"', page)
            self.assertEqual(links[links.index('/globe') + 1], '/map-globe', links)
        self.assertIn('Map + globe <span class="tab-trial">trial</span></a>', index)
        self.assertIn('.trial-link span,.tab-trial{', (ROOT / 'web' / 'styles.css').read_text(encoding='utf-8'))
        # the trial's own menu: the site's Maps and Globe first, then the trial, marked as one
        tabs = html[html.index('<div class="app-navrow">'):html.index('<div class="app-identity">')]
        self.assertIn('data-app-tab="maps">Map + globe <span class="tab-trial">trial</span></button>', tabs)
        self.assertNotIn('nav-globe', tabs)
        self.assertEqual(re.findall(r'<a class="app-tablink app-tablink-first" href="([^"]+)">', tabs), ['/#maps', '/globe'])
        self.assertNotIn('href="/map-globe"', tabs)
        css = (ROOT / 'web' / 'mapglobe.css').read_text(encoding='utf-8')
        self.assertIn('.app-navrow>.app-tablink-first{order:-1}', css)
        # its Maps tab: the flat map and the globe in one frame, one tools column with Roll up first, Pause only with the globe
        assets = re.findall(r'(?:src|href)="(/static/[^"]+)"', html)
        for path in ('/static/mapglobe.css', '/static/globe-morph.js', '/static/mapglobe.js'):
            self.assertIn(path, assets)
            self.assertEqual(client.get(path).status_code, 200, path)
        self.assertNotIn('/static/globe.css', assets)
        self.assertLess(assets.index('/static/map.js'), assets.index('/static/mapglobe.js'))
        self.assertIn('<div class="analysis-view map-main" id="atlas" data-view="map">', html)
        frame = html[html.index('<div class="map-stage" id="map-stage">'):html.index('<section id="map-compare-grid"')]
        for text in ('id="world-map-chart"', 'id="gstage"', 'id="globe-cv"', 'id="map-morph"', 'class="map-tools"', 'id="map-morph-toggle"',
                     'id="g-pause"', 'id="map-search-panel"', 'id="map-layers-panel"', 'id="map-popup"', 'id="gx-key"', 'id="map-legend"'):
            self.assertEqual(frame.count(text), 1, text)
        tools = frame[frame.index('<div class="map-tools"'):frame.index('<div id="map-search-panel"')]
        self.assertEqual(re.findall(r'<button id="([a-z-]+)"', tools)[0], 'map-morph-toggle')
        self.assertIn('class="map-tool gx-pause" data-only="globe"', frame)
        layers = html[html.index('<div id="map-layers-panel"'):html.index('<p id="map-prompt"')]
        for control in ('data-k="look"', 'id="o-fire"', 'id="o-litter"', 'id="map-basemap-toggle"', 'id="o-fstyle"', 'data-k="amount"', 'id="map-water-toggle"'):
            self.assertEqual(layers.count(control), 1, control)
        self.assertIn('<canvas id="burst" aria-hidden="true"></canvas>', html)
        # the globe's scripts, the Globe page's own, load the first time the globe is wanted
        host = (ROOT / 'web' / 'mapglobe.js').read_text(encoding='utf-8')
        scripts = ['/static/' + name for name in re.findall(r"'([^']+\.js)'", re.search(r'const SCRIPTS = \[(.*?)\];', host).group(1))]
        globe = client.get('/globe').get_data(as_text=True)
        self.assertEqual(scripts, [src for src in re.findall(r'<script src="(/static/[^"]+)"', globe) if src in scripts])
        for path in scripts:
            self.assertEqual(client.get(path).status_code, 200, path)
            self.assertNotIn(f'<script src="{path}"', html, path)
        # app.js: #globe is the trial's globe and the bare address its map; elsewhere neither changes a thing
        app = (ROOT / 'web' / 'app.js').read_text(encoding='utf-8')
        self.assertIn("const JOINED = !!$('map-morph');", app)
        self.assertIn("const TABS = ['maps', ...(JOINED ? ['globe'] : []), 'country', 'compare', 'relationships', 'data'];", app)
        self.assertIn("requested || (JOINED ? 'maps' : 'home');", app)
        # one Save bar under the frame saves whichever shows; the Globe page keeps its own
        save = (ROOT / 'web' / 'save.js').read_text(encoding='utf-8')
        self.assertIn("map: new Proxy(MAP, {get: (_, k) => (globeShown() ? GLOBE : MAP)[k],", save)
        self.assertIn("globe: {...GLOBE, place: bar => { const frame = q('#globe-frame');", save)
        # the Maps tab's own street tiles are fetched as before; only the trial reads them back for the bend
        self.assertIn("if (window.SPOTMapGlobe) img.crossOrigin = 'anonymous';", (ROOT / 'web' / 'map.js').read_text(encoding='utf-8'))

    def test_globe_trial_sits_beside_the_homepage(self):
        # /home-globe is a trial homepage for feedback: its own page, same-origin scripts
        # only (three.js and the shared globe core are vendored), the release's own values
        # from the API, and not indexed by search engines. The real homepage stays at /.
        client = APP.test_client()
        response = client.get('/home-globe')
        self.assertEqual(response.status_code, 200)
        html = response.get_data(as_text=True)
        assets = re.findall(r'(?:src|href)="(/static/[^"]+)"', html)
        for asset in assets:
            self.assertEqual(client.get(asset).status_code, 200, asset)
        for asset in ('/static/vendor/three-0.128.0.min.js', '/static/globe-core.js', '/static/home-globe.js', '/static/home-globe.css', '/static/foot.js'):
            self.assertIn(asset, assets)
        self.assertNotIn('<script>', html)
        self.assertNotRegex(html, r'(?:src|href)="https?://(?!bearbonesscience)')
        self.assertIn('<meta name="robots" content="noindex">', html)
        self.assertIn('data-art-credit="Litter illustrations"', html)
        for ident in ('globe-cv', 'gstage', 'glabels', 'facing', 'g-reset', 'g-pause', 'flow-cv', 'drift', 'burst'):
            self.assertIn(f'id="{ident}"', html)
        page = (ROOT / 'web' / 'home-globe.js').read_text(encoding='utf-8')
        for path in ('/static/assets/home_world.json', '/static/assets/map_water.json', '/static/assets/globe/litter-atlas.png'):
            self.assertIn(path, page)
            self.assertEqual(client.get(path).status_code, 200, path)
        self.assertIn("smoke: 'thickdark'", page)
        self.assertIn('thickdark:', (ROOT / 'web' / 'globe-core.js').read_text(encoding='utf-8'))
        # the two emission fates use the site's terms in labels and keys
        self.assertIn('</i>Released as debris <b>', html)
        self.assertIn("name: 'Released as debris'", page)
        self.assertNotIn("name: 'Debris'", page)
        self.assertNotIn('openly burned', (html + page).lower())
        # colleagues reach it from the site menu and the homepage hero, and from the credits page
        home = client.get('/').get_data(as_text=True)
        self.assertIn('<a href="/home-globe" class="trial-link"', home)
        self.assertIn('<p class="home-trial"><a href="/home-globe">', home)
        self.assertIn('href="/home-globe" class="trial-link"', client.get('/credits').get_data(as_text=True))
        self.assertIn('href="/home-globe" aria-current="page"', html)
        # the site masthead comes first, as on every other page; the trial note and settings sit under it
        self.assertLess(html.index('<header class="mast'), html.index('<div class="review'))
        # municipal borders once zoomed in (zoom buttons beside Reset turning), from the municipal maps' own tiles
        for asset in ('/static/municipal_tiles.js', '/static/globe-municipal.js'):
            self.assertIn(asset, assets)
        for ident in ('g-zin', 'g-zout'):
            self.assertIn(f'id="{ident}"', html)
        self.assertIn("SPOTGlobeMunicipal.auto(api, {countries: rows, minZoom: 2, mode: 'borders'})", page)
        self.assertIn("max: 10, wheel: 'pinch'", page)

    def test_methods_figure_is_a_trial_page_in_every_menu(self):
        # Ed (6 Dec 2026): put the animated Methods figure (Angeliki's Figure 1 from the Nature paper) on the
        # site so colleagues can look. Its own page, same-origin scripts only, not indexed, credited in a caption
        # under the figure, and "How it works" ends the menu on every page.
        # Ed (16 Dec 2026): the figure is now a bigger moving town with five steps the reader clicks through one at
        # a time (numbered buttons, Back/Next); nothing moves on to the next step by itself.
        client = APP.test_client()
        response = client.get('/methods')
        self.assertEqual(response.status_code, 200)
        html = response.get_data(as_text=True)
        assets = re.findall(r'(?:src|href)="(/static/[^"]+)"', html)
        for asset in assets:
            self.assertEqual(client.get(asset).status_code, 200, asset)
        for asset in ('/static/methods.css', '/static/methods/mf.css', '/static/methods/world.js', '/static/methods/life.js',
                      '/static/methods/steps.js', '/static/foot.js'):
            self.assertIn(asset, assets)
        # the town is built before the moving layer, and both before the steps that start them
        self.assertLess(assets.index('/static/methods/world.js'), assets.index('/static/methods/life.js'))
        self.assertLess(assets.index('/static/methods/life.js'), assets.index('/static/methods/steps.js'))
        self.assertNotIn('<script>', html)
        self.assertNotRegex(html, r'(?:src|href)="https?://(?!doi\.org)')
        self.assertIn('<meta name="robots" content="noindex">', html)
        self.assertIn('<div class="mf" data-base="/static/methods/"></div>', html)
        self.assertIn('<span data-art-credit="Drawings"></span>, from Figure 1 of Cottom, Cook &amp; Velis (2024)', html)
        self.assertIn('<footer class="site-foot"', html)
        self.assertIn('<a href="/methods" aria-current="page">How it works</a>', html)
        # the drawing's pieces are served from the site, and the scripts fetch nothing from anywhere else
        self.assertEqual(client.get('/static/methods/sprites.json').status_code, 200)
        for name in ('world.js', 'life.js', 'steps.js'):
            js = (ROOT / 'web' / 'methods' / name).read_text(encoding='utf-8')
            self.assertNotRegex(js, r'(?:fetch|import)\(\s*[\'"`]https?:', name)
            self.assertNotIn('eval(', js, name)
        steps = (ROOT / 'web' / 'methods' / 'steps.js').read_text(encoding='utf-8')
        for hook in ("$('.back').onclick", "$('.next').onclick", "root.querySelectorAll('.dots button')", "e.key === 'ArrowRight'",
                     "window.startLife(svg, W, {still: reduced})"):
            self.assertIn(hook, steps)
        self.assertNotIn('setInterval', steps)
        # Ed (16 Dec 2026): readers can also look around the town themselves (drag, wheel, pinch, + and -) and
        # click a place for a card that links to its steps; a step's button still brings back that step's view.
        for hook in ("st.addEventListener('wheel'", "st.addEventListener('pointermove'", "$('.zi').onclick", "$('.zr').onclick = resetView",
                     "function openCard(", "user = false; $('.stage').classList.remove('moved', 'zoomed')"):
            self.assertIn(hook, steps)
        for place in ('Waste characterisation study', 'Sanitary landfill', 'Incinerator', 'Recycling centre', 'Open dump'):
            self.assertIn("t: '%s'" % place, steps)
        self.assertIn('spots.study = [', (ROOT / 'web' / 'methods' / 'world.js').read_text(encoding='utf-8'))
        life = (ROOT / 'web' / 'methods' / 'life.js').read_text(encoding='utf-8')
        for actor in ('Sorter', 'Cow', 'Swimmer', 'Floater', 'BeachWalker', 'Sitter'):
            self.assertIn(f'function {actor}(', life)
        # Ed (17 Dec 2026): the town's land is irregular and is one municipality of an invented island, used to show
        # municipal results adding up to a national total; the town has many more waste and emission features, some
        # small enough to need zooming in, each with a card. Steps still only move when the reader clicks.
        self.assertIn('/static/methods/island.js', assets)
        self.assertLess(assets.index('/static/methods/world.js'), assets.index('/static/methods/island.js'))
        self.assertLess(assets.index('/static/methods/island.js'), assets.index('/static/methods/steps.js'))
        island = (ROOT / 'web' / 'methods' / 'island.js').read_text(encoding='utf-8')
        self.assertIn('window.buildIsland = ', island)
        self.assertNotRegex(island, r'(?:fetch|import)\(\s*[\'"`]https?:')
        for hook in ('function wholeIsland(', 'function openMun(', 'function flyTo(', 'function sum5('):
            self.assertIn(hook, steps)
        for place in ('Transfer station', 'Village with no collection', 'Plastics reprocessor', 'Junk shop', 'Landfill gas',
                      'Litter boom', 'Under the water', 'Waste for export', 'Fishing gear', 'Beach clean'):
            self.assertIn("t: '%s'" % place, steps)
        world = (ROOT / 'web' / 'methods' / 'world.js').read_text(encoding='utf-8')
        for spot in ('transfer', 'hwrc', 'gas', 'leachate', 'capped', 'junk', 'reproc', 'hamlet', 'boom', 'seabed', 'ship', 'net'):
            self.assertIn('spots.%s = [' % spot, world)
        self.assertIn("'dust cart to transfer station'", life)
        self.assertIn("'fisher (tide line)'", life)
        # step 5 adds up by municipality, province or the whole island, in total or per person, and a municipality's card
        # has a what-if for its collection and disposal that re-adds the island. Ed (18 Dec 2026): call the regions
        # provinces / states, give the island a name, draw the borders on the land (under houses and trees) at every
        # zoom, and keep the running total off the land.
        for hook in ('function setView(', 'function hud(', 'Per person', 'Municipalities', 'Provinces', 'What if?',
                     'Calvessa, an invented island', 'function borders(', 'function fitI('):
            self.assertIn(hook, steps)
        self.assertIn('<g class="isb"></g>', island)
        self.assertIn('<g id="twWash"></g>', world)
        # Ed (18 Dec 2026): start the journey with the whole island, then the province, then the town, so the reader
        # sees from the start that the town is a small part; each of those views is one click, like the steps
        for hook in ('function setIntro(', 'function crumb(', 'function provRect(', 'Start with a whole country', 'Then one province',
                     "if (cur === 0 && intro < 2) setIntro(intro + 1)"):
            self.assertIn(hook, steps)
        # Ed (18 Dec 2026): a bigger, more realistic open dump: things on it that stand out, one small fire instead of
        # smoke everywhere, waste pickers climbing it with sacks down to their store at its left foot, cows walking about
        for hook in ('const HEAP = {', 'const heapZ = (p, q) =>', 'spots.pstore = [', 'spots.dumpfire = [', 'extraC(() => {'):
            self.assertIn(hook, world)
        self.assertIn("t: \"Pickers' store\"", steps)
        self.assertIn("'dump picker 4'", life)
        # Ed's notes of 18 Dec 2026 afternoon: open burning as a moving dotted line, not her arrow, and no debris arrows;
        # "No dumping" (not the global-north "fly-tipping"); the landfill as a working site that every load weighs in at;
        # a tidy depot; people cleaning the park; City Hall with its card; borders clearer at the country scale; the land
        # round the town falling away as the camera goes in
        for hook in ('function burnLine(', "'NO DUMPING'", 'spots.lfyard = [', 'spots.hall = [', "'CITY HALL'", "'CLEANSING DEPOT'", 'class="lfcomp"'):
            self.assertIn(hook, world)
        self.assertNotIn('FLY-TIPPING', world)
        self.assertNotRegex(world, r"put\('(?:emit|deb)\d'")
        for hook in ("{k: 'weigh', dur:", 'function SweeperOn(', "'park cleaner 2'", "'cow (on the mound)'", 'climb: 1'):
            self.assertIn(hook, life)
        for hook in ("t: 'City Hall'", "t: 'Landfill yard'", 'function crumble(', 'function crumPrep(', 'class="gtownc"', 'clip-path="url(#isMain)"'):
            self.assertIn(hook, steps)
        self.assertNotIn('ly-tipping', steps)
        # the town has its own invented name, used on the marker, the breadcrumb and the step 0 text
        self.assertIn("name: 'Selvara'", island)
        self.assertIn('const townName = ', steps)
        self.assertNotIn('This town', steps)
        # speed (Ed, 18 Dec 2026: "lagging a lot"): the zoom never restyles the whole drawing (--k is set on the island and the
        # overlay only, never on the moving camera); small moving things inside clipped or crowded parts of the town are moved
        # by script, as CSS animations there redraw the whole town every frame; the land falls away as canvases the
        # compositor moves, every animation starting in the same frame
        mfcss = (ROOT / 'web' / 'methods' / 'mf.css').read_text(encoding='utf-8')
        for hook in ('const setK = () =>', 'function deco(', 'const goingIn = ', "className = 'crumfx'", 'const TOT = C0 + SPAN + FALL'):
            self.assertIn(hook, steps)
        self.assertNotRegex(steps, r"cam\.style\.setProperty\('--k'")
        for name in ('mfsink', 'mffish', 'mfpuff', 'mfbob', 'mflfc', 'mfspin', 'mfflick', 'mfgull', 'mfflow', 'mfglow'):
            self.assertNotRegex(mfcss, r'animation:[^;}]*' + name)
        self.assertNotIn('.burnl path:first-child{animation', mfcss)
        # Ed, 18 Dec 2026 evening ("still lagging"): life.js writes an attribute only when it changes, and the town's people,
        # vehicles and small moving things all step on the same frames, 30 times a second
        self.assertIn('const setA = (el, k, v) =>', life)
        self.assertEqual(life.count('.setAttribute('), 1)
        for src in (life, steps):
            self.assertIn('const SLOT = 1000 / 30', src)
        for hook in ("const REG = ['Northern', 'Western', 'Southern', 'Eastern']", 'const calc = m =>', 'const addUp = (L, o) =>', 'regs, calc, sum,'):
            self.assertIn(hook, island)
        for page_url in ('/home-globe', '/credits'):
            nav = client.get(page_url).get_data(as_text=True)
            nav = nav[nav.index('<nav'):nav.index('</nav>')]
            self.assertIn('<a href="/methods">How it works</a>', nav, page_url)
        # the Globe page has the explorer's own menu (6 Dec 2026)
        nav = client.get('/globe').get_data(as_text=True)
        nav = nav[nav.index('<nav'):nav.index('</nav>')]
        self.assertTrue(nav.rstrip().endswith('<a class="app-tablink" href="/methods">How it works</a>'), nav[-120:])
        home = client.get('/').get_data(as_text=True)
        self.assertIn('<a class="app-tablink app-tablink-end" href="/methods">How it works</a>', home)
        self.assertIn('<p><a href="/methods">How SPOT works', home)
        self.assertIn('.app-navrow>.app-tablink-end{order:3}', (ROOT / 'web' / 'styles.css').read_text(encoding='utf-8'))

    def test_globe_explorer_is_a_page_in_the_main_navigation(self):
        # /globe: fires, litter and municipalities on a globe (facility symbols shelved, 5 Dec 2026). Same-origin scripts only, the release's own values from the API, and
        # reachable from the main navigation, the home cards and the credits page.
        client = APP.test_client()
        response = client.get('/globe')
        self.assertEqual(response.status_code, 200)
        html = response.get_data(as_text=True)
        assets = re.findall(r'(?:src|href)="(/static/[^"]+)"', html)
        for asset in assets:
            self.assertEqual(client.get(asset).status_code, 200, asset)
        for asset in ('/static/vendor/three-0.128.0.min.js', '/static/globe-core.js', '/static/globe.js', '/static/globe.css', '/static/foot.js'):
            self.assertIn(asset, assets)
        self.assertNotIn('<script>', html)
        # the Cite and Methods dialogs are the explorer's own, word for word, so their links out come with them
        index = (ROOT / 'web' / 'index.html').read_text(encoding='utf-8')
        for dialog in ('cite-dialog', 'methods-dialog'):
            mark = f'<dialog id="{dialog}"'
            self.assertEqual(html[html.index(mark):html.index('</dialog>', html.index(mark))], index[index.index(mark):index.index('</dialog>', index.index(mark))])
        self.assertNotRegex(re.sub(r'<dialog .*?</dialog>', '', html, flags=re.S), r'(?:src|href)="https?://(?!bearbonesscience|doi.org)')
        self.assertNotRegex(html, r'src="https?://')
        self.assertIn('data-art-credit="Litter illustrations"', html)
        # Angeliki's litter credit only while her litter is on the globe: hidden at first (Debris starts off), shown with it
        self.assertIn('<p class="art-credit gx-credit" id="gx-litter-credit" data-art-credit="Litter illustrations" hidden></p>', html)
        self.assertIn('<input type="checkbox" role="switch" id="o-litter">', html)
        self.assertIn("$('gx-litter-credit').hidden = !S.litter;", (ROOT / 'web' / 'globe.js').read_text(encoding='utf-8'))
        self.assertIn('<a class="app-tablink" href="/globe" aria-current="page">Globe</a>', html)
        # the site's credit bar is the footer (release, licence, credits, Please cite as, Share this page), with its own rules
        self.assertIn('<footer class="site-foot"></footer>', html)
        self.assertNotIn('class="foot gut"', html)
        self.assertLess(html.index('/static/share.js'), html.index('/static/foot.js'))
        self.assertIn('<link rel="stylesheet" href="/static/foot.css">', html)
        self.assertIn('<link rel="stylesheet" href="/static/site.css">', html)
        # the facility symbols are shelved (Ed, 5 Dec 2026): no panel, script or drawings, but the code stays, switched off
        self.assertNotIn('Waste facilities', html)
        self.assertNotIn('Fig. 1', html)
        self.assertNotIn('sample', html.lower())
        for ident in ('globe-cv', 'gstage', 'glabels', 'g-pause', 'panel', 'card', 'burst'):
            self.assertIn(f'id="{ident}"', html)
        # no line about what faces you and no zoom readout (Ed, 6 Dec 2026)
        for ident in ('facing', 'zoomv'):
            self.assertNotIn(f'id="{ident}"', html)
        # the globe's own Find, Go to, municipal dots and zoom buttons gave way to the Maps tab's (5 Dec 2026)
        for ident in ('g-reset', 'mfind', 'o-muni', 'goto', 'z-in', 'z-out'):
            self.assertNotIn(f'id="{ident}"', html)
        # the site masthead comes first (the explorer's own, with its skip link); the globe's display controls sit under
        # Layers, beside the globe (6 Dec 2026)
        body = html[html.index('<body class="globe-page">') + len('<body class="globe-page">'):].lstrip()
        self.assertTrue(body.startswith('<a class="skip-link" href="#app-main">Skip to content</a>\n<header class="app-header">'), body[:120])
        self.assertNotIn('class="review', html)
        layers = html[html.index('<div id="map-layers-panel"'):html.index('<p id="map-prompt"')]
        for control in ('data-k="look"', 'id="o-fstyle"', 'id="o-fi"', 'id="o-smoke"', 'id="o-li"', 'data-k="amount"'):
            self.assertIn(control, layers)
        self.assertIn('href="/home-globe" class="trial-link"', html)
        page = (ROOT / 'web' / 'globe.js').read_text(encoding='utf-8')
        for path in ('/static/assets/home_world.json', '/static/assets/map_water.json', '/static/assets/globe/litter-atlas.png',
                     '/static/assets/globe/facility-drawings.png',
                     '/static/assets/globe/looks/relief.webp',
                     '/static/assets/globe/looks/satellite.jpg', '/static/assets/globe/looks/night.jpg'):
            self.assertIn(path, page)
            self.assertEqual(client.get(path).status_code, 200, path)
        self.assertIn("look: 'relief'", page)
        self.assertIn('EX = SPOTGlobeExplore.create({api, geo, meta,', page)
        # facility symbols, shelved: their script is not loaded and the page keeps them off (FACILITIES in the build script)
        self.assertNotIn('/static/globe-facilities.js', assets)
        self.assertIn('const FACILITIES = false;', page)
        self.assertIn("if (FACILITIES) ART.src = '/static/assets/globe/facility-drawings.png';", page)
        self.assertIn('if (FACILITIES && window.SPOTGlobeFacilities) FX = SPOTGlobeFacilities.create(api, {kinds: LAYERS', page)
        # fires and litter start off here (the trial homepage keeps them on)
        self.assertIn("const S = {fire: false, fstyle: 'blaze', smoke: 'grey', litter: false,", page)
        self.assertIn('<input type="checkbox" role="switch" id="o-fire">', html)
        self.assertIn('<input type="checkbox" role="switch" id="o-litter">', html)
        self.assertIn("const S = {fire: true,", (ROOT / 'web' / 'home-globe.js').read_text(encoding='utf-8'))
        # the lakes and the look load with the data, so the first picture is painted once
        self.assertIn("water: waterData || '/static/assets/map_water.json', look: preLook || null,", page)
        self.assertIn("if (S.look !== 'painted' && !preLook) applyLook();", page)
        # a place's card is the Maps tab's, with its facts and where the waste goes (globe-explore.js)
        explore = (ROOT / 'web' / 'globe-explore.js').read_text(encoding='utf-8')
        for name in ('M.popupMarkup(target, true, popupCtx())', 'M.placeFacts(M.placeOf(target, details, entities)'):
            self.assertIn(name, explore)
        for proc, col in (('P11', 'cont_disp_pct_gen'), ('P10', 'uncont_disp_pct_gen'), ('P12ii', 'incin_pct_gen'), ('P12i', 'compost_pct_gen'), ('P13', 'recy_pct_gen')):
            self.assertIn(f"col: '{col}', proc: '{proc}'", page)
            self.assertEqual(client.get('/api/values?level=national&family=processes&metric=' + proc).status_code, 200, proc)
        self.assertNotIn('sample-sites', page)
        # municipal areas, as on the municipal maps: shaded, with borders, picked by tap, for the country chosen at
        # Detail: Municipalities, as on the Maps tab
        for asset in ('/static/municipal_tiles.js', '/static/globe-municipal.js'):
            self.assertIn(asset, assets)
        self.assertNotIn('data-k="mshow"', html)
        self.assertIn('window.SPOTGlobeMunicipal.layer(api, {country: want, colour: muniColour', explore)
        self.assertIn('href="#src-gadm">GADM</a>', APP.test_client().get('/credits').get_data(as_text=True))  # credited on /credits
        core = (ROOT / 'web' / 'globe-core.js').read_text(encoding='utf-8')
        for name in ('function addTiles(def)', 'function pickTiles(clientX, clientY)', 'on.tile(th, ev)'):
            self.assertIn(name, core)
        helper = (ROOT / 'web' / 'globe-municipal.js').read_text(encoding='utf-8')
        self.assertIn('/api/municipal/tileset?country=', helper)
        self.assertNotIn('geojson', helper.lower())
        self.assertIn('setLook', (ROOT / 'web' / 'globe-core.js').read_text(encoding='utf-8'))
        self.assertNotIn('openly burned', (html + page).lower())
        # navigation: a link beside the tabs (not inside the tablist), a home card and the credits page
        home = client.get('/').get_data(as_text=True)
        tablist = re.search(r'<nav id="app-tabs"[^>]*>(.*?)</nav>', home, re.S).group(1)
        self.assertNotIn('/globe', tablist)
        self.assertIn('<a class="app-tablink" href="/globe">Globe</a>', home)
        self.assertIn('<a class="home-card" style="--card:var(--yellow)" href="/globe">Globe</a>', home)
        self.assertIn('<a href="/globe">Globe</a>', client.get('/credits').get_data(as_text=True))

    def test_lakes_and_rivers_show_over_municipal_areas(self):
        # Ed (4 Dec 2026): municipal areas hid lakes such as Lake Volta, and nobody lives there, so water goes on top
        core = (ROOT / 'web' / 'globe-core.js').read_text(encoding='utf-8')
        for name in ('function lakeMask(z, x, y, size)', 'function lakeCut(rec, img)', 'function lakesChanged()', 'function lakeRGB()',
                     'tileImage(rec, lakeCut(rec, Ly.def.paint(data)))', 'tileImage(r, lakeCut(r, def.paint(r.data)))'):
            self.assertIn(name, core)
        self.assertIn('def.water === false', core)  # a layer can still keep its lakes
        self.assertIn('const m = best.r.lake;', core)  # a click on a lake picks no municipality
        self.assertIn('(z - 6) / 4', core)  # rivers widen at deep zoom so they read over the areas

    def test_rivers_only_show_close_up(self):
        # Ed (5 Dec 2026): rivers much thinner zoomed out, appearing only as you zoom in, on the globes and the flat map
        core = (ROOT / 'web' / 'globe-core.js').read_text(encoding='utf-8')
        self.assertIn('const riverA = z =>', core)
        self.assertIn("WM.push({m, zoom: river ? t.river : t.zoom, river})", core)
        self.assertIn('rvMat.uniforms.uA.value = riverA(zoom) *', core)
        tiers = re.search(r'const WATER_TIERS = (\[.*?\]);', core).group(1)
        self.assertNotIn('river: 0', tiers)
        self.assertTrue(all(float(z) >= 3 for z in re.findall(r'river: ([0-9.]+)', tiers)), tiers)
        flat = (ROOT / 'web' / 'map.js').read_text(encoding='utf-8')
        self.assertIn('RIVERS_FROM = 5.5, RIVERS_FULL = 6.8', flat)
        self.assertIn("rivers = show > 0 ? pickIn(rivers, Math.max(RIVERS_FLOOR, z + RIVERS_EARLY), reach) : [];", flat)

    def test_globe_page_is_the_maps_tab_page_with_a_globe(self):
        # Ed (6 Dec 2026): "the two pages should look the same, the main difference is one has a flat map and the other a
        # globe". The Globe page is the Maps tab's own markup and styles: the same menu, left pane, title row, tools, key and
        # Save bar, with the globe on black, starry space in the map frame. The notes under the globe, the line about what
        # faces you, and Pause and the zoom readout beside the key have gone; Pause is a tool in the tools column.
        client = APP.test_client()
        html = client.get('/globe').get_data(as_text=True)
        index = (ROOT / 'web' / 'index.html').read_text(encoding='utf-8')
        # the same menu, with links in place of the explorer's tabs: Globe after Maps, then the Map + globe trial, How it
        # works last
        nav = html[html.index('<nav class="app-tabs"'):html.index('</nav>')]
        self.assertEqual(re.findall(r'<a class="app-tablink" href="([^"]+)"', nav), ['/#maps', '/globe', '/map-globe', '/#country', '/#charts', '/#compare', '/#data', '/methods'])
        self.assertIn('<a class="app-tablink" href="/globe" aria-current="page">Globe</a>', nav)
        ident = lambda page: page[page.index('<div class="app-identity">'):page.index('</header>')]
        self.assertEqual(ident(html), ident(index))
        self.assertIn('.app-tablink[aria-current="page"]{', (ROOT / 'web' / 'styles.css').read_text(encoding='utf-8'))
        # the same left pane and title row, word for word but for the names
        def part(page, a, b):
            i = page.index(a)
            return page[i:page.index(b, i)]
        pane = re.sub(r'\n *<!--.*?-->', '', part(index, '<aside class="analysis-controls map-controls"', '</aside>'), flags=re.S)
        self.assertEqual(part(html, '<aside class="analysis-controls map-controls"', '</aside>'),
                         pane.replace('aria-label="Map choices"', 'id="panel" aria-label="Globe choices"'))
        self.assertIn('data-open-methods data-methods-section="definitions" class="definitions-button"', html)
        self.assertEqual(part(html, '<div class="plot-heading">', '<div id="map-status"'),
                         part(index, '<div class="plot-heading">', '<div id="map-status"').replace('Reset map</button>', 'Reset globe</button>'))
        # the frame: the globe, the Maps tab's tools (and Pause) over it, the key along its foot; the Save bar under it
        frame = part(html, '<div class="map-stage globe-frame" id="globe-frame">', '<section id="map-compare-grid"')
        for text in ('id="globe-cv"', 'class="map-tools"', 'id="g-pause"', 'id="map-search-panel"', 'id="map-layers-panel"', 'id="map-popup"', 'id="gx-key"', 'id="map-legend"'):
            self.assertIn(text, frame)
        self.assertLess(frame.index('id="gx-key"'), frame.index('id="map-legend"'))
        save = (ROOT / 'web' / 'save.js').read_text(encoding='utf-8')
        self.assertIn("const frame = q('#globe-frame'); if (!frame || !q('#globe-cv')) return false; frame.after(bar);", save)
        self.assertIn("el: () => q('#globe-frame') || q('#map-stage'), crop: globeCrop, arrange: globeArrange,", save)
        for gone in ('About the globe', 'Lakes show at every zoom', 'Litter is drawn by', 'class="facing"', 'id="zoomv"', 'class="gtool"', 'gx-head', 'class="mast'):
            self.assertNotIn(gone, html)
        script = (ROOT / 'web' / 'globe.js').read_text(encoding='utf-8')
        self.assertIn("paused: () => pauseBtn.getAttribute('aria-pressed') === 'true',", script)
        self.assertNotIn("$('zoomv')", script)
        self.assertNotIn("$('facing')", script)
        # black, starry space, the stars brighter, more of them, twinkling and now and then glinting
        css = (ROOT / 'web' / 'globe.css').read_text(encoding='utf-8')
        self.assertIn('.globe-frame{flex:1 1 auto;', css)
        self.assertEqual(css, (ROOT / 'tools' / 'globe_page.css').read_text(encoding='utf-8'))
        self.assertIn("stars: {gain: 1.8, twinkle: 1, size: 1.35, more: 4}", script)
        core = (ROOT / 'web' / 'globe-core.js').read_text(encoding='utf-8')
        self.assertIn('const SO = o.stars || {}, sGain = SO.gain || 1, sTw = SO.twinkle || 0, sSize = SO.size || 1;', core)
        self.assertNotIn('stars:', (ROOT / 'web' / 'home-globe.js').read_text(encoding='utf-8'))
        # Cite and Methods open the explorer's own dialogs on both pages (foot.js)
        foot = (ROOT / 'web' / 'foot.js').read_text(encoding='utf-8')
        self.assertIn('function setupDialogs() {', foot)
        self.assertIn('setupDialogs(); renderCite();', foot)
        self.assertNotIn('function setupDialogs() {', (ROOT / 'web' / 'app.js').read_text(encoding='utf-8'))
        for dialog in ('cite-dialog', 'methods-dialog'):
            self.assertIn(f'<dialog id="{dialog}"', html)

    def test_maps_and_globe_share_one_sea(self):
        # Ed (6 Dec 2026): the sea was pale grey-blue on the flat map and deep blue on the globe; he chose one mid blue for both
        styles = (ROOT / 'web' / 'styles.css').read_text(encoding='utf-8')
        sea = re.search(r'--sea:(#[0-9a-f]{6})', styles).group(1)
        self.assertEqual(sea, '#72a0cf')
        self.assertIn('overflow:hidden;background:var(--sea);', styles)
        self.assertIn('.map-lakes{fill:var(--sea);', styles)
        self.assertNotIn('#c9d9e6;stroke:#fff;stroke-width:.6', styles)
        # the globe paints its sea from the same colour, a little darker towards the poles, and its lakes in it
        script = (ROOT / 'web' / 'globe.js').read_text(encoding='utf-8')
        globe_sea = re.search(r"sea: \{open: '(#[0-9a-f]{6})', mid: '#[0-9a-f]{6}', pole: '#[0-9a-f]{6}', shore: '[^']+', lake: '(#[0-9a-f]{6})'\}", script)
        self.assertIsNotNone(globe_sea)
        self.assertEqual(globe_sea.groups(), (sea, sea))
        core = (ROOT / 'web' / 'globe-core.js').read_text(encoding='utf-8')
        self.assertIn("const SEA_PAINT = {open: '#1b66b8', mid: '#1556a1', pole: '#0c3262', shore: 'rgba(70,156,224,.4)', lake: '#1f6cbd'};", core)
        self.assertIn('seaP = look.seaPaint || SEA_PAINT;', core)
        self.assertIn('o.sea.lake', core)
        # the trial homepage globe and the How it works figure keep the deep blue
        for page in ('home-globe.js', 'methods.js'):
            path = ROOT / 'web' / page
            if path.exists():
                self.assertNotIn('sea: {', path.read_text(encoding='utf-8'))

    def test_globe_relief_is_the_maps_tabs(self):
        # Ed (6 Dec 2026): the globe's oceans had no relief, and the flat map lets you set relief strength. The globe's Relief
        # look is now one picture of land and sea floor, shaded as relief.js does (tools/make_globe_relief.py), with the Maps
        # tab's strength slider under Globe look.
        client = APP.test_client()
        picture = client.get('/static/assets/globe/looks/relief.webp')
        self.assertEqual(picture.status_code, 200)
        from PIL import Image
        image = Image.open(io.BytesIO(picture.get_data()))
        self.assertEqual(image.size, (4096, 2048))
        image = image.convert('L')
        # the sea floor is shaded too: the open Pacific is not flat mid-grey as it was
        pacific = image.crop((int(20 / 360 * 4096), int(70 / 180 * 2048), int(60 / 360 * 4096), int(110 / 180 * 2048)))
        self.assertGreater(Image.Image.getextrema(pacific)[1] - Image.Image.getextrema(pacific)[0], 60)
        for gone in ('sea.jpg', 'relief.jpg'):
            self.assertFalse((ROOT / 'web' / 'assets' / 'globe' / 'looks' / gone).exists())
        self.assertLess(len(picture.get_data()), 1_300_000)
        tool = (ROOT / 'tools' / 'make_globe_relief.py').read_text(encoding='utf-8')
        relief = (ROOT / 'web' / 'relief.js').read_text(encoding='utf-8')
        for shared in ('const AZIMUTH = 315 * Math.PI / 180, ALTITUDE = 42 * Math.PI / 180;', 'lift = 30 * Math.min(1, depth / 120)',
                       'deep = 75 * Math.min(1, Math.max(0, (depth - 200) / 5300)) ** .6'):
            self.assertIn(shared, relief)
        for shared in ('az, alt = np.radians(315), np.radians(42)', 'lift = 30 * np.minimum(1, depth / 120)',
                       'deep = 75 * np.minimum(1, np.maximum(0, (depth - 200) / 5300)) ** .6', 'terrarium'):
            self.assertIn(shared, tool)
        script = (ROOT / 'web' / 'globe.js').read_text(encoding='utf-8')
        self.assertIn("relief: () => loadImg('/static/assets/globe/looks/relief.webp').then(relief => ({relief, sea: relief, reliefK: lookK(), seaK: lookK()})),", script)
        self.assertIn('const STRENGTH = {relief: 0.85, satellite: 0.62, night: 0.45};', script)
        self.assertIn("look: () => { strength = null; strengthControl(); applyLook(); },", script)
        self.assertIn("$('g-strength-label').textContent = S.look === 'relief' ? 'Relief strength' : 'Colour strength';", script)
        self.assertNotIn('sea.jpg', script)
        # the same slider as the Maps tab's, under Globe look
        html = (ROOT / 'web' / 'globe.html').read_text(encoding='utf-8')
        index = (ROOT / 'web' / 'index.html').read_text(encoding='utf-8')
        self.assertIn('<input type="range" id="map-colour" min="0" max="1" step=".05" value=".85">', index)
        self.assertIn('<label class="map-look-strength" for="g-strength"><span id="g-strength-label">Relief strength</span>'
                      '<input type="range" id="g-strength" min="0" max="1" step=".05" value=".85"></label>', html)
        self.assertLess(html.index('data-k="look"'), html.index('id="g-strength"'))

    def test_strength_sliders_go_down_to_nothing(self):
        # Ed (6 Dec 2026): "Let's have the minimum colour strength as fully transparent - so it's possible to remove the
        # layer". Colour strength and Relief strength reach 0 on the Maps tab and the globe, and 0 is kept as 0, not
        # taken for "no setting".
        index = (ROOT / 'web' / 'index.html').read_text(encoding='utf-8')
        html = (ROOT / 'web' / 'globe.html').read_text(encoding='utf-8')
        self.assertIn('id="map-colour" min="0"', index)
        self.assertIn('id="g-strength" min="0"', html)
        self.assertNotIn('min=".3"', index + html)
        maps = (ROOT / 'web' / 'map.js').read_text(encoding='utf-8')
        self.assertIn('const colourStrength = () => s.colour ?? lookNow().colour ?? 1;', maps)
        script = (ROOT / 'web' / 'globe.js').read_text(encoding='utf-8')
        self.assertIn('const lookK = () => strength != null ? strength : STRENGTH[S.look];', script)
        self.assertIn('const v = lookK() ?? 1;', script)
        self.assertNotIn('lookK() ||', script)
        # the globe paints 0 as nothing (not its default strength)
        core = (ROOT / 'web' / 'globe-core.js').read_text(encoding='utf-8')
        for zero_kept in ('look.seaK != null ? look.seaK', 'look.overlay != null ? look.overlay', 'look.reliefK != null ? look.reliefK'):
            self.assertIn(zero_kept, core)
        # the municipal areas over the satellite and night pictures fade with Colour strength, as the Maps tab's do
        self.assertIn("strength: () => S.look === 'satellite' || S.look === 'night' ? lookK() : 1,", script)
        explore = (ROOT / 'web' / 'globe-explore.js').read_text(encoding='utf-8')
        self.assertIn('looked() { fadeMunicipal(); api.kick(); },', explore)
        self.assertIn('opacity: muniStrength()', explore)
        self.assertIn('wl?.opacity?.(a);', explore)
        self.assertIn("palette: worldPalette, opacity: muniStrength()", explore)
        municipal = (ROOT / 'web' / 'globe-municipal.js').read_text(encoding='utf-8')
        self.assertIn('C.opacity = a => {', municipal)
        self.assertIn('opacity: o.opacity != null ? o.opacity : 1', municipal)
        self.assertIn('.has-basemap .map-tiles-host canvas{opacity:var(--map-colour,.78)}', (ROOT / 'web' / 'styles.css').read_text(encoding='utf-8'))

    def test_globe_opens_with_a_few_fewer_town_names(self):
        # Ed (6 Dec 2026): "slightly too many place names on the globe default": capitals as on the Maps tab, other towns a
        # quarter of a level later
        explore = (ROOT / 'web' / 'globe-explore.js').read_text(encoding='utf-8')
        self.assertIn('const shown = item => item.low <= z + 1, shownTown = item => item.low <= z + .75;', explore)
        self.assertIn('if (!shown(item)) break; if (item.extra === 1) placeLabel(item); }', explore)
        self.assertIn('if (!shownTown(item)) break; if (item.extra !== 1) placeLabel(item); }', explore)
        self.assertIn('const shown = item => item.low <= z + 1;', (ROOT / 'web' / 'map.js').read_text(encoding='utf-8'))

    def test_globe_works_like_the_maps_tab(self):
        # Ed (5 Dec 2026): the globe should select, open cards and compare as the flat map does, with its circles, pies,
        # two-variable map, street base map and place names. It uses the Maps tab's own markup, code and styles.
        client = APP.test_client()
        html = client.get('/globe').get_data(as_text=True)
        for ident in ('map-resolution', 'map-breadcrumb', 'map-status', 'map-grouping', 'map-style-box',
                      'map-profile-link', 'map-tool-search', 'map-tool-layers', 'map-zoom-in', 'map-zoom-out', 'map-back', 'map-fit',
                      'map-reset', 'map-search-input', 'map-search-results', 'map-layers-panel', 'map-prompt', 'map-popup', 'map-legend',
                      'map-attribution-line', 'map-compare', 'map-compare-actions', 'map-compare-tray', 'map-compare-grid',
                      'map-compare-save', 'map-compare-tab', 'map-live', 'map-reset-all', 'gx-marks'):
            self.assertIn(f'id="{ident}"', html)
        self.assertIn('data-level="municipal"', html)
        # the Maps tab's own stylesheets, then the globe's own parts (6 Dec 2026: globe-maps.css, a copy of some of them, has gone)
        self.assertLess(html.index('/static/styles.css'), html.index('/static/site.css'))
        self.assertLess(html.index('/static/site.css'), html.index('/static/globe.css'))
        self.assertNotIn('globe-maps.css', html)
        self.assertFalse((ROOT / 'web' / 'globe-maps.css').exists())
        # the Maps tab's code, then the globe's copy of its ways, then the globe, then Save and Share for Compare places
        order = [html.index(f'/static/{name}') for name in ('mapcompare.js', 'map.js', 'globe-core.js', 'globe-explore.js', 'globe.js', 'save.js')]
        self.assertEqual(order, sorted(order))
        explore = (ROOT / 'web' / 'globe-explore.js').read_text(encoding='utf-8')
        for name in ('SPOTMapCompare?.create({', 'M.legendParts(s, C, ramp, entities)', 'M.stepFor(', 'api.spanAt', 'BASEMAP_URL'):
            self.assertIn(name, explore)
        core = (ROOT / 'web' / 'globe-core.js').read_text(encoding='utf-8')
        for name in ('function outline(key, rings, style)', 'function spanAt(theta, z)', 'const getView = () =>', 'function setView(v, instant)',
                     "Ly.def.blend === 'multiply'", 'if (on.tap && on.tap(ev) !== false) return;'):
            self.assertIn(name, core)
        compare = (ROOT / 'web' / 'mapcompare.js').read_text(encoding='utf-8')
        self.assertIn('if (ctx.mark) {', compare)
        self.assertIn('ctx.linked ? ctx.linked()', compare)
        # "Open in the Charts tab" goes to /?places=A,B#charts
        self.assertIn("new URLSearchParams(location.search).get('places')", (ROOT / 'web' / 'app.js').read_text(encoding='utf-8'))
        # the street base map's tiles are allowed by the page's content policy
        response = client.get('/globe')
        self.assertIn('https://server.arcgisonline.com', response.headers.get('Content-Security-Policy', ''))

    def test_globe_names_places_without_highlights(self):
        # Ed (5 Dec 2026): place names everywhere on the globe, as on the Maps tab, and when zoomed in he wants to know
        # which countries and cities he is looking at.
        explore = (ROOT / 'web' / 'globe-explore.js').read_text(encoding='utf-8')
        # names are on from the start and after Reset all choices
        self.assertNotIn('labels: false', explore)
        self.assertEqual(explore.count("labels: true"), 2)
        self.assertIn('showNames();', explore)
        # Ed (6 Dec 2026): no highlighted names anywhere. The highest places are named like any other place: no blue
        # tags, no key line for them, and no boxed labels on the biggest emitters when Place names is off.
        css = (ROOT / 'web' / 'globe.css').read_text(encoding='utf-8')
        html = APP.test_client().get('/globe').get_data(as_text=True)
        for text in ('TOP_FILL', 'topPlaces', 'legend-top', '#1f5fbf', 'blue tag'):
            self.assertNotIn(text, explore)
            self.assertNotIn(text, css)
            self.assertNotIn(text, html)
        self.assertIn('topLabels: 0, name: nm,', (ROOT / 'web' / 'globe.js').read_text(encoding='utf-8'))
        # zoomed in, countries whose label point is out of view are named on their land in view, from grid points that are
        # not on a smoothed border of the globe's country grid
        self.assertIn('api.inView(13, true)', explore)
        core = (ROOT / 'web' / 'globe-core.js').read_text(encoding='utf-8')
        self.assertIn('inView(n, solid) {', core)
        self.assertIn('if (same < 3) continue;', core)
        self.assertNotIn('About the globe', html)

    def test_globe_starts_light(self):
        # one paint of the globe's picture at the start (lakes and look given as data), no glow or rim once the globe
        # fills the view, and the cheaper Lambert lighting once the sea's shine has faded out (from 3x)
        core = (ROOT / 'web' / 'globe-core.js').read_text(encoding='utf-8')
        self.assertIn('const paint = paintEarth(o.geo, TEXW, o.fill, null, water, seaLook());', core)
        self.assertIn("if (o.water && typeof o.water === 'object') addWater(o.water, true);", core)
        self.assertIn('if (look) setLook(look, true);', core)
        self.assertIn('glow.visible = rim.visible = edge;', core)
        self.assertIn('const lambMat = new T.MeshLambertMaterial({map: mapTex});', core)
        self.assertIn("WATER_DATA || '/static/assets/map_water.json'", (ROOT / 'web' / 'home-globe.js').read_text(encoding='utf-8'))
        # what the first picture needs starts downloading with the scripts; each preload must match a later fetch or image
        page = (ROOT / 'web' / 'globe.html').read_text(encoding='utf-8')
        js = (ROOT / 'web' / 'globe.js').read_text(encoding='utf-8')
        for path, kind in (('/static/assets/home_world.json', 'fetch" crossorigin'), ('/static/assets/map_water.json', 'fetch" crossorigin'),
                           ('/static/assets/globe/looks/relief.webp', 'image"')):
            self.assertIn(f'<link rel="preload" href="{path}" as="{kind}>', page)
            self.assertIn(path, js)
        self.assertIn("look: 'relief'", js)

    def test_both_globes_load_detailed_outlines_when_zoomed_in(self):
        # Natural Earth 1:10m coasts and borders in 30-degree squares, so municipal areas line up
        # with them once zoomed in; only the squares in view are loaded
        client = APP.test_client()
        index = client.get('/static/assets/globe/outline/index.json')
        self.assertEqual(index.status_code, 200)
        squares = index.get_json()['squares']
        self.assertIn('6_4', squares)  # West Africa
        square = client.get('/static/assets/globe/outline/6_4.json').get_json()
        self.assertEqual(square['scale'], 1000)
        self.assertTrue(square['fill'] and square['lines'])
        for page in ('globe.js', 'home-globe.js'):
            self.assertIn("outline: '/static/assets/globe/outline/'", (ROOT / 'web' / page).read_text(encoding='utf-8'), page)
        core = (ROOT / 'web' / 'globe-core.js').read_text(encoding='utf-8')
        for name in ('function outlineTick(t)', 'inView(n, solid)'):
            self.assertIn(name, core)
        self.assertIn('covers: coverOf(ts)', (ROOT / 'web' / 'globe-municipal.js').read_text(encoding='utf-8'))
        # map units the 1:50m boundaries keep whole (Puntland and Somalia, Iraqi Kurdistan, mainland Netherlands, Norway,
        # Syria) take their country's id, so they are coloured close up as on the Maps tab
        def ids_in(key):
            return {part[0] for part in client.get(f'/static/assets/globe/outline/{key}.json').get_json()['fill']}
        for key, wanted in (('7_3', {'SOM', 'KEN'}), ('7_4', {'IRQ', 'SYR'}), ('6_4', {'NLD', 'NOR'})):
            self.assertLessEqual(wanted, ids_in(key), key)
        sys.path.insert(0, str(ROOT / 'tools'))
        import prepare_globe_outline
        units, countries = prepare_globe_outline.crosswalk()
        for unit, country in (('SOX', 'SOM'), ('IRR', 'IRQ'), ('NLX', 'NLD'), ('NOW', 'NOR'), ('SYX', 'SYR')):
            self.assertNotIn(unit, units)
            self.assertEqual(units.get(country) or countries.get(country), country)

    def test_globes_keep_north_up_hold_still_and_zoom_smoothly(self):
        # Ed (4 Dec 2026): the globe ended up at an angle, kept turning, and one wheel click zoomed far too far
        core = (ROOT / 'web' / 'globe-core.js').read_text(encoding='utf-8')
        for name in ('function turnUp(dx, dy)', 'const zoomSmooth = f =>', 'function texPatch(box)', 'copyTextureToTexture'):
            self.assertIn(name, core)
        self.assertNotIn('setFromAxisAngle(AZ', core)  # no twist about the view
        self.assertIn("e.deltaMode === 1", core)  # wheel lines and pages count as pixels, each event capped at one click
        self.assertIn('inTurn(signal', (ROOT / 'web' / 'globe-municipal.js').read_text(encoding='utf-8'))
        client = APP.test_client()
        for path in ('/globe', '/home-globe'):
            html = client.get(path).get_data(as_text=True)
            self.assertNotIn('twist', html, path)
        self.assertIn('stays where you leave it', client.get('/home-globe').get_data(as_text=True))

    def test_both_globes_have_the_visitors(self):
        # Ed's hidden treat (4 Dec 2026): a faint saucer button brings two aliens who find the place full of plastic
        client = APP.test_client()
        for path in ('/globe', '/home-globe'):
            html = client.get(path).get_data(as_text=True)
            self.assertIn('<script src="/static/globe-aliens.js" defer></script>', html, path)
        self.assertEqual(client.get('/static/globe-aliens.js').status_code, 200)
        js = (ROOT / 'web' / 'globe-aliens.js').read_text(encoding='utf-8')
        self.assertIn('Oh my God, this place is full of plastic.', js)
        self.assertIn('s go somewhere else.', js)
        self.assertIn('prefers-reduced-motion', js)
        self.assertNotRegex(js, r'https?://')  # drawn in the page, nothing fetched

    def test_both_globes_have_the_standoff(self):
        # Ed's second treat (4 Dec 2026): a battle station comes to destroy the planet, until the overlord's son points out the
        # plastic. Our own characters and drawings; it loads before the page script so it can see where the globe sits
        client = APP.test_client()
        for path in ('/globe', '/home-globe'):
            html = client.get(path).get_data(as_text=True)
            tags = '<script src="/static/globe-aliens.js" defer></script>\n<script src="/static/globe-standoff.js" defer></script>\n'
            self.assertIn(tags, html, path)
            self.assertLess(html.index('globe-standoff.js'), html.index('globe.js"' if path == '/globe' else 'home-globe.js"'), path)
        self.assertEqual(client.get('/static/globe-standoff.js').status_code, 200)
        js = (ROOT / 'web' / 'globe-standoff.js').read_text(encoding='utf-8')
        for text in ('Daft Vader', 'It’s not worth it, Dad. They’ve already destroyed the place.', 'prefers-reduced-motion', "e.key === 'Escape'"):
            self.assertIn(text, js)
        self.assertNotRegex(js, r'https?://')  # drawn in the page, nothing fetched
        # one treat at a time
        self.assertIn('stage.dataset.egg', (ROOT / 'web' / 'globe-aliens.js').read_text(encoding='utf-8'))

    def test_municipal_globe_gives_one_countrys_units(self):
        client = APP.test_client()
        response = client.get('/api/municipal/globe?country=NGA')
        if response.status_code == 503:
            self.skipTest('Municipal results are not prepared here.')
        self.assertEqual(response.status_code, 200)
        payload = response.get_json()
        self.assertEqual(payload['columns'], ['id', 'name', 'area', 'population', 'plas_em', 'plas_burn_em', 'plas_debris_em',
                                              'plas_em_per_cap', 'col_cov_pct_gen_exc_lit', 'people_no_col', 'lon', 'lat',
                                              'wg', 'cont_disp_pct_gen', 'uncont_disp_pct_gen', 'incin_pct_gen', 'compost_pct_gen', 'recy_pct_gen'])
        self.assertTrue(payload['rows'])
        for row in payload['rows']:
            self.assertEqual(len(row), 18)
            self.assertGreater(row[12], 0)
            # the shares sent to the five kinds of facility never add up to more than all the waste
            self.assertLessEqual(sum(v or 0 for v in row[13:18]), 100.5)
            self.assertTrue(row[0].startswith('NGA.'))
            self.assertIsNotNone(row[4])
            if payload['positions'] and row[10] is not None:
                self.assertTrue(-180 <= row[10] <= 180 and -90 <= row[11] <= 90)
        self.assertEqual(payload['release']['version'], BUNDLE['release']['version'])
        for bad in ('country=XXX', 'country=NGA&country=GHA', 'country=NGA&metric=plas_em', ''):
            self.assertEqual(client.get('/api/municipal/globe?' + bad).status_code, 400, bad)

    def test_outline_map_places_a_column_for_every_country(self):
        world = json.loads((ROOT / 'web' / 'assets' / 'home_world.json').read_text(encoding='utf-8'))
        labels = world['labels']
        for entity in BUNDLE['entities']:
            self.assertIn(entity['id'], labels, entity['id'])
            lon, lat = labels[entity['id']]
            self.assertTrue(-180 <= lon <= 180 and -90 <= lat <= 90, entity['id'])
        self.assertTrue(world['features'])
        self.assertTrue(all(f['geometry']['type'] in ('Polygon', 'MultiPolygon') for f in world['features']))


if __name__ == '__main__':
    unittest.main()
