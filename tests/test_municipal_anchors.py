"""Label points for municipal circles and pies, from synthetic polygons only."""
from contextlib import redirect_stdout
from io import StringIO
import math
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import test_municipal_geometry as fixtures
import municipal_anchors as anchors
from municipal_geometry import GeoStore
from municipal_paint import prepare_paint
from app import create_app


class AnchorPoints(unittest.TestCase):
    def setUp(self):
        self.fixture = fixtures.MunicipalGeometry()
        self.fixture.setUp()
        self.addCleanup(self.fixture.doCleanups)
        self.store = anchors.AnchorStore(self.fixture.store)

    def test_one_rounded_point_inside_each_unit(self):
        payload = self.store.anchors('TST')
        self.assertTrue(payload['available'])
        points = payload['anchors']
        self.assertEqual(set(points), {'TST.1_1', 'TST.2_1', 'TST.3_1', 'TST.4_1', 'TST.5_1'})
        for native_id, (lon, lat) in points.items():
            self.assertEqual((lon, lat), (round(lon, 3), round(lat, 3)), native_id)
            self.assertEqual(self.fixture.store.inspect('TST', lon, lat), native_id)
        self.assertAlmostEqual(points['TST.1_1'][0], -5, delta=.01)
        self.assertAlmostEqual(points['TST.1_1'][1], 0, delta=.01)
        # TST.5_1's centroid falls in its hole; the point moves inside the unit.
        lon, lat = points['TST.5_1']
        self.assertFalse(-2 <= lon <= 2 and -18 <= lat <= -12)

    def test_dateline_unit_and_unavailable_country(self):
        lon, lat = self.store.anchors('DAT')['anchors']['DAT.1_1']
        self.assertAlmostEqual(abs(lon), 180, delta=.01)
        self.assertAlmostEqual(lat, 0, delta=.01)
        self.assertLessEqual(abs(lon), 180)
        self.assertEqual(self.store.anchors('ABW'), {'available': False, 'country': 'ABW'})

    def test_prepared_arrays_and_source_fallback_agree_and_are_cached(self):
        fallback = self.store.anchors('TST')
        self.assertIs(self.store.anchors('TST'), fallback)
        with redirect_stdout(StringIO()):
            prepare_paint(self.fixture.output)
        prepared = GeoStore(self.fixture.output)
        self.assertEqual(prepared.paint_store.status, 'ready')
        with patch.object(prepared, '_country', side_effect=AssertionError('finest shapes not needed')):
            self.assertEqual(anchors.AnchorStore(prepared).anchors('TST'), fallback)

    def test_label_point_falls_back_to_the_box_centre(self):
        class Broken:
            bounds = (0, 0, 2, 4)
            @property
            def centroid(self):
                raise ValueError('invalid ring')
        self.assertEqual(anchors.label_point(Broken()), (1, 2))
        self.assertEqual(anchors.unproject(math.pi, 0), [-180.0, 0.0])


class AnchorRoute(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = create_app()
        cls.client = cls.app.test_client()
        cls.store = cls.app.extensions['municipal_anchors']

    def test_points_are_revalidated_with_an_etag(self):
        payload = {'available': True, 'country': 'ROU', 'decimals': 3, 'anchors': {'ROU.1_1': [24.5, 45.25]}}
        with patch.object(self.store, 'anchors', return_value=payload) as call:
            response = self.client.get('/api/municipal/anchors?country=ROU')
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.get_json(), payload)
            self.assertEqual(response.headers['Cache-Control'], 'no-cache')
            etag = response.headers['ETag']
            again = self.client.get('/api/municipal/anchors?country=ROU', headers={'If-None-Match': etag})
            self.assertEqual(again.status_code, 304)
            call.assert_called_with('ROU')

    def test_bad_selectors_and_missing_geometry(self):
        with patch.object(self.store, 'anchors', return_value={}) as call:
            for query in ('', '?country=XYZ', '?country=ROU&country=ROU', '?country=ROU&metric=plas_em'):
                self.assertEqual(self.client.get('/api/municipal/anchors' + query).status_code, 400, query)
            call.assert_not_called()
        with patch.object(self.store, 'anchors', side_effect=FileNotFoundError()):
            self.assertEqual(self.client.get('/api/municipal/anchors?country=ROU').status_code, 503)


if __name__ == '__main__':
    unittest.main()
