/* ---------- stepping through code ----------
   Walks through a recording made by src/stepbox.js: the line that runs next, every variable, and what had been printed by then.
   The recording comes out of the sandbox, so it is checked piece by piece here and only ever drawn as text. */
function stepClean(raw){
  const S = (s, n = 420) => String(typeof s === 'string' ? s : '').slice(0, n), L = (a, n) => Array.isArray(a) ? a.slice(0, n) : [], N = n => Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  const val = v => Number.isInteger(v) ? v : Array.isArray(v) && 'nsbo'.includes(v[0]) && typeof v[0] === 'string' && v[0].length === 1 ? [v[0], S(v[1])] : ['o', '?'], pair = p => Array.isArray(p) ? [S(p[0], 80), val(p[1])] : null;
  if (!Array.isArray(raw) || !raw[1] || typeof raw[1] !== 'object') return null;
  const d = raw[1], h = new Map(); if (!['l', 'r', 'x', 'e'].includes(d.k)) return null;
  Object.keys(d.h && typeof d.h === 'object' ? d.h : {}).slice(0, 200).forEach(k => { const o = d.h[k]; if (!/^\d{1,9}$/.test(k) || !o || !['seq', 'set', 'map', 'obj'].includes(o.k)) return;
    h.set(+k, {k: o.k, t: S(o.t, 60), n: N(o.n), v: o.k === 'map' ? L(o.v, 50).filter(Array.isArray).map(p => [val(p[0]), val(p[1])]) : o.k === 'obj' ? L(o.v, 50).map(pair).filter(Boolean) : L(o.v, 60).map(val)}); });
  return {o: N(raw[0]), l: N(d.l), k: d.k, m: N(d.m), x: d.x ? S(d.x) : '', r: d.r === undefined ? undefined : val(d.r), h, f: L(d.f, 30).filter(f => f && typeof f === 'object').map(f => ({n: S(f.n, 80), l: N(f.l), v: L(f.v, 50).map(pair).filter(Boolean)}))};
}
/* on: {move(step, i, last)} is told where we are, so the output can follow */
function stepView(lang, on){
  const w = document.createElement('div'); w.className = 'stp'; w.tabIndex = 0; w.setAttribute('role', 'group'); w.setAttribute('aria-label', 'Step through the code. Use the left and right arrow keys.');
  w.innerHTML = `<div class="stg"><div class="stc"><div class="stl"></div><div class="ced-n" aria-hidden="true"></div><pre></pre></div><div class="stv"></div></div>
    <div class="stsay" role="status"></div>
    <div class="stb"><button type="button" class="btn sm" data-st="first" aria-label="First step" title="First step">⏮</button><button type="button" class="btn sm" data-st="back">‹ Back</button><button type="button" class="btn sm pri" data-st="next">Next ›</button><button type="button" class="btn sm" data-st="end" aria-label="Last step" title="Last step">⏭</button><button type="button" class="btn sm" data-st="play">▶ Play</button><input type="range" min="0" value="0" aria-label="Step"><span class="small muted stn"></span></div>`;
  const pane = $('.stc', w), bar = $('.stl', w), vars = $('.stv', w), sayEl = $('.stsay', w), range = $('input', w), B = k => $(`[data-st=${k}]`, w);
  let S = [], at = 0, tick = 0, tags = new Map(), note = '';
  const el = (cls, text, tag = 'div') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const refs = o => o.k === 'map' ? o.v.flat() : o.k === 'obj' ? o.v.map(p => p[1]) : o.v;
  /* an object that two names point to, or that links to another object, gets a number and a card of its own; it keeps it for the whole recording, so nothing jumps about */
  function number(){
    tags = new Map(); const need = new Set(), order = [];
    S.forEach(s => { const n = new Map(), see = (v, from, id) => { if (typeof v !== 'number' || !s.h.has(v)) return; if (!order.includes(v)) order.push(v); n.set(v, (n.get(v) || 0) + 1); if (n.get(v) > 1) need.add(v); if (from && from.k === 'obj' && s.h.get(v).k === 'obj') need.add(v).add(id); };
      s.f.forEach(f => f.v.forEach(p => see(p[1]))); s.h.forEach((o, id) => refs(o).forEach(v => see(v, o, id))); });
    order.filter(v => need.has(v)).forEach((v, i) => tags.set(v, i + 1));
  }
  const same = (a, b) => typeof a === 'number' || typeof b === 'number' ? a === b : !!a && !!b && a[0] === b[0] && a[1] === b[1];
  const kindOf = (s, id) => s.h.get(id).t;
  function value(v, s, was, cards, deep){
    if (typeof v !== 'number') return el('sv sv-' + v[0], v[1], 'span');
    const o = s.h.get(v); if (!o) return el('sv sv-o', '…', 'span');
    if (tags.has(v) || deep > 3) { if (!tags.has(v)) tags.set(v, tags.size + 1); if (!cards.includes(v)) cards.push(v); const t = tags.get(v), b = el('stag stag' + (t - 1) % 5, `${kindOf(s, v)} #${t}`, 'span'); b.dataset.ref = t; return b; }
    return thing(v, s, was, cards, deep);
  }
  function thing(id, s, was, cards, deep){
    const o = s.h.get(id), old = was && was.h.get(id), box = el('so so-' + o.k), more = o.n - o.v.length;
    if (!o.v.length) { box.appendChild(el('muted', o.k === 'obj' ? o.t : `empty ${o.t}`, 'span')); return box; }
    if (o.k === 'seq' || o.k === 'set') {
      const tall = o.v.some(v => typeof v === 'number' && !tags.has(v)); if (tall) box.classList.add('tall');
      o.v.forEach((v, i) => { const c = el('sc'); if (o.k === 'seq') c.appendChild(el('si', i, 'span')); c.appendChild(value(v, s, was, cards, deep + 1)); if (old && (o.k === 'seq' ? !old.v[i] && old.v[i] !== 0 || !same(v, old.v[i]) : !old.v.some(x => same(x, v)))) c.classList.add('chg'); box.appendChild(c); });
    } else {
      if (o.k === 'obj' && !tags.has(id)) box.appendChild(el('st', o.t));
      const t = el('', null, 'table'); o.v.forEach(([k, v]) => { const r = t.insertRow(), a = r.insertCell(), b = r.insertCell(); a.appendChild(o.k === 'map' ? value(k, s, was, cards, deep + 1) : document.createTextNode(k)); b.appendChild(value(v, s, was, cards, deep + 1)); const p = old && old.v.find(x => o.k === 'map' ? same(x[0], k) : x[0] === k); if (old && (!p || !same(p[1], v))) r.className = 'chg'; }); box.appendChild(t);
    }
    if (more > 0) box.appendChild(el('small muted', `and ${more} more`)); return box;
  }
  const L = () => lang === 'python' ? 'main program' : 'program';
  function words(s, i){
    const fn = s.f.length ? s.f[s.f.length - 1].n : '', end = i === S.length - 1 ? note : '';
    const line = s.k === 'l' ? `Line ${s.l} runs next.` : s.k === 'x' ? `Error on line ${s.l}: ${s.x}` : s.k === 'e' ? 'The program has finished.' : s.r === undefined || s.r[1] === 'None' ? `${fn || 'It'} is done.` : typeof s.r === 'number' ? `${fn} gives back this ${s.h.has(s.r) ? kindOf(s, s.r) : 'value'}:` : `${fn} gives back ${s.r[1]}`;
    return line + (end ? ' ' + end : '');
  }
  function draw(){
    const s = S[at], was = at ? S[at - 1] : null, cards = []; if (!s) return;
    const y = parseFloat(getComputedStyle(pane).lineHeight), top = 12 + (Math.max(1, s.l) - 1) * y; bar.style.top = top + 'px'; bar.style.height = y + 'px'; bar.className = 'stl ' + (s.k === 'x' ? 'bad' : s.k === 'l' ? '' : 'dim');
    if (top < pane.scrollTop + y || top > pane.scrollTop + pane.clientHeight - 2.5 * y) pane.scrollTop = Math.max(0, top - pane.clientHeight / 2);
    vars.textContent = '';
    if (s.k === 'r' && s.r !== undefined && typeof s.r === 'number') { const b = el('sf ret'); b.appendChild(el('sfh', 'Given back')); b.appendChild(value(s.r, s, was, cards, 0)); vars.appendChild(b); }
    // the function that is running now comes first, then whoever called it
    s.f.map((f, i) => [f, i]).reverse().forEach(([f, i]) => {
      const old = was && was.f.length > i && was.f[i].n === f.n ? was.f[i] : null, now = i === s.f.length - 1, st = f.n === 'static', b = el('sf' + (now ? ' now' : '')), hd = el('sfh'); hd.appendChild(el('', st ? 'shared (static)' : f.n || L(), 'b')); if (!now && !st) hd.appendChild(el('small muted', `waiting at line ${f.l}`, 'span')); b.appendChild(hd);
      if (st && !f.v.length) return; if (f.v.length) { const t = el('', null, 'table'); f.v.forEach(([k, v]) => { const r = t.insertRow(); r.insertCell().textContent = k; r.insertCell().appendChild(value(v, s, was, cards, 0)); const p = old && old.v.find(x => x[0] === k); if (was && (!p || !same(p[1], v))) r.className = 'chg'; }); b.appendChild(t); } else b.appendChild(el('small muted', 'No variables yet.'));
      vars.appendChild(b);
      if (s.m && i === 2) vars.appendChild(el('small muted', `${s.m} more calls in between`));
    });
    if (cards.length) { const b = el('scards'); for (let i = 0; i < cards.length; i++) { const id = cards[i], t = tags.get(id), c = el('scard'); c.dataset.card = t; c.appendChild(el('stag stag' + (t - 1) % 5, `${kindOf(s, id)} #${t}`, 'span')); c.appendChild(thing(id, s, was, cards, 1)); b.appendChild(c); } vars.appendChild(b); }
    sayEl.textContent = words(s, at); sayEl.classList.toggle('bad', s.k === 'x'); range.value = at; range.setAttribute('aria-valuetext', `Step ${at + 1} of ${S.length}`); $('.stn', w).textContent = `Step ${at + 1} of ${S.length}`;
    B('first').disabled = B('back').disabled = !at; B('next').disabled = B('end').disabled = at === S.length - 1; on.move(s, at, at === S.length - 1);
  }
  const stop = () => { clearInterval(tick); tick = 0; B('play').textContent = '▶ Play'; }, go = i => { at = Math.max(0, Math.min(S.length - 1, i)); draw(); };
  const play = () => { if (tick) return stop(); if (at === S.length - 1) go(0); B('play').textContent = '❚❚ Pause'; tick = setInterval(() => { if (!w.isConnected || w.hidden) return stop(); go(at + 1); if (at === S.length - 1) stop(); }, 900); };
  w.addEventListener('click', e => { const b = e.target.closest('[data-st]'), k = b && b.dataset.st; if (!k) return; if (k === 'play') return play(); stop(); go(k === 'first' ? 0 : k === 'back' ? at - 1 : k === 'next' ? at + 1 : S.length - 1); if (b.disabled) w.focus({preventScroll: true}); });
  range.addEventListener('input', () => { stop(); go(+range.value); });
  w.addEventListener('keydown', e => { if (e.target === range || e.ctrlKey || e.metaKey || e.altKey) return; const i = {ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: S.length - 1}[e.key]; if (i === undefined) return; e.preventDefault(); stop(); go(i); });
  const light = (e, v) => { const t = e.target.closest('[data-ref],[data-card]'); if (t) $$('.stv [data-ref],.stv [data-card]', w).forEach(x => x.classList.toggle('lit', v && (x.dataset.ref || x.dataset.card) === (t.dataset.ref || t.dataset.card))); };
  w.addEventListener('mouseover', e => light(e, true)); w.addEventListener('mouseout', e => light(e, false));
  w.stop = stop; w.at = () => at;
  w.load = (code, steps, i, why) => { stop(); S = steps; code = code.trimEnd(); note = why || ''; number(); $('pre', w).innerHTML = hlCode(code, lang); $('.ced-n', w).textContent = code.split('\n').map((_, k) => k + 1).join('\n'); range.max = S.length - 1; go(i || 0); };
  return w;
}
