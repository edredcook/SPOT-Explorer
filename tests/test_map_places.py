"""The map's place names: shape, provenance and labelling order."""
import json
import math
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import prepare_places  # noqa: E402

PLACES = json.loads((ROOT / "web" / "assets" / "map_places.json").read_text(encoding="utf-8"))


class MapPlaceChecks(unittest.TestCase):
    def test_provenance_matches_the_pinned_sources(self):
        source = PLACES["source"]
        self.assertEqual(source["version"], prepare_places.VERSION)
        self.assertEqual(source["license"], "Public domain")
        for key, spec in prepare_places.SOURCES.items():
            self.assertEqual(source["files"][key]["sha256"], spec["sha256"])
            self.assertTrue(source["files"][key]["url"].endswith(spec["file"]))

    def test_every_label_has_a_name_and_a_point_on_the_map(self):
        for kind, expected in (("countries", 242), ("places", 7342)):
            rows = PLACES[kind]
            self.assertEqual(len(rows), expected)
            for name, lon, lat, low, extra in rows:
                self.assertTrue(name.strip(), kind)
                self.assertTrue(-180 <= lon <= 180 and -90 <= lat <= 90, (kind, name))
                self.assertTrue(math.isfinite(low) and 0 <= low <= 12, (kind, name))
                if kind == "places":
                    self.assertIn(extra, (0, 1))
                else:
                    self.assertGreaterEqual(extra, low, name)

    def test_labels_come_in_priority_order(self):
        # The map stops reading places at the first one beyond the zoom, so
        # the list must rise in suggested zoom, capitals first within a zoom.
        zooms = [row[3] for row in PLACES["places"]]
        self.assertEqual(zooms, sorted(zooms))
        self.assertEqual([row[3] for row in PLACES["countries"]], sorted(row[3] for row in PLACES["countries"]))
        first = {}
        for name, _lon, _lat, low, capital in PLACES["places"]:
            first.setdefault(low, capital)
        self.assertEqual(first[min(first)], 1)

    def test_well_known_places_are_where_they_should_be(self):
        places = {row[0]: row for row in PLACES["places"]}
        for name, lon, lat in (("Riyadh", 46.72, 24.63), ("Doha", 51.53, 25.29), ("Surat", 72.84, 21.20)):
            self.assertAlmostEqual(places[name][1], lon, delta=.05)
            self.assertAlmostEqual(places[name][2], lat, delta=.05)
        self.assertEqual(places["Doha"][4], 1)


if __name__ == "__main__":
    unittest.main()
