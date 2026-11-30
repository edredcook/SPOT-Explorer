"""Prepare the light world outline drawn under the Home page's 3D columns.

Reads the Natural Earth display boundaries already prepared for the Maps tab
(web/assets/world_boundaries.geojson), simplifies them for a whole-world view
and records one label point per SPOT country key, where its column stands.
No statistical value is read or written. Run: python tools/prepare_home_map.py
"""
from __future__ import annotations

import json
from pathlib import Path

from shapely.geometry import mapping, shape
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'web' / 'assets' / 'world_boundaries.geojson'
TARGET = ROOT / 'web' / 'assets' / 'home_world.json'
TOLERANCE = 0.12      # degrees; outlines only, at whole-world zoom
MIN_PART = 0.06       # square degrees; smaller islands are dropped unless a key has nothing larger
DECIMALS = 2


def rounded(geometry):
    def ring(coordinates):
        return [[round(x, DECIMALS), round(y, DECIMALS)] for x, y, *_ in coordinates]
    if geometry['type'] == 'Polygon':
        return {'type': 'Polygon', 'coordinates': [ring(r) for r in geometry['coordinates']]}
    return {'type': 'MultiPolygon', 'coordinates': [[ring(r) for r in polygon] for polygon in geometry['coordinates']]}


def label_point(geometry):
    """A point inside the largest part, so a column never stands in the sea."""
    largest = max(geometry.geoms, key=lambda part: part.area) if geometry.geom_type == 'MultiPolygon' else geometry
    point = largest.centroid if largest.centroid.within(largest) else largest.representative_point()
    return [round(point.x, DECIMALS), round(point.y, DECIMALS)]


def main():
    source = json.loads(SOURCE.read_text(encoding='utf-8'))
    features, labels = [], {}
    for feature in source['features']:
        key = feature['properties'].get('spot_id')
        geometry = shape(feature['geometry'])
        if not geometry.is_valid:
            geometry = geometry.buffer(0)
        if key and (key not in labels or geometry.area > labels[key][0]):
            labels[key] = (geometry.area, label_point(geometry))
        simple = geometry.simplify(TOLERANCE, preserve_topology=True)
        if simple.is_empty:
            continue
        if simple.geom_type == 'MultiPolygon':
            parts = [p for p in simple.geoms if p.area >= MIN_PART] or [max(simple.geoms, key=lambda p: p.area)]
            simple = unary_union(parts) if len(parts) > 1 else parts[0]
        if simple.geom_type not in ('Polygon', 'MultiPolygon'):
            continue
        features.append({'type': 'Feature', 'properties': {'id': key}, 'geometry': rounded(mapping(simple))})
    output = {
        'type': 'FeatureCollection',
        'source': 'Natural Earth display boundaries from web/assets/world_boundaries.geojson (public domain)',
        'simplification': f'Shapely simplify, {TOLERANCE} degree tolerance; parts under {MIN_PART} square degrees dropped',
        'labels': {key: point for key, (_, point) in sorted(labels.items())},
        'features': features,
    }
    TARGET.write_text(json.dumps(output, separators=(',', ':')), encoding='utf-8')
    print(f'Wrote {TARGET.relative_to(ROOT)}: {len(features)} shapes, {len(labels)} label points, {TARGET.stat().st_size:,} bytes')


if __name__ == '__main__':
    main()
