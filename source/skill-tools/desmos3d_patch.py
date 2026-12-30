"""Adds Desmos 3D (the `desmos3d` block and the "Visualize in Desmos 3D" button) to a zerobloat-module SKILL.md or MODULE_FORMAT.md. Safe to run twice.
usage: python3 desmos3d_patch.py FILE [FILE ...]   (run it last, after docs_patch.py)"""
import re, sys
ROW = '| `desmos3d` | `title`, `expressions` [Desmos LaTeX or objects], `range` or `bounds`, `height`, `caption` | A live Desmos 3D graph: surfaces, planes, lines, vectors and solids to turn, with sliders and equations they can edit. Also a button on any block or question. See "Desmos 3D". |\n'
DOC = r'''**Desmos 3D: `desmos3d` (app 2.19+)**
Any block and any question can carry `desmos3d`. The app adds a **Visualize in Desmos 3D** button under it that opens the graph right there (on a question, after answering, next to the solution). Add one wherever a step or a solution has an equation, plane, line, vector or surface in x, y and z, so the student can turn it round and change the numbers.
```json
{ "type": "md", "md": "Put the line into the plane: $(1+t)+2t+2(1+t)=6$, so $t=\\frac{3}{5}$.",
  "desmos3d": { "button": "See where they meet", "range": 5, "expressions": [
    { "latex": "x+2y+2z=k", "color": "#7aa7ff" },
    { "latex": "k=6", "sliderBounds": { "min": "0", "max": "10", "step": "1" } },
    { "latex": "\\left(1,0,1\\right)+t\\left(1,1,1\\right)", "parametricDomain": { "min": "-5", "max": "5" } },
    { "latex": "M=\\left(1.6,0.6,1.6\\right)", "color": "#ff5c8a" } ] } }
```
When the graph is the lesson, use it as a block of its own: `{ "type": "desmos3d", "title": "...", "expressions": [...], "caption": "..." }`.
- What it draws: surfaces (`z=x^2-y^2`, `x^2+y^2+z^2=9`, `z=\\sin(x)\\cos(y)`), planes (`x+2y+2z=6`), points (`(1,2,3)`), `\\operatorname{vector}(A,B)`, `\\operatorname{segment}(A,B)`, `\\operatorname{triangle}(A,B,C)`, `\\operatorname{sphere}(A,r)`, lines and curves in `t` (`(\\cos t,\\sin t,t/5)`), surfaces in `u` and `v` (`(u,v,uv)`), and parts of a surface (`z=x^2+y^2\\left\\{z<4\\right\\}`).
- Lines and curves in `t` only run from 0 to 1 unless you give `parametricDomain`. For `u` and `v` it is `parametricDomain3Du` and `parametricDomain3Dv`.
- Vector maths works on named points: with `a=(3,0,0)` and `b=(1,2,1)`, `a\\times b` is the cross product, `a\\cdot b` the dot product, `\\left|a\\right|` the length. A plane from its normal: `n\\cdot(x,y,z)=6`. Don't write `\\vec{a}`, `\\hat{i}` or column vectors here.
- An equation without z draws a flat curve on the floor of the box. For the upright plane or surface, add `0z`: `x+y+0z=1`, `x^2+y^2+0z=4` for a cylinder.
- Points don't show labels in 3D. Name them (`M=(1,2,3)`), give each its own colour, and say in the text which colour is which.
- `range: 5` shows -5 to 5 every way. Different ends: `"bounds": { "x": [0, 4], "y": [0, 4], "z": [0, 8] }`. Everything important has to fit inside. `button` stays under 30 characters.
- `scene3d` or `desmos3d`? `desmos3d` for equations the student should read, type and change. `scene3d` for missions, goals and live readouts, and for things without an equation (molecules, fields). `scene3d` also works for students with no Desmos, so never put the only explanation in a `desmos3d` graph.
- At most 8 expressions and 3 sliders, a colour for each thing the text talks about, and work out every number: a point that should lie on the plane has to satisfy it. As a block it needs a `predict` before it or an `mcq` after it, like `plot`.

'''
NOTE = '**Desmos 3D (app 2.19+):** wherever a step or a solution has an equation, plane, line, vector or surface in x, y and z, add a `desmos3d` button under it. Skip it where a flat graph shows the same thing.'
EASY = '`@desmos3d` (one equation, point or vector a line, `range: 5`, `| -5 to 5` after a slider or a line in `t`; with a `button:` line it becomes a button on the item or question above it)'
CHECK = """            r = b.get('desmos3d') if b.get('type') != 'desmos3d' else b
            if r is not None and not r.get('expressions'): err.append(s['id'] + ': desmos3d in block ' + str(i) + ' has no expressions')
"""
for f in sys.argv[1:]:
    s = open(f, encoding='utf-8').read()
    if '`desmos3d`' in s: print('already has Desmos 3D:', f); continue
    def once(a, b):
        global s
        assert s.count(a) == 1, '%s: expected once, found %d times: %s' % (f, s.count(a), a[:70]); s = s.replace(a, b)
    row = re.search(r'\| `desmos` \|[^\n]*\n', s).group(0); once(row, row + ROW)
    once('**3D scenes: `scene3d` (app 2.5+)**\n', DOC + '**3D scenes: `scene3d` (app 2.5+)**\n')
    m = re.search(r'\n( *)(- )?\*\*Live code and 3D[^\n]*\n', s); assert m, f + ': no Live code note'
    s = s[:m.end()] + m.group(1) + (m.group(2) or '') + NOTE + '\n' + s[m.end():]
    if '`@plot` `@desmos` ' in s: once('`@plot` `@desmos` ', '`@plot` `@desmos` ' + EASY + ' ')
    if "'run', 'scene3d'):" in s:
        once("'basis', 'desmos', 'run', 'scene3d'):", "'basis', 'desmos', 'desmos3d', 'run', 'scene3d'):")
        once("('interactive', 'plot', 'desmos', 'scene3d'):", "('interactive', 'plot', 'desmos', 'desmos3d', 'scene3d'):")
        once("'steps', 'desmos', 'run', 'scene3d') for b", "'steps', 'desmos', 'desmos3d', 'run', 'scene3d') for b")
        at = "            if b.get('type') in ('mcq', 'predict') and len(b.get('feedback')"; once(at, CHECK + at)
    open(f, 'w', encoding='utf-8').write(s); print('patched', f)
