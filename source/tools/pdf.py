#!/usr/bin/env python3
"""PDF.js, which reads the words of a PDF in the browser so that zeroBloat can check whether a syllabus or paper is real.
usage: python3 pdf.py DEST       downloads it from npm, checks its hash, and puts the three files the site needs into DEST (the website build does this)
PDF.js is Mozilla's, under the Apache License 2.0. It's kept out of the repo. Set PDF_FROM to use a folder with the .tgz instead of the net."""
import hashlib, io, os, sys, tarfile, time, urllib.request
NAME, SHA = 'pdfjs-dist-4.10.38.tgz', '1011b38553532d7078c59f26b15a471f8dae00f101b60e2add9b8511737a1ce0'
KEEP = {'package/legacy/build/pdf.min.mjs': 'pdf.min.mjs', 'package/legacy/build/pdf.worker.min.mjs': 'pdf.worker.min.mjs', 'package/LICENSE': 'LICENSE.txt'}
def fetch():
    local = os.environ.get('PDF_FROM')
    for i in range(4):
        try:
            b = open(os.path.join(local, NAME), 'rb').read() if local else urllib.request.urlopen('https://registry.npmjs.org/pdfjs-dist/-/' + NAME, timeout=120).read()
            if hashlib.sha256(b).hexdigest() != SHA: raise ValueError(NAME + ' is not the file we checked')
            return b
        except Exception as e:
            if i == 3 or local: raise
            print('again:', e); time.sleep(4 * 2 ** i)
if __name__ == '__main__':
    os.makedirs(sys.argv[1], exist_ok=True)
    with tarfile.open(fileobj=io.BytesIO(fetch())) as t:
        for a, b in KEEP.items(): open(os.path.join(sys.argv[1], b), 'wb').write(t.extractfile(a).read())
    print('PDF.js is in', sys.argv[1])
