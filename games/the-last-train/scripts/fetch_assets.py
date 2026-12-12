#!/usr/bin/env python3
"""Fetch THE LAST TRAIN's CC0 textures, HDR environments and models from Poly Haven and recompress them into public/.

The repository does not store these files. GitHub Actions runs this script before building the
Pages site; to see the real materials locally, run `npm run assets` (Python 3.9+ with Pillow).
Every asset is CC0 1.0 (public domain); the list and sources are in assets.json and ASSETS.md.

Everything is downloaded into memory and written straight in its final compressed form, so the
original 1K files never touch the disk:
- colour and roughness maps are stored as WebP (about a third smaller than JPEG at the same quality);
- normal maps stay JPEG without chroma subsampling: WebP always halves the chroma resolution; re-encoding
  normal maps in a test bent the decoded normals by 3.5-6 degrees on average with WebP q80 and by
  2-2.8 degrees with 4:4:4 JPEG q80;
- model geometry is quantized (KHR_mesh_quantization: 16-bit positions and UVs, 8-bit normals),
  which cuts the vertex data in half with no visible difference.
Network failures only print a warning: the game falls back to its procedural materials, so a
failed fetch never breaks the build (use --strict to fail).

Usage: python -I scripts/fetch_assets.py <publicDir> [--strict] [--force] [--marker <path>]
"""
import array
import copy
import hashlib
import io
import json
import math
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

# glTF accessor component types and element sizes
FLOAT, BYTE, SHORT, USHORT = 5126, 5120, 5122, 5123
NCOMP = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT2': 4, 'MAT3': 9, 'MAT4': 16}
CSIZE = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
VERTEX = 34962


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


def save_webp(im, path, size, quality):
    im = im.resize((size, size), LANCZOS) if im.size != (size, size) else im
    if im.mode not in ('RGB', 'RGBA'):
        im = im.convert('RGB')
    im.save(path, 'WEBP', quality=quality, method=6)


def drop(*paths):
    """Remove files an older version of this script wrote under other names."""
    for p in paths:
        if os.path.exists(p):
            os.remove(p)


def texture(tid, out, cfg, force):
    d = os.path.join(out, 'tex', tid)
    targets = [os.path.join(d, f) for f in ('d.webp', 'n.jpg', 'r.webp')]
    if not force and all(os.path.exists(t) for t in targets):
        return 'cached'
    os.makedirs(d, exist_ok=True)
    files = json.loads(get(API + tid))
    res, size = cfg['resolution'], cfg['size']
    color = Image.open(io.BytesIO(get(*pick(files, ['Diffuse', 'diff', 'coll1'], res)))).convert('RGB')
    save_webp(color, targets[0], size['color'], 80)
    normal = Image.open(io.BytesIO(get(*pick(files, ['nor_gl'], res)))).convert('RGB')
    save_jpeg(normal, targets[1], size['normal'], 86, normal=True)
    rough = Image.open(io.BytesIO(get(*pick(files, ['Rough', 'rough'], res)))).convert('L')
    save_webp(rough, targets[2], size['rough'], 80)
    drop(os.path.join(d, 'd.jpg'), os.path.join(d, 'r.jpg'))
    return 'ok'


# ---------------- models ----------------

def image_roles(gltf):
    """Which material slots each image feeds ('normal' or 'other'), keyed by its uri."""
    roles = {}
    texs, imgs = gltf.get('textures', []), gltf.get('images', [])
    for m in gltf.get('materials', []):
        pbr = m.get('pbrMetallicRoughness', {})
        slots = [('other', pbr.get('baseColorTexture')), ('other', pbr.get('metallicRoughnessTexture')),
                 ('normal', m.get('normalTexture')), ('other', m.get('occlusionTexture')), ('other', m.get('emissiveTexture'))]
        for ext in m.get('extensions', {}).values():
            for k, v in ext.items():
                if isinstance(v, dict) and 'index' in v:
                    slots.append(('normal' if 'normal' in k.lower() else 'other', v))
        for role, t in slots:
            if t is None:
                continue
            src = texs[t['index']].get('source')
            if src is not None and 'uri' in imgs[src]:
                roles.setdefault(imgs[src]['uri'].replace('\\', '/'), set()).add(role)
    return roles


def use_webp(gltf, renamed):
    """Point images at their WebP copies (EXT_texture_webp, required: there is no JPEG fallback)."""
    moved = set()
    for i, img in enumerate(gltf.get('images', [])):
        uri = img.get('uri', '').replace('\\', '/')
        if uri in renamed:
            img['uri'] = renamed[uri]
            img['mimeType'] = 'image/webp'
            moved.add(i)
    for t in gltf.get('textures', []):
        if t.get('source') in moved:
            t.setdefault('extensions', {})['EXT_texture_webp'] = {'source': t.pop('source')}
    for key in ('extensionsUsed', 'extensionsRequired'):
        names = gltf.setdefault(key, [])
        if 'EXT_texture_webp' not in names:
            names.append('EXT_texture_webp')


def _le(arr):
    if sys.byteorder != 'little':
        arr.byteswap()
    return arr.tobytes()


def _floats(buf, a, bv):
    n = NCOMP[a['type']]
    stride = bv.get('byteStride', 4 * n)
    start = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    out = array.array('f')
    if stride == 4 * n:
        out.frombytes(buf[start:start + 4 * n * a['count']])
    else:
        for i in range(a['count']):
            out.frombytes(buf[start + i * stride:start + i * stride + 4 * n])
    if sys.byteorder != 'little':
        out.byteswap()
    return out


def _raw(buf, a, bv, pad):
    """An accessor's elements packed back to back (padded to 4 bytes each for vertex attributes)."""
    es = NCOMP[a['type']] * CSIZE[a['componentType']]
    stride = bv.get('byteStride', es)
    start = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    width = (es + 3) // 4 * 4 if pad else es
    if stride == es and width == es:
        return bytes(buf[start:start + es * a['count']]), None
    rows = (bytes(buf[start + i * stride:start + i * stride + es]) + bytes(width - es) for i in range(a['count']))
    return b''.join(rows), (width if pad else None)


def quantize(gltf, blobs):
    """KHR_mesh_quantization: positions -> normalized int16, normals -> normalized int8, UVs -> normalized uint16.

    Each mesh gets one centre and one uniform scale, stored on a new child node of the node that held
    it, so normals and tangent frames need no correction. Morph targets are baked in with their
    default weights (the game never animates them; horse_statue_01 ships a 'hooves' shape at weight 1)
    and accessors nothing refers to any more are dropped. Returns the new (gltf, bin) or None, and
    leaves anything unusual alone: several buffers, sparse or shared accessors, skins, animations,
    per-node morph weights, embedded images."""
    g = copy.deepcopy(gltf)
    bufs, acc, bvs = g.get('buffers', []), g.get('accessors', []), g.get('bufferViews', [])
    if len(bufs) != 1 or bufs[0].get('uri') not in blobs or g.get('skins') or g.get('animations'):
        return None
    if any('bufferView' in i for i in g.get('images', [])) or any(v.get('buffer', 0) != 0 for v in bvs):
        return None
    if any('sparse' in a or 'bufferView' not in a for a in acc) or any('weights' in n for n in g.get('nodes', [])):
        return None
    buf = memoryview(blobs[bufs[0]['uri']])
    morph = {}  # attribute accessor -> [(weight, delta accessor)]
    for mesh in g.get('meshes', []):
        w = mesh.pop('weights', [])
        if isinstance(mesh.get('extras'), dict):
            mesh['extras'].pop('targetNames', None)
        for p in mesh['primitives']:
            for ti, t in enumerate(p.pop('targets', [])):
                wt = w[ti] if ti < len(w) else 0
                for k, di in t.items():
                    if not wt:
                        continue
                    if k not in ('POSITION', 'NORMAL') or k not in p['attributes'] or acc[di].get('componentType') != FLOAT:
                        return None
                    morph.setdefault(p['attributes'][k], []).append((wt, di))
    role, owner = {}, {}
    for mi, mesh in enumerate(g.get('meshes', [])):
        for p in mesh['primitives']:
            for k, ai in p['attributes'].items():
                r = 'TEXCOORD' if k.startswith('TEXCOORD_') else k
                if role.setdefault(ai, r) != r:
                    return None
                if r == 'POSITION' and owner.setdefault(ai, mi) != mi:
                    return None
            if 'indices' in p:
                role.setdefault(p['indices'], 'INDEX')

    def floats(ai):
        f = _floats(buf, acc[ai], bvs[acc[ai]['bufferView']])
        for wt, di in morph.get(ai, []):
            d = _floats(buf, acc[di], bvs[acc[di]['bufferView']])
            for i in range(len(f)):
                f[i] += wt * d[i]
        return f

    pos, box = {}, {}
    for ai, mi in owner.items():
        if acc[ai].get('componentType') != FLOAT or acc[ai]['type'] != 'VEC3':
            return None
        pos[ai] = f = floats(ai)
        lo, hi = box.get(mi, ([math.inf] * 3, [-math.inf] * 3))
        box[mi] = ([min(lo[j], min(f[j::3], default=lo[j])) for j in range(3)], [max(hi[j], max(f[j::3], default=hi[j])) for j in range(3)])
    xf = {mi: ([(l + h) / 2 for l, h in zip(lo, hi)], max((h - l) / 2 for l, h in zip(lo, hi)) or 1.0)
          for mi, (lo, hi) in box.items() if lo[0] <= hi[0]}
    if len(xf) != len(box):
        return None

    out, views = bytearray(), []

    def push(blob, stride, target):
        while len(out) % 4:
            out.append(0)
        v = {'buffer': 0, 'byteOffset': len(out), 'byteLength': len(blob)}
        if stride:
            v['byteStride'] = stride
        if target:
            v['target'] = target
        out.extend(blob)
        views.append(v)
        return len(views) - 1

    keep = sorted(role)  # accessors still referenced by a primitive (morph deltas are gone)
    for ai in keep:
        a, r = acc[ai], role[ai]
        n, bv = a['count'], bvs[a['bufferView']]
        is_float = a.get('componentType') == FLOAT
        if r == 'POSITION':
            c, s = xf[owner[ai]]
            f, k = pos[ai], 32767 / s
            q = array.array('h', bytes(8 * n))
            for i in range(n):
                for j in range(3):
                    q[4 * i + j] = max(-32767, min(32767, round((f[3 * i + j] - c[j]) * k)))
            a['bufferView'] = push(_le(q), 8, VERTEX)
            a.update(componentType=SHORT, normalized=True,
                     min=[min(q[j::4]) for j in range(3)], max=[max(q[j::4]) for j in range(3)])
        elif r == 'NORMAL' and is_float and a['type'] == 'VEC3':
            f = floats(ai)
            q = array.array('b', bytes(4 * n))
            for i in range(n):
                x, y, z = f[3 * i:3 * i + 3]
                ln = math.sqrt(x * x + y * y + z * z) or 1.0
                for j, v in enumerate((x, y, z)):
                    q[4 * i + j] = max(-127, min(127, round(v / ln * 127)))
            a['bufferView'] = push(_le(q), 4, VERTEX)
            a.update(componentType=BYTE, normalized=True)
            a.pop('min', None)
            a.pop('max', None)
        elif ai in morph:
            return None  # a morphed attribute we can't store
        elif r == 'TEXCOORD' and is_float and a['type'] == 'VEC2' and (f := _floats(buf, a, bv)) and 0 <= min(f) and max(f) <= 1:
            a['bufferView'] = push(_le(array.array('H', [round(x * 65535) for x in f])), None, VERTEX)
            a.update(componentType=USHORT, normalized=True)
            a.pop('min', None)
            a.pop('max', None)
        else:
            blob, stride = _raw(buf, a, bv, pad=r != 'INDEX')
            a['bufferView'] = push(blob, stride, bv.get('target'))
        a.pop('byteOffset', None)
    remap = {old: new for new, old in enumerate(keep)}
    g['accessors'] = [acc[ai] for ai in keep]
    for mesh in g.get('meshes', []):
        for p in mesh['primitives']:
            p['attributes'] = {k: remap[ai] for k, ai in p['attributes'].items()}
            if 'indices' in p:
                p['indices'] = remap[p['indices']]
    g['bufferViews'] = views
    bufs[0]['byteLength'] = len(out)
    nodes = g.setdefault('nodes', [])
    for node in list(nodes):
        mi = node.get('mesh')
        if mi in xf:
            c, s = xf[mi]
            nodes.append({'mesh': mi, 'translation': c, 'scale': [s, s, s]})
            del node['mesh']
            node.setdefault('children', []).append(len(nodes) - 1)
    for key in ('extensionsUsed', 'extensionsRequired'):
        names = g.setdefault(key, [])
        if 'KHR_mesh_quantization' not in names:
            names.append('KHR_mesh_quantization')
    return g, bytes(out)


def model(mid, out, cfg, force):
    d = os.path.join(out, 'models', mid)
    if not force and os.path.exists(os.path.join(d, 'model.gltf')):
        return 'cached'
    files = json.loads(get(API + mid))
    g = files['gltf'][cfg['resolution']]['gltf']
    gltf = json.loads(get(g['url'], g.get('md5')))
    size = cfg['heroTextureSize'] if mid in cfg.get('hero', []) else cfg['textureSize']
    blobs = {}
    for rel, info in g.get('include', {}).items():
        rel = rel.replace('\\', '/')
        if not SAFE_REL.match(rel) or '..' in rel.split('/'):
            raise ValueError(f'unsafe path in {mid}: {rel}')
        blobs[rel] = get(info['url'], info.get('md5'))
    raw = sum(len(b) for k, b in blobs.items() if not k.lower().endswith(('.jpg', '.jpeg', '.png')))
    q = quantize(gltf, blobs)
    if q:
        gltf, blobs[gltf['buffers'][0]['uri']] = q
    roles = image_roles(gltf)
    renamed = {}
    os.makedirs(d, exist_ok=True)
    for rel, data in blobs.items():
        path = os.path.join(d, *rel.split('/'))
        os.makedirs(os.path.dirname(path), exist_ok=True)
        low = rel.lower()
        if low.endswith(('.jpg', '.jpeg', '.png')):
            im = Image.open(io.BytesIO(data))
            im = im.convert('RGBA' if 'A' in im.getbands() or 'transparency' in im.info else 'RGB')
            s = min(size, im.width)
            if 'normal' in roles.get(rel, ()) or ('_nor' in low and rel not in roles):
                if low.endswith('.png'):
                    im.resize((s, s), LANCZOS).save(path, 'PNG', optimize=True)
                else:
                    save_jpeg(im, path, s, 86, normal=True)
            else:
                renamed[rel] = re.sub(r'\.(jpe?g|png)$', '.webp', rel, flags=re.IGNORECASE)
                save_webp(im, os.path.join(d, *renamed[rel].split('/')), s, 82)
                drop(path)
        else:
            with open(path, 'wb') as f:
                f.write(data)
    if renamed:
        use_webp(gltf, renamed)
    with open(os.path.join(d, 'model.gltf'), 'w', encoding='utf-8') as f:
        json.dump(gltf, f, separators=(',', ':'))
    if not q:
        return 'ok (geometry left as is)'
    packed = sum(len(b) for k, b in blobs.items() if not k.lower().endswith(('.jpg', '.jpeg', '.png')))
    return f'ok, geometry {raw / 1024:.0f} -> {packed / 1024:.0f} KB'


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
