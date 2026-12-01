"""Prepare the map's place names from Natural Earth.

The map draws its own place names, with the same projection as the shapes, so
names sit on their places and stay sharp at any zoom. This keeps the name,
position and suggested zoom of each country label point and populated place.

Only Python's standard library is required. Downloads are pinned by SHA256 and
cached under ignored qa-artifacts/map-source. Run: python tools/prepare_places.py
"""
from __future__ import annotations

import hashlib
import json
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "web" / "assets" / "map_places.json"
CACHE = ROOT / "qa-artifacts" / "map-source"
VERSION = "5.1.1"
RAW = f"https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v{VERSION}/geojson/"
SOURCES = {
    "countries": {"file": "ne_50m_admin_0_countries.geojson",
                  "sha256": "3e458fc036ad0a66411f2c1e6cac49c5d7bfb81cb1123bc513b22511a2b7fdeb"},
    "places": {"file": "ne_10m_populated_places_simple.geojson",
               "sha256": "c7b8dbe8918f9b8bc2173bb343078d63d757a7f3d3663e7707e5e9ec4741f94f"},
}
DECIMALS = 3  # about 100 m


def digest(blob):
    return hashlib.sha256(blob).hexdigest()


def source(key, cache=CACHE):
    spec = SOURCES[key]
    path = cache / spec["file"]
    if not path.exists():
        request = urllib.request.Request(RAW + spec["file"], headers={"User-Agent": "SPOT-explorer-map-preparation/1"})
        with urllib.request.urlopen(request, timeout=60) as response:
            blob = response.read()
        if digest(blob) != spec["sha256"]:
            raise ValueError(f"Unrecognised {key} source. Review a new version before changing the pinned hash.")
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(blob)
    blob = path.read_bytes()
    if digest(blob) != spec["sha256"]:
        raise ValueError(f"Cached source checksum differs: {path}")
    return json.loads(blob)


def rounded(value):
    return round(float(value), DECIMALS)


def build(cache=CACHE, output=OUTPUT):
    countries = []
    for feature in source("countries", cache)["features"]:
        p = feature["properties"]
        if p["MIN_LABEL"] is None or p["LABEL_X"] is None:
            continue
        countries.append((p["MIN_LABEL"], p["LABELRANK"], p["NAME"], rounded(p["LABEL_X"]), rounded(p["LABEL_Y"]), p["MAX_LABEL"]))
    countries.sort()

    places = []
    for feature in source("places", cache)["features"]:
        p = feature["properties"]
        lon, lat = feature["geometry"]["coordinates"]
        capital = 1 if p["adm0cap"] else 0
        places.append((p["min_zoom"], -capital, -p["pop_max"], p["name"], rounded(lon), rounded(lat), capital))
    places.sort()

    payload = {
        "source": {
            "name": "Natural Earth: Admin 0 countries (1:50m label points) and populated places (1:10m)",
            "version": VERSION,
            "license": "Public domain",
            "license_url": "https://www.naturalearthdata.com/about/terms-of-use/",
            "files": {key: {"url": RAW + spec["file"], "sha256": spec["sha256"]} for key, spec in SOURCES.items()},
            "fields": {"countries": ["name", "lon", "lat", "min_zoom", "max_zoom"],
                       "places": ["name", "lon", "lat", "min_zoom", "capital"]},
        },
        # Each list is in labelling priority order: the first to fit is drawn.
        "countries": [[name, x, y, low, high] for low, _rank, name, x, y, high in countries],
        "places": [[name, x, y, low, capital] for low, _cap, _pop, name, x, y, capital in places],
    }
    output.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    return payload


if __name__ == "__main__":
    result = build()
    print(f"{len(result['countries'])} country labels and {len(result['places'])} places written to {OUTPUT.relative_to(ROOT)}")
