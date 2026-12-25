#!/usr/bin/env python3
"""The Python libraries the code runner offers (NumPy, pandas, matplotlib and so on).
usage: python3 libs.py            rewrites source/assets/run/libs.json: which file each library is, its SHA-256 and what it needs
       python3 libs.py DEST       downloads the files into DEST and checks every one (the website build does this; they are not kept in the repo)

They are the builds that belong to our Pyodide version, listed with their hashes in the lock file inside python.zbrun, whose own hash is pinned
in mkrun.py. seaborn is plain Python and comes from PyPI. Needs nothing but Python. Set LIBS_FROM to use a folder of files instead of the net."""
import gzip, hashlib, json, os, struct, sys, time, urllib.request
here = os.path.dirname(os.path.abspath(__file__)); run = os.path.join(os.path.dirname(here), 'assets', 'run'); listing = os.path.join(run, 'libs.json')
BASE = 'https://cdn.jsdelivr.net/pyodide/v314.0.8/full/'
WANT = ['numpy', 'pandas', 'matplotlib', 'scipy', 'sympy', 'scikit-learn', 'statsmodels', 'networkx', 'pillow']
EXTRA = {'seaborn': {'version': '0.13.2', 'file': 'seaborn-0.13.2-py3-none-any.whl', 'sha': '', 'deps': ['numpy', 'pandas', 'matplotlib'], 'imports': ['seaborn'],
                     'url': 'https://files.pythonhosted.org/packages/83/11/00d3c3dfc25ad54e731d91449895a79e4bf2384dc3ac01809010ba88f6d5/seaborn-0.13.2-py3-none-any.whl'}}
EXTRA['seaborn']['sha'] = '636f8336facf092165e27924f223d3c62ca560b1f2bb5dff7ab7fad265361987'
DROP = {'networkx': {'setuptools'}}   # listed by Pyodide, not needed to use it

def lock():
    raw = gzip.decompress(open(os.path.join(run, 'python.zbrun'), 'rb').read()); n = struct.unpack('<I', raw[:4])[0]; at = 4 + n
    for name, size in json.loads(raw[4:4 + n]):
        if name == 'pyodide-lock.json': return json.loads(raw[at:at + size])['packages']
        at += size

def write():
    L, out, todo, old = lock(), {}, list(WANT), json.load(open(listing)) if os.path.exists(listing) else {}
    while todo:
        k = todo.pop(0).lower().replace('_', '-')
        if k in out: continue
        p = L[k]; deps = [d.lower().replace('_', '-') for d in p['depends'] if d not in DROP.get(k, ())]
        out[k] = {'version': p['version'], 'file': p['file_name'], 'sha': p['sha256'], 'deps': deps, 'imports': p['imports']}; todo += deps
    out.update(EXTRA)
    for k, v in out.items():
        if old.get(k, {}).get('sha') == v['sha'] and 'size' in old[k]: v['size'] = old[k]['size']
    with open(listing, 'w') as f: f.write('{\n' + ',\n'.join(json.dumps(k) + ': ' + json.dumps(out[k]) for k in sorted(out)) + '\n}\n')
    print(len(out), 'libraries')

def get(v, dest):
    url = v.get('url') or BASE + v['file']; local = os.environ.get('LIBS_FROM'); p = os.path.join(dest, v['file'])
    ok = lambda b: hashlib.sha256(b).hexdigest() == v['sha']
    if os.path.exists(p) and ok(open(p, 'rb').read()): return os.path.getsize(p)
    for i in range(4):
        try:
            raw = open(os.path.join(local, v['file']), 'rb').read() if local else urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'zerobloat-build'}), timeout=120).read()
            break
        except OSError as e:
            if i == 3 or local: sys.exit(f"{v['file']}: {e}")
            time.sleep(3 * 2 ** i)
    if not ok(raw): sys.exit(f"{v['file']}: its SHA-256 is not the one in libs.json, so it was not used")
    open(p, 'wb').write(raw); return len(raw)

if __name__ == '__main__':
    if len(sys.argv) < 2: write()
    else:
        os.makedirs(sys.argv[1], exist_ok=True); total = 0
        for k, v in json.load(open(listing)).items(): n = get(v, sys.argv[1]); total += n; print(f'{k} {v["version"]} {n}')
        print('total', total)
