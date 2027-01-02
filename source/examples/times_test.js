/* How long a module takes: the author's minutes, the estimate when there are none, and where it shows.
   usage: node times_test.js APP.html [SHOTS]      APP: python3 source/build.py APP.html --no-wiki --no-dict --empty */
const {chromium} = require('playwright'), fs = require('fs'), path = require('path');
const APP = path.resolve(process.argv[2]), SHOTS = process.argv[3], root = path.join(__dirname, '../..');
let bad = 0; const ok = (n, v, info = '') => { console.log((v ? 'ok   ' : 'FAIL ') + n, v ? '' : JSON.stringify(info).slice(0, 600)); if (!v) bad++; };
const words = n => Array(n).fill('word').join(' ');
const L = (id, n, minutes, more = []) => ({id, title: 'Lesson ' + id, ...(minutes === undefined ? {} : {minutes}), blocks: [{type: 'md', md: words(n)}, ...more]});
const mod = (subject, lessons) => ({id: subject.toLowerCase(), title: subject, board: 'ISC', class: 'XII', subject, version: '1', chapters: [{id: 'a', title: 'One', lessons, questions: [{id: 'q', stem: 'x', answer: 1, kind: 'numerical', solution: 'x'}]}]});
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({viewport: {width: 1280, height: 900}})).newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  const add = m => p.evaluate(t => __zb.importText(t, 'm.json'), typeof m === 'string' ? m : JSON.stringify(m)), go = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(250); };
  const mins = () => p.$$eval('.side .lmin', e => e.map(x => x.textContent)), eta = s => p.$eval(s + ' .eta', e => [e.innerText.replace(/\s+/g, ' ').replace(/^.*?(\d)/, '$1'), e.title]).catch(() => null);
  await p.goto('file://' + APP); await p.waitForFunction('window.__zb');

  await add(mod('Own', [L('a', 20, 12), L('b', 20, '50 minutes'), L('c', 20, '10-20'), L('d', 20, '1 hour')])); await go('#/m/own/c/a');
  ok('the author\'s minutes are used, also as words or a range', (await mins()).join() === '12 min,50 min,15 min,1 h', await mins());
  await go('#/m/own'); let e = await eta('.subj-sum'); ok('a module adds its lessons up', e && e[0] === '2 h 15 min' && /Set by whoever wrote it/.test(e[1]), e);
  ok('nothing read: no time left shown', !(await p.$('.eta-left')));
  await go('#/m/own/c/a/d'); await p.click('[data-act=read]'); await go('#/m/own'); ok('once a lesson is read, it says what is left', (await p.innerText('.subj-sum .eta-left')) === '1 h 15 min left', await p.innerText('.subj-sum'));
  await go('#/'); ok('the library shows it too', /2 h 15 min/.test(await p.innerText('.subj')) && /1 h 15 min left/.test(await p.innerText('.subj')), await p.innerText('.subj'));

  const silly = [0, -5, 5000, 'soon', null, '', {}, '<img src=x onerror=window.PWN=1>'];
  await add(mod('Guess', [L('s', 180), L('m', 1800), L('x', 360, undefined, [{type: 'predict', stem: 'Why', options: ['a', 'b'], answer: 0}, {type: 'interactive', html: '<p>' + words(5000) + '</p>'}]), ...silly.map((v, i) => L('z' + i, 360, v))])); await go('#/m/guess/c/a'); const g = await mins();
  ok('no minutes: estimated from the words, 180 a minute', g[0] === '1 min' && g[1] === '10 min', g);
  ok('checks and interactives add time, their code doesn\'t', g[2] === '5 min', g);
  ok('a silly number is ignored and estimated', g.slice(3).every(x => x === '2 min') && !(await p.evaluate(() => window.PWN)), g);
  await go('#/m/guess'); e = await eta('.subj-sum'); ok('an estimate says it is one', e && /Estimated by zeroBloat/.test(e[1]), e);

  await add('@module easy | ISC | XII | Easy | Easy\n@chapter C\n@unit U\n@syllabus Supply; demand\n@lesson Supply\n@minutes 14 minutes\n@covers Supply\n@screen S\nText here.\n@lesson Demand\n@covers Demand\n@screen D\nText here.\n@end');
  await go('#/m/easy/c/c'); ok('@minutes works in zeroBloat text and is optional', (await mins()).join() === '14 min,1 min', await mins());
  ok('and isn\'t part of the lesson', !/@minutes|14 minutes/.test(await p.innerText('#art')));
  const econ = JSON.parse(fs.readFileSync(path.join(root, 'modules/isc-xii-economics.zbmod.json'), 'utf8')); await add(econ); await go('#/m/' + econ.id);
  const t = await mins(), total = await eta('.subj-sum'); ok('the real Economics module gets a time', total && /^\d+ h/.test(total[0]), total); await go(`#/m/${econ.id}/c/${econ.chapters[0].id}`); console.log('     Economics:', total && total[0], '| first chapter:', (await mins()).join(', '));
  await add(mod('Cards', [])); await go('#/m/cards'); ok('no lessons: no time', !(await p.$('.eta')));
  if (SHOTS) { const shot = async (h, n) => { await go(h); await p.screenshot({path: path.join(SHOTS, n + '.png')}); };
    await shot('#/', 'home'); await shot('#/m/own', 'own'); await shot('#/m/' + econ.id, 'econ'); await shot(`#/m/${econ.id}/c/${econ.chapters[0].id}`, 'lesson'); await p.setViewportSize({width: 390, height: 800}); await shot('#/', 'home-phone'); await shot('#/m/' + econ.id, 'econ-phone');
    ok('nothing sticks out on a phone', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); }
  ok('no page errors', !errs.length, errs); await b.close(); console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})();
