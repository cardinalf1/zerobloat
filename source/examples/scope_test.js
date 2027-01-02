/* The syllabus-only rule: in the prompt that Make a module writes, and in the skill's validator.
   usage: node scope_test.js APP.html      APP: python3 source/build.py APP.html --no-wiki --no-dict */
const {chromium} = require('playwright'), {spawnSync} = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const APP = path.resolve(process.argv[2]), root = path.join(__dirname, '../..');
let bad = 0; const ok = (n, v, info = '') => { console.log((v ? 'ok   ' : 'FAIL ') + n, v ? '' : String(info).slice(0, 400)); if (!v) bad++; };
(async () => {
  const b = await chromium.launch(), p = await b.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + APP + '#/make'); await p.waitForFunction('window.__zb');
  const next = () => p.click('[data-mk=next]'), pick = (k, v) => p.click(`[data-pick="${k}"][data-v="${v}"]`);
  const read = async () => { const w = await p.$('[data-mk=word]'); return w ? w.click() : next(); };
  await p.fill('[data-f=subject]', 'History'); await p.fill('[data-f=board]', 'ISC'); await p.fill('[data-f=cls]', 'XII'); await p.fill('[data-f=chapters]', 'The Second World War'); await next();
  await p.click('[data-more=files] summary'); for (const m of ['syllabus', 'papers']) await p.check(`[data-mat=${m}]`); await next(); ok('sixteen styles and one of your own', await p.$$eval('[data-pick=style]', b => b.length) === 17); await next();
  await p.fill('[data-f=extra]', 'use football'); await p.click('[data-more=depth] summary'); await pick('goal', 'top'); await p.fill('[data-f=weak]', 'dates');
  const prompt = async ai => { await pick('ai', ai); await p.waitForSelector('#mk-prompt', {state: 'attached'}); return p.inputValue('#mk-prompt'); };
  await next(); await pick('how', 'ext'); await read();
  const one = await prompt('claude'), rule = one.indexOf('## Only the syllabus'), at = one.indexOf('### Rule zero');
  ok('the prompt has the rule near the top', rule > 0 && rule < one.indexOf('## Research first'), rule);
  ok('the instructions inside it have rule zero before the numbered rules', at > rule && at < one.indexOf('1. **If it can be a curve'), at);
  ok('it says to delete what the sources add', /delete everything else they contain/.test(one) && /Scope pass \(delete\)/.test(one));
  ok('full marks no longer means everything', !/Everything, plus/.test(one) && /Every syllabus point in full depth/.test(one));
  ok('it never works from a remembered syllabus', /Do not write one from memory/.test(one) && !/carry on with my attachments and what you know/.test(one));
  await p.click('[data-go="1"]'); if (!await p.isVisible('[data-mat=syllabus]')) await p.click('[data-more=files] summary'); for (const m of ['syllabus', 'papers']) await p.uncheck(`[data-mat=${m}]`); for (let i = 0; i < 4; i++) if (await p.$('[data-mk=next]')) await next();
  const none = await prompt('chatgpt');
  ok('with nothing attached it looks the syllabus up', /find the current official ISC XII History syllabus/.test(none) && /Do not write one from memory/.test(none));
  // every style reaches both prompts, and only Explorer mode may leave the syllabus
  const ST = await p.evaluate(() => { const {STYLES, mkPrompt, mkEasyPrompt, MK} = __zb.mk; return Object.entries({...STYLES, own: null}).map(([k, v]) => { const a = {...MK.a, style: k, ownStyle: k === 'own' ? 'Like a football coach at half-time' : ''}, t = v ? v.r : 'football coach at half-time', P = [mkPrompt(a), mkEasyPrompt(a)]; return {k, all: P.every(x => x.includes(t) && x.includes('absolutely no bullshit') && x.includes('Follow it strictly')), extra: P.every(x => x.includes('Explorer mode is the one exception to "only')), len: P[1].length}; }); });
  ok('every style is in the prompt for Claude and in the short one', ST.length === 17 && ST.every(x => x.all), ST.filter(x => !x.all)); ok('only Explorer mode may leave the syllabus', ST.filter(x => x.extra).map(x => x.k).join() === 'explorer', ST); ok('the short prompt stays short in every style', ST.every(x => x.len < 18500), ST.map(x => x.len));
  ok('no page errors', !errs.length, errs); await b.close();

  // the validator inside the skill
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-')), skill = fs.readFileSync(path.join(root, 'teacher-skill/zerobloat-module/SKILL.md'), 'utf8');
  fs.writeFileSync(path.join(dir, 'v.py'), skill.match(/```python\n(import json, re, sys[\s\S]*?)```/)[1]);
  const run = change => { const m = JSON.parse(fs.readFileSync(path.join(root, 'source/assets/example-demand-supply.zbmod.json'), 'utf8')); change(m.chapters[0]); fs.writeFileSync(path.join(dir, 'm.json'), JSON.stringify(m)); const r = spawnSync('python3', ['-I', path.join(dir, 'v.py'), path.join(dir, 'm.json')], {encoding: 'utf8'}); return r.stdout + r.stderr; };
  let r = run(() => {}); ok('the example module passes', /^OK/m.test(r) && !/line taught/.test(r), r);
  r = run(c => { c.lessons[0].covers = 'Price elasticity of demand'; }); ok('a lesson from outside the syllabus is rejected', /not in the chapter syllabus word for word/.test(r) && !/^OK/m.test(r), r);
  r = run(c => { delete c.lessons[0].covers; }); ok('a lesson that names no syllabus words is rejected', /no covers/.test(r), r);
  r = run(c => { c.lessons[0].covers = 'Meaning of equilibrium'; }); ok('an untaught syllabus line is pointed out', /line taught\? eq \| effect of shifts/.test(r) && /^OK/m.test(r), r);
  r = run(c => { c.syllabus = '**Meaning** of equilibrium;\n- effect of shifts in demand and supply on equilibrium price and quantity'; }); ok('markdown and line breaks do not matter', /^OK/m.test(r) && !/line taught/.test(r), r);
  fs.rmSync(dir, {recursive: true}); console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})();
