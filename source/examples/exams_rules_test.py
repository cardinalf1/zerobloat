"""Exams and AI on the server, checked straight against Postgres (the local stand-in, never the live project).
usage: python3 exams_rules_test.py HOST PORT DB     needs psql; every person and answer here is made up"""
import json, subprocess, sys
HOST, PORT, DB = sys.argv[1:4]; bad = 0
class No(Exception): pass
def q(sql):
    r = subprocess.run(['psql', '-h', HOST, '-p', PORT, '-U', 'postgres', '-qAt', '-v', 'ON_ERROR_STOP=1', '-d', DB], input=sql, capture_output=True, text=True)
    if r.returncode: raise No(r.stderr.strip().split('\n')[0])
    return r.stdout.strip()
lit = lambda v: 'null' if v is None else str(v).lower() if isinstance(v, bool) else str(v) if isinstance(v, (int, float)) else "'" + (json.dumps(v) if isinstance(v, (dict, list)) else v).replace("'", "''") + "'"
def call(who, fn, **a):
    c = json.dumps({'sub': ID[who]}) if who else ''
    r = q(f"begin; select set_config('request.jwt.claims',{lit(c)},true) \\g /dev/null\nset local role {'authenticated' if who else 'anon'};\nselect to_json(public.{fn}({','.join(k + ' => ' + lit(v) for k, v in a.items())}));\ncommit;")
    return json.loads(r) if r else None
def ok(c, n, x=None):
    global bad; print('ok  ' if c else 'FAIL', n, '' if c else x)
    if not c: bad += 1
def no(n, f, want=''):
    try: x = f(); ok(False, n, x)
    except No as e: ok(want in str(e), n, str(e))
q("delete from auth.users where email like 'xm-%'"); ID = {}
for n in ['boss', 'teach', 'other', 'ann', 'ben', 'cat', 'out']:
    i = q(f"insert into auth.users(email,encrypted_password) values('xm-{n}','x') returning id"); q(f"insert into public.profiles(id,username) values('{i}','xm_{n}')"); ID[n] = i
q(f"insert into private.admins values('{ID['boss']}')")
for t in ['teach', 'other']: call('boss', 'admin_set_teacher', p_user=ID[t], p_on=True)
C = call('teach', 'class_create', p_name='Exam class'); code = call('teach', 'my_classes')['teaching'][0]['code']
for s in ['ann', 'ben', 'cat']: call(s, 'class_join', p_code=code); call('teach', 'class_member', p_class=C, p_user=ID[s], p={'ok': True})
# setting one
def I(sec, i, key=None, **k): return {'q': {'id': i, 'stem': 'stem ' + i, 'marks': 1, **k}, 'topic': 'T', 'mid': 'm', 'cid': 'c', 'sec': sec, **({'key': key} if key else {})}
KEY = [{'p': 'SECRET point one', 'm': 2}, {'p': 'SECRET point two', 'm': 2}]
items = [I(0, 'a1', kind='mcq', options=['a', 'b'], answer=1), I(0, 'a2', kind='numerical', accepted=['1/2'])] + [I(1, f'b{i}', KEY, kind='long', marks=4, solution='SECRET model') for i in range(4)]
paper = {'sections': [{'t': 'Section A', 'note': 'All of it'}, {'t': 'Section B', 'choose': 2}], 'read': 10, 'grades': [{'g': 'C', 'min': 40}, {'g': 'A', 'min': 80}], 'full': True}
due = q("select now()+interval '1 day'"); P = {'title': 'Mock', 'items': items, 'due_at': due, 'limit_min': 60, 'paper': paper}
put = lambda **k: call('teach', 'exam_set', p_class=C, p={**P, **k})
no('a student can\'t set an exam', lambda: call('ann', 'exam_set', p_class=C, p=P), 'teachers'); no('nor another teacher', lambda: call('other', 'exam_set', p_class=C, p=P), "isn't yours")
no('marking points have to add up', lambda: put(items=items[:2] + [{**items[2], 'key': KEY[:1]}] + items[3:]), 'question 3 don')
no('questions stay in the order of their sections', lambda: put(items=items[::-1]), 'order'); no('no empty sections', lambda: put(paper={**paper, 'sections': paper['sections'] + [{'t': 'C'}]}), 'no questions')
no('a choice needs equal marks', lambda: put(items=items[:5] + [I(1, 'b9', kind='long', marks=6)]), 'same marks'); no('an exam has a time limit', lambda: put(limit_min=None), 'minutes')
X = put()
# sitting it
r = call('ann', 'work_open', p_assignment=X); ok(r['mode'] == 'ready' and float(r['paper']['marks']) == 10 and r['paper']['counts'] == {'0': 2, '1': 4} and 'grades' not in r['paper'] and 'SECRET' not in json.dumps(r), 'the cover page: out of 10, because two of the four long ones count', r)
r = call('ann', 'work_open', p_assignment=X, p_start=True); s = json.dumps(r)
ok(r['mode'] == 'do' and [i['sec'] for i in r['items']] == [0, 0, 1, 1, 1, 1] and not any(k in s for k in ['SECRET', '"key"', '"answer"', 'accepted', 'solution', 'grades']), 'the paper arrives with sections and with no key', s)
mins = lambda a, b: round(float(q(f"select extract(epoch from '{b}'::timestamptz - '{a}'::timestamptz)/60")), 1)
ok(mins(r['started_at'], r['stop_at']) == 70 and mins(r['started_at'], r['read_until']) == 10, 'reading time comes on top')
call('ann', 'work_save', p_assignment=X, p_try=1, p_answers={'0': {'r': 1}}); ok(call('ann', 'work_open', p_assignment=X)['answers'] == {}, 'nothing can be written during reading time')
early = lambda w: q(f"update private.work set started_at = started_at - interval '11 minutes' where assignment_id='{X}' and user_id='{ID[w]}'")
early('ann'); call('ann', 'work_save', p_assignment=X, p_try=1, p_answers={'0': {'r': 1}, '1': {'r': '.5'}, '2': {'r': 'one'}, '3': {'r': 'two'}, '4': {'r': 'three'}})
for _ in range(2): call('ann', 'exam_away', p_assignment=X, p_try=1, p_seconds=12.4)
call('ben', 'work_open', p_assignment=X, p_start=True); early('ben'); call('ben', 'work_save', p_assignment=X, p_try=1, p_answers={'0': {'r': 0}, '5': {'r': 'only one'}})
D = lambda live=False: call('teach', 'exam_desk', p_assignment=X, p_live=live); W = lambda d, w: [p for p in d['people'] if p['u'] == ID[w]][0]['work'][-1]
d = D(True); ok(W(d, 'ann')['answered'] == 5 and [a['s'] for a in W(d, 'ann')['away']] == [12, 12] and 'items' not in d and 'answers' not in W(d, 'ann') and [p['work'] for p in d['people'] if p['u'] == ID['cat']] == [[]], 'the teacher watches: who started, how far, who left the page', d)
for who in ['ann', 'other', 'boss']: no(f'{who} can\'t open the desk', lambda: call(who, 'exam_desk', p_assignment=X))
no('it can\'t be released while people write', lambda: call('teach', 'exam_release', p_assignment=X), '2 people are still writing')
ok(call('teach', 'exam_more', p_assignment=X, p_minutes=15) == 2 and mins(r['started_at'], W(D(True), 'ann')['stop_at']) == 74, 'fifteen more minutes for everyone writing', W(D(True), 'ann'))
no('students can\'t give themselves time', lambda: call('ann', 'exam_more', p_assignment=X, p_minutes=15), 'teachers')
call('ann', 'work_save', p_assignment=X, p_try=1, p_done=True); ok(call('teach', 'exam_collect', p_assignment=X) == 1, 'the rest are collected')
w = W(D(), 'ben'); ok(w['done_at'] and w['pending'] == 1 and set(w['scores']) == {'0', '1', '2'} and float(w['outof']) == 6, 'one long answer to mark, one skipped counts as nothing, the other two aren\'t counted', w)
ok(call('teach', 'exam_more', p_assignment=X, p_minutes=5, p_user=ID['ben'], p_back=True) == 1 and call('ben', 'work_open', p_assignment=X)['answers']['5']['r'] == 'only one', 'someone can be let back in where they were'); call('ben', 'work_save', p_assignment=X, p_try=1, p_answers={'2': {'r': 'a second'}}, p_done=True)
# marking
no('written answers have to be marked first', lambda: call('teach', 'exam_release', p_assignment=X), '5 written answers')
m = lambda w, i, v: call('teach', 'class_mark', p_assignment=X, p_user=ID[w], p_try=1, p_q=i, p_mark=v)
m('ann', 2, .25); m('ann', 3, 1); z = m('ann', 4, .75); ok(float(z['got']) == 9 and float(z['outof']) == 10 and '2' not in z['scores'], 'the best two of three count', z)
m('ben', 5, .5); z = m('ben', 2, 0); ok(float(z['got']) == 2 and float(z['outof']) == 10, 'an answer worth nothing still takes its place', z)
ok(W(D(), 'ann')['grade'] == 'A' and W(D(), 'ben')['grade'] is None, 'grades come from the teacher\'s own boundaries')
# AI
no('AI is off until an admin turns it on', lambda: call('teach', 'ai_start', p_task='mark', p_assignment=X, p_list=[{'u': ID['ann'], 'try': 1, 'q': 2}]), 'AI is off'); no('a teacher can\'t turn it on', lambda: call('teach', 'admin_ai_set', p={'on': True}), 'admins only')
call('boss', 'admin_ai_set', p={'on': True, 'teacher_day': 4})
L = [{'u': ID['ann'], 'try': 1, 'q': 2}, {'u': ID['ann'], 'try': 1, 'q': 0}, {'u': ID['ben'], 'try': 1, 'q': 3}]
for who in ['ann', 'out']:
    for t in ['mark', 'key', 'admin', 'try']: no(f'{who} has no AI ({t})', lambda: call(who, 'ai_start', p_task=t, p_assignment=X, p_list=L), 'admins only' if t in ('admin', 'try') else 'teachers')
no('signed out has none either', lambda: call(None, 'ai_start', p_task='key'), 'permission denied'); no('a teacher has no admin AI', lambda: call('teach', 'ai_start', p_task='admin'), 'admins only'); no('or another teacher\'s class', lambda: call('other', 'ai_start', p_task='mark', p_assignment=X, p_list=L), "isn't yours")
no('students can\'t read the settings', lambda: call('ann', 'ai_state'), 'teachers'); no('a teacher can\'t write suggestions', lambda: call('teach', 'svc_ai_done', p_job=C, p_ok=True), 'permission denied')
j = call('teach', 'ai_start', p_task='mark', p_assignment=X, p_list=L); s = json.dumps(j)
ok(len(j['answers']) == 1 and j['answers'][0]['answer'] == 'one' and j['questions']['2']['key'] == KEY and 'xm_' not in s, 'only written answers that exist go out, with the key and no names', s)
q(f"select public.svc_ai_done('{j['job']}',true,10,20,null,{lit([{'u': ID['ann'], 'try': 1, 'q': 2, 'got': 99, 'points': [{'p': 0, 'm': 2}], 'why': 'because', 'sure': 'odd', 'flag': ''}])})")
w = W(D(), 'ann'); ok(float(w['ai']['2']['got']) == 4 and w['ai']['2']['sure'] == 'low' and float(w['marks']['2']['m']) == .25 and float(w['got']) == 9, 'a suggestion is kept apart, held to the question\'s marks, and changes no mark', w)
no('a job can\'t be answered twice', lambda: q(f"select public.svc_ai_done('{j['job']}',true)"), 'no such job')
no('the daily limit holds', lambda: call('teach', 'ai_start', p_task='key', p_n=4), "today's limit"); ok(call('teach', 'ai_state') == {'on': True, 'left': 3}, 'and shows what\'s left')
ok(call('boss', 'admin_ai')['use'][0]['username'] == 'xm_teach', 'the admin sees who used it')
# out with the results, and fixing the key
ok(call('ann', 'work_open', p_assignment=X)['mode'] == 'wait', 'nothing shows before release'); call('teach', 'exam_comment', p_assignment=X, p_user=ID['ann'], p_try=1, p_text='Well argued.'); call('teach', 'exam_release', p_assignment=X)
r = call('ann', 'work_open', p_assignment=X); ok(r['mode'] == 'review' and r['grade'] == 'A' and r['comment'] == 'Well argued.' and r['items'][2]['key'] == KEY and 'because' not in json.dumps(r), 'released: grade, comment and marking points, and nothing the AI said', r)
no('nobody goes back in after that', lambda: call('teach', 'exam_more', p_assignment=X, p_minutes=5, p_user=ID['ben'], p_back=True), 'already out')
no('a fixed key has to make sense', lambda: call('teach', 'exam_fix', p_assignment=X, p_q=0, p={'answer': 7}), 'options'); no('a student can\'t fix it', lambda: call('ann', 'exam_fix', p_assignment=X, p_q=0, p={'answer': 0}), 'teachers')
call('teach', 'exam_fix', p_assignment=X, p_q=0, p={'answer': 0}); d = D(); ok(float(W(d, 'ann')['got']) == 8 and float(W(d, 'ben')['got']) == 3 and float(W(d, 'ann')['marks']['3']['m']) == 1, 'a wrong key is fixed for everyone, and marks given by hand stay', (W(d, 'ann'), W(d, 'ben')))
ok([w['exam'] for w in call('ann', 'my_classes')['classes'][0]['work']] == [True] and call('teach', 'class_open', p_class=C)['assignments'][0]['exam'] is True, 'both lists know it\'s an exam')
T = call('teach', 'class_assign', p_class=C, p={'kind': 'test', 'title': 'Plain', 'items': items[:2], 'due_at': due, 'limit_min': 10}); r = call('cat', 'work_open', p_assignment=T, p_start=True); ok(r['paper'] is None and mins(r['started_at'], r['stop_at']) == 10, 'an ordinary test is as before')
call('cat', 'work_save', p_assignment=T, p_try=1, p_answers={'0': {'r': 1}}, p_done=True); ok(float(W(call('teach', 'exam_desk', p_assignment=T), 'cat')['got']) == 1, 'and is marked as before')
# graded homework
hw = [I(0, 'h1', kind='mcq', options=['a', 'b'], answer=1), I(0, 'h2', KEY, kind='short', marks=4, solution='SECRET model')]; hwk = lambda **k: call('teach', 'class_assign', p_class=C, p={'kind': 'homework', 'hold': True, 'title': 'Graded', 'items': hw, 'due_at': due, **k})
no('its marking points have to add up too', lambda: hwk(items=[I(0, 'h3', KEY[:1], kind='short', marks=4)]), 'add up'); G = hwk(); GW = lambda w: W(call('teach', 'exam_desk', p_assignment=G), w)
r = call('ann', 'work_open', p_assignment=G); ok(r['mode'] == 'do' and r['hold'] and not any(k in json.dumps(r) for k in ['SECRET', '"key"', '"answer"', 'solution']), 'graded homework arrives with no key', r)
call('ann', 'work_save', p_assignment=G, p_try=1, p_answers={'0': {'r': 0}, '1': {'r': 'first', 's': 1}}); call('ann', 'work_save', p_assignment=G, p_try=1, p_answers={'0': {'r': 1}}); r = call('ann', 'work_save', p_assignment=G, p_try=1, p_answers={}, p_done=True)
ok(r['mode'] == 'wait' and r['answers'] == {} and 'scores' not in r and 'SECRET' not in json.dumps(r), 'handed in, it shows no score and no key', r); w = GW('ann'); ok(w['answers']['0']['r'] == 1 and 's' not in w['answers']['1'] and w['pending'] == 1 and w['ask'] == [1], 'answers can be changed until then, and nobody marks themselves', w)
c = call('ann', 'my_classes')['classes'][0]['work']; ok([(x['released'], x['pct']) for x in c if x['id'] == G] == [(False, None)] and all(x['id'] != G for x in call('ann', 'my_progress')), 'no list gives the grade away'); ok([a['released'] for a in call('teach', 'class_open', p_class=C)['assignments'] if a['id'] == G] == [False], 'the teacher sees it isn\'t sent')
no('it can\'t go back with answers left to mark', lambda: call('teach', 'exam_release', p_assignment=G), '1 written answer')
call('ben', 'work_save', p_assignment=G, p_try=1, p_answers={'1': {'r': 'other'}}, p_done=True); call('cat', 'work_save', p_assignment=G, p_try=1, p_answers={'0': {'r': 1}}); call('boss', 'admin_ai_set', p={'teacher_day': 1000})
j = call('teach', 'ai_start', p_task='mark', p_assignment=G, p_list=[{'u': ID[w], 'try': 1, 'q': 1} for w in ['ann', 'ben']]); q(f"select public.svc_ai_done('{j['job']}',true,1,1,null,{lit([{'u': ID['ann'], 'try': 1, 'q': 1, 'got': 3, 'points': [], 'why': 'inner', 'say': 'Good, add an example.', 'sure': 'high', 'flag': ''}, {'u': ID['ben'], 'try': 1, 'q': 1, 'got': 4, 'points': [], 'why': 'x', 'say': 'y', 'sure': 'high', 'flag': 'odd'}])})")
w = GW('ann'); ok(w['clear'] == 1 and w['look'] == 0 and w['ask'] == [] and w['marks'] == {} and w['ai']['1']['say'] == 'Good, add an example.' and GW('ben')['look'] == 1, 'the AI\'s mark and feedback wait for the teacher', w)
for who in ['ann', 'other']: no(f'{who} can\'t take suggestions', lambda: call(who, 'work_accept', p_assignment=G))
ok(call('teach', 'work_accept', p_assignment=G) == 1 and call('teach', 'work_accept', p_assignment=G) == 0, 'the clear ones are taken once, the flagged one isn\'t'); w = GW('ann'); ok(float(w['got']) == 4 and w['marks']['1'] == {'m': .75, 'n': 'Good, add an example.'} and GW('ben')['pending'] == 1, 'the mark counts and the feedback becomes the note', w)
call('teach', 'class_mark', p_assignment=G, p_user=ID['ben'], p_try=1, p_q=1, p_mark=.5, p_note='By hand.'); call('teach', 'exam_release', p_assignment=G); r = call('ann', 'work_open', p_assignment=G); ok(r['mode'] == 'review' and r['marks']['1']['n'] == 'Good, add an example.' and 'inner' not in json.dumps(r), 'sent back while one is still late: grade, feedback, and not the AI\'s reasons', r)
r = call('cat', 'work_open', p_assignment=G); ok(r['mode'] == 'do' and 'SECRET' not in json.dumps(r), 'the late one still gets no key'); r = call('cat', 'work_save', p_assignment=G, p_try=1, p_answers={}, p_done=True); ok(r['mode'] == 'review', 'and sees the result on handing in')
r = call('ann', 'my_progress'); g = [x for x in r if x['id'] == G]; ok(len(g) == 1 and float(g[0]['got']) == 4 and g[0]['avg'] is None and len(g[0]['q']) == 2 and not any(ID[w] in json.dumps(r) for w in ['ben', 'cat']) and 'SECRET' not in json.dumps(r), 'a student\'s dashboard has only their own work, and no average from three people', r)
ok(call('out', 'my_progress') == [], 'someone in no class has an empty one'); no('signed out has none', lambda: call(None, 'my_progress'), 'permission denied')
O = hwk(hold=False, title='Practice'); r = call('ann', 'work_open', p_assignment=O); ok('SECRET model' in json.dumps(r) and not r['hold'], 'practice homework still shows answers as it goes'); call('ann', 'work_save', p_assignment=O, p_try=1, p_answers={'0': {'r': 0}, '1': {'r': 'x', 's': 1}}); call('ann', 'work_save', p_assignment=O, p_try=1, p_answers={'0': {'r': 1}}, p_done=True); ok(GW and W(call('teach', 'exam_desk', p_assignment=O), 'ann')['answers']['0']['r'] == 0, 'and the first answer stands there')
no('a test can\'t be held that way', lambda: q(f"update private.assignments set hold = true where id = '{T}'"), 'violates')
q(f"delete from private.classes where id='{C}'"); ok(q("select count(*) from private.ai_marks") == '0', 'suggestions go when the class goes'); q("update private.ai_settings set on_=false, teacher_day=1000"); q("delete from auth.users where email like 'xm-%'")
# Supabase's API refuses these, and this Postgres doesn't, so look for them in the text of every function
import re
src = json.loads(q("select json_object_agg(p.oid::regprocedure::text, p.prosrc) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','private') and p.prokind = 'f'"))
bare = [k for k, v in src.items() for x in re.split(';', re.sub(r'--[^\n]*', '', v)) if re.search(r'\b(update\s+[\w.]+(\s+\w+)?\s+set|delete\s+from)\b', x, re.I) and not re.search(r'\bwhere\b', x, re.I)]
ok(not bare, 'no UPDATE or DELETE without a WHERE', bare)
print(bad, 'FAILED') if bad else print('all passed'); sys.exit(bool(bad))
