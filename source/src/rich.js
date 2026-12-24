/* ---------- rich questions: KaTeX maths, HTML stems, grid-in answers, levels, answer elimination ----------
   See "Rich questions" in MODULE_FORMAT.md. */
// "XII" -> "Class XII"; a name with a space in it ("Digital SAT") is shown as it is
const clsName = c => { c = String(c || '').replace(/^class\s*/i, ''); return !c ? '' : /\s/.test(c) ? c : 'Class ' + c; };
const unesc = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const TEXC = new Map();
// x is HTML-escaped TeX. Falls back to texLite when KaTeX is missing or the TeX is broken.
function texHtml(x, display){
  const key = (display ? 'D' : 'I') + x; let h = TEXC.get(key); if (h) return h;
  const K = window.katex;
  try { if (!K) throw 0; h = K.renderToString(unesc(x), {displayMode: !!display, throwOnError: true, strict: 'ignore', output: 'html'}); }
  catch (e) { h = '<span class="math">' + texLite(x) + '</span>'; }
  if (TEXC.size > 4000) TEXC.clear();
  TEXC.set(key, h); return h;
}
const RT_TAGS = new Set('p,br,hr,b,strong,i,em,u,s,sub,sup,ul,ol,li,span,div,table,caption,thead,tbody,tfoot,tr,td,th,colgroup,col,figure,figcaption,blockquote,cite,code,pre,img,h3,h4,svg,g,path,line,rect,circle,ellipse,polyline,polygon,text,tspan,defs,clippath,pattern,marker,use,title,desc,lineargradient,stop'.split(','));
const RT_ATTR = /^(class|id|style|src|alt|width|height|colspan|rowspan|scope|start|type|viewbox|d|x|y|x1|y1|x2|y2|cx|cy|r|rx|ry|dx|dy|points|transform|fill|fill-opacity|fill-rule|clip-rule|stroke|stroke-.*|opacity|font-.*|text-anchor|dominant-baseline|alignment-baseline|letter-spacing|clip-path|clippathunits|pattern.*|marker.*|ref[xy]|orient|preserveaspectratio|offset|stop-.*|role|aria-label|href|xlink:href)$/i;
function cleanHtml(s, tex){
  const doc = new DOMParser().parseFromString('<body>' + s + '</body>', 'text/html');
  const walk = el => { Array.from(el.children).forEach(c => {
    if (!RT_TAGS.has(c.localName.toLowerCase())) { c.remove(); return; }
    Array.from(c.attributes).forEach(a => {
      const n = a.name.toLowerCase(), v = a.value;
      const bad = !RT_ATTR.test(n) || (n === 'src' && !/^data:image\/(png|jpeg|gif|webp);/i.test(v)) || (/href$/.test(n) && !/^#/.test(v)) || /url\((?!\s*["']?#)/i.test(v) || /expression\(|javascript:/i.test(v) || (n === 'style' && /\\|position\s*:\s*fixed/i.test(v));
      if (bad) c.removeAttribute(a.name);
    });
    walk(c); }); };
  walk(doc.body);
  return tex ? texNodes(doc) : doc.body.innerHTML;
}
/* \( \) and \[ \] become maths in text only. Done on the page tree, not on the HTML string, so TeX inside an attribute stays an attribute */
function texNodes(doc){
  doc.body.normalize();
  const it = doc.createTreeWalker(doc.body, 4), all = []; while (it.nextNode()) if (/\\[(\[]/.test(it.currentNode.nodeValue)) all.push(it.currentNode);
  all.forEach(t => {
    const h = esc(t.nodeValue).replace(/\\\[([\s\S]+?)\\\]/g, (_, x) => texHtml(x, true)).replace(/\\\(([\s\S]+?)\\\)/g, (_, x) => texHtml(x));
    const box = doc.createElement('template'); box.innerHTML = h; t.replaceWith(box.content);
  });
  return doc.body.innerHTML;
}
const richHtml = s => '<div class="rich">' + cleanHtml(s || '', true) + '</div>';
const qfmt = (q, s) => q.fmt === 'html' ? richHtml(s) : md(s);
const qopt = (q, s) => q.fmt === 'html' ? richHtml(s) : mdi(s);
// plain one-line text of a question, for lists and search
function qPlain(q){
  if (q._plain == null) Object.defineProperty(q, '_plain', {enumerable: false, value: q.fmt === 'html'
    ? unesc(String(q.stem || '').replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\\\((.+?)\\\)/g, (_, x) => x.replace(/\^\s*\{?\s*\\circ\s*\}?/g, '°').replace(/\\(left|right|text|mathrm|,|;)/g, '').replace(/\\d?frac\{([^{}]*)\}\{([^{}]*)\}/g, '$1/$2').replace(/[\\{}]/g, ' ')).replace(/\s+/g, ' ').trim()
    : String(q.stem || '').replace(/[*_`#$|]/g, '')});
  return q._plain;
}
/* grid-in answers: "3/17", ".1765", "-2.5" */
function gridNum(s){
  s = String(s == null ? '' : s).replace(/[−–]/g, '-').replace(/[\s,$%]/g, '');
  const m = /^(-?\d*\.?\d+|-?\d+\.)(?:\/(-?\d*\.?\d+))?$/.exec(s); if (!m) return NaN;
  const v = parseFloat(m[1]); return m[2] != null ? (parseFloat(m[2]) ? v / parseFloat(m[2]) : NaN) : v;
}
function gridOk(q, typed){
  const v = gridNum(typed); if (isNaN(v)) return false;
  const acc = q.accepted.map(gridNum).filter(x => !isNaN(x));
  if (acc.some(a => Math.abs(a - v) < 1e-9)) return true;
  // a long decimal rounded or cut at 4 or more places also counts
  const dec = (String(typed).split('.')[1] || '').replace(/\D/g, '').length;
  return dec >= 4 && q.accepted.some(a => /\//.test(a) && Math.abs(gridNum(a) - v) < Math.pow(10, -dec));
}
const ansText = q => q.accepted ? q.accepted.join(' or ') : q.answer;
/* levels */
const LEVELS = [['easy','Easy'],['medium','Medium'],['hard','Hard']];
const LVN = {easy: 0, medium: 1, hard: 2};
const lvPill = q => q.level ? `<span class="pill ${({easy:'low', medium:'med', hard:'high'})[q.level] || ''}">${esc(q.level)}</span>` : '';
const hasLevels = m => m.chapters.some(c => c.questions.some(q => q.level));
// easy first, hard last; band (1 to 7) breaks ties inside a level
function climbOrder(pool, n){
  const by = [[], [], []]; shuffle(pool).forEach(o => by[LVN[o.q.level] ?? 1].push(o));
  let pick = pool.slice();
  if (n && n < pool.length) { pick = []; let k = 0; while (pick.length < n) { const b = by[k % 3]; if (b.length) pick.push(b.pop()); k++; if (!by.some(x => x.length)) break; } }
  return pick.sort((a, b) => ((LVN[a.q.level] ?? 1) - (LVN[b.q.level] ?? 1)) || ((a.q.band || 4) - (b.q.band || 4)));
}
/* chapter groups: [{name, list:[[chapter, index]]}] */
function chapGroups(m){
  const g = [], at = {}; m.chapters.forEach((c, i) => { const k = c.group || ''; if (!(k in at)) { at[k] = g.length; g.push({name: k, list: []}); } g[at[k]].list.push([c, i]); });
  return g;
}
// lessons that match what was missed, for the results page
function relearn(m, atts){
  const n = {}; atts.forEach(a => { if (a.score >= 1) return; const c = chapOfA(m, a); if (c && c.submodules.length) (n[c.id] = n[c.id] || {c, k: 0}).k++; });
  const L = Object.values(n).sort((a, b) => b.k - a.k).slice(0, 6); if (!L.length) return '';
  return `<div class="card block"><b>Go relearn these</b><div class="chips" style="margin-top:10px">${L.map(o => `<a class="chip" href="#/m/${m.id}/c/${o.c.id}">${esc(o.c.title)} · ${o.k} missed</a>`).join('')}</div></div>`;
}
