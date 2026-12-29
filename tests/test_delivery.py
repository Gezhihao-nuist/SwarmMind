"""W06 release entry points, archive and statements shown in the talk."""
from pathlib import Path
import json
import tempfile
import sys
import unittest
import subprocess
from algorithms.batch import specs
from algorithms.deploy import compare
from backend.app import VERSION
if __package__:
    from .test_api import request, Assets
else:
    from test_api import request, Assets

ROOT = Path(__file__).resolve().parents[1]


class DeliveryTests(unittest.TestCase):
    def test_local_pages(self):
        self.assertIn(VERSION, (ROOT/'frontend/app.js').read_text('utf8'))
        for url in ('/', '/lab.html', '/demo.html', '/rescue.html'):
            code, data = request(url)
            self.assertEqual(code, 200)
            a = Assets()
            a.feed(data.decode('utf8'))
            self.assertEqual(len(a.ids), len(set(a.ids)))
            self.assertIn('frontend/rescue.js' if url=='/rescue.html' else 'frontend/deploy.js', a.paths)
            for path in a.paths:
                self.assertTrue(path.startswith('frontend/'))
                self.assertEqual(request('/'+path), (200, (ROOT/path).read_bytes()))
        self.assertEqual(request('/evidence/W05/validation.json')[0], 404)

    def test_archive_generated_from_json(self):
        raw = ROOT/'evidence/W05/validation.json'
        with tempfile.TemporaryDirectory() as folder:
            subprocess.run([sys.executable, str(ROOT/'ops/analyse_batch.py'),
                            str(raw), folder], check=True, capture_output=True)
            for name in ('frontend/archive.js', 'evidence/W05/samples.csv', 'evidence/W05/groups.json'):
                src = ROOT/name
                self.assertEqual(src.read_text('utf8'), (Path(folder)/src.name).read_text('utf8'))

    def test_demo_sequence(self):
        r = compare(json.loads((ROOT/'examples/deploy.json').read_text('utf8')))['runs']
        s = r[2]['series']
        self.assertEqual([s[9]['served'],s[10]['access'],s[10]['served']], [60,59,0])
        self.assertEqual([v['retained'] for v in s[16:19]], [59]*3)
        self.assertEqual([v['summary']['end_served'] for v in r], [0,15,59])
        self.assertEqual(r[2]['summary']['recovery_s'], 4)

    def test_counterexamples(self):
        fail, loss = (compare(q)['runs'] for q in specs(dict(kinds=['city'], seeds=[701,601],
                      faults=['U02'], fault_step=10, steps=120)))
        s = fail[2]['summary']
        self.assertEqual((s['baseline'],s['distance_m'],s['average_pct']), (6,0,0))
        self.assertEqual(fail[1]['summary']['end_served'], 7)
        s = loss[2]['summary']
        self.assertEqual((s['baseline'],s['target'],s['recovery_s']), (29,27,8))
        self.assertEqual((s['end_served'],s['end_retained'],s['end_ok']), (39,23,False))
