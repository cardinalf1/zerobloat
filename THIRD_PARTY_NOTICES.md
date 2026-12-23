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

Because the full build links libzim (GPL-3.0), the built `zeroBloat.html` is distributed under GPL-3.0. A build made with `--no-wiki` leaves libzim out.

WordNet 3.0 Copyright 2006 by Princeton University. All rights reserved. WordNet is a registered trademark of Princeton University.

Offline Wikipedia (`.zim`) files are not part of this repository. You load your own; their articles are licensed by their authors (usually CC BY-SA).

ISC and CISCE are names of the Council for the Indian School Certificate Examinations. zeroBloat is not affiliated with or endorsed by CISCE. The Economics module follows the published ISC syllabus; its practice questions are original. Past-paper questions are not included in this repository.
