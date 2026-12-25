/* ---------- the admin console ----------
   Only draws what the server hands over: every call here is refused there for anyone who isn't an admin, and every change is logged.
   No password or recovery code can be seen, because the server only has scrambled copies of them. */
const AD = {tab: 'people', q: '', grp: '', rows: [], find: ''};
const adTabs = [['people', 'People'], ['classes', 'Classes'], ['queue', 'To check'], ['modules', 'Marketplace'], ['reports', 'Reports'], ['logs', 'Logs'], ['ai', 'AI'], ['storage', 'Storage']];
const adSize = b => b >= 1e9 ? (b / 1e9).toFixed(2) + ' GB' : b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB' : b >= 1e3 ? Math.round(b / 1e3) + ' KB' : (b || 0) + ' B';
const adAgo = t => { if (!t) return 'never'; const m = (Date.now() - new Date(t)) / 6e4; return m < 2 ? 'just now' : m < 60 ? Math.round(m) + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : m < 43200 ? Math.round(m / 1440) + ' d ago' : new Date(t).toLocaleDateString(); };
function viewAdmin(tab){
  crumbs([['Library', '#/'], ['Admin']]);
  AD.tab = tab = adTabs.some(t => t[0] === tab) ? tab : 'people';
  app().innerHTML = `<h1>Admin</h1><div class="tabs">${adTabs.map(([k, l]) => `<a href="#/admin/${k}" class="${k === tab ? 'on' : ''}" ${k === 'queue' ? 'id="adqt"' : ''}>${l}</a>`).join('')}</div><div id="adm"><p class="muted">Loading…</p></div>`;
  const box = $('#adm'); if (!online()) { box.innerHTML = offNote('The console needs the internet.'); return; }
  const go = {people: adPeople, classes: adClasses, queue: adQueue, modules: adModules, reports: adModules, logs: adLogs, ai: adAI, storage: adStorage}[tab];
  go(box, tab).catch(e => { if (box.isConnected) box.innerHTML = `<div class="empty">${esc(/admins only/.test(e.message) ? 'This page is for the admin.' : e.message)}</div>`; });
  if (tab !== 'queue') Cloud.rpc('admin_queue').then(q => adBadge(q.length)).catch(() => {});
}
const adBadge = n => { const a = $('#adqt'); if (a) a.innerHTML = 'To check' + (n ? ` <span class="pill high">${n}</span>` : ''); };
async function adDo(b, fn, say){ b.disabled = true; try { await fn(); if (say) toast(say); MKT.rows = null; route(); } catch(x) { toast(x.message, 5000); b.disabled = false; } }
const adAsk = (title, body, yes, bad) => new Promise(res => { const m = modal(`<h2 style="margin-top:0">${title}</h2><form class="acf">${body}<div class="row"><button class="btn ${bad ? 'bad' : 'pri'}">${yes}</button><button class="btn ghost" type="button" data-no>Cancel</button></div></form>`);
  $('[data-no]', m).onclick = () => { m.remove(); res(null); }; m.addEventListener('click', e => { if (e.target === m) res(null); }); $('form', m).onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); m.remove(); res(d); }; });

/* ---- people ---- */
async function adPeople(box){
  const [d, k] = await Promise.all([Cloud.rpc('admin_people'), Cloud.rpc('admin_classes')]); if (!box.isConnected) return; const L = d.people, teach = new Set(k.teachers);
  box.innerHTML = adFull(d) + `<div class="row mkbar"><input class="inp" id="mkq" type="search" placeholder="Find a person" aria-label="Find a person" value="${esc(AD.q)}"><span class="small muted">${L.length} account${L.length === 1 ? '' : 's'}, ${L.filter(p => p.last_seen && Date.now() - new Date(p.last_seen) < DAY).length} here today</span></div><div id="adl"></div>`;
  const draw = () => { const S = L.filter(p => p.username.includes(AD.q.toLowerCase().trim())); $('#adl').innerHTML = S.map(p => `<div class="card block adp"><div class="adwho"><b>${esc(p.username)}</b> ${p.admin ? '<span class="pill acc">Admin</span>' : ''}${p.full_sat ? '<span class="pill">SAT</span>' : ''}${teach.has(p.id) ? '<span class="pill">Teacher</span>' : ''}${p.suspended ? '<span class="pill high">Suspended</span>' : ''}
      <div class="small muted">Joined ${new Date(p.created_at).toLocaleDateString()}. Last here ${adAgo(p.last_seen)}. ${p.items.toLocaleString()} saved item${p.items === 1 ? '' : 's'}, ${p.modules} module${p.modules === 1 ? '' : 's'}${p.public_modules ? ` (${p.public_modules} public)` : ''}${p.bank_questions ? `, a bank of ${p.bank_questions.toLocaleString()}` : ''}. ${adSize(p.data_bytes + p.file_bytes)}.${p.suspended && p.suspended.reason ? ' Reason: ' + esc(p.suspended.reason) : ''}</div></div>
      <div class="row adacts"><label class="toggle"><input type="checkbox" data-ad="sat" data-id="${esc(p.id)}" ${p.full_sat || p.admin ? 'checked' : ''} ${p.admin ? 'disabled' : ''}><span><b>SAT</b></span></label><label class="toggle"><input type="checkbox" data-ad="teach" data-id="${esc(p.id)}" ${teach.has(p.id) ? 'checked' : ''}><span><b>Teacher</b></span></label><button class="btn sm ghost" data-ad="log" data-id="${esc(p.id)}">Logs</button>${p.admin ? '' : `<button class="btn sm" data-ad="reset" data-id="${esc(p.id)}">Lost login</button><button class="btn sm" data-ad="sus" data-id="${esc(p.id)}">${p.suspended ? 'Let back in' : 'Suspend'}</button><button class="btn sm bad" data-ad="del" data-id="${esc(p.id)}">Delete</button>`}</div></div>`).join('') || '<div class="empty">Nobody by that name.</div>'; };
  draw(); $('#mkq').oninput = e => { AD.q = e.target.value; draw(); };
  const who = b => L.find(p => p.id === b.dataset.id);
  app().onchange = async e => { const t = e.target.closest('[data-ad=teach]'); if (t) { const p = who(t), on = t.checked; t.disabled = true;
      try { await Cloud.rpc('admin_set_teacher', {p_user: p.id, p_on: on}); on ? teach.add(p.id) : teach.delete(p.id); toast(on ? `${p.username} can make classes. They'll see a Class button.` : `${p.username} can't open their classes any more. Nothing in them is deleted.`, 4000); if (p.id === Cloud.uid()) Cloud.access(); } catch(x) { toast(x.message, 5000); } draw(); return; }
    const b = e.target.closest('[data-ad=sat]'); if (!b) return; const p = who(b), on = b.checked; b.disabled = true;
    try { await Cloud.rpc('admin_set_full_sat', {p_user: p.id, p_on: on}); p.full_sat = on; toast(on ? `${p.username} gets the SAT the next time they sync: lessons, questions, drills and tests.` : `${p.username} no longer has the SAT. It leaves their device the next time they sync.`); } catch(x) { toast(x.message, 5000); } draw(); };
  app().onclick = async e => { const b = e.target.closest('button[data-ad]'); if (!b) return; const p = who(b), k = b.dataset.ad;
    if (k === 'log') { AD.find = p.username; AD.grp = ''; location.hash = '#/admin/logs'; }
    if (k === 'sus') { if (p.suspended) return adDo(b, () => Cloud.rpc('admin_set_suspended', {p_user: p.id, p_on: false}), `${p.username} can sign in again.`);
      const d = await adAsk(`Suspend ${esc(p.username)}?`, '<p>They\'re signed out everywhere and can\'t sign in until you let them back. Nothing of theirs is deleted.</p><label>Why? (only for you)<input class="inp" name="r" maxlength="300"></label>', 'Suspend', true); if (d) adDo(b, () => Cloud.rpc('admin_set_suspended', {p_user: p.id, p_on: true, p_reason: d.r}), `${p.username} is suspended.`); }
    if (k === 'del') { const d = await adAsk(`Delete ${esc(p.username)}?`, `<p>Deletes the account, their progress and every module of theirs. It can't be undone.</p><label>Type <b>${esc(p.username)}</b> to confirm<input class="inp" name="n" autocomplete="off" required></label>`, 'Delete for good', true); if (!d) return; if (d.n !== p.username) return toast('That name doesn\'t match, so nothing was deleted.'); adDo(b, () => Cloud.account({do: 'admin', what: 'delete', user: p.id}, true), `${p.username} is deleted.`); }
    if (k === 'reset') { const d = await adAsk(`Help ${esc(p.username)} get back in?`, '<p>This makes a code that works once, for one day. They use it on the "Forgot your password?" page and choose a new password themselves. Be sure it\'s really them before you hand it over: whoever has the code gets the account.</p>', 'Make a code'); if (!d) return;
      try { const r = await Cloud.account({do: 'admin', what: 'reset', user: p.id}, true); modal(`<h2 style="margin-top:0">One-day code for ${esc(p.username)}</h2><p class="mono" id="adcode" style="font-size:19px;user-select:all;overflow-wrap:anywhere">${esc(r.code)}</p><p class="small muted">It's shown only now.</p><button class="btn pri" data-close>Done</button>`); } catch(x) { toast(x.message, 5000); } } };
}

/* ---- classes: who teaches what, and who is in it ---- */
async function adClasses(box){
  const [d, k] = await Promise.all([Cloud.rpc('admin_people'), Cloud.rpc('admin_classes')]); if (!box.isConnected) return;
  const T = d.people.filter(p => k.teachers.includes(p.id)).map(p => p.username);
  box.innerHTML = `<p class="muted">${T.length ? 'Teachers: ' + esc(T.join(', ')) + '.' : 'Nobody is a teacher yet.'} Tick Teacher next to someone on the <a href="#/admin/people">People</a> tab, then they can make classes. Anyone you add here is invited: they see what the teacher gets to see and have to press Join.</p>` +
    (k.classes.map(c => `<div class="card block"><div class="row"><b>${esc(c.name)}</b>${c.archived ? '<span class="pill">Archived</span>' : ''}<span class="spacer"></span><span class="small muted">${esc(c.teacher)}. ${c.backup_at ? 'Backed up ' + adAgo(c.backup_at) : 'Never backed up'}</span></div>
      <div class="chips" style="margin:10px 0">${c.members.map(m => `<span class="chip">${esc(m.name)}${m.state === 'invited' ? ' <span class="muted">(not joined yet)</span>' : ''} <button class="clx" data-ac2="rm" data-id="${esc(c.id)}" data-u="${esc(m.name)}" aria-label="Take ${esc(m.name)} out">✕</button></span>`).join('') || '<span class="small muted">Nobody in it.</span>'}</div>
      <form class="row mkbar" data-add="${esc(c.id)}"><input class="inp" name="u" list="adnames" placeholder="Usernames, with commas between" aria-label="Usernames to add to ${esc(c.name)}" autocomplete="off" required><button class="btn">Add</button><span class="spacer"></span><button class="btn ghost" type="button" data-ac2="old" data-id="${esc(c.id)}">Download results 1 to 2 months old</button></form></div>`).join('') || '<div class="empty">No classes yet.</div>') + `<datalist id="adnames">${d.people.map(p => `<option value="${esc(p.username)}">`).join('')}</datalist>
    <p class="small muted">Teachers keep the last 30 days themselves. You can download the 30 days before that, in case someone forgot. After 60 days it's deleted. Class data uses ${adSize(+k.bytes)}.</p>`;
  app().onsubmit = e => { const f = e.target.closest('[data-add]'); if (!f) return; e.preventDefault(); const L = f.u.value.split(/[\s,]+/).filter(Boolean);
    adDo($('button', f), async () => { const no = []; for (const u of L) try { await Cloud.rpc('admin_class_member', {p_class: f.dataset.add, p_username: u, p_on: true}); } catch(x) { no.push(x.message); } if (no.length) toast(no.join(' '), 6000); else toast(L.length === 1 ? `${L[0]} is invited.` : `${L.length} people are invited.`); }); };
  app().onclick = async e => { const b = e.target.closest('[data-ac2]'); if (!b) return; const c = k.classes.find(c => c.id === b.dataset.id);
    if (b.dataset.ac2 === 'rm' && await adAsk(`Take ${esc(b.dataset.u)} out of ${esc(c.name)}?`, '<p>Their teacher stops seeing their work.</p>', 'Take them out', true)) adDo(b, () => Cloud.rpc('admin_class_member', {p_class: c.id, p_username: b.dataset.u, p_on: false}), 'Done.');
    if (b.dataset.ac2 === 'old') { b.disabled = true; try { const o = await Cloud.rpc('admin_class_old', {p_class: c.id}), rows = tcRows(o); if (rows.length) download(`${slug(c.name) || 'class'}-1-to-2-months-old.csv`, tcAnswers(rows, false)); else toast('There\'s nothing between one and two months old for this class.', 4000); } catch(x) { toast(x.message, 5000); } b.disabled = false; } };
}

/* ---- modules waiting to be checked ---- */
const adFacts = r => `by <b>${esc(r.username)}</b> · ${r.chapters} chapter${r.chapters === 1 ? '' : 's'} · ${r.questions} question${r.questions === 1 ? '' : 's'} · ${adSize(r.bytes)}${r.version ? ' · version ' + esc(r.version) : ''}`;
async function adOpen(r, how){
  const m = await Cloud.download(r);
  if (how === 'file') return download((m.id || 'module') + '.zbmod.json', JSON.stringify(bareModule(m), null, 1));
  m.id = 'check~' + r.id.slice(0, 8); m.subject = '[Checking] ' + (m.subject || modTitle(m)); m.board = ''; m._preview = true; if (!m._mixed) mixModule(m);
  modules = modules.filter(x => !x._preview); modules.push(m); modulesChanged(); location.hash = '#/m/' + m.id;
}
async function adQueue(box){
  const L = await Cloud.rpc('admin_queue'); if (!box.isConnected) return; adBadge(L.length);
  box.innerHTML = '<p class="muted">Nothing reaches the marketplace until you approve it. You approve the exact version you opened: if the author changes it, it comes back here.</p>' + (L.map(r => `<div class="card block"><div class="row"><b>${esc(r.title)}</b>${r.is_update ? '<span class="pill">Update</span>' : ''}<span class="spacer"></span><span class="small muted">${adAgo(r.at)}</span></div>
    <div class="small muted">${esc([r.board, clsName(r.class), r.subject].filter(Boolean).join(' · '))}</div><div class="small muted">${adFacts(r)}</div>${r.about ? `<p>${esc(r.about)}</p>` : ''}${r.is_update ? '<p class="small muted">The version you approved before stays up until you decide.</p>' : ''}
    <div class="row"><button class="btn" data-aq="open" data-id="${esc(r.id)}">Open it</button><button class="btn ghost" data-aq="file" data-id="${esc(r.id)}">Download</button><span class="spacer"></span><button class="btn bad" data-aq="no" data-id="${esc(r.id)}">Reject</button><button class="btn pri" data-aq="yes" data-id="${esc(r.id)}">Approve</button></div></div>`).join('') || '<div class="empty"><b>Nothing to check.</b></div>');
  app().onclick = async e => { const b = e.target.closest('[data-aq]'); if (!b) return; const r = L.find(x => x.id === b.dataset.id), k = b.dataset.aq;
    if (k === 'open' || k === 'file') { b.disabled = true; try { await adOpen(r, k); } catch(x) { toast(x.message, 5000); } b.disabled = false; return; }
    if (k === 'yes') { const d = await adAsk('Put it on the marketplace?', `<label>Title<input class="inp" name="t" maxlength="140" value="${esc(r.title)}" required></label><label>Description<textarea class="inp" name="a" maxlength="600" rows="3">${esc(r.about)}</textarea></label>`, 'Approve'); if (d) adDo(b, () => Cloud.rpc('admin_decide', {p_submission: r.id, p_approve: true, p_title: d.t, p_about: d.a}), 'Approved. It\'s on the marketplace.'); }
    if (k === 'no') { const d = await adAsk('Reject it?', '<label>Why? The author sees this.<textarea class="inp" name="r" maxlength="500" rows="3" required></textarea></label>', 'Reject', true); if (d) adDo(b, () => Cloud.rpc('admin_decide', {p_submission: r.id, p_approve: false, p_reason: d.r}), 'Rejected. The author can see why.'); } };
}

/* ---- what's on the marketplace, and what was reported ---- */
async function adModules(box, tab){
  const all = await Cloud.rpc('admin_modules'); if (!box.isConnected) return; const L = tab === 'reports' ? all.filter(r => r.reports.length || r.hidden) : all;
  box.innerHTML = `<p class="muted">${tab === 'reports' ? 'Three different people reporting a module hides it by itself until you look.' : 'Everything you\'ve approved. Private modules aren\'t listed here: only their owners can open them.'}</p>` + (L.map(r => `<div class="card block"><div class="row"><b>${esc(r.title)}</b>${r.hidden ? '<span class="pill high">Hidden</span>' : ''}${r.reports.length ? `<span class="pill">${r.reports.length} report${r.reports.length === 1 ? '' : 's'}</span>` : ''}<span class="spacer"></span><span class="small muted">${r.installs} added it</span></div>
    <div class="small muted">${adFacts(r)}</div>${r.about ? `<p class="small">${esc(r.about)}</p>` : ''}${r.reports.length ? `<ul class="small">${r.reports.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    <div class="row"><button class="btn sm" data-am="open" data-id="${esc(r.id)}">Open it</button><button class="btn sm ghost" data-am="file" data-id="${esc(r.id)}">Download</button><button class="btn sm" data-am="edit" data-id="${esc(r.id)}">Edit listing</button><span class="spacer"></span>${r.hidden || r.reports.length ? `<button class="btn sm" data-am="show" data-id="${esc(r.id)}">It's fine${r.hidden ? ', show it' : ', clear reports'}</button>` : ''}${r.hidden ? '' : `<button class="btn sm" data-am="hide" data-id="${esc(r.id)}">Hide</button>`}<button class="btn sm bad" data-am="rm" data-id="${esc(r.id)}">Remove</button></div></div>`).join('') || `<div class="empty">${tab === 'reports' ? 'No reports.' : 'Nothing on the marketplace yet.'}</div>`);
  app().onclick = async e => { const b = e.target.closest('[data-am]'); if (!b) return; const r = all.find(x => x.id === b.dataset.id), k = b.dataset.am;
    if (k === 'open' || k === 'file') { b.disabled = true; try { await adOpen(r, k); } catch(x) { toast(x.message, 5000); } b.disabled = false; return; }
    if (k === 'hide' || k === 'show') return adDo(b, () => Cloud.rpc('moderate', {p_module: r.id, p_hide: k === 'hide'}), k === 'hide' ? 'Hidden.' : 'It\'s showing.');
    if (k === 'edit') { const d = await adAsk('Edit the listing', `<label>Title<input class="inp" name="t" maxlength="140" value="${esc(r.title)}" required></label><label>Description<textarea class="inp" name="a" maxlength="600" rows="3">${esc(r.about)}</textarea></label>`, 'Save'); if (d) adDo(b, () => Cloud.rpc('admin_edit_module', {p_module: r.id, p_title: d.t, p_about: d.a}), 'Saved.'); }
    if (k === 'rm' && await adAsk(`Remove “${esc(r.title)}”?`, `<p>It comes off the marketplace and goes back to being private to ${esc(r.username)}. To return, it has to be checked again.</p>`, 'Remove', true)) adDo(b, () => Cloud.rpc('admin_remove_module', {p_module: r.id}), 'Removed.'); };
}

/* ---- the 30-day log ---- */
const adGroups = [['', 'Everything'], ['account', 'Accounts and sign-ins'], ['sync', 'Syncing'], ['market', 'Modules and banks'], ['class', 'Classes'], ['report', 'Reports'], ['admin', 'Admin actions'], ['error', 'Errors']];
const adNames = {'error.app': 'Error in the app', 'error.server': 'Error on the server', 'account.signin_failed': 'Failed sign-in', 'account.created': 'Made an account', 'account.deleted': 'Account deleted', 'sync.sent': 'Synced: sent', 'sync.received': 'Synced: received', 'market.added': 'Added a module', 'market.removed': 'Removed an added module', 'market.submitted': 'Sent in a module', 'market.withdrawn': 'Took a module back', 'report.sent': 'Reported a module', 'class.created': 'Made a class', 'class.deleted': 'Deleted a class', 'class.joined': 'Joined a class', 'class.left': 'Left a class', 'class.removed_student': 'Took a student out', 'class.gave_module': 'Gave a class a module', 'class.set_work': 'Set work', 'class.deleted_work': 'Deleted work', 'class.gave_time': 'Gave more time', 'class.collected': 'Collected papers', 'class.fixed_key': 'Fixed an answer key', 'class.released': 'Sent grades back', 'class.took_suggestions': 'Used AI marks', 'admin.changed_ai': 'Changed the AI settings'};
const adKind = k => { if (adNames[k]) return adNames[k]; const t = k.split('.')[1].replace(/_/g, ' ').replace(/\bsat\b/, 'SAT'); return t[0].toUpperCase() + t.slice(1); };
const adBrowser = u => { const b = /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : ''; const o = /Android/.test(u) ? 'Android' : /iPhone|iPad/.test(u) ? 'iOS' : /Windows/.test(u) ? 'Windows' : /Mac OS/.test(u) ? 'Mac' : /CrOS/.test(u) ? 'ChromeOS' : /Linux/.test(u) ? 'Linux' : ''; return b || o ? [b, o].filter(Boolean).join(' on ') : u.slice(0, 60); };
const adDetail = d => Object.entries(d).filter(([k]) => !['module', 'from'].includes(k)).map(([k, v]) => `${k === 'message' ? '' : k.replace(/_/g, ' ') + ' '}${k === 'browser' ? adBrowser(String(v)) : k === 'bytes' ? adSize(v) : v}`).join(', ');
async function adLogs(box){
  box.innerHTML = `<div class="row mkbar"><input class="inp" id="mkq" type="search" placeholder="Search by person, event or text" aria-label="Search the logs" value="${esc(AD.find)}"><select class="inp" id="mkc" aria-label="Kind">${adGroups.map(([k, l]) => `<option value="${k}" ${k === AD.grp ? 'selected' : ''}>${l}</option>`).join('')}</select><button class="btn" id="adcsv">Download CSV</button></div><p class="small muted" id="adst"></p><div id="adl"><p class="muted">Loading…</p></div>`;
  let rows = [], more = false, turn = 0;
  const get = async before => { const r = await Cloud.rpc('admin_logs', {p_before: before, p_group: AD.grp, p_find: AD.find.trim(), p_limit: 200}); return r; };
  const draw = () => { const L = $('#adl'); if (!L) return; let day = '';
    L.innerHTML = rows.length ? `<table class="adlog"><thead><tr><th>Time</th><th>Who</th><th>What</th><th>Details</th></tr></thead><tbody>${rows.map(r => { const t = new Date(r.at), d = t.toLocaleDateString([], {weekday: 'long', day: 'numeric', month: 'long'}), g = r.kind.split('.')[0]; const h = d === day ? '' : `<tr class="adday"><th colspan="4">${esc(d)}</th></tr>`; day = d;
      return h + `<tr data-g="${esc(g)}"><td class="mono">${t.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit', second: '2-digit'})}</td><td>${esc(r.who || '–')}</td><td>${esc(adKind(r.kind))}</td><td class="muted">${esc(adDetail(r.detail))}</td></tr>`; }).join('')}</tbody></table>${more ? '<button class="btn" id="admore">Show older</button>' : ''}` : '<div class="empty">Nothing matches that.</div>';
    const b = $('#admore'); if (b) b.onclick = async () => { b.disabled = true; try { const r = await get(rows[rows.length - 1].id); rows = rows.concat(r.rows); more = r.rows.length === 200; draw(); } catch(x) { toast(x.message, 5000); b.disabled = false; } }; };
  const load = async () => { const me = ++turn, r = await get(null); if (me !== turn || !box.isConnected) return; rows = r.rows; more = rows.length === 200; const s = r.stats;
    $('#adst').textContent = `${s.total.toLocaleString()} entries${s.oldest ? ' since ' + new Date(s.oldest).toLocaleDateString() : ''}, ${adSize(s.log_bytes)}. In the last day: ${s.people_today} ${s.people_today === 1 ? 'person' : 'people'}, ${s.errors_today} error${s.errors_today === 1 ? '' : 's'}. Entries are deleted after 30 days.`; draw(); };
  const fail = x => toast(x.message, 5000); let wait;
  $('#mkq').oninput = e => { AD.find = e.target.value; clearTimeout(wait); wait = setTimeout(() => load().catch(fail), 350); };
  $('#mkc').onchange = e => { AD.grp = e.target.value; load().catch(fail); };
  $('#adcsv').onclick = async e => { const b = e.target; b.disabled = true;
    try { let all = [], at = null; do { const r = await Cloud.rpc('admin_logs', {p_before: at, p_group: AD.grp, p_find: AD.find.trim(), p_limit: 1000}); all = all.concat(r.rows); at = r.rows.length === 1000 ? r.rows[999].id : null; b.textContent = all.length.toLocaleString() + '…'; } while (at && all.length < 100000);
      const cell = v => { v = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };   // a name or message can't become a spreadsheet formula
      download('zerobloat-logs.csv', ['time,who,event,details', ...all.map(r => [r.at, r.who, r.kind, JSON.stringify(r.detail)].map(cell).join(','))].join('\n')); } catch(x) { fail(x); }
    b.disabled = false; b.textContent = 'Download CSV'; };
  await load();
}

/* ---- space on the free plan ---- */
const AD_FILES = 1e9, AD_DB = 5e8;
const adFull = d => { const L = [['files', d.files_bytes / AD_FILES], ['database', d.db_bytes / AD_DB]].filter(x => x[1] > .7); return L.length ? `<div class="callout trap"><div class="lbl">Running out of room</div>The free plan's ${L.map(x => `${x[0]} ${x[0] === 'files' ? 'space' : ''} is ${Math.round(x[1] * 100)}% full`).join(' and ')}. The <a href="#/admin/storage">Storage</a> tab shows who uses the most.</div>` : ''; };
async function adStorage(box){
  const d = await Cloud.rpc('admin_people'); if (!box.isConnected) return;
  const bar = (l, v, max, note) => `<div class="card block"><div class="row"><b>${l}</b><span class="spacer"></span><span class="mono">${adSize(v)} of ${adSize(max)}</span></div><div class="bar adbar"><i style="width:${Math.max(.5, Math.min(100, 100 * v / max))}%${v / max > .7 ? ';background:var(--bad)' : ''}"></i></div><p class="small muted">${note}</p></div>`;
  const top = d.people.map(p => ({n: p.username, f: p.file_bytes, r: p.data_bytes})).filter(p => p.f + p.r).sort((a, b) => b.f + b.r - a.f - a.r).slice(0, 25);
  box.innerHTML = adFull(d) + bar('Files', d.files_bytes, AD_FILES, 'Modules and question banks. Each account can hold 40 MB, and nobody can add files once the total passes 900 MB.') + bar('Database', d.db_bytes, AD_DB, `Accounts, progress and settings, plus ${adSize(d.log_bytes)} of logs.`) +
    `<h2>Who uses the most</h2>${top.length ? `<table class="adlog"><thead><tr><th>Person</th><th>Files</th><th>Progress and settings</th></tr></thead><tbody>${top.map(p => `<tr><td>${esc(p.n)}</td><td class="mono">${adSize(p.f)}</td><td class="mono">${adSize(p.r)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Nobody has saved anything yet.</p>'}
    <h2>SAT lessons</h2><p class="small muted">One copy, for the people you switch the SAT on for. Put in a new version by picking its <code>.zbmod.json</code> file.</p><label class="btn">Replace the lessons<input type="file" id="adsat" accept=".json" hidden></label>`;
  $('#adsat').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const t = toast('Uploading the lessons…', 60000);
    try { const m = safeModule(JSON.parse(await f.text())); if (m.id !== 'sat-digital' || !Array.isArray(m.chapters) || !m.chapters.length) throw new Error('That isn\'t the SAT module.'); await Cloud.setLessons(m); t.remove(); toast('Done. People with the SAT get it when they next sync.', 4000); } catch(x) { t.remove(); toast(x instanceof SyntaxError ? 'That file isn\'t a module.' : x.message, 5000); } };
}
