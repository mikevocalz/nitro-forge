"""Asset-free binary contract and color projection checks."""
import io
import json
from pathlib import Path
import struct
import tempfile
import unittest

import numpy as np
from PIL import Image

from export_persona import _export, _visible, export_persona


class Plane:
    triangles = [[0, 1, 2], [1, 3, 2]]
    expression_basis = np.zeros((383, 4, 3))
    expression_basis[0, 0, 1] = 0.01

    def vertex_positions_bind_pose(self, identity, expression):
        return np.array([[-1., -1., 0], [1., -1., 0], [-1., 1., 0], [1., 1., 0]])


class Front:
    linear = np.array([[24., 0, 0], [0, -24., 0]])

    def project(self, xyz):
        return xyz @ self.linear.T + 32


class ExportTests(unittest.TestCase):
    def test_invalid_count(self):
        with self.assertRaises(ValueError):
            export_persona([], Path('.'))

    def test_occlusion(self):
        points = np.array([[0., 0, 1], [0., 0, -1], [8., 0, 0]])
        indices, _ = _visible(points, Front(), np.zeros((64, 64, 3)), 0.01)
        self.assertEqual(indices.tolist(), [0])

    def test_pack_and_splats(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            colors = np.full((64, 64, 3), [24, 60, 180], dtype='u1')
            expressions = np.zeros((3, 383))
            expressions[2, 0] = 0.5
            _export(Plane(), None, expressions, [Front()] * 3, [colors] * 3, root)
            stream = io.BytesIO((root / 'persona.gnmpack').read_bytes())

            def size():
                return struct.unpack('<I', stream.read(4))[0]

            def array(width):
                length = size() * width
                data = stream.read(length)
                self.assertEqual(len(data), length)
                return data

            self.assertEqual(stream.read(4), b'GNMP')
            self.assertEqual(size(), 1)
            self.assertEqual(len(array(12)), 48)
            self.assertEqual(array(1), bytes(4))
            self.assertEqual(len(array(4)), 16)
            self.assertEqual(len(array(12)), 24)
            self.assertEqual(size(), 0)
            self.assertEqual(size(), 383)
            for i in range(383):
                step, = struct.unpack('<f', stream.read(4))
                ids = array(2)
                deltas = array(6)
                if i == 0:
                    self.assertEqual(ids, bytes(2))
                    self.assertAlmostEqual(struct.unpack('<3h', deltas)[1] * step, 0.00125)
                else:
                    self.assertFalse(ids or deltas)
            self.assertEqual(array(1), b'head')
            for width, count in [(4, 1), (12, 1), (12, 0), (36, 1), (4, 1), (4, 1), (4, 1)]:
                self.assertEqual(len(array(width)), count * width)
            self.assertEqual(size(), 1)
            self.assertEqual(array(1), bytes(4))
            self.assertEqual(len(array(4)), 16)
            self.assertEqual(stream.read(), b'')
            splats = (root / 'persona.splat').read_bytes()
            self.assertEqual(len(splats), 120000 * 32)
            self.assertEqual(splats[24:32], bytes([24, 60, 180, 245, 255, 128, 128, 128]))
            with Image.open(root / 'preview.png') as preview:
                self.assertEqual(preview.size, (512, 512))
                self.assertEqual(preview.getpixel((256, 256)), (24, 60, 180))
            self.assertEqual(json.loads((root / 'expressions.json').read_text()), expressions.tolist())


if __name__ == '__main__':
    unittest.main()
