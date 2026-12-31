"""Adds the optional Desmos block to a zerobloat-module SKILL.md or to MODULE_FORMAT.md. Safe to run twice.
usage: python3 desmos_patch.py FILE [FILE ...]   (make.py output, teacher copy, Raghav's copy, MODULE_FORMAT.md)"""
import sys, re
ROW = "| `desmos` | `title`, `expressions` [Desmos LaTeX or objects], `bounds`, `height`, `caption` | **Optional.** A live Desmos graph inside the lesson, with sliders, plus a button that opens it in the big Desmos graph in the side panel. See below. |"
DOC = r'''**`desmos` (optional, app 1.2+)**
zeroBloat has Desmos built in: a full graphing calculator and a scientific calculator in the side panel, and live Desmos graphs inside lessons. Use it when it makes something click that a `plot` or `interactive` can't do as well: families of curves with sliders, inequalities and shaded regions, tables of points with a line of best fit, regressions, parametric or polar curves, transformations, `f(x)` vs `f'(x)` side by side, or a question where the fastest method is "type it into Desmos". It's a tool, not a requirement: plenty of lessons need none.
```json
{ "type": "desmos", "title": "Where do supply and demand meet?", "height": 380,
  "expressions": [
    { "latex": "a=10", "sliderBounds": { "min": "5", "max": "20", "step": "1" } },
    { "latex": "y=a-x", "color": "#7aa7ff" },
    { "latex": "y=2+x", "color": "#ff8f6b" },
    { "latex": "\\left(\\frac{a-2}{2},\\frac{a+2}{2}\\right)", "label": "E", "showLabel": true }
  ],
  "bounds": { "left": 0, "right": 20, "bottom": 0, "top": 20 },
  "caption": "Drag `a` and watch E slide along supply." }
```
- `expressions` are Desmos LaTeX (escape backslashes in JSON: `\\frac`, `\\left(`). A plain string works too: `"y=x^2"`. Objects take any Desmos expression field: `latex`, `color`, `sliderBounds`, `hidden`, `label`, `showLabel`, `lineStyle` (`"DASHED"`), `points`, `lines`. A table is `{ "type": "table", "columns": [ { "latex": "x_1", "values": ["1","2","3"] }, { "latex": "y_1", "values": ["2","4","5"] } ] }`.
- `bounds` sets the visible window. `height` is 240 to 640 px (default 380). `"list": false` hides the expression list, `"lock": true` stops panning.
- Single-letter slider names (`a`, `k`) or subscripts (`P_1`). Desmos treats `ab` as `a*b`.
- Same learning rules as `plot`: a `predict` before it (or an `mcq` after), one idea per graph, labels on the graph.
- Any `plot` block also gets an "Open in Desmos" button automatically, and any `plot` or question can carry `"desmos": { "expressions": [...], "bounds": {...} }` to choose exactly what that button (or, for a question, the graph under the solution) shows.
- Everyone sees these graphs. Some students have Desmos and the rest get zeroBloat's own graphing calculator, which reads the same expressions, so don't write "click the Desmos button" in the text. It has no Desmos actions (`a -> a+1`), polar shading (`r < 2`), `with`, or Desmos geometry, so leave those out. With no internet a downloaded copy may only list the expressions: never put the only explanation inside the graph.
'''
NOTE = "- **Optional Desmos (app 1.2+):** you can use a `desmos` block for a live Desmos graph in a lesson, or add `\"desmos\": {\"expressions\": [...], \"bounds\": {...}}` to a question so its solution shows the graph. Use it where it helps (inequalities, regressions, families of curves, transformations, \"solve it in Desmos\" methods). Don't force it."
for f in sys.argv[1:]:
    s = open(f, encoding='utf-8').read()
    if '`desmos`' in s: print('already has desmos:', f); continue
    n0 = len(s)
    # table row after the plot row
    s = re.sub(r'(\| `plot` \| see below \| [^\n]*\|\n)', lambda m: m.group(1) + ROW + '\n', s, count=1)
    # doc after the plot section's expressions paragraph
    s = re.sub(r'(Expressions (?:may )?use `x`, the param ids[^\n]*\n)', lambda m: m.group(1) + '\n' + DOC, s, count=1)
    # validator: allow the block type, and count it as an interactive that needs a predict gate
    s = s.replace("'anatomy', 'basis'):", "'anatomy', 'basis', 'desmos'):")
    s = s.replace("if b.get('type') in ('interactive', 'plot'):", "if b.get('type') in ('interactive', 'plot', 'desmos'):")
    s = s.replace("if not any(b.get('type') in ('interactive', 'plot', 'steps') for b", "if not any(b.get('type') in ('interactive', 'plot', 'steps', 'desmos') for b")
    # a pointer in the checklist / workflow
    s = re.sub(r'(\n## Checklist for an AI writing a module\n)', lambda m: m.group(1) + NOTE + '\n', s, count=1)
    if NOTE not in s: s = re.sub(r'(\n3\. Write the lessons[^\n]*\n)', lambda m: m.group(1) + '   ' + NOTE[2:] + '\n', s, count=1)
    assert ROW in s and 'type": "desmos"' in s, f + ': could not place the Desmos docs'
    open(f, 'w', encoding='utf-8').write(s); print('patched', f, n0, '->', len(s))
