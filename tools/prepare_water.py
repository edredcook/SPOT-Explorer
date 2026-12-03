"""Prepare the lakes and rivers drawn on the site's maps, from Natural Earth.

Two levels of detail, so the world view stays light:
- web/assets/map_water.json: Natural Earth 1:50m lakes and rivers, simplified
  for whole-world and continent views. Loaded with the map.
- web/assets/water/<column>_<row>.json: Natural Earth 1:10m lakes and rivers
  for country and municipal views, in 30-degree squares. The map loads only
  the squares in view, and only once someone zooms in.

Each lake and river keeps Natural Earth's suggested zoom (min_zoom), so the map
adds smaller ones as you zoom in. Lake centre lines (the line a river is drawn
through a lake) are left out, as the lake itself is drawn. Exterior rings run
clockwise, as d3-geo expects. Coordinates are whole numbers of 1/10^decimals
degrees, each point stored as the change from the one before.

No statistical value is read or written. Downloads are pinned by SHA256 and
cached under ignored qa-artifacts/map-source. Run: python tools/prepare_water.py
"""
from __future__ import annotations

import hashlib
import json
import urllib.request
from pathlib import Path

from shapely.geometry import shape
from shapely.geometry.polygon import orient

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "web" / "assets"
CACHE = ROOT / "qa-artifacts" / "map-source"
VERSION = "5.1.1"
RAW = f"https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v{VERSION}/geojson/"
SOURCES = {
    "lakes_50m": {"file": "ne_50m_lakes.geojson",
                  "sha256": "d350b75978b26fe839b797c2c529b2fb8f47fb3983c03f4964e36d5df9378a52"},
    "rivers_50m": {"file": "ne_50m_rivers_lake_centerlines.geojson",
                   "sha256": "f286e0ce978fde999ca2d7a78c764be08542e19b63cded52b05c12d5173ccc51"},
    "lakes_10m": {"file": "ne_10m_lakes.geojson",
                  "sha256": "2d036f53dedec578001c5c30c2959ee7d4eebc1306900fa4367c49929ec8f2d9"},
    "rivers_10m": {"file": "ne_10m_rivers_lake_centerlines.geojson",
                   "sha256": "bb854a900ecbd3b408df46d5e16e3e0f974ba55993f9d8b5c26e855273c0905a"},
}
# (lakes, rivers, simplify tolerance in degrees, decimals kept)
TIERS = {"world": ("lakes_50m", "rivers_50m", 0.02, 2), "detail": ("lakes_10m", "rivers_10m", 0.002, 3)}
WORLD_FILE, DETAIL_DIR, CELL = "map_water.json", "water", 30
SKIP_RIVERS = {"Lake Centerline"}


def digest(blob):
    return hashlib.sha256(blob).hexdigest()


def source(key, cache=CACHE):
    spec = SOURCES[key]
    path = cache / spec["file"]
    if not path.exists():
        request = urllib.request.Request(RAW + spec["file"], headers={"User-Agent": "SPOT-explorer-map-preparation/1"})
        with urllib.request.urlopen(request, timeout=120) as response:
            blob = response.read()
        if digest(blob) != spec["sha256"]:
            raise ValueError(f"Unrecognised {key} source. Review a new version before changing the pinned hash.")
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(blob)
    blob = path.read_bytes()
    if digest(blob) != spec["sha256"]:
        raise ValueError(f"Cached source checksum differs: {path}")
    return json.loads(blob)


def encode(coordinates, decimals):
    """A line or ring as whole-number steps: x0, y0, dx1, dy1, ..."""
    scale = 10 ** decimals
    out, last = [], None
    for x, y, *_ in coordinates:
        point = (round(x * scale), round(y * scale))
        if point == last:
            continue
        out.extend(point if last is None else (point[0] - last[0], point[1] - last[1]))
        last = point
    return out


def polygons(geometry):
    if geometry.is_empty:
        return []
    if geometry.geom_type == "Polygon":
        return [geometry]
    if geometry.geom_type in ("MultiPolygon", "GeometryCollection"):
        return [g for g in geometry.geoms if g.geom_type == "Polygon" and not g.is_empty]
    return []


def lines(geometry):
    if geometry.is_empty:
        return []
    if geometry.geom_type == "LineString":
        return [geometry]
    if geometry.geom_type in ("MultiLineString", "GeometryCollection"):
        return [g for g in geometry.geoms if g.geom_type == "LineString" and not g.is_empty]
    return []


def lake_rows(collection, tolerance, decimals):
    rows = []
    for feature in collection["features"]:
        p, g = feature["properties"], feature["geometry"]
        if not g:
            continue
        geometry = shape(g)
        if not geometry.is_valid:
            geometry = geometry.buffer(0)
        parts = []
        for part in polygons(geometry.simplify(tolerance, preserve_topology=True)):
            # Clockwise outside, anticlockwise holes: d3-geo's winding.
            part = orient(part, sign=-1.0)
            rings = [encode(part.exterior.coords, decimals)] + [encode(r.coords, decimals) for r in part.interiors]
            rings = [r for r in rings if len(r) >= 8]
            if rings and len(rings[0]) >= 8:
                parts.append(rings)
        if parts:
            rows.append([float(p.get("min_zoom") or 0), p.get("name") or "", parts])
    rows.sort(key=lambda row: row[0])
    return rows


def river_rows(collection, tolerance, decimals):
    rows = []
    for feature in collection["features"]:
        p, g = feature["properties"], feature["geometry"]
        if not g or p.get("featurecla") in SKIP_RIVERS:
            continue
        parts = [encode(line.coords, decimals) for line in lines(shape(g).simplify(tolerance, preserve_topology=False))]
        parts = [part for part in parts if len(part) >= 4]
        if parts:
            rank = p.get("scalerank")
            rows.append([float(p.get("min_zoom") or 0), int(rank) if rank is not None else 10, p.get("name") or "", parts])
    rows.sort(key=lambda row: (row[0], row[1]))
    return rows


def cells_of(parts, decimals):
    """The CELL-degree squares a feature's box touches, as "column_row" keys."""
    scale, xs, ys = 10 ** decimals, [], []
    for flat in parts:
        x = y = 0
        for i in range(0, len(flat), 2):
            x += flat[i]; y += flat[i + 1]
            xs.append(x / scale); ys.append(y / scale)
    col = lambda v: max(0, min(360 // CELL - 1, int((v + 180) // CELL)))
    row = lambda v: max(0, min(180 // CELL - 1, int((v + 90) // CELL)))
    return [f"{c}_{r}" for c in range(col(min(xs)), col(max(xs)) + 1) for r in range(row(min(ys)), row(max(ys)) + 1)]


def provenance(keys, tolerance, decimals):
    return {
        "files": {key: {"url": RAW + SOURCES[key]["file"], "sha256": SOURCES[key]["sha256"]} for key in keys},
        "simplification": f"Shapely simplify, {tolerance} degree tolerance; lake centre lines left out",
        "scale": 10 ** decimals,
    }


def build(cache=CACHE, assets=ASSETS):
    lakes_key, rivers_key, tolerance, decimals = TIERS["world"]
    payload = {
        "source": {
            "name": "Natural Earth lakes and rivers (1:50m here; 1:10m in the detail cells)",
            "version": VERSION,
            "license": "Public domain",
            "license_url": "https://www.naturalearthdata.com/about/terms-of-use/",
            "encoding": "Whole numbers of 1/scale degrees; each line or ring is x0, y0 then the change to each next point",
            "fields": {"lakes": ["min_zoom", "name", "polygons[rings[]]"],
                       "rivers": ["min_zoom", "scalerank", "name", "lines[]"],
                       "detail lakes": ["id", "min_zoom", "name", "polygons[rings[]]"],
                       "detail rivers": ["id", "min_zoom", "scalerank", "name", "lines[]"]},
            "world": provenance((lakes_key, rivers_key), tolerance, decimals),
        },
        "scale": 10 ** decimals,
        # Both lists rise in suggested zoom, so the map stops at the first beyond its zoom.
        "lakes": lake_rows(source(lakes_key, cache), tolerance, decimals),
        "rivers": river_rows(source(rivers_key, cache), tolerance, decimals),
    }

    # The detail: one file per CELL-degree square, holding every lake and
    # river whose box touches it (whole, never cut, so a lake has no seam).
    # A feature in several squares keeps one id, so the map draws it once.
    lakes_key, rivers_key, tolerance, decimals = TIERS["detail"]
    lakes = lake_rows(source(lakes_key, cache), tolerance, decimals)
    rivers = river_rows(source(rivers_key, cache), tolerance, decimals)
    cells = {}
    for i, row in enumerate(lakes):
        for key in cells_of([ring for part in row[2] for ring in part[:1]], decimals):
            cells.setdefault(key, {"lakes": [], "rivers": []})["lakes"].append([i, *row])
    for i, row in enumerate(rivers):
        for key in cells_of(row[3], decimals):
            cells.setdefault(key, {"lakes": [], "rivers": []})["rivers"].append([i, *row])
    folder = assets / DETAIL_DIR
    folder.mkdir(parents=True, exist_ok=True)
    for old in folder.glob("*.json"):
        old.unlink()
    for key, cell in sorted(cells.items()):
        (folder / f"{key}.json").write_text(json.dumps(cell, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    payload["source"]["detail"] = provenance((lakes_key, rivers_key), tolerance, decimals)
    payload["detail"] = {"path": DETAIL_DIR + "/", "cell": CELL, "scale": 10 ** decimals, "cells": sorted(cells),
                         "lakes": len(lakes), "rivers": len(rivers)}
    (assets / WORLD_FILE).write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    return payload


if __name__ == "__main__":
    result = build()
    folder = ASSETS / DETAIL_DIR
    detail = sum(f.stat().st_size for f in folder.glob("*.json"))
    print(f"{len(result['lakes'])} lakes and {len(result['rivers'])} rivers written to web/assets/{WORLD_FILE} "
          f"({(ASSETS / WORLD_FILE).stat().st_size:,} bytes); detail: {result['detail']['lakes']} lakes and "
          f"{result['detail']['rivers']} rivers in {len(result['detail']['cells'])} files under web/assets/{DETAIL_DIR}/ ({detail:,} bytes)")
