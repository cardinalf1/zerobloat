# zeroBloat

**Learn it. Skip the fluff.** zeroBloat is an offline study app that lives in one HTML file. Drag the curves until they make sense, mug up the exact words the examiner wants, and grind questions until you stop second-guessing. The file needs no account, no wifi and no server. The website adds an account, so your work follows you.

![zeroBloat home screen](screens/home.png)

## What's in it

- **Modules, not a fixed syllabus.** Each subject is a `.zbmod.json` module (board, class, subject, chapters). Import one from the Library and it shows up under its subject. Modules for the same board, class and subject merge into one subject, and their chapters go under the units of its syllabus: Subject, Unit, Chapter, Lesson.
- **Lessons as short screens** with predict-before-you-see gates, cloze, faded worked examples, sorting, cause-and-effect chains, labelled diagrams and inline feedback.
- **Interactive diagrams everywhere.** If it can be a curve, it's a curve you can move: sliders, draggable points and live tables, sandboxed in iframes.
- **Code you can run**: Python (with NumPy, pandas, matplotlib, seaborn, SciPy, SymPy and scikit-learn) and Java inside a lesson, with checks that mark the student's version. It runs in a sandbox on their own device, with no network and no access to the app. The Code tab in the side panel is a blank page for trying things.
- **3D scenes**: vectors, planes, surfaces, solids, fields and molecules to turn, zoom and change with sliders. Any block or question can have a "Run it live", "Step through it" or "See it in 3D" button.
- **Step through code**: go through a Python or Java program one line at a time, forwards and backwards, and watch every variable, list, object and function call change.
- **Mug-up cards** for definitions and laws, in exam wording.
- **Practice** (MCQ, numerical, short and long answer) with hesitation tracking. Answers that took too long count as shaky, even when right.
- **Blackbook for the SAT**: SAT subjects get a drill builder (section, skill, difficulty, length, timer, answers after each question or at the end), Desmos and a reference sheet pinned beside Math questions, drills you can leave and pick up later, rules notes, and `.blackbook` import. **Test mode** runs one module, a section or the full adaptive test (with the break) in Blackbook's own plain test room, keeps the clock honest if you close the tab, and ends with a score range and every question reviewed. Each miss links to the lesson that teaches it, lessons end with ten questions on the same skill, and misses can be sorted by reason. **Up next** picks what to do, and Stats keeps practice and tests apart, with pacing and test history. No question bank ships here.
- **Analytics**: why you lose marks, an exam-weighted score, what's due for review, and a grind calendar.
- **Glossary links**: hover a term for a quick definition, click it for its page.
- **Side panel** (press `/`; click outside a popup to put it away, `/` brings it back as it was) with search, an offline dictionary (WordNet), Wikipedia (online it reads zeroBloat's own copy of Simple English Wikipedia, without pictures and without contacting wikipedia.org, and a switch reads the full English one live instead; school mode filters both; offline it reads a `.zim` file you load, or nothing; articles are rebuilt as zeroBloat pages in your theme, with a contents row, an infobox card and folded references), a Desmos graph (2D and 3D) and a Desmos calculator. It opens as a floating popup: drag its top bar anywhere, drop it on the left or right edge to pin it, and drag its edge or corner to resize. Press ＋ to open more than one. Type a sum (`4+5*2`, `15% of 80`) to get the answer, or an equation (`y = x^2 - 3x`) to plot it in Desmos. The graph button in the top bar opens Desmos from anywhere. Search and side apps lock during practice.
- **Graphing calculator** for everyone: 2D, 3D and scientific, with sliders, tables, regressions, lists, inequalities and points to tap or drag. It's zeroBloat's own list and keypad (`source/calc/`), with GeoGebra drawing the graph. It comes from the website, so a downloaded copy of the app needs internet for it. Lesson graphs (the `desmos` and `desmos3d` blocks) and the graph buttons draw with it for anyone who doesn't have Desmos.
- **Desmos** for people who have it: live Desmos graphs inside lessons (the `desmos` block), an "Open in Desmos" button on every plot, and graphs under solutions. **Desmos 3D** too: a 3D graph tab in the side panel, `desmos3d` blocks, and a "Visualize in Desmos 3D" button on any block or question. No Desmos key or copy ships in this repository or in `dist/`: anyone who wants Desmos in a downloaded copy adds their own free key once (Settings › Desmos, key from desmos.com/my-api) and the app saves an offline copy in their browser. The key is not kept. On the website, Desmos is only for the people the admin switches it on for (Admin › People). The calculator comes from the site's own private storage, and the website never contacts desmos.com. That copy isn't in this repository.
- **Highlight anything** for a bubble in the iPhone's order: Copy, Look up, Translate, Search, Wikipedia, with Cut and Paste where you can type. Practice keeps only the copying ones, and a teacher's test or exam has no bubble.
- **Translation on your device**: Hindi, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Urdu, French, Spanish and German, with the engine and models Firefox uses. Each language is one download (15 to 28 MB), then it works offline and the text never leaves the device.
- **Backups**: export everything (modules and progress) as one `.zerobloat` file and restore it on any device. Restores merge by id.
- **Make a module**: eight quick questions (board, class, subject, chapters, depth, voice, what you can attach, which AI) turn into one prompt. Claude gets the whole module-making skill and gives back a finished file. ChatGPT, Gemini and others get a short prompt and send small files, one part at a time: add each part, type "next", and zeroBloat joins them. Attach any documents you like, from any publisher; the syllabus decides what goes in.
- **Themes** that change the logo, buttons, cards, headings and type, not just the colours: Bubblegum (default, light), Chalkboard, Notebook, Grape soda, Midnight, Synthwave, Brutal mono and Night graph, plus the Linux favourites (Catppuccin Mocha, Macchiato, Frappé and Latte, Gruvbox, Nord, Dracula, Tokyo Night, Rosé Pine, Everforest, One Dark, Solarized) in a terminal layout. Every theme has a dark and a light version (the ☾/☀ button). Build your own in Settings, and copy or paste it as code. Shooting stars cross the background now and then (off in Settings).

![Subject page](screens/subject.png)

### Online, if you want it (2.0)
- **Accounts:** a username and a password, no email. Progress, stats, notes, themes, settings, question banks and your own modules follow you to every device. The website needs one; the downloaded file doesn't.
- **Marketplace:** add modules other people made. Send yours in and it goes up once an admin has checked it. Until then it's private.
- **Classes:** teachers write, paste or pick questions with an answer key, set homework, tests and exams, and send grades and feedback back. They see the class topic by topic and each student answer by answer, and download it all as CSV. Students join with a code, see exactly what gets shared first, and get a dashboard of their grades.
- **Exams:** papers with sections, choices, an answer key and grades. Teachers watch live, mark question by question and release results. An AI can suggest marks to the teacher; students have no access to it.
- **No internet:** everything else keeps working, and changes are saved to your account when you're back. See [docs/HOSTING.md](docs/HOSTING.md).

## Get it

Download [`dist/zeroBloat.html`](dist/zeroBloat.html) (no modules in it) or [`dist/zeroBloat_with_economics.html`](dist/zeroBloat_with_economics.html) (ISC Class XII Economics built in), and open it in Chrome, Edge, Firefox or Safari. That's it. On the file page, use the download button ("Download raw file").

To add another module, go to Library, then **+ Add module**, and pick a `.zbmod.json` file such as [`modules/isc-xii-economics.zbmod.json`](modules/isc-xii-economics.zbmod.json).

The SAT module isn't in this repository. On the website it's only for accounts the admin gives it to.

## Modules

| Module | Covers |
|---|---|
| [ISC Class XII Economics](modules/isc-xii-economics.zbmod.json) | Paper I units (iv) to (vii): Laws of Returns, Cost and Revenue, Producer's Equilibrium, Forms of Market, Equilibrium under Perfect Competition. 141 original ISC-style questions, 101 mug cards, 106 glossary terms, interactive diagrams for every curve. |

Want to write one? Read [`MODULE_FORMAT.md`](MODULE_FORMAT.md). The [`teacher-skill/`](teacher-skill/) folder has a Claude skill that builds and validates modules for you.

## Build from source

You need Python 3.9 or later. There are no other dependencies.

```sh
python3 source/build.py                 # zeroBloat.html, with no modules in it
python3 source/build.py OUT.html --empty   # no modules at all
python3 source/build.py --bundle        # zeroBloat_with_modules.html, every module in modules/ built in
python3 source/build.py OUT.html modules/isc-xii-economics.zbmod.json   # custom build
```

Flags: `--desmos PATH` builds in a Desmos `calculator.js` you have; only for your own private copy, never commit or share a file built that way. `--no-dict` leaves out the WordNet dictionary (about 5.6 MB) and `--no-wiki` leaves out the libzim WebAssembly engine (about 3 MB; the pure-JS ZIM reader stays). The full app is about 11 MB.

`--run` puts the Python and Java engines inside the file (about 14 MB more). Without it they are downloaded from the website the first time someone presses Run, checked, and kept in the browser. Python libraries are always fetched that way. `source/tools/mkrun.py` updates the engines and `source/tools/libs.py` the libraries.

Rebuild the Economics module after editing its lessons:

```sh
python3 -I econ/v2/build_v2.py          # writes econ/ and modules/ copies of isc-xii-economics.zbmod.json
```

Lesson screens live in `econ/v2/` (`l1.py` to `l5.py`, interactives in `econ/v2/ix/`). Syllabus, questions, mug cards and glossary live in `econ/source/`. Bump the module `version` on every content change, or open apps won't pick it up.

Past-paper questions (PYQs) are not in this repository. If you have a question bank in the expected format, put it at `econ/pyq/isc_class12_economics_chapterwise_2023_2027.json` and the build adds the matching questions, tagged by year and paper.

### Layout

```
source/            app source: src/ (app.js, rich.js, levels.js, blackbook.js, bbtest.js, bbloop.js, blocks.js, features.js, select.js, translate.js, desmos.js, home.js, maker.js, theme.js, zim.js, wiki.js, app.css, index.html),
                   assets/ (dictionary, libzim, example module, bundled skill), fonts/, build.py,
                   examples/ (browser tests), tools/, skill-tools/ (generates the module skill)
source/blackbook/  code taken from Blackbook: the test room and test builder, and its AI coach (switched off, nothing calls it)
econ/              ISC Economics module source and built module
modules/           ready-to-import modules
teacher-skill/     the zerobloat-module skill (SKILL.md + zip)
dist/              prebuilt apps (empty, and with Economics)
MODULE_FORMAT.md   module JSON spec
```

### Tests

The scripts in `source/examples/` drive a built HTML file in headless Chrome with Playwright. `smoke_test.py` takes the file as an argument:

```sh
pip install playwright
python3 source/examples/smoke_test.py zeroBloat.html
```

`blackbook_test.py`, `test_mode_test.py` and `loop_test.py` take a build that has an SAT module and Desmos in it (see its header).

`live_test.js` covers the code runner and 3D scenes, including programs and modules that try to break out. It needs Node, Playwright and a build made with `--run`. GitHub runs it in Chromium, Firefox and WebKit on every pull request that touches them.

`calc_test.js` covers the graphing calculator. It needs Node, Playwright and a website build with the calculator's files in it: `python3 source/build.py --web _site && python3 source/tools/calc.py _site/calc`. GitHub runs it in Chromium, Firefox and WebKit.

`desmos3d_test.js` covers Desmos 3D and needs a private build with `--desmos` (see its header).

The other scripts (`blocks_test.py`, `feature_test.py`, `subject_test.py`, `wiki_test.py` and friends) are development checks with hard-coded paths at the top; edit those before running them.

## Licence

zeroBloat's code is GPL-3.0 (see [`LICENSE`](LICENSE)), because the full build bundles libzim, which is GPL-3.0. Bundled fonts, the WordNet dictionary and fzstd keep their own licences; see [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

zeroBloat is not affiliated with or endorsed by CISCE.
