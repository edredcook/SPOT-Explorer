"""The emission boundary figures at /emissions: a trial page under "How it works"."""
from __future__ import annotations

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

BUNDLE = json.loads((ROOT / 'data' / 'results.json').read_text(encoding='utf-8'))
APP = create_app()
FIGURE = ROOT / 'web' / 'emissions'


class EmissionBoundaryPageTests(unittest.TestCase):
    def test_emission_boundary_is_a_trial_page_under_how_it_works(self):
        # Ed (17 Dec 2026): "a separate animated image based on the concept of emissions ... describing material moving
        # from the human controlled systems into the environment". Its own page, same-origin scripts only, not indexed,
        # with the one dark footer. The masthead is full, so the page sits under "How it works": a strip of two links
        # under the masthead joins it to /methods, and the Methods dialog links to both.
        client = APP.test_client()
        response = client.get('/emissions')
        self.assertEqual(response.status_code, 200)
        html = response.get_data(as_text=True)
        assets = re.findall(r'(?:src|href)="(/static/[^"]+)"', html)
        for asset in assets:
            self.assertEqual(client.get(asset).status_code, 200, asset)
        scripts = [f'/static/emissions/{name}.js' for name in ('scene', 'life', 'ui', 'hundred', 'cases', 'boot')]
        # the drawing is built before the moving layer, both before the page around them, and boot.js starts all three
        self.assertEqual([asset for asset in assets if asset in scripts], scripts)
        for asset in ('/static/methods.css', '/static/howtabs.css', '/static/emissions/ef.css', '/static/emissions/page.css',
                      '/static/foot.css', '/static/share.js', '/static/foot.js'):
            self.assertIn(asset, assets)
        self.assertLess(assets.index('/static/foot.js'), assets.index('/static/emissions/boot.js'))  # boot.js asks foot.js for the credit
        self.assertNotIn('<script>', html)  # the site's content security policy allows no inline script
        self.assertNotRegex(html, r'(?:src|href)="https?://')
        self.assertIn('<meta name="robots" content="noindex">', html)
        self.assertEqual(html.count('<footer class="site-foot"></footer>'), 1)
        self.assertIn('<div id="ef" data-base="/static/emissions/" data-year="%d"></div>' % BUNDLE['release']['model_year'], html)
        for holder in ('<div id="ef100"></div>', '<div id="efq"></div>', 'Trial for feedback'):
            self.assertIn(holder, html)
        # under How it works, on both of its pages
        self.assertIn('<a href="/methods" aria-current="true">How it works</a>', html)
        strip = lambda page: page[page.index('<nav class="howtabs gut"'):page.index('</nav>', page.index('<nav class="howtabs gut"'))]
        self.assertIn('<a href="/methods">How SPOT is built</a>', strip(html))
        self.assertIn('<a href="/emissions" aria-current="page">What counts as an emission</a>', strip(html))
        methods = client.get('/methods').get_data(as_text=True)
        self.assertIn('<a href="/methods" aria-current="page">How SPOT is built</a>', strip(methods))
        self.assertIn('<a href="/emissions">What counts as an emission</a>', strip(methods))
        self.assertIn('/static/howtabs.css', methods)
        for page in ('/', '/globe', '/map-globe'):
            dialog = client.get(page).get_data(as_text=True)
            dialog = dialog[dialog.index('<dialog id="methods-dialog"'):]
            self.assertIn('<p><a href="/emissions">What counts as an emission: where SPOT draws the line, animated</a></p>', dialog, page)

    def test_figure_scripts_stay_on_the_site_and_wait_for_the_reader(self):
        client = APP.test_client()
        for name in ('sprites.json', 'places.json'):
            self.assertEqual(client.get(f'/static/emissions/{name}').status_code, 200)
        for path in sorted(FIGURE.glob('*.js')):
            js = path.read_text(encoding='utf-8')
            self.assertNotRegex(js, r'(?:fetch|import)\(\s*[\'"`]https?:', path.name)
            self.assertNotIn('eval(', js, path.name)
            self.assertNotIn('setInterval', js, path.name)
        ui = (FIGURE / 'ui.js').read_text(encoding='utf-8')
        # Ed (16 Dec 2026, of the Methods figure): the reader clicks through the steps one at a time; nothing moves on
        # to the next step by itself. Numbered buttons, Back and Next, and the arrow keys.
        for hook in ('<button class="ef-nav prev" type="button">Back</button>', '<button class="ef-nav next" type="button">Next</button>',
                     "e.key === 'ArrowRight'", "e.key === 'ArrowLeft'"):
            self.assertIn(hook, ui)
        self.assertNotRegex(ui, r'setTimeout\([^)]*go\(st\.step \+ 1\)')
        # the pieces every figure draws with are in the sprite sheet
        sprites = json.loads((FIGURE / 'sprites.json').read_text(encoding='utf-8'))
        for name in ('houses', 'landfill', 'efw', 'recbin', 'dumpheap', 'pickup', 'pile', 'tile_unc', 'tile_col', 'tile_lit',
                     'tile_dis', 'tile_rej', 'bottle', 'bag', 'flame_big'):
            self.assertIn(name, sprites)
            self.assertTrue(sprites[name]['b'].startswith('<'), name)
        # Angeliki is credited in a caption under each figure (Ed, 3 Dec 2026), through foot.js's standard line
        boot = (FIGURE / 'boot.js').read_text(encoding='utf-8')
        self.assertEqual(boot.count('credit: by('), 3)
        self.assertIn("window.SPOTFoot.artCredit(what)", boot)
        for module in ('ui.js', 'hundred.js', 'cases.js'):
            self.assertIn('<p class="ef-credit">\' + (opt.credit || ', (FIGURE / module).read_text(encoding='utf-8'), module)

    def test_figure_numbers_are_the_release_means(self):
        sys.path.insert(0, str(ROOT / 'tools'))
        try:
            import build_emissions_places
        finally:
            sys.path.pop(0)
        text = (FIGURE / 'places.json').read_text(encoding='utf-8')
        self.assertEqual(text, build_emissions_places.build(BUNDLE))  # run tools/build_emissions_places.py after a new release
        places = json.loads(text)
        world, outputs = places['world'], BUNDLE['aggregated']['world:world']['outputs']
        mean = lambda key: outputs[key]['Mean']
        self.assertAlmostEqual(world['em'] / mean('plas_em'), 1, places=3)
        self.assertAlmostEqual(world['pct'], mean('plas_em_pct_pwg'), places=1)
        self.assertAlmostEqual((world['deb'] + world['burn']) / world['em'], 1, places=2)
        self.assertEqual(sum(1 for place in places.values() if place['k'] == 'group'), 5)
        self.assertGreater(sum(1 for place in places.values() if place['k'] == 'country'), 200)
        for key, place in places.items():
            # the eight sources add up to all of the plastic emitted, wherever any is
            if place['em'] > 0:
                self.assertAlmostEqual(sum(share or 0 for share in place['s']), 100, delta=1.5, msg=key)
            self.assertLessEqual(place['em'], place['pwg'] * 1.0001, key)


if __name__ == '__main__':
    unittest.main()
