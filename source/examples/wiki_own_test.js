/* zeroBloat's own Simple English Wikipedia: search, reading, links, school mode, and that wikipedia.org hears nothing until the switch is on.
   usage: node wiki_own_test.js APP.html WIKIDIR [SHOTDIR]
   APP.html is a downloaded build (build.py app.html --no-wiki --no-dict); WIKIDIR is what tools/wikipack.py made, from the real file or any other
   .zim that has Photosynthesis in it. Every request the page makes is answered here. BROWSER=firefox|webkit picks another browser. */
const pw = require('playwright'), fs = require('fs'), path = require('path');
const [app, dir, shots] = process.argv.slice(2), SITE = 'https://zerobloat.cardinalsystems.org/wiki/';
let bad = 0; const ok = (name, v, more) => { if (!v) bad++; console.log((v ? 'ok   ' : 'FAIL ') + name + (more === undefined ? '' : '  ' + JSON.stringify(more))); };
(async () => {
  const b = await pw[process.env.BROWSER || 'chromium'].launch(), ctx = await b.newContext({viewport: {width: 1300, height: 900}});
  const asked = [], own = [], errs = [], cors = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*'};
  let gone = false;
  await ctx.route(/^https?:/, r => { const u = r.request().url();
    if (u.startsWith(SITE)) { const f = path.join(dir, decodeURIComponent(u.slice(SITE.length).split('?')[0])); own.push(u.slice(SITE.length)); if (gone && /\/\d+\.zst$/.test(u) || !fs.existsSync(f)) return r.fulfill({status: 404, headers: cors}); return r.fulfill({status: 200, headers: cors, body: fs.readFileSync(f)}); }
    if (/wiki(p|m)edia\.org/.test(u)) { asked.push(u); if (r.request().method() === 'OPTIONS') return r.fulfill({status: 204, headers: cors});
      return r.fulfill({status: 200, headers: {...cors, 'Content-Type': 'text/html'}, body: '<html><head><title>Live page</title></head><body><section><p>From the live one.</p></section></body></html>'}); }
    return r.fulfill({status: 200, headers: cors, body: ''}); });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e)));
  await p.goto('file://' + path.resolve(app)); await p.waitForTimeout(800);
  const T = s => p.locator('.zpanel ' + s), title = async want => { await p.waitForFunction(w => { const t = document.querySelector('.zpanel .zw-title'); return t && (!w || t.textContent === w); }, want, {timeout: 20000}).catch(() => {}); return (await T('.zw-title').first().textContent({timeout: 2000}).catch(() => null)); };
  const t0 = Date.now(); await p.keyboard.press('/'); await p.click('[data-pt=wiki]');
  ok('opens on the main page', !!await title(), await title()); console.log('     first page after', Date.now() - t0, 'ms');
  ok('says whose copy it is', /own copy/.test(await T('.pb').textContent()));
  await p.fill('#wq', 'photosynth'); await T('#wsug .sres').first().waitFor();
  ok('suggests Photosynthesis first', (await T('#wsug .sres b').first().textContent()) === 'Photosynthesis');
  await T('#wsug .sres').first().click(); ok('opens it', await title('Photosynthesis') === 'Photosynthesis');
  const a = await p.evaluate(() => { const w = document.querySelector('.zpanel .wart'); return {chars: w.textContent.length, links: w.querySelectorAll('a[data-wp]').length, imgs: w.querySelectorAll('img').length, by: (w.querySelector('.zw-by') || {}).textContent, stuck: [...w.querySelectorAll('.zw-body a[href]')].filter(x => /wiki(p|m)edia\.org/.test(x.href)).length}; });
  ok('has text, links and a credit', a.chars > 200 && a.links > 0 && /CC BY-SA/.test(a.by || ''), a); ok('no pictures and no links to Wikipedia in the text', !a.imgs && !a.stuck);
  if (shots) await p.screenshot({path: path.join(shots, 'wiki-own.png')});
  const next = await T('.wart a[data-wp]').first().getAttribute('data-wp'); await T('.wart a[data-wp]').first().click(); await p.waitForFunction(() => document.querySelector('.zpanel .zw-title') && document.querySelector('.zpanel .zw-title').textContent !== 'Photosynthesis');
  ok('a link opens the next article', !!await title(), [next, await title()]);
  await T('[data-wb]').click(); ok('back works', await title('Photosynthesis') === 'Photosynthesis');
  await p.fill('#wq', 'pornography'); await p.waitForTimeout(700); ok('school mode hides adult titles', !(await T('#wsug').textContent()).toLowerCase().includes('pornography'));
  await p.fill('#wq', 'zzqqxx'); await p.keyboard.press('Enter'); await p.waitForTimeout(400); ok('no match says so', /Nada/.test(await T('#wsug').textContent()));
  ok('wikipedia.org heard nothing', asked.length === 0, asked); ok('few files fetched', own.length < 30, own.length);
  // the switch
  await T('[data-zf]').click(); await p.waitForFunction(() => /From the live one/.test(document.querySelector('.zpanel .pb').textContent), null, {timeout: 8000}).catch(() => {});
  ok('the switch reads wikipedia.org', asked.some(u => u.startsWith('https://en.wikipedia.org/')), asked.length);
  await p.reload(); await p.waitForTimeout(800); await p.keyboard.press('/'); await p.click('[data-pt=wiki]'); await T('[data-zf]').waitFor(); ok('the switch is remembered', await T('[data-zf]').getAttribute('aria-checked') === 'true');
  await T('[data-zf]').click(); await p.waitForTimeout(1200); asked.length = 0;
  await p.fill('#wq', 'chlorophyll'); await T('#wsug .sres').first().waitFor(); gone = true; await T('#wsug .sres').first().click(); await p.waitForTimeout(900);
  const said = await T('#wart').textContent(); ok('a replaced copy is explained, or already loaded', /just updated/.test(said) || /Chlorophyll/.test(said), said.slice(0, 60)); gone = false;
  ok('off again: nothing asked', asked.length === 0, asked);
  await ctx.setOffline(true); await p.waitForFunction(() => /offline/i.test(document.querySelector('.zpanel .pb').textContent), null, {timeout: 8000}).catch(() => {}); ok('offline asks for a .zim file', /Connect a \.zim file/.test(await T('.pb').textContent()));
  ok('no page errors', !errs.length, errs); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
