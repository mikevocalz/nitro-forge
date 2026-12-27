import http.client
import json
import tempfile
import threading
import time
import unittest
from pathlib import Path
from http.server import ThreadingHTTPServer

from persona_host import Handler, Jobs, FILES, STEPS


def upload(steps):
    manifest = dict(version=1, epoch=8, source='companion_phone', steps=steps,
                    samples=[dict(stepId=s) for s in steps])
    parts = [b'--test\r\nContent-Disposition: form-data; name="manifest"\r\n\r\n' +
             json.dumps(manifest).encode()]
    for step in steps:
        parts.append(f'--test\r\nContent-Disposition: form-data; name="sample_{step}"; '
                     f'filename="../status.json"\r\n\r\n{step}'.encode())
    return b'\r\n'.join(parts) + b'\r\n--test--\r\n'


class ReceiverTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        self.server.jobs = Jobs(self.root, self.export)
        self.server.token = 'secret'
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def export(self, paths, root):
        self.assertEqual([p.read_text() for p in paths], STEPS[:3])
        for file in FILES:
            (root / file).write_bytes(b'fixture')

    def call(self, method, route, expected=200, body=None, token='secret'):
        conn = http.client.HTTPConnection(*self.server.server_address, timeout=3)
        conn.request(method, route, body, {'Authorization': 'Bearer ' + token,
                     'Content-Type': 'multipart/form-data; boundary=test'})
        response = conn.getresponse()
        data = response.read()
        conn.close()
        self.assertEqual(response.status, expected)
        return json.loads(data) if data != b'fixture' else data

    def submit(self):
        ack = self.call('POST', '/capture', 202, upload(STEPS[:3]))
        self.assertEqual(ack['epoch'], 8)
        return '/personas/' + ack['acknowledgement']

    def wait(self):
        self.assertTrue(self.server.jobs.busy.acquire(timeout=3))
        self.server.jobs.busy.release()

    def test_review_save_and_delete(self):
        self.call('POST', '/capture', 401, upload(STEPS[:3]), 'wrong')
        self.call('POST', '/capture', 400, upload(STEPS[1:4]))
        route = self.submit()
        self.wait()
        self.assertFalse(list(self.root.rglob('*.jpg')))
        self.assertEqual(self.call('GET', route)['state'], 'review')
        self.call('GET', route + '/preview.png', 401, token='wrong')
        self.assertEqual(self.call('GET', route + '/preview.png'), b'fixture')
        self.call('GET', route + '/persona.splat', 404)
        self.assertEqual(self.call('GET', '/personas')['ids'], [])
        self.call('POST', route + '/save', 400, '{}')
        edit = dict(warmth=0, brightness=0, touchUp=True, backgroundFill='')
        for _ in range(2):
            self.assertEqual(self.call('POST', route + '/save', 200, json.dumps(edit))['state'], 'saved')
        self.assertEqual(self.call('GET', '/personas')['ids'], [route.split('/')[-1]])
        for file in FILES:
            self.assertEqual(self.call('GET', route + '/' + file), b'fixture')
        self.call('DELETE', route)
        self.call('GET', route, 404)

    def test_cancel_and_failure(self):
        gate = threading.Event()
        self.server.jobs.exporter = lambda *args: gate.wait(2)
        route = self.submit()
        self.call('POST', '/capture', 409, upload(STEPS[:3]))
        self.call('DELETE', route)
        gate.set()
        self.wait()
        self.assertFalse(list(self.root.iterdir()))
        self.server.jobs.exporter = lambda *args: None
        route = self.submit()
        self.wait()
        self.assertEqual(self.call('GET', route)['state'], 'failed')
        self.assertFalse(list(self.root.rglob('*.jpg')))
