"""World Bank regions, calculated from the released country results.

The SPOT release has no World Bank regions, so this module adds them as
groups calculated from the released national means. Only the mean is
calculated, because means add up across countries and percentiles do not:
the 5th–95th range, quartiles and median of a region need the model's draws.

* Masses (t/year) and counts of people: the sum of the member countries'
  released means. This is exactly how the release's own regional means
  relate to their countries (checked for every released group).
* Per-person rates: the summed mass divided by the summed population, which
  also matches the release's own regional rates.
* Percentages of another flow: the share of the summed means, for example
  summed plastic emissions over summed plastic waste generated. The release's
  regional percentages are means of each draw's share, so these can differ
  slightly (by at most about one percentage point for every released group of more
  than 100 million people).
* Model coefficients and any percentage without a defined numerator and
  denominator are left unavailable.

Membership comes from ``data/world_bank_regions.json``.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

SCHEME = 'World Bank region'
FIELD = 'wb_region'
CROSSWALK = Path(__file__).resolve().parent / 'data' / 'world_bank_regions.json'
STATISTICS = ('Mean', '5th percentile', 'Lower quartile', 'Median', 'Upper quartile', '95th percentile')
ADDITIVE_UNITS = {'t·y-1', 'People'}
# Per-person rate: the mass it divides, and days per year in its unit.
PER_PERSON = {
    'wg_per_cap': ('wg', 365), 'pwg_per_cap': ('pwg', 365),
    'plas_em_per_cap': ('plas_em', 1), 'plas_debris_em_per_cap': ('plas_debris_em', 1),
    'plas_burn_em_per_cap': ('plas_burn_em', 1),
}
# Percentages: summed numerator over summed denominator, from the metric
# definitions. P1 is MSW generated (equal to wg), P3 generated excluding
# litter, P8 collected for disposal, P13 collected for dry recycling.
SHARES = {
    'col_cov_pct_gen_exc_lit': (['P5'], ['P3']),
    'col_del_pct_gen': (['P7'], ['P1']),
    'litter_em_pct_gen': (['P2'], ['P1']),
    'uncol_em_pct_gen': (['P4'], ['P1']),
    'collection_em_pct_gen': (['P6'], ['P1']),
    'cont_disp_pct_gen': (['P11'], ['P1']),
    'uncont_disp_pct_gen': (['P10'], ['P1']),
    'compost_pct_gen': (['P12i'], ['P1']),
    'incin_pct_gen': (['P12ii'], ['P1']),
    'recy_pct_gen': (['P13'], ['P1']),
    'recy_form_pct_recy': (['P15'], ['P13']),
    'recy_inform_pct_recy': (['P14'], ['P13']),
    'cont_disp_pct_disp': (['P11'], ['P8']),
    'uncont_disp_pct_disp': (['P10'], ['P8']),
    'man_cont_pct_gen': (['P11', 'P12i', 'P12ii', 'P13'], ['P1']),
    'open_burn_MSW_pct_gen': (['open_burn_MSW'], ['P1']),
    'plas_em_pct_pwg': (['plas_em'], ['pwg']),
    'rigid_plas_em_pct_rigid_pwg': (['rigid_plas_deb_em', 'rigid_plas_ob_em'], ['rigid_pwg']),
    'flex_plas_em_pct_flex_pwg': (['flex_plas_deb_em', 'flex_plas_ob_em'], ['flex_pwg']),
    'plas_debris_em_pct_em': (['plas_debris_em'], ['plas_em']),
    'plas_burn_em_pct_em': (['plas_burn_em'], ['plas_em']),
    'rigid_plas_deb_em_pct_em': (['rigid_plas_deb_em'], ['plas_em']),
    'flex_plas_deb_em_pct_em': (['flex_plas_deb_em'], ['plas_em']),
    'rigid_plas_ob_em_pct_em': (['rigid_plas_ob_em'], ['plas_em']),
    'flex_plas_ob_em_pct_em': (['flex_plas_ob_em'], ['plas_em']),
    'plas_litter_em_pct_em': (['plas_litter_em'], ['plas_em']),
    'plas_uncol_em_pct_em': (['plas_uncol_em'], ['plas_em']),
    'plas_collection_em_pct_em': (['plas_collection_em'], ['plas_em']),
    'plas_disp_em_pct_em': (['plas_disp_em'], ['plas_em']),
    'plas_recy_em_pct_em': (['plas_recy_em'], ['plas_em']),
    'plas_litter_deb_em_pct_em': (['P2a'], ['plas_em']),
    'plas_uncol_deb_em_pct_em': (['P20a'], ['plas_em']),
    'plas_uncol_ob_em_pct_em': (['P21a'], ['plas_em']),
    'plas_collection_deb_em_pct_em': (['P6a'], ['plas_em']),
    'plas_disp_deb_em_pct_em': (['P19a'], ['plas_em']),
    'plas_disp_ob_em_pct_em': (['P17a'], ['plas_em']),
    'plas_inf_deb_em_pct_em': (['P31aa', 'P31ab'], ['plas_em']),
    'plas_inf_ob_em_pct_em': (['P30aa', 'P30ab'], ['plas_em']),
    'plas_form_deb_em_pct_em': (['P33aa', 'P33ab'], ['plas_em']),
    'plas_form_ob_em_pct_em': (['P32aa', 'P32ab'], ['plas_em']),
}
BASIS = {'sum': 'sum of country means', 'per_person': 'summed country means per person',
         'share': 'share of summed country means', None: 'not calculated for World Bank regions'}
NOTE = ('Not in the SPOT release: calculated from the released means of its countries. '
        'Means only, with no uncertainty range.')


def slug(name):
    return re.sub(r'[^a-z0-9]+', '-', name.lower().replace('&', ' and ')).strip('-')


def basis(metric):
    """How a World Bank region's mean is made for one metric definition."""
    if metric['family'] == 'coefficients':
        return None
    if metric.get('unit') in ADDITIVE_UNITS:
        return 'sum'
    if metric['id'] in PER_PERSON:
        return 'per_person'
    if metric['id'] in SHARES:
        return 'share'
    return None


def calculate_means(bundle, member_ids, population):
    """Means for a group of entities, by metric family and id, as above.

    Every statistic other than the mean is None. Also used by the tests to
    check the method against the release's own regional means.
    """
    family_of = {}
    for metric in bundle['metrics']:
        family_of.setdefault(metric['id'], metric['family'])
    national = [bundle['national'][key] for key in member_ids]

    def total(metric_id):
        family = family_of.get(metric_id)
        if family is None:
            return None
        values = [results.get(family, {}).get(metric_id, {}).get('Mean') for results in national]
        if not values or any(not isinstance(v, (int, float)) for v in values):
            return None
        return sum(values)

    results = {}
    for metric in bundle['metrics']:
        how, mean = basis(metric), None
        if how == 'sum':
            mean = total(metric['id'])
        elif how == 'per_person':
            mass, days = PER_PERSON[metric['id']]
            summed = total(mass)
            mean = summed * 1000 / days / population if summed is not None and population > 0 else None
        elif how == 'share':
            numerator, denominator = SHARES[metric['id']]
            top, bottom = [total(m) for m in numerator], [total(m) for m in denominator]
            if None not in top and None not in bottom and sum(bottom) > 0:
                mean = 100 * sum(top) / sum(bottom)
        results.setdefault(metric['family'], {})[metric['id']] = {stat: (mean if stat == 'Mean' else None)
                                                                  for stat in STATISTICS}
    return results


def add_world_bank_regions(bundle, crosswalk=CROSSWALK):
    """Add World Bank region groups and each entity's region, in place."""
    path = Path(crosswalk)
    if not path.exists():
        return bundle
    spec = json.loads(path.read_text(encoding='utf-8'))
    names = {row['code']: row['name'] for row in spec['regions']}
    members = {code: [] for code in names}
    for entity in bundle['entities']:
        code = spec['countries'].get(entity['id'])
        if code in names:
            entity[FIELD] = names[code]
            members[code].append(entity)
    bundle.setdefault('groups', [])
    bundle.setdefault('aggregated', {})
    for code, name in names.items():
        rows = members[code]
        if not rows:
            continue
        group_id = 'world-bank-region:' + slug(name)
        population = sum(row.get('population') or 0 for row in rows)
        rural = [(row.get('rural_share'), row.get('population') or 0) for row in rows]
        rural_share = (sum(share * pop for share, pop in rural) / population
                       if population > 0 and all(isinstance(share, (int, float)) for share, _ in rural) else None)
        bundle['groups'].append({'id': group_id, 'name': name, 'scheme': SCHEME, 'code': code,
                                 'population': population, 'rural_share': rural_share,
                                 'calculated': True, 'note': NOTE})
        bundle['aggregated'][group_id] = calculate_means(bundle, [row['id'] for row in rows], population)
    return bundle
