/* ================= v1.0.2 features: side panel, glossary links, smart search, dictionary, Wikipedia, lock mode ================= */
let prefs = prefsBase();
function savePrefs(){ DB.set(AK('prefs'), prefs); noteSettings(); }
let LOCK = false;                       // true during practice sessions and flashcard drills
let CALC_OK = false;                    // true while an SAT Math question is up: the calculator and reference tabs still open
const CALC_TABS = [['graph','Graph'],['calc','Calculator'],['ref','Reference']];
function allowCalc(on){ if (CALC_OK && !on && LOCK) closePanel('all'); CALC_OK = on; }
const locked = tab => LOCK && !(CALC_OK && CALC_TABS.some(t => t[0] === tab));
function lock(on){ LOCK = on; document.body.classList.toggle('locked', on); if (on) closePanel('all'); const s = $('#search'); if (s) s.placeholder = on ? 'Search is off. Eyes on the question.' : 'Search anything  ( / )'; }

/* ---------- glossary ---------- */
let GLOSS = [];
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
  const add = (t, o) => { const k = o.mid + '\n' + t.toLowerCase(); if (t.length < 2 || seen.has(k)) return; seen.set(k, GLOSS.length); GLOSS.push({term: t, ...o}); };
  subjects().forEach(m => {
    (m.glossary||[]).forEach(g => { const x = /(?:^|\n)\W*meaning\W*:\W*(\S[\s\S]*)/i.exec(g.md || g.def || ''), d = x && x[1].trim(), short = w => w === w.toLowerCase() && g.term.length - w.length > 2 && w.split(' ').every((p, i) => (g.term.toLowerCase().split(' ')[i] || '').startsWith(p));   // an AI sometimes puts a joke before the meaning, or makes up short forms such as "sys"
      add(g.term, {aliases: (g.aliases||[]).filter(w => !short(w)), def: d ? stripMd(d).slice(0, 220) : g.def || stripMd(g.md).slice(0, 220), md: d || g.md || g.def, mid: m.id, cid: g.chapter, sid: g.lesson}); });
    m.chapters.forEach(c => c.mug.forEach(x => { const t = termFromMug(x.q); if (t) add(t, {aliases: [], def: stripMd(x.a).split(/(?<=[.!?])\s/)[0].slice(0, 240), md: x.a, mid: m.id, cid: c.id}); }));
  });
  GLOSS_BY = new Map(); GLOSS.forEach((g, i) => { if (!GLOSS_BY.has(g.mid)) GLOSS_BY.set(g.mid, []); GLOSS_BY.get(g.mid).push(i); });
}
/* each subject links only its own terms, so Chemistry stays out of a Maths lesson */
let GLOSS_BY = new Map();
const wordy = w => w.length > 1 && !(w.length < 4 && w === w.toLowerCase());   // for short forms. A, I or S for a quantity, and made-up ones such as "int", turn up in any sentence
function glossOf(mid){
  const L = GLOSS_BY.get(mid); if (!L) return null; if (L.re) return L;
  const words = L.flatMap(i => [GLOSS[i].term, ...GLOSS[i].aliases.filter(wordy)].map(w => [w, i])).sort((a, b) => b[0].length - a[0].length);
  L.idx = new Map(); words.forEach(([w, i]) => { const k = w.toLowerCase(); if (!L.idx.has(k) || GLOSS[i].term === w) L.idx.set(k, i); });   // a term's own name wins over another's short form
  L.caps = new Map(words.filter(([w]) => /^[A-Z0-9]{2,5}s?$/.test(w)).map(([w]) => [w.toLowerCase(), w]));
  L.re = new RegExp('(?<![\\w-])(' + words.map(([w]) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(?![\\w-])', 'gi');
  return L;
}
const glossHere = () => { const p = /^#\/m\/([^/]+)/.exec(location.hash), m = p && modById(decodeURIComponent(p[1])); return m ? m.id : ''; };
function linkTerms(root, skipIdx){
  const S = LOCK ? null : glossOf(skipIdx != null ? GLOSS[skipIdx].mid : glossHere()); if (!S) return;
  const used = new Set(skipIdx != null ? [skipIdx] : []);
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {acceptNode: n => n.parentElement.closest('a,code,pre,button,h1,.gl,.opt,iframe,svg,input,textarea,.lbl,.kick,th') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT});
  const nodes = []; while (walk.nextNode()) nodes.push(walk.currentNode);
  nodes.forEach(n => {
    const t = n.nodeValue; S.re.lastIndex = 0; let m, last = 0, frag = null;
    while ((m = S.re.exec(t))) {
      const w = m[1]; const gi = S.idx.get(w.toLowerCase());
      if (gi == null || used.has(gi)) continue;
      const canon = S.caps.get(w.toLowerCase());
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
  $$('[data-pm]', p).forEach(b => { b.classList.toggle('on', b.dataset.pm === mode); b.setAttribute('aria-pressed', b.dataset.pm === mode); });
  const pin = $('[data-ppin]', p), pinned = isPinned(p); p.classList.toggle('pinned', pinned);
  if (pin) { pin.hidden = mode !== 'pop'; pin.classList.toggle('on', pinned); pin.setAttribute('aria-pressed', pinned); pin.title = pinned ? 'Pinned here. Press to let a click elsewhere hide it again' : 'Pin it here: clicking elsewhere won\'t hide it'; }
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
  STASH = STASH.filter(x => x !== p);
  p._tab = tab || p._tab || 'search'; p._arg = arg; p.hidden = false; front(p);
  renderPanel(p); placePanel(p);
  return p;
}
/* the graph button in the top bar: bring a graph panel forward, or open one */
function openGraph(spec, three){
  const tab = three ? 'graph3d' : 'graph';
  if (locked(tab)) return toast('The calculator is off until you finish. The graph under the answer still works.');
  const g = openPanels().find(p => p._tab === tab);
  if (g) { front(g); if (spec) { g._arg = spec; renderPanel(g); } return g; }
  return openPanel(tab, spec, {fresh: true});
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
/* panel icons: one stroke set, so every tab and control reads the same in every theme */
const PI = (d, extra = '') => `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${d}</svg>`;
const P_ICON = {
  search: PI('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  dict: PI('<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5M9 7h6"/>'),
  tr: PI('<path d="M4 6h9M8.5 4v2c0 4-2 7-5 9M6 10c1.5 2.5 3.5 4 6 5"/><path d="m13 21 4-9 4 9M14.5 18h5"/>'),
  wiki: PI('<path d="m3 6 3.5 12L10 9l2 0 3.5 9L19 6"/><path d="M2 6h3M19 6h3"/>'),
  graph: PI('<path d="M3 3v18h18"/><path d="M6 16c3 0 4-9 7-9s3 6 6 6"/>'),
  graph3d: PI('<path d="M12 3 20 7.5v9L12 21l-8-4.5v-9z"/><path d="M12 12v9M12 12 4 7.5M12 12l8-4.5"/>'),
  calc: PI('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/>'),
  code: PI('<path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>'),
  ref: PI('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>'),
  term: PI('<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.2"/>'),
  left: PI('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/><path d="M5.5 8h1M5.5 11h1" />'),
  pop: PI('<rect x="6" y="6" width="14" height="12" rx="2"/><path d="M3 15V5a2 2 0 0 1 2-2h11"/>'),
  right: PI('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/><path d="M17.5 8h1M17.5 11h1"/>'),
  pin: PI('<path d="M9 4h6l-1 5 4 4H6l4-4z"/><path d="M12 13v7"/>'),
  plus: PI('<path d="M12 5v14M5 12h14"/>'),
  close: PI('<path d="M6 6l12 12M18 6 6 18"/>'),
  back: PI('<path d="m15 6-6 6 6 6"/>'),
  swap: PI('<path d="M7 7h12l-3-3M17 17H5l3 3"/>')
};
/* a floating panel can be pinned where it is: clicks elsewhere (and Esc) leave it alone until it's unpinned or closed */
const isPinned = p => modeOf(p) === 'pop' && !!(p._primary && !LOCK ? prefs.panelPin : p._pinned);
function setPinned(p, on){ if (p._primary && !LOCK) { prefs.panelPin = on; savePrefs(); } else p._pinned = on; placePanel(p); }
function renderPanel(p){
  p = p || PANEL || primaryPanel();
  if (window.Dz) Dz.park(p);
  const tab = p._tab || 'search', arg = p._arg;
  const tabs = LOCK ? CALC_TABS : [['search','Search'],['dict','Dictionary'],['tr','Translate'],['wiki','Wikipedia'],['graph','Graph'],['graph3d','3D graph'],['calc','Calculator'],['code','Code'], ...(tab === 'ref' ? [['ref','Reference']] : [])];
  p.innerHTML = `<div class="ph" title="Drag to move. Drop on the left or right edge to dock it."><div class="ptabs" role="tablist">${tabs.map(([k,n]) => `<button class="ptab${tab===k?' on':''}" data-pt="${k}" role="tab" aria-selected="${tab===k}" title="${n}" aria-label="${n}">${P_ICON[k] || ''}<span>${n}</span></button>`).join('')}${tab==='term'?`<button class="ptab on" role="tab" aria-selected="true">${P_ICON.term}<span>Term</span></button>`:''}</div>
    <span class="ptools"><button class="pico" data-ppin title="Pin it here: clicking elsewhere won't hide it" aria-label="Pin it here" aria-pressed="false">${P_ICON.pin}</button><span class="pmodes" role="group" aria-label="Where the panel sits"><button class="pico" data-pm="left" title="Dock on the left" aria-label="Dock on the left">${P_ICON.left}</button><button class="pico" data-pm="pop" title="Float" aria-label="Float">${P_ICON.pop}</button><button class="pico" data-pm="right" title="Dock on the right" aria-label="Dock on the right">${P_ICON.right}</button></span>${LOCK ? '' : `<button class="pico" data-pnew title="Open another panel" aria-label="Open another panel">${P_ICON.plus}</button>`}<button class="pico" data-pc title="Close" aria-label="Close">${P_ICON.close}</button></span></div><div class="pb"></div>
    <div class="pgrip" title="Drag to resize"></div><div class="pcorner" title="Drag to resize"></div>`;
  const pb = $('.pb', p); p.dataset.tab = tab;
  const tabRow = $('.ptabs', p), onTab = $('.on', tabRow); if (onTab && tabRow.scrollWidth > tabRow.clientWidth) tabRow.scrollLeft = onTab.offsetLeft - tabRow.offsetLeft - 40;   // a phone scrolls the tabs sideways
  if (PANEL === p) { panelTab = tab; panelArg = arg; }
  if (tab === 'term') termPage(pb, arg);
  if (tab === 'search') searchPage(pb, arg);
  if (tab === 'dict') dictPage(pb, arg);
  if (tab === 'tr') trPage(pb, arg);
  if (tab === 'wiki') wikiPage(pb, arg);
  if (tab === 'ref') refPage(pb);
  if (tab === 'code') codePage(pb);
  if (tab === 'graph' || tab === 'graph3d' || tab === 'calc') desmosPage(pb, tab, arg);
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
  if (e.target.closest('[data-ppin]')) { const on = !isPinned(p); setPinned(p, on); toast(on ? 'Pinned. It stays put until you unpin or close it.' : 'Unpinned. A click elsewhere hides it again.'); return; }
  if (e.target.closest('[data-pnew]')) { openPanel('search', null, {fresh: true}); return; }
  if (e.target.closest('[data-pc]')) { closePanel(p); return; }
  const a = e.target.isConnected && e.target.closest('a[href^="#/"]'); if (a && modeOf(p) === 'pop' && !isPinned(p)) closePanel(p);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { const top = openPanels().filter(p => !isPinned(p)).sort((a, b) => (+b.style.zIndex || 0) - (+a.style.zIndex || 0))[0]; if (top) stashPanel(top); const t = tipEl(); if (t) t.hidden = true; } });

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
    push('Subject', modTitle(m), [m.board, clsName(m.class)].filter(Boolean).join(' '), `#/m/${m.id}`, m.subject || '', 2);
    (m.units || []).filter(u => u.chapters.length).forEach(u => push('Unit', [u.label, u.name].filter(Boolean).join(': '), modTitle(m), `#/m/${m.id}/u/${u.id}`, u.chapters.map(x => x[0].title).join(', '), 2));
    m.chapters.forEach(c => {
      push('Chapter', c.title, modTitle(m) + (c._unit ? ' › ' + c._unit.name : ''), `#/m/${m.id}/c/${c.id}`, stripMd(c.syllabus), 3);
      c.submodules.forEach(s => push('Lesson', s.title, modTitle(m) + ' › ' + c.title, `#/m/${m.id}/c/${c.id}/${s.id}`, stripMd(s.blocks.map(blockText).join(' ')), 2));
      c.mug.forEach(x => push('Mug card', stripMd(x.q), c.title, `#/m/${m.id}/mug/${c.id}`, stripMd(x.a), 1));
      c.questions.forEach(q => push('Question', (q.fmt ? qPlain(q) : stripMd(q.stem)).slice(0, 90), c.title + (q.source ? ' · ' + q.source : ''), `#/m/${m.id}/practice/${c.id}`, q.fmt ? '' : stripMd(q.solution), 0));
    });
  });
  GLOSS.forEach((g, i) => push('Term', g.term, 'Definition in ' + modTitle(modById(g.mid)), 'term:' + i, g.def, 4));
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
  const TYPES = ['Term','Lesson','Chapter','Mug card','Question','Unit','Subject'];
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
    // maths first: a sum gets its answer, an equation gets a button that plots it
    if (/[+\-*/^%!(×÷=]|\b(sqrt|sin|cos|tan|log|ln|pi|of)\b|π/i.test(q) && !filter) {
      const cv = QC.evaluate(q);
      if (cv != null) { flat.push({href: 'calc:' + QC.fmt(cv)}); h += `<div class="sgrp">Calculator</div><a class="sres qcalc" data-i="${flat.length-1}"><b>= ${esc(QC.fmt(cv))}</b><div class="small muted">${esc(q)} · Enter copies the answer</div></a>`; }
      else { const l3 = QC.plottable3(q), lt = l3 ? null : QC.plottable(q); if (l3) { flat.push({href: 'plot3:' + l3}); h += `<div class="sgrp">${esc(Dz.word('Desmos')).replace(/^g/, 'G')}</div><a class="sres qplot" data-i="${flat.length-1}"><b>◈ ${esc(Dz.word('Plot it in Desmos 3D'))}</b><div class="small muted mono">${esc(q)}</div></a>`; } if (lt) { flat.push({href: 'plot:' + lt}); h += `<div class="sgrp">${esc(Dz.word('Desmos')).replace(/^g/, 'G')}</div><a class="sres qplot" data-i="${flat.length-1}"><b>📈 ${esc(Dz.word('Plot it in Desmos'))}</b><div class="small muted mono">${esc(q)}</div></a>`; } }
    }
    // "desmos", "geogebra", "graph" or "calculator" opens the calculator, whichever one this person has
    const cw = q.trim().toLowerCase(); if (!filter && cw.length > 2 && ['desmos', 'geogebra', 'graphing calculator', 'graph', 'calculator', '3d graph', 'graph 3d', 'desmos 3d', 'geogebra 3d', 'scientific calculator'].some(w => w.startsWith(cw))) {
      const D = Dz.named() ? 'Desmos ' : '', T = [['graph', `📈 ${D ? 'Desmos graph' : 'Graphing calculator'}`, 'Plot equations, sliders, tables and fits'], ['graph3d', `◈ ${D}3D graph`, 'Planes, surfaces and vectors'], ['calc', `🧮 ${D ? 'Desmos scientific' : 'Scientific'} calculator`, 'Sums, powers, trigonometry']];
      if (/^(calc|sci)/.test(cw)) T.unshift(T.pop()); if (/3/.test(cw)) T.unshift(T.splice(1, 1)[0]);
      h += '<div class="sgrp">Calculator</div>' + T.map(([k, n, d]) => { flat.push({href: 'open:' + k}); return `<a class="sres qplot" data-i="${flat.length-1}"><b>${esc(n)}</b><div class="small muted">${d}</div></a>`; }).join(''); }
    // quick answers: dictionary + wikipedia
    const dw = q.split(/\s+/).length <= 2 && DICT ? dictLookup(q) : null;
    if (dw && !filter) { flat.push({href: 'dict:' + dw.word}); h += `<div class="sgrp">Dictionary</div><a class="sres" data-i="${flat.length-1}"><b>${esc(dw.word)}</b> <span class="dim">${esc(dw.senses[0].pos)}</span><div class="small muted">${esc(dw.senses[0].def)}</div></a>`; }
    (filter ? [filter] : TYPES).forEach(t => { if (!groups[t]) return; h += `<div class="sgrp">${t}s</div>`; groups[t].slice(0, filter ? 40 : 5).forEach(r => { flat.push(r); h += `<a class="sres" data-i="${flat.length-1}"><b>${esc(r.title)}</b><div class="p">${esc(r.path)}</div>${r.type !== 'Chapter' && r.type !== 'Subject' ? `<div class="small muted">${snippet(r.text, q)}</div>` : ''}</a>`; }); if (!filter && groups[t].length > 5) h += `<button class="more" data-f="${t}">+${groups[t].length - 5} more ${t.toLowerCase()}s</button>`; });
    if (Wiki.ready() && !filter) h += `<div class="sgrp">Wikipedia</div><div id="swiki" class="small muted">Digging through ${esc(Wiki.info().title)}…</div>`;
    if (!flat.length && !Wiki.ready()) h += `<div class="empty small">Nothing. Zero. Zilch. Try fewer words, or check the dictionary tab.</div>`;
    sr.innerHTML = h; sel = 0; mark();
    if (Wiki.ready() && !filter) { const my = q; try { const w = wSafeList(await Wiki.search(q, 10)).slice(0, 5); if (inp.value.trim() !== my) return; const el = $('#swiki', pb); if (!el) return;
      el.outerHTML = w.length ? w.map(x => { flat.push({href: 'wiki:' + x.path}); return `<a class="sres" data-i="${flat.length-1}"><b>${esc(x.title)}</b>${x.snippet ? `<div class="small muted">${x.snippet.replace(/<(?!\/?b>)[^>]*>/g, '')}</div>` : ''}</a>`; }).join('') : '<div class="small muted">Wikipedia has nothing on that. Rare L.</div>'; } catch(e) { const el = $('#swiki', pb); if (el) el.textContent = 'Wikipedia search broke: ' + e.message; } }
  }
  function mark(){ $$('.sres', sr).forEach(a => a.classList.toggle('sel', +a.dataset.i === sel)); const s = $('.sres.sel', sr); if (s) s.scrollIntoView({block: 'nearest'}); }
  function go(i){
    const r = flat[i]; if (!r) return; const q = inp.value.trim();
    prefs.history = [q, ...prefs.history.filter(x => x !== q)].slice(0, 15); savePrefs();
    if (r.href.startsWith('calc:')) { const v = r.href.slice(5); (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(() => toast('Copied ' + v), () => toast('= ' + v)); return; }
    if (r.href.startsWith('open:')) return r.href === 'open:calc' ? openPanel('calc', null, {fresh: true}) : openGraph(null, r.href === 'open:graph3d');
    if (r.href.startsWith('plot3:')) return Dz.plot3(r.href.slice(6));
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
/* a click outside a popup (or Esc) puts it away as it is; / brings back exactly what was there */
let STASH = [];
function stashPanel(p){
  if (!p || p.hidden) return;
  const pb = p.querySelector('.pb'); p._scroll = pb ? pb.scrollTop : 0;
  p.hidden = true; STASH = STASH.filter(x => x !== p && x.isConnected); STASH.push(p);
  if (PANEL === p) PANEL = openPanels().sort((a, b) => (+b.style.zIndex || 0) - (+a.style.zIndex || 0))[0] || null;
  bodyDock();
}
function openSearch(initial){
  const back = STASH.filter(p => p.isConnected && p.hidden);
  if (initial == null && back.length && !openPanels().length && !locked(back[back.length - 1]._tab || 'search')) {
    STASH = [];
    back.forEach(p => { p.hidden = false; front(p); placePanel(p); const pb = p.querySelector('.pb'); if (pb && p._scroll) { pb.scrollTop = p._scroll; requestAnimationFrame(() => pb.scrollTop = p._scroll); } });
    const top = back[back.length - 1], inp = top.querySelector('.pb input:not([type=checkbox])');
    if (window.Dz) Dz.resize();
    if (inp && !['graph', 'graph3d', 'calc'].includes(top._tab)) inp.focus();
    return;
  }
  openPanel('search', initial);
}
document.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  const path = e.composedPath();
  if (path.some(n => n.classList && (n.classList.contains('zpanel') || n.classList.contains('modal') || n.classList.contains('toast') || n.classList.contains('selbub')) || n.id === 'tip' || n.id === 'dockhint')) return;
  // things that open or change a panel keep it, so their own click can reuse it
  if (e.target.closest && e.target.closest('#search,[data-act=desmos],a.gl,[data-look],[data-wiki],[data-term]')) return;
  openPanels().filter(p => modeOf(p) === 'pop' && !isPinned(p)).forEach(stashPanel);
}, true);

/* ---------- dictionary (WordNet) ---------- */
let DICT = null, DICT_KEYS = null, dictLoading = null;
async function gunzip(bytes){ const ds = new DecompressionStream('gzip'); const s = new Blob([bytes]).stream().pipeThrough(ds); return new Response(s).text(); }
function loadDict(){
  if (DICT) return Promise.resolve(DICT);
  if (dictLoading) return dictLoading;
  dictLoading = (async () => {
    let bytes = null; const el = document.getElementById('zb-dict');
    if (el && el.textContent.trim().length > 100) { const s = atob(el.textContent.trim()); bytes = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i); }
    else { bytes = await DB.get('dictpack'); if (!bytes && ONWEB) bytes = await fetch('dict.zbdict').then(r => r.ok ? r.arrayBuffer() : null).then(b => b && new Uint8Array(b)).catch(() => null); }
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
  if (word) show(word); else { dr.innerHTML = '<div class="muted small">Type a word. Or highlight a word in a lesson and press Look up.</div>'; inp.focus(); }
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
/* Raghav, 2.23: online it's zeroBloat's own copy of Simple English Wikipedia, with nothing asked of wikipedia.org. The "Full Wikipedia"
   switch (off unless someone turns it on) reads the English one live instead. Offline it's your own .zim file or nothing. */
const wFull = () => prefs.wikiFull === true;
const wikiSource = () => Net.online ? (wFull() ? 'live' : 'ours') : Wiki.ready() ? 'file' : null;
const wikiApi = src => src === 'live' ? WikiLive : src === 'ours' ? WikiOurs : Wiki;
Net.on(() => openPanels().filter(p => p._tab === 'wiki').forEach(p => renderPanel(p)));
async function wikiPage(pb, arg){
  pb.innerHTML = '<div class="muted small zw-load">Finding Wikipedia…</div>';
  const src = wikiSource();
  if (!src) {
    const h = canPick ? await DB.get('zimHandle') : null;
    pb.innerHTML = `<h2 class="pt">${Net.online ? 'Wikipedia' : 'Offline Wikipedia'}</h2><div class="md">${Net.online ? '' : '<p><b>You\'re offline.</b> Online, this tab reads Wikipedia straight away. Offline it needs a Wikipedia file on this device.</p>'}<p>Grab a Wikipedia file from Kiwix once, then search it here with zero internet.</p><ol><li>Download <code>wikipedia_en_simple_all_maxi</code> (or any <code>.zim</code>) from <b>download.kiwix.org/zim/wikipedia</b> or the Kiwix app library.</li><li>Click <b>Connect</b> and pick the file. It stays on your disk; nothing gets copied or uploaded.</li></ol><p class="small muted">Chrome and Edge remember the file, so next time it's one click. Other browsers ask you to pick it each visit.</p></div>
      <div class="row">${h ? `<button class="btn pri" data-zr>Reconnect ${esc(h.name)}</button>` : ''}<button class="btn ${h ? '' : 'pri'}" data-zp>${h ? 'Pick a different file' : 'Connect a .zim file'}</button>${''}</div>`;
    pb.onclick = async e => { if (e.target.closest('[data-zp]')) pickZim(); if (e.target.closest('[data-zr]')) { const f = await zimFromHandle(true); if (f) connectZim(f); else toast('Browser said no to reading the file. Pick it again.'); }
    };
    return;
  }
  const api = wikiApi(src), inf = src === 'file' ? Wiki.info() : null;
  const name = inf ? inf.title : api.title();
  const about = src === 'live' ? 'live from wikipedia.org' : src === 'ours' ? 'zeroBloat\'s own copy, no pictures' : `${(inf.size/1e9).toFixed(2)} GB on this device · ${inf.fulltext ? 'full-text search' : 'title search'}`;
  pb.innerHTML = `<div class="row"><input id="wq" class="sq" style="flex:1" placeholder="Search ${esc(name)}" autocomplete="off"><button class="pico pbox" data-wb title="Back" aria-label="Back">${P_ICON.back}</button></div><div id="wsug"></div><div id="wart"></div>
    <p class="small dim">${esc(name)} · ${esc(about)} <button class="ptoggle${wSafe() ? ' on' : ''}" data-zs role="switch" aria-checked="${wSafe()}" title="Hides adult articles, pictures and slurs. The file isn't changed."><i></i>School mode</button>${src === 'file' ? '' : ` <button class="ptoggle${wFull() ? ' on' : ''}" data-zf role="switch" aria-checked="${wFull()}" title="Reads the full English Wikipedia, with pictures, from wikipedia.org. Off, nothing is asked of wikipedia.org."><i></i>Full Wikipedia</button>`}</p>
    <details class="small dim zw-src"><summary>Wikipedia source</summary><p>Online, this reads zeroBloat's own copy of Simple English Wikipedia: every article, without pictures. Turn on <b>Full Wikipedia</b> to read the English one from wikipedia.org instead, if your network allows it. Offline, it reads your own <code>.zim</code> file, or nothing.</p>
      <div class="row" style="margin-top:6px">${Wiki.ready() ? '<button class="btn sm ghost" data-zx>Disconnect my file</button>' : '<button class="btn sm ghost" data-zp>Connect my own .zim file (for offline)</button>'}</div></details>`;
  const inp = $('#wq', pb), sug = $('#wsug', pb), art = $('#wart', pb);
  const fail = e => { sug.innerHTML = `<div class="small muted">${esc(e.message || 'Wikipedia didn\'t answer.')}</div>`; };
  let tmr; inp.addEventListener('input', () => { clearTimeout(tmr); tmr = setTimeout(async () => { const q = inp.value.trim(); if (q.length < 2) { sug.innerHTML = ''; return; } try { const r = wSafeList(await api.suggest(q, 12)).slice(0, 8); if (inp.value.trim() !== q) return; sug.innerHTML = r.map(x => `<a class="sres" data-wp="${esc(x.path)}"><b>${esc(x.title)}</b>${x.desc ? `<div class="small muted">${esc(x.desc)}</div>` : ''}</a>`).join('') || '<div class="small muted">No title matches. Press Enter for full-text.</div>'; } catch(e) { fail(e); } }, src === 'live' ? 250 : 150); });
  inp.addEventListener('keydown', async e => { if (e.key !== 'Enter') return; clearTimeout(tmr); try { const r = wSafeList(await api.search(inp.value.trim(), 25)).slice(0, 15); sug.innerHTML = r.map(x => `<a class="sres" data-wp="${esc(x.path)}"><b>${esc(x.title)}</b>${x.snippet ? `<div class="small muted">${x.snippet.replace(/<(?!\/?b>)[^>]*>/g, '')}</div>` : ''}</a>`).join('') || '<div class="small muted">Nada.</div>'; } catch(err) { fail(err); } });
  pb.onchange = null;
  pb.onclick = e => { const a = e.target.closest('[data-wp]'); if (a) { sug.innerHTML = ''; showArticle(art, a.dataset.wp); }
    if (e.target.closest('[data-wb]') && wikiHist.length > 1) { wikiHist.pop(); showArticle(art, wikiHist.pop()); }
    if (e.target.closest('[data-zs]')) { prefs.wikiSafe = !wSafe(); savePrefs(); toast(wSafe() ? 'School mode on: adult articles and pictures stay hidden.' : 'School mode off.'); renderPanel(pb.closest('.zpanel')); return; }
    if (e.target.closest('[data-zf]')) { prefs.wikiFull = !wFull(); savePrefs(); toast(wFull() ? 'Full Wikipedia on: articles and pictures come from wikipedia.org.' : 'Back to zeroBloat\'s own copy. Nothing is asked of wikipedia.org.'); openPanels().filter(p => p._tab === 'wiki').forEach(p => renderPanel(p)); return; }
    if (e.target.closest('[data-zp]')) pickZim();
    if (e.target.closest('[data-zx]')) { Wiki.close(); renderPanel(pb.closest(".zpanel")); } };
  if (arg && arg.path) showArticle(art, arg.path);
  else if (arg && arg.q) { inp.value = arg.q; inp.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter'})); }
  else { try { const mp = await api.main(); if (mp) showArticle(art, mp); } catch(e) { fail(e); } }
}
/* Wikipedia articles, rebuilt as zeroBloat pages. Wikipedia's own stylesheets and scripts are dropped;
   the article is cut down to a safe set of tags, its parts (infobox, figures, tables, notes) are given
   zeroBloat classes, and app.css styles it with the current theme (.wart). Images load lazily as blob: URLs. */
const W_TAGS = new Set('p,br,b,strong,i,em,u,s,small,sub,sup,ul,ol,li,dl,dt,dd,span,div,a,table,caption,thead,tbody,tfoot,tr,td,th,colgroup,col,figure,figcaption,aside,blockquote,q,cite,code,pre,kbd,var,abbr,img,h2,h3,h4,h5,h6,section,details,summary,hr,bdi,time,mark,wbr'.split(','));
const W_KILL = 'script,style,link,meta,iframe,object,embed,form,input,button,select,textarea,noscript,base,audio,video,source,track,canvas,math,svg,template,'
  + '.navbox,.navbox-styles,.authority-control,.sistersitebox,.side-box,.mw-editsection,.noprint,.metadata,.ambox,.mbox-small,.portalbox,.portal-bar,'
  + '.sidebar,.vertical-navbox,.mw-cite-backlink,.mw-empty-elt,.sortkey,.mw-jump-link,.catlinks,.printfooter,#mw-navigation,#footer,.mw-footer,.mw-kartographer-maplink,.geo-nondefault,.reflist-columns-style,[style*="display:none"],[style*="display: none"]';
const W_MORE = /^(references|notes|citations|sources|bibliography|further reading|external links|footnotes|works cited|explanatory notes|notes and references|references and notes)$/i;
/* School mode (on unless turned off): hides articles that are mainly adult content, profanity or slurs from search, links and the reader.
   The .zim file is never changed. Titles are matched against W_TITLE; an article whose text keeps using W_WORDS is hidden too,
   and a few such words only hide its pictures. School topics (reproduction, puberty, health, history, war) are not on the lists.
   The lists are rot13 so the source passes mail filters. */
const wRot = s => s.replace(/[a-z]/gi, c => { const b = c <= 'Z' ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - b + 13) % 26 + b); });
const W_TITLE = new RegExp(wRot('cbea|\\ouragnv\\o|\\okkk\\o|\\oafsj\\o|rebgvp|srgvfu|\\ooqfz\\o|frk (cbfvgvba|gbl|fprar|gncr|npg)|znfgheong|betnfz|sryyngvb|phaavyvathf|\\onany frk|\\obeny frk|tnat ?onat|guerrfbzr|qvyqb|fgevc(cre|grnfr| pyho)|\\obaylsnaf\\o|\\opnztvey|\\orfpbeg freivpr|fjvatre|frkhny snagnf|\\oshpx|\\ophag\\o|zbgures|\\oavtt|\\osnttbg|\\oxvxr\\o|\\ofcvp\\o|fhvpvqr zrgubq|frys-unez zrgubq|ubj gb znxr (n )?(obzo|zrgu)'), 'i');
const W_WORDS = new RegExp(wRot('cbea|uragnv|rebgvp|srgvfu|oqfz|znfgheong|betnfz|sryyngvb|phaavyvathf|qvyqb|tnat ?onat|guerrfbzr|\\oshpx|\\ophag\\o|frk fprar|frk npg|ahqr|ahqvgl|gbcyrff|\\ofgevccre|frkhnyyl rkcyvpvg|\\ok-engrq'), 'gi');
const wSafe = () => prefs.wikiSafe !== false;
const wTitleBad = t => wSafe() && W_TITLE.test(String(t || '').replace(/_/g, ' '));
const wSafeList = r => !wSafe() ? r : r.filter(x => !W_TITLE.test(String(x.title || x.path).replace(/_/g, ' ')) && !(x.snippet && W_TITLE.test(x.snippet.replace(/<[^>]+>/g, ''))));
function wScore(text){ const m = text.match(W_WORDS); return m ? m.length : 0; }
let wikiUrls = [], wikiObs = null;
function wikiBuild(doc, path, live){
  const cur = live ? decodeURIComponent(path.slice(1)).replace(/ /g, '_') : '';
  const root = doc.querySelector('#mw-content-text') || doc.querySelector('.mw-parser-output') || doc.body;
  const h1 = doc.querySelector('h1'); const title = ((h1 && h1.textContent) || doc.title || path.split('/').pop().replace(/_/g, ' ')).trim();
  if (h1) h1.remove();
  const mk = (tag, cls) => { const e = doc.createElement(tag); if (cls) e.className = cls; return e; };
  const wrap = (el, w) => { el.parentNode.insertBefore(w, el); w.appendChild(el); return w; };
  // maths: typeset the TeX that Wikipedia keeps in alttext, instead of its fallback images
  root.querySelectorAll('.mwe-math-element').forEach(m => {
    const mm = m.querySelector('math[alttext]'); const im = m.querySelector('img');
    const tex = mm ? mm.getAttribute('alttext') : im ? im.getAttribute('alt') : '';
    if (!tex) return;
    const s = mk('span', 'zw-tex' + (m.querySelector('.mwe-math-mathml-display,.mwe-math-fallback-image-display') ? ' zw-texd' : ''));
    s.setAttribute('data-tex', tex.replace(/^\s*\{\\(display|text)style\s*/, '').replace(/\}\s*$/, '')); m.replaceWith(s);
  });
  root.querySelectorAll(W_KILL).forEach(n => n.remove());
  // lazy markup (Wikipedia's mobile HTML and some .zim builds): a placeholder span or an <img> whose real address sits in data-src or srcset
  root.querySelectorAll('span.pcs-lazy-load-placeholder[data-src], span.lazy-image-placeholder[data-src]').forEach(sp => { const im = doc.createElement('img');
    im.setAttribute('src', sp.getAttribute('data-src')); ['width', 'height'].forEach(k => { const v = sp.getAttribute('data-' + k) || sp.getAttribute(k); if (v) im.setAttribute(k, v); }); sp.replaceWith(im); });
  root.querySelectorAll('img').forEach(im => { const src = im.getAttribute('src') || '';
    if (src && !/^data:/.test(src)) return;
    const alt = im.getAttribute('data-src') || im.getAttribute('data-original') || (im.getAttribute('srcset') || im.getAttribute('data-srcset') || '').split(',')[0].trim().split(/\s+/)[0];
    if (alt) im.setAttribute('src', alt); });
  // infobox: a card beside the text
  root.querySelectorAll('table.infobox').forEach(t => {
    t.className = 'zw-ibt';
    t.querySelectorAll('.infobox-above,.infobox-title').forEach(x => x.className = 'zw-ibtitle');
    t.querySelectorAll('.infobox-header,.infobox-subheader').forEach(x => x.className = 'zw-ibh');
    t.querySelectorAll('.infobox-image').forEach(x => x.className = 'zw-ibimg');
    t.querySelectorAll('.infobox-caption').forEach(x => x.className = 'zw-cap');
    t.querySelectorAll('.infobox-label').forEach(x => x.className = 'zw-ibk');
    t.querySelectorAll('.infobox-below').forEach(x => x.className = 'zw-ibh');
    wrap(t, mk('aside', 'zw-ib'));
  });
  // figures (old "thumb" markup and newer <figure>)
  root.querySelectorAll('div.thumb, figure').forEach(f => {
    const im = f.querySelector('img'); if (!im) { f.remove(); return; }
    const capEl = f.querySelector('.thumbcaption, figcaption');
    const fig = mk('figure', 'zw-fig' + (/\btleft\b|mw-halign-left/.test(f.className) ? ' zw-l' : /\btnone\b|mw-halign-center|mw-halign-none/.test(f.className) ? ' zw-c' : ''));
    fig.appendChild(im);
    if (capEl && capEl.textContent.trim()) { const c = mk('figcaption'); c.innerHTML = capEl.innerHTML; fig.appendChild(c); }
    f.replaceWith(fig);
  });
  root.querySelectorAll('ul.gallery').forEach(g => {
    const box = mk('div', 'zw-gal');
    g.querySelectorAll('li.gallerybox').forEach(li => { const im = li.querySelector('img'); if (!im) return; const fig = mk('figure', 'zw-fig zw-c'); fig.appendChild(im);
      const t = li.querySelector('.gallerytext'); if (t && t.textContent.trim()) { const c = mk('figcaption'); c.innerHTML = t.innerHTML; fig.appendChild(c); } box.appendChild(fig); });
    g.replaceWith(box);
  });
  // data tables scroll sideways; layout tables keep plain cells
  root.querySelectorAll('table').forEach(t => { if (t.className === 'zw-ibt') return;
    const data = /wikitable|sortable/.test(t.className); t.className = data ? 'zw-tab' : 'zw-plain';
    if (data) wrap(t, mk('div', 'zw-scroll')); });
  root.querySelectorAll('.hatnote, .dablink, .rellink').forEach(x => { const d = mk('p', 'zw-hat'); d.innerHTML = x.innerHTML; x.replaceWith(d); });
  root.querySelectorAll('.templatequote, blockquote').forEach(x => { const q = mk('blockquote'); q.innerHTML = x.innerHTML; x.replaceWith(q); });
  // citations: small markers in the text, the list itself sits in the collapsed References section
  root.querySelectorAll('.mw-ref, sup.reference').forEach(r => { const a = r.querySelector('a'); if (!a) { r.remove(); return; } const s = mk('sup', 'zw-ref'); a.textContent = a.textContent.replace(/[\[\]]/g, ''); s.appendChild(a); r.replaceWith(s); });
  root.querySelectorAll('.zw-ref').forEach(r => { const p = r.previousSibling; if (p && p.nodeType === 1 && p.classList.contains('zw-ref')) r.classList.add('zw-adj'); });
  root.querySelectorAll('ol.references').forEach(o => o.className = 'zw-notes');
  // sections: plain headed sections; reference-type sections fold away
  [...root.querySelectorAll('details')].reverse().forEach(d => {
    const sum = d.querySelector(':scope > summary'); const h = sum && sum.querySelector('h2,h3,h4,h5,h6');
    const name = (h || sum || {textContent: ''}).textContent.trim();
    if (h && h.localName === 'h2' && W_MORE.test(name)) {
      const det = mk('details', 'zw-more'); const s = mk('summary'); s.textContent = name; if (h.id) s.id = h.id; det.appendChild(s);
      sum.remove(); while (d.firstChild) det.appendChild(d.firstChild); d.replaceWith(det); return;
    }
    const sec = mk('section'); if (sum) { if (h) sec.appendChild(h); sum.remove(); }
    while (d.firstChild) sec.appendChild(d.firstChild); d.replaceWith(sec);
  });
  root.querySelectorAll('section').forEach(sec => { const h = sec.querySelector(':scope > h2, :scope > .mw-heading > h2'); if (!h || !W_MORE.test(h.textContent.trim())) return;
    const det = mk('details', 'zw-more'), sm = mk('summary'); sm.textContent = h.textContent.trim(); if (h.id) sm.id = h.id; det.appendChild(sm);
    (h.parentNode === sec ? h : h.parentNode).remove(); while (sec.firstChild) det.appendChild(sec.firstChild); sec.replaceWith(det); });
  // links: articles in the file open here, outside links open a new tab, red links are plain text
  root.querySelectorAll('a').forEach(a => {
    const h = a.getAttribute('href');
    if (!a.childNodes.length) { a.remove(); return; }
    if (!h || a.classList.contains('new')) { a.replaceWith(...a.childNodes); return; }
    if (h.startsWith('#')) { a.setAttribute('href', '#w-' + h.slice(1)); return; }
    if (live && h.startsWith('./')) { let [t, hash] = h.slice(2).split('#'); try { t = decodeURIComponent(t); } catch(e) {}
      if (hash && t.replace(/ /g, '_') === cur) { a.setAttribute('href', '#w-' + hash); return; }
      if (/^(File|Special|Category|Template|Help|Wikipedia|Portal|Talk|User)(_talk)?:/i.test(t) || wTitleBad(t)) { a.replaceWith(...a.childNodes); return; }
      a.removeAttribute('href'); a.setAttribute('data-wp', '@' + t); a.setAttribute('tabindex', '0'); return; }
    if (/^(https?:)?\/\//.test(h)) { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener noreferrer'); a.className = 'zw-ext'; return; }
    const p = wikiResolve(path, h); if (p && wTitleBad(p.split('/').pop())) { a.replaceWith(...a.childNodes); return; }
    if (p) { a.removeAttribute('href'); a.setAttribute('data-wp', p); a.setAttribute('tabindex', '0'); } else a.replaceWith(...a.childNodes);
  });
  // images: remember the path, load later; drawings get a light card so dark lines stay visible
  if (live) root.querySelectorAll('img').forEach(im => { let u = im.getAttribute('src') || ''; if (u.startsWith('//')) u = 'https:' + u;
    if (!/^https:\/\/upload\.wikimedia\.org\//.test(u)) { im.remove(); return; }
    const w = +im.getAttribute('width'), hh = +im.getAttribute('height'), draw = /\.svg/i.test(u);
    u = wThumb(u, w, +im.getAttribute('data-file-width'));
    [...im.attributes].forEach(x => im.removeAttribute(x.name)); im.setAttribute('data-wurl', u); im.setAttribute('alt', ''); if (w && hh) { im.setAttribute('width', w); im.setAttribute('height', hh); } if (draw) im.className = 'zw-draw'; });
  else root.querySelectorAll('img').forEach(im => { const p = wikiResolve(path, im.getAttribute('src') || ''); if (!p) { im.remove(); return; }
    const w = +im.getAttribute('width'), hh = +im.getAttribute('height'), draw = im.getAttribute('data-file-type') === 'drawing' || /\.(svg|png)(\.webp)?$/i.test(p) && im.getAttribute('data-file-type') !== 'bitmap';
    [...im.attributes].forEach(x => im.removeAttribute(x.name));
    im.setAttribute('data-wimg', p); im.setAttribute('alt', ''); if (w && hh) { im.setAttribute('width', w); im.setAttribute('height', hh); }
    if (draw) im.className = 'zw-draw'; });
  // the whitelist: anything not listed is unwrapped, only our own classes and safe attributes survive
  const ATTR = /^(id|colspan|rowspan|scope|alt|width|height|href|target|rel|data-wp|data-wimg|data-wurl|data-tex|open|title|start|reversed|type|tabindex|class)$/;
  const walk = el => { [...el.children].forEach(c => {
    walk(c);
    if (!W_TAGS.has(c.localName)) { c.replaceWith(...c.childNodes); return; }
    [...c.attributes].forEach(a => { const n = a.name, v = a.value;
      if (!ATTR.test(n) || /javascript:|data:/i.test(v) && n !== 'data-tex' || n === 'data-wurl' && !/^https:\/\/upload\.wikimedia\.org\//.test(v) || n === 'href' && !/^(#w-|https?:\/\/|\/\/)/.test(v)) c.removeAttribute(n);
      else if (n === 'id') c.id = 'w-' + v;
      else if (n === 'class') { const k = v.split(/\s+/).filter(x => /^zw-/.test(x)).join(' '); if (k) c.className = k; else c.removeAttribute('class'); } });
  }); };
  walk(root);
  root.querySelectorAll('p,span,div,section').forEach(x => { if (!x.textContent.trim() && !x.matches('[data-tex]') && !x.querySelector('img,[data-tex],br,table')) x.remove(); });
  let body = root.innerHTML;
  // a home page that's just a list of article links becomes a tidy grid of links
  if (doc.body && /article-list-home/.test(doc.body.className)) body = body.replace(/<ul/, '<ul class="zw-list"');
  return {title, body};
}
/* Wikimedia only serves thumbnails at its standard widths without limits (mediawiki.org "Common thumbnail sizes", phabricator T402792).
   Other widths get rate limited (429), which is how pictures went missing. So every thumbnail is asked for at the next standard
   width up, or as the original file when that's smaller. */
const W_STEPS = [20, 40, 60, 120, 250, 330, 500, 960, 1280, 1920, 3840];
function wThumb(u, shown, full){
  const m = /^(https:\/\/upload\.wikimedia\.org\/[^?#]*?)\/thumb\/(.+?)\/((?:[a-z0-9]+-)*?)(\d+)px-([^/?#]+)$/i.exec(u); if (!m) return u;
  const want = Math.max(+m[4], shown || 0), step = W_STEPS.find(x => x >= want) || 3840;
  const plain = !m[3] && !/\.(svg|pdf|tiff?|djvu|webm|ogv)$/i.test(m[2]);
  if (full && step >= full && plain) return `${m[1]}/${m[2]}`;   // the original is smaller than the step
  return `${m[1]}/thumb/${m[2]}/${m[3]}${step}px-${m[5]}`;
}
function wikiResolve(from, u){
  if (!u || /^(https?:|data:|mailto:|#|\/\/|javascript:)/i.test(u)) return null;
  const parts = from.split('/').slice(0, -1); let raw = u.split('#')[0].split('?')[0]; try { raw = decodeURIComponent(raw); } catch(e) {}
  raw.split('/').forEach(s => { if (s === '..') parts.pop(); else if (s && s !== '.') parts.push(s); }); return parts.join('/');
}
async function showArticle(box, path){
  const panel = box.closest('.pb') || box;
  box.innerHTML = '<div class="muted small zw-load">Loading…</div>';
  let html = null, live = path.startsWith('@'); const ours = !wFull();
  try {
    if (!live && Net.online) { live = true; path = '@' + path.split('/').pop(); }   // a file path from history: online reads live
    if (!live) { const r = Wiki.ready() ? await Wiki.get(path) : null;
      if (r) html = new TextDecoder().decode(r.data);
      }
    if (live && !Net.online) { box.innerHTML = `<div class="muted">You're offline. Offline, Wikipedia comes only from your own <code>.zim</code> file.</div>`; return; }
    if (live) { const r = await (ours ? WikiOurs : WikiLive).get(path.slice(1)); if (r) { html = r.html; if (r.key) path = '@' + r.key; } }
  } catch(e) { box.innerHTML = `<div class="muted">${esc(e.message)}${Net.online ? '' : ' You\'re offline, and this article isn\'t kept on the device.'}</div>`; return; }
  if (!html) { box.innerHTML = `<div class="muted">${live && ours ? 'Simple English Wikipedia has no page with that name. The <b>Full Wikipedia</b> switch below may find it, if your network allows wikipedia.org.' : 'Couldn\'t find that page.'}</div>`; return; }
  if (wikiHist[wikiHist.length - 1] !== path) wikiHist.push(path);
  const zp = box.closest('.zpanel'); if (zp) zp._arg = {path};
  const doc = new DOMParser().parseFromString(html.replace(/<base\b[^>]*>/gi, ''), 'text/html');
  const {title, body} = wikiBuild(doc, path, live);
  const score = wSafe() ? wScore((doc.body || doc.documentElement).textContent || '') : 0;
  if (wSafe() && (wTitleBad(title) || score >= 8)) {
    box.innerHTML = `<div class="wart zw-hidden"><h1 class="zw-title">Hidden in school mode</h1><p class="muted">This article is mostly adult content, so school mode keeps it out. The file itself isn't changed. You can turn school mode off at the bottom of this panel.</p></div>`; return;
  }
  wikiUrls.forEach(u => URL.revokeObjectURL(u)); wikiUrls = []; if (wikiObs) wikiObs.disconnect();
  box.innerHTML = `<article class="wart"><h1 class="zw-title">${esc(title)}</h1><nav class="zw-toc" hidden></nav><div class="md zw-body">${body}</div>${live ? `<p class="small dim zw-by">From <a href="https://${ours ? 'simple' : 'en'}.wikipedia.org/wiki/${esc(encodeURIComponent(path.slice(1)))}" target="_blank" rel="noopener noreferrer">${esc(title)}</a> on ${ours ? 'Simple English ' : ''}Wikipedia, by its contributors, under <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>.${ours ? ` Copied ${esc(WikiOurs.when())}, with pictures and page furniture removed.` : ''}</p>` : ''}</article>`;
  const art = box.firstElementChild;
  art.querySelectorAll('[data-tex]').forEach(s => { s.innerHTML = texHtml(esc(s.getAttribute('data-tex')), s.classList.contains('zw-texd')); });
  // contents: a row of chips to jump between sections
  const hs = [...art.querySelectorAll('.zw-body h2, .zw-more > summary')].filter(h => h.id);
  if (hs.length > 2) { const toc = art.querySelector('.zw-toc'); toc.hidden = false;
    toc.innerHTML = hs.map(h => `<button class="chip" data-wj="${esc(h.id)}">${esc(h.textContent.trim())}</button>`).join(''); }
  // a first paragraph, so the lead reads like our intros
  const lead = art.querySelector('.zw-body > p, .zw-body > section > p'); if (lead) lead.classList.add('zw-lead');
  const load = async im => { const p = im.getAttribute('data-wimg'); im.removeAttribute('data-wimg');
    try { const g = await Wiki.get(p); if (!g || g.data.length > 4e6) { im.remove(); return; } const u = URL.createObjectURL(new Blob([g.data], {type: g.mime || 'image/webp'})); wikiUrls.push(u); im.src = u; } catch(e) { im.remove(); } };
  if (score >= 2) art.querySelectorAll('img[data-wimg],img[data-wurl]').forEach(im => { const n = document.createElement('span'); n.className = 'zw-noimg'; n.textContent = 'Picture hidden in school mode'; im.replaceWith(n); });
  // live pictures come straight from Wikimedia, with the browser's normal referrer (Wikimedia refuses picture requests with none: 429).
  // One retry; if it still fails, a note says why instead of the picture silently vanishing.
  const why = async u => { if (!Net.online) return 'you went offline';
    try { const r = await fetch(u, {cache: 'no-store'}); return r.ok ? 'it came back but wouldn\'t open' : r.status === 429 ? 'Wikimedia said too many requests (429)' : r.status === 403 ? 'Wikimedia refused it (403)' : 'Wikimedia said ' + r.status; }
    catch(e) { if (location.protocol === 'file:') return 'this copy is a file on your device, and Wikimedia refuses pictures asked for from a file. The website shows them';
      try { await fetch(u, {mode: 'no-cors', cache: 'no-store'}); return 'Wikimedia turned the request away'; } catch(x) { return 'your network blocked upload.wikimedia.org'; } } };
  art.querySelectorAll('img[data-wurl]').forEach(im => { const u = im.getAttribute('data-wurl'); im.removeAttribute('data-wurl'); im.decoding = 'async'; im.loading = 'lazy';
    let tries = 0; im.onerror = async () => { if (++tries === 1) { setTimeout(() => { im.src = u + (u.includes('?') ? '&' : '?') + 'zb=1'; }, 1200); return; }
      if (tries > 2) return; const n = document.createElement('a'); n.className = 'zw-noimg'; n.href = u; n.target = '_blank'; n.rel = 'noopener noreferrer';
      n.textContent = 'Picture didn\'t load: ' + await why(u) + '. Open it ▸'; if (im.isConnected) im.replaceWith(n); };
    im.src = u; });
  const imgs = [...art.querySelectorAll('img[data-wimg]')];
  if ('IntersectionObserver' in window) { wikiObs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { wikiObs.unobserve(e.target); load(e.target); } }), {root: panel === box ? null : panel, rootMargin: '600px'}); imgs.forEach(im => wikiObs.observe(im)); }
  else imgs.forEach(load);
  art.addEventListener('click', e => {
    const j = e.target.closest('[data-wj], a[href^="#w-"]'); if (!j) return; e.preventDefault();
    const id = j.dataset.wj || decodeURIComponent(j.getAttribute('href').slice(1));
    const t = art.querySelector('#' + CSS.escape(id)); if (!t) return;
    const d = t.closest('details'); if (d) d.open = true;
    t.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start'});
  });
  art.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('a[data-wp]')) e.target.click(); });
  panel.scrollTop = 0;
}

/* make-a-module page: maker.js */
function embedded(id){ const el = document.getElementById(id); try { return el ? JSON.parse(el.textContent) : ''; } catch(e) { return ''; } }
