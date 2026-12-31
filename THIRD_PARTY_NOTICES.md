# Third-party notices

zeroBloat's own code is released under the GNU GPL v3 (see `LICENSE`). The built single-file app bundles the following third-party parts. Their licence texts are in `licenses/`.

| Component | Where | Licence |
|---|---|---|
| libzim (compiled to WebAssembly, from the Kiwix project) | `source/assets/libzim-wasm.js`, `libzim-wasm.wasm` | GPL-3.0, `licenses/GPL-3.0-libzim.txt` |
| fzstd by Arjun Barrett | `source/assets/fzstd.umd.js` | MIT, `licenses/MIT-fzstd.txt` |
| KaTeX 0.16.22 by Khan Academy and contributors (code, CSS and maths fonts) | `source/assets/katex/` | MIT, `licenses/MIT-KaTeX.txt` |
| Blackbook by Blackbook Contributors (its test room and test builder; its AI coach code, included but switched off; the Blackbook tab also follows its drill rules) | `source/blackbook/`, `source/assets/bb-*` | MIT, `licenses/MIT-Blackbook.txt` |
| React 19, React DOM and Scheduler by Meta Platforms, Inc. and affiliates (in the test room) | `source/assets/bb-room.js` | MIT, `licenses/MIT-React.txt` |
| Zustand 5 by Paul Henschel (in the test room) | `source/assets/bb-room.js` | MIT, `licenses/MIT-Zustand.txt` |
| clsx 2 by Luke Edwards (in the test room) | `source/assets/bb-room.js` | MIT, `licenses/MIT-clsx.txt` |
| Tailwind CSS 4 by Tailwind Labs, Inc. (the test room's styles) | `source/assets/bb-room.css` | MIT, `licenses/MIT-Tailwind.txt` |
| Princeton WordNet 3.0 (converted to `wordnet.zbdict`) | `source/assets/wordnet.zbdict` | WordNet 3.0 licence, `licenses/WordNet-3.0.txt` |
| Inter and Inter Display by Rasmus Andersson | `source/fonts/Inter*.woff2` | SIL Open Font License 1.1, `licenses/OFL-Inter.txt` |
| Bricolage Grotesque (variable, by Mathieu Triay) | `source/fonts/BricolageGrotesque-Variable.woff2` | SIL Open Font License 1.1, `licenses/OFL-Bricolage.txt` |
| JetBrains Mono | `source/fonts/JetBrainsMono*.woff2` | SIL Open Font License 1.1, `licenses/OFL-JetBrainsMono.txt` |
| three.js 0.188.0 by the three.js authors (with OrbitControls), for 3D scenes | `source/assets/run/three.min.js.gz` | MIT, `licenses/MIT-three.txt` |
| Pyodide 314.0.8 by the Pyodide contributors, which runs Python. Source: https://github.com/pyodide/pyodide | `source/assets/run/python.zbrun` | MPL-2.0, `licenses/MPL-2.0-Pyodide.txt` |
| CPython 3.14 and its standard library (inside Pyodide) | `source/assets/run/python.zbrun` | PSF License, `licenses/PSF-Python.txt` |
| @live-codes/java-wasm 0.1.0, with TeaVM, which builds and runs Java. Source: https://github.com/live-codes/java | `source/assets/run/java.zbrun` | Apache-2.0, `licenses/Apache-2.0-java-wasm.txt` |
| javac from OpenJDK 25 (inside java-wasm) | `source/assets/run/java.zbrun` | GPL-2.0 with the Classpath Exception; the notice, full text and where to get the source are in `licenses/GPL-2.0-CPE-OpenJDK-javac.md` |
| Bergamot translator 0.4.9 by the Browser.mt project and Mozilla, which runs translation. Source: https://github.com/browsermt/bergamot-translator | `source/assets/tr/engine.zbrun` | MPL-2.0, `licenses/MPL-2.0-Pyodide.txt` (the same licence text) |

The website also hosts Firefox's translation models by Mozilla (MPL-2.0), unchanged, listed with their hashes in `source/assets/tr/langs.json`. Source: https://github.com/mozilla/translations

The code runner's engines are unchanged copies from npm, packed together by `source/tools/mkrun.py`, which pins their hashes. They run as separate programs in a sandboxed worker.

The website also hosts Python libraries that are not in this repository: NumPy, pandas, matplotlib, seaborn, SciPy, SymPy, scikit-learn, statsmodels, NetworkX, Pillow and what they need. They are unchanged wheels from Pyodide and PyPI, listed with their hashes in `source/assets/run/libs.json`. Each wheel carries its own licence (BSD, MIT, PSF-style, Apache-2.0 or MIT-CMU).

Because the full build links libzim (GPL-3.0), the built `zeroBloat.html` is distributed under GPL-3.0. A build made with `--no-wiki` leaves libzim out.

WordNet 3.0 Copyright 2006 by Princeton University. All rights reserved. WordNet is a registered trademark of Princeton University.

The website also hosts the two parts of its graphing calculator that are not in this repository, downloaded and checked by `source/tools/calc.py`:

- GeoGebra Math Apps Bundle 5.4.916.2, © International GeoGebra Institute, https://www.geogebra.org. Free for non-commercial use, with credit, under https://www.geogebra.org/license. The files are unchanged, apart from leaving out texts in other languages. It runs as a separate program in a frame of its own and is not covered by this repository's GPL. zeroBloat is not affiliated with or endorsed by GeoGebra. GeoGebra® is a registered trademark of International GeoGebra Institute.
- MathLive 0.112.1 by Arno Gourdol, https://github.com/arnog/mathlive, MIT, `licenses/MIT-MathLive.txt`.

The website also hosts a copy of Simple English Wikipedia, made from Kiwix's edition without pictures (https://download.kiwix.org/zim/wikipedia/) by `source/tools/wikipack.py`, which removes styles, navigation boxes and page furniture. The text is by Wikipedia's contributors under CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). Every article in the app links to its original, where the authors are listed.

Offline Wikipedia (`.zim`) files are not part of this repository. You load your own; their articles are licensed by their authors (usually CC BY-SA).

ISC and CISCE are names of the Council for the Indian School Certificate Examinations. zeroBloat is not affiliated with or endorsed by CISCE. The Economics module follows the published ISC syllabus; its practice questions are original. Past-paper questions are not included in this repository.
