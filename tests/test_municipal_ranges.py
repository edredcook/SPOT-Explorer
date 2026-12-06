"""The world range behind the one colour key at Municipalities (Ed, 6 Dec 2026)."""
import importlib.util
import json
from pathlib import Path
import shutil
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app import create_app

_spec = importlib.util.spec_from_file_location('prepare_municipal_ranges', ROOT / 'tools' / 'prepare_municipal_ranges.py')
_ranges = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_ranges)
SCHEMA, prepare = _ranges.SCHEMA, _ranges.prepare

RANGES = ROOT / 'data' / 'municipal_ranges.json'


@unittest.skipUnless((ROOT / 'data/municipal/manifest.json').exists(), 'Prepared municipal release required')
class MunicipalRangeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.saved = json.loads(RANGES.read_text(encoding='utf8'))
        cls.client = create_app().test_client()

    def test_saved_ranges_match_the_municipal_release(self):
        # Rerun tools/prepare_municipal_ranges.py when this fails.
        self.assertEqual(self.saved, json.loads(json.dumps(prepare())))

    def test_ranges_cover_every_municipal_output_over_every_unit(self):
        manifest = json.loads((ROOT / 'data/municipal/manifest.json').read_bytes())
        self.assertEqual(self.saved['schema'], SCHEMA)
        self.assertEqual(set(self.saved['metrics']), set(manifest['metric_ids']))
        plas = self.saved['metrics']['plas_em']
        self.assertEqual(plas['count'], manifest['unit_count'] - manifest['no_modelled_population_unit_count'])
        self.assertTrue(0 < plas['low'] < plas['max'])
        # Mass per person (the calculated unit) for masses only; it matches the released per-person output.
        self.assertEqual(self.saved['per_person']['plas_em'], self.saved['metrics']['plas_em_per_cap'])
        self.assertNotIn('uncol_em_pct_gen', self.saved['per_person'])

    def test_values_carry_the_world_range_for_their_metric(self):
        payload = self.client.get('/api/municipal/values?country=DEU&metric=plas_em').get_json()
        self.assertEqual(payload['world'], {'metric': self.saved['metrics']['plas_em'], 'per_person': self.saved['per_person']['plas_em']})
        # Germany's largest municipality is far below the world's largest.
        self.assertLess(payload['legend']['maximum'] * 1000, payload['world']['metric']['max'])
        payload = self.client.get('/api/municipal/values?country=DEU&metric=uncol_em_pct_gen').get_json()
        self.assertEqual(payload['world'], {'metric': self.saved['metrics']['uncol_em_pct_gen'], 'per_person': None})

    def test_ranges_from_another_release_are_left_out(self):
        with tempfile.TemporaryDirectory() as folder:
            data = Path(folder) / 'municipal'
            shutil.copytree(ROOT / 'data/municipal', data, ignore=shutil.ignore_patterns('*.sqlite'))
            stale = {**self.saved, 'source_manifest_sha256': '0' * 64}
            (Path(folder) / 'municipal_ranges.json').write_text(json.dumps(stale), encoding='utf8')
            from municipal_api import register_municipal
            from flask import Flask
            app = Flask(__name__)
            bundle = json.loads((ROOT / 'data/results.json').read_bytes())
            register_municipal(app, bundle, data_root=data)
            payload = app.test_client().get('/api/municipal/values?country=ABW&metric=plas_em').get_json()
            self.assertIsNone(payload.get('world'))


if __name__ == '__main__':
    unittest.main()
