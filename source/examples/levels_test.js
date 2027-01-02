/* The levels inside a subject: units from the syllabus, old modules without `unit`, `lessons` and its old name, saved progress.
   usage: node levels_test.js APP.html      APP: python3 source/build.py APP.html --no-wiki --no-dict --empty */
const {chromium} = require('playwright'), {spawnSync} = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const APP = path.resolve(process.argv[2]), root = path.join(__dirname, '../..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
let bad = 0; const ok = (n, v, info = '') => { console.log((v ? 'ok   ' : 'FAIL ') + n, v ? '' : JSON.stringify(info).slice(0, 500)); if (!v) bad++; };
const L = (id, title) => ({id, title, blocks: [{type: 'md', md: 'Hello'}]}), Q = id => ({id, kind: 'mcq', stem: 'One?', options: ['a', 'b', 'c'], answer: 0, solution: 'a'});
const mod = (id, title, syllabus, chapters) => ({id, title, board: 'ISC', class: 'XII', subject: 'History', version: '1', syllabus, chapters});
const SYL = [{unit: 'Unit 1: Nationalism', marks: 20, text: 'x'}, {unit: 'Unit 2: Gandhi', marks: 20, text: 'y'}, {unit: 'Unit 3: The Second World War', marks: 12, text: 'Rise of dictators; course of the war'}];
// two files for one subject, the later unit first; the second spells its unit another way and still says `submodules`
const A = mod('hist-ww2', 'The war', SYL, [{id: 'a', title: 'Dictators', unit: 'Unit 3: The Second World War', lessons: [L('l1', 'Italy'), L('l2', 'Germany')], questions: [Q('q1')]}, {id: 'b', title: 'Course of the war', unit: 'Unit 3', lessons: [L('l1', '1939')]}]);
const B = mod('hist-one', 'Nationalism', [{unit: '1. Nationalism', marks: 20, text: 'x', in_module: true}], [{id: 'a', title: 'Early years', submodules: [L('l1', 'Congress')]}, {id: 'z', title: 'Maps', unit: 'Map work', submodules: [L('l1', 'Maps')]}, {id: 'x', title: 'Dictators', unit: '3. The Second World War', submodules: [L('l1', 'Again')]}]);
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({viewport: {width: 1280, height: 900}}), p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  const add = m => p.evaluate(t => __zb.importText(t, 'm.json'), typeof m === 'string' ? m : JSON.stringify(m)), go = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(250); };
  const page = () => p.evaluate(() => [...document.querySelectorAll('#app .unit, #app a.card')].map(e => e.matches('.unit') ? '# ' + [...e.querySelectorAll('.lv, h2, .pill')].map(x => x.textContent.trim()).join(' | ') : e.querySelector('.cnum').textContent + ' ' + e.querySelector('h3').textContent));
  const HI = '#/m/s.isc.xii.history'; A.order = 1; B.order = 2;
  await p.goto('file://' + APP); await p.waitForFunction('window.__zb');
  await add(A); await add(B); await go(HI);
  const hist = ['# Unit 1 | Nationalism | 20 marks', '01 Early years', '# Unit 3 | The Second World War | 12 marks', '02 Dictators', '03 Course of the war', '04 Dictators', '# Map work', '05 Maps'], got = await page();
  ok('two files land under the right units, in syllabus order', JSON.stringify(got) === JSON.stringify(hist), got);
  ok('the counts name the levels', /2 units · 5 chapters · 6 lessons/.test(await p.innerText('.subj-sum')), await p.innerText('.subj-sum'));
  ok('units with no chapters are pointed out', /1 more unit on the syllabus has no chapters/.test(await p.innerText('#app')));
  ok('two chapters with one name say which file they came from', (await p.$$eval('a.card', e => e.map(x => x.innerText).filter(t => /from (The war|Nationalism)/.test(t)).length)) === 2);
  await p.click('a.card:has-text("Course of the war")'); await p.waitForTimeout(200);
  ok('a lesson page names every level above it', /Library.*History.*Unit 3.*Course of the war.*1939/.test(await p.innerText('#crumbs')) && /Chapter 3: Course of the war · Lesson 1 of 1/.test(await p.innerText('#art .kick')), await p.innerText('#crumbs'));
  await p.click('#crumbs a:has-text("Unit 3")'); await p.waitForTimeout(300);
  ok('the unit in the crumbs opens the subject there', await p.evaluate(() => { const r = document.querySelector('#unit-the-second-world-war').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; }));
  await go(HI + '/practice'); await p.click('button.cg:has-text("Second World War")');
  ok('practice can take a whole unit', (await p.$$eval('.chip.on[data-g=ch]', e => e.length)) === 3); await p.click('button.cg:has-text("Second World War")');
  ok('and let go of it', (await p.$$eval('.chip.on[data-g=ch]', e => e.map(x => x.textContent).join())) === 'All');
  await go('#/'); ok('the subject card groups its chapters by unit', (await p.$$eval('.subj-ch .un', e => e.map(x => x.textContent))).join('|') === 'Unit 1 Nationalism|Unit 3 The Second World War|Map work');

  const only = (id, unit) => Object.assign(mod(id, id, [{unit, marks: 5, text: ''}], [{id: 'a', title: 'In ' + id, unit, lessons: [L('l', 'x')]}]), {subject: 'Split'});
  await add(only('late', 'Unit 7: Cold War')); await add(only('early', 'Unit 2: Empire')); await go('#/m/late');
  ok('numbered units sort themselves even when each file lists only its own', (await page()).join() === '# Unit 2 | Empire | 5 marks,01 In early,# Unit 7 | Cold War | 5 marks,02 In late', await page());

  // the real Economics module: made before units, with its own wording in `unit`
  const econ = JSON.parse(read('modules/isc-xii-economics.zbmod.json')), names = c => c.map(x => x.title);
  await add(econ); await go('#/m/isc-xii-economics'); let g = await page();
  ok('Economics falls into its two syllabus units', g.filter(x => x[0] === '#').length === 2 && g.filter(x => x[0] !== '#').map(x => x.slice(3)).join() === names(econ.chapters).join(), g);
  econ.id = 'e2'; econ.subject = 'Economics 2'; econ.chapters.forEach(c => delete c.unit); await add(econ); await go('#/m/e2'); g = await page();
  ok('and still does from the syllabus wording alone', g.filter(x => x[0] === '#').length === 2 && !g.includes('# Other chapters'), g);
  const plain = mod('plain', 'Plain', null, [{id: 'a', title: 'One', submodules: [L('l', 'x')]}, {id: 'b', title: 'Two', submodules: []}]); plain.subject = 'Plain'; await add(plain); await go('#/m/plain');
  ok('a module with no syllabus stays a plain list', (await page()).join() === '01 One,02 Two', await page());
  // SAT keeps its sections and order: `group` is still there for the drills
  const sat = mod('satx', 'SAT', [{unit: 'Algebra', marks: 35, text: ''}, {unit: 'Problem-Solving and Data Analysis', marks: 15, text: ''}], [{id: 'a', title: 'Lin', group: 'Math · Algebra', submodules: [L('l', 'x')]}, {id: 'b', title: 'Ratio', group: 'Math · Problem Solving and Data', submodules: [L('l', 'x')]}, {id: 'c', title: 'Desmos', group: 'Toolkit', submodules: [L('l', 'x')]}]); sat.subject = 'SATX';
  await add(sat); await go('#/m/satx'); g = await page();
  ok('SAT groups become units', g.join() === '# Unit · Math | Algebra | 35 marks,01 Lin,# Unit · Math | Problem-Solving and Data Analysis | 15 marks,02 Ratio,# Toolkit,03 Desmos', g);
  const evil = mod('evil', 'Evil', [{unit: '<img src=x onerror=window.PWN=1>', marks: '"><img src=x onerror=window.PWN=1>', text: ''}], [{id: 'a', title: 'E', unit: '<img src=x onerror=window.PWN=1>', lessons: [L('l', 'x')]}]); evil.subject = 'Evil'; await add(evil);
  for (const h of ['#/', '#/m/evil', '#/m/evil/c/a/l', '#/m/evil/practice', '#/m/evil/syllabus']) await go(h);
  ok('a unit name can\'t put its own HTML in the page', !(await p.evaluate(() => window.PWN)) && !(await p.$('#app img[src=x]')));

  // progress: keyed by module and chapter, wherever the chapter is shown
  await go(HI + '/c/a--hist-one'); const twoA = await p.evaluate(() => { const m = __zb.modules().filter(m => /^hist/.test(m.id)); return m.map(x => x.id); });
  await add({zb: 1, kind: 'zerobloat-backup', modules: [], progress: {attempts: [{id: 't1', mid: 'hist-ww2', cid: 'a', qid: 'q1', sid: 's', ts: 1, kind: 'mcq', score: 1, resp: 0, timeMs: 900}], sessions: [], read: {'hist-ww2/a/l1': 1, 'hist-one/a/l1': 1}, mug: {}, flags: {}}}); await go('#/'); await go(HI);
  const cards = await p.$$eval('a.card', e => e.map(x => x.innerText.replace(/\s+/g, ' ')));
  ok('progress saved before units shows on the right chapters', /Early years.*Read 100%/.test(cards[0]) && /Dictators.*Read 50%.*Qs 1\/1/.test(cards[1]) && /Read 0%/.test(cards[2]) && /Read 0%/.test(cards[3]), [twoA, cards]);
  await p.keyboard.press('/'); await p.fill('#sq', 'second world war'); await p.waitForTimeout(300);
  ok('search finds a unit', /Units[\s\S]*Unit 3: The Second World War/.test(await p.innerText('#sr')), (await p.innerText('#sr')).slice(0, 300)); await p.keyboard.press('Escape');

  // the prompt: levels explained, and the unit names already in use
  await go('#/make'); const next = () => p.click('[data-mk=next]'), pick = (k, v) => p.click(`[data-pick="${k}"][data-v="${v}"]`);
  const readIt = async () => { const w = await p.$('[data-mk=word]'); return w ? w.click() : next(); }; await p.fill('[data-f=subject]', 'History'); await p.fill('[data-f=board]', 'ISC'); await p.fill('[data-f=cls]', 'XII'); for (let i = 0; i < 4; i++) await next(); await pick('how', 'ext'); await readIt(); await pick('ai', 'claude');
  await p.waitForSelector('#mk-prompt', {state: 'attached'}); const pr = await p.inputValue('#mk-prompt');
  ok('the prompt explains the levels', /## Levels\nEvery subject has four levels/.test(pr) && /### The levels/.test(pr) && !/"submodules":/.test(pr));
  ok('and passes on the unit names in use', pr.includes('"Unit 3: The Second World War"') && !pr.includes('"Map work"'));
  ok('no page errors', !errs.length, errs); await b.close();

  // the validator inside the skill
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'levels-')); fs.writeFileSync(path.join(dir, 'v.py'), read('teacher-skill/zerobloat-module/SKILL.md').match(/```python\n(import json, re, sys[\s\S]*?)```/)[1]);
  const run = change => { const m = JSON.parse(read('source/assets/example-demand-supply.zbmod.json')); change(m.chapters[0]); fs.writeFileSync(path.join(dir, 'm.json'), JSON.stringify(m)); const r = spawnSync('python3', ['-I', path.join(dir, 'v.py'), path.join(dir, 'm.json')], {encoding: 'utf8'}); return r.stdout + r.stderr; };
  let r = run(() => {}); ok('the example module passes the validator', /^OK/m.test(r), r);
  r = run(c => { delete c.unit; }); ok('a chapter with no unit is rejected', /no unit/.test(r) && !/^OK/m.test(r), r);
  r = run(c => { c.unit = 'Markets'; }); ok('a unit that isn\'t on the syllabus is rejected', /not a unit name/.test(r), r);
  r = run(c => { c.submodules = c.lessons; delete c.lessons; }); ok('the old field name still passes', /^OK/m.test(r), r);
  fs.rmSync(dir, {recursive: true}); console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
