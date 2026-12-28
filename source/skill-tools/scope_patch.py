"""Adds the syllabus-only rule (rule zero, `covers` on every lesson, the delete pass and its checks) to a zerobloat-module SKILL.md or to MODULE_FORMAT.md. Safe to run twice.
usage: python3 scope_patch.py FILE [FILE ...]   (run it last, after live_patch.py)"""
import sys
RULE = '''### Rule zero: the syllabus and nothing else
This beats every other rule here, including "detailed" and "teach what the papers ask".
- **Teach only what the official syllabus lists**, for this exact board, class and year. Every screen, block, interactive, program, 3D scene, `mug` card, glossary term and question serves a syllabus line you can point to. The test: could the examiner ask this under that exact line? If not, delete it.
- **Sources fill the lines in. They never add lines.** Notes, textbooks, past papers, websites and other boards' material (a GCSE or IB book used for an ISC module) cover more than the syllabus. Take only what answers a listed point and leave the rest out, however interesting it is. No "beyond the syllabus", "extra" or "good to know" parts, not even marked optional.
- **Obey the limits in the wording.** "Meaning only", "in brief", "excluding" and "derivation not required" are limits. If the syllabus names certain items, teach those and not their neighbours. If a line is vague, read it narrowly and let questions set on this syllabus show how deep it goes.
- **Detail goes down, not sideways.** A listed point gets everything a full-marks answer needs. A fact, date, name, cause or formula that no full-marks answer on a listed point needs is out.
- **Not extra:** an everyday example or a joke that explains a listed point, and a one-line reminder of an earlier idea when a listed point can't be followed without it. Neither gets its own lesson, card or question.
- **Past-paper questions on topics that aren't in this syllabus are dropped**, even if the paper is real.
- **Only the user can widen the scope**, by naming the off-syllabus topic and saying they want it anyway. If a chapter or topic they list isn't in the syllabus, tell them before you build it.
- **Every lesson names its line.** `covers` on a lesson holds the exact words copied from the chapter's `syllabus` that it teaches (a list if there are several). No words to copy means no lesson.

'''
STEP = '**Scope pass (delete).** Go through every screen, block, card, glossary term and question and find its syllabus line. Delete whatever has none, and whatever goes past a limit in the wording. Delete it, don\'t shorten it or mark it optional. Then check the other way: every syllabus line is taught.'
CHECK = """        cov = s.get('covers') or []
        if not cov: err.append(s['id'] + ': no covers, so which syllabus words does this lesson teach?')
        for w in [cov] if isinstance(cov, str) else cov:
            if not flat(w) or flat(w) not in flat(c.get('syllabus')): err.append(s['id'] + ': covers is not in the chapter syllabus word for word: ' + str(w)[:80])
"""
LEFT = """    taught = ' '.join(flat(w) for s in c.get('submodules', []) for w in ([s['covers']] if isinstance(s.get('covers'), str) else s.get('covers') or []))
    for part in re.split(r'[;\\n]|\\.\\s', str(c.get('syllabus') or '')):
        if flat(part) and flat(part) not in taught: print('note: is this syllabus line taught?', c['id'], '|', part.strip()[:80])
"""
SKILL = [
    ('## 1. Core principles (non-negotiable)\n', '## 1. Core principles (non-negotiable)\n' + RULE),
    ("It is the scope. Nothing outside it goes in, and nothing in it is left out.", "It is the scope. Nothing outside it goes in, and nothing in it is left out (rule zero, below)."),
    ('make sure every lesson covers what those questions actually test.', 'make sure every lesson covers what those questions actually test, as far as this syllabus lists it.'),
    ('"title": "Returns to a factor", "blocks"', '"title": "Returns to a factor", "covers": ["exact words from the chapter syllabus"], "blocks"'),
    ('- `submodules` are the lessons, in reading order, each short and focused.', '- `submodules` are the lessons, in reading order, each short and focused. `covers` is the syllabus wording the lesson teaches, copied from the chapter\'s `syllabus` (rule zero).'),
    ('Include every term the syllabus names.', 'Include every term the syllabus names, and no terms from outside it.'),
    ('List every syllabus point, then map each PYQ to a point.', 'List every syllabus point with its limits, then map each PYQ and each topic in the sources to a point. Whatever maps to nothing is out: don\'t plan it, don\'t write it.'),
    ('8. Validate (below), fix everything', '8. ' + STEP + '\n9. Validate (below), fix everything'),
    ('qids, stems, cids = set(), {}, set()\n', "qids, stems, cids = set(), {}, set()\nflat = lambda t: ' '.join(re.sub(r'[^\\w\\s]', ' ', str(t or '').lower()).split())\n"),
    ("        sids.add(s['id'])\n", "        sids.add(s['id'])\n" + CHECK),
    ("    for q in c.get('questions', []):\n        if q['id'] in qids", LEFT + "    for q in c.get('questions', []):\n        if q['id'] in qids"),
    ("anything from the syllabus you couldn't cover and why,", "anything from the syllabus you couldn't cover and why, the topics in their sources you left out because the syllabus doesn't list them (names only, one line),"),
]
FORMAT = [
    ('## Core principles (non-negotiable)\n\n', '## Core principles (non-negotiable)\n\n' + RULE),
    ('"title": "Returns to a factor", "blocks"', '"title": "Returns to a factor", "covers": ["exact words from the chapter syllabus"], "blocks"'),
    ('- **submodules** are the lessons, in reading order.', '- **submodules** are the lessons, in reading order. `covers` is the syllabus wording the lesson teaches, copied from the chapter\'s `syllabus` (rule zero). The app doesn\'t show it.'),
    ('- Every term the syllabus names should be here,', '- Every term the syllabus names should be here, and no terms from outside it,'),
    ('1. Stick to the syllabus the user gives. Copy', '1. Teach the official syllabus and nothing else (rule zero). Copy'),
    ('6. Validate: `python3', '5b. ' + STEP + '\n6. Validate: `python3'),
]
for f in sys.argv[1:]:
    s = open(f, encoding='utf-8').read()
    if '### Rule zero' in s: print('already has it', f); continue
    for a, b in FORMAT if s.startswith('# zeroBloat module format') else SKILL:
        assert s.count(a) == 1, '%s: expected once, found %d times: %s' % (f, s.count(a), a[:70])
        s = s.replace(a, b)
    open(f, 'w', encoding='utf-8').write(s); print('patched', f)
