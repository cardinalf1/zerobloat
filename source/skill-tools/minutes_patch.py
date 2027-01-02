"""Adds `minutes` on every lesson (app 2.29+) to a zerobloat-module SKILL.md or to MODULE_FORMAT.md. Safe to run twice.
usage: python3 minutes_patch.py FILE [FILE ...]   (run it last)"""
import sys
ONE = '"covers": ["exact words from the chapter syllabus"], "blocks"'
AT = "- `mug` (\"mug ts up\") is the rote list", '- **mug** ("mug ts up") is the rote-memorise list'
DOC = '''- `minutes` (app 2.29+) on each lesson is your own estimate of how long a student needs for it: reading it slowly once, answering its checks and playing with its interactives. Decide it for each lesson after writing it, as a whole number. Most lessons take 5 to 15, and harder ideas take longer. Leave out the time for cards and questions. The app adds the lessons up and shows the total next to the module. Without it, the app makes its own rougher estimate.
'''
CHECK = "        cov = s.get('covers') or []\n"
NEW = "        if not isinstance(s.get('minutes'), (int, float)) or not 1 <= s['minutes'] <= 180: err.append(s['id'] + ': minutes should be how long the lesson takes, as a number')\n"
EASY = '`@lesson title`, `@covers`'
for f in sys.argv[1:]:
    s = open(f, encoding='utf-8').read()
    if '`minutes` (app 2.29+)' in s: print('already has minutes:', f); continue
    at = [a for a in AT if s.count(a) == 1]
    assert s.count(ONE) == 1 and len(at) == 1, f + ': run scope_patch.py and levels_patch.py first'
    s = s.replace(ONE, ONE.replace('"blocks"', '"minutes": 9, "blocks"')).replace(at[0], DOC + at[0])
    s = s.replace(CHECK, NEW + CHECK).replace(EASY, '`@lesson title`, `@minutes` (how long it takes), `@covers`')
    open(f, 'w', encoding='utf-8').write(s); print('patched', f)
