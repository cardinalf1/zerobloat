/* ---------- accounts and sync ----------
   Everything still lives on the device first (IndexedDB). An account adds a copy on the server that merges with it.
   No request is ever needed to open the app, and every failure here just means "try again later".
   The key below is the publishable one: it is meant to be public. The rules are in supabase/migrations. */
const CLOUD = {url: 'https://rtohgtwswxurjtdwarqy.supabase.co', key: 'sb_publishable_wZllLhIFtIL79lOOrTreGg_onRVc9ty'};
const ONWEB = document.documentElement.dataset.web === '1';
const online = () => !window.Net || Net.online;
/* the same JSON whatever order the keys are in (the server reorders them) */
const canon = v => Array.isArray(v) ? '[' + v.map(x => canon(x === undefined ? null : x)).join(',') + ']'
  : v && typeof v === 'object' ? '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v === undefined ? null : v);
const cleanItem = v => JSON.parse(JSON.stringify(v).replace(/\\u0000/g, ''));
const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
const b64url = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sha256 = s => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));

const Cloud = (() => {
  const SK = 'zb_session';
  let S = null, state = 'idle', last = 0, err = '', timer = null, modsDirty = true, running = null, again = false, google = false;
  const read = () => { try { S = JSON.parse(localStorage.getItem(SK)) || null; } catch(e) { S = null; } return S; };
  const keep = s => { S = s; try { s ? localStorage.setItem(SK, JSON.stringify(s)) : localStorage.removeItem(SK); } catch(e) {} };
  const uid = () => S && S.name ? S.uid : '';
  read();

  class ApiError extends Error { constructor(msg, status, code){ super(msg); this.status = status; this.code = code; } }
  async function send(path, o = {}){
    const h = {apikey: CLOUD.key, ...(o.headers || {})};
    let body = o.body; if (body !== undefined && !(body instanceof Blob)) { body = JSON.stringify(body); h['Content-Type'] = 'application/json'; }
    h.Authorization = 'Bearer ' + (o.auth ? await token() : CLOUD.key);
    let r; try { r = await fetch(CLOUD.url + path, {method: o.method || (body === undefined ? 'GET' : 'POST'), headers: h, body, cache: 'no-store'}); }
    catch(e) { if (window.Net) Net.check(); throw new ApiError("Can't reach the server. Your work is safe on this device.", 0); }
    if (r.ok) return o.raw ? r : r.status === 204 ? null : r.text().then(t => t ? JSON.parse(t) : null);
    const j = await r.json().catch(() => ({}));
    throw new ApiError(j.error_description || j.msg || j.message || (typeof j.error === 'string' && j.error) || 'The server said no (' + r.status + ').', r.status, j.error_code || j.code);
  }
  const lock = (name, fn) => navigator.locks ? navigator.locks.request(name, fn) : fn();
  const fromToken = (t, old) => ({...(old || {}), at: t.access_token, rt: t.refresh_token, exp: Date.now() + (t.expires_in - 60) * 1000, uid: t.user.id, google: (t.user.app_metadata || {}).provider === 'google'});
  async function token(){
    if (!S) throw new ApiError('Sign in first.', 401);
    if (S.exp > Date.now()) return S.at;
    return lock('zb-token', async () => {   // tabs share one session, so only one of them refreshes it
      const mine = S.uid; read(); if (!S || S.uid !== mine) throw new ApiError('Sign in first.', 401);
      if (S.exp > Date.now()) return S.at;
      try { keep(fromToken(await send('/auth/v1/token?grant_type=refresh_token', {body: {refresh_token: S.rt}}), S)); }
      catch(e) { if (e.status >= 400 && e.status < 500 && e.status !== 429) { S.dead = true; keep(S); } throw e; }
      return S.at;
    });
  }
  const rpc = (fn, args) => send('/rest/v1/rpc/' + fn, {auth: true, body: args || {}});
  const account = (body, auth) => send('/functions/v1/account', {auth, body});

  /* ---- progress: one item per answer, session, read mark, card, flag, note and test ---- */
  const KINDS = {
    attempt: {all: () => P.attempts.map(a => [a.id, a]), ts: a => Math.max(a.ts || 0, a.whyAt || 0), list: 'attempts'},
    session: {all: () => P.sessions.map(s => [s.id, s]), ts: s => s.end || s.ts, list: 'sessions'},
    read: {box: 'read', ts: v => +v, gone: true}, flag: {box: 'flags', ts: v => +v, gone: true},
    mug: {box: 'mug', ts: v => v.last}, lx: {box: 'lx', ts: v => v.last}, note: {box: 'notes', ts: v => v.ts},
    test: {box: 'tests', ts: v => (v.rec || {}).lastActivityAt || (v.rec || {}).startedAt},
  };
  const items = kind => { const k = KINDS[kind]; return k.box ? Object.entries(P[k.box] || {}) : k.all(); };
  /* what the server had last time lives inside P, so the two are always saved together */
  const sync = () => P._sync = P._sync || {rev: 0, epoch: null, seen: {}};
  const sig = v => hash(canon(v));
  function changes(){
    const y = sync(), out = [];
    for (const kind in KINDS) {
      const K = KINDS[kind], here = new Set();
      for (const [k, v] of items(kind)) { const id = kind + '|' + k; here.add(id); if (!k || k.length > 300 || v == null) continue;
        const d = cleanItem(v), h = sig(d); if (y.seen[id] === h || canon(d).length > 450000) continue;
        out.push({id, h, it: {kind, key: k, data: d, ts: Math.round(+K.ts(v)) || 0}}); }
      if (K.gone) for (const id in y.seen) if (id.startsWith(kind + '|') && y.seen[id] !== '' && !here.has(id)) out.push({id, h: '', it: {kind, key: id.slice(kind.length + 1), data: null, ts: Date.now()}});
    }
    return out;
  }
  function apply(rows){
    const y = sync(), dirty = new Map(changes().map(c => [c.id, c.it])), at = {}; let n = 0;
    for (const kind in KINDS) if (KINDS[kind].list) at[kind] = new Map(P[KINDS[kind].list].map((x, i) => [x.id, i]));
    for (const [kind, key, data, ts] of rows) {
      const K = KINDS[kind], id = kind + '|' + key; if (!K || key === '__proto__') continue;
      y.seen[id] = data === null ? '' : sig(data);
      const mine = dirty.get(id); if (mine && (mine.data === null || mine.ts > ts)) continue;   // changed here since, and newer: it goes up next
      n++;
      if (K.list) { if (data === null) continue; const L = P[K.list], i = at[kind].get(key); if (i === undefined) { at[kind].set(key, L.length); L.push(data); } else L[i] = data; }
      else { const box = P[K.box] = P[K.box] || {}; if (data === null) delete box[key]; else box[key] = data; }
    }
    if (n) { P.attempts.sort((a, b) => a.ts - b.ts); P.sessions.sort((a, b) => a.ts - b.ts); }
    return n;
  }
  async function syncProgress(me){
    let got = 0;
    for (let round = 0; round < 40; round++) {
      let y = sync(), r;
      do {
        r = await rpc('pull_items', {p_since: y.rev}); if (uid() !== me) return got;
        if (y.epoch !== null && r.epoch !== y.epoch) {   // all progress was deleted from another device
          P = Object.assign(blankProgress(), {_sync: {rev: 0, epoch: r.epoch, seen: {}}}); y = sync(); got++; r = {more: true}; continue; }
        y.epoch = r.epoch; got += apply(r.items); y.rev = r.rev;
      } while (r.more);
      await writeProgress();
      const ch = changes(); if (!ch.length) return got;
      const part = ch.slice(0, 300), res = await rpc('push_items', {p_epoch: y.epoch, p_items: part.map(c => c.it)}); if (uid() !== me) return got;
      if (res.stale) continue;
      part.forEach(c => { y.seen[c.id] = c.h; });
      if (res.rev === y.rev + 1) y.rev = res.rev;   // nobody else pushed in between, so there is nothing of theirs to fetch
      await writeProgress();
    }
    return got;
  }

  /* ---- modules ---- */
  const COLS = 'id,mid,title,subject,board,class,version,about,chapters,questions,bytes,hash,file,visibility,hidden,installs,updated_at,published_at';
  const mine = () => modules.filter(m => !m._bundled && !m._from);
  const isBank = q => q.bank || /^cb-/.test(q.id);
  /* what goes to the server: no bookkeeping, and never a question bank */
  function outgoing(m){ const c = bareModule(m); c.chapters = c.chapters.map(ch => ({...ch, questions: (ch.questions || []).filter(q => !isBank(q))})); delete c.uid_aliases; return c; }
  const bankCount = m => m.chapters.reduce((s, c) => s + (c.questions || []).filter(isBank).length, 0);
  async function pack(m){
    const text = canon(outgoing(m)), h = hex(await sha256(text)).slice(0, 40);
    return {text, h, zip: () => new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).blob()};
  }
  async function unpack(res){
    const rd = res.body.pipeThrough(new DecompressionStream('gzip')).getReader(), parts = []; let n = 0;
    for (;;) { const {done, value} = await rd.read(); if (done) break; n += value.length; if (n > SAFE_MAX) { rd.cancel(); throw new Error('That module is too big to open.'); } parts.push(value); }
    return normaliseModule(safeModule(JSON.parse(await new Blob(parts).text())));
  }
  const fileUrl = f => '/storage/v1/object/modules/' + f.split('/').map(encodeURIComponent).join('/');
  const download = async row => unpack(await send(fileUrl(row.file), {auth: !!uid() && !S.dead, raw: true}));
  const cut = (s, n) => String(s == null ? '' : s).slice(0, n);
  const facts = m => ({title: cut(modTitle(m), 140) || m.id, subject: cut(m.subject, 80), board: cut(m.board, 60), class: cut(m.class, 40), version: cut(m.version, 60),
    chapters: m.chapters.length, questions: m.chapters.reduce((s, c) => s + (c.questions || []).filter(q => !isBank(q)).length, 0)});
  async function upload(m, extra){
    if (!/^[A-Za-z0-9][A-Za-z0-9._~-]{0,99}$/.test(m.id)) throw new Error(`“${modTitle(m)}” has an id the server can't store: ${m.id}`);
    const p = await pack(m), blob = new Blob([await p.zip()], {type: 'application/gzip'});
    if (blob.size > 5242880) throw new Error(`“${modTitle(m)}” is over 5 MB zipped, so it stays on this device.`);
    const file = S.uid + '/' + p.h + '.gz', old = m._cloud || {};
    try { await send('/storage/v1/object/modules/' + file, {auth: true, method: 'POST', body: blob, headers: {'Content-Type': 'application/gzip', 'cache-control': 'max-age=31536000'}}); }
    catch(e) { if (e.status !== 409 && !/exists|duplicate/i.test(e.message)) throw e; }   // the same content is already there
    const row = {...facts(m), bytes: blob.size, hash: p.h, file, ...(extra || {})}, H = {Prefer: 'return=representation'};
    const res = old.id ? await send(`/rest/v1/modules?id=eq.${old.id}&select=${COLS}`, {auth: true, method: 'PATCH', body: row, headers: H})
                       : await send('/rest/v1/modules?select=' + COLS, {auth: true, body: {mid: m.id, ...row}, headers: H});
    if (!res || !res[0]) throw new Error('That module is no longer in your account.');
    m._cloud = {id: res[0].id, hash: p.h, file, vis: res[0].visibility, hidden: res[0].hidden, about: res[0].about, installs: res[0].installs};
    if (old.file && old.file !== file) send('/storage/v1/object/modules/' + old.file, {auth: true, method: 'DELETE'}).catch(() => {});
    return res[0];
  }
  function place(m, extra){   // a downloaded module goes in as the person's own, next to what is here
    const i = modules.findIndex(x => x.id === m.id); if (i >= 0) keepBank(modules[i], m);
    Object.assign(m, extra, {_bundled: false}); if (i >= 0) modules[i] = m; else modules.push(m);
  }
  async function syncModules(me){
    const notes = [], y = sync(); let changed = 0;
    for (const id of (y.rm || []).slice()) { await send('/rest/v1/modules?id=eq.' + id, {auth: true, method: 'DELETE'}); y.rm = y.rm.filter(x => x !== id); }
    for (const id of (y.rmlib || []).slice()) { await send('/rest/v1/library?module_id=eq.' + id, {auth: true, method: 'DELETE'}); y.rmlib = y.rmlib.filter(x => x !== id); }
    const rows = await send(`/rest/v1/modules?owner=eq.${me}&select=${COLS}`, {auth: true});
    for (const r of rows) {
      if (uid() !== me) return changed;
      const m = modules.find(x => x.id === r.mid);
      if (m && m._from) continue;
      if (!m || (!m._cloud || m._cloud.id !== r.id ? m._bundled : false)) { place(await download(r), {_cloud: {id: r.id, hash: r.hash, file: r.file}}); changed++; }
      const L = realMod(r.mid), old = L._cloud || {};
      if (old.id && old.hash !== r.hash && (await pack(L)).h === old.hash) { place(await download(r), {}); changed++; }   // newer on the server, untouched here
      const N = realMod(r.mid), k = N._cloud && N._cloud.id === r.id ? N._cloud : {};
      const next = {id: r.id, hash: N === L ? (old.hash || '') : r.hash, file: r.file, vis: r.visibility, hidden: r.hidden, about: r.about, installs: r.installs, ...(k.edited ? {edited: true} : {})};
      if (canon(next) !== canon(k)) { N._cloud = next; changed++; }
    }
    const have = new Set(rows.map(r => r.id));
    for (const m of mine()) {
      if (uid() !== me) return changed;
      try {
        if (m._cloud && m._cloud.off) continue;
        if (m._cloud && m._cloud.id && !have.has(m._cloud.id)) { m._cloud = {off: true}; changed++; continue; }   // removed from the account on another device: kept here only
        const h = (await pack(m)).h, c = m._cloud;
        if (c && c.hash === h) { if (c.edited) { delete c.edited; changed++; } continue; }
        if (c && c.vis === 'public') { if (!c.edited) { c.edited = true; changed++; } continue; }   // a public module only changes when its owner presses Update
        await upload(m); changed++;
      } catch(e) { if (!e.status || e.status === 401) { if (e instanceof ApiError) throw e; } notes.push(e.message); }
    }
    const lib = await send(`/rest/v1/library?select=local_id,module:modules!library_module_id_fkey(id,mid,title,version,hash,file)`, {auth: true});
    for (const l of lib) {
      if (uid() !== me) return changed;
      if (!l.module) continue;
      const m = modules.find(x => x._from && x._from.id === l.module.id);
      if (!m) { if (realMod(l.local_id)) continue; try { const d = await download(l.module); d.id = safeStr(l.local_id); place(d, {_from: {id: l.module.id, hash: l.module.hash}}); changed++; } catch(e) { if (e instanceof ApiError && !e.status) throw e; notes.push(e.message); } }
      else { const nu = l.module.hash !== m._from.hash; if (!!m._from.update !== nu) { m._from.update = nu; changed++; } if (m._from.pending) { delete m._from.pending; changed++; } }
    }
    for (const m of modules) if (m._from && m._from.pending && !lib.some(l => l.module && l.module.id === m._from.id)) {
      try { await addLib(m._from.id, m.id); } catch(e) { if (!e.status) throw e; } delete m._from.pending; changed++; }
    if (changed) { await DB.set(AK('modules'), modules); modulesChanged(); await writeProgress(); }
    modsDirty = false; err = notes[0] || '';
    return changed;
  }
  const addLib = (id, local) => send('/rest/v1/library?on_conflict=user_id,module_id', {auth: true, body: {module_id: id, local_id: local}, headers: {Prefer: 'resolution=ignore-duplicates,return=minimal'}});

  /* ---- when to sync ---- */
  function show(){
    const b = $('#acctbtn'); if (!b) return;
    b.dataset.s = !uid() ? '' : !online() ? 'off' : S.dead || state === 'error' ? 'bad' : state === 'busy' ? 'busy' : 'ok';
    b.title = uid() ? `${S.name}: ${status()}` : 'Sign in or make an account'; b.setAttribute('aria-label', b.title);
    const l = $('#syncline'); if (l) l.textContent = status();
  }
  function status(){
    if (!uid()) return 'Not signed in';
    if (S.dead) return 'Signed out by the server. Sign in again to sync.';
    if (!online()) return "Offline. Changes are saved here and sync when you're back.";
    if (state === 'busy') return 'Syncing…';
    if (state === 'error') return err;
    return (last ? 'Synced ' + new Date(last).toLocaleTimeString([], {timeStyle: 'short'}) : 'Not synced yet') + (err ? '. ' + err : '');
  }
  function run(){
    clearTimeout(timer); timer = null;
    if (!uid() || S.dead || !online()) { show(); return Promise.resolve(false); }
    if (running) { again = true; return running; }
    const me = uid(); if (state === 'error') err = ''; state = 'busy'; show();
    running = lock('zb-sync', async () => {
      const got = await syncProgress(me); let mods = 0;
      if (modsDirty && uid() === me) mods = await syncModules(me);
      state = 'idle'; last = Date.now();
      return got + mods;
    }).catch(e => { console.warn('sync', e); state = 'error'; err = e.message; return 0; })
      .then(n => { running = null; show(); if (n && uid() === me) redraw(); if (again) { again = false; soon(3000); } return n; });
    return running;
  }
  // new data arrived: redraw only where nobody is in the middle of something
  function redraw(){ if (LOCK || document.querySelector('.modal') || /^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName)) return; if (/^#?\/?($|account$|market)/.test(location.hash)) route(); }
  const soon = ms => { if (!uid()) return; clearTimeout(timer); timer = setTimeout(run, ms); };

  /* ---- signing in and out ---- */
  async function enter(t, name){
    keep(null); const s = fromToken(t); S = s;
    if (!name) { const p = await send(`/rest/v1/profiles?id=eq.${s.uid}&select=username`, {auth: true}).catch(e => { S = null; throw e; }); name = p[0] && p[0].username; }
    if (!name) { S = null; return {needName: s}; }
    await switchTo({...s, name}); return {name};
  }
  async function switchTo(s){
    await writeProgress();                       // whatever was open is saved under its own key first
    keep(s); ACCT = uid(); modsDirty = true; last = 0; err = ''; state = 'idle';
    await loadState(); modulesChanged(); show();
  }
  /* things done on this device before signing in */
  async function guestStuff(){
    const p = await DB.get('progress'), ms = ((await DB.get('modules')) || []).filter(m => !m._bundled || bankCount(m));
    const n = p ? p.attempts.length + Object.keys(p.read || {}).length + Object.keys(p.mug || {}).length : 0;
    return {p, ms, n, any: !!(n || ms.length)};
  }
  async function takeGuest(g){
    if (g.p) mergeProgress(g.p);
    g.ms.forEach(m => { const i = modules.findIndex(x => x.id === m.id); if (i < 0) modules.push(m); else { keepBank(modules[i], m); if (!modules[i]._cloud || !m._bundled) modules[i] = {...m, _cloud: modules[i]._cloud}; } });
    await writeProgress(); await DB.set(AK('modules'), modules);   // safely in the account's copy before the old one goes
    await DB.del('progress'); await DB.del('modules');
    modulesChanged(); modsDirty = true;
  }
  const mail = u => u + '@users.zerobloat.invalid';
  const password = async (name, pass) => { name = name.trim().toLowerCase(); return enter(await send('/auth/v1/token?grant_type=password', {body: {email: mail(name), password: pass}}), name); };

  async function googleGo(){
    const v = b64url(crypto.getRandomValues(new Uint8Array(48))); sessionStorage.setItem('zb_pkce', v);
    const back = location.origin + location.pathname;
    location.href = `${CLOUD.url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(back)}&code_challenge=${b64url(await sha256(v))}&code_challenge_method=s256`;
  }
  async function googleBack(){
    const q = new URLSearchParams(location.search), code = q.get('code'), bad = q.get('error_description') || q.get('error'), v = sessionStorage.getItem('zb_pkce');
    if (!v || !(code || bad)) return;
    sessionStorage.removeItem('zb_pkce'); history.replaceState(null, '', location.pathname + '#/account');
    if (bad) return toast("Google sign-in didn't finish: " + bad, 6000);
    try { const r = await enter(await send('/auth/v1/token?grant_type=pkce', {body: {auth_code: code, code_verifier: v}})); if (r.needName) return askName(r.needName); await signedIn(); }
    catch(e) { toast(e.message, 6000); }
  }

  return {
    uid, status, show, run, soon, password, googleGo, guestStuff, takeGuest, upload, download, addLib, place, mine, bankCount, send, rpc, account, COLS, switchTo,
    me: () => S, google: () => google,
    touch: () => soon(6000), touchModules: () => { modsDirty = true; soon(3000); },
    signup: (u, p) => account({do: 'signup', username: u, password: p}),
    async nameIt(s, username){ S = s; try { const r = await account({do: 'name', username}, true); await switchTo({...s, name: r.username}); } catch(e) { if (!uid()) S = null; throw e; } },
    async setPassword(p){ await send('/auth/v1/user', {auth: true, method: 'PUT', body: {password: p}}); },
    async signOut(forget){
      clearTimeout(timer); if (running) await running;
      if (forget && online() && !S.dead) await run();
      if (forget && (changes().length || state === 'error') && !confirm("Some of your latest work hasn't reached your account yet, and removing it from this device loses it. Remove it anyway?")) return false;
      const old = ACCT; if (online() && !S.dead) await send('/auth/v1/logout?scope=local', {auth: true, method: 'POST'}).catch(() => {});
      await switchTo(null);
      if (forget) for (const k of ['progress', 'modules', 'hiddenBundled']) await DB.del(k + '@' + old);
      return true;
    },
    async deleteAccount(){ const old = ACCT; await account({do: 'delete'}, true); await switchTo(null); for (const k of ['progress', 'modules', 'hiddenBundled']) await DB.del(k + '@' + old); },
    /* wiping goes to the server first, or the next sync would bring everything back */
    async wipe(){
      if (!uid()) return true;
      if (!online()) { toast("You're offline. Go online to delete progress from your account.", 4500); return false; }
      if (running) await running;
      try { const r = await rpc('wipe_items'), y = sync(); P._sync = {rev: r.rev, epoch: r.epoch, seen: {}, rm: y.rm, rmlib: y.rmlib}; return true; } catch(e) { toast(e.message, 4500); return false; }
    },
    removeText: m => !uid() || m._bundled ? 'Remove this module? Your stats for it stay safe in the backup.' : m._cloud && m._cloud.vis === 'public' ? 'Remove this module? It also comes out of your account and the marketplace. People who already added it keep their copy.' : 'Remove this module from this device and your account? Your stats for it stay.',
    forget(m){ if (!uid()) return; const y = sync(); if (m._cloud && m._cloud.id) (y.rm = y.rm || []).push(m._cloud.id); if (m._from) (y.rmlib = y.rmlib || []).push(m._from.id); saveProgress(); },
    async start(){
      show();
      const flip = on => { document.documentElement.classList.toggle('offline', !on); const c = $('#netchip'); if (c) c.hidden = on; show(); if (on) soon(500); };
      flip(online());
      if (window.Net) Net.on(on => { flip(on); if (/^#\/(account|market)/.test(location.hash) && !document.querySelector('.modal')) route(); });
      addEventListener('visibilitychange', () => { if (document.hidden) { if (timer) run(); } else soon(1500); });
      setInterval(() => { if (!document.hidden) run(); }, 300000);
      // another tab signed in or out: start clean rather than save one person's work under another's name
      addEventListener('storage', e => { if (e.key !== SK) return; const was = ACCT; read(); if (uid() !== was) location.reload(); });
      if (ONWEB && online()) send('/auth/v1/settings').then(s => { google = !!(s.external && s.external.google); if (/^#\/account/.test(location.hash) && !uid()) route(); }).catch(() => {});
      await googleBack();
    },
  };
})();

/* ---------- account page ---------- */
const offNote = what => `<div class="empty"><b>You're offline.</b><br>${what} Everything already on this device works as normal: <a href="#/">back to your library</a>.</div>`;
async function signedIn(){
  const g = await Cloud.guestStuff();
  if (g.any) {
    const bits = [g.n && `${g.n.toLocaleString()} answers, lessons and card ratings`, g.ms.length && `${g.ms.length} module${g.ms.length > 1 ? 's' : ''}`].filter(Boolean).join(' and ');
    const m = modal(`<h2 style="margin-top:0">Bring this device's stuff with you?</h2><p>There ${g.ms.length === 1 && !g.n ? 'is' : 'are'} ${bits} here from before you signed in. If they're yours, move them into <b>${esc(Cloud.me().name)}</b>. If this is a shared computer and they're someone else's, leave them.</p>
      <div class="row"><button class="btn pri" data-g="1">Move them in</button><button class="btn" data-g="0">Leave them</button></div>`);
    m.addEventListener('click', async e => { const b = e.target.closest('[data-g]'); if (!b) return; m.remove(); if (b.dataset.g === '1') { await Cloud.takeGuest(g); toast('Moved into your account.'); } Cloud.run(); route(); });
  } else Cloud.run();
  route();
}
function showCode(code, then){
  const m = modal(`<h2 style="margin-top:0">Save your recovery code</h2><p>This is the only way back in if you forget your password. There's no email reset, because we don't ask for your email. It's shown once.</p>
    <p class="mono" style="font-size:19px;user-select:all;overflow-wrap:anywhere" id="rcode">${esc(code)}</p>
    <div class="row"><button class="btn" data-rc="copy">Copy</button><button class="btn" data-rc="file">Download</button><span class="spacer"></span><button class="btn pri" data-rc="ok">I've saved it</button></div>`);
  const outer = m.cloneNode(true); m.replaceWith(outer);   // a click outside must not lose the code
  outer.addEventListener('click', e => { const b = e.target.closest('[data-rc]'); if (!b) return;
    if (b.dataset.rc === 'copy') (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject()).then(() => toast('Copied.'), () => toast('Select the code and copy it by hand.'));
    if (b.dataset.rc === 'file') download('zerobloat-recovery-code.txt', `zeroBloat recovery code\nUsername: ${Cloud.me() ? Cloud.me().name : ''}\nCode: ${code}\n\nUse it under Account > Forgot password. It works once, then you get a new one.\n`);
    if (b.dataset.rc === 'ok') { outer.remove(); if (then) then(); } });
}
function askName(s){
  const m = modal(`<h2 style="margin-top:0">Pick a username</h2><p class="small muted">It's shown on modules you make public. Your Google name and email aren't.</p><form class="acf"><label>Username<input class="inp" name="u" autocomplete="off" maxlength="20" required></label><p class="acerr" role="alert"></p><button class="btn pri">Done</button></form>`);
  $('form', m).onsubmit = async e => { e.preventDefault(); const b = $('button', m); b.disabled = true; try { await Cloud.nameIt(s, e.target.u.value); m.remove(); await signedIn(); } catch(x) { $('.acerr', m).textContent = x.message; b.disabled = false; } };
}
function viewAccount(tab){
  crumbs([['Library', '#/'], ['Account']]);
  if (!Cloud.uid()) return viewSignIn(tab);
  const me = Cloud.me(), n = Cloud.mine().length;
  app().innerHTML = `<div class="settings"><h1>${esc(me.name)}</h1>
    <section class="setc"><h2>Sync</h2><p id="syncline">${esc(Cloud.status())}</p><p class="small muted">Answers, stats, lessons read, card ratings, notes and your modules are saved to your account and merge across devices. Themes, Desmos, Wikipedia files and question banks stay on each device.</p>
      ${me.dead ? '<button class="btn pri" data-ac="again">Sign in again</button>' : '<button class="btn" data-ac="sync" data-online>Sync now</button>'}</section>
    <section class="setc"><h2>Your modules</h2><p>${n ? `${n} of your own.` : 'None of your own yet.'} They're private unless you make them public.</p><div class="row"><a class="btn" href="#/market/mine">Manage my modules</a><a class="btn" href="#/market" data-online>Browse the marketplace</a></div></section>
    ${me.google ? '' : `<section class="setc" data-online><h2>Password</h2><form class="acf" id="acpw"><label>New password<input class="inp" type="password" name="p" autocomplete="new-password" minlength="8" maxlength="72" required></label><p class="acerr" role="alert"></p><button class="btn">Change password</button></form>
      <p class="small muted">Lost your recovery code? <button class="btn sm ghost" data-ac="code">Get a new one</button> The old one stops working.</p></section>`}
    <section class="setc"><h2>Sign out</h2><div class="row"><button class="btn" data-ac="out">Sign out, keep my stuff on this device</button><button class="btn" data-ac="outrm">Sign out and remove it</button></div><p class="small muted">On a shared computer, remove it. You get it back when you sign in again.${modules.some(Cloud.bankCount) ? ' A question bank you added is only on this device, so keep its file.' : ''}</p></section>
    <section class="setc danger" data-online><h2>Delete account</h2><p class="small muted">Deletes your account, synced progress and modules from the server, including public ones. It can't be undone. Export a backup first if you want to keep anything.</p><button class="btn bad" data-ac="del">Delete my account</button></section></div>`;
  const pw = $('#acpw'); if (pw) pw.onsubmit = async e => { e.preventDefault(); const msg = $('.acerr', pw); msg.textContent = ''; try { await Cloud.setPassword(pw.p.value); pw.reset(); toast('Password changed.'); } catch(x) { msg.textContent = x.message; } };
  app().onclick = async e => {
    const b = e.target.closest('[data-ac]'); if (!b) return; const k = b.dataset.ac;
    if (k === 'sync') { Cloud.touchModules(); Cloud.run(); }
    if (k === 'again') viewSignIn('in', me.name);
    if (k === 'code') { b.disabled = true; try { showCode((await Cloud.account({do: 'code'}, true)).code); } catch(x) { toast(x.message, 4500); } b.disabled = false; }
    if (k === 'out' || k === 'outrm') { b.disabled = true; if (await Cloud.signOut(k === 'outrm')) { toast('Signed out.'); location.hash = '#/'; } route(); }
    if (k === 'del') { if (prompt(`This can't be undone. Type your username (${me.name}) to delete the account.`) !== me.name) return; b.disabled = true; try { await Cloud.deleteAccount(); toast('Account deleted.'); location.hash = '#/'; route(); } catch(x) { toast(x.message, 5000); b.disabled = false; } }
  };
}
function viewSignIn(tab, name){
  tab = ['new', 'forgot'].includes(tab) ? tab : 'in';
  const pass = (label, ac) => `<label>${label}<input class="inp" type="password" name="p" autocomplete="${ac}" minlength="8" maxlength="72" required></label>`;
  const T = {in: ['Sign in', 'Sign in', pass('Password', 'current-password')], new: ['Make an account', 'Make my account', pass('Password, 8 characters or more', 'new-password')],
    forgot: ['Forgot password', 'Set the new password', `<label>Recovery code<input class="inp mono" name="c" autocomplete="off" required></label>` + pass('New password', 'new-password')]}[tab];
  app().innerHTML = `<div class="settings acbox"><h1>${T[0]}</h1><p class="muted">Your progress and modules on every device. ${tab === 'new' ? "All it needs is a username and a password. No email." : 'zeroBloat still works without an account.'}</p>
    ${online() ? `${tab !== 'forgot' && Cloud.google() && ONWEB ? '<button class="btn wide" data-goog>Continue with Google</button><p class="small muted acor">or</p>' : ''}
    <form class="acf"><label>Username<input class="inp" name="u" autocomplete="username" autocapitalize="none" spellcheck="false" minlength="3" maxlength="20" value="${esc(name || '')}" required></label>${T[2]}
      ${tab === 'new' ? '<p class="small muted">Your username is shown on modules you make public. Under 18? Check with a parent first.</p>' : ''}<p class="acerr" role="alert"></p><button class="btn pri wide">${T[1]}</button></form>
    <p class="small">${tab === 'in' ? '<a href="#/account/new">Make an account</a> · <a href="#/account/forgot">Forgot password?</a>' : '<a href="#/account">I have an account</a>'}</p>` : offNote('Signing in needs the internet.')}</div>`;
  const f = $('form', app()); if (!f) return;
  const g = $('[data-goog]', app()); if (g) g.onclick = () => Cloud.googleGo();
  f.onsubmit = async e => {
    e.preventDefault(); const b = $('button', f), msg = $('.acerr', f), u = f.u.value.trim().toLowerCase(), p = f.p.value; msg.textContent = ''; b.disabled = true;
    try {
      let code = '';
      if (tab === 'new') code = (await Cloud.signup(u, p)).code;
      if (tab === 'forgot') code = (await Cloud.account({do: 'recover', username: u, code: f.c.value, password: p})).code;
      const enter = async () => { await Cloud.password(u, p); history.replaceState(null, '', '#/account'); lastHash = location.hash; };
      if (code) { let e2 = null; try { await enter(); } catch(x) { e2 = x; } route(); showCode(code, () => e2 ? toast(e2.message, 5000) : signedIn()); }   // the code is shown even if signing in fails
      else { await enter(); await signedIn(); }
    } catch(x) { msg.textContent = x.code === 'invalid_credentials' ? "That username and password don't match." : x.message; b.disabled = false; }
  };
}
