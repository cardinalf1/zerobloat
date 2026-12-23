---
name: "zerobloat-module"
description: "Build a zeroBloat study module (.zbmod.json) for a school subject from a syllabus, notes and question papers, so it can be imported into the zeroBloat app."
---

# Make a zeroBloat module

zeroBloat is an offline, single-file study app. A **module** is one subject for one class and board (for example ISC Class XII Economics). It is one plain-JSON file, `<id>.zbmod.json`. The teacher or student imports it in the app (Library > Import module, or drag and drop). You never touch app code: everything, including interactive diagrams, lives inside the JSON.

Your deliverable is that one file, valid JSON, ready to import. Hand it over as a file, not pasted into chat.

## 0. Gather the inputs first
Ask for, or use what was given:
- **Board, class, subject**, and which chapters or units to cover.
- **The official syllabus** (PDF or text). It is the scope. Nothing outside it goes in, and nothing in it is left out.
- **Marks distribution / paper pattern** (from the syllabus or a specimen paper).
- **Question sources**: past papers (PYQs), specimen papers, textbook exercises, the teacher's own questions. Note exactly where each came from.
- Optional: the teacher's notes, preferred textbook, things students always get wrong.
If the syllabus is missing, ask for it. Do not invent a syllabus.

## 1. Core principles (non-negotiable)
1. **If it can be a curve, it's a curve you can move.** Every graphable concept gets an `interactive` (or `plot`) block where students drag sliders or points and watch the curves, numbers and equilibrium change live. Show a live table or readout next to the curve so the graph and the arithmetic stay linked. A static diagram is the fallback, not the default. This matters most in Economics (TP/AP/MP, cost curves, AR/MR, MC = MR, demand and supply shifts, short-run vs long-run equilibrium), Physics, Maths and Chemistry, and applies everywhere.
2. **Voice: friendly, clear and fun to remember.** Write like a good teacher talking to one student: short sentences, everyday words. Use light, classroom-safe humour where it helps a point stick (a silly example, a vivid comparison), so the joke carries the idea. Name common mistakes clearly ("Students often lose marks here by..."). No swearing, no insults. Definitions, statements of laws and model answers are written exactly as the examiner wants them (say "learn this word for word", then give it).
9. **Built for learning, not just reading.** Keep each screen to about 60 to 110 words. Before an interactive shows the answer, ask the student to predict it. Mix in quick retrieval checks (`mcq` blocks) inside lessons. Put labels on the diagram itself, not in a legend.
3. **Zero bloat.** No intros, no "in this chapter we will learn". Every line teaches, tests or warns.
4. **Complete and detailed.** Every definition, assumption, feature, reason, distinction, diagram-drawing step and formula in the syllabus is covered. Worked numericals for every numerical type. "Give reasons" and "distinguish between" questions get full treatment.
5. **Lessons teach what the papers ask.** Read the PYQs first, then make sure every lesson covers what those questions actually test.
6. **Every question has a solving method.** Each solution says how to approach that type of question (what to write first, which diagram, how marks are split), then gives the full answer.
7. **No repeated questions.** Drop duplicates and near-duplicates (same question reworded, or the same numbers). If a PYQ appears in several years, keep one and list all its years in `source`.
8. **Honest sources.** A question is a PYQ only if it came from a paper the user gave you. Your own questions start their `source` with `Original`.

## 2. File structure
```json
{
  "zb": 1,
  "id": "isc-xii-economics",
  "board": "ISC", "class": "XII", "subject": "Economics",
  "title": "ISC Class XII Economics",
  "version": "2026-01-15.1",
  "about": "markdown, optional: what this module covers, a short study plan",
  "exam": "markdown, optional: paper pattern, duration, internal assessment",
  "syllabus":   [ { "unit": "Unit 3: Production", "marks": 12, "text": "markdown: exact syllabus wording", "in_module": true } ],
  "priorities": [ { "topic": "Law of Variable Proportions", "chapter": "laws-of-returns", "marks": "6", "level": "high", "why": "markdown: why it matters, how often it comes" } ],
  "chapters":   [ CHAPTER ]
}
```
- `id`: lowercase-with-dashes, unique, **never changed after release**. Students' analytics are keyed by it.
- `version`: change it on every edit, or students who already imported the module won't get the update.
- `syllabus`: list the **whole** subject syllabus (all units, with marks) and mark the units this module covers with `in_module: true`. The app uses it for the Syllabus tab and the marks-distribution bars.
- `priorities`: what to study first and why, based on the marks and how often each topic appears in the papers. `level` is `high`, `med` or `low`. `chapter` links a priority to a chapter id. The app combines these with each student's results into a ranked "What to do next" list.

### Chapter
```json
{
  "id": "laws-of-returns", "title": "Laws of Returns",
  "syllabus": "markdown: this chapter's syllabus text, verbatim",
  "marks": 6, "priority": "high",
  "submodules": [ { "id": "returns-to-a-factor", "title": "Returns to a factor", "blocks": [ BLOCK ] } ],
  "mug": [ { "q": "State the Law of Variable Proportions", "a": "markdown answer, exam wording" } ],
  "questions": [ QUESTION ]
}
```
- `submodules` are the lessons, in reading order, each short and focused. Every lesson has at least one thing to play with (`interactive`, `plot` or `steps`).
- `mug` ("mug ts up") is the rote list: every definition, law statement, formula, list of features or assumptions, and diagram label the exam wants word for word. The app turns it into flashcards.

### Blocks
| type | fields | use |
|---|---|---|
| `md` | `md` | Markdown: `#` headings, `**bold**`, `_italic_`, lists (nest with 2 spaces), `| tables |`, `> quote`, `` `code` ``. `$...$` is light maths: `\\Delta \\times \\le \\ge \\frac{a}{b} x_1 x^2`. |
| `callout` | `tone`: `tip`, `trap`, `exam`, `def` or `note`; `md` | `trap` = common mistakes, `exam` = how examiners mark it, `def` = definitions. |
| `table` | `head`: [..], `rows`: [[..]], optional `title` | Comparisons, schedules, distinguish-between tables. Cells take inline markdown. |
| `steps` | `title`, `steps`: [md, ...] | Revealed one at a time: derivations, how to draw a diagram, how to solve. |
| `interactive` | `title`, `height` (px), `html` | **Main tool for diagrams.** A complete HTML document with inline CSS and JS. |
| `plot` | see below | Built-in function plotter with sliders, no code needed. |
| `mcq` | `stem`, `options`, `answer` (0-based index), `solution` | Quick check inside a lesson (not scored). |
| `image` | `svg` (inline SVG) or `src` (data: URI), `caption` | Static figure only when nothing can move. |

**`interactive` rules**
- It runs in a sandboxed iframe (`allow-scripts` only): no network, no CDNs, no `localStorage`, no access to the parent page. Everything is inline, in vanilla JS.
- Put a `predict` block right before it on the same screen (or an `mcq` check right after it): the student commits to a guess, then plays.
- **Follow the student's theme. Never hard-code colours or fonts.** The app hands every interactive the current theme and updates it live when the student switches (dark or light, Catppuccin, Gruvbox and the rest). Use these CSS variables: `--bg` `--bg2` `--card` `--card2` (surfaces), `--line` `--line2` (grid and borders), `--text` `--strong` `--muted` `--dim` (text), `--acc` (main accent), `--acc-t` (accent as text), `--on-acc` (text on an accent fill), `--ok` `--bad` `--warn`, `--hl` (highlight fill), `--c1` to `--c5` (series colours), `--font` `--display` `--mono` (the theme's fonts) and `--r` (corner radius). In JS, `zb.theme` has the same values in camelCase plus `dark` (true or false), `zb.color(i)` gives series colour i, and `zb.onTheme(fn)` runs `fn` now and again on every switch: redraw canvas or computed colours there.
- **Write a fragment, not a whole page:** just your elements, a `<style>` and a `<script>`. A fragment gets themed buttons, sliders, inputs, selects and tables for free. (A full `<html>` page also gets the variables and the kit, but no base styles unless it says `<html class="zb-base">`.)
- **The zb kit** is built in (nothing to import):
  - `zb.plot(el, {x: [0, 10], y: [0, 100], xLabel, yLabel, height})` draws a themed SVG graph with grid, ticks and axes. On it: `p.curve(f, {label, color: 0..4, dash})`, `p.area(f, g)` (shades between two curves), `p.vline(x, {label})`, `p.hline(y, {label})`, `p.text(x, y, "E")`, and `p.point(x, y, {label, drag: "x" | "y" | "xy", snap, guides: true, onDrag(x, y)})` (`onDrag` may return `[x, y]` to keep the point on a curve). `p.draw(fn)`: `fn` adds the curves and runs on every redraw, so call `p.draw()` after a value changes. `p.ghost()` keeps a faint copy of the current curves: call it just before a change so the old position stays visible.
  - `zb.slider({label, min, max, step, value, unit, dp, onInput, parent})`, `zb.el(tag, attrs, ...children)`, `zb.check(ok)`.
  - Layout classes: `zb-grid2` (graph on the left, readouts and controls on the right, stacked on a phone), `zb-row`, `zb-col`, `zb-card`, `zb-big` (a big live number), `zb-tag`, `zb-muted`, `zb-ok`, `zb-bad`, `zb-acc`. Buttons take `class="pri"` (main action) or `class="on"` (selected). A table row with `class="on"` lights up.
- A small complete example:
```html
<div class="zb-grid2"><div id="g"></div>
  <div class="zb-col"><div class="zb-card"><div class="zb-muted">Price</div><div class="zb-big" id="pe"></div></div><div id="ctl"></div>
  <p class="zb-muted" id="msg">Push demand up until the price hits 40.</p></div></div>
<script>
let a = 70; const D = x => a - x, S = x => 10 + 0.5 * x;
const p = zb.plot(document.getElementById('g'), {x: [0, 60], y: [0, 100], xLabel: 'Quantity', yLabel: 'Price'});
const E = p.point(0, 0, {label: (x, y) => 'E (' + x.toFixed(0) + ', ' + y.toFixed(0) + ')', guides: true});
p.draw(g => { g.curve(D, {label: 'D', color: 0}); g.curve(S, {label: 'S', color: 1}); E.x = (a - 10) / 1.5; E.y = D(E.x); });
zb.slider({label: 'Demand', min: 40, max: 120, value: a, parent: document.getElementById('ctl'), onInput: v => { p.ghost(); a = v; show(); }});
function show(){ p.draw(); const pe = document.getElementById('pe'); pe.textContent = E.y.toFixed(1);
  const hit = Math.abs(E.y - 40) < 0.6; pe.className = 'zb-big' + (hit ? ' zb-ok' : ''); if (hit) zb.check(true); }
show();
</script>
```
- **Pick the interaction that fits the idea, and vary it.** Don't ship a chapter of identical slider-and-curve widgets. Choose from:
  1. *Hit the target*: drag a curve or point until a condition holds ("drag supply right until price falls to 40"), then `zb.check(true)`.
  2. *Scrub or play through a process*: a timeline or Play/Step buttons through stages (stages of production, a reaction mechanism, a proof, a loop running), pausing at the key moment.
  3. *Guess, then reveal*: the student drags where they think the curve or point goes, then the true one draws in and the gap is shown.
  4. *Build the diagram*: snap labels, axes, curves or parts into place, with examiner-style feedback for each mistake.
  5. *Balance*: two sides that must match (MC = MR, moments about a pivot, a budget line), with a needle or scale that settles.
  6. *Compare*: two panels side by side (short run vs long run, before vs after a tax, series vs parallel) driven by one control.
  7. *Run it many times*: a simulation with randomness that builds a histogram or a running average (probability, sampling, half-life).
  8. *Spot the mistake*: a worked diagram or calculation with one planted error to click.
  9. *Arrange on a picture*: order or place things on a visual (events on a timeline, curves by where they bottom out, organs in a system).
  10. *Manipulatives*: number lines, area and bar models, algebra tiles, circuit builders, ray diagrams, titration curves, trace tables that step with highlighted code.
- **Make it look good.** One focal point: the graph or picture takes most of the width, with readouts and controls beside it. Big live numbers in `zb-big`. Labels sit on the curves, never in a legend. Keep one colour per concept across a chapter (demand is always `color: 0`, supply `1`, marginal curves `2`). Highlight the one thing to notice with `--hl` or `--acc`, and everything else stays calm. Animate changes smoothly (CSS transitions or `requestAnimationFrame`) rather than jumping, and respect `prefers-reduced-motion`. Nothing under 12px, rounded corners from `--r`, generous spacing, and it must work 320px wide.
- **Feedback while they play:** readouts change as they drag, a readout turns `zb-ok` when they reach the target, and `zb.check(true)` (or `zb.check(false)` on a clearly wrong final answer) fires once when the mission is done. The first line on screen is the mission.
- Fill the width and redraw on resize (the kit's graph does this itself). Pick a `height` that fits the content (usually 380 to 560); students can expand it to full screen.
- Keep each interactive under about 30 KB. Read the JS through for errors before handing over: a broken one shows an empty box.

**`plot`**
```json
{ "type": "plot", "title": "TP and MP", "x": [0, 10], "y": [0, 60], "xLabel": "Labour", "yLabel": "Output",
  "params": [ { "id": "a", "label": "Technology", "min": 1, "max": 5, "step": 0.1, "value": 3 } ],
  "curves": [ { "expr": "a*x^2 - 0.3*x^3", "label": "TP" }, { "expr": "2*a*x - 0.9*x^2", "label": "MP", "dash": true } ],
  "points": [ { "x": "a/0.45", "y": "0", "label": "MP = 0" } ],
  "caption": "markdown" }
```
Expressions may use `x`, the param ids, numbers, `+ - * / ^ ( )`, comparisons, `? :`, and `sin cos tan sqrt abs log exp min max pow floor ceil round sign PI E`. `points` use params only, not `x`.

### Glossary (term links)
Add a top-level `glossary` array so the app links terms in every lesson: hover shows `def`, click opens a page with `md`.
```json
"glossary": [ { "term": "Marginal cost", "aliases": ["MC"], "def": "under 200 characters, exam wording", "md": "markdown term page", "chapter": "cost-revenue", "lesson": "sr-costs" } ]
```
Include every term the syllabus names. ALL-CAPS aliases (MC, TFC) only match in caps. Avoid generic aliases like "Entry" or "Cost".

### Questions (scored, with hesitation analytics)
```json
{ "id": "lor-q01",
  "kind": "mcq",
  "marks": 1,
  "stem": "markdown",
  "options": ["...", "...", "...", "..."],
  "answer": 1,
  "solution": "**How to solve:** ...\n\n**Answer:** ...",
  "tags": ["TP-MP relation"],
  "source": "ISC 2024 Q1(iii)"
}
```
- `kind`: `mcq` (needs `options` and `answer` as a 0-based index), `numerical` (`answer` is a number, optional `tolerance` and `unit`), `short` or `long` (no `answer`; the student reveals `solution` and marks themselves, so write `solution` as the marking points).
- `id`: unique across the whole module, never reused or renumbered (analytics depend on it). Use `<chapter-prefix>-q01`, `-q02`, ... and `-pyq01` for PYQs.
- `source`: the exact paper and question number (`ISC 2023 Q4(b)`, `ISC Specimen 2025 Q2`, `Textbook Ex 3.2 Q5`), or `Original` / `Original (ISC style)`. Anything mentioning the board, PYQ, specimen or a year counts as a PYQ in the app's filter, so never put a year on an original question.
- `tags`: the sub-topic. The app ranks a student's weakest tags.
- Optional `blocks`: a table, plot or diagram that belongs to the question.
- Mix the kinds to match the real paper, and cover every question type the papers use for each topic.

## 3. Workflow
1. Read the syllabus and all question sources. List every syllabus point, then map each PYQ to a point.
2. Plan chapters and lessons that follow the syllabus order, with ids. Show the teacher the plan in a few lines if they're around; otherwise go ahead.
3. Write the lessons: concept, then an interactive or plot, a `table` for distinctions, `steps` for diagrams and derivations, `trap` and `exam` callouts. Every syllabus point gets covered.
4. Write `mug` cards for everything that must be memorised.
5. Add PYQs (deduplicated, with sources and model answers), then original questions to fill any gaps, each with a how-to-solve method and full solution.
6. Fill in `syllabus` (whole subject), `priorities`, `exam` and `about`.
7. Validate (below), fix everything it reports, and hand over the file.

For big modules, build the JSON with a script (Python dicts, one file per chapter, merged at the end) rather than by hand. Keep interactives as separate .html files that the script inlines.

## 4. Validate before handing over
Run this (or the equivalent checks by hand) and fix every problem it prints:
```python
import json, re, sys
m = json.load(open(sys.argv[1], encoding='utf-8'))
err = []
for k in ('id', 'board', 'class', 'subject', 'title', 'version', 'chapters'):
    if not m.get(k): err.append('missing top-level ' + k)
for g in m.get('glossary', []):
    if not g.get('term') or not g.get('def'): err.append('glossary entry needs term and def: ' + str(g)[:60])
    elif len(g['def']) > 200: err.append('glossary def over 200 chars: ' + g['term'])
if not m.get('glossary'): print('note: no glossary, so no term links')
qids, stems, cids = set(), {}, set()
for c in m['chapters']:
    if c['id'] in cids: err.append('duplicate chapter id ' + c['id'])
    cids.add(c['id'])
    if not c.get('syllabus'): err.append(c['id'] + ': no syllabus text')
    sids = set()
    for s in c.get('submodules', []):
        if s['id'] in sids: err.append(c['id'] + ': duplicate lesson id ' + s['id'])
        sids.add(s['id'])
        for b in s.get('blocks', []):
            if b.get('type') not in ('md', 'callout', 'table', 'steps', 'interactive', 'plot', 'mcq', 'image'):
                err.append(s['id'] + ': unknown block ' + str(b.get('type')))
        if not any(b.get('type') in ('interactive', 'plot', 'steps') for b in s.get('blocks', [])):
            print('note: lesson with nothing to play with:', c['id'], s['id'])
    for q in c.get('questions', []):
        if q['id'] in qids: err.append('duplicate question id ' + q['id'])
        qids.add(q['id'])
        if q['kind'] == 'mcq' and not (isinstance(q.get('answer'), int) and 0 <= q['answer'] < len(q.get('options', []))):
            err.append(q['id'] + ': mcq answer index out of range')
        if q['kind'] == 'numerical' and not isinstance(q.get('answer'), (int, float)):
            err.append(q['id'] + ': numerical answer must be a number')
        if not q.get('solution'): err.append(q['id'] + ': no solution')
        if not q.get('source'): err.append(q['id'] + ': no source')
        key = re.sub(r'[^a-z0-9]', '', q['stem'].lower())[:120]
        if key in stems: err.append('repeated question: ' + q['id'] + ' = ' + stems[key])
        stems[key] = q['id']
print('\n'.join(err) or 'OK', '|', len(cids), 'chapters,', len(qids), 'questions,', sum(len(c.get('mug', [])) for c in m['chapters']), 'mug cards')
```
Also check each `interactive` by eye: valid HTML, no external URLs, the JS references only elements that exist.

## 5. Hand-over message
Tell the teacher in a few lines: the file name, what it covers (chapters, number of lessons, interactives, questions, PYQs and mug cards), anything from the syllabus you couldn't cover and why, and how to load it: open zeroBloat, Library, Import module, pick the file. To update it later, keep the same `id`, change `version`, and re-import. Students' progress is kept.