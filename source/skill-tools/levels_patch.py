"""Adds the levels inside a subject (Subject > Unit > Chapter > Lesson, `unit` on chapters, `lessons` instead of `submodules`) and their checks
to a zerobloat-module SKILL.md or to MODULE_FORMAT.md. Safe to run twice.
usage: python3 levels_patch.py FILE [FILE ...]   (run it last, after scope_patch.py; it also works on a copy without the syllabus-only rule)"""
import sys
LEVELS = '''## The levels
Every subject has the same four levels. Use these words and no others.

| Level | What it is | Where it goes | Size |
|---|---|---|---|
| **Subject** | One board, class and subject | `board`, `class`, `subject` | |
| **Unit** | One entry of the official syllabus, with its marks | `unit` in the top-level `syllabus`, and the same name in `unit` on each of its chapters | 1 to 8 chapters |
| **Chapter** | One topic inside a unit, with its own flashcards and questions | `chapters` | 3 to 10 lessons |
| **Lesson** | One point of the chapter's syllabus, learned in one sitting | `lessons` in a chapter | 5 to 15 minutes |

- **A module is not a level.** It is the file that chapters arrive in. One module can hold a whole subject, one unit or a single chapter, and the app puts each chapter under its unit whichever file it came from.
- **Every chapter says which unit it is in.** `unit` is copied exactly from the `unit` name in `syllabus`.
- **Pick the level by what the thing is, not by how much there is to say.** A heading in the official syllabus is a unit. A topic you would revise and be tested on by itself is a chapter. One point of it is a lesson.
- **Wrong level, and the fix:** a chapter with one lesson is usually a lesson of the chapter next to it. A chapter that takes in a whole unit with several topics gets split into those topics. A chapter with more than about 12 lessons is usually two chapters.
- If the syllabus nests deeper than this (parts, sections, sub-units), the unit is the level the marks are given for, and the deeper headings become chapters.

'''
CHAP = '- `unit` (required) is the unit this chapter belongs to, copied exactly from the `unit` name in the top-level `syllabus`.\n'
CHECK = """units = [str(u.get('unit') or '') for u in m.get('syllabus') or [] if isinstance(u, dict)]
for c in m['chapters']:
    if not c.get('unit'): err.append(c['id'] + ': no unit, so which syllabus unit is this chapter in?')
    elif c['unit'] not in units: err.append(c['id'] + ': unit is not a unit name in the top-level syllabus: ' + str(c['unit'])[:80])
    n = len(c.get('lessons') or c.get('submodules') or [])
    if n == 1: print('note: a chapter with one lesson, should it be a lesson of another chapter?', c['id'])
    if n > 12: print('note: a chapter with', n, 'lessons, should it be two chapters?', c['id'])
"""
OLD = "for s in c.get('submodules', [])"
NEW = "for s in c.get('lessons') or c.get('submodules') or []"
BOTH = [
    ('"id": "laws-of-returns", "title": "Laws of Returns",\n', '"id": "laws-of-returns", "title": "Laws of Returns",\n  "unit": "Unit 3: Production",\n'),
    ('  "submodules": [ {', '  "lessons": [ {'),
]
SKILL = [
    ('A **module** is one subject for one class and board (for example ISC Class XII Economics). It is one plain-JSON file, `<id>.zbmod.json`.', 'A **module** is a file of chapters for one subject, class and board (for example ISC Class XII Economics). It is one plain-JSON file, `<id>.zbmod.json`.'),
    ('### Subjects: how modules merge\n', '#' + LEVELS + '### Subjects: how modules merge\n'),
    ('and their chapters sit side by side. So a new chapter', 'and each chapter goes under its unit. So a new chapter'),
    ('Units from all modules merge by `unit` name, so repeat the full list', 'Units from all modules merge by `unit` name, so spell them the same in every module and repeat the full list'),
    ('names this module file (a "pack", e.g. "Economics: Production & Costs"), not the subject.', 'names this module file (e.g. "Economics: Production & Costs"), not the subject and not a unit.'),
    ('places this module\'s chapters earlier or later within the subject (lower = earlier; follow the syllabus order).', 'places this module\'s chapters earlier or later within their unit (lower = earlier). Units always follow the order of `syllabus`.'),
    ('A lesson (`submodule`) is a run', 'A lesson is a run'),
    ('- `submodules` are the lessons, in reading order,', CHAP + '- `lessons` are in reading order,'),
    ('puts it under that heading on the subject page and in Practice. Chapters with the same `group` sit together.', 'is only for the SAT module, whose drills read it. Everything else uses `unit`.'),
    ('2. Plan chapters and lessons that follow the syllabus order, with ids.', '2. Plan the units, chapters and lessons in syllabus order, with ids (see "The levels" in section 3).'),
    ("for c in m['chapters']:\n    if c['id'] in cids:", CHECK + "for c in m['chapters']:\n    if c['id'] in cids:"),
    ('what it covers (chapters, number of lessons,', 'what it covers (units, chapters, number of lessons,'),
]
FORMAT = [
    ('A **module** is one subject for one class and board (e.g. ISC Class XII Economics). It is a single', 'A **module** is a file of chapters for one subject, class and board (e.g. ISC Class XII Economics). It is a single'),
    ('## Subjects: how modules merge (app 1.0.2+)\n', LEVELS + '## Subjects: how modules merge (app 1.0.2+)\n'),
    ('Its chapters sit side by side under that subject, so a new Econ chapter', 'Each chapter goes under its unit, so a new Econ chapter'),
    ('Units from all modules of a subject merge by `unit` name, so repeating', 'Units from all modules of a subject merge by `unit` name, so spell them the same in every module. Repeating'),
    ('the full list in each module is fine.', 'the full list in each module is fine, and keeps the units in syllabus order.'),
    ('names the module file (a "pack"), not the subject.', 'names the module file, not the subject and not a unit.'),
    ('puts this module\'s chapters earlier or later within the subject.', 'puts this module\'s chapters earlier or later within their unit. Units always follow the order of `syllabus`.'),
    ('- **submodules** are the lessons, in reading order.', CHAP + '''  Chapters without one still work: the app looks at `group`, then matches the chapter's `syllabus` against each unit's `text`, then uses the module's only `in_module` unit. If nothing fits, the chapter goes under "Other chapters".
- **lessons** are in reading order. (Before app 2.13 this field was called `submodules`. The app still reads that name, and still writes it in the modules and backups it exports.)'''),
    ('puts it under that heading on the subject page and in Practice. Chapters with the same `group` sit together.', 'is only for the SAT module (see below). Everything else uses `unit`.'),
    ('2. Keep ids stable', '1b. Check the levels: every chapter has a `unit` from `syllabus`, and nothing sits a level too high or too low (see "The levels").\n2. Keep ids stable'),
]
for f in sys.argv[1:]:
    s = open(f, encoding='utf-8').read()
    if '## The levels' in s: print('already has it', f); continue
    for a, b in BOTH + (FORMAT if s.startswith('# zeroBloat module format') else SKILL):
        assert s.count(a) == 1, '%s: expected once, found %d times: %s' % (f, s.count(a), a[:70])
        s = s.replace(a, b)
    s = s.replace(OLD, NEW)
    open(f, 'w', encoding='utf-8').write(s); print('patched', f)
