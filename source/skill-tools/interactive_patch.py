"""Rewrites the `interactive` rules in MODULE_FORMAT.md and SKILL.md copies: theme variables, the built-in zb kit,
a menu of interaction types to vary between, and a look-and-feel bar.
usage: python3 interactive_patch.py FILE [FILE ...]   Safe to run twice (it replaces the section each time)."""
import sys, re

BODY = r'''- It runs in a sandboxed iframe (`allow-scripts` only): no network, no CDNs, no `localStorage`, no access to the parent page. Everything is inline, in vanilla JS.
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
'''

for f in sys.argv[1:]:
    s = open(f, encoding='utf-8').read()
    m = re.search(r'(\*\*`interactive` rules\*\*|### `interactive` rules)\n(.*?)(?=\n(\*\*`plot`\*\*|### `plot`))', s, re.S)
    if not m: print('no interactive section:', f); continue
    s = s[:m.start(2)] + BODY + s[m.end(2):]
    # the old fixed palette notes elsewhere in the file
    s = re.sub(r'- New iframes: use the palette[^\n]*\n', '', s)
    open(f, 'w', encoding='utf-8').write(s); print('patched:', f)
