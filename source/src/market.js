/* ---------- the marketplace: everyone's public modules, and your own ---------- */
let MKT = {rows: null, q: '', cls: '', sort: 'new', at: 0, admin: null};
const mkOne = id => modules.find(m => m._from && m._from.id === id);
const mkTabs = on => `<div class="tabs"><a href="#/market" class="${on === '' ? 'on' : ''}">Browse</a><a href="#/market/mine" class="${on === 'mine' ? 'on' : ''}">My modules</a>${MKT.admin ? `<a href="#/market/reports" class="${on === 'reports' ? 'on' : ''}">Reports</a>` : ''}</div>`;
async function viewMarket(tab){
  crumbs([['Library', '#/'], ['Marketplace']]);
  tab = ['mine', 'reports'].includes(tab) ? tab : '';
  if (MKT.admin === null && Cloud.uid() && online()) { MKT.admin = false; Cloud.rpc('am_admin').then(a => { MKT.admin = !!a; if (a && /^#\/market/.test(location.hash)) route(); }).catch(() => { MKT.admin = null; }); }
  if (!Cloud.uid()) MKT.admin = null;
  if (tab === 'mine') return viewMine();
  app().innerHTML = `<h1>${tab ? 'Reports' : 'Marketplace'}</h1>${mkTabs(tab)}<div id="mk"></div>`;
  const box = $('#mk');
  if (!online()) { box.innerHTML = offNote('The marketplace needs the internet.'); return; }
  if (tab === 'reports') return mkReports(box);
  if (!MKT.rows || Date.now() - MKT.at > 60000) {
    box.innerHTML = '<p class="muted">Loading modules…</p>';
    try { MKT.rows = await Cloud.send('/rest/v1/modules?visibility=eq.public&hidden=is.false&order=published_at.desc&limit=500&select=id,owner,mid,title,subject,board,class,version,about,chapters,questions,bytes,hash,file,installs,published_at,updated_at,author:profiles!modules_owner_fkey(username)', {auth: !!Cloud.uid() && !Cloud.me().dead}); MKT.at = Date.now(); }
    catch(e) { if (box.isConnected) { box.innerHTML = `<div class="empty">${esc(e.message)}<br><button class="btn" style="margin-top:14px">Try again</button></div>`; $('button', box).onclick = () => route(); } return; }
    if (!box.isConnected) return;
  }
  const classes = [...new Set(MKT.rows.map(r => clsName(r.class)).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, {numeric: true}));
  if (!classes.includes(MKT.cls)) MKT.cls = '';
  box.innerHTML = MKT.rows.length ? `<div class="row mkbar"><input class="inp" id="mkq" type="search" placeholder="Search by subject, board, class or author" aria-label="Search the marketplace" value="${esc(MKT.q)}">
      <select class="inp" id="mkc" aria-label="Class"><option value="">Every class</option>${classes.map(c => `<option ${c === MKT.cls ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <select class="inp" id="mks" aria-label="Order"><option value="new">Newest first</option><option value="top" ${MKT.sort === 'top' ? 'selected' : ''}>Most added</option></select></div><div id="mkl"></div>`
    : `<div class="empty"><b>Nothing here yet.</b><br>Be the first: open <a href="#/market/mine">My modules</a> and make one public.</div>`;
  if (!MKT.rows.length) return;
  const draw = () => {
    const words = MKT.q.toLowerCase().split(/\s+/).filter(Boolean);
    let L = MKT.rows.filter(r => (!MKT.cls || clsName(r.class) === MKT.cls) && words.every(w => [r.title, r.subject, r.board, clsName(r.class), r.about, (r.author || {}).username].join(' ').toLowerCase().includes(w)));
    if (MKT.sort === 'top') L = L.slice().sort((a, b) => b.installs - a.installs);
    $('#mkl').innerHTML = L.length ? `<div class="grid mkgrid">${L.map(mkCard).join('')}</div>` : '<div class="empty">No module matches that.</div>';
  };
  draw();
  $('#mkq').oninput = e => { MKT.q = e.target.value; draw(); };
  $('#mkc').onchange = e => { MKT.cls = e.target.value; draw(); };
  $('#mks').onchange = e => { MKT.sort = e.target.value; draw(); };
  app().onclick = async e => {
    const b = e.target.closest('[data-mk]'); if (!b) return; const r = MKT.rows.find(x => x.id === b.dataset.id); if (!r) return;
    if (b.dataset.mk === 'add') { b.disabled = true; b.textContent = 'Adding…'; try { await mkAdd(r); } catch(x) { toast(x.message, 5000); } if (box.isConnected) draw(); }
    if (b.dataset.mk === 'report') mkReport(r);
  };
}
function mkCard(r){
  const mineHere = r.owner === Cloud.uid(), got = mkOne(r.id), nu = got && got._from.hash !== r.hash;
  return `<article class="card mkc"><div class="kick">${esc([r.board, clsName(r.class)].filter(Boolean).join(' · ') || 'Any class')}</div><h3>${esc(r.title)}</h3>
    <div class="small muted">by ${esc((r.author || {}).username || 'someone')} · ${r.chapters} chapter${r.chapters === 1 ? '' : 's'} · ${r.questions} question${r.questions === 1 ? '' : 's'} · ${r.installs} added it</div>
    ${r.about ? `<p class="small mkabout">${esc(r.about)}</p>` : ''}<span class="spacer"></span>
    <div class="row">${mineHere ? '<a class="btn sm" href="#/market/mine">Yours</a>' : got && !nu ? `<a class="btn sm" href="#/m/${esc(got.id)}">✓ Added. Open it</a>` : `<button class="btn sm pri" data-mk="add" data-id="${esc(r.id)}">${nu ? 'Update' : '＋ Add'}</button>`}
      <span class="small dim">${r.bytes > 1e6 ? (r.bytes / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(r.bytes / 1e3)) + ' KB'}</span><span class="spacer"></span>${Cloud.uid() && !mineHere ? `<button class="btn sm ghost" data-mk="report" data-id="${esc(r.id)}">Report</button>` : ''}</div></article>`;
}
async function mkAdd(r){
  const m = await Cloud.download(r), got = mkOne(r.id), signed = !!Cloud.uid();
  if (got) m.id = got.id;                                                         // an update keeps its id, so stats carry on
  else if (realMod(m.id)) m.id = m.id + '~' + r.id.slice(0, 6);                    // never replaces something already here
  Cloud.place(m, {_from: {id: r.id, hash: r.hash, by: (r.author || {}).username || '', pending: true}});
  if (signed) try { await Cloud.addLib(r.id, m.id); delete m._from.pending; if (!got) r.installs++; } catch(e) { /* the next sync adds it to the account */ }
  await saveModules(); modulesChanged();
  toast(got ? `“${modTitle(m)}” updated.` : `“${modTitle(m)}” is in your library.`);
}
function mkReport(r){
  const m = modal(`<h2 style="margin-top:0">Report “${esc(r.title)}”</h2><form class="acf"><label>What's wrong with it?<select class="inp" name="k"><option>Copied from a book, paper or website without permission</option><option>Wrong or misleading content</option><option>Rude, unsafe or not for school</option><option>Spam or broken</option><option>Something else</option></select></label>
    <label>Anything to add? (optional)<input class="inp" name="t" maxlength="300"></label><p class="acerr" role="alert"></p><div class="row"><button class="btn pri">Send report</button><button class="btn ghost" type="button" data-close>Cancel</button></div></form>`);
  $('form', m).onsubmit = async e => { e.preventDefault(); const f = e.target;
    try { await Cloud.send('/rest/v1/reports?on_conflict=module_id,user_id', {auth: true, body: {module_id: r.id, reason: (f.k.value + (f.t.value ? ': ' + f.t.value : '')).slice(0, 500)}, headers: {Prefer: 'resolution=ignore-duplicates,return=minimal'}}); m.remove(); toast('Reported. Thanks.'); }
    catch(x) { $('.acerr', m).textContent = x.message; } };
}
/* your own modules: private until you say so */
function viewMine(){
  const own = Cloud.mine(), from = modules.filter(m => m._from), inn = !!Cloud.uid(), on = online();
  const line = m => { const c = m._cloud || {}, pub = c.vis === 'public', bank = Cloud.bankCount(m);
    const st = !inn ? ['On this device', ''] : c.off ? ['Only on this device', ''] : !c.id ? ['Waiting to sync', ''] : pub && c.hidden ? ['Hidden after reports', 'high'] : pub ? ['Public', 'acc'] : ['Private', ''];
    return `<div class="card block mkm"><div><b>${esc(modTitle(m))}</b> <span class="pill ${st[1]}">${st[0]}</span><div class="small muted">${esc([m.board, clsName(m.class)].filter(Boolean).join(' · '))}${pub ? ` · ${c.installs || 0} added it` : ''}${c.edited ? ' · you changed it since you published' : ''}${bank ? ` · question bank (${bank.toLocaleString()}) stays on this device` : ''}</div></div><span class="spacer"></span>
      ${!inn || !on ? '' : c.off || !c.id ? `<button class="btn sm" data-my="save" data-id="${esc(m.id)}">Save to account</button>` : pub ? `${c.edited ? `<button class="btn sm pri" data-my="pub" data-id="${esc(m.id)}">Publish changes</button>` : ''}<button class="btn sm" data-my="priv" data-id="${esc(m.id)}">Make private</button>` : `<button class="btn sm pri" data-my="pub" data-id="${esc(m.id)}">Make public</button>`}<a class="btn sm ghost" href="#/m/${esc(m.id)}">Open</a></div>`; };
  app().innerHTML = `<h1>Marketplace</h1>${mkTabs('mine')}${inn ? '' : `<div class="card block row"><span>Sign in to keep your modules in your account and share them.</span><span class="spacer"></span><a class="btn pri" href="#/account" data-online>Sign in</a></div>`}
    ${inn && !on ? '<p class="muted">You\'re offline. Sharing comes back when the internet does.</p>' : ''}
    <h2>Made or added by you</h2><p class="small muted">Only you can see these unless you make them public.</p>${own.map(line).join('') || '<div class="empty">None yet. <a href="#/make">Make a module</a> or add a module file from the library.</div>'}
    ${from.length ? `<h2>From the marketplace</h2>${from.map(m => `<div class="card block mkm"><div><b>${esc(modTitle(m))}</b><div class="small muted">${m._from.by ? 'by ' + esc(m._from.by) : 'Someone else\'s module'}${m._from.update ? ' · an update is out' : ''}</div></div><span class="spacer"></span>${m._from.update && on ? '<a class="btn sm pri" href="#/market">Get the update</a>' : ''}<a class="btn sm ghost" href="#/m/${esc(m.id)}">Open</a></div>`).join('')}` : ''}
    <p class="small muted" style="margin-top:20px">Remove modules in <a href="#/settings">Settings</a>.</p>`;
  app().onclick = async e => {
    const b = e.target.closest('[data-my]'); if (!b) return; const m = realMod(b.dataset.id); if (!m) return; const k = b.dataset.my;
    if (k === 'pub') return mkPublish(m);
    b.disabled = true;
    try {
      if (k === 'save') { delete m._cloud; await Cloud.upload(m); }
      if (k === 'priv') { await Cloud.upload(m, {visibility: 'private'}); MKT.rows = null; toast('Private again. People who already added it keep their copy.', 4000); }
      await saveModules();
    } catch(x) { toast(x.message, 5000); }
    if (/market\/mine/.test(location.hash)) route();
  };
}
function mkPublish(m){
  const c = m._cloud || {}, pyq = m.chapters.reduce((s, ch) => s + ch.questions.filter(q => !Cloud.bankCount({chapters: [{questions: [q]}]}) && isPYQ(q)).length, 0), bank = Cloud.bankCount(m);
  const d = modal(`<h2 style="margin-top:0">Make “${esc(modTitle(m))}” public</h2><p>Anyone can find it, add it and see your username, <b>${esc(Cloud.me().name)}</b>.</p>
    ${bank ? `<p class="small muted">Questions from your question bank (${bank.toLocaleString()}) are left out.</p>` : ''}${pyq ? `<p class="small muted">${pyq} question${pyq === 1 ? ' looks' : 's look'} like past-paper questions. Exam boards usually own those, so check you're allowed to share them.</p>` : ''}
    <form class="acf"><label>What's in it, in a sentence or two<textarea class="inp" name="a" maxlength="600" rows="3">${esc(c.about || '')}</textarea></label>
    <label class="toggle"><input type="checkbox" name="ok" required><span><b>I made this, or I'm allowed to share it</b></span></label><p class="acerr" role="alert"></p><div class="row"><button class="btn pri">${c.vis === 'public' ? 'Publish changes' : 'Make it public'}</button><button class="btn ghost" type="button" data-close>Cancel</button></div></form>`);
  $('form', d).onsubmit = async e => { e.preventDefault(); const b = $('.btn.pri', d); b.disabled = true;
    try { await Cloud.upload(m, {visibility: 'public', about: e.target.a.value.trim()}); await saveModules(); MKT.rows = null; d.remove(); toast('It\'s public.'); route(); }
    catch(x) { $('.acerr', d).textContent = x.message; b.disabled = false; } };
}
/* only for admins; the server checks again */
async function mkReports(box){
  try {
    const L = await Cloud.send('/rest/v1/reports?select=reason,created_at,module:modules!reports_module_id_fkey(id,title,hidden,about)&order=created_at.desc&limit=500', {auth: true}), by = {};
    L.forEach(r => { if (r.module) (by[r.module.id] = by[r.module.id] || {m: r.module, r: []}).r.push(r.reason); });
    box.innerHTML = '<p class="muted">Three different people reporting a module hides it by itself. You can hide one sooner, or clear its reports and show it again.</p>' + (Object.values(by).map(o => `<div class="card block"><div class="row"><b>${esc(o.m.title)}</b>${o.m.hidden ? '<span class="pill high">Hidden</span>' : ''}<span class="spacer"></span>${o.m.hidden ? '' : `<button class="btn sm bad" data-mod="1" data-id="${esc(o.m.id)}">Hide it</button>`}<button class="btn sm" data-mod="0" data-id="${esc(o.m.id)}">It's fine, clear reports</button></div><ul class="small">${o.r.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('') || '<div class="empty">No reports.</div>');
  } catch(e) { box.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
  app().onclick = async e => { const b = e.target.closest('[data-mod]'); if (!b) return; b.disabled = true; try { await Cloud.rpc('moderate', {p_module: b.dataset.id, p_hide: b.dataset.mod === '1'}); MKT.rows = null; } catch(x) { toast(x.message, 5000); } route(); };
}
if (ONWEB && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.warn('offline copy unavailable', e));
