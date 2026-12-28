"""Makes the SAT lessons module for the website (private: never commit its output): the lessons and the questions written for zeroBloat (source "Original"), nothing from a question bank (ids starting cb-).
usage: lessons_only.py FULL_MODULE.json OUT.zbmod.json
Lessons, their built-in checks, mug cards, glossary and syllabus stay. Fails if any bank text is left in."""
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
        if q['id'].startswith('or-') and q.get('source') == 'Original': continue
        assert q['id'].startswith('cb-'), 'who wrote ' + q['id'] + '?'
        ids.add(q['id'])
        for t in (q.get('passage'), q.get('stem'), *(q.get('options') or [])):
            w = words(t)
            for i in range(len(w) - N + 1): seen.setdefault(tuple(w[i:i + N]), set()).add(q['id'])
    c['questions'] = [q for q in c['questions'] if q['id'].startswith('or-')]
m.pop('uid_aliases', None)
m['version'] += '-open'
own = sum(len(c['questions']) for c in m['chapters'])
m['about'] = re.sub(r'(\d+) short lessons and [\d,]+ questions with worked solutions\.', rf'\1 short lessons and {own} original practice questions with worked solutions. Add your own question bank in the Blackbook tab for more.', m['about'])
m['about'] = re.sub(r'5\. \*\*Practice\.\*\*[^\n]*', '5. **Practice** with drills and questions after each lesson. Timed tests open once you\'ve added a question bank.', m['about'])
for p in m.get('priorities', []): p['why'] = re.sub(r'of that part of the bank\..*$', 'of that part.', p['why'])
text = json.dumps(m, ensure_ascii=False)
assert 'original practice questions' in m['about'] and 'added a question bank' in m['about'], 'the about text changed; update this script'
assert not re.search(r'bank questions|data:image', text), 'bank counts or pictures left in'
assert not [i for i in ids if i in text], 'question ids left in'
# our own questions use the test's standard wording ("Which choice completes the text with...") but must share nothing longer or rarer than that
STOCK = ['which choice completes the text with the most logical and precise word or phrase', 'which choice best describes the function of the underlined portion in the text as a whole', 'which choice most effectively uses data from the table to support the',
         'which choice most effectively uses relevant information from the notes to accomplish this goal', 'while researching a topic a student has taken the following notes a', 'based on the texts how would the author of text 2 most likely respond to the',
         'what is the y coordinate of the y intercept of the graph of', 'what is the x coordinate of the x intercept of line k']
M, ours, long = 12, [c.pop('questions') for c in m['chapters']], set()
for s in (q[k] for c in json.load(open(src, encoding='utf-8'))['chapters'] for q in c['questions'] if q['id'] in ids for k in ('passage', 'stem') if q.get(k)):
    w = words(s); long.update(tuple(w[i:i + M]) for i in range(len(w) - M + 1))
bad = sorted({' '.join(w[i:i + M]) for o in ours for s in strings(o) for w in [words(s)] for i in range(len(w) - M + 1) if tuple(w[i:i + M]) in long and not any(' '.join(w[i:i + M]) in x for x in STOCK)})
assert not bad, f'{M} words in a row from a bank question: {bad[:5]}'
hits = sorted({' '.join(g) for s in strings(m) for w in [words(s)] for g in (tuple(w[i:i + N]) for i in range(len(w) - N + 1)) if g in seen and len(seen[g]) <= 3})
assert not hits, f'{N} words in a row from a bank question: {hits[:5]}'
for c, o in zip(m['chapters'], ours): c['questions'] = o
json.dump(m, open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(f"{out}: {len(m['chapters'])} chapters, {sum(len(c.get('submodules') or c.get('lessons') or []) for c in m['chapters'])} lessons, {own} questions, {len(text) / 1e6:.2f} MB, version {m['version']}")
