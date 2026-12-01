"""The quartile extraction tool, on a small synthetic copy of the released workbook."""
from __future__ import annotations

import gzip
import hashlib
import importlib.util
import json
from pathlib import Path
import shutil
import sys
import tempfile
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from municipal_data import MunicipalStore

ORDER = ['Mean', '5th percentile', 'Lower quartile', 'Median', 'Upper quartile', '95th percentile']
SLOT = {'Mean': 0, 'Median': 1, '5th percentile': 2, '95th percentile': 3}


def column(index):
    name, index = '', index + 1
    while index:
        index, rest = divmod(index - 1, 26)
        name = chr(65 + rest) + name
    return name


def cell(col, row, value):
    if value is None:
        return ''
    if isinstance(value, str):
        return f'<c r="{col}{row}" t="inlineStr"><is><t>{value}</t></is></c>'
    return f'<c r="{col}{row}"><v>{float(value)!r}</v></c>'


@unittest.skipUnless(importlib.util.find_spec('lxml') and (ROOT / 'data/municipal/manifest.json').is_file(),
                     'lxml or the municipal partitions are not available')
class QuartileToolTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.out = Path(self.temp.name)
        released = json.loads((ROOT / 'data/municipal/manifest.json').read_bytes())
        self.data = self.out / 'municipal'
        self.data.mkdir()
        entries = [row for row in released['countries'] if row['id'] in ('ABW', 'AIA')]
        metric_ids, lines, number, self.expected = released['metric_ids'], [], 1, {}
        metric_cols = [column(14 + i) for i in range(len(metric_ids))]
        lines.append('<row r="1">' + ''.join(cell(c, 1, m) for c, m in zip(metric_cols, metric_ids)) + '</row>')
        for entry in entries:
            shutil.copy(ROOT / 'data/municipal' / entry['file'], self.data / entry['file'])
            for unit in json.loads(gzip.decompress((self.data / entry['file']).read_bytes()))['rows']:
                for statistic in ORDER:
                    number += 1
                    values = []
                    for k, summary in enumerate(unit['values']):
                        if statistic in SLOT:
                            values.append(summary[SLOT[statistic]])
                        else:
                            value = None if summary[0] is None else summary[0] * (.8 if statistic == 'Lower quartile' else 1.2) + k
                            values.append(value)
                            self.expected[(entry['id'], metric_ids[k], statistic)] = value
                    lines.append(f'<row r="{number}">' + cell('A', number, statistic) + cell('C', number, entry['id']) +
                                 cell('J', number, unit['id']) + ''.join(cell(c, number, v) for c, v in zip(metric_cols, values)) + '</row>')
        main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
        self.workbook = self.out / 'SPOT_MFA_Municipal_results_V1.4.1-G-0426_2000i.xlsx'
        with zipfile.ZipFile(self.workbook, 'w', zipfile.ZIP_DEFLATED) as archive:
            archive.writestr('xl/workbook.xml', f'<workbook xmlns="{main}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
                             '<sheets><sheet name="Outputs" sheetId="1" r:id="rId1"/></sheets></workbook>')
            archive.writestr('xl/_rels/workbook.xml.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                             '<Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>')
            archive.writestr('xl/sharedStrings.xml', f'<sst xmlns="{main}"></sst>')
            archive.writestr('xl/worksheets/sheet1.xml', f'<worksheet xmlns="{main}"><sheetData>' + ''.join(lines) + '</sheetData></worksheet>')
        blob = self.workbook.read_bytes()
        manifest = {**released, 'countries': entries, 'unit_count': sum(e['units'] for e in entries),
                    'sources': [{**released['sources'][0], 'bytes': len(blob), 'sha256': hashlib.sha256(blob).hexdigest()}]}
        (self.data / 'manifest.json').write_text(json.dumps(manifest), encoding='utf-8')
        spec = importlib.util.spec_from_file_location('prepare_municipal_quartiles', ROOT / 'tools/prepare_municipal_quartiles.py')
        self.tool = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.tool)

    def tearDown(self):
        self.temp.cleanup()

    def test_quartiles_are_extracted_checked_and_read_by_the_store(self):
        summary = self.tool.prepare(self.workbook, self.data, self.out / 'q')
        self.assertEqual(summary['countries'], 2)
        store = MunicipalStore(self.data, index_path=self.out / 'none.sqlite', quartile_root=self.out / 'q')
        for (country, metric, statistic), value in self.expected.items():
            got = store.country(country, [metric])['rows'][0]['values'][metric]
            self.assertEqual(got['q1' if statistic == 'Lower quartile' else 'q3'], value)
        again = self.tool.prepare(self.workbook, self.data, self.out / 'again')
        self.assertEqual((self.out / 'q/ABW.zip').read_bytes(), (self.out / 'again/ABW.zip').read_bytes())
        self.assertEqual(summary['checked_values'], again['checked_values'])

    def test_a_workbook_that_differs_from_the_partitions_is_refused(self):
        with zipfile.ZipFile(self.workbook) as archive:
            files = {name: archive.read(name) for name in archive.namelist()}
        sheet = files['xl/worksheets/sheet1.xml'].decode()
        start = sheet.index('<v>', sheet.index('<row r="2">'))
        files['xl/worksheets/sheet1.xml'] = (sheet[:start + 3] + '12345.0' + sheet[sheet.index('</v>', start):]).encode()
        with zipfile.ZipFile(self.workbook, 'w', zipfile.ZIP_DEFLATED) as archive:
            for name, blob in files.items():
                archive.writestr(name, blob)
        manifest = json.loads((self.data / 'manifest.json').read_bytes())
        blob = self.workbook.read_bytes()
        manifest['sources'][0].update(bytes=len(blob), sha256=hashlib.sha256(blob).hexdigest())
        (self.data / 'manifest.json').write_text(json.dumps(manifest), encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'differs from the partitions'):
            self.tool.prepare(self.workbook, self.data, self.out / 'q')

    def test_a_different_workbook_file_is_refused(self):
        self.workbook.write_bytes(self.workbook.read_bytes() + b' ')
        with self.assertRaisesRegex(ValueError, 'not the released file'):
            self.tool.prepare(self.workbook, self.data, self.out / 'q')


if __name__ == '__main__':
    unittest.main()
