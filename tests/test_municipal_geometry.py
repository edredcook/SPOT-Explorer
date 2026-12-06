"""Synthetic polygons only: no released or third-party vectors in fixtures."""
from __future__ import annotations

from io import BytesIO
from contextlib import closing
import json
import math
from pathlib import Path
import sqlite3
import struct
import sys
import tempfile
import unittest
from unittest.mock import patch

from PIL import Image
from shapely import to_wkb
from shapely.geometry import MultiPolygon, Polygon, box
from shapely.geometry.base import BaseGeometry

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from municipal_geometry import (GeoStore, MISSING_COLOUR, RAMP, area_km2, colour,
                                 circular_bounds, paint_tolerance, palette_for,
                                 project, project_ring, SELECTION_FILL, SELECTION_ORANGE)
from scripts.prepare_municipal_geometry import (cache_path, copy_ready, digest_file,
                                               prepare, validated_ready)


class MunicipalGeometry(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.base = Path(self.temporary.name)
        self.source = self.base / 'synthetic.gpkg'
        self.output = self.base / 'private'
        self.registry = {}
        polygons = [
            ('TST.1_1', 'TST', 'West', box(-10, -5, 0, 5)),
            ('TST.2_1', 'TST', 'East', box(0, -5, 10, 5)),
            ('TST.3_1', 'TST', 'West', box(-10, 10, 0, 20)),
            ('TST.4_1', 'TST', 'East', box(0, 10, 10, 20)),
            ('TST.5_1', 'TST', 'South', Polygon([(-10,-20),(10,-20),(10,-10),(-10,-10),(-10,-20)],
                                              [[(-2,-18),(-2,-12),(2,-12),(2,-18),(-2,-18)]])),
            ('DAT.1_1', 'DAT', 'Islands', Polygon([(179,-5),(-179,-5),(-179,5),(179,5),(179,-5)])),
        ]
        with closing(sqlite3.connect(self.source)) as connection:
            connection.execute('CREATE TABLE gpkg_geometry_columns(table_name TEXT,column_name TEXT,geometry_type_name TEXT,srs_id INTEGER,z INTEGER,m INTEGER)')
            connection.execute("INSERT INTO gpkg_geometry_columns VALUES('synthetic','geom','POLYGON',4326,0,0)")
            connection.execute('CREATE TABLE synthetic(Unique_ID TEXT,geom BLOB)')
            for native_id, country, area, geometry in polygons:
                self.registry[native_id] = {'id': native_id, 'country_id': country, 'country': 'Synthetic ' + country, 'name_1': area}
                header = b'GP\x00\x01' + struct.pack('<i', 4326)
                connection.execute('INSERT INTO synthetic VALUES(?,?)', (native_id, header + to_wkb(geometry)))
            connection.commit()
        prepare(self.source, self.registry, self.output, tolerance=0, verify_release=False)
        self.store = GeoStore(self.output)

    def test_areas_are_measured_on_the_ellipsoid_with_holes_and_the_dateline(self):
        # The WGS84 surface is 510,065,621.7 km²; a 1° cell at the equator 12,308.5 km².
        self.assertAlmostEqual(area_km2(box(-180, -90, 180, 90)), 510_065_621.7, delta=1)
        self.assertAlmostEqual(area_km2(box(0, 0, 1, 1)), 12_308.46, delta=.05)
        self.assertLess(area_km2(box(0, 60, 1, 61)), area_km2(box(0, 0, 1, 1)) * .51)
        areas = self.store.unit_areas('TST')
        self.assertAlmostEqual(areas['TST.1_1'], areas['TST.2_1'], places=6)
        self.assertAlmostEqual(areas['TST.5_1'], area_km2(box(-10, -20, 10, -10)) - area_km2(box(-2, -18, 2, -12)), places=3)
        # A unit across the dateline is 2° wide, not 358°.
        self.assertAlmostEqual(self.store.unit_areas('DAT')['DAT.1_1'], area_km2(box(0, -5, 2, 5)), places=3)
        self.assertIs(self.store.unit_areas('TST'), areas)
        with self.assertRaises(FileNotFoundError):
            self.store.unit_areas('ZZZ')

    def test_projection_matches_d3_mercator_coordinates_and_clips_poles(self):
        x, y = project(0, 0, 100, 200, 200)
        self.assertAlmostEqual(x, 200)
        self.assertAlmostEqual(y, 200)
        x, y = project(90, 45, 100, 200, 200)
        self.assertAlmostEqual(x, 200 + 50 * math.pi)
        self.assertAlmostEqual(y, 200 - 100 * math.log(math.tan(3 * math.pi / 8)))
        self.assertEqual(project(0, 90, 1, 0, 0), project(0, 85.0511287798066, 1, 0, 0))

    def test_native_id_hits_holes_and_exact_area_membership(self):
        self.assertEqual(self.store.inspect('TST', -5, 0), 'TST.1_1')
        self.assertEqual(self.store.inspect('TST', 5, 15), 'TST.4_1')
        self.assertIsNone(self.store.inspect('TST', -5, 0, 'East'))
        self.assertIsNone(self.store.inspect('TST', 0, -15))
        self.assertIsNone(self.store.inspect('TST', 80, 0))
        self.assertEqual(self.store.metadata('TST')['count'], 5)
        self.assertEqual({row['id']: row['count'] for row in self.store.metadata('TST')['areas']}, {'West': 2, 'East': 2, 'South': 1})

    def test_png_colours_zero_from_the_scale_and_only_missing_grey(self):
        values = {'TST.1_1': 0, 'TST.2_1': None, 'TST.3_1': -1e-14, 'TST.4_1': 10, 'TST.5_1': {'value': 5}}
        image = Image.open(BytesIO(self.store.render_png('TST', values, None, 400, 400, 400, 200, 200, 10)))
        def pixel(lon, lat):
            x, y = project(lon, lat, 400, 200, 200)
            return image.getpixel((round(x), round(y)))
        # A zero is a value: it takes the first ramp colour, never the grey.
        self.assertEqual(pixel(-5, 0), (*RAMP[0], 255))
        self.assertEqual(colour(0, 10), (*RAMP[0], 255))
        self.assertNotEqual(pixel(-5, 0), MISSING_COLOUR)
        self.assertEqual(pixel(5, 0), MISSING_COLOUR)
        self.assertEqual(pixel(-5, 15), colour(-1e-14, 10))
        self.assertEqual(pixel(-5, 15), pixel(-5, 0))
        self.assertEqual(pixel(5, 15), colour(10, 10))
        self.assertEqual(pixel(0, -15)[3], 0)
        self.assertEqual(colour(float('nan'), 10), MISSING_COLOUR)
        filtered = Image.open(BytesIO(self.store.render_png('TST', values, 'East', 400, 400, 400, 200, 200, 10)))
        x, y = project(-5, 0, 400, 200, 200)
        self.assertEqual(filtered.getpixel((round(x), round(y)))[3], 0)
        self.assertEqual(values['TST.3_1'], -1e-14)

    def test_antimeridian_bounds_rendering_and_hit_detection(self):
        bounds = self.store.metadata('DAT')['bounds']
        self.assertEqual(bounds, [179, -5, -179, 5])
        self.assertEqual(self.store.inspect('DAT', 179.5, 0), 'DAT.1_1')
        self.assertEqual(self.store.inspect('DAT', -179.5, 0), 'DAT.1_1')
        self.assertIsNone(self.store.inspect('DAT', 0, 0))
        image = Image.open(BytesIO(self.store.render_png('DAT', {'DAT.1_1': 1}, None, 400, 200, 1000, 200 - 1000 * math.pi, 100, 1)))
        self.assertNotEqual(image.getpixel((200, 100))[3], 0)
        self.assertEqual(circular_bounds([(-10,-5,10,5)]), [-10,-5,10,5])

    def test_missing_corrupt_and_mismatched_assets_fail_closed(self):
        missing = GeoStore(self.base / 'absent')
        self.assertFalse(missing.metadata()['available'])
        with self.assertRaises(FileNotFoundError):
            missing.inspect('TST', 0, 0)
        with (self.output / 'geometry.sqlite').open('ab') as stream:
            stream.write(b'corruption')
        corrupted = GeoStore(self.output)
        self.assertFalse(corrupted.metadata('TST')['available'])
        with self.assertRaises(FileNotFoundError):
            corrupted.render_png('TST', {}, None, 100, 100, 1, 0, 0, 1)
        self.assertFalse(self.store.metadata('XXX')['available'])
        with self.assertRaises(ValueError):
            self.store.render_png('TST', {}, None, 2001, 100, 1, 0, 0, 1)

    def test_registry_mismatch_does_not_publish_ready_manifest(self):
        registry = dict(self.registry)
        registry['unmatched-native-id'] = {'id':'unmatched-native-id','country_id':'TST'}
        target = self.base / 'unpublished'
        with self.assertRaisesRegex(RuntimeError, 'Exact native-ID geometry join failed'):
            prepare(self.source, registry, target, verify_release=False)
        self.assertFalse((target / 'manifest.json').exists())

    def test_invalid_simplification_preserves_the_valid_native_shape(self):
        invalid = MultiPolygon([box(0, 0, 10, 10), box(2, 2, 4, 4)])
        self.assertFalse(invalid.is_valid)
        with patch.object(BaseGeometry, 'simplify', return_value=invalid):
            manifest = prepare(self.source, self.registry, self.output, verify_release=False)
        self.assertEqual(set(manifest['simplification']['kept_unsimplified_native_ids']), set(self.registry))
        self.assertEqual(GeoStore(self.output).inspect('TST', -5, 0), 'TST.1_1')

    def test_prepared_cache_validates_hash_native_ids_and_exact_area_membership(self):
        with patch('scripts.prepare_municipal_geometry.SOURCE_SHA256', digest_file(self.source)):
            prepare(self.source, self.registry, self.output, verify_release=False)
            cached = cache_path(self.base / 'cache', self.registry, .001)
            copy_ready(self.output, cached)
            self.assertIsNotNone(validated_ready(cached, self.registry, .001))
            restored = self.base / 'restored'
            copy_ready(cached, restored)
            self.assertEqual(GeoStore(restored).inspect('DAT', -179.5, 0), 'DAT.1_1')
            changed = {key: dict(row) for key, row in self.registry.items()}
            changed['TST.1_1']['name_1'] = 'Wrong area'
            self.assertIsNone(validated_ready(cached, changed, .001))
            self.assertNotEqual(cache_path(self.base / 'cache', changed, .001), cached)
            self.assertIsNone(validated_ready(cached, self.registry, .002))
            with (cached / 'geometry.sqlite').open('ab') as stream:
                stream.write(b'corruption')
            self.assertIsNone(validated_ready(cached, self.registry, .001))

    def test_adaptive_paint_keeps_one_lod_and_area_without_changing_lookup(self):
        self.assertEqual(paint_tolerance(1, 100, 200), .064)
        self.assertEqual(paint_tolerance(1e8, 100, 200), .001)
        values = {key: 1 for key in self.registry}
        self.store.render_png('TST', values, None, 400, 400, 100, 200, 200, 1)
        data = self.store._country('TST')
        finest = data.features[0][2]
        first = data.paint_features
        self.assertEqual(len(first), 5)
        self.store.render_png('TST', values, None, 400, 400, 100, 210, 200, 1)
        self.assertIs(data.paint_features, first)
        self.store.render_png('TST', values, 'East', 400, 400, 1e8, 200, 200, 1)
        self.assertEqual(data.paint_key, ('East', .001))
        self.assertEqual({row[0] for row in data.paint_features}, {'TST.2_1', 'TST.4_1'})
        self.assertIs(data.features[0][2], finest)
        self.assertEqual(self.store.inspect('TST', -5, 0), 'TST.1_1')
        self.assertIn('adaptive_paint', self.store.metadata()['simplification'])

    def test_vector_projection_and_palette_match_scalar_reference(self):
        import numpy as np
        coordinates = [(0, 0), (-179.9, -90), (190, 90), (32, 45), (14, -61)]
        expected = [project(x, y, 1, 0, 0) for x, y in coordinates]
        np.testing.assert_allclose(project_ring(coordinates), expected, atol=1e-14, rtol=1e-14)
        self.assertFalse(project_ring(coordinates).flags.writeable)
        samples = [None, False, math.nan, math.inf, -1e-14, 0, {'value': 3}, {'value': None}]
        samples += [math.expm1(t * math.log(101)) / 100 * 1000 for t in np.linspace(0, 1, 1001)]
        ids = [str(index) for index in range(len(samples))]
        values = dict(zip(ids, samples))
        actual = palette_for(ids, values, 1000)
        self.assertEqual(tuple(actual[0]), (0, 0, 0, 0))
        self.assertEqual([tuple(row) for row in actual[1:]], [colour(value, 1000) for value in samples])

    def test_raster_reuses_geometry_across_values_but_invalidates_viewport(self):
        values = {key: 1 for key in self.registry}
        first = self.store.render_png('TST', values, None, 400, 400, 400, 200, 200, 1)
        data = self.store._country('TST')
        raster = data.raster
        self.assertFalse(raster[0].flags.writeable)
        self.assertLessEqual(raster[0].nbytes, 400 * 400 * 4)
        values['TST.1_1'] = None
        changed = self.store.render_png('TST', values, None, 400, 400, 400, 200, 200, 1)
        self.assertIs(data.raster, raster)
        self.assertNotEqual(first, changed)
        image = Image.open(BytesIO(changed))
        x, y = project(-5, 0, 400, 200, 200)
        self.assertEqual(image.getpixel((round(x), round(y))), MISSING_COLOUR)
        self.store.render_png('TST', values, None, 400, 400, 400, 210, 200, 1)
        self.assertIsNot(data.raster, raster)
        self.store.render_png('TST', values, 'East', 400, 400, 400, 210, 200, 1)
        self.assertEqual(set(data.raster[1]), {'TST.2_1', 'TST.4_1'})
        self.store.render_png('DAT', values, None, 400, 400, 400, 210, 200, 1)
        self.assertEqual(list(self.store.cache), ['DAT'])

    def test_label_raster_preserves_underlying_units_in_holes_and_overlap_order(self):
        # Synthetic overlap: a lower unit stays visible inside a later unit's
        # hole, while the later outer fill replaces it everywhere else.
        native_id = 'TST.0_1'
        lower = box(-8, -18, 8, -12)
        self.registry[native_id] = {'id': native_id, 'country_id': 'TST', 'country': 'Synthetic TST', 'name_1': 'South'}
        with closing(sqlite3.connect(self.source)) as connection:
            header = b'GP\x00\x01' + struct.pack('<i', 4326)
            connection.execute('INSERT INTO synthetic VALUES(?,?)', (native_id, header + to_wkb(lower)))
            connection.commit()
        prepare(self.source, self.registry, self.output, tolerance=0, verify_release=False)
        store = GeoStore(self.output)
        values = {native_id: 10, 'TST.5_1': 5}
        image = Image.open(BytesIO(store.render_png('TST', values, 'South', 400, 400, 400, 200, 200, 10)))
        def pixel(lon, lat):
            x, y = project(lon, lat, 400, 200, 200)
            return image.getpixel((round(x), round(y)))
        self.assertEqual(pixel(0, -15), colour(10, 10))
        self.assertEqual(pixel(-5, -15), colour(5, 10))
        self.assertEqual(pixel(0, -5)[3], 0)

    def test_selection_overlay_has_distinct_border_fill_and_transparent_hole(self):
        image = Image.open(BytesIO(self.store.render_selection_png('TST', 'TST.5_1', 'South',
                                                                  400, 400, 400, 200, 200)))
        def pixel(lon, lat):
            x, y = project(lon, lat, 400, 200, 200)
            return image.getpixel((round(x), round(y)))
        self.assertEqual(pixel(0, -15)[3], 0)
        self.assertEqual(pixel(0, 0)[3], 0)
        self.assertEqual(pixel(-5, -15), SELECTION_FILL)
        self.assertEqual(pixel(-10, -15), SELECTION_ORANGE)
        x, y = project(-10, -15, 400, 200, 200)
        self.assertEqual(image.getpixel((round(x) - 2, round(y))), (255, 255, 255, 255))
        self.assertEqual(self.store.inspect('TST', -5, -15), 'TST.5_1')
        self.assertEqual(list(self.store.cache), ['TST'])

    def test_selection_reuses_matching_projection_and_never_mutates_base_cache(self):
        values = {key: 1 for key in self.registry}
        base = self.store.render_png('TST', values, None, 400, 400, 400, 200, 200, 1)
        data = self.store._country('TST')
        paint, raster, paint_key, raster_key = data.paint_features, data.raster, data.paint_key, data.raster_key
        with patch('municipal_geometry.projected_feature', side_effect=AssertionError('No feature rebuild expected')):
            first = self.store.render_selection_png('TST', 'TST.1_1', 'West', 400, 400, 400, 200, 200)
            with patch.object(self.store, '_selection_image', side_effect=AssertionError('Cached overlay expected')):
                self.assertIs(first, self.store.render_selection_png('TST', 'TST.1_1', 'West', 400, 400, 400, 200, 200))
        self.assertIs(data.paint_features, paint)
        self.assertIs(data.raster, raster)
        self.assertEqual((data.paint_key, data.raster_key), (paint_key, raster_key))
        self.assertEqual(base, self.store.render_png('TST', values, None, 400, 400, 400, 200, 200, 1))
        # Different area or country cannot reuse an earlier valid selection.
        for country, native_id, area in [('TST', 'TST.1_1', 'East'), ('DAT', 'TST.1_1', None),
                                          ('TST', 'Missing ID', None), ('Missing country', 'TST.1_1', None)]:
            with self.assertRaises(KeyError):
                self.store.render_selection_png(country, native_id, area, 400, 400, 400, 200, 200)
        self.store.render_selection_png('DAT', 'DAT.1_1', 'Islands', 400, 200, 1000, 200 - 1000 * math.pi, 100)
        self.assertEqual(list(self.store.cache), ['TST'])
        self.assertIs(self.store.cache['TST'], data)
        self.assertIs(data.raster, raster)

    def test_selection_before_base_reads_only_one_unit_and_handles_dateline(self):
        self.assertEqual(list(self.store.cache), [])
        image = Image.open(BytesIO(self.store.render_selection_png('DAT', 'DAT.1_1', 'Islands',
                                                                  400, 200, 1000, 200 - 1000 * math.pi, 100)))
        self.assertEqual(list(self.store.cache), [])
        self.assertEqual(image.getpixel((200, 100)), SELECTION_FILL)
        key = self.store.selection_key
        self.store.render_selection_png('DAT', 'DAT.1_1', 'Islands', 400, 200, 1000, 210 - 1000 * math.pi, 100)
        self.assertNotEqual(self.store.selection_key, key)
        with self.assertRaises(ValueError):
            self.store.render_selection_png('DAT', 'DAT.1_1', None, 2000, 1400, 1, 0, 0)
        with self.assertRaises(FileNotFoundError):
            GeoStore(self.base / 'absent').render_selection_png('DAT', 'DAT.1_1', None, 400, 200, 1000, 200, 100)

    def test_unit_shape_fills_one_unit_to_the_frame_with_its_hole_and_dateline(self):
        # The South unit is 20° wide and 10° tall with a lake in the middle:
        # fitted to 200 x 200, it fills the width, its lake shows through and
        # its edge is the site's ink. Only that unit is read.
        image = Image.open(BytesIO(self.store.render_unit_png('TST', 'TST.5_1', 200, 200, (184, 76, 151))))
        self.assertEqual(image.size, (200, 200))
        self.assertEqual(image.mode, 'RGBA')
        self.assertEqual(list(self.store.cache), [])
        self.assertEqual(image.getpixel((40, 100)), (184, 76, 151, 255))
        self.assertEqual(image.getpixel((100, 100))[3], 0)
        self.assertEqual(image.getpixel((100, 20))[3], 0)
        alpha = [image.getpixel((x, 100))[3] for x in range(200)]
        lit = [x for x, a in enumerate(alpha) if a]
        self.assertLessEqual(lit[0], 3)
        self.assertGreaterEqual(lit[-1], 196)
        edge = image.getpixel((lit[0] + 1, 100))
        self.assertLess(sum(edge[:3]), 200)
        # Across the date line the unit stays in one piece, in the middle.
        dateline = Image.open(BytesIO(self.store.render_unit_png('DAT', 'DAT.1_1', 100, 100, (10, 20, 30))))
        self.assertEqual(dateline.getpixel((50, 50)), (10, 20, 30, 255))
        for country, native_id in [('TST', 'Missing ID'), ('Missing country', 'TST.1_1')]:
            with self.assertRaises(KeyError):
                self.store.render_unit_png(country, native_id, 200, 200, (0, 0, 0))
        with self.assertRaises(ValueError):
            self.store.render_unit_png('TST', 'TST.5_1', 2000, 200, (0, 0, 0))
        with self.assertRaises(FileNotFoundError):
            GeoStore(self.base / 'absent').render_unit_png('TST', 'TST.5_1', 200, 200, (0, 0, 0))


if __name__ == '__main__':
    unittest.main()
