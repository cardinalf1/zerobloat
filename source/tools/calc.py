#!/usr/bin/env python3
"""The parts of the graphing calculator that aren't ours: GeoGebra, which draws the graphs, and MathLive, which shows the maths as you type it.
usage: python3 calc.py DEST       downloads both, checks their hashes, and unpacks what the calculator needs into DEST (the website build does this)

They are kept out of the repo. GeoGebra is free for non-commercial use only, with credit (https://www.geogebra.org/license), which doesn't fit under
this repo's GPL: it stays a separate program, unchanged, in the calculator's own frame. Its files come from the node-geogebra package, a copy of
GeoGebra's Math Apps Bundle 5.4.916.2. Only the English texts are kept, which halves the size. Set CALC_FROM to use a folder of the .tgz files instead of the net."""
import hashlib, io, os, sys, tarfile, time, urllib.request
GET = [
    ('node-geogebra-1.3.2.tgz', 'https://registry.npmjs.org/node-geogebra/-/node-geogebra-1.3.2.tgz', 'dc9725627bb8dc00d54bfa53167598be74b847ef9e1afb888b7ecad32106d9c1'),
    ('mathlive-0.112.1.tgz', 'https://registry.npmjs.org/mathlive/-/mathlive-0.112.1.tgz', 'b481d73e3c4f2cfaf452f78a5880eddb88887cfed39a3bcf29df404eb748aceb'),
]
G = 'package/geogebra-math-apps-bundle/'

def keep(name):
    """where a file goes, or None to leave it out"""
    if name.startswith(G):
        f = name[len(G):]
        if f == 'README.txt': return 'ggb/README.txt'
        if f == 'GeoGebra/deployggb.js' or f.startswith(('GeoGebra/HTML5/5.0/css/', 'GeoGebra/HTML5/5.0/web3d/')):
            if '/js/properties_keys_' in f and not f.endswith(('_en.js', '_en-GB.js', '_en-US.js')): return None
            return 'ggb/' + f[len('GeoGebra/'):]
    if name in ('package/mathlive.min.js', 'package/mathlive-fonts.css', 'package/LICENSE.txt') or name.startswith('package/fonts/'): return 'ml/' + name[len('package/'):]
    return None

def fetch(name, url, sha):
    local = os.environ.get('CALC_FROM')
    for i in range(4):
        try:
            b = open(os.path.join(local, name), 'rb').read() if local else urllib.request.urlopen(url, timeout=120).read()
            if hashlib.sha256(b).hexdigest() != sha: raise ValueError('%s is not the file we checked' % name)
            return b
        except Exception as e:
            if i == 3 or local: raise
            print('again:', e); time.sleep(4 * 2 ** i)

if __name__ == '__main__':
    dest = sys.argv[1]; total = 0
    for name, url, sha in GET:
        with tarfile.open(fileobj=io.BytesIO(fetch(name, url, sha))) as t:
            for m in t:
                to = keep(m.name) if m.isfile() else None
                if not to or '..' in to: continue
                if name.startswith('mathlive') != to.startswith('ml/'): continue
                p = os.path.join(dest, to); os.makedirs(os.path.dirname(p), exist_ok=True); b = t.extractfile(m).read(); total += len(b); open(p, 'wb').write(b)
    print('calculator files: %.1f MB' % (total / 1e6))
