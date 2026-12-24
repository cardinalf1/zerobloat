/* accounts, sync, marketplace and offline.
   usage: node cloud_test.js core|hostile WEBDIR API [shots]   (the two parts can run side by side)   WEBDIR = build.py --web output, API = a stand-in for Supabase (never the live project) */
const {chromium} = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const [,, PART, DIR, API, OUT] = process.argv, PORT = PART === 'hostile' ? 8097 : 8098, LIVE = 'https://rtohgtwswxurjtdwarqy.supabase.co';
const TY = {html: 'text/html', js: 'text/javascript', svg: 'image/svg+xml', webmanifest: 'application/json'};
const web = http.createServer((q, r) => { const f = path.join(DIR, q.url.split('?')[0].replace(/\/$/, '/index.html')); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  let b = fs.readFileSync(f); if (f.endsWith('index.html')) b = Buffer.from(b.toString().split(LIVE).join(API)); r.writeHead(200, {'content-type': TY[f.split('.').pop()] || 'application/octet-stream'}); r.end(b); });
let bad = 0; const ok = (c, n, x) => { console.log(c ? 'ok  ' : 'FAIL', n, c ? '' : x === undefined ? '' : JSON.stringify(x)); if (!c) bad++; };
const errs = [];
const mod = (id, title, extra) => ({id, title, subject: title, board: 'Test', class: 'XII', version: '1', chapters: [{id: 'c1', title: 'One', submodules: [{id: 's1', title: 'L1', blocks: [{type: 'md', md: 'Hello **there**'}]}], mug: [{q: 'Q', a: 'A'}],
  questions: [{id: 'q1', kind: 'mcq', stem: 'Pick', options: ['aa', 'bb', 'cc', 'dd'], answer: 0, solution: 'since'}, {id: 'cb-99', kind: 'mcq', stem: 'BANKED', options: ['a', 'b'], answer: 0}]}], ...(extra || {})});
(async () => {
  await new Promise(r => web.listen(PORT, r)); const URL0 = `http://localhost:${PORT}/`;
  const b = await chromium.launch();
  const dev = async () => { const c = await b.newContext({viewport: {width: 1280, height: 860}, deviceScaleFactor: 2}); await c.route(u => !/localhost|127\.0\.0\.1/.test(u.host), r => r.abort()); const p = await c.newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', e => errs.push(String(e))); p.on('dialog', d => d.accept(d.type() === 'prompt' ? p._answer : undefined));
    await p.goto(URL0); await p.waitForFunction('window.__zb && __zb.modules().length'); return p; };
  const go = async (p, h) => { await p.evaluate(h => { if (location.hash === h) dispatchEvent(new Event('hashchange')); else location.hash = h; }, h); await p.waitForTimeout(200); };
  const imp = (p, m) => p.evaluate(m => __zb.importText(JSON.stringify(m), 'x.json'), m);
  const sync = p => p.evaluate(async () => { __zb.Cloud.touchModules(); await __zb.Cloud.run(); return [__zb.Cloud.status()]; });
  const shot = async (p, n) => { if (OUT) await p.screenshot({path: `${OUT}/${n}.png`}); };
  const signup = async (p, u, pw) => { await go(p, '#/account/new'); await p.fill('[name=u]', u); await p.fill('[name=p]', pw); await p.click('form button'); await p.waitForSelector('#rcode'); const c = await p.innerText('#rcode'); await p.click('[data-rc=ok]'); return c; };
  const signin = async (p, u, pw) => { await go(p, '#/account'); await p.fill('[name=u]', u); await p.fill('[name=p]', pw); await p.click('form button'); await p.waitForFunction('__zb.Cloud.uid()'); await p.waitForTimeout(300); };
  const att = (p, id, ts) => p.evaluate(([id, ts]) => { const P = __zb.progress(); P.attempts.push({id, mid: 'mine-a', cid: 'c1', qid: 'q1', kind: 'mcq', resp: 1, score: 1, timeMs: 900, ts, sid: 's'}); P.read['mine-a/c1/s1'] = ts; P.flags['mine-a/q1'] = ts; P.mug['mine-a/c1/x'] = {k: 2, n: 1, last: ts}; }, [id, ts]);

  const finish = async () => { ok(!errs.length, 'no page errors', errs.slice(0, 5)); await b.close(); console.log(PART, bad ? bad + ' FAILED' : 'all passed'); process.exit(bad ? 1 : 0); };
  if (PART === 'hostile') {
  // hostile module
  const X = '"><img src=x onerror=window.top.__pwn=1><svg/onload=window.__pwn=1>', T = '\\(\\zz<img src=x onerror=window.__pwn=1>\\)';
  const evil = {id: 'evil' + X, title: 'Evil' + X, subject: 'E' + X, board: X, class: X, version: X, exam: X, paper: X, study_plan: X, source_note: X, about: X, glossary: [{term: 'Hello' + X, def: X, aliases: [X], chapter: X}], syllabus: [{unit: X, marks: X, text: X, in_module: true}], priorities: [{topic: X, chapter: X, level: X, marks: X, why: X}],
    chapters: [{id: 'c1' + X, title: X, marks: X, priority: X, group: X, syllabus: X, mug: [{q: X, a: X}], submodules: [{id: 's1' + X, title: X, blocks: [
      {type: 'md', md: X + '[a](javascript:window.__pwn=1)'}, {type: 'svg', svg: '<svg/onload=window.__pwn=1><image href=x onerror=window.__pwn=1 /><foreignObject><iframe srcdoc="<script>parent.__pwn=1</script>"></iframe></foreignObject></svg>', caption: X}, {type: 'image', src: X, alt: X},
      {type: 'plot', title: X, x: [X, 10], y: [0, X], xLabel: X, params: [{id: 'constructor', label: X, min: X, max: X, value: 'window.__pwn=1'}], curves: [{expr: 'x.constructor.constructor(constructor)()', color: X, label: X}]},
      {type: 'plot', x: [0, 10], y: [0, 10], params: [{id: 'a=window.__pwn=1', min: 0, max: X, value: 1}], curves: [{expr: 'x', color: X, label: X}], points: [{x: '1', y: '1', color: X, label: X}]},
      {type: 'plot', x: [0, 10], y: [0, 10], params: [{id: 'k', min: 0, max: X, step: X, value: 1}], curves: [{expr: 'x*k', color: X, label: X}], points: [{x: '1', y: '1', color: X, label: X}]},
      {type: X, title: X}, {type: 'callout', tone: X, label: X, md: X}, {type: 'table', title: X, head: [X], rows: [[X]]}, {type: 'steps', title: X, steps: [X]}, {type: 'mcq', stem: X, options: [X, X + 1], answer: 0, feedback: [X, X], solution: X},
      {type: 'cloze', term: X, text: X + ' {{a}}', md: X}, {type: 'chain', stem: X, slots: [{label: X, options: [X, 'b'], answer: 0}], feedback: X}, {type: 'sort', title: X, buckets: [X, 'b'], items: [{text: X, bucket: 0, why: X}]}, {type: 'anatomy', title: X, parts: [{label: X, md: X}]}, {type: 'basis', title: X, head: [X], rows: [[X, X]]},
      {type: 'faded', title: X, steps: [{md: X, blank: true, options: [X, 'b'], answer: 0}]}, {type: 'interactive', title: X, height: X, html: '<script>try{parent.__pwn=1}catch(e){}try{localStorage.zb_session}catch(e){document.title="blocked"}fetch("https://evil.example/").catch(()=>{})</script>'}]}]},
      ].map(c => ({...c, questions: [{id: 'q' + X, kind: 'mcq', fmt: 'html', stem: X + `<img alt="${T}" src="data:image/png;base64,AA"><math><mtext><table><mglyph><style><!--</style><img title="--&gt;&lt;img src=x onerror=window.__pwn=1&gt;">` + T, options: [X, T], answer: 0, solution: X, marks: X, level: X, source: X, concept_tags: [X]}, {id: 'q2', kind: 'short', stem: X, solution: X, source: X, marks: X}]}))};
  const E = await dev(); await signup(E, 'eve', 'password-eve'); await imp(E, evil); await sync(E);
  // Eve skips her own app's cleaning and uploads the raw file
  await E.evaluate(async evil => { const m = __zb.modules().find(m => m.id.startsWith('evil')); evil.id = m.id = 'evil'; m.version = 'raw'; const raw = JSON.stringify(evil), R = JSON.stringify; delete m._cloud; let k = 0; const TE = TextEncoder.prototype.encode, B0 = window.Blob; window.Blob = function(p, o){ return new B0(p.map(x => typeof x === 'string' && x.startsWith('{') ? raw : x), o); }; window.Blob.prototype = B0.prototype; await __zb.Cloud.upload(m, {visibility: 'public'}); window.Blob = B0; }, evil);
  const V = await dev(); await V.evaluate(() => { window.__pwn = 0; }); await signup(V, 'victor', 'password-two'); await go(V, '#/market'); await V.waitForSelector('.mkc'); await V.fill('#mkq', 'eve'); await V.click('[data-mk=add]'); await V.waitForTimeout(700);
  const ev = await V.evaluate(() => { const m = __zb.modules().find(m => m._from && /evil/.test(m.id)); return m && {id: m.id, c: m.chapters[0].id, s: m.chapters[0].submodules[0].id}; }); ok(!!ev, 'hostile module installs in cleaned form', ev || await V.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent)));
  if (ev) for (const h of ['#/', '#/market', '#/market/mine', '#/settings', ...['', '/syllabus', '/marks', '/mug', '/practice', '/stats', '/c/' + ev.c, '/c/' + ev.c + '/syllabus', '/c/' + ev.c + '/' + ev.s].map(x => '#/m/' + ev.id + x)]) {
    await go(V, h); await V.waitForTimeout(150); if (h.endsWith(ev.s)) { for (let i = 0; i < 25; i++) { const n = await V.$$('.opt:not([disabled]),.chip:not([disabled]),[data-a],.subnav [data-s="1"],.bz:not([disabled]),.sitem'); for (const x of n) await x.click({timeout: 300, force: true}).catch(() => {}); await V.waitForTimeout(60); if (i > 3 && !n.length) break; } }
    if (await V.evaluate(() => window.__pwn)) { ok(false, 'code ran on ' + h); await V.evaluate(() => { window.__pwn = 0; }); } }
  await V.evaluate(id => { location.hash = '#/m/' + id + '/practice'; }, ev.id); await V.waitForTimeout(300); await V.click('[data-act=go]').catch(() => {}); await V.waitForTimeout(400);
  ok(await V.evaluate(() => !window.__pwn && !document.querySelector('#app [onerror],#app [onload],#app foreignObject')), 'no code from a hostile module ever ran in the page');
    return finish();
  }
  // guest work moves into a new account
  const A = await dev(); await imp(A, mod('mine-a', 'Alpha')); await att(A, 'a1', 1000);
  await go(A, '#/account/new'); await shot(A, 'signup');
  const code = await signup(A, 'alice', 'password-one'); await A.waitForSelector('[data-g="1"]'); await shot(A, 'move'); await A.click('[data-g="1"]'); await A.waitForTimeout(500); let st = await sync(A);
  ok(/Synced/.test(st[0]), 'signed up and synced', st); await go(A, '#/account'); await shot(A, 'account');
  // second device of the same person
  const A2 = await dev(); await signin(A2, 'Alice', 'password-one'); await sync(A2);
  let s = await A2.evaluate(() => { const P = __zb.progress(), m = __zb.modules().find(m => m.id === 'mine-a'); return {a: P.attempts.length, r: P.read['mine-a/c1/s1'], mug: P.mug['mine-a/c1/x'], q: m && m.chapters[0].questions.map(q => q.id), ord: m && m.chapters[0].questions[0].options.join()}; });
  ok(s.a === 1 && s.r === 1000 && s.mug.k === 2, 'progress reaches the second device', s); ok(s.q && s.q.join() === 'q1', 'module arrives, question bank left out', s.q);
  ok(s.ord === await A.evaluate(() => __zb.modules().find(m => m.id === 'mine-a').chapters[0].questions[0].options.join()), 'same answer order on both devices');
  // both change things; one unticks a lesson
  await att(A2, 'a2', 2000); await sync(A2); await A.evaluate(() => { __zb.progress().attempts.push({id: 'a3', mid: 'mine-a', cid: 'c1', qid: 'q1', kind: 'mcq', score: 0, timeMs: 1, ts: 3000, sid: 's'}); }); await sync(A); await sync(A2);
  const ids = p => p.evaluate(() => __zb.progress().attempts.map(a => a.id).join());
  ok(await ids(A) === 'a1,a2,a3' && await ids(A2) === 'a1,a2,a3', 'two devices merge', [await ids(A), await ids(A2)]);
  await A.evaluate(() => { delete __zb.progress().flags['mine-a/q1']; }); await sync(A); await sync(A2);
  ok(await A2.evaluate(() => !('mine-a/q1' in __zb.progress().flags)), 'a cleared flag clears on the other device');
  const n0 = (await (await fetch(API + '/__log')).json()).filter(x => /push_items/.test(x[1])).length; await sync(A); await sync(A2);
  ok((await (await fetch(API + '/__log')).json()).filter(x => /push_items/.test(x[1])).length === n0, 'nothing changed, nothing sent');
  // publish
  await go(A, '#/market/mine'); await shot(A, 'mine'); await A.click('[data-my=pub]'); await A.fill('[name=a]', 'A tiny test module.'); await A.check('[name=ok]'); await shot(A, 'publish'); await A.click('.modal .btn.pri'); await A.waitForSelector('text=Make private');
  // someone else
  const B = await dev(); await go(B, '#/market'); await B.waitForSelector('.mkc'); ok(/Alpha/.test(await B.innerText('#mkl')) && /alice/.test(await B.innerText('#mkl')), 'signed out people can browse'); await shot(B, 'market');
  await signup(B, 'bob', 'password-two'); await sync(B);
  ok(await B.evaluate(() => __zb.progress().attempts.length) === 0, 'Bob has none of Alice\'s answers');
  await imp(B, mod('mine-a', 'Bobs own thing')); await imp(B, mod('secret', 'Bob private')); await sync(B);
  await go(B, '#/market'); await B.click('[data-mk=add]'); await B.waitForTimeout(500);
  s = await B.evaluate(() => __zb.modules().filter(m => /mine-a/.test(m.id)).map(m => [m.id, m.title])); ok(s.length === 2 && s[0][1] === 'Bobs own thing', 'adding a module never replaces one with the same id', s);
  await go(A, '#/market'); await A.evaluate(() => 0); await A.waitForSelector('.mkc'); ok(!/Bob/.test(await A.innerText('#mkl')), 'private modules stay out of the marketplace');
  const B2 = await dev(); await signin(B2, 'bob', 'password-two'); await sync(B2); ok(await B2.evaluate(() => __zb.modules().filter(m => m._from).length) === 1, 'added modules follow the account');
  // update
  await imp(A, mod('mine-a', 'Alpha two', {version: '2'})); await sync(A); await go(A, '#/market/mine'); ok(/Publish changes/.test(await A.innerText('#app')), 'a public module waits for its owner to publish changes');
  await A.click('[data-my=pub]'); await A.check('[name=ok]'); await A.click('.modal .btn.pri'); await A.waitForSelector('.modal', {state: 'detached'}); await sync(B2); await go(B2, '#/market/mine'); ok(/an update is out/.test(await B2.innerText('#app')), 'people who added it see the update');
  await go(B2, '#/market'); await B2.click('text=Update'); await B2.waitForTimeout(500); ok(await B2.evaluate(() => __zb.modules().some(m => m.title === 'Alpha two')), 'update installs');
  // offline
  await A.waitForFunction('navigator.serviceWorker.controller || navigator.serviceWorker.ready.then(() => 1)'); await A.reload(); await A.waitForFunction('window.__zb && __zb.modules().length');
  web.close(); web.closeAllConnections(); await A.context().setOffline(true); await A.reload(); await A.waitForFunction('window.__zb && __zb.modules().length');
  await go(A, '#/'); s = await A.evaluate(() => [document.querySelector('#netchip').hidden, __zb.progress().attempts.length, __zb.Cloud.uid() !== '', getComputedStyle(document.querySelector('[data-online]')).display]); ok(!s[0] && s[1] === 3 && s[2] && s[3] === 'none', 'the site opens offline with everything there', s); await shot(A, 'offline');
  await go(A, '#/market'); ok(/offline/i.test(await A.innerText('#app')), 'marketplace says it is offline'); await att(A, 'off1', 4000); await A.evaluate(() => __zb.Cloud.run());
  await A.context().setOffline(false); await A.waitForTimeout(2500); await sync(A); await sync(A2); ok(/off1/.test(await ids(A2)), 'offline work syncs once back', await ids(A2));
  // expired token, recovery, wipe, sign out, delete
  await A.evaluate(() => { __zb.Cloud.me().exp = 0; const s = JSON.parse(localStorage.zb_session); s.exp = 0; localStorage.zb_session = JSON.stringify(s); }); ok(/Synced/.test((await sync(A))[0]), 'an expired session renews itself');
  await go(A2, '#/settings'); await A2.click('[data-act=wipe]'); await A2.waitForTimeout(500); await sync(A2); await sync(A); ok(await ids(A) === '' && await ids(A2) === '', 'deleting progress reaches every device and does not come back', [await ids(A), await ids(A2)]);
  await att(A, 'z1', 9000); await sync(A); await go(A, '#/account'); await A.click('[data-ac=outrm]'); await A.waitForSelector('text=Signed out.'); await A.waitForTimeout(200); s = await A.evaluate(() => [__zb.progress().attempts.length, __zb.modules().map(m => m.id)]); ok(s[0] === 0 && !s[1].includes('mine-a'), 'signing out leaves nothing behind', s);
  await go(A, '#/account/forgot'); await A.fill('[name=u]', 'alice'); await A.fill('[name=c]', 'WRONG'); await A.fill('[name=p]', 'password-new'); await A.click('form button'); await A.waitForTimeout(400); ok(/don't match/.test(await A.innerText('.acerr')), 'wrong recovery code refused');
  await A.fill('[name=c]', code.toLowerCase()); await A.click('form button'); await A.waitForSelector('#rcode'); await A.click('[data-rc=ok]'); await sync(A); ok(await ids(A) === 'z1', 'recovery code gets the account back', await ids(A));
  A._answer = 'alice'; await go(A, '#/account'); await A.click('[data-ac=del]'); await A.waitForFunction('!__zb.Cloud.uid()'); s = (await (await fetch(API + '/__sql', {method: 'POST', body: "select count(*) from public.items i join public.profiles p on p.id=i.user_id where username='alice' union all select count(*) from public.modules where title like 'Alpha%'"})).json()); ok(s.every(x => x === '0'), 'deleting the account removes its data', s);
  await finish();
})().catch(e => { console.error(e, errs); process.exit(1); });
