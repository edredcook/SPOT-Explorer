"""Write data/gdp.json: GDP for 2020 for the SPOT countries and territories.

Context for the Maps tab's comparison cards, not part of the SPOT release.
Both series are the World Bank's World Development Indicators:

* GDP (current US$), NY.GDP.MKTP.CD
* Population, total, SP.POP.TOTL, used to give GDP per person (GDP divided
  by population, as the World Bank does) and to weight groups.

They are read from the datasets.org mirrors of the World Bank files on GitHub
(``datasets/gdp`` and ``datasets/population``), which stay reachable where the
World Bank API is not. Pass CSV paths to use files already downloaded, in the
same "Country Name,Country Code,Year,Value" layout.

    python tools/prepare_gdp.py
    python tools/prepare_gdp.py --gdp gdp.csv --population population.csv
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
YEAR = 2020
GDP_URL = 'https://raw.githubusercontent.com/datasets/gdp/main/data/gdp.csv'
POPULATION_URL = 'https://raw.githubusercontent.com/datasets/population/main/data/population.csv'
# World Bank codes that differ from the SPOT ids.
CODES = {'XKX': 'XKO'}


def read(source: str) -> dict[str, float]:
    if source.startswith('https://'):
        with urllib.request.urlopen(source, timeout=60) as response:
            text = response.read().decode('utf-8')
    else:
        text = Path(source).read_text(encoding='utf-8')
    out = {}
    for row in csv.DictReader(io.StringIO(text)):
        if row['Year'] == str(YEAR) and row['Value']:
            out[CODES.get(row['Country Code'], row['Country Code'])] = float(row['Value'])
    return out


def build(gdp: dict[str, float], population: dict[str, float], ids: list[str]) -> dict:
    countries = {}
    for key in ids:
        if gdp.get(key, 0) > 0 and population.get(key, 0) > 0:
            countries[key] = {'gdp': round(gdp[key]), 'population': round(population[key])}
    return {
        'title': f'GDP in {YEAR} for the SPOT countries and territories',
        'year': YEAR,
        'unit': 'current US$',
        'source': ('World Bank, World Development Indicators: GDP (current US$), NY.GDP.MKTP.CD, and '
                   'Population, total, SP.POP.TOTL. CC BY 4.0.'),
        'via': [GDP_URL, POPULATION_URL],
        'retrieved': date.today().isoformat(),
        'note': ('GDP per person is GDP divided by the World Bank population. Places with no World Bank '
                 f'GDP for {YEAR} (Taiwan, North Korea, Yemen, Eritrea, South Sudan and some territories '
                 'among them) are left out.'),
        'countries': countries,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    parser.add_argument('--gdp', default=GDP_URL)
    parser.add_argument('--population', default=POPULATION_URL)
    parser.add_argument('--out', default=str(ROOT / 'data' / 'gdp.json'))
    args = parser.parse_args()
    bundle = json.loads((ROOT / 'data' / 'results.json').read_text(encoding='utf-8'))
    payload = build(read(args.gdp), read(args.population), [e['id'] for e in bundle['entities']])
    Path(args.out).write_text(json.dumps(payload, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')
    print(f"{len(payload['countries'])} of {len(bundle['entities'])} places have GDP for {YEAR}")


if __name__ == '__main__':
    main()
