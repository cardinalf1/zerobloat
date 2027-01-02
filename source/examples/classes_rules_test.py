"""Teacher mode's server rules, checked straight against Postgres (the local stand-in, never the live project).
usage: python3 classes_rules_test.py HOST PORT DB     needs psql; every person and answer here is made up"""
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
q("delete from auth.users where email like 'tm-%'")
ID = {}
for n in ['boss', 'teach', 'other', 'ann', 'ben', 'cat', 'dan', 'eve', 'fay', 'out']:
    i = q(f"insert into auth.users(email,encrypted_password) values('tm-{n}','x') returning id"); q(f"insert into public.profiles(id,username) values('{i}','tm_{n}')"); ID[n] = i
q(f"insert into private.admins values('{ID['boss']}')")
# marking has to agree with the app: (question, answer, expected)
Q = lambda **k: {'id': 'q', 'stem': 's', 'marks': 1, **k}
for i, (a, r, e) in enumerate([({'kind': 'mcq', 'options': [1, 2], 'answer': 1}, 1, 1), ({'kind': 'mcq', 'options': [1, 2], 'answer': 1}, 0, 0), ({'kind': 'mcq', 'options': [1, 2], 'answer': 1}, '1', 0),
    ({'kind': 'numerical', 'accepted': ['7/2', '3.5']}, '3.5', 1), ({'kind': 'numerical', 'accepted': ['7/2']}, '7/2', 1), ({'kind': 'numerical', 'accepted': ['7/2']}, ' 3.50 ', 1), ({'kind': 'numerical', 'accepted': ['2/3']}, '.6667', 1), ({'kind': 'numerical', 'accepted': ['2/3']}, '.6666', 1), ({'kind': 'numerical', 'accepted': ['2/3']}, '.667', 0),
    ({'kind': 'numerical', 'accepted': ['-2.5']}, '−2.5', 1), ({'kind': 'numerical', 'accepted': ['3']}, '3/0', 0), ({'kind': 'numerical', 'accepted': ['3']}, 'three', 0), ({'kind': 'numerical', 'accepted': ['1200']}, '1,200', 1), ({'kind': 'numerical', 'answer': 200}, 200.9, 1), ({'kind': 'numerical', 'answer': 200}, 202, 0), ({'kind': 'numerical', 'answer': 0}, 0, 1),
    ({'kind': 'numeric', 'answer': 10, 'tolerance': 2}, 11.9, 1), ({'kind': 'short', 'solution': 'x'}, 'words', None)]):
    g = q(f"select private.mark({lit(Q(**a))}::jsonb,{lit(json.dumps(r))}::jsonb)"); ok((None if g == '' else float(g)) == e, f'marking case {i + 1}', (a, r, g))
# roles
no('a student can\'t make a class', lambda: call('ann', 'class_create', p_name='X'), 'teachers')
no('nobody can make themselves a teacher', lambda: call('ann', 'admin_set_teacher', p_user=ID['ann'], p_on=True), 'admins only')
for t in ['teach', 'other']: call('boss', 'admin_set_teacher', p_user=ID[t], p_on=True)
ok(call('teach', 'my_access')['teacher'] and not call('ann', 'my_access')['teacher'], 'the teacher right shows in my_access')
C = call('teach', 'class_create', p_name='12 Econ'); D = call('other', 'class_create', p_name='Other class')
code = call('teach', 'my_classes')['teaching'][0]['code']
no('signed out sees nothing', lambda: call(None, 'my_classes'), 'permission denied'); no('tables can\'t be read directly', lambda: q(f"set role authenticated; select * from private.work"), 'permission denied')
ok(call('ann', 'class_peek', p_code='WRONG77') is None and call('ann', 'class_peek', p_code=code[:3].lower() + '-' + code[3:])['name'] == '12 Econ', 'a code works however it is typed, a wrong one finds nothing')
for s in ['ann', 'ben', 'cat', 'eve', 'fay']: call(s, 'class_join', p_code=code)
call('boss', 'admin_class_member', p_class=C, p_username='tm_dan', p_on=True)
ok(call('dan', 'my_classes')['classes'][0]['state'] == 'invited' and 'work' not in call('dan', 'my_classes')['classes'][0], 'someone the admin adds is only invited')
no('an uninvited person can\'t join by class id', lambda: (_ for _ in ()).throw(No('null')) if call('out', 'class_join', p_class=C) is None else 1)
call('dan', 'class_join', p_class=C); ok(call('dan', 'my_classes')['classes'][0]['state'] == 'joined', 'and is in once they press join')
no('another teacher can\'t open the class', lambda: call('other', 'class_open', p_class=C), "isn't yours"); no('nor can a student', lambda: call('ann', 'class_open', p_class=C), 'teachers'); no('nor can an admin, through the teacher\'s page', lambda: call('boss', 'class_open', p_class=C), 'teachers')
# homework
I = lambda **k: {'q': Q(**k), 'topic': 'T1', 'mid': 'm', 'cid': 'c', 'ct': 'Chapter'}
mcq = I(kind='mcq', options=['a', 'b', 'c'], answer=2, solution='why', feedback=['x', 'y', 'z']); grid = I(kind='numerical', accepted=['1/2'], solution='half'); short = I(kind='short', solution='model answer', marks=2)
due = q("select now()+interval '2 days'")
HW = call('teach', 'class_assign', p_class=C, p={'kind': 'homework', 'title': 'HW 1', 'items': [mcq, grid, short], 'lessons': [{'mid': 'm', 'cid': 'c', 'sid': 's', 'title': 'L'}], 'due_at': due})
no('a student can\'t set work', lambda: call('ann', 'class_assign', p_class=C, p={'kind': 'homework', 'title': 'x', 'items': [mcq], 'due_at': due}), 'teachers')
no('an mcq with no answer is refused', lambda: call('teach', 'class_assign', p_class=C, p={'kind': 'homework', 'title': 'x', 'items': [I(kind='mcq', options=['a', 'b'])], 'due_at': due}), 'no right answer')
w = call('ann', 'work_open', p_assignment=HW); ok(w['mode'] == 'do' and w['items'][0]['q']['answer'] == 2, 'homework comes with its answers')
no('someone outside the class can\'t open it', lambda: call('out', 'work_open', p_assignment=HW), "isn't here")
call('ann', 'work_save', p_assignment=HW, p_try=1, p_answers={'0': {'r': 1, 't': 5000, 'c': 'sure'}}); r = call('ann', 'work_save', p_assignment=HW, p_try=1, p_answers={'0': {'r': 2}, '1': {'r': '.5'}, '2': {'r': 'my words', 's': 1}, '9': {'r': 1}, 'x': {}}, p_lessons={'0': 1}, p_done=True)
ok(r['mode'] == 'review' and r['scores'] == {'0': 0, '1': 1, '2': 1} and r['got'] == 3 and r['outof'] == 4 and r['pending'] == 1 and list(r['read']) == ['0'], 'homework: the first answer stands, marked here, own mark kept until the teacher marks it', r)
call('teach', 'class_mark', p_assignment=HW, p_user=ID['ann'], p_try=1, p_q=2, p_mark=0.5, p_note='Say why.'); r = call('ann', 'work_open', p_assignment=HW)
ok(r['got'] == 2 and r['pending'] == 0 and r['marks']['2']['n'] == 'Say why.', 'the teacher\'s mark replaces it, with a note', r)
no('another teacher can\'t mark it', lambda: call('other', 'class_mark', p_assignment=HW, p_user=ID['ann'], p_try=1, p_q=2, p_mark=1), "isn't yours")
call('cat', 'work_save', p_assignment=HW, p_try=1, p_answers={'0': {'r': 2}}, p_done=True)
o = call('teach', 'class_open', p_class=C); ok({x['u'] for x in o['work']} == {ID['ann'], ID['cat']} and len(o['members']) == 6, 'the teacher sees results as soon as someone has joined, with nothing to tick', o['work'])
call('teach', 'class_member', p_class=C, p_user=ID['cat'], p={'ok': False}); ok(any(w['u'] == ID['cat'] for w in call('teach', 'class_open', p_class=C)['work']), 'an old page can\'t untick someone')
# a test
T = call('teach', 'class_assign', p_class=C, p={'kind': 'test', 'title': 'Test 1', 'items': [{**mcq, 'q': {**mcq['q'], 'secret_answer': 'c', 'blocks': [{'type': 'md', 'md': 'ok'}, {'type': 'mcq', 'answer': 1}]}}, grid, short], 'due_at': due, 'limit_min': 10})
r = call('ann', 'work_open', p_assignment=T); ok(r['mode'] == 'ready' and 'items' not in r, 'a test shows no questions before Start')
r = call('ann', 'work_open', p_assignment=T, p_start=True); s = json.dumps(r['items'])
ok(r['mode'] == 'do' and not any(k in s for k in ['"answer"', 'solution', 'feedback', 'accepted', 'secret', 'half', 'why']) and [b['type'] for b in r['items'][0]['q']['blocks']] == ['md'], 'a test goes out with no answers in it', s)
call('ann', 'work_save', p_assignment=T, p_try=1, p_answers={'0': {'r': 0}}); call('ann', 'work_save', p_assignment=T, p_try=1, p_answers={'0': {'r': 2}, '1': {'r': '1/2'}, '2': {'r': 'written'}})
r = call('ann', 'work_save', p_assignment=T, p_try=1, p_done=True); ok(r['mode'] == 'wait' and r['items'] == [] and r['answers'] == {} and 'scores' not in r, 'after handing in: no answers and no score until they are released', r)
r = call('ann', 'work_save', p_assignment=T, p_try=1, p_answers={'0': {'r': 1}}); ok(r['mode'] == 'wait', 'nothing changes after handing in'); no('a second try isn\'t there', lambda: call('ann', 'work_save', p_assignment=T, p_try=2, p_answers={}), 'Start it first')
ok([w for w in call('ann', 'my_classes')['classes'][0]['work'] if w['id'] == T][0]['pct'] is None, 'the list doesn\'t give the score away')
call('teach', 'class_member', p_class=C, p_user=ID['ben'], p={'extra': 50}); r = call('ben', 'work_open', p_assignment=T, p_start=True)
ok(q(f"select round(extract(epoch from '{r['stop_at']}'::timestamptz - '{r['started_at']}'::timestamptz))") == '900', 'extra time: 50% on 10 minutes is 15'); call('ben', 'work_save', p_assignment=T, p_try=1, p_answers={'0': {'r': 2}})
q(f"update private.work set started_at = now()-interval '20 minutes' where assignment_id='{T}' and user_id='{ID['ben']}'"); r = call('ben', 'work_save', p_assignment=T, p_try=1, p_answers={'1': {'r': '.5'}}); ok(r['mode'] == 'wait' and r['late'], 'time is up: answers sent later don\'t count')
x = [w for w in call('teach', 'class_open', p_class=C)['work'] if w['a'] == T]; B = [w for w in x if w['u'] == ID['ben']][0]; A = [w for w in x if w['u'] == ID['ann']][0]
ok(B['got'] == 1 and B['outof'] == 4 and A['got'] == 2 and A['outof'] == 2 and A['pending'] == 1, 'what was saved in time is marked, and written answers wait for the teacher', (A, B))
call('teach', 'class_except', p_assignment=T, p_user=ID['ben'], p_retry=True); r = call('ben', 'work_open', p_assignment=T, p_start=True, p_retry=True); ok(r['try'] == 2 and r['mode'] == 'do' and r['answers'] == {}, 'a second try starts empty')
call('teach', 'class_assignment_edit', p_assignment=T, p={'released': True}); r = call('ann', 'work_open', p_assignment=T); ok(r['mode'] == 'review' and r['items'][0]['q']['answer'] == 2 and r['class_avg'] is None, 'released: answers and score show, and no class average for a handful of people')
no('nobody can start it after that', lambda: call('eve', 'work_open', p_assignment=T, p_start=True), 'already out')
no('a student can\'t release it', lambda: call('ann', 'class_assignment_edit', p_assignment=T, p={'released': True}), 'teachers')
# instant results: out for one person the moment they hand in, and for nobody else
IN = call('teach', 'class_assign', p_class=C, p={'kind': 'test', 'title': 'Instant', 'items': [mcq, grid, short], 'due_at': due, 'limit_min': 10, 'instant': True})
seen = lambda who: [w for w in call(who, 'my_classes')['classes'][0]['work'] if w['id'] == IN][0]
r = call('ann', 'work_open', p_assignment=IN); ok(r['mode'] == 'ready' and r['instant'] and 'items' not in r, 'instant: the start page says so and shows no questions')
for w in ['ann', 'ben']: r = call(w, 'work_open', p_assignment=IN, p_start=True); s = json.dumps(r['items']); ok(r['mode'] == 'do' and not any(k in s for k in ['"answer"', 'solution', 'accepted']), f'instant: {w} starts with no answers in it', s)
r = call('ann', 'work_save', p_assignment=IN, p_try=1, p_answers={'0': {'r': 2, 't': 5000}, '1': {'r': '9'}, '2': {'r': 'written'}}); ok(r['mode'] == 'do' and 'scores' not in r and 'items' not in r, 'instant: saving gives nothing away', r)
r = call('ann', 'work_save', p_assignment=IN, p_try=1, p_done=True); ok(r['mode'] == 'review' and r['items'][0]['q']['answer'] == 2 and r['scores'] == {'0': 1, '1': 0} and r['pending'] == 1 and r['instant'] and not r['closed'], 'instant: handing in brings back the score and the answers, with the written one still to mark', r)
x = seen('ann'); ok(x['released'] and x['pct'] == 50 and any(p['id'] == IN for p in call('ann', 'my_progress')), 'instant: it counts on her dashboard straight away', x)
x = seen('ben'); r = call('ben', 'work_open', p_assignment=IN); ok(not x['released'] and x['pct'] is None and r['mode'] == 'do' and '"answer"' not in json.dumps(r) and all(p['id'] != IN for p in call('ben', 'my_progress')), 'instant: someone still writing sees nothing', (x, r))
no('instant: nobody who saw the answers goes back in', lambda: call('teach', 'exam_more', p_assignment=IN, p_minutes=5, p_user=ID['ann'], p_back=True), 'already out')
ok(call('eve', 'work_open', p_assignment=IN, p_start=True)['mode'] == 'do', 'instant: others can still start')
ok([a['instant'] for a in call('teach', 'class_open', p_class=C)['assignments'] if a['id'] == IN] == [True] and call('teach', 'exam_desk', p_assignment=IN)['instant'], 'instant: the teacher sees the setting')
call('teach', 'class_assignment_edit', p_assignment=IN, p={'instant': False}); ok(call('ann', 'work_open', p_assignment=IN)['mode'] == 'wait', 'instant: switched off, it waits like any test')
no('instant: a student can\'t switch it on', lambda: call('ben', 'class_assignment_edit', p_assignment=IN, p={'instant': True}), 'teachers')
call('teach', 'class_assignment_edit', p_assignment=HW, p={'instant': True}); ok(q(f"select instant from private.assignments where id='{HW}'") == 'f', 'instant: only for tests')
call('teach', 'class_assignment_edit', p_assignment=IN, p={'delete': True})
T2 = call('teach', 'class_assign', p_class=C, p={'kind': 'test', 'title': 'Later', 'items': [mcq], 'opens_at': q("select now()+interval '1 hour'"), 'due_at': due}); no('a test can\'t be opened early', lambda: call('ann', 'work_open', p_assignment=T2, p_start=True), "isn't open yet")
# the full SAT bank
cb = I(kind='mcq', options=['a', 'b'], answer=0); cb['q']['id'] = 'cb-1'; cb['mid'] = 'sat-digital'
no('full SAT questions need the right, even if the flag is left off', lambda: call('teach', 'class_assign', p_class=C, p={'kind': 'homework', 'title': 'x', 'items': [cb], 'due_at': due}), 'from the SAT')
call('boss', 'admin_set_full_sat', p_user=ID['teach'], p_on=True); F = call('teach', 'class_assign', p_class=C, p={'kind': 'homework', 'title': 'SAT', 'items': [cb], 'due_at': due})
no('and a student without it can\'t open them', lambda: call('ann', 'work_open', p_assignment=F), 'full SAT'); call('boss', 'admin_set_full_sat', p_user=ID['ann'], p_on=True); ok(call('ann', 'work_open', p_assignment=F)['mode'] == 'do', 'one with it can')
own = I(kind='mcq', options=['a', 'b'], answer=0); own['mid'] = 'sat-digital'; F2 = call('teach', 'class_assign', p_class=C, p={'kind': 'homework', 'title': 'SAT lesson', 'items': [], 'lessons': [{'mid': 'sat-digital', 'cid': 'c', 'sid': 's', 'title': 't'}], 'due_at': due}); F3 = call('teach', 'class_assign', p_class=C, p={'kind': 'homework', 'title': 'SAT own', 'items': [own], 'due_at': due})
ok(q(f"select bool_and(needs_full) from private.assignments where id in ('{F2}','{F3}')") == 't', 'SAT lessons and the original questions count as SAT too')
# modules and practice
f = f"{ID['teach']}/class/{'a' * 40}.gz"; no('a module needs its file', lambda: call('teach', 'class_module_add', p_class=C, p_src='mine-a', p_title='Mine', p_file=f, p_hash='a' * 40), "didn't arrive")
q(f"insert into storage.objects(bucket_id,name,metadata) values('modules','{f}','{{\"size\":10}}')"); call('teach', 'class_module_add', p_class=C, p_src='mine-a', p_title='Mine', p_file=f, p_hash='a' * 40)
lid = call('ann', 'my_classes')['classes'][0]['modules'][0]['lid']; ok(lid.startswith('class-') and lid != 'mine-a', 'the class copy gets an id made here')
def can(who): return q(f"begin; select set_config('request.jwt.claims','{json.dumps({'sub': ID[who]})}',true) \\g /dev/null\nset local role authenticated; select count(*) from storage.objects where name='{f}'; commit;") == '1'
ok(can('ann') and not can('out') and not can('other'), 'only the class can open the file')
now = int(float(q("select extract(epoch from now())*1000"))); at = lambda i, mid, ts, sc=1: {'kind': 'attempt', 'key': i, 'ts': ts, 'data': {'id': i, 'mid': mid, 'cid': 'c1', 'qid': 'q1', 'score': sc, 'resp': 1, 'conf': 'sure', 'timeMs': 900, 'ts': ts, 'hesitant': False}}
call('ann', 'push_items', p_epoch=0, p_items=[at('p1', lid, now + 60000), at('p2', 'mine-a', now + 60000), at('p3', lid, now - 9 * 864 * 10**5), {'kind': 'read', 'key': lid + '/c1/s1', 'ts': now + 60000, 'data': now}, {'kind': 'read', 'key': 'mine-a/c1/s1', 'ts': now + 60000, 'data': now}, {'kind': 'note', 'key': lid + '/n', 'ts': now, 'data': {'t': 'private'}}])
q(f"update public.items set ts={now} where user_id='{ID['ann']}' and ts={now + 60000}; update private.class_modules set at=now()-interval '1 day'; update private.members set joined_at=now()-interval '1 day'")
o = call('teach', 'class_open', p_class=C); ok([p[1:4] for p in o['practice']] == [[lid, 'c1', 'q1']] and [r[1] for r in o['read']] == [lid + '/c1/s1'] and 'private' not in json.dumps(o), 'the teacher sees practice in the class module only: not the student\'s own copy, not from before they joined, no notes', o['practice'])
# leaving
call('ann', 'class_leave', p_class=C); o = call('teach', 'class_open', p_class=C); ok(not any(w['u'] == ID['ann'] for w in o['work']) and not o['practice'] and [m['state'] for m in o['members'] if m['name'] == 'tm_ann'] == ['left'], 'leaving ends the teacher\'s access at once'); ok(not can('ann'), 'and the module\'s file closes')
no('and the work closes too', lambda: call('ann', 'work_open', p_assignment=T), "isn't here"); call('ann', 'class_join', p_code=code); ok(any(w['u'] == ID['ann'] for w in call('teach', 'class_open', p_class=C)['work']), 'coming back shows her work again')
# two months
q(f"update private.assignments set opens_at=now()-interval '40 days', due_at=now()-interval '25 days' where id='{HW}'"); ok(call('teach', 'class_open', p_class=C)['class']['leaving'] is not None and call('teach', 'my_classes')['teaching'][0]['leaving'], '25 days old and not backed up: the teacher is warned')
call('teach', 'class_update', p_class=C, p={'backed_up': True}); ok(call('teach', 'class_open', p_class=C)['class']['leaving'] is None, 'a backup clears the warning')
ok(all(a['id'] != HW for a in call('boss', 'admin_class_old', p_class=C)['assignments']), 'the admin\'s copy starts at 30 days')
q(f"update private.assignments set due_at=now()-interval '31 days' where id='{HW}'"); ok(all(a['id'] != HW for a in call('teach', 'class_open', p_class=C)['assignments']), 'after 30 days the teacher can\'t see it'); no('or open it', lambda: call('teach', 'class_assignment', p_assignment=HW), 'gone')
z = call('boss', 'admin_class_old', p_class=C); ok([a['id'] for a in z['assignments']] == [HW] and len(z['work']) == 2, 'the admin can', z['work']); no('a teacher can\'t use the admin\'s door', lambda: call('teach', 'admin_class_old', p_class=C), 'admins only')
q("select private.tidy_classes()"); ok(q(f"select count(*) from private.assignments where id='{HW}'") == '1', 'tidying leaves it until 60 days'); q(f"update private.assignments set opens_at=now()-interval '80 days', due_at=now()-interval '61 days' where id='{HW}'; select private.tidy_classes()")
ok(q(f"select (select count(*) from private.assignments where id='{HW}')+(select count(*) from private.work where assignment_id='{HW}')") == '0', 'then it is deleted'); ok(q(f"select count(*) from public.items where user_id='{ID['ann']}'") == '6', 'and the student\'s own history is untouched')
# an average only shows with five people; suspended people; losing the right to teach
A5 = call('teach', 'class_assign', p_class=C, p={'kind': 'homework', 'title': 'Five', 'items': [mcq], 'due_at': due})
for i, s in enumerate(['ann', 'ben', 'dan', 'eve', 'fay']): r = call(s, 'work_save', p_assignment=A5, p_try=1, p_answers={'0': {'r': 2 if i else 0}}, p_done=True)
ok(r['class_avg'] == 80, 'with five people the class average shows', r['class_avg']); call('boss', 'admin_set_suspended', p_user=ID['fay'], p_on=True); no('a suspended person is shut out', lambda: call('fay', 'my_classes'), 'Sign in first')
call('boss', 'admin_set_teacher', p_user=ID['teach'], p_on=False); no('someone who no longer teaches is shut out of their classes', lambda: call('teach', 'class_open', p_class=C), 'teachers')
ok('my words' not in q("select coalesce(string_agg(detail::text,' '),'') from private.logs where kind like 'class.%'"), 'no answers in the log'); q("delete from auth.users where email like 'tm-%'")
print(bad, 'FAILED') if bad else print('all passed'); sys.exit(bool(bad))
