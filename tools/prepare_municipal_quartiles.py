"""Add the released 25th and 75th percentiles to the municipal extract.

The verified municipal partitions in data/municipal carry the mean, median,
5th and 95th percentiles only. This reads the same released workbook and
writes the lower and upper quartiles beside them, in data/municipal_quartiles:
one ZIP per country with one small JSON member per metric, so the site reads
a single metric without loading a whole country.

Every mean, median, 5th and 95th value read from the workbook must equal the
existing partitions exactly, so the quartiles are bound to the same release.
The workbook (about 750 MB) must stay outside the repository.

  python tools/prepare_municipal_quartiles.py --download WORKDIR
  python tools/prepare_municipal_quartiles.py --source PATH/TO/SPOT_MFA_Municipal_results_V1.4.1-G-0426_2000i.xlsx

Needs lxml (pip install lxml). --download fetches only the workbook member
from the released Zenodo archive with bounded byte ranges.
"""
from __future__ import annotations

import argparse
from collections import deque
from concurrent.futures import ThreadPoolExecutor
import gzip
import hashlib
from io import BytesIO
import json
import os
from pathlib import Path
import struct
import sys
import time
import urllib.request
import zipfile
import zlib

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from prepare_municipal import SOURCE_STATISTICS, STATISTICS, checksum, encode, numeric, parts, shared_strings, sheet_rows  # noqa: E402

SCHEMA = 'spot-municipal-quartiles/v1'
QUARTILES = ['Lower quartile', 'Upper quartile']
SOURCE_URL = 'https://zenodo.org/api/records/22231994/files/MFA_V1.4.1-G-0426.zip/content'
ARCHIVE_BYTES = 1413209305
MEMBER_SUFFIX = '04-MFA/outputs/SPOT_MFA_Municipal_results_V1.4.1-G-0426_2000i.xlsx'
BLOCK = 8 * 1024 * 1024
# Fixed member dates keep the ZIP bytes independent of build time.
ZIP_DATE = (2020, 1, 1, 0, 0, 0)


def released_source(data_root):
    manifest = json.loads((data_root / 'manifest.json').read_bytes())
    source = manifest['sources'][0]
    if not source['file'].endswith(Path(MEMBER_SUFFIX).name):
        raise ValueError('The municipal manifest does not name the released results workbook.')
    return source


def remote_range(start, end):
    request = urllib.request.Request(SOURCE_URL, headers={'User-Agent': 'SPOT-Explorer-municipal-preparation',
                                    'Accept': '*/*', 'Range': f'bytes={start}-{end}'})
    response = urllib.request.urlopen(request, timeout=90)
    if response.status != 206 or response.headers.get('Content-Range') != f'bytes {start}-{end}/{ARCHIVE_BYTES}':
        response.close()
        raise RuntimeError('The release server did not honour the bounded byte range.')
    return response


def download(directory, expected):
    """Fetch only the results workbook member, then check its length and SHA-256."""
    directory = Path(directory)
    directory.mkdir(parents=True, exist_ok=True)
    target = directory / Path(MEMBER_SUFFIX).name
    if target.is_file() and target.stat().st_size == expected['bytes'] and checksum(target) == expected['sha256']:
        return target
    tail_start = ARCHIVE_BYTES - 262144
    with remote_range(tail_start, ARCHIVE_BYTES - 1) as response:
        tail = response.read(262145)
    with zipfile.ZipFile(BytesIO(tail)) as archive:
        matches = [info for info in archive.infolist() if info.filename.endswith(MEMBER_SUFFIX)]
    if len(matches) != 1 or matches[0].file_size != expected['bytes'] or matches[0].compress_type not in (0, 8):
        raise RuntimeError('The released workbook member metadata differs from the municipal manifest.')
    member = matches[0]
    offset = member.header_offset + tail_start
    with remote_range(offset, offset + 29) as response:
        header = response.read(30)
    if header[:4] != b'PK\x03\x04':
        raise RuntimeError('The released member ZIP header could not be verified.')
    name_length, extra_length = struct.unpack_from('<HH', header, 26)
    data_start, size = offset + 30 + name_length + extra_length, member.compress_size

    def block(position):
        length = min(BLOCK, size - position)
        for attempt in range(5):
            try:
                with remote_range(data_start + position, data_start + position + length - 1) as response:
                    chunk = response.read(length + 1)
                if len(chunk) != length:
                    raise RuntimeError('A released workbook block is incomplete.')
                return chunk
            except Exception:
                if attempt == 4:
                    raise
                print(f'Retrying block {position} (attempt {attempt + 2}/5)', flush=True)
                time.sleep(min(2 ** attempt, 8))

    partial = target.with_suffix('.xlsx.part')
    decoder = zlib.decompressobj(-15) if member.compress_type == 8 else None
    digest, crc, written, received, started = hashlib.sha256(), 0, 0, 0, time.monotonic()
    try:
        with partial.open('wb') as output, ThreadPoolExecutor(max_workers=4) as executor:
            pending, next_position = deque(), 0
            while next_position < size and len(pending) < 4:
                pending.append(executor.submit(block, next_position))
                next_position += BLOCK
            while pending:
                compressed = pending.popleft().result()
                if next_position < size:
                    pending.append(executor.submit(block, next_position))
                    next_position += BLOCK
                received += len(compressed)
                raw = decoder.decompress(compressed) if decoder else compressed
                output.write(raw)
                digest.update(raw)
                crc = zlib.crc32(raw, crc)
                written += len(raw)
                print(f'Workbook {received / size:.0%}; {time.monotonic() - started:.0f}s', flush=True)
            if decoder:
                final = decoder.flush()
                output.write(final)
                digest.update(final)
                crc = zlib.crc32(final, crc)
                written += len(final)
        if (written != expected['bytes'] or crc & 0xffffffff != member.CRC or
                (decoder and not decoder.eof) or digest.hexdigest() != expected['sha256']):
            raise RuntimeError('The downloaded workbook failed its length, CRC or SHA-256 check.')
        os.replace(partial, target)
        return target
    except BaseException:
        partial.unlink(missing_ok=True)
        raise


def load_partition(data_root, entry, metric_ids):
    blob = (data_root / entry['file']).read_bytes()
    if hashlib.sha256(blob).hexdigest() != entry['sha256']:
        raise ValueError('Municipal country checksum failed: ' + entry['id'])
    data = json.loads(gzip.decompress(blob))
    if data['metric_ids'] != metric_ids or data['statistics'] != STATISTICS or len(data['rows']) != entry['units']:
        raise ValueError('Municipal country schema differs: ' + entry['id'])
    return data['rows']


def write_country(output, country_id, rows, quartiles, metric_ids):
    """One deflated JSON member per metric: {"q1": [...], "q3": [...]} in partition row order."""
    memory = BytesIO()
    members = [('ids.json', [row['id'] for row in rows])]
    members += [(metric + '.json', {'q1': [unit[position][0] for unit in quartiles],
                                    'q3': [unit[position][1] for unit in quartiles]})
                for position, metric in enumerate(metric_ids)]
    json_bytes = 0
    with zipfile.ZipFile(memory, 'w') as archive:
        for name, value in members:
            raw = encode(value)
            json_bytes += len(raw)
            info = zipfile.ZipInfo(name, ZIP_DATE)
            info.compress_type, info.external_attr = zipfile.ZIP_DEFLATED, 0o644 << 16
            archive.writestr(info, raw, compresslevel=9)
    blob = memory.getvalue()
    filename = country_id + '.zip'
    temporary = output / (filename + '.tmp')
    temporary.write_bytes(blob)
    temporary.replace(output / filename)
    return {'id': country_id, 'units': len(rows), 'file': filename, 'bytes': len(blob),
            'json_bytes': json_bytes, 'sha256': hashlib.sha256(blob).hexdigest()}


def prepare(source, data_root, output):
    started = time.monotonic()
    data_root, output = Path(data_root), Path(output)
    manifest_bytes = (data_root / 'manifest.json').read_bytes()
    manifest = json.loads(manifest_bytes)
    expected = released_source(data_root)
    source = Path(source)
    if source.stat().st_size != expected['bytes'] or checksum(source) != expected['sha256']:
        raise ValueError('This workbook is not the released file the municipal partitions came from.')
    metric_ids, entries = manifest['metric_ids'], {row['id']: row for row in manifest['countries']}
    output.mkdir(parents=True, exist_ok=True)
    countries, compared, seen_countries = [], 0, set()
    state = {'iso': None, 'rows': None, 'where': None, 'quartiles': None, 'stats': None}

    def finish_country():
        if state['iso'] is None:
            return
        if any(found != set(SOURCE_STATISTICS) for found in state['stats']):
            raise ValueError('A municipal unit lacks the six released summary statistics: ' + state['iso'])
        countries.append(write_country(output, state['iso'], state['rows'], state['quartiles'], metric_ids))

    with zipfile.ZipFile(source) as archive:
        sheets = parts(archive)
        strings = shared_strings(archive)
        print('Workbook strings ready', round(time.monotonic() - started, 1), 'seconds', flush=True)
        for row_number, values in sheet_rows(archive, sheets['Outputs'], strings):
            if row_number == 1:
                metric_columns = [(col, value) for col, value in values.items() if col not in set('ABCDEFGHIJKLMN')]
                if [metric for _, metric in metric_columns] != metric_ids:
                    raise ValueError('Workbook output fields differ from the municipal partitions.')
                continue
            uid, iso, statistic = values.get('J'), values.get('C'), values.get('A')
            if statistic not in SOURCE_STATISTICS:
                raise ValueError('Unexpected source summary statistic.')
            if iso != state['iso']:
                finish_country()
                if iso in seen_countries or iso not in entries:
                    raise ValueError('Country rows are not contiguous or not in the partitions: ' + str(iso))
                seen_countries.add(iso)
                rows = load_partition(data_root, entries[iso], metric_ids)
                state.update(iso=iso, rows=rows, where={row['id']: i for i, row in enumerate(rows)},
                             quartiles=[[[None, None] for _ in metric_ids] for _ in rows],
                             stats=[set() for _ in rows])
            position = state['where'].get(uid)
            if position is None:
                raise ValueError('Workbook unit is not in the partitions: ' + str(uid))
            if statistic in state['stats'][position]:
                raise ValueError('Duplicate municipal summary statistic.')
            state['stats'][position].add(statistic)
            partition = state['rows'][position]['values']
            for index, (col, _) in enumerate(metric_columns):
                value = numeric(values.get(col))
                if statistic in QUARTILES:
                    state['quartiles'][position][index][QUARTILES.index(statistic)] = value
                elif partition[index][STATISTICS.index(statistic)] != value:
                    raise ValueError(f'Workbook {statistic} differs from the partitions at {col}{row_number}.')
                else:
                    compared += 1
            if row_number % 60000 == 0:
                print('Output rows:', row_number, 'seconds:', round(time.monotonic() - started, 1), flush=True)
        finish_country()
    if seen_countries != set(entries) or sum(c['units'] for c in countries) != manifest['unit_count']:
        raise ValueError('Municipal quartile coverage check failed.')
    result = {'schema': SCHEMA, 'release': manifest['release'], 'statistics': QUARTILES,
              'base_manifest_sha256': hashlib.sha256(manifest_bytes).hexdigest(), 'metric_ids': metric_ids,
              'source': {**expected, 'checked_statistics': STATISTICS, 'checked_values': compared},
              'unit_count': manifest['unit_count'], 'countries': countries,
              'notes': ['Released 25th and 75th percentiles of each municipal output; nulls are preserved.',
                        'Each country file holds one JSON member per metric, in the same unit order as data/municipal.']}
    temporary = output / 'manifest.json.tmp'
    temporary.write_bytes(encode(result))
    temporary.replace(output / 'manifest.json')
    summary = {'countries': len(countries), 'units': result['unit_count'], 'checked_values': compared,
               'zip_bytes': sum(c['bytes'] for c in countries), 'seconds': round(time.monotonic() - started, 1)}
    print('DONE', json.dumps(summary), flush=True)
    return summary


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    where = parser.add_mutually_exclusive_group(required=True)
    where.add_argument('--source', type=Path, help='The released municipal results workbook.')
    where.add_argument('--download', type=Path, metavar='WORKDIR', help='Fetch the workbook from Zenodo into WORKDIR.')
    parser.add_argument('--data-root', type=Path, default=ROOT / 'data/municipal')
    parser.add_argument('--output-dir', type=Path, default=ROOT / 'data/municipal_quartiles')
    args = parser.parse_args()
    workbook = args.source or download(args.download, released_source(args.data_root))
    prepare(workbook, args.data_root, args.output_dir)
