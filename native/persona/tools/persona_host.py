"""Single-owner development receiver. Bind behind an authenticated HTTPS gateway."""
import argparse
import hmac
import json
import math
import os
import re
import shutil
import tempfile
import threading
import time
import uuid
from email import policy
from email.parser import BytesParser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

STEPS = ['front', 'turn_left', 'turn_right', 'smile_closed', 'smile_teeth', 'brow_raise', 'eyes_closed']
FILES = {'preview.png', 'persona.splat', 'persona.gnmpack', 'expressions.json'}
MAX_BYTES = 64 * 1024 * 1024


def unpack(content_type, data):
    if not content_type.startswith('multipart/form-data') or '\n' in content_type:
        raise ValueError()
    msg = BytesParser(policy=policy.default).parsebytes(
        f'Content-Type: {content_type}\r\n\r\n'.encode() + data)
    fields = {}
    for part in msg.iter_parts():
        key = part.get_param('name', header='content-disposition')
        if key in fields or part.is_multipart():
            raise ValueError()
        fields[key] = part.get_payload(decode=True)
    manifest = json.loads(fields.pop('manifest'))
    steps = manifest['steps']
    epoch = manifest['epoch']
    if (manifest['version'] != 1 or manifest['source'] != 'companion_phone'
            or type(epoch) is not int or epoch < 0 or steps[:3] != STEPS[:3]
            or steps != [s for s in STEPS if s in steps]
            or [v['stepId'] for v in manifest['samples']] != steps
            or set(fields) != {'sample_' + s for s in steps}):
        raise ValueError()
    photos = [fields['sample_' + step] for step in steps]
    if not all(photos):
        raise ValueError()
    return epoch, steps, photos


def publish(folder, info):
    tmp = folder / 'pending'
    tmp.write_text(json.dumps(info, allow_nan=False))
    tmp.replace(folder / 'status.json')


def fit(images, folder):
    from export_persona import export_persona
    export_persona(images, folder)


class Jobs:
    def __init__(self, root, exporter=fit):
        self.root = root
        self.exporter = exporter
        self.lock = threading.Lock()
        self.busy = threading.BoundedSemaphore(1)
        self.cancelled = set()
        root.mkdir(mode=0o700, parents=True, exist_ok=True)
        for path in root.iterdir():
            if re.fullmatch('[0-9a-f]{32}', path.name) and not path.is_symlink():
                status = path / 'status.json'
                if status.exists() and json.loads(status.read_text()).get('state') in ('processing', 'review', 'failed'):
                    shutil.rmtree(path)

    def submit(self, steps, photos):
        if not self.busy.acquire(False):
            return None
        folder = self.root / uuid.uuid4().hex
        try:
            folder.mkdir(mode=0o700)
            publish(folder, dict(state='processing'))
            threading.Thread(target=self.run, args=(folder, steps, photos), daemon=True).start()
            return folder.name
        except Exception:
            self.busy.release()
            raise

    def run(self, folder, steps, photos):
        try:
            with tempfile.TemporaryDirectory(dir=folder) as scratch:
                images = []
                for name, photo in zip(steps, photos, strict=True):
                    path = Path(scratch) / (name + '.jpg')
                    path.write_bytes(photo)
                    images.append(path)
                self.exporter(images, folder)
                if any(not 0 < (folder / f).stat().st_size <= MAX_BYTES for f in FILES):
                    raise ValueError()
            info = dict(state='review', steps=steps)
        except (Exception, SystemExit):
            for f in FILES:
                (folder / f).unlink(missing_ok=True)
            info = dict(state='failed')
        finally:
            try:
                with self.lock:
                    if folder in self.cancelled:
                        self.cancelled.remove(folder)
                        shutil.rmtree(folder)
                    else:
                        publish(folder, info)
            finally:
                self.busy.release()

    def expire(self):
        with self.lock:
            for status in self.root.glob('*/status.json'):
                if (re.fullmatch('[0-9a-f]{32}', status.parent.name)
                        and time.time() - status.stat().st_mtime > 1800
                        and json.loads(status.read_text())['state'] in ('review', 'failed')):
                    shutil.rmtree(status.parent)


def appearance(value):
    for key in ('brightness', 'warmth'):
        x = value[key]
        if type(x) not in (int, float) or not math.isfinite(x) or not -1 <= x <= 1:
            raise ValueError()
    if type(value['touchUp']) is not bool or not isinstance(value['backgroundFill'], str):
        raise ValueError()
    return {k: value[k] for k in ('brightness', 'warmth', 'touchUp', 'backgroundFill')}


class Handler(BaseHTTPRequestHandler):
    def reply(self, code, obj):
        data = json.dumps(obj).encode()
        self.headers_for(code, 'application/json', len(data))
        self.wfile.write(data)

    def headers_for(self, code, mime, length):
        self.send_response(code)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(length))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()

    def body(self, limit):
        n = int(self.headers['Content-Length'])
        if not 0 < n <= limit:
            raise ValueError()
        data = self.rfile.read(n)
        if len(data) != n:
            raise ValueError()
        return data

    def handle_request(self):
        self.connection.settimeout(45)
        if not hmac.compare_digest(self.headers.get('Authorization', '').encode(),
                                   b'Bearer ' + self.server.token.encode()):
            return self.reply(401, {})
        jobs = self.server.jobs
        try:
            if self.path == '/capture' and self.command == 'POST':
                epoch, steps, photos = unpack(self.headers.get('Content-Type', ''), self.body(MAX_BYTES))
                key = jobs.submit(steps, photos)
                if not key:
                    return self.reply(409, dict(error='busy'))
                return self.reply(202, dict(acknowledgement=key, epoch=epoch))
            if self.path == '/personas' and self.command == 'GET':
                with jobs.lock:
                    ids = [s.parent.name for s in sorted(jobs.root.glob('*/status.json'),
                           key=lambda s: s.stat().st_mtime, reverse=True)
                           if re.fullmatch('[0-9a-f]{32}', s.parent.name)
                           and json.loads(s.read_text())['state'] == 'saved']
                return self.reply(200, dict(ids=ids))
            match = re.fullmatch(r'/personas/([0-9a-f]{32})(?:/([^/]+))?', self.path)
            if not match:
                return self.reply(404, {})
            key, file = match.groups()
            folder = jobs.root / key
            edit = appearance(json.loads(self.body(2048))) if self.command == 'POST' else None
            with jobs.lock:
                status = folder / 'status.json'
                if not status.exists() or folder in jobs.cancelled:
                    return self.reply(404, {})
                info = json.loads(status.read_text())
                if self.command == 'DELETE' and not file:
                    if info['state'] == 'processing':
                        jobs.cancelled.add(folder)
                    else:
                        shutil.rmtree(folder)
                    return self.reply(200, dict(state='deleted'))
                if edit and file == 'save' and info['state'] in ('review', 'saved'):
                    info.update(state='saved', appearance=edit)
                    publish(folder, info)
                    return self.reply(200, info)
                if self.command == 'GET' and not file:
                    return self.reply(200, info)
                if (self.command != 'GET' or file not in FILES or
                        not (info['state'] == 'saved' or
                             (info['state'] == 'review' and file == 'preview.png'))):
                    return self.reply(404, {})
                stream = (folder / file).open('rb')
            with stream:
                mime = {'preview.png': 'image/png', 'expressions.json': 'application/json'}
                self.headers_for(200, mime.get(file, 'application/octet-stream'), os.fstat(stream.fileno()).st_size)
                shutil.copyfileobj(stream, self.wfile)
        except (ValueError, KeyError, TypeError, AttributeError, OverflowError, RecursionError):
            self.reply(400, dict(error='invalid request'))

    do_GET = do_POST = do_DELETE = handle_request


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, required=True, help='Dedicated private storage directory')
    parser.add_argument('--port', type=int, default=8777)
    args = parser.parse_args()
    token = os.environ.get('PERSONA_TOKEN', '')
    if len(token) < 32 or not token.isascii():
        parser.error('Set PERSONA_TOKEN to a random secret of at least 32 ASCII characters')
    os.environ['OPENCV_IO_MAX_IMAGE_PIXELS'] = '16000000'
    os.umask(0o077)
    with ThreadingHTTPServer(('127.0.0.1', args.port), Handler) as server:
        server.token = token
        server.jobs = Jobs(args.out / 'persona-v1')
        server.timeout = 1
        next_cleanup = 0
        while True:
            server.handle_request()
            if time.monotonic() >= next_cleanup:
                server.jobs.expire()
                next_cleanup = time.monotonic() + 60
