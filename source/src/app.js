/* zeroBloat — offline learning app. Module format: see MODULE_FORMAT.md */
(function(){
'use strict';
const APP_VERSION = '2.30.0';
const $ = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s==null?'':s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,8);
const hash = s => { let h = 5381; s = String(s); for (let i=0;i<s.length;i++) h = ((h<<5)+h + s.charCodeAt(i))|0; return (h>>>0).toString(36); };
const pct = (a,b) => b ? Math.round(100*a/b) : 0;
const fmtT = ms => { const s = Math.round(ms/1000); return s<60 ? s+'s' : Math.floor(s/60)+'m '+(s%60)+'s'; };
const shuffle = a => { a = a.slice(); for (let i=a.length-1;i>0;i--){ const j = Math.random()*(i+1)|0; [a[i],a[j]]=[a[j],a[i]]; } return a; };
const LEVELW = {high:3, med:2, medium:2, low:1};
const chapColor = i => `var(--c${(i % 5) + 1})`;

/* ---------- storage (IndexedDB, falls back to memory) ---------- */
const DB = (() => {
  let db = null, mem = {};
  const open = () => new Promise(res => {
    try {
      const r = indexedDB.open('zerobloat', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => { db = r.result; res(); };
      r.onerror = () => res();
    } catch(e) { res(); }
  });
  const get = k => new Promise(res => {
    if (!db) return res(mem[k]);
    const t = db.transaction('kv').objectStore('kv').get(k);
    t.onsuccess = () => res(t.result); t.onerror = () => res(undefined);
  });
  const set = (k, v) => new Promise(res => {
    if (!db) { mem[k] = v; return res(); }
    const t = db.transaction('kv','readwrite'); t.objectStore('kv').put(v, k);
    t.oncomplete = () => res(); t.onerror = () => { console.warn('save failed', t.error); res(); };
  });
  const del = k => new Promise(res => {
    if (!db) { delete mem[k]; return res(); }
    const t = db.transaction('kv','readwrite'); t.objectStore('kv').delete(k); t.oncomplete = t.onerror = () => res();
  });
  return {open, get, set, del, persistent: () => !!db};
})();

/* ---------- state ---------- */
let modules = [];          // array of module objects
let P = null;              // progress
const blankProgress = () => ({attempts:[], sessions:[], read:{}, mug:{}, flags:{}, created:Date.now()});
let saveTimer = null;
/* signed out, everything lives under the plain key; each account has its own copy on this device */
let ACCT = '';
const AK = k => ACCT ? k + '@' + ACCT : k;
function writeProgress(){ clearTimeout(saveTimer); saveTimer = null; if (needsLogin()) return Promise.resolve(); return DB.set(AK('progress'), P); }
function saveProgress(){ clearTimeout(saveTimer); saveTimer = setTimeout(writeProgress, 150); Cloud.touch(); }
function saveModules(){ if (needsLogin()) return Promise.resolve(); Cloud.touchModules(); return DB.set(AK('modules'), modules); }
const realMod = id => modules.find(m => m.id === id);
/* subjects: every module with the same board + class + subject merges into one subject; its chapters sit under the syllabus units (levels.js).
   Progress stays keyed by the real module id + chapter id (c._mid / c._cid), so merging never loses analytics. */
const slug = s => String(s == null ? '' : s).toLowerCase().replace(/^class\s*/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
let SUBJ = null, SUBJ_SIG = '';
function subjects(){
  const sig = modules.map(m => m.id + '@' + m.version + '@' + m.chapters.length).join('|');
  if (SUBJ && sig === SUBJ_SIG) return SUBJ;
  const g = {};
  modules.forEach(m => { const key = [m.board, m.class, m.subject || m.title || m.id].map(slug).filter(Boolean).join('.'); (g[key] = g[key] || []).push(m); });
  SUBJ = Object.entries(g).map(([key, ms]) => mergeSubject(key, ms)); SUBJ_SIG = sig;
  return SUBJ;
}
function mergeSubject(key, ms){
  ms = ms.slice().sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || b.chapters.length - a.chapters.length);
  const f = ms[0];
  const S = {id: 's.' + key, _subject: true, _mods: ms, _mids: ms.map(m => m.id), _ckey: {}, board: f.board, class: f.class, subject: f.subject || f.title || f.id,
    chapters: [], syllabus: [], priorities: [], glossary: [], version: ms.map(m => m.version).join(' + ')};
  S.title = S.subject;
  ['exam', 'paper', 'study_plan', 'source_note', 'exam_mode'].forEach(k => { const m = ms.find(x => x[k]); if (m) S[k] = m[k]; });
  S._notes = ms.filter(m => m.about).map(m => ({title: m.title || m.id, md: m.about}));
  // the module that lists the most units sets their order, so a small module that names only its own unit can't jump the queue
  const syls = ms.map(m => Array.isArray(m.syllabus) ? m.syllabus : []).sort((a, b) => b.length - a.length);
  syls.forEach(l => l.forEach(u => { const n = unitName(u.unit || u.title), o = S.syllabus.find(x => sameUnit(unitName(x.unit || x.title), n)); if (o) { o.in_module = o.in_module || !!u.in_module; if (o.marks == null) o.marks = u.marks; return; } S.syllabus.push({...u}); }));
  const no = u => +(/^Unit (\d+)$/.exec(unitName(u.unit || u.title).label) || [])[1];
  if (S.syllabus.every(u => no(u))) S.syllabus.sort((a, b) => no(a) - no(b));
  if (!S.syllabus.length) { const t = ms.map(m => typeof m.syllabus === 'string' ? m.syllabus : '').filter(Boolean).join('\n\n'); S.syllabus = t || null; }
  const used = new Set();
  ms.forEach(m => m.chapters.forEach(c => {
    let id = c.id; if (used.has(id)) id = c.id + '--' + slug(m.id); used.add(id);
    const v = {...c, id, _mid: m.id, _cid: c.id, _pack: m.title || m.id};
    S.chapters.push(v); S._ckey[m.id + '/' + c.id] = v;
  }));
  subjUnits(S);
  const vid = (m, cid) => cid && (S._ckey[m.id + '/' + cid] || {}).id;
  ms.forEach(m => (m.priorities || []).forEach(p => S.priorities.push({...p, chapter: vid(m, p.chapter) || p.chapter})));
  ms.forEach(m => (m.glossary || []).forEach(g => S.glossary.push({...g, chapter: vid(m, g.chapter) || g.chapter})));
  return S;
}
const modById = id => subjects().find(s => s.id === id) || subjects().find(s => s._mids.includes(id));
const mineK = (m, k) => (m._mids || [m.id]).some(id => k.startsWith(id + '/'));
const ck = (m, c) => (c._mid || m.id) + '/' + (c._cid || c.id);
const chapOfA = (m, a) => m._ckey ? m._ckey[a.mid + '/' + a.cid] : (a.mid === m.id ? chapById(m, a.cid) : null);
const chapById = (m, id) => (m.chapters||[]).find(c => c.id === id);

function normaliseModule(m){
  if (!m || typeof m !== 'object' || !m.id || !Array.isArray(m.chapters)) throw new Error('That is not a zeroBloat module. It needs an "id" and "chapters", and this file has the vibes of a grocery list.');
  m.chapters.forEach((c, ci) => {
    c.id = c.id || 'ch'+(ci+1);
    if (Array.isArray(c.lessons) && !(c.submodules || []).length) c.submodules = c.lessons;   // the format says `lessons`; `submodules` is its old name and what the app keeps
    delete c.lessons;
    c.submodules = c.submodules || [];
    c.submodules.forEach((s, si) => { s.id = s.id || 's'+(si+1); s.blocks = s.blocks || []; });
    c.mug = c.mug || [];
    c.questions = c.questions || [];
    c.questions.forEach((q, qi) => { q.id = q.id || (c.id+'-q'+(qi+1)); q.kind = q.kind || (q.options ? 'mcq' : 'short'); });
  });
  return m;
}

/* ---------- answer order ----------
   AI-written modules love putting the right answer second (and the right chain link first). On import every
   multiple-choice thing (practice MCQs, lesson checks, predict gates, faded steps, chain slots) gets its options
   reordered with a shuffle seeded by its own text, so the order is the same on every device and every reload.
   Options that point at other options ("both A and B", "all of the above") or explanations that name a letter
   ("Choice B is correct") stay as written. Done once per module (m._mixed); saved answers are remapped to match. */
const MIX_KEEP = /\b(all|none|both|neither) of (the )?(above|these|them)\b|\b(both|either|neither|only)\s*\(?[A-H]\)?\s*(and|or|nor)\s*\(?[A-H]\b|\b[A-H] and [A-H]\b|^\s*\(?[A-H]\)?\s*(only|alone)\b/i;
const MIX_LETTER = /\b(choice|option|answer)s?\s*\(?[A-H]\)?(?![a-z])|\(\s*[A-H]\s*\)/;
function seededPerm(n, seed){
  let h = 2166136261 >>> 0; for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  const rnd = () => { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return h / 4294967296; };
  const p = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } return p;
}
function mixOne(o, seed){
  if (!o || !Array.isArray(o.options) || o.options.length < 2 || typeof o.answer !== 'number' || o._perm) return null;
  if (o.fmt === 'html' || o.keepOrder) return null;
  const opts = o.options.map(x => typeof x === 'string' ? x : JSON.stringify(x));
  if (opts.some(x => MIX_KEEP.test(x))) return null;
  const talk = [o.solution, o.reveal, o.explanation, o.md, ...(Array.isArray(o.feedback) ? o.feedback : [])].filter(x => typeof x === 'string').join('\n');
  if (MIX_LETTER.test(talk)) return null;
  const p = seededPerm(o.options.length, seed + '|' + opts.join('|'));
  o.options = p.map(i => o.options[i]);
  if (Array.isArray(o.feedback) && o.feedback.length === p.length) o.feedback = p.map(i => o.feedback[i]);
  o.answer = p.indexOf(o.answer); o._perm = p;
  return p;
}
function mixModule(m){
  if (m._mixed) return {};
  const qperm = {};
  const blocks = (bs, seed) => (bs || []).forEach((b, k) => {
    if (!b || typeof b !== 'object') return;
    const s = seed + '/' + k;
    if (['mcq', 'check', 'predict'].includes(b.type)) mixOne(b, s);
    if (Array.isArray(b.slots)) b.slots.forEach((x, j) => mixOne(x, s + '/s' + j));
    if (Array.isArray(b.steps)) b.steps.forEach((x, j) => x && typeof x === 'object' && mixOne(x, s + '/t' + j));
    if (Array.isArray(b.blocks)) blocks(b.blocks, s);
  });
  (m.chapters || []).forEach(c => {
    (c.submodules || []).forEach(sm => blocks(sm.blocks, m.id + '/' + c.id + '/' + sm.id));
    (c.questions || []).forEach(q => { if (q.kind === 'mcq') { const p = mixOne(q, m.id + '/' + q.id); if (p) qperm[(c._cid || c.id) + '|' + q.id] = p; } blocks(q.blocks, m.id + '/' + q.id); });
  });
  m._mixed = 1;
  return qperm;
}
/* saved MCQ answers from before the shuffle point at the old order: move them to the new one */
function remapAttempts(mid, qperm){
  if (!P || !P.attempts || !Object.keys(qperm).length) return 0;
  let n = 0;
  P.attempts.forEach(a => { if (a.mid !== mid || typeof a.resp !== 'number') return; const p = qperm[a.cid + '|' + a.qid]; if (p && p[a.resp] !== undefined) { a.resp = p.indexOf(a.resp); n++; } });
  return n;
}
function addModule(m, bundled, pieces){   // pieces: this file holds parts of chapters, so add to a chapter instead of replacing it (easy.js)
  normaliseModule(m);
  if (!m._mixed) { const qp = mixModule(m); if (P && modules.some(x => x.id === m.id && !x._mixed)) remapAttempts(m.id, qp); }
  const i = modules.findIndex(x => x.id === m.id);
  if (bundled) m._bundled = true;
  if (i < 0) { modules.push(m); return 'added'; }
  const old = modules[i];
  // a module sent in parts (Gemini, ChatGPT): every part has the same id and a "part" number, and each one joins the module already here
  if (m.part != null && !bundled) {
    const byId = new Map(old.chapters.map((c, k) => [c.id, k]));
    m.chapters.forEach(c => { if (!byId.has(c.id)) old.chapters.push(c); else if (pieces) joinChapter(old.chapters[byId.get(c.id)], c); else old.chapters[byId.get(c.id)] = c; });
    const terms = new Set((old.glossary || []).map(g => String(g.term).toLowerCase()));
    (m.glossary || []).forEach(g => { if (!terms.has(String(g.term).toLowerCase())) (old.glossary = old.glossary || []).push(g); });
    const units = new Map((old.syllabus || []).map(u => [u.unit, u]));
    (m.syllabus || []).forEach(u => { const o = units.get(u.unit); if (!o) (old.syllabus = old.syllabus || []).push(u); else if (u.in_module) o.in_module = true; });
    (m.priorities || []).forEach(p => { (old.priorities = old.priorities || []).some(q => q.topic === p.topic && q.chapter === p.chapter) || old.priorities.push(p); });
    ['about', 'exam', 'title'].forEach(k => { if (!old[k] && m[k]) old[k] = m[k]; });
    old.version = m.version || old.version; old._bundled = false;
    return 'joined (part ' + m.part + ')';
  }
  if (bundled && old._bundled === false) return 'kept';          // user replaced it on purpose
  if (bundled && String(old.version||'') === String(m.version||'')) return 'same';
  keepBank(old, m); modules[i] = m; return 'updated';
}

/* ---------- markdown ---------- */
function inline(s){
  s = esc(s);
  const codes = [];
  s = s.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return '\u0000'+(codes.length-1)+'\u0000'; });
  const tex = [];
  s = s.replace(/\\\$/g, '\u0002').replace(/\$\$([^$]+)\$\$/g, (_, x) => { tex.push(texHtml(x.replace(/\u0002/g, '\\$'), true)); return '\u0001'+(tex.length-1)+'\u0001'; })
       .replace(/\$([^$\n]+)\$/g, (_, x) => { tex.push(texHtml(x.replace(/\u0002/g, '\\$'))); return '\u0001'+(tex.length-1)+'\u0001'; })
       .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
       .replace(/__([^_]+)__/g, '<strong>$1</strong>')
       .replace(/\+\+(?=\S)([^+\n]*[^+\s])\+\+(?!\w)/g, '<u>$1</u>')
       .replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, '$1<em>$2</em>')
       .replace(/(^|[^_\w])_([^_\n]+)_(?!\w)/g, '$1<em>$2</em>')
       .replace(/\[([^\]]+)\]\((https?:[^)\s]+|#[^)\s]*)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
       .replace(/  \n|\\\n/g, '<br>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => '<code>'+codes[+i].replace(/\u0002/g, '\\$')+'</code>').replace(/\u0001(\d+)\u0001/g, (_, i) => tex[+i]).replace(/\u0002/g, '$');
}
const TEX = {Delta:'Δ',delta:'δ',times:'×',cdot:'·',div:'÷',le:'≤',leq:'≤',ge:'≥',geq:'≥',ne:'≠',neq:'≠',approx:'≈',infty:'∞',rightarrow:'→',to:'→',Rightarrow:'⇒',uparrow:'↑',downarrow:'↓',pm:'±',alpha:'α',beta:'β',pi:'π',sum:'Σ',propto:'∝',quad:' ',',':' '};
function texLite(x){
  return x.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '($1)/($2)').replace(/\\text\{([^{}]*)\}/g, '$1')
    .replace(/\\([A-Za-z]+|,)/g, (m, w) => TEX[w] != null ? TEX[w] : m)
    .replace(/_\{([^{}]*)\}|_(\w)/g, (m, a, b) => '<sub>' + (a || b) + '</sub>').replace(/\^\{([^{}]*)\}|\^(\w)/g, (m, a, b) => '<sup>' + (a || b) + '</sup>');
}
function md(src){
  if (src == null) return '';
  if (Array.isArray(src)) src = src.join('\n');
  const L = String(src).replace(/\r/g,'').split('\n');
  let out = '', i = 0;
  const isTable = l => /^\s*\|.*\|\s*$/.test(l);
  const listRe = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
  while (i < L.length){
    let l = L[i];
    if (!l.trim()) { i++; continue; }
    if (/^```/.test(l)) { let b = []; i++; while (i < L.length && !/^```/.test(L[i])) b.push(L[i++]); i++; out += '<pre><code>'+esc(b.join('\n'))+'</code></pre>'; continue; }
    let h = l.match(/^(#{1,4})\s+(.*)/); if (h) { const n = Math.min(4, h[1].length+1); out += `<h${n}>${inline(h[2])}</h${n}>`; i++; continue; }
    if (/^\s*(---|\*\*\*)\s*$/.test(l)) { out += '<hr>'; i++; continue; }
    if (isTable(l)) {
      const rows = []; while (i < L.length && isTable(L[i])) rows.push(L[i++]);
      const cells = r => r.trim().replace(/^\||\|$/g,'').split('|').map(c => c.trim());
      let head = null, body = rows;
      if (rows.length > 1 && /^[\s|:-]+$/.test(rows[1])) { head = cells(rows[0]); body = rows.slice(2); }
      out += '<table>' + (head ? '<tr>'+head.map(c=>'<th>'+inline(c)+'</th>').join('')+'</tr>' : '') + body.map(r => '<tr>'+cells(r).map(c=>'<td>'+inline(c)+'</td>').join('')+'</tr>').join('') + '</table>';
      continue;
    }
    if (/^>\s?/.test(l)) { const b = []; while (i < L.length && /^>\s?/.test(L[i])) b.push(L[i++].replace(/^>\s?/,'')); out += '<blockquote>'+md(b.join('\n'))+'</blockquote>'; continue; }
    if (listRe.test(l)) {
      // nested lists by indentation
      const stack = [];
      while (i < L.length && (listRe.test(L[i]) || (L[i].trim() && /^\s{2,}/.test(L[i]) && stack.length))) {
        const m = L[i].match(listRe);
        if (!m) { out += ' '+inline(L[i].trim()); i++; continue; }
        const ind = m[1].length, tag = /\d/.test(m[2]) ? 'ol' : 'ul';
        while (stack.length && ind < stack[stack.length-1].ind) { out += '</li></'+stack.pop().tag+'>'; }
        if (!stack.length || ind > stack[stack.length-1].ind) { stack.push({ind, tag}); out += '<'+tag+'><li>'; }
        else out += '</li><li>';
        out += inline(m[3]); i++;
      }
      while (stack.length) out += '</li></'+stack.pop().tag+'>';
      continue;
    }
    const p = [L[i++]]; while (i < L.length && L[i].trim() && !/^(#{1,4}\s|```|>|\s*\|)/.test(L[i]) && !listRe.test(L[i])) p.push(L[i++]);
    out += '<p>'+inline(p.join('\n')).replace(/\n/g,' ')+'</p>';
  }
  return out;
}
const mdi = s => { const h = md(s); return h.startsWith('<p>') && h.indexOf('<p>',1) < 0 ? h.slice(3,-4) : h; };

/* ---------- safe expression compiler for plot blocks ---------- */
const MATHF = ['sin','cos','tan','asin','acos','atan','sqrt','abs','log','exp','min','max','pow','floor','ceil','round','sign'];
function compileExpr(expr, vars){
  const src = String(expr).replace(/[−–]/g,'-').replace(/[·×]/g,'*').replace(/\^/g,'**').replace(/\bln\(/g,'log(')
    .replace(/(^|[(,?:<>=])(\s*)-/g, (_, a, s) => a + s + '0-');   // JavaScript refuses "-x**2"; "0-x**2" is what people mean
  const toks = src.match(/[A-Za-z_]\w*|(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|\*\*|[-+*/%(),<>=?:!&|]|\s+/g) || [];   // no "." outside numbers, so no way to reach an object's properties
  if (toks.join('') !== src || vars.some(v => !/^[A-Za-z_]\w*$/.test(v))) throw new Error('bad characters in '+expr);
  for (const t of toks) if (/^[A-Za-z_]/.test(t) && !vars.includes(t) && !MATHF.includes(t) && t !== 'PI' && t !== 'E') throw new Error('unknown name '+t+' in '+expr);
  const body = toks.map(t => (MATHF.includes(t) || t==='PI' || t==='E') ? 'Math.'+t : t).join('');
  return new Function(...vars, '"use strict";return ('+body+');');
}

/* ---------- block renderers ---------- */
function renderBlock(b, ctx){
  const d = document.createElement('div'); d.className = 'block';
  try {
    switch (b.type) {
      case 'md': case 'text': d.innerHTML = '<div class="md">'+md(b.md || b.text)+'</div>'; break;
      case 'callout': {
        const tone = b.tone || b.kind || 'tip';
        const lbl = b.label || ({tip:'Tip', trap:'Trap', exam:'Exam focus', def:'Definition', note:'Note', rule:'Rule'}[tone] || tone);
        d.innerHTML = `<div class="callout ${esc(tone)}"><div class="lbl">${esc(lbl)}</div><div class="md">${md(b.md || b.text)}</div></div>`; break;
      }
      case 'table': {
        const head = b.head || b.headers || [];
        d.innerHTML = (b.title ? `<h3>${inline(b.title)}</h3>` : '') + '<table class="tbl">' + (head.length ? '<tr>'+head.map(h=>'<th>'+inline(h)+'</th>').join('')+'</tr>' : '') + (b.rows||[]).map(r => '<tr>'+r.map(c=>'<td>'+mdi(String(c))+'</td>').join('')+'</tr>').join('') + '</table>';
        break;
      }
      case 'interactive': case 'html': { const f = interactive(b); f._ctx = ctx; d.appendChild(gated(b, f, ctx)); break; }
      case 'screen': d.appendChild(screenHead(b, '')); break;
      case 'predict': d.appendChild(predictGate(b, ctx)); break;
      case 'cloze': d.appendChild(clozeBlock(b, ctx)); break;
      case 'faded': d.appendChild(fadedBlock(b, ctx)); break;
      case 'sort': d.appendChild(sortBlock(b, ctx)); break;
      case 'chain': d.appendChild(chainBlock(b, ctx)); break;
      case 'anatomy': d.appendChild(anatomyBlock(b, ctx)); break;
      case 'basis': d.appendChild(basisBlock(b, ctx)); break;
      case 'steps': d.appendChild(stepsBlock(b)); break;
      case 'plot': { d.appendChild(gated(b, plotBlock(b), ctx)); const dz = b.desmos || plotToDesmos(b); if (dz && dz.expressions.length) { const r = document.createElement('div'); r.className = 'dzrow'; r.appendChild(desmosButton(dz, '📈 Open in Desmos')); d.appendChild(r); } break; }
      case 'desmos': d.appendChild(desmosBlock(b)); break;
      case 'desmos3d': d.appendChild(gated(b, desmosBlock(b, true), ctx)); break;
      case 'run': d.appendChild(gated(b, runBlock(b, ctx), ctx)); break;
      case 'scene3d': d.appendChild(gated(b, sceneBlock(b), ctx)); break;
      case 'image': case 'svg': d.innerHTML = (b.svg ? cleanHtml(b.svg) : `<img src="${esc(b.src)}" alt="${esc(b.alt||'')}" style="max-width:100%;border-radius:10px">`) + (b.caption ? `<div class="small muted">${inline(b.caption)}</div>` : ''); break;
      case 'mcq': case 'check': d.appendChild(inlineCheck(b, ctx)); break;
      default: d.innerHTML = `<div class="callout trap"><div class="lbl">Block type “${esc(b.type)}” is not a thing. Whoever wrote this module made it up.</div></div>`;
    }
  } catch (e) { d.innerHTML = `<div class="callout trap"><div class="lbl">Block error</div>${esc(e.message)}</div>`; }
  const more = b.type === 'run' || b.type === 'scene3d' ? null : extraButtons(b, ctx); if (more) d.appendChild(more);
  return d;
}
/* interactives get the app's theme: CSS variables, the theme's fonts and the zb kit (src/ifkit.js), refreshed live on theme changes */
const IF_KEYS = ['bg','bg2','card','card2','line','line2','text','strong','muted','dim','acc','acc-t','on-acc','acc2','ok','bad','warn','c1','c2','c3','c4','c5','hl','font','display','mono','r'];
const IF_FONTS = new Map();
function ifTheme(){
  const cs = getComputedStyle(document.documentElement), v = {};
  IF_KEYS.forEach(k => v[k] = cs.getPropertyValue('--' + k).trim());
  v.dark = document.documentElement.classList.contains('light') ? 0 : 1; return v;
}
function ifFonts(v){
  const want = (v.font + ',' + v.display + ',' + v.mono).toLowerCase(), key = want;
  if (IF_FONTS.has(key)) return IF_FONTS.get(key);
  let out = '';
  for (const sh of document.styleSheets) { let rules; try { rules = sh.cssRules; } catch(e) { continue; }
    for (const r of rules) if (r.type === 5) { const fam = r.style.getPropertyValue('font-family').replace(/['"]/g, '').trim().toLowerCase(); if (fam && want.includes(fam)) out += r.cssText; } }
  IF_FONTS.set(key, out); return out;
}
const IF_CSS = `html,body{margin:0}
html.zb-base body{background:var(--card);color:var(--text);font:14.5px/1.5 var(--font);padding:12px 14px;box-sizing:border-box}
html.zb-base *{box-sizing:border-box}
html.zb-base h1,html.zb-base h2,html.zb-base h3{font-family:var(--display);letter-spacing:-.01em;margin:0 0 .4em;line-height:1.15}
html.zb-base button,.zb-btn{font:600 13px var(--font);color:var(--text);background:var(--card2);border:1px solid var(--line2);border-radius:calc(var(--r)*.7);padding:7px 13px;cursor:pointer;transition:background .15s,border-color .15s,transform .1s}
html.zb-base button:hover,.zb-btn:hover{border-color:var(--acc)}html.zb-base button:active,.zb-btn:active{transform:translateY(1px)}
html.zb-base button.pri,.zb-btn.pri{background:var(--acc);color:var(--on-acc);border-color:var(--acc)}
html.zb-base button.on,.zb-btn.on{background:var(--hl);border-color:var(--acc)}
html.zb-base button:focus-visible,html.zb-base input:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
html.zb-base input[type=range]{accent-color:var(--acc)}
html.zb-base input[type=number],html.zb-base input[type=text],html.zb-base select{font:inherit;color:var(--text);background:var(--bg2);border:1px solid var(--line2);border-radius:calc(var(--r)*.6);padding:6px 9px}
html.zb-base table{border-collapse:collapse;font-size:13.5px;font-variant-numeric:tabular-nums}
html.zb-base th,html.zb-base td{border-bottom:1px solid var(--line);padding:5px 10px;text-align:right}html.zb-base th{color:var(--muted);font-weight:600}
html.zb-base tr.on td{background:var(--hl);color:var(--strong)}
.zb-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.zb-col{display:flex;flex-direction:column;gap:8px}
.zb-grid2{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:14px;align-items:start}@media (max-width:560px){.zb-grid2{grid-template-columns:1fr}}
.zb-card{background:var(--bg2);border:1px solid var(--line);border-radius:var(--r);padding:10px 12px}
.zb-big{font:800 26px/1.1 var(--display);color:var(--strong);font-variant-numeric:tabular-nums}
.zb-muted{color:var(--muted)}.zb-ok{color:var(--ok)}.zb-bad{color:var(--bad)}.zb-acc{color:var(--acc-t)}
.zb-tag{display:inline-block;font:600 12px var(--font);padding:3px 9px;border-radius:99px;background:var(--hl);color:var(--strong)}
.zb-slider{display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:center;font:600 13px var(--font);color:var(--muted);margin:4px 0}
.zb-slider input{width:100%;accent-color:var(--acc);margin:0}
.zb-out{font:700 13px var(--mono);color:var(--strong);min-width:4ch;text-align:right;font-variant-numeric:tabular-nums}
.zb-plot{width:100%;display:block;font-family:var(--font);touch-action:none;user-select:none}
.zb-grid line{stroke:var(--line);stroke-width:1}.zb-tick{font-size:11px;fill:var(--dim)}
.zb-axis{stroke:var(--line2);stroke-width:1.5}.zb-axlab{font-size:12px;font-weight:600;fill:var(--muted)}
.zb-clab{font-size:12.5px;font-weight:700}.zb-plab{font:700 12px var(--mono);fill:var(--strong)}
.zb-ghost{fill:none;stroke:var(--dim);stroke-width:1.6;stroke-dasharray:3 5;opacity:.7}
.zb-guide{stroke:var(--muted);stroke-dasharray:3 4;stroke-width:1}
.zb-drag{cursor:grab}.zb-drag:active{cursor:grabbing}.zb-halo{pointer-events:none}
.zb-curve{transition:d .25s ease}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}`;
const IF_CSP = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; worker-src blob:; connect-src data: blob:";
function ifDoc(html, lib){
  const v = ifTheme(), kit = (document.getElementById('zb-ifkit') || {}).textContent || '';
  // first thing in the document, before anything the module wrote, so it always applies: no network, no outside files, inline code only
  const head = `<meta http-equiv="Content-Security-Policy" content="${IF_CSP}"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style id="zb-fonts">${ifFonts(v)}</style><style>${IF_CSS}</style><script>window.__zbTheme=${JSON.stringify(v)}<\/script><script>${kit}<\/script>${lib ? `<script>${lib}<\/script>` : ''}`;
  if (!/<html|<body|<!doctype/i.test(html)) return `<!doctype html><html class="zb-base"><head>${head}</head><body>${html}</body></html>`;
  return '<!doctype html>' + head + html;   // the browser folds the page's own <html> and <head> into this one
}
addEventListener('zb-theme', () => { const v = ifTheme(), fonts = ifFonts(v); $$('.ifr iframe').forEach(f => { try { f.contentWindow.postMessage({zbTheme: v, zbFonts: fonts}, '*'); } catch(e) {} }); });
function interactive(b){
  const w = document.createElement('div'); w.className = 'ifr';
  const h = b.height || 420, html = b.html || '';
  w.innerHTML = `<div class="hd"><b>${esc(b.title||'Interactive')}</b><span class="spacer"></span><button class="btn sm ghost" data-a="reset">↺ Reset</button><button class="btn sm ghost" data-a="full">⤢ Expand</button></div>`;
  const f = document.createElement('iframe');
  f.setAttribute('sandbox', 'allow-scripts');
  f.style.height = h + 'px';
  // an older full page with its own hard-coded colours stays a dark screen; anything using the theme variables or the kit follows the theme
  if (/<html|<body|<!doctype/i.test(html) && !/var\(--|zb\.|zb-base/.test(html)) w.classList.add('dark');
  const fill = () => b.use3d ? three().then(lib => { f.srcdoc = ifDoc(html, lib); }) : (f.srcdoc = ifDoc(html));   // use3d: three.js and zb.scene3d
  fill();
  w.appendChild(f);
  w.addEventListener('click', e => {
    const a = e.target.closest('[data-a]'); if (!a) return;
    if (a.dataset.a === 'reset') { f.srcdoc = ''; setTimeout(fill, 30); }
    if (a.dataset.a === 'full') { w.classList.toggle('full'); a.textContent = w.classList.contains('full') ? '✕ Close' : '⤢ Expand'; }
  });
  return w;
}
function stepsBlock(b){
  const w = document.createElement('div'); w.className = 'steps card';
  const steps = b.steps || [];
  w.innerHTML = (b.title ? `<h3 style="margin-top:0">${inline(b.title)}</h3>` : '') + steps.map((s,i) => `<div class="step md"><span class="pill acc">Step ${i+1}</span> ${md(s)}</div>`).join('') +
    `<div class="row" style="margin-top:10px"><button class="btn sm" data-a="next">Next step ▸</button><button class="btn sm ghost" data-a="all">Show all</button><span class="small muted" data-c></span></div>`;
  let n = 0; const S = $$('.step', w);
  const upd = () => { S.forEach((s,i) => s.classList.toggle('on', i < n)); $('[data-c]', w).textContent = n+' / '+S.length; $('[data-a=next]', w).disabled = n >= S.length; };
  w.addEventListener('click', e => { const a = e.target.closest('[data-a]'); if (!a) return; n = a.dataset.a === 'all' ? S.length : Math.min(S.length, n+1); upd(); });
  upd(); return w;
}
function plotBlock(b){
  const W = 640, H = b.height ? Math.max(200, Math.min(600, b.height)) : 360, pad = 42;
  const [x0, x1] = b.x || [0,10], [y0, y1] = b.y || [0,10];
  const params = b.params || [];
  const vals = {}; params.forEach(p => vals[p.id] = +(p.value != null ? p.value : p.min));
  const vars = ['x', ...params.map(p => p.id)];
  const curves = (b.curves||[]).map(c => ({...c, f: compileExpr(c.expr, vars)}));
  const pts = (b.points||[]).map(p => ({...p, fx: compileExpr(p.x, vars.slice(1)), fy: compileExpr(p.y, vars.slice(1))}));
  const colors = ['var(--c1)','var(--c4)','var(--c2)','var(--c3)','var(--c5)','var(--acc2)'];
  const w = document.createElement('div'); w.className = 'plot'; w._id = uid();
  const sx = x => pad + (x-x0)/(x1-x0)*(W-pad-12), sy = y => H-pad - (y-y0)/(y1-y0)*(H-pad-12);
  function draw(){
    const pv = params.map(p => vals[p.id]);
    const cid = 'clp' + w._id;
    let s = `<svg viewBox="0 0 ${W} ${H}" font-family="system-ui" font-size="11"><defs><clipPath id="${cid}"><rect x="${pad}" y="6" width="${W-pad}" height="${H-pad+1}"/></clipPath></defs>`;
    for (let k=0;k<=5;k++){ const gx = x0+(x1-x0)*k/5, gy = y0+(y1-y0)*k/5;
      s += `<line x1="${sx(gx)}" y1="${sy(y0)}" x2="${sx(gx)}" y2="${sy(y1)}" style="stroke:var(--line)"/><text x="${sx(gx)}" y="${H-pad+15}" style="fill:var(--dim)" text-anchor="middle">${+gx.toFixed(2)}</text>`;
      s += `<line x1="${sx(x0)}" y1="${sy(gy)}" x2="${sx(x1)}" y2="${sy(gy)}" style="stroke:var(--line)"/><text x="${pad-6}" y="${sy(gy)+4}" style="fill:var(--dim)" text-anchor="end">${+gy.toFixed(2)}</text>`; }
    s += `<line x1="${sx(x0)}" y1="${sy(y0)}" x2="${sx(x1)}" y2="${sy(y0)}" style="stroke:var(--muted)"/><line x1="${sx(x0)}" y1="${sy(y0)}" x2="${sx(x0)}" y2="${sy(y1)}" style="stroke:var(--muted)"/>`;
    if (b.xLabel) s += `<text x="${W-12}" y="${H-6}" style="fill:var(--muted)" text-anchor="end">${esc(b.xLabel)}</text>`;
    if (b.yLabel) s += `<text x="${pad}" y="10" style="fill:var(--muted)">${esc(b.yLabel)}</text>`;
    curves.forEach((c, ci) => {
      const col = esc(c.color || colors[ci % colors.length]); let d = '', pen = false, lx = 0, ly = 0;
      for (let k=0;k<=300;k++){ const x = x0 + (x1-x0)*k/300; let y; try { y = c.f(x, ...pv); } catch(e){ y = NaN; }
        if (!isFinite(y) || y < y0-(y1-y0) || y > y1+(y1-y0)) { pen = false; continue; }
        const X = sx(x), Y = Math.max(-H, Math.min(2*H, sy(y))); d += (pen ? 'L' : 'M') + X.toFixed(1)+' '+Y.toFixed(1); pen = true; lx = X; ly = Y; }
      s += `<path clip-path="url(#${cid})" d="${d}" fill="none" style="stroke:${col}" stroke-width="2.4" ${c.dash ? 'stroke-dasharray="6 5"' : ''}/>`;
      ly = Math.max(14, Math.min(H-pad-4, ly)); if (c.label && pen) s += `<text x="${Math.min(lx+4, W-60)}" y="${Math.max(12, Math.min(H-pad-4, ly))}" fill="${col}" font-weight="600">${esc(c.label)}</text>`;
    });
    pts.forEach(p => { let X, Y; try { X = p.fx(...pv); Y = p.fy(...pv); } catch(e){ return; } if (!isFinite(X)||!isFinite(Y)) return;
      s += `<line x1="${sx(X)}" y1="${sy(Y)}" x2="${sx(X)}" y2="${sy(y0)}" style="stroke:var(--muted)" stroke-dasharray="3 3"/><line x1="${sx(X)}" y1="${sy(Y)}" x2="${sx(x0)}" y2="${sy(Y)}" style="stroke:var(--muted)" stroke-dasharray="3 3"/>`;
      s += `<circle cx="${sx(X)}" cy="${sy(Y)}" r="5" style="fill:${esc(p.color||'var(--strong)')}"/><text x="${sx(X)+8}" y="${sy(Y)-8}" style="fill:var(--text)">${esc(p.label||'')} (${+X.toFixed(2)}, ${+Y.toFixed(2)})</text>`; });
    s += '</svg>';
    $('.svg', w).innerHTML = s;
  }
  w.innerHTML = (b.title ? `<div style="font-weight:600;margin-bottom:6px">${inline(b.title)}</div>` : '') + '<div class="svg"></div>' +
    (params.length ? '<div class="ctl">' + params.map(p => `<label>${esc(p.label||p.id)} <input type="range" min="${p.min}" max="${p.max}" step="${p.step||((p.max-p.min)/100)}" value="${vals[p.id]}" data-p="${esc(p.id)}"><span class="mono" data-v="${esc(p.id)}">${vals[p.id]}</span></label>`).join('') + '</div>' : '') +
    (b.caption ? `<div class="small muted md" style="margin-top:8px">${md(b.caption)}</div>` : '');
  w.addEventListener('input', e => { const p = e.target.dataset.p; if (!p) return; vals[p] = +e.target.value; $(`[data-v="${p}"]`, w).textContent = e.target.value; draw(); });
  draw(); return w;
}
function inlineCheck(b, ctx){
  const w = document.createElement('div'); w.className = 'card'; lxStart(w);
  w.innerHTML = `<div class="small muted" style="margin-bottom:6px">Quick check</div><div class="md">${md(b.stem||b.q)}</div>` +
    (b.options||[]).map((o,i) => `<button class="opt" data-i="${i}"><span class="l">${'ABCDEFGH'[i]}</span><span class="md">${mdi(o)}</span></button>`).join('') + '<div data-s></div>';
  w.addEventListener('click', e => { const o = e.target.closest('.opt'); if (!o || o.disabled) return;
    const i = +o.dataset.i; $$('.opt', w).forEach((x,k) => { x.disabled = true; if (k === b.answer) x.classList.add('right'); else if (k === i) x.classList.add('wrong'); });
    const fb = (b.feedback || [])[i];
    $('[data-s]', w).innerHTML = `<div class="verdict ${i===b.answer?'ok':'bad'}">${i===b.answer?'Yep.':'Nope.'}</div>` + (fb ? `<div class="md small" style="margin-top:6px">${md(fb)}</div>` : '') + (b.solution ? `<div class="md small muted" style="margin-top:6px">${md(b.solution)}</div>` : '');
    linkTerms($('[data-s]', w)); lxRecord(ctx, {ok: i === b.answer, score: i === b.answer ? 1 : 0, ms: lxMs(w), pick: i}); });
  return w;
}

/* ---------- analytics helpers ---------- */
const aKey = (mid, qid) => mid + '/' + qid;
function attemptsFor(m, cid){ if (typeof m === 'string') m = modById(m); if (!m) return []; return P.attempts.filter(a => { const c = chapOfA(m, a); return c && (!cid || c.id === cid); }); }
function latestByQ(atts){ const m = {}; atts.forEach(a => { if (!m[a.qid] || m[a.qid].ts < a.ts) m[a.qid] = a; }); return m; }
function summarise(atts){
  const n = atts.length, score = atts.reduce((s,a) => s + a.score, 0), hes = atts.filter(a => a.hesitant).length;
  const shaky = atts.filter(a => a.score >= 1 && a.hesitant).length, solid = atts.filter(a => a.score >= 1 && !a.hesitant).length, partial = atts.filter(a => a.score > 0 && a.score < 1).length;
  const time = atts.reduce((s,a) => s + a.timeMs, 0);
  return {n, score, partial, acc: n ? score/n : 0, hes, shaky, solid, wrong: atts.filter(a => a.score < 1).length, time, avg: n ? time/n : 0};
}
function isPYQ(q){ const s = String(q.source||''); return /pyq|isc|board|specimen|council|20\d\d|19\d\d/i.test(s) && !/^original/i.test(s); }
function chapterReadFrac(m, c){ const s = c.submodules.length; if (!s) return 1; return c.submodules.filter(x => P.read[ck(m,c)+'/'+x.id]).length / s; }
function mugKey(m, c, card){ return ck(m, c)+'/'+hash(card.q); }
function chapterMugFrac(m, c){ if (!c.mug.length) return null; return c.mug.filter(x => (P.mug[mugKey(m,c,x)]||{}).k === 2).length / c.mug.length; }
function chapterMastery(m, c){
  const lat = Object.values(latestByQ(attemptsFor(m, c.id)));
  const qn = c.questions.length;
  const qm = qn ? lat.reduce((s,a) => s + (a.score >= 1 ? (a.hesitant ? .6 : 1) : a.score*.5), 0) / qn : null;
  const rd = chapterReadFrac(m, c), mg = chapterMugFrac(m, c);
  const parts = [[rd, .25], [mg, .2], [qm, .55]].filter(p => p[0] != null);
  const tw = parts.reduce((s,p) => s + p[1], 0);
  return {read: rd, mug: mg, q: qm, seen: lat.length, total: qn, overall: tw ? parts.reduce((s,p) => s + p[0]*p[1], 0)/tw : 0};
}
function chapterWeight(m, c){
  if (c.marks) return +c.marks;
  const pr = (m.priorities||[]).find(p => p.chapter === c.id || (p.topic && c.title && p.topic.toLowerCase().includes(c.title.toLowerCase().slice(0,12))));
  if (pr) return pr.marks ? +pr.marks || LEVELW[pr.level]||2 : LEVELW[pr.level]||2;
  return LEVELW[c.priority] || 2;
}

/* ---------- UI shell ---------- */
const app = () => $('#app');
function toast(msg, ms=2600){ const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), ms); return t; }
function crumbs(parts){ $('#crumbs').innerHTML = parts.map(p => p[1] ? `<a href="${p[1]}">${esc(p[0])}</a>` : `<span>${esc(p[0])}</span>`).join('<span class="sep">/</span>'); }
function modal(html){ const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div class="box">${html}</div>`; m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) m.remove(); }); document.body.appendChild(m); return m; }
function moduleTabs(m, on){
  const t = [['Chapters',''],['Syllabus','syllabus'],['What to study first','marks'],['Mug ts up','mug'],[bbOn(m) ? 'Blackbook' : 'Practice','practice'],['Stats','stats']];
  return '<div class="tabs">' + t.map(([n,k]) => `<a href="#/m/${m.id}${k?'/'+k:''}" class="${on===k?'on':''}">${n}</a>`).join('') + '</div>';
}
function modTitle(m){ return m.title || m.subject || m.id; }
function modHeader(m){
  return `<div class="kick">${esc(m.board||'')}${m.class ? ` · ${esc(clsName(m.class))}` : ''}</div><h1>${esc(modTitle(m))}</h1>`;
}
/* syllabus text → structured, readable HTML: units, topics, items, and scope notes like "(meaning only)" as tags */
function splitTop(str, seps){ const out = []; let d = 0, cur = ''; for (const ch of str) { if ('([{'.includes(ch)) d++; if (')]}'.includes(ch)) d = Math.max(0, d - 1); if (!d && seps.includes(ch)) { out.push(cur); cur = ''; continue; } cur += ch; } out.push(cur); return out.map(x => x.trim()).filter(Boolean); }
function scopeTags(h){ return h.replace(/\(([^()]{3,80})\)/g, (all, x) => /only|not required|not for testing|concept|meaning|diagram|explanation|numerical|understanding|simple|elementary|excluding|including|with|without|approach/i.test(x) ? `<span class="scope${/only|not |excluding|without/i.test(x) ? ' lim' : ''}">${x}</span>` : all); }
function fmtSyllabus(text){
  if (!text) return '<p class="muted">No syllabus text here yet.</p>';
  if ((String(text).match(/^\s*([-*]|\d+\.)\s/gm) || []).length >= 2) return '<div class="md syl-md">' + md(text) + '</div>';
  const link = []; text = String(text).replace(/\*\(([^)]*)\)\*/g, '[Note: $1]').replace(/\[(Linked|Note|See)[^\]]*\]/gi, m => { link.push(m.slice(1, -1)); return ''; });
  let h = '<div class="syl">';
  String(text).split(/\n\s*\n/).forEach(par => {
    // "(i) Demand:" style sub-units
    const segs = par.split(/\s(?=\((?:i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii)\)\s)/);
    segs.forEach(seg => {
      let roman = ''; seg = seg.trim().replace(/^\(((?:i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii))\)\s+/, (_, r) => { roman = r; return ''; });
      seg = seg.replace(/^\d+\.\s+([A-Z][^.(:]{3,50}?)\s(?=\(|[A-Z])/, (_, t) => { h += `<div class="syl-unit">${esc(t)}</div>`; return ''; });
      splitTop(seg, '.').forEach(sent => {
        let head = '', body = sent;
        const m = /^([^:;]{3,70}?):\s+(.+)$/.exec(sent); if (m) { head = m[1]; body = m[2]; }
        const items = splitTop(body, ';,').length > 1 && body.length > 90 ? splitTop(body, ';') : [body];
        h += `<div class="syl-topic">${roman ? `<span class="syl-r">${esc(roman)}</span>` : ''}${head ? `<b>${scopeTags(inline(head))}</b>` : ''}` +
          (items.length > 1 ? `<ul>${items.map(x => `<li>${scopeTags(inline(x))}</li>`).join('')}</ul>` : `<span class="syl-t">${scopeTags(inline(items[0]))}</span>`) + '</div>';
        roman = '';
      });
    });
  });
  link.forEach(l => h += `<div class="syl-link">${scopeTags(inline(l))}</div>`);
  return h + '</div>';
}

/* ---------- views ---------- */
const LOGO = `<h1 class="zlogo big" aria-label="zeroBloat"><span class="z1">zero</span><span class="z2">Bloat</span><span class="zc" aria-hidden="true"></span></h1>`;
/* completion = lessons read, nothing else (Raghav, 2.8.1): drills, questions and mug cards count in stats and mastery, never here.
   null for a chapter with no lessons, so a drill-only chapter can't show as done. */
function chapterDone(m, c){ return c.submodules.length ? chapterReadFrac(m, c) : null; }
function subjDone(m){ let n = 0, r = 0; m.chapters.forEach(c => { n += c.submodules.length; r += c.submodules.filter(x => P.read[ck(m,c)+'/'+x.id]).length; }); return n ? r / n : 0; }
function subjMastery(m){ const ms = m.chapters.map(c => chapterMastery(m, c).overall); return ms.length ? ms.reduce((a,b)=>a+b,0)/ms.length : 0; }
function nextLesson(m){ for (const c of m.chapters) for (const s of c.submodules) if (!P.read[ck(m,c)+'/'+s.id]) return {c, s}; return null; }
/* viewHome and viewSettings live in home.js */
function viewModule(m){
  crumbs([['Library','#/'],[modTitle(m)]]);
  const ov = subjDone(m), nx = nextLesson(m);
  let h = modHeader(m) + `<div class="subj-sum"><div class="bar"><i style="width:${pct(ov,1)}%"></i></div><span class="small muted">${pct(ov,1)}% of lessons read · ${levelCount(m)}</span>${etaTag(lessonTimes(m, m.chapters), true)}<span class="spacer"></span>${nx ? `<a class="btn sm pri" href="#/m/${m.id}/c/${nx.c.id}/${nx.s.id}">Continue: ${esc(nx.s.title)} ▸</a>` : ''}</div>` + moduleTabs(m, '');
  h += unitGroups(m).map(g => unitHead(m, g) + `<div class="grid">` + g.chapters.map(([c, i]) => {
    const ms = chapterMastery(m, c), pr = c.priority || (m.priorities||[]).find(p => p.chapter === c.id)?.level;
    return `<a class="card" style="--cc:${chapColor(i)}" href="#/m/${m.id}/c/${c.id}"><div class="row" style="align-items:flex-start"><span class="cno"><span class="lv">Chapter</span><span class="cnum">${String(i+1).padStart(2,'0')}</span></span><span class="spacer"></span>${pr?`<span class="pill ${esc(pr)}">${esc(pr)}</span>`:''}${c.marks?`<span class="pill">${c.marks} mark${c.marks == 1 ? '' : 's'}</span>`:''}</div>
      <h3 style="margin-top:14px;font-size:18px">${esc(c.title)}</h3>
      ${twin(m, c) ? `<div class="small dim">from ${esc(c._pack)}</div>` : ''}<div class="small muted">${nOf(c.submodules.length, 'lesson')} · ${nOf(c.mug.length, 'mug card')}${c.questions.length ? ` · ${c.questions.length} Qs` : ''}</div>${etaTag(lessonTimes(m, [c]))}
      <div class="bar" style="margin-top:12px"><i style="width:${pct(chapterDone(m, c) || 0,1)}%"></i></div>
      <div class="small dim" style="margin-top:6px">${c.submodules.length ? `Read ${pct(ms.read,1)}%` : 'No lessons'}${ms.mug!=null?` · Mug ${pct(ms.mug,1)}%`:''}${ms.total ? ` · Qs ${ms.seen}/${ms.total}` : ''}</div></a>`;
  }).join('') + '</div>').join('');
  const left = (m.units || []).filter(u => !u.chapters.length).length;
  if (left) h += `<p class="small muted unit-left"><a href="#/m/${m.id}/syllabus">${nOf(left, 'more unit')}</a> on the syllabus ${left === 1 ? 'has' : 'have'} no chapters here yet.</p>`;
  if (m._mods && m._mods.length > 1) h += `<details class="about"><summary>Which module files this comes from</summary><ul class="small">${m._mods.map(x => `<li><b>${esc(x.title || x.id)}</b>: ${x.chapters.map(c => esc(c.title)).join(', ')}</li>`).join('')}</ul></details>`;
  if (m._notes && m._notes.length) h += m._notes.map(n => `<details class="about"><summary>Study notes · ${esc(n.title)}</summary><div class="md">${md(n.md)}</div></details>`).join('');
  app().innerHTML = h;
}
function viewSyllabus(m){
  crumbs([['Library','#/'],[modTitle(m),'#/m/'+m.id],['Syllabus']]);
  let h = modHeader(m) + moduleTabs(m, 'syllabus');
  const syl = m.syllabus;
  if (Array.isArray(syl) && syl.length) {
    const tot = syl.reduce((s,u) => s + (+u.marks||0), 0);
    h += `<p class="muted">The full ${esc(m.subject)} syllabus. Units with a ✓ have chapters in the app; each chapter's own syllabus lives on that chapter.</p>` + syl.map(u => {
      const un = (m.units || []).find(x => x.syl === u), chs = un ? un.chapters.map(x => x[0]) : [], has = u.in_module || chs.length;
      return `<section class="syl-card ${has ? 'in' : ''}"><header><h3>${has ? '<span class="tick-in">✓</span>' : ''}${inline(u.unit||u.title||'')}</h3><span class="spacer"></span>${u.marks!=null?`<span class="pill">${esc(u.marks)} marks${tot ? ` · ${pct(+u.marks, tot)}%` : ''}</span>`:''}</header>
        ${fmtSyllabus(u.text||u.md||'')}${chs.length ? `<div class="syl-chs">Chapters: ${chs.map(c => `<a href="#/m/${m.id}/c/${c.id}/syllabus">${esc(c.title)}</a>`).join(' · ')}</div>` : ''}</section>`; }).join('');
  } else if (syl) h += `<section class="syl-card">${fmtSyllabus(syl)}</section>`;
  else h += '<p class="muted">This subject has no whole-subject syllabus yet. Each chapter still has its own.</p>';
  if (m.source_note) h += `<p class="small dim">${inline(m.source_note)}</p>`;
  app().innerHTML = h; linkTerms(app());
}
function viewMarks(m){
  crumbs([['Library','#/'],[modTitle(m),'#/m/'+m.id],['Marks & priorities']]);
  let h = modHeader(m) + moduleTabs(m, 'marks');
  if (m.exam) h += `<div class="card block md">${md(m.exam)}</div>`;
  if (m.paper && !String(m.exam||'').includes(m.paper)) h += `<div class="card block md">${md(m.paper)}</div>`;
  if (m.study_plan) h += `<h2 style="margin-top:0">The game plan</h2><div class="card block md">${md(m.study_plan)}</div>`;
  if (Array.isArray(m.syllabus) && m.syllabus.some(u => u.marks != null)) {
    const tot = m.syllabus.reduce((s,u) => s + (+u.marks||0), 0);
    h += '<h2 style="margin-top:0">Where the marks live</h2><div class="card">' + m.syllabus.filter(u => u.marks != null).map(u => `<div class="hbar"><span>${inline(u.unit||u.title)}</span><div class="t"><i style="width:${pct(+u.marks,tot)}%;background:linear-gradient(90deg,var(--acc),var(--acc2))"></i></div><span class="small muted">${esc(u.marks)} marks · ${pct(+u.marks,tot)}%</span></div>`).join('') + `<div class="small dim" style="margin-top:6px">Total ${tot}</div></div>`;
  }
  // personalised priority list
  const rows = m.chapters.map(c => { const ms = chapterMastery(m, c), w = chapterWeight(m, c); return {c, ms, w, need: w * (1 - ms.overall)}; }).sort((a,b) => b.need - a.need);
  h += '<h2>Do this next</h2><div class="muted small" style="margin-bottom:8px">Ranked by exam weight × how much you still don\'t know. Start at the top. No, not the easy one you like.</div><div class="card">' + rows.map((r, i) => {
    const todo = [];
    if (r.ms.read < 1) todo.push(`<a href="#/m/${m.id}/c/${r.c.id}">finish lessons (${pct(r.ms.read,1)}%)</a>`);
    if (r.ms.mug != null && r.ms.mug < 1) todo.push(`<a href="#/m/${m.id}/mug/${r.c.id}">mug cards (${pct(r.ms.mug,1)}%)</a>`);
    if (r.ms.total && r.ms.seen < r.ms.total) todo.push(`<a href="#/m/${m.id}/practice/${r.c.id}">${r.ms.total - r.ms.seen} unseen Qs</a>`);
    else if (r.ms.q != null && r.ms.q < .85) todo.push(`<a href="#/m/${m.id}/practice/${r.c.id}">redo wrong & shaky Qs</a>`);
    return `<div class="hbar" style="grid-template-columns:28px 1fr 2fr"><b class="muted">${i+1}</b><span><b>${esc(r.c.title)}</b><br><span class="small dim">mastery ${pct(r.ms.overall,1)}% · weight ${+r.w.toFixed(1)}</span></span><span class="small">${todo.join(' · ') || '<span style="color:var(--ok)">Done. Just re-run the mug cards the night before.</span>'}</span></div>`;
  }).join('') + '</div>';
  if ((m.priorities||[]).length) h += '<h2>What examiners keep asking</h2>' + m.priorities.map(p => `<div class="card block"><div class="row"><b>${inline(p.topic)}</b><span class="spacer"></span>${p.marks!=null?`<span class="pill">${esc(p.marks)} marks</span>`:''}<span class="pill ${esc(p.level||'')}">${esc(p.level||'')}</span></div>${p.why?`<div class="md small muted" style="margin-top:6px">${md(p.why)}</div>`:''}</div>`).join('');
  app().innerHTML = h;
}
function viewChapter(m, c, sid){
  const subs = c.submodules;
  const s = subs.find(x => x.id === sid) || (sid === 'syllabus' ? null : subs[0]);
  const showSyl = sid === 'syllabus' || !subs.length;
  const no = m.chapters.indexOf(c) + 1;
  crumbs([['Library','#/'],[modTitle(m),'#/m/'+m.id],...unitCrumb(m, c),[c.title, '#/m/'+m.id+'/c/'+c.id],[showSyl ? 'Syllabus' : s.title]]);
  const rk = x => ck(m, c)+'/'+x.id;
  let side = `<a href="#/m/${m.id}/c/${c.id}/syllabus" class="${showSyl?'on':''}"><span class="tick">§</span>Syllabus</a><div class="grp">Lessons</div>` +
    subs.map((x,i) => `<a href="#/m/${m.id}/c/${c.id}/${x.id}" class="${!showSyl && x===s?'on':''}"><span class="tick ${P.read[rk(x)]?'done':''}">${P.read[rk(x)]?'✓':i+1}</span><span class="lt">${esc(x.title)}</span>${lessonTime(x).min ? `<span class="lmin">${fmtMin(lessonTime(x).min)}</span>` : ''}</a>`).join('') +
    `<div class="grp">Drill</div><a href="#/m/${m.id}/mug/${c.id}"><span class="tick">◆</span>Mug ts up (${c.mug.length})</a><a href="#/m/${m.id}/practice/${c.id}"><span class="tick">?</span>Practice${c.questions.length || !bbOn(m) ? ` (${c.questions.length})` : ''}</a><a href="#/m/${m.id}/stats/${c.id}"><span class="tick">▤</span>Analytics</a>`;
  app().innerHTML = `<div class="chap" style="--cc:${chapColor(m.chapters.indexOf(c))}"><nav class="side">${side}</nav><article class="content" id="art"></article></div>`;
  const art = $('#art');
  if (showSyl) {
    art.innerHTML = `<div class="kick">Chapter ${no}</div><h1>${esc(c.title)}</h1><div class="row" style="margin:6px 0 18px">${c.marks?`<span class="pill">${c.marks} mark${c.marks == 1 ? '' : 's'}</span>`:''}${c.priority?`<span class="pill ${esc(c.priority)}">${esc(c.priority)} priority</span>`:''}</div><h2 style="margin-top:0">What the syllabus says for this chapter</h2><section class="syl-card in">${fmtSyllabus(c.syllabus)}</section>` +
      (subs.length ? `<div class="subnav"><span></span><a class="btn pri" href="#/m/${m.id}/c/${c.id}/${subs[0].id}">Start: ${esc(subs[0].title)} ▸</a></div>` : '');
    linkTerms(art); return;
  }
  const i = subs.indexOf(s);
  art.innerHTML = `<div class="kick">Chapter ${no}: ${esc(c.title)} · Lesson ${i+1} of ${subs.length} ${etaTag([lessonTime(s)])}</div><h1>${esc(s.title)}</h1>`;
  const nav = document.createElement('div'); nav.className = 'subnav';
  renderScreens(art, s.blocks, rk(s), hide => { nav.hidden = !!hide; });
  const prev = subs[i-1], next = subs[i+1];
  const done = !!P.read[rk(s)];
  nav.innerHTML = (prev ? `<a class="btn" href="#/m/${m.id}/c/${c.id}/${prev.id}">◂ ${esc(prev.title)}</a>` : '<span></span>') +
    `<button class="btn ${done?'ok':''}" data-act="read">${done ? '✓ Done, ate' : 'Mark as done'}</button>` +
    (next ? `<a class="btn pri" data-act="readnext" href="#/m/${m.id}/c/${c.id}/${next.id}">${esc(next.title)} ▸</a>` : `<a class="btn pri" data-act="readnext" href="#/m/${m.id}/mug/${c.id}">Mug ts up ▸</a>`);
  const ten = bbLessonEnd(m, c, s); if (ten) nav.prepend(ten);
  art.appendChild(nav);
  nav.addEventListener('click', e => { const a = e.target.closest('[data-act]'); if (!a) return;
    if (a.dataset.act === 'read') { if (P.read[rk(s)]) delete P.read[rk(s)]; else P.read[rk(s)] = Date.now(); saveProgress(); route(); }
    if (a.dataset.act === 'readnext') { P.read[rk(s)] = P.read[rk(s)] || Date.now(); saveProgress(); } });
  window.scrollTo(0,0);
}
function viewMug(m, cid){
  crumbs([['Library','#/'],[modTitle(m),'#/m/'+m.id],['Mug ts up']]);
  const chs = m.chapters.filter(c => c.mug.length && (!cid || c.id === cid));
  let h = modHeader(m) + moduleTabs(m, 'mug');
  h += `<div class="row" style="margin-bottom:14px"><div class="chips">${['', ...m.chapters.filter(c=>c.mug.length).map(c=>c.id)].map(id => `<a class="chip ${id===(cid||'')?'on':''}" href="#/m/${m.id}/mug${id?'/'+id:''}">${id ? esc(chapById(m,id).title) : 'All chapters'}</a>`).join('')}</div></div>`;
  const cards = []; chs.forEach(c => c.mug.forEach(x => cards.push({c, x, k: mugKey(m,c,x)})));
  if (!cards.length) { app().innerHTML = h + '<div class="empty">No mug cards here. Lucky you.</div>'; return; }
  const known = cards.filter(o => (P.mug[o.k]||{}).k === 2).length;
  h += `<div class="stats"><div class="stat"><div class="k">Cards</div><div class="v">${cards.length}</div></div><div class="stat"><div class="k">Know cold</div><div class="v" style="color:var(--ok)">${known}</div></div><div class="stat"><div class="k">Shaky</div><div class="v" style="color:var(--warn)">${cards.filter(o=>(P.mug[o.k]||{}).k===1).length}</div></div><div class="stat"><div class="k">Missed / new</div><div class="v" style="color:var(--bad)">${cards.length-known-cards.filter(o=>(P.mug[o.k]||{}).k===1).length}</div></div></div>`;
  h += `<div class="row"><button class="btn pri" data-act="drill">▶ Flashcards (the ones you don't know first)</button><button class="btn" data-act="drillall">Shuffle everything</button><span class="spacer"></span><span class="small muted">Space flips · 1 no clue · 2 kinda · 3 knew it</span></div>`;
  h += '<h2>Read it all, out loud, like a weirdo</h2>' + chs.map(c => `<h3>${esc(c.title)}</h3>` + c.mug.map(x => { const st = P.mug[mugKey(m,c,x)]; return `<div class="mugrow"><div class="q md">${mdi(x.q)}</div><div class="md">${md(x.a)}</div><span class="dotk ${st?'k'+st.k:''}" title="${st?['missed','shaky','known'][st.k]:'new'}"></span></div>`; }).join('')).join('');
  app().innerHTML = h; $$('.mugrow .md:not(.q)').forEach(el => linkTerms(el));
  app().onclick = e => { const a = e.target.closest('[data-act]'); if (!a) return;
    if (a.dataset.act === 'drill') { const order = cards.slice().sort((p,q) => ((P.mug[p.k]||{}).k ?? -1) - ((P.mug[q.k]||{}).k ?? -1)); runFlash(m, order.filter(o => (P.mug[o.k]||{}).k !== 2).length ? order.filter(o => (P.mug[o.k]||{}).k !== 2) : order, cid); }
    if (a.dataset.act === 'drillall') runFlash(m, shuffle(cards), cid); };
}
function runFlash(m, cards, cid){
  let i = 0; const res = {0:0,1:0,2:0}; lock(true);
  const done = () => { document.onkeydown = null; lock(false); app().innerHTML = `<div class="qwrap" style="text-align:center"><h1>Done. Lowkey proud of you.</h1><p class="muted">${res[2]} knew · ${res[1]} shaky · ${res[0]} missed</p><div class="row" style="justify-content:center"><a class="btn pri" href="#/m/${m.id}/mug${cid?'/'+cid:''}" onclick="setTimeout(()=>location.reload&&window.dispatchEvent(new HashChangeEvent('hashchange')),0)">Back to the cards</a></div></div>`; };
  function show(){
    if (i >= cards.length) return done();
    const o = cards[i];
    app().innerHTML = `<div class="qwrap"><div class="qhead"><span>${esc(o.c.title)}</span><div class="qprog bar"><i style="width:${pct(i,cards.length)}%"></i></div><span>${i+1} / ${cards.length}</span><button class="btn sm ghost" data-r="quit">End</button></div>
      <div class="flash" id="fl"><div class="inner"><div class="face front"><div class="k">Recall</div><div class="q md">${mdi(o.x.q)}</div><div class="small dim" style="margin-top:16px">Say it out loud first. Don\'t just peek, that\'s cheating yourself. Tap to flip.</div></div><div class="face back"><div class="k">Answer</div><div class="md">${md(o.x.a)}</div></div></div></div>
      <div class="row" style="justify-content:center;margin-top:16px" id="rate"><button class="btn bad" data-r="0">1 · No clue</button><button class="btn warn" data-r="1">2 · Kinda</button><button class="btn ok" data-r="2">3 · Knew it</button></div></div>`;
    $('#fl').onclick = () => $('#fl').classList.toggle('flip');
  }
  function rate(k){ const o = cards[i]; const st = P.mug[o.k] || {n:0}; st.k = k; st.n = (st.n||0)+1; st.last = Date.now(); P.mug[o.k] = st; res[k]++; saveProgress(); if (k === 0 && cards.length - i > 3) cards.splice(i + 4, 0, o); i++; show(); }
  app().onclick = e => { const r = e.target.closest('[data-r]'); if (!r) return; if (r.dataset.r === 'quit') return done(); rate(+r.dataset.r); };
  document.onkeydown = e => { if (e.target.closest('input,textarea')) return; if (e.key === ' ') { e.preventDefault(); $('#fl') && $('#fl').classList.toggle('flip'); } if (['1','2','3'].includes(e.key)) rate(+e.key - 1); };
  show();
}

/* ---------- practice ---------- */
let practiceCfg = {chapters:null, kinds:['mcq','numerical','short','long'], src:'all', mode:'all', count:10, lv:['easy','medium','hard'], order:'mix'};
function questionPool(m, cfg){
  const lat = latestByQ(attemptsFor(m));
  const pool = [];
  m.chapters.forEach(c => { if (cfg.chapters && !cfg.chapters.includes(c.id)) return;
    c.questions.forEach(q => {
      const k = q.kind === 'numeric' ? 'numerical' : q.kind;
      if (!cfg.kinds.includes(k)) return;
      if (q.level && cfg.lv && !cfg.lv.includes(q.level)) return;
      if (cfg.src === 'pyq' && !isPYQ(q)) return;
      if (cfg.src === 'orig' && isPYQ(q)) return;
      const a = lat[q.id];
      if (cfg.mode === 'unseen' && a) return;
      if (cfg.mode === 'weak' && !(a && (a.score < 1 || a.hesitant))) return;
      if (cfg.mode === 'flag' && !P.flags[aKey(c._mid || m.id, q.id)]) return;
      pool.push({c, q});
    }); });
  return pool;
}
function viewPractice(m, cid){
  crumbs([['Library','#/'],[modTitle(m),'#/m/'+m.id],['Practice']]);
  if (cid) practiceCfg.chapters = [cid];
  if (practiceCfg.chapters) practiceCfg.chapters = practiceCfg.chapters.filter(id => chapById(m, id));
  if (practiceCfg.chapters && !practiceCfg.chapters.length) practiceCfg.chapters = null;
  const cfg = practiceCfg;
  const draw = () => {
    const pool = questionPool(m, cfg);
    const chip = (grp, val, label, on) => `<button class="chip ${on?'on':''}" data-g="${grp}" data-v="${esc(val)}">${label}</button>`;
    app().innerHTML = modHeader(m) + moduleTabs(m, 'practice') + `<div class="form">
      <div class="f"><span>Chapters</span><div class="chips">${chip('ch','*','All',!cfg.chapters)}${unitGroups(m).map(g => (g.name ? `<button type="button" class="cg" data-g="unit" data-v="${esc(g.id)}" title="Pick the whole unit"><span class="lv">${esc(unitTag(g))}</span> ${inline(g.name)}</button>` : '') + g.chapters.map(([c]) => chip('ch', c.id, esc(c.title), cfg.chapters && cfg.chapters.includes(c.id))).join('')).join('')}</div></div>
      ${hasLevels(m) ? `<div class="f"><span>Difficulty</span><div class="chips">${LEVELS.map(([v,l]) => chip('lv', v, l, cfg.lv.includes(v))).join('')}</div></div><div class="f"><span>Order</span><div class="chips">${[['mix','Shuffled'],['climb','Climb: easy to hard']].map(([v,l]) => chip('ord', v, l, cfg.order===v)).join('')}</div></div>` : ''}
      <div class="f"><span>Pick your poison</span><div class="chips">${[['mcq','MCQ'],['numerical','Numerical'],['short','Short answer'],['long','Long answer']].map(([v,l]) => chip('k', v, l, cfg.kinds.includes(v))).join('')}</div></div>
      <div class="f"><span>Source</span><div class="chips">${[['all','All'],['pyq','PYQs & board papers only'],['orig','Original only']].map(([v,l]) => chip('src', v, l, cfg.src===v)).join('')}</div></div>
      <div class="f"><span>Which ones</span><div class="chips">${[['all','All'],['unseen','Unseen'],['weak','Wrong or hesitant last time'],['flag','Flagged']].map(([v,l]) => chip('mode', v, l, cfg.mode===v)).join('')}</div></div>
      <div class="f"><span>How many</span><div class="chips">${[5,10,20,0].map(n => chip('n', n, n || 'All', cfg.count===n)).join('')}</div></div>
      <div class="row"><button class="btn pri" data-act="go" ${pool.length?'':'disabled'}>▶ Let's go: ${Math.min(pool.length, cfg.count || pool.length)} questions</button><span class="small muted">${pool.length} match</span></div>
      <p class="small dim">Submit with how sure you actually are. Be honest. Changing your answer, a slow first pick or “unsure / guess” all count as hesitation, so analytics can tell real knowledge from lucky guesses. Lying to it only screws you over.</p></div>`;
  };
  draw();
  app().onclick = e => {
    const c = e.target.closest('[data-g]');
    if (c) { const g = c.dataset.g, v = c.dataset.v;
      if (g === 'unit') { const ids = unitGroups(m).find(u => u.id === v).chapters.map(x => x[0].id), s = new Set(cfg.chapters || []), on = ids.every(x => s.has(x)); ids.forEach(x => on ? s.delete(x) : s.add(x)); cfg.chapters = s.size ? [...s] : null; }
      if (g === 'ch') { if (v === '*') cfg.chapters = null; else { const s = new Set(cfg.chapters||[]); s.has(v) ? s.delete(v) : s.add(v); cfg.chapters = s.size ? [...s] : null; } }
      if (g === 'k') { const s = new Set(cfg.kinds); s.has(v) ? s.delete(v) : s.add(v); cfg.kinds = s.size ? [...s] : [v]; }
      if (g === 'lv') { const s = new Set(cfg.lv); s.has(v) ? s.delete(v) : s.add(v); cfg.lv = s.size ? [...s] : [v]; } if (g === 'ord') cfg.order = v;
      if (g === 'src') cfg.src = v; if (g === 'mode') cfg.mode = v; if (g === 'n') cfg.count = +v;
      draw(); return; }
    if (e.target.closest('[data-act=go]')) { const pool = questionPool(m, cfg); runSession(m, cfg.order === 'climb' && hasLevels(m) ? climbOrder(pool, cfg.count) : shuffle(pool).slice(0, cfg.count || pool.length)); }
  };
}
const HES_SLOW = {mcq:40000, numerical:90000, short:120000, long:300000};
const slowFor = (q, kind) => q.expected_latency_ms || q.slowMs || HES_SLOW[kind || q.kind] || 60000;
/* opts (Blackbook drills): drill = save the spot so it can be resumed, end = hold every answer back until the results,
   limitMs = a countdown for the whole set (it keeps counting past zero), resume = the saved spot */
function runSession(m, items, label, opts = {}){
  const back = opts.resume, skip = opts.work ? opts.work.skip : 0;
  const sess = {id: back ? back.sid : uid(), mid: m.id, ts: back ? back.ts : Date.now(), qids: items.map(o => o.q.id), label: label || ''}; lock(true);
  const results = back ? P.attempts.filter(a => a.sid === back.sid) : [];
  let i = back ? back.i : 0, st = null, tick = null;
  const used = () => results.reduce((s, a) => s + a.timeMs, 0);
  const spot = () => { if (!opts.drill) return; P.open = {sid: sess.id, ts: sess.ts, i, label: sess.label, refs: items.map(({c, q}) => [c._mid || m.id, c._cid || c.id, q.id]), opts: {drill: true, end: !!opts.end, limitMs: opts.limitMs || 0}}; saveProgress(); };
  const clock = ms => { if (!opts.limitMs) return fmtT(ms); const left = opts.limitMs - used() - ms, s = Math.floor(Math.abs(left) / 1000); return (left < 0 ? 'over by ' : '') + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  function finish(){
    clearInterval(tick); document.onkeydown = null; allowCalc(false); lock(false);
    if (opts.work) return opts.work.finish(i >= items.length);
    sess.end = Date.now(); sess.n = results.length; if (results.length) P.sessions.push(sess); if (opts.drill) delete P.open; saveProgress();
    showResults(m, results, sess);
  }
  function show(){
    clearInterval(tick);
    if (i >= items.length) return finish();
    const {c, q} = items[i], math = bbOn(m) && bbSec(c) === 'math'; spot(); allowCalc(math);
    const kind = q.kind === 'numeric' ? 'numerical' : q.kind;
    st = {t0: performance.now(), first: null, changes: 0, sel: null, done: false, kind};
    const flagged = !!P.flags[aKey(items[i].c._mid || m.id, q.id)];
    let body = '';
    if (kind === 'mcq') body = (q.options||[]).map((o,k) => `<div class="optw"><button class="opt" data-o="${k}"><span class="l">${'ABCDEFGH'[k]}</span><span class="md">${qopt(q, o)}</span></button><button class="xo" data-xo="${k}" title="Cross this one out" aria-label="Cross out ${'ABCDEFGH'[k]}">${'ABCDEFGH'[k]}</button></div>`).join('') +
      `<div class="row" style="margin-top:12px" id="sub"><button class="btn pri" data-c="sure" disabled>Submit · sure <span class="kbd">↵</span></button><button class="btn" data-c="unsure" disabled>Submit · unsure</button><button class="btn ghost" data-c="guess" disabled>Guess</button></div>`;
    else if (kind === 'numerical' && (q.accepted || typeof q.answer === 'number')) body = `<div class="row"><input id="num" inputmode="${q.accepted ? 'text' : 'decimal'}" autocomplete="off" placeholder="${q.accepted ? 'Number or fraction, like 7/2' : 'Your answer'}" style="width:280px"> ${q.unit?`<span class="muted">${esc(q.unit)}</span>`:''}</div>
      <div class="row" style="margin-top:12px" id="sub"><button class="btn pri" data-c="sure">Submit · sure <span class="kbd">↵</span></button><button class="btn" data-c="unsure">Submit · unsure</button><button class="btn ghost" data-c="guess">Guess</button></div>`;
    else body = `<textarea id="ans" placeholder="Write or outline your answer (optional), then reveal and mark yourself. Honestly. No “close enough”."></textarea>
      <div class="row" style="margin-top:12px" id="sub"><button class="btn pri" data-c="sure">Reveal · I know this</button><button class="btn" data-c="unsure">Reveal · unsure</button><button class="btn ghost" data-c="guess">Reveal · no idea</button></div>`;
    app().innerHTML = `<div class="qwrap${q.passage ? ' split' : ''}"><div class="qhead"><span>${esc(c.title)}</span><div class="qprog bar"><i style="width:${pct(i+skip,items.length+skip)}%"></i></div><span>${i+1+skip} / ${items.length+skip}</span><span id="clk" class="mono">${clock(0)}</span>${math ? '<button class="btn sm ghost" data-x="calc" title="Calculator">Calculator</button><button class="btn sm ghost" data-x="ref">Reference</button>' : ''}${opts.work ? '' : `<button class="btn sm ghost" data-x="flag" title="Flag for later">${flagged?'⚑ Flagged':'⚐ Flag'}</button>`}<button class="btn sm ghost" data-x="end">${opts.work ? 'Save and stop' : 'End'}</button></div>
      <div class="row small" style="margin-bottom:8px">${q.marks?`<span class="pill">${q.marks} mark${q.marks>1?'s':''}</span>`:''}${lvPill(q)}<span class="pill">${kind === 'numerical' && q.accepted ? 'grid-in' : esc(kind)}</span>${q.source?`<span class="pill ${isPYQ(q)?'acc':''}">${esc(q.source)}</span>`:''}</div>
      ${q.passage ? `<div class="qcols"><div class="qpass md">${qfmt(q, q.passage)}</div><div>` : ''}<div class="stem md">${qfmt(q, q.stem)}</div>${q.blocks ? '<div id="qb"></div>' : ''}<div id="qbody">${body}</div><div id="fb"></div>${q.passage ? '</div></div>' : ''}</div>`;
    window.scrollTo(0, 0);
    if (q.blocks) q.blocks.forEach(b => $('#qb').appendChild(renderBlock(b)));
    tick = setInterval(() => { const e = $('#clk'); if (e) e.textContent = clock(performance.now() - st.t0); }, 1000);
    const f = $('#num') || $('#ans'); if (f) { f.addEventListener('input', () => { if (st.first == null) st.first = performance.now() - st.t0; }); if (f.id === 'num') f.focus(); }
  }
  function pick(k){ if (st.done) return; if (st.first == null) st.first = performance.now() - st.t0; if (st.sel != null && st.sel !== k) st.changes++; st.sel = k;
    $$('.opt').forEach((o,j) => o.classList.toggle('sel', j === k)); $$('#sub button').forEach(b => b.disabled = false); }
  function submit(conf){
    if (st.done) return; const {c, q} = items[i]; const kind = st.kind;
    if (kind === 'mcq' && st.sel == null) return;
    const timeMs = performance.now() - st.t0;
    const base = {id: uid(), mid: c._mid || m.id, cid: c._cid || c.id, qid: q.id, sid: sess.id, ts: Date.now(), kind, slowMs: slowFor(q, kind), timeMs: Math.round(timeMs), firstMs: Math.round(st.first == null ? timeMs : st.first), changes: st.changes, conf};
    const hes = () => conf !== 'sure' || st.changes > 0 || timeMs > slowFor(q, kind);
    if (kind === 'mcq' || (kind === 'numerical' && (q.accepted || typeof q.answer === 'number'))) {
      let score, resp;
      if (kind === 'mcq') { resp = st.sel; score = st.sel === q.answer ? 1 : 0;
        $$('.opt').forEach((o,j) => { o.disabled = true; o.classList.remove('sel'); if (j === q.answer) o.classList.add('right'); else if (j === st.sel) o.classList.add('wrong'); }); }
      else if (q.accepted) { resp = $('#num').value.trim(); score = gridOk(q, resp) ? 1 : 0; $('#num').disabled = true; }
      else { const v = parseFloat(String($('#num').value).replace(/,/g,'')); resp = isNaN(v) ? null : v; const tol = q.tolerance != null ? q.tolerance : Math.max(1e-9, Math.abs(q.answer)*0.005); score = resp != null && Math.abs(resp - q.answer) <= tol ? 1 : 0; $('#num').disabled = true; }
      const a = {...base, score, resp, hesitant: hes()}; record(a);
      if (opts.end) { i++; show(); } else feedback(a, q);
    } else {
      // self-graded: reveal model answer, then ask for grade
      st.done = true;
      $('#sub').innerHTML = '';
      $('#fb').innerHTML = `<div class="sol"><div class="lbl">Model answer</div><div class="md">${md(q.solution || q.answer || '_No model answer._')}</div></div>
        <div class="row" style="margin-top:12px"><span class="muted small">Grade yourself. Honestly. Nobody is watching:</span><button class="btn bad" data-g="0">Missed <span class="kbd">1</span></button><button class="btn warn" data-g="0.5">Partly <span class="kbd">2</span></button><button class="btn ok" data-g="1">Got it <span class="kbd">3</span></button></div>`;
      if (q.desmos) $('#fb .sol').after(desmosBlock(Object.assign({title: 'See it on the graph'}, q.desmos)));
      seeMore(q);
      st.grade = g => { const a = {...base, score: g, resp: ($('#ans')||{}).value || '', hesitant: hes()}; record(a); st.grade = null; i++; show(); };
      return;
    }
  }
  function record(a){ st.done = true; if (opts.work) { results.push(a); return opts.work.record(a, items[i]); } if (opts.drill) a.mode = 'drill'; P.attempts.push(a); results.push(a); if (P.open && opts.drill) P.open.i = i + 1; saveProgress(); }
  function feedback(a, q){
    clearInterval(tick);
    $('#sub').innerHTML = '';
    const v = a.score >= 1 ? (a.hesitant ? ['ok','Right, but you hesitated. That\'s shaky, not solid. Do it again later without the wobble.'] : ['ok','Nailed it.']) : ['bad', 'Nope. Wrong.' + (q.kind !== 'mcq' && (q.accepted || q.answer != null) ? ` · answer ${esc(ansText(q))}${q.unit?' '+esc(q.unit):''}` : '')];
    $('#fb').innerHTML = `<div class="verdict ${v[0]}">${v[1]} <span class="small muted" style="font-weight:400">· ${fmtT(a.timeMs)}${a.changes?` · changed ${a.changes}×`:''}</span></div>` +
      (q.kind === 'mcq' && q.feedback && q.feedback[a.resp] ? `<div class="md small" style="margin-top:8px">${md(q.feedback[a.resp])}</div>` : '') +
      (q.solution ? `<div class="sol"><div class="lbl">Solution</div><div class="md">${qfmt(q, q.solution)}</div></div>` : '') +
      (opts.drill ? bbMiss(m, items[i].c, q, a) : '') +
      `<div class="row" style="margin-top:14px"><button class="btn pri" data-x="next">${i+1 < items.length ? 'Next ▸' : 'See results'} <span class="kbd">↵</span></button></div>`;    if (q.desmos) { const r = $('#fb .row:last-child'); r.parentNode.insertBefore(desmosBlock(Object.assign({title: 'See it on the graph'}, q.desmos)), r); }
    seeMore(q);
  }
  function seeMore(q){ const x = extraButtons(q), r = $('#fb .row:last-child'); if (x && r) r.parentNode.insertBefore(x, r); }   // Run it live, See it in 3D
  app().onclick = e => {
    const xo = e.target.closest('[data-xo]'); if (xo) { if (!st.done) xo.parentNode.classList.toggle('gone'); return; }
    const o = e.target.closest('.opt'); if (o && !o.disabled) return pick(+o.dataset.o);
    const c = e.target.closest('[data-c]'); if (c && !c.disabled) return submit(c.dataset.c);
    const g = e.target.closest('[data-g]'); if (g && st.grade) return st.grade(+g.dataset.g);
    const x = e.target.closest('[data-x]'); if (!x) return;
    if (x.dataset.x === 'next') { i++; show(); }
    if (x.dataset.x === 'end') finish();
    if (x.dataset.x === 'calc') openPanel('graph'); if (x.dataset.x === 'ref') openPanel('ref');
    if (x.dataset.x === 'flag') { const k = aKey(items[i].c._mid || m.id, items[i].q.id); if (P.flags[k]) delete P.flags[k]; else P.flags[k] = Date.now(); saveProgress(); x.textContent = P.flags[k] ? '⚑ Flagged' : '⚐ Flag'; }
  };
  document.onkeydown = e => {
    if (e.target.id === 'ans' || (e.target.closest && e.target.closest('.zpanel, .bbmiss'))) return;   // typing in the calculator is not answering
    const k = e.key.toLowerCase();
    if (st.grade && ['1','2','3'].includes(k)) return st.grade([0,.5,1][+k-1]);
    if (st.kind === 'mcq' && !st.done) { const idx = 'abcdefgh'.indexOf(k) >= 0 ? 'abcdefgh'.indexOf(k) : (/^[1-8]$/.test(k) ? +k-1 : -1); if (idx >= 0 && idx < (items[i].q.options||[]).length) return pick(idx); }
    if (e.key === 'Enter') { e.preventDefault(); if (st.done && !st.grade) { i++; show(); } else if (!st.done) submit('sure'); }
  };
  show();
}
function showResults(m, res, sess){
  const s = summarise(res);
  let h = `<div class="qwrap"><h1>How'd we do</h1><div class="stats" style="margin-top:14px">
    <div class="stat"><div class="k">Score</div><div class="v">${+s.score.toFixed(1)} / ${s.n}</div></div>
    <div class="stat"><div class="k">Accuracy</div><div class="v">${pct(s.score, s.n)}%</div></div>
    <div class="stat"><div class="k">Solid</div><div class="v" style="color:var(--ok)">${s.solid}</div></div>
    <div class="stat"><div class="k">Right but wobbly</div><div class="v" style="color:var(--warn)">${s.shaky}</div></div>
    <div class="stat"><div class="k">Avg time</div><div class="v">${fmtT(s.avg)}</div></div></div>`;
  h += res.map((a, k) => { const c = chapOfA(m, a), q = c && c.questions.find(x => x.id === a.qid); if (!q) return '';
    const icon = a.score >= 1 ? (a.hesitant ? '<span style="color:var(--warn)">◐</span>' : '<span style="color:var(--ok)">●</span>') : (a.score > 0 ? '<span style="color:var(--warn)">◑</span>' : '<span style="color:var(--bad)">○</span>');
    return `<details class="log"><summary>${icon}<span style="flex:1">${k+1}. ${esc(qPlain(q).slice(0,110))}</span><span class="small muted">${fmtT(a.timeMs)} · ${esc(a.conf)}${a.changes?` · ${a.changes} change${a.changes>1?'s':''}`:''}</span></summary><div class="body">${qReview(q, a)}${bbMiss(m, c, q, a)}</div></details>`; }).join('');
  const redo = res.filter(a => a.score < 1 || a.hesitant);
  h += relearn(m, res);
  h += `<div class="row" style="margin-top:20px">${redo.length ? '<button class="btn pri" data-act="redo">Run back the '+redo.length+' you fumbled</button>' : ''}<a class="btn" href="#/m/${m.id}/practice">Fresh set</a><a class="btn" href="#/m/${m.id}/stats">All the stats</a></div></div>`;
  app().innerHTML = h;
  app().onclick = e => { if (e.target.closest('[data-act=redo]')) runSession(m, redo.map(a => { const c = chapOfA(m, a); return {c, q: c.questions.find(x => x.id === a.qid)}; }).filter(o => o.q), 'redo'); };
}
function qReview(q, a){
  let h = (q.passage ? `<div class="md">${qfmt(q, q.passage)}</div>` : '') + `<div class="md">${qfmt(q, q.stem)}</div>`;
  if (q.kind === 'mcq') h += (q.options||[]).map((o,k) => `<div class="opt ${k===q.answer?'right':(a && k===a.resp?'wrong':'')}" style="cursor:default"><span class="l">${'ABCDEFGH'[k]}</span><span class="md">${qopt(q, o)}</span></div>`).join('');
  else if (a && a.resp != null && a.resp !== '') h += `<div class="small muted">Your answer:</div><div class="md card" style="margin:6px 0">${esc(a.resp)}</div>`;
  if (q.kind !== 'mcq' && (q.accepted || (q.answer != null && typeof q.answer !== 'string'))) h += `<div><b>Answer:</b> ${esc(ansText(q))} ${esc(q.unit||'')}</div>`;
  if (q.solution) h += `<div class="sol"><div class="lbl">Solution</div><div class="md">${qfmt(q, q.solution)}</div></div>`;
  return h;
}

/* ---------- analytics view ---------- */
function viewStats(m, cid){
  crumbs([['Library','#/'],[modTitle(m),'#/m/'+m.id],['Analytics']]);
  const atts = bbStatAtts(m, attemptsFor(m, cid));
  const s = summarise(atts);
  const sessions = P.sessions.filter(x => x.mid === m.id || (m._mids || []).includes(x.mid));
  let h = modHeader(m) + moduleTabs(m, 'stats');
  h += `<div class="chips" style="margin-bottom:16px">${['', ...m.chapters.map(c=>c.id)].map(id => `<a class="chip ${id===(cid||'')?'on':''}" href="#/m/${m.id}/stats${id?'/'+id:''}">${id ? esc(chapById(m,id).title) : 'Whole subject'}</a>`).join('')}</div>`;
  h += bbStatsTabs(m); const more = bbStatsBody(m, cid, atts);
  if (!atts.length) { app().onclick = null; app().innerHTML = h + (more || `<div class="empty">No practice yet. Reading isn\'t revising. <a href="#/m/${m.id}/practice${cid?'/'+cid:''}">Start a set</a>, coward.</div>`); return; }
  const lat = Object.values(latestByQ(atts));
  const ls = summarise(lat);
  h += `<div class="stats">
    <div class="stat"><div class="k">Attempts</div><div class="v">${s.n}</div></div>
    <div class="stat"><div class="k">Accuracy (all)</div><div class="v">${pct(s.score,s.n)}%</div></div>
    <div class="stat"><div class="k">Accuracy (latest per Q)</div><div class="v">${pct(ls.score,ls.n)}%</div></div>
    <div class="stat"><div class="k">How often you wobbled</div><div class="v" style="color:var(--warn)">${pct(s.hes,s.n)}%</div></div>
    <div class="stat"><div class="k">Avg time / Q</div><div class="v">${fmtT(s.avg)}</div></div>
    <div class="stat"><div class="k">Total time</div><div class="v">${fmtT(s.time)}</div></div></div>`;
  h += more;
  // ---- why you lose marks
  const slowT = a => (a.slowMs || HES_SLOW[a.kind] || 60000);
  const cat = a => a.score >= 1 ? (a.hesitant ? 'shaky' : 'solid') : a.score > 0 ? 'partly' : (a.timeMs < slowT(a) * 0.3 ? 'rushed' : 'stuck');
  const C = {solid:0, shaky:0, partly:0, rushed:0, stuck:0}; lat.forEach(a => C[cat(a)]++);
  const CAT = [['solid','Solid','You know it. Cold.','var(--ok)'],['shaky','Shaky','Right, but you wobbled. Lucky, not learned.','var(--warn)'],['partly','Half there','Got some marks, missed some points.','var(--c5)'],['rushed','Rushed','Wrong and fast. You knew it and sped past it like a Delhi auto at a red light. Brake.','var(--c2)'],['stuck','Actually lost','Wrong and slow. That is a real gap, not bad luck. Back to the lesson, bestie.','var(--bad)']];
  h += `<h2>Why you're losing marks</h2><div class="cats">${CAT.map(([k,n,d,c]) => `<div class="catc" style="--c:${c}"><div class="v">${C[k]}</div><b>${n}</b><span>${d}</span></div>`).join('')}</div>`;
  // ---- marks-weighted
  const qOf = a => { const c = chapOfA(m, a); return c && c.questions.find(x => x.id === a.qid); };
  let mGot = 0, mMax = 0; lat.forEach(a => { const q = qOf(a); const mk = +(q && q.marks) || 1; mMax += mk; mGot += mk * a.score; });
  h += `<div class="card block row" style="gap:18px"><div><div class="small muted">If the exam were today (your latest try at each question, weighted by marks)</div><div style="font:800 34px var(--display)">${+mGot.toFixed(1)} <span class="muted" style="font-size:20px">/ ${mMax}</span></div></div><div class="spacer"></div><div class="bar" style="width:260px;height:8px"><i style="width:${pct(mGot,mMax)}%"></i></div><b>${pct(mGot,mMax)}%</b></div>`;
  // ---- due for review (spaced repetition)
  const due = dueList(atts);
  h += `<h2>Due for review <span class="small muted">(${due.length})</span></h2><div class="card block row"><div class="small muted" style="flex:1">Wrong or shaky ones come back right away. Clean ones come back after 1, 2.5, 6 days and so on, so you revise right before you'd forget.</div>${due.length ? `<button class="btn pri" data-act="due">Review ${due.length} now</button>` : '<span class="small" style="color:var(--ok)">Nothing due. Go touch grass.</span>'}</div>`;
  // ---- activity heatmap (12 weeks)
  const days = {}; const bump = t => { const k = new Date(t).toDateString(); days[k] = (days[k]||0) + 1; };
  attemptsFor(m).forEach(a => bump(a.ts)); Object.entries(P.read).forEach(([k,t]) => mineK(m, k) && bump(t)); Object.entries(P.mug).forEach(([k,v]) => mineK(m, k) && v.last && bump(v.last));
  const start = new Date(); start.setHours(0,0,0,0); start.setDate(start.getDate() - 83 - start.getDay());
  let cells = '', streakD = 0, active = 0; const mx = Math.max(1, ...Object.values(days));
  for (let i = 0; i < 84 + new Date().getDay() + 1; i++) { const d = new Date(start); d.setDate(start.getDate() + i); const v = days[d.toDateString()] || 0; if (v) active++;
    cells += `<i title="${d.toDateString()}: ${v}" style="grid-row:${d.getDay()+1};opacity:${v ? .25 + .75 * v / mx : 1};background:${v ? 'var(--acc)' : 'var(--line)'}"></i>`; }
  for (let d = new Date(); days[d.toDateString()]; d.setDate(d.getDate() - 1)) streakD++;
  h += `<h2>Grind calendar</h2><div class="card block"><div class="row small muted" style="margin-bottom:10px"><span>${active} active days in the last 12 weeks</span><span class="spacer"></span><span>Streak: <b style="color:var(--acc)">${streakD} day${streakD===1?'':'s'}</b>${streakD >= 3 ? ' 🔥' : ''}</span></div><div class="heat">${cells}</div></div>`;
  // ---- sessions table
  const ssList = sessions.slice(-12).reverse().map(se => ({se, a: atts.filter(a => a.sid === se.id)})).filter(o => o.a.length);
  if (ssList.length) h += `<h2>Recent sessions</h2><table class="tbl"><tr><th>When</th><th>Questions</th><th>Accuracy</th><th>Hesitant</th><th>Avg time</th></tr>${ssList.map(({se, a}) => { const x = summarise(a); return `<tr><td>${new Date(se.ts).toLocaleString([], {dateStyle:'medium', timeStyle:'short'})}${se.label ? ` <span class="pill">${esc(se.label)}</span>` : ''}</td><td>${x.n}</td><td>${pct(x.score,x.n)}%</td><td>${pct(x.hes,x.n)}%</td><td>${fmtT(x.avg)}</td></tr>`; }).join('')}</table>`;
  const leg = `<div class="legend"><span style="--c:var(--ok)">solid</span><span style="--c:var(--warn)">right but hesitant</span><span style="--c:color-mix(in srgb,var(--bad) 55%,var(--warn))">partly</span><span style="--c:var(--bad)">wrong</span></div>`;
  const hb = (label, list) => { const x = summarise(list); return `<div class="hbar"><span>${label}</span><div class="t"><i style="width:${pct(x.solid,x.n)}%;background:var(--ok)"></i><i style="width:${pct(x.shaky,x.n)}%;background:var(--warn)"></i><i style="width:${pct(x.partial,x.n)}%;background:color-mix(in srgb,var(--bad) 55%,var(--warn))"></i><i style="width:${pct(x.wrong-x.partial,x.n)}%;background:var(--bad)"></i></div><span class="small muted">${pct(x.score,x.n)}% · ${x.n} att.</span></div>`; };
  if (!cid) h += '<h2>Chapter by chapter</h2><div class="card">' + leg + m.chapters.map(c => hb(esc(c.title), lat.filter(a => chapOfA(m, a) === c))).join('') + '</div>';
  h += '<h2>By question type</h2><div class="card">' + leg + ['mcq','numerical','short','long'].filter(k => atts.some(a => a.kind === k)).map(k => hb(k, atts.filter(a => a.kind === k))).join('') + '</div>';
  const byConf = ['sure','unsure','guess'].filter(k => atts.some(a => a.conf === k));
  if (byConf.length) h += '<h2>Are you as smart as you think</h2><div class="card"><div class="small muted" style="margin-bottom:6px">How often you are right when you say you are sure / unsure / guessing. If “sure” is below ~90%, you\'re overconfident. Slow the heck down on those.</div>' + byConf.map(k => { const x = summarise(atts.filter(a => a.conf === k)); return `<div class="hbar"><span>${k}</span><div class="t"><i style="width:${pct(x.score,x.n)}%;background:var(--acc)"></i></div><span class="small muted">${pct(x.score,x.n)}% right · ${x.n}</span></div>`; }).join('') +
    `<div class="hbar"><span>changed answer</span><div class="t"><i style="width:${pct(summarise(atts.filter(a=>a.changes>0)).score, atts.filter(a=>a.changes>0).length)}%;background:var(--acc2)"></i></div><span class="small muted">${pct(summarise(atts.filter(a=>a.changes>0)).score, atts.filter(a=>a.changes>0).length)}% right · ${atts.filter(a=>a.changes>0).length}</span></div></div>`;
  // trend
  const ss = sessions.map(se => ({se, a: atts.filter(a => a.sid === se.id)})).filter(o => o.a.length).slice(-20);
  if (ss.length > 1) {
    const W = 640, H = 160, px = i => 30 + i*(W-50)/(ss.length-1), py = v => H-24 - v*(H-40);
    const accP = ss.map((o,i) => `${px(i)},${py(summarise(o.a).acc)}`).join(' '), hesP = ss.map((o,i) => `${px(i)},${py(summarise(o.a).hes/o.a.length)}`).join(' ');
    h += `<h2>Glow-up over time</h2><div class="card"><div class="legend"><span style="--c:var(--acc)">accuracy</span><span style="--c:var(--warn)">hesitation</span></div><svg viewBox="0 0 ${W} ${H}" style="width:100%">${[0,.5,1].map(v => `<line x1="30" x2="${W-20}" y1="${py(v)}" y2="${py(v)}" style="stroke:var(--line)"/><text x="24" y="${py(v)+4}" style="fill:var(--dim)" font-size="10" text-anchor="end">${v*100}%</text>`).join('')}<polyline points="${accP}" fill="none" style="stroke:var(--acc)" stroke-width="2.4"/><polyline points="${hesP}" fill="none" style="stroke:var(--warn)" stroke-width="2" stroke-dasharray="5 4"/>${ss.map((o,i)=>`<circle cx="${px(i)}" cy="${py(summarise(o.a).acc)}" r="3.5" style="fill:var(--acc)"/>`).join('')}</svg></div>`;
  }
  // tags
  const tagMap = {}; lat.forEach(a => { const c = chapOfA(m, a), q = c && c.questions.find(x => x.id === a.qid); (q && (q.concept_tags || q.tags) || []).forEach(t => (tagMap[t] = tagMap[t] || []).push(a)); });
  const tags = Object.entries(tagMap).filter(([,l]) => l.length >= 2).sort((a,b) => summarise(a[1]).acc - summarise(b[1]).acc).slice(0, 12);
  if (tags.length) h += '<h2>Your weak spots</h2><div class="card">' + leg + tags.map(([t,l]) => hb(esc(t), l)).join('') + '</div>';
  // mistake log
  const weak = lat.filter(a => a.score < 1 || a.hesitant).sort((a,b) => b.ts - a.ts);
  h += `<h2>The fumble log <span class="small muted">(${weak.length})</span></h2>`;
  if (weak.length) h += `<div class="row" style="margin-bottom:8px"><button class="btn pri" data-act="redoall">Drill all ${weak.length}</button></div>` + weak.slice(0, 60).map(a => { const c = chapOfA(m, a), q = c && c.questions.find(x => x.id === a.qid); if (!q) return '';
    return `<details class="log"><summary>${a.score >= 1 ? '<span style="color:var(--warn)">◐</span>' : '<span style="color:var(--bad)">○</span>'}<span style="flex:1">${esc(qPlain(q).slice(0,110))}</span><span class="small muted">${esc(c.title)} · ${new Date(a.ts).toLocaleDateString()}</span></summary><div class="body">${qReview(q, a)}</div></details>`; }).join('');
  else h += '<div class="empty">Clean sheet. Nothing wrong or hesitant on your latest tries. Who even are you.</div>';
  app().innerHTML = h;
  app().onclick = e => { if (e.target.closest('[data-act=due]')) return runSession(m, shuffle(due.map(a => { const c = chapOfA(m, a); return {c, q: c && c.questions.find(x => x.id === a.qid)}; }).filter(o => o.q)), 'review');
    if (e.target.closest('[data-act=redoall]')) runSession(m, shuffle(weak.map(a => { const c = chapOfA(m, a); return {c, q: c && c.questions.find(x => x.id === a.qid)}; }).filter(o => o.q)), 'mistakes'); };
}

/* ---------- search helpers ---------- */
function blockText(b){ return [b.title, b.md, b.text, b.caption, ...(b.steps||[]), ...(b.rows||[]).flat(), b.stem].filter(Boolean).join(' '); }
/*FEATURES*/

/* ---------- import / export ---------- */
function download(name, text){ const b = new Blob([text], {type:'application/octet-stream'}); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
function exportAll(){
  const data = {zb: 1, kind: 'zerobloat-backup', app: APP_VERSION, exportedAt: new Date().toISOString(), modules: modules.filter(m => !m._preview).map(m => { const c = bareModule(m); if (m._full) c.chapters = c.chapters.map(x => ({...x, questions: x.questions.filter(q => !q.full)})); return c; }), progress: {...P, _sync: undefined, set: undefined}};
  const d = new Date(), stamp = d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  download(`zerobloat-${stamp}.zerobloat`, JSON.stringify(data));
  P.lastExport = Date.now(); saveProgress(); toast('Exported ' + modules.length + ' module(s) + all your stats. Keep that file safe, bestie.');
}
function mergeProgress(src){
  const ids = new Set(P.attempts.map(a => a.id)); let added = 0;
  const mine = {}; P.attempts.forEach(a => { mine[a.id] = a; });
  (src.attempts||[]).forEach(a => { if (!ids.has(a.id)) { P.attempts.push(a); added++; } else if ((a.whyAt||0) > (mine[a.id].whyAt||0)) { mine[a.id].whyAt = a.whyAt; if (a.why) mine[a.id].why = a.why; else delete mine[a.id].why; } });
  const sids = new Set(P.sessions.map(s => s.id)); (src.sessions||[]).forEach(s => { if (!sids.has(s.id)) P.sessions.push(s); });
  Object.entries(src.read||{}).forEach(([k,v]) => { P.read[k] = P.read[k] || v; });
  Object.entries(src.mug||{}).forEach(([k,v]) => { if (!P.mug[k] || (v.last||0) > (P.mug[k].last||0)) P.mug[k] = v; });
  Object.assign(P.flags, src.flags||{});
  P.tests = P.tests || {}; Object.entries(src.tests||{}).forEach(([k,v]) => { const o = P.tests[k]; if (!o || (!o.report && (v.report || (v.rec.lastActivityAt||0) > (o.rec.lastActivityAt||0)))) P.tests[k] = v; });
  P.notes = P.notes || {}; Object.entries(src.notes||{}).forEach(([k,v]) => { if (!P.notes[k] || (v.ts||0) > (P.notes[k].ts||0)) P.notes[k] = v; });
  P.lx = P.lx || {}; Object.entries(src.lx||{}).forEach(([k,v]) => { if (!P.lx[k] || (v.last||0) > (P.lx[k].last||0)) P.lx[k] = v; });
  P.attempts.sort((a,b) => a.ts - b.ts);
  return added;
}
const bareModule = m => { const c = {...m}; delete c._bundled; delete c._cloud; delete c._from; ['_shared', '_bank', '_full', '_preview', '_cls'].forEach(k => delete c[k]); return c; };
function modulesChanged(){ SUBJ = null; buildGlossary(); SINDEX = null; }
/* reads a backup, a module, or whatever an AI wrote (easy.js). `base` is the module the Make a module page is waiting for.
   Gives back what happened, so that page can say what is missing: {ok, plan, problems, cut} */
async function importText(text, name, base){
  const out = {ok: false, plan: null, problems: [], cut: false}; let data, fixed = 0, easy = false;
  try { data = JSON.parse(text); } catch(e) {
    if (isEasy(text)) {
      const R = parseEasy(text, base), M = R.module; out.problems = R.problems;
      if (!M.id || !M.board || !M.class || !M.subject) { toast('The first line should say which module this is, like “@module isc-xii-economics | ISC | XII | Economics”.', 6000); return out; }
      M.title = M.title || M.subject; M.version = String(Date.now()); M.part = 1; out.plan = finishEasy(R); easy = true;
      if (!M.chapters.length) { out.ok = R.plan.chapters.length > 0 || R.plan.units.length > 0; toast(out.ok ? 'Got the plan. The lessons come next.' : 'I couldn\'t find a lesson or a question in that.', 4000); return out; }
      data = M;
    } else {
      const r = looseJSON(text); fixed = r.fixed; out.cut = r.cut;
      const docs = r.docs.flat().map(d => shapeModule(d, base)).filter(d => d && (Array.isArray(d.chapters) || d.modules || d.progress || Array.isArray(d.questions)));
      if (!docs.length && base) { const all = r.docs.map(d => shapeModule(d, base)).filter(d => d && Array.isArray(d.chapters)); docs.push(...all); }
      if (!docs.length) { toast(name + ' is not a zeroBloat file. Or it\'s corrupted. Either way, no.'); return out; }
      if (docs.some(d => d.progress)) { toast(name + ' is a damaged backup, so I left your progress alone.', 4000); return out; }   // never guess at someone's history
      data = docs.length > 1 ? docs : docs[0];
    }
  }
  try {
    if (data.kind === 'zerobloat-backup' || (data.progress && data.modules)) {
      const ms = data.modules || []; let r = {added:0, updated:0};
      ms.forEach(m => { m = safeModule(m); const s = addModule(m, false); m._bundled = false; if (s === 'added') r.added++; else r.updated++; });
      const n = mergeProgress(data.progress || {});
      await saveModules(); saveProgress();
      toast(`Back in business: ${ms.length} module(s), ${n} new attempts merged`);
    } else if (await importBank(data)) { /* questions for the SAT module */ } else {
      data = easy ? data : tidyJSON(shapeModule(data, base), '');
      const list = Array.isArray(data) ? data : [data];
      list.forEach(m => { m = safeModule(m); const s = addModule(m, false, easy); m._bundled = false; toast(`Module “${modTitle(m)}” ${easy ? 'has the new part' : s}${fixed ? '. I fixed the broken bits of the file on the way in' : ''}`, fixed ? 4000 : 2600); });
      if (out.cut) out.problems.push('the reply stopped in the middle. I kept every part that was finished. Send this part again, split into smaller parts.');
      await saveModules();
    }
    out.ok = true;
  } catch (e) { toast(e.message, 4000); return out; }
  modulesChanged(); route(); return out;
}
async function importFile(f){
  if (/\.zbdict$/i.test(f.name)) { const b = new Uint8Array(await f.arrayBuffer()); await DB.set('dictpack', b); DICT = null; dictLoading = null; const d = await loadDict(); toast(d ? `Dictionary installed: ${Object.keys(d.words).length.toLocaleString()} words. Highlight a word and press Look up.` : 'That dictionary file is busted.'); return; }
  if (/\.zim$/i.test(f.name)) return connectZim(f);
  if (/\.blackbook$/i.test(f.name)) return importBlackbook(f);
  if (/\.js$/i.test(f.name)) { try { await Dz.fromFile(f); toast('Desmos saved. Graphs and the calculator work offline now.'); } catch(e) { toast(e.message); } return; }
  return importText(await f.text(), f.name);
}
function pickFile(){ const i = document.createElement('input'); i.type = 'file'; i.accept = '.zerobloat,.blackbook,.zbmod,.json,.txt,.md,.zbdict,.zim,.js,application/json,text/plain'; i.multiple = true;
  i.onchange = async () => { for (const f of i.files) await importFile(f); }; i.click(); }
function bindDrop(el){ if (!el) return;
  el.addEventListener('dragover', e => { e.preventDefault(); el.classList.add('over'); });
  el.addEventListener('dragleave', () => el.classList.remove('over'));
  el.addEventListener('drop', async e => { e.preventDefault(); el.classList.remove('over'); for (const f of e.dataTransfer.files) await importFile(f); });
  el.addEventListener('click', pickFile); el.style.cursor = 'pointer'; }
/* ---------- router ---------- */
let lastHash = null;
function route(){
  if (location.hash !== lastHash) { lastHash = location.hash; setTimeout(() => window.scrollTo(0, 0), 0); }   // a new page starts at the top
  if (window.Dz) setTimeout(() => Dz.cleanup(), 0);
  document.onkeydown = globalKeys; app().onclick = app().onsubmit = app().oninput = app().onchange = app().onkeydown = null; if (LOCK) lock(false);
  const parts = location.hash.replace(/^#\/?/,'').split('/').filter(Boolean).map(decodeURIComponent);
  if (parts[0] === 'join' && parts[1]) Cls.keepCode(parts[1]);   // a class link still works after signing in or making an account
  try {
    if (needsLogin()) return parts[0] === 'account' ? viewSignIn(parts[1]) : viewFront();
    if (parts[0] === 'admin') return viewAdmin(parts[1], parts[2]);
    if (!parts.length && Cls.code()) { location.hash = '#/join/' + Cls.code(); return; }
    if (!parts.length) return viewHome();
    if (parts[0] === 'join') return viewJoin(parts[1]);
    if (parts[0] === 'work') return viewWork(parts[1]);
    if (parts[0] === 'class') return viewClass(parts.slice(1));
    if (parts[0] === 'settings') return viewSettings();
    if (parts[0] === 'make') return viewMake();
    if (parts[0] === 'making') return viewMaking(parts[1]);
    if (parts[0] === 'account') return viewAccount(parts[1]);
    if (parts[0] === 'market') return viewMarket(parts[1]);
    if (parts[0] === 'm') {
      const m = modById(parts[1]); if (!m) { location.hash = '#/'; return; }
      const sub = parts[2];
      if (!sub) return viewModule(m);
      if (sub === 'u') { viewModule(m); setTimeout(() => { const u = document.getElementById('unit-' + parts[3]); if (u) u.scrollIntoView({block: 'start'}); }, 30); return; }
      if (sub === 'syllabus') return viewSyllabus(m);
      if (sub === 'marks') return viewMarks(m);
      if (sub === 'mug') return viewMug(m, parts[3]);
      if (bbOn(m) && (sub === 'practice' || sub === 'bb')) return sub === 'bb' ? viewBlackbook(m, parts[3], parts[4]) : viewBlackbook(m, 'drill', parts[3]);
      if (sub === 'practice') return viewPractice(m, parts[3]);
      if (sub === 'stats') return viewStats(m, parts[3]);
      if (sub === 'c') { const c = chapById(m, parts[3]); if (!c) return viewModule(m); return viewChapter(m, c, parts[4]); }
    }
    viewHome();
  } catch (e) { console.error(e); app().innerHTML = `<div class="callout trap"><div class="lbl">Well, that broke</div>${esc(e.message)}</div>`; }
  window.scrollTo(0, 0);
}
function globalKeys(e){
  if (needsLogin()) return;
  if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !e.target.closest('input,textarea'))) { e.preventDefault(); if (LOCK) return toast('Search is off mid-session. You got this.'); openSearch(); }
  const art = $('#art'); if (art && art._screenKeys && !e.target.closest('input,textarea,iframe') && !e.metaKey && !e.ctrlKey && !e.altKey) art._screenKeys(e);
}
document.addEventListener('click', e => {
  // a link to the page you're already on still has to work: after a set, "Fresh set" points at the same address
  const same = e.target.closest('a[href^="#/"]'); if (same && same.getAttribute('href') === location.hash && !e.defaultPrevented) { e.preventDefault(); route(); return; }
  const a = e.target.closest('[data-act]'); if (!a) return;
  if (a.dataset.act === 'export') exportAll();
  if (a.dataset.act === 'import' || a.dataset.act === 'restore') pickFile();
});

/* ---------- boot ---------- */
/* modules and progress for whoever is signed in (or nobody), from this device */
async function loadState(){
  document.documentElement.classList.toggle('gated', needsLogin()); await Cls.load();
  if (needsLogin()) { modules = []; P = blankProgress(); return; }   // nothing is loaded, and nothing saved here before is touched, until someone signs in
  modules = ((await DB.get(AK('modules'))) || []).filter(m => !m._preview);
  P = (await DB.get(AK('progress'))) || blankProgress();
  { let mixed = 0; modules.forEach(m => { if (m._mixed) return; normaliseModule(m); remapAttempts(m.id, mixModule(m)); mixed++; }); if (mixed) { await DB.set(AK('modules'), modules); await DB.set(AK('progress'), P); } }
  const hidden = P.set ? hiddenMods() : (await DB.get(AK('hiddenBundled'))) || [];
  let bundled = [];
  try { const el = document.getElementById('zb-bundled'); if (el) bundled = JSON.parse(el.textContent); } catch(e) { console.error('bundled modules unreadable', e); }
  let changed = false;
  bundled.forEach(m => { if (hidden.includes(m.id)) return; try { const r = addModule(m, true); if (r === 'added' || r === 'updated') changed = true; } catch(e) { console.error(e); } });
  if (changed) await DB.set(AK('modules'), modules);
}
async function boot(){
  await DB.open();
  ACCT = Cloud.uid();
  await loadState();
  await loadPrefs(); window.ZBT.onchange = () => noteSettings();
  buildGlossary();
  $('#search').addEventListener('focus', e => { e.target.blur(); if (LOCK) return toast('Search is off mid-session. You got this.'); openSearch(); });
  if (canPick) zimFromHandle(false).then(f => f && connectZim(f)).catch(() => {});
  window.addEventListener('hashchange', route);
  route();
  Promise.resolve(Cloud.start()).then(mhStart).catch(() => {});
  window.__zb = {modules: () => modules, progress: () => P, md, importText, importFile, gloss: () => GLOSS, smartSearch, loadDict, dictLookup, Wiki, connectZim, Cloud, safeModule, Cls, Tr, openPanel, mk: {STYLES, MK, mkPrompt, mkEasyPrompt}};
}
boot();
})();
