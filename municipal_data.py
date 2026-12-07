"""Lazy access to prepared, unchanged municipal SPOT output summaries.

An optional build-time index reads just the selected metric. It retains one
country's metadata and one metric; the original verified country files remain
the fallback when no index was prepared. No workbook is read at request time.
Released 25th and 75th percentiles, when prepared, sit beside the partitions
in data/municipal_quartiles: one ZIP per country, one JSON member per metric.
"""
from __future__ import annotations

import gzip
import hashlib
import io
import json
from pathlib import Path
import sqlite3
import threading
import zipfile
from contextlib import closing

BASE = Path(__file__).resolve().parent
EMPTY_AREA_ID = '__no_admin_1__'
DISPLAY_STATISTICS = ('Mean', 'Median')
INDEX_SCHEMA = 'spot-municipal-index/v1'
QUARTILE_SCHEMA = 'spot-municipal-quartiles/v1'
DEFAULT_INDEX = BASE / '.runtime' / 'municipal_values' / 'results.sqlite'


class MunicipalDataError(RuntimeError):
    """Prepared files are incomplete, corrupted or have an unsupported schema."""


class MunicipalStore:
    def __init__(self, root: str | Path | None = None, *, cache_countries=1, index_path=None, quartile_root=None):
        if cache_countries != 1:
            raise ValueError('This store retains one country to bound memory.')
        self.root = Path(root) if root else BASE / 'data' / 'municipal'
        self._lock = threading.RLock()
        self._manifest = None
        self._country = None
        self._country_id = None
        self.index_path = Path(index_path) if index_path is not None else (DEFAULT_INDEX if root is None else self.root / '.numeric-index.sqlite')
        self._index_checked = False
        self._has_metric_index = False
        self._metric_cache = None
        self.quartile_root = Path(quartile_root) if quartile_root is not None else self.root.parent / 'municipal_quartiles'
        self._quartile_manifest = None
        self._quartile_country = None

    @property
    def available(self):
        return (self.root / 'manifest.json').is_file()

    def _index(self):
        if self._manifest is None:
            if not self.available:
                raise FileNotFoundError('Municipal data has not been prepared.')
            data = json.loads((self.root / 'manifest.json').read_bytes())
            if data.get('schema') != 'spot-municipal/v1':
                raise MunicipalDataError('Unsupported municipal dataset schema.')
            self._manifest = data
        return self._manifest

    def _index_query(self, sql, parameters=()):
        try:
            with closing(sqlite3.connect(self.index_path.resolve().as_uri() + '?mode=ro', uri=True)) as connection:
                connection.execute('PRAGMA query_only=ON')
                return connection.execute(sql, parameters).fetchone()
        except sqlite3.Error as exc:
            raise MunicipalDataError('Municipal metric index is unreadable.') from exc

    def _indexed(self):
        if not self._index_checked:
            self._index()
            if self.index_path.is_file():
                row = self._index_query('SELECT schema, source_manifest_sha256, complete FROM index_info')
                digest = hashlib.sha256((self.root / 'manifest.json').read_bytes()).hexdigest()
                if row != (INDEX_SCHEMA, digest, 1):
                    raise MunicipalDataError('Municipal metric index does not match the current release.')
                self._has_metric_index = True
            self._index_checked = True
        return self._has_metric_index

    @staticmethod
    def _decode_index_blob(record):
        if record is None:
            raise MunicipalDataError('Municipal metric index is incomplete.')
        blob, digest, expected = record
        if (not isinstance(expected, int) or not 0 < expected <= 128 * 1024 * 1024 or
                hashlib.sha256(blob).hexdigest() != digest):
            raise MunicipalDataError('Municipal metric index checksum failed.')
        try:
            with gzip.GzipFile(fileobj=io.BytesIO(blob)) as stream:
                raw = stream.read(expected + 1)
            if len(raw) != expected:
                raise MunicipalDataError('Municipal metric index length failed.')
            return json.loads(raw)
        except (OSError, EOFError, ValueError) as exc:
            raise MunicipalDataError('Municipal metric index data is invalid.') from exc

    def _indexed_country(self, country_id):
        entry = next(row for row in self._index()['countries'] if row['id'] == country_id)
        if self._country_id != country_id:
            self._country = None
            self._country_id = None
            self._metric_cache = None
            rows = self._decode_index_blob(self._index_query(
                'SELECT payload, sha256, json_bytes FROM countries WHERE country_id=?', (country_id,)))
            if not isinstance(rows, list) or len(rows) != entry['units'] or len({row['id'] for row in rows}) != entry['units']:
                raise MunicipalDataError('Municipal metric index country registry failed.')
            self._country = {'rows': rows}
            self._country_id = country_id
        return self._country, entry

    def _indexed_metric(self, country_id, metric):
        if self._metric_cache is None or self._metric_cache[0] != metric:
            values = self._decode_index_blob(self._index_query(
                'SELECT payload, sha256, json_bytes FROM metric_values WHERE country_id=? AND metric_id=?', (country_id, metric)))
            if not isinstance(values, list) or len(values) != len(self._country['rows']) or any(not isinstance(value, list) or len(value) != 4 for value in values):
                raise MunicipalDataError('Municipal metric index summary dimensions failed.')
            self._metric_cache = (metric, values)
        return self._metric_cache[1]

    def _quartile_index(self):
        """The quartile manifest, or None when quartiles were not prepared."""
        if self._quartile_manifest is None:
            path = self.quartile_root / 'manifest.json'
            if not path.is_file():
                self._quartile_manifest = False
            else:
                data = json.loads(path.read_bytes())
                base = hashlib.sha256((self.root / 'manifest.json').read_bytes()).hexdigest()
                if (data.get('schema') != QUARTILE_SCHEMA or data.get('base_manifest_sha256') != base or
                        data.get('metric_ids') != self._index()['metric_ids']):
                    raise MunicipalDataError('Municipal quartiles do not match the current release.')
                self._quartile_manifest = data
        return self._quartile_manifest or None

    def _quartiles(self, country_id, metrics, ids):
        """Released 25th/75th percentiles per metric, in partition row order, or None."""
        index = self._quartile_index()
        if index is None:
            return None
        if self._quartile_country is None or self._quartile_country[0] != country_id:
            self._quartile_country = None
            entry = next((row for row in index['countries'] if row['id'] == country_id), None)
            if entry is None or Path(entry['file']).name != entry['file']:
                raise MunicipalDataError('Municipal quartiles lack this country.')
            blob = (self.quartile_root / entry['file']).read_bytes()
            if hashlib.sha256(blob).hexdigest() != entry['sha256']:
                raise MunicipalDataError('Municipal quartile checksum failed.')
            try:
                archive = zipfile.ZipFile(io.BytesIO(blob))
                if json.loads(archive.read('ids.json')) != ids:
                    raise MunicipalDataError('Municipal quartile units differ from the partitions.')
            except (zipfile.BadZipFile, KeyError, ValueError) as exc:
                raise MunicipalDataError('Municipal quartile data is invalid.') from exc
            self._quartile_country = (country_id, archive)
        archive, result = self._quartile_country[1], {}
        for metric in metrics:
            try:
                value = json.loads(archive.read(metric + '.json'))
            except (zipfile.BadZipFile, KeyError, ValueError) as exc:
                raise MunicipalDataError('Municipal quartile data is invalid.') from exc
            if not isinstance(value, dict) or any(len(value.get(key) or []) != len(ids) for key in ('q1', 'q3')):
                raise MunicipalDataError('Municipal quartile dimensions failed.')
            result[metric] = value
        return result

    def metadata(self):
        with self._lock:
            if not self.available:
                return {'available': False, 'message': 'Municipal data has not been prepared.'}
            source = self._index()
            released = source.get('source_statistics', source['statistics'])
            quartiles = self._quartile_index()
            prepared = set(source['statistics']) | set(quartiles['statistics'] if quartiles else ())
            return {'available': True, 'schema': source['schema'], 'release': source['release'],
                    'statistics': list(DISPLAY_STATISTICS),
                    'prepared_statistics': [s for s in released if s in prepared],
                    'source_statistics': released,
                    'metrics': source['metrics'], 'countries': source['countries'],
                    'unit_count': source['unit_count'], 'no_modelled_population_unit_count': source['no_modelled_population_unit_count'],
                    'empty_area_id': EMPTY_AREA_ID, 'sources': source['sources'],
                    'notes': source.get('notes', [])}

    def _load(self, country_id):
        index = self._index()
        countries = {row['id']: row for row in index['countries']}
        if country_id not in countries:
            raise KeyError('Select a recognised country or territory.')
        entry = countries[country_id]
        if self._country_id == country_id:
            return self._country, entry
        # Release the previous country's object before allocating its replacement.
        self._country = None
        self._country_id = None
        filename = entry['file']
        if Path(filename).name != filename:
            raise MunicipalDataError('Invalid municipal country filename.')
        blob = (self.root / filename).read_bytes()
        if hashlib.sha256(blob).hexdigest() != entry['sha256']:
            raise MunicipalDataError('Municipal country checksum failed.')
        expected = entry['json_bytes']
        if not isinstance(expected, int) or not 0 < expected <= 128 * 1024 * 1024:
            raise MunicipalDataError('Invalid municipal country size.')
        with gzip.GzipFile(fileobj=io.BytesIO(blob)) as stream:
            raw = stream.read(expected + 1)
        if len(raw) != expected:
            raise MunicipalDataError('Municipal country length failed.')
        data = json.loads(raw)
        if (data.get('schema') != index['schema'] or data.get('country_id') != country_id or
                data.get('metric_ids') != index['metric_ids'] or data.get('statistics') != index['statistics'] or
                len(data.get('rows', [])) != entry['units']):
            raise MunicipalDataError('Municipal country schema failed.')
        self._country, self._country_id = data, country_id
        return data, entry

    def _select(self, country_id, metric_ids, statistic, area):
        if statistic not in DISPLAY_STATISTICS:
            raise ValueError('Select Mean or Median for municipal results.')
        index = self._index()
        entries = {row['id']: row for row in index['countries']}
        if country_id not in entries:
            raise KeyError('Select a recognised country or territory.')
        entry = entries[country_id]
        selected = index['metric_ids'] if metric_ids is None else [metric_ids] if isinstance(metric_ids, str) else list(metric_ids)
        if not selected or len(selected) != len(set(selected)):
            raise ValueError('Select recognised municipal metrics once each.')
        if any(metric not in index['metric_ids'] for metric in selected):
            raise KeyError('Select a recognised municipal output metric.')
        areas = {row['id'] for row in entry['areas']}
        if area is not None and area not in areas:
            raise ValueError('Select a native area from the chosen country.')
        if self._indexed():
            metadata, entry = self._indexed_country(country_id)
            columns = [self._indexed_metric(country_id, metric) for metric in selected]
            data = {'rows': [{**row, 'values': [column[i] for column in columns]}
                             for i, row in enumerate(metadata['rows'])]}
            positions = list(zip(selected, range(len(selected))))
        else:
            data, entry = self._load(country_id)
            positions = [(metric, data['metric_ids'].index(metric)) for metric in selected]
        return data, entry, positions

    @staticmethod
    def _matches(row, area):
        return area is None or (row['admin_names'][0] or EMPTY_AREA_ID) == area

    @staticmethod
    def _expand(row, positions, statistic, quartiles=None, position_in_country=None):
        values = {}
        for metric, position in positions:
            mean, median, low, high = row['values'][position]
            values[metric] = {'value': mean if statistic == 'Mean' else median,
                              'mean': mean, 'median': median, 'low': low, 'high': high}
            if quartiles is not None:
                values[metric]['q1'] = quartiles[metric]['q1'][position_in_country]
                values[metric]['q3'] = quartiles[metric]['q3'][position_in_country]
        return {'id': row['id'], 'name': row['name'], 'population': row['population'],
                'admin_names': list(row['admin_names']), 'rural_share': row['rural_share'],
                'urban_class_1': row['urban_class_1'], 'urban_class_2': row['urban_class_2'],
                'status': row['status'], 'values': values}

    def country(self, country_id, metric_ids=None, statistic='Mean', area=None):
        with self._lock:
            data, entry, positions = self._select(country_id, metric_ids, statistic, area)
            index = self._index()
            selected = {metric for metric, _ in positions}
            quartiles = self._quartiles(country_id, [metric for metric, _ in positions], [row['id'] for row in data['rows']])
            rows = [self._expand(row, positions, statistic, quartiles, i)
                    for i, row in enumerate(data['rows']) if self._matches(row, area)]
            return {'release': index['release'], 'country_id': country_id, 'country': {'id': country_id, 'name': entry['name']},
                    'area': area, 'statistic': statistic, 'metrics': [metric for metric in index['metrics'] if metric['id'] in selected],
                    'unit_count': len(rows), 'total_units': entry['units'], 'rows': rows}

    def _world_rows(self):
        """Every country's unit IDs and populations, in partition order: {country: (ids, populations)}.

        Kept after the first call (about 50,000 short rows), so a world map's
        values need only each country's one metric blob.
        """
        if getattr(self, '_world', None) is None:
            world = {}
            for entry in self._index()['countries']:
                if self._indexed():
                    rows = self._decode_index_blob(self._index_query(
                        'SELECT payload, sha256, json_bytes FROM countries WHERE country_id=?', (entry['id'],)))
                else:
                    rows = self._load(entry['id'])[0]['rows']
                world[entry['id']] = ([row['id'] for row in rows], [row['population'] for row in rows])
            self._world = world
        return self._world

    def world_population(self):
        """{unit ID: modelled population} for every municipality."""
        with self._lock:
            return {native_id: population for ids, populations in self._world_rows().values()
                    for native_id, population in zip(ids, populations)}

    def world_means(self, metric):
        """{unit ID: released mean} of one metric for every municipality, for whole-world maps."""
        with self._lock:
            index = self._index()
            if metric not in index['metric_ids']:
                raise KeyError('Select a recognised municipal output metric.')
            world, out = self._world_rows(), {}
            if self._indexed():
                try:
                    with closing(sqlite3.connect(self.index_path.resolve().as_uri() + '?mode=ro', uri=True)) as connection:
                        connection.execute('PRAGMA query_only=ON')
                        records = connection.execute('SELECT country_id, payload, sha256, json_bytes FROM metric_values WHERE metric_id=?', (metric,)).fetchall()
                except sqlite3.Error as exc:
                    raise MunicipalDataError('Municipal metric index is unreadable.') from exc
                if len(records) != len(world):
                    raise MunicipalDataError('Municipal metric index is incomplete.')
                for country_id, *record in records:
                    values = self._decode_index_blob(record)
                    ids = world.get(country_id, ([], []))[0]
                    if len(values) != len(ids):
                        raise MunicipalDataError('Municipal metric index summary dimensions failed.')
                    out.update(zip(ids, (value[0] for value in values)))
            else:
                position = index['metric_ids'].index(metric)
                for country_id in world:
                    data, _ = self._load(country_id)
                    out.update((row['id'], row['values'][position][0]) for row in data['rows'])
            return out

    def names(self, country_id):
        """Native IDs, names and first-level areas, without the cached country.

        Used to build the site-wide place search once. Values are not read.
        """
        with self._lock:
            entry = next((row for row in self._index()['countries'] if row['id'] == country_id), None)
            if entry is None:
                raise KeyError('Select a recognised country or territory.')
            if self._indexed():
                rows = self._decode_index_blob(self._index_query(
                    'SELECT payload, sha256, json_bytes FROM countries WHERE country_id=?', (country_id,)))
            else:
                blob = (self.root / entry['file']).read_bytes()
                if hashlib.sha256(blob).hexdigest() != entry['sha256']:
                    raise MunicipalDataError('Municipal country checksum failed.')
                rows = json.loads(gzip.decompress(blob))['rows']
            return [{'id': row['id'], 'name': row['name'], 'admin_names': list(row['admin_names'])}
                    for row in rows]

    def members(self, country_id, area=None):
        with self._lock:
            data, entry, _ = self._select(country_id, ['plas_em'], 'Mean', area)
            return frozenset(row['id'] for row in data['rows'] if self._matches(row, area))

    def profile(self, unit_id, statistic='Mean'):
        if not isinstance(unit_id, str) or not unit_id:
            raise KeyError('Select a recognised municipal reporting unit.')
        # The preparation script checks this native prefix against every source
        # country ID. It selects the file; exact membership is checked below.
        country_id = unit_id.split('.', 1)[0]
        with self._lock:
            if statistic not in DISPLAY_STATISTICS:
                raise ValueError('Select Mean or Median for municipal results.')
            if country_id not in {row['id'] for row in self._index()['countries']}:
                raise KeyError('Select a recognised municipal reporting unit.')
            if self._indexed():
                data, _ = self._indexed_country(country_id)
                position = next((i for i, row in enumerate(data['rows']) if row['id'] == unit_id), None)
                if position is None:
                    raise KeyError('Select a recognised municipal reporting unit.')
                metrics = self._index()['metric_ids']
                row = {**data['rows'][position], 'values': [self._indexed_metric(country_id, metric)[position] for metric in metrics]}
                return {'release': self._index()['release'], 'country_id': country_id,
                        'statistic': statistic, 'metrics': self._index()['metrics'],
                        'row': self._expand(row, list(zip(metrics, range(len(metrics)))), statistic)}
            data, entry, positions = self._select(country_id, None, statistic, None)
            row = next((row for row in data['rows'] if row['id'] == unit_id), None)
            if row is None:
                raise KeyError('Select a recognised municipal reporting unit.')
            return {'release': self._index()['release'], 'country_id': country_id,
                    'statistic': statistic, 'metrics': self._index()['metrics'],
                    'row': self._expand(row, positions, statistic)}
