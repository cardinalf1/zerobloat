/* ---------- the marketplace: everyone's public modules, and your own ---------- */
let MKT = {rows: null, q: '', cls: '', sort: 'new', at: 0};
const mkOne = id => modules.find(m => m._from && m._from.id === id);
const mkTabs = on => `<div class="tabs"><a href="#/market" class="${on === '' ? 'on' : ''}">Browse</a><a href="#/market/mine" class="${on === 'mine' ? 'on' : ''}">My modules</a>${Cloud.may().admin ? '<a href="#/admin/queue">Manage it</a>' : ''}</div>`;
async function viewMarket(tab){
  crumbs([['Library', '#/'], ['Marketplace']]);
  if (tab === 'mine') return viewMine();
  app().innerHTML = `<h1>Marketplace</h1>${mkTabs('')}<div id="mk"></div>`;
  const box = $('#mk');
  if (!online()) { box.innerHTML = offNote('The marketplace needs the internet.'); return; }
  if (!Cloud.uid()) { box.innerHTML = '<div class="empty"><b>Sign in to see the marketplace.</b><br>It\'s where people share modules they made. <a href="#/account">Sign in or make an account</a>.</div>'; return; }
  if (!MKT.rows || Date.now() - MKT.at > 60000) {
    box.innerHTML = '<p class="muted">Loading modules…</p>';
    try { MKT.rows = await Cloud.send('/rest/v1/modules?visibility=eq.public&hidden=is.false&order=published_at.desc&limit=500&select=id,owner,mid,title,subject,board,class,version,about,chapters,questions,minutes,bytes,hash,file,installs,published_at,updated_at,author:profiles!modules_owner_fkey(username)', {auth: !!Cloud.uid() && !Cloud.me().dead}); MKT.at = Date.now(); }
    catch(e) { if (box.isConnected) { box.innerHTML = `<div class="empty">${esc(e.message)}<br><button class="btn" style="margin-top:14px">Try again</button></div>`; $('button', box).onclick = () => route(); } return; }
    if (!box.isConnected) return;
  }
  const classes = [...new Set(MKT.rows.map(r => clsName(r.class)).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, {numeric: true}));
  if (!classes.includes(MKT.cls)) MKT.cls = '';
  box.innerHTML = MKT.rows.length ? `<div class="row mkbar"><input class="inp" id="mkq" type="search" placeholder="Search by subject, board, class or author" aria-label="Search the marketplace" value="${esc(MKT.q)}">
      <select class="inp" id="mkc" aria-label="Class"><option value="">Every class</option>${classes.map(c => `<option ${c === MKT.cls ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <select class="inp" id="mks" aria-label="Order"><option value="new">Newest first</option><option value="top" ${MKT.sort === 'top' ? 'selected' : ''}>Most added</option></select></div><div id="mkl"></div>`
    : `<div class="empty"><b>Nothing here yet.</b><br>Be the first: open <a href="#/market/mine">My modules</a> and send one in.</div>`;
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
    if (b.dataset.mk === 'file') { b.disabled = true; try { const m = await Cloud.download(r); download(m.id + '.zbmod.json', JSON.stringify(bareModule(m), null, 1)); } catch(x) { toast(x.message, 5000); } b.disabled = false; }
  };
}
function mkCard(r){
  const mineHere = r.owner === Cloud.uid(), got = mkOne(r.id), nu = got && got._from.hash !== r.hash;
  return `<article class="card mkc"><div class="kick">${esc([r.board, clsName(r.class)].filter(Boolean).join(' · ') || 'Any class')}</div><h3>${esc(r.title)}</h3>
    <div class="small muted">by ${esc((r.author || {}).username || 'someone')} · ${r.chapters} chapter${r.chapters === 1 ? '' : 's'} · ${r.questions} question${r.questions === 1 ? '' : 's'} · ${r.installs} added it</div>${etaBit(r.minutes, 'Time for all the lessons. Cards and questions are extra.')}
    ${r.about ? `<p class="small mkabout">${esc(r.about)}</p>` : ''}<span class="spacer"></span>
    <div class="row">${mineHere ? '<a class="btn sm" href="#/market/mine">Yours</a>' : got && !nu ? `<a class="btn sm" href="#/m/${esc(got.id)}">✓ Added. Open it</a>` : `<button class="btn sm pri" data-mk="add" data-id="${esc(r.id)}">${nu ? 'Update' : '＋ Add'}</button>`}
      <span class="small dim">${r.bytes > 1e6 ? (r.bytes / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(r.bytes / 1e3)) + ' KB'}</span><span class="spacer"></span><button class="btn sm ghost" data-mk="file" data-id="${esc(r.id)}">Download</button>${Cloud.uid() && !mineHere ? `<button class="btn sm ghost" data-mk="report" data-id="${esc(r.id)}">Report</button>` : ''}</div></article>`;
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
  const line = m => { const c = m._cloud || {}, pub = c.vis === 'public', bank = Cloud.ownCount(m), sub = c.sub || {}, wait = sub.state === 'waiting', no = sub.state === 'rejected';
    const st = !inn ? ['On this device', ''] : !c.id ? ['Waiting to sync', ''] : pub && c.hidden ? ['Hidden by the admin or after reports', 'high'] : pub ? ['On the marketplace', 'acc'] : wait ? ['Being checked', ''] : no ? ['Not approved', 'high'] : ['Private', ''];
    return `<div class="card block mkm"><div><b>${esc(modTitle(m))}</b> <span class="pill ${st[1]}">${st[0]}</span><div class="small muted">${esc([m.board, clsName(m.class)].filter(Boolean).join(' · '))}${pub ? ` · ${c.installs || 0} added it` : ''}${pub && wait ? ' · your update is being checked' : c.edited ? ' · you changed it since it was approved' : ''}${bank ? ` · question bank of ${bank.toLocaleString()}, private to you` : ''}</div>${etaTag(lessonTimes(m, m.chapters))}${no ? `<div class="small"><b>${pub ? 'Your update wasn\'t approved.' : 'Why:'}</b> ${esc(sub.reason || 'No reason given.')}</div>` : ''}</div><span class="spacer"></span>
      ${!inn || !on || !c.id ? '' : (wait ? `<button class="btn sm" data-my="back" data-id="${esc(m.id)}">Take it back</button>` : pub && !c.edited ? '' : `<button class="btn sm pri" data-my="pub" data-id="${esc(m.id)}">${pub ? 'Send in the update' : no ? 'Send it in again' : 'Share on the marketplace'}</button>`) + (pub ? `<button class="btn sm" data-my="priv" data-id="${esc(m.id)}">Make private</button>` : '')}<a class="btn sm ghost" href="#/m/${esc(m.id)}">Open</a></div>`; };
  app().innerHTML = `<h1>Marketplace</h1>${mkTabs('mine')}${inn ? '' : `<div class="card block row"><span>Sign in to keep your modules in your account and share them.</span><span class="spacer"></span><a class="btn pri" href="#/account" data-online>Sign in</a></div>`}
    ${inn && !on ? '<p class="muted">You\'re offline. Sharing comes back when the internet does.</p>' : ''}
    <h2>Made or added by you</h2><p class="small muted">Only you can see these. Share one and it's checked by the admin before anyone else can see it.</p>${own.map(line).join('') || '<div class="empty">None yet. <a href="#/make">Make a module</a> or add a module file from the library.</div>'}
    ${from.length ? `<h2>From the marketplace</h2>${from.map(m => `<div class="card block mkm"><div><b>${esc(modTitle(m))}</b><div class="small muted">${m._from.by ? 'by ' + esc(m._from.by) : 'Someone else\'s module'}${m._from.update ? ' · an update is out' : ''}</div>${etaTag(lessonTimes(m, m.chapters))}</div><span class="spacer"></span>${m._from.update && on ? '<a class="btn sm pri" href="#/market">Get the update</a>' : ''}<a class="btn sm ghost" href="#/m/${esc(m.id)}">Open</a></div>`).join('')}` : ''}
    ${inn && hiddenMods().length ? '<p class="small muted">You removed some built-in lessons. <button class="btn sm" data-my="lessons">Bring them back</button></p>' : ''}
    <p class="small muted" style="margin-top:20px">Remove modules in <a href="#/settings">Settings</a>.</p>`;
  app().onclick = async e => {
    const b = e.target.closest('[data-my]'); if (!b) return; if (b.dataset.my === 'lessons') { setHidden([]); Cloud.touchModules(); await Cloud.run(); return route(); } const m = realMod(b.dataset.id); if (!m) return; const k = b.dataset.my;
    if (k === 'pub') return mkPublish(m);
    b.disabled = true;
    try {
      if (k === 'back') { await Cloud.rpc('withdraw_module', {p_module: m._cloud.id}); delete m._cloud.sub; toast('Taken back. It stays private.'); }
      if (k === 'priv') { await Cloud.upload(m, {visibility: 'private'}); MKT.rows = null; toast('Private again. Anything waiting to be checked is taken back too. People who already added it keep their copy.', 4000); }
      await saveModules();
    } catch(x) { toast(x.message, 5000); }
    if (/market\/mine/.test(location.hash)) route();
  };
}
function mkPublish(m){
  const c = m._cloud || {}, pyq = m.chapters.reduce((s, ch) => s + ch.questions.filter(q => !Cloud.bankCount({chapters: [{questions: [q]}]}) && isPYQ(q)).length, 0), bank = Cloud.bankCount(m);
  const again = c.vis === 'public', d = modal(`<h2 style="margin-top:0">Share “${esc(modTitle(m))}”</h2><p>The admin opens it and checks it first. Once it's approved, everyone signed in can find it, download it and see your username, <b>${esc(Cloud.me().name)}</b>.${again ? ' The version that\'s up now stays until then.' : ''}</p>
    ${bank ? `<p class="small muted">Questions from your question bank (${bank.toLocaleString()}) are left out.</p>` : ''}${pyq ? `<p class="small muted">${pyq} question${pyq === 1 ? ' looks' : 's look'} like past-paper questions. Exam boards usually own those, so check you're allowed to share them.</p>` : ''}
    <form class="acf"><label>What's in it, in a sentence or two<textarea class="inp" name="a" maxlength="600" rows="3">${esc(c.about || '')}</textarea></label>
    <label class="toggle"><input type="checkbox" name="ok" required><span><b>I made this, or I'm allowed to share it</b></span></label><p class="acerr" role="alert"></p><div class="row"><button class="btn pri">Send it in</button><button class="btn ghost" type="button" data-close>Cancel</button></div></form>`);
  $('form', d).onsubmit = async e => { e.preventDefault(); const b = $('.btn.pri', d); b.disabled = true;
    try { await Cloud.submit(m, e.target.a.value.trim()); await saveModules(); d.remove(); toast('Sent. You\'ll see here when it\'s approved.', 4000); route(); }
    catch(x) { $('.acerr', d).textContent = x.message; b.disabled = false; } };
}
if (ONWEB && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.warn('offline copy unavailable', e));
