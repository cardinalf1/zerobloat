"""Tells module authors to spread the right answer across positions, and makes the skill validator check it.
usage: python3 answer_spread_patch.py FILE [FILE ...]   (MODULE_FORMAT.md copies and SKILL.md copies). Safe to run twice."""
import sys, re
RULE = ("- **Spread the right answers.** In every set of options (practice MCQs, `mcq`/`check`/`predict` blocks, `faded` step choices, "
        "`chain` slot choices) put the correct one in a different position each time, roughly evenly across A, B, C and D over a chapter. "
        "Never default to the second option, and never make the first chain choice always right. Write each set, then shuffle it and set `answer` "
        "to the new index (move `feedback[]` with the options). The app also reshuffles options when it shows them, unless they say things like "
        "\"both A and B\" or the solution names a letter, so don't refer to options by letter.")
CHECK = r'''
# right answers must be spread across positions (AI authors tend to put them second)
from collections import Counter
pos = Counter()
def _walk(bs):
    for b in bs or []:
        if b.get('type') in ('mcq', 'check', 'predict') and isinstance(b.get('answer'), int): pos[b['answer']] += 1
        for x in (b.get('slots') or []) + [s for s in (b.get('steps') or []) if isinstance(s, dict)]:
            if isinstance(x.get('answer'), int) and x.get('options'): pos[x['answer']] += 1
for c in m['chapters']:
    for s in c.get('submodules', []): _walk(s.get('blocks'))
    for q in c.get('questions', []):
        if q.get('kind') == 'mcq' and isinstance(q.get('answer'), int): pos[q['answer']] += 1
        _walk(q.get('blocks'))
tot = sum(pos.values())
if tot >= 8 and max(pos.values()) > 0.4 * tot:
    err.append('right answers bunch up in one position %s: shuffle the options and fix each answer index' % dict(sorted(pos.items())))
'''
for f in sys.argv[1:]:
    s = open(f, encoding='utf-8').read()
    if 'Spread the right answers' in s: print('already:', f); continue
    done = False
    for anchor in ['\n## Checklist for an AI writing a module\n', '\n### Interactives must make students think first\n']:
        if anchor in s: s = s.replace(anchor, anchor + RULE + '\n' if 'Checklist' in anchor else '\n' + RULE + '\n' + anchor, 1); done = True; break
    if not done:
        m = re.search(r'\n3\. Write the lessons[^\n]*\n', s)
        if m: s = s[:m.end()] + '   ' + RULE[2:] + '\n' + s[m.end():]; done = True
    assert done, f + ': no place for the rule'
    if "print('\\n'.join(err) or 'OK'" in s:
        s = s.replace("print('\\n'.join(err) or 'OK'", CHECK.lstrip('\n') + "print('\\n'.join(err) or 'OK'", 1)
    open(f, 'w', encoding='utf-8').write(s); print('patched', f)
