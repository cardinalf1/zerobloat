"""The module maker's rules on the server: which companies' keys may be used for whom, daily limits, the spending limit, the line, stopping, and that no key gets out. Straight against Postgres
(the local stand-in, never the live project). usage: python3 maker_rules_test.py HOST PORT DB     needs psql; every person and key here is made up"""
import json, subprocess, sys, uuid
HOST, PORT, DB = sys.argv[1:4]; bad = 0
class No(Exception): pass
def q(sql):
    r = subprocess.run(['psql', '-h', HOST, '-p', PORT, '-U', 'postgres', '-qAt', '-v', 'ON_ERROR_STOP=1', '-d', DB], input=sql, capture_output=True, text=True)
    if r.returncode: raise No(r.stderr.strip().split('\n')[0])
    return r.stdout.strip()
lit = lambda v: 'null' if v is None else str(v).lower() if isinstance(v, bool) else str(v) if isinstance(v, (int, float)) else "'" + (json.dumps(v) if isinstance(v, (dict, list)) else v).replace("'", "''") + "'"
def run(role, uid, fn, a):
    r = q(f"begin; select set_config('request.jwt.claims',{lit(json.dumps({'sub': uid}) if uid else '')},true) \\g /dev/null\nset local role {role};\nselect to_json(public.{fn}({','.join(k + ' => ' + lit(v) for k, v in a.items())}));\ncommit;")
    return json.loads(r) if r else None
call = lambda who, fn, **a: run('authenticated' if who else 'anon', ID.get(who), fn, a)
svc = lambda fn, **a: run('service_role', None, fn, a)
def ok(c, n, x=None):
    global bad; print('ok  ' if c else 'FAIL', n, '' if c else x)
    if not c: bad += 1
def no(n, f, want=''):
    try: x = f(); ok(False, n, x)
    except No as e: ok(want in str(e), n, str(e))
q('delete from auth.users; delete from private.maker_runs; delete from private.maker_keys; delete from private.maker_use; delete from vault.secrets; delete from private.maker_models; delete from private.maker_days; update private.maker_settings set on_=false, person_day=3, all_day=12')
ID = {n: str(uuid.uuid4()) for n in ['boss', 'ann', 'ben', 'cat', 'dan', 'eve']}
for n, i in ID.items(): q(f"insert into auth.users(id,email) values('{i}','{n}@x.invalid'); select public.svc_new_profile('{i}','{n}','h')")
q(f"insert into private.admins values('{ID['boss']}')")
q("update public.profiles set created_at = now() - interval '30 days'")
KEY = lambda p: 'sk-MadeUpKeyFor' + p + 'x' * 20 + p[:1] * 4
B = {'board': 'ISC', 'cls': 'XII', 'subject': 'Economics', 'title': 'Costs', 'scope': 'Costs', 'syllabus': 'Fixed cost; variable cost', 'perChapter': 60}
start = lambda who, n=1, **a: call(who, 'maker_start', p_brief={**B, 'scope': '\n'.join('abcdefghijk'[:n]), **a})
L = lambda t: {'p_run': t['run'], 'p_lease': t['lease']}
have = lambda t: sorted(k['provider'] for k in t['keys'])
addkey = lambda p, by='boss', **a: svc('svc_maker_key', p_by=ID[by], p_provider=p, p_key=KEY(p), **a)
watch = lambda n, r: call(n, 'maker_watch', p_run=r)
TICK = q('select tick from private.maker_settings'); SET = dict(p_on=True, p_person=3, p_all=12, p_pick={'lesson': 'gemini-helium'})
ready = lambda: q("update private.maker_runs set until=now() where state='waiting'")

no('nobody signed out gets in', lambda: call('', 'maker_state')); no('off until the admin turns it on', lambda: start('ann'), 'switched off')
no('only the admin turns it on', lambda: call('ann', 'admin_maker_set', **SET), 'admins only'); call('boss', 'admin_maker_set', **SET)
for f in ['svc_maker_take(null,null)', "svc_maker_key(gen_random_uuid(),'google','x')", "svc_maker_spend(gen_random_uuid(),gen_random_uuid(),'google',0)", "svc_maker_paid(gen_random_uuid(),'google',0,0)"]:
    no('a person can\'t call ' + f.split('(')[0], lambda: q(f"set role authenticated; select public.{f}"), 'permission denied')
no('a person can\'t read the tables', lambda: q('set role authenticated; select * from private.maker_keys'), 'permission denied')
no('the clock needs its password', lambda: svc('svc_maker_take', p_tick='nope'), 'no')
no('no key yet, no module', lambda: start('ann'), 'isn\'t available'); no('only an admin adds a key', lambda: addkey('google', 'ann'), 'admins only')
for p in ['google', 'groq', 'anthropic', 'openai']: addkey(p, **({'p_month': 1} if p in ('anthropic', 'openai') else {}))
s = json.dumps(call('boss', 'admin_maker')); ok('gggg' in s and not any(KEY(p) in s for p in ['google', 'groq', 'anthropic', 'openai']), 'only the last four characters of a key come back, also for the admin')
addkey('google'); ok(q('select count(*) from vault.secrets') == '4', 'one key for each company'); no('another service needs a proper address', lambda: addkey('other', p_base='http://10.0.0.1', p_model='m'), 'check')
# everyone may use everything until the admin marks someone
ok(call('ann', 'maker_state')['ai'] == ['anthropic', 'google', 'groq', 'openai'], 'everyone starts with every company'); no('only the admin marks people', lambda: call('ann', 'admin_maker_minor', p_user=ID['ann'], p_on=False), 'admins only')
call('boss', 'admin_maker_minor', p_user=ID['ben'], p_on=True); ok(call('ben', 'maker_state')['ai'] == ['anthropic'] and len(call('ann', 'maker_state')['ai']) == 4, 'marked under 18: only the companies that allow it')
c = str(uuid.uuid4()); q(f"insert into private.classes(id,teacher,name,code) values('{c}','{ID['boss']}','XII A','ABC234')"); q(f"insert into private.members(class_id,user_id,state) values('{c}','{ID['cat']}','joined'),('{c}','{ID['dan']}','invited')")
ok(call('boss', 'admin_maker_minor', p_user=None, p_on=True, p_class=c) == 2 and call('cat', 'maker_state')['ai'] == ['anthropic'] and call('dan', 'maker_state')['ai'] == ['anthropic'], 'a whole class at once'); call('boss', 'admin_maker_minor', p_user=None, p_on=False, p_class=c); ok(len(call('cat', 'maker_state')['ai']) == 4, 'and back')
# the AI Studio app
no('only a link to AI Studio', lambda: call('boss', 'admin_maker_set', **SET, p_studio='https://evil.example/x'), 'has to start with'); ok(call('ann', 'maker_state')['studio'] == '', 'no link, no choice'); call('boss', 'admin_maker_set', **SET, p_studio='https://ai.studio/apps/abc-1'); ok(call('ann', 'maker_state')['studio'] == 'https://ai.studio/apps/abc-1' and call('ben', 'maker_state')['studio'] == '', 'with one, for whoever may use Google'); call('boss', 'admin_maker_set', **SET)
# starting, limits, the line
no('no subject, no module', lambda: start('ann', subject=' '), 'which subject'); no('no syllabus, no module', lambda: start('ann', syllabus=' '), 'syllabus'); no('eleven chapters is too many', lambda: start('ann', 11), '1 to 10'); no('four chapters a day is one too many', lambda: start('ann', 4), '3 more today')
a = start('ann', 2, title='M1'); a2 = start('ann', title='M2'); b = start('ben'); no('that was all for today', lambda: start('ann'), 'all for today'); ok(call('ann', 'maker_state')['left'] == 0, 'nothing left')
ok(watch('ben', a) is None and call('ben', 'maker_text', p_run=a) is None, 'nobody else can see it'); ok(watch('ann', a2)['line'] and not watch('ann', a)['line'], 'one at a time for a person')
ok(svc('svc_maker_take', p_run=a2) is None, 'the first one goes first'); t = svc('svc_maker_take', p_run=a); u = svc('svc_maker_take', p_tick=TICK); ok(have(t) == ['anthropic', 'google', 'groq', 'openai'] and u['run'] == b and have(u) == ['anthropic'], 'each gets the keys that are allowed for its owner'); ok(t['chapters'] == 2 and t['pick'] == {'lesson': 'gemini-helium'} and u['busy'] == 2, 'and how many are running')
ok(svc('svc_maker_take', p_run=a) is None, 'two workers never get the same module')
start('cat'); start('dan'); T = [svc('svc_maker_take', p_tick=TICK) for _ in range(2)]; ok(T[0] and T[1] is None, 'three at once, not four')
call('boss', 'admin_maker_set', **{**SET, 'p_all': 6}); no('everyone together has a limit', lambda: start('eve', 2), 'all for today'); call('boss', 'admin_maker_set', **SET)
# one person's own limit, and accounts made this week
no('only the admin sets a person\'s limit', lambda: call('eve', 'admin_maker_day', p_user=ID['eve'], p_day=50), 'admins only'); q(f"update public.profiles set created_at=now() where id='{ID['eve']}'"); ok(call('eve', 'maker_state')['left'] == 1 and call('eve', 'maker_state')['day'] == 1, 'a new account starts with one chapter a day'); no('and no more', lambda: start('eve', 2), '1 more today')
call('boss', 'admin_maker_day', p_user=ID['eve'], p_day=5); ok(call('eve', 'maker_state')['left'] == 5, 'more for one person'); x = start('eve', 2, style='explorer'); ok(call('eve', 'maker_state')['left'] == 1, 'an Explorer chapter counts as two'); no('and it says so', lambda: start('eve', style='explorer'), 'counts as two'); call('eve', 'maker_stop', p_run=x); call('boss', 'admin_maker_day', p_user=ID['eve'], p_day=0); no('none for one person', lambda: start('eve'), 'all for today'); call('boss', 'admin_maker_day', p_user=ID['eve']); q(f"update public.profiles set created_at=now()-interval '30 days' where id='{ID['eve']}'")
# a part of each free model's day is kept back
S = [svc('svc_maker_spend', **L(t), p_provider='google', p_model='g-1', p_cap=5) for _ in range(6)]; ok(S == ['ok'] * 4 + ['share'] * 2, 'only 80% of a free model\'s day', S); ok(svc('svc_maker_spend', **L(t), p_provider='google', p_model='g-2', p_cap=5) == 'ok', 'each model by itself'); s = call('boss', 'admin_maker'); ok(next(k for k in s['keys'] if k['provider'] == 'google')['models'] == {'g-1': 4, 'g-2': 1} and next(p for p in s['people'] if p['who'] == 'ann')['requests'] == 5, 'the admin sees it by key and by person', s['people'])
from concurrent.futures import ThreadPoolExecutor as TP
with TP(8) as ex: S = list(ex.map(lambda _: svc('svc_maker_spend', **L(t), p_provider='google', p_model='g-3', p_cap=10), range(14)))
ok(S.count('ok') == 8, 'also when they all ask at once', S)
# money
ok(svc('svc_maker_spend', **L(t), p_provider='anthropic', p_hold=.6) == 'ok' and svc('svc_maker_spend', **L(t), p_provider='anthropic', p_hold=.6) == 'money', 'what a request could cost is set aside, so the limit can\'t be passed')
svc('svc_maker_paid', p_run=a, p_provider='anthropic', p_hold=.6, p_usd=.1); ok(svc('svc_maker_spend', **L(t), p_provider='anthropic', p_hold=.6) == 'ok' and svc('svc_maker_spend', **L(t), p_provider='google') == 'ok', 'paid: the rest is free again'); svc('svc_maker_paid', p_run=a, p_provider='anthropic', p_hold=.6, p_usd=.95)
ok(svc('svc_maker_spend', **L(t), p_provider='anthropic', p_hold=.01) == 'money' and svc('svc_maker_spend', **L(t), p_provider='openai', p_hold=.01) == 'ok', 'each company has its own limit'); k = next(k for k in call('boss', 'admin_maker')['keys'] if k['provider'] == 'anthropic'); ok(k['spent'] == 1.05, 'the admin sees what was spent', k)
q("update private.maker_use set day = day - 40"); ok(svc('svc_maker_spend', **L(t), p_provider='anthropic', p_hold=.01) == 'ok', 'a new month starts at zero')
ok(svc('svc_maker_spend', **L(u), p_provider='google') == 'gone', 'a company that\'s off for someone can\'t be asked for them'); call('boss', 'admin_maker_minor', p_user=ID['ann'], p_on=True); ok(svc('svc_maker_spend', **L(t), p_provider='google') == 'gone', 'also in the middle of a module'); call('boss', 'admin_maker_minor', p_user=ID['ann'], p_on=False)
call('boss', 'admin_maker_key', p_provider='google', p_minors=True, p_month=None); ok(call('ben', 'maker_state')['ai'] == ['anthropic', 'google'], 'the admin decides which companies are for under-18s')
# used up, resumed, done
svc('svc_maker_save', **L(t), p_p=t['p'], p_how='day', p_rest={'google': [{'id': 'm', 'cap': 12}]}); w = watch('ann', a); ok(w['state'] == 'waiting' and w['note'] == 'day' and not w['ready'], 'used up: it waits')
ready(); t = svc('svc_maker_take', p_run=a); ok(t and next(k for k in t['keys'] if k['provider'] == 'google')['rest'] == [{'id': 'm', 'cap': 12}], 'then it carries on, and knows the real limits')
ok(not svc('svc_maker_save', p_run=a, p_lease=str(uuid.uuid4()), p_p={}, p_how='done'), 'an old worker can\'t write over it'); svc('svc_maker_save', **L(t), p_p=t['p'], p_how='done', p_out='@module x', p_rest={'groq': []}, p_problems={'groq': 'invalid key'}); ok(call('ann', 'maker_text', p_run=a) == '@module x', 'done'); ok('groq' not in call('ann', 'maker_state')['ai'], 'a refused key is set aside, the others go on')
q(f"update private.maker_runs set state='failed', requests=5 where id='{b}'"); ok(call('ben', 'maker_state')['left'] == 2, 'one that failed after using the keys still counts'); q(f"update private.maker_runs set state='failed', requests=110 where id='{b}'"); no('and can\'t be restarted for ever', lambda: call('ben', 'maker_again', p_run=b), 'all the requests'); q(f"update private.maker_runs set state='waiting', requests=0 where id='{b}'")
# stopping, removing, leaving
t = svc('svc_maker_take', p_run=a2); call('ann', 'maker_stop', p_run=a2); ok(svc('svc_maker_spend', **L(t), p_provider='google') == 'stop' and watch('ann', a2) is None, 'Stop stops it'); ok(call('ann', 'maker_state')['left'] == 1, 'a module stopped before it began doesn\'t count')
svc('svc_maker_save', **L(u), p_p=u['p'], p_how='failed', p_note='x'); call('ben', 'maker_again', p_run=b); ok(watch('ben', b)['state'] == 'waiting', 'a stopped one can carry on')
n = int(q('select count(*) from vault.secrets')); call('boss', 'admin_maker_forget', p_provider='openai'); ok(int(q('select count(*) from vault.secrets')) == n - 1, 'removing a key deletes the key itself')
q('update private.maker_runs set lease_until=null'); ready(); q('truncate net.sent; select private.maker_tick()'); ok(int(q('select count(*) from net.sent')) > 0, 'the clock wakes a worker')
# a key of one's own
def fresh(): q("delete from private.maker_runs; delete from private.maker_use"); q("update private.maker_keys set problem=null, rest='[]'")
mine = lambda n, p, **a: svc('svc_maker_key', p_by=ID[n], p_provider=p, p_key='own-' + n + 'z' * 20 + n[:1] * 4, p_own=True, **a)
fresh(); addkey('openai', p_month=1); call('boss', 'admin_maker_key', p_provider='google', p_minors=False, p_month=None)
r1 = start('ann', 3); no('the shared limit', lambda: start('ann'), 'add your own key'); mine('ann', 'google'); r2 = start('ann', 10); s = call('ann', 'maker_state')
ok(s['own'] and s['mine'][0]['tail'] == 'aaaa' and s['mine'][0]['provider'] == 'google' and 'own-ann' not in json.dumps(s), 'one\'s own key: ten more chapters after the limit, and it isn\'t shown again', s['mine'])
ok(call('ben', 'maker_state')['mine'] == [] and not call('ben', 'maker_state')['own'], 'nobody else has it'); ok('own-ann' not in json.dumps(call('boss', 'admin_maker')) and len(call('boss', 'admin_maker')['keys']) == 4 and call('boss', 'admin_maker')['owners'] == 1, 'the admin only sees how many people have one')
t = svc('svc_maker_take', p_run=r1); ok(len(t['keys']) == 4 and not any('own-' in k['key'] for k in t['keys']), 'the first is made with zeroBloat\'s keys'); svc('svc_maker_save', **L(t), p_p=t['p'], p_how='day'); w = watch('ann', r1); ok(w['ready'] and w['note'] == '', 'when those are used up it goes on with one\'s own')
t = svc('svc_maker_take', p_run=r1); ok([k['key'][:7] for k in t['keys']] == ['own-ann'], 'only one\'s own then, never both', have(t)); ok(svc('svc_maker_spend', **L(t), p_provider='google') == 'ok' and svc('svc_maker_spend', **L(t), p_provider='groq') == 'gone' and q("select count(*) from private.maker_use where owner is null") == '0', 'it counts for them, not for zeroBloat')
svc('svc_maker_save', **L(t), p_p=t['p'], p_how='day', p_rest={'google': [{'id': 'm', 'cap': 5}]}, p_problems={}); ok(watch('ann', r1)['note'] == 'day' and q("select rest from private.maker_keys where owner is null and provider='google'") == '[]', 'its own used up: it waits, and nothing is learned about zeroBloat\'s key')
r3 = start('ben'); t = svc('svc_maker_take', p_run=r3); ok(not any('own-' in k['key'] for k in t['keys']), 'one\'s own key never makes somebody else\'s module')
no('under 18: also with an own key, only what the admin allows', lambda: svc('svc_maker_try', p_by=ID['ben'], p_provider='openai'), 'doesn\'t allow'); ok(call('ben', 'maker_state')['can'] == ['anthropic', 'openai'] or 'google' not in call('ben', 'maker_state')['can'], 'and Google\'s guide isn\'t offered to them'); mine('eve', 'groq'); call('eve', 'maker_first', p_on=True); r4 = start('eve'); ok(q(f"select own from private.maker_runs where id='{r4}'") == 't' and call('eve', 'maker_state')['left'] == 3, 'their own first, if they want: the day\'s limit isn\'t touched')
call('eve', 'maker_forget', p_provider='groq'); q("update private.maker_runs set until=now()+interval '1 day' where owner<>'" + ID['eve'] + "'"); t = svc('svc_maker_take', p_run=r4); ok(t and len(t['keys']) == 4 and call('eve', 'maker_state')['left'] == 2, 'deleted: zeroBloat\'s keys go on, and now it counts')
call('eve', 'maker_forget', p_provider='google'); ok(q("select count(*) from private.maker_keys where owner is null") == '4', 'nobody can delete another\'s key')
n = int(q('select count(*) from vault.secrets')); q(f"delete from public.profiles where id='{ID['ann']}'"); ok(int(q('select count(*) from vault.secrets')) == n - 1, 'an account that goes takes its key along'); no('no testing of piles of keys', lambda: [svc('svc_maker_try', p_by=ID['cat'], p_provider='google') for _ in range(11)], 'a lot of keys')
q(f"insert into private.suspended(user_id) values('{ID['ben']}')"); no('a suspended person is out', lambda: call('ben', 'maker_state')); ok(svc('svc_maker_take', p_run=b) is None, 'and so are their modules')
call('boss', 'admin_maker_set', **{**SET, 'p_on': False}); q('truncate net.sent; select private.maker_tick()'); ok(q('select count(*) from net.sent') == '0' and svc('svc_maker_take', p_tick=TICK) is None, 'the admin\'s switch stops everything')
q('select private.tidy_maker()'); print('\nall good' if not bad else f'\n{bad} failed'); sys.exit(bad > 0)
