/* ---------- the learning loop: miss → lesson → ten questions → review ----------
   Reasons sit on the attempt (a.why, a.whyAt), rules notes in P.notes, so backups and merges carry them. */
const BB_WHY = [['careless', 'Careless'], ['concept_gap', 'Didn\'t know it'], ['misread', 'Misread it'], ['ran_out_of_time', 'Ran out of time'], ['guessed', 'Guessed'], ['other', 'Something else']];
const bbWhyName = k => (BB_WHY.find(x => x[0] === k) || [k, 'Not sorted yet'])[1];
/* the lesson to open for a miss: the basics first, then the hard ones for a hard question, then whatever is unread */
function bbLesson(m, c, q){
  const un = c.submodules.filter(s => !P.read[ck(m, c) + '/' + s.id]), hard = s => s.id.startsWith('hard');
  return un.find(s => s.id === 'start') || (q && q.level === 'hard' && un.find(hard)) || un.find(s => !hard(s)) || un[0] || c.submodules[0];
}
/* a nudge, never an answer: only when the attempt itself points somewhere */
function bbSuggest(m, a){
  if (a.conf === 'guess') return 'guessed';
  if (a.mode === 'test' && a.resp == null) return 'ran_out_of_time';
  const t = attemptsFor(m, a.cid).filter(x => x.resp != null).map(x => x.timeMs).sort((x, y) => x - y);
  return t.length >= 5 && a.timeMs < t[t.length >> 1] / 2 ? 'careless' : null;
}
/* what goes under every miss. a may be missing when a test question was never reached */
function bbMiss(m, c, q, a){
  if (!bbOn(m) || !c || !c.submodules.length || (a && a.score >= 1)) return '';
  const s = bbLesson(m, c, q), k = ck(m, c), hint = a && !a.why ? bbSuggest(m, a) : null, note = P.notes?.[k]?.text || '';
  return `<div class="bbmiss"><a class="btn sm" href="#/m/${esc(m.id)}/c/${esc(c.id)}/${esc(s.id)}">Learn this: ${esc(c.title)} ▸</a>` +
    (a ? `<div class="f"><span>Why did you miss it?${hint ? ` <span class="muted">Looks like: ${bbWhyName(hint).toLowerCase()}.</span>` : ''}</span><div class="chips">${BB_WHY.map(([v, l]) => `<button class="chip ${a.why === v ? 'on' : ''}" data-why="${v}" data-aid="${esc(a.id)}" aria-pressed="${a.why === v}">${l}</button>`).join('')}</div></div>` : '') +
    `<details ${note ? 'open' : ''}><summary class="small">My rule for ${esc(c.title)}</summary><textarea data-note="${esc(k)}" maxlength="2000" aria-label="My rule for ${esc(c.title)}" placeholder="The rule, in your words">${esc(note)}</textarea></details></div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-why]'); if (!b) return;
  const a = P.attempts.find(x => x.id === b.dataset.aid); if (!a) return;
  if (a.why === b.dataset.why) delete a.why; else a.why = b.dataset.why; a.whyAt = Date.now(); saveProgress();
  $$('[data-why]', b.parentNode).forEach(x => { const on = x.dataset.why === a.why; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
});
document.addEventListener('input', e => { const k = e.target.dataset && e.target.dataset.note; if (!k) return; (P.notes = P.notes || {})[k] = {text: e.target.value, ts: Date.now()}; saveProgress(); });

/* ---------- mistakes ---------- */
let bbMF = {why: '', sec: ''};
function viewBBMistakes(m){
  crumbs([['Library', '#/'], [modTitle(m), '#/m/' + m.id], ['Blackbook', `#/m/${m.id}/bb`], ['Mistakes']]);
  const all = Object.values(latestByQ(attemptsFor(m))).filter(a => a.score < 1).map(a => { const c = chapOfA(m, a); return {a, c, q: c && c.questions.find(q => q.id === a.qid)}; }).filter(o => o.q && bbSec(o.c)).sort((x, y) => y.a.ts - x.a.ts);
  const inSec = all.filter(o => !bbMF.sec || bbSec(o.c) === bbMF.sec), n = k => inSec.filter(o => (o.a.why || 'none') === k).length;
  const L = inSec.filter(o => !bbMF.why || (o.a.why || 'none') === bbMF.why);
  const chip = (g, v, l) => `<button class="chip ${bbMF[g] === v ? 'on' : ''}" data-mf="${g}" data-v="${v}" aria-pressed="${bbMF[g] === v}">${l}</button>`;
  app().innerHTML = modHeader(m) + moduleTabs(m, 'practice') + bbNav(m, 'mistakes') + (all.length ? `<p class="muted">Every question you got wrong last time you saw it. Get it right and it leaves this list.</p>
    <div class="chips">${chip('sec', '', 'Both sections')}${chip('sec', 'rw', 'Reading and Writing')}${chip('sec', 'math', 'Math')}</div>
    <div class="chips" style="margin:10px 0 18px">${chip('why', '', `All · ${inSec.length}`)}${[...BB_WHY.map(x => x[0]), 'none'].filter(k => n(k) || bbMF.why === k).map(k => chip('why', k, `${bbWhyName(k)} · ${n(k)}`)).join('')}</div>
    ${L.length ? `<div class="row" style="margin-bottom:8px"><button class="btn pri" data-act="mdrill">Drill ${L.length > 20 ? '20 of these' : L.length === 1 ? 'this one' : `these ${L.length}`}</button></div>` : '<div class="empty">Nothing here with those filters.</div>'}
    ${L.slice(0, 100).map((o, i) => `<details class="log" data-i="${i}"><summary><span style="color:var(--bad)">○</span><span style="flex:1">${esc(qPlain(o.q).slice(0, 110))}</span><span class="small muted">${esc(o.c.title)} · ${o.a.why ? bbWhyName(o.a.why) + ' · ' : ''}${new Date(o.a.ts).toLocaleDateString()}</span></summary><div class="body"></div></details>`).join('')}${L.length > 100 ? `<p class="small muted">Showing the newest 100 of ${L.length}.</p>` : ''}`
    : '<div class="empty">No mistakes on file. Either you\'re a genius or you haven\'t started.</div>');
  $$('details.log', app()).forEach(d => d.addEventListener('toggle', () => { const o = L[+d.dataset.i], b = $('.body', d); if (d.open && !b.innerHTML) b.innerHTML = qReview(o.q, o.a) + bbMiss(m, o.c, o.q, o.a); }));
  app().onclick = e => {
    const f = e.target.closest('[data-mf]'); if (f) { bbMF[f.dataset.mf] = f.dataset.v; viewBBMistakes(m); const b = $(`[data-mf="${f.dataset.mf}"][data-v="${f.dataset.v}"]`); if (b) b.focus(); return; }
    if (e.target.closest('[data-act=mdrill]')) bbStart(m, shuffle(L.slice(0, 20)), 'mistakes');
  };
}

/* ---------- ten questions at the end of a lesson ---------- */
function bbTen(m, c, s){
  const base = {...bbCfgBase(), ch: [c.id], active: bbLoadCfg().active}, want = s.id.startsWith('hard') ? ['hard'] : s.id === 'start' ? ['easy', 'medium'] : base.lv;
  const first = bbSelect(bbPool(m, {...base, lv: want}), 10), have = new Set(first.map(o => o.q.id));
  return first.length === 10 ? first : [...first, ...bbSelect(bbPool(m, base).filter(o => !have.has(o.q.id)), 10 - first.length)];
}
function bbLessonEnd(m, c, s){
  if (!bbOn(m) || !bbSec(c) || !c.questions.length) return null;
  const n = Math.min(10, bbPool(m, {...bbCfgBase(), ch: [c.id], active: bbLoadCfg().active}).length); if (!n) return null;
  const d = document.createElement('section'); d.className = 'card bbnext bbten';
  d.innerHTML = `<div><div class="kick">Now prove it</div><h3>${n} question${n > 1 ? 's' : ''} on ${esc(c.title)}</h3><div class="small muted">${s.id.startsWith('hard') ? 'Hard ones first.' : s.id === 'start' ? 'Easy and medium first.' : 'A mix, unseen first.'} Reading it isn't knowing it.</div></div><button class="btn pri">Start ▸</button>`;
  $('button', d).onclick = () => { P.read[ck(m, c) + '/' + s.id] = P.read[ck(m, c) + '/' + s.id] || Date.now(); bbStart(m, shuffle(bbTen(m, c, s)), c.title); };
  return d;
}

/* ---------- Up next: the first thing on the list is the one to do ---------- */
function bbUpNext(m){
  const out = [], open = bbOpen(m), live = btLive(m), atts = attemptsFor(m), weak = bbRank(m), DAY = 864e5, go = h => () => { location.hash = `#/m/${m.id}/${h}`; };
  if (live) out.push({go: go('bb/test'), t: `Finish your test: ${btKind(live.rec.test.kind)}`, s: btWhere(live), b: 'Open'});
  if (open) out.push({go: () => bbResume(m, open), t: `Finish your drill: ${open.i} of ${open.items.length} done`, s: 'You left it halfway. It\'s right where you stopped.', b: 'Resume'});
  const due = itemsOf(m, dueList(atts).sort((a, b) => bbUrgent(a) - bbUrgent(b) || a.ts - b.ts));
  if (due.length) out.push({go: () => bbStart(m, shuffle(due.slice(0, 20)), 'review'), t: `Review ${Math.min(20, due.length)} question${due.length > 1 ? 's' : ''}`, s: `${due.length} due: wrong, shaky, or about to be forgotten.`, b: 'Start'});
  // a skill under 60% with a lesson you haven't read
  const gap = weak.find(w => w.k / w.n < .6 && w.c.submodules.some(s => !P.read[ck(m, w.c) + '/' + s.id]));
  if (gap) { const s = bbLesson(m, gap.c); out.push({go: go(`c/${gap.c.id}/${s.id}`), t: `Learn: ${gap.c.title}`, s: `You get ${pct(gap.k, gap.n)}% of these right. Next lesson: ${s.title}.`, b: 'Open'}); }
  const last = btTests(m).find(t => t.report);
  if (!live && atts.length >= 60 && (!last || Date.now() - last.rec.startedAt > 14 * DAY)) out.push({go: go('bb/test'), t: 'Take a test', s: last ? 'It\'s been two weeks since the last one.' : 'You\'ve done enough drills to see where you stand.', b: 'Pick one'});
  if (weak.length >= BB_WEAK) out.push({go: () => bbStart(m, bbWeakSet(m, 10).items, 'weakest skills'), t: 'Work on your weakest skills', s: weak.slice(0, BB_WEAK).map(s => s.c.title).join(', '), b: 'Start'});
  else out.push({go: () => bbStart(m, bbSelect(bbPool(m, bbCfgBase()), 20), 'random 20'), t: 'Do 20 random questions', s: 'Nobody knows your weak spots yet. Not even you. This finds them.', b: 'Start'});
  return out.slice(0, 3);
}

/* ---------- Stats: drills and tests apart, pacing, test history ---------- */
let bbSrc = 'drill';
const bbStatAtts = (m, atts) => !bbOn(m) || bbSrc === 'all' ? atts : atts.filter(a => (a.mode === 'test') === (bbSrc === 'test'));
const bbStatsTabs = m => !bbOn(m) ? '' : `<div class="chips bbsrc" style="margin-bottom:16px">${[['drill', 'Practice'], ['test', 'Tests'], ['all', 'Both']].map(([v, l]) => `<button class="chip ${bbSrc === v ? 'on' : ''}" data-src="${v}" aria-pressed="${bbSrc === v}">${l}</button>`).join('')}</div>`;
function bbStatsBody(m, cid, atts){
  if (!bbOn(m)) return '';
  let h = '';
  if (bbSrc !== 'drill' && !cid) {
    const T = btTests(m).filter(t => t.report && t.report.estimate), row = (t, e, lo, hi) => `<a class="hbar" href="#/m/${esc(m.id)}/bb/test/${esc(t.id)}"><span>${new Date(t.rec.startedAt).toLocaleDateString([], {dateStyle: 'medium'})}</span><div class="t bbrange"><i style="margin-left:${pct(e.low - lo, hi - lo)}%;width:${Math.max(1.5, 100 * (e.high - e.low) / (hi - lo))}%"></i></div><span class="small muted">${btRange(e)}</span></a>`;
    const sec = k => T.flatMap(t => t.report.estimate.sections.filter(e => e.section === k).map(e => row(t, e, 200, 800))).join(''), full = T.filter(t => t.report.estimate.total).map(t => row(t, t.report.estimate.total, 400, 1600)).join('');
    h += `<h2>Test history</h2>` + (T.length ? `<div class="card">${[['Full test, 400 to 1600', full], ['Reading and Writing, 200 to 800', sec('rw')], ['Math, 200 to 800', sec('math')]].filter(x => x[1]).map(([t, r]) => `<div class="bbh"><b>${t}</b>${r}</div>`).join('')}<p class="small muted">Estimated ranges, newest first. If two ranges overlap, you can't call it progress yet.</p></div>` : `<div class="empty">No scored tests yet. <a href="#/m/${esc(m.id)}/bb/test">Take a section or a full test</a>.</div>`);
  }
  // pacing: average time against what test day gives you
  const done = atts.filter(a => a.resp != null && a.timeMs > 0).map(a => ({a, c: chapOfA(m, a)})).filter(o => o.c && bbSec(o.c)); if (!done.length) return h;
  const avg = l => l.length ? l.reduce((s, o) => s + o.a.timeMs, 0) / l.length : 0, line = (name, l, pace) => { const t = avg(l), r = t / pace; return `<div class="hbar"><span>${name}</span><div class="t bbpace"><i style="width:${Math.min(100, r * 50)}%;background:${r > 1 ? 'var(--warn)' : 'var(--ok)'}"></i></div><span class="small muted">${fmtT(t)}${r > 1 ? ` · ${fmtT(t - pace)} over` : ''}</span></div>`; };
  const secs = [['rw', 'Reading and Writing'], ['math', 'Math']].map(([k, n]) => [k, n, done.filter(o => bbSec(o.c) === k)]).filter(x => x[2].length), by = {};
  done.forEach(o => (by[o.c.id] = by[o.c.id] || []).push(o));
  const slow = Object.values(by).filter(l => l.length >= BB_MIN).map(l => ({l, pace: BB_PACE[bbSec(l[0].c)]})).filter(x => avg(x.l) > x.pace).sort((x, y) => avg(y.l) / y.pace - avg(x.l) / x.pace).slice(0, 6);
  const R = done.filter(o => o.a.score >= 1), W = done.filter(o => o.a.score < 1);
  return h + `<h2>Pacing</h2><div class="card">${secs.map(([k, n, l]) => line(n, l, BB_PACE[k])).join('')}
    <p class="small muted">The middle of each bar is test pace: ${fmtT(BB_PACE.rw)} a question in Reading and Writing, ${fmtT(BB_PACE.math)} in Math.${R.length && W.length ? ` You spend ${fmtT(avg(R))} on the ones you get right and ${fmtT(avg(W))} on the ones you miss.` : ''}</p>
    ${slow.length ? `<b>Skills eating your clock</b>${slow.map(x => line(esc(x.l[0].c.title), x.l, x.pace)).join('')}` : ''}</div>`;
}
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-src]'); if (b && $('.bbsrc')) { bbSrc = b.dataset.src; route(); } });
