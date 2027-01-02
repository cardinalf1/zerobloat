/* ---------- reading what an AI hands back ----------
   Two ways in, both forgiving:
   1. zeroBloat text: lines that start with @chapter, @lesson, @mcq and so on. Gemini and ChatGPT send it as .txt files, one part at a time. There are no quotes, commas or
      backslashes to get wrong, ids and timings are worked out here, and a module can arrive one lesson at a time.
   2. JSON that isn't quite JSON: chat around it, several code blocks, trailing commas, curly or missing quotes, LaTeX backslashes,
      or a reply that stopped in the middle. looseJSON reads all of those and keeps every finished piece.
   Whatever can't be used is left out and named in `problems`, in words the student can send straight back to the AI. */

/* ---- JSON with mistakes in it ---- */
const CUT_DROP = new Set(['blocks', 'questions', 'mug', 'glossary', 'priorities', 'syllabus']);   // cut off inside one of these: the unfinished entry goes, the finished ones stay
function looseParse(s, at){
  let i = at || 0, cut = false; const n = s.length, CUT = {}, QU = '"\u201c\u201d', AP = "'\u2018\u2019", fixes = {n: 0};
  const ws = () => { for (;;) { while (i < n && /[\s\u00a0\ufeff]/.test(s[i])) i++; if (s.startsWith('//', i)) { while (i < n && s[i] !== '\n') i++; } else if (s.startsWith('/*', i)) { const e = s.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; } else return; } };
  const peek = k => { while (k < n && /\s/.test(s[k])) k++; return k; };
  function str(isKey){
    const q = s[i], set = AP.includes(q) ? AP : QU; let o = ''; i++;
    for (;;) {
      if (i >= n) throw CUT;
      const c = s[i];
      if (c === '\\') {
        const d = s[i + 1]; if (d === undefined) throw CUT;
        if (d === 'u' && /^[0-9a-f]{4}$/i.test(s.substr(i + 2, 4))) { o += String.fromCharCode(parseInt(s.substr(i + 2, 4), 16)); i += 6; continue; }
        const E = {n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', '"': '"', '\\': '\\', '/': '/', "'": "'"};
        if (d in E) o += E[d]; else { o += '\\' + d; fixes.n++; }   // "\Delta": a backslash that should have been doubled
        i += 2; continue;
      }
      if (set.includes(c)) {   // the end, or a quote mark inside the text that should have been escaped?
        const k = peek(i + 1), d = s[k];
        let end = d === undefined || d === '}' || d === ']' || (isKey ? d === ':' : (d === '"' && /\n/.test(s.slice(i, k))) || s.startsWith('//', k));
        if (!end && d === ',' && !isKey) { const e = s[peek(k + 1)]; end = e === undefined || /["'\u201c\u2018{[\]}\d\-/]/.test(e) || /^(true|false|null|None|True|False)\b/.test(s.substr(peek(k + 1), 6)); }
        if (end) { if (c !== '"' || q !== '"') fixes.n++; i++; return o; }
        o += c; i++; fixes.n++; continue;
      }
      if (c === '\n' || c === '\r' || c === '\t') fixes.n++;
      o += c; i++;
    }
  }
  function val(key){
    ws(); if (i >= n) throw CUT;
    const c = s[i];
    if (c === '{') {
      const o = {}; i++;
      try { for (;;) {
        ws(); if (i >= n) throw CUT;
        if (s[i] === '}') { i++; return o; }
        if (s[i] === ',') { i++; continue; }
        let k; if ((QU + AP).includes(s[i])) k = str(true); else { const m = /^[\w$-]+/.exec(s.substr(i, 80)); if (!m) throw new Error('unreadable'); k = m[0]; i += k.length; fixes.n++; }
        ws(); if (i >= n) throw CUT; if (s[i] !== ':') throw new Error('unreadable'); i++;
        const v = val(k); if (k !== '__proto__') o[k] = v;
        if (cut) return o;
        ws(); if (i < n && s[i] === ',') { i++; ws(); if (s[i] === '}') fixes.n++; } else if (i < n && s[i] !== '}') fixes.n++;
      } } catch (e) { if (e === CUT) e = {cut: o}; throw e; }
    }
    if (c === '[') {
      const a = []; i++;
      for (;;) {
        ws(); if (i >= n) { cut = true; return a; }
        if (s[i] === ']') { i++; return a; }
        if (s[i] === ',') { i++; continue; }
        try { a.push(val('')); }
        catch (e) {
          if (e !== CUT && !(e && e.cut)) throw e;
          if (CUT_DROP.has(key)) { cut = true; return a; }
          if (key === 'chapters' || key === 'lessons' || key === 'submodules') { if (e.cut && Object.keys(e.cut).length > 1) a.push(e.cut); cut = true; return a; }
          throw e;
        }
        if (cut) return a;
        ws(); if (i < n && s[i] === ',') { i++; ws(); if (s[i] === ']') fixes.n++; } else if (i < n && s[i] !== ']') fixes.n++;
      }
    }
    if ((QU + AP).includes(c)) return str(false);
    const m = /^(-?\d[\d.eE+-]*|[A-Za-z]+)/.exec(s.substr(i, 60)); if (!m) throw new Error('unreadable');
    i += m[0].length; const w = m[0], L = {true: true, false: false, null: null, True: true, False: false, None: null, undefined: null, NaN: null};
    if (w in L) return L[w];
    if (isNaN(+w)) throw new Error('unreadable'); return +w;
  }
  let v; try { v = val(''); } catch (e) { if (e && e.cut) { v = e.cut; cut = true; } else if (e === CUT) { v = null; cut = true; } else throw e; }
  return {v, end: i, cut, fixes: fixes.n};
}
/* every JSON value in a piece of text: {docs, cut, fixed} */
function looseJSON(text){
  text = String(text || '').trim();
  try { return {docs: [JSON.parse(text)], cut: false, fixed: 0}; } catch(e) {}
  const docs = [], start = /\{\s*(?:["'\u201c\u2018}]|[A-Za-z_]\w*\s*:)|\[\s*\{/g; let cut = false, fixed = 0, m;
  while ((m = start.exec(text))) {
    let r; try { r = looseParse(text, m.index); } catch(e) { start.lastIndex = m.index + 1; continue; }
    start.lastIndex = Math.max(r.end, m.index + 1);
    if (r.v && typeof r.v === 'object' && Object.keys(r.v).length) { docs.push(r.v); cut = cut || r.cut; fixed += r.fixes; }
  }
  return {docs, cut, fixed};
}
/* "\frac" written with one backslash is legal JSON, but it means a form feed and "rac". Put the LaTeX back. Also: answers given as "B" or as the option's own words */
const RAW_KEYS = new Set(['code', 'html', 'svg', 'src', 'input', 'expect', 'after', 'tests', 'live', 'trace']);
function tidyJSON(v, key){
  if (typeof v === 'string') {
    if (RAW_KEYS.has(key) || !/[\b\f\t\n\r]/.test(v)) return v;
    return v.replace(/\f(?=[a-z])/g, '\\f').replace(/[\b](?=[a-z])/g, '\\b').replace(/\r(?=(?:ight|ho|angle|m|ceil|floor)[^a-z\n]|ightarrow)/g, '\\r')
      .replace(/\$[^$]+\$/g, x => x.replace(/\t(?=(?:imes|heta|ext|o|an|au|riangle|herefore|ilde|frac)(?![a-z]))/g, '\\t').replace(/\n(?=(?:eq|e|abla|u|otin|eg)(?![a-z]))/g, '\\n'));
  }
  if (Array.isArray(v)) return v.map(x => tidyJSON(x, key));
  if (!v || typeof v !== 'object') return v;
  const o = {}; Object.keys(v).forEach(k => { if (k !== '__proto__') o[k] = v.type === 'run' && k === 'solution' ? v[k] : tidyJSON(v[k], k); });
  if (Array.isArray(o.options) && o.options.length > 1) {
    if (o.options.every(x => x && typeof x === 'object' && typeof (x.text || x.option) === 'string')) {
      const r = o.options.findIndex(x => x.correct === true || x.isCorrect === true || x.is_correct === true);
      if (r >= 0 && o.answer == null) o.answer = r;
      if (!o.feedback && o.options.every(x => x.feedback)) o.feedback = o.options.map(x => x.feedback);
      o.options = o.options.map(x => x.text || x.option);
    }
    if (typeof o.answer === 'string') { const a = o.answer.trim(), same = o.options.findIndex(x => typeof x === 'string' && x.trim() === a), l = /^\(?([A-Ha-h])(?:[).:]|$)/.exec(a), k = same >= 0 ? same : l ? 'abcdefgh'.indexOf(l[1].toLowerCase()) : /^\d$/.test(a) ? +a : -1; if (k >= 0 && k < o.options.length) o.answer = k; }
  }
  return o;
}
/* a lone chapter, a list of chapters or a file without its header is still useful when we know which module it belongs to */
function shapeModule(d, base){
  if (d && !Array.isArray(d) && !d.chapters && d.module && typeof d.module === 'object') d = d.module;
  const isCh = c => c && typeof c === 'object' && !c.chapters && (Array.isArray(c.lessons) || Array.isArray(c.submodules));
  if (base && Array.isArray(d) && d.length && d.every(isCh)) d = {chapters: d};
  if (base && isCh(d)) d = {chapters: [d]};
  if (base && d && Array.isArray(d.chapters) && !d.id) { d = {...base, version: String(Date.now()), ...d}; if (d.part == null) d.part = 1; }
  return d;
}

/* ---- zeroBloat text ---- */
const EZ = new Set(('module units unit paper about priority chapter syllabus marks planned lesson minutes covers screen text def trap rule tip note exam table steps predict mcq check why cloze faded sort chain anatomy basis plot desmos desmos3d ' +
  'interactive run trace tests solution json card term q question answer source tags end').split(' '));
const ezLine = /^\s*(?:[-*]\s+)?(?:\*\*)?\\?@([A-Za-z]+(?:3[dD])?)\b(?:\*\*)?:?[ \t]*(.*)$/;
const ezOpt = /^\s*(?:[-*]\s+)?\\?\[\s*([xX✓✔*]?)\s*\\?\]\s*(.*)$/;
const flatWords = t => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
function ezHash(t){ let h = 5381; for (const c of String(t)) h = (Math.imul(h, 33) ^ c.codePointAt(0)) >>> 0; return h.toString(36); }
const ezId = t => slug(t).slice(0, 60).replace(/-$/, '') || 'x' + ezHash(t);
const ezTitle = t => String(t || '').replace(/\*\*/g, '').replace(/^(?:chapter|lesson)\s*[\d.]+\s*[:.)–—-]\s*/i, '').trim();
const isEasy = t => /^\s*(?:[-*]\s+)?(?:\*\*)?\\?@(?:module|units|chapter|lesson)\b/im.test(t);
/* only what is inside the code block, if there is one. A fence with a language on it opens a block, a bare one closes the last */
function ezUnfence(text){
  const L = String(text).replace(/\r\n?/g, '\n').split('\n'), kept = []; let depth = 0, loose = false;
  L.forEach(l => { const f = /^\s*(?:```|~~~)\s*(\S*)\s*$/.exec(l); if (f) { if (f[1] || !depth) depth++; else depth--; return; } const m = ezLine.exec(l); if (!depth && m && EZ.has(m[1].toLowerCase())) loose = true; kept.push([l, depth]); });
  return kept.filter(([, d]) => loose || d).map(([l]) => l);
}
function parseEasy(text, base){
  const problems = [], T = []; let code = false;
  for (const l of ezUnfence(text)) {
    const m = ezLine.exec(l), k = m && (code ? m[1] : m[1].toLowerCase());
    if (m && EZ.has(k)) { T.push({k, arg: m[2].trim(), body: []}); code = ['run', 'trace', 'interactive', 'json'].includes(k) || (k === 'solution' && code === 'run') ? k === 'solution' ? 'run' : k : false; if (k === 'tests' && T.some(t => t.k === 'run')) code = 'run'; }
    else if (T.length) T[T.length - 1].body.push(l);
  }
  const M = {zb: 1, ...(base || {}), chapters: []}, plan = {units: [], chapters: []}; delete M.chapter;
  let ch = null, les = null, q = null, last = null, where = '';
  const full = t => [t.arg, t.body.join('\n').trim()].filter(Boolean).join('\n').trim(), rows = t => t.body.map(x => x.trim()).filter(Boolean), say = s => problems.push((where ? where + ': ' : '') + s);
  const pipe = s => s.replace(/^\||\|$/g, '').split('|').map(x => x.trim());
  const chapter = title => { title = ezTitle(title); let c = M.chapters.find(x => x.id === ezId(title)); if (!c) M.chapters.push(c = {id: ezId(title), title, lessons: [], mug: [], questions: []}); ch = c; les = q = last = null; where = title; return c; };
  const needCh = () => ch || (base && base.chapter ? chapter(base.chapter) : null);
  const put = b => { if (!les) { say(`“@${b.type}” has no “@lesson” line above it, so I left it out.`); return null; } les.blocks.push(b); last = b; q = null; return b; };
  /* stem lines, then "[x] right option => feedback" and "[ ] wrong option => feedback" */
  const opts = (lines, o) => { o.options = []; o.answer = -1; const fb = []; lines.forEach(l => { const m = ezOpt.exec(l); if (!m) { if (o.options.length && l.trim()) { const i = o.options.length - 1; if (fb[i]) fb[i] += ' ' + l.trim(); else o.options[i] += ' ' + l.trim(); } return; }
    const at = m[2].search(/\s=>\s/), txt = (at < 0 ? m[2] : m[2].slice(0, at)).replace(/^\(?[A-Ha-h][).]\s+/, '').trim(); if (m[1]) o.answer = o.answer < 0 ? o.options.length : -2; o.options.push(txt); fb.push(at < 0 ? '' : m[2].slice(at + 4).trim()); });
    if (fb.some(Boolean)) o.feedback = fb; return o; };
  const choice = (t, o) => { const L = t.body, at = L.findIndex(l => ezOpt.test(l)); o.stem = [t.arg, (at < 0 ? L : L.slice(0, at)).join('\n').trim()].filter(Boolean).join('\n'); if (at >= 0) opts(L.slice(at), o); return o; };
  const good = (o, name) => { const cutStem = '“' + String(o.stem || o.md || '').replace(/\s+/g, ' ').slice(0, 60) + '”';
    if (!o.options || o.options.length < 2) { say(`${name} ${cutStem} needs at least two options, each on its own line starting with [ ] or [x].`); return false; }
    if (o.answer < 0) { say(`${name} ${cutStem} needs exactly one right option marked [x].`); return false; } return true; };
  for (const t of T) {
    const {k, arg} = t;
    if (k === 'end') { last = null; continue; }
    if (k === 'module') { const p = pipe(arg); ['id', 'board', 'class', 'subject', 'title'].forEach((f, i) => { if (p[i] && !(base && base[f])) M[f] = f === 'id' ? ezId(p[i]) : p[i]; }); continue; }
    if (k === 'units') { rows(t).forEach(l => { const p = pipe(l.replace(/^[-*]\s+/, '')); if (!p[0] || /^[-:\s]+$/.test(p[0])) return; const u = {unit: p[0]}, n = parseFloat(p[1]); if (!isNaN(n)) u.marks = n; const x = p.slice(2).join(' | '); if (x) u.text = x; plan.units.push(u); }); continue; }
    if (k === 'paper') { M.exam = full(t); continue; }
    if (k === 'about') { M.about = full(t); continue; }
    if (k === 'priority') { const p = pipe(arg); if (p[0]) (M.priorities = M.priorities || []).push({topic: p[0], level: /^(high|med|low)/i.test(p[1] || '') ? p[1].toLowerCase().match(/^(high|med|low)/)[1] : 'med', why: p.slice(2).join(' | ')}); continue; }
    if (k === 'chapter') { if (arg) chapter(arg); else say('an “@chapter” line has no name on it.'); continue; }
    if (k === 'unit') { if (needCh()) ch.unit = full(t); continue; }
    if (k === 'syllabus') { if (needCh()) ch.syllabus = full(t); continue; }
    if (k === 'planned') { if (needCh()) (ch._plan = ch._plan || []).push(...[arg, ...rows(t)].map(x => ezTitle(x.replace(/^(?:[-*]|\d+[.)])\s+/, ''))).filter(Boolean)); continue; }
    if (k === 'marks') { const n = parseFloat(arg); if (!isNaN(n)) { if (q) q.marks = n; else if (needCh() && !les) ch.marks = n; } continue; }
    if (k === 'lesson') { if (!needCh()) { say(`lesson “${arg}” has no “@chapter” line above it, so I left it out.`); les = q = last = null; continue; } const title = ezTitle(arg); les = {id: ezId(title), title, blocks: []}; ch.lessons.push(les); q = last = null; where = `Lesson “${title}”`; continue; }
    if (k === 'minutes') { const n = minsOf(arg); if (les && n) les.minutes = n; continue; }
    if (k === 'covers') { if (les) les.covers = full(t).split(/\s+\|\s+|\n+/).map(x => x.replace(/^[-*]\s+|^["“]|["”]$/g, '').trim()).filter(Boolean); continue; }
    if (k === 'why' || (k === 'solution' && !(last && last.type === 'run'))) { const x = full(t); if (q) q.solution = [q.solution, x].filter(Boolean).join('\n\n'); else if (last) last[last.type === 'predict' ? 'reveal' : last.type === 'chain' ? 'feedback' : 'solution'] = x; continue; }
    if (k === 'card') { if (!needCh()) { say('a card has no “@chapter” line above it, so I left it out.'); continue; } q = last = les = null; const a = t.body.join('\n').trim(); if (arg && a) ch.mug.push({q: arg, a}); else say(`card “${arg}” needs its answer on the lines under it.`); continue; }
    if (k === 'term') { q = last = null; const p = arg.split(',').map(x => x.trim()).filter(Boolean), d = t.body.join('\n').trim(); if (!p[0] || !d) { say(`term “${arg}” needs its meaning on the line under it.`); continue; }
      const g = {term: p[0], def: d.length > 200 ? d.slice(0, 197).replace(/\s\S*$/, '') + '…' : d}; if (p.length > 1) g.aliases = p.slice(1); if (d.length > 200) g.md = d; if (ch) g.chapter = ch.id; (M.glossary = M.glossary || []).push(g); continue; }
    if (k === 'q' || k === 'question') { if (!needCh()) { say('a question has no “@chapter” line above it, so I left it out.'); q = null; continue; }
      les = last = null; where = ch.title; const m = /^\(?(\d+(?:\.\d+)?)\s*(?:marks?)?\)?\s*$/i.exec(arg); q = choice(m ? {...t, arg: ''} : t, {marks: m ? +m[1] : 1}); ch.questions.push(q); continue; }
    if (k === 'answer') { if (!q) continue; const a = full(t), n = /^([-−–]?\d[\d,]*(?:\.\d+)?)(?:\s*\/\s*(\d+(?:\.\d+)?))?\s*([^\d\s=].{0,24})?$/.exec(a);
      if (q.options) { const i = 'abcdefgh'.indexOf((/^\(?([A-Ha-h])(?:[).:\s]|$)/.exec(a) || [, '?'])[1].toLowerCase()); if (q.answer < 0 && i >= 0 && i < q.options.length) q.answer = i; }
      else if (n) { q.answer = +n[1].replace(/[−–]/, '-').replace(/,/g, '') / (n[2] ? +n[2] : 1); if (n[3]) q.unit = n[3]; if (n[2]) q.tolerance = Math.abs(q.answer) * 1e-3; }
      else q.solution = [a, q.solution].filter(Boolean).join('\n\n'); continue; }
    if (k === 'source') { if (q) q.source = full(t); continue; }
    if (k === 'tags') { if (q) q.concept_tags = full(t).split(/[,;\n]/).map(x => x.trim()).filter(Boolean); continue; }
    if (k === 'tests') { if (last && last.type === 'run') last.tests = rows(t).map(l => { const i = l.indexOf('=>'); return i < 0 ? null : {name: l.slice(0, i).trim() || 'Output', input: l.slice(0, i).trim().replace(/\\n/g, '\n'), expect: l.slice(i + 2).trim().replace(/\\n/g, '\n')}; }).filter(Boolean).slice(0, 12); continue; }
    if (k === 'solution') { last.solution = t.body.join('\n').trim(); continue; }
    if (k === 'text') { const x = full(t); if (x) put({type: 'md', md: x}); continue; }
    if (k === 'screen') { if (put({type: 'screen', title: arg})) { const x = t.body.join('\n').trim(); if (x) put({type: 'md', md: x}); } continue; }
    if (['def', 'trap', 'rule', 'tip', 'note', 'exam'].includes(k)) { const x = full(t); if (x) put({type: 'callout', tone: k, md: x}); continue; }
    if (['predict', 'mcq', 'check'].includes(k)) { const o = choice(t, {type: k === 'predict' ? 'predict' : 'mcq'}); if (good(o, '@' + k)) put(o); else last = null; continue; }
    if (k === 'cloze') { const x = t.body.join('\n').trim(); if (/\[\[.+?\]\]/.test(x)) put({type: 'cloze', term: arg, text: x}); else say(`@cloze “${arg}” needs its key words in [[double brackets]].`); continue; }
    if (k === 'table' || k === 'basis') { const R = rows(t).filter(l => l.includes('|') && !/^[\s|:-]+$/.test(l)).map(pipe); if (R.length > 1) put({type: k, title: arg, head: R[0], rows: R.slice(1)}); else say(`@${k} “${arg}” needs a heading row and at least one more row, with | between the cells.`); continue; }
    if (k === 'steps' || k === 'faded') { const S = []; let O = null;
      t.body.forEach(l => { const m = /^\s*(?:[-*]|\d+[.)]|step\s*\d+[:.)])\s+(.*)$/i.exec(l); if (ezOpt.test(l)) { if (S.length) (S[S.length - 1].o = S[S.length - 1].o || []).push(l); } else if (m) S.push({md: m[1]}); else if (l.trim()) { if (S.length) S[S.length - 1].md += '\n' + l.trim(); else S.push({md: l.trim()}); } });
      if (!S.length) { say(`@${k} “${arg}” has no numbered steps.`); continue; }
      if (k === 'steps') { put({type: 'steps', title: arg, steps: S.map(s => s.md)}); continue; }
      put({type: 'faded', title: arg, steps: S.map(s => { if (!s.o) return {md: s.md}; O = opts(s.o, {md: s.md}); return good(O, 'the blank step') ? {md: s.md, blank: true, options: O.options, answer: O.answer} : {md: s.md}; })}); continue; }
    if (k === 'sort') { const B = [], I = []; rows(t).forEach(l => { const m = /^(?:[-*]\s+)?(.+?)\s*=>\s*([^|]+?)\s*(?:\|\s*(.*))?$/.exec(l); if (!m) return; let b = B.findIndex(x => slug(x) === slug(m[2])); if (b < 0) b = B.push(m[2]) - 1; I.push({text: m[1], bucket: b, ...(m[3] ? {why: m[3]} : {})}); });
      if (B.length > 1) put({type: 'sort', title: arg, buckets: B, items: I}); else say(`@sort “${arg}” needs lines like “item => group”, with at least two groups.`); continue; }
    if (k === 'chain') { const S = [], stem = [arg]; t.body.forEach(l => { const m = /^\s*(.+?):\s*$/.exec(l); if (ezOpt.test(l)) { if (S.length) S[S.length - 1].o.push(l); } else if (m) S.push({label: m[1], o: []}); else if (l.trim() && !S.length) stem.push(l.trim()); });
      const slots = S.map(s => ({label: s.label, stem: s.label, ...opts(s.o, {})})); if (slots.length && slots.every(s => good(s, '@chain part'))) put({type: 'chain', stem: stem.filter(Boolean).join('\n'), slots: slots.map(({label, options, answer}) => ({label, options, answer}))}); else if (!slots.length) say(`@chain “${arg}” needs parts like “Principle:” with options under each.`); continue; }
    if (k === 'anatomy') { const S = []; t.body.forEach(l => { const m = /^\s*(?:[-*]\s+|\d+[.)]\s+)?(?:\*\*)?([^:*]{2,50}?)(?:\*\*)?:(?:\*\*)?\s+(.+)$/.exec(l); if (m) S.push({label: m[1].trim(), md: m[2]}); else if (l.trim() && S.length) S[S.length - 1].md += '\n' + l.trim(); }); if (S.length > 1) put({type: 'anatomy', title: arg, parts: S}); else say(`@anatomy “${arg}” needs at least two lines like “Label: text”.`); continue; }
    if (k === 'desmos') { const E = rows(t).map(x => x.replace(/^[-*]\s+|^`|`$|^\$|\$$/g, '')), v = E.find(x => /^view:/i.test(x)), c = E.find(x => /^caption:/i.test(x)), b = {type: 'desmos', title: arg, expressions: E.filter(x => x !== v && x !== c)}; const n = v && (v.match(/-?\d+(?:\.\d+)?/g) || []).map(Number); if (n && n.length === 4) b.bounds = {left: n[0], right: n[1], bottom: n[2], top: n[3]}; if (c) b.caption = c.slice(8).trim(); if (b.expressions.length) put(b); continue; }
    /* @desmos3d Title: one thing to draw on each line, "| 0 to 5" after a slider or a line in t. With "button:" it becomes a button under the item or question above it */
    if (k === 'desmos3d') { const b = {title: arg, expressions: []}, nums = s => (s.replace(/[−–]/g, '-').replace(/(\d)\s*-\s*(?=-?\d)/g, '$1 ').match(/-?\d+(?:\.\d+)?/g) || []).map(Number); let button = null;
      rows(t).forEach(l => { const x = l.replace(/^[-*]\s+/, ''), m = /^(range|view|caption|button)\s*:\s*(.+)$/i.exec(x);
        if (m) { const f = m[1].toLowerCase(); if (f === 'caption') b.caption = m[2]; else if (f === 'button') button = m[2].replace(/`/g, '').trim(); else { const n = nums(m[2]); if (n.length) b.range = Math.max(...n.map(Math.abs)); } return; }
        const [e, ...more] = x.replace(/`/g, '').split(/\s+\|\s+/), latex = e.replace(/^\$+|\$+$/g, '').trim(), o = {latex}; if (!latex) return;
        more.forEach(p => { const n = nums(p.replace(/^[a-z]\s*[:=]/i, '')); if (/^#[0-9a-f]{3,6}$/i.test(p.trim())) o.color = p.trim(); else if (n.length > 1) { if (/^[A-Za-z](?:_\{?\w+\}?)?\s*=\s*[-\d.]+$/.test(latex)) o.sliderBounds = {min: n[0], max: n[1], ...(n[2] ? {step: n[2]} : {})}; else o.parametricDomain = {min: n[0], max: n[1]}; } });
        b.expressions.push(Object.keys(o).length > 1 ? o : latex); });
      if (!b.expressions.length) { say(`@desmos3d “${arg}” has nothing to draw. Put one equation, point or vector on each line.`); continue; }
      const home = q || last; if (button != null && home && !['run', 'scene3d', 'desmos3d'].includes(home.type)) home.desmos3d = {button, ...b}; else put({type: 'desmos3d', ...b}); continue; }
    if (k === 'plot') { const b = {type: 'plot', title: arg, x: [0, 10], y: [0, 10], params: [], curves: [], points: []}, nums = s => (s.replace(/−/g, '-').match(/-?\d+(?:\.\d+)?/g) || []).map(Number); let bad = '';
      rows(t).forEach(l => { const m = /^(?:[-*]\s+)?(x|y|x ?label|y ?label|slider|curve|dashed|point|caption)\s*:\s*(.+)$/i.exec(l); if (!m) return; const f = m[1].toLowerCase().replace(' ', ''), v = m[2].replace(/`/g, '').trim();
        if (f === 'x' || f === 'y') { const n = nums(v.replace(/(\d)\s*(?:-|–|to|,|\.\.)\s*(?=-?\d)/gi, '$1 ')); if (n.length > 1) b[f] = n.slice(0, 2); }
        else if (f === 'xlabel') b.xLabel = v; else if (f === 'ylabel') b.yLabel = v; else if (f === 'caption') b.caption = v;
        else if (f === 'slider') { const p = v.split(',').map(x => x.trim()), n = nums(p.slice(2).join(' ').replace(/(\d)\s*(?:-|–|to)\s*(?=-?\d)/gi, '$1 ')); if (/^[A-Za-z]\w*$/.test(p[0]) && n.length >= 2) b.params.push({id: p[0], label: p[1] || p[0], min: n[0], max: n[1], step: n[2] || (n[1] - n[0]) / 20, value: n[3] != null ? n[3] : (n[0] + n[1]) / 2}); else bad = l; }
        else if (f === 'point') { const i = v.lastIndexOf('='), p = v.slice(i + 1).replace(/^\s*\(|\)\s*$/g, '').split(','); if (i > 0 && p.length === 2) b.points.push({label: v.slice(0, i).trim(), x: p[0].trim(), y: p[1].trim()}); else bad = l; }
        else { const i = v.indexOf('='); if (i > 0) b.curves.push({label: v.slice(0, i).trim(), expr: v.slice(i + 1).trim(), ...(f === 'dashed' ? {dash: true} : {})}); else bad = l; } });
      const vars = b.params.map(p => p.id); try { if (!b.curves.length) throw 0; b.curves.forEach(c => compileExpr(c.expr, ['x', ...vars])); b.points.forEach(p => { compileExpr(p.x, vars); compileExpr(p.y, vars); }); } catch(e) { bad = bad || (b.curves.length ? (e.message || 'a formula') : 'no “curve: name = formula” line'); }
      if (bad) say(`@plot “${arg}” can't be drawn: ${bad}. Formulas use x, the slider letters, numbers and + - * / ^ ( ), with * for every multiplication.`); else put(b); continue; }
    if (k === 'interactive') { const h = t.body.join('\n').trim(); if (/<[a-z]/i.test(h)) { if (/(?:src|href)\s*=\s*["']?https?:/i.test(h)) say(`@interactive “${arg}” loads something from the internet, which is blocked. Everything has to be inside it.`); put({type: 'interactive', title: arg, height: 440, html: h}); } else say(`@interactive “${arg}” has no HTML in it.`); continue; }
    if (k === 'run') { const p = arg.split(/\s+/), lang = (p.shift() || '').toLowerCase(), L = t.body.slice(); let task = ''; while (L.length && (!L[0].trim() || /^\s*task:/i.test(L[0]))) { const x = L.shift(); if (x.trim()) task = x.replace(/^\s*task:\s*/i, ''); } const c = L.join('\n').replace(/\s+$/, ''); if (/^(python|java)$/.test(lang) && c) put({type: 'run', lang, title: p.join(' '), ...(task ? {task} : {}), code: c}); else say(`@run needs python or java after it, and the program under it.`); continue; }
    /* @trace python Words on the button: a button that steps through the program, under the item or question above it */
    if (k === 'trace') { const [, lang, button] = /^(\w*)\s*(.*)$/.exec(arg), typed = [], L = t.body.slice(); while (L.length && (!L[0].trim() || /^\s*input:/i.test(L[0]))) { const x = L.shift(); if (x.trim()) typed.push(x.replace(/^\s*input:\s*/i, '')); }
      const code = L.join('\n').replace(/\s+$/, ''), b = {lang: lang.toLowerCase(), ...(button ? {button: button.trim()} : {}), ...(typed.length ? {input: typed.join('\n')} : {}), code}, home = q || last;
      if (!/^(python|java)$/.test(b.lang) || !code) say('@trace needs python or java after it, and the program under it.'); else if (home && !['run', 'scene3d', 'desmos3d'].includes(home.type)) home.trace = b; else { const {button: title, ...o} = b; put({type: 'run', ...(title ? {title} : {}), ...o}); } continue; }
    if (k === 'json') { const r = looseJSON([arg, ...t.body].join('\n')).docs.map(d => tidyJSON(d, '')); if (r.length) r.flat().forEach(b => b && b.type && put(b)); else say('an “@json” block could not be read.'); continue; }
  }
  if (T.length && T[T.length - 1].k !== 'end') { where = ''; say('the part has no @end line, so it may have been cut off. Send it again with fewer lessons or questions in it.'); }
  /* what every question needs and the AI shouldn't have to work out */
  M.chapters.forEach(c => {
    where = c.title; const seen = new Set();
    c.questions = c.questions.filter(x => {
      if (!x.stem) return false; if (x.options && !good(x, 'question')) return false;
      if (!x.options) { delete x.options; if (typeof x.answer !== 'number') { delete x.answer; if (!x.solution) { say(`question “${x.stem.slice(0, 60)}” has no @answer or @why.`); return false; } } }
      const key = ezHash(flatWords(x.stem) + (x.options ? '|' + x.options.map(flatWords).sort().join('|') : '')); if (seen.has(key)) return false; seen.add(key);
      x.kind = x.options ? 'mcq' : typeof x.answer === 'number' ? 'numerical' : x.marks >= 4 ? 'long' : 'short';
      x.id = c.id.slice(0, 40) + '-q' + key; x.source = x.source || 'Original'; x.concept_tags = x.concept_tags && x.concept_tags.length ? x.concept_tags : [c.title]; x.solution = x.solution || '';
      x.expected_latency_ms = Math.min(600000, Math.round({mcq: 6000 + 9000 * x.marks, numerical: 25000 * x.marks, short: 25000 * x.marks, long: 60000 * x.marks}[x.kind])); return true; });
    if (c.lessons.length || c.questions.length || c.mug.length || c._plan) plan.chapters.push({title: c.title, unit: c.unit || '', syllabus: c.syllabus || '', marks: c.marks, lessons: c._plan || []});
    c.lessons = c.lessons.filter(s => { if (s.blocks.length) return true; where = `Lesson “${s.title}”`; say('nothing in it could be read.'); return false; });
    c.lessons.forEach(s => s.blocks.forEach((b, i) => { if (['plot', 'interactive', 'desmos', 'desmos3d'].includes(b.type) && ![s.blocks[i - 1], s.blocks[i + 1]].some(x => x && ['predict', 'mcq'].includes(x.type))) { where = `Lesson “${s.title}”`; say(`put a @predict right before the @${b.type} “${b.title || ''}”.`); } }));
    delete c._plan;
  });
  M.chapters = M.chapters.filter(c => c.lessons.length || c.questions.length || c.mug.length);
  if (plan.units.length) M.syllabus = plan.units;
  return {module: M, plan, problems};
}

/* ---- the plan, kept between pastes: which chapters and lessons are still to come ---- */
const planFor = id => prefs.mkPlan && prefs.mkPlan.id === id ? prefs.mkPlan : null;
function keepPlan(id, got){
  const old = planFor(id) || {id, units: [], chapters: [], skip: []}, near = (a, b) => ezId(ezTitle(a)) === ezId(ezTitle(b));
  if (got.units.length) old.units = got.units;
  got.chapters.forEach(c => { const o = old.chapters.find(x => near(x.title, c.title)); if (!o) { old.chapters.push(c); return; } ['unit', 'syllabus', 'marks'].forEach(k => { if (c[k] != null && c[k] !== '' && !o[k]) o[k] = c[k]; }); c.lessons.forEach(l => { if (!o.lessons.some(x => near(x, l))) o.lessons.push(l); }); });
  prefs.mkPlan = old; savePrefs(); return old;
}
/* fill in what the plan already knows, and check the syllabus-only rule where we can */
function finishEasy(R){
  const M = R.module, plan = keepPlan(M.id, R.plan); if (plan.units.length) M.syllabus = plan.units.map(u => ({...u}));
  M.chapters.forEach(c => {
    const p = plan.chapters.find(x => ezId(ezTitle(x.title)) === c.id); if (p) ['unit', 'syllabus', 'marks'].forEach(k => { if (p[k] != null && p[k] !== '') c[k] = p[k]; });
    const u = plan.units.find(x => c.unit && (slug(x.unit) === slug(c.unit) || slug(unitName(x.unit).name) === slug(unitName(c.unit).name))); if (u) c.unit = u.unit;
    const k = u && M.syllabus.find(x => x.unit === u.unit); if (k) k.in_module = true;
    c.lessons.forEach(s => { const all = flatWords(c.syllabus); if (!all) return; if (!s.covers || !s.covers.length) R.problems.push(`Lesson “${s.title}”: no @covers line, so which syllabus words does it teach?`); else s.covers.filter(w => !all.includes(flatWords(w))).forEach(w => R.problems.push(`Lesson “${s.title}”: “${w.slice(0, 80)}” is not in the chapter's syllabus word for word. If the syllabus doesn't list it, the lesson shouldn't be there.`)); });
  });
  return plan;
}
/* a lesson or a set of questions joins the chapter that is already here instead of replacing it */
function joinChapter(o, c){
  ['title', 'unit', 'syllabus', 'marks', 'priority'].forEach(k => { if (c[k] != null && c[k] !== '' && (o[k] == null || o[k] === '')) o[k] = c[k]; });
  const into = (key, id) => { o[key] = o[key] || []; (c[key] || []).forEach(x => { const i = o[key].findIndex(y => id(y) === id(x)); if (i < 0) o[key].push(x); else o[key][i] = x; }); };
  into('submodules', x => x.id); into('questions', x => x.id); into('mug', x => slug(x.q) || x.q);
}
