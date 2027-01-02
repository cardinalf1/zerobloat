/* ---------- classes: the student's side ----------
   The server holds the classes, the work and the marks (supabase/migrations/*_classes.sql). This device keeps a copy of the list and of homework
   that's waiting, so homework can be done offline and handed in later. Tests need the internet: their questions arrive without answers and are marked on the server. */
const Cls = (() => {
  let D = null, W = {}, at = 0, code = '', timer = null, busy = null;
  const REV = {};                                             // results already fetched while the app is open
  try { code = sessionStorage.getItem('zb_join') || ''; } catch(e) {}
  const keep = () => ACCT ? DB.set(AK('work'), W) : Promise.resolve();
  async function load(){ const a = Cloud.uid(); at = 0; for (const k in REV) delete REV[k]; D = a ? (await DB.get('classes@' + a)) || null : null; W = a ? (await DB.get('work@' + a)) || {} : {}; }
  const joined = () => ((D && D.classes) || []).filter(c => c.state === 'joined'), invited = () => ((D && D.classes) || []).filter(c => c.state === 'invited');
  const teaching = () => (D && D.teaching) || [], teacher = () => !!(D && D.teacher) || !!Cloud.may().teacher;
  const find = id => { for (const c of joined()) { const w = c.work.find(w => w.id === id); if (w) return {c, w}; } return null; };
  function setCode(c){ code = String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12); try { code ? sessionStorage.setItem('zb_join', code) : sessionStorage.removeItem('zb_join'); } catch(e) {} }
  function badge(){ const b = $('#classbtn'); if (b) b.hidden = !(Cloud.uid() && (teacher() || joined().length || invited().length)); }

  /* questions from a teacher are cleaned like any module file from someone else */
  function clean(r){
    if (!r.items) return r;
    const qs = safeModule({id: 'w', chapters: [{id: 'w', questions: r.items.map(i => i.q || {})}]}).chapters[0].questions, id = s => safeStr(String(s == null ? '' : s)).replace(/[\/%?#]/g, '-');
    r.items = r.items.map((i, k) => ({q: {...qs[k], id: qs[k].id || 'q' + k}, topic: String(i.topic || i.ct || ''), mid: id(i.mid), cid: id(i.cid), math: !!i.math, sec: +i.sec || 0, ...(Array.isArray(i.key) ? {key: i.key.map(k => ({p: String(k.p), m: +k.m || 0}))} : {})}));
    r.lessons = (r.lessons || []).map(l => ({mid: id(l.mid), cid: id(l.cid), sid: id(l.sid), title: String(l.title || '')}));
    return r;
  }
  /* a module has its own id in each class, so a question or lesson has to be looked up through the class it came from */
  const local = (c, mid) => { const x = ((c && c.modules) || []).find(x => x.src === mid); return x && realMod(x.lid) ? x.lid : x ? '' : mid; };
  function place(c, mid, cid){ const id = local(c, mid), m = id && realMod(id) ? modById(id) : null, v = m && m._ckey ? m._ckey[id + '/' + cid] : null; return v ? {m, c: v, id} : null; }
  const lessonRead = (c, w, k) => { const l = w.c.lessons[k], p = place(c, l.mid, l.cid); return (w.lessons || {})[k] || (p && P.read[p.id + '/' + l.cid + '/' + l.sid]) || 0; };

  /* ---- sending ---- */
  async function push(me){
    for (const id of Object.keys(W)) {
      const w = W[id]; if (!w.dirty || w.stuck || !w.c) continue;
      const hit = find(id), v = w.v, read = {}; w.c.lessons.forEach((l, k) => { if (lessonRead(hit && hit.c, w, k)) read[k] = 1; });
      try {
        const r = clean(await Cloud.rpc('work_save', {p_assignment: id, p_try: w.try, p_answers: w.answers, p_lessons: read, p_done: !!w.done})); if (Cloud.uid() !== me) return;
        if (r.mode === 'review') REV[id] = r;
        if (w.v === v) { w.dirty = false; if (r.mode !== 'do') delete W[id]; at = 0; }
      } catch(e) { if (!e.status || e.status === 401 || e.status === 429 || e.status >= 500) throw e; w.stuck = e.message; }
      await keep();
    }
  }
  const send = () => { clearTimeout(timer); if (busy) return busy.then(send); const me = Cloud.uid(); if (!me || !online()) return Promise.resolve(false); busy = push(me).then(() => true, () => false).then(x => { busy = null; return x; }); return busy; };
  function touch(w, now){ w.dirty = true; w.v = (w.v || 0) + 1; delete w.stuck; keep(); clearTimeout(timer); if (now) return send(); timer = setTimeout(send, 4000); }

  /* ---- fetching ---- */
  async function refresh(){ const me = Cloud.uid(), r = await Cloud.rpc('my_classes'); if (Cloud.uid() !== me) return D; D = r; at = Date.now(); await DB.set('classes@' + me, D); badge(); return D; }
  async function mods(me){
    const want = {}; let n = 0;
    joined().forEach(c => c.modules.forEach(x => { if (x.file) want[x.lid] = {...x, by: c.name}; }));
    for (const id in want) { const x = want[id], L = realMod(id); if (L && L._cls && L._cls.hash === x.hash) continue;
      try { const d = await Cloud.download(x); if (Cloud.uid() !== me) return n; d.id = id; Cloud.place(d, {_cls: {hash: x.hash, by: x.by}}); n++; } catch(e) { if (!e.status) throw e; } }
    for (const m of modules.slice()) if (m._cls && !want[m.id]) { modules.splice(modules.indexOf(m), 1); n++; }   // left the class, or the teacher took it back
    if (n) { await DB.set(AK('modules'), modules); modulesChanged(); }
    return n;
  }
  async function ahead(me){   // homework is fetched before it's opened, so it can be done with no internet
    const on = {}; let k = 0; joined().forEach(c => c.work.forEach(w => { if (w.kind === 'homework' && !w.done_at) on[w.id] = w; }));
    for (const id of Object.keys(W)) if (!id.startsWith('t:') && !on[id] && !W[id].dirty) delete W[id];
    for (const id in on) { if (W[id] || on[id].hold || on[id].locked || new Date(on[id].opens_at) > Date.now() || k++ >= 6) continue;
      try { const r = clean(await Cloud.rpc('work_open', {p_assignment: id})); if (Cloud.uid() !== me) return; if (r.mode === 'do') W[id] = {c: {...r, answers: undefined}, try: r.try, answers: r.answers || {}, lessons: r.read || {}}; } catch(e) { if (!e.status) throw e; } }
    await keep();
  }
  async function sync(me, force){
    const dirty = Object.values(W).some(w => w.dirty && !w.stuck); if (dirty) await send();
    if (!force && at && Date.now() - at < 3e5) return 0;
    const was = canon({...(D || {}), now: 0}); await refresh(); if (Cloud.uid() !== me) return 0;
    const n = await mods(me); await ahead(me); return n + (canon({...D, now: 0}) === was ? 0 : 1);
  }
  return {load, sync, refresh, send, touch, clean, place, lessonRead, find, joined, invited, teaching, teacher, badge, keepCode: setCode, code: () => code, rev: REV, work: () => W, keep, data: () => D, all: async () => { const me = Cloud.uid(); await sync(me, true); },
    unsent: () => Object.values(W).some(w => w.dirty) ? ['homework answers'] : []};
})();
const clWhen = t => new Date(t).toLocaleString([], {weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit'});
const clDay = t => new Date(t).toLocaleDateString([], {day: 'numeric', month: 'short'});
const clS = (n, w, many) => `${n} ${n === 1 ? w : many || w + 's'}`;
const clErr = (box, e) => { if (box && box.isConnected) box.innerHTML = `<div class="empty">${esc(e.message)}</div>`; };
const clSees = ['The homework and tests they set you: your answers, marks and time.', 'Your practice and the lessons you\'ve read in modules they give the class, from the day you join.'];
const clNot = ['Your practice in anything else.', 'Your notes, flags, question banks and your own modules.', 'Anything from before you joined.'];

/* ---- on the home page ---- */
function clDue(w){ if (w.done_at && !w.can_retry) return ''; const d = new Date(w.due_at) - Date.now(); return d < 0 ? (w.kind === 'test' ? 'Closed' : 'Late. You can still hand it in.') : d < 36e5 * 36 ? 'Due ' + clWhen(w.due_at) : 'Due ' + clDay(w.due_at); }
/* grades that came back in the last week and haven't been opened on this device */
const clSeen = id => { let L = []; try { L = JSON.parse(localStorage.getItem('zb_grades') || '[]'); } catch(e) {} if (id && !L.includes(id)) try { localStorage.setItem('zb_grades', JSON.stringify([...L, id].slice(-200))); } catch(e) {} return L; };
const clBack = () => { const L = clSeen(); return Cls.joined().flatMap(c => c.work.filter(w => w.done_at && w.released && (w.hold || w.kind === 'test') && !L.includes(w.id) && Date.now() - new Date(w.released_at || w.due_at) < 7 * DAY).map(w => ({c, w}))); };
const clToDo = () => Cls.joined().flatMap(c => c.work.filter(w => (!w.done_at || w.can_retry) && !(Cls.work()[w.id] || {}).done && new Date(w.opens_at) <= Date.now() && !(w.kind === 'test' && new Date(w.due_at) < Date.now())).map(w => ({c, w}))).sort((a, b) => new Date(a.w.due_at) - new Date(b.w.due_at));
function homeClasses(){
  if (!Cloud.uid()) return '';
  const inv = Cls.invited(), due = clToDo(), T = Cls.teaching().filter(c => !c.archived && (c.leaving || c.to_mark)), note = Cls.joined().flatMap(c => c.notices.map(n => ({c, n}))).filter(x => Date.now() - new Date(x.n.at) < 4 * DAY).slice(0, 2);
  const got = clBack(); if (!inv.length && !due.length && !T.length && !note.length && !got.length) return '';
  return `<section class="clhome" aria-label="From your classes">
    ${inv.map(c => `<div class="card clrow"><div><b>${esc(c.teacher)} teaches ${esc(c.name)}</b><div class="small muted">You've been added to this class. Nothing is shared until you join.</div></div><a class="btn pri" href="#/class/${esc(c.id)}">Have a look</a></div>`).join('')}
    ${T.map(c => `<div class="card clrow"><div><b>${esc(c.name)}</b><div class="small ${c.leaving ? 'clwarn' : 'muted'}">${[c.leaving && `Results from last month start leaving on ${clDay(c.leaving)}. Back them up.`, c.to_mark && clS(c.to_mark, 'written answer') + ' to mark.'].filter(Boolean).join(' ')}</div></div><a class="btn" href="#/class/${esc(c.id)}${c.leaving ? '/download' : '/mark'}">${c.leaving ? 'Back up' : 'Mark'}</a></div>`).join('')}
    ${got.slice(0, 4).map(({c, w}) => `<div class="card clrow"><div><b>Your grade for ${esc(w.title)} is back${w.pct == null ? '' : `: ${w.pct}%`}</b><div class="small muted">${esc(c.name)}</div></div><a class="btn pri" href="#/work/${esc(w.id)}">See it</a></div>`).join('')}
    ${due.slice(0, 4).map(({c, w}) => `<div class="card clrow"><div><b>${esc(w.title)}</b><div class="small muted">${esc(c.name)}. ${clDue(w)}</div></div><a class="btn pri" href="#/work/${esc(w.id)}">${w.exam ? 'Open the exam' : w.kind === 'test' ? 'Take the test' : w.started ? 'Carry on' : 'Start'}</a></div>`).join('')}${due.length > 4 ? `<p class="small"><a href="#/class">${due.length - 4} more</a></p>` : ''}
    ${note.map(({c, n}) => `<div class="card clrow"><div><b>${esc(c.teacher)}, ${esc(c.name)}</b><div class="clnote">${esc(n.body)}</div></div></div>`).join('')}</section>`;
}

/* ---- joining ---- */
function clJoinCard(name, teacher, act){
  return `<div class="card cljoin"><h2>Join ${esc(name)}?</h2><p>Taught by <b>${esc(teacher)}</b>. If you don't know who that is, don't join.</p>
    <div class="clcols"><div><b>${esc(teacher)} will see</b><ul>${clSees.map(x => `<li>${x}</li>`).join('')}</ul></div><div><b>They won't see</b><ul>${clNot.map(x => `<li>${x}</li>`).join('')}</ul></div></div>
    <p class="small muted">Results are kept for two months. You can leave whenever you like, and they stop seeing your work straight away.</p><div class="row"><button class="btn pri" data-cl="${act}">Join ${esc(name)}</button><button class="btn ghost" data-cl="nojoin">No thanks</button></div></div>`;
}
async function viewJoin(code){
  code = String(code || Cls.code()).toUpperCase().replace(/[^A-Z0-9]/g, ''); crumbs([['Library', '#/'], ['Class', '#/class'], ['Join']]);
  app().innerHTML = '<div id="cl"><p class="muted">Looking for that class…</p></div>'; const box = $('#cl');
  if (!online()) { box.innerHTML = offNote('Joining a class needs the internet.'); return; }
  try {
    const r = await Cloud.rpc('class_peek', {p_code: code}); Cls.keepCode(''); if (!box.isConnected) return;
    if (!r) { box.innerHTML = `<div class="empty"><b>No class has that code.</b><br>Check it with your teacher. <a href="#/class">Try again</a></div>`; return; }
    if (r.mine || r.in) { location.hash = '#/class'; return; }
    box.innerHTML = clJoinCard(r.name, r.teacher, 'join');
    app().onclick = async e => { const b = e.target.closest('[data-cl]'); if (!b) return; if (b.dataset.cl === 'nojoin') { location.hash = '#/'; return; }
      b.disabled = true; try { const id = await Cloud.rpc('class_join', {p_code: code}); if (!id) throw new Error('That code has stopped working. Ask for the new one.'); await Cls.all(); toast(`You're in ${r.name}.`); location.hash = '#/class/' + id; } catch(x) { toast(x.message, 5000); b.disabled = false; } };
  } catch(e) { Cls.keepCode(''); clErr(box, e); }
}

/* ---- #/class ---- */
function viewClass(p){
  if (!Cloud.uid()) { crumbs([['Library', '#/'], ['Class']]); app().innerHTML = '<div class="empty"><b>Classes need an account.</b><br><a href="#/account">Sign in or make one</a></div>'; return; }
  const [id, tab, sub] = p;
  if (id) {
    if (Cls.teaching().some(c => c.id === id)) return viewTeach(id, tab, sub);
    const c = [...Cls.joined(), ...Cls.invited()].find(c => c.id === id); if (c) return tab === 'me' && c.state === 'joined' ? clMe(c) : clStudent(c);
    if (online() && !p.again) { app().innerHTML = '<p class="muted">Loading…</p>'; const h = location.hash; Cls.refresh().catch(() => {}).then(() => { if (location.hash === h) { p.again = true; viewClass(p); } }); return; }
  }
  crumbs([['Library', '#/'], ['Class']]);
  const T = Cls.teaching(), S = [...Cls.invited(), ...Cls.joined()], t = Cls.teacher();
  const typed = ['clnew', 'cljoin'].map(k => { const i = $('#' + k + ' input'); return i && i.value ? [k, i.value, i === document.activeElement] : null; }).filter(Boolean);   // this page can be drawn again while someone types
  app().innerHTML = `<h1>${t ? 'Your classes' : 'Class'}</h1>
    ${t ? `<div class="clgrid">${T.map(c => `<a class="card clcard" href="#/class/${esc(c.id)}"><h3>${esc(c.name)}</h3><div class="small muted">${clS(c.students, 'student')}${c.archived ? ', archived' : ''}. Code <span class="mono">${clCode(c.code)}</span></div>
        <dl class="trio"><div><dt>Average</dt><dd>${c.avg == null ? '–' : c.avg + '%'}</dd></div><div><dt>Open work</dt><dd>${c.open}</dd></div><div><dt>To mark</dt><dd>${c.to_mark}</dd></div></dl>${c.leaving ? `<p class="small clwarn">Back up before ${clDay(c.leaving)}.</p>` : ''}</a>`).join('')}</div>
      <form class="row mkbar" id="clnew" data-online><input class="inp" name="n" maxlength="60" placeholder="Name a new class, like 12 Economics" aria-label="Name of the new class" required><button class="btn pri">Make the class</button></form>` : ''}
    ${S.length ? (t ? '<h2>Classes you\'re in</h2>' : '') + `<div class="clgrid">${S.map(c => { const due = clToDo().filter(x => x.c.id === c.id).length; return `<a class="card clcard" href="#/class/${esc(c.id)}"><h3>${esc(c.name)}</h3><div class="small muted">${esc(c.teacher)}</div><p>${c.state === 'invited' ? 'You\'ve been added. Join to see the work.' : due ? clS(due, 'thing') + ' to do' : 'Nothing due.'}</p></a>`; }).join('')}</div>` : ''}
    <h2>Join a class</h2><form class="row mkbar" id="cljoin" data-online><input class="inp mono" name="c" maxlength="14" placeholder="Class code" aria-label="Class code" autocomplete="off" autocapitalize="characters" required><button class="btn${t || S.length ? '' : ' pri'}">Find it</button></form><p class="small muted">Your teacher gives you the code. You'll see what gets shared before you join.</p>
    ${online() ? '' : '<p class="small muted">You\'re offline. Homework you already have still works.</p>'}`;
  typed.forEach(([k, v, on]) => { const i = $('#' + k + ' input'); if (i) { i.value = v; if (on) i.focus(); } });
  $('#cljoin').onsubmit = e => { e.preventDefault(); const c = e.target.c.value.replace(/[^A-Za-z0-9]/g, ''); if (c) location.hash = '#/join/' + c.toUpperCase(); };
  const f = $('#clnew'); if (f) f.onsubmit = async e => { e.preventDefault(); const b = $('button', f); b.disabled = true; try { const id = await Cloud.rpc('class_create', {p_name: f.n.value}); await Cls.refresh(); location.hash = '#/class/' + id; } catch(x) { toast(x.message, 5000); b.disabled = false; } };
  if (online() && !p.fresh) { const was = canon({...(Cls.data() || {}), now: 0}); Cls.all().then(() => { if (location.hash === '#/class' && canon({...(Cls.data() || {}), now: 0}) !== was && !/^INPUT$/.test((document.activeElement || {}).tagName)) { p.fresh = true; viewClass(p); } }).catch(() => {}); }
}
const clCode = c => esc(c.slice(0, 3) + '-' + c.slice(3));
function clState(w){
  const q = Cls.work()[w.id]; if (q && q.done) return q.stuck ? 'Not handed in: ' + esc(q.stuck) : 'Handed in when you\'re back online';
  if (w.locked) return 'Needs the SAT, which your account doesn\'t have. Tell your teacher.'; if (new Date(w.opens_at) > Date.now()) return 'Opens ' + clWhen(w.opens_at);
  if (w.done_at) return w.can_retry ? 'You can have another go' : w.released ? (w.pct == null ? 'Handed in' : `<b>${w.pct}%</b>`) + (w.pending ? ', more to mark' : '') : 'Handed in. Your grade isn\'t back yet';
  return clDue(w);
}
function clStudent(c){
  crumbs([['Library', '#/'], ['Class', '#/class'], [c.name]]);
  if (c.state === 'invited') {
    app().innerHTML = clJoinCard(c.name, c.teacher, 'join');
    app().onclick = async e => { const b = e.target.closest('[data-cl]'); if (!b) return; b.disabled = true; try { if (b.dataset.cl === 'nojoin') { await Cloud.rpc('class_leave', {p_class: c.id}); await Cls.refresh(); location.hash = '#/class'; return; } await Cloud.rpc('class_join', {p_class: c.id}); await Cls.all(); toast(`You're in ${c.name}.`); route(); } catch(x) { toast(x.message, 5000); b.disabled = false; } }; return;
  }
  const todo = new Set(clToDo().map(x => x.w.id)), row = w => `<a class="card clrow" href="#/work/${esc(w.id)}"><div><b>${esc(w.title)}</b><div class="small muted">${w.kind === 'test' ? `${w.exam ? 'Exam' : 'Test'}, ${clS(w.n, 'question')}${w.limit_min ? `, ${w.limit_min} min` : ''}` : [w.n && clS(w.n, 'question'), w.lessons && clS(w.lessons, 'lesson')].filter(Boolean).join(' and ')}</div></div><span class="small">${clState(w)}</span></a>`;
  const A = c.work.filter(w => todo.has(w.id)), B = c.work.filter(w => !todo.has(w.id)).reverse();
  app().innerHTML = `<h1>${esc(c.name)}</h1><p class="muted">Taught by ${esc(c.teacher)}</p>${clTabs(c, '')}
    ${c.notices.map(n => `<div class="callout note"><div class="lbl">${clDay(n.at)}</div><div class="clnote">${esc(n.body)}</div></div>`).join('')}
    <h2>To do</h2>${A.map(row).join('') || '<div class="empty">Nothing due. Go outside.</div>'}${B.length ? `<h2>Done and coming up</h2>${B.map(row).join('')}` : ''}
    ${c.modules.length ? `<h2>Modules from ${esc(c.teacher)}</h2><p class="small muted">${esc(c.teacher)} sees your practice and lessons read in these.</p><div class="row">${c.modules.map(x => { const m = realMod(x.lid) && modById(x.lid); return m ? `<a class="btn" href="#/m/${esc(m.id)}">${esc(x.title)}</a>` : `<span class="muted">${esc(x.title)}</span>`; }).join('')}</div>` : ''}
    <h2>Leave</h2><p class="small muted">${esc(c.teacher)} stops seeing your work at once, and the class's modules leave your library. Your own answers stay with you.</p><button class="btn" data-cl="leave" data-online>Leave ${esc(c.name)}</button>`;
  app().onclick = async e => { const b = e.target.closest('[data-cl=leave]'); if (!b || !await adAsk(`Leave ${esc(c.name)}?`, '<p>You can only come back with the class code.</p>', 'Leave', true)) return;
    b.disabled = true; try { await Cls.send(); await Cloud.rpc('class_leave', {p_class: c.id}); await Cls.all(); location.hash = '#/class'; } catch(x) { toast(x.message, 5000); b.disabled = false; } };
}

const clTabs = (c, on) => `<div class="tabs">${[['', 'Work'], ['me', 'How I\'m doing']].map(([k, l]) => `<a href="#/class/${esc(c.id)}${k ? '/' + k : ''}" class="${k === on ? 'on' : ''}">${l}</a>`).join('')}</div>`;
/* a student's own dashboard for one class: everything that has come back, what to work on, and what's missing. Only they and their teacher see it */
async function clMe(c){
  crumbs([['Library', '#/'], ['Class', '#/class'], [c.name, '#/class/' + c.id], ['How I\'m doing']]); app().innerHTML = `<h1>${esc(c.name)}</h1>${clTabs(c, 'me')}<div id="cl"><p class="muted">Loading…</p></div>`; const box = $('#cl'); app().onclick = null;
  if (!online()) { box.innerHTML = offNote('Your results need the internet.'); return; }
  let L; try { [L] = await Promise.all([Cloud.rpc('my_progress'), Cls.refresh()]); } catch(e) { clErr(box, e); return; } if (!box.isConnected) return; L = L.filter(x => x.class_id === c.id); c = Cls.joined().find(x => x.id === c.id) || c;
  const now = Date.now(), G = L.filter(x => +x.outof), ps = G.map(x => x.got / x.outof), avg = tcMean(ps), lately = ps.length >= 4 ? tcMean(ps.slice(-2)) - tcMean(ps.slice(0, -2)) : null, past = c.work.filter(w => w.done_at || w.try > 1 || new Date(w.due_at) < now), miss = past.filter(w => !w.done_at && !(w.try > 1)), cmp = G.filter(x => x.avg != null), class_ = tcMean(cmp.map(x => x.avg / 100)), mine = tcMean(cmp.map(x => x.got / x.outof));
  const by = tcGroup(L.flatMap(x => x.q.map(q => ({k: String(q[0] || 'Everything'), mid: q[1], cid: q[2], score: +q[3], t: +q[4] || 0, conf: q[5]}))), q => q.k), T = [...by].map(([k, l]) => ({k, n: l.length, p: tcMean(l.map(q => q.score)), pl: Cls.place(c, l[0].mid, l[0].cid)})).sort((a, b) => a.p - b.p), weak = T.filter(t => t.n >= 3 && t.p < .6).slice(0, 3), strong = T.filter(t => t.n >= 3 && t.p >= .8), sure = taSure([...by.values()].flat()), W = G.map(x => ({x: clDay(x.due_at), v: x.got / x.outof, other: x.avg == null ? null : x.avg / 100, tip: `${x.title}\n${pct(x.got, x.outof)}%${x.avg == null ? '' : `, class ${x.avg}%`}`})), tile = (k, v, s) => `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div>${s ? `<div class="small muted">${s}</div>` : ''}</div>`, todo = clToDo().filter(x => x.c.id === c.id).length;
  if (!L.length && !miss.length) { box.innerHTML = `<div class="empty"><b>No grades yet.</b><br>They show up here when your teacher sends them back.${todo ? ` You have <a href="#/class/${esc(c.id)}">${clS(todo, 'thing')} to do</a>.` : ''}</div>`; return; }
  box.innerHTML = `<div class="stats">${tile('My average', tcPct(avg), lately == null || Math.abs(lately) < .03 ? '' : `Last two: ${taPts(lately)} points`)}${class_ == null ? '' : tile('Class average', tcPct(class_), Math.round(100 * (mine - class_)) ? `I'm ${Math.abs(Math.round(100 * (mine - class_)))} points ${mine > class_ ? 'above' : 'below'}` : 'I\'m level with it')}${tile('Handed in', `${past.length - miss.length} / ${past.length}`)}${tile('To do', todo, todo ? `<a href="#/class/${esc(c.id)}">See what</a>` : '')}</div>
    ${miss.length ? `<div class="callout trap"><div class="lbl">Missing</div>${miss.map(w => w.kind === 'homework' && !w.locked ? `<a href="#/work/${esc(w.id)}">${esc(w.title)}</a>` : esc(w.title)).join(', ')}${miss.some(w => w.kind === 'homework') ? '. You can still hand in homework late.' : ''}</div>` : ''}
    ${weak.length ? `<h2>Work on this next</h2>${weak.map((t, k) => { const s = t.pl && t.pl.c.submodules.length && bbLesson(t.pl.m, t.pl.c); return `<div class="card clrow"><div><b>${esc(t.k)}</b><div class="small muted">${tcPct(t.p)} right over ${clS(t.n, 'question')}.${t.pl ? '' : ' Ask your teacher about it.'}</div></div><div class="row">${s ? `<a class="btn" href="#/m/${esc(t.pl.m.id)}/c/${esc(t.pl.c.id)}/${esc(s.id)}">Lesson</a>` : ''}${t.pl && t.pl.c.questions.length ? `<button class="btn pri" data-cu="${k}">Ten questions</button>` : ''}</div></div>`; }).join('')}` : ''}
    <div class="tacols">${W.length ? taChart('clmet', 'My grades over time', cmp.length ? '<span class="takey"><i></i>Me <i class="alt"></i>Class average</span>' : '', taSmall(['Work', 'Due', 'Me', 'Class'], G.map(x => [x.title, clDay(x.due_at), pct(x.got, x.outof) + '%', x.avg == null ? '–' : x.avg + '%']))) : ''}
    ${T.length ? `<section class="card block tachart"><h3>Topics</h3><p class="small muted">${strong.length ? `Strongest: ${esc(strong.slice(-3).reverse().map(t => t.k).join(', '))}.` : 'Weakest first.'}</p><div class="tcbars">${T.slice(0, 12).map(t => `<div class="hbar"><span>${esc(t.k)}</span><div class="t"><i style="width:${Math.round(t.p * 100)}%;background:var(--${t.p < TC_LOW ? 'bad' : t.p < .8 ? 'warn' : 'ok'})"></i></div><span class="small muted">${tcPct(t.p)} of ${t.n}</span></div>`).join('')}</div></section>` : ''}
    ${sure ? `<section class="card block tachart"><h3>When I say I'm sure</h3><p class="small muted">Sure should be close to 100%.</p>${sure}</section>` : ''}</div>
    ${L.length ? `<h2>Grades and feedback</h2>${L.slice().reverse().map(x => `<a class="card clrow" href="#/work/${esc(x.id)}"><div><b>${esc(x.title)}</b> <span class="pill">${x.exam ? 'Exam' : x.kind === 'test' ? 'Test' : 'Homework'}</span><div class="small muted">Handed in ${clDay(x.done_at)}${x.pending ? `, ${x.pending} still to be marked` : ''}</div>${x.comment ? `<div class="clnote small">${esc(x.comment)}</div>` : ''}</div><span class="small">${+x.outof ? `<b>${pct(x.got, x.outof)}%</b>${x.grade ? ` ${esc(x.grade)}` : ''}<br>${exNum(x.got)} / ${exNum(x.outof)}` : 'In'}</span></a>`).join('')}` : ''}<p class="small muted">Results are kept for two months.</p>`;
  taDraw('clmet', 'line', W, {other: true});
  app().onclick = e => { const u = e.target.closest('[data-cu]'); if (u) { const {pl, k} = weak[+u.dataset.cu]; clCatch(pl, k); } };
}
/* ten questions from a chapter: new ones first, then ones they got wrong */
const clCatch = (p, k) => { const last = latestByQ(attemptsFor(p.m, p.c.id)), rank = q => !last[q.id] ? 0 : last[q.id].score < 1 ? 1 : 2; return runSession(p.m, shuffle(p.c.questions).sort((a, b) => rank(a) - rank(b)).slice(0, 10).map(q => ({c: p.c, q})), 'Catch up: ' + k); };

/* ---- #/work/<id>: one piece of homework or one test ---- */
async function viewWork(id, r){
  const hit = Cls.find(id), here = location.hash; crumbs([['Library', '#/'], ['Class', '#/class'], ...(hit ? [[hit.c.name, '#/class/' + hit.c.id], [hit.w.title]] : [])]);
  const w = Cls.work()[id]; if (w && w.c && !r) return clHomework(id, w, hit);
  if (!r && Cls.rev[id] && !(hit && hit.w.can_retry)) r = Cls.rev[id];
  if (!r) {
    app().innerHTML = '<div id="cl"><p class="muted">Loading…</p></div>'; const box = $('#cl');
    if (!online()) { box.innerHTML = offNote('This one needs the internet.'); return; }
    try { r = Cls.clean(await Cloud.rpc('work_open', {p_assignment: id})); } catch(e) { clErr(box, e); return; }
    if (location.hash !== here || !box.isConnected) return;
  }
  if (r.mode === 'do' && r.hold) return clGraded(id, r, hit);
  if (r.mode === 'do' && r.kind === 'homework') { Cls.work()[id] = {c: {...r, answers: undefined}, try: r.try, answers: r.answers || {}, lessons: r.read || {}}; Cls.keep(); return clHomework(id, Cls.work()[id], hit); }
  if (r.mode === 'do') return clTest(id, r);
  if (r.mode === 'review') return clReview(id, r, hit);
  const start = async (b, args) => { b.disabled = true; if (r.paper && r.paper.full) exScreen(true); try { await viewWork(id, Cls.clean(await Cloud.rpc('work_open', {p_assignment: id, p_start: true, ...args}))); } catch(x) { toast(x.message, 5000); b.disabled = false; } };
  const mins = r.limit_min && Math.round(r.limit_min * (1 + (r.extra || 0) / 100));
  app().innerHTML = r.mode === 'wait' ? `<div class="empty"><b>${esc(r.title)} is handed in.</b><br>Your grade, the answers and your teacher's feedback show up here when they send it back.${r.can_retry ? '<p><button class="btn pri" data-cl="retry">Have another go</button></p>' : ''}</div>`
    : r.mode === 'missed' ? `<div class="empty"><b>${esc(r.title)} closed ${clWhen(r.due_at)}.</b><br>If you had a good reason, ask your teacher to give you more time.</div>`
    : r.paper ? exCover(r, mins) : `<div class="card cljoin"><h1>${esc(r.title)}</h1>${r.note ? `<p class="clnote">${esc(r.note)}</p>` : ''}<ul><li>${clS(r.n, 'question')}${mins ? `, <b>${mins} minutes</b>. The clock starts when you press Start and doesn't stop if you leave` : '. No time limit'}.</li><li>It closes ${clWhen(r.due_at)}${mins ? ', even if you still have minutes left' : ''}.</li><li>Every answer is saved as you go. You can move around and change them until you hand it in.</li><li>Search, lessons and your notes are off while you're in it.</li>${r.instant ? '<li>You see your score, the answers and how you did <b>as soon as you hand it in</b>.</li>' : ''}</ul><button class="btn pri big" data-cl="start">Start</button></div>`;
  app().onclick = e => { const b = e.target.closest('[data-cl]'); if (b) start(b, b.dataset.cl === 'retry' ? {p_retry: true} : {}); };
}

/* homework the teacher marks: answers can be changed until it's handed in, and nothing shows what's right before the grades are back */
function clGraded(id, r, hit){
  const c = hit && hit.c, back = Cls.work()['t:' + id], mine = back && back.try === r.try ? back.answers : {}, A = {...r.answers, ...mine}, n = r.items.length, done = r.items.filter((x, i) => A[i] && A[i].r != null && A[i].r !== '').length, W = {c: r, lessons: r.read}, rd = r.lessons.map((l, k) => Cls.lessonRead(c, W, k)), read = {}; rd.forEach((x, k) => { if (x) read[k] = 1; });
  lock(false); app().innerHTML = `<h1>${esc(r.title)}</h1><p class="muted">${esc(clDue({kind: 'homework', due_at: r.due_at}))}</p>${r.note ? `<p class="clnote">${esc(r.note)}</p>` : ''}
    ${r.lessons.length ? `<h2>Read</h2>${clLessons(c, r.lessons, rd)}` : ''}
    <h2>Answer</h2><div class="card clrow"><div><b>${done} of ${clS(n, 'question')} done</b><div class="small muted">Saved as you go. You can change your answers until you hand it in. Your teacher marks it and sends your grade back.</div></div><button class="btn ${done === n ? '' : 'pri'}" data-cl="go">${done === n ? 'Check your answers' : done ? 'Carry on' : 'Start'}</button></div>
    <div class="row" style="margin-top:20px"><button class="btn ${done === n ? 'pri' : ''}" data-cl="hand" ${done || rd.some(Boolean) ? '' : 'disabled'}>Hand it in</button>${done < n ? '<span class="small muted">Anything not done counts as wrong.</span>' : ''}</div>`;
  app().onclick = async e => { const b = e.target.closest('[data-cl]'); if (!b) return; if (b.dataset.cl === 'go') return clTest(id, r, {hit, read}); const no = [done < n && clS(n - done, 'question') + ' not answered', rd.some(x => !x) && clS(rd.filter(x => !x).length, 'lesson') + ' not read'].filter(Boolean).join(', ');
    if (!await adAsk('Hand it in?', `<p>${no ? `<b>${no}.</b> ` : ''}You can't change it after this.</p>`, 'Hand it in')) return; b.disabled = true;
    try { const x = Cls.clean(await Cloud.rpc('work_save', {p_assignment: id, p_try: r.try, p_answers: mine, p_lessons: read, p_done: true})); delete Cls.work()['t:' + id]; Cls.keep(); if (x.mode === 'review') Cls.rev[id] = x; Cls.refresh().catch(() => {}); viewWork(id, x); } catch(x) { toast(x.message, 5000); b.disabled = false; } };
}
const clLessons = (c, L, rd) => L.map((l, k) => { const p = Cls.place(c, l.mid, l.cid); return `<${p ? `a href="#/m/${esc(p.m.id)}/c/${esc(p.c.id)}/${esc(l.sid)}"` : 'div'} class="card clrow"><b>${esc(l.title)}</b><span class="small ${rd[k] ? '' : 'muted'}">${rd[k] ? '✓ Read' : p ? 'Open it' : 'Not on this device yet. Sync, then try again.'}</span></${p ? 'a' : 'div'}>`; }).join('');
/* homework: the same practice screen as everywhere else, with the answers going to the class */
function clHomework(id, w, hit){
  const c = hit && hit.c, X = w.c, n = X.items.length, left = X.items.map((x, i) => i).filter(i => !w.answers[i]), rd = X.lessons.map((l, k) => Cls.lessonRead(c, w, k)), due = hit ? hit.w : X;
  if (w.done) { app().innerHTML = `<div class="empty"><b>${esc(X.title)}</b><br>${w.stuck ? esc(w.stuck) : online() ? 'Handing it in…' : 'Saved. It gets handed in when you\'re back online.'}</div>`; if (online() && !w.stuck) Cls.send().then(() => { if (location.hash === '#/work/' + id && !(Cls.work()[id] || {}).done) route(); }); return; }
  const go = () => {
    const items = left.map(i => { const x = X.items[i], p = Cls.place(c, x.mid, x.cid); return {k: i, p, q: x.q, c: {id: 'w' + i, _mid: p ? p.id : x.mid, _cid: x.cid, title: x.topic || X.title, group: x.math ? 'Math' : ''}}; });
    runSession({id: 'work', exam_mode: 'digital-sat', chapters: []}, items, X.title, {work: {skip: n - left.length,
      record(a, it){ w.answers[it.k] = {r: a.resp, t: a.timeMs, c: a.conf, ch: a.changes, h: a.hesitant, ...(['mcq', 'numerical'].includes(a.kind) && (it.q.kind === 'mcq' || it.q.accepted || typeof it.q.answer === 'number') ? {} : {s: a.score})}; Cls.touch(w);
        if (it.p && it.p.c.questions.some(q => q.id === it.q.id)) { P.attempts.push({...a, work: id}); saveProgress(); } },   // it also counts in their own stats
      finish(all){ if (all && X.lessons.every((l, k) => Cls.lessonRead(c, w, k))) hand(); else route(); }}});
  };
  const hand = () => { w.done = true; Cls.touch(w); route(); };
  app().innerHTML = `<h1>${esc(X.title)}</h1><p class="muted">${esc(clDue({kind: 'homework', due_at: due.due_at}))}</p>${X.note ? `<p class="clnote">${esc(X.note)}</p>` : ''}${w.stuck ? `<div class="callout trap">${esc(w.stuck)}</div>` : ''}
    ${X.lessons.length ? `<h2>Read</h2>${clLessons(c, X.lessons, rd)}` : ''}
    ${n ? `<h2>Answer</h2><div class="card clrow"><div><b>${n - left.length} of ${clS(n, 'question')} done</b><div class="small muted">You see the answer after each one, so your first try is the one that counts.</div></div>${left.length ? `<button class="btn pri" data-cl="go">${left.length === n ? 'Start' : 'Carry on'}</button>` : '✓'}</div>` : ''}
    <div class="row" style="margin-top:20px"><button class="btn ${left.length ? '' : 'pri'}" data-cl="hand" ${n - left.length || rd.some(Boolean) ? '' : 'disabled'}>Hand it in</button>${left.length || rd.some(x => !x) ? '<span class="small muted">Anything not done counts as wrong.</span>' : ''}</div>`;
  app().onclick = async e => { const b = e.target.closest('[data-cl]'); if (!b) return; if (b.dataset.cl === 'go') return go();
    if ((left.length || rd.some(x => !x)) && !await adAsk('Hand it in unfinished?', `<p>${[left.length && clS(left.length, 'question') + ' not answered', rd.some(x => !x) && clS(rd.filter(x => !x).length, 'lesson') + ' not read'].filter(Boolean).join(', ')}. You can't go back to it after this.</p>`, 'Hand it in', true)) return; hand(); };
}

/* a test: move around freely, no answers anywhere, the server's clock */
function clTest(id, r, home){
  const n = r.items.length, back = Cls.work()['t:' + id], A = {...r.answers, ...(back && back.try === r.try ? back.answers : {})}, flag = {}, off = new Date(r.now) - Date.now(); let i = 0, t0 = 0, dirty = new Set(back && back.try === r.try ? Object.keys(back.answers) : []), busy = false, over = false, stop = r.stop_at ? new Date(r.stop_at).getTime() : Infinity, closing = false;
  const S = r.paper ? r.paper.sections : null, until = r.read_until ? new Date(r.read_until).getTime() : 0, reading = () => until > Date.now() + off; let wasReading = reading();   // S: an exam's sections
  lock(!home); const here = location.hash, alive = () => location.hash === here && !!$('#clt'); if (S) exWatch(id, r, () => alive() && !over);
  const answered = k => A[k] && A[k].r != null && A[k].r !== '';
  const inSec = k => r.items.filter((x, j) => x.sec === k && answered(j)).length, tally = () => { const e = $('#clch'); if (e) e.textContent = inSec(r.items[i].sec); };
  const keepT = () => { const k = 't:' + id, a = {}; dirty.forEach(x => { a[x] = A[x]; }); if (dirty.size) Cls.work()[k] = {try: r.try, answers: a}; else delete Cls.work()[k]; Cls.keep(); };
  const mark = k => { dirty.add(String(k)); keepT(); say('Saving…'); };
  const say = t => { const e = $('#cls'); if (e) e.textContent = t; };
  const spend = () => { if (t0) { const a = A[i] = A[i] || {}; a.t = Math.round((a.t || 0) + performance.now() - t0); if (answered(i)) dirty.add(String(i)); } t0 = performance.now(); };
  async function save(done){
    if (busy) return; busy = true; const ks = [...dirty], part = {}; ks.forEach(k => { part[k] = {...A[k], c: 'test'}; }); dirty = new Set();
    try { const x = Cls.clean(await Cloud.rpc('work_save', {p_assignment: id, p_try: r.try, p_answers: part, ...(home ? {p_lessons: home.read} : {}), p_done: !!done})); keepT(); if (x.stop_at) stop = new Date(x.stop_at).getTime(); say('Saved');
      if (x.mode !== 'do') { over = true; delete Cls.work()['t:' + id]; Cls.keep(); exScreen(false); if (x.late) toast('Time was up. What was saved by then is handed in.', 5000); if (x.mode === 'review') Cls.rev[id] = x; Cls.refresh().catch(() => {}); if (alive()) { clearInterval(tick); allowCalc(false); lock(false); document.onkeydown = globalKeys; app().onclick = null; app().inert = false; viewWork(id, x); } } }
    catch(e) { ks.forEach(k => dirty.add(k)); keepT(); say(e.status ? e.message : 'Not saved yet. Trying again.'); }
    busy = false;
  }
  const clock = () => { const left = stop - Date.now() - off, s = Math.max(0, Math.ceil(left / 1000)), c = $('#clk');
    if (c) { c.textContent = s > 172800 ? '' : s >= 3600 ? Math.floor(s / 3600) + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0') : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); c.classList.toggle('clwarn', s < 60); }
    return left; };
  const tick = setInterval(() => {
    if (!alive()) { clearInterval(tick); app().inert = false; spend(); if (dirty.size) save(); return; }
    const left = clock(), s = Math.max(0, Math.ceil(left / 1000));
    if (wasReading) { const m = $('#clrd'), t = Math.max(0, Math.ceil((until - Date.now() - off) / 1000)); if (m) m.textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); if (!reading()) { wasReading = false; toast('Reading time is over. You can write now.', 4000); show(i); } }
    if (left <= 0 && !closing) { closing = true; spend(); app().inert = true; say('Time\'s up. Handing it in…'); }
    if (closing) { if (s % 3 === 0 && !busy && !over && Date.now() % 3000 < 1000) save(true); return; }
    if (dirty.size && !busy && Date.now() % 4000 < 1000) save();
  }, 1000);
  function show(k){
    spend(); i = k; const {q, math, sec} = r.items[i], a = A[i] || {}, wait = reading() ? 'disabled' : ''; allowCalc(math);
    const body = q.kind === 'mcq' ? (q.options || []).map((o, j) => `<div class="optw"><button class="opt ${a.r === j ? 'sel' : ''}" ${wait} data-o="${j}" aria-pressed="${a.r === j}"><span class="l">${'ABCDEFGH'[j]}</span><span class="md">${qopt(q, o)}</span></button></div>`).join('')
      : q.grid || q.number ? `<div class="row"><input id="num" ${wait} autocomplete="off" inputmode="${q.grid ? 'text' : 'decimal'}" placeholder="${q.grid ? 'Number or fraction, like 7/2' : 'Your answer'}" value="${esc(a.r == null ? '' : a.r)}" style="width:280px"> ${q.unit ? `<span class="muted">${esc(q.unit)}</span>` : ''}</div>` : `<textarea id="ans" ${wait} maxlength="8000" placeholder="Write your answer. Your teacher marks this one.">${esc(a.r == null ? '' : a.r)}</textarea>`;
    app().innerHTML = `<div class="qwrap${q.passage ? ' split' : ''}" id="clt"><div class="qhead"><span>${esc(r.title)}</span><span class="spacer"></span><span class="small muted" id="cls" role="status"></span><span id="clk" class="mono"></span>${math ? '<button class="btn sm ghost" data-x="calc">Calculator</button><button class="btn sm ghost" data-x="ref">Reference</button>' : ''}</div>
      ${wait ? '<div class="callout note"><div class="lbl">Reading time</div>Read the whole paper. You can write in <b class="mono" id="clrd"></b>.</div>' : ''}${S ? `<div class="exhd"><b>${esc(S[sec].t)}</b>${S[sec].choose ? `<span>Answer any ${S[sec].choose}. You've answered <b id="clch">${inSec(sec)}</b>.</span>` : ''}${r.paper.full && !document.fullscreenElement && document.documentElement.requestFullscreen ? '<button class="btn sm" data-x="screen">Full screen</button>' : ''}${S[sec].note ? `<div class="small clnote">${esc(S[sec].note)}</div>` : ''}</div>` : ''}
      <div class="row small" style="margin-bottom:8px"><span class="pill">Question ${i + 1} of ${n}</span><span class="pill">${clS(+q.marks || 1, 'mark')}</span><button class="btn sm ghost" data-x="flag" aria-pressed="${!!flag[i]}">${flag[i] ? '⚑ Come back to this' : '⚐ Come back to this'}</button></div>
      ${q.passage ? `<div class="qcols"><div class="qpass md">${qfmt(q, q.passage)}</div><div>` : ''}<div class="stem md">${qfmt(q, q.stem)}</div>${q.blocks ? '<div id="qb"></div>' : ''}${body}${q.passage ? '</div></div>' : ''}
      <div class="row clnav"><button class="btn" data-x="prev" ${i ? '' : 'disabled'}>Back</button>${i < n - 1 ? '<button class="btn pri" data-x="next">Next</button>' : ''}<span class="spacer"></span>${home ? '<button class="btn ghost" data-x="leave">Save and close</button>' : ''}<button class="btn ${i === n - 1 ? 'pri' : ''}" data-x="hand">Hand it in</button></div>
      <nav class="cldots" aria-label="Questions">${r.items.map((x, j) => `${S && (!j || x.sec !== r.items[j - 1].sec) ? `<span class="exdl">${esc(S[x.sec].t)}</span>` : ''}<button data-j="${j}" class="${answered(j) ? 'on' : ''}${j === i ? ' now' : ''}${flag[j] ? ' fl' : ''}" aria-label="Question ${j + 1}${answered(j) ? ', answered' : ''}${flag[j] ? ', come back' : ''}" ${j === i ? 'aria-current="true"' : ''}>${j + 1}</button>`).join('')}</nav></div>`;
    if (q.blocks) q.blocks.forEach(b => $('#qb').appendChild(renderBlock(b)));
    window.scrollTo(0, 0); say(dirty.size ? 'Saving…' : 'Saved'); clock();
    const f = $('#num') || $('#ans'); if (f) { f.oninput = () => { A[i] = {...(A[i] || {}), r: f.value}; mark(i); const d = $(`.cldots [data-j="${i}"]`); d.classList.toggle('on', answered(i)); tally(); }; if (f.id === 'num') f.focus(); }
  }
  app().onclick = async e => {
    const o = e.target.closest('.opt'); if (o) { if (reading()) return; const j = +o.dataset.o, a = A[i] = A[i] || {}; if (a.r != null && a.r !== j) a.ch = (a.ch || 0) + 1; a.r = j; mark(i); $$('.opt').forEach((x, k) => { x.classList.toggle('sel', k === j); x.setAttribute('aria-pressed', k === j); }); $(`.cldots [data-j="${i}"]`).classList.add('on'); tally(); return; }
    const d = e.target.closest('[data-j]'); if (d) return show(+d.dataset.j);
    const x = e.target.closest('[data-x]'); if (!x) return; const k = x.dataset.x;
    if (k === 'next') show(i + 1); if (k === 'prev') show(i - 1); if (k === 'screen') { exScreen(true); x.remove(); } if (k === 'calc') openPanel('graph'); if (k === 'ref') openPanel('ref'); if (k === 'flag') { flag[i] = !flag[i]; show(i); }
    if (k === 'leave') { x.disabled = true; spend(); while (busy) await new Promise(r => setTimeout(r, 100)); if (dirty.size) await save(); if (over || !alive()) return; over = true; clearInterval(tick); allowCalc(false); document.onkeydown = globalKeys; Object.assign(r.answers, A); return clGraded(id, r, home.hit); }
    if (k === 'hand') { spend(); const miss = S ? S.reduce((s, c, k) => s + Math.max(0, (c.choose || r.items.filter(q => q.sec === k).length) - inSec(k)), 0) : r.items.filter((q, j) => !answered(j)).length, fl = Object.values(flag).filter(Boolean).length; if (await adAsk(S ? 'Hand in the exam?' : home ? 'Hand it in?' : 'Hand in the test?', `<p>${miss ? `<b>${S ? `${clS(miss, 'answer')} still missing.` : `${clS(miss, 'question')} not answered.`}</b> ` : 'Everything has an answer. '}${fl ? `${fl} marked to come back to. ` : ''}You can't change anything after this.</p>`, 'Hand it in') && alive()) { x.disabled = true; say('Handing it in…'); const go = async () => { if (over || !alive()) return; if (busy) return setTimeout(go, 300); await save(true); if (!over && alive()) { x.disabled = false; toast('That didn\'t go through. Your answers are kept: try again.', 5000); } }; go(); } }
  };
  document.onkeydown = e => { if (e.target.closest('input,textarea,.modal,.zpanel')) return; const q = r.items[i].q, j = 'abcdefgh'.indexOf(e.key.toLowerCase()); if (q.kind === 'mcq' && j >= 0 && j < q.options.length && !e.ctrlKey && !e.metaKey) { const b = $(`.opt[data-o="${j}"]`); if (b) b.click(); } if (e.key === 'ArrowRight' && i < n - 1) show(i + 1); if (e.key === 'ArrowLeft' && i) show(i - 1); };
  show(0);
}

/* how one piece of work went, from the student's own answers: what was right, where the time went and which topics held up */
function clHow(r){
  const Q = r.items.map((x, i) => ({n: i + 1, s: r.scores[i], a: r.answers[i] || {}, k: x.topic || 'Everything'})).filter(x => x.s != null), blank = x => x.a.r == null || x.a.r === '', did = Q.filter(x => !blank(x)), T = did.filter(x => x.a.t > 0), miss = did.filter(x => x.s < 1), ch = did.filter(x => x.a.ch > 0); if (!Q.length) return '';
  const mean = l => tcMean(l.map(x => x.a.t)), med = taMed(T.map(x => x.a.t)), good = T.filter(x => x.s >= 1), bad = T.filter(x => x.s < 1), fast = bad.filter(x => x.a.t < med / 2), slow = T.slice().sort((a, b) => b.a.t - a.a.t)[0], nums = l => l.slice(0, 12).map(x => x.n).join(', ') + (l.length > 12 ? '…' : '');
  const part = miss.filter(x => x.s > 0).length, rows = [['Right', did.length - miss.length, 'ok'], ...(part ? [['Partly right', part, 'warn']] : []), ['Wrong', miss.length - part, 'bad'], ['Left blank', Q.length - did.length, 'muted']], by = [...tcGroup(Q, x => x.k)].map(([k, l]) => ({k, n: l.length, p: tcMean(l.map(x => x.s))})).sort((a, b) => a.p - b.p);
  const bar = (k, p, c, t) => `<div class="hbar"><span>${esc(k)}</span><div class="t"><i style="width:${Math.round(p * 100)}%;background:var(--${c})"></i></div><span class="small muted">${t}</span></div>`;
  const say = [good.length && bad.length && `About ${taSec(mean(good))} on the ones you got right, and ${taSec(mean(bad))} on the ones you got wrong.`, T.length > 3 && slow.a.t > 2 * med && `Question ${slow.n} took the longest: ${taSec(slow.a.t)}.`, T.length > 3 && fast.length && `Wrong, and answered in under half your usual time: ${nums(fast)}. Read those again slowly.`, ch.length && `You changed your answer on ${ch.length === 1 ? `question ${ch[0].n}, and it ended up ${ch[0].s >= 1 ? 'right' : 'wrong'}` : `${ch.length} questions, and ${ch.filter(x => x.s >= 1).length} of them ended up right`}.`].filter(Boolean);
  return `<h2>How you did</h2><div class="tacols clhow"><section class="card block tachart"><h3>Answers</h3><div class="tcbars">${rows.map(([k, n, c]) => bar(k, n / Q.length, c, `${n} of ${Q.length}`)).join('')}</div></section>
    ${by.length > 1 ? `<section class="card block tachart"><h3>Topics</h3><p class="small muted">Weakest first.</p><div class="tcbars">${by.map(t => bar(t.k, t.p, t.p < TC_LOW ? 'bad' : t.p < .8 ? 'warn' : 'ok', `${tcPct(t.p)} of ${t.n}`)).join('')}</div></section>` : ''}
    ${T.length ? `<section class="card block tachart"><h3>Time</h3><p><b>${taSec(T.reduce((s, x) => s + x.a.t, 0))}</b> in all, about <b>${taSec(mean(T))}</b> a question.</p>${say.length ? `<ul>${say.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}</section>` : ''}</div>`;
}
/* "B, it's C", so the list can be read without opening every question */
const clPick = (q, a, s) => { const mine = a && a.r != null && a.r !== '', L = k => 'ABCDEFGH'[k]; if (exWritten(q)) return mine ? '' : 'Not answered'; const right = q.kind === 'mcq' ? L(q.answer) : esc(ansText(q)); return !mine ? `Not answered, it's ${right}` : `${q.kind === 'mcq' ? L(a.r) : esc(String(a.r).slice(0, 20))}${s >= 1 ? '' : `, it's ${right}`}`; };
/* results, and what to do about them */
function clReview(id, r, hit){
  clSeen(id);
  const c = hit && hit.c, by = {}; r.items.forEach((x, i) => { const s = r.scores[i]; if (s == null) return; const k = x.topic || 'Everything', o = by[k] = by[k] || {k, x, n: 0, s: 0}; o.n++; o.s += s; });
  const T = Object.values(by).sort((a, b) => a.s / a.n - b.s / b.n), low = T.filter(t => t.s / t.n < .6).map(t => ({...t, p: Cls.place(c, t.x.mid, t.x.cid)}));
  app().innerHTML = `<div class="qwrap"><h1>${esc(r.title)}</h1><div class="stats" style="margin-top:14px"><div class="stat"><div class="k">Score</div><div class="v">${r.outof ? `${+(+r.got).toFixed(1)} / ${+r.outof}` : '–'}</div></div><div class="stat"><div class="k">That's</div><div class="v">${r.outof ? pct(r.got, r.outof) + '%' : '–'}</div></div>${r.grade ? `<div class="stat"><div class="k">Grade</div><div class="v">${esc(r.grade)}</div></div>` : ''}${r.class_avg != null ? `<div class="stat"><div class="k">Class average${r.instant && !r.closed ? ' so far' : ''}</div><div class="v">${r.class_avg}%</div></div>` : ''}</div>
    ${r.comment ? `<div class="callout tip"><div class="lbl">Your teacher</div><div class="clnote">${esc(r.comment)}</div></div>` : ''}${r.pending ? `<p class="muted">${clS(r.pending, 'written answer')} still to be marked by your teacher${r.kind === 'homework' && !r.hold ? '. Until then your own mark counts' : ''}.</p>` : ''}${r.can_retry ? '<p><button class="btn pri" data-cl="retry">Have another go</button></p>' : ''}
    ${clHow(r)}
    ${low.length ? `<h2>Catch up</h2>${low.map((t, k) => { const s = t.p && t.p.c.submodules.length && bbLesson(t.p.m, t.p.c); return `<div class="card clrow"><div><b>${esc(t.k)}</b><div class="small muted">You got ${pct(t.s, t.n)}% of this. ${t.p ? 'Read the lesson, then try ten questions.' : 'Ask your teacher about it.'}</div></div><div class="row">${s ? `<a class="btn" href="#/m/${esc(t.p.m.id)}/c/${esc(t.p.c.id)}/${esc(s.id)}">Lesson</a>` : ''}${t.p && t.p.c.questions.length ? `<button class="btn pri" data-cu="${k}">Ten questions</button>` : ''}</div></div>`; }).join('')}` : ''}
    ${Object.values(r.marks).some(m => m.n) ? `<h2>Feedback</h2>${r.items.map((x, i) => r.marks[i] && r.marks[i].n ? `<div class="card block clfb"><div class="small muted">${i + 1}. ${esc(qPlain(x.q).slice(0, 110))}${r.scores[i] == null ? '' : ` <b>${exNum(r.scores[i] * x.q.marks)} / ${exNum(x.q.marks)}</b>`}</div><div class="clnote">${esc(r.marks[i].n)}</div></div>` : '').join('')}` : ''}
    <div class="row"><h2>Every question</h2><span class="spacer"></span>${r.items.some((x, i) => r.scores[i] != null && r.scores[i] < 1) ? '<button class="btn sm" data-cl="missed">Open the ones I missed</button>' : ''}</div>${r.items.map((x, i) => { const s = r.scores[i], a = r.answers[i], m = r.marks[i]; return `<details class="log"><summary><span style="color:var(--${s == null ? 'muted' : s >= 1 ? 'ok' : s > 0 ? 'warn' : 'bad'})">${s == null ? '…' : s >= 1 ? '●' : s > 0 ? '◑' : '○'}</span><span style="flex:1">${i + 1}. ${esc(qPlain(x.q).slice(0, 110))}</span><span class="small muted">${r.paper && r.paper.sections[x.sec].choose && s == null && !r.pending ? 'Not counted' : `${r.paper && s != null ? `${exNum(s * x.q.marks)} / ${exNum(x.q.marks)}, ` : ''}${[clPick(x.q, a, s), a && a.t ? fmtT(a.t) : ''].filter(Boolean).join(' · ')}`}${m && m.n ? ' · note' : ''}</span></summary><div class="body" data-i="${i}"></div></details>`; }).join('')}${c ? `<p class="small"><a href="#/class/${esc(c.id)}/me">How I'm doing in ${esc(c.name)}</a></p>` : ''}</div>`;
  $$('details.log', app()).forEach(d => d.addEventListener('toggle', () => { const b = $('.body', d), i = +b.dataset.i; if (d.open && !b.innerHTML) b.innerHTML = (r.marks[i] && r.marks[i].n ? `<div class="callout tip"><div class="lbl">Your teacher</div><div class="clnote">${esc(r.marks[i].n)}</div></div>` : '') + qReview(r.items[i].q, {resp: (r.answers[i] || {}).r}) + (r.items[i].key && r.items[i].key.length ? `<h3>What the marks were for</h3>${exPoints(r.items[i].key)}` : ''); }));
  app().onclick = async e => {
    const u = e.target.closest('[data-cu]'); if (u) { const {p, k} = low[+u.dataset.cu]; return clCatch(p, k); }
    if (e.target.closest('[data-cl=missed]')) { $$('details.log .body', app()).forEach(b => { const s = r.scores[+b.dataset.i]; if (s != null && s < 1) b.parentNode.open = true; }); return; }
    const b = e.target.closest('[data-cl=retry]'); if (b) { b.disabled = true; try { delete Cls.rev[id]; await viewWork(id, Cls.clean(await Cloud.rpc('work_open', {p_assignment: id, p_start: true, p_retry: true}))); } catch(x) { toast(x.message, 5000); b.disabled = false; } }
  };
}
