"""Builds web/emissions/places.json, the numbers behind the emission boundary figures on /emissions.

One short record per place (the world, the four income groups, the UN subregions and every country and territory with
plastic results), taken from the release's means in data/results.json, so the figures never carry numbers of their own:

  n name, k kind (group, region or country), pop population, inc income group (countries)
  pwg plastic waste generated, em plastic emitted, deb as debris, burn open burned (tonnes a year)
  cap emitted per person (kg a year), pct emitted as a share of plastic waste generated (%)
  s   shares of the plastic emitted (%), in the order: uncollected as debris, uncollected open burned, litter,
      collection system, disposal as debris, disposal open burned, sorting and reprocessing rejects as debris,
      rejects open burned
  rec plastic recovered for recycling (tonnes a year, formal and informal)
  m   where municipal solid waste goes (% of what is generated): recycled, incinerated, composted, controlled
      disposal, uncontrolled disposal. The figure uses these to share contained plastic between its Managed and
      Mismanaged circles, since the release has no such split for plastic alone.
  sdg managed in controlled facilities (%), cov collection coverage (%), nocol people without collection,
  exp people exposed to open burning

Run from the repository's root when the release changes:  python3 tools/build_emissions_places.py
Change this tool, not web/emissions/places.json.
"""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / 'data' / 'results.json', ROOT / 'web' / 'emissions' / 'places.json'

GROUPS = {'world:world': 'World', 'income-category:hic': 'High-income countries',
          'income-category:umc': 'Upper-middle-income countries', 'income-category:lmc': 'Lower-middle-income countries',
          'income-category:lic': 'Low-income countries'}


def record(node, name, population, kind, extra=None):
    outputs, processes = node['outputs'], node['processes']
    g = lambda key: (outputs.get(key) or {}).get('Mean')
    p = lambda key: (processes.get(key) or {}).get('Mean')
    if not g('pwg') or g('plas_em') is None:
        return None
    row = {'n': name, 'k': kind, 'pop': round(population) if population else None,
           'pwg': g('pwg'), 'em': g('plas_em'), 'deb': g('plas_debris_em'), 'burn': g('plas_burn_em'),
           'cap': g('plas_em_per_cap'), 'pct': g('plas_em_pct_pwg'),
           's': [g('plas_uncol_deb_em_pct_em'), g('plas_uncol_ob_em_pct_em'), g('plas_litter_deb_em_pct_em'),
                 g('plas_collection_deb_em_pct_em'), g('plas_disp_deb_em_pct_em'), g('plas_disp_ob_em_pct_em'),
                 (g('plas_inf_deb_em_pct_em') or 0) + (g('plas_form_deb_em_pct_em') or 0),
                 (g('plas_inf_ob_em_pct_em') or 0) + (g('plas_form_ob_em_pct_em') or 0)],
           'rec': (p('P14a') or 0) + (p('P15a') or 0),
           'm': [g('recy_pct_gen'), g('incin_pct_gen'), g('compost_pct_gen'), g('cont_disp_pct_gen'), g('uncont_disp_pct_gen')],
           'sdg': g('man_cont_pct_gen'), 'cov': g('col_cov_pct_gen_exc_lit'), 'nocol': g('people_no_col'), 'exp': g('exp_ob')}
    if extra:
        row.update(extra)
    return row


def rounded(value):
    """Four significant figures: plenty for a drawing, and a third of the bytes."""
    if isinstance(value, float):
        return float(f'{value:.4g}')
    if isinstance(value, list):
        return [rounded(item) for item in value]
    return value


def build(bundle):
    groups = {group['id']: group for group in bundle['groups']}
    places = {}
    for key, name in GROUPS.items():
        places[key.split(':')[1]] = record(bundle['aggregated'][key], name, groups[key]['population'], 'group')
    for key in bundle['aggregated']:
        if key.startswith('un-subregion:') and not key.endswith(':na'):
            places['r_' + key.split(':')[1]] = record(bundle['aggregated'][key], groups[key]['name'], groups[key]['population'], 'region')
    for entity in bundle['entities']:
        row = record(bundle['national'][entity['id']], entity['name'], entity['population'], 'country', {'inc': entity['income']})
        if row:
            places[entity['id']] = row
    places = {key: {name: rounded(value) for name, value in row.items()} for key, row in places.items() if row}
    return json.dumps(places, separators=(',', ':'), ensure_ascii=False)


if __name__ == '__main__':
    text = build(json.loads(SRC.read_text(encoding='utf-8')))
    OUT.write_text(text, encoding='utf-8')
    print(f'{OUT.relative_to(ROOT)}: {len(json.loads(text))} places, {len(text.encode("utf-8")):,} bytes')
