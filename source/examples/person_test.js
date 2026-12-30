/* One person's page in the console: what it shows, every button on it, who is refused, and what stays private.
   usage: node person_test.js WEBDIR API [shots]   WEBDIR = build.py --web output, API = the local stand-in for Supabase (never the live project). Everyone here is made up */
const {chromium} = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const [,, DIR, API, OUT] = process.argv, PORT = 8095, LIVE = 'https://rtohgtwswxurjtdwarqy.supabase.co';
const web = http.createServer((q, r) => { const f = path.join(DIR, q.url.split('?')[0].replace(/\/$/, '/index.html')); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  let b = fs.readFileSync(f); if (f.endsWith('index.html')) b = Buffer.from(b.toString().split(LIVE).join(API)); r.writeHead(200, {'content-type': {html: 'text/html', js: 'text/javascript', svg: 'image/svg+xml'}[f.split('.').pop()] || 'application/octet-stream'}); r.end(b); });
let bad = 0; const ok = (c, n, x) => { console.log(c ? 'ok  ' : 'FAIL', n, c || x === undefined ? '' : JSON.stringify(x)); if (!c) bad++; };
(async () => {
  await new Promise(r => web.listen(PORT, r)); const b = await chromium.launch(), errs = [];
  const dev = async (o = {}) => { const c = await b.newContext({viewport: {width: 1280, height: 900}, deviceScaleFactor: 2, ...o}); await c.route(u => !/localhost|127\.0\.0\.1/.test(u.host), r => r.abort());
    const p = await c.newPage(); p.setDefaultTimeout(10000); p.on('pageerror', e => errs.push(String(e))); await p.goto(`http://localhost:${PORT}/`); await p.waitForFunction('window.__zb'); return p; };
  const go = (p, h) => p.evaluate(h => { if (location.hash === h) dispatchEvent(new Event('hashchange')); else location.hash = h; }, h);
  const signup = async (p, u) => { await go(p, '#/account/new'); await p.fill('[name=u]', u); await p.fill('[name=p]', 'long-enough-pass-1'); await p.click('form .btn.pri'); await p.waitForSelector('#rcode'); await p.click('[data-rc=ok]'); await p.waitForFunction('__zb.progress()._sync || document.querySelector("[data-g]")'); };
  const sql = async q => (await (await fetch(API + '/__sql', {method: 'POST', body: q})).json().then(r => { if (r.message) throw new Error(q.slice(0, 80) + ': ' + r.message); return r; })), one = async q => (await sql(q))[0];
  const rpc = (p, n, a) => p.evaluate(([n, a]) => __zb.Cloud.rpc(n, a).then(r => ({r}), e => ({e: e.message})), [n, a || {}]);
  const shot = async (p, n) => { if (OUT) await p.screenshot({path: `${OUT}/${n}.png`, fullPage: true}); };
  const toast = (p, re) => p.waitForFunction(s => [...document.querySelectorAll('.toast')].some(t => new RegExp(s).test(t.textContent)), re.source).then(() => true, () => false);
  const text = p => p.innerText('#adm'), open = async (p, u) => { await go(p, '#/admin/people/' + u); await p.waitForFunction(u => { const h = document.querySelector('.adhead h2'); return h && h.textContent === u; }, u); };

  await sql('delete from auth.users'); await sql('delete from private.logs');
  const A = await dev(), S = await dev(), T = await dev(); await signup(A, 'boss'); await signup(S, 'maya'); await signup(T, 'mr_rao');
  await sql("insert into private.admins select id from public.profiles where username='boss'"); await A.reload(); await A.waitForFunction('window.__zb');
  const id = await one("select id from public.profiles where username='maya'"), tid = await one("select id from public.profiles where username='mr_rao'"), boss = await one("select id from public.profiles where username='boss'");
  await sql(`insert into private.teachers(user_id) values('${tid}')`); const cls = await one(`insert into private.classes(teacher,name,code) values('${tid}','12 Economics','ABCDEFG') returning id`);
  // a made-up history: 240 answers over ten weeks, one of them today, some hostile or broken
  await sql(`insert into public.items(user_id,kind,key,data,ts,rev) select '${id}','attempt','a'||n, jsonb_build_object('id','a'||n,'mid',case when n%3=0 then 'econ' else 'hist' end,'score',case when n%4=0 then 0 else 1 end,'timeMs',60000,'resp','SECRET-ANSWER'), (extract(epoch from now())*1000)::bigint-(n/6)*(n%5+1)*28800000::bigint, 1 from generate_series(0,239) n`);
  await sql(`insert into public.items(user_id,kind,key,data,ts,rev) select '${id}','read','hist/c1/s'||n, to_jsonb(1), (extract(epoch from now())*1000)::bigint-n*86400000, 1 from generate_series(0,11) n`);
  await sql(`insert into public.items(user_id,kind,key,data,ts,rev) values('${id}','note','n','{"t":"SECRET-NOTE"}',1,1),('${id}','attempt','bad1','{"mid":"<img src=x onerror=window.pwn=1>","score":"lots","timeMs":{"a":1}}',(extract(epoch from now())*1000)::bigint,1),('${id}','attempt','bad2','[]',9000000000000000,1)`);
  const mod = async (mid, title, vis) => one(`insert into public.modules(owner,mid,title,hash,file,visibility,chapters,questions,bytes) values('${id}','${mid}','${title}','h','${id}/${mid === 'hist' ? 'aaaa' : 'bbbb'}.gz','${vis}',4,60,90000) returning id`);
  await mod('hist', 'World War II', 'private'); const pub = await mod('econ', 'Class 12 Economics', 'public');

  // refused
  for (const [n, a] of [['admin_person', {p_username: 'boss'}], ['admin_note', {p_user: id, p_body: 'x'}], ['admin_message', {p_user: tid, p_body: 'x'}], ['admin_unsend', {p_id: id}], ['admin_sign_out', {p_user: tid}]]) ok(/admins only/.test((await rpc(S, n, a)).e || ''), 'refused to others: ' + n);
  ok(await one("select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where nspname='public' and (proname like 'admin%' or proname like 'my_%') and has_function_privilege('anon',p.oid,'execute')") === '0', 'signed-out visitors can call none of it');

  await go(A, '#/admin/people'); await A.waitForSelector('.adp'); { const r = await (await A.$('.adwho:has-text("maya") .small')).boundingBox(); await A.mouse.click(r.x + r.width - 8, r.y + 8); } await A.waitForSelector('.adhead'); ok(await A.evaluate(() => location.hash) === '#/admin/people/maya', 'a click anywhere on someone opens their page');
  let t = await text(A); ok(/World War II/.test(t) && /Class 12 Economics/.test(t), 'modules by name'); ok(/241/.test(await A.innerText('.stats')), 'questions counted', await A.innerText('.stats')); ok(/12\s*\n?\s*LESSONS READ|12\nLessons read/i.test(await A.innerText('.stats')), 'lessons counted');
  const raw = JSON.stringify((await rpc(A, 'admin_person', {p_username: 'maya'})).r); ok(!/SECRET/.test(raw), 'no answer or note text is sent'); ok(!(await A.evaluate('window.pwn')), 'a hostile module id is only text');
  ok(await A.$$eval('.heat i', L => L.length) >= 78, 'the calendar is drawn'); const today = await A.$eval('.heat i:last-child', i => i.title); ok(!/ 0 questions/.test(today), 'today is the last square', today);
  ok(/Chrome/.test(t), 'their device is listed'); await shot(A, 'person-new');

  // switches
  for (const [k, tab] of [['sat', 'sat_access'], ['dz', 'desmos_access'], ['teach', 'teachers']]) { await A.click(`label:has([data-aps=${k}])`); ok(await toast(A, /maya (gets|has|can)/) && await A.waitForFunction(k => !document.querySelector(`[data-aps=${k}]`).disabled, k) && await one(`select count(*) from private.${tab} where user_id='${id}'`) === '1', 'switch on: ' + k); }
  await A.click('label:has([data-aps=teach])'); await A.waitForTimeout(500); ok(await one(`select count(*) from private.teachers where user_id='${id}'`) === '0', 'and off again');

  // class, note, message. A half-written message survives the other buttons
  await A.fill('[data-apf=msg] textarea', 'half written'); await A.click('[data-apf=class] .btn'); await A.waitForSelector('[data-ap=unclass]'); ok(/Not joined yet/.test(await text(A)), 'added to a class as invited'); ok(await A.inputValue('[data-apf=msg] textarea') === 'half written', 'the half-written message is still there');
  await A.fill('[data-apf=note] textarea', 'Sits the exam in March <b>'); await A.click('[data-apf=note] .btn'); await toast(A, /Saved/); await A.waitForTimeout(400); ok(await A.inputValue('[data-apf=note] textarea') === 'Sits the exam in March <b>' && await A.inputValue('[data-apf=msg] textarea') === 'half written', 'a private note is kept');
  await A.fill('[data-apf=msg] textarea', 'Your SAT is on now.\n<img src=x onerror=window.pwn=1>'); await A.click('[data-apf=msg] .btn'); await A.waitForSelector('[data-ap=unsend]'); ok(await A.inputValue('[data-apf=msg] textarea') === '' && /Not seen yet/.test(await text(A)), 'a message is sent');
  ok(!JSON.stringify((await rpc(S, 'my_access')).r).includes('March') , 'they never get the note'); ok((await rpc(T, 'my_access')).r.messages.length === 0, 'nobody else gets the message');
  const mid = await one('select id from private.messages'); await rpc(T, 'my_message_seen', {p_id: mid}); ok(await one('select count(*) from private.messages where seen_at is null') === '1', 'nobody else can mark it seen');
  await S.reload(); await S.waitForSelector('#admsg'); ok(/Your SAT is on now/.test(await S.innerText('#admsg')) && !(await S.evaluate('window.pwn')), 'they see it when they open zeroBloat, as plain text'); await shot(S, 'person-message'); await S.click('.modal [data-close]'); await S.waitForTimeout(600);
  await S.reload(); await S.waitForFunction('window.__zb'); await S.waitForTimeout(1200); ok(!(await S.$('#admsg')), 'and only once'); await open(A, 'maya'); await go(A, '#/admin/people/maya'); await A.waitForFunction(() => /Seen/.test((document.querySelector('.adside') || {}).innerText)); ok(true, 'the admin sees it was read');
  await rpc(A, 'admin_message', {p_user: id, p_body: 'wrong person'}); await go(A, '#/admin/people/maya'); await A.waitForSelector('.adline:has-text("wrong person") [data-ap=unsend]'); await A.click('.adline:has-text("wrong person") [data-ap=unsend]'); await toast(A, /Gone/); ok(await one("select count(*) from private.messages where body='wrong person'") === '0', 'an unread message can be taken back');

  // work handed in shows as a count, never the mark
  await sql(`update private.members set state='joined',joined_at=now()-interval '9 days',ok=true where user_id='${id}'`); const as = await one(`insert into private.assignments(class_id,kind,title,items,opens_at,due_at) values('${cls}','homework','HW','[]',now()-interval '5 days',now()+interval '2 days') returning id`); await sql(`insert into private.work(assignment_id,user_id,done_at,got,outof) values('${as}','${id}',now(),7,9)`);
  await go(A, '#/admin/people/maya'); await A.waitForFunction(() => /Handed in 1 of 1/.test(document.querySelector('#adm').innerText)); const c0 = (await rpc(A, 'admin_person', {p_username: 'maya'})).r.classes[0]; ok(!('got' in c0) && c0.done === 1, 'work handed in is counted, marks are left out', c0);
  await shot(A, 'person'); const M = await dev({viewport: {width: 390, height: 844}});
  await M.evaluate(s => localStorage.setItem('zb_session', s), await A.evaluate(() => localStorage.getItem('zb_session'))); await M.reload(); await M.waitForFunction('window.__zb'); await open(M, 'maya'); ok(await M.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'fits a phone'); await shot(M, 'person-phone');
  await A.click('[data-ap=unclass]'); await A.click('.modal .btn.bad'); await toast(A, /Done/); ok(await one(`select state from private.members where user_id='${id}'`) === 'removed', 'taken out of the class');

  // modules
  await A.click('[data-ap=hide]'); await A.waitForSelector('[data-ap=show]'); ok(await one(`select hidden from public.modules where id='${pub}'`) === 't', 'hide a module'); await A.click('[data-ap=show]'); await A.waitForSelector('[data-ap=hide]'); await A.click('[data-ap=unlist]'); await A.click('.modal .btn.bad'); await A.waitForSelector('[data-ap=unlist]', {state: 'detached'}); ok(await one(`select visibility from public.modules where id='${pub}'`) === 'private', 'take one off the marketplace');

  // devices
  await sql(`insert into auth.sessions(user_id,rt,user_agent) values('${id}','r2','Mozilla/5.0 (Windows NT 10.0) Firefox/130.0')`); await go(A, '#/admin/people/maya'); await A.waitForSelector('[data-ap=out]'); await A.click('.adline:has-text("Firefox") [data-ap=out1]'); await A.waitForSelector('[data-ap=out]', {state: 'detached'}); ok(await one(`select count(*) from auth.sessions where user_id='${id}'`) === '1', 'sign out one device');
  await sql(`insert into auth.sessions(user_id,rt,user_agent) values('${id}','r3','x')`); await go(A, '#/admin/people/maya'); await A.waitForSelector('[data-ap=out]'); await A.click('[data-ap=out]'); await A.click('.modal .btn.pri'); await toast(A, /everywhere/); ok(await one(`select count(*) from auth.sessions where user_id='${id}'`) === '0' && await one(`select count(*) from auth.sessions where user_id='${tid}'`) === '1', 'sign out everywhere, and nobody else');
  ok(/can't be signed out/.test((await rpc(A, 'admin_sign_out', {p_user: boss})).e || ''), 'an admin can\'t be signed out from here');

  // account
  await A.click('[data-ap=reset]'); await A.click('.modal .btn.pri'); await A.waitForSelector('#adcode'); ok(true, 'lost login makes a code'); await A.click('.modal [data-close]');
  await A.click('[data-ap=sus]'); await A.fill('.modal [name=r]', 'testing'); await A.click('.modal .btn.bad'); await A.waitForSelector('.callout.trap'); ok(/testing/.test(await text(A)), 'suspended, with the reason'); await A.click('[data-ap=sus]'); await A.waitForSelector('.callout.trap', {state: 'detached'}); ok(true, 'let back in');
  await A.click('[data-ap=log]'); await A.waitForSelector('.adlog'); ok(await A.inputValue('#mkq') === 'maya', 'all their logs');
  const kinds = await sql("select distinct kind from private.logs"); ok(['admin.sent_message', 'admin.deleted_message', 'admin.changed_note', 'admin.signed_out'].every(k => kinds.includes(k)), 'every change is logged', kinds); ok(!/Your SAT is on|March/.test((await sql('select detail::text from private.logs')).join()), 'but not what was written');
  await open(A, 'maya'); await A.click('[data-ap=del]'); await A.fill('.modal [name=n]', 'wrong'); await A.click('.modal .btn.bad'); ok(await toast(A, /nothing was deleted/), 'the wrong name deletes nothing'); await A.click('[data-ap=del]'); await A.fill('.modal [name=n]', 'maya'); await A.click('.modal .btn.bad'); await A.waitForSelector('.adp'); ok(!/maya/.test(await text(A)) && await one("select count(*) from private.messages") === '0', 'deleted, back on the list, messages gone too');
  await go(A, '#/admin/people/maya'); await A.waitForSelector('.empty'); ok(/nobody called maya/.test(await text(A)), 'an unknown name says so');
  await open(A, 'boss'); ok(!(await A.$('[data-ap=del],[data-ap=sus],[data-ap=out],[data-ap=out1]')) && await A.isDisabled('[data-aps=sat]'), 'your own page has no way to lock yourself out');
  await open(A, 'mr_rao'); ok(/Teaches it/.test(await text(A)), 'a teacher\'s page lists what they teach');
  ok(!errs.length, 'no page errors', errs.slice(0, 5)); await b.close(); console.log(bad ? bad + ' FAILED' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL', e); process.exit(1); });
