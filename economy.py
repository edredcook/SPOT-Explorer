"""GDP for each country, territory and group, as context beside the results.

Not part of the SPOT release: World Bank World Development Indicators for the
modelled year, prepared by ``tools/prepare_gdp.py`` into ``data/gdp.json``.
The Maps tab's comparison cards show it.

* ``gdp``: GDP in current US$. A group's is the sum over its members.
* ``gdp_per_cap``: GDP divided by the World Bank population. A group's is its
  summed GDP over the summed population of the members that have GDP, so a
  member without GDP lowers neither.
* ``gdp_people`` (groups only): the share of the group's people, by the SPOT
  population, living in members that have GDP. Taiwan, North Korea and Yemen
  have none, for example.
"""
from __future__ import annotations

import json
from pathlib import Path

GDP = Path(__file__).resolve().parent / 'data' / 'gdp.json'
# The entity field that names each scheme's groups (None: every place).
SCHEME_FIELDS = {'UN Region': 'region', 'UN Subregion': 'subregion',
                 'UN Intermediate region': 'intermediate_region', 'OECD region': 'oecd',
                 'Income category': 'income', 'World': None, 'World Bank region': 'wb_region'}


def add_gdp(bundle, path=GDP):
    """Add GDP fields to the bundle's entities and groups, in place."""
    path = Path(path)
    if not path.exists():
        return bundle
    countries = json.loads(path.read_text(encoding='utf-8'))['countries']
    for entity in bundle['entities']:
        row = countries.get(entity['id'])
        if row:
            entity['gdp'] = row['gdp']
            entity['gdp_per_cap'] = row['gdp'] / row['population']
    for group in bundle.get('groups', []):
        if group.get('scheme') not in SCHEME_FIELDS:
            continue
        field = SCHEME_FIELDS[group['scheme']]
        members = [e for e in bundle['entities'] if field is None or e.get(field) == group['name']]
        known = [e for e in members if e['id'] in countries]
        if not known:
            continue
        gdp = sum(countries[e['id']]['gdp'] for e in known)
        people = sum(countries[e['id']]['population'] for e in known)
        everyone = sum(e.get('population') or 0 for e in members)
        group['gdp'] = gdp
        group['gdp_per_cap'] = gdp / people
        group['gdp_people'] = sum(e.get('population') or 0 for e in known) / everyone if everyone > 0 else None
    return bundle
