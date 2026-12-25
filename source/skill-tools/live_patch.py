"""Adds code that runs (`run`, `live`) and 3D scenes (`scene3d`, `view3d`) to a zerobloat-module SKILL.md or to MODULE_FORMAT.md. Safe to run twice.
usage: python3 live_patch.py FILE [FILE ...]   (run it after desmos_patch.py: the new parts go right after the Desmos ones)"""
import sys, re
ROWS = """| `run` | `lang`: `python` or `java`, `code`, `title`, `task`, `tests`, `solution`, `seconds` | Code the student edits and runs inside the lesson, with optional checks. See "Code that runs". |
| `scene3d` | `objects`, `params`, `range`, `camera`, `readouts`, `goal`, `mission`, `caption` | A 3D scene they can turn, zoom and change with sliders: vectors, planes, surfaces, solids, molecules, fields. Only data, no code. See "3D scenes". |"""
DOC = r'''**Buttons: "Run it live" and "See it in 3D" (app 2.5+)**
Any block and any question can carry `live` (the fields of a `run` block) or `view3d` (the fields of a `scene3d` block), or both. The app adds a button under it that opens the code or the scene right there. On a question the buttons appear after answering, next to the solution. `"button"` changes the words on it (keep it under 30 characters).
```json
{ "type": "md", "md": "$\\vec a \\cdot \\vec b = |a||b|\\cos\\theta$ asks how much of **a** goes along **b**.",
  "view3d": { "button": "See the shadow in 3D", "range": 4, "objects": [
    { "type": "vector", "to": [3, 0, 0], "label": "b" }, { "type": "vector", "to": [2, 0, 2], "label": "a" },
    { "type": "angle", "from": [3, 0, 0], "to": [2, 0, 2] } ] },
  "live": { "lang": "python", "code": "a, b = [2, 0, 2], [3, 0, 0]\nprint(sum(x * y for x, y in zip(a, b)))" } }
```
Use a button when the code or the scene is an extra look at something already explained. Use a full `run` or `scene3d` block when it is the lesson.

**Code that runs: `run` (app 2.5+)**
```json
{ "type": "run", "lang": "python", "title": "Factorial", "task": "Finish `fact(n)`, then press **Check my code**.",
  "code": "def fact(n):\n    # your code here\n    return 0\n\nn = int(input(\"n? \"))\nprint(fact(n))\n",
  "tests": [ { "name": "5!", "input": "5", "expect": "120" }, { "name": "0! is 1", "input": "0", "expect": "1" },
             { "name": "called from code", "input": "1", "after": "print(fact(6))", "expect": "720" } ],
  "solution": "def fact(n):\n    return 1 if n < 2 else n * fact(n - 1)\n\nn = int(input(\"n? \"))\nprint(fact(n))\n" }
```
- `code` is what they start with. Leave a gap or a bug for them to fix instead of a finished program, and say what to do in `task`. In JSON, line breaks are `\n` and quotes are `\"`.
- `tests` (up to 12) add **Check my code**. Each runs the program with `input` (what gets typed, one line each) and compares what is printed with `expect`. Prompts are fine: only the end of the output has to match. `after` adds lines to the end of the program (Python), so a function can be tested on its own. `solution` shows after their first try.
- `seconds` is the time limit, 1 to 30 (default 10). `input()`, `Scanner` and `BufferedReader` work: the student types into the output box.
- **Python** is 3.14 with its standard library, plus NumPy, pandas, matplotlib, seaborn, SciPy, SymPy, scikit-learn, statsmodels, NetworkX and Pillow. Just `import` them. Charts appear under the code: finish with `plt.show()`. No `pip install`, no internet and no data files, so type small data into the program or use `sklearn.datasets.load_iris()`. `sns.load_dataset()` needs the internet and does not work.
- The first run downloads Python (6 MB) or Java (4 MB) once, and each library once. Prefer plain Python when a library adds nothing.
- **Java** is one file with a `main` method, in Java 25 with the usual `java.lang` and `java.util` classes. No files, windows (Swing) or network. Two differences from a normal computer: using `null` or a wrong array index stops the program with the right message, but `catch` can't catch it; and a wrong cast such as `(Integer) obj` goes unnoticed. So don't build a lesson on catching `NullPointerException`, `ArrayIndexOutOfBoundsException` or `ClassCastException`. Dividing by zero, `NumberFormatException`, `ArrayList` and `String` index errors and your own exceptions can be caught as usual.
- Run every program and every test yourself before handing over, if you can run code. If you can't, read them line by line and say which ones you did not run.

**3D scenes: `scene3d` (app 2.5+)**
Use one when flat paper hides the idea: vectors in space, planes and lines, surfaces, solids of revolution, magnetic and electric fields, molecule shapes, crystal cells. Don't use 3D for something a flat graph shows just as well, and never for 3D bar or pie charts. `z` points up.
```json
{ "type": "scene3d", "title": "a x b, live", "mission": "Turn b until the cross product disappears.", "range": 4, "camera": [32, 22, 1],
  "params": [ { "id": "k", "label": "Turn b", "min": 0, "max": 180, "step": 5, "value": 70, "unit": "°" } ],
  "objects": [
    { "type": "vector", "to": [2, 0, 0], "label": "a" },
    { "type": "vector", "to": ["2*cos(rad(k))", "2*sin(rad(k))", 0], "label": "b" },
    { "type": "vector", "to": [0, 0, "4*sin(rad(k))"], "label": "a × b" } ],
  "readouts": [ { "label": "|a × b|", "expr": "4*abs(sin(rad(k)))" } ],
  "goal": { "when": "k < 1 || k > 179", "say": "Parallel vectors make no area, so there is no cross product." } }
```
- Every number can be a formula in quotes: slider ids, `t`, `+ - * / ^ ( )`, comparisons, `? :`, `&& ||`, and `sin cos tan asin acos atan atan2 sqrt cbrt abs log exp min max pow floor ceil round sign hypot sinh cosh tanh deg rad PI E`. Angles are in radians: write `sin(rad(k))` for degrees. `t` is the seconds since it started, and using it adds a Play button.
- Objects: `vector` {to, from, components}, `point` {at, size}, `line` {from, to or through, dir; dash}, `plane` {normal with through or d (n·r = d), or u and v}, `surface` {z of `x`, `y`; or x, y, z of `u`, `v` with ranges `"u": [0, "2*PI"]`, `"v"`}, `curve` {x, y, z of `s`; from, to}, `sphere` {at, r}, `box` {at (centre), size}, `cylinder` and `cone` {from, to, r}, `polygon` {points}, `angle` {at, from, to: two directions; r}, `text` {at, text}, `field` {x, y, z of `x`, `y`, `z`; n arrows a side, 2 to 7}, `molecule` {atoms: [{el, at}], bonds: [[0, 1, order]]}.
- Any object also takes `label` (put live numbers in braces: `"area {2*k}"`), `color` (`"0"` to `"4"` for the theme's colours, or `ok` `bad` `warn` `acc` `muted`), `opacity`, `thick` and `show` (a condition, such as `"k > 3"`).
- `range` is how far the box reaches: `4` means -4 to 4 every way, or `{"x": [0, 5], "y": [-2, 2], "z": [0, 6]}`. `camera` is [angle round, angle up, zoom]. `axes: false`, `grid: false` and `ticks: false` hide those. `axisLabels: ["x", "y", "z"]`, `spin: true`, `play: false`, `height` 260 to 720 (default 420), `alt` (a sentence for screen readers).
- Same learning rules as `plot`: a `predict` before it (or an `mcq` right after), one idea, one or two sliders, a `mission`, and a `goal` that tells them when they got there. At most 6 sliders, 80 objects and 8 readouts. A mistake in a scene shows as a message in it, so import the module and look at every scene.
- Need something these can't do? An `interactive` with `"use3d": true` gets three.js as `THREE`, and `zb.scene3d(element, scene)` with the same fields.
'''
NOTE = "- **Live code and 3D (app 2.5+):** for computer science, data, statistics or any method a student should try, add a `run` block or a `live` button (Python or Java, with checks). For anything that lives in space (vectors, planes, solids, fields, molecules), add a `scene3d` block or a `view3d` button. Use them where they teach something, not in every lesson."
CS = "- **Computer Science:** dry-run trace tables linked to highlighted code lines, reorder-the-scrambled-lines problems, output prediction."
for f in sys.argv[1:]:
    s = open(f, encoding='utf-8').read()
    if '`scene3d`' in s: print('already has live code and 3D:', f); continue
    n0 = len(s)
    s = re.sub(r'(\| `desmos` \|[^\n]*\n)', lambda m: m.group(1) + ROWS + '\n', s, count=1)
    s = re.sub(r'(- Desmos needs each student to add[^\n]*\n)', lambda m: m.group(1) + '\n' + DOC, s, count=1)
    s = s.replace("'basis', 'desmos'):", "'basis', 'desmos', 'run', 'scene3d'):")
    s = s.replace("if b.get('type') in ('interactive', 'plot', 'desmos'):", "if b.get('type') in ('interactive', 'plot', 'desmos', 'scene3d'):")
    s = s.replace("('interactive', 'plot', 'steps', 'desmos') for b", "('interactive', 'plot', 'steps', 'desmos', 'run', 'scene3d') for b")
    s = s.replace("for b in blocks):\n            print('note: lesson with no check in it:'", "or b.get('tests') for b in blocks):\n            print('note: lesson with no check in it:'")
    CHECK = """            for r in [b if b.get('type') == 'run' else None, b.get('live')]:
                if r and (r.get('lang') not in ('python', 'java') or not r.get('code')): err.append(s['id'] + ': run block ' + str(i) + ' needs code, and lang python or java')
                for t in (r or {}).get('tests', []):
                    if 'expect' not in t: err.append(s['id'] + ': a test in run block ' + str(i) + ' has no expect')
            for r in [b if b.get('type') == 'scene3d' else None, b.get('view3d')]:
                if r is not None and not r.get('objects'): err.append(s['id'] + ': scene3d block ' + str(i) + ' has no objects')
"""
    at = "            if b.get('type') in ('mcq', 'predict') and len(b.get('feedback')"
    if at in s: s = s.replace(at, CHECK + at, 1)
    if CS in s: s = s.replace(CS, CS + ' Every program in the lesson runs: a `run` block with a gap or a bug and `tests`, after a prediction of its output.', 1)
    m = re.search(r'\n( *)(?:- )?\*\*Optional Desmos[^\n]*\n', s); assert m, f + ': no Desmos note'
    s = s[:m.end()] + (m.group(1) + NOTE[2:] if m.group(1) else NOTE) + '\n' + s[m.end():]
    assert ROWS in s and DOC in s and NOTE[2:] in s, f + ': could not place the docs'
    open(f, 'w', encoding='utf-8').write(s); print('patched', f, n0, '->', len(s))
