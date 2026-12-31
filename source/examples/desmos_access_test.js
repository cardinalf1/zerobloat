/* Desmos by invitation: the switch, the private file, taking it back, and that nothing asks desmos.com.
   usage: node desmos_access_test.js WEBDIR API CALCULATOR_JS [shots]   WEBDIR = build.py --web output with API added to its connect-src, API = the local stand-in for Supabase (never the live project) */
const {chromium} = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const [,, DIR, API, CALC, OUT] = process.argv, PORT = 8096, LIVE = 'https://rtohgtwswxurjtdwarqy.supabase.co';
const web = http.createServer((q, r) => { const f = path.join(DIR, q.url.split('?')[0].replace(/\/$/, '/index.html')); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  let b = fs.readFileSync(f); if (f.endsWith('index.html')) b = Buffer.from(b.toString().split(LIVE).join(API)); r.writeHead(200, {'content-type': {html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml'}[f.split('.').pop()] || 'application/octet-stream'}); r.end(b); });
let bad = 0; const ok = (c, n, x) => { console.log(c ? 'ok  ' : 'FAIL', n, c || x === undefined ? '' : JSON.stringify(x)); if (!c) bad++; };
(async () => {
  await new Promise(r => web.listen(PORT, r)); const b = await chromium.launch(), errs = [], outside = [];
  const dev = async () => { const c = await b.newContext({viewport: {width: 1280, height: 860}, deviceScaleFactor: 2}); c.on('request', r => { if (/desmos\.com/.test(r.url())) outside.push(r.url()); });
    await c.route(u => !/localhost|127\.0\.0\.1/.test(u.host), r => r.abort()); const p = await c.newPage(); p.setDefaultTimeout(10000); p.on('pageerror', e => errs.push(String(e))); p.on('dialog', d => d.accept());
    await p.goto(`http://localhost:${PORT}/`); await p.waitForFunction('window.__zb'); return p; };
  const go = async (p, h) => { await p.evaluate(h => { if (location.hash === h) dispatchEvent(new Event('hashchange')); else location.hash = h; }, h); await p.waitForTimeout(500); };
  const signup = async (p, u) => { await go(p, '#/account/new'); await p.fill('[name=u]', u); await p.fill('[name=p]', 'long-enough-pass-1'); await p.click('form .btn.pri'); await p.waitForSelector('#rcode'); await p.click('[data-rc=ok]'); await p.waitForFunction('__zb.progress()._sync || document.querySelector("[data-g]")'); };
  const sql = async q => (await (await fetch(API + '/__sql', {method: 'POST', body: q})).json());
  const has = (p, k) => p.evaluate(k => new Promise(res => { const o = indexedDB.open('zerobloat', 1); o.onsuccess = () => { const t = o.result.transaction('kv').objectStore('kv').get(k); t.onsuccess = () => { o.result.close(); res(!!t.result); }; }; }), k);
  const put = (p, k, v) => p.evaluate(([k, v]) => new Promise(res => { const o = indexedDB.open('zerobloat', 1); o.onsuccess = () => { const t = o.result.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => { o.result.close(); res(); }; }; }), [k, v]);
  /* [Desmos is loaded, Desmos is showing, what the panel says, zeroBloat's own calculator is showing] */
  const graph = async (p, tab = 'graph') => { await p.evaluate(t => __zb.openPanel(t), tab); await p.waitForTimeout(2500); return p.evaluate(() => [!!window.Desmos, !!document.querySelector('.zpanel .dcg-container, .zpanel .dcg-calculator-api-container'), document.querySelector('.zpanel .pb').innerText, !!document.querySelector('.zpanel .pb .gg-frame')]); };
  const fresh = async p => { await p.reload(); await p.waitForFunction('window.__zb'); await p.waitForTimeout(1500); };
  const shot = async (p, n) => { if (OUT) await p.screenshot({path: `${OUT}/${n}.png`}); };
  const file = h => `/storage/v1/object/modules/desmos/${h}.gz`;
  const ask = (p, url) => p.evaluate(u => __zb.Cloud.send(u, {auth: true, raw: true, quiet: true}).then(r => r.status, e => 'no ' + e.status), url);
  const rpc = (p, n, a) => p.evaluate(([n, a]) => __zb.Cloud.rpc(n, a).then(r => ({r}), e => ({e: e.message})), [n, a]);

  const out = await dev(); let g = await graph(out); ok(!g[0] && g[3], 'signed out: our own calculator', g);
  const A = await dev(), S = await dev(); await signup(A, 'boss'); await signup(S, 'sam'); await sql("insert into private.admins select id from public.profiles where username='boss'"); await fresh(A);
  const sam = (await sql("select id from public.profiles where username='sam'"))[0];

  g = await graph(S); ok(!g[0] && g[3], 'not switched on: our own calculator', g); await shot(S, 'off');
  g = await graph(A); ok(!g[0] && g[3], 'admin, no Desmos file yet: our own calculator', g); await go(A, '#/settings/desmos'); await A.waitForTimeout(300); ok(/hasn't been put in/.test(await A.innerText('#dzset')), 'and settings sends them to Storage');
  await go(A, '#/admin/storage'); await A.waitForSelector('#addzf', {state: 'attached'});
  ok(!(await A.isVisible('#addzm')), 'no "copy on this device" button without one');
  await put(A, 'desmos', fs.readFileSync(CALC, 'utf8')); await fresh(A);   // what the website saved before 2.21.0
  await go(A, '#/admin/people'); await go(A, '#/admin/storage'); await A.waitForSelector('#addzm:not([hidden])'); await shot(A, 'storage'); await A.click('#addzm'); await A.waitForFunction(() => /^It's in/.test(document.querySelector('#addzs').textContent));
  const h = (await sql('select hash from private.desmos_copy'))[0]; ok(/^[0-9a-f]{40}$/.test(h), 'admin puts the calculator in with one press');
  await fresh(A); g = await graph(A); ok(g[0] && g[1], 'admin has the graph', g); await fresh(A);

  ok(/^no/.test(await ask(S, file(h))), 'the file is refused to someone without it'); ok((await rpc(S, 'my_desmos')).r === null, 'and its name is not given');
  ok(/admins only/.test((await rpc(S, 'admin_set_desmos', {p_user: sam, p_on: true})).e || ''), 'nobody can switch themselves on');
  ok(/admins only/.test((await rpc(S, 'admin_desmos')).e || '') && /admins only/.test((await rpc(S, 'admin_desmos_file', {p_hash: null})).e || ''), 'the console calls are refused');
  ok(!!(await rpc(S, 'desmos_key')).e, 'the key is not handed out any more');
  ok(/^no/.test(await S.evaluate(() => __zb.Cloud.putFile('desmos/' + 'a'.repeat(40) + '.gz', new Blob(['x'])).then(() => 'yes', e => 'no ' + e.status))), 'only the admin can put a file there');
  await go(A, '#/admin/people'); const sw = `[data-ad=dz][data-id="${sam}"]`; await A.waitForSelector(sw);
  ok(!(await A.isChecked(sw)), 'off for new people'); ok(await A.isDisabled('[data-ad=dz]:checked'), 'the admin always has it'); await A.click(`label:has(${sw})`); await A.waitForTimeout(600); ok(await A.isChecked(sw), 'switched on'); await shot(A, 'people');
  g = await graph(S); ok(g[0] && g[1] && !g[3], 'switched on: Desmos takes over without reloading', g); await shot(S, 'on'); g = await graph(S, 'graph3d'); ok(g[1], '3D too', g);
  ok(await has(S, 'desmosSite'), 'a copy is kept'); const n = (await (await fetch(API + '/__log')).json()).filter(l => l[1].includes('/desmos/') && l[0] === 'GET').length;
  await fresh(S); g = await graph(S); ok(g[1] && (await (await fetch(API + '/__log')).json()).filter(l => l[1].includes('/desmos/') && l[0] === 'GET').length === n, 'the next time it opens from that copy', g);
  await S.route(u => u.href.startsWith(API), r => r.abort()); await fresh(S); g = await graph(S); ok(g[1], 'and with the server out of reach', g); await S.unrouteAll();

  await A.click(`label:has(${sw})`); await A.waitForTimeout(600); ok(!(await A.isChecked(sw)), 'switched off');
  await put(S, 'desmos', 'old shared copy'); await fresh(S); await S.waitForTimeout(800);
  ok(!(await has(S, 'desmosSite')) && !(await has(S, 'desmos')), 'both copies leave their device'); g = await graph(S); ok(!g[0] && !g[1] && g[3], 'and they\'re back on our own calculator', g); ok(/^no/.test(await ask(S, file(h))), 'the file is refused again');
  await go(S, '#/settings/desmos'); ok(!(await S.$('#dzkey')) && await S.$('[data-dzs=file]'), 'settings: no key box on the website, own file still loads');
  await S.evaluate(js => window.Dz.fromFile(new File([js], 'calculator.js')), fs.readFileSync(CALC, 'utf8')); await fresh(S); ok(await has(S, 'desmos') && (await graph(S))[1], 'a file they load themselves stays');
  await rpc(A, 'admin_set_desmos', {p_user: sam, p_on: true}); await sql(`insert into private.suspended (user_id) values ('${sam}')`); ok(/^no/.test(await ask(S, file(h))), 'suspended: refused even when switched on');

  await go(A, '#/admin/storage'); await A.waitForSelector('#addzx:not([hidden])'); await A.click('#addzx'); await A.click('.modal .btn.bad'); await A.waitForFunction(() => /^Not in/.test(document.querySelector('#addzs').textContent)); ok((await sql("select count(*) from storage.objects where name like 'desmos/%'"))[0] === '0', 'taking it out deletes the file');
  const logs = await sql("select kind from private.logs where kind like '%desmos%' order by id"); ok(logs.includes('admin.gave_desmos') && logs.includes('admin.took_back_desmos') && logs.includes('admin.put_in_desmos_file'), 'every change is logged', logs);
  await A.evaluate(() => __zb.Cloud.signOut()).catch(() => {}); await A.waitForTimeout(1500); ok(!(await has(A, 'desmosSite')), 'signing out clears it');
  ok(!outside.length, 'nothing asked desmos.com', outside); ok(!fs.readFileSync(path.join(DIR, 'index.html'), 'utf8').match(/Content-Security-Policy" content="[^"]*desmos/), 'the security policy leaves desmos.com out');
  ok(!errs.length, 'no page errors', errs.slice(0, 5)); await b.close(); console.log(bad ? bad + ' FAILED' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL', e); process.exit(1); });
