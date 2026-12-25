/* ---------- highlight something: a bubble with what you can do with it ----------
   Order follows the iPhone's: cut, copy, paste, then look up, translate, search. Cut and Paste only show where you can type.
   In practice and flashcards only the editing ones are left; in a teacher's test or exam there is no bubble at all. */
const selCopy = t => (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).catch(() => {
  const x = document.createElement('textarea'); x.value = t; x.style.cssText = 'position:fixed;top:0;opacity:0'; document.body.appendChild(x); x.select(); const ok = document.execCommand('copy'); x.remove(); if (!ok) throw 0;
}).then(() => toast('Copied.'), () => toast('The browser blocked that. Press Ctrl+C (⌘C on a Mac).'));
const SelBubble = (() => {
  const box = document.createElement('div'); box.className = 'selbub'; box.hidden = true; box.setAttribute('role', 'toolbar'); box.setAttribute('aria-label', 'Selected text');
  let cur = null, before = '', touch = false, down = false, hold = false, tmr = 0, at = null, from = null, page = 0;
  const FIELD = 'textarea,input:not([type]),input[type=text],input[type=search],input[type=url],input[type=tel]';
  // a formula is on the page twice (once for screen readers): keep the one people see
  function pageText(sel){
    const r = sel.getRangeAt(0), f = r.cloneContents(); if (!f.querySelector('.katex')) return String(sel);
    f.querySelectorAll('.katex-mathml').forEach(x => x.remove()); const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:-9999px;top:0;width:600px'; d.appendChild(f); document.body.appendChild(d); const t = d.innerText; d.remove(); return t;
  }
  function look(){
    if ($('#clt')) return null;
    const a = document.activeElement;
    if (a && a.matches(FIELD) && a.selectionStart !== a.selectionEnd) return {field: a, s: a.selectionStart, e: a.selectionEnd, text: a.value.slice(a.selectionStart, a.selectionEnd), key: 'f' + a.selectionStart + ':' + a.selectionEnd + a.value.length};
    const sel = getSelection(); if (!sel.rangeCount || sel.isCollapsed) return null;
    const r = sel.getRangeAt(0), n = r.commonAncestorContainer, el = n.nodeType === 1 ? n : n.parentElement;
    if (!el || !el.closest('#app,.zpanel,.modal') || el.closest('.selbub')) return null;
    const text = pageText(sel).trim(); return text ? {range: r.cloneRange(), text, key: 'p' + r.startOffset + ':' + r.endOffset + text} : null;
  }
  function items(c){
    const t = c.text.trim(), words = t.split(/\s+/).length, typing = c.field && !c.field.readOnly && !c.field.disabled, L = [];
    if (typing) L.push(['cut', 'Cut']); L.push(['copy', 'Copy']); if (typing) L.push(['paste', 'Paste']);
    if (LOCK || needsLogin() || !t || c.field && c.field.closest('.ced')) return L;
    if (words <= 3 && /[A-Za-z]{2}/.test(t)) L.push(['dict', 'Look up']);
    if (/\p{L}/u.test(t)) L.push(['tr', 'Translate']);
    if (t.length <= 80) L.push(['search', 'Search'], ['wiki', 'Wikipedia']);
    return L;
  }
  function place(){
    let r; if (cur.range) { const q = [...cur.range.getClientRects()].filter(x => x.width && x.height); if (!q.length) return false; r = {left: Math.min(...q.map(x => x.left)), right: Math.max(...q.map(x => x.right)), top: Math.min(...q.map(x => x.top)), bottom: Math.max(...q.map(x => x.bottom))}; }
    else { const b = cur.field.getBoundingClientRect(); r = {left: b.left, right: b.right, top: b.top, bottom: b.bottom}; if (at && at.y >= b.top - 4 && at.y <= b.bottom + 4) { r.left = r.right = at.x; if (b.height > 60) { r.top = at.y - 14; r.bottom = at.y + 14; } } }
    const W = document.documentElement.clientWidth, H = innerHeight, head = $('#top'), roof = (head ? head.getBoundingClientRect().bottom : 0) + 4, w = box.offsetWidth, h = box.offsetHeight;
    if (r.bottom < roof || r.top > H) return false;
    // on a touch screen the phone's own menu sits above the text, so this one goes below it, clear of the handles
    const gap = touch ? 30 : 10, over = r.top - h - 10, under = r.bottom + gap;
    let up = touch ? under + h > H - 8 : over >= roof, y = up ? over : under; if (y < roof || y + h > H - 8) { up = false; y = Math.max(roof, Math.min(under, H - h - 12)); }
    const mid = Math.max(8, Math.min((r.left + r.right) / 2, W - 8)), x = Math.max(8, Math.min(mid - w / 2, W - w - 8));
    box.style.left = x + 'px'; box.style.top = y + 'px'; box.classList.toggle('up', up); box.style.setProperty('--ax', Math.max(16, Math.min(mid - x, w - 16)) + 'px'); return true;
  }
  /* too wide for the screen: pages with ‹ and ›, like the iPhone */
  function draw(){
    const L = items(cur), btn = ([k, n]) => `<button type="button" data-k="${k}">${n}</button>`; box.innerHTML = L.map(btn).join(''); box.hidden = false; box.style.left = '0px';
    const max = document.documentElement.clientWidth - 16, ws = [...box.children].map(b => b.offsetWidth);
    if (ws.reduce((a, b) => a + b, 0) > max) {
      const pages = [[]]; let n = 0; ws.forEach((w, i) => { if (n + w > max - 88 && pages[pages.length - 1].length) { pages.push([]); n = 0; } pages[pages.length - 1].push(L[i]); n += w; });
      page = Math.max(0, Math.min(page, pages.length - 1));
      box.innerHTML = (page ? '<button type="button" data-k="<" aria-label="Back">‹</button>' : '') + pages[page].map(btn).join('') + (page < pages.length - 1 ? '<button type="button" data-k=">" aria-label="More">›</button>' : '');
    }
    if (!place()) box.hidden = true;
  }
  function show(){ if (hold) return; const c = look(); if (!c) return hide(); cur = c; page = 0; draw(); }
  function hide(){ clearTimeout(tmr); box.hidden = true; cur = null; }
  const soon = ms => { clearTimeout(tmr); tmr = setTimeout(show, ms); };
  const open = (tab, arg) => { const from = cur.range && (n => (n.nodeType === 1 ? n : n.parentElement).closest('.zpanel'))(cur.range.commonAncestorContainer), same = openPanels().find(p => p._tab === tab); openPanel(tab, arg, same ? {panel: same} : {fresh: !!from}); };   // reading Wikipedia in a panel: keep the article, open another
  async function paste(f, s, e){
    let t; try { t = await navigator.clipboard.readText(); } catch(x) { f.focus(); return toast('The browser blocked that. Press Ctrl+V (⌘V on a Mac), or hold and tap Paste.'); }
    if (!f.isConnected || f.disabled || f.readOnly) return; f.focus(); f.setSelectionRange(s, e); if (!t) return toast('Nothing to paste.');
    if (!document.execCommand('insertText', false, t)) { if (f.maxLength > 0) t = t.slice(0, Math.max(0, f.maxLength - f.value.length + e - s)); f.setRangeText(t, s, e, 'end'); f.dispatchEvent(new Event('input', {bubbles: true})); }
  }
  function act(k){
    const c = cur, t = c.text.replace(/\s+/g, ' ').trim();
    if (k === '>' || k === '<') { page += k === '>' ? 1 : -1; draw(); return; }
    if (k === 'copy') { if (c.field) c.field.focus(); selCopy(c.text); }
    if (k === 'cut') selCopy(c.text).then(() => { const f = c.field; f.focus(); f.setSelectionRange(c.s, c.e); if (!document.execCommand('delete')) { f.setRangeText('', c.s, c.e, 'end'); f.dispatchEvent(new Event('input', {bubbles: true})); } });
    if (k === 'paste') paste(c.field, c.s, c.e);
    if (k === 'dict') open('dict', t.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, ''));
    if (k === 'tr') open('tr', c.text.trim());
    if (k === 'search') open('search', t);
    if (k === 'wiki') open('wiki', {q: t});
    if (touch && c.range && k !== 'copy') getSelection().removeAllRanges();   // or the phone's own menu stays over the panel
    hide();
  }
  document.body.appendChild(box);
  box.addEventListener('pointerdown', e => { hold = true; e.preventDefault(); });
  box.addEventListener('mousedown', e => e.preventDefault());   // keeps the text selected
  box.addEventListener('click', e => { hold = false; const b = e.target.closest('[data-k]'); if (b && cur) act(b.dataset.k); });
  document.addEventListener('pointerdown', e => { if (box.contains(e.target)) return; touch = e.pointerType !== 'mouse'; down = true; const c = look(); before = c ? c.key : ''; from = {x: e.clientX, y: e.clientY}; hide(); }, true);
  const up = e => { if (hold) { setTimeout(() => { hold = false; }, 400); return; } down = false; at = {x: e.clientX, y: e.clientY}; 
    if (touch && e.type === 'pointercancel') return soon(300);   // that was a scroll
    setTimeout(() => { const c = look(); if (c && (c.key !== before || !touch && from && Math.hypot(at.x - from.x, at.y - from.y) > 4)) show(); }, touch ? 300 : 10); };
  document.addEventListener('pointerup', up, true); document.addEventListener('pointercancel', up, true);
  document.addEventListener('selectionchange', () => { if (hold || down && !touch) return; if (!look()) return hold ? 0 : hide(); if (touch) soon(350); });
  document.addEventListener('keyup', e => { if (e.shiftKey && /^(Arrow|Home|End|Page)/.test(e.key) || (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { touch = false; at = null; soon(150); } });
  document.addEventListener('keydown', e => { if (box.hidden) return; if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); } if (!/^(Shift|Control|Meta|Alt)$/.test(e.key)) hide(); }, true);
  addEventListener('scroll', () => { if (box.hidden && !tmr || !cur && box.hidden) return; const c = cur; box.hidden = true; clearTimeout(tmr); tmr = setTimeout(() => { if (cur === c && c && !hold) draw(); }, 180); }, true);
  addEventListener('resize', hide); addEventListener('hashchange', hide);
  return {hide, box};
})();
