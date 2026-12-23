/* ================= v1.0.2 features: side panel, glossary links, smart search, dictionary, Wikipedia, lock mode ================= */
let prefs = {panel: 'pop', history: []};
function savePrefs(){ DB.set('prefs', prefs); }
let LOCK = false;                       // true during practice sessions and flashcard drills
let CALC_OK = false;                    // true while an SAT Math question is up: the calculator and reference tabs still open
const CALC_TABS = [['graph','Graph'],['calc','Calculator'],['ref','Reference']];
function allowCalc(on){ if (CALC_OK && !on && LOCK) closePanel('all'); CALC_OK = on; }
const locked = tab => LOCK && !(CALC_OK && CALC_TABS.some(t => t[0] === tab));
function lock(on){ LOCK = on; document.body.classList.toggle('locked', on); if (on) closePanel('all'); const s = $('#search'); if (s) s.placeholder = on ? 'Search is off. Eyes on the question.' : 'Search anything  ( / )'; }

/* ---------- glossary ---------- */
let GLOSS = [], GLOSS_RE = null;
const stripMd = s => String(s||'').replace(/\$([^$]+)\$/g, '$1').replace(/[*_`#>|]/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim();
function termFromMug(q){
  q = stripMd(q).replace(/[?:.]+$/, '');
  let m = q.match(/^(?:define|definition of|what is meant by|what is|what are|meaning of|state the meaning of)\s+(?:the\s+|an?\s+)?(.+)$/i);
  if (m) return m[1];
  if (/[:=→()\d]|\b(vs|versus|and|or|from|means|of the|how|why|when|which|formula|list|features|types|state|explain|give|assumptions|stages?|relation|difference|between|example|shape|rule|condition)\b/i.test(q)) return null;
  if (q.split(/\s+/).length <= 4) return q;
  return null;
}
function buildGlossary(){
  const seen = new Map(); GLOSS = [];
  const add = (t, o) => { const k = t.toLowerCase(); if (t.length < 2 || seen.has(k)) return; seen.set(k, GLOSS.length); GLOSS.push({term: t, ...o}); };
  subjects().forEach(m => {
    (m.glossary||[]).forEach(g => add(g.term, {aliases: g.aliases||[], def: g.def || stripMd(g.md).slice(0, 220), md: g.md || g.def, mid: m.id, cid: g.chapter, sid: g.lesson}));
    m.chapters.forEach(c => c.mug.forEach(x => { const t = termFromMug(x.q); if (t) add(t, {aliases: [], def: stripMd(x.a).split(/(?<=[.!?])\s/)[0].slice(0, 240), md: x.a, mid: m.id, cid: c.id}); }));
  });
  const words = [];
  GLOSS.forEach((g, i) => [g.term, ...(g.aliases||[])].forEach(w => words.push([w, i])));
  words.sort((a, b) => b[0].length - a[0].length);
  GLOSS_IDX = new Map(words.map(([w, i]) => [w.toLowerCase(), i]));
  GLOSS_CASE = new Set(words.filter(([w]) => /^[A-Z0-9]{2,5}s?$/.test(w)).map(([w]) => w));
  GLOSS_RE = words.length ? new RegExp('(?<![\\w-])(' + words.map(([w]) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(?![\\w-])', 'gi') : null;
}
let GLOSS_IDX = new Map(), GLOSS_CASE = new Set();
function linkTerms(root, skipIdx){
  if (!GLOSS_RE || LOCK) return;
  const used = new Set(skipIdx != null ? [skipIdx] : []);
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {acceptNode: n => n.parentElement.closest('a,code,pre,button,h1,.gl,.opt,iframe,svg,input,textarea,.lbl,.kick,th') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT});
  const nodes = []; while (walk.nextNode()) nodes.push(walk.currentNode);
  nodes.forEach(n => {
    const t = n.nodeValue; GLOSS_RE.lastIndex = 0; let m, last = 0, frag = null;
    while ((m = GLOSS_RE.exec(t))) {
      const w = m[1]; let gi = GLOSS_IDX.get(w.toLowerCase());
      if (gi == null || used.has(gi)) continue;
      const canon = [...GLOSS_CASE].find(x => x.toLowerCase() === w.toLowerCase());
      if (canon && canon !== w) continue;           // MC only matches "MC", not "mc"
      used.add(gi); frag = frag || document.createDocumentFragment();
      frag.append(t.slice(last, m.index)); const a = document.createElement('a'); a.className = 'gl'; a.dataset.g = gi; a.href = 'javascript:void 0'; a.textContent = w; frag.append(a); last = m.index + w.length;
    }
    if (frag) { frag.append(t.slice(last)); n.replaceWith(frag); }
  });
}
// hover tooltip + click
const tipEl = () => $('#tip');
document.addEventListener('mouseover', e => {
  const l = e.target.closest && e.target.closest('a.gl'); const tip = tipEl(); if (!tip) return;
  if (!l) { tip.hidden = true; return; }
  const g = GLOSS[+l.dataset.g]; if (!g) return;
  tip.innerHTML = `<b>${esc(g.term)}</b><span>${esc(g.def)}</span><i>click for the full tea</i>`; tip.hidden = false;
  const r = l.getBoundingClientRect(); tip.style.left = Math.max(8, Math.min(r.left, innerWidth - 340)) + 'px';
  tip.style.top = (r.bottom + 10 + tip.offsetHeight > innerHeight ? r.top - tip.offsetHeight - 8 : r.bottom + 8) + 'px';
});
window.addEventListener('scroll', () => { const t = tipEl(); if (t) t.hidden = true; }, true);
document.addEventListener('click', e => { const l = e.target.closest('a.gl'); if (!l) return; e.preventDefault(); tipEl().hidden = true; openPanel('term', +l.dataset.g); });
// double-click any word -> dictionary
document.addEventListener('dblclick', e => {
  if (LOCK || !e.target.closest('#app .md, #app .content, .zpanel .pb .md')) return;
  const w = String(window.getSelection() || '').trim().replace(/[^A-Za-z'-]/g, '');
  if (w.length > 1) openPanel('dict', w);
});

/* ---------- the / panels ----------
   A panel floats as a popup by default. Drag its top bar anywhere; drop it on the left or right edge to pin it there.
   Pinned, drag its inner edge to make it as wide as you like. Floating, drag the corner to resize.
   ＋ opens another panel, so you can have search, the dictionary and a Desmos graph open side by side.
   The first panel remembers where it was; extra ones open as popups and go away when you close them. */
let PANEL = null;                        // the panel you touched last: openPanel() with no target goes there
let panelTab = 'search', panelArg = null; // mirrors PANEL's tab for older code
let PZ = 60;
const allPanels = () => $$('.zpanel');
const openPanels = () => allPanels().filter(p => !p.hidden);
function primaryPanel(){ const p = $('#panel'); if (!p._init) { p._init = true; p.classList.add('zpanel'); p._primary = true; } return p; }
function newPanel(){
  const p = document.createElement('aside'); p.className = 'zpanel'; p.hidden = true; document.body.appendChild(p);
  const base = PANEL && !PANEL.hidden ? PANEL.getBoundingClientRect() : null, k = openPanels().length;
  p._mode = 'pop'; p._g = base ? {x: base.left + 36, y: base.top + 36, w: Math.min(560, base.width), h: Math.min(560, base.height)} : null;
  if (p._g && p._g.x + 200 > innerWidth) p._g.x = 30 + k * 30;
  return p;
}
/* mid-drill the calculator has its own remembered spot: pinned beside the question, so it never covers it */
function modeOf(p){ if (LOCK && p._primary) return prefs.drillPanel || (innerWidth > 900 ? 'right' : 'pop'); if (p._primary) { if (prefs.panelV !== 2) { prefs.panel = 'pop'; prefs.panelV = 2; } return prefs.panel || 'pop'; } return p._mode || 'pop'; }
function dockPanel(p, m){
  if (m !== 'pop') openPanels().forEach(o => { if (o !== p && modeOf(o) === m) dockRaw(o, 'pop'); });   // one panel per edge
  dockRaw(p, m);
}
function dockRaw(p, m){ if (LOCK && p._primary) { prefs.drillPanel = m; savePrefs(); } else if (p._primary) { prefs.panel = m; savePrefs(); } else p._mode = m; placePanel(p); }
function pw(p){ const W = innerWidth; const v = p._primary ? prefs.pw : p._pw; return Math.max(280, Math.min(v || 460, W - 240)); }
function setPw(p, v){ if (p._primary) prefs.pw = v; else p._pw = v; }
function panelGeo(p){
  p = p || primaryPanel();
  const W = innerWidth, H = innerHeight;
  const d = {w: Math.min(720, W - 40), h: Math.min(Math.round(H * .74), H - 90)};
  const saved = p._primary ? prefs.pop : p._g;
  const g = Object.assign({}, d, {x: Math.round((W - d.w) / 2), y: 70}, saved || {});
  g.w = Math.max(320, Math.min(g.w, W - 16)); g.h = Math.max(240, Math.min(g.h, H - 70));
  g.x = Math.max(8 - g.w + 120, Math.min(g.x, W - 120)); g.y = Math.max(56, Math.min(g.y, H - 50));
  if (p._primary) prefs.pop = g; else p._g = g;
  return g;
}
function setGeo(p, g){ if (p._primary) prefs.pop = Object.assign(panelGeo(p), g); else p._g = Object.assign(panelGeo(p), g); }
function bodyDock(){
  let l = 0, r = 0;
  openPanels().forEach(p => { const m = modeOf(p); if (m === 'left') l = pw(p); if (m === 'right') r = pw(p); });
  document.body.classList.toggle('panel-left', !!l); document.body.classList.toggle('panel-right', !!r);
  document.body.style.setProperty('--pwl', l + 'px'); document.body.style.setProperty('--pwr', r + 'px');
}
function placePanel(p){
  if (!p) { openPanels().forEach(placePanel); bodyDock(); return; }
  if (p.hidden) return bodyDock();
  const mode = modeOf(p), g = panelGeo(p);
  p.classList.toggle('pop', mode === 'pop'); p.classList.toggle('dock-left', mode === 'left'); p.classList.toggle('dock-right', mode === 'right');
  if (mode === 'pop') Object.assign(p.style, {left: g.x + 'px', top: g.y + 'px', width: g.w + 'px', height: g.h + 'px', right: '', bottom: ''});
  else Object.assign(p.style, {left: mode === 'left' ? '0px' : '', right: mode === 'right' ? '0px' : '', top: '', bottom: '0px', width: pw(p) + 'px', height: ''});
  $$('[data-pm]', p).forEach(b => b.classList.toggle('on', b.dataset.pm === mode));
  p.style.setProperty('--ph', p.getBoundingClientRect().height + 'px');
  bodyDock();
  if (window.Dz) Dz.resize();
}
function front(p){ if (!p) return; PANEL = p; p.style.zIndex = ++PZ; panelTab = p._tab; panelArg = p._arg; }
function openPanel(tab, arg, opts){
  if (locked(tab || 'search')) { toast('Nope. Search and side apps are off until you finish. No peeking.'); return; }
  opts = opts || {};
  let p = opts.panel;
  if (!p && opts.fresh && openPanels().length) p = newPanel();
  if (!p) p = (PANEL && !PANEL.hidden) ? PANEL : (openPanels().pop() || primaryPanel());
  p._tab = tab || p._tab || 'search'; p._arg = arg; p.hidden = false; front(p);
  renderPanel(p); placePanel(p);
  return p;
}
/* the Desmos button in the top bar: bring a graph panel forward, or open one */
function openGraph(spec){
  if (locked('graph')) return toast('Desmos is off until you finish. The graph under the answer still works.');
  const g = openPanels().find(p => p._tab === 'graph');
  if (g) { front(g); if (spec) { g._arg = spec; renderPanel(g); } return g; }
  return openPanel('graph', spec, {fresh: true});
}
function closePanel(p){
  if (p === undefined) { if (!openPanels().length) return; p = openPanels().sort((a, b) => (+b.style.zIndex || 0) - (+a.style.zIndex || 0))[0]; }
  if (p === 'all') { openPanels().forEach(x => closePanel(x)); return; }
  if (!p || p.hidden) return;
  if (window.Dz) Dz.park(p);
  if (p._primary) p.hidden = true; else { if (window.Dz) Dz.drop(p); p.parentNode.removeChild(p); }
  if (PANEL === p) PANEL = openPanels().sort((a, b) => (+b.style.zIndex || 0) - (+a.style.zIndex || 0))[0] || null;
  bodyDock();
}
function renderPanel(p){
  p = p || PANEL || primaryPanel();
  if (window.Dz) Dz.park(p);
  const tab = p._tab || 'search', arg = p._arg;
  const tabs = LOCK ? CALC_TABS : [['search','Search'],['dict','Dictionary'],['wiki','Wikipedia'],['graph','Graph'],['calc','Calculator'], ...(tab === 'ref' ? [['ref','Reference']] : [])];
  p.innerHTML = `<div class="ph" title="Drag to move. Drop on the left or right edge to pin."><div class="ptabs">${tabs.map(([k,n]) => `<button class="${tab===k?'on':''}" data-pt="${k}">${n}</button>`).join('')}${tab==='term'?'<button class="on">Term</button>':''}</div>
    <span class="pmodes" role="group" aria-label="Where the panel sits"><button data-pm="left" title="Pin to the left">◧</button><button data-pm="pop" title="Float as a popup">❐</button><button data-pm="right" title="Pin to the right">◨</button></span>${LOCK ? '' : '<button class="btn sm ghost" data-pnew title="Open another panel">＋</button>'}<button class="btn sm ghost" data-pc title="Close (Esc)">✕</button></div><div class="pb"></div>
    <div class="pgrip" title="Drag to resize"></div><div class="pcorner" title="Drag to resize"></div>`;
  const pb = $('.pb', p); p.dataset.tab = tab;
  if (PANEL === p) { panelTab = tab; panelArg = arg; }
  if (tab === 'term') termPage(pb, arg);
  if (tab === 'search') searchPage(pb, arg);
  if (tab === 'dict') dictPage(pb, arg);
  if (tab === 'wiki') wikiPage(pb, arg);
  if (tab === 'ref') refPage(pb);
  if (tab === 'graph' || tab === 'calc') desmosPage(pb, tab, arg);
  placePanel(p);
}
/* drag to move / dock, drag edges to resize */
(function(){
  let drag = null;
  const hint = () => { let h = $('#dockhint'); if (!h) { h = document.createElement('div'); h.id = 'dockhint'; document.body.appendChild(h); } return h; };
  document.addEventListener('pointerdown', e => {
    const p = e.target.closest && e.target.closest('.zpanel'); if (!p || p.hidden || e.button !== 0) return;
    if (PANEL !== p) front(p);
    const grip = e.target.closest('.pgrip'), corner = e.target.closest('.pcorner'), bar = e.target.closest('.ph');
    if (!grip && !corner && !(bar && !e.target.closest('button,input,a'))) return;
    e.preventDefault(); const r = p.getBoundingClientRect();
    drag = {p, kind: grip ? 'grip' : corner ? 'corner' : 'move', sx: e.clientX, sy: e.clientY, r, ox: e.clientX - r.left, oy: e.clientY - r.top, moved: false};
    document.body.classList.add('pdragging');
  });
  document.addEventListener('pointermove', e => {
    if (!drag) return; const p = drag.p, W = innerWidth;
    if (drag.kind === 'grip') { setPw(p, modeOf(p) === 'left' ? e.clientX : W - e.clientX); placePanel(p); return; }
    if (drag.kind === 'corner') { setGeo(p, {w: drag.r.width + e.clientX - drag.sx, h: drag.r.height + e.clientY - drag.sy}); placePanel(p); return; }
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) return;
    drag.moved = true;
    if (modeOf(p) !== 'pop') {          // pull a pinned panel off its edge: it turns into a popup under the pointer
      const g = panelGeo(p); dockRaw(p, 'pop'); drag.ox = Math.min(drag.ox, g.w - 60); drag.oy = 18;
    }
    setGeo(p, {x: e.clientX - drag.ox, y: e.clientY - drag.oy}); placePanel(p);
    const side = e.clientX < 48 ? 'left' : e.clientX > W - 48 ? 'right' : null, h = hint();
    h.className = side ? 'on ' + side : ''; h.style.width = Math.min(pw(p), W - 240) + 'px'; drag.side = side;
  });
  const end = () => {
    if (!drag) return; document.body.classList.remove('pdragging');
    const p = drag.p; if (drag.side) dockPanel(p, drag.side);
    hint().className = ''; drag = null; placePanel(p); savePrefs();
  };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  addEventListener('resize', () => placePanel());
})();
document.addEventListener('click', e => {
  // a panel re-renders on click (dictionary chips, search results), which detaches e.target, so check the original path
  const p = e.composedPath().find(n => n.classList && n.classList.contains('zpanel'));
  if (!p) return;
  const t = e.target.closest('[data-pt]'); if (t) { p._tab = t.dataset.pt; p._arg = null; front(p); renderPanel(p); return; }
  const m = e.target.closest('[data-pm]'); if (m) { dockPanel(p, m.dataset.pm); savePrefs(); return; }
  if (e.target.closest('[data-pnew]')) { openPanel('search', null, {fresh: true}); return; }
  if (e.target.closest('[data-pc]')) { closePanel(p); return; }
  const a = e.target.isConnected && e.target.closest('a[href^="#/"]'); if (a && modeOf(p) === 'pop') closePanel(p);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closePanel(); const t = tipEl(); if (t) t.hidden = true; } });

function termPage(pb, gi){
  const g = GLOSS[gi]; if (!g) { pb.innerHTML = '<div class="muted">That term ghosted us. Rude.</div>'; return; }
  const m = modById(g.mid), c = m && chapById(m, g.cid);
  const inLessons = [];
  if (m) m.chapters.forEach(ch => ch.submodules.forEach(s => { const t = s.blocks.map(blockText).join(' ').toLowerCase(); if (t.includes(g.term.toLowerCase())) inLessons.push([ch, s]); }));
  pb.innerHTML = `<div class="kick">${c ? esc(c.title) : 'Term'}</div><h2 class="pt">${esc(g.term)}</h2><div class="md termdef">${md(g.md)}</div>
    ${inLessons.length ? `<h3>Shows up in</h3><div class="plist">${inLessons.slice(0, 8).map(([ch, s]) => `<a href="#/m/${m.id}/c/${ch.id}/${s.id}">${esc(s.title)} <span class="dim">· ${esc(ch.title)}</span></a>`).join('')}</div>` : ''}
    <div class="row" style="margin-top:14px">${m && c ? `<a class="btn sm" href="#/m/${m.id}/mug/${c.id}">Mug it up</a>` : ''}<button class="btn sm" data-look="${esc(g.term)}">Dictionary</button><button class="btn sm" data-wiki="${esc(g.term)}">Wikipedia</button></div>`;
  linkTerms($('.termdef', pb), gi);
  pb.onclick = e => { const d = e.target.closest('[data-look]'); if (d) openPanel('dict', d.dataset.look.split(/\s+/).pop()); const w = e.target.closest('[data-wiki]'); if (w) openPanel('wiki', {q: w.dataset.wiki}); };
}

/* ---------- smart search ---------- */
let SINDEX = null;
function buildIndex(){
  SINDEX = [];
  const push = (type, title, path, href, text, boost=0) => SINDEX.push({type, title, path, href, text, tl: title.toLowerCase(), xl: (title + ' ' + text).toLowerCase(), boost});
  subjects().forEach(m => {
    push('Module', modTitle(m), [m.board, clsName(m.class)].filter(Boolean).join(' '), `#/m/${m.id}`, m.subject || '', 2);
    m.chapters.forEach(c => {
      push('Chapter', c.title, modTitle(m), `#/m/${m.id}/c/${c.id}`, stripMd(c.syllabus), 3);
      c.submodules.forEach(s => push('Lesson', s.title, modTitle(m) + ' › ' + c.title, `#/m/${m.id}/c/${c.id}/${s.id}`, stripMd(s.blocks.map(blockText).join(' ')), 2));
      c.mug.forEach(x => push('Mug card', stripMd(x.q), c.title, `#/m/${m.id}/mug/${c.id}`, stripMd(x.a), 1));
      c.questions.forEach(q => push('Question', (q.fmt ? qPlain(q) : stripMd(q.stem)).slice(0, 90), c.title + (q.source ? ' · ' + q.source : ''), `#/m/${m.id}/practice/${c.id}`, q.fmt ? '' : stripMd(q.solution), 0));
    });
  });
  GLOSS.forEach((g, i) => push('Term', g.term, 'Definition', 'term:' + i, g.def, 4));
}
const toks = q => q.toLowerCase().split(/[^a-z0-9₹%]+/).filter(t => t.length > 1 || /\d/.test(t));
function lev1(a, b){ if (Math.abs(a.length - b.length) > 1) return false; let i = 0, j = 0, d = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++d > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } } return d + (a.length - i) + (b.length - j) <= 1; }
function smartSearch(q){
  if (!SINDEX) buildIndex();
  const ql = q.trim().toLowerCase(), T = toks(q); if (!T.length) return [];
  const scored = [];
  for (const it of SINDEX) {
    let s = 0;
    if (it.tl === ql) s += 120; else if (it.tl.startsWith(ql)) s += 70; else if (it.tl.includes(ql)) s += 45;
    let all = true;
    for (const t of T) {
      if (it.tl.includes(t)) s += 14;
      else if (it.xl.includes(t)) s += 5;
      else if (t.length > 4 && it.tl.split(/\W+/).some(w => lev1(w, t))) s += 6;   // typo-tolerant on titles
      else all = false;
    }
    if (!all && s < 45) continue;
    if (s > 0) scored.push([s + it.boost * 4, it]);
  }
  scored.sort((a, b) => b[0] - a[0]);
  return scored.slice(0, 60).map(x => x[1]);
}
function snippet(text, q){
  const t = toks(q).find(t => text.toLowerCase().includes(t)); if (!t) return esc(text.slice(0, 120));
  const i = text.toLowerCase().indexOf(t), a = Math.max(0, i - 50);
  return (a ? '…' : '') + esc(text.slice(a, i)) + '<mark>' + esc(text.slice(i, i + t.length)) + '</mark>' + esc(text.slice(i + t.length, i + t.length + 90)) + '…';
}
function searchPage(pb, initial){
  pb.innerHTML = `<input id="sq" class="sq" placeholder="Search everything. Typos are fine, we got you." autocomplete="off" value="${esc(initial||'')}"><div class="sfilters chips"></div><div id="sr"></div>`;
  const inp = $('#sq', pb), sr = $('#sr', pb); let sel = 0, flat = [], filter = '';
  const TYPES = ['Term','Lesson','Chapter','Mug card','Question','Module'];
  async function run(){
    const q = inp.value.trim();
    if (q.length < 2) {
      sr.innerHTML = prefs.history.length ? `<div class="row small muted" style="margin:10px 0 4px"><span>Recent searches</span><span class="spacer"></span><button class="btn sm ghost" data-clear>Clear</button></div>` + prefs.history.map(h => `<button class="hist" data-h="${esc(h)}">↺ ${esc(h)}</button>`).join('') : '<div class="empty small">Search lessons, terms, mug cards, questions, the dictionary and Wikipedia. <br>Tip: press <span class="kbd">/</span> anywhere.</div>';
      $('.sfilters', pb).innerHTML = ''; flat = []; return;
    }
    let res = smartSearch(q);
    const counts = {}; res.forEach(r => counts[r.type] = (counts[r.type]||0) + 1);
    $('.sfilters', pb).innerHTML = `<button class="chip ${!filter?'on':''}" data-f="">All</button>` + TYPES.filter(t => counts[t]).map(t => `<button class="chip ${filter===t?'on':''}" data-f="${t}">${t} ${counts[t]}</button>`).join('');
    if (filter) res = res.filter(r => r.type === filter);
    const groups = {}; res.forEach(r => (groups[r.type] = groups[r.type] || []).push(r));
    flat = []; let h = '';
    // maths first: a sum gets its answer, an equation gets a Desmos button
    if (/[+\-*/^%!(×÷]|\b(sqrt|sin|cos|tan|log|ln|pi|of)\b|π/i.test(q) && !filter) {
      const cv = QC.evaluate(q);
      if (cv != null) { flat.push({href: 'calc:' + QC.fmt(cv)}); h += `<div class="sgrp">Calculator</div><a class="sres qcalc" data-i="${flat.length-1}"><b>= ${esc(QC.fmt(cv))}</b><div class="small muted">${esc(q)} · Enter copies the answer</div></a>`; }
      else { const lt = QC.plottable(q); if (lt) { flat.push({href: 'plot:' + lt}); h += `<div class="sgrp">Desmos</div><a class="sres qplot" data-i="${flat.length-1}"><b>📈 Plot it in Desmos</b><div class="small muted mono">${esc(q)}</div></a>`; } }
    }
    // quick answers: dictionary + wikipedia
    const dw = q.split(/\s+/).length <= 2 && DICT ? dictLookup(q) : null;
    if (dw && !filter) { flat.push({href: 'dict:' + dw.word}); h += `<div class="sgrp">Dictionary</div><a class="sres" data-i="${flat.length-1}"><b>${esc(dw.word)}</b> <span class="dim">${esc(dw.senses[0].pos)}</span><div class="small muted">${esc(dw.senses[0].def)}</div></a>`; }
    (filter ? [filter] : TYPES).forEach(t => { if (!groups[t]) return; h += `<div class="sgrp">${t}s</div>`; groups[t].slice(0, filter ? 40 : 5).forEach(r => { flat.push(r); h += `<a class="sres" data-i="${flat.length-1}"><b>${esc(r.title)}</b><div class="p">${esc(r.path)}</div>${r.type !== 'Chapter' && r.type !== 'Module' ? `<div class="small muted">${snippet(r.text, q)}</div>` : ''}</a>`; }); if (!filter && groups[t].length > 5) h += `<button class="more" data-f="${t}">+${groups[t].length - 5} more ${t.toLowerCase()}s</button>`; });
    if (Wiki.ready() && !filter) h += `<div class="sgrp">Wikipedia</div><div id="swiki" class="small muted">Digging through ${esc(Wiki.info().title)}…</div>`;
    if (!flat.length && !Wiki.ready()) h += `<div class="empty small">Nothing. Zero. Zilch. Try fewer words, or check the dictionary tab.</div>`;
    sr.innerHTML = h; sel = 0; mark();
    if (Wiki.ready() && !filter) { const my = q; try { const w = await Wiki.search(q, 5); if (inp.value.trim() !== my) return; const el = $('#swiki', pb); if (!el) return;
      el.outerHTML = w.length ? w.map(x => { flat.push({href: 'wiki:' + x.path}); return `<a class="sres" data-i="${flat.length-1}"><b>${esc(x.title)}</b>${x.snippet ? `<div class="small muted">${x.snippet.replace(/<(?!\/?b>)[^>]*>/g, '')}</div>` : ''}</a>`; }).join('') : '<div class="small muted">Wikipedia has nothing on that. Rare L.</div>'; } catch(e) { const el = $('#swiki', pb); if (el) el.textContent = 'Wikipedia search broke: ' + e.message; } }
  }
  function mark(){ $$('.sres', sr).forEach(a => a.classList.toggle('sel', +a.dataset.i === sel)); const s = $('.sres.sel', sr); if (s) s.scrollIntoView({block: 'nearest'}); }
  function go(i){
    const r = flat[i]; if (!r) return; const q = inp.value.trim();
    prefs.history = [q, ...prefs.history.filter(x => x !== q)].slice(0, 15); savePrefs();
    if (r.href.startsWith('calc:')) { const v = r.href.slice(5); (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(() => toast('Copied ' + v), () => toast('= ' + v)); return; }
    if (r.href.startsWith('plot:')) return Dz.plot(r.href.slice(5));
    if (r.href.startsWith('term:')) return openPanel('term', +r.href.slice(5));
    if (r.href.startsWith('dict:')) return openPanel('dict', r.href.slice(5));
    if (r.href.startsWith('wiki:')) return openPanel('wiki', {path: r.href.slice(5)});
    location.hash = r.href; const pp = pb.closest('.zpanel'); if (pp && modeOf(pp) === 'pop') closePanel(pp);
  }
  let tmr; inp.addEventListener('input', () => { clearTimeout(tmr); tmr = setTimeout(run, 120); });
  inp.addEventListener('keydown', e => { if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(flat.length - 1, sel + 1); mark(); } if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); mark(); } if (e.key === 'Enter') go(sel); });
  pb.onclick = e => {
    const a = e.target.closest('.sres'); if (a) return go(+a.dataset.i);
    const f = e.target.closest('[data-f]'); if (f) { filter = f.dataset.f; run(); return; }
    const h = e.target.closest('[data-h]'); if (h) { inp.value = h.dataset.h; run(); inp.focus(); return; }
    if (e.target.closest('[data-clear]')) { prefs.history = []; savePrefs(); run(); }
  };
  inp.focus(); setTimeout(() => document.activeElement !== inp && inp.focus(), 30); run();
}
function openSearch(initial){ openPanel('search', initial); }

/* ---------- dictionary (WordNet) ---------- */
let DICT = null, DICT_KEYS = null, dictLoading = null;
async function gunzip(bytes){ const ds = new DecompressionStream('gzip'); const s = new Blob([bytes]).stream().pipeThrough(ds); return new Response(s).text(); }
function loadDict(){
  if (DICT) return Promise.resolve(DICT);
  if (dictLoading) return dictLoading;
  dictLoading = (async () => {
    let bytes = null; const el = document.getElementById('zb-dict');
    if (el && el.textContent.trim().length > 100) { const s = atob(el.textContent.trim()); bytes = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i); }
    else bytes = await DB.get('dictpack');
    if (!bytes) return null;
    const d = JSON.parse(await gunzip(bytes));
    DICT = d; DICT_KEYS = Object.keys(d.words).sort(); return DICT;
  })().catch(e => { console.error(e); dictLoading = null; return null; });
  return dictLoading;
}
function lemmas(w){
  w = w.toLowerCase().trim(); const c = [w];
  const rules = [['ies','y'],['ves','f'],['es',''],['s',''],['ied','y'],['ed',''],['ed','e'],['ing',''],['ing','e'],['er',''],['est',''],['ier','y'],['iest','y'],["'s",'']];
  rules.forEach(([a, b]) => { if (w.endsWith(a) && w.length > a.length + 2) c.push(w.slice(0, -a.length) + b); });
  if (/(.)\1(ed|ing)$/.test(w)) c.push(w.replace(/(.)\1(ed|ing)$/, '$1'));
  return [...new Set(c)];
}
function dictLookup(q){
  if (!DICT) return null;
  for (const w of lemmas(q)) { const ids = DICT.words[w]; if (ids && ids.length) {
    const senses = ids.map(i => { const s = DICT.synsets[i]; return {pos: {n:'noun',v:'verb',a:'adjective',r:'adverb'}[s[0]] || s[0], def: s[1], ex: s[2], syn: s[3].filter(x => x.toLowerCase() !== w), ant: s[4], sim: (s[5]||[]).flatMap(j => DICT.synsets[j][3]).slice(0, 8), hyp: (s[6]||[]).flatMap(j => DICT.synsets[j][3].slice(0, 2))}; });
    return {word: w, senses};
  } }
  return null;
}
function dictSuggest(p, n=8){ if (!DICT_KEYS) return []; p = p.toLowerCase(); let lo = 0, hi = DICT_KEYS.length; while (lo < hi) { const m = (lo + hi) >> 1; if (DICT_KEYS[m] < p) lo = m + 1; else hi = m; } const out = []; for (let i = lo; i < DICT_KEYS.length && out.length < n && DICT_KEYS[i].startsWith(p); i++) out.push(DICT_KEYS[i]); return out; }
async function dictPage(pb, word){
  pb.innerHTML = `<input id="dq" class="sq" placeholder="Look up any English word" autocomplete="off" value="${esc(word||'')}"><div id="dsug" class="chips" style="margin:8px 0"></div><div id="dr"><div class="muted small">Loading the dictionary… (first time takes a sec, it's 147k words)</div></div>`;
  const d = await loadDict(); const dr = $('#dr', pb), inp = $('#dq', pb);
  if (!d) { dr.innerHTML = `<div class="empty small">No dictionary in this copy of the app. Import the <code>.zbdict</code> pack with ＋ Import and it lives here forever.</div>`; return; }
  const show = w => {
    const r = dictLookup(w); $('#dsug', pb).innerHTML = '';
    if (!r) { const s = dictSuggest(w.slice(0, Math.max(2, w.length - 2)), 10); dr.innerHTML = `<div class="muted">“${esc(w)}”? Never heard of her.</div>` + (s.length ? `<div class="small muted" style="margin-top:8px">Did you mean:</div><div class="chips">${s.map(x => `<button class="chip" data-w="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''); return; }
    const byPos = {}; r.senses.forEach(s => (byPos[s.pos] = byPos[s.pos] || []).push(s));
    const allSyn = [...new Set(r.senses.flatMap(s => s.syn.concat(s.sim)))].slice(0, 30), allAnt = [...new Set(r.senses.flatMap(s => s.ant))];
    const chip = x => `<button class="chip" data-w="${esc(x)}">${esc(x)}</button>`;
    dr.innerHTML = `<h2 class="pt">${esc(r.word)}</h2>` + Object.entries(byPos).map(([pos, ss]) => `<div class="dpos">${pos}</div><ol class="dsense">${ss.slice(0, 8).map(s => `<li>${esc(s.def)}${s.ex.length ? `<div class="dex">“${esc(s.ex[0])}”</div>` : ''}${s.hyp.length ? `<div class="small dim">a type of: ${s.hyp.map(esc).join(', ')}</div>` : ''}</li>`).join('')}</ol>`).join('') +
      `<h3>Thesaurus</h3>${allSyn.length ? `<div class="small muted">Similar</div><div class="chips">${allSyn.map(chip).join('')}</div>` : '<div class="small muted">No synonyms. This word is one of a kind.</div>'}${allAnt.length ? `<div class="small muted" style="margin-top:8px">Opposite</div><div class="chips">${allAnt.map(chip).join('')}</div>` : ''}
      <p class="small dim" style="margin-top:18px">${esc(d.name)}. ${esc(d.license)}</p>`;
  };
  inp.addEventListener('input', () => { const v = inp.value.trim(); if (v.length < 2) return; $('#dsug', pb).innerHTML = dictSuggest(v).map(x => `<button class="chip" data-w="${esc(x)}">${esc(x)}</button>`).join(''); });
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') show(inp.value.trim()); });
  pb.onclick = e => { const c = e.target.closest('[data-w]'); if (c) { inp.value = c.dataset.w; show(c.dataset.w); } };
  if (word) show(word); else { dr.innerHTML = '<div class="muted small">Type a word. Or double-click any word in a lesson to look it up.</div>'; inp.focus(); }
}

/* ---------- Wikipedia (Kiwix ZIM) ---------- */
const canPick = !!window.showOpenFilePicker;
async function zimFromHandle(ask){
  const h = await DB.get('zimHandle'); if (!h) return null;
  let p = await h.queryPermission({mode: 'read'});
  if (p !== 'granted' && ask) p = await h.requestPermission({mode: 'read'});
  return p === 'granted' ? h.getFile() : null;
}
async function connectZim(f){
  const pb = PANEL && $('.pb', PANEL); if (pb) pb.innerHTML = '<div class="muted">Waking up Wikipedia… big file, give it a sec.</div>';
  try { const info = await Wiki.open(f); toast(`Wikipedia connected: ${info.title}${info.fulltext ? ' (full-text search on)' : ''}`); buildIndex(); }
  catch (e) { toast('That ZIM file did not open: ' + e.message, 5000); }
  openPanels().filter(p => p._tab === 'wiki').forEach(p => renderPanel(p));
}
async function pickZim(){
  if (canPick) { try { const [h] = await window.showOpenFilePicker({types: [{description: 'Kiwix ZIM', accept: {'application/octet-stream': ['.zim']}}]}); await DB.set('zimHandle', h); return connectZim(await h.getFile()); } catch (e) { if (e.name === 'AbortError') return; } }
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.zim'; i.onchange = () => i.files[0] && connectZim(i.files[0]); i.click();
}
let wikiHist = [];
async function wikiPage(pb, arg){
  if (!Wiki.ready()) {
    const h = canPick ? await DB.get('zimHandle') : null;
    pb.innerHTML = `<h2 class="pt">Offline Wikipedia</h2><div class="md"><p>Grab a Wikipedia file from Kiwix once, then search it here with zero internet.</p><ol><li>Download <code>wikipedia_en_simple_all_maxi</code> (or any <code>.zim</code>) from <b>download.kiwix.org/zim/wikipedia</b> or the Kiwix app library.</li><li>Click <b>Connect</b> and pick the file. It stays on your disk; nothing gets copied or uploaded.</li></ol><p class="small muted">Chrome and Edge remember the file, so next time it's one click. Other browsers ask you to pick it each visit.</p></div>
      <div class="row">${h ? `<button class="btn pri" data-zr>Reconnect ${esc(h.name)}</button>` : ''}<button class="btn ${h ? '' : 'pri'}" data-zp>${h ? 'Pick a different file' : 'Connect a .zim file'}</button></div>`;
    pb.onclick = async e => { if (e.target.closest('[data-zp]')) pickZim(); if (e.target.closest('[data-zr]')) { const f = await zimFromHandle(true); if (f) connectZim(f); else toast('Browser said no to reading the file. Pick it again.'); } };
    return;
  }
  const inf = Wiki.info();
  pb.innerHTML = `<div class="row"><input id="wq" class="sq" style="flex:1" placeholder="Search ${esc(inf.title)}" autocomplete="off"><button class="btn sm ghost" data-wb title="Back">◂</button></div><div id="wsug"></div><div id="wart"></div>
    <p class="small dim">${esc(inf.title)} · ${(inf.size/1e9).toFixed(2)} GB · ${inf.fulltext ? 'full-text search' : 'title search'} <button class="btn sm ghost" data-zx>disconnect</button></p>`;
  const inp = $('#wq', pb), sug = $('#wsug', pb), art = $('#wart', pb);
  let tmr; inp.addEventListener('input', () => { clearTimeout(tmr); tmr = setTimeout(async () => { const q = inp.value.trim(); if (q.length < 2) { sug.innerHTML = ''; return; } const r = await Wiki.suggest(q, 8); sug.innerHTML = r.map(x => `<a class="sres" data-wp="${esc(x.path)}"><b>${esc(x.title)}</b></a>`).join('') || '<div class="small muted">No title matches. Press Enter for full-text.</div>'; }, 150); });
  inp.addEventListener('keydown', async e => { if (e.key !== 'Enter') return; const r = await Wiki.search(inp.value.trim(), 15); sug.innerHTML = r.map(x => `<a class="sres" data-wp="${esc(x.path)}"><b>${esc(x.title)}</b>${x.snippet ? `<div class="small muted">${x.snippet.replace(/<(?!\/?b>)[^>]*>/g, '')}</div>` : ''}</a>`).join('') || '<div class="small muted">Nada.</div>'; });
  pb.onclick = e => { const a = e.target.closest('[data-wp]'); if (a) { sug.innerHTML = ''; showArticle(art, a.dataset.wp); }
    if (e.target.closest('[data-wb]') && wikiHist.length > 1) { wikiHist.pop(); showArticle(art, wikiHist.pop()); }
    if (e.target.closest('[data-zx]')) { Wiki.close(); renderPanel(pb.closest(".zpanel")); } };
  if (arg && arg.path) showArticle(art, arg.path);
  else if (arg && arg.q) { inp.value = arg.q; inp.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter'})); }
  else { const mp = await Wiki.main(); if (mp) showArticle(art, mp); }
}
const WIKI_CSS = `body{margin:0;padding:6px 16px 40px;font:15px/1.6 Inter,system-ui,sans-serif;max-width:none}
img{max-width:100%;height:auto}
.mw-parser-output>table,.infobox,table.wikitable{max-width:100%;overflow:auto}
@media (max-width:720px){.infobox{float:none!important;margin:0 auto 12px!important;width:100%!important}}
html.zb-dark,html.zb-dark body,html.zb-dark #content,html.zb-dark .mw-body,html.zb-dark section,html.zb-dark details{background:#15171e!important;color:#ecebe4!important}
html.zb-dark a{color:#7aa7ff!important}html.zb-dark a.new{color:#ff8f6b!important}
html.zb-dark .infobox,html.zb-dark .wikitable,html.zb-dark .navbox,html.zb-dark .sidebar,html.zb-dark .thumbinner,html.zb-dark figure,html.zb-dark .mw-references-wrap,html.zb-dark .toc,html.zb-dark .ambox,html.zb-dark .hatnote{background:#1c1f29!important;color:#ecebe4!important;border-color:#2e3342!important}
html.zb-dark th,html.zb-dark td{border-color:#2e3342!important;color:#ecebe4!important}
html.zb-dark .infobox th,html.zb-dark .infobox-above,html.zb-dark .infobox-header,html.zb-dark .wikitable th,html.zb-dark .navbox-title,html.zb-dark .navbox-group,html.zb-dark [style*="background"]{background-color:#252a37!important;color:#ecebe4!important}
html.zb-dark figcaption,html.zb-dark .thumbcaption,html.zb-dark .infobox-caption{color:#b8b7b0!important}
html.zb-dark h1,html.zb-dark h2,html.zb-dark h3,html.zb-dark h4{color:#ecebe4!important;border-color:#2e3342!important}
html.zb-dark img{background:#ecebe4;border-radius:2px}
html.zb-dark img.mwe-math-fallback-image-inline{filter:invert(.9) hue-rotate(180deg);background:none}`;
async function showArticle(box, path){
  box.innerHTML = '<div class="muted small">Loading…</div>';
  const r = await Wiki.get(path); if (!r) { box.innerHTML = '<div class="muted">Couldn\'t find that page in the file.</div>'; return; }
  wikiHist.push(path);
  let html = new TextDecoder().decode(r.data);
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const dir = p => p.split('/').slice(0, -1);
  const resolveFrom = (from, u) => { if (!u || /^(https?:|data:|mailto:|#|\/\/)/.test(u)) return null; const parts = dir(from); let raw = u.split('#')[0].split('?')[0]; try { raw = decodeURIComponent(raw); } catch(e) {}
    raw.split('/').forEach(s => { if (s === '..') parts.pop(); else if (s && s !== '.') parts.push(s); }); return parts.join('/'); };
  const resolve = u => resolveFrom(path, u);
  const b64 = d => { let s = ''; for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode.apply(null, d.subarray(i, i + 0x8000)); return btoa(s); };
  // the ZIM's own stylesheets, inlined in order (that's what makes infoboxes, galleries and references look like Wikipedia)
  const css = [];
  for (const l of [...doc.querySelectorAll('link[rel=stylesheet][href]')]) {
    const p = resolve(l.getAttribute('href')); if (!p) continue;
    try { const g = await Wiki.get(p); if (g) css.push(new TextDecoder().decode(g.data).replace(/url\(\s*(['"]?)(?!data:)[^)'"]*\1\s*\)/g, 'none')); } catch(e) {}
  }
  const inlineStyles = [...doc.querySelectorAll('style')].map(n => n.textContent);
  doc.querySelectorAll('script,link,style,iframe,object,embed').forEach(n => n.remove());
  const imgs = [...doc.querySelectorAll('img')].slice(0, 200);
  await Promise.all(imgs.map(async im => { const p = resolve(im.getAttribute('src') || ''); im.removeAttribute('srcset'); im.removeAttribute('loading'); if (!p) { im.remove(); return; } try { const g = await Wiki.get(p); if (g && g.data.length < 3000000) im.src = `data:${g.mime || 'image/webp'};base64,${b64(g.data)}`; else im.remove(); } catch(e) { im.remove(); } }));
  doc.querySelectorAll('a[href]').forEach(a => { const h = a.getAttribute('href'); if (h.startsWith('#')) return; const p = resolve(h); if (p) a.setAttribute('data-zb', p); else if (/^(https?:)?\/\//.test(h)) a.setAttribute('data-ext', '1'); });
  const body = doc.body ? doc.body.innerHTML : html;
  const theme = prefs.wikiTheme || (document.documentElement.classList.contains('light') ? 'light' : 'dark');
  const f = document.createElement('iframe'); f.className = 'wframe'; f.setAttribute('sandbox', 'allow-scripts');
  f.srcdoc = `<!doctype html><html class="zb-${theme}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${css.join('\n')}</style><style>${inlineStyles.join('\n')}</style><style>${WIKI_CSS}</style></head><body>${body}<scr${''}ipt>document.addEventListener('click',function(e){var a=e.target.closest('a');if(!a)return;var h=a.getAttribute('href')||'';if(h.charAt(0)==='#'){e.preventDefault();var t=document.getElementById(decodeURIComponent(h.slice(1)));if(t){var d=t.closest('details');if(d)d.open=true;t.scrollIntoView({behavior:'smooth'});}return;}e.preventDefault();if(a.dataset.zb)parent.postMessage({zbwiki:a.dataset.zb},'*');});</scr${''}ipt></body></html>`;
  const bar = document.createElement('div'); bar.className = 'row small'; bar.style.margin = '0 0 6px';
  bar.innerHTML = `<span class="muted">Offline Wikipedia</span><span class="spacer"></span><button class="btn sm ghost" data-wt>${theme === 'dark' ? '☀ Light page' : '☾ Dark page'}</button>`;
  bar.querySelector('[data-wt]').onclick = () => { prefs.wikiTheme = theme === 'dark' ? 'light' : 'dark'; savePrefs(); wikiHist.pop(); showArticle(box, path); };
  box.innerHTML = ''; box.appendChild(bar); box.appendChild(f);
  const onMsg = e => { if (e.source !== f.contentWindow || !e.data || !e.data.zbwiki) return; window.removeEventListener('message', onMsg); showArticle(box, e.data.zbwiki); };
  window.addEventListener('message', onMsg);
}

/* make-a-module page: maker.js */
function embedded(id){ const el = document.getElementById(id); try { return el ? JSON.parse(el.textContent) : ''; } catch(e) { return ''; } }
