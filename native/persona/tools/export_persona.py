"""Fit a GNM Head v3 and sample its surface in GaussianExpo's native formats.

This is a photo-projected mesh, not an optimized 3DGS radiance field. The
identity is baked into the template. Expressions keep GNM Head v3's original
component order and the single rotation joint is named "head".
"""
from __future__ import annotations

import json
import os
from pathlib import Path
import struct

import numpy as np
from PIL import Image, ImageFilter


def _write_pack(path, vertices, triangles, basis, scale):
    """GNMP v1 prefixes arrays with element counts (not byte counts)."""
    n = len(vertices)
    if n > 65536 or basis.shape != (383, n, 3):
        raise ValueError('Unexpected GNM Head v3 geometry')
    with path.open('wb') as stream:
        def count(value):
            stream.write(struct.pack('<I', value))

        def array(values, dtype):
            count(len(values))
            stream.write(np.asarray(values, dtype=dtype).tobytes())

        stream.write(b'GNMP')
        count(1)
        array(vertices, '<f4')
        array(np.zeros(n), 'u1')  # Bust
        array(np.ones(n), '<f4')  # no regional fade
        array(triangles, '<u4')
        count(0)  # no variable identity
        count(len(basis))
        for component in basis:
            delta = component.astype(np.float64) * scale
            step = np.max(np.abs(delta)) / 32767
            if not np.isfinite(step):
                raise ValueError('Invalid expression basis')
            offset = np.rint(delta / step) if step else delta
            active = np.flatnonzero(offset.any(axis=1))
            stream.write(struct.pack('<f', step))
            array(active, '<u2')
            array(offset[active], '<i2')
        array(list(b'head'), 'u1')
        array([0], '<u4')  # parent ignored for root
        array([[0, 0, 0]], '<f4')
        array([], '<f4')  # joint identity
        array([np.eye(3)], '<f4')
        array([0], '<u4')  # joint control
        array([0xffffffff], '<u4')  # no twist driver
        array([0], '<f4')
        count(1)  # one influence per vertex
        array(np.zeros(n), 'u1')
        array(np.ones(n), '<f4')


def _surface(vertices, triangles, count=120000):
    """Stratify by triangle area, then draw uniform barycentrics per sample."""
    a, b, c = vertices[triangles].transpose(1, 0, 2)
    areas = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2
    total = areas.sum()
    if not 0 < total < 1:
        raise ValueError('Invalid head surface area')
    rng = np.random.default_rng(0)
    bins = (np.arange(count) + rng.random(count)) * (total / count)
    indices = np.searchsorted(areas.cumsum(), bins, side='right')
    u, v = rng.random((2, count))
    r = np.sqrt(u)
    return triangles[indices], np.stack([1-r, r*(1-v), r*v], axis=1), np.sqrt(total / count)


def _visible(points, pose, image, spacing):
    """A point depth buffer rejects camera-hidden samples in each view."""
    h, w = image.shape[:2]
    xy = np.rint(pose.project(points)).astype(np.int64)
    x, y = xy.T
    valid = np.flatnonzero((x >= 0) & (x < w) & (y >= 0) & (y < h))
    # Images have y pointing down. A mirrored capture flips both normals.
    direction = np.cross(*pose.linear)
    norm = np.linalg.norm(direction)
    if norm < 1e-8 or not np.isfinite(norm):
        raise ValueError('Invalid capture pose')
    direction /= norm
    if direction[2] < 0:
        direction *= -1
    z = points[valid] @ direction
    cell = max(1, round(2 * spacing * np.sqrt(norm)))
    width = (w + cell - 1) // cell
    bins = (y[valid] // cell) * width + x[valid] // cell
    depth = np.full(width * ((h + cell - 1) // cell), -np.inf)
    np.maximum.at(depth, bins, z)
    selected = valid[z >= depth[bins] - 2 * spacing]
    return selected, image[y[selected], x[selected]]


def _preview(path, positions, colors):
    """Front orthographic proof of the colored samples, never the source photo."""
    side = 512
    xy = np.rint(positions[:, :2] * [1760, -1760] + side / 2).astype(int)
    x, y = xy.T
    z = positions[:, 2]
    depth = np.full((side, side), -np.inf)
    frame = np.full((side, side, 3), [19, 21, 28], dtype='u1')
    for i in range(-2, 3):
        for j in range(-2, 3):
            u, v = x + i, y + j
            inside = (u >= 0) & (u < side) & (v >= 0) & (v < side)
            np.maximum.at(depth, (v[inside], u[inside]), z[inside])
            k = np.flatnonzero(inside)
            k = k[z[k] == depth[v[k], u[k]]]
            frame[v[k], u[k]] = colors[k]
    Image.fromarray(frame).filter(ImageFilter.GaussianBlur(0.8)).save(path)


def _export(gnm, identity, expressions, poses, photos, out):
    neutral = np.asarray(gnm.vertex_positions_bind_pose(identity=identity, expression=None))
    triangles = np.asarray(gnm.triangles, dtype=np.int64)
    basis = np.asarray(gnm.expression_basis)
    if (not np.isfinite(neutral).all() or np.ptp(neutral[:, 1]) <= 0
            or triangles.ndim != 2 or triangles.shape[1] != 3
            or triangles.min() < 0 or triangles.max() >= len(neutral)):
        raise ValueError('Invalid head geometry')
    center = (neutral.min(axis=0) + neutral.max(axis=0)) / 2
    scale = 0.25 / float(np.ptp(neutral[:, 1]))
    vertices = (neutral - center) * scale
    corners, weights, spacing = _surface(vertices, triangles)
    positions = np.einsum('ijk,ij->ik', vertices[corners], weights)
    rgb = np.zeros((len(positions), 3))
    coverage = np.zeros(len(positions))
    # Project only the three neutral views. Expressions differ from neutral,
    # so sample each photo using its own displaced mesh.
    for index, photo in enumerate(photos[:3]):
        posed = neutral + np.einsum('i,ijk->jk', expressions[index], basis)
        points = np.einsum('ijk,ij->ik', posed[corners], weights)
        selected, colors = _visible(points, poses[index], photo, spacing / scale)
        weight = 4 if index == 0 else 1
        rgb[selected] += weight * colors.astype(float)
        coverage[selected] += weight
    seen = coverage > 0
    if seen.mean() < 0.1:
        raise ValueError('Insufficient visible surface')
    rgb[seen] /= coverage[seen, None]
    # Avoid painting the face a second time on the unseen back of the skull.
    rgb[~seen] = np.median(rgb[seen], axis=0)
    records = np.empty(len(positions), dtype=[
        ('position', '<f4', 3), ('scale', '<f4', 3), ('rgba', 'u1', 4), ('wxyz', 'u1', 4),
    ])
    records['position'] = positions
    records['scale'] = spacing * 0.85
    records['rgba'][:, :3] = rgb
    records['rgba'][:, 3] = 245
    records['wxyz'] = [255, 128, 128, 128]
    out.mkdir(parents=True, exist_ok=True)
    _write_pack(out / 'persona.gnmpack', vertices, triangles, basis, scale)
    records.tofile(out / 'persona.splat')
    _preview(out / 'preview.png', positions, records['rgba'][:, :3])
    (out / 'expressions.json').write_text(json.dumps(np.asarray(expressions).tolist(), allow_nan=False))


def export_persona(images: list[Path], out: Path) -> None:
    """Fit ordered front, left and right shots, then any optional expressions."""
    if not 3 <= len(images) <= 7:
        raise ValueError('Expected three to seven capture images')
    import gnm_fit as fit
    import persona_fit_image as photo

    model = Path(os.environ.get('PERSONA_FACE_MODEL', '/tmp/gnm-assets/face_landmarker.task'))
    frames = []
    for path in images:
        with Image.open(path) as image:
            if image.width * image.height > 16_000_000:
                raise ValueError('Capture image too large')
        landmarks = photo.landmarks68_from_photo(path, model)
        if landmarks is None or not np.isfinite(landmarks).all():
            raise ValueError('Face landmarks unavailable')
        frames.append(landmarks)
    gnm = fit.load_gnm()
    identity, expressions, poses, errors = fit.fit_joint(fit.build_landmark_basis(gnm), frames)
    for error, landmarks in zip(errors, frames):
        if not np.isfinite(error) or error > np.ptp(landmarks[:, 0]) * 0.1:
            raise ValueError('Landmark fit failed quality check')
    _export(gnm, identity, expressions, poses, [photo.load_rgb(p) for p in images[:3]], out)
