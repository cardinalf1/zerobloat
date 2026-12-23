/* ================= Blackbook: SAT practice inside zeroBloat =================
   Any subject whose module says "exam_mode": "digital-sat" gets a Blackbook tab in place of Practice: a drill
   builder, quick sets, past drills, rules notes and .blackbook import. Lessons and drills share one history (P).
   No question ships here; they all come from the module. Ported from github.com/cardinalf1/blackbook (same author). */
const BB_COUNTS = [5, 10, 20, 30];
const BB_PACE = {rw: 32 * 60000 / 27, math: 35 * 60000 / 22};   // test-day time per question
const BB_WEAK = 4, BB_MIN = 3;                                   // skills in a weakest-skills set; answers a skill needs before it's ranked
const bbOn = m => !!m && m.exam_mode === 'digital-sat';
const bbSec = c => /^math\b/i.test(c.group || '') ? 'math' : /^reading/i.test(c.group || '') ? 'rw' : null;
const bbSkills = m => m.chapters.filter(c => c.questions.length && bbSec(c));
const bbCfgBase = () => ({sec: 'all', ch: [], lv: ['easy', 'medium', 'hard'], n: 10, which: 'new', end: false, timed: false, active: false});
let bbCfg = null;
const bbLoadCfg = () => bbCfg || (bbCfg = Object.assign(bbCfgBase(), prefs.bb || {}));
function bbSaveCfg(){ prefs.bb = bbCfg; savePrefs(); }

/* ---------- what a drill can draw from ---------- */
function bbPool(m, cfg){
  const lat = latestByQ(attemptsFor(m)), out = [];
  bbSkills(m).forEach(c => {
    if (cfg.sec !== 'all' && bbSec(c) !== cfg.sec) return;
    if (cfg.ch.length && !cfg.ch.includes(c.id)) return;
    c.questions.forEach(q => {
      if (q.active && !cfg.active) return;
      if (q.level && !cfg.lv.includes(q.level)) return;
      const a = lat[q.id];
      if (cfg.which === 'weak' && !(a && (a.score < 1 || a.hesitant))) return;
      if (cfg.which === 'flag' && !P.flags[aKey(c._mid || m.id, q.id)]) return;
      out.push({c, q, a});
    });
  });
  return out;
}
/* never tried first, then the ones you got wrong (oldest first), then the ones you got right (oldest first) */
function bbSelect(pool, n){
  const age = l => l.sort((x, y) => x.a.ts - y.a.ts), s = shuffle(pool);
  return [...s.filter(o => !o.a), ...age(s.filter(o => o.a && o.a.score < 1)), ...age(s.filter(o => o.a && o.a.score >= 1))].slice(0, n);
}
/* skills by how badly they need work: the low end of a Wilson interval, so two lucky answers don't look like mastery */
function bbRank(m){
  const by = {}; Object.values(latestByQ(attemptsFor(m))).forEach(a => { const c = chapOfA(m, a); if (c && bbSec(c)) (by[c.id] = by[c.id] || {c, n: 0, k: 0}).n++, by[c.id].k += a.score; });
  const low = (k, n) => { const z = 1.28, p = k / n; return (p + z * z / (2 * n) - z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / (1 + z * z / n); };
  return Object.values(by).filter(s => s.n >= BB_MIN).map(s => ({...s, low: low(s.k, s.n)})).sort((a, b) => a.low - b.low);
}
/* a few questions from each skill in turn, so the weakest one can't eat the whole set */
function bbWeakSet(m, n){
  const cfg = {...bbCfgBase(), active: bbLoadCfg().active}, sk = bbRank(m).slice(0, BB_WEAK);
  const lists = sk.map(s => bbSelect(bbPool(m, {...cfg, ch: [s.c.id]}), n)), out = [];
  for (let i = 0; out.length < n && lists.some(l => i < l.length); i++) lists.forEach(l => { if (l[i] && out.length < n) out.push(l[i]); });
  return {skills: sk, items: shuffle(out)};
}
/* wrong or shaky answers come back at once; clean ones after 1, 2.5, 6 days and so on */
function dueList(atts, now = Date.now()){
  const byQ = {}, DAY = 864e5, due = []; atts.forEach(a => (byQ[a.qid] = byQ[a.qid] || []).push(a));
  Object.values(byQ).forEach(list => { list.sort((a, b) => a.ts - b.ts); const L = list[list.length - 1]; let streak = 0;
    for (let i = list.length - 1; i >= 0 && list[i].score >= 1 && !list[i].hesitant; i--) streak++;
    const slowish = L.score >= 1 && L.kind === 'mcq' && L.timeMs > 6000;   // right but over 6 s: comes back at half the interval
    const next = streak ? L.ts + DAY * Math.pow(2.5, streak - 1) * (slowish ? 0.5 : 1) : L.ts; if (next <= now) due.push(L); });
  return due;
}
const itemsOf = (m, atts) => atts.map(a => { const c = chapOfA(m, a); return {c, q: c && c.questions.find(x => x.id === a.qid)}; }).filter(o => o.q);

/* ---------- starting and resuming ---------- */
function bbStart(m, items, label, o = {}){
  if (!items.length) return toast('No questions match that. Loosen a filter.');
  bbCloseOpen();
  const limitMs = o.timed ? items.reduce((s, x) => s + BB_PACE[bbSec(x.c)], 0) : 0;
  runSession(m, items, label, {drill: true, end: !!o.end, limitMs});
}
/* the drill you walked out of, if its questions are still here */
function bbOpen(m){
  const o = P.open; if (!o || !(m._mids || [m.id]).some(id => id === o.refs[0]?.[0])) return null;
  const items = o.refs.map(([mid, cid, qid]) => { const c = chapOfA(m, {mid, cid}); return {c, q: c && c.questions.find(q => q.id === qid)}; });
  return items.every(x => x.q) ? {...o, items} : null;
}
/* starting something new files the unfinished drill under Past drills */
function bbCloseOpen(){
  const o = P.open; if (!o) return; delete P.open;
  const a = P.attempts.filter(x => x.sid === o.sid);
  if (a.length && !P.sessions.some(s => s.id === o.sid)) P.sessions.push({id: o.sid, mid: o.refs[0][0], ts: o.ts, end: a[a.length - 1].ts, qids: a.map(x => x.qid), n: a.length, label: o.label + ' (unfinished)'});
  saveProgress();
}
const bbResume = (m, o) => runSession(m, o.items, o.label, {...o.opts, resume: o});

/* ---------- the tab ---------- */
function bbNav(m, on){
  return `<div class="bbnav chips">${[['', 'Drill'], ['test', 'Test'], ['mistakes', 'Mistakes'], ['past', 'Past drills'], ['notes', 'My rules notes']].map(([k, n]) => `<a class="chip ${on === k ? 'on' : ''}" href="#/m/${esc(m.id)}/bb${k ? '/' + k : ''}">${n}</a>`).join('')}<span class="spacer"></span><button class="btn sm ghost" data-act="import">Add a bank or .blackbook file</button></div>`;
}
const bbUrgent = a => a.score < 1 ? 0 : a.hesitant ? 1 : 2;   // wrong first, then shaky, then clean ones about to fade
function viewBB(m, cid){
  crumbs([['Library', '#/'], [modTitle(m), '#/m/' + m.id], ['Blackbook']]);
  const cfg = bbLoadCfg();
  if (cid && chapById(m, cid) && bbSec(chapById(m, cid))) { cfg.ch = [cid]; cfg.sec = bbSec(chapById(m, cid)); }
  cfg.ch = cfg.ch.filter(id => chapById(m, id));
  const [next, ...also] = bbUpNext(m), weak = bbRank(m), seen = latestByQ(attemptsFor(m));
  const all = bbSkills(m).flatMap(c => c.questions), act = all.filter(q => q.active).length;
  const chip = (g, v, l, on) => `<button class="chip ${on ? 'on' : ''}" data-g="${g}" data-v="${esc(v)}" aria-pressed="${!!on}">${l}</button>`;
  const f = (n, inner) => `<div class="f"><span>${n}</span><div class="chips">${inner}</div></div>`;
  const quick = [['weak', 'Weakest skills', weak.length ? weak.slice(0, BB_WEAK).map(s => s.c.title).join(', ') : `Unlocks after ${BB_MIN} answers in a skill`, !weak.length],
    ['mathhard', 'Math, hard only', '15 questions at test pace'], ['rwhard', 'Reading and Writing, hard only', '15 questions at test pace'], ['grammar', 'Grammar, zero misses', '10 questions, every difficulty'], ['rand', '20 random', 'Everything, shuffled']];
  const draw = () => {
    const pool = bbPool(m, cfg), n = Math.min(cfg.n, pool.length), fresh = pool.filter(o => !o.a).length;
    const groups = chapGroups({chapters: bbSkills(m).filter(c => cfg.sec === 'all' || bbSec(c) === cfg.sec)});
    $('#bbform').innerHTML = f('Section', [['all', 'Both'], ['rw', 'Reading and Writing'], ['math', 'Math']].map(([v, l]) => chip('sec', v, l, cfg.sec === v)).join('')) +
      `<details class="bbsk" ${cfg.ch.length || $('.bbsk')?.open ? 'open' : ''}><summary>Skills <b>${cfg.ch.length ? cfg.ch.length + ' picked' : 'all of them'}</b></summary><div class="chips">${chip('ch', '*', 'All', !cfg.ch.length)}${groups.map(g => `<span class="cg">${esc(g.name)}</span>` + g.list.map(([c]) => chip('ch', c.id, esc(c.title), cfg.ch.includes(c.id))).join('')).join('')}</div></details>` +
      f('Difficulty', LEVELS.map(([v, l]) => chip('lv', v, l, cfg.lv.includes(v))).join('')) +
      f('Which ones', [['new', 'New first'], ['weak', 'Wrong or shaky last time'], ['flag', 'Flagged']].map(([v, l]) => chip('which', v, l, cfg.which === v)).join('')) +
      f('How many', BB_COUNTS.map(v => chip('n', v, v, cfg.n === v)).join('')) +
      f('Show answers', [['0', 'After each question'], ['1', 'At the end']].map(([v, l]) => chip('end', v, l, cfg.end === (v === '1'))).join('')) +
      f('Timer', [['0', 'Off'], ['1', 'Test pace']].map(([v, l]) => chip('timed', v, l, cfg.timed === (v === '1'))).join('')) +
      (act ? `<label class="toggle"><input type="checkbox" id="bbact" ${cfg.active ? 'checked' : ''}><span><b>Include questions from the official Bluebook tests</b><small>${act.toLocaleString()} questions here also show up in the full-length Bluebook practice tests. Leave this off so those tests stay unspoiled.</small></span></label>` : '') +
      `<div class="row"><button class="btn pri" data-act="bbgo" ${n ? '' : 'disabled'}>▶ Start ${n} question${n === 1 ? '' : 's'}</button><span class="small muted">${pool.length.toLocaleString()} match, ${fresh.toLocaleString()} you've never seen</span></div>`;
  };
  app().innerHTML = modHeader(m) + moduleTabs(m, 'practice') + bbNav(m, '') +
    `<section class="card bbnext"><div><div class="kick">Up next</div><h3>${esc(next.t)}</h3><div class="small muted">${esc(next.s)}</div></div><button class="btn pri" data-act="bbnext">${next.b} ▸</button></section>
    ${also.length ? `<div class="chips bbalso"><span class="small muted">Or:</span>${also.map((x, i) => `<button class="chip" data-also="${i}" title="${esc(x.s)}">${esc(x.t)}</button>`).join('')}</div>` : ''}
    <div class="bbcols"><section><h2>Build a drill</h2><div class="form" id="bbform"></div></section>
    <section><h2>Quick sets</h2><div class="bbq">${quick.map(([k, t, s, off]) => `<button class="card" data-q="${k}" ${off ? 'disabled' : ''}><b>${esc(t)}</b><span class="small muted">${esc(s)}</span></button>`).join('')}</div>
    <p class="small muted">${Object.keys(seen).length.toLocaleString()} of ${all.length.toLocaleString()} questions tried so far.</p></section></div>`;
  draw();
  app().onchange = e => { if (e.target.id === 'bbact') { cfg.active = e.target.checked; bbSaveCfg(); draw(); } };
  app().onclick = e => {
    const c = e.target.closest('[data-g]');
    if (c) { const g = c.dataset.g, v = c.dataset.v, flip = (l, x) => l.includes(x) ? l.filter(y => y !== x) : [...l, x];
      if (g === 'sec') { cfg.sec = v; cfg.ch = cfg.ch.filter(id => v === 'all' || bbSec(chapById(m, id)) === v); }
      if (g === 'ch') cfg.ch = v === '*' ? [] : flip(cfg.ch, v);
      if (g === 'lv') { cfg.lv = flip(cfg.lv, v); if (!cfg.lv.length) cfg.lv = [v]; }
      if (g === 'n') cfg.n = +v; if (g === 'which') cfg.which = v; if (g === 'end') cfg.end = v === '1'; if (g === 'timed') cfg.timed = v === '1';
      bbSaveCfg(); draw(); const again = $(`[data-g="${g}"][data-v="${CSS.escape(v)}"]`); if (again) again.focus(); return; }
    if (e.target.closest('[data-act=bbnext]')) return next.go();
    const al = e.target.closest('[data-also]'); if (al) return also[+al.dataset.also].go();
    if (e.target.closest('[data-act=bbgo]')) return bbStart(m, shuffle(bbSelect(bbPool(m, cfg), cfg.n)), cfg.ch.length === 1 ? chapById(m, cfg.ch[0]).title : 'drill', cfg);
    const q = e.target.closest('[data-q]'); if (!q || q.disabled) return;
    const base = {...bbCfgBase(), active: cfg.active}, k = q.dataset.q;
    if (k === 'weak') return bbStart(m, bbWeakSet(m, 10).items, 'weakest skills');
    if (k === 'mathhard') return bbStart(m, bbSelect(bbPool(m, {...base, sec: 'math', lv: ['hard']}), 15), 'hard math', {timed: true});
    if (k === 'rwhard') return bbStart(m, bbSelect(bbPool(m, {...base, sec: 'rw', lv: ['hard']}), 15), 'hard reading and writing', {timed: true});
    if (k === 'grammar') return bbStart(m, bbSelect(bbPool(m, {...base, ch: bbSkills(m).filter(c => c.domain === 'SEC').map(c => c.id)}), 10), 'grammar');
    if (k === 'rand') return bbStart(m, bbSelect(bbPool(m, base), 20), 'random 20');
  };
}
function viewBBPast(m){
  crumbs([['Library', '#/'], [modTitle(m), '#/m/' + m.id], ['Blackbook', `#/m/${m.id}/bb`], ['Past drills']]);
  const bySid = {}; attemptsFor(m).forEach(a => (bySid[a.sid] = bySid[a.sid] || []).push(a));
  const L = P.sessions.filter(s => bySid[s.id] && s.mode !== 'test').sort((a, b) => b.ts - a.ts);
  app().innerHTML = modHeader(m) + moduleTabs(m, 'practice') + bbNav(m, 'past') + (L.length ? `<div class="bbpast">${L.map(s => { const x = summarise(bySid[s.id]);
    return `<button class="card" data-sid="${esc(s.id)}"><b>${new Date(s.ts).toLocaleString([], {dateStyle: 'medium', timeStyle: 'short'})}</b><span class="muted">${esc(s.label || 'practice')}</span><span class="spacer"></span><span>${+x.score.toFixed(1)} / ${x.n}</span><span class="small muted">${pct(x.score, x.n)}% · ${fmtT(x.avg)} each</span></button>`; }).join('')}</div>`
    : '<div class="empty">No drills yet. The page is as empty as your excuses.</div>');
  app().onclick = e => { const b = e.target.closest('[data-sid]'); if (b) { showResults(m, bySid[b.dataset.sid], P.sessions.find(s => s.id === b.dataset.sid)); window.scrollTo(0, 0); } };
}
/* one short note per skill: the rule you keep forgetting, in your own words */
function viewBBNotes(m){
  crumbs([['Library', '#/'], [modTitle(m), '#/m/' + m.id], ['Blackbook', `#/m/${m.id}/bb`], ['My rules notes']]);
  const N = P.notes = P.notes || {}, sk = m.chapters.filter(c => c.skill && bbSec(c)), has = sk.filter(c => N[ck(m, c)]?.text), rest = sk.filter(c => !N[ck(m, c)]?.text);
  const row = c => `<div class="card block bbnote"><label for="nt-${esc(c.id)}"><b>${esc(c.title)}</b></label><a class="small" href="#/m/${m.id}/c/${c.id}">Open the lesson</a><textarea id="nt-${esc(c.id)}" data-nc="${esc(c.id)}" maxlength="2000" placeholder="The rule, in your words">${esc(N[ck(m, c)]?.text || '')}</textarea></div>`;
  app().innerHTML = modHeader(m) + moduleTabs(m, 'practice') + bbNav(m, 'notes') + `<p class="muted">Write the rule you keep breaking. Saved as you type.</p>${has.map(row).join('')}
    <details class="about" ${has.length ? '' : 'open'}><summary>Add a note for another skill</summary>${rest.map(row).join('')}</details>`;
  app().oninput = e => { const id = e.target.dataset.nc; if (!id) return; N[ck(m, chapById(m, id))] = {text: e.target.value, ts: Date.now()}; saveProgress(); };
}
function viewBlackbook(m, sub, arg){ if (!bbHasQ(m) && sub !== 'notes') return viewBBBare(m, ['test', 'mistakes', 'past'].includes(sub) ? sub : ''); return sub === 'test' ? (arg ? viewBBReport(m, arg) : viewBBTest(m)) : sub === 'mistakes' ? viewBBMistakes(m) : sub === 'past' ? viewBBPast(m) : sub === 'notes' ? viewBBNotes(m) : viewBB(m, sub === 'drill' ? arg : null); }

/* ---------- the reference sheet (Math) ---------- */
function refPage(pb){
  const S = (body, vb = '0 0 120 84') => `<svg viewBox="${vb}" aria-hidden="true">${body}</svg>`, t = (x, y, s) => `<text x="${x}" y="${y}">${s}</text>`, d = 'stroke-dasharray="3 3"';
  const F = [
    ['Circle', S(`<circle cx="60" cy="42" r="30"/><path d="M60 42h30" ${d}/>` + t(72, 37, 'r')), '$A = \\pi r^2$', '$C = 2\\pi r$'],
    ['Rectangle', S('<path d="M22 18h76v42H22z"/>' + t(57, 76, 'ℓ') + t(104, 43, 'w')), '$A = \\ell w$'],
    ['Triangle', S(`<path d="M18 64h84L48 16z"/><path d="M48 16v48" ${d}/>` + t(53, 46, 'h') + t(57, 79, 'b')), '$A = \\frac{1}{2}bh$'],
    ['Right triangle', S('<path d="M28 16v48h68z"/><path d="M28 56h8v8"/>' + t(16, 44, 'a') + t(58, 79, 'b') + t(66, 36, 'c')), '$c^2 = a^2 + b^2$'],
    ['30° 60° 90°', S('<path d="M14 64h82V18z"/><path d="M88 64v-8h8"/>' + t(101, 45, 'x') + t(42, 79, 'x√3') + t(38, 36, '2x') + t(48, 61, '30°') + t(84, 40, '60°')), 'Sides $x,\\ x\\sqrt{3},\\ 2x$'],
    ['45° 45° 90°', S('<path d="M34 14v50h50z"/><path d="M34 56h8v8"/>' + t(22, 44, 's') + t(56, 79, 's') + t(76, 36, 's√2') + t(56, 61, '45°')), 'Sides $s,\\ s,\\ s\\sqrt{2}$'],
    ['Box', S(`<path d="M20 30h58v36H20zM20 30l18-16h58L78 30M96 14v36L78 66"/><path d="M20 66l18-16h58M38 50V14" ${d}/>` + t(46, 80, 'ℓ') + t(92, 66, 'w') + t(9, 52, 'h')), '$V = \\ell wh$'],
    ['Cylinder', S(`<ellipse cx="60" cy="18" rx="28" ry="8"/><path d="M32 18v46a28 8 0 0 0 56 0V18"/><path d="M60 18h28M32 64a28 8 0 0 1 56 0" ${d}/>` + t(76, 31, 'r') + t(94, 45, 'h')), '$V = \\pi r^2 h$'],
    ['Sphere', S(`<circle cx="60" cy="42" r="30"/><path d="M30 42a30 9 0 0 0 60 0"/><path d="M30 42a30 9 0 0 1 60 0M60 42h30" ${d}/>` + t(72, 38, 'r')), '$V = \\frac{4}{3}\\pi r^3$'],
    ['Cone', S(`<path d="M32 64L60 10l28 54a28 8 0 0 1-56 0"/><path d="M60 10v54h28M32 64a28 8 0 0 1 56 0" ${d}/>` + t(50, 46, 'h') + t(70, 61, 'r')), '$V = \\frac{1}{3}\\pi r^2 h$'],
    ['Pyramid', S(`<path d="M18 60l28 12 52-14L58 10zM58 10L46 72"/><path d="M18 60l52-14 28 12M58 10l12 36M58 10v49" ${d}/>` + t(76, 77, 'ℓ') + t(24, 77, 'w') + t(61, 40, 'h')), '$V = \\frac{1}{3}\\ell wh$']];
  pb.innerHTML = `<h2 class="pt">Reference</h2><div class="refg">${F.map(([n, svg, ...x]) => `<figure>${svg}<figcaption><span class="small muted">${n}</span>${x.map(y => `<div>${mdi(y)}</div>`).join('')}</figcaption></figure>`).join('')}</div>
    <ul><li>A circle has 360 degrees of arc.</li><li>A circle has ${mdi('$2\\pi$')} radians of arc.</li><li>The angles of a triangle add to 180 degrees.</li></ul>`;
}

/* ---------- .blackbook files ---------- */
/* reads the files of a zip we can hold in memory; enough for Blackbook's own saves (stored or deflated, no encryption) */
async function unzipSome(buf, want){
  const u = new Uint8Array(buf), v = new DataView(buf); let e = u.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('That file is not a .blackbook save. Or it\'s damaged.');
  const out = {}; let p = v.getUint32(e + 16, true);
  for (let k = v.getUint16(e + 10, true); k > 0; k--) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('That .blackbook file is damaged.');
    const how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl));
    if (want.includes(name)) {
      const s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = u.subarray(s, s + size);
      if (how !== 0 && how !== 8) throw new Error('That .blackbook file is packed in a way zeroBloat can\'t read.');
      out[name] = how ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : new TextDecoder().decode(raw);
    }
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}
/* Blackbook progress → this app's progress. Ids are stable, so importing the same file again adds nothing. */
function fromBlackbook(p, m){
  const at = {}, skill = {}; m.chapters.forEach(c => { if (c.skill) skill[c.skill] = c; c.questions.forEach(q => { const o = {c, q}; at[q.id] = o; if (q.uid) at[q.uid] = o; }); });
  Object.entries(m.uid_aliases || {}).forEach(([u, id]) => { if (at[id]) at[u] = at[id]; });
  const attempts = [], skipped = {blank: 0, unknown: 0};
  (p.attempts || []).forEach(a => {
    if (a.status !== 'final' || a.response == null || a.response === '') { skipped.blank++; return; }
    const o = at[a.questionId]; if (!o) { skipped.unknown++; return; }
    const {c, q} = o, slow = slowFor(q, q.kind), conf = ['sure', 'unsure', 'guess'].includes(a.confidence) ? a.confidence : 'sure', changes = a.changes || 0;
    attempts.push({_u: a.questionId, id: 'bb-' + String(a.id).replace(/:/g, '-'), mid: m.id, cid: c.id, qid: q.id, sid: 'bb-' + a.sessionId, ts: a.at, kind: q.kind, slowMs: slow, timeMs: a.timeMs, firstMs: a.firstVisitMs || a.timeMs, changes, conf,
      score: a.correct ? 1 : 0, resp: q.kind === 'mcq' ? 'ABCD'.indexOf(a.response) : a.response, hesitant: conf !== 'sure' || changes > 0 || a.timeMs > slow});
  });
  const sessions = (p.sessions || []).map(s => ({s, a: attempts.filter(a => a.sid === 'bb-' + s.id)})).filter(o => o.a.length)
    .map(({s, a}) => ({id: 'bb-' + s.id, mid: m.id, ts: s.startedAt, end: Math.max(...a.map(x => x.ts)), qids: a.map(x => x.qid), n: a.length, label: 'Blackbook ' + (s.mode || 'drill')}));
  const TAG = {}; (p.mistakeTags || []).forEach(t => { const k = 'bb-' + t.sessionId + '|' + t.questionId; if (!TAG[k] || TAG[k].at < t.at) TAG[k] = t; });
  attempts.forEach(a => { const t = a.score < 1 && TAG[a.sid + '|' + a._u]; delete a._u; if (t) { a.why = t.reason; a.whyAt = t.at; } });
  const flags = {}, notes = {};
  (p.flags || []).forEach(f => { const o = at[f.questionId]; if (o) flags[aKey(m.id, o.q.id)] = f.at; });
  (p.rulesNotes || []).forEach(n => { const c = skill[n.skillCode]; if (c && n.text) notes[m.id + '/' + c.id] = {text: n.text, ts: n.updatedAt || 0}; });
  return {attempts, sessions, flags, notes, skipped};
}
async function importBlackbook(f){
  const m = modules.find(bbOn);
  if (!m) return toast('Add the SAT module first, then open this file. Your answers need questions to attach to.', 5000);
  try {
    const z = await unzipSome(await f.arrayBuffer(), ['progress.json', 'question_bank.json']);
    if (!z['progress.json'] && !z['question_bank.json']) return toast('That file has no Blackbook questions or progress in it.', 5000);
    let bank = null; if (z['question_bank.json']) { const t = toast('Reading the question bank…', 60000); try { bank = await addBank(m, JSON.parse(z['question_bank.json']).questions || []); } finally { t.remove(); } }
    if (!z['progress.json']) { toast(bkSay(bank), 6000); return route(); }
    const r = fromBlackbook(JSON.parse(z['progress.json']), m), n = mergeProgress(r); saveProgress();
    const odd = r.skipped.unknown ? ` ${r.skipped.unknown} were for questions this module doesn't have.` : '';
    toast((bank && bank.added ? `${bank.added.toLocaleString()} questions added. ` : '') + (n ? `${n} answers in from Blackbook, across ${r.sessions.length} drills.${odd}` : `Nothing new in there. You already have all ${r.attempts.length} answers.${odd}`), 5000); route();
  } catch (e) { toast(e instanceof SyntaxError ? 'That .blackbook file is damaged.' : e.message, 5000); }
}
