"""Every regional grouping counts each country once and adds up to the world.

The release's UN, OECD and income groups are checked against their countries'
released means; the map of UN intermediate regions is checked as drawn, where
countries with no intermediate region take their subregion.
"""
import collections
import json
import math
import os
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.setdefault('SPOT_AUTH_LOCAL_PREVIEW', '1')
from app import create_app  # noqa: E402

RELEASE = json.loads((ROOT / 'data/results.json').read_text(encoding='utf-8'))
APP = create_app()
FIELDS = {'UN Region': 'region', 'UN Subregion': 'subregion', 'UN Intermediate region': 'intermediate_region',
          'OECD region': 'oecd', 'Income category': 'income', 'World': None}
# Masses and counts of people add up across places; rates and percentages do not.
ADDITIVE = [(m['family'], m['id']) for m in RELEASE['metrics'] if m['unit'] in ('t·y-1', 'People')]
WORLD = RELEASE['aggregated']['world:world']


def close(a, b):
    return math.isclose(a or 0, b or 0, rel_tol=1e-9, abs_tol=1e-6)


class ReleasedGroupTests(unittest.TestCase):
    def test_each_scheme_puts_every_country_in_exactly_one_group(self):
        entities = RELEASE['entities']
        for scheme, field in FIELDS.items():
            names = collections.Counter(g['name'] for g in RELEASE['groups'] if g['scheme'] == scheme)
            self.assertTrue(all(n == 1 for n in names.values()), scheme)
            for e in entities:
                self.assertTrue(field is None or e[field] in names, (scheme, e['id']))

    def test_group_means_are_the_sums_of_their_countries_and_add_up_to_the_world(self):
        national = RELEASE['national']
        for scheme, field in FIELDS.items():
            groups = [(k, g) for k, g in ((g['id'], g) for g in RELEASE['groups']) if g['scheme'] == scheme]
            for family, metric in ADDITIVE:
                total = 0
                for key, group in groups:
                    members = [e['id'] for e in RELEASE['entities'] if field is None or e[field] == group['name']]
                    value = RELEASE['aggregated'][key][family][metric]['Mean']
                    self.assertTrue(close(sum(national[m][family][metric]['Mean'] or 0 for m in members), value),
                                    (scheme, key, metric))
                    total += value or 0
                self.assertTrue(close(total, WORLD[family][metric]['Mean']), (scheme, metric))

    def test_un_regions_nest(self):
        parents = collections.defaultdict(set)
        for e in RELEASE['entities']:
            parents[('subregion', e['subregion'])].add(e['region'])
            if e['intermediate_region'] != 'NA':
                parents[('intermediate', e['intermediate_region'])].add(e['subregion'])
        self.assertTrue(all(len(p) == 1 for p in parents.values()), parents)


class IntermediateMapTests(unittest.TestCase):
    """The intermediate-region map: each country once, released values only."""

    def rows(self, family='outputs', metric='plas_em'):
        response = APP.test_client().get('/api/values', query_string={
            'level': 'regional', 'scheme': 'UN Intermediate region', 'family': family, 'metric': metric, 'fill': 'subregion'})
        self.assertEqual(response.status_code, 200)
        return response.get_json()['rows']

    def test_every_country_is_drawn_once(self):
        rows = self.rows()
        members = [m for r in rows for m in r['members']]
        self.assertEqual(sorted(members), sorted(e['id'] for e in RELEASE['entities']))
        self.assertNotIn('un-intermediate-region:na', {r['id'] for r in rows})

    def test_africa_and_the_americas_by_intermediate_region_elsewhere_by_subregion(self):
        rows = {r['id']: r for r in self.rows()}
        self.assertEqual(rows['un-intermediate-region:western-africa']['scheme'], 'UN Intermediate region')
        self.assertIn('NGA', rows['un-intermediate-region:western-africa']['members'])
        self.assertIn('MEX', rows['un-intermediate-region:central-america']['members'])
        self.assertEqual(rows['un-subregion:eastern-asia']['scheme'], 'UN Subregion')
        self.assertIn('CHN', rows['un-subregion:eastern-asia']['members'])
        self.assertIn('USA', rows['un-subregion:northern-america']['members'])
        self.assertNotIn('un-subregion:sub-saharan-africa', rows)
        self.assertNotIn('un-subregion:latin-america-and-the-caribbean', rows)
        # The Channel Islands are inside Northern Europe's released values, so
        # they are drawn there rather than counted a second time.
        europe = rows['un-subregion:northern-europe']
        self.assertTrue({'JEY', 'GGY', 'GBR'} <= set(europe['members']))
        self.assertEqual(europe['contains'], ['un-intermediate-region:channel-islands'])
        self.assertNotIn('un-intermediate-region:channel-islands', rows)

    def test_values_are_released_and_add_up_to_the_world(self):
        for family, metric in [('outputs', 'plas_em'), ('outputs', 'wg'), ('processes', 'P1'), ('outputs', 'exp_ob')]:
            rows = self.rows(family, metric)
            for row in rows:
                self.assertEqual(row['v']['mean'], RELEASE['aggregated'][row['id']][family][metric]['Mean'])
                self.assertFalse(row['calculated'])
            self.assertTrue(close(sum(r['v']['mean'] for r in rows), WORLD[family][metric]['Mean']), metric)
            self.assertTrue(close(sum(r['population'] for r in rows), RELEASE['groups'][0]['population']))

    def test_released_groups_are_unchanged_without_fill(self):
        body = APP.test_client().get('/api/values?level=regional&scheme=UN+Intermediate+region').get_json()
        self.assertEqual(len(body['rows']), 9)
        self.assertNotIn('fill', body)

    def test_fill_is_only_for_intermediate_regions(self):
        client = APP.test_client()
        for query in ('level=national&fill=subregion', 'level=regional&scheme=UN+Region&fill=subregion',
                      'level=regional&scheme=UN+Intermediate+region&fill=region'):
            self.assertEqual(client.get('/api/values?' + query).status_code, 400, query)


if __name__ == '__main__':
    unittest.main()
