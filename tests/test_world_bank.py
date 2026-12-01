"""World Bank regions: membership, the calculated means, and their labels."""
import csv
import io
import json
import math
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app import create_app  # noqa: E402
import world_bank  # noqa: E402

RELEASE = json.loads((ROOT / 'data/results.json').read_text(encoding='utf-8'))
CROSSWALK = json.loads((ROOT / 'data/world_bank_regions.json').read_text(encoding='utf-8'))
RELEASED_SCHEMES = {'UN Region': 'region', 'UN Subregion': 'subregion', 'UN Intermediate region': 'intermediate_region',
                    'OECD region': 'oecd', 'Income category': 'income', 'World': None}


def released_members(group):
    field = RELEASED_SCHEMES[group['scheme']]
    return [e['id'] for e in RELEASE['entities'] if field is None or e.get(field) == group['name']]


class CrosswalkTests(unittest.TestCase):
    def test_every_country_and_territory_has_one_of_seven_regions(self):
        codes = {row['code'] for row in CROSSWALK['regions']}
        self.assertEqual(len(codes), 7)
        self.assertEqual(set(CROSSWALK['countries']), {e['id'] for e in RELEASE['entities']})
        self.assertTrue(set(CROSSWALK['countries'].values()) <= codes)
        self.assertTrue(set(CROSSWALK['assigned_by_geography']) <= set(CROSSWALK['countries']))

    def test_regions_as_currently_classified(self):
        names = {row['code']: row['name'] for row in CROSSWALK['regions']}
        region = lambda iso: names[CROSSWALK['countries'][iso]]  # noqa: E731
        self.assertEqual(region('AFG'), 'Middle East, North Africa, Afghanistan & Pakistan')
        self.assertEqual(region('PAK'), 'Middle East, North Africa, Afghanistan & Pakistan')
        self.assertEqual(region('IND'), 'South Asia')
        self.assertEqual(region('EGY'), 'Middle East, North Africa, Afghanistan & Pakistan')
        self.assertEqual(sorted(iso for iso, code in CROSSWALK['countries'].items() if code == 'SAS'),
                         ['BGD', 'BTN', 'IND', 'LKA', 'MDV', 'NPL'])
        self.assertEqual(region('SDN'), 'Sub-Saharan Africa')
        self.assertEqual(region('MEX'), 'Latin America & Caribbean')
        self.assertEqual(region('USA'), 'North America')
        self.assertEqual(region('REU'), 'Sub-Saharan Africa')
        self.assertEqual(region('XKO'), 'Europe & Central Asia')


class MethodTests(unittest.TestCase):
    """The calculation, applied to the release's own groups, gives their means."""

    def test_sums_and_per_person_rates_reproduce_released_regional_means(self):
        population = {e['id']: e['population'] for e in RELEASE['entities']}
        for group in RELEASE['groups']:
            members = released_members(group)
            means = world_bank.calculate_means(RELEASE, members, sum(population[m] for m in members))
            for metric in RELEASE['metrics']:
                if world_bank.basis(metric) not in ('sum', 'per_person'):
                    continue
                released = RELEASE['aggregated'][group['id']][metric['family']][metric['id']]['Mean']
                calculated = means[metric['family']][metric['id']]['Mean']
                self.assertTrue(math.isclose(calculated, released, rel_tol=1e-12, abs_tol=1e-9),
                                (group['id'], metric['id'], calculated, released))

    def test_shares_stay_within_one_point_of_released_means_for_large_groups(self):
        population = {e['id']: e['population'] for e in RELEASE['entities']}
        for group in RELEASE['groups']:
            if group['name'] == 'NA' or group['population'] < 1e8:
                continue
            members = released_members(group)
            means = world_bank.calculate_means(RELEASE, members, sum(population[m] for m in members))
            for metric_id in world_bank.SHARES:
                released = RELEASE['aggregated'][group['id']]['outputs'][metric_id]['Mean']
                calculated = means['outputs'][metric_id]['Mean']
                self.assertLess(abs(calculated - released), 1.05, (group['id'], metric_id, calculated, released))

    def test_every_output_has_a_method_and_shares_name_released_metrics(self):
        for metric in RELEASE['metrics']:
            if metric['family'] == 'outputs':
                self.assertIsNotNone(world_bank.basis(metric), metric['id'])
            for metric_id in world_bank.SHARES.get(metric['id'], ([], []))[0] + world_bank.SHARES.get(metric['id'], ([], []))[1]:
                self.assertTrue(any(m['id'] == metric_id for m in RELEASE['metrics']), metric_id)


class ApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = create_app().test_client()
        cls.meta = cls.client.get('/api/meta').get_json()
        cls.groups = [g for g in cls.meta['groups'] if g['scheme'] == 'World Bank region']

    def test_seven_calculated_groups_cover_every_country_once(self):
        self.assertEqual(len(self.groups), 7)
        self.assertTrue(all(g['calculated'] for g in self.groups))
        self.assertFalse(any(g.get('calculated') for g in self.meta['groups'] if g['scheme'] != 'World Bank region'))
        self.assertTrue(all(e['wb_region'] for e in self.meta['entities']))
        world = next(g for g in self.meta['groups'] if g['scheme'] == 'World')
        self.assertTrue(math.isclose(sum(g['population'] for g in self.groups), world['population'], rel_tol=1e-12))
        self.assertTrue(math.isclose(sum(g['population'] * g['rural_share'] for g in self.groups) / world['population'],
                                     world['rural_share'], rel_tol=1e-12))

    def test_regional_values_give_the_mean_only_and_add_up_to_the_world(self):
        body = self.client.get('/api/values?level=regional&scheme=World%20Bank%20region&family=outputs&metric=plas_em').get_json()
        rows = body['rows']
        self.assertEqual(len(rows), 7)
        self.assertEqual(sorted(m for r in rows for m in r['members']), sorted(e['id'] for e in RELEASE['entities']))
        for row in rows:
            self.assertTrue(row['calculated'])
            self.assertTrue(row['v']['calculated'])
            self.assertTrue(all(row['v'][k] is None for k in ('p5', 'q1', 'median', 'q3', 'p95')))
        world = RELEASE['aggregated']['world:world']['outputs']['plas_em']['Mean']
        self.assertTrue(math.isclose(sum(r['v']['mean'] for r in rows), world, rel_tol=1e-12))
        released = self.client.get('/api/values?level=regional&scheme=UN%20Region&family=outputs&metric=plas_em').get_json()
        self.assertFalse(any(r['calculated'] or 'calculated' in r['v'] for r in released['rows']))

    def test_national_values_carry_each_country_world_bank_region(self):
        rows = self.client.get('/api/values?level=national&family=outputs&metric=plas_em').get_json()['rows']
        self.assertEqual({r['id']: r['wb_region'] for r in rows}['PAK'], 'Middle East, North Africa, Afghanistan & Pakistan')

    def test_profile_csv_and_spatial_groups_label_calculated_values(self):
        profile = self.client.get('/api/profile?entity=world-bank-region:south-asia').get_json()
        self.assertTrue(profile['entity']['calculated'])
        self.assertIsNone(profile['outputs']['plas_em']['Median'])
        self.assertIsNone(profile['coefficients']['C0']['Mean'])
        self.assertGreater(profile['outputs']['col_cov_pct_gen_exc_lit']['Mean'], 0)
        response = self.client.get('/api/download?entities=world-bank-region:south-asia,IND&family=outputs&metric=plas_em&statistic=all')
        rows = list(csv.DictReader(io.StringIO(response.data.decode('utf-8-sig'))))
        basis = {(r['entity_id'], r['statistic']): r['value_basis'] for r in rows}
        self.assertEqual(basis[('world-bank-region:south-asia', 'Mean')], 'sum of country means')
        self.assertEqual(basis[('world-bank-region:south-asia', 'Median')], 'not calculated: needs the model draws')
        self.assertEqual(basis[('IND', 'Mean')], 'released')
        spatial = self.client.get('/api/spatial/groups?scheme=World%20Bank%20region&statistic=Median').get_json()
        self.assertEqual(len(spatial['rows']), 7)
        self.assertTrue(all(r['calculated'] and r['values']['plas_em']['value'] is None for r in spatial['rows']))

    def test_search_finds_world_bank_regions(self):
        results = self.client.get('/api/search?q=south%20asia').get_json()['results']
        self.assertIn({'kind': 'group', 'id': 'world-bank-region:south-asia', 'name': 'South Asia',
                       'scheme': 'World Bank region'}, results)


if __name__ == '__main__':
    unittest.main()
