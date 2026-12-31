/* What an AI hands back: the short prompt, parts as files or copied text, the plan and reminder messages, and JSON with mistakes in it.
   usage: node easy_test.js APP.html      APP: python3 source/build.py APP.html --no-wiki --no-dict      SHOTS=dir saves screenshots */
const {chromium} = require('playwright'), path = require('path'), fs = require('fs');
const APP = path.resolve(process.argv[2]), root = path.join(__dirname, '../..'), F = '```';
let bad = 0; const ok = (n, v, info = '') => { console.log((v ? 'ok   ' : 'FAIL ') + n, v ? '' : (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 700)); if (!v) bad++; };
(async () => {
  const b = await chromium.launch(), c = await b.newContext({viewport: {width: 1200, height: 1000}}), p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.setDefaultTimeout(6000);
  await c.grantPermissions(['clipboard-read', 'clipboard-write']);
  await p.goto('file://' + APP + '#/make'); await p.waitForFunction('window.__zb');
  const next = () => p.click('[data-mk=next]'), pick = (k, v) => p.click(`[data-pick="${k}"][data-v="${v}"]`), clip = () => p.evaluate(() => navigator.clipboard.readText());
  const read = async () => { const w = await p.$('[data-mk=word]'); return w ? w.click() : next(); };
  await p.fill('[data-f=subject]', 'Economics'); await p.fill('[data-f=board]', 'ISC'); await p.fill('[data-f=cls]', 'XII'); await next(); await p.click('[data-more=files] summary');
  await p.check('[data-mat=other]'); await p.fill('[data-f=docs]', 'an IGCSE workbook'); for (const m of ['syllabus', 'papers']) await p.check(`[data-mat=${m}]`); await next(); await next(); await p.fill('[data-f=syl]', 'Laws of Returns: meaning only'); await p.click('[data-more=depth] summary'); await pick('goal', 'pass'); await next();
  ok('two ways to make it without an AI Studio link', await p.$$eval('[data-pick=how]', b => b.map(x => x.dataset.v).join()) === 'ext,here'); await pick('how', 'ext'); ok('nothing to press until the paragraph is read', !await p.isVisible('[data-mk=next]')); await read(); await pick('ai', 'claude'); const full = await p.inputValue('#mk-prompt');
  ok('Claude keeps the full instructions', full.includes('### Rule zero') && full.length > 50000, full.length);
  ok('both prompts take documents from any publisher', /How to use my files, whoever wrote/.test(full) && /an IGCSE workbook/.test(full) && full.includes('<syllabus>\nLaws of Returns: meaning only\n</syllabus>'));
  const P = {}; for (const ai of ['chatgpt', 'other', 'gemini']) { await pick('ai', ai); P[ai] = await p.inputValue('#mk-prompt'); }
  ok('Gemini and ChatGPT get the same short prompt', P.gemini === P.chatgpt && P.gemini.length < 18500, P.gemini.length); console.log('     short prompt:', P.gemini.length, 'characters, full:', full.length);
  ok('it asks for parts as .txt files, with the chat as the way out', !/zbmod\.json|validator/i.test(P.gemini) && /isc-xii-economics\.partN\.txt/.test(P.gemini) && /If you cannot make a file/.test(P.gemini) && /When I say "next"/.test(P.gemini));
  ok('it keeps the syllabus rule and the documents', /Only the syllabus/.test(P.gemini) && /They are sources, not the syllabus/.test(P.gemini) && /# The official syllabus\nLaws of Returns/.test(P.gemini));
  const paste = async t => { await p.evaluate(t => navigator.clipboard.writeText(t), t); await p.click('[data-mk=clip]'); await p.waitForTimeout(200); };
  const files = async L => { const [ch] = await Promise.all([p.waitForEvent('filechooser'), p.click('[data-mk=file]')]); await ch.setFiles(L.map(([name, t]) => ({name, mimeType: 'text/plain', buffer: Buffer.from(t)}))); await p.waitForTimeout(300); };
  const lost = () => p.evaluate(() => document.querySelectorAll('.mk-how details').forEach(d => { d.open = true; }));
  const H = '@module isc-xii-economics | ISC | XII | Economics\n';
  // the plan, with chat around it
  await paste(`Sure! Here is the plan.\n\n${F}text\n${H}@units\nUnit 1: Demand | 12\nUnit 2: Production | 20\n@chapter Laws of Returns\n@unit Production\n@marks 6\n@syllabus Returns to a factor: total, average and marginal product; returns to scale (meaning only)\n@planned\n- Why does extra labour stop helping?\n- Returns to scale\n@end\n${F}\nSay next when you are ready!`);
  ok('the plan is kept, and nothing is imported yet', /0 of 2 lessons and 0 of about 20 questions/.test(await p.textContent('.mk-how')) && await p.evaluate(() => !__zb.modules().some(m => m.id === 'isc-xii-economics')), await p.textContent('.mk-how'));
  await lost(); await p.click('[data-mk=nextmsg]'); let m = await clip();
  ok('the reminder names the part and the lessons, and carries the syllabus and format', /"Why does extra labour stop helping\?"/.test(m) && /returns to scale \(meaning only\)/.test(m) && /@module isc-xii-economics \| ISC/.test(m) && /isc-xii-economics\.part2\.txt/.test(m) && m.length < 5000, m);
  // the example inside the prompt has to be readable by the app: it is what the AI copies
  const ex = [...P.gemini.matchAll(/```text\n(@module[\s\S]*?)```/g)].map(x => x[1]);
  await files([['isc-xii-economics.part2.txt', ex[0].replace('exact words copied from this chapter\'s syllabus', 'Returns to a factor')]]);
  const mod = () => p.evaluate(() => JSON.parse(JSON.stringify(__zb.modules().find(m => m.id === 'isc-xii-economics') || null)));
  let M = await mod(), L = M && M.chapters[0].submodules[0], T = L ? L.blocks.map(x => x.type).join(' ') : '';
  ok('every item in the prompt\'s example lesson is read', T === 'screen md predict plot callout callout callout table steps faded cloze sort basis chain anatomy mcq', T);
  ok('with no complaints', !(await p.$('.mk-prob')), await p.textContent('#mk-pasted'));
  const pr = L.blocks[2]; ok('the right option keeps its reason through the shuffle', pr.options[pr.answer] === 'It rises by less than before' && /right/.test(pr.feedback[pr.answer]) && /full reason/.test(pr.reveal), pr);
  ok('LaTeX comes through untouched', L.blocks.some(x => x.md === '$MP = \\frac{\\Delta TP}{\\Delta L}$'), L.blocks);
  ok('unit and marks come from the plan', M.chapters[0].unit === 'Unit 2: Production' && M.chapters[0].marks === 6 && M.syllabus[1].in_module === true && !M.syllabus[0].in_module, M.syllabus);
  await p.evaluate(() => { location.hash = '#/make'; });
  await paste(ex[1]); M = await mod(); const Q = M.chapters[0].questions;
  ok('questions and cards join the same chapter', M.chapters.length === 1 && M.chapters[0].submodules.length === 1 && Q.map(q => q.kind).sort().join() === 'long,mcq,numerical' && M.chapters[0].mug.length === 1 && M.glossary[0].aliases[0] === 'MP', M);
  ok('questions get what the app needs', Q.every(q => q.id && q.source && q.concept_tags.length && q.expected_latency_ms > 0 && q.solution) && Q.find(q => q.kind === 'numerical').answer === 55 && Q.find(q => q.kind === 'numerical').unit === 'kg', Q);
  await paste(ex[1]); ok('pasting the same piece twice adds nothing', (await mod()).chapters[0].questions.length === 3);
  // a poor reply: no code block, no @chapter, escaped brackets, one bad item, off-syllabus covers, cut off
  await paste(`${H}@lesson Returns to scale\n@covers price elasticity\n@screen Double everything?\nText.\n@mcq Which one?\n\\[x\\] A) This => yes\n\\[ \\] B) That => no\n@predict No right one\n[ ] a\n[ ] b`);
  M = await mod(); const said = await p.textContent('#mk-pasted');
  ok('a messy reply still lands in the right chapter', M.chapters.length === 1 && M.chapters[0].submodules[1].blocks.map(x => x.type).join() === 'screen,md,mcq' && M.chapters[0].submodules[1].blocks[2].options.includes('This'), M.chapters.map(c => c.title));
  ok('and the page says what was wrong', /exactly one right option/.test(said) && /not in the chapter's syllabus/.test(said) && /no @end line/.test(said), said);
  await p.click('[data-mk=fix]'); m = await clip(); ok('the fix message says it to the AI', /exactly one right option/.test(m) && /@module isc-xii-economics/.test(m), m);
  if (process.env.SHOTS) { await p.locator('.mk-how').screenshot({path: path.join(process.env.SHOTS, 'loop.png')}); await p.setViewportSize({width: 390, height: 844}); await p.locator('.mk-how').screenshot({path: path.join(process.env.SHOTS, 'loop-phone.png')}); await p.setViewportSize({width: 1200, height: 1000}); }
  const again = await p.inputValue('#mk-prompt'); ok('a fresh chat picks up where the last one stopped', /Now make part \d/.test(again) && /Write 17 @q questions\. 3 are done/.test(again) && /lessons done \(3 questions done\)/.test(again) && again.includes('isc-xii-economics |'), again.slice(-900));
  await lost(); await p.click('[data-mk=skip]'); ok('a part can be skipped', /Your module is finished/.test(await p.textContent('.mk-how')), await p.textContent('.mk-how'));
  await files([['part.pdf', 'x']]); ok('a PDF gets a clear answer', /wrong kind of file/.test(await p.textContent('#mk-pasted')));
  await paste(await p.inputValue('#mk-prompt')); ok('copying the prompt back in is caught', /That's the prompt/.test(await p.evaluate(() => document.body.innerText)));
  await lost(); await p.fill('#mk-paste', 'hello'); await p.click('[data-mk=paste]'); await p.waitForTimeout(150); ok('pasting by hand still works, and keeps what it could not read', /couldn't read/.test(await p.textContent('#mk-pasted')) && await p.inputValue('#mk-paste') === 'hello');
  await p.reload(); await p.waitForFunction('window.__zb'); ok('it all survives a reload', (await mod()).chapters[0].submodules.length === 2);
  await p.evaluate(() => { location.hash = '#/m/isc-xii-economics/c/laws-of-returns/why-does-extra-labour-stop-helping'; }); await p.waitForTimeout(400);
  ok('the lesson opens', /What happens when you keep hiring cooks/.test(await p.textContent('#app')) , (await p.textContent('#app')).slice(0, 300));
  if (process.env.SHOTS) await p.screenshot({path: path.join(process.env.SHOTS, 'lesson.png')});

  // code, 3D and HTML items
  const imp = t => p.evaluate(t => __zb.importText(t, 'x.txt'), t), get = id => p.evaluate(id => JSON.parse(JSON.stringify(__zb.modules().find(m => m.id === id) || null)), id);
  let r = await imp(`${F}text\n@module cs | ISC | XII | Computer Science\n@chapter Loops\n@lesson Adding up\n@run python Sum\ntask: Fix it.\n${F}python\n@staticmethod\ndef f(x):\n    return 0\n${F}\n@tests\n5 => 120\n@solution\ndef f(x):\n    return 1\n@mcq ok?\n[x] y\n[ ] n\n@why Because.\n@interactive Play\n<style>\n@media (max-width: 9px) { p { color: red } }\n</style><p>hi</p>\n@json\n{"type":"scene3d","objects":[{"type":"point","at":[1,2,3],}]}\n@end\n${F}`);
  let C = await get('cs'), B = C.chapters[0].submodules[0].blocks;
  ok('programs, HTML and 3D scenes are read', B.map(x => x.type).join() === 'run,mcq,interactive,scene3d' && B[0].code.startsWith('@staticmethod\ndef f(x):\n    return 0') && B[0].tests[0].expect === '120' && B[0].solution.endsWith('return 1') && B[1].solution === 'Because.' && /@media/.test(B[2].html) && B[3].objects[0].at[2] === 3, B);
  r = await imp('@module tr | ISC | XII | Computer Science\n@chapter Loops\n@lesson Adding\n@text Watch it.\n@trace python Watch it run\ninput: 5\n@staticmethod\ndef f(): pass\nn = int(input())\n@q 1\nWhat is printed?\n[x] 1\n[ ] 2\n@why One.\n@trace java\nvoid main() { }\n@end'); C = await get('tr'); B = C.chapters[0].submodules[0].blocks; let tq = C.chapters[0].questions[0];
  ok('step-through buttons land on the item or question above', B.length === 1 && B[0].trace.button === 'Watch it run' && B[0].trace.input === '5' && B[0].trace.code === '@staticmethod\ndef f(): pass\nn = int(input())' && tq.trace.lang === 'java' && tq.trace.code === 'void main() { }', [B, tq]);
  r = await imp('@chapter X\n@lesson Y\ntext'); ok('text with no @module line is refused', !r.ok);
  r = await imp('@module hi | CBSE | X | Hindi\n@chapter संधि\n@lesson स्वर संधि\n@text नमस्ते\n@lesson व्यंजन संधि\n@text नमस्ते\n@end'); C = await get('hi'); ok('Hindi names keep separate lessons', C.chapters[0].submodules.length === 2, C);

  // two parts picked together, in the wrong order
  await p.evaluate(() => { location.hash = '#/make'; }); await p.waitForTimeout(200); await p.click('[data-go="0"]'); await p.fill('[data-f=subject]', 'Geography'); for (let i = 0; i < 6; i++) if (await p.$('[data-mk=next]')) await next(); await p.waitForSelector('[data-mk=file]');
  const G = '@module isc-xii-geography | ISC | XII | Geography\n';
  await files([['isc-xii-geography.part10.txt', G + '@chapter Rivers\n@lesson Deltas\n@covers deltas\n@text d\n@end'], ['isc-xii-geography.part2.txt', G + '@units\nUnit 1: Water | 10\n@chapter Rivers\n@unit Water\n@syllabus Meanders and deltas\n@planned\n- Meanders\n- Deltas\n@chapter Rivers\n@lesson Meanders\n@covers Meanders\n@text m\n@end']]);
  C = await get('isc-xii-geography'); ok('several parts at once join in order, and part 1 can hold the plan and lessons', C && C.chapters.length === 1 && C.chapters[0].submodules.map(x => x.title).join() === 'Meanders,Deltas' && C.chapters[0].unit === 'Unit 1: Water' && /2 parts added/.test(await p.textContent('#mk-pasted')), C);

  // JSON with mistakes
  const J = (id, extra = '') => `{"id":"${id}","board":"B","class":"X","subject":"${id}","title":"T","chapters":[{"id":"c","title":"C","lessons":[{"id":"l","title":"L","blocks":[${extra}]}],"questions":[`;
  r = await imp(`Here is [part 1]:\n${F}json\n${J('j1', `{"type":"md","md":"He said "hello" to me, and $\\Delta x \\times \\frac{a}{b}$",},`)}{"id":"q1","kind":"mcq","stem":"S","options":["one","two",],"answer":"B","solution":"x"} {'id':'q2','stem':'It's fine','answer':3,"kind":"numerical",},]}]}\n${F}\nSay next.`);
  C = await get('j1'); ok('chat, trailing commas, loose quotes and LaTeX are fixed', r.ok && C.chapters[0].submodules[0].blocks[0].md === 'He said "hello" to me, and $\\Delta x \\times \\frac{a}{b}$' && C.chapters[0].questions.length === 2 && C.chapters[0].questions[1].stem === "It's fine", C);
  ok('an answer given as a letter becomes the right option', C.chapters[0].questions[0].options[C.chapters[0].questions[0].answer] === 'two', C.chapters[0].questions[0]);
  r = await imp(J('j2') + '{"id":"q1","stem":"S","answer":1,"kind":"numerical","solution":"x"},{"id":"q2","stem":"cut o'); C = await get('j2');
  ok('a reply that stops half way keeps what was finished', r.ok && r.cut && C.chapters[0].questions.length === 1 && C.chapters[0].submodules.length === 1 && /stopped in the middle/.test(r.problems[0]), [r, C]);
  r = await imp(`${F}json\n${J('j3')}]}],"part":1}\n${F}\nand\n${F}json\n${J('j3').replace('"id":"c"', '"id":"d"')}]}],"part":2}\n${F}`); C = await get('j3'); ok('two parts in one paste are joined', C && C.chapters.length === 2, C);
  const good = fs.readFileSync(path.join(root, 'source/assets/example-demand-supply.zbmod.json'), 'utf8'), n = JSON.parse(good); await imp(good); C = await get(n.id);
  ok('a good file comes in as before', C.chapters[0].submodules[0].blocks.length === n.chapters[0].lessons[0].blocks.length && C.chapters[0].submodules[0].blocks.find(x => x.type === 'interactive').html === n.chapters[0].lessons[0].blocks.find(x => x.type === 'interactive').html);
  const before = (await p.evaluate(() => __zb.modules().length)); r = await imp('milk, eggs, [bread]'); await imp('{"progress":{"attempts":[{"a":1}'); ok('a shopping list or a damaged backup changes nothing', !r.ok && before === await p.evaluate(() => __zb.modules().length));
  await imp(`${H.replace('isc-xii-economics', 'evil')}@chapter <img src=x onerror=window.__x=1>\n@lesson "><script>window.__x=1</script>\n@screen <img src=x onerror=window.__x=1>\n<img src=x onerror=window.__x=1>\n@end`); await p.evaluate(() => { location.hash = '#/m/evil'; }); await p.waitForTimeout(300); ok('text can\'t put a script in the page', !(await p.evaluate(() => window.__x)));
  ok('no page errors', !errs.length, errs); await b.close();
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})();
