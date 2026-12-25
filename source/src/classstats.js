/* ---------- classes: the Analytics tab ----------
   Everything here comes from the same list of answers as the rest of the class page (tcRows in teacher.js), so nothing extra is asked of the server.
   First tries only. Each figure has a floor under it (TA_FEW and friends), because five answers prove nothing. */
const TA = {src: 'work', days: 30, sort: {}, tab: {}, wide: {}};
const TA_SRC = [['work', 'Homework and tests'], ['homework', 'Homework'], ['test', 'Tests'], ['practice', 'Practice']], TA_DAYS = [[30, '30 days'], [14, '14 days'], [7, '7 days']];
const TA_FEW = 8;                                            // fewer answers than this and a change or a comparison isn't shown
const taMed = l => { if (!l.length) return null; const s = l.slice().sort((a, b) => a - b), n = s.length >> 1; return s.length % 2 ? s[n] : (s[n - 1] + s[n]) / 2; };
const taQ = (l, p) => { const s = l.slice().sort((a, b) => a - b), i = (s.length - 1) * p, k = Math.floor(i); return s[k] + ((s[k + 1] ?? s[k]) - s[k]) * (i - k); };
const taDay = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return +d; };
const taSec = ms => ms == null ? '–' : fmtT(ms), taPts = v => v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(Math.round(v * 100));
const taIs = (src, from) => src === 'work' ? from !== 'practice' : from === src;
const taRight = l => tcMean(l.map(r => r.score));

/* the rows in view, split in two halves of the period so there is a "then" and a "now" */
function taRows(src, days, now){
  const from = now - days * DAY, mid = now - days / 2 * DAY, L = tcFirst(TC.rows).filter(r => taIs(src, r.from) && +new Date(r.at) >= from);
  return {from, mid, L};
}
const taMove = (l, mid) => { const a = l.filter(r => +new Date(r.at) < mid), b = l.filter(r => +new Date(r.at) >= mid); return a.length >= TA_FEW && b.length >= TA_FEW ? taRight(b) - taRight(a) : null; };
/* each piece of work: everyone's result, the middle, and how far apart they are */
function taWorks(src, from, now){
  if (src === 'practice') return [];
  const inn = new Set(tcIn().map(m => m.id));
  return TC.d.assignments.filter(a => taIs(src, a.kind) && a.q.length && +new Date(a.due_at) >= from && +new Date(a.opens_at) <= now).map(a => { const w = TC.d.work.filter(w => w.a === a.id && w.try === 1 && w.done && +w.outof && inn.has(w.u)); return {a, w, ps: w.map(x => x.got / x.outof)}; }).filter(x => x.ps.length).sort((x, y) => new Date(x.a.due_at) - new Date(y.a.due_at));
}
/* a wrong answer given in under a quarter of the usual time for that topic is a guess or a rush */
function taUsual(rows){ const o = {}; tcGroup(rows.filter(r => r.t > 0), r => r.topic).forEach((l, k) => { if (l.length >= TA_FEW) o[k] = taMed(l.map(r => r.t)); }); return o; }
const taRush = (r, U) => r.t > 0 && r.score < 1 && U[r.topic] && r.t < U[r.topic] / 4;

/* how long before the deadline they usually hand in. Below zero is late */
const taLead = W => taMed(W.filter(x => x.w && x.w.done).map(x => x.due - new Date(x.w.done)));
const taAhead = v => { if (v == null) return '–'; const h = Math.abs(v) / 36e5, t = h >= 48 ? Math.round(h / 24) + ' days' : h >= 1 ? clS(Math.round(h), 'hour') : clS(Math.round(h * 60), 'minute'); return t + (v < 0 ? ' late' : ' early'); };
function taStudents(src, days, now){
  const {from, mid, L} = taRows(src, days, now), U = taUsual(tcFirst(TC.rows)), by = tcGroup(L, r => r.u), all = tcGroup(tcFirst(TC.rows).filter(r => +new Date(r.at) >= from), r => r.u);
  return tcIn().map(m => {
    const s = tcStudent(m), l = by.get(m.id) || [], every = all.get(m.id) || [], W = s.L.filter(x => (src === 'practice' ? false : taIs(src, x.a.kind)) && +x.due >= from), hw = every.filter(r => r.from === 'homework'), te = every.filter(r => r.from === 'test'), pr = every.filter(r => r.from === 'practice'),
      reads = TC.d.read.filter(r => r[0] === m.id && r[2] >= from), seen = [...TC.d.work.filter(w => w.u === m.id).map(w => +new Date(w.done || w.start)), ...every.map(r => +new Date(r.at)), ...TC.d.read.filter(r => r[0] === m.id).map(r => r[2])].filter(t => t >= from), ts = l.filter(r => r.t > 0).map(r => r.t), past = W.filter(x => x.miss || (x.w && x.w.done));
    return {m, s, l, n: l.length, avg: src === 'practice' ? taRight(l) : tcMean(W.filter(x => x.p != null).map(x => x.p)), move: taMove(l, mid), hw: hw.length ? taRight(hw) : null, te: te.length ? taRight(te) : null, nh: hw.length, nt: te.length, prac: pr.length, reads: reads.length, days: new Set(seen.map(taDay)).size, last: seen.length ? Math.max(...seen) : null,
      time: taMed(ts), miss: W.filter(x => x.miss).length, late: W.filter(x => x.late).length, due: past.length, in: past.filter(x => !x.miss).length, rush: l.filter(r => taRush(r, U)).length, sure: l.filter(r => r.conf === 'sure' && r.score === 0).length, said: l.filter(r => r.conf === 'sure').length, blank: l.filter(r => r.blank).length, chg: l.filter(r => r.ch > 0).length, lead: taLead(W)};
  });
}
/* things a teacher would act on, each with the names behind it */
function taStands(S, days, now){
  const out = [], add = (t, why, l, f) => { if (l.length) out.push({t, why, l: l.map(x => [x, f(x)])}); };
  add('Rushing', 'Wrong answers given in under a quarter of the usual time.', S.filter(x => x.rush >= 5 && x.rush / x.n >= .2), x => `${x.rush} of ${x.n} answers`);
  add('Homework well above tests', 'At least 20 points apart. They may be getting help, looking answers up, or forgetting quickly.', S.filter(x => x.nh >= TA_FEW && x.nt >= 5 && x.hw - x.te >= .2), x => `${tcPct(x.hw)} at home, ${tcPct(x.te)} in tests`);
  add('Going up', 'At least 15 points better in the second half of this period.', S.filter(x => x.move >= .15).sort((a, b) => b.move - a.move), x => taPts(x.move) + ' points');
  add('Slipping', 'At least 15 points worse in the second half of this period.', S.filter(x => x.move != null && x.move <= -.15).sort((a, b) => a.move - b.move), x => taPts(x.move) + ' points');
  add('Sure and wrong', 'At least four in ten of the answers they were sure of were wrong. Look for a misunderstanding, not a gap.', S.filter(x => x.sure >= 5 && x.sure / x.said >= .4).sort((a, b) => b.sure / b.said - a.sure / a.said), x => `${x.sure} of ${x.said}`);
  add('Leaving blanks', 'A fifth or more of their answers are empty.', S.filter(x => x.n >= TA_FEW && x.blank / x.n >= .2), x => `${x.blank} of ${x.n}`);
  if (days >= 7) add('Gone quiet', 'No work, practice or reading for a week.', S.filter(x => now - new Date(x.m.joined_at) > 7 * DAY && (!x.last || now - x.last > 7 * DAY)), x => x.last ? 'last seen ' + clDay(x.last) : 'nothing in this period');
  return out;
}
/* each question in set work. "Tells apart" is how much better the stronger half did than the weaker half, judged on everything else they were set */
function taQuestions(src, from){
  const by = tcGroup(tcFirst(TC.rows).filter(r => r.a), r => r.u);
  return [...tcGroup(tcFirst(TC.rows).filter(r => r.a && taIs(src, r.from) && +new Date(r.at) >= from), r => r.a + '/' + r.i)].map(([, l]) => {
    const p = taRight(l), rest = r => { const o = by.get(r.u).filter(x => x !== r); return o.length ? taRight(o) : null; };
    let gap = null, odd = false; if (l.length >= 10) { const o = l.map(r => ({r, k: rest(r)})).filter(x => x.k != null).sort((a, b) => b.k - a.k), h = o.length >> 1; if (h >= 5 && o[0].k > o[o.length - 1].k) { gap = taRight(o.slice(0, h).map(x => x.r)) - taRight(o.slice(-h).map(x => x.r)); odd = gap <= -Math.max(.3, 2 * Math.sqrt(2 * p * (1 - p) / h)); } }   // more than luck would explain
    const flag = odd ? 'Check it: stronger students got it wrong more often' : l.length >= TA_FEW && p >= .95 ? 'Nearly everyone gets it' : l.length >= TA_FEW && p <= .2 ? 'Nearly nobody gets it' : '';
    return {r: l[0], n: l.length, p, gap, odd, flag, time: taMed(l.filter(r => r.t > 0).map(r => r.t)), blank: l.filter(r => r.blank).length};
  }).sort((a, b) => a.p - b.p);
}

/* ---- drawing: one hue for the class, grey for what it is compared with, a tooltip on every mark and a table under every chart ---- */
const taChart = (id, title, sub, table) => `<section class="card block tachart"><h3>${title}</h3>${sub ? `<p class="small muted">${sub}</p>` : ''}<div class="tafig" id="${id}"></div>${table ? `<details class="tatab"><summary>See the numbers</summary>${table}</details>` : ''}</section>`;
const taSmall = (head, rows) => `<div class="fscroll taw"><table class="tatable"><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => i ? `<td>${esc(c)}</td>` : `<th>${esc(c)}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const taHit = (x, y, w, h, tip, mark) => `<g class="tahit" tabindex="0" role="img" aria-label="${esc(tip.replace(/\n/g, '. '))}" data-tip="${esc(tip)}"><rect x="${x}" y="${y}" width="${Math.max(0, w)}" height="${h}" fill="transparent"/>${mark}</g>`;
const taBar = (x, y, w, h) => { const r = Math.min(4, w / 2, h); return h <= 0 ? '' : `<path class="tabar" d="M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z"/>`; };
function taFrame(W, H, L, B, ticks, max, f){ return ticks.map(v => { const y = 10 + (H - B - 10) * (1 - v / max); return `<line class="tagrid" x1="${L}" x2="${W - 8}" y1="${y}" y2="${y}"/><text class="tatick" x="${L - 8}" y="${y + 4}" text-anchor="end">${f(v)}</text>`; }).join(''); }
const TA_DRAW = {
  /* pts: {x label, v 0..1, lo, hi, other 0..1, open, tip} */
  line(W, pts, o){
    const H = 230, L = 42, B = 28, iw = W - L - 8, ih = H - B - 10, X = i => L + iw * (i + .5) / pts.length, Y = v => 10 + ih * (1 - v), step = Math.ceil(pts.length / Math.max(1, Math.floor(iw / 70))), path = k => { let d = '', on = false; pts.forEach((p, i) => { if (p[k] == null) { on = false; return; } d += `${on ? 'L' : 'M'}${X(i)},${Y(p[k])}`; on = true; }); return d; };
    return [H, taFrame(W, H, L, B, [0, .25, .5, .75, 1], 1, v => v * 100 + '%') + (o && o.other ? `<path class="taline alt" d="${path('other')}"/>` : '') + `<path class="taline" d="${path('v')}"/>` + pts.map((p, i) => taHit(L + iw * i / pts.length, 10, iw / pts.length, ih, p.tip,
      (p.lo != null ? `<line class="tawhisk" x1="${X(i)}" x2="${X(i)}" y1="${Y(p.lo)}" y2="${Y(p.hi)}"/>` : '') + (p.other != null ? `<circle class="tadot alt" cx="${X(i)}" cy="${Y(p.other)}" r="4"/>` : '') + (p.v != null ? `<circle class="tadot${p.open ? ' open' : ''}" cx="${X(i)}" cy="${Y(p.v)}" r="5"/>` : '')) + (i % step === 0 ? `<text class="tatick" x="${X(i)}" y="${H - 8}" text-anchor="middle">${esc(p.x)}</text>` : '')).join('')];
  },
  /* bars: {x label, n, tip} */
  bars(W, bars, o){
    const H = 210, L = 34, B = 28, iw = W - L - 8, ih = H - B - 10, top = Math.max(1, ...bars.map(b => b.n)), st = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000].find(s => top / s <= 4) || Math.ceil(top / 4), max = Math.ceil(top / st) * st, slot = iw / bars.length, w = Math.min(o && o.wide ? 48 : 24, slot - 2), step = Math.ceil(bars.length / Math.max(1, Math.floor(iw / 56)));
    return [H, taFrame(W, H, L, B, [...Array(max / st + 1)].map((_, i) => i * st), max, v => v) + bars.map((b, i) => { const h = ih * b.n / max, x = L + slot * i + (slot - w) / 2; return taHit(L + slot * i, 10, slot, ih, b.tip, taBar(x, 10 + ih - h, w, h)) + (i % step === 0 ? `<text class="tatick" x="${x + w / 2}" y="${H - 8}" text-anchor="middle">${esc(b.x)}</text>` : ''); }).join('')];
  }
};
function taDraw(id, kind, data, o){
  const el = document.getElementById(id); if (!el) return;
  const paint = () => { const W = Math.max(260, Math.floor(el.clientWidth)), [H, s] = TA_DRAW[kind](W, data, o); el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${s}</svg><div class="tatip" hidden></div>`; el._w = el.clientWidth; };
  paint(); const tip = g => { const t = $('.tatip', el); if (!t) return; if (!g) { t.hidden = true; return; } const b = $('rect', g).getBBox(); t.textContent = g.dataset.tip; t.hidden = false; const w = t.offsetWidth, x = b.x + b.width / 2 - w / 2; t.style.left = Math.max(0, Math.min(x, el.clientWidth - w)) + 'px'; };
  el.onpointermove = el.onpointerdown = e => tip(e.target.closest('.tahit')); el.onpointerleave = () => tip(null); el.addEventListener('focusin', e => tip(e.target.closest('.tahit'))); el.addEventListener('focusout', () => tip(null));
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => { if (!el.isConnected) return ro.disconnect(); if (el.clientWidth && el.clientWidth !== el._w) paint(); }); ro.observe(el); }
}

/* a table you can sort and save. cols: {k, h heading, v value, f shown (html, already safe), t title} */
const TA_SHOW = 15;
function taTable(id, name, all, rows, first, cut){   // columns with x only show after "More columns", and are always in the CSV
  const cols = TA.wide[id] ? all : all.filter(c => !c.x), s = TA.sort[id] || (TA.sort[id] = first), c = cols.find(c => c.k === s.k) || cols[0], none = v => v == null || v === '' || Number.isNaN(v), L = rows.slice().sort((a, b) => { const x = c.v(a), y = c.v(b); return none(x) ? none(y) ? 0 : 1 : none(y) ? -1 : (typeof x === 'string' ? x.localeCompare(y) : x - y) * s.d; });
  TA.tab[id] = {cols: all, L, name}; const see = cut && !TA.full && L.length > TA_SHOW + 3 ? L.slice(0, TA_SHOW) : L;
  return `<div class="fscroll taw" id="${id}"><table class="tatable"><thead><tr>${cols.map(x => `<th aria-sort="${x.k === c.k ? s.d > 0 ? 'ascending' : 'descending' : 'none'}"><button data-tas="${x.k}" ${x.t ? `title="${esc(x.t)}"` : ''}>${esc(x.h)}${x.k === c.k ? s.d > 0 ? ' ▲' : ' ▼' : ''}</button></th>`).join('')}</tr></thead><tbody>${see.map(r => `<tr>${cols.map((x, i) => i ? `<td>${x.f ? x.f(r) : esc(none(x.v(r)) ? '–' : x.v(r))}</td>` : `<th>${x.f ? x.f(r) : esc(x.v(r))}</th>`).join('')}</tr>`).join('')}</tbody></table></div><p class="row">${see.length < L.length ? `<button class="btn sm" data-taall="${id}">Show all ${L.length}</button>` : ''}${all.some(c => c.x) ? `<button class="btn sm ghost" data-tawide="${id}">${TA.wide[id] ? 'Fewer' : 'More'} columns</button>` : ''}<button class="btn sm ghost" data-tasave="${id}">Save as CSV</button></p>`;
}
const taP = v => v == null ? '–' : `<span class="tap" data-l="${v < TC_LOW ? 'low' : v < .8 ? 'mid' : 'top'}">${tcPct(v)}</span>`, taR = v => v == null || isNaN(v) ? '' : Math.round(v * 1000) / 10;
function taClicks(e, again){
  const h = e.target.closest('[data-tas]'), s = e.target.closest('[data-tasave]'), a = e.target.closest('[data-taall]'), w = e.target.closest('[data-tawide]');
  if (w) { const id = w.dataset.tawide; TA.wide[id] = !TA.wide[id]; again(id); return true; }
  if (a) { TA.full = true; again(a.dataset.taall); return true; }
  if (h) { const id = h.closest('.taw').id, k = h.dataset.tas, o = TA.sort[id]; TA.sort[id] = {k, d: o.k === k ? -o.d : TA.tab[id].cols[0].k === k ? 1 : -1}; again(id); const b = document.querySelector(`#${id} [data-tas="${k}"]`); if (b) b.focus(); return true; }
  if (s) { const t = TA.tab[s.dataset.tasave]; download(tcFile(TC.d, t.name), tcSheet(t.cols.map(c => c.h), t.L.map(r => t.cols.map(c => (c.c || c.v)(r))))); return true; }
  return false;
}

const taBins = ps => [...Array(10)].map((_, i) => ps.filter(x => Math.min(9, Math.floor(x.p * 10 + 1e-9)) === i));
const taSpread = ps => taBins(ps).map((l, i) => ({x: i === 9 ? '90+' : String(i * 10), n: l.length, tip: `${i * 10} to ${i === 9 ? 100 : i * 10 + 9}%\n${l.length ? `${clS(l.length, 'student')}: ${l.map(x => x.n).slice(0, 12).join(', ')}${l.length > 12 ? '…' : ''}` : 'Nobody'}`}));
const taDays = (rows, days, now) => { const by = tcGroup(rows, r => taDay(r.at)); return [...Array(days)].map((_, i) => { const t = taDay(now - (days - 1 - i) * DAY), l = by.get(t) || []; return {x: clDay(t), n: l.length, tip: `${clDay(t)}\n${clS(l.length, 'answer')}${l.length ? ` from ${clS(new Set(l.map(r => r.u)).size, 'student')}` : ''}`}; }); };
/* how often they are right when they say they're sure */
function taSure(l){ const o = [['sure', 'Sure'], ['unsure', 'Not sure'], ['guess', 'Guessing']].map(([k, h]) => { const x = l.filter(r => r.conf === k); return {h, n: x.length, p: taRight(x)}; }).filter(x => x.n); return o.length ? `<div class="tcbars">${o.map(x => `<div class="hbar"><span>${x.h}</span><div class="t"><i style="width:${Math.round(x.p * 100)}%;background:var(--acc)"></i></div><span class="small muted">${tcPct(x.p)} right of ${clS(x.n, 'answer')}</span></div>`).join('')}</div>` : ''; }

function tcAnalytics(box, d){
  TA.full = false;
  const now = +new Date(d.now), cid = d.class.id;
  const draw = () => {
    const {src, days} = TA, {from, mid, L} = taRows(src, days, now), S = taStudents(src, days, now), A = S.filter(x => x.avg != null), W = taWorks(src, from, now), T = tcTopics(L), Q = src === 'practice' ? [] : taQuestions(src, from), odd = Q.filter(x => x.odd), stand = taStands(S, days, now), avg = tcMean(A.map(x => x.avg)), med = taMed(A.map(x => x.avg)), due = S.reduce((s, x) => s + x.due, 0), inn = S.reduce((s, x) => s + x.in, 0), act = S.filter(x => x.days).length, mv = taMove(L, mid);
    const pts = src === 'practice' ? taDays(L, days, now).map((b, i) => { const t = taDay(now - (days - 1 - i) * DAY), l = L.filter(r => taDay(r.at) === t); return l.length >= 5 ? {x: b.x, v: taRight(l), n: l.length, tip: `${b.x}\n${tcPct(taRight(l))} right of ${clS(l.length, 'answer')}`} : null; }).filter(Boolean)
      : W.map(x => { const p = tcMean(x.ps), few = x.ps.length < 4; return {x: clDay(x.a.due_at), v: p, lo: few ? null : taQ(x.ps, .25), hi: few ? null : taQ(x.ps, .75), open: x.a.kind === 'homework', x0: x, tip: `${x.a.title}\nAverage ${tcPct(p)}, ${clS(x.ps.length, 'student')}${few ? '' : `\nMiddle half: ${tcPct(taQ(x.ps, .25))} to ${tcPct(taQ(x.ps, .75))}`}`}; });
    const spread = taSpread(A.map(x => ({p: x.avg, n: x.m.name}))), acts = taDays(L, days, now), traps = tcTraps(L).slice(0, 5), tile = (k, v, s) => `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div>${s ? `<div class="small muted">${s}</div>` : ''}</div>`, sure = taSure(L);
    const tc = [{k: 'k', h: 'Topic', v: t => t.k}, {k: 'p', h: 'Right', v: t => t.p, f: t => taP(t.p), c: t => taR(t.p)}, {k: 'm', h: 'Change', t: 'Points, second half of the period against the first', v: t => taMove(t.l, mid), f: t => taPts(taMove(t.l, mid)), c: t => taR(taMove(t.l, mid))}, {k: 'n', x: 1, h: 'Answers', v: t => t.n}, {k: 'u', h: 'Under 60%', t: 'Students under 60%, with at least five answers', v: t => Object.values(t.s).filter(v => v.n >= TC_MINS && v.p < TC_LOW).length},
      {k: 't', x: 1, h: 'Usual time', v: t => taMed(t.l.filter(r => r.t > 0).map(r => r.t)), f: t => taSec(taMed(t.l.filter(r => r.t > 0).map(r => r.t))), c: t => Math.round((taMed(t.l.filter(r => r.t > 0).map(r => r.t)) || 0) / 1000)}, {k: 's', x: 1, h: 'Sure and wrong', v: t => t.sure}];
    const st = [{k: 'n', h: 'Student', v: x => x.m.name, f: x => `<a href="#/class/${cid}/s/${esc(x.m.id)}">${esc(x.m.name)}</a>`}, {k: 'a', h: 'Average', v: x => x.avg, f: x => taP(x.avg), c: x => taR(x.avg)}, {k: 'm', h: 'Change', t: 'Points, second half of the period against the first', v: x => x.move, f: x => taPts(x.move), c: x => taR(x.move)}, ...(src === 'practice' ? [] : [{k: 'hw', h: 'Homework', v: x => x.hw, f: x => taP(x.hw), c: x => taR(x.hw)}, {k: 'te', h: 'Tests', v: x => x.te, f: x => taP(x.te), c: x => taR(x.te)}, {k: 'mi', h: 'Missing', v: x => x.miss}, {k: 'l', x: 1, h: 'Late', v: x => x.late}]),
      {k: 'q', x: 1, h: 'Answers', v: x => x.n}, {k: 'p', x: 1, h: 'Practice', t: 'Practice answers in modules you gave the class', v: x => x.prac}, {k: 'r', x: 1, h: 'Lessons read', v: x => x.reads}, {k: 'd', x: 1, h: 'Days active', v: x => x.days}, {k: 't', x: 1, h: 'Usual time', t: 'Per question', v: x => x.time, f: x => taSec(x.time), c: x => Math.round((x.time || 0) / 1000)}, {k: 'ru', x: 1, h: 'Rushed', t: 'Wrong, in under a quarter of the usual time', v: x => x.rush}, {k: 's', x: 1, h: 'Sure and wrong', v: x => x.sure}, {k: 'c', x: 1, h: 'Changed', t: 'Answers they changed before moving on', v: x => x.chg}, ...(src === 'practice' ? [] : [{k: 'le', x: 1, h: 'Hands in', t: 'Usually, against the due time', v: x => x.lead, f: x => taAhead(x.lead), c: x => x.lead == null ? '' : Math.round(x.lead / 36e4) / 10}])];
    const qc = [{k: 'q', h: 'Question', v: x => x.r.q || '', f: x => `<a href="#/class/${cid}/a/${esc(x.r.a)}">${esc((x.r.q || 'Question ' + (x.r.i + 1)).slice(0, 90))}</a><div class="small muted">${esc(x.r.title)}, number ${x.r.i + 1}</div>${x.flag ? `<div class="small ${x.odd ? 'clwarn' : 'muted'}">${esc(x.flag)}</div>` : ''}`}, {k: 'p', h: 'Right', v: x => x.p, f: x => taP(x.p), c: x => taR(x.p)}, {k: 'n', h: 'Answers', v: x => x.n}, {k: 't', h: 'Usual time', v: x => x.time, f: x => taSec(x.time), c: x => Math.round((x.time || 0) / 1000)}, {k: 'g', h: 'Tells apart', t: 'How many points better the stronger half did than the weaker half. Needs ten answers.', v: x => x.gap, f: x => taPts(x.gap), c: x => taR(x.gap)}, {k: 'b', h: 'Blank', v: x => x.blank}];
    TA.again = id => { const h = {tatop: () => taTable('tatop', 'topics', tc, T, {k: 'p', d: 1}), tastu: () => taTable('tastu', 'students', st, S, {k: 'a', d: 1}), taque: () => taTable('taque', 'questions', qc, Q, {k: 'p', d: 1}, true)}[id]; const el = document.getElementById(id); el.nextElementSibling.remove(); el.outerHTML = h(); };
    const seg = (k, l, lab) => `<div class="seg" role="group" aria-label="${lab}">${l.map(([v, h]) => `<button class="btn sm${TA[k] === v ? ' on' : ''}" aria-pressed="${TA[k] === v}" data-taf="${k}" data-v="${v}">${h}</button>`).join('')}</div>`;
    box.innerHTML = `<div class="row tafil">${seg('src', TA_SRC, 'What to count')}${seg('days', TA_DAYS, 'How far back')}</div>` + (!L.length ? '<div class="empty">No answers like that in this period.</div>' : `
      <div class="stats">${tile(src === 'practice' ? 'Right in practice' : 'Average', tcPct(avg), mv == null ? '' : `${taPts(mv)} points in the second half`)}${tile('Middle student', tcPct(med))}${src === 'practice' ? '' : tile('Handed in', due ? pct(inn, due) + '%' : '–', due ? `${inn} of ${due}` : '')}${tile('Active', `${act} / ${S.length}`, 'students')}</div>
      ${stand.length || odd.length ? `<h2>What stands out</h2><div class="clgrid tastand">${odd.length ? `<div class="card"><h3 style="margin:0 0 4px">Questions to check</h3><p class="small muted" style="margin:0 0 10px">Your stronger students got these wrong more often than the weaker ones, by more than luck would explain. The answer may be wrong, or the question unclear.</p>${odd.slice(0, 5).map(x => `<div class="tawho"><a href="#/class/${cid}/a/${esc(x.r.a)}">${esc((x.r.q || '').slice(0, 70))}</a><span class="small muted">${esc(x.r.title)}, number ${x.r.i + 1}</span></div>`).join('')}</div>` : ''}${stand.map(x => `<div class="card"><h3 style="margin:0 0 4px">${x.t}</h3><p class="small muted" style="margin:0 0 10px">${x.why}</p>${x.l.slice(0, 8).map(([y, t]) => `<div class="tawho"><a href="#/class/${cid}/s/${esc(y.m.id)}">${esc(y.m.name)}</a><span class="small muted">${esc(t)}</span></div>`).join('')}${x.l.length > 8 ? `<p class="small muted">and ${x.l.length - 8} more</p>` : ''}</div>`).join('')}</div>` : ''}
      <h2>Over time</h2><div class="tacols">${pts.length ? taChart('tatime', src === 'practice' ? 'Right in practice, day by day' : 'Class average for each piece of work', src === 'practice' ? 'Days with at least five answers.' : `In order of due date. The thin line is where the middle half of the class landed.${src === 'work' ? ' <span class="takey"><i></i>Test <i class="open"></i>Homework</span>' : ''}`, src === 'practice' ? taSmall(['Day', 'Right', 'Answers'], pts.map(p => [p.x, tcPct(p.v), p.n])) : taSmall(['Work', 'Due', 'Average', 'Lowest', 'Highest', 'In'], W.map(x => [x.a.title, clDay(x.a.due_at), tcPct(tcMean(x.ps)), tcPct(Math.min(...x.ps)), tcPct(Math.max(...x.ps)), x.ps.length]))) : ''}
      ${A.length ? taChart('taspr', 'Where the class sits', 'How many students average in each ten points.', taSmall(['Average', 'Students'], spread.map((b, i) => [`${i * 10} to ${i === 9 ? 100 : i * 10 + 9}%`, b.n]))) : ''}</div>
      <h2>Students</h2>${taTable('tastu', 'students', st, S, {k: 'a', d: 1})}
      <h2>Topics</h2>${taTable('tatop', 'topics', tc, T, {k: 'p', d: 1})}
      ${tcFold('stats', 'More detail', `<div class="tacols">${taChart('taact', 'Answers each day', src === 'practice' ? 'Practice in modules you gave the class.' : 'Counted on the day the work was handed in.', taSmall(['Day', 'Answers'], acts.filter(a => a.n).map(a => [a.x, a.n])))}
      ${sure ? `<section class="card block tachart"><h3>When they say they're sure</h3><p class="small muted">Sure should be close to 100%. If it isn't, they don't know what they don't know.</p>${sure}</section>` : ''}</div>
      <h2>Topics by student</h2>${tcGrid(T, tcIn().map(m => m.name), TC.old && TC.old.T)}<p class="small muted">Grey numbers are how many answers there are when that's too few to judge.${TC.old ? ` "Before" is from ${esc(TC.old.name)}. <button class="btn sm ghost" data-taold>Close it</button>` : ''}</p>
      ${traps.length ? `<h2>Same wrong answer</h2>${traps.map(x => `<a class="card clrow" href="#/class/${cid}/a/${esc(x.r.a)}"><div>${esc(x.r.q)}<div class="small muted">${esc(x.r.title)}</div></div><span class="small">${x.n} of ${x.of} picked ${'ABCDEFGH'[x.k]}, not ${'ABCDEFGH'[+x.r.right] || '?'}</span></a>`).join('')}` : ''}
      ${Q.length ? `<h2>Questions</h2><p class="small muted">"Tells apart" is how many points better the stronger half of the class did than the weaker half. A big minus can mean the question or its answer is wrong.</p>${taTable('taque', 'questions', qc, Q, {k: 'p', d: 1}, true)}` : ''}`)}
      <p class="small muted">First tries only. Missing work isn't counted as zero.</p>`);
    taDraw('tatime', 'line', pts); taDraw('taact', 'bars', acts); taDraw('taspr', 'bars', spread, {wide: true});
  };
  app().onclick = e => { const f = e.target.closest('[data-taf]'); if (f) { TA[f.dataset.taf] = f.dataset.taf === 'days' ? +f.dataset.v : f.dataset.v; draw(); const b = $(`[data-taf="${f.dataset.taf}"][data-v="${f.dataset.v}"]`, box); if (b) b.focus(); return; } if (e.target.closest('[data-taold]')) { TC.old = null; return draw(); } taClicks(e, id => TA.again(id)); };
  draw();
}
/* one student's line against the class, for their page */
function taOne(m, now){
  const W = taWorks('work', now - 30 * DAY, now).map(x => { const w = x.w.find(w => w.u === m.id), v = w ? w.got / w.outof : null, c = tcMean(x.ps); return {x: clDay(x.a.due_at), v, other: c, a: x.a, tip: `${x.a.title}\n${v == null ? 'No result' : tcPct(v)}, class ${tcPct(c)}`}; }), P = tcFirst(TC.rows).filter(r => r.u === m.id), acts = taDays(P, 30, now), sure = taSure(P);
  // the small print: each answer next to how the class did on the same question
  const all = tcGroup(tcFirst(TC.rows), r => r.a ? r.a + '/' + r.i : r.mid + '/' + r.qid), rest = tcFirst(TC.rows).filter(r => r.t > 0), mt = taMed(P.filter(r => r.t > 0).map(r => r.t)), ct = taMed(rest.map(r => r.t)), U = taUsual(tcFirst(TC.rows)), chg = P.filter(r => r.ch > 0), rush = P.filter(r => taRush(r, U)).length, blank = P.filter(r => r.blank).length, lead = taLead(tcStudent(m).L), last = P.length ? Math.max(...P.map(r => +new Date(r.at))) : null, tile = (k, v, s) => `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div>${s ? `<div class="small muted">${s}</div>` : ''}</div>`;
  const E = P.map(r => { const l = all.get(r.a ? r.a + '/' + r.i : r.mid + '/' + r.qid) || [], o = l.filter(x => x.u !== m.id); return {r, cp: o.length >= 3 ? taRight(o) : null, ct: taMed(l.filter(x => x.t > 0).map(x => x.t))}; }), put = r => r.blank ? 'left blank' : r.type === 'mcq' ? 'ABCDEFGH'[+r.ans] || '' : String(r.ans ?? '');
  const ec = [{k: 'q', h: 'Question', v: x => x.r.q || '', f: x => `${x.r.a ? `<a href="#/class/${TC.id}/p/${esc(x.r.a)}.${esc(m.id)}">` : ''}${esc((x.r.q || 'Question ' + (x.r.i + 1)).slice(0, 90))}${x.r.a ? '</a>' : ''}<div class="small muted">${esc(x.r.a ? x.r.title : 'Practice')}, ${esc(x.r.topic)}</div>`}, {k: 'd', h: 'When', v: x => +new Date(x.r.at), f: x => clDay(x.r.at), c: x => String(x.r.at).slice(0, 10)}, {k: 'a', h: 'Answer', v: x => put(x.r), f: x => esc(put(x.r).slice(0, 24))}, {k: 'p', h: 'Right', v: x => x.r.score, f: x => taP(x.r.score), c: x => taR(x.r.score)}, {k: 'c', h: 'Others', t: 'How the rest of the class did on it, once three have', v: x => x.cp, f: x => taP(x.cp), c: x => taR(x.cp)},
    {k: 't', h: 'Time', v: x => x.r.t, f: x => taSec(x.r.t), c: x => Math.round(x.r.t / 1000)}, {k: 'u', x: 1, h: 'Class time', v: x => x.ct, f: x => taSec(x.ct), c: x => Math.round((x.ct || 0) / 1000)}, {k: 'h', x: 1, h: 'Changed', v: x => x.r.ch}, {k: 's', x: 1, h: 'Said', v: x => x.r.conf === 'test' ? '' : x.r.conf}, {k: 'w', x: 1, h: 'Topic', v: x => x.r.topic}];
  const mc = P.length ? `<div class="stats">${tile('Per question', taSec(mt), ct ? 'class ' + taSec(ct) : '')}${tile('Hands in', taAhead(lead))}${tile('Changed answers', chg.length, chg.length ? tcPct(taRight(chg)) + ' ended up right' : '')}${tile('Rushed', rush)}${tile('Left blank', blank)}${tile('Days active', new Set(P.map(r => taDay(r.at))).size, last ? 'last ' + clDay(last) : '')}</div>` : '';
  return {html: P.length ? `<div class="tacols">${W.length ? taChart('taone', 'Against the class', `<span class="takey"><i></i>${esc(m.name)} <i class="alt"></i>Class average</span>`, taSmall(['Work', 'Due', m.name, 'Class'], W.map(x => [x.a.title, x.x, x.v == null ? '–' : tcPct(x.v), tcPct(x.other)]))) : ''}</div>` : '', every: P.length ? () => taTable('taevery', slug(m.name) + '-answers', ec, E, {k: 'd', d: -1}, true) : null, more: P.length ? `${mc}<div class="tacols">${taChart('taoact', 'Answers each day', 'Homework, tests and practice, first tries.', taSmall(['Day', 'Answers'], acts.filter(a => a.n).map(a => [a.x, a.n])))}${sure ? `<section class="card block tachart"><h3>When they say they're sure</h3>${sure}</section>` : ''}</div>` : '', draw(){ taDraw('taone', 'line', W, {other: true}); taDraw('taoact', 'bars', acts); }};
}
