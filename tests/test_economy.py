import json
import unittest
from pathlib import Path

from app import create_app
from economy import SCHEME_FIELDS

ROOT = Path(__file__).resolve().parents[1]
GDP = json.loads((ROOT / 'data' / 'gdp.json').read_text(encoding='utf-8'))['countries']


class GdpTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        meta = create_app().test_client().get('/api/meta').get_json()
        cls.entities = {e['id']: e for e in meta['entities']}
        cls.groups = {g['id']: g for g in meta['groups']}

    def test_countries_carry_world_bank_gdp_and_gdp_per_person(self):
        gbr = self.entities['GBR']
        self.assertEqual(gbr['gdp'], GDP['GBR']['gdp'])
        self.assertAlmostEqual(gbr['gdp_per_cap'], GDP['GBR']['gdp'] / GDP['GBR']['population'])
        self.assertGreater(gbr['gdp_per_cap'], 30_000)
        # Kosovo is XKX at the World Bank.
        self.assertIn('gdp', self.entities['XKO'])
        # No World Bank GDP: left out, not zero.
        for key in ('TWN', 'PRK'):
            self.assertNotIn('gdp', self.entities[key])
        self.assertGreater(len(GDP), 200)

    def test_groups_sum_their_members_and_say_how_much_they_cover(self):
        checked = 0
        for group in self.groups.values():
            field = SCHEME_FIELDS[group['scheme']]
            members = [e for e in self.entities.values() if field is None or e.get(field) == group['name']]
            known = [e for e in members if e['id'] in GDP]
            if not known:
                self.assertNotIn('gdp', group)
                continue
            gdp = sum(GDP[e['id']]['gdp'] for e in known)
            people = sum(GDP[e['id']]['population'] for e in known)
            self.assertEqual(group['gdp'], gdp, group['id'])
            self.assertAlmostEqual(group['gdp_per_cap'], gdp / people, places=6)
            self.assertGreater(group['gdp_people'], 0)
            self.assertLessEqual(group['gdp_people'], 1)
            checked += 1
        self.assertGreater(checked, 50)
        # World Bank regions are covered too; Taiwan and North Korea have no GDP, so
        # East Asia & Pacific covers a little under all its people.
        eap = self.groups['world-bank-region:east-asia-and-pacific']
        self.assertLess(eap['gdp_people'], .995)
        self.assertGreater(eap['gdp_people'], .95)
        world = self.groups['world:world']
        self.assertGreater(world['gdp'], 80e12)
        self.assertLess(world['gdp'], 90e12)


if __name__ == '__main__':
    unittest.main()
