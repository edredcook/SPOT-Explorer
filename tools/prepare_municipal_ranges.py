"""Write the world range of every municipal output, for one colour key.

At Municipalities the maps colour every country on one key, so a colour means
the same value in Germany as in Nigeria. The key needs the range over all the
world's municipalities, which a request for one country cannot see, so it is
prepared here from the released municipal files (released means only):

  count  units with a value
  max    the largest value
  low    the 1st percentile of the values above zero (the key's lightest step)

`per_person` holds the same for each mass output ÷ population
(kg/person/year), the calculated per-person unit the site offers where the
release has none.

Rerun after the municipal release changes:
  python tools/prepare_municipal_ranges.py
tests/test_municipal_ranges.py fails while the file is stale.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from municipal_data import MunicipalStore

SCHEMA = 'spot-municipal-ranges/v1'
DEFAULT_OUTPUT = ROOT / 'data' / 'municipal_ranges.json'


def _round(value):
    return float(f'{value:.6g}')


def summary(values):
    values = [v for v in values if isinstance(v, (int, float)) and math.isfinite(v)]
    positive = sorted(v for v in values if v > 0)
    return {'count': len(values),
            'max': _round(max(values)) if values else None,
            'low': _round(positive[int(.01 * len(positive))]) if positive else None}


def prepare(data_root=None):
    data_root = Path(data_root) if data_root is not None else ROOT / 'data' / 'municipal'
    raw = (data_root / 'manifest.json').read_bytes()
    manifest = json.loads(raw)
    store = MunicipalStore(data_root, index_path=data_root / '.no-index-for-ranges')
    mean = manifest['statistics'].index('Mean')
    metrics = manifest['metric_ids']
    masses = {m['id'] for m in manifest['metrics'] if m.get('unit') == 't·y-1'}
    values = {m: [] for m in metrics}
    per_person = {m: [] for m in metrics if m in masses}
    for entry in manifest['countries']:
        data, _ = store._load(entry['id'])
        for row in data['rows']:
            population = row.get('population')
            for position, metric in enumerate(metrics):
                v = row['values'][position][mean]
                if v is None:
                    continue
                values[metric].append(v)
                if metric in masses and isinstance(population, (int, float)) and population > 0:
                    per_person[metric].append(v * 1000 / population)
    return {'schema': SCHEMA,
            'source_manifest_sha256': hashlib.sha256(raw).hexdigest(),
            'statistic': 'Mean',
            'metrics': {m: summary(values[m]) for m in metrics},
            'per_person': {m: summary(v) for m, v in per_person.items()}}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--data-root', type=Path)
    parser.add_argument('--output', type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()
    result = prepare(args.data_root)
    args.output.write_text(json.dumps(result, indent=1, sort_keys=True) + '\n', encoding='utf8')
    print(f"{args.output}: {len(result['metrics'])} metrics")
