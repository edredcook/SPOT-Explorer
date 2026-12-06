"""Lazy municipal access, native identifiers, missingness and package integrity."""
from __future__ import annotations

import gzip
import hashlib
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from municipal_data import EMPTY_AREA_ID, MunicipalDataError, MunicipalStore


class MunicipalStoreTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.rows = [
            {'id': 'AAA.1.1_1', 'name': 'Repeated name', 'population': 12.5, 'admin_names': ['North', 'One', None, None],
             'rural_share': .3, 'urban_class_1': '2', 'urban_class_2': '23', 'status': 'modelled',
             'values': [[0.0, 0.0, 0.0, 0.0], [-1e-25, 1.0, None, 3.0]]},
            {'id': 'AAA.2.1_1', 'name': 'Repeated name', 'population': 0.0, 'admin_names': [None, None, None, None],
             'rural_share': None, 'urban_class_1': None, 'urban_class_2': None, 'status': 'no_modelled_population',
             'values': [[None, None, None, None], [None, None, None, None]]},
        ]
        self.metrics = [{'id': 'plas_em', 'unit': 't/year'}, {'id': 'plas_recy_em', 'unit': 't/year'}]
        entries = []
        for country_id, rows in [('AAA', self.rows), ('BBB', [{**self.rows[0], 'id': 'BBB.1_1'}])]:
            value = {'schema': 'spot-municipal/v1', 'country_id': country_id,
                     'metric_ids': ['plas_em', 'plas_recy_em'],
                     'statistics': ['Mean', 'Median', '5th percentile', '95th percentile'], 'rows': rows}
            raw = json.dumps(value, separators=(',', ':')).encode()
            blob = gzip.compress(raw, mtime=0)
            filename = country_id + '.json.gz'
            (self.root / filename).write_bytes(blob)
            areas = [{'id': 'North', 'name': 'North', 'count': 1}]
            if country_id == 'AAA':
                areas.append({'id': EMPTY_AREA_ID, 'name': None, 'count': 1})
            entries.append({'id': country_id, 'name': country_id, 'units': len(rows), 'areas': areas,
                            'file': filename, 'bytes': len(blob), 'json_bytes': len(raw),
                            'sha256': hashlib.sha256(blob).hexdigest()})
        manifest = {'schema': 'spot-municipal/v1', 'release': {'model_year': 2020},
                    'metric_ids': ['plas_em', 'plas_recy_em'], 'metrics': self.metrics,
                    'statistics': ['Mean', 'Median', '5th percentile', '95th percentile'],
                    'countries': entries, 'unit_count': 3, 'no_modelled_population_unit_count': 1, 'sources': []}
        (self.root / 'manifest.json').write_text(json.dumps(manifest), encoding='utf-8')
        self.store = MunicipalStore(self.root)

    def tearDown(self):
        self.temp.cleanup()

    def test_world_means_and_population_cover_every_country(self):
        self.assertEqual(self.store.world_means('plas_em'), {'AAA.1.1_1': 0.0, 'AAA.2.1_1': None, 'BBB.1_1': 0.0})
        self.assertEqual(self.store.world_means('plas_recy_em'), {'AAA.1.1_1': -1e-25, 'AAA.2.1_1': None, 'BBB.1_1': -1e-25})
        self.assertEqual(self.store.world_population(), {'AAA.1.1_1': 12.5, 'AAA.2.1_1': 0.0, 'BBB.1_1': 12.5})
        with self.assertRaises(KeyError):
            self.store.world_means('nope')

    def test_unknown_or_unprepared_store_is_explicit(self):
        absent = MunicipalStore(self.root / 'missing')
        self.assertFalse(absent.available)
        self.assertFalse(absent.metadata()['available'])
        with self.assertRaises(FileNotFoundError): absent.country('AAA')
        with self.assertRaises(KeyError): self.store.country('XXX')

    def test_exact_values_statistics_native_ids_and_null_zero_difference(self):
        response = self.store.country('AAA', ['plas_em', 'plas_recy_em'], 'Median')
        first, missing = response['rows']
        self.assertEqual(first['id'], 'AAA.1.1_1')
        self.assertEqual(first['values']['plas_em']['value'], 0)
        self.assertEqual(first['values']['plas_recy_em'], {'value': 1, 'mean': -1e-25, 'median': 1, 'low': None, 'high': 3})
        self.assertIsNone(missing['values']['plas_em']['value'])
        self.assertEqual(missing['status'], 'no_modelled_population')
        self.assertEqual(response['unit_count'], 2)

    def test_native_area_membership_uses_ids_and_source_fields(self):
        response = self.store.country('AAA', 'plas_em', area='North')
        self.assertEqual([row['id'] for row in response['rows']], ['AAA.1.1_1'])
        self.assertEqual(self.store.members('AAA', EMPTY_AREA_ID), frozenset({'AAA.2.1_1'}))
        self.assertEqual(self.store.members('AAA'), frozenset(row['id'] for row in self.rows))
        with self.assertRaises(ValueError): self.store.country('AAA', 'plas_em', area='One')

    def test_unsupported_statistics_metrics_duplicates_and_profiles(self):
        for statistic in ['Mean,Median', '5th percentile', 'sum', 'mean']:
            with self.assertRaises(ValueError): self.store.country('AAA', 'plas_em', statistic)
        with self.assertRaises(KeyError): self.store.country('AAA', ['not_a_metric'])
        with self.assertRaises(ValueError): self.store.country('AAA', ['plas_em', 'plas_em'])
        with self.assertRaises(ValueError): self.store.country('AAA', [])
        profile = self.store.profile('AAA.1.1_1')
        self.assertEqual(set(profile['row']['values']), {'plas_em', 'plas_recy_em'})
        with self.assertRaises(KeyError): self.store.profile('AAA.unknown')

    def test_single_country_cache_and_defensive_admin_names(self):
        response = self.store.country('AAA', 'plas_em')
        response['rows'][0]['admin_names'][0] = 'Changed'
        self.assertEqual(self.store.country('AAA', 'plas_em')['rows'][0]['admin_names'][0], 'North')
        self.store.country('BBB', 'plas_em')
        self.assertEqual(self.store._country_id, 'BBB')
        self.assertEqual(len(self.store._country['rows']), 1)
        with self.assertRaises(ValueError): MunicipalStore(self.root, cache_countries=2)

    def test_corrupted_country_checksum_fails_closed(self):
        path = self.root / 'AAA.json.gz'
        path.write_bytes(path.read_bytes() + b'corrupt')
        with self.assertRaises(MunicipalDataError): self.store.country('AAA', 'plas_em')

    def write_quartiles(self, ids=None, base=None):
        quartile_root = self.root / 'quartiles'
        quartile_root.mkdir(exist_ok=True)
        entries = []
        for country_id, units in [('AAA', ['AAA.1.1_1', 'AAA.2.1_1']), ('BBB', ['BBB.1_1'])]:
            memory = io.BytesIO()
            with zipfile.ZipFile(memory, 'w') as archive:
                archive.writestr('ids.json', json.dumps(ids or units))
                archive.writestr('plas_em.json', json.dumps({'q1': [1.5, None][:len(units)], 'q3': [2.5, None][:len(units)]}))
                archive.writestr('plas_recy_em.json', json.dumps({'q1': [0.25, None][:len(units)], 'q3': [0.75, None][:len(units)]}))
            blob = memory.getvalue()
            (quartile_root / (country_id + '.zip')).write_bytes(blob)
            entries.append({'id': country_id, 'units': len(units), 'file': country_id + '.zip',
                            'sha256': hashlib.sha256(blob).hexdigest()})
        manifest = {'schema': 'spot-municipal-quartiles/v1', 'metric_ids': ['plas_em', 'plas_recy_em'],
                    'base_manifest_sha256': base or hashlib.sha256((self.root / 'manifest.json').read_bytes()).hexdigest(),
                    'countries': entries}
        (quartile_root / 'manifest.json').write_text(json.dumps(manifest), encoding='utf-8')
        return MunicipalStore(self.root, quartile_root=quartile_root)

    def test_released_quartiles_join_by_unit_order_and_survive_area_filters(self):
        self.assertNotIn('q1', self.store.country('AAA', 'plas_em')['rows'][0]['values']['plas_em'])
        store = self.write_quartiles()
        first, missing = store.country('AAA', ['plas_em', 'plas_recy_em'])['rows']
        self.assertEqual(first['values']['plas_recy_em'], {'value': -1e-25, 'mean': -1e-25, 'median': 1, 'low': None,
                                                           'high': 3, 'q1': 0.25, 'q3': 0.75})
        self.assertIsNone(missing['values']['plas_em']['q1'])
        only_missing = store.country('AAA', 'plas_em', area=EMPTY_AREA_ID)['rows']
        self.assertEqual([(row['id'], row['values']['plas_em']['q3']) for row in only_missing], [('AAA.2.1_1', None)])
        self.assertEqual(store.country('BBB', 'plas_em')['rows'][0]['values']['plas_em']['q3'], 2.5)

    def test_stale_or_corrupt_quartiles_fail_closed(self):
        with self.assertRaises(MunicipalDataError): self.write_quartiles(base='0' * 64).country('AAA', 'plas_em')
        with self.assertRaises(MunicipalDataError): self.write_quartiles(ids=['AAA.2.1_1', 'AAA.1.1_1']).country('AAA', 'plas_em')
        store = self.write_quartiles()
        path = self.root / 'quartiles' / 'AAA.zip'
        path.write_bytes(path.read_bytes() + b'corrupt')
        with self.assertRaises(MunicipalDataError): store.country('AAA', 'plas_em')


@unittest.skipUnless((ROOT / 'data/municipal/manifest.json').is_file(), 'Prepared municipal package not yet available')
class PublishedMunicipalPackage(unittest.TestCase):
    def test_independently_recorded_municipal_source_cells(self):
        # Original municipal Outputs cells, independently extracted into the
        # 15 October workbook inventory before this preparation code existed.
        # Mean: AN2/AS2/AT2/BH2. Median: AN5/AS5/AT5. 5th: AN3/AS3/AT3.
        row = MunicipalStore().country('ABW', ['plas_em', 'plas_em_per_cap', 'plas_em_pct_pwg', 'plas_disp_em'])['rows'][0]
        self.assertEqual(row['population'], 106476.813464819)  # K2
        self.assertEqual(row['values']['plas_em']['mean'], 68.030790567554405)
        self.assertEqual(row['values']['plas_em']['median'], 13.244420055528)
        self.assertEqual(row['values']['plas_em']['low'], 3.5267089250511701)
        self.assertEqual(row['values']['plas_em_per_cap']['mean'], 0.63892586896425496)
        self.assertEqual(row['values']['plas_em_per_cap']['median'], 0.124387832660902)
        self.assertEqual(row['values']['plas_em_per_cap']['low'], 0.033121848882305502)
        self.assertEqual(row['values']['plas_em_pct_pwg']['mean'], 0.77670463823332103)
        self.assertEqual(row['values']['plas_em_pct_pwg']['median'], 0.15518089852075201)
        self.assertEqual(row['values']['plas_disp_em']['mean'], 0.0)

    def test_source_zero_population_unit_stays_unavailable(self):
        # Monte Carlo MFA Inputs!A1003:I1003 identifies ARG.8.9_1, Isla,
        # Population_2020=0. The source model writes unavailable results.
        row = MunicipalStore().profile('ARG.8.9_1')['row']
        self.assertEqual(row['name'], 'Isla')
        self.assertEqual(row['population'], 0)
        self.assertEqual(row['status'], 'no_modelled_population')
        self.assertEqual(len(row['values']), 68)
        self.assertTrue(all(value is None for metric in row['values'].values() for value in metric.values()))

    def test_all_country_chunk_hashes_and_native_counts(self):
        root = ROOT / 'data/municipal'
        manifest = json.loads((root / 'manifest.json').read_bytes())
        national = json.loads((ROOT / 'data/results.json').read_bytes())
        self.assertEqual(manifest['unit_count'], 50702)
        self.assertEqual(manifest['no_modelled_population_unit_count'], 126)
        self.assertEqual(len(manifest['metric_ids']), 68)
        self.assertEqual({row['id'] for row in manifest['countries']}, {row['id'] for row in national['entities']})
        self.assertEqual(sum(row['units'] for row in manifest['countries']), 50702)
        for row in manifest['countries']:
            with self.subTest(country=row['id']):
                blob = (root / row['file']).read_bytes()
                self.assertEqual(len(blob), row['bytes'])
                self.assertEqual(hashlib.sha256(blob).hexdigest(), row['sha256'])
                self.assertEqual(sum(area['count'] for area in row['areas']), row['units'])

    def test_single_unit_aruba_values_match_released_national_source(self):
        store = MunicipalStore()
        row = store.country('ABW', ['plas_em'], 'Mean')['rows'][0]
        native = json.loads((ROOT / 'data/results.json').read_bytes())['national']['ABW']['outputs']['plas_em']
        expected = {'value': native['Mean'], 'mean': native['Mean'], 'median': native['Median'],
                    'low': native['5th percentile'], 'high': native['95th percentile']}
        if (ROOT / 'data/municipal_quartiles/manifest.json').is_file():
            expected.update(q1=native['Lower quartile'], q3=native['Upper quartile'])
        self.assertEqual(row['id'], 'ABW')
        self.assertEqual(row['values']['plas_em'], expected)


@unittest.skipUnless((ROOT / 'data/municipal_quartiles/manifest.json').is_file(), 'Municipal quartiles not prepared')
class PublishedMunicipalQuartiles(unittest.TestCase):
    def test_quartile_package_is_bound_to_the_partitions(self):
        root, base = ROOT / 'data/municipal_quartiles', ROOT / 'data/municipal'
        manifest = json.loads((root / 'manifest.json').read_bytes())
        partitions = json.loads((base / 'manifest.json').read_bytes())
        self.assertEqual(manifest['base_manifest_sha256'], hashlib.sha256((base / 'manifest.json').read_bytes()).hexdigest())
        self.assertEqual(manifest['source']['sha256'], partitions['sources'][0]['sha256'])
        self.assertEqual([(row['id'], row['units']) for row in manifest['countries']],
                         [(row['id'], row['units']) for row in partitions['countries']])
        for row in manifest['countries']:
            with self.subTest(country=row['id']):
                blob = (root / row['file']).read_bytes()
                self.assertEqual((len(blob), hashlib.sha256(blob).hexdigest()), (row['bytes'], row['sha256']))

    def test_single_unit_territories_match_released_national_quartiles(self):
        national = json.loads((ROOT / 'data/results.json').read_bytes())['national']
        partitions = json.loads((ROOT / 'data/municipal/manifest.json').read_bytes())['countries']
        store, checked = MunicipalStore(), 0
        for entry in partitions:
            if entry['units'] != 1 or entry['id'] not in national:
                continue
            row = store.country(entry['id'], ['plas_em'])['rows'][0]['values']['plas_em']
            released = national[entry['id']]['outputs']['plas_em']
            if row['mean'] != released['Mean']:
                continue  # Only units whose released mean is the national mean are comparable.
            with self.subTest(country=entry['id']):
                self.assertEqual((row['q1'], row['q3']), (released['Lower quartile'], released['Upper quartile']))
                checked += 1
        self.assertGreater(checked, 0)

    def test_quartiles_sit_inside_the_released_range(self):
        store = MunicipalStore()
        for country in ['IRN', 'NGA', 'BRA']:
            for row in store.country(country, ['plas_em', 'plas_debris_em_pct_em'])['rows']:
                for value in row['values'].values():
                    if value['q1'] is None:
                        self.assertIsNone(value['median'])
                        continue
                    with self.subTest(unit=row['id']):
                        slack = 1e-9 * max(1, abs(value['high']))
                        self.assertTrue(value['low'] - slack <= value['q1'] <= value['median'] + slack <= value['q3'] + 2 * slack <= value['high'] + 3 * slack)


if __name__ == '__main__':
    unittest.main()
