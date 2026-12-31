/* ---------- v1.0.2 learning blocks: screen, predict, cloze, faded, sort, chain, anatomy, basis ---------- */
// Each timed block records into P.lx[key] = {ok, score, ms, n, last, k?}. key = module/chapter/lesson#blockIndex.
function lxRecord(ctx, data){
  if (!ctx || !ctx.k || !P) return;
  P.lx = P.lx || {};
  const o = P.lx[ctx.k] || {n: 0};
  Object.assign(o, data, {n: (o.n || 0) + 1, last: Date.now()});
  P.lx[ctx.k] = o; saveProgress();
}
function lxStart(el){ el.dataset.timed = '1'; el._t0 = performance.now(); }
const lxMs = el => Math.round(performance.now() - (el._t0 || performance.now()));
const shuffled = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const ABC = 'ABCDEFGH';

// predict gate. As a block it unlocks the rest of its screen; as b.predict on interactive/plot it unlocks that block.
function predictGate(p, ctx, onDone){
  const w = document.createElement('div'); w.className = 'card gate'; lxStart(w);
  const stem = p.stem || p.q || p.question || '';
  w.innerHTML = `<div class="gk">Call it before you see it</div><div class="md">${md(stem)}</div>` +
    (p.options || []).map((o, i) => `<button class="opt" data-i="${i}"><span class="l">${ABC[i]}</span><span class="md">${mdi(o)}</span></button>`).join('') +
    '<div data-s></div>';
  w.addEventListener('click', e => {
    const o = e.target.closest('.opt'); if (!o || o.disabled) return;
    const i = +o.dataset.i, ok = i === p.answer, ms = lxMs(w);
    $$('.opt', w).forEach((x, k) => { x.disabled = true; if (k === p.answer) x.classList.add('right'); else if (k === i) x.classList.add('wrong'); });
    const fb = (p.feedback || [])[i];
    const rev = p.reveal || p.why || '';
    $('[data-s]', w).innerHTML = `<div class="verdict ${ok ? 'ok' : 'bad'}">${ok ? 'Called it.' : 'Plot twist. Not that one.'}</div>` +
      (fb ? `<div class="md small" style="margin-top:6px">${md(fb)}</div>` : '') +
      (rev ? `<div class="md" style="margin-top:8px">${md(rev)}</div>` : '');
    w.classList.add('done');
    lxRecord(ctx, {ok, score: ok ? 1 : 0, ms, pick: i});
    linkTerms($('[data-s]', w));
    w.dispatchEvent(new CustomEvent('zb-unlock', {bubbles: true}));
    onDone && onDone(ok);
  });
  return w;
}
// wrap an interactive/plot that carries b.predict
function gated(b, el, ctx){
  if (!b.predict) return el;
  const box = document.createElement('div');
  const hold = document.createElement('div'); hold.className = 'locked-by-gate'; hold.appendChild(el); hold.hidden = true;
  box.appendChild(predictGate(b.predict, ctx && {k: ctx.k + ':p'}, () => { hold.hidden = false; }));
  box.appendChild(hold);
  return box;
}

// cloze: 3 stages
function clozeBlock(b, ctx){
  const w = document.createElement('div'); w.className = 'card cloze';
  const text = b.text || '';
  const plain = text.replace(/\[\[(.+?)\]\]/g, '$1');
  let stage = 1;
  const blank = (s, cls) => `<button class="cz ${cls || ''}" data-w="${esc(s)}">${'_'.repeat(Math.max(4, Math.min(14, s.length)))}</button>`;
  function body(){
    if (stage === 1) return esc(text).replace(/\[\[(.+?)\]\]/g, (_, s) => blank(s));
    if (stage === 2) { const parts = plain.split(/([,;:])/); let n = 0;
      return parts.map(p => /^[,;:]$/.test(p) ? esc(p) : (n++ % 2 ? blank(p.trim(), 'wide') : esc(p))).join(''); }
    return '';
  }
  function draw(){
    const hint = ['', 'Fill the keywords in your head, then tap to check.', 'Now whole chunks are gone. Say them, then tap.', 'Just the term. Say the full definition out loud, then reveal.'][stage];
    w.innerHTML = `<div class="row"><b>${inline(b.term || 'Definition')}</b><span class="spacer"></span>${[1,2,3].map(s => `<span class="czs ${s === stage ? 'on' : s < stage ? 'past' : ''}">${s}</span>`).join('')}</div>` +
      `<div class="small muted" style="margin:6px 0 10px">${hint}</div>` +
      (stage < 3 ? `<div class="cztext">${body()}</div><div class="row" style="margin-top:12px"><button class="btn sm" data-a="all">Show all</button><span class="spacer"></span><button class="btn sm pri" data-a="next">Stage ${stage + 1} ▸</button></div>`
        : `<div class="cztext" data-full hidden>${esc(plain)}</div><div class="row" style="margin-top:12px" data-r0><button class="btn sm pri" data-a="reveal">Reveal</button></div>
           <div class="row" style="margin-top:12px" data-r hidden><span class="small muted">How did that go?</span><button class="btn sm bad" data-k="0">Missed</button><button class="btn sm warn" data-k="1">Shaky</button><button class="btn sm ok" data-k="2">Knew it</button></div>`);
    if (stage === 3) lxStart(w);
  }
  w.addEventListener('click', e => {
    const c = e.target.closest('.cz'); if (c) { c.textContent = c.dataset.w; c.classList.add('shown'); c.disabled = true; return; }
    const a = e.target.closest('[data-a]');
    if (a) { const v = a.dataset.a;
      if (v === 'all') $$('.cz', w).forEach(x => { x.textContent = x.dataset.w; x.classList.add('shown'); x.disabled = true; });
      if (v === 'next') { stage++; draw(); }
      if (v === 'reveal') { w._ms = lxMs(w); $('[data-full]', w).hidden = false; $('[data-r0]', w).hidden = true; $('[data-r]', w).hidden = false; }
      return; }
    const k = e.target.closest('[data-k]');
    if (k) { const kk = +k.dataset.k; lxRecord(ctx, {k: kk, ok: kk === 2, score: kk / 2, ms: w._ms});
      $('[data-r]', w).innerHTML = `<span class="small" style="color:var(--${['bad','warn','ok'][kk]})">${['Logged. It comes back soon, like a bad ex.', 'Logged as shaky. One more lap later.', 'Locked in. Respect.'][kk]}</span><span class="spacer"></span><button class="btn sm ghost" data-a="again">Again from stage 1</button>`; }
    if (e.target.closest('[data-a=again]')) { stage = 1; draw(); }
  });
  draw(); return w;
}
// faded worked example
function fadedBlock(b, ctx){
  const w = document.createElement('div'); w.className = 'card faded'; lxStart(w);
  const steps = b.steps || []; let at = 0, misses = 0;
  w.innerHTML = (b.title ? `<h3 style="margin-top:0">${inline(b.title)}</h3>` : '') + steps.map((s, i) => `<div class="fstep" data-i="${i}" hidden><span class="pill ${s.blank ? 'acc' : ''}">Step ${i + 1}</span>` +
    (s.blank ? `<div class="small muted" style="margin:6px 0">Your move. What comes next?</div>` + (s.options || []).map((o, j) => `<button class="opt" data-o="${j}"><span class="l">${ABC[j]}</span><span class="md">${mdi(o)}</span></button>`).join('') + `<div class="md fmd" hidden>${md(s.md)}</div>`
      : `<div class="md">${md(s.md)}</div>`) + '</div>').join('') + '<div data-end></div>';
  const S = $$('.fstep', w);
  function advance(){ while (at < S.length) { S[at].hidden = false; if (steps[at].blank) return; at++; }
    $('[data-end]', w).innerHTML = `<div class="verdict ${misses ? 'part' : 'ok'}">${misses ? `Done, with ${misses} wrong turn${misses > 1 ? 's' : ''}. GPS recalculated.` : 'Clean run. You could teach this.'}</div>`;
    lxRecord(ctx, {ok: !misses, score: misses ? 0.5 : 1, ms: lxMs(w), misses}); }
  w.addEventListener('click', e => {
    const o = e.target.closest('.opt'); if (!o || o.disabled) return;
    const st = o.closest('.fstep'), i = +st.dataset.i, j = +o.dataset.o;
    if (i !== at) return;
    if (j === steps[i].answer) { $$('.opt', st).forEach((x, k) => { x.disabled = true; if (k === j) x.classList.add('right'); else x.hidden = true; }); $('.fmd', st).hidden = false; linkTerms(st); at++; advance(); }
    else { misses++; o.classList.add('wrong'); o.disabled = true; }
  });
  advance(); return w;
}
// sort into buckets, 30 s
function sortBlock(b, ctx){
  const w = document.createElement('div'); w.className = 'card sortb';
  const items = shuffled((b.items || []).map((it, i) => ({...it, i})));
  const buckets = b.buckets || [];
  let sel = null, placed = 0, right = 0, timer = null, left = b.seconds || 30, started = false;
  w.innerHTML = (b.title ? `<h3 style="margin-top:0">${inline(b.title)}</h3>` : '') +
    `<div class="row"><span class="small muted">Tap a card, then the bucket it belongs in. ${left} seconds. Go with your gut.</span><span class="spacer"></span><span class="pill" data-t>${left}s</span><button class="btn sm pri" data-a="go">Start</button></div>` +
    `<div class="pool" hidden>${items.map(it => `<button class="sitem" data-i="${it.i}">${inline(it.text)}</button>`).join('')}</div>` +
    `<div class="buckets" hidden>${buckets.map((t, k) => `<div class="bucket" data-b="${k}"><div class="bh">${inline(t)}</div><div class="bl"></div></div>`).join('')}</div><div data-why></div><div data-end></div>`;
  function end(){ clearInterval(timer); if (w._ended) return; w._ended = true;
    $$('.sitem', $('.pool', w)).forEach(x => x.disabled = true);
    const n = items.length, ms = lxMs(w);
    $('[data-end]', w).innerHTML = `<div class="verdict ${right === n ? 'ok' : right >= n / 2 ? 'part' : 'bad'}">${right} / ${n} sorted right${placed < n ? `, ${n - placed} left on the table when time ran out` : ''}.</div>`;
    lxRecord(ctx, {ok: right === n, score: n ? right / n : 0, ms, hesitant: placed < n || ms > (left * 1000) * 0.9}); }
  w.addEventListener('click', e => {
    if (e.target.closest('[data-a=go]')) { started = true; e.target.closest('[data-a=go]').remove(); $('.pool', w).hidden = false; $('.buckets', w).hidden = false; lxStart(w);
      timer = setInterval(() => { left--; $('[data-t]', w).textContent = left + 's'; if (left <= 0) end(); }, 1000); return; }
    if (!started || w._ended) return;
    const it = e.target.closest('.sitem'); if (it && !it.disabled && it.parentNode.classList.contains('pool')) { $$('.sitem', w).forEach(x => x.classList.toggle('sel', x === it)); sel = it; return; }
    const bk = e.target.closest('.bucket'); if (!bk || !sel) return;
    const item = (b.items || [])[+sel.dataset.i], k = +bk.dataset.b, ok = item.bucket === k;
    sel.classList.remove('sel'); sel.disabled = true; sel.classList.add(ok ? 'right' : 'wrong');
    $(`.bucket[data-b="${item.bucket}"] .bl`, w).appendChild(sel);
    placed++; if (ok) right++;
    $('[data-why]', w).innerHTML = ok ? '' : `<div class="small" style="color:var(--bad);margin-top:8px">“${inline(item.text)}” goes in ${inline(buckets[item.bucket])}. ${item.why ? mdi(item.why) : ''}</div>`;
    sel = null; if (placed === items.length) end();
  });
  return w;
}
// chain: give-reasons builder
function chainBlock(b, ctx){
  const w = document.createElement('div'); w.className = 'card chain'; lxStart(w);
  const slots = b.slots || []; const pick = {};
  w.innerHTML = `<div class="md">${md(b.stem || '')}</div>` + slots.map((s, i) => `<div class="slot" data-s="${i}"><div class="gk">${inline(s.label || ['Principle', 'Applies because'][i] || 'Step ' + (i + 1))}</div><div class="chips">${(s.options || []).map((o, j) => `<button class="chip" data-j="${j}">${inline(o)}</button>`).join('')}</div></div>${i < slots.length - 1 ? '<div class="arrow">↓</div>' : ''}`).join('') +
    `<div class="row" style="margin-top:12px"><button class="btn sm pri" data-a="check" disabled>Check my chain</button></div><div data-s2></div>`;
  w.addEventListener('click', e => {
    const c = e.target.closest('.chip'); if (c && !w._done) { const s = +c.closest('.slot').dataset.s; pick[s] = +c.dataset.j; $$('.chip', c.parentNode).forEach(x => x.classList.toggle('on', x === c)); $('[data-a=check]', w).disabled = Object.keys(pick).length < slots.length; return; }
    if (!e.target.closest('[data-a=check]') || w._done) return;
    w._done = true; let ok = 0;
    slots.forEach((s, i) => { const row = $$('.slot', w)[i]; $$('.chip', row).forEach((x, j) => { x.disabled = true;  x.classList.remove("on"); if (j === s.answer) x.classList.add('right'); else if (j === pick[i]) x.classList.add('wrong'); }); if (pick[i] === s.answer) ok++; });
    $('[data-a=check]', w).remove();
    $('[data-s2]', w).innerHTML = `<div class="verdict ${ok === slots.length ? 'ok' : ok ? 'part' : 'bad'}">${ok === slots.length ? 'Airtight. Examiner has no notes.' : ok ? 'Half a chain. A chain with a missing link is just... a bracelet.' : 'Both links snapped. Read the why below.'}</div>` + (b.feedback ? `<div class="md small" style="margin-top:6px">${md(b.feedback)}</div>` : '');
    linkTerms($('[data-s2]', w));
    lxRecord(ctx, {ok: ok === slots.length, score: slots.length ? ok / slots.length : 0, ms: lxMs(w)});
  });
  return w;
}
// anatomy: tap rubric parts in order
function anatomyBlock(b, ctx){
  const w = document.createElement('div'); w.className = 'card anatomy'; lxStart(w);
  const parts = b.parts || []; const order = shuffled(parts.map((p, i) => i)); let next = 0, misses = 0;
  w.innerHTML = (b.title ? `<h3 style="margin-top:0">${inline(b.title)}</h3>` : '') +
    `<div class="small muted">Examiners mark in this order. Tap the parts in the order a full-marks answer goes.</div><div class="chips" style="margin:10px 0">${order.map(i => `<button class="chip" data-i="${i}">${inline(parts[i].label)}</button>`).join('')}</div>` +
    `<ol class="seq"></ol><div class="row"><button class="btn sm ghost" data-a="show">Just show me</button></div><div data-ans></div>`;
  function finish(){ $$('.chip', w).forEach(x => x.disabled = true); const sh = $('[data-a=show]', w); if (sh) sh.remove();
    $('[data-ans]', w).innerHTML = `<div class="verdict ${misses ? 'part' : 'ok'}" style="margin-bottom:10px">${misses ? `${misses} out-of-order tap${misses > 1 ? 's' : ''}. The structure is the marks, so run it again later.` : 'Perfect order. That is how marks get collected.'}</div>` +
      parts.map(p => `<div class="apart"><span class="pill acc">${inline(p.label)}</span><div class="md">${md(p.md)}</div></div>`).join('');
    linkTerms($('[data-ans]', w));
    lxRecord(ctx, {ok: !misses, score: parts.length ? Math.max(0, 1 - misses / parts.length) : 0, ms: lxMs(w), misses}); }
  w.addEventListener('click', e => {
    if (e.target.closest('[data-a=show]')) { misses = Math.max(misses, parts.length); return finish(); }
    const c = e.target.closest('.chip'); if (!c || c.disabled) return;
    const i = +c.dataset.i;
    if (i === next) { c.disabled = true; c.classList.add('right'); $('.seq', w).insertAdjacentHTML('beforeend', `<li>${inline(parts[i].label)}</li>`); next++; if (next === parts.length) finish(); }
    else { misses++; c.classList.add('shake'); setTimeout(() => c.classList.remove('shake'), 350); }
  });
  return w;
}
// basis: distinguish drill
function basisBlock(b, ctx){
  const w = document.createElement('div'); w.className = 'card basis';
  const head = b.head || ['Basis', 'A', 'B']; const rows = b.rows || [];
  w.innerHTML = (b.title ? `<h3 style="margin-top:0">${inline(b.title)}</h3>` : '') +
    `<div class="small muted" style="margin-bottom:8px">First name every basis of difference. Then fill both sides for each row. Tap to check.</div>` +
    `<table class="tbl"><tr>${head.map(h => `<th>${inline(h)}</th>`).join('')}</tr>${rows.map((r, i) => `<tr>${r.map((c, j) => `<td><button class="bz ${j ? 'side' : ''}" data-r="${i}" data-c="${j}" ${j ? 'disabled' : ''}>${j ? '?' : 'Basis ' + (i + 1)}</button><span class="md" hidden>${mdi(String(c))}</span></td>`).join('')}</tr>`).join('')}</table>` +
    `<div class="row" style="margin-top:10px"><button class="btn sm ghost" data-a="all">Reveal all</button><span class="small muted" data-p></span></div>`;
  const total = rows.reduce((s, r) => s + r.length, 0); let shown = 0;
  function reveal(btn){ if (btn.hidden) return; btn.hidden = true; btn.nextElementSibling.hidden = false; shown++;
    if (btn.dataset.c === '0') $$(`.bz.side[data-r="${btn.dataset.r}"]`, w).forEach(x => x.disabled = false);
    $('[data-p]', w).textContent = `${shown} / ${total}`;
    if (shown === total && !w._done) { w._done = true; lxRecord(ctx, {ok: true, score: 1, ms: lxMs(w)}); } }
  w.addEventListener('click', e => {
    if (!w._t0) lxStart(w);
    if (e.target.closest('[data-a=all]')) { $$('.bz', w).forEach(x => { x.disabled = false; reveal(x); }); linkTerms(w); return; }
    const z = e.target.closest('.bz'); if (z && !z.disabled) { reveal(z); linkTerms(z.parentNode); }
  });
  return w;
}
const isBeyond = t => String(t || '').toLowerCase().startsWith(BEYOND.slice(0, -1).toLowerCase());
function screenHead(b, n){
  const d = document.createElement('div'); d.className = 'scrh';
  d.innerHTML = `<span class="mono">${String(n).padStart(2, '0')}</span> ${isBeyond(b.title) ? `<span class="pill" title="Not in your exam. You can skip it.">Beyond the syllabus</span> ${inline(b.title.slice(BEYOND.length))}` : inline(b.title || '')}`;
  return d;
}

// lesson as screens: one at a time, Back / Next, dots. predict blocks hide the rest of their screen until answered.
function renderScreens(art, blocks, keyBase, onLast){
  const scr = []; let cur = null;
  blocks.forEach((b, bi) => {
    if (b.type === 'screen') { cur = {title: b.title, items: []}; scr.push(cur); return; }
    if (!cur) { cur = {title: '', items: []}; scr.push(cur); }
    cur.items.push({b, bi});
  });
  const multi = blocks.some(b => b.type === 'screen');
  const wrap = document.createElement('div'); wrap.className = 'screens';
  const dots = document.createElement('div'); dots.className = 'sdots';
  dots.innerHTML = scr.map((s, i) => `<button data-go="${i}" title="${esc(s.title || 'Screen ' + (i + 1))}"></button>`).join('');
  if (multi) art.appendChild(dots); art.appendChild(wrap);
  const panes = scr.map((s, si) => {
    const p = document.createElement('section'); p.className = 'screen'; p.hidden = true;
    if (s.title) p.appendChild(screenHead(s, si + 1));
    let host = p; const gates = [];
    s.items.forEach(({b, bi}) => {
      const el = renderBlock(b, {k: keyBase + '#' + bi});
      host.appendChild(el);
      if (b.type === 'predict') { const rest = document.createElement('div'); rest.className = 'locked-by-gate'; rest.hidden = true; host.appendChild(rest); host = rest; gates.push(rest); el.addEventListener('zb-unlock', () => { rest.hidden = false; linkTerms(rest); if (multi) upd(); }); }
    });
    p._gates = gates;
    linkTerms(p);
    wrap.appendChild(p); return p;
  });
  if (!multi) { panes[0].hidden = false; panes[0].classList.add('flat'); onLast(); return; }
  const nav = document.createElement('div'); nav.className = 'snav';
  nav.innerHTML = `<button class="btn" data-s="-1">◂ Back</button><span class="small muted" data-n></span><button class="btn pri" data-s="1">Next ▸</button>`;
  art.appendChild(nav);
  let at = 0, seen = new Set(), bey = scr.findIndex(s => isBeyond(s.title)), last = bey > 0 ? bey - 1 : panes.length - 1;   // extra screens at the end don't count towards the lesson
  function upd(){
    panes.forEach((p, i) => p.hidden = i !== at);
    $$('button', dots).forEach((d, i) => { d.classList.toggle('on', i === at); d.classList.toggle('seen', seen.has(i)); });
    $('[data-n]', nav).textContent = `${at + 1} / ${panes.length}`;
    $('[data-s="-1"]', nav).disabled = at === 0;
    const locked = panes[at]._gates.some(g => g.hidden), nx = $('[data-s="1"]', nav);
    nx.hidden = at === panes.length - 1; nx.disabled = locked; nx.textContent = locked ? 'Call it first ▸' : at === bey - 1 ? 'Go beyond ▸' : 'Next ▸';
    if (at >= last && !locked) onLast(); else onLast(true);
  }
  function go(i){ at = Math.max(0, Math.min(panes.length - 1, i)); seen.add(at); $$('[data-timed]', panes[at]).forEach(lxStart); upd(); art.scrollIntoView({block: 'start'}); window.scrollTo(0, 0); }
  nav.addEventListener('click', e => { const s = e.target.closest('[data-s]'); if (s && !s.disabled) go(at + +s.dataset.s); });
  dots.addEventListener('click', e => { const d = e.target.closest('[data-go]'); if (!d) return; const i = +d.dataset.go; if (i <= Math.max(...seen) || !panes.slice(0, i).some(p => p._gates.some(g => g.hidden))) go(i); });
  art._screenKeys = e => { if (e.key === 'ArrowRight' && !$('[data-s="1"]', nav).disabled && !$('[data-s="1"]', nav).hidden) go(at + 1); if (e.key === 'ArrowLeft') go(at - 1); };
  go(0);
}

// iframe → app: postMessage({zb:'check', ok}) shows a verdict on that interactive
window.addEventListener('message', e => {
  const d = e.data; if (!d || d.zb !== 'check') return;
  const f = $$('iframe').find(x => x.contentWindow === e.source); if (!f) return;
  const box = f.closest('.ifr'); if (!box) return;
  let v = $('.ifv', box); if (!v) { v = document.createElement('span'); v.className = 'ifv'; $('.hd', box).insertBefore(v, $('.hd .spacer', box)); }
  v.className = 'ifv ' + (d.ok ? 'ok' : 'bad'); v.textContent = d.ok ? '✓ nailed it' : '✗ not quite';
  if (box._ctx) lxRecord(box._ctx, {ok: !!d.ok, score: d.ok ? 1 : 0});
});
