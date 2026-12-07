"""Map tiles from synthetic polygons only; no released vectors in fixtures."""
import base64
from contextlib import redirect_stdout
from io import BytesIO, StringIO
import math
from pathlib import Path
import sys
import threading
import time
import unittest
from unittest.mock import patch

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import test_municipal_geometry as fixtures
import municipal_geometry as geometry
import municipal_paint as paint
import municipal_tiles as tiles
from app import create_app


def tile_of(lon, lat, z):
    """XYZ tile and pixel (512 px tiles) containing a point."""
    n = 2 ** z
    x = (math.radians(lon) + math.pi) / (2 * math.pi) * n
    y = (-math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) + math.pi) / (2 * math.pi) * n
    return int(x), int(y), int((x % 1) * tiles.TILE), int((y % 1) * tiles.TILE)


def decode(body):
    image = Image.open(BytesIO(body))
    image.load()
    return image, np.asarray(image)


class TileRendering(unittest.TestCase):
    def setUp(self):
        self.fixture = fixtures.MunicipalGeometry()
        self.fixture.setUp()
        self.addCleanup(self.fixture.doCleanups)
        self.store = tiles.TileStore(self.fixture.store)
        self.ids = [native_id for native_id, _ in self.fixture.store.assignments('TST')]

    def tile(self, country, kind, z, x, y, unit=None):
        return self.store.tile(self.store.token, country, kind, z, x, y, unit)

    def unit_at(self, country, lon, lat, z=5):
        x, y, px, py = tile_of(lon, lat, z)
        body = self.tile(country, 'units', z, x, y)
        if body is None:
            return 0
        image, pixels = decode(body)
        self.assertEqual(image.size, (tiles.TILE, tiles.TILE))
        return int(pixels[py, px])

    def test_unit_tiles_hold_native_positions_with_holes_and_no_vectors(self):
        self.assertEqual(self.ids, sorted(self.ids))
        for lon, lat, expected in [(-5, 0, 'TST.1_1'), (5, 0, 'TST.2_1'), (-5, 15, 'TST.3_1'),
                                   (5, 15, 'TST.4_1'), (-6, -15, 'TST.5_1')]:
            self.assertEqual(self.ids[self.unit_at('TST', lon, lat) - 1], expected, (lon, lat))
            self.assertEqual(self.fixture.store.inspect('TST', lon, lat), expected)
        self.assertEqual(self.unit_at('TST', 0, -15), 0)   # the hole in TST.5_1
        self.assertEqual(self.unit_at('TST', 60, 0), 0)    # outside the country
        x, y, _, _ = tile_of(-5, 0, 5)
        image, _ = decode(self.tile('TST', 'units', 5, x, y))
        self.assertEqual(image.mode, 'I;16')

    def test_borders_are_antialiased_greyscale_on_unit_edges(self):
        x, y, px, py = tile_of(-5, 5, 5)   # TST.1_1's northern edge
        image, alpha = decode(self.tile('TST', 'borders', 5, x, y))
        self.assertEqual(image.mode, 'L')
        edge = alpha[py - 3:py + 4, px]
        self.assertGreater(edge.max(), 100)
        self.assertLessEqual(edge.max(), tiles.BORDER_ALPHA)
        self.assertTrue(((alpha > 0) & (alpha < edge.max())).any(), 'edges should be smoothed')
        x, y, px, py = tile_of(-5, 1, 5)
        self.assertEqual(decode(self.tile('TST', 'borders', 5, x, y))[1][py, px], 0)

    def test_outline_tiles_draw_only_the_selected_unit(self):
        unit = self.ids.index('TST.1_1') + 1
        x, y, px, py = tile_of(-10, 0, 6)
        image, rgba = decode(self.tile('TST', 'outline', 6, x, y, unit))
        self.assertEqual(image.mode, 'RGBA')
        self.assertTrue((rgba[..., 3] == 255).any())
        orange = (rgba[..., 0] == tiles.OUTLINE[1][0][0]) & (rgba[..., 1] == tiles.OUTLINE[1][0][1])
        self.assertTrue(orange.any())
        far = tile_of(15, 15, 6)
        self.assertIsNone(self.tile('TST', 'outline', 6, far[0], far[1], unit))
        for invalid in (0, len(self.ids) + 1):
            with self.assertRaises(ValueError):
                self.tile('TST', 'outline', 6, x, y, invalid)

    def test_dateline_unit_appears_in_both_edge_columns(self):
        z = 4
        east = self.tile('DAT', 'units', z, 2 ** z - 1, 2 ** (z - 1) - 1)
        west = self.tile('DAT', 'units', z, 0, 2 ** (z - 1) - 1)
        for body in (east, west):
            self.assertIsNotNone(body)
            self.assertEqual(int(decode(body)[1].max()), 1)

    def test_prepared_paint_cache_and_canonical_fallback_give_identical_tiles(self):
        fallback = {key: self.tile('TST', kind, 5, x, y) for key, (kind, x, y) in
                    {'u': ('units', 15, 15), 'b': ('borders', 15, 15), 'h': ('units', 16, 17)}.items()}
        with redirect_stdout(StringIO()):
            paint.build(self.fixture.output, self.fixture.output / 'paint')
        prepared = tiles.TileStore(geometry.GeoStore(self.fixture.output))
        self.assertEqual(prepared.geometry.paint_store.status, 'ready')
        with patch('municipal_tiles.projected_feature', side_effect=AssertionError('Cache should supply shapes')):
            for key, (kind, x, y) in {'u': ('units', 15, 15), 'b': ('borders', 15, 15), 'h': ('units', 16, 17)}.items():
                self.assertEqual(prepared.tile(prepared.token, 'TST', kind, 5, x, y), fallback[key], key)

    def test_store_validates_requests_caches_tiles_and_bounds_levels(self):
        with self.assertRaises(tiles.StaleTileVersion):
            self.store.tile('old-version', 'TST', 'units', 0, 0, 0)
        for z, x, y in ((-1, 0, 0), (tiles.MAX_ZOOM + 1, 0, 0), (2, 4, 0), (2, 0, 4), (1.0, 0, 0)):
            with self.assertRaises(ValueError):
                self.tile('TST', 'units', z, x, y)
        with self.assertRaises(ValueError):
            self.tile('TST', 'labels', 1, 0, 0)
        with self.assertRaises(FileNotFoundError):
            self.tile('XXX', 'units', 1, 0, 0)
        with patch('municipal_tiles.render_units_and_borders', wraps=tiles.render_units_and_borders) as render:
            first = self.tile('TST', 'units', 3, 4, 4)
            self.assertEqual(self.tile('TST', 'units', 3, 4, 4), first)
            self.tile('TST', 'borders', 3, 4, 4)
            self.assertEqual(render.call_count, 1)
            self.assertIsNone(self.tile('TST', 'units', 3, 0, 0))   # empty ocean tile, cached too
            self.assertIsNone(self.tile('TST', 'units', 3, 0, 0))
            self.assertEqual(render.call_count, 2)
        for z in range(tiles.LEVEL_SLOTS + 3):
            self.tile('TST', 'units', z, 2 ** z // 2, 2 ** z // 2)
        self.assertLessEqual(len(self.store.levels), tiles.LEVEL_SLOTS)

    def test_tileset_lists_native_ids_in_tile_order(self):
        result = self.store.tileset('TST')
        self.assertTrue(result['available'])
        self.assertEqual(result['ids'], self.ids)
        self.assertEqual(result['path'], f'/api/municipal/tiles/{self.store.token}/TST')
        self.assertEqual(result['bounds'], self.fixture.store.metadata('TST')['bounds'])
        self.assertFalse(self.store.tileset('XXX')['available'])
        self.assertFalse(tiles.TileStore(geometry.GeoStore(self.fixture.base / 'absent')).tileset('TST')['available'])

    def test_coverage_holds_every_tile_with_something_drawn(self):
        coverage = self.store.tileset('TST')['coverage']
        self.assertEqual(len(coverage), tiles.COVER_ZOOM + 1)

        def covered(z, x, y, country_coverage=None):
            x0, y0, cols, rows, bits = (country_coverage or coverage)[z]
            i, j = (x - x0) % 2 ** z, y - y0
            if i >= cols or not 0 <= j < rows:
                return False
            k = j * cols + i
            return bool(base64.b64decode(bits)[k >> 3] >> (7 - (k & 7)) & 1)

        for z in range(6):
            drawn = empty = 0
            for x in range(2 ** z):
                for y in range(2 ** z):
                    if self.tile('TST', 'units', z, x, y) or self.tile('TST', 'borders', z, x, y):
                        self.assertTrue(covered(z, x, y), (z, x, y))
                        drawn += 1
                    elif not covered(z, x, y):
                        empty += 1
            self.assertGreater(drawn, 0, z)
            if z >= 3:
                self.assertGreater(empty, 2 ** (2 * z) // 2, 'most of the world is never asked for')
        # a unit across 180 degrees is covered in both edge columns (the columns wrap round the world)
        dateline = self.store.tileset('DAT')['coverage']
        self.assertTrue(covered(4, 2 ** 4 - 1, 2 ** 3 - 1, dateline) and covered(4, 0, 2 ** 3 - 1, dateline))
        self.assertFalse(covered(4, 2 ** 3, 2 ** 3 - 1, dateline))

    def test_one_render_per_square_when_units_and_borders_are_asked_together(self):
        calls, real = [], tiles.render_units_and_borders

        def slow(*args):
            calls.append(args[1:])
            time.sleep(0.05)
            return real(*args)
        with patch('municipal_tiles.render_units_and_borders', side_effect=slow):
            threads = [threading.Thread(target=self.tile, args=('TST', kind, 4, 7, 7)) for kind in ('units', 'borders', 'units')]
            for thread in threads:
                thread.start()
            for thread in threads:
                thread.join()
        self.assertEqual(calls, [(4, 7, 7)])
        self.assertEqual(self.store.rendering, {})

    def test_display_level_follows_zoom_like_the_png_renderer(self):
        self.assertEqual(tiles.tile_tolerance(20, 0), paint.LODS[0])
        self.assertEqual(tiles.tile_tolerance(0, 0), paint.LODS[-1])
        levels = [tiles.tile_tolerance(z, 0) for z in range(21)]
        self.assertEqual(levels, sorted(levels, reverse=True))
        self.assertTrue(set(levels) <= set(paint.LODS))
        self.assertLessEqual(tiles.tile_tolerance(6, 60), tiles.tile_tolerance(6, 0))

    def test_world_tiles_number_every_country_after_the_ones_before(self):
        world = self.store.world_tileset()
        self.assertTrue(world['available'])
        self.assertEqual((world['country'], world['path'], world['max_zoom']),
                         (tiles.WORLD, f'/api/municipal/tiles/{self.store.token}/{tiles.WORLD}', tiles.WORLD_MAX_ZOOM))
        # countries A to Z, each its own units in tile order, numbered on from the last
        dat = [native_id for native_id, _ in self.fixture.store.assignments('DAT')]
        self.assertEqual(world['ids'], dat + self.ids)
        self.assertEqual(world['countries'], [['DAT', 0, len(dat)], ['TST', len(dat), len(self.ids)]])
        for lon, lat in [(-5, 0), (5, 15), (-6, -15)]:
            own = self.unit_at('TST', lon, lat, 4)
            self.assertEqual(self.unit_at(tiles.WORLD, lon, lat, 4), len(dat) + own, (lon, lat))
        self.assertEqual(self.unit_at(tiles.WORLD, 0, -15, 4), 0)   # TST.5_1's hole stays empty
        self.assertEqual(self.unit_at(tiles.WORLD, 179.5, 0, 4), 1)  # DAT.1_1, across 180 degrees
        # only whole-world levels, and never a selected unit's outline
        with self.assertRaises(ValueError):
            self.tile(tiles.WORLD, 'units', tiles.WORLD_MAX_ZOOM + 1, 0, 0)
        with self.assertRaises(ValueError):
            self.tile(tiles.WORLD, 'outline', 2, 2, 1, 1)
        # every square with something drawn is in the coverage map
        coverage = world['coverage']
        for z in range(4):
            x0, y0, cols, rows, bits = coverage[z]
            bits = base64.b64decode(bits)
            for x in range(2 ** z):
                for y in range(2 ** z):
                    i, j = (x - x0) % 2 ** z, y - y0
                    covered = i < cols and 0 <= j < rows and bool(bits[(j * cols + i) >> 3] >> (7 - ((j * cols + i) & 7)) & 1)
                    if self.tile(tiles.WORLD, 'units', z, x, y):
                        self.assertTrue(covered, (z, x, y))

    def test_world_is_unavailable_when_its_units_overflow_a_tile(self):
        with patch.object(tiles, 'MAX_UNITS', len(self.ids)):
            store = tiles.TileStore(self.fixture.store)
            self.assertEqual(store.world_tileset(), {'available': False, 'country': tiles.WORLD})
            with self.assertRaises(FileNotFoundError):
                store.tile(store.token, tiles.WORLD, 'units', 1, 0, 0)


class TileRoutes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = create_app()
        cls.client = cls.app.test_client()
        cls.store = cls.app.extensions['municipal_tiles']

    def test_tile_responses_are_immutable_and_empty_tiles_are_no_content(self):
        with patch.object(self.store, 'tile', return_value=b'png-bytes') as tile:
            response = self.client.get('/api/municipal/tiles/abc/ROU/units/7/72/45.png')
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.mimetype, 'image/png')
            self.assertEqual(response.data, b'png-bytes')
            self.assertEqual(response.headers['Cache-Control'], 'public, max-age=31536000, immutable')
            tile.assert_called_once_with('abc', 'ROU', 'units', 7, 72, 45)
            outline = self.client.get('/api/municipal/tiles/abc/ROU/outline/3/7/72/45.png')
            self.assertEqual(outline.status_code, 200)
            tile.assert_called_with('abc', 'ROU', 'outline', 7, 72, 45, 3)
        with patch.object(self.store, 'tile', return_value=None):
            response = self.client.get('/api/municipal/tiles/abc/ROU/borders/7/0/0.png')
            self.assertEqual(response.status_code, 204)
            self.assertEqual(response.data, b'')
            self.assertIn('immutable', response.headers['Cache-Control'])

    def test_stale_versions_invalid_selectors_and_missing_geometry(self):
        with patch.object(self.store, 'tile', side_effect=tiles.StaleTileVersion('old')):
            response = self.client.get('/api/municipal/tiles/old/ROU/units/1/0/0.png')
            self.assertEqual(response.status_code, 404)
            self.assertEqual(response.headers['Cache-Control'], 'no-store')
            self.assertEqual(response.get_json()['error']['code'], 'stale_tiles')
        with patch.object(self.store, 'tile', return_value=b'png') as tile:
            for path in ('/api/municipal/tiles/abc/XYZ/units/1/0/0.png',
                         '/api/municipal/tiles/abc/ROU/units/1/0/0.png?metric=plas_em'):
                self.assertEqual(self.client.get(path).status_code, 400, path)
            for path in ('/api/municipal/tiles/abc/ROU/labels/1/0/0.png',
                         '/api/municipal/tiles/abc/ROU/units/-1/0/0.png'):
                self.assertEqual(self.client.get(path).status_code, 404, path)
            tile.assert_not_called()
        with patch.object(self.store, 'tile', side_effect=ValueError('Use a map tile within the supported zoom range.')):
            self.assertEqual(self.client.get('/api/municipal/tiles/abc/ROU/units/30/0/0.png').status_code, 400)
        with patch.object(self.store, 'tile', side_effect=FileNotFoundError()):
            self.assertEqual(self.client.get('/api/municipal/tiles/abc/ROU/units/1/0/0.png').status_code, 503)

    def test_tileset_is_rechecked_and_rejects_bad_selectors(self):
        payload = {'available': True, 'country': 'ROU', 'token': 'abc', 'ids': ['ROU.1_1']}
        with patch.object(self.store, 'tileset', return_value=payload):
            response = self.client.get('/api/municipal/tileset?country=ROU')
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.get_json(), payload)
            self.assertEqual(response.headers['Cache-Control'], 'no-cache')
        for query in ('', '?country=XYZ', '?country=ROU&country=ROU', '?country=ROU&metric=plas_em'):
            self.assertEqual(self.client.get('/api/municipal/tileset' + query).status_code, 400, query)

    def test_world_values_follow_the_world_tile_order(self):
        world = {'available': True, 'country': 'WLD', 'token': 'abc', 'ids': ['TST.2_1', 'TST.1_1', 'DAT.1_1']}
        app = create_app()   # its own cache of world files
        client, municipal = app.test_client(), app.extensions['municipal_store']
        with patch.object(app.extensions['municipal_tiles'], 'world_tileset', return_value=world), \
                patch.object(municipal, 'world_means', return_value={'TST.1_1': 1234.5678, 'TST.2_1': None, 'DAT.1_1': float('nan')}) as means, \
                patch.object(municipal, 'world_population', return_value={'TST.1_1': 10.0, 'TST.2_1': 0.0}):
            response = client.get('/api/municipal/world/values?metric=plas_em')
            self.assertEqual(response.status_code, 200)
            payload = response.get_json()
            self.assertEqual((payload['metric'], payload['statistic'], payload['token'], payload['count']), ('plas_em', 'Mean', 'abc', 3))
            self.assertEqual(payload['mean'], [None, 1235.0, None])
            self.assertEqual(response.headers['Cache-Control'], 'no-cache')
            again = client.get('/api/municipal/world/values?metric=plas_em', headers={'If-None-Match': response.headers['ETag']})
            self.assertEqual(again.status_code, 304)
            self.assertEqual(means.call_count, 1)
            self.assertEqual(client.get('/api/municipal/world/population').get_json()['population'], [0.0, 10.0, None])
        for query in ('metric=nope', 'metric=plas_em&metric=plas_em', 'country=TST'):
            self.assertEqual(self.client.get('/api/municipal/world/values?' + query).status_code, 400, query)
        self.assertEqual(self.client.get('/api/municipal/world/population?x=1').status_code, 400)


if __name__ == '__main__':
    unittest.main()
