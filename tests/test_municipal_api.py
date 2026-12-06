"""HTTP scoping, compression and bounded image request contracts."""
import gzip
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app import create_app


@unittest.skipUnless((ROOT / 'data/municipal/manifest.json').exists(), 'Prepared municipal release required')
class MunicipalAPITests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = create_app()
        cls.client = cls.app.test_client()

    def test_country_scope_and_native_per_person_values(self):
        response = self.client.get('/api/municipal/values?country=ABW&metric=plas_em_per_cap&statistic=Median')
        self.assertEqual(response.status_code, 200)
        payload = response.get_json()
        native = self.app.extensions['municipal_store'].profile('ABW', 'Median')['row']['values']['plas_em_per_cap']
        self.assertEqual(payload['country']['id'], 'ABW')
        self.assertEqual(payload['count'], 1)
        # The map's values also carry the released quartiles when they were prepared;
        # Aruba is one unit, so they equal its national quartiles.
        quartiles = self.app.extensions['municipal_store']._quartile_index() is not None
        released = json.loads((ROOT / 'data/results.json').read_bytes())['national']['ABW']['outputs']['plas_em_per_cap']
        expected = {**native, 'q1': released['Lower quartile'], 'q3': released['Upper quartile']} if quartiles else native
        self.assertEqual(payload['rows'][0]['values'], {'plas_em_per_cap': expected})
        self.assertEqual(payload['metric']['display_unit'], 'kg/person/year')
        source_definition = next(m for m in self.app.extensions['municipal_store'].metadata()['metrics']
                                 if m['id'] == 'plas_em_per_cap')
        self.assertEqual(payload['metric'], source_definition)
        self.assertEqual(payload['legend']['maximum'], native['value'])
        self.assertIn('public', response.headers['Cache-Control'])

    def test_compressed_response_preserves_null_and_zero(self):
        response = self.client.get('/api/municipal/values?country=ARG&metric=plas_em', headers={'Accept-Encoding': 'gzip'})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers['Content-Encoding'], 'gzip')
        payload = json.loads(gzip.decompress(response.data))
        missing = next(row for row in payload['rows'] if row['id'] == 'ARG.8.9_1')
        self.assertIsNone(missing['values']['plas_em']['value'])
        self.assertEqual(missing['status'], 'no_modelled_population')
        self.assertIn('Accept-Encoding', response.headers['Vary'])

    def test_repeated_compression_is_reused_without_mixing_metric_or_statistic(self):
        client = create_app().test_client()
        path = '/api/municipal/values?country=ABW&metric=plas_em&statistic=Mean'
        expected = client.get(path).data
        compress = gzip.compress
        with patch('municipal_api.gzip.compress', wraps=compress) as encode:
            first = client.get(path, headers={'Accept-Encoding': 'gzip'})
            repeat = client.get(path, headers={'Accept-Encoding': 'gzip'})
            self.assertEqual(encode.call_count, 1)
            self.assertEqual(gzip.decompress(first.data), expected)
            self.assertEqual(repeat.data, first.data)
            median = client.get(path.replace('Mean', 'Median'), headers={'Accept-Encoding': 'gzip'})
            rate = client.get(path.replace('metric=plas_em&', 'metric=plas_em_per_cap&'),
                              headers={'Accept-Encoding': 'gzip'})
            self.assertEqual(encode.call_count, 3)
        self.assertEqual(json.loads(gzip.decompress(median.data))['statistic'], 'Median')
        self.assertEqual(json.loads(gzip.decompress(rate.data))['metric']['id'], 'plas_em_per_cap')
        plain = client.get(path, headers={'Accept-Encoding': 'gzip;q=0'})
        self.assertNotIn('Content-Encoding', plain.headers)
        self.assertEqual(plain.data, expected)

    def test_unknown_and_repeated_scope_selectors_fail(self):
        for query in ('country=XYZ', 'country=IND&country=ABW', 'metric=../x',
                      'statistic=Maximum', 'area=', 'area=Not%20a%20source%20area', 'level=municipal'):
            self.assertEqual(self.client.get('/api/municipal/values?' + query).status_code, 400, query)

    def test_metadata_retains_all_countries_and_native_areas(self):
        response = self.client.get('/api/municipal/meta')
        self.assertEqual(response.status_code, 200)
        payload = response.get_json()
        self.assertEqual(payload['unit_count'], 50702)
        self.assertEqual(payload['no_modelled_population_unit_count'], 126)
        self.assertEqual(len(payload['source_statistics']), 6)
        # The partitions hold four; the quartile sidecar, when prepared, adds the 25th and 75th.
        quartiles = self.app.extensions['municipal_store']._quartile_index() is not None
        self.assertEqual(len(payload['prepared_statistics']), 6 if quartiles else 4)
        self.assertEqual(payload['prepared_statistics'],
                         [s for s in payload['source_statistics'] if s in payload['prepared_statistics']])
        self.assertIsInstance(payload['geometry']['available'], bool)
        self.assertEqual(len(payload['countries']), 246)
        self.assertEqual(sum(row['count'] for row in payload['countries']), 50702)
        for country in payload['countries']:
            self.assertEqual(sum(area['count'] for area in country['areas']), country['count'])
            self.assertIsInstance(country['geometry_ready'], bool)

    def test_png_rejects_nonfinite_and_oversized_viewports(self):
        base = '/api/municipal/map.png?country=ABW&width=800&height=500&scale=150&tx=400&ty=250'
        for query in (base + '&width=900', base.replace('width=800', 'width=2001'),
                      base.replace('scale=150', 'scale=nan'), base.replace('ty=250', 'ty=inf'),
                      base.replace('width=800&height=500', 'width=2000&height=1400')):
            self.assertEqual(self.client.get(query).status_code, 400, query)

    def test_image_and_inspection_share_selected_native_scope(self):
        geometry = self.app.extensions['municipal_geometry']
        with patch.object(geometry, 'render_png', return_value=b'png-test') as render:
            response = self.client.get('/api/municipal/map.png?country=ABW&metric=plas_em&width=800&height=500&scale=150&tx=400&ty=250')
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.mimetype, 'image/png')
            self.assertEqual(set(render.call_args.args[1]), {'ABW'})
        with patch.object(geometry, 'inspect', return_value='ABW'):
            response = self.client.get('/api/municipal/inspect?country=ABW&metric=plas_em&lon=-70&lat=12')
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.get_json()['row']['id'], 'ABW')
        self.assertEqual(self.client.get('/static/.runtime/municipal/geometry.sqlite').status_code, 404)
        self.assertEqual(self.client.get('/api/municipal/inspect?lon=181&lat=0').status_code, 400)

    def test_selection_png_uses_exact_native_scope_without_loading_metric_values(self):
        geometry = self.app.extensions['municipal_geometry']
        store = self.app.extensions['municipal_store']
        path = ('/api/municipal/selection.png?country=BRA&municipality=BRA.1.1_1&area=Acre'
                '&width=800&height=500&scale=150&tx=400&ty=250')
        with patch.object(store, 'country', side_effect=AssertionError('Selection reloaded numeric data')):
            with patch.object(geometry, 'render_selection_png', return_value=b'selected-png') as render:
                response = self.client.get(path)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.mimetype, 'image/png')
                self.assertEqual(response.data, b'selected-png')
                render.assert_called_once_with('BRA', 'BRA.1.1_1', 'Acre', 800, 500, 150, 400, 250)
        with patch.object(geometry, 'render_selection_png', side_effect=KeyError('Unknown native municipality')):
            self.assertEqual(self.client.get(path).status_code, 400)
        with patch.object(geometry, 'render_selection_png', side_effect=FileNotFoundError()):
            self.assertEqual(self.client.get(path).status_code, 503)

    def test_unit_shape_is_a_picture_in_the_cards_colour_with_bounded_queries(self):
        geometry = self.app.extensions['municipal_geometry']
        store = self.app.extensions['municipal_store']
        path = '/api/municipal/shape.png?id=BRA.1.1_1&width=300&height=120&fill=b84C97'
        with patch.object(store, 'country', side_effect=AssertionError('A shape needs no figures')):
            with patch.object(geometry, 'render_unit_png', return_value=b'shape-png') as render:
                response = self.client.get(path)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.mimetype, 'image/png')
                self.assertEqual(response.data, b'shape-png')
                self.assertIn('max-age', response.headers['Cache-Control'])
                render.assert_called_once_with('BRA', 'BRA.1.1_1', 300, 120, (184, 76, 151))
                for bad in [path.replace('fill=b84C97', 'fill=red'), path.replace('fill=b84C97', 'fill=b84c9'),
                            path.replace('id=BRA.1.1_1', 'id=XXX.1_1'), path.replace('id=BRA.1.1_1', 'id='),
                            path.replace('width=300', 'width=5000'), path.replace('height=120', 'height=nan'),
                            path + '&id=BRA.1.1_1', path + '&metric=plas_em']:
                    self.assertEqual(self.client.get(bad).status_code, 400, bad)
                self.assertEqual(render.call_count, 1)
        with patch.object(geometry, 'render_unit_png', side_effect=KeyError('Unknown native municipality')):
            self.assertEqual(self.client.get(path).status_code, 400)
        with patch.object(geometry, 'render_unit_png', side_effect=FileNotFoundError()):
            self.assertEqual(self.client.get(path).status_code, 503)

    def test_selection_rejects_wrong_country_area_duplicate_and_unbounded_queries(self):
        base = ('/api/municipal/selection.png?country=ABW&municipality=ABW'
                '&width=800&height=500&scale=150&tx=400&ty=250')
        bad = [base.replace('municipality=ABW', 'municipality=BRA.1.1_1'),
               base.replace('municipality=ABW', 'municipality='), base + '&municipality=ABW',
               base + '&metric=plas_em', base + '&statistic=Mean', base + '&area=Not-a-native-area',
               base.replace('scale=150', 'scale=nan'), base.replace('tx=400', 'tx=inf'),
               base.replace('width=800&height=500', 'width=2000&height=1400')]
        for path in bad:
            self.assertEqual(self.client.get(path).status_code, 400, path)

    def test_area_is_one_unit_or_the_sum_of_a_countrys_units(self):
        geometry = self.app.extensions['municipal_geometry']
        with patch.object(geometry, 'unit_areas', return_value={'BRA.1.1_1': 12.3456, 'BRA.1.2_1': 100.0}):
            unit = self.client.get('/api/municipal/area?id=BRA.1.1_1')
            self.assertEqual(unit.status_code, 200)
            self.assertEqual(unit.get_json(), {'id': 'BRA.1.1_1', 'area_km2': 12.35, 'units': 1})
            self.assertEqual(self.client.get('/api/municipal/area?id=BRA').get_json()['area_km2'], 112.3)
            for path in ('/api/municipal/area?id=BRA.9.9_9', '/api/municipal/area?id=ZZZ', '/api/municipal/area?id=',
                         '/api/municipal/area', '/api/municipal/area?id=BRA&id=ABW', '/api/municipal/area?id=BRA&country=BRA'):
                self.assertEqual(self.client.get(path).status_code, 400, path)
        with patch.object(geometry, 'unit_areas', side_effect=FileNotFoundError()):
            self.assertEqual(self.client.get('/api/municipal/area?id=BRA').status_code, 503)

    def test_different_municipal_release_cannot_be_mixed_with_national(self):
        store = self.app.extensions['municipal_store']
        payload = store.country('ABW', ['plas_em'])
        payload['release'] = {**payload['release'], 'version': 'different-release'}
        with patch.object(store, 'country', return_value=payload):
            response = self.client.get('/api/municipal/values?country=ABW')
            self.assertEqual(response.status_code, 503)
            self.assertNotIn('rows', response.get_json())


if __name__ == '__main__':
    unittest.main()
