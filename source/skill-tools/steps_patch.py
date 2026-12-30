"""Adds stepping through code (`trace`, app 2.20+) to a zerobloat-module SKILL.md or to MODULE_FORMAT.md. Safe to run twice.
usage: python3 steps_patch.py FILE [FILE ...]   (run it after live_patch.py)"""
import sys
DOC = r'''**Stepping through code: `trace` (app 2.20+)**
Every `run` block and `live` button already has a **Step through** button. It records the program and lets the student go forwards and backwards one line at a time, with every variable, list, object and function call drawn beside the code. To open a program straight into that view, put `trace` on any block or question:
```json
{ "type": "md", "md": "Each pass of the loop compares `n` with the best mark **so far**.",
  "trace": { "button": "Watch best change", "lang": "python", "code": "best = 0\nfor n in [41, 78, 56]:\n    if n > best:\n        best = n\nprint(best)" } }
```
- `trace` takes the fields of a `run` block, plus `input` (what gets typed, one line each, so nobody has to type while stepping). On a question the button appears after answering, next to the solution. `"button"` changes the words on it.
- Use it for dry runs, loops, swapping, searching and sorting, recursion, references (two names for one list), objects and linked lists. Ask first: a `predict` such as "What is `best` after the second pass?", then the button on the block after it.
- Keep it small. Aim for under 60 steps (one step per line run) and lists of up to 8 items. Recording stops after 1,000 steps.
- Python and Java both work. In Java, code inside a lambda or an anonymous class counts as one step, and a few unusual programs can't be recorded; the app says so and Run it live still works.

'''
CHECK = "for r in [b if b.get('type') == 'run' else None, b.get('live')]:"
AT, CS = '**3D scenes: `scene3d` (app 2.5+)**', 'after a prediction of its output.'
NOTE_AT = 'add a `run` block or a `live` button (Python or Java, with checks).'
for f in sys.argv[1:]:
    s = open(f, encoding='utf-8').read()
    if '`trace` (app 2.20+)' in s: print('already has stepping:', f); continue
    assert s.count(AT) == 1 and s.count(NOTE_AT) == 1, f + ': run live_patch.py first'
    s = s.replace(AT, DOC + AT).replace(NOTE_AT, NOTE_AT + ' Where the order of the steps is the hard part (loops, recursion, sorting, references), add a `trace` button that steps through the code.')
    s = s.replace(CHECK, CHECK.replace("b.get('live')]", "b.get('live'), b.get('trace')]"))
    s = s.replace(CS, CS + ' Dry runs get a `trace` button, so students check their table line by line.')
    open(f, 'w', encoding='utf-8').write(s); print('patched', f)
