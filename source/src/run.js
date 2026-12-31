/* ---------- code that runs in a lesson: Python and Java ----------
   Code from a module or a student is never trusted. It runs in a Web Worker (src/runbox.js) inside a hidden frame that is sandboxed with no
   origin and has its own security policy: no network, no storage, no page, no account. The app only ever gets text back from it.
   Anything that runs too long, prints too much or is stopped has its whole frame thrown away, which works even on an endless loop.
   Engines (6 MB for Python, 4 MB for Java) are fetched the first time someone presses Run, checked against the hash built into the app
   and kept in this browser. build.py --run puts them inside the file instead.
   Python libraries (assets/run/libs.json) work the same way: the worker asks for them by name, the app fetches, checks and keeps them. */
const RUN_LANG = {python: {name: 'Python', file: 'main.py'}, java: {name: 'Java', file: 'Main.java'}};
const RUN_META = embedded('zb-run') || {};
const Runner = (() => {
  const CSP = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:; connect-src blob:";
  // the frame counts messages itself: Chrome runs all sandboxed frames in one process, so a program that floods this one would leave every 3D scene and interactive blank
  const BOX = `<!doctype html><meta http-equiv="Content-Security-Policy" content="${CSP}"><script>var w,n=0;setInterval(function(){parent.postMessage({zbrun:{t:'beat'}},'*')},1000);onmessage=function(e){if(e.source!==parent)return;if(e.data.quit)return w&&w.terminate();if(w){n=0;return w.postMessage(e.data)}w=new Worker(URL.createObjectURL(new Blob([e.data.box],{type:'text/javascript'})));w.onmessage=function(m){if(++n>20000){w.onmessage=null;w.terminate();return parent.postMessage({zbrun:{t:'flood'}},'*')}parent.postMessage({zbrun:m.data},'*')};w.onerror=function(x){parent.postMessage({zbrun:{t:'broken',s:String(x.message||'The worker could not start.')}},'*')}}<\/script>`;
  let live = null;
  const mb = n => (n / 1e6).toFixed(n < 1e6 ? 1 : 0) + ' MB';
  const hex = async buf => { if (!crypto.subtle) throw new Error('This browser can\'t check the download, so it was not used. Try the website, or a newer browser.'); return [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(b => b.toString(16).padStart(2, '0')).join(''); };
  const LIBS = RUN_META.libs || {}, LIB_NAME = {numpy: 'NumPy', scipy: 'SciPy', sympy: 'SymPy', networkx: 'NetworkX', pillow: 'Pillow'}, damaged = 'The download arrived damaged, or it belongs to another version of zeroBloat. Reload the page and try again.';
  /* names come from the sandbox, so only names in our own list count */
  async function library(l, names){
    const list = [...new Set((Array.isArray(names) ? names : []).filter(n => typeof n === 'string' && Object.hasOwn(LIBS, n)))], out = {}, todo = [];
    for (const n of list) { const v = LIBS[n], k = await DB.get('run:lib:' + v.file); if (k && k.sha === v.sha) out[v.file] = k.buf; else todo.push(n); }
    let i = 0, size = todo.reduce((a, n) => a + (LIBS[n].size || 0), 0), at = 0;
    for (const n of todo) {
      const v = LIBS[n], tell = () => { if (live === l) l.on.stage(`Getting ${LIB_NAME[n] || n}, one time only (${++i} of ${todo.length}${size ? `, ${Math.round(at / size * 100)}% of ${mb(size)}` : ''})…`); }; tell();
      let buf; try { const r = await fetch(RUN_META.url + 'lib/' + v.file); if (r.ok) buf = await r.arrayBuffer(); } catch(e) {}
      if (!buf) throw new Error(`${LIB_NAME[n] || n} needs the internet once, to download. After that it works offline. Check your connection and press Run again.`);
      if (await hex(buf) !== v.sha) throw new Error(damaged);
      at += v.size || 0; await DB.set('run:lib:' + v.file, {sha: v.sha, buf}); out[v.file] = buf;
    }
    return out;
  }
  // a chart: only a real PNG of a sensible size is let through
  function png(b){
    if (!(b instanceof Uint8Array) || b.length < 45 || b.length > 6e6 || [137, 80, 78, 71, 13, 10, 26, 10].some((v, i) => b[i] !== v)) return null;
    const d = new DataView(b.buffer, b.byteOffset, b.length), w = d.getUint32(16), h = d.getUint32(20); if (!w || !h || w > 8000 || h > 8000 || w * h > 24e6) return null;
    return {w, h, blob: new Blob([b], {type: 'image/png'})};
  }
  async function bytes(lang, say){
    const m = RUN_META[lang]; if (!m) throw new Error('This copy of zeroBloat was built without the code runner.');
    const kept = await DB.get('run:' + lang); if (kept && kept.sha === m.sha) return kept.buf;
    const el = document.getElementById('zb-run-' + lang), inside = el && el.textContent.trim();
    if (inside && inside.length > 100) return Uint8Array.from(atob(inside), c => c.charCodeAt(0)).buffer;
    let r; try { r = await fetch(RUN_META.url + lang + '.zbrun?v=' + m.sha.slice(0, 12)); } catch(e) {}
    if (!r || !r.ok) throw new Error(`${RUN_LANG[lang].name} needs the internet once, to download (${mb(m.size)}). After that it works offline. Check your connection and press Run again.`);
    const rd = r.body.getReader(), parts = []; let n = 0;
    while (true) { const {done, value} = await rd.read(); if (done) break; parts.push(value); n += value.length; if (n > m.size) break; say(`Getting ${RUN_LANG[lang].name}, one time only: ${Math.min(100, Math.round(n / m.size * 100))}% of ${mb(m.size)}`); }
    const buf = await new Blob(parts).arrayBuffer();
    if (await hex(buf) !== m.sha) throw new Error(damaged);
    await DB.set('run:' + lang, {sha: m.sha, buf}); return buf;
  }
  async function files(lang, say){
    const gz = await bytes(lang, say); say(`Starting ${RUN_LANG[lang].name}…`);
    const raw = await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const n = new DataView(raw).getUint32(0, true), list = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))), out = {};
    let at = 4 + n; list.forEach(([name, size]) => { out[name] = raw.slice(at, at + size); at += size; }); return out;
  }
  function kill(how){ const l = live; live = null; if (!l) return; try { l.frame.contentWindow.postMessage({quit: 1}, '*'); } catch(e) {} setTimeout(() => l.frame.remove(), 50); clearTimeout(l.clock); clearInterval(l.watch); l.fail(new Error('Stopped.')); if (l.end) l.end({end: how || 'stopped', ok: false, why: l.why}); }
  addEventListener('message', e => {
    const l = live; if (!l || e.source !== l.frame.contentWindow || !e.data || !e.data.zbrun || typeof e.data.zbrun !== 'object') return;
    l.beat = performance.now(); const d = e.data.zbrun, s = typeof d.s === 'string' ? d.s.slice(0, 210000) : '';   // only ever text
    if (d.t === 'ready') l.ready();
    else if (d.t === 'broken') { l.why = s; l.fail(new Error(s)); kill('broken'); }
    else if (!l.end) return;
    else if (d.t === 'stage') { if (l.started) return; if (d.s === 'run') { l.on.stage('Running…'); time(l, l.limit + (l.lang === 'java' ? 1500 : 0)); l.started = true;   // Java programs watch the clock themselves
      } else { l.on.stage(d.s === 'libs' ? 'Loading the libraries…' : 'Building…'); if (d.s === 'libs') time(l, 120000); } }
    else if (d.t === 'want') {   // before the program starts, once per run; the clock waits for the download
      if (l.started || l.asked) return; l.asked = true; clearTimeout(l.clock);
      library(l, d.names).then(libs => ({libs}), x => { l.why = x.message; return {libs: null, why: x.message}; }).then(a => { if (live !== l || !l.end) return; if (!a.libs) return kill('broken'); time(l, 120000); e.source.postMessage(a, '*'); });
    }
    else if (d.t === 'step') { if (!l.on.step || typeof d.s !== 'string') return; l.rec += d.s.length; if (l.rec > 12e6) return kill('flood'); let a; try { a = JSON.parse(d.s); } catch(x) { return; } if (Array.isArray(a)) for (const x of a) { if (++l.steps > 1100) break; const c = stepClean(x); if (c) l.on.step(c); } }
    else if (d.t === 'full') l.full = true;
    else if (d.t === 'pic') { const p = ++l.pics <= 20 && l.on.pic && png(d.b); if (p) l.on.pic(p, s.slice(0, 300), d.x === 1.6 ? 1.6 : 1); }
    else if (d.t === 'out') { l.size += s.length; if (l.size > 210000) return kill('flood'); l.on.out(d.k === 'err' ? 'err' : d.k === 'in' ? 'in' : 'out', s); }
    else if (d.t === 'flood') kill('flood');
    else if (d.t === 'late') l.late = true;
    else if (d.t === 'need') { if (l.need) return; l.need = true; time(l, 1500); }   // it should wind up by itself; a loop that swallows the end of input gets cut off
    else if (d.t === 'done') { const end = l.end; l.end = null; clearTimeout(l.clock); end({end: l.need ? 'need' : l.late ? 'time' : 'done', ok: !!d.ok && !l.need && !l.late, full: l.full, ms: +d.ms || 0}); }
  });
  const time = (l, ms) => { clearTimeout(l.clock); l.clock = setTimeout(() => { if (live === l) kill(!l.started ? 'stuck' : l.need ? 'need' : gone(l) ? 'memory' : 'time'); }, ms); };
  const gone = l => performance.now() - l.beat > 6000;   // the frame says it's alive every second, unless the browser has killed it (a program that ate all the memory can do that)
  async function open(owner, lang, say, again){
    if (live && live.owner === owner && live.lang === lang) return live.up;
    kill();
    const l = live = {owner, lang, frame: document.createElement('iframe'), size: 0, beat: performance.now()};
    l.up = new Promise((res, rej) => { l.ready = () => { clearInterval(l.watch); res(l); }; l.fail = rej; }); l.up.catch(() => {});
    // the browser can take a new frame down together with the one before it, so a frame that goes quiet while starting is made again, once
    const up = l.up.catch(e => { if (e.message !== 'gone' || again) throw e.message === 'gone' ? new Error('It could not start. Close some tabs and press Run again.') : e; return open(owner, lang, say, true); }); up.catch(() => {});
    l.watch = setInterval(() => { if (document.hidden) l.beat = performance.now(); else if (gone(l) || performance.now() - l.sent > 45000) { l.fail(new Error('gone')); if (live === l) kill('broken'); } }, 1000);
    l.frame.setAttribute('sandbox', 'allow-scripts'); l.frame.setAttribute('aria-hidden', 'true'); l.frame.tabIndex = -1; l.frame.className = 'runbox'; l.frame.title = 'Code runner'; l.frame.srcdoc = BOX;
    const shown = new Promise(r => l.frame.onload = r); document.body.appendChild(l.frame);
    try { const [F] = await Promise.race([Promise.all([files(lang, say), shown]), l.up]); if (live !== l) throw new Error('Stopped.'); const w = l.frame.contentWindow; w.postMessage({box: document.getElementById('zb-runbox').textContent}, '*'); w.postMessage({files: F, lang, libs: LIBS}, '*'); l.sent = performance.now(); }
    catch(e) { l.fail(e); if (live === l) kill('broken'); }
    return up;
  }
  /* job: {code, inputs, eof, seconds, seed, trace}; on: {out(kind, text), stage(text), step(step) when trace is on} -> {end: done|need|time|flood|stopped|broken, ok, ms, why} */
  async function run(owner, lang, job, on, again){
    if (live && live.end) kill();   // one program at a time
    let l; try { l = await open(owner, lang, on.stage); } catch(e) { return {end: e.message === 'Stopped.' ? 'stopped' : 'broken', ok: false, why: e.message}; }
    if (live !== l) return {end: 'stopped', ok: false};
    const r = await new Promise(res => { l.end = res; l.on = on; l.size = l.pics = l.steps = l.rec = 0; l.full = false; l.need = l.started = l.asked = l.late = false; l.limit = Math.max(1, Math.min(30, +job.seconds || 10)) * 1000; time(l, again ? 60000 : 20000);
      l.frame.contentWindow.postMessage({run: {lang, code: String(job.code), inputs: (job.inputs || []).map(String), eof: !!job.eof, trace: !!job.trace, seed: job.seed >>> 0, limit: l.limit}}, '*'); });
    return r.end === 'stuck' && !again ? run(owner, lang, job, on, true) : r;   // Safari's engine now and then freezes while building; a fresh one works
  }
  addEventListener('hashchange', () => setTimeout(() => { if (live && !live.owner.isConnected) kill(); }, 200));
  const have = async lang => { const m = RUN_META[lang], k = m && await DB.get('run:' + lang), el = document.getElementById('zb-run-' + lang); return !!(k && k.sha === m.sha) || !!(el && el.textContent.trim().length > 100); };
  return {run, stop: () => kill('stopped'), have, size: lang => RUN_META[lang] ? mb(RUN_META[lang].size) : '', test: {live: () => live, meta: RUN_META}};
})();
window.Runner = Runner;

/* ---------- the editor: a plain textarea over a coloured copy of itself ---------- */
const HL_KW = {
  python: new Set('False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda match case nonlocal not or pass raise return try while with yield'.split(' ')),
  java: new Set('abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public record return short static strictfp super switch synchronized this throw throws transient try var void volatile while yield true false null'.split(' '))};
function hlCode(s, lang){
  const re = lang === 'java' ? /(\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*)|("""[\s\S]*?(?:"""|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|(\b\d[\w.]*)|([A-Za-z_$][\w$]*)/g
    : /(#[^\n]*)|([rbfuRBFU]{0,2}(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?))|(\b\d[\w.]*)|([A-Za-z_]\w*)/g;
  let out = '', at = 0, m;
  while ((m = re.exec(s))) {
    out += esc(s.slice(at, m.index)); at = re.lastIndex;
    const c = m[1] ? 'c' : m[2] ? 's' : m[3] ? 'n' : HL_KW[lang].has(m[4]) ? 'k' : s[at] === '(' ? 'f' : /^[A-Z]/.test(m[4]) ? 't' : '';
    out += c ? `<i class="h${c}">${esc(m[0])}</i>` : esc(m[0]);
  }
  return out + esc(s.slice(at)) + '\n';
}
function codeEditor(text, lang, onRun){
  const w = document.createElement('div'); w.className = 'ced';
  w.innerHTML = '<div class="ced-n" aria-hidden="true"></div><div class="ced-b"><pre aria-hidden="true"></pre><textarea spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off"></textarea></div>';
  const ta = $('textarea', w), pre = $('pre', w), num = $('.ced-n', w), tab = lang === 'java' ? '    ' : '    ';
  ta.setAttribute('aria-label', `${RUN_LANG[lang].name} code. Press Escape, then Tab, to leave the editor.`);
  const draw = () => { pre.innerHTML = hlCode(ta.value, lang); const n = ta.value.split('\n').length; if (num._n !== n) { num._n = n; num.textContent = Array.from({length: n}, (_, i) => i + 1).join('\n'); } ta.style.height = pre.style.height = 'auto'; };
  const put = s => { if (!document.execCommand || !document.execCommand('insertText', false, s)) { const a = ta.selectionStart; ta.setRangeText(s, a, ta.selectionEnd, 'end'); } draw(); };   // execCommand keeps undo working
  let free = false;
  ta.addEventListener('input', draw);
  ta.addEventListener('blur', () => free = false);
  ta.addEventListener('keydown', e => {
    e.stopPropagation();
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); return onRun(); }
    if (e.key === 'Escape') { free = true; return; }
    const v = ta.value, a = ta.selectionStart, b = ta.selectionEnd, ls = v.lastIndexOf('\n', a - 1) + 1;
    if (e.key === 'Tab' && !free) {
      e.preventDefault();
      if (a === b && !e.shiftKey) return put(tab.slice((a - ls) % 4));
      let end = v.indexOf('\n', b > a && v[b - 1] === '\n' ? b - 1 : b); if (end < 0) end = v.length;
      const old = v.slice(ls, end), neu = old.split('\n').map(l => e.shiftKey ? l.replace(/^ {1,4}|^\t/, '') : l && tab + l).join('\n');
      ta.setSelectionRange(ls, end); if (neu !== old) put(neu); ta.setSelectionRange(a === b ? Math.max(ls, a + neu.length - old.length) : ls, a === b ? Math.max(ls, a + neu.length - old.length) : ls + neu.length); return;
    }
    if (e.key === 'Enter') { const ind = /^[ \t]*/.exec(v.slice(ls, a))[0], prev = v.slice(ls, a).trimEnd(); e.preventDefault(); return put('\n' + ind + ((lang === 'python' ? /:\s*(#.*)?$/ : /\{$/).test(prev) ? tab : '')); }
    if (e.key === '}' && lang === 'java' && a === b && a - ls >= 4 && !v.slice(ls, a).trim()) { e.preventDefault(); ta.setSelectionRange(a - 4, a); put('}'); }
    if (e.key !== 'Shift') free = false;
  });
  w.get = () => ta.value; w.set = s => { ta.value = s; draw(); }; w.focusEd = () => ta.focus();
  w.set(String(text || '').replace(/\r\n?/g, '\n').replace(/\t/g, tab)); return w;
}

/* ---------- block: {type:"run", lang, code, title, task, tests:[{name, input, expect, after}], solution, seconds} ---------- */
const RUN_KEEP = new Map();   // what each editor held, so moving between screens doesn't lose it
const runTidy = s => String(s).replace(/\r/g, '').split('\n').map(l => l.trimEnd()).join('\n').trim();
// the end of what was printed must be the expected text, so "Enter n: 24" still counts when 24 is expected, but "124" doesn't
const runSame = (got, want) => { got = runTidy(got); want = runTidy(want); return got === want || (!!want && got.endsWith(want) && /[\s:?>]/.test(got[got.length - want.length - 1])); };
function runBlock(b, ctx, auto){
  const lang = RUN_LANG[b.lang] ? b.lang : 'python', L = RUN_LANG[lang], key = ctx && ctx.k, tests = (Array.isArray(b.tests) ? b.tests : []).filter(t => t && t.expect != null).slice(0, 12), start = String(b.code || '').replace(/\r\n?/g, '\n').replace(/\t/g, '    ');
  const w = document.createElement('div'); w.className = 'runb';
  w.innerHTML = `<div class="hd"><b>${esc(b.title || 'Try it')}</b><span class="pill">${L.name}</span><span class="spacer"></span><button type="button" class="btn sm ghost" data-r="reset" title="Put the starting code back">↺ Reset</button><button type="button" class="btn sm ghost" data-r="full" title="Fill the window">⤢ Expand</button></div>
    ${b.task ? `<div class="md rtask">${md(b.task)}</div>` : ''}<div class="red"></div>
    <div class="rbar"><button type="button" class="btn pri" data-r="run">▶ Run it live</button><button type="button" class="btn" data-r="step" title="Go through it one line at a time and watch the variables">⏯ Step through</button><button type="button" class="btn" data-r="edit" hidden>✎ Back to the code</button>${tests.length ? '<button type="button" class="btn" data-r="check">✓ Check my code</button>' : ''}<button type="button" class="btn bad" data-r="stop" hidden>■ Stop</button><span class="small muted rst" role="status"></span>${b.solution ? '<span class="spacer"></span><button type="button" class="btn sm ghost" data-r="sol" hidden>Show one way</button>' : ''}</div>
    <div class="rchk"></div><div class="rout" hidden tabindex="0" role="log" aria-label="What the program printed"><div class="rtx"></div><form class="rin" hidden><input aria-label="Type what the program asked for" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn sm pri">Enter ↵</button><button type="button" class="btn sm ghost" data-r="eof" title="Tell the program there is nothing more to read">No more input</button></form></div><div class="rsol" hidden></div>`;
  const st = $('.rst', w), out = $('.rout', w), tx = $('.rtx', w), form = $('.rin', w), inp = $('input', form), chk = $('.rchk', w), B = k => $(`[data-r=${k}]`, w);
  const ed = codeEditor(key && RUN_KEEP.get(key) || start, lang, () => go()); $('.red', w).appendChild(ed);
  ed.addEventListener('input', () => { if (key) RUN_KEEP.set(key, ed.get()); });
  let inputs = [], seed = 1, busy = false, code = '', t0 = 0, view = null, stepping = false, segs = [];
  Runner.have(lang).then(h => { if (!h && !busy && !st.textContent) st.textContent = `The first run downloads ${L.name} (${Runner.size(lang)}).`; });
  const on = v => { busy = v; ['run', 'step', 'check', 'reset', 'edit'].forEach(k => { if (B(k)) B(k).disabled = v; }); B('stop').hidden = !v; };
  const say = s => { st.textContent = s; };
  const add = (k, s) => { const l = tx.lastChild; if (l && l.className === 'o' + k) l.textContent += s; else { const e = document.createElement('span'); e.className = 'o' + k; e.textContent = s; tx.appendChild(e); } out.scrollTop = out.scrollHeight; };
  const pic = (p, title, x) => { const im = new Image(), n = $$('.opic', tx).length + 1; im.className = 'opic'; im.alt = title ? 'Chart: ' + title : 'Chart ' + n + ', drawn by the program'; im.width = Math.round(p.w / x); im.src = URL.createObjectURL(p.blob); im.onload = () => { URL.revokeObjectURL(im.src); out.scrollTop = out.scrollHeight; }; tx.appendChild(im); };
  const END = {time: () => `Stopped after ${Math.max(1, Math.min(30, +b.seconds || 10))} seconds. Is there a loop that never ends?`, flood: () => 'Stopped, because it printed far too much. Is there a loop that never ends?', stopped: () => 'Stopped.', memory: () => 'Stopped, because it used too much memory.', stuck: () => 'It took too long to get going. Press Run again.'};
  const broken = r => { say(''); add('err', (r.why || L.name + ' could not start.') + '\n'); if (!/internet|built without|download|librar/i.test(r.why || '')) add('err', `${L.name} needs an up-to-date browser. Update this one, or try Chrome or Edge.\n`); };
  async function go(eof){
    if (busy) return; edit(); if (eof === undefined) { inputs = []; code = ed.get(); seed = 1 + Math.floor(Math.random() * 1e9); chk.innerHTML = ''; }
    on(true); form.hidden = true; out.hidden = false; let fresh = true; const clear = () => { if (fresh) { fresh = false; tx.textContent = ''; } };
    if (eof === undefined) clear();
    const r = await Runner.run(w, lang, {code, inputs, eof: !!eof, seconds: b.seconds, seed}, {stage: say, out: (k, s) => { clear(); add(k, s); }, pic: (...a) => { clear(); pic(...a); }});
    clear(); on(false); if (B('sol')) B('sol').hidden = false;
    if (r.end === 'need') { say('It is waiting for you to type something.'); form.hidden = false; inp.value = ''; inp.focus({preventScroll: true}); out.scrollTop = out.scrollHeight; return; }
    if (r.end === 'broken') return broken(r);
    say(END[r.end] ? END[r.end]() : r.ok ? `Finished in ${r.ms < 1000 ? r.ms + ' ms' : (r.ms / 1000).toFixed(1) + ' s'}.` : 'It stopped with an error. The last lines say where.');
    if (r.end === 'done' && r.ok && !tx.firstChild) add('note', '(It ran, but it didn\'t print anything.)');
  }
  /* one line at a time: the whole run is recorded first, then walked through (src/steps.js) */
  const edit = () => { stepping = false; if (view) { view.stop(); view.hidden = true; } $('.red', w).hidden = false; bar(false); };
  const bar = v => { ['run', 'step', 'check'].forEach(k => { if (B(k)) B(k).hidden = v; }); B('edit').hidden = !v; };
  function shown(s, i, last){   // what had been printed by this step
    tx.textContent = ''; let left = last ? Infinity : s.o;
    for (const g of segs) { if (g.pic) { if (last || g.at <= i) pic(...g.pic); continue; } if (left <= 0) continue; add(g.k, g.s.slice(0, left)); left -= g.s.length; }
    out.hidden = !tx.firstChild && !(last && !form.hidden); form.classList.toggle('later', !last);
  }
  async function step(eof){
    if (busy) return; const more = eof !== undefined, from = more && view ? view.at() : 0;
    if (!more) { inputs = b.input == null || b.input === '' ? [] : String(b.input).replace(/\n$/, '').split('\n'); code = ed.get(); seed = 1 + Math.floor(Math.random() * 1e9); chk.innerHTML = ''; edit(); out.hidden = true; }
    on(true); form.hidden = true; segs = []; const S = [];
    const r = await Runner.run(w, lang, {code, inputs, eof: !!eof, seconds: b.seconds, seed, trace: true}, {stage: s => say(s.replace('Running', 'Recording each step')), out: (k, s) => segs.push({k, s}), pic: (...a) => segs.push({pic: a, at: S.length}), step: s => S.push(s)});
    on(false); if (B('sol')) B('sol').hidden = false; say('');
    if (r.end === 'broken' || !S.length) { edit(); out.hidden = false; tx.textContent = ''; segs.forEach(g => g.pic ? pic(...g.pic) : add(g.k, g.s)); if (r.end === 'broken') return broken(r); say(END[r.end] ? END[r.end]() : r.ok ? 'There was nothing to step through.' : 'It can\'t be stepped through. The lines below say why.'); return; }
    // a program can end in a way the recording can't see: exit(), or a Java crash that nothing can catch
    const z = S[S.length - 1]; if (r.end === 'done' && !r.full && z.k === 'l') { const e = r.ok ? '' : segs.filter(g => g.k === 'err').map(g => g.s).join('').trim().split('\n')[0]; S.push({...z, k: e ? 'x' : 'e', x: e.replace(/^Exception in thread "main" /, '')}); }
    if (!view) { view = stepView(lang, {move: shown}); $('.red', w).after(view); }
    form.hidden = r.end !== 'need'; stepping = true; view.hidden = false; $('.red', w).hidden = true; bar(true);
    view.load(code, S, r.end === 'need' && !more ? 0 : more ? Math.min(from, S.length - 1) : 0, r.end === 'need' ? 'It is waiting for you to type something below.' : r.full ? `The recording stops here, after ${S.length.toLocaleString('en')} steps.` : END[r.end] ? END[r.end]() : '');
    if (r.end === 'need') { say('It asks you to type something. Go to the last step (⏭) to answer.'); inp.value = ''; if (more) inp.focus({preventScroll: true}); } else view.focus({preventScroll: true});
  }
  async function check(){
    if (busy) return; edit(); on(true); form.hidden = true; out.hidden = true; if (!t0) t0 = performance.now(); const src = ed.get(), res = []; let halt = '';
    for (let i = 0; i < tests.length && !halt; i++) {
      const t = tests[i]; let got = '', err = '';
      const r = await Runner.run(w, lang, {code: src + (t.after ? '\n\n' + t.after : ''), inputs: t.input == null || t.input === '' ? [] : String(t.input).replace(/\n$/, '').split('\n'), eof: true, seconds: b.seconds, seed: 7}, {stage: s => say(`Check ${i + 1} of ${tests.length}: ${s}`), out: (k, s) => { if (k === 'out') got += s; if (k === 'err') err += s; }});
      if (r.end === 'stopped' || r.end === 'broken') { halt = r.why || 'Stopped.'; break; }
      res.push({t, got, err: r.end === 'done' ? err : END[r.end] ? END[r.end]() : '', ok: r.end === 'done' && r.ok && runSame(got, t.expect)});
    }
    on(false); if (B('sol')) B('sol').hidden = false; if (halt) { say(halt); return; }
    const n = res.filter(r => r.ok).length, all = n === tests.length;
    say(''); chk.innerHTML = `<div class="verdict ${all ? 'ok' : 'bad'}">${all ? 'All ' + (n > 1 ? n + ' checks' : 'checks') + ' passed.' : `${n} of ${tests.length} checks passed.`}</div>` + res.map((r, i) => `<details class="rt ${r.ok ? 'ok' : 'bad'}" ${!r.ok && res.findIndex(x => !x.ok) === i ? 'open' : ''}><summary>${r.ok ? '✓' : '✗'} ${esc(r.t.name || 'Check ' + (i + 1))}</summary>${r.t.input ? `<div class="k">Typed in</div><pre>${esc(r.t.input)}</pre>` : ''}<div class="k">Should print</div><pre>${esc(runTidy(r.t.expect))}</pre><div class="k">Yours printed</div><pre>${esc(runTidy(r.got).slice(0, 4000)) || '(nothing)'}</pre>${r.err ? `<pre class="oerr">${esc(r.err.trim().slice(0, 4000))}</pre>` : ''}</details>`).join('');
    if (ctx && ctx.k) lxRecord(ctx, {ok: all, score: n / tests.length, ms: Math.round(performance.now() - t0)});
  }
  w.addEventListener('click', e => {
    const x = e.target.closest('[data-r]'); if (!x) return; const k = x.dataset.r;
    if (k === 'run') go(); if (k === 'step') step(); if (k === 'edit') { edit(); out.hidden = true; say(''); ed.focusEd(); } if (k === 'check') check(); if (k === 'stop') Runner.stop(); if (k === 'eof') (stepping ? step : go)(true);
    if (k === 'reset') { edit(); ed.set(start); if (key) RUN_KEEP.delete(key); chk.innerHTML = ''; out.hidden = true; say(''); }
    if (k === 'full') { const f = w.classList.toggle('full'); x.textContent = f ? '✕ Close' : '⤢ Expand'; }
    if (k === 'sol') { const s = $('.rsol', w); s.hidden = !s.hidden; x.textContent = s.hidden ? 'Show one way' : 'Hide it'; s.innerHTML = `<pre><code>${hlCode(String(b.solution), lang)}</code></pre>`; }
  });
  form.addEventListener('submit', e => { e.preventDefault(); if (busy) return; inputs.push(inp.value); (stepping ? step : go)(false); });
  w.addEventListener('keydown', e => { if (!e.target.closest('textarea')) e.stopPropagation(); });   // the lesson's own keys stay quiet while typing here
  if (auto === 'step') setTimeout(step);
  return w;
}

/* ---------- block: {type:"scene3d", ...} ----------
   The scene is only data. It is handed to src/space3d.js inside the same kind of sandboxed frame interactives use, never drawn by the page itself. */
let THREE_SRC = null;
const three = () => THREE_SRC || (THREE_SRC = (async () => { const b = Uint8Array.from(atob(document.getElementById('zb-three').textContent.trim()), c => c.charCodeAt(0)); return await gunzip(b) + '\n' + document.getElementById('zb-space3d').textContent; })());
function sceneBlock(b){
  const {predict, live, view3d, ...spec} = b, data = JSON.stringify(spec).replace(/[<\u2028\u2029]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  const h = Math.max(260, Math.min(720, +b.height || 420));
  const w = document.createElement('div'); w.className = 's3d';
  w.appendChild(interactive({title: b.title || 'See it in 3D', height: h, use3d: true, html: `<style>html,body{height:100%}body{padding:0!important;overflow:hidden}</style><div id="s" style="height:100%"></div><script>zb.scene3d(document.getElementById('s'), ${data})<\/script>`}));
  if (b.caption) { const c = document.createElement('div'); c.className = 'small muted md s3cap'; c.innerHTML = md(b.caption); w.appendChild(c); }
  return w;
}

/* any block or question can carry `live` (a run block), `trace` (a run block that opens stepping through its code), `view3d` (a scene) or `desmos3d` (a Desmos 3D graph): it gets a button that opens it underneath */
function extraButtons(o, ctx){
  const L = [];
  if (o && o.live && typeof o.live === 'object') L.push([o.live.button || '▶ Run it live', () => runBlock(o.live, ctx && ctx.k ? {k: ctx.k + ':live'} : ctx)]);
  if (o && o.trace && typeof o.trace === 'object' && !Array.isArray(o.trace)) L.push([o.trace.button || '⏯ Step through it', () => runBlock(o.trace, ctx && ctx.k ? {k: ctx.k + ':trace'} : ctx, 'step')]);
  if (o && o.view3d && typeof o.view3d === 'object') L.push([o.view3d.button || '◈ See it in 3D', () => sceneBlock(o.view3d)]);
  if (o && o.desmos3d && typeof o.desmos3d === 'object' && Array.isArray(o.desmos3d.expressions)) L.push([Dz.word(o.desmos3d.button || '◈ Visualize in Desmos 3D'), () => desmosBlock(o.desmos3d, true)]);
  if (!L.length) return null;
  const d = document.createElement('div'); d.className = 'xtra'; d.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); }); const row = document.createElement('div'); row.className = 'row'; d.appendChild(row);
  L.forEach(([label, make]) => {
    const bt = document.createElement('button'), box = document.createElement('div'); bt.type = 'button'; bt.className = 'btn sm xbtn'; bt.textContent = String(label).slice(0, 60); bt.setAttribute('aria-expanded', 'false'); box.hidden = true; let made = false;
    bt.onclick = () => { if (!made) { made = true; box.appendChild(make()); } box.hidden = !box.hidden; bt.setAttribute('aria-expanded', String(!box.hidden)); bt.classList.toggle('on', !box.hidden); };
    row.appendChild(bt); d.appendChild(box);
  });
  return d;
}

/* the Code tab in the / panel: a blank page for trying things */
const SCRATCH = {lang: 'python', python: 'name = input("What is your name? ")\nfor i in range(3):\n    print("Hello", name)\n', java: 'import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner in = new Scanner(System.in);\n        System.out.print("What is your name? ");\n        String name = in.nextLine();\n        System.out.println("Hello " + name);\n    }\n}\n'};
function codePage(pb){
  pb.innerHTML = `<div class="row cdl" role="group" aria-label="Language">${Object.keys(RUN_LANG).map(k => `<button type="button" class="btn sm ${SCRATCH.lang === k ? 'on pri' : ''}" data-l="${k}" aria-pressed="${SCRATCH.lang === k}">${RUN_LANG[k].name}</button>`).join('')}</div>`;
  pb.appendChild(runBlock({lang: SCRATCH.lang, title: 'Try some code', code: SCRATCH[SCRATCH.lang]}, {k: ''}));
  const ed = $('.ced', pb), keep = SCRATCH.lang; if (SCRATCH['my' + keep] != null) ed.set(SCRATCH['my' + keep]);
  ed.addEventListener('input', () => SCRATCH['my' + keep] = ed.get());
  $('.cdl', pb).onclick = e => { const b = e.target.closest('[data-l]'); if (b) { SCRATCH.lang = b.dataset.l; codePage(pb); } };
}
