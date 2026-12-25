#!/usr/bin/env python3
"""Makes the engines the code runner uses: source/assets/run/python.zbrun, java.zbrun and three.min.js.gz.
usage: python3 mkrun.py        (needs npm; it downloads the pinned packages from registry.npmjs.org and checks their hashes)

A .zbrun file is gzip of: 4 bytes (little endian) = length of a JSON list [[name, size], ...], the list, then the files one after another.
Nothing in the packages is run here, apart from esbuild, which bundles three.js into one classic script."""
import base64, gzip, hashlib, io, json, os, struct, subprocess, sys, tarfile, tempfile
here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(os.path.dirname(here), 'assets', 'run')
PINS = {   # npm "integrity" of the exact versions
    'pyodide@314.0.8': 'sha512-74Wq1kXOC+CCEzAfxuRAO701nAcCMLjf8NrwvWpu8S41dVMXwXmLQ05dYB+F4e46AdnGo0oq7YHSVUpHsoarLQ==',
    '@live-codes/java-wasm@0.1.0': 'sha512-9eTN3tTKz368xMgHSeT7PcaXxw8APmi3yLq2QYdAI8QDdc2dK0a8gkk9F6bMK7Cv+T/hNmJnrcp5Hi362/iPqw==',
    'three@0.188.0': 'sha512-GaivmqgAanchd5Jcw3qV2BY6HwWjkJsYDIuG7MHFNAiVFqrJJjgUtZR+wfCNNIfoWb7pFGcI5nywzfeyvCamYg==',
}
ESBUILD = 'esbuild@0.25.12'
def fetch(spec, tmp):
    f = subprocess.run(['npm', 'pack', spec, '--silent', '--ignore-scripts'], cwd=tmp, check=True, capture_output=True, text=True).stdout.split()[-1]
    raw = open(os.path.join(tmp, f), 'rb').read(); got = 'sha512-' + base64.b64encode(hashlib.sha512(raw).digest()).decode()
    if got != PINS[spec]: sys.exit(f'{spec}: hash is {got}, expected {PINS[spec]}')
    return tarfile.open(fileobj=io.BytesIO(raw))
def pack(name, tar, files):
    blobs = [(n, tar.extractfile('package/' + p).read()) for n, p in files]
    head = json.dumps([[n, len(b)] for n, b in blobs]).encode()
    raw = struct.pack('<I', len(head)) + head + b''.join(b for _, b in blobs)
    p = os.path.join(out, name); open(p, 'wb').write(gzip.compress(raw, 9, mtime=0)); print(name, len(raw), '->', os.path.getsize(p))
with tempfile.TemporaryDirectory() as tmp:
    os.makedirs(out, exist_ok=True)
    py = fetch('pyodide@314.0.8', tmp)
    pack('python.zbrun', py, [(n, n) for n in ('pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json')])
    jv = fetch('@live-codes/java-wasm@0.1.0', tmp); d = 'dist/teavm/'
    pack('java.zbrun', jv, [('runtime.mjs', d + 'compiler.wasm-runtime.js'), ('compiler.wasm', d + 'compiler.wasm'), ('deobfuscator.wasm', d + 'compiler.wasm-deobfuscator.wasm'),
                            ('compile-classlib.bin', d + 'compile-classlib-teavm.bin'), ('runtime-classlib.bin', d + 'runtime-classlib-teavm.bin')])
    th = fetch('three@0.188.0', tmp); os.makedirs(os.path.join(tmp, 'node_modules', 'three'))
    for m in th.getmembers():
        n = m.name[len('package/'):]
        if m.isfile() and (n == 'package.json' or n.startswith('build/') or n.startswith('examples/jsm/controls/')):
            p = os.path.join(tmp, 'node_modules', 'three', n); os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'wb').write(th.extractfile(m).read())
    open(os.path.join(tmp, 'e.js'), 'w').write("export * from 'three';\nexport {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';\n")
    subprocess.run(['npx', '--yes', ESBUILD, 'e.js', '--bundle', '--minify', '--format=iife', '--global-name=THREE', '--legal-comments=inline', '--outfile=three.js'], cwd=tmp, check=True)
    js = open(os.path.join(tmp, 'three.js'), 'rb').read(); assert b'</script' not in js.lower()
    open(os.path.join(out, 'three.min.js.gz'), 'wb').write(gzip.compress(js, 9, mtime=0)); print('three', len(js), '->', os.path.getsize(os.path.join(out, 'three.min.js.gz')))
