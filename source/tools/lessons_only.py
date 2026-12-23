"""Makes the lessons-only SAT module that ships with the app: no practice questions, nothing from a question bank (ids starting cb-).
usage: lessons_only.py FULL_MODULE.json modules/sat-digital.zbmod.json
Lessons, their built-in checks, mug cards, glossary and syllabus stay. Fails if any question text is left in."""
import html, json, re, sys
src, out = sys.argv[1:3]
m = json.load(open(src, encoding='utf-8'))
words = lambda s: re.findall(r'[a-z0-9]+', html.unescape(re.sub(r'<[^>]+>', ' ', s or '')).lower())
def strings(o):
    if isinstance(o, str): yield o
    elif isinstance(o, dict):
        for v in o.values(): yield from strings(v)
    elif isinstance(o, list):
        for v in o: yield from strings(v)
N, seen, ids = 9, {}, set()
for c in m['chapters']:
    for q in c['questions']:
        ids.add(q['id'])
        if not q['id'].startswith('cb-'): continue   # our own questions may repeat a lesson's example
        for t in (q.get('passage'), q.get('stem'), *(q.get('options') or [])):
            w = words(t)
            for i in range(len(w) - N + 1): seen.setdefault(tuple(w[i:i + N]), set()).add(q['id'])
    c['questions'] = []
m.pop('uid_aliases', None)
m['version'] += '-lessons'
m['about'] = re.sub(r'(\d+) short lessons and [\d,]+ questions with worked solutions\.', r'\1 short lessons. No practice questions come with it; add your own question bank in the Blackbook tab.', m['about'])
m['about'] = re.sub(r'5\. \*\*Practice\.\*\*[^\n]*', '5. **Practice** once you\'ve added a question bank: drills, timed tests and ten questions after each lesson.', m['about'])
for p in m.get('priorities', []): p['why'] = re.sub(r'of that part of the bank\..*$', 'of that part.', p['why'])
text = json.dumps(m, ensure_ascii=False)
assert 'No practice questions come' in m['about'] and 'added a question bank' in m['about'], 'the about text changed; update this script'
assert not re.search(r'bank questions|data:image', text), 'bank counts or pictures left in'
assert not [i for i in ids if i in text], 'question ids left in'
hits = sorted({' '.join(g) for s in strings(m) for w in [words(s)] for g in (tuple(w[i:i + N]) for i in range(len(w) - N + 1)) if g in seen and len(seen[g]) <= 3})
assert not hits, f'{N} words in a row from a bank question: {hits[:5]}'
json.dump(m, open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(f"{out}: {len(m['chapters'])} chapters, {sum(len(c['submodules']) for c in m['chapters'])} lessons, {len(text) / 1e6:.2f} MB, version {m['version']}")
