#!/usr/bin/env python3
"""The translator: Mozilla's Bergamot engine and Firefox's translation models (both MPL-2.0).
usage: python3 langs.py            picks the newest released models and rewrites source/assets/tr/langs.json (addresses, sizes, SHA-256)
       python3 langs.py engine     makes source/assets/tr/engine.zbrun from the pinned npm package (needs npm)
       python3 langs.py DEST       downloads the models into DEST and checks every one (the website build does this; they are not kept in the repo)

To offer another language, add it to LANGS and run the first form. Every model goes from or to English."""
import base64, gzip, hashlib, io, json, os, struct, subprocess, sys, tarfile, tempfile, time, urllib.request
here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(os.path.dirname(here), 'assets', 'tr'); listing = os.path.join(out, 'langs.json')
BASE = 'https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/'
# code: English name, its own name, also translate back into English?
LANGS = {'hi': ('Hindi', 'हिन्दी', True), 'bn': ('Bengali', 'বাংলা', False), 'ta': ('Tamil', 'தமிழ்', False), 'te': ('Telugu', 'తెలుగు', False), 'mr': ('Marathi', 'मराठी', False),
         'gu': ('Gujarati', 'ગુજરાતી', False), 'kn': ('Kannada', 'ಕನ್ನಡ', False), 'ml': ('Malayalam', 'മലയാളം', False), 'ur': ('Urdu', 'اردو', False),
         'fr': ('French', 'Français', True), 'es': ('Spanish', 'Español', True), 'de': ('German', 'Deutsch', True)}
ENGINE = '@browsermt/bergamot-translator@0.4.9'
ENGINE_SHA = 'sha512-bNuuCwM/JnsIYQCKXcYKFT4Qc5vLMoB8Nbvz8ReIgs7xzebK8Sa+R8iEK8mLvNBe/WaZ6zrPaUQilLsRT/ea8Q=='
PARTS = {'model': 'model', 'lex': 'lexicalShortlist', 'vocab': 'vocab'}

def fetch(url):
    for i in range(4):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'zerobloat-build'}), timeout=180).read()
        except OSError:
            if i == 3: raise
            time.sleep(3 * 2 ** i)
sha = lambda b: hashlib.sha256(b).hexdigest()

def engine():
    with tempfile.TemporaryDirectory() as tmp:
        f = subprocess.run(['npm', 'pack', ENGINE, '--silent', '--ignore-scripts'], cwd=tmp, check=True, capture_output=True, text=True).stdout.split()[-1]
        raw = open(os.path.join(tmp, f), 'rb').read(); got = 'sha512-' + base64.b64encode(hashlib.sha512(raw).digest()).decode()
        if got != ENGINE_SHA: sys.exit(f'{ENGINE}: hash is {got}, expected {ENGINE_SHA}')
        tar = tarfile.open(fileobj=io.BytesIO(raw)); blobs = [(n, tar.extractfile('package/worker/bergamot-translator-worker.' + n).read()) for n in ('js', 'wasm')]
    head = json.dumps([[n, len(b)] for n, b in blobs]).encode()   # the same packing as mkrun.py
    os.makedirs(out, exist_ok=True); z = gzip.compress(struct.pack('<I', len(head)) + head + b''.join(b for _, b in blobs), 9, mtime=0)
    open(os.path.join(out, 'engine.zbrun'), 'wb').write(z); print('engine', len(z))

def write():
    M = json.loads(fetch(BASE + 'db/models.json'))['models']; L = {}
    for k, (name, own, back) in LANGS.items():
        L[k] = {'name': name, 'own': own, 'pairs': {}}
        for pair in ['en-' + k] + ([k + '-en'] if back else []):
            xs = [x for x in M[pair] if x['releaseStatus'] == 'Release']; x = next((x for x in xs if x['architecture'] == 'tiny'), xs[0]); files = {}   # tiny: half the download
            for p, theirs in PARTS.items():
                f = x['files'][theirs]; raw = fetch(BASE + f['path']); files[p] = {'path': f['path'], 'size': len(raw), 'sha': sha(raw)}
                if f.get('uncompressedHash') and sha(gzip.decompress(raw)) != f['uncompressedHash']: sys.exit(f['path'] + ': not the hash Mozilla lists')
            L[k]['pairs'][pair] = files; print(pair, x['architecture'], sum(f['size'] for f in files.values()))
    with open(listing, 'w', encoding='utf-8') as f: f.write('{\n' + ',\n'.join(json.dumps(k) + ': ' + json.dumps(v, ensure_ascii=False) for k, v in L.items()) + '\n}\n')

def download(dest):
    """A model that can't be had never holds the website back: it is left out with a warning, and the app says that language can't be downloaded."""
    os.makedirs(dest, exist_ok=True); total = 0
    for v in json.load(open(listing, encoding='utf-8')).values():
        for pair, files in v['pairs'].items():
            for p, f in files.items():
                at = os.path.join(dest, f'{pair}.{p}')
                if os.path.exists(at) and sha(open(at, 'rb').read()) == f['sha']: total += f['size']; continue
                try: raw = fetch(BASE + f['path'])
                except OSError as e: print(f'::warning::{pair}.{p}: {e}'); continue
                if sha(raw) != f['sha']: print(f'::warning::{pair}.{p}: its SHA-256 is not the one in langs.json, so it was not used'); continue
                open(at, 'wb').write(raw); total += len(raw)
    print('total', total)

if __name__ == '__main__':
    a = sys.argv[1] if len(sys.argv) > 1 else ''
    engine() if a == 'engine' else download(a) if a else write()
