/* ---------- Blackbook test mode ----------
   A practice test runs in Blackbook's own test room, in a full-screen frame, so nothing from the app (theme, search,
   shortcuts) can reach it. This file picks the questions, saves every step in P.tests, and draws setup and results.
   P.tests[id] = {id, mid, rec, mods: {session id: record}, atts, report}. Answers join the shared history when the test ends. */
const BT_KINDS = [
  ['full', 'Full test', '98 questions, 2 h 14 min, plus a 10-minute break'],
  ['rw', 'Reading and Writing', '2 modules, 54 questions, 64 min'],
  ['math', 'Math', '2 modules, 44 questions, 70 min'],
  ['rw1', 'One Reading and Writing module', '27 questions, 32 min, no score'],
  ['math1', 'One Math module', '22 questions, 35 min, no score']];
const btKind = k => (BT_KINDS.find(x => x[0] === k) || [k, 'Test'])[1];
const btTests = m => Object.values(P.tests || {}).filter(t => (m._mids || [m.id]).includes(t.mid)).sort((a, b) => b.rec.startedAt - a.rec.startedAt);
const btLive = m => btTests(m).find(t => !t.report && t.rec.status !== 'abandoned');
const btRange = e => `${e.low} to ${e.high}`;

/* ---------- what the engine sees ---------- */
const btItems = m => bbSkills(m).filter(c => c.skill && c.domain).flatMap(c => c.questions.filter(q => q.uid && q.fmt === 'html' && (q.kind === 'mcq' ? (q.options || []).length === 4 : !!q.accepted)).map(q => ({c, q})));
const BT_D = {easy: 'E', medium: 'M', hard: 'H'};
const btFacet = ({c, q}, withActive) => ({id: q.id, source: 'digital', displayId: q.id.replace(/^cb-/, ''), section: bbSec(c), domainCode: c.domain, domain: (c.group || '').split(' · ').pop(), skillCode: c.skill, skill: c.title,
  difficulty: BT_D[q.level] || 'M', scoreBand: q.band || null, active: withActive || !q.active, stimulusHtml: null, stemHtml: '', rationaleHtml: '', updatedAt: 0,
  answer: q.kind === 'mcq' ? {kind: 'mcq', choices: ['', '', '', ''], correct: 'ABCD'[q.answer], keyOrigin: 'structured'} : {kind: 'spr', accepted: q.accepted}});
const btHtml = s => cleanHtml(s || '').replace(/class="mi"/g, 'class="math-img"')
  .replace(/\\\[([\s\S]+?)\\\]/g, (_, x) => `<span class="bb-math" data-display="block" data-latex="${x.replace(/"/g, '&quot;')}"></span>`)
  .replace(/\\\(([\s\S]+?)\\\)/g, (_, x) => `<span class="bb-math" data-latex="${x.replace(/"/g, '&quot;')}"></span>`);
function btQuestion(o){
  const f = btFacet(o, true), q = o.q; f.stimulusHtml = q.passage ? btHtml(q.passage) : null; f.stemHtml = btHtml(q.stem);
  if (q.kind === 'mcq') f.answer.choices = q.options.map(btHtml);
  return f;
}
/* a question is used up once you've answered it anywhere, or seen it in any test, finished or not */
function btStatus(m){
  const by = {}, get = id => by[id] || (by[id] = {questionId: id, seen: true, done: false, examShown: false, attempts: 0, lastResult: null, flagged: false});
  attemptsFor(m).forEach(a => { const s = get(a.qid); s.done = true; s.attempts++; });
  btTests(m).forEach(t => Object.values(t.mods).forEach(s => Object.entries(s.progress).forEach(([id, p]) => { if (p.visits > 0) get(id).examShown = true; })));
  return Object.values(by);
}

/* ---------- the room ---------- */
let btRoom = null;
function btClose(){ if (!btRoom) return; btRoom.remove(); btRoom = null; document.body.classList.remove('bt-open'); lock(false); }
async function btOpen(m, open){
  const src = JSON.parse($('#zb-bbroom').textContent), items = btItems(m), byId = new Map(items.map(o => [o.q.id, o]));
  const saved = open.testId && P.tests[open.testId], cfg = saved ? {active: saved.active} : {active: open.active};
  const facets = items.map(o => btFacet(o, cfg.active)), dz = await Dz.status();
  let tid = open.testId || null;
  btClose(); lock(true);
  const f = document.createElement('iframe'); f.id = 'bbroom'; f.title = 'Practice test';
  f.srcdoc = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Practice test</title></head><body><div id="root"></div></body></html>';
  const write = () => { Cloud.touch(); return writeProgress(); };
  const host = {
    open: open.testId ? {testId: open.testId} : {kind: open.kind, allowRepeats: !!open.repeats},
    facets: () => facets, question: id => byId.has(id) ? btQuestion(byId.get(id)) : undefined, status: () => btStatus(m),
    load: () => { const t = tid && P.tests[tid]; return t ? {sessions: [t.rec, ...Object.values(t.mods)], attempts: Object.values(t.atts || {})} : {sessions: [], attempts: []}; },
    save: (s, atts) => {
      s = JSON.parse(JSON.stringify(s)); P.tests = P.tests || {};
      if (s.test) { tid = s.id; const t = P.tests[s.id]; if (t) t.rec = s; else P.tests[s.id] = {id: s.id, mid: m._mids ? m._mids.find(id => (realMod(id) || {}).exam_mode) || m._mids[0] : m.id, active: !!cfg.active, rec: s, mods: {}, atts: {}}; }
      else { const t = P.tests[s.exam && s.exam.testId]; if (t) { t.mods[s.id] = s; atts.forEach(a => { t.atts[a.id] = JSON.parse(JSON.stringify(a)); }); } }
      return write(); },
    hasDesmos: dz !== 'none' || Gg.ok(), desmos: () => Dz.source(),
    calculator: (el, mode, saved) => { const c = Gg.make(mode === 'graphing' ? 'graph' : 'calc', el, {plain: true, state: saved}); return {getState: () => c.getState(), resize(){}, destroy: () => c.destroy()}; },   // no Desmos: the app's own calculator
    tools: {get: () => prefs.bbtools || {}, set: p => { prefs.bbtools = Object.assign({}, prefs.bbtools, JSON.parse(JSON.stringify(p))); savePrefs(); }},
    finished: r => { btFile(m, tid, JSON.parse(JSON.stringify(r, (k, v) => k === 'question' ? null : v))); write(); btClose(); const h = `#/m/${m.id}/bb/test/${tid}`; if (location.hash === h) route(); else location.hash = h; },
    leave: () => { btClose(); route(); }
  };
  f.onload = () => { const w = f.contentWindow, d = f.contentDocument; w.BBHOST = host; w.katex = window.katex;
    if (!w.crypto.randomUUID) w.crypto.randomUUID = () => uid() + '-' + uid();
    [$('#zb-katexcss').textContent, src.css].forEach(t => { const s = d.createElement('style'); s.textContent = t; d.head.appendChild(s); });
    const s = d.createElement('script'); s.textContent = src.js; d.body.appendChild(s); w.focus(); };
  document.body.appendChild(f); document.body.classList.add('bt-open'); btRoom = f;
}
addEventListener('hashchange', btClose);

/* the finished test joins the shared history, so lessons and reviews know about it */
function btFile(m, tid, report){
  const t = P.tests[tid]; if (!t || t.report) return;
  t.report = report; delete t.atts;
  const at = new Map(btItems(m).map(o => [o.q.id, o])), have = new Set(P.attempts.map(a => a.id)), out = [];
  report.sections.forEach(s => s.modules.forEach(mod => mod.report.items.forEach(it => {
    const o = at.get(it.questionId), id = `t-${tid}-${it.questionId}`, p = t.mods[mod.report.sessionId].progress[it.questionId];
    if (!o || have.has(id) || !p || !p.visits) return;   // never reached: not an answer
    const {c, q} = o, slow = slowFor(q, q.kind);
    out.push({id, mid: c._mid || m.id, cid: c._cid || c.id, qid: q.id, sid: tid, ts: mod.report.finishedAt || Date.now(), kind: q.kind, mode: 'test', slowMs: slow, timeMs: it.activeMs, firstMs: it.firstVisitMs || it.activeMs, changes: it.changes, conf: 'test',
      score: it.correct ? 1 : 0, resp: it.response == null ? null : q.kind === 'mcq' ? 'ABCD'.indexOf(it.response) : it.response, hesitant: it.changes > 0 || it.activeMs > slow});
  })));
  P.attempts.push(...out);
  P.sessions.push({id: tid, mid: t.mid, ts: t.rec.startedAt, end: t.rec.finishedAt, qids: out.map(a => a.qid), n: out.length, label: btKind(t.rec.test.kind), mode: 'test'});
}

/* ---------- setup and past tests ---------- */
function btWhere(t){
  const x = t.rec.test, step = x.steps[x.stepIndex]; if (!step) return 'Ready to score';
  if (step.type === 'break') return 'On the break';
  const slot = x.slots[step.key], s = slot && slot.sessionId && t.mods[slot.sessionId], name = (step.key.startsWith('rw') ? 'Reading and Writing' : 'Math') + ', module ' + step.key.slice(-1);
  if (!s || !s.exam) return name + ', not started';
  const e = s.exam.timer, left = e.pausedRemainingMs != null ? e.pausedRemainingMs : e.deadlineAt - Date.now();
  return left > 0 ? `${name}, ${Math.ceil(left / 60000)} min left${e.pausedRemainingMs != null ? ' (paused)' : ' and counting'}` : name + ', time ran out';
}
function viewBBTest(m){
  crumbs([['Library', '#/'], [modTitle(m), '#/m/' + m.id], ['Blackbook', `#/m/${m.id}/bb`], ['Test']]);
  const live = btLive(m), done = btTests(m).filter(t => t.report), items = btItems(m), status = btStatus(m);
  if (!items.length && !btTests(m).length && !m.chapters.some(c => c.questions.some(bankQ))) return viewBBBare(m, 'test');   // the lessons' own questions are for drills; tests need a bank
  let kind = prefs.bbkind || 'full', act = false, rep = false;
  app().innerHTML = modHeader(m) + moduleTabs(m, 'practice') + bbNav(m, 'test') +
    (live ? `<section class="card bbnext"><div><div class="kick">Unfinished</div><h3>${esc(btKind(live.rec.test.kind))}</h3><div class="small muted">${esc(btWhere(live))}</div></div><button class="btn ghost" data-act="btdrop">Discard</button><button class="btn pri" data-act="btgo">Continue ▸</button></section>` : '') +
    `<div class="bbcols"><section><h2>Take a test</h2><div class="form" id="btform"></div></section>
    <section><h2>Past tests</h2>${done.length ? `<div class="bbpast">${done.map(t => `<a class="card" href="#/m/${m.id}/bb/test/${esc(t.id)}"><b>${esc(btKind(t.rec.test.kind))}</b><span class="spacer"></span><span>${btHead(t.report)}</span><span class="small muted" style="flex-basis:100%">${new Date(t.rec.startedAt).toLocaleString([], {dateStyle: 'medium', timeStyle: 'short'})}</span></a>`).join('')}</div>` : '<div class="empty">None yet. Your first one is a baseline, not a verdict.</div>'}</section></div>`;
  const draw = () => {
    const r = BBEngine.check(items.map(o => btFacet(o, act)), status, [kind]), k = r.kinds[kind], ok = k.allUnseen || (rep && k.allPossible), left = r.left[kind.replace('1', '')] ;
    $('#btform').innerHTML = `<div class="bbq">${BT_KINDS.map(([v, t, s]) => `<button class="card ${v === kind ? 'on' : ''}" data-k="${v}" aria-pressed="${v === kind}"><b>${t}</b><span class="small muted">${s}</span></button>`).join('')}</div>
      <p class="small muted">${kind.endsWith('1') ? 'One module on its own, with the real timing. Good for a short sitting.' : 'Module 2 gets harder or easier depending on how module 1 goes, like the real thing.'} The clock keeps running if you leave, and the module is handed in when it hits zero. Answers show only at the end.</p>
      <label class="toggle"><input type="checkbox" id="btact" ${act ? 'checked' : ''}><span><b>Include questions from the official Bluebook tests</b><small>Leave this off so the real practice tests stay unspoiled.</small></span></label>
      ${k.allUnseen && !rep ? '' : `<label class="toggle"><input type="checkbox" id="btrep" ${rep ? 'checked' : ''}><span><b>Allow questions you've already done</b><small>You've run low on unseen ones for this. Repeats make the score look better than it is.</small></span></label>`}
      <div class="row"><button class="btn pri" data-act="btstart" ${ok && !live ? '' : 'disabled'}>▶ Start</button><span class="small muted">${live ? 'Finish or discard the one above first.' : left ? `Enough unseen questions for about ${left}${r.left.capped && left >= 50 ? '+' : ''} more ${kind === 'full' ? 'full test' : kind.startsWith('rw') ? 'Reading and Writing section' : 'Math section'}${left === 1 ? '' : 's'}.` : ok ? '' : 'Not enough unseen questions left for this one.'}</span></div>`;
  };
  draw();
  app().onchange = e => { if (e.target.id === 'btact') { act = e.target.checked; draw(); } if (e.target.id === 'btrep') { rep = e.target.checked; draw(); } };
  app().onclick = e => {
    const k = e.target.closest('[data-k]'); if (k) { kind = prefs.bbkind = k.dataset.k; savePrefs(); draw(); const b = $(`[data-k="${kind}"]`); if (b) b.focus(); return; }
    if (e.target.closest('[data-act=btstart]')) return btOpen(m, {kind, active: act, repeats: rep});
    if (e.target.closest('[data-act=btgo]')) return btOpen(m, {testId: live.id});
    if (e.target.closest('[data-act=btdrop]') && confirm('Discard this test? You won\'t get a score, and its questions won\'t come back in later tests.')) {
      live.rec.status = 'abandoned'; live.rec.lastActivityAt = Date.now(); delete live.atts; saveProgress(); viewBBTest(m); }
  };
}
const btSum = (r, k) => r.sections.reduce((n, s) => n + s.modules.reduce((x, y) => x + y[k], 0), 0);
const btHead = r => r.estimate ? btRange(r.estimate.total || r.estimate.sections[0]) : `${btSum(r, 'correct')} / ${btSum(r, 'total')}`;

/* ---------- results ---------- */
function viewBBReport(m, tid){
  const t = (P.tests || {})[tid]; if (!t || !t.report) { location.hash = `#/m/${m.id}/bb/test`; return; }
  const r = t.report, e = r.estimate, at = new Map(btItems(m).map(o => [o.q.id, o])), clockT = ms => Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0');
  crumbs([['Library', '#/'], [modTitle(m), '#/m/' + m.id], ['Blackbook', `#/m/${m.id}/bb`], ['Test', `#/m/${m.id}/bb/test`], ['Results']]);
  const stat = (k, v, s) => `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div>${s ? `<div class="small muted">${s}</div>` : ''}</div>`;
  const SEC = {rw: 'Reading and Writing', math: 'Math'}, route = s => s.routing && s.modules.length > 1 ? `${s.routing.route} module 2` : '';
  const bars = rows => rows.map(x => `<div class="hbar"><span>${esc(x.label)}</span><div class="t"><i style="width:${pct(x.correct, x.total)}%;background:var(--acc)"></i></div><span class="small muted">${x.correct} / ${x.total}</span></div>`).join('');
  let h = modHeader(m) + moduleTabs(m, 'practice') + bbNav(m, 'test') + `<h1>${esc(btKind(r.kind))}</h1><p class="muted">${new Date(r.startedAt).toLocaleString([], {dateStyle: 'long', timeStyle: 'short'})}${r.paused ? ' · paused along the way' : ''}${r.containsRepeats ? ' · contains repeats' : ''}</p><div class="stats">` +
    (e && e.total ? stat('Estimated score', btRange(e.total), 'out of 1600') : '') + (e ? e.sections.map(s => stat(SEC[s.section] + (e.total ? '' : ', estimated'), btRange(s), 'out of 800')).join('') : '') +
    stat('Correct', `${btSum(r, 'correct')} / ${btSum(r, 'total')}`) + '</div>' +
    (e ? '<p class="small muted">This is an estimate, not a College Board score. The real conversion isn\'t public, so read the range and ignore the edges.</p>' : '<p class="small muted">One module alone can\'t give a score. Take a whole section for that.</p>');
  r.sections.forEach(s => {
    h += `<h2>${SEC[s.section]}</h2><table class="tbl"><tr><th>Module</th><th>Correct</th><th>Time used</th><th>Handed in</th></tr>${s.modules.map(x => `<tr><td>Module ${x.moduleNumber}${x.tier === 'routing' ? '' : ` (${x.tier})`}</td><td>${x.correct} / ${x.total}</td><td>${clockT(x.timeUsedMs)} of ${clockT(x.timeLimitMs)}</td><td>${x.submittedBy === 'timer' ? 'by the clock' : 'by you'}</td></tr>`).join('')}</table>
      ${route(s) ? `<p class="small muted">Module 1 sent you to the ${route(s)}.${s.estimate && s.estimate.capped ? ' That route limits how high the estimate can go; the real effect isn\'t published.' : ''}</p>` : ''}
      <div class="bbcols"><div class="card"><b>By topic</b>${bars(s.byDomain)}</div><div class="card"><b>By skill, weakest first</b>${bars(s.bySkill)}</div></div>`;
    s.modules.forEach(x => { h += `<h3>Module ${x.moduleNumber}, question by question</h3>` + x.report.items.map(it => { const o = at.get(it.questionId);
      const icon = it.correct ? '<span style="color:var(--ok)">●</span>' : it.response == null ? '<span style="color:var(--muted)">–</span>' : '<span style="color:var(--bad)">○</span>';
      return `<details class="log" ${it.correct ? 'data-ok="1"' : ''} data-q="${esc(it.questionId)}" data-r="${esc(it.response == null ? '' : it.response)}"><summary>${icon}<span style="flex:1">${it.index + 1}. ${o ? esc(qPlain(o.q).slice(0, 110)) : 'No longer in this module'}</span><span class="small muted">${it.flagged ? '⚑ ' : ''}${it.response == null ? 'blank · ' : ''}${fmtT(it.activeMs)}</span></summary><div class="body"></div></details>`; }).join(''); });
  });
  const miss = r.sections.flatMap(s => s.modules.flatMap(x => x.report.items.filter(it => !it.correct).map(it => at.get(it.questionId)))).filter(Boolean);
  h += relearn(m, P.attempts.filter(a => a.sid === tid)) + `<div class="row" style="margin-top:20px">${miss.length ? `<button class="btn pri" data-act="redo">Drill the ${miss.length} you missed</button>` : ''}<a class="btn" href="#/m/${m.id}/bb/test">Back to tests</a></div>`;
  app().innerHTML = h;
  $$('details.log', app()).forEach(d => d.addEventListener('toggle', () => { const o = at.get(d.dataset.q), b = $('.body', d); if (!d.open || b.innerHTML || !o) return; b.innerHTML = qReview(o.q, {resp: d.dataset.r === '' ? null : o.q.kind === 'mcq' ? 'ABCD'.indexOf(d.dataset.r) : d.dataset.r}) + (d.dataset.ok ? '' : bbMiss(m, o.c, o.q, P.attempts.find(a => a.id === `t-${tid}-${o.q.id}`))); }));
  app().onclick = ev => { if (ev.target.closest('[data-act=redo]')) bbStart(m, miss, 'test misses'); };
}
