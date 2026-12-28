/* The bubble over highlighted text, and translation on the device with the real engine and models.
   usage: node select_test.js APP.html LANGS_DIR [SCREENSHOT_DIR]
   BROWSER=firefox or webkit uses that browser (translation only; mouse, touch and clipboard tests need Chromium).
   SITE=FOLDER adds the website, for a folder made with build.py --web: the same thing behind its security policy. PART=name runs one part.
   APP: python3 source/build.py APP.html econ/isc-xii-economics.zbmod.json --no-wiki      LANGS_DIR: python3 source/tools/langs.py LANGS_DIR */
const PW = require('playwright'), BR = process.env.BROWSER || 'chromium', http = require('http'), fs = require('fs'), path = require('path'), [APP, LANGS, OUT] = process.argv.slice(2), ENGINE = path.join(__dirname, '../assets/tr/engine.zbrun');
let bad = 0; const ok = (n, v, info = '') => { console.log((v ? 'ok   ' : 'FAIL ') + n, v ? '' : JSON.stringify(info).slice(0, 400)); if (!v) bad++; };
const phone = {viewport: {width: 360, height: 740}, hasTouch: true, isMobile: true, deviceScaleFactor: 2};
async function open(b, o = {}){
  const cx = await b.newContext({viewport: {width: 1280, height: 860}, ...(BR === 'chromium' ? {permissions: ['clipboard-read', 'clipboard-write']} : {}), ...o}), p = await cx.newPage(); p.setDefaultTimeout(20000); p.errs = []; p.got = []; p.mode = 'ok';
  p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => m.type() === 'error' && /translate/.test(m.text()) && console.log('      console:', m.text().slice(0, 500)));
  await cx.route('https://zerobloat.cardinalsystems.org/tr/**', async r => { const f = new URL(r.request().url()).pathname.split('/').pop(); p.got.push(f); if (p.mode === 'off') return r.abort(); const at = f === 'engine.zbrun' ? ENGINE : path.join(LANGS, f); if (!fs.existsSync(at)) return r.fulfill({status: 404}); let body = fs.readFileSync(at); if (p.mode === 'broken') { body = Buffer.from(body); body[body.length >> 1] ^= 255; } r.fulfill({body, headers: {'access-control-allow-origin': '*'}}); });
  await p.goto('file://' + path.resolve(APP)); await p.waitForFunction('window.__zb && __zb.modules().length');
  p.bub = () => p.evaluate(() => { const b = document.querySelector('.selbub'); return b.hidden ? null : [...b.children].map(x => x.textContent).join(' '); });
  p.wait = ms => p.waitForTimeout(ms);
  p.shot = async n => { if (OUT) { fs.mkdirSync(OUT, {recursive: true}); await p.screenshot({path: path.join(OUT, n + '.png')}); } };
  // where some words are on the screen, scrolled into view
  p.spot = (sel, re) => p.evaluate(([sel, re]) => { for (const el of document.querySelectorAll(sel)) { const w = document.createTreeWalker(el, 4); while (w.nextNode()) { const m = new RegExp(re).exec(w.currentNode.nodeValue); if (!m || !w.currentNode.parentElement.offsetParent || w.currentNode.parentElement.closest('.katex')) continue; const r = document.createRange(); r.setStart(w.currentNode, m.index); r.setEnd(w.currentNode, m.index + m[0].length); w.currentNode.parentElement.scrollIntoView({block: 'center'}); const q = r.getClientRects(), a = q[0], z = q[q.length - 1]; return {x1: a.left + 1, y1: a.top + a.height / 2, x2: z.right - 1, y2: z.top + z.height / 2, text: m[0]}; } } return null; }, [sel, re]);
  p.drag = async (sel, re) => { await p.spot(sel, re); await p.wait(350); const s = await p.spot(sel, re); if (!s) throw new Error('not found: ' + re); await p.mouse.move(s.x1, s.y1); await p.mouse.down(); await p.mouse.move((s.x1 + s.x2) / 2, s.y2); await p.mouse.move(s.x2, s.y2, {steps: 4}); await p.mouse.up(); await p.wait(120); return s; };
  p.press = k => p.click(`.selbub [data-k="${k}"]`);
  p.lesson = async () => { await p.evaluate(() => { const m = __zb.modules()[0], c = m.chapters[0]; location.hash = `#/m/${m.id}/c/${c.id}/${c.submodules[0].id}`; }); await p.waitForSelector('#app .md p'); await p.wait(400); };
  return p;
}
const PARA = '[A-Z][a-z]+ [a-z]+ [a-z]+ [a-z]+ [a-z]+';
const PARTS = {
  async bubble(b){
    const p = await open(b); await p.lesson(); await p.drag('#app .md p', PARA);
    ok('a phrase: order of the buttons', await p.bub() === 'Copy Translate Search Wikipedia', await p.bub()); await p.shot('bubble');
    const g = await p.evaluate(() => { const a = document.querySelector('.selbub').getBoundingClientRect(), s = getSelection().getRangeAt(0).getBoundingClientRect(); return {b: a.bottom, t: s.top, l: a.left, r: a.right}; }); ok('it sits above the text, on the screen', g.b <= g.t && g.l >= 0 && g.r <= 1280, g);
    const want = await p.evaluate(() => String(getSelection()).trim()); await p.press('copy'); await p.wait(150); ok('copy', (await p.evaluate(() => navigator.clipboard.readText())).trim() === want, want); ok('it goes away after', await p.bub() === null);
    let s = await p.spot('#app .md p', '[a-z]{7,}'); await p.wait(300); s = await p.spot('#app .md p', '[a-z]{7,}'); await p.mouse.dblclick((s.x1 + s.x2) / 2, s.y1); await p.wait(150); ok('a double-clicked word can be looked up', await p.bub() === 'Copy Look up Translate Search Wikipedia', await p.bub());
    await p.press('dict'); await p.waitForSelector('#dr h2, #dr .chips, #dr .muted'); ok('look up opens the dictionary at that word', (await p.inputValue('#dq')) === s.text, [await p.inputValue('#dq'), s.text]);
    await p.keyboard.press('Escape'); await p.drag('#app .md p', PARA); await p.keyboard.press('Escape'); ok('Esc closes it', await p.bub() === null);
    await p.drag('#app .md p', PARA); await p.mouse.wheel(0, 40); await p.waitForFunction(() => document.querySelector('.selbub').hidden); await p.wait(900); ok('it comes back after scrolling', !!await p.bub()); await p.mouse.click(5, 400); await p.wait(100); ok('a click elsewhere closes it', await p.bub() === null);
    await p.drag('#app .md p', PARA); await p.press('search'); await p.waitForSelector('#sq'); ok('search is filled in', (await p.inputValue('#sq')).length > 10);
    // typing
    await p.fill('#sq', 'supply'); await p.evaluate(() => navigator.clipboard.writeText('demand')); await p.evaluate(() => document.querySelector('#sq').setSelectionRange(0, 0)); await p.dblclick('#sq', {position: {x: 30, y: 18}}); await p.wait(150);
    ok('where you can type: cut, copy, paste first', await p.bub() === 'Cut Copy Paste Look up Translate Search Wikipedia', await p.bub()); await p.shot('bubble-typing'); await p.press('paste'); await p.wait(200); ok('paste replaces the word', await p.inputValue('#sq') === 'demand', await p.inputValue('#sq'));
    await p.keyboard.press('Control+a'); await p.wait(300); await p.press('cut'); await p.wait(200); ok('cut', await p.inputValue('#sq') === '' && await p.evaluate(() => navigator.clipboard.readText()) === 'demand', await p.inputValue('#sq')); await p.keyboard.press('Control+z'); ok('and undo works', await p.inputValue('#sq') === 'demand', await p.inputValue('#sq'));
    ok('no errors', !p.errs.length, p.errs);
  },
  async translate(b){
    const p = await open(b); await p.lesson(); await p.drag('#app .md p', PARA); await p.press('tr'); await p.waitForSelector('.trneed [data-get]');
    ok('nothing downloads until asked', !p.got.length, p.got); ok('the size is shown', /Hindi is a one-time download \(1\d MB\)/.test(await p.innerText('.trneed')), await p.innerText('.trneed')); await p.shot('translate-first'); { const u = new URL(await p.getAttribute('[data-gtb]', 'href')); ok('Google Translate gets the text and the languages', u.origin === 'https://translate.google.com' && u.searchParams.get('text') === await p.inputValue('.trin') && u.searchParams.get('sl') === 'en' && u.searchParams.get('tl') === 'hi', u.href); }
    p.mode = 'off'; await p.click('[data-get]'); await p.waitForSelector('.trneed .trbad'); ok('no internet is explained', /internet once/.test(await p.innerText('.trneed')), await p.innerText('.trneed'));
    p.mode = 'broken'; await p.click('[data-get]'); await p.waitForFunction(() => /damaged/.test((document.querySelector('.trbad') || {}).textContent)); ok('a damaged download is refused', true);
    p.mode = 'ok'; await p.click('[data-get]'); await p.waitForSelector('.trres'); const hi = await p.innerText('.trres'); ok('Hindi comes out', /[\u0900-\u097f]{3}/.test(hi) && !/undefined/.test(hi), hi); console.log('     ', await p.inputValue('.trin'), '->', hi); await p.shot('translate');
    const n = p.got.length; await p.context().setOffline(true); p.mode = 'off'; await p.fill('.trin', 'Plants make food using sunlight.\n\nThe price rises.'); await p.waitForFunction(() => /\n\n/.test((document.querySelector('.trres') || {}).textContent)); ok('Google Translate is greyed out offline', await p.getAttribute('[data-gtb]', 'aria-disabled') === 'true'); ok('offline, with paragraphs kept', p.got.length === n && /पौध/.test(await p.innerText('.trres')), await p.innerText('.trres'));
    await p.fill('.trin', 'However'); await p.waitForFunction(() => { const t = document.querySelector('.trres'); return t && t.textContent.length < 20; }); ok('one word comes back once', (await p.innerText('.trres')).split(/\s+/).length === 1, await p.innerText('.trres'));
    await p.fill('.trin', '<img src=x onerror=alert(1)> price'); await p.wait(1500); ok('text is only ever text', await p.locator('.trres img').count() === 0);
    await p.reload(); await p.waitForFunction('window.__zb && __zb.modules().length'); await p.lesson(); await p.drag('#app .md p', PARA); await p.press('tr'); await p.waitForSelector('.trres'); ok('still there after a reload, offline', true);
    await p.selectOption('.trsel', 'fr'); await p.waitForSelector('.trneed'); ok('another language asks first', /French is a one-time download/.test(await p.innerText('.trneed'))); await p.selectOption('.trsel', 'ta'); await p.waitForFunction(() => document.querySelector('[data-swap]').disabled); ok('no swapping where there is no way back', true);
    await p.context().setOffline(false); p.mode = 'ok'; await p.selectOption('.trsel', 'hi'); await p.waitForSelector('.trres'); await p.click('[data-swap]'); await p.waitForSelector('.trneed'); await p.click('[data-get]'); await p.waitForSelector('.trres[lang=en]'); const en = await p.innerText('.trres'); ok('and back into English', /[a-z]{3}/.test(en), en);
    const t0 = Date.now(); await p.click('[data-swap]'); await p.waitForSelector('.trres[lang=hi]'); await p.fill('.trin', 'The marginal cost curve cuts the average cost curve at its lowest point. '.repeat(60).slice(0, 4300)); await p.waitForFunction(() => (document.querySelector('.trres') || {textContent: ''}).textContent.length > 2000, null, {timeout: 60000}); console.log('      4,300 characters took', Date.now() - t0, 'ms');
    await p.click('.trfoot summary'); await p.click('[data-rm="en-hi"]'); await p.waitForSelector('.trneed'); ok('a language can be removed', true); ok('no errors', !p.errs.length, p.errs);
  },
  async models(b){
    const p = await open(b), L = JSON.parse(fs.readFileSync(path.join(__dirname, '../assets/tr/langs.json'))), SAY = {en: 'Water boils at one hundred degrees.', fr: 'Le prix augmente quand la demande augmente.', es: 'El precio sube cuando sube la demanda.', de: 'Der Preis steigt, wenn die Nachfrage steigt.', hi: 'पानी सौ डिग्री पर उबलता है।'};
    const SCR = {hi: /[\u0900-\u097f]/, mr: /[\u0900-\u097f]/, bn: /[\u0980-\u09ff]/, gu: /[\u0a80-\u0aff]/, ta: /[\u0b80-\u0bff]/, te: /[\u0c00-\u0c7f]/, kn: /[\u0c80-\u0cff]/, ml: /[\u0d00-\u0d7f]/, ur: /[\u0600-\u06ff]/};
    for (const v of Object.values(L)) for (const pair of Object.keys(v.pairs)) { const [a, z] = pair.split('-'), r = await p.evaluate(async ([pair, t]) => { const {Tr} = __zb; await Tr.download(pair); const s = await Tr.run(pair, t); await Tr.remove(pair); return s; }, [pair, SAY[a]]).catch(e => 'ERR ' + e.message); ok(pair + ': ' + r, !/^ERR/.test(r) && r !== SAY[a] && (SCR[z] || /[a-z]{3}/).test(r)); }
  },
  async web(b){
    if (!process.env.SITE) return; const TYPE = {html: 'text/html', js: 'text/javascript', svg: 'image/svg+xml'};
    const srv = http.createServer((q, r) => { const f = new URL(q.url, 'http://x').pathname.replace(/\/$/, '/index.html'), at = [path.join(process.env.SITE, f), path.join(LANGS, path.basename(f))].find(x => fs.existsSync(x)); if (!at) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', TYPE[at.split('.').pop()] || 'application/octet-stream'); r.end(fs.readFileSync(at)); });
    await new Promise(r => srv.listen(0, r)); const p = await (await b.newContext()).newPage(); p.setDefaultTimeout(30000); await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForFunction('window.__zb');
    const r = await p.evaluate(async () => { await __zb.Tr.download('en-hi'); return __zb.Tr.run('en-hi', 'Water boils at one hundred degrees.'); }).catch(e => 'ERR ' + e.message); ok('the website, signed out, behind its security policy: ' + r, /[\u0900-\u097f]/.test(r));
    if (BR === 'chromium') { await p.waitForTimeout(500); await p.evaluate(() => { const w = document.querySelector('#app p, #app dd'), r = document.createRange(); w.scrollIntoView({block: 'center'}); r.selectNodeContents(w); getSelection().addRange(r); }); await p.keyboard.press('Shift+ArrowLeft'); await p.waitForTimeout(400); const t = await p.evaluate(() => { const b = document.querySelector('.selbub'); return b.hidden ? '' : b.textContent; }); ok('signed out: only copy', t === 'Copy', t); }
    srv.close();
  },
  async locks(b){
    const p = await open(b); await p.evaluate(() => { location.hash = `#/m/${__zb.modules()[0].id}/practice`; }); await p.click('[data-act=go]'); await p.waitForSelector('.stem'); await p.wait(300);   // questions are picked at random, so the words to highlight are put in
    await p.evaluate(() => document.querySelector('.stem').insertAdjacentHTML('afterbegin', '<p>Some words to highlight.</p>')); await p.drag('.stem', 'words to highlight'); ok('practice: only copy', await p.bub() === 'Copy', await p.bub()); await p.shot('practice');
    ok('practice: no Translate panel either', await p.evaluate(() => { __zb.openPanel('tr', 'price'); return !document.querySelector('.zpanel:not([hidden])'); }));
    await p.evaluate(() => { document.querySelector('#app').innerHTML = '<div id="clt"><p class="stem">What is meant by marginal cost here?</p><textarea id="ans">some words here</textarea></div>'; }); await p.drag('.stem', 'What is meant'); ok('a test or exam: nothing', await p.bub() === null, await p.bub());
    await p.dblclick('#ans', {position: {x: 30, y: 20}}); await p.wait(150); ok('nor in its answer box', await p.bub() === null, await p.bub());
  },
  async touch(b){
    const p = await open(b, phone); await p.lesson(); const s0 = await p.spot('#app .md p', '[a-z]{7,}'); await p.wait(400); const s = await p.spot('#app .md p', '[a-z]{7,}');
    const cdp = await p.context().newCDPSession(p), at = [{x: (s.x1 + s.x2) / 2, y: s.y1}]; await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: at}); await p.wait(900); await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []}); await p.wait(700);
    if (!await p.evaluate(() => String(getSelection()))) await p.evaluate(() => { const w = document.querySelector('#app .md p'), r = document.createRange(); r.selectNodeContents(w); r.setEnd(w.firstChild, Math.min(12, w.firstChild.length || 1)); getSelection().removeAllRanges(); getSelection().addRange(r); }), await p.wait(700);
    ok('a phone: fits in pages', /^Copy .*›$/.test(await p.bub() || ''), await p.bub()); await p.shot('phone');
    const g = await p.evaluate(() => { const a = document.querySelector('.selbub').getBoundingClientRect(), r = getSelection().getRangeAt(0).getBoundingClientRect(); return {l: a.left, r: a.right, t: a.top, b: r.bottom, w: document.documentElement.scrollWidth}; }); ok('below the text, clear of the phone\'s own menu', g.t >= g.b + 20 && g.l >= 0 && g.r <= 360, g);
    await p.tap('.selbub [data-k=">"]'); await p.wait(100); ok('the next page', /^‹/.test(await p.bub() || ''), await p.bub()); await p.tap('.selbub [data-k="<"]'); await p.tap('.selbub [data-k=tr]'); await p.waitForSelector('.trneed'); await p.wait(400); await p.shot('phone-first'); await p.tap('[data-get]'); await p.waitForSelector('.trres'); await p.wait(700); ok('the bubble stays away after that', await p.bub() === null, await p.bub()); await p.shot('phone-translate'); ok('translate on a phone', /[\u0900-\u097f]/.test(await p.innerText('.trres'))); ok('no errors', !p.errs.length, p.errs);
  }
};
(async () => { const b = await PW[BR].launch(), only = process.env.PART, run = BR === 'chromium' ? Object.keys(PARTS) : ['models', 'web']; await Promise.all(Object.entries(PARTS).filter(([k]) => only ? only === k : run.includes(k)).map(([k, f]) => f(b).catch(e => ok(k + ' stopped', false, e.message)))); await b.close(); console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0); })();
