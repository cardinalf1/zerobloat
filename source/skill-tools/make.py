# After running this, also run desmos_patch.py, answer_spread_patch.py and interactive_patch.py, then live_patch.py, scope_patch.py and levels_patch.py on the outputs (Desmos block, answer-spread rule, themed interactives and the zb kit, syllabus-only rule, levels).
import re, sys
src = open('/home/claude/zbskill/teacher_orig.md', encoding='utf-8').read()

VOICE_R = '''2. **Voice: funny and memorable everywhere, dead serious in definitions.** Everything outside a definition teaches through humour, and the joke has to *carry the idea*: the funny bit IS the rule, the trap or the reason, so remembering the joke means remembering the content. Example of the target: "MC is the drama queen of the cost family: it crashes first, bottoms out first, then cuts through AC exactly at AC's lowest point like it planned the whole thing." A random meme or pop-culture bit that says nothing about the concept is banned (it eats attention and teaches nothing). Tone: Gen Z texting energy, a funny older friend who's slightly disappointed in you. Not hyped, no emoji spam, no all-caps walls. Soft profanity and roasts are fine when they land: lines in the spirit of "Heck no.", "Are you crazy?", "Idiot.", "But noooooo, we don't do that!!". Those show the *style*. **Never reuse them as stock phrases**: write fresh lines that fit each concept. **"Shit" is the ceiling**: never "fuck" or worse, no slurs, nothing aimed at real groups. Roast the *mistake*, never the student's intelligence or identity. Funny never replaces precise: every joke sits next to the plain, correct explanation. **Serious zones** (no jokes, slang or swearing): `def` callouts, `mug` answers, law and formula statements, model answers and the lines of a derivation. Write these exactly as the examiner wants them (say "write this word for word", then give it clean). Jokes go *around* those blocks, never inside them.'''

VOICE_T = '''2. **Voice: funny and memorable everywhere, serious in definitions, zero swearing.** Everything outside a definition teaches through humour, and the joke has to *carry the idea*: the funny bit IS the rule, the trap or the reason, so remembering the joke means remembering the content. Example of the target: "MC is the drama queen of the cost family: it crashes first, bottoms out first, then cuts through AC exactly at AC's lowest point like it planned the whole thing." A random meme or pop-culture bit that says nothing about the concept is banned (it eats attention and teaches nothing). Tone: a witty teacher who talks like a person, short sentences, everyday words, playful teasing of the *mistake* ("Wrong. MP was the slope. You gave me the total. Bold choice."). Not hyped, no emoji spam, no all-caps walls. Write fresh lines for each concept instead of stock phrases. **Classroom-clean**: no swear words at all (not even mild ones), no insults aimed at the student, nothing aimed at real groups. Funny never replaces precise: every joke sits next to the plain, correct explanation. **Serious zones** (no jokes): `def` callouts, `mug` answers, law and formula statements, model answers and the lines of a derivation. Write these exactly as the examiner wants them (say "learn this word for word", then give it). Jokes go *around* those blocks, never inside them.'''

LS = '''9. **Built for learning, not for reading.** Follow section 2 for every lesson.

## 2. How a lesson is built (learning science, non-negotiable)
These rules come from the research on what actually makes things stick. When two of them pull against each other, the earlier one wins.

1. **Retrieval with instant explanations.** Students pull facts out of memory often. Every lesson has `mcq`, `predict`, `cloze` or `sort` checks. Every `mcq` and `predict` has `feedback[]` (one line per option, saying why *that* option is right or wrong, shown the moment it's picked) plus a `solution`/`reveal` saying why the right one holds.
2. **Hesitation-aware spacing.** Every question carries `expected_latency_ms` (how long a student who really knows it needs: ~4000 for a 1-mark recall, 15000 to 30000 for a numerical step, 60000+ for a long answer). The app treats a correct but slow answer as shaky and brings it back sooner.
3. **Worked example, then faded steps, then solo.** For every method or numerical type: one fully worked example (`steps`), then a `faded` block of the same type with the *last* step blanked, then one with the last two blanked, then an unassisted question. Blank the thinking step (which formula, which curve, why), not trivial arithmetic.
4. **Interleave confusable ideas.** Once two look-alike concepts are both taught (MP vs AP, MC vs AC, shift vs movement, returns to a factor vs returns to scale), the chapter's questions mix them so students must *choose* the rule. Include a few "which method/curve applies?" questions that don't need solving.
5. **Concrete, then picture, then formal.** Introduce each new idea in this order: a familiar real situation (a pizza shop adding cooks), then an annotated diagram or table, then the formal definition or formula.
6. **Protect attention.** No decorative images, no "fun fact" sidebars, no jokes that aren't about the concept, no separate legends.

### Interactives must make students think first
- **Never** ship a "play with the sliders!" sandbox. Every `interactive` or `plot` has a `predict` block **right before it** on the same screen ("If you add a 6th worker, what does MP do?"); the app hides the widget until the student commits. If a prediction makes no sense there, put an `mcq` check **right after it** instead. Don't make every reveal a gotcha.
- One slider per widget (two only to contrast two effects). Snap sliders to meaningful steps, and add a pause or readout at the interesting point (MP = 0, MC = MR, the stage boundary).
- Draggable things come with a mission: "Drag supply right until price falls to 40, then read the new quantity."
- Live tables next to curves: 5 to 7 rows max, and the active row and its point on the curve light up in the same highlight colour.
- When a number changes, leave a faint ghost of the old curve or value so the change stays visible.
- Diagram builders are snap-to-place (pick the right curve, drop the right label), never freehand drawing, with instant examiner-style feedback ("Unlabelled axis. That's half a mark gone.").
- Scenario simulators (several levers at once) only at the end of a chapter, after the core rules, with a debrief that maps the outcome back to the formal rule.

### Screens and layout
- A lesson (`submodule`) is a run of **screens**: start each one with a `screen` block whose `title` is a question or takeaway. One idea per screen, **60 to 110 words of prose**, hard cap 150.
- Paragraphs are 2 to 3 sentences. Never put more than two prose paragraphs in a row without a diagram, table, `steps` or `mcq` between them.
- Screen titles and headings are questions or takeaways ("Why does MP fall?"), not topic labels ("Marginal product").
- Alternate the layout from screen to screen: prose, then a visual with 2 to 3 short lines, then a full interactive band.
- Bold 1 to 2 key terms per paragraph, no more.
- Labels, axes, arrows and callouts sit **on** the diagram itself. Never a separate legend under it.
- Only `def` (exact definitions and laws) and `trap` (1 to 2 lines) are boxed. Formulas and rules go in a `rule` callout, which renders as a thin left accent strip (`tip`, `exam` and `note` render the same way). Never wrap ordinary paragraphs in boxes.

### Exam-answer drills (every chapter)
Use whichever of these fit the chapter:
1. **Definitions in three passes.** A `cloze` block for every definition or law the exam wants word for word (mark the 2 to 3 load-bearing words with `[[ ]]`; the app runs keywords blank -> half the clauses blank -> full recall). Also a `mug` card for each.
2. **Long-answer anatomy.** For high-mark questions, show the fixed skeleton the marking scheme rewards (Economics: Law -> Assumptions -> labelled diagram -> Observations; Maths: Formula -> Substitution -> Unit/domain check; Physics: Assumptions -> Setup diagram -> Key substitution -> Limiting case) as an `anatomy` block (students tap the parts into rubric order, then see the model answer tagged part by part).
3. **Distinguish tables, basis first.** For every "distinguish between" pair, a `basis` block (first column = basis of distinction; students recall the bases first, then each side row by row).
4. **Give-reasons in two slots.** A `chain` block for "give reasons" and assertion practice: Slot A = the governing law, principle or formula, Slot B = how it applies to this exact case. Model answers to these questions use the same two slots.
5. **Quick classification.** `sort` blocks (30-second timed bucket drills: types of markets, fixed vs variable cost, stages) for fast discrimination. Never the only practice for analytical marks.

### Subject specifics
- **Economics:** the bottleneck is slope vs level (MP vs TP, MC vs AC), shifts vs movements, and two-condition equilibria. Use linked table + graph steppers, draggable price and supply lines, and snap-to-place diagram builders. Run a missing-label audit on every diagram question (unlabelled axes or curves lose marks).
- **Mathematics:** backward-faded worked examples, "find the mistake in step 3" questions, and method-picker drills.
- **Physics:** predict-first on counter-intuitive setups, snap-to-place force and ray diagrams, and numericals that start by listing the givens and converting to SI units.
- **Chemistry:** reaction steppers, predict-first Le Chatelier shifts, reagent and condition cloze, conversion chains (A -> B -> C).
- **Biology:** hide-and-reveal labels on diagrams, process flowcharts, "what breaks if X is missing?" predictions, sequence ordering.
- **Computer Science:** dry-run trace tables linked to highlighted code lines, reorder-the-scrambled-lines problems, output prediction.
- **Accounts and Commerce:** one transaction changed, every account and statement updates; strict proforma slot-filling.
- **History and Political Science:** cause -> trigger -> event -> consequence timelines; Point-Evidence-Explain answer builders; chronology sorting.
- **English:** tap a device to see its effect; weak vs strong thesis comparisons; Claim -> Quote -> Analysis -> Link paragraph builders.'''

BLOCKS_NEW = """| `image` | `svg` (inline SVG) or `src` (data: URI), `caption` | Static figure only when nothing can move. |
| `screen` | `title` | Starts a new screen. The app shows a lesson one screen at a time. `title` is a question or takeaway. |
| `predict` | `stem`, `options`, `answer`, `feedback` [one line per option], `reveal` (md) | Prediction gate: hides the rest of the screen until the student picks, then shows that option's feedback and the `reveal`. Put one before every `interactive`/`plot`. |
| `cloze` | `term`, `text` (load-bearing words in `[[double brackets]]`) | Three-pass definition drill: keywords blank, then half the clauses, then full recall from the term. |
| `faded` | `title`, `steps`: [ {`md`, `blank`: true, `options`: [..], `answer`: idx} ] | Worked example with blanked steps the student picks before the step is shown. Fade from the end. |
| `sort` | `title`, `buckets`: [..], `items`: [ {`text`, `bucket`: idx, `why`} ] | 30-second timed classification drill. `why` shows on a miss. |
| `chain` | `stem`, `slots`: [ {`label`, `options`, `answer`} ], `feedback` | Give-reasons builder: slot 1 "Principle", slot 2 "Applies because". |
| `anatomy` | `title`, `parts`: [ {`label`, `md`} ] in rubric order | Long-answer skeleton: student taps the shuffled part labels into order, then sees the model answer tagged by part. |
| `basis` | `title`, `head`: [Basis, A, B], `rows`: [[basis, a, b]] | Distinguish-between drill: recall the bases first, then each side. |"""

MERGE = """
### Subjects: how modules merge
The app groups every module with the same `board` + `class` + `subject` into one **subject** (for example ISC · Class XII · Economics), and their chapters sit side by side. So a new chapter can ship as its own small module and still land next to the others.
- Spell `board`, `class` and `subject` **exactly** the same in every module of a subject (`ISC`, `XII`, `Economics`; not `Class 12` in one and `XII` in another).
- Top-level `syllabus` = the **whole-subject** syllabus. Units from all modules merge by `unit` name, so repeat the full list in each module and set `in_module: true` only on units this module has chapters for.
- Each chapter's own `syllabus` is shown only on that chapter. Copy the official wording verbatim; the app turns `;`-separated topics and scope notes like "(meaning only)" or "(diagram not required)" into tags. Markdown lists also work.
- `title` names this module file (a "pack", e.g. "Economics: Production & Costs"), not the subject. `about` shows as collapsed study notes on the subject page.
- Optional `order` (number) places this module's chapters earlier or later within the subject (lower = earlier; follow the syllabus order).
- Progress is keyed by module `id` + chapter `id`: never change either after release, and never reuse a chapter id across two modules of the same subject."""

def build(voice, teacher):
    s = src
    s = re.sub(r'^2\. \*\*Voice:.*$', lambda m: voice, s, count=1, flags=re.M)
    # move line 9 to after 8 and append section
    s = re.sub(r'^9\. \*\*Built for learning.*\n', '', s, count=1, flags=re.M)
    s = re.sub(r'(^8\. \*\*Honest sources\.\*\*.*$)', lambda m: m.group(1) + '\n' + LS, s, count=1, flags=re.M)
    if not teacher:
        s = s.replace('4. **Complete and detailed.**', '4. **Insanely detailed.**')
    # renumber later sections
    for a, b in (('## 5. Hand-over', '## 6. Hand-over'), ('## 4. Validate', '## 5. Validate'), ('## 3. Workflow', '## 4. Workflow'), ('## 2. File structure', '## 3. File structure')):
        s = s.replace(a, b)
    s = s.replace('Follow section 2 for every lesson.', 'Follow section 2 for every lesson.')
    # submodule rule
    s = s.replace('Every lesson has at least one thing to play with (`interactive`, `plot` or `steps`).',
                  'Every lesson has at least one thing to play with (`interactive`, `plot` or `steps`) and at least one check (`predict`, `mcq`, `cloze`, `faded`, `sort` or `chain`).')
    # mcq block solution
    s = s.replace('- Make the student **do** something:', '- Put a `predict` block right before it on the same screen (or an `mcq` check right after it). See section 2.\n- Optional: the iframe may call `parent.postMessage({zb: "check", ok: true}, "*")` (or `ok: false`) when the student completes or fails its mission.\n- Make the student **do** something:')
    s = s.replace("| `image` | `svg` (inline SVG) or `src` (data: URI), `caption` | Static figure only when nothing can move. |", BLOCKS_NEW)
    s = s.replace("| `callout` | `tone`: `tip`, `trap`, `exam`, `def` or `note`; `md` | `trap` = common mistakes, `exam` = how examiners mark it, `def` = definitions. |",
      "| `callout` | `tone`: `def`, `trap`, `rule`, `tip`, `exam` or `note`; `md` | `def` (exact definitions, boxed) and `trap` (common mistakes, boxed, 1 to 2 lines). `rule` = formula or rule as a left accent strip; `tip`/`exam`/`note` render as strips too. |")
    s = s.replace("| `mcq` | `stem`, `options`, `answer` (0-based index), `solution` | Quick check inside a lesson (not scored). |",
      "| `mcq` | `stem`, `options`, `answer` (0-based index), `feedback` [one line per option], `solution` | Quick check inside a lesson (not scored). `feedback[i]` shows inline for the picked option; `solution` says why the right one holds. |")
    s = s.replace("'interactive', 'plot', 'mcq', 'image'):", "'interactive', 'plot', 'mcq', 'image', 'screen', 'predict', 'cloze', 'faded', 'sort', 'chain', 'anatomy', 'basis'):")
    s = s.replace("\n\n### Chapter\n", "\n" + MERGE + "\n\n### Chapter\n", 1)
    s = s.replace('  "title": "ISC Class XII Economics",\n', '  "title": "Economics: Production & Costs",\n  "order": 2,\n', 1)
    # question schema
    s = s.replace('  "tags": ["TP-MP relation"],\n', '  "concept_tags": ["MP", "TP-MP relation"],\n  "expected_latency_ms": 5000,\n')
    s = s.replace("- `tags`: the sub-topic. The app ranks a student's weakest tags.",
                  "- `concept_tags`: the concepts the question tests. The app ranks a student's weakest tags and uses them to interleave, so tag look-alike concepts precisely (`MP`, `AP`, `TP-MP relation`, not just `production`). Every question needs at least one. (Older modules used `tags`; the app still reads it, but write `concept_tags`.)\n- `expected_latency_ms`: how long a student who really knows it needs to answer (see section 2). Every question needs one.\n- MCQ questions take an optional `feedback` [one line per option] like the `mcq` block. Write it: it's where the wrong-answer roast and the real reason go.")
    # workflow step 3
    s = s.replace('3. Write the lessons: concept, then an interactive or plot, a `table` for distinctions, `steps` for diagrams and derivations, `trap` and `exam` callouts. Every syllabus point gets covered.',
                  '3. Write the lessons the section 2 way: concrete situation, then diagram or table, then formal definition; a `screen` block per idea; a `predict` block before each interactive or plot; worked `steps`, then `faded`, then solo practice; `cloze` for every must-learn definition; `basis` for distinctions; `anatomy` for long answers; `chain` for give-reasons; `def`, `trap` and `rule` callouts only. Every syllabus point gets covered.\n4. Do a voice pass: every non-definition line funny and memorable, every definition and model answer clean exam wording.')
    s = s.replace('4. Write `mug` cards', '5. Write `mug` cards').replace('5. Add PYQs', '6. Add PYQs').replace('6. Fill in `syllabus`', '7. Fill in `syllabus`').replace('7. Validate (below)', '8. Validate (below)')
    s = s.replace('5. Add PYQs (deduplicated, with sources and model answers), then original questions to fill any gaps,',
                  '5. Add PYQs (deduplicated, with sources and model answers), then original questions to fill any gaps (including the cloze, faded-step and interleaved method-picker questions from section 2),')
    s = s.replace('6. Add PYQs (deduplicated, with sources and model answers), then original questions to fill any gaps,',
                  '6. Add PYQs (deduplicated, with sources and model answers), then original questions to fill any gaps (including the cloze, faded-step and interleaved method-picker questions from section 2),')
    # validator additions
    lesson_checks = '''        blocks = s.get('blocks', [])
        if not any(b.get('type') in ('mcq', 'predict', 'cloze', 'sort', 'faded', 'chain') for b in blocks):
            print('note: lesson with no check in it:', c['id'], s['id'])
        if blocks and blocks[0].get('type') != 'screen':
            print('note: lesson should start with a screen block:', s['id'])
        for i, b in enumerate(blocks):
            if b.get('type') == 'md' and len(re.sub(r'[#*_`|>-]', ' ', b.get('md', '')).split()) > 150:
                print('note: md block over 150 words, split it:', s['id'], 'block', i)
            if b.get('type') in ('interactive', 'plot'):
                near = [blocks[j].get('type') if 0 <= j < len(blocks) else None for j in (i - 1, i + 1)]
                if 'predict' not in near[:1] and 'mcq' not in near: err.append(s['id'] + ': interactive/plot block ' + str(i) + ' needs a predict block before it or an mcq after it')
            if b.get('type') in ('mcq', 'predict') and len(b.get('feedback') or []) != len(b.get('options') or []):
                err.append(s['id'] + ': block ' + str(i) + ' needs one feedback line per option')
            if b.get('type') == 'cloze' and '[[' not in b.get('text', ''):
                err.append(s['id'] + ': cloze block ' + str(i) + ' has no [[keywords]]')
'''
    s = s.replace("        if not any(b.get('type') in ('interactive', 'plot', 'steps') for b in s.get('blocks', [])):",
                  lesson_checks + "        if not any(b.get('type') in ('interactive', 'plot', 'steps') for b in s.get('blocks', [])):")
    s = s.replace("        if not q.get('source'): err.append(q['id'] + ': no source')\n",
                  "        if not q.get('source'): err.append(q['id'] + ': no source')\n        if not (q.get('concept_tags') or q.get('tags')): err.append(q['id'] + ': no concept_tags')\n        if not isinstance(q.get('expected_latency_ms'), int): err.append(q['id'] + ': expected_latency_ms missing or not an int')\n")
    if teacher:
        swear = "import codecs\nW = codecs.decode('fuvg shpx qnza penc ovgpu onfgneq nff nffubyr cvff jgs fgsh', 'rot13').split()   # the word list, rot13 so this file stays clean\nbad = re.compile(r'\\b(' + '|'.join(w + r'\\w*' for w in W[:2]) + '|' + '|'.join(W[2:]) + r')\\b', re.I)\nfor c in m['chapters']:\n    if bad.search(json.dumps(c)): err.append(c['id'] + ': swear word found, the teacher version is classroom-clean')\n"
    else:
        swear = "bad = re.compile(r'\\bf+u+c+k|\\bc+u+n+t|\\bmotherf', re.I)\nif bad.search(json.dumps(m)): err.append('profanity above the \"shit\" ceiling found')\n"
    s = s.replace("print('\\n'.join(err) or 'OK'", swear + "print('\\n'.join(err) or 'OK'")
    s = s.replace('Also check each `interactive` by eye: valid HTML, no external URLs, the JS references only elements that exist.',
                  'Also check each `interactive` by eye: valid HTML, no external URLs, the JS references only elements that exist.\n\nThen run the learning-science audit by eye on every lesson: concrete -> diagram -> formal order; worked -> faded -> solo for each method; labels on the diagram, no legends; boxes only for `def` and `trap` (rules as `rule` strips); every `mcq`/`predict` has feedback for every option; voice pass done (funny outside definitions, serious inside).')
    return s

for name, v, t in (('raghav', VOICE_R, False), ('teacher', VOICE_T, True)):
    out = build(v, t)
    open(f'/home/claude/zbskill/{name}.md', 'w', encoding='utf-8').write(out)
    print(name, len(out))
