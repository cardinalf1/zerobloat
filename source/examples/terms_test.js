/* clickable terms: only the subject's own, and never a symbol that is also an ordinary word.
   usage: node terms_test.js path/to/zeroBloat.html [shots] */
const {chromium} = require('playwright'), path = require('path'), APP = path.resolve(process.argv[2]), OUT = process.argv[3]; let bad = 0;
const ok = (n, c, x) => { if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : ' ' + JSON.stringify(x))); };
const mod = (id, sub, text, terms) => `@module ${id} | ISC | XI | ${sub} | ${sub} one\n@units\nUnit 1 | 9 | x\n@chapter ${sub} chapter\n@unit Unit 1\n@marks 9\n@syllabus\nx\n@planned\n- One\n@lesson One\n@covers\nx\n@screen What a function is\n${text}\n${terms}\n@end\n`;
(async () => {
  const b = await chromium.launch(), p = await b.newPage({viewport: {width: 900, height: 700}}), errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto('file://' + APP); await p.waitForFunction('window.__zb');
  const add = t => p.evaluate(t => __zb.importText(t, 'a.txt'), t);
  await add(mod('x-chem', 'Chemistry', 'A system is a part of the universe, and I call the rest the surroundings. The CV of a fuel and the int of it. Entropy is S.', '@term System, sys\nThe part chosen for study.\n@term Surroundings, surr\nEverything else.\n@term Helmholtz free energy, A\nUseful work at constant volume.\n@term Entropy, S\nDisorder.\n@term Calorific value, CV\nHeat from one gram.\n@term Intensive property, int\nDoes not depend on amount.'));
  await add(mod('x-maths', 'Mathematics', 'A function is a rule. The system of equations has a domain.', '@term Domain\nThe inputs.\n@term Function\nOne output for each input.'));
  await add(mod('x-cs', 'Computer Science', 'The system runs a function.', '@term System\nHardware and software together.'));
  const links = async s => { await p.evaluate(s => { const m = __zb.modules().find(m => m.subject === s), c = m.chapters[0]; location.hash = `#/m/${m.id}/c/${c.id}/${c.submodules[0].id}`; }, s); await p.waitForTimeout(400); return p.$$eval('a.gl', x => x.map(y => y.textContent).join('|')); };
  let t = await links('Mathematics'); ok('a Maths lesson links only Maths terms', t === 'function|domain', t); if (OUT) await p.screenshot({path: OUT + '/terms-maths.png'});
  t = await links('Chemistry'); ok('Chemistry links its own, and no symbols', t === 'system|surroundings|CV|Entropy', t);
  t = await links('Computer Science'); ok('Computer Science too', t === 'system', t); await p.hover('a.gl'); ok('with its own meaning of the same word', /Hardware and software/.test(await p.innerText('#tip')), await p.innerText('#tip'));
  await p.click('a.gl'); await p.waitForSelector('.termdef'); ok('and its page', /Hardware and software/.test(await p.innerText('.termdef')));
  const s = await p.evaluate(() => __zb.smartSearch('system').filter(r => r.type === 'Term').map(r => r.path)); ok('search finds both and says where from', s.length === 2 && /Chemistry/.test(s.join()) && /Computer Science/.test(s.join()), s);
  ok('no page errors', !errs.length, errs); await b.close(); console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
