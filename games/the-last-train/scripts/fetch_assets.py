#!/usr/bin/env python3
"""Fetch THE LAST TRAIN's CC0 textures, HDR environments and models from Poly Haven and recompress them into public/.

The repository does not store these files. GitHub Actions runs this script before building the
Pages site; to see the real materials locally, run `npm run assets` (Python 3.9+ with Pillow).
Every asset is CC0 1.0 (public domain); the list and sources are in assets.json and ASSETS.md.

Everything is downloaded into memory and written straight in its final compressed form, so the
original 1K files never touch the disk. Network failures only print a warning: the game falls
back to its procedural materials, so a failed fetch never breaks the build (use --strict to fail).

Usage: python -I scripts/fetch_assets.py <publicDir> [--strict] [--force] [--marker <path>]
"""
import hashlib
import io
import json
import os
import re
import sys
import time
import urllib.request

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
MANIFEST = os.path.join(HERE, '..', 'assets.json')
API = 'https://api.polyhaven.com/files/'
UA = {'User-Agent': 'the-last-train-asset-fetch/1.0'}
MAX_BYTES = 40 * 1024 * 1024
SAFE_REL = re.compile(r'^[A-Za-z0-9_][A-Za-z0-9_./-]*$')
LANCZOS = getattr(Image, 'Resampling', Image).LANCZOS


def get(url, md5=None):
    last = None
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                data = r.read(MAX_BYTES + 1)
            if len(data) > MAX_BYTES:
                raise ValueError('file too large: ' + url)
            # Poly Haven publishes an md5 for every file: refuse anything that doesn't match
            if md5 and hashlib.md5(data).hexdigest() != md5:
                raise ValueError('md5 mismatch: ' + url)
            return data
        except Exception as e:  # noqa: BLE001 - retried, then reported
            last = e
            time.sleep(1.5 * (attempt + 1))
    raise last


def pick(files, keys, res):
    for k in keys:
        for fmt in ('jpg', 'png'):
            try:
                f = files[k][res][fmt]
                return f['url'], f.get('md5')
            except (KeyError, TypeError):
                pass
    raise KeyError(f'none of {keys} at {res}')


def save_jpeg(im, path, size, quality, normal=False):
    im = im.resize((size, size), LANCZOS) if im.size != (size, size) else im
    kw = {'quality': quality, 'optimize': True}
    kw.update({'subsampling': 0} if normal else {'progressive': True})
    im.save(path, 'JPEG', **kw)


def texture(tid, out, cfg, force):
    d = os.path.join(out, 'tex', tid)
    targets = [os.path.join(d, f) for f in ('d.jpg', 'n.jpg', 'r.jpg')]
    if not force and all(os.path.exists(t) for t in targets):
        return 'cached'
    os.makedirs(d, exist_ok=True)
    files = json.loads(get(API + tid))
    res, size = cfg['resolution'], cfg['size']
    color = Image.open(io.BytesIO(get(*pick(files, ['Diffuse', 'diff', 'coll1'], res)))).convert('RGB')
    save_jpeg(color, targets[0], size['color'], 82)
    normal = Image.open(io.BytesIO(get(*pick(files, ['nor_gl'], res)))).convert('RGB')
    save_jpeg(normal, targets[1], size['normal'], 86, normal=True)
    rough = Image.open(io.BytesIO(get(*pick(files, ['Rough', 'rough'], res)))).convert('L')
    save_jpeg(rough, targets[2], size['rough'], 82)
    return 'ok'


def model(mid, out, cfg, force):
    d = os.path.join(out, 'models', mid)
    if not force and os.path.exists(os.path.join(d, 'model.gltf')):
        return 'cached'
    files = json.loads(get(API + mid))
    g = files['gltf'][cfg['resolution']]['gltf']
    gltf = json.loads(get(g['url'], g.get('md5')))
    size = cfg['heroTextureSize'] if mid in cfg.get('hero', []) else cfg['textureSize']
    os.makedirs(d, exist_ok=True)
    for rel, info in g.get('include', {}).items():
        rel = rel.replace('\\', '/')
        if not SAFE_REL.match(rel) or '..' in rel.split('/'):
            raise ValueError(f'unsafe path in {mid}: {rel}')
        path = os.path.join(d, *rel.split('/'))
        os.makedirs(os.path.dirname(path), exist_ok=True)
        data = get(info['url'], info.get('md5'))
        low = rel.lower()
        if low.endswith('.jpg') or low.endswith('.jpeg'):
            im = Image.open(io.BytesIO(data)).convert('RGB')
            s = min(size, im.width)
            save_jpeg(im, path, s, 86 if '_nor' in low else 82, normal='_nor' in low)
        elif low.endswith('.png'):
            im = Image.open(io.BytesIO(data))
            s = min(size, im.width)
            im.resize((s, s), LANCZOS).save(path, 'PNG', optimize=True)
        else:
            with open(path, 'wb') as f:
                f.write(data)
    with open(os.path.join(d, 'model.gltf'), 'w', encoding='utf-8') as f:
        json.dump(gltf, f, separators=(',', ':'))
    return 'ok'


def hdri(hid, out, cfg, force):
    path = os.path.join(out, 'hdri', hid + '.hdr')
    if not force and os.path.exists(path):
        return 'cached'
    os.makedirs(os.path.dirname(path), exist_ok=True)
    f = json.loads(get(API + hid))['hdri'][cfg['resolution']]['hdr']
    data = get(f['url'], f.get('md5'))
    with open(path, 'wb') as fh:
        fh.write(data)
    return 'ok'


def main(argv):
    if not argv or argv[0].startswith('-'):
        print(__doc__)
        return 2
    out = argv[0]
    strict, force = '--strict' in argv, '--force' in argv
    marker = argv[argv.index('--marker') + 1] if '--marker' in argv else None
    with open(MANIFEST, encoding='utf-8') as f:
        man = json.load(f)
    failed = []
    jobs = [(texture, i, man['textures']) for i in man['textures']['ids']] + [(model, i, man['models']) for i in man['models']['ids']]
    jobs += [(hdri, i, man['hdris']) for i in man.get('hdris', {}).get('ids', [])]
    for fn, aid, cfg in jobs:
        try:
            status = fn(aid, out, cfg, force)
            print(f'{fn.__name__:8s} {aid:32s} {status}')
        except Exception as e:  # noqa: BLE001 - reported below; the game has fallbacks
            failed.append(aid)
            print(f'{fn.__name__:8s} {aid:32s} FAILED: {e}')
    total = sum(os.path.getsize(os.path.join(r, n)) for sub in ('tex', 'models', 'hdri') for r, _, ns in os.walk(os.path.join(out, sub)) for n in ns)
    print(f'{len(jobs) - len(failed)}/{len(jobs)} assets ready, {total / 1e6:.1f} MB in {out}')
    if failed:
        print('warning: missing assets fall back to procedural materials:', ', '.join(failed))
    elif marker:
        with open(marker, 'w', encoding='utf-8') as f:
            f.write(f'{len(jobs)} assets\n')
    return 1 if (failed and strict) else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
