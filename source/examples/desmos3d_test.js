/* Desmos 3D: the 3D graph tab, plotting from the / menu, the desmos3d block and button, the @desmos3d text format, themes, and a key without 3D.
   usage: node desmos3d_test.js APP.html [SCREENSHOT_DIR]
   APP: python3 source/build.py APP.html --no-wiki --no-dict --desmos calculator.js   (a private build: never share it) */
const {chromium} = require('playwright'), path = require('path');
const [APP, OUT] = [path.resolve(process.argv[2]), process.argv[3]];
let bad = 0; const ok = (n, v, info = '') => { console.log((v ? 'ok   ' : 'FAIL ') + n, v ? '' : JSON.stringify(info).slice(0, 700)); if (!v) bad++; };
const SPEC = {range: 5, expressions: [{latex: 'x+2y+2z=k', color: '#7aa7ff'}, {latex: 'k=6', sliderBounds: {min: 0, max: 10, step: 1}}, {latex: '(1,0,1)+t(1,1,1)', parametricDomain: {min: -5, max: 5}}, 'vector((0,0,0),(1,2,2))', 'M=(1.6,0.6,1.6)']};
(async () => {
  const b = await chromium.launch({args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
  const open = async (size = {width: 1280, height: 900}) => { const cx = await b.newContext({viewport: size, deviceScaleFactor: OUT ? 2 : 1}), p = await cx.newPage(); p.errs = []; p.gl = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => { if (/Too many active WebGL|CONTEXT_LOST/.test(m.text())) p.gl.push(m.text()); }); p.setDefaultTimeout(15000);
    await p.goto('file://' + APP); await p.waitForFunction(() => window.__zb && !/^Loading/.test(document.getElementById('app').innerText)); 
    await p.evaluate(async () => { await Dz.load(); const F = Desmos.Calculator3D; window.C3 = []; Desmos.Calculator3D = function(...a){ const c = F.apply(Desmos, a); C3.push(c); return c; }; });
    p.info = () => p.evaluate(() => { const c = C3.filter(c => !c._destroyed).pop(); return c && {ex: c.getState().expressions.list, an: c.expressionAnalysis, g: c.getState().graph}; });
    p.host = h => p.evaluate(h => { let e = document.getElementById('tb'); if (!e) { e = document.createElement('div'); e.id = 'tb'; e.style.cssText = 'padding:20px;max-width:820px;margin:auto'; document.getElementById('app').prepend(e); } e.innerHTML = ''; h.forEach(x => e.append(Dz.render(x))); }, h);
    p.shot = n => OUT ? p.screenshot({path: path.join(OUT, n + '.png')}) : null; return p; };
  const clean = i => i && Object.values(i.an).every(x => !x.isError);
  const PARTS = {async panel(){
  let i; const p = await open();
  // the tab, and what the / menu offers
  await p.evaluate(() => __zb.openPanel('search')); await p.waitForSelector('.zpanel input');
  const offer = async q => { await p.fill('.zpanel input', q); await p.waitForTimeout(300); return p.evaluate(() => (document.querySelector('.zpanel .qplot b, .zpanel .qcalc b') || {innerText: ''}).innerText); };
  for (const [q, want] of [['z = x^2 - y^2', '3D'], ['x + 2y + 3z = 6', '3D'], ['z=xy', '3D'], ['x^2+y^2+z^2=9', '3D'], ['x^2 + y^2', '3D'], ['(1, 2, 3)', '3D'], ['z = sin(x)*cos(y)', '3D'], ['y = x^2 - 3x', 'Desmos'], ['x^2+y^2=25', 'Desmos'], ['2x+3', 'Desmos'], ['4+5*2', '= 14'], ['size of a zone', ''], ['x-ray + zinc', '']]) {
    const t = await offer(q); ok(`/ menu: ${q} -> ${want || 'nothing'}`, want === 'Desmos' ? /Desmos/.test(t) && !/3D/.test(t) : want ? t.includes(want) : !t, t); }
  await offer('z = xy/2'); await p.click('.zpanel .qplot'); await p.waitForSelector('.zpanel[data-tab=graph3d] .dcg-container'); await p.waitForTimeout(1200);
  i = await p.info(); ok('Enter plots it on the 3D graph', clean(i) && /x\\cdot y/.test(JSON.stringify(i.ex).replace(/\\\\/g, '\\')), i); await p.shot('panel');
  await p.evaluate(() => Dz.plot3('z=3')); await p.waitForTimeout(500); i = await p.info(); ok('a second one joins it', i.ex.filter(x => x.latex).length === 2 && new Set(i.ex.filter(x => x.latex).map(x => x.color)).size === 2, i.ex);
  const px = async sel => { const buf = await (await p.$(sel)).screenshot(); return p.evaluate(async u => { const im = new Image(); im.src = 'data:image/png;base64,' + u; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return [...x.getImageData(im.width - 6, im.height - 48, 1, 1).data].slice(0, 3); }, buf.toString('base64')); };
  for (const th of ['light', 'dark']) {
    await p.evaluate(m => { if ((document.documentElement.classList.contains('light') ? 'light' : 'dark') !== m) ZBT.toggleMode(); }, th); await p.waitForTimeout(900);
    const got = await px('.zpanel .dz-big'), want = await p.evaluate(() => { const v = getComputedStyle(document.documentElement).getPropertyValue('--card').trim(), d = document.createElement('i'); d.style.color = v; document.body.append(d); const m = getComputedStyle(d).color.match(/\d+/g).map(Number).slice(0, 3); d.remove(); return m; });
    ok(`the 3D box wears the ${th} theme`, got.every((v, k) => Math.abs(v - want[k]) < 8), {got, want}); i = await p.info(); ok('and the graph survives the change', i.ex.filter(x => x.latex).length === 2, i.ex); await p.shot('panel-' + th); }
  await p.evaluate(() => __zb.openPanel('graph')); ok('2D graph still opens', await p.waitForSelector('.zpanel[data-tab=graph] .dcg-container').then(() => true));
  ok('no page errors (panel)', !p.errs.length, p.errs); await p.context().close();
  }, async lesson(){
  let i; const p = await open(); await p.host([{type: 'md', md: 'Put the line into the plane.', desmos3d: {button: 'See where they meet', ...SPEC}}]);
  ok('the button is there, closed', await p.$eval('#tb .xbtn', x => x.textContent + x.getAttribute('aria-expanded')) === 'See where they meetfalse'); await p.click('#tb .xbtn'); await p.waitForSelector('#tb .dcg-container'); await p.waitForTimeout(1500);
  i = await p.info(); ok('it draws a plane, line, vector, point and slider with no errors', clean(i) && i.ex.length === 5, i); ok('slider and line ends arrive', i.ex[1].slider.max === '10' || JSON.stringify(i.ex[1].slider).includes('hardMax'), i.ex[1]); ok('the line runs -5 to 5', i.ex[2].parametricDomain.min === '-5', i.ex[2]); await p.shot('button');
  ok('range sets the box', i.g.viewport.zmin === -5 && i.g.viewport.xmax === 5, i.g);
  await p.host([{type: 'desmos3d', title: 'A saddle', bounds: {x: [0, 4], y: [-1, 1], z: [0, 8]}, expressions: ['z=x^2-y^2', '\\left(u,v,uv\\right)', 'n=(1,2,1)', 'm=(0,1,1)', 'n\\times m', '\\sqrt{x^2+y^2}=z', 'z=sin(x)cos(y)']}]); await p.waitForSelector('#tb .dcg-container'); await p.waitForTimeout(1500);
  i = await p.info(); ok('a block with surfaces and a cross product has no errors', clean(i), i); ok('bounds set each axis', i.g.viewport.zmax === 8 && i.g.viewport.ymin === -1, i.g);
  await p.click('#tb [data-dz=big]'); ok('Open in the big 3D graph', await p.waitForSelector('.zpanel[data-tab=graph3d] .dcg-container').then(() => true)); await p.evaluate(() => __zb.closePanel('all')).catch(() => {});
  // twenty in one lesson: only the ones near the screen are alive, and an edit survives scrolling away
  await p.host(Array.from({length: 20}, (_, k) => ({type: 'desmos3d', title: 'Graph ' + k, expressions: ['z=xy+' + k]}))); await p.waitForSelector('#tb .dcg-container'); await p.waitForTimeout(800);
  await p.evaluate(() => C3.find(c => !c._destroyed && JSON.stringify(c.getState()).includes('xy+0')).setExpression({id: 'mine', latex: 'z=7'}));
  let most = 0; for (let k = 0; k < 20; k++) { await p.evaluate(k => document.querySelectorAll('#tb .dzb')[k].scrollIntoView(), k); await p.waitForTimeout(180); most = Math.max(most, await p.evaluate(() => document.querySelectorAll('#tb .dcg-container').length)); }
  ok('few are alive at once, and none lose their picture', most > 0 && most < 7 && !p.gl.length, {most, gl: p.gl.slice(0, 2)});
  await p.evaluate(() => document.querySelectorAll('#tb .dzb')[0].scrollIntoView()); ok('an edit survives scrolling away', await p.waitForFunction(() => C3.some(c => !c._destroyed && JSON.stringify(c.getState()).includes('z=7'))).then(() => true, () => false));
  await p.evaluate(() => { document.getElementById('tb').remove(); location.hash = '#/library'; }); ok('leaving the lesson frees them', await p.waitForFunction(() => C3.every(c => c._destroyed || !c._zb3)).then(() => true, () => false)); ok('no page errors (lesson)', !p.errs.length, p.errs);
  }, async text(){
  let p = await open();
  // the text format Gemini and ChatGPT use, and a module from a stranger
  const E = await p.evaluate(() => { const t = '@module t | ISC | XII | Mathematics\n@chapter Planes\n@lesson Meet\n@text\nPut the line in.\n@desmos3d A line meets a plane\nbutton: See it in Desmos 3D\nrange: 5\nx+2y+2z=k\n(1,0,1)+t(1,1,1) | -5 to 5\nvector((0,0,0),(1,2,2))\nk=6 | 0 to 10\n@predict What next?\n[x] a => y\n[ ] b => n\n@desmos3d A saddle\n- `z=x^2-y^2`\n@q 1\nWhere?\n[x] a => y\n[ ] b => n\n@desmos3d Look\nbutton: Look\nM=(1,2,3)\n@why Because.\n@end'; return Dz.parse(t); }).catch(e => ({err: e.message}));
  if (E.err) ok('parseEasy', false, E); else { const M = E.module || E.m || E.data || E, c = M.chapters[0], B = c.lessons[0].blocks; const d = B[0].desmos3d;
    ok('@desmos3d with a button joins the item above', d && d.button === 'See it in Desmos 3D' && d.range === 5 && d.expressions.length === 4 && d.expressions[1].parametricDomain.min === -5 && d.expressions[3].sliderBounds.max === 10, d); ok('without one it is a block', B[2] && B[2].type === 'desmos3d' && B[2].expressions[0] === 'z=x^2-y^2', B); ok('and it works on a question', c.questions[0].desmos3d && c.questions[0].desmos3d.expressions[0] === 'M=(1,2,3)' && c.questions[0].solution === 'Because.', c.questions); }
  const evil = await p.evaluate(() => { const m = __zb.safeModule({chapters: [{lessons: [{blocks: [{type: 'desmos3d', title: '<img src=x onerror=boom()>', button: '<b>', expressions: ['<img src=x onerror="window.pwn=1">', {latex: 'z<4', label: '<svg onload=window.pwn=1>', showLabel: true}]}]}]}]}).chapters[0].lessons[0].blocks[0]; const e = Dz.render(m); document.body.append(e); return {lt: m.expressions[1].latex, n: e.querySelectorAll('img').length}; }); await p.waitForTimeout(1200);
  ok('a stranger\'s module can\'t put HTML in it', evil.lt === 'z<4' && !evil.n && !await p.evaluate(() => window.pwn), evil); await p.context().close();
  // a key without 3D
  p = await open(); await p.evaluate(() => { Desmos.enabledFeatures = Object.assign({}, Desmos.enabledFeatures, {Calculator3D: false}); }).catch(() => {}); await p.evaluate(() => { if (Dz.has3d()) { const d = Desmos; window.Desmos = Object.assign({}, d, {Calculator3D: undefined}); } });
  await p.host([{type: 'desmos3d', title: 'A saddle', expressions: ['z=x^2-y^2']}]); await p.waitForTimeout(400); const t = await p.innerText('#tb'); ok('a key without 3D says so and lists the equations', /can't draw in 3D/.test(t) && !/Set up Desmos/.test(t), t); await p.evaluate(() => __zb.openPanel('graph3d')); await p.waitForTimeout(400); ok('the tab says so too', /can't draw in 3D/.test(await p.innerText('.zpanel .pb')));
  // narrow panels keep every tab
  await p.context().close(); p = await open({width: 390, height: 800}); await p.evaluate(() => __zb.openPanel('graph3d')); await p.waitForTimeout(1500); const cut = await p.evaluate(() => { const r = document.querySelector('.zpanel .ptabs').getBoundingClientRect(); return [...document.querySelectorAll('.zpanel .ptab')].filter(x => { const q = x.getBoundingClientRect(); return q.left < r.left - 1 || q.right > r.right + 1 || q.width < 24; }).length; }); ok('every tab fits on a phone', cut === 0, cut); await p.shot('phone'); ok('no page errors (phone)', !p.errs.length, p.errs);
  }};
  await Promise.all(Object.entries(PARTS).map(([n, f]) => f().catch(e => ok(n, false, e.message))));
  await b.close(); console.log(bad ? bad + ' FAILED' : 'PASS'); process.exit(bad ? 1 : 0);
})();
