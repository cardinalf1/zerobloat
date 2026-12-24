/* ---------- classes: the teacher's side ----------
   class_open hands over the last 30 days. Everything is worked out here from one flat list of answers (tcRows), which is also exactly what the CSV holds,
   so an old backup can be opened next to this month. Averages use first tries; work nobody handed in is counted as missing, never as zero. */
const TC = {id: '', d: null, at: 0, rows: [], old: null, drafts: null};
const TC_LOW = .6, TC_MIN = 20, TC_MINS = 5;                  // a topic is lagging under 60%, once 20 answers (5 for one student) say so
const tcTabs = [['', 'Overview'], ['work', 'Work'], ['mark', 'Mark'], ['students', 'Students'], ['modules', 'Modules'], ['download', 'Download'], ['settings', 'Settings']];
const tcPct = v => v == null || isNaN(v) ? '–' : Math.round(v * 100) + '%';
const tcMean = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : null;
const tcName = u => (TC.d.members.find(m => m.id === u) || {}).name || '?';
const tcIn = () => TC.d.members.filter(m => m.state === 'joined'), tcOk = () => tcIn().filter(m => m.ok);
const tcAll = m => m.chapters.flatMap(c => c.questions.map(q => ({c, q})));
const tcGroup = (l, k) => { const o = new Map(); l.forEach(x => { const v = k(x); (o.get(v) || o.set(v, []).get(v)).push(x); }); return o; };

async function tcLoad(id, force){
  if (!force && TC.id === id && TC.d && Date.now() - TC.at < 1e4) return TC.d;
  const d = await Cloud.rpc('class_open', {p_class: id}); if (TC.id !== id) TC.old = null;
  Object.assign(TC, {id, d, at: Date.now()}); TC.rows = tcRows(d); return d;
}
/* one row per answer: who, where from, which topic, what they put, how it went */
function tcRows(d){
  const out = [], name = {}, src = {}; d.members.forEach(m => { name[m.id] = m.name; }); d.modules.forEach(m => { src[m.lid] = m; });
  d.assignments.forEach(a => d.work.filter(w => w.a === a.id && w.done).forEach(w => a.q.forEach((q, i) => { const x = w.ans[i] || {}, s = w.scores[i];
    out.push({u: w.u, who: name[w.u], from: a.kind, a: a.id, i, title: a.title, topic: q.topic || q.ct || a.title, mid: q.mid, cid: q.cid, q: q.s, qid: q.id, type: q.k, ans: x.r, right: q.a, score: s == null ? null : s, marks: +q.m, t: x.t || 0, conf: x.c || '', ch: x.ch || 0, try: w.try, at: w.done, blank: x.r == null || x.r === ''}); })));
  d.practice.forEach(([u, lid, cid, qid, at, score, t, conf, resp]) => { const cm = src[lid] || {}, m = realMod(cm.src) || realMod(lid), c = m && m.chapters.find(c => c.id === cid), q = c && c.questions.find(q => q.id === qid);
    out.push({u, who: name[u], from: 'practice', title: cm.title || '', topic: c ? c.title : cid, mid: cm.src, cid, q: q ? qPlain(q).slice(0, 160) : qid, qid, type: q ? q.kind : '', ans: resp, right: q ? (q.accepted ? q.accepted[0] : q.answer) : null, score: +score, marks: q ? +q.marks || 1 : 1, t: t || 0, conf: conf || '', ch: 0, try: 1, at, blank: false}); });
  return out.filter(r => r.who);
}
const tcFirst = rows => rows.filter(r => +r.try === 1 && r.score != null);
/* each topic, for the class and for each student */
function tcTopics(rows){
  return [...tcGroup(tcFirst(rows), r => r.topic)].map(([k, l]) => { const s = {}; tcGroup(l, r => r.who).forEach((v, w) => { s[w] = {n: v.length, p: tcMean(v.map(r => r.score))}; }); return {k, n: l.length, p: tcMean(l.map(r => r.score)), s, l, sure: l.filter(r => r.conf === 'sure' && r.score === 0).length, mid: (l.find(r => r.mid) || {}).mid, cid: (l.find(r => r.cid) || {}).cid}; }).sort((a, b) => a.p - b.p);
}
const tcChap = t => { const m = t.mid && realMod(t.mid), S = m && modById(m.id), c = S && S._ckey[t.mid + '/' + t.cid]; return c ? {m: S, c} : null; };
const tcWeight = t => { const p = tcChap(t); return p ? chapterWeight(p.m, p.c) : 2; };
const tcNext = T => T.filter(t => t.n >= TC_MIN && t.p < TC_LOW + .15).map(t => ({...t, w: tcWeight(t)})).sort((a, b) => (1 - b.p) * b.w - (1 - a.p) * a.w).slice(0, 3);
/* each student: how their work went, what's missing, and whether to have a word */
function tcStudent(m){
  const d = TC.d, now = new Date(d.now), W = d.work.filter(w => w.u === m.id && w.try === 1), due = a => { const e = d.exceptions.find(e => e.assignment_id === a.id && e.user_id === m.id); return new Date(e && e.due_at && new Date(e.due_at) > new Date(a.due_at) ? e.due_at : a.due_at); };
  const L = d.assignments.filter(a => due(a) >= new Date(m.joined_at) && new Date(a.opens_at) <= now).map(a => { const w = W.find(w => w.a === a.id), p = w && w.done && +w.outof ? w.got / w.outof : null; return {a, w, p, due: due(a), miss: !(w && w.done) && due(a) < now, late: !!(w && w.done && a.kind === 'homework' && new Date(w.done) > due(a))}; }).sort((x, y) => x.due - y.due);
  const ps = L.filter(x => x.p != null).map(x => x.p), past = L.filter(x => x.w && x.w.done || x.miss), last2 = past.slice(-2), why = [];
  if (last2.length === 2 && last2.every(x => x.miss)) why.push('missed the last two');
  if (ps.length >= 4) { const a = tcMean(ps.slice(-2)), b = tcMean(ps.slice(0, -2)); if (b - a >= .15) why.push(`dropped from ${tcPct(b)} to ${tcPct(a)}`); }
  return {m, L, avg: tcMean(ps), miss: L.filter(x => x.miss).length, late: L.filter(x => x.late).length, done: L.filter(x => x.w && x.w.done).length, why};
}
const tcRead = (u, mid, cid) => { const x = TC.d.modules.find(m => m.src === mid); return !!x && TC.d.read.some(r => r[0] === u && r[1].startsWith(x.lid + '/' + cid + '/')); };
/* the wrong options people keep picking */
function tcTraps(rows){
  return [...tcGroup(tcFirst(rows).filter(r => r.type === 'mcq' && r.from !== 'practice'), r => r.a + '/' + r.i)].map(([, l]) => { const w = tcGroup(l.filter(r => !r.score && r.ans != null), r => +r.ans); let best = null; w.forEach((v, k) => { if (!best || v.length > best.n) best = {k, n: v.length}; }); return best && {r: l[0], ...best, of: l.length}; }).filter(x => x && x.n >= 3 && x.n / x.of >= .3).sort((a, b) => b.n / b.of - a.n / a.of);
}

function viewTeach(id, tab, sub){
  const c0 = Cls.teaching().find(c => c.id === id); tab = tab || '';
  const on = {a: 'work', new: 'work', s: 'students'}[tab] ?? tab;
  crumbs([['Library', '#/'], ['Class', '#/class'], tab ? [c0.name, '#/class/' + id] : [c0.name], ...({a: [['Work', `#/class/${id}/work`]], new: [['New work']], s: [['Students', `#/class/${id}/students`]]}[tab] || [])]);
  app().innerHTML = `<h1>${esc(c0.name)}</h1><div class="tabs">${tcTabs.map(([k, l]) => `<a href="#/class/${id}${k ? '/' + k : ''}" class="${k === on ? 'on' : ''}" ${k === 'mark' ? 'id="tcmk"' : ''}>${l}</a>`).join('')}</div><div id="cl"><p class="muted">Loading…</p></div>`;
  const box = $('#cl'); if (!online()) { box.innerHTML = offNote('Your class page needs the internet.'); return; }
  const go = {'': tcOverview, work: tcWork, mark: tcMark, students: tcStudents, modules: tcModules, download: tcDownload, settings: tcSettings, a: tcAssignment, s: tcOne, new: tcNew}[tab] || tcOverview;
  tcLoad(id).then(d => { if (!box.isConnected) return; const n = d.work.reduce((s, w) => s + (w.done ? w.pending : 0), 0), a = $('#tcmk'); if (a && n) a.innerHTML = `Mark <span class="pill high">${n}</span>`; return go(box, d, sub); }).catch(e => { console.error(e); clErr(box, e); });
}
const tcAgain = async () => { await tcLoad(TC.id, true); Cls.refresh().catch(() => {}); route(); };
async function tcDo(b, fn, say){ if (b) b.disabled = true; try { await fn(); if (say) toast(say); await tcAgain(); } catch(x) { toast(x.message, 5000); if (b) b.disabled = false; } }
const tcBar = d => d.class.leaving ? `<div class="callout trap"><div class="lbl">Back up this class</div>Results you haven't saved start leaving on <b>${clDay(d.class.leaving)}</b>. Everything here is kept for 30 days. <button class="btn sm pri" data-tc="backup">Back up now</button></div>` : '';

/* ---- overview ---- */
function tcCell(v, min = 1){ return !v || v.n < min ? `<td class="hc" title="${v ? clS(v.n, 'answer') + ', too few to say' : 'No answers'}">${v ? `<span class="muted">${v.n}</span>` : ''}</td>` : `<td class="hc" style="--p:${Math.round(v.p * 100)}%" data-l="${v.p < TC_LOW ? 'low' : v.p < .8 ? 'mid' : 'top'}" title="${clS(v.n, 'answer')}">${tcPct(v.p)}</td>`; }
function tcGrid(T, names, old){
  return `<div class="tcgrid fscroll"><table><thead><tr><th>Topic</th><th>Class</th>${old ? '<th>Before</th>' : ''}${names.map(n => `<th class="tcn"><span>${esc(n)}</span></th>`).join('')}</tr></thead><tbody>${T.map(t => `<tr><th>${esc(t.k)}</th>${tcCell(t)}${old ? tcCell(old.find(o => o.k === t.k)) : ''}${names.map(n => tcCell(t.s[n], TC_MINS)).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function tcOverview(box, d){
  const S = tcOk().map(tcStudent), T = tcTopics(TC.rows), next = tcNext(T), traps = tcTraps(TC.rows).slice(0, 5), avg = tcMean(S.map(s => s.avg).filter(x => x != null)), over = S.flatMap(s => s.L).filter(x => x.w && x.w.done || x.miss), late = S.filter(s => s.why.length), wait = tcIn().filter(m => !m.ok), sure = T.filter(t => t.sure >= 3).sort((a, b) => b.sure - a.sure).slice(0, 4);
  box.innerHTML = tcBar(d) + (wait.length ? `<div class="callout note"><div class="lbl">Permission</div>${clS(wait.length, 'student')} joined, and you can't see their results until you confirm you have a parent's permission, or that they're 18. <a href="#/class/${d.class.id}/students">Go through them</a></div>` : '') +
    (!tcIn().length ? `<div class="card cljoin"><h2>Get your class in</h2><p>Give them this code. They open zeroBloat, go to Class and type it in.</p><p class="clbig mono">${clCode(d.class.code)}</p><div class="row"><button class="btn" data-tc="link">Copy a link</button><a class="btn" href="#/class/${d.class.id}/new">Set the first homework</a></div></div>` : '') +
    `<div class="stats"><div class="stat"><div class="k">Class average</div><div class="v">${tcPct(avg)}</div></div><div class="stat"><div class="k">Handed in</div><div class="v">${over.length ? pct(over.filter(x => !x.miss).length, over.length) + '%' : '–'}</div></div><div class="stat"><div class="k">Missing</div><div class="v">${over.filter(x => x.miss).length}</div></div><div class="stat"><div class="k">Students</div><div class="v">${tcIn().length}</div></div></div><p class="small muted">The last 30 days, first tries only. Missing work isn't counted as zero.</p>` +
    (next.length ? `<h2>What to teach next</h2>${next.map((t, i) => { const n = Object.values(t.s).filter(v => v.n >= TC_MINS && v.p < TC_LOW).length, names = Object.keys(t.s).filter(k => t.s[k].p < TC_LOW), un = t.cid ? tcOk().filter(m => names.includes(m.name) && !tcRead(m.id, t.mid, t.cid)).length : 0, given = d.modules.some(m => m.src === t.mid);
      return `<div class="card clrow"><div><b>${i + 1}. ${esc(t.k)}</b><div class="small muted">${tcPct(t.p)} right over ${clS(t.n, 'answer')}${t.w > 2 ? ', and it\'s worth a lot in the exam' : ''}. ${n ? `${clS(n, 'student')} under 60%.` : ''} ${given && un ? `${un} of the ones struggling haven't opened the lesson.` : ''}</div></div><button class="btn" data-tc="catch" data-k="${esc(t.k)}">Set catch-up work</button></div>`; }).join('')}` : '') +
    (late.length ? `<h2>Have a word with</h2>${late.map(s => `<a class="card clrow" href="#/class/${d.class.id}/s/${esc(s.m.id)}"><b>${esc(s.m.name)}</b><span class="small muted">${esc(s.why.join(', '))}</span></a>`).join('')}` : '') +
    `<h2>Topics</h2>${T.length ? tcGrid(T, tcOk().map(m => m.name), TC.old && TC.old.T) + `<p class="small muted">Worst first. Grey numbers are how many answers there are when that's too few to judge.${TC.old ? ` "Before" is from ${esc(TC.old.name)}. <button class="btn sm ghost" data-tc="noold">Close it</button>` : ''}</p>` : `<div class="empty">Nothing handed in yet. <a href="#/class/${d.class.id}/new">Set some work</a></div>`}` +
    (traps.length ? `<h2>Where people went the same wrong way</h2>${traps.map(x => `<a class="card clrow" href="#/class/${d.class.id}/a/${esc(x.r.a)}"><div>${esc(x.r.q)}<div class="small muted">${esc(x.r.title)}</div></div><span class="small">${x.n} of ${x.of} picked ${'ABCDEFGH'[x.k]}, not ${'ABCDEFGH'[+x.r.right] || '?'}</span></a>`).join('')}` : '') +
    (sure.length ? `<h2>Sure, and wrong</h2><p class="small muted">Answers they said they were sure of. These need unteaching, not more practice.</p>${sure.map(t => `<div class="card clrow"><b>${esc(t.k)}</b><span class="small">${clS(t.sure, 'time')}</span></div>`).join('')}` : '') +
    `<h2>Notices</h2><form class="acf" id="tcnote"><textarea class="inp" name="n" rows="2" maxlength="1000" placeholder="Say something to the class" aria-label="Notice" required></textarea><div><button class="btn">Post it</button></div></form>${d.notices.map(n => `<div class="card clrow"><div><div class="small muted">${clWhen(n.at)}</div><div class="clnote">${esc(n.body)}</div></div><button class="btn sm ghost" data-tc="unnote" data-id="${esc(n.id)}">Delete</button></div>`).join('')}`;
  $('#tcnote').onsubmit = e => { e.preventDefault(); const n = e.target.n.value; tcDo($('button', e.target), () => Cloud.rpc('class_notice', {p_class: d.class.id, p_body: n}), 'Posted.'); };
  app().onclick = e => { const b = e.target.closest('[data-tc]'); if (!b) return; const k = b.dataset.tc;
    if (k === 'backup') tcBackup(b); if (k === 'link') tcCopy(tcLink(d), 'Link copied.'); if (k === 'noold') { TC.old = null; route(); }
    if (k === 'unnote') tcDo(b, () => Cloud.rpc('class_notice', {p_class: d.class.id, p_delete: b.dataset.id}), 'Deleted.');
    if (k === 'catch') tcCatch(T.filter(t => t.k === b.dataset.k)); };
}
const tcLink = d => (ONWEB ? location.origin + location.pathname : 'https://zerobloat.cardinalsystems.org/') + '#/join/' + d.class.code;
const tcCopy = (t, say) => (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast(say), () => { const m = modal(`<h2 style="margin-top:0">Copy this</h2><textarea class="inp" rows="8" style="width:100%" readonly></textarea><button class="btn pri" data-close>Done</button>`); $('textarea', m).value = t; $('textarea', m).select(); });

/* ---- work: the list, and one piece of it ---- */
function tcWork(box, d){
  const now = new Date(d.now), ok = tcOk();
  const row = a => { const w = d.work.filter(w => w.a === a.id && w.try === 1 && w.done), p = tcMean(w.filter(x => +x.outof).map(x => x.got / x.outof)), pend = d.work.filter(w => w.a === a.id && w.done).reduce((s, x) => s + x.pending, 0);
    return `<a class="card clrow" href="#/class/${d.class.id}/a/${esc(a.id)}"><div><b>${esc(a.title)}</b> <span class="pill">${a.kind === 'test' ? 'Test' : 'Homework'}</span>${a.kind === 'test' && !a.released && w.length ? ' <span class="pill med">Results not out</span>' : ''}<div class="small muted">${new Date(a.opens_at) > now ? 'Opens ' + clWhen(a.opens_at) + '. ' : ''}Due ${clWhen(a.due_at)}. ${[a.q.length && clS(a.q.length, 'question'), a.lessons.length && clS(a.lessons.length, 'lesson')].filter(Boolean).join(', ')}</div></div><span class="small">${w.length} of ${ok.length} in${p != null ? `, average <b>${tcPct(p)}</b>` : ''}${pend ? `, ${pend} to mark` : ''}</span></a>`; };
  const open = d.assignments.filter(a => new Date(a.due_at) > now).reverse(), done = d.assignments.filter(a => new Date(a.due_at) <= now);
  box.innerHTML = `<div class="row" style="margin-bottom:16px"><a class="btn pri" href="#/class/${d.class.id}/new">Set new work</a>${tcDraft() && tcDraft().items.length ? '<span class="small muted">You have one half made.</span>' : ''}</div>${open.length ? '<h2>Open</h2>' + open.map(row).join('') : ''}${done.length ? '<h2>Closed</h2>' + done.map(row).join('') : ''}${d.assignments.length ? '<p class="small muted">Work leaves this list 30 days after it\'s due.</p>' : '<div class="empty">Nothing set yet.</div>'}`;
}
async function tcAssignment(box, d, id){
  const a = d.assignments.find(a => a.id === id); if (!a) { box.innerHTML = '<div class="empty">That one is gone. Work is kept for 30 days after it\'s due.</div>'; return; }
  const full = Cls.clean(await Cloud.rpc('class_assignment', {p_assignment: id})); if (!box.isConnected) return;
  const test = a.kind === 'test', R = TC.rows.filter(r => r.a === id && r.try === 1), S = tcIn().map(m => ({m, x: m.ok ? tcStudent(m).L.find(x => x.a.id === id) : null, w: d.work.filter(w => w.a === id && w.u === m.id)})), low = tcTopics(R).filter(t => t.p < TC_LOW), ps = S.map(s => s.x && s.x.p).filter(p => p != null);
  const status = s => { if (!s.m.ok) return '<span class="muted">Needs permission first</span>'; const w = s.w.find(w => w.try === 1); if (!w) return s.x && s.x.miss ? '<span class="clwarn">Missing</span>' : '<span class="muted">Not started</span>'; if (!w.done) return `${Object.keys(w.ans).length} of ${a.q.length} answered`; return `<b>${s.x && s.x.p != null ? tcPct(s.x.p) : 'In'}</b>${w.pending ? `, ${w.pending} to mark` : ''}${s.x && s.x.late ? ', late' : ''}`; };
  box.innerHTML = `<div class="row"><h2 style="margin:0">${esc(a.title)}</h2><span class="pill">${test ? 'Test' : 'Homework'}</span><span class="spacer"></span><button class="btn sm" data-tc="edit">Edit</button><button class="btn sm bad" data-tc="del">Delete</button></div>
    <p class="muted">${new Date(a.opens_at) > new Date(d.now) ? `Opens ${clWhen(a.opens_at)}. ` : ''}Due ${clWhen(a.due_at)}.${a.limit_min ? ` ${a.limit_min} minutes.` : ''}</p>${a.note ? `<p class="clnote">${esc(a.note)}</p>` : ''}
    ${test ? `<div class="card clrow"><div><b>${a.released ? 'Students can see their results' : 'Results aren\'t out'}</b><div class="small muted">${a.released ? 'Each student sees their own score, the answers and, once five are in, the class average.' : a.auto ? 'They come out by themselves when the last person\'s time is up. Until then nobody sees a score or an answer.' : 'They stay hidden until you release them.'}</div></div>${a.released ? '' : '<button class="btn pri" data-tc="release">Release now</button>'}</div>` : ''}
    <div class="stats"><div class="stat"><div class="k">Average</div><div class="v">${tcPct(tcMean(ps))}</div></div><div class="stat"><div class="k">In</div><div class="v">${S.filter(s => s.x && s.x.w && s.x.w.done).length} / ${S.length}</div></div><div class="stat"><div class="k">Best</div><div class="v">${ps.length ? tcPct(Math.max(...ps)) : '–'}</div></div><div class="stat"><div class="k">Lowest</div><div class="v">${ps.length ? tcPct(Math.min(...ps)) : '–'}</div></div></div>
    ${low.length ? `<div class="card clrow"><div><b>Weak here: ${esc(low.map(t => t.k).slice(0, 4).join(', '))}</b><div class="small muted">Students see a lesson and ten questions on what they missed. You can also set it for everyone.</div></div><button class="btn" data-tc="catch">Set catch-up work</button></div>` : ''}
    <h2>Students</h2>${S.length ? `<table class="adlog"><thead><tr><th>Student</th><th>Result</th><th>Time</th><th></th></tr></thead><tbody>${S.map(s => { const w = s.w.find(w => w.try === 1), t = w && w.done ? Object.values(w.ans).reduce((x, v) => x + (v.t || 0), 0) : 0, more = s.w.filter(w => w.try > 1 && w.done); return `<tr><td><a href="#/class/${d.class.id}/s/${esc(s.m.id)}">${esc(s.m.name)}</a></td><td>${status(s)}${more.map(w => `<div class="small muted">Try ${w.try}: ${+w.outof ? pct(w.got, w.outof) + '%' : 'in'}</div>`).join('')}</td><td class="mono">${t ? fmtT(t) : ''}</td><td><button class="btn sm ghost" data-tc="time" data-id="${esc(s.m.id)}">More time</button>${w && w.done ? `<button class="btn sm ghost" data-tc="retry" data-id="${esc(s.m.id)}">Another try</button>` : ''}</td></tr>`; }).join('')}</tbody></table>` : '<div class="empty">Nobody in the class yet.</div>'}
    ${a.q.length ? `<h2>Questions</h2>${full.items.map((x, i) => { const l = R.filter(r => r.i === i && r.score != null), p = tcMean(l.map(r => r.score)); return `<details class="log" data-i="${i}"><summary><span class="mono" style="min-width:44px;color:var(--${p == null ? 'muted' : p < TC_LOW ? 'bad' : p < .8 ? 'warn' : 'ok'})">${tcPct(p)}</span><span style="flex:1">${i + 1}. ${esc(qPlain(x.q).slice(0, 110))}</span><span class="small muted">${esc(x.topic)}</span></summary><div class="body"></div></details>`; }).join('')}` : ''}`;
  $$('details.log', box).forEach(el => el.addEventListener('toggle', () => { const b = $('.body', el), i = +el.dataset.i, q = full.items[i].q; if (!el.open || b.innerHTML) return; const l = full.answers.filter(w => w.try === 1).map(w => ({n: tcName(w.u), a: w.answers[i] || {}, s: w.scores[i]}));
    b.innerHTML = qReview(q, null) + (q.kind === 'mcq' ? `<h3>What they picked</h3>${q.options.map((o, k) => { const who = l.filter(x => x.a.r === k); return `<div class="hbar"><span>${'ABCDEFGH'[k]}${k === q.answer ? ' ✓' : ''}</span><div class="t"><i style="width:${pct(who.length, l.length)}%;background:var(--${k === q.answer ? 'ok' : 'bad'})"></i></div><span class="small muted">${who.length}${who.length ? ': ' + esc(who.map(x => x.n).join(', ')) : ''}</span></div>`; }).join('')}` : `<h3>What they wrote</h3>${l.map(x => `<div class="card block"><div class="small muted">${esc(x.n)}, ${x.s == null ? 'not marked' : tcPct(x.s)}</div><div class="clnote">${esc(x.a.r == null || x.a.r === '' ? 'Nothing' : x.a.r)}</div></div>`).join('') || '<p class="muted">No answers yet.</p>'}`); }));
  app().onclick = async e => { const b = e.target.closest('[data-tc]'); if (!b) return; const k = b.dataset.tc, u = b.dataset.id, edit = p => Cloud.rpc('class_assignment_edit', {p_assignment: id, p});
    if (k === 'release' && await adAsk('Release the results?', '<p>Everyone who took it sees their score and all the answers. Anyone who hasn\'t started can\'t start it after this, unless you give them more time.</p>', 'Release')) tcDo(b, () => edit({released: true}), 'Results are out.');
    if (k === 'del' && await adAsk(`Delete “${esc(a.title)}”?`, '<p>It disappears for everyone, with every answer and mark in it. It can\'t be undone. Back up first if you want to keep the results.</p>', 'Delete it', true)) tcDo(b, async () => { await edit({delete: true}); location.hash = `#/class/${d.class.id}/work`; }, 'Deleted.');
    if (k === 'edit') { const f = await adAsk('Edit', `<label>Title<input class="inp" name="t" maxlength="140" value="${esc(a.title)}" required></label><label>Note<textarea class="inp" name="n" rows="3" maxlength="1000">${esc(a.note)}</textarea></label><label>Due<input class="inp" type="datetime-local" name="d" value="${tcLocal(a.due_at)}" required></label>${test ? `<label class="toggle"><input type="checkbox" name="r" ${a.auto ? 'checked' : ''}><span><b>Release results by itself</b><small>When the last person's time is up.</small></span></label>` : ''}`, 'Save'); if (f) tcDo(b, () => edit({title: f.t, note: f.n, due_at: new Date(f.d).toISOString(), ...(test ? {auto_release: !!f.r} : {})}), 'Saved.'); }
    if (k === 'time') { const f = await adAsk(`More time for ${esc(tcName(u))}`, `<label>Their due time<input class="inp" type="datetime-local" name="d" value="${tcLocal(Math.max(Date.now(), new Date(a.due_at)) + DAY)}" required></label>${test ? '<p class="small muted">This moves when it closes for them. For extra minutes in every test, open the student\'s page.</p>' : ''}`, 'Give it'); if (f) tcDo(b, () => Cloud.rpc('class_except', {p_assignment: id, p_user: u, p_due: new Date(f.d).toISOString()}), 'Done.'); }
    if (k === 'retry') { const f = await adAsk(`Another try for ${esc(tcName(u))}?`, `<p>They start again from nothing. Averages keep using the first try.</p>${new Date(a.due_at) < Date.now() ? `<label>Open until<input class="inp" type="datetime-local" name="d" value="${tcLocal(Date.now() + 2 * DAY)}" required></label>` : ''}${test && a.released ? '<p class="small muted">The answers are out, so they\'ve seen them.</p>' : ''}`, 'Allow it'); if (f) tcDo(b, () => Cloud.rpc('class_except', {p_assignment: id, p_user: u, p_retry: true, ...(f.d ? {p_due: new Date(f.d).toISOString()} : {})}), 'They can start again.'); }
    if (k === 'catch') tcCatch(low); };
}
const tcLocal = t => { const d = new Date(t); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };

/* ---- marking written answers, one question at a time across the class ---- */
async function tcMark(box, d){
  const ids = [...new Set(d.work.filter(w => w.done && w.pending).map(w => w.a))];
  if (!ids.length) { box.innerHTML = '<div class="empty"><b>Nothing to mark.</b><br>Written answers from homework and tests wait here.</div>'; return; }
  const Q = []; for (const id of ids) { const a = d.assignments.find(a => a.id === id), f = Cls.clean(await Cloud.rpc('class_assignment', {p_assignment: id})); f.items.forEach((x, i) => { if (x.q.kind === 'mcq' || x.q.accepted || (/^numer/.test(x.q.kind) && typeof x.q.answer === 'number')) return; f.answers.forEach(w => { const r = w.answers[i]; if (w.marks[i] || !r || ((r.r == null || r.r === '') && r.s == null)) return; Q.push({a, i, q: x.q, u: w.u, try: w.try, r}); }); }); }
  if (!box.isConnected) return; Q.sort((x, y) => x.a.id === y.a.id ? x.i - y.i : 0); let k = 0;
  const show = () => { const x = Q[k]; if (!x) { TC.at = 0; box.innerHTML = '<div class="empty"><b>All marked.</b></div>'; Cls.refresh().catch(() => {}); const t = $('#tcmk'); if (t) t.textContent = 'Mark'; return; }
    box.innerHTML = `<div class="row small muted"><span>${k + 1} of ${Q.length}</span><span>${esc(x.a.title)}, question ${x.i + 1}</span></div><div class="qwrap"><div class="stem md">${qfmt(x.q, x.q.stem)}</div><details class="log"><summary>Model answer</summary><div class="body md">${qfmt(x.q, String(x.q.solution || x.q.answer || 'None was given.'))}</div></details>
      <div class="card block"><div class="small muted">${esc(tcName(x.u))}${x.r.s != null ? `, who gave themselves ${tcPct(x.r.s)}` : ''}</div><div class="clnote">${esc(x.r.r || 'They wrote nothing here and marked themselves.')}</div></div>
      <div class="acf" style="max-width:none"><label>Note (they see it with the result)<input class="inp" id="tcn" maxlength="1000"></label></div><div class="row" style="margin-top:12px">${[0, .25, .5, .75, 1].map(m => `<button class="btn${m === 1 ? ' ok' : m === 0 ? ' bad' : ''}" data-m="${m}">${+(m * (x.q.marks || 1)).toFixed(2)} / ${+x.q.marks || 1}</button>`).join('')}<span class="spacer"></span><button class="btn ghost" data-m="skip">Skip</button></div></div>`; };
  app().onclick = async e => { const b = e.target.closest('[data-m]'); if (!b) return; const x = Q[k]; if (b.dataset.m === 'skip') { k++; return show(); } $$('[data-m]', box).forEach(y => { y.disabled = true; });
    try { await Cloud.rpc('class_mark', {p_assignment: x.a.id, p_user: x.u, p_try: x.try, p_q: x.i, p_mark: +b.dataset.m, p_note: $('#tcn').value}); k++; } catch(y) { toast(y.message, 5000); } if (box.isConnected) show(); };
  show();
}

/* ---- students ---- */
function tcStudents(box, d){
  const L = tcIn(), inv = d.members.filter(m => m.state === 'invited'), gone = d.members.filter(m => ['left', 'removed'].includes(m.state));
  box.innerHTML = `<div class="card clrow"><div><b>Class code <span class="mono">${clCode(d.class.code)}</span></b><div class="small muted">${d.class.code_on ? 'Anyone with it can join. Turn it off in Settings once everyone is in.' : 'The code is off, so nobody can join with it.'}</div></div><div class="row"><button class="btn sm" data-tc="link">Copy a link</button><button class="btn sm" data-tc="slip">Print permission slips</button></div></div>
    ${L.length ? `<p class="small muted">Tick a student once a parent has said yes, or if they're 18. Until then you don't see their results. ${L.some(m => !m.ok) ? '<button class="btn sm" data-tc="okall">I have permission for all of them</button>' : ''}</p><table class="adlog"><thead><tr><th>Student</th><th>Average</th><th>Missing</th><th>Permission</th></tr></thead><tbody>${L.map(m => { const s = tcStudent(m); return `<tr><td><a href="#/class/${d.class.id}/s/${esc(m.id)}">${esc(m.name)}</a>${s.why.length ? ' <span class="pill med">Have a word</span>' : ''}</td><td class="mono">${m.ok ? tcPct(s.avg) : '–'}</td><td class="mono">${m.ok ? s.miss : '–'}</td><td><label class="toggle"><input type="checkbox" data-ok="${esc(m.id)}" ${m.ok ? 'checked' : ''} aria-label="Permission for ${esc(m.name)}"><span>${m.ok ? 'Yes' : 'Not yet'}</span></label></td></tr>`; }).join('')}</tbody></table>` : '<div class="empty">Nobody has joined yet.</div>'}
    ${inv.length ? `<h2>Added, not joined yet</h2><p>${esc(inv.map(m => m.name).join(', '))}</p>` : ''}${gone.length ? `<h2>Left this month</h2><p class="muted">${esc(gone.map(m => m.name).join(', '))}</p>` : ''}`;
  app().onchange = e => { const b = e.target.closest('[data-ok]'); if (b) tcDo(b, () => Cloud.rpc('class_member', {p_class: d.class.id, p_user: b.dataset.ok, p: {ok: b.checked}})); };
  app().onclick = async e => { const b = e.target.closest('[data-tc]'); if (!b) return; if (b.dataset.tc === 'link') tcCopy(tcLink(d), 'Link copied.'); if (b.dataset.tc === 'slip') tcSlip(d);
    if (b.dataset.tc === 'okall' && await adAsk('Permission for everyone?', '<p>You\'re saying a parent has agreed for each student under 18, and that you can show it if you\'re asked.</p>', 'Yes, I have it')) tcDo(b, async () => { for (const m of L.filter(m => !m.ok)) await Cloud.rpc('class_member', {p_class: d.class.id, p_user: m.id, p: {ok: true}}); }); };
}
function tcOne(box, d, id){
  const m = d.members.find(m => m.id === id && m.state === 'joined'); if (!m) { box.innerHTML = '<div class="empty">They aren\'t in this class.</div>'; return; }
  const s = tcStudent(m), R = TC.rows.filter(r => r.u === id), T = tcTopics(R), prac = R.filter(r => r.from === 'practice'), rd = d.read.filter(r => r[0] === id).length;
  const tail = `<h2>In class</h2><form class="acf" id="tcx"><label>Extra time in tests<select class="inp" name="x">${[0, 25, 50, 100].map(x => `<option value="${x}" ${x === m.extra ? 'selected' : ''}>${x ? x + '% more' : 'None'}</option>`).join('')}</select></label></form><p><button class="btn bad" data-tc="rm">Take ${esc(m.name)} out of the class</button></p>`;
  box.innerHTML = `<div class="row tchead"><h2 style="margin:0">${esc(m.name)}</h2><span class="spacer"></span>${m.ok ? '<button class="btn" data-tc="report">Report for parents</button>' : ''}</div>` + (!m.ok ? `<div class="empty">You'll see their results once you confirm permission on the <a href="#/class/${d.class.id}/students">Students</a> page.</div>` + tail : `
    ${s.why.length ? `<div class="callout trap"><div class="lbl">Have a word</div>${esc(s.why.join(', '))}</div>` : ''}
    <div class="stats"><div class="stat"><div class="k">Average</div><div class="v">${tcPct(s.avg)}</div></div><div class="stat"><div class="k">Handed in</div><div class="v">${s.done} / ${s.L.length}</div></div><div class="stat"><div class="k">Missing</div><div class="v">${s.miss}</div></div><div class="stat"><div class="k">Practice answers</div><div class="v">${prac.length}</div></div><div class="stat"><div class="k">Lessons read</div><div class="v">${rd}</div></div></div>
    <h2>Topics</h2>${T.length ? '<div class="tcbars">' + T.map(t => { const wrong = t.l.filter(r => r.score < 1).length, un = t.cid && d.modules.some(x => x.src === t.mid) && !tcRead(id, t.mid, t.cid); return `<div class="hbar"><span>${esc(t.k)}</span><div class="t"><i style="width:${Math.round(t.p * 100)}%;background:var(--${t.p < TC_LOW ? 'bad' : t.p < .8 ? 'warn' : 'ok'})"></i></div><span class="small muted">${tcPct(t.p)} of ${t.n}${wrong && un ? ', lesson not opened' : ''}${t.sure ? `, sure and wrong ${t.sure}×` : ''}</span></div>`; }).join('') + '</div>' : '<p class="muted">No answers yet.</p>'}
    <h2>Work</h2>${s.L.slice().reverse().map(x => `<a class="card clrow" href="#/class/${d.class.id}/a/${esc(x.a.id)}"><div><b>${esc(x.a.title)}</b><div class="small muted">Due ${clDay(x.due)}</div></div><span class="small">${x.miss ? '<span class="clwarn">Missing</span>' : x.w && x.w.done ? `<b>${tcPct(x.p)}</b>${x.late ? ', late' : ''}` : x.w ? 'Started' : 'Not started'}</span></a>`).join('') || '<p class="muted">Nothing set since they joined.</p>'}` + tail);
  $('#tcx').x.onchange = e => tcDo(e.target, () => Cloud.rpc('class_member', {p_class: d.class.id, p_user: id, p: {extra: +e.target.value}}), 'Saved. It counts from now on, including tests they have open.');
  app().onclick = async e => { const b = e.target.closest('[data-tc]'); if (!b) return; if (b.dataset.tc === 'report') tcReport(d, s, T, prac.length, rd);
    if (b.dataset.tc === 'rm' && await adAsk(`Take ${esc(m.name)} out?`, '<p>You stop seeing their work and they lose the class\'s modules. Their own answers stay with them. They could come back with the class code, so change it if they shouldn\'t.</p>', 'Take them out', true)) tcDo(b, async () => { await Cloud.rpc('class_member', {p_class: d.class.id, p_user: id, p: {remove: true}}); location.hash = `#/class/${d.class.id}/students`; }, 'Done.'); };
}

/* ---- things to print ---- */
function tcPrint(html){
  const m = modal(`<div class="row clnoprint"><button class="btn pri" data-pr>Print, or save as PDF</button><button class="btn ghost" data-close>Close</button></div><div class="clprint">${html}</div>`); m.classList.add('clpm'); $('[data-pr]', m).onclick = () => window.print(); return m;
}
function tcReport(d, s, T, prac, rd){
  const good = T.filter(t => t.n >= TC_MINS && t.p >= .8).slice(-4).reverse(), weak = T.filter(t => t.n >= TC_MINS && t.p < TC_LOW).slice(0, 4), today = new Date(), from = new Date(Math.max(today - 30 * DAY, new Date(s.m.joined_at)));
  tcPrint(`<h1>${esc(s.m.name)}</h1><p>${esc(d.class.name)}, taught by ${esc(Cloud.me().name)}. ${clDay(from)} to ${clDay(today)}.</p>
    <p><b>${s.avg == null ? 'No marked work yet.' : `Average ${tcPct(s.avg)}.`}</b> Handed in ${s.done} of ${s.L.filter(x => x.miss || (x.w && x.w.done)).length || s.done} pieces of work${s.late ? `, ${s.late} late` : ''}. ${clS(rd, 'lesson')} read and ${clS(prac, 'practice question')} answered on their own.</p>
    ${good.length ? `<h2>Going well</h2><p>${esc(good.map(t => `${t.k} (${tcPct(t.p)})`).join(', '))}</p>` : ''}${weak.length ? `<h2>Needs work</h2><p>${esc(weak.map(t => `${t.k} (${tcPct(t.p)})`).join(', '))}</p>` : ''}
    <h2>Work</h2><table><tr><th>What</th><th>Due</th><th>Result</th></tr>${s.L.map(x => `<tr><td>${esc(x.a.title)}</td><td>${clDay(x.due)}</td><td>${x.miss ? 'Not handed in' : x.w && x.w.done ? tcPct(x.p) + (x.late ? ', late' : '') : 'Open'}</td></tr>`).join('')}</table>
    <h2>From the teacher</h2><div class="clsay" contenteditable="true" role="textbox" aria-label="Your comment">Write a few lines here before you print.</div><p class="small">Percentages use the first try at each piece of work.</p>`);
}
function tcSlip(d){
  const n = Math.max(1, tcIn().filter(m => !m.ok).length || 1), who = tcIn().filter(m => !m.ok).map(m => m.name); if (!who.length) who.push('');
  tcPrint(who.map(u => `<section class="clslip"><h1>Permission to use zeroBloat for ${esc(d.class.name)}</h1><p>zeroBloat is a study app. ${esc(Cloud.me().name)} would like to use it to set homework and tests.</p>
    <p><b>The teacher will see</b> your child's username, their answers, marks and time on work the teacher sets, and their practice and lessons read in modules the teacher gives the class. The person who runs the site can also see results between one and two months old.</p>
    <p><b>The teacher won't see</b> anything else your child does in the app, or anything from before they joined.</p><p>Class results are deleted after two months. The teacher may keep a copy of them. Your child can leave the class at any time, and the account needs only a username and a password, no email.</p>
    <p>I agree to this for:</p><p class="clline">Student's name</p><p class="clline">Username${u ? ': ' + esc(u) : ''}</p><p class="clline">Parent or guardian's name and signature</p><p class="clline">Date</p></section>`).join(''));
}

/* ---- modules for the class ---- */
const tcMine = () => modules.filter(m => !m._preview && !m._cls);
async function tcGive(cid, m, old){
  if (m._shared || m.id === 'sat-digital') return Cloud.rpc('class_module_add', {p_class: cid, p_src: m.id, p_title: modTitle(m).slice(0, 140)});
  const p = await Cloud.pack(m), blob = new Blob([await p.zip()], {type: 'application/gzip'}), file = `${Cloud.uid()}/class/${p.h}.gz`; if (blob.size > 5242880) throw new Error(`“${modTitle(m)}” is over 5 MB zipped, which is too big to give to a class.`);
  await Cloud.putFile(file, blob); await Cloud.rpc('class_module_add', {p_class: cid, p_src: m.id, p_title: modTitle(m).slice(0, 140), p_file: file, p_hash: p.h});
  if (old && old.file && old.file !== file) await Cloud.dropFile(old.file);
}
async function tcModules(box, d){
  const mine = tcMine(), have = new Set(d.modules.map(x => x.src)), newer = {}; for (const x of d.modules) { const m = realMod(x.src); if (m && x.file && (await Cloud.pack(m)).h !== x.hash) newer[x.id] = 1; } if (!box.isConnected) return;
  const n = x => new Set(d.practice.filter(p => p[1] === x.lid).map(p => p[0]).concat(d.read.filter(r => r[1].startsWith(x.lid + '/')).map(r => r[0]))).size;
  box.innerHTML = `<p class="muted">Modules you give the class show up in everyone's library, and you see their practice and reading in them. Only this class can open them, and nobody has to approve them. Question banks never go with a module.</p>
    ${d.modules.map(x => `<div class="card clrow"><div><b>${esc(x.title)}</b><div class="small muted">${n(x) ? clS(n(x), 'student') + ' used it this month.' : 'Nobody has used it this month.'}${newer[x.id] ? ' You\'ve changed yours since.' : ''}</div></div><div class="row">${newer[x.id] ? `<button class="btn sm pri" data-tc="give" data-id="${esc(x.src)}">Send the new version</button>` : ''}<button class="btn sm" data-tc="take" data-id="${esc(x.id)}">Take it back</button></div></div>`).join('') || '<div class="empty">None given yet.</div>'}
    <h2>Give one</h2>${mine.filter(m => !have.has(m.id)).map(m => `<div class="card clrow"><div><b>${esc(modTitle(m))}</b><div class="small muted">${clS(m.chapters.length, 'chapter')}${m._from ? ', from the marketplace' : ''}</div></div><button class="btn sm" data-tc="give" data-id="${esc(m.id)}">Give to the class</button></div>`).join('') || '<p class="muted">You\'ve given them everything you have. <a href="#/make">Make a module</a> or <a href="#/market">add one</a>.</p>'}`;
  app().onclick = async e => { const b = e.target.closest('[data-tc]'); if (!b) return; const k = b.dataset.tc, i = b.dataset.id;
    if (k === 'give') tcDo(b, () => tcGive(d.class.id, realMod(i), d.modules.find(x => x.src === i)), 'Given. Students get it when they next open zeroBloat.');
    if (k === 'take') { const x = d.modules.find(x => x.id === i); if (await adAsk(`Take back “${esc(x.title)}”?`, '<p>It leaves everyone\'s library and you stop seeing their practice in it. Work you\'ve set stays.</p>', 'Take it back', true)) tcDo(b, async () => { const f = await Cloud.rpc('class_module_remove', {p_class: d.class.id, p_id: i}); if (f) await Cloud.dropFile(f); }, 'Taken back.'); } };
}

/* ---- the CSV files, the prompt that goes with them, and opening an old one ---- */
const tcCsv = v => { v = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v)) v = "'" + v; return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
const tcSheet = (head, rows) => '\ufeff' + [head, ...rows].map(r => r.map(tcCsv).join(',')).join('\r\n') + '\r\n';
const TC_HEAD = ['username', 'source', 'title', 'topic', 'question', 'type', 'answer', 'right_answer', 'score', 'marks', 'seconds', 'confidence', 'answer_changes', 'try', 'date'];
const tcOpt = (r, v) => r.type === 'mcq' && v !== null && v !== undefined && v !== '' && !isNaN(v) ? 'ABCDEFGH'[+v] : v;
const tcLong = r => ['short', 'long'].includes(r.type) || (/^numer/.test(r.type) && r.right == null);
const tcAnswers = (rows, typed) => tcSheet(TC_HEAD, rows.map(r => [r.who, r.from, r.title, r.topic, r.q, r.type, tcLong(r) ? (typed ? r.ans : r.blank ? '' : '(written answer)') : tcOpt(r, r.ans), tcLong(r) ? '' : tcOpt(r, r.right), r.score == null ? 'not marked' : +(+r.score).toFixed(2), r.marks, Math.round(r.t / 1000), r.conf === 'test' ? '' : r.conf, r.ch, r.try, String(r.at).slice(0, 10)]));
function tcSummary(rows, S){
  const P = (l, f) => { const x = l.filter(r => r.from === f); return x.length ? Math.round(100 * tcMean(x.map(r => r.score))) : ''; }, out = [];
  tcGroup(tcFirst(rows), r => r.who).forEach((l, who) => { const s = S && S.find(s => s.m.name === who); tcGroup(l, r => r.topic).forEach((x, topic) => out.push([who, topic, x.length, Math.round(100 * tcMean(x.map(r => r.score))), P(x, 'homework'), P(x, 'test'), P(x, 'practice'), Math.round(tcMean(x.map(r => r.t)) / 1000), x.filter(r => r.conf === 'sure' && r.score === 0).length, s ? (s.avg == null ? '' : Math.round(100 * s.avg)) : '', s ? s.miss : '', s ? s.late : ''])); });
  if (S) S.filter(s => !out.some(o => o[0] === s.m.name)).forEach(s => out.push([s.m.name, '(no answers yet)', 0, '', '', '', '', '', '', '', s.miss, s.late]));
  return tcSheet(['username', 'topic', 'answers', 'percent_right', 'homework_percent', 'test_percent', 'practice_percent', 'avg_seconds', 'sure_but_wrong', 'student_average_percent', 'student_missing_work', 'student_late_work'], out);
}
const tcPrompt = name => `You are helping a teacher understand how their class is doing. I'm giving you CSV data from zeroBloat for the class "${name}", covering the last 30 days.

There are two kinds of file:
- summary: one row per student per topic. percent_right is over that student's first tries. homework_percent, test_percent and practice_percent split it by where the answer came from. sure_but_wrong counts answers they said they were sure of and got wrong, which usually means a misconception. student_average_percent, student_missing_work and student_late_work describe the student as a whole, so they repeat on each of their rows.
- answers: one row per question answered. score goes from 0 to 1. For multiple choice, answer and right_answer are option letters. confidence is sure, unsure or guess.

Tell me:
1. How the class is doing overall, in three sentences.
2. The three topics to teach again first, and why, with the numbers. Ignore anything with fewer than 20 answers across the class.
3. For each student who needs help: what they're weak on, whether it looks like not knowing, a misconception, rushing or not doing the work, and one thing to try. Skip students who are fine, apart from one line naming them.
4. Three small groups I could teach together, and what each group should do.
5. Wrong answers several students share, and the mistake behind them.

Use only the data. Say so when there's too little to judge, and don't guess about anything outside it, such as home life or ability. Quote the numbers you rely on.

Then write 10 follow-up questions on the weakest topics, as one JSON code block I can paste back into zeroBloat, exactly in this shape:
[{"topic": "same topic name as in the data", "kind": "mcq", "stem": "question text", "options": ["a", "b", "c", "d"], "answer": 0, "solution": "why it's right", "marks": 1},
 {"topic": "...", "kind": "numerical", "stem": "...", "accepted": ["7/2", "3.5"], "solution": "...", "marks": 1},
 {"topic": "...", "kind": "short", "stem": "...", "solution": "model answer", "marks": 2}]
answer is the position of the right option, counting from 0. Maths goes between $ signs. Check each answer by working it out.

The data:
`;
const tcStamp = () => tcLocal(Date.now()).slice(0, 10), tcFile = (d, k) => `${slug(d.class.name) || 'class'}-${k}-${tcStamp()}.csv`;
async function tcTyped(rows){   // long answers are only fetched when someone asks for them
  const got = {}; for (const id of new Set(rows.filter(r => r.a && tcLong(r) && !r.blank).map(r => r.a))) { const f = await Cloud.rpc('class_assignment', {p_assignment: id}); f.answers.forEach(w => { got[id + w.u + w.try] = w.answers; }); }
  return rows.map(r => r.a && tcLong(r) ? {...r, ans: ((got[r.a + r.u + r.try] || {})[r.i] || {}).r} : r);
}
async function tcBackup(b){
  b.disabled = true; try { const d = await tcLoad(TC.id, true); download(tcFile(d, 'answers'), tcAnswers(await tcTyped(TC.rows), true)); await new Promise(r => setTimeout(r, 400)); download(tcFile(d, 'summary'), tcSummary(TC.rows, tcOk().map(tcStudent)));
    await Cloud.rpc('class_update', {p_class: d.class.id, p: {backed_up: true}}); toast('Two files saved. Keep them somewhere safe: they have your students\' results in them.', 6000); await tcAgain(); } catch(x) { toast(x.message, 5000); b.disabled = false; }
}
function tcParse(text){
  const R = []; let r = [], c = '', q = false; text = text.replace(/^\ufeff/, '');
  for (let i = 0; i < text.length; i++) { const x = text[i]; if (q) { if (x === '"') { if (text[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; } else if (x === '"') q = true; else if (x === ',') { r.push(c); c = ''; } else if (x === '\n') { r.push(c.replace(/\r$/, '')); R.push(r); r = []; c = ''; } else c += x; }
  if (c || r.length) { r.push(c); R.push(r); } const un = v => /^'[=+\-@\t\r]/.test(v) ? v.slice(1) : v, H = (R.shift() || []).map(h => h.trim());
  if (!['username', 'topic', 'score'].every(h => H.includes(h))) throw new Error('That isn\'t an answers file from zeroBloat. Pick the one with "answers" in its name.');
  const at = k => H.indexOf(k); return R.filter(r => r.length >= 3).map(r => ({who: un(r[at('username')]), from: r[at('source')], topic: un(r[at('topic')]), score: r[at('score')] === 'not marked' ? null : +r[at('score')], try: +r[at('try')] || 1, conf: r[at('confidence')], t: (+r[at('seconds')] || 0) * 1000, at: r[at('date')]})).filter(r => r.score == null || !isNaN(r.score));
}
function tcDownload(box, d){
  const n = TC.rows.length;
  box.innerHTML = tcBar(d) + `<div class="card cljoin"><h2>Back up this month</h2><p>Your results stay here for <b>30 days</b>, then they're gone from this page. A backup saves two files: every answer, and a summary by student and topic. ${d.class.backup_at ? `You last backed up on <b>${clDay(d.class.backup_at)}</b>.` : 'You haven\'t backed up this class yet.'}</p><button class="btn pri" data-tc="backup" ${n ? '' : 'disabled'}>Back up now</button><p class="small muted">zeroBloat keeps the month before that a little longer in case of accidents. Ask whoever runs the site. After two months it's deleted for good.</p></div>
    <h2>Ask a chatbot about your class</h2><p>Copies a prompt with your class's numbers already in it. Paste it into the chatbot your school allows. It uses usernames, not real names, and written answers are left out.</p><div class="row"><button class="btn pri" data-tc="ask" ${n ? '' : 'disabled'}>Copy prompt with the summary</button><button class="btn" data-tc="prompt">Copy the prompt only</button></div><p class="small muted">It also writes ten follow-up questions. Paste those into <a href="#/class/${d.class.id}/new">new work</a>, check them, and set them.</p>
    <h2>One file at a time</h2><div class="row"><button class="btn" data-tc="sum" ${n ? '' : 'disabled'}>Summary CSV</button><button class="btn" data-tc="ans" ${n ? '' : 'disabled'}>Every answer CSV</button><label class="toggle"><input type="checkbox" id="tctyped"><span>Include written answers</span></label></div>
    <h2>Compare with an old month</h2><p>Open an answers file you saved before, and the topic table shows then next to now. The file is read on this device and isn't uploaded.</p><button class="btn" data-tc="old">Open an old backup</button>${TC.old ? ` <span class="small muted">${esc(TC.old.name)} is open.</span>` : ''}`;
  app().onclick = async e => { const b = e.target.closest('[data-tc]'); if (!b) return; const k = b.dataset.tc, S = () => tcOk().map(tcStudent);
    if (k === 'backup') return tcBackup(b); if (k === 'prompt') return tcCopy(tcPrompt(d.class.name), 'Copied. Add the CSV files to the same message.'); if (k === 'ask') return tcCopy(tcPrompt(d.class.name) + tcSummary(TC.rows, S()).slice(1), 'Copied. Paste it into your chatbot.');
    if (k === 'sum') download(tcFile(d, 'summary'), tcSummary(TC.rows, S())); if (k === 'ans') { b.disabled = true; try { const t = $('#tctyped').checked; download(tcFile(d, 'answers'), tcAnswers(t ? await tcTyped(TC.rows) : TC.rows, t)); } catch(x) { toast(x.message, 5000); } b.disabled = false; }
    if (k === 'old') { const i = document.createElement('input'); i.type = 'file'; i.accept = '.csv,text/csv'; i.id = 'tcold'; i.onchange = async () => { try { const f = i.files[0], rows = tcParse(await f.text()); TC.old = {name: f.name, T: tcTopics(rows)}; location.hash = '#/class/' + d.class.id; } catch(x) { toast(x.message, 6000); } }; i.click(); } };
}

/* ---- settings ---- */
function tcSettings(box, d){
  const c = d.class;
  box.innerHTML = `<form class="acf" id="tcs"><label>Class name<input class="inp" name="n" maxlength="60" value="${esc(c.name)}" required></label><div><button class="btn">Save the name</button></div></form>
    <h2>Class code</h2><p class="clbig mono">${clCode(c.code)}</p><label class="toggle"><input type="checkbox" id="tcon" ${c.code_on ? 'checked' : ''}><span><b>People can join with it</b><small>Turn it off once everyone is in.</small></span></label><div class="row"><button class="btn" data-tc="link">Copy a link</button><button class="btn" data-tc="newcode">Make a new code</button></div><p class="small muted">The person who runs the site can also add students for you.</p>
    <h2>Finished with this class?</h2><p class="small muted">Archiving hides it from students. You can bring it back.</p><button class="btn" data-tc="arch">${c.archived ? 'Bring it back' : 'Archive it'}</button>
    <h2>Delete</h2><p class="small muted">Deletes the class, its work and all its results for everyone, right away. Students keep their own answers.</p><button class="btn bad" data-tc="del">Delete this class</button>`;
  const up = p => Cloud.rpc('class_update', {p_class: c.id, p}), re = async () => { await Cls.refresh(); };
  $('#tcs').onsubmit = e => { e.preventDefault(); tcDo($('button', e.target), async () => { await up({name: e.target.n.value}); await re(); }, 'Saved.'); };
  $('#tcon').onchange = e => tcDo(e.target, () => up({code_on: e.target.checked}), 'Saved.');
  app().onclick = async e => { const b = e.target.closest('[data-tc]'); if (!b) return; const k = b.dataset.tc; if (k === 'link') tcCopy(tcLink(d), 'Link copied.');
    if (k === 'newcode' && await adAsk('Make a new code?', '<p>The old one and links with it stop working. Students already in stay in.</p>', 'New code')) tcDo(b, async () => { await up({new_code: true}); await re(); });
    if (k === 'arch') tcDo(b, async () => { await up({archived: !c.archived}); await re(); }, c.archived ? 'It\'s back.' : 'Archived.');
    if (k === 'del') { const f = await adAsk(`Delete ${esc(c.name)}?`, `<p>It can't be undone.${c.backup_at ? '' : ' <b>You haven\'t backed it up.</b>'}</p><label>Type <b>${esc(c.name)}</b> to confirm<input class="inp" name="n" autocomplete="off" required></label>`, 'Delete for good', true); if (!f) return; if (f.n.trim() !== c.name) return toast('That name doesn\'t match, so nothing was deleted.');
      b.disabled = true; try { for (const x of d.modules) { const fl = await Cloud.rpc('class_module_remove', {p_class: c.id, p_id: x.id}); if (fl) await Cloud.dropFile(fl); } await up({delete: true}); TC.id = ''; TC.d = null; await re(); toast('Deleted.'); location.hash = '#/class'; } catch(x) { toast(x.message, 5000); b.disabled = false; } } };
}

/* ---- setting work ---- */
const tcDraft = () => (TC.drafts || {})[TC.id];
const tcKeep = () => DB.set(AK('drafts'), TC.drafts);
const tcBlank = () => { const d = new Date(Date.now() + 3 * DAY); d.setHours(20, 0, 0, 0); return {kind: 'homework', title: '', note: '', due: tcLocal(d), opens: '', limit: 30, auto: true, items: [], lessons: [], src: '', ch: ''}; };
const TC_BLOCKS = ['md', 'text', 'table', 'plot', 'image', 'svg'];
const tcFits = (q, kind) => ['mcq', 'numerical', 'numeric', 'short', 'long'].includes(q.kind) && q.stem && (q.kind !== 'mcq' || (Array.isArray(q.options) && q.options.length > 1 && q.options.length < 9 && typeof q.answer === 'number')) && (kind !== 'test' || (q.blocks || []).every(b => TC_BLOCKS.includes(b.type)));
function tcItem(m, c, q){
  const o = {}; ['id', 'kind', 'stem', 'options', 'answer', 'accepted', 'tolerance', 'unit', 'solution', 'feedback', 'passage', 'fmt', 'level', 'blocks', 'source', 'slowMs', 'expected_latency_ms', 'desmos'].forEach(k => { if (q[k] !== undefined && q[k] !== null) o[k] = q[k]; });
  o.marks = Math.min(100, Math.max(.25, +q.marks || 1)); if (o.fmt !== 'html') delete o.fmt;
  return {q: o, topic: String(c.title || '').slice(0, 140), ct: String(c.title || '').slice(0, 140), mid: c._mid || m.id, cid: c._cid || c.id, math: bbOn(m) && bbSec(c) === 'math', ...(q.full || /^cb-/.test(q.id) ? {full: true} : {})};
}
const tcKey = x => x.mid + '/' + x.q.id;
/* ten questions and a lesson on what went badly */
async function tcCatch(T){
  await tcDrafts(); const d = tcBlank(), used = new Set(TC.d.assignments.flatMap(a => a.q.map(q => q.mid + '/' + q.id))), per = Math.max(3, Math.ceil(10 / T.length)), miss = [];
  T.slice(0, 4).forEach(t => { const p = tcChap(t); if (!p) { miss.push(t.k); return; } const Q = shuffle(p.c.questions.filter(q => tcFits(q) && (!(q.full || /^cb-/.test(q.id)) || Cloud.may().full_sat))).map(q => tcItem(p.m, p.c, q)).sort((a, b) => used.has(tcKey(a)) - used.has(tcKey(b))); d.items.push(...Q.slice(0, per)); const s = p.c.submodules[0]; if (s) d.lessons.push({mid: p.c._mid, cid: p.c._cid, sid: s.id, title: `${p.c.title}: ${s.title}`.slice(0, 200)}); });
  d.title = ('Catch up: ' + T.map(t => t.k).slice(0, 3).join(', ')).slice(0, 140); const have = tcDraft(); if (have && have.items.length && !await adAsk('Replace the work you were making?', '<p>You have some half made for this class.</p>', 'Replace it', true)) return;
  TC.drafts[TC.id] = d; await tcKeep(); if (miss.length) toast(`No questions of yours match ${miss.join(', ')}. Write or paste some.`, 6000); location.hash = `#/class/${TC.id}/new`;
}
async function tcDrafts(){ if (!TC.drafts || TC.who !== ACCT) { TC.drafts = (await DB.get(AK('drafts'))) || {}; TC.who = ACCT; } return TC.drafts; }
async function tcNew(box, d){
  const all = await tcDrafts(), D = all[TC.id] = all[TC.id] || tcBlank(), S = subjects().filter(s => s._mods.some(m => !m._preview && !m._cls)), test = D.kind === 'test'; if (!box.isConnected) return;
  const m = S.find(s => s.id === D.src) || S[0], c = m && (chapById(m, D.ch) || m.chapters.find(c => c.questions.length) || m.chapters[0]), full = Cloud.may().full_sat, have = new Set(D.items.map(tcKey));
  const pool = c ? c.questions.filter(q => tcFits(q, D.kind) && (full || !(q.full || /^cb-/.test(q.id)))) : [], noFull = D.items.some(x => x.full) ? tcIn().filter(m => !m.full).map(m => m.name) : [], old = {}; d.assignments.forEach(a => a.q.forEach(q => { old[q.mid + '/' + q.id] = a.title; }));
  box.innerHTML = `<form id="tcf" class="tcnew"><div class="seg" role="group" aria-label="What kind"><button type="button" class="btn ${test ? '' : 'on pri'}" data-n="homework" aria-pressed="${!test}">Homework</button><button type="button" class="btn ${test ? 'on pri' : ''}" data-n="test" aria-pressed="${test}">Test</button></div>
    <p class="small muted">${test ? 'Everyone gets the same questions. No answers are shown until results are out, and the server does the marking.' : 'Students see the answer after each question, so their first try is the one that counts.'}</p>
    <div class="acf tcwide"><label>Title<input class="inp" name="title" maxlength="140" value="${esc(D.title)}" placeholder="${test ? 'Chapter 4 test' : 'Demand and supply homework'}"></label><label>Note to students<textarea class="inp" name="note" rows="2" maxlength="1000">${esc(D.note)}</textarea></label>
      <div class="row tcdates">${test ? `<label>Opens<input class="inp" type="datetime-local" name="opens" value="${esc(D.opens)}"><small class="muted">Empty means right away</small></label>` : ''}<label>${test ? 'Closes' : 'Due'}<input class="inp" type="datetime-local" name="due" value="${esc(D.due)}"></label>${test ? `<label>Minutes<input class="inp" type="number" name="limit" min="1" max="600" value="${esc(D.limit)}"><small class="muted">Empty means no limit</small></label>` : ''}</div>
      ${test ? `<label class="toggle"><input type="checkbox" name="auto" ${D.auto ? 'checked' : ''}><span><b>Release results by itself</b><small>When the last person's time is up. Otherwise you press Release.</small></span></label>` : ''}</div>
    <h2>${test ? '' : D.lessons.length ? `${clS(D.lessons.length, 'lesson')} and ` : ''}${clS(D.items.length, 'question')}</h2>
    ${D.lessons.map((l, i) => `<div class="card clrow"><div><span class="pill">Lesson</span> ${esc(l.title)}</div><button type="button" class="btn sm ghost" data-n="rml" data-i="${i}">Remove</button></div>`).join('')}
    ${D.items.map((x, i) => `<div class="card clrow"><div>${i + 1}. ${esc(qPlain(x.q).slice(0, 130))}<div class="small muted">${esc(x.topic)}, ${x.q.kind === 'mcq' ? 'multiple choice' : x.q.accepted || typeof x.q.answer === 'number' ? 'number' : 'written, you mark it'}, ${clS(x.q.marks, 'mark')}</div></div><button type="button" class="btn sm ghost" data-n="see" data-i="${i}">See</button><button type="button" class="btn sm ghost" data-n="rm" data-i="${i}">Remove</button></div>`).join('') || `<div class="empty">Pick questions below.</div>`}
    ${noFull.length ? `<div class="callout trap"><div class="lbl">Full SAT questions</div>${esc(noFull.join(', '))} can't open this, because it has questions from the full SAT and they don't have it. Ask whoever runs the site, or use other questions.</div>` : ''}
    <div class="row" style="margin:18px 0"><button class="btn pri big" ${D.items.length + (test ? 0 : D.lessons.length) ? '' : 'disabled'}>${test ? 'Set the test' : 'Set the homework'}</button><button type="button" class="btn ghost" data-n="clear">Start over</button></div></form>
    <h2>Add from your modules</h2>${m ? `<div class="row mkbar"><select class="inp" id="tcm" aria-label="Subject">${S.map(s => `<option value="${esc(s.id)}" ${s === m ? 'selected' : ''}>${esc(modTitle(s))}</option>`).join('')}</select><select class="inp" id="tcc" aria-label="Chapter">${m.chapters.map(x => `<option value="${esc(x.id)}" ${x === c ? 'selected' : ''}>${esc(x.title)} (${x.questions.length})</option>`).join('')}</select><button class="btn" data-n="rand">Add 5 at random</button></div>
      ${!test && c.submodules.length ? `<details class="log"><summary>Lessons in ${esc(c.title)}</summary><div class="body">${c.submodules.map(s => { const on = D.lessons.some(l => l.mid === c._mid && l.cid === c._cid && l.sid === s.id); return `<label class="toggle"><input type="checkbox" data-l="${esc(s.id)}" ${on ? 'checked' : ''}><span>${esc(s.title)}</span></label>`; }).join('')}</div></details>` : ''}
      <div class="tcpool">${pool.slice(0, 300).map((q, i) => { const k = c._mid + '/' + q.id; return `<label class="toggle"><input type="checkbox" data-q="${i}" ${have.has(k) ? 'checked' : ''}><span>${esc(qPlain(q).slice(0, 170))}<small>${[q.level && esc(q.level), q.kind === 'mcq' ? 'multiple choice' : q.accepted || typeof q.answer === 'number' ? 'number' : 'written', old[k] && 'already in ' + esc(old[k])].filter(Boolean).join(', ')}</small></span></label>`; }).join('') || '<p class="muted">No questions here that would work.</p>'}</div>` : '<p class="muted">You have no modules yet. <a href="#/make">Make one</a>, or write questions below.</p>'}
    <h2>Write one</h2><form class="acf tcwide" id="tcw"><label>Question<textarea class="inp" name="stem" rows="2" maxlength="4000" required></textarea></label><label>Topic<input class="inp" name="topic" maxlength="140" list="tctop" value="${esc(c ? c.title : '')}" required></label><datalist id="tctop">${[...new Set(TC.rows.map(r => r.topic))].map(t => `<option value="${esc(t)}">`).join('')}</datalist>
      <label>Options, one on each line, with a * in front of the right one. Leave empty for a number or written answer<textarea class="inp" name="opts" rows="4" placeholder="Price goes down&#10;* Price goes up"></textarea></label><div class="row tcdates"><label>Right number, if it's a number<input class="inp" name="num" placeholder="7/2"></label><label>Marks<input class="inp" type="number" name="marks" min="0.25" max="100" step="0.25" value="1"></label></div><label>Explanation or model answer<textarea class="inp" name="sol" rows="2" maxlength="6000"></textarea></label><p class="acerr" role="alert"></p><div><button class="btn">Add it</button></div></form>
    <h2>Paste questions from a chatbot</h2><form class="acf tcwide" id="tcp"><textarea class="inp" name="j" rows="4" aria-label="Questions" placeholder="Paste the whole code block here" required></textarea><p class="small muted">The prompt on the <a href="#/class/${d.class.id}/download">Download</a> page asks for them in the right shape. Read each one before you set it: chatbots get answers wrong.</p><p class="acerr" role="alert"></p><div><button class="btn">Add them</button></div></form>`;
  const f = $('#tcf'), redraw = async () => { await tcKeep(); const y = scrollY; await tcNew(box, d); window.scrollTo(0, y); }, add = x => { if (D.items.length >= 100) { toast('100 questions is the most for one piece of work.'); return false; } if (!D.items.some(y => tcKey(y) === tcKey(x))) D.items.push(x); return true; };
  f.oninput = e => { const n = e.target.name; if (!n) return; D[n] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; tcKeep(); };
  f.onsubmit = async e => { e.preventDefault(); const b = $('.btn.big', f); if (!D.title.trim()) { toast('Give it a title first.'); f.title.focus(); return; } const due = new Date(D.due), op = test && D.opens ? new Date(D.opens) : null; if (!D.due || isNaN(due) || due <= Date.now()) return toast(`The ${test ? 'closing' : 'due'} time has to be in the future.`); if (op && op >= due) return toast('It has to open before it closes.');
    const bad = test ? D.items.filter(x => !tcFits(x.q, 'test')) : []; if (bad.length) return toast(`${clS(bad.length, 'question')} can't go in a test, because ${bad.length === 1 ? 'it has' : 'they have'} an interactive that could give the answer away.`, 6000);
    b.disabled = true; b.textContent = 'Setting it…'; try { if (!test) for (const id of new Set(D.lessons.map(l => l.mid))) if (!d.modules.some(x => x.src === id)) await tcGive(d.class.id, realMod(id));   // a lesson can only be opened if the class has its module
      const id = await Cloud.rpc('class_assign', {p_class: d.class.id, p: {kind: D.kind, title: D.title.trim(), note: D.note, items: D.items, lessons: test ? [] : D.lessons, due_at: due.toISOString(), ...(op ? {opens_at: op.toISOString()} : {}), ...(test && +D.limit ? {limit_min: Math.round(+D.limit)} : {}), auto_release: !!D.auto}});
      delete all[TC.id]; await tcKeep(); await tcLoad(d.class.id, true); Cls.refresh().catch(() => {}); toast('Set. Students see it when they next open zeroBloat.'); location.hash = `#/class/${d.class.id}/a/${id}`; } catch(x) { toast(x.message, 6000); b.disabled = false; b.textContent = test ? 'Set the test' : 'Set the homework'; } };
  app().onchange = e => { const t = e.target; if (t.id === 'tcm') { D.src = t.value; D.ch = ''; redraw(); } if (t.id === 'tcc') { D.ch = t.value; redraw(); }
    if (t.dataset.q) { const x = tcItem(m, c, pool[+t.dataset.q]); if (t.checked) add(x); else D.items = D.items.filter(y => tcKey(y) !== tcKey(x)); redraw(); }
    if (t.dataset.l) { const s = c.submodules.find(s => s.id === t.dataset.l); if (t.checked) { if (D.lessons.length < 30) D.lessons.push({mid: c._mid, cid: c._cid, sid: s.id, title: `${c.title}: ${s.title}`.slice(0, 200)}); } else D.lessons = D.lessons.filter(l => !(l.mid === c._mid && l.cid === c._cid && l.sid === s.id)); redraw(); } };
  app().onclick = async e => { const b = e.target.closest('[data-n]'); if (!b) return; const k = b.dataset.n, i = +b.dataset.i;
    if (k === 'homework' || k === 'test') { D.kind = k; redraw(); } if (k === 'rm') { D.items.splice(i, 1); redraw(); } if (k === 'rml') { D.lessons.splice(i, 1); redraw(); } if (k === 'see') modal(`<div class="qwrap">${qReview(D.items[i].q, null)}</div><button class="btn" data-close>Close</button>`);
    if (k === 'rand') { shuffle(pool.filter(q => !have.has(c._mid + '/' + q.id))).sort((a, b) => !!old[c._mid + '/' + a.id] - !!old[c._mid + '/' + b.id]).slice(0, 5).every(q => add(tcItem(m, c, q))); redraw(); }
    if (k === 'clear' && (!D.items.length || await adAsk('Start over?', '<p>This clears what you\'ve picked.</p>', 'Clear it', true))) { all[TC.id] = tcBlank(); redraw(); } };
  $('#tcw').onsubmit = e => { e.preventDefault(); const w = e.target, L = w.opts.value.split('\n').map(x => x.trim()).filter(Boolean), q = {stem: w.stem.value.trim(), topic: w.topic.value.trim(), marks: +w.marks.value || 1, solution: w.sol.value.trim()}; 
    if (L.length) { const r = L.findIndex(x => x.startsWith('*')); Object.assign(q, {kind: 'mcq', options: L.map(x => x.replace(/^\*\s*/, '')), answer: r}); if (L.length < 2 || r < 0 || L.filter(x => x.startsWith('*')).length > 1) { $('.acerr', w).textContent = 'Write at least two options and put a * in front of exactly one of them.'; return; } } else if (w.num.value.trim()) { Object.assign(q, {kind: 'numerical', accepted: [w.num.value.trim()]}); } else q.kind = 'short';
    try { const [x] = tcOwn([q]); if (add(x)) redraw(); } catch(y) { $('.acerr', w).textContent = y.message; } };
  $('#tcp').onsubmit = e => { e.preventDefault(); const w = e.target; try { let j = JSON.parse(pastedJSON(w.j.value)); if (!Array.isArray(j)) j = j.questions || (j.chapters || []).flatMap(c => (c.questions || []).map(q => ({topic: c.title, ...q}))); const L = tcOwn(j); L.every(add); toast(`${clS(L.length, 'question')} added. Read them before you set them.`, 5000); redraw(); } catch(y) { $('.acerr', w).textContent = y instanceof SyntaxError ? 'That isn\'t complete. Copy the whole code block and paste it again.' : y.message; } };
}
/* questions typed or pasted in, checked one by one */
function tcOwn(list){
  if (!Array.isArray(list) || !list.length) throw new Error('There are no questions in that.'); if (list.length > 100) throw new Error('That\'s more than 100 questions.');
  return safeModule({id: 'w', chapters: [{id: 'w', questions: list}]}).chapters[0].questions.map((q, i) => { const no = t => { throw new Error(`Question ${i + 1} ${t}`); }; if (!q || typeof q !== 'object') no('isn\'t a question.');
    const o = {id: 'own-' + uid(), kind: q.kind === 'numeric' ? 'numerical' : q.kind || (q.options ? 'mcq' : 'short'), stem: String(q.stem || q.question || '').trim(), marks: Math.min(100, Math.max(.25, +q.marks || 1)), solution: String(q.solution || q.explanation || '')}; if (!o.stem) no('has no text.');
    if (o.kind === 'mcq') { const opts = Array.isArray(q.options) ? q.options.map(String) : no('has no options.'); let a = q.answer; if (typeof a === 'string') a = /^[A-Ha-h]$/.test(a.trim()) ? 'ABCDEFGH'.indexOf(a.trim().toUpperCase()) : opts.indexOf(a); if (opts.length < 2 || opts.length > 8) no('needs 2 to 8 options.'); if (!Number.isInteger(a) || a < 0 || a >= opts.length) no('doesn\'t say which option is right.'); o.options = opts; o.answer = a; }
    else if (o.kind === 'numerical') { const acc = (Array.isArray(q.accepted) ? q.accepted : [q.answer]).filter(x => x != null).map(String); if (!acc.length || acc.some(x => isNaN(gridNum(x)))) no('needs a right answer that is a number or a fraction, like 7/2.'); o.accepted = acc; if (q.unit) o.unit = String(q.unit); }
    else if (!['short', 'long'].includes(o.kind)) no('is a kind zeroBloat doesn\'t have here. Use mcq, numerical or short.');
    const topic = String(q.topic || 'Other').slice(0, 140), t = TC.rows.find(r => r.topic === topic && r.mid); return {q: o, topic, ct: topic, mid: t ? t.mid : '', cid: t ? t.cid : '', math: false}; });
}
