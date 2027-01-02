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
    if (window.Net) Net.up();   // the server answered, so the internet is there
    if (r.ok) return o.raw ? r : r.status === 204 ? null : r.text().then(t => t ? JSON.parse(t) : null);
    const j = await r.json().catch(() => ({}));
    const x = new ApiError(j.error_description || j.msg || j.message || (typeof j.error === 'string' && j.error) || 'The server said no (' + r.status + ').', r.status, j.error_code || j.code);
    if (/storage/.test(path) && /row-level|policy/i.test(x.message)) x.message = "Your account's 40 MB for modules and question banks is full, so that wasn't saved.";
    if (x.code === 'user_banned') x.message = 'This account is suspended. Ask whoever runs this site.';
    if (!o.quiet && r.status !== 409 && !/^\/functions/.test(path) && x.code !== 'invalid_credentials') report('error', `${o.method || (body === undefined ? 'GET' : 'POST')} ${path.split('?')[0]} ${r.status}: ${x.message}`);
    throw x;
  }
  /* errors people run into, and failed sign-ins, go to the admin's 30-day log. The server cleans the text again. Never anything typed into a password box. */
  const notes = [], told = new Set(); let noteTimer = null;
  function report(k, m, more){
    if (!(ONWEB || uid()) || !online() || told.size > 40) return;
    const id = k + m; if (k === 'error' && told.has(id)) return; told.add(k === 'error' ? id : id + told.size);
    notes.push({k, m: String(m || '').slice(0, 500), page: location.hash.slice(0, 120), v: APP_VERSION, ...(more || {})});
    clearTimeout(noteTimer); noteTimer = setTimeout(() => { const part = notes.splice(0, 20); send('/rest/v1/rpc/log_client', {auth: !!uid() && !S.dead, body: {p_items: part}, quiet: true}).catch(() => {}); }, 1500);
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
    set: {box: 'set', ts: v => v.ts},   // settings and themes, see noteSettings below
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
  let setsIn = false;
  function apply(rows){
    const y = sync(), dirty = new Map(changes().map(c => [c.id, c.it])), at = {}; let n = 0;
    for (const kind in KINDS) if (KINDS[kind].list) at[kind] = new Map(P[KINDS[kind].list].map((x, i) => [x.id, i]));
    for (const [kind, key, data, ts] of rows) {
      const K = KINDS[kind], id = kind + '|' + key; if (!K || key === '__proto__') continue;
      y.seen[id] = data === null ? '' : sig(data);
      const mine = dirty.get(id); if (mine && (mine.data === null || mine.ts > ts)) continue;   // changed here since, and newer: it goes up next
      n++; if (kind === 'set') setsIn = true;
      if (K.list) { if (data === null) continue; const L = P[K.list], i = at[kind].get(key); if (i === undefined) { at[kind].set(key, L.length); L.push(data); } else L[i] = data; }
      else { const box = P[K.box] = P[K.box] || {}; if (data === null) delete box[key]; else box[key] = data; }
    }
    if (setsIn) { setsIn = false; applySettings(); }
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
          P = Object.assign(blankProgress(), {set: P.set, _sync: {rev: 0, epoch: r.epoch, seen: {}}}); y = sync(); got++; r = {more: true}; continue; }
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
  const COLS = 'id,mid,title,subject,board,class,version,about,chapters,questions,minutes,bytes,hash,file,visibility,hidden,installs,updated_at,published_at';
  const mine = () => modules.filter(m => !m._bundled && !m._from && !m._preview && !m._cls);
  const isBank = q => bankQ(q);
  /* what goes to the server: no bookkeeping, and never a question bank */
  function outgoing(m){ const c = bareModule(m); c.chapters = c.chapters.map(ch => ({...ch, questions: (ch.questions || []).filter(q => !isBank(q))})); delete c.uid_aliases; return c; }
  const bankCount = m => m.chapters.reduce((s, c) => s + (c.questions || []).filter(isBank).length, 0);
  async function pack(m){
    const text = canon(outgoing(m)), h = hex(await sha256(text)).slice(0, 40);
    return {text, h, zip: () => new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).blob()};
  }
  async function gunText(res){
    const rd = res.body.pipeThrough(new DecompressionStream('gzip')).getReader(), parts = []; let n = 0;
    for (;;) { const {done, value} = await rd.read(); if (done) break; n += value.length; if (n > SAFE_MAX) { rd.cancel(); throw new Error('That module is too big to open.'); } parts.push(value); }
    return new Blob(parts).text();
  }
  const gunzip = async res => JSON.parse(await gunText(res));
  const unpack = async res => normaliseModule(safeModule(await gunzip(res)));
  const fileUrl = f => '/storage/v1/object/modules/' + f.split('/').map(encodeURIComponent).join('/');
  const download = async row => unpack(await send(fileUrl(row.file), {auth: !!uid() && !S.dead, raw: true}));
  const cut = (s, n) => String(s == null ? '' : s).slice(0, n);
  const facts = m => ({title: cut(modTitle(m), 140) || m.id, subject: cut(m.subject, 80), board: cut(m.board, 60), class: cut(m.class, 40), version: cut(m.version, 60),
    chapters: m.chapters.length, questions: m.chapters.reduce((s, c) => s + (c.questions || []).filter(q => !isBank(q)).length, 0), minutes: Math.min(moduleMinutes(m), 100000)});
  async function putFile(file, blob){
    try { await send(fileUrl(file), {auth: true, method: 'POST', body: blob, headers: {'Content-Type': 'application/gzip', 'cache-control': 'max-age=31536000'}}); }
    catch(e) { if (e.status !== 409 && !/exists|duplicate/i.test(e.message)) throw e; }   // the same content is already there
  }
  const dropFile = file => send(fileUrl(file), {auth: true, method: 'DELETE', quiet: true}).catch(() => {});
  /* sends a copy to be checked. It is on the marketplace only after an admin says yes, and so is every later change */
  async function submit(m, about){
    if (!m._cloud || !m._cloud.id) await upload(m);
    const p = await pack(m), blob = new Blob([await p.zip()], {type: 'application/gzip'}), file = S.uid + '/review/' + p.h + '.gz';
    if (blob.size > 5242880) throw new Error(`“${modTitle(m)}” is over 5 MB zipped, which is too big for the marketplace.`);
    await putFile(file, blob); await rpc('submit_module', {p_module: m._cloud.id, p_file: file, p_hash: p.h, p_about: cut(about, 600), p_facts: facts(m)});
    m._cloud.sub = {state: 'waiting', reason: '', hash: p.h}; m._cloud.about = cut(about, 600);
  }

  /* ---- question banks: private to the account, one file (in parts) for each module they hang on ---- */
  const BANK_MAX = 15e6, PART = 4.5e6, bankPath = (who, mid, h, i) => `${who}/bank/${mid}/${h}-${i}.gz`;
  const ownBank = q => isBank(q) && !q.full;
  const ownCount = m => m.chapters.reduce((s, c) => s + (c.questions || []).filter(ownBank).length, 0);
  async function bankHash(m){ const ids = []; m.chapters.forEach(c => (c.questions || []).forEach(q => { if (ownBank(q)) ids.push(c.id + '/' + q.id); })); return ids.length ? hex(await sha256('bank1|' + ids.sort().join('|'))).slice(0, 40) : ''; }
  async function getBank(r){
    const parts = []; for (let i = 0; i < r.parts; i++) parts.push(await (await send(fileUrl(bankPath(r.user_id, r.mid, r.hash, i)), {auth: true, raw: true})).blob());
    const d = await gunzip(new Response(new Blob(parts))), c = safeModule({id: 'bank', chapters: Object.entries(d.chapters || {}).map(([id, questions]) => ({id, questions}))});
    return {chapters: c.chapters, uid_aliases: d.uid_aliases || {}};
  }
  function addBankTo(m, b, full){
    b.chapters.forEach(x => { const c = m.chapters.find(c => c.id === x.id); if (!c) return; const have = new Set(c.questions.map(q => q.id)); x.questions.forEach(q => { if (have.has(q.id)) return; if (full) q.full = 1; else delete q.full; c.questions.push(q); }); });
    m.uid_aliases = {...b.uid_aliases, ...m.uid_aliases};
  }
  async function syncBanks(me, notes){
    let changed = 0; const y = sync(), rows = await send('/rest/v1/banks?select=user_id,mid,hash,parts', {auth: true}), own = rows.filter(r => r.user_id === me), full = rows.filter(r => r.user_id !== me);
    const clear = r => Promise.all(Array.from({length: r.parts}, (_, i) => dropFile(bankPath(me, r.mid, r.hash, i))));
    for (const mid of (y.rmbank || []).slice()) { const r = own.find(r => r.mid === mid); if (r) { await clear(r); await send('/rest/v1/banks?user_id=eq.' + me + '&mid=eq.' + encodeURIComponent(mid), {auth: true, method: 'DELETE'}); own.splice(own.indexOf(r), 1); } y.rmbank = y.rmbank.filter(x => x !== mid); }
    for (const r of own) { const m = realMod(r.mid); if (!m || m._bank === r.hash) continue; const b = await getBank(r); if (uid() !== me) return changed; addBankTo(m, b); m._bank = r.hash; changed++; }
    for (const m of modules) {
      if (m._preview) continue;
      // the full SAT, for people an admin gave it to. The server decides; when it's taken back, the questions leave this device too
      const f = full.filter(r => r.mid === m.id), sig = f.map(r => r.hash).join();
      if ((m._full || '') !== sig) { const got = []; for (const r of f) got.push(await getBank(r)); if (uid() !== me) return changed;
        m.chapters.forEach(c => { c.questions = c.questions.filter(q => !q.full); }); got.forEach(b => addBankTo(m, b, true)); if (sig) m._full = sig; else delete m._full; changed++; }
      const h = await bankHash(m); if (!h || h === m._bank) continue;
      const body = {v: 1, uid_aliases: m.uid_aliases || {}, chapters: {}}; m.chapters.forEach(c => { const L = c.questions.filter(ownBank); if (L.length) body.chapters[c.id] = L; });
      const zip = await new Response(new Blob([JSON.stringify(body)]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
      if (zip.size > BANK_MAX) { notes.push(`Your question bank for “${modTitle(m)}” is over 15 MB zipped, so it's only on this device. Keep its file.`); continue; }
      const parts = Math.ceil(zip.size / PART), old = own.find(r => r.mid === m.id);
      try {
        for (let i = 0; i < parts; i++) await putFile(bankPath(me, m.id, h, i), zip.slice(i * PART, (i + 1) * PART, 'application/gzip'));
        await send('/rest/v1/banks?on_conflict=user_id,mid', {auth: true, body: {mid: m.id, hash: h, parts, bytes: zip.size, questions: ownCount(m)}, headers: {Prefer: 'resolution=merge-duplicates,return=minimal'}});
      } catch(e) { if (!e.status || e.status === 401) throw e; notes.push(e.message); continue; }
      if (old) await clear(old); m._bank = h; changed++;
    }
    return changed;
  }
  /* the SAT lessons, kept once on the server. The server only lists them for people an admin gave the SAT to */
  let shared = [];
  /* taken back: the lessons leave this device too. Answers stay in the account, and so does a bank of the person's own */
  async function dropShared(notes){
    let n = 0;
    for (const m of modules.slice()) if (m._shared && !shared.includes(m.id)) {
      if (ownCount(m) && await bankHash(m) !== m._bank) { notes.push(`Your question bank for “${modTitle(m)}” hasn't been saved yet.`); continue; }
      modules.splice(modules.indexOf(m), 1); n++; }
    return n;
  }
  async function syncShared(me){
    let changed = 0; const rows = await send('/rest/v1/shared_modules?select=mid,version,hash,file', {auth: true}); shared = rows.map(r => r.mid);
    for (const r of rows) {
      if (hiddenMods().includes(r.mid)) continue;
      const L = realMod(r.mid); if (L && (!L._bundled || L._shared === r.hash)) continue;
      if (L && !L._shared && L.version === r.version) { L._shared = r.hash; changed++; continue; }   // the downloaded app has the same copy built in
      const d = await download(r); if (uid() !== me) return changed;
      if (L) L.version = ''; addModule(d, true); realMod(r.mid)._shared = r.hash; changed++;
    }
    return changed;
  }
  /* the admin's new version of the SAT lessons. A bank never goes along */
  async function setLessons(m){
    const p = await pack(m), file = `shared/sat-digital-${p.h}.gz`; await putFile(file, new Blob([await p.zip()], {type: 'application/gzip'}));
    const old = await rpc('admin_set_lessons', {p_title: modTitle(m), p_version: String(m.version || ''), p_hash: p.h}); if (old) await dropFile(old); modsDirty = true; soon(500);
  }
  /* the calculator for people the admin picks: one private file, named after what's in it */
  const textHash = async t => hex(await sha256(t)).slice(0, 40), dzFile = h => `desmos/${h}.gz`;
  async function getDesmos(h){ const js = await gunText(await send(fileUrl(dzFile(h)), {auth: true, raw: true})); if (await textHash(js) !== h) throw new Error('The calculator arrived damaged.'); return js; }
  async function setDesmos(js){
    const h = js ? await textHash(js) : null;
    if (h) await putFile(dzFile(h), await new Response(new Blob([js]).stream().pipeThrough(new CompressionStream('gzip'))).blob().then(b => new Blob([b], {type: 'application/gzip'})));
    const old = await rpc('admin_desmos_file', {p_hash: h}); if (old) await dropFile(old);
  }
  async function upload(m, extra){
    if (!/^[A-Za-z0-9][A-Za-z0-9._~-]{0,99}$/.test(m.id)) throw new Error(`“${modTitle(m)}” has an id the server can't store: ${m.id}`);
    const p = await pack(m), blob = new Blob([await p.zip()], {type: 'application/gzip'});
    if (blob.size > 5242880) throw new Error(`“${modTitle(m)}” is over 5 MB zipped, so it stays on this device.`);
    const file = S.uid + '/' + p.h + '.gz', old = m._cloud || {};
    await putFile(file, blob);
    const row = {...facts(m), bytes: blob.size, hash: p.h, file, ...(extra || {})}, H = {Prefer: 'return=representation'};
    const res = old.id ? await send(`/rest/v1/modules?id=eq.${old.id}&select=${COLS}`, {auth: true, method: 'PATCH', body: row, headers: H})
                       : await send('/rest/v1/modules?select=' + COLS, {auth: true, body: {mid: m.id, ...row}, headers: H});
    if (!res || !res[0]) throw new Error('That module is no longer in your account.');
    m._cloud = {id: res[0].id, hash: p.h, file, vis: res[0].visibility, hidden: res[0].hidden, about: res[0].about, installs: res[0].installs};
    if (old.file && old.file !== file) dropFile(old.file);
    return res[0];
  }
  function place(m, extra){   // a downloaded module goes in as the person's own, next to what is here
    const i = modules.findIndex(x => x.id === m.id); if (i >= 0) keepBank(modules[i], m);
    Object.assign(m, extra, {_bundled: false}); if (i >= 0) modules[i] = m; else modules.push(m);
  }
  async function syncModules(me){
    const notes = [], y = sync(); let changed = 0;
    for (const id of (y.rm || []).slice()) { await send('/rest/v1/modules?id=eq.' + id, {auth: true, method: 'DELETE'}); y.rm = y.rm.filter(x => x !== id); }
    for (const f of (y.rmf || []).slice()) { await dropFile(f); y.rmf = y.rmf.filter(x => x !== f); }
    for (const id of (y.rmlib || []).slice()) { await send('/rest/v1/library?module_id=eq.' + id, {auth: true, method: 'DELETE'}); y.rmlib = y.rmlib.filter(x => x !== id); }
    changed += await syncShared(me);
    const rows = await send(`/rest/v1/modules?owner=eq.${me}&select=${COLS}`, {auth: true}), subs = await send(`/rest/v1/submissions?owner=eq.${me}&select=module_id,state,reason,hash`, {auth: true});
    for (const r of rows) {
      if (uid() !== me) return changed;
      const m = modules.find(x => x.id === r.mid);
      if (m && m._from) continue;
      if (!m || (!m._cloud || m._cloud.id !== r.id ? m._bundled : false)) { place(await download(r), {_cloud: {id: r.id, hash: r.hash, file: r.file}}); changed++; }
      const L = realMod(r.mid), old = L._cloud || {}, sub = subs.find(s => s.module_id === r.id), here = old.hash !== r.hash ? (await pack(L)).h : '';
      if (old.id && old.hash !== r.hash && here === old.hash) { place(await download(r), {}); changed++; }   // newer on the server, untouched here
      const N = realMod(r.mid), k = N._cloud && N._cloud.id === r.id ? N._cloud : {};
      const next = {id: r.id, hash: N === L && here !== r.hash ? (old.hash || '') : r.hash, file: r.file, vis: r.visibility, hidden: r.hidden, about: r.about, installs: r.installs, ...(sub ? {sub: {state: sub.state, reason: sub.reason, hash: sub.hash}} : {}), ...(k.edited ? {edited: true} : {})};
      if (canon(next) !== canon(k)) { if (k.file && k.file !== r.file) dropFile(k.file); N._cloud = next; changed++; }
    }
    for (const r of rows) if (r.minutes == null && r.visibility === 'public') {   // listed before modules had a time: fill it in once, from the same version
      const m = realMod(r.mid); if (m && (await pack(m)).h === r.hash) try { await rpc('set_module_minutes', {p_module: r.id, p_minutes: facts(m).minutes}); } catch(e) { /* the next sync tries again */ } }
    const have = new Set(rows.map(r => r.id));
    for (const m of mine().slice()) {
      if (uid() !== me) return changed;
      try {
        if (m._cloud && m._cloud.id && !have.has(m._cloud.id) && (await pack(m)).h === m._cloud.hash && !ownCount(m)) { modules.splice(modules.indexOf(m), 1); changed++; continue; }   // removed on another device
        if (m._cloud && (m._cloud.off || !have.has(m._cloud.id))) delete m._cloud;   // changed here since, so it goes back up
        const h = (await pack(m)).h, c = m._cloud;
        if (c && c.hash === h) { if (c.edited) { delete c.edited; changed++; } continue; }
        if (c && c.vis === 'public') { if (!c.edited) { c.edited = true; changed++; } continue; }   // a listed module only changes when an admin approves the new version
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
    changed += await syncBanks(me, notes); if (uid() !== me) return changed;
    changed += await dropShared(notes);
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
      if (uid() === me) mods += await Cls.sync(me).catch(e => { console.warn('classes', e); return 0; });
      state = 'idle'; last = Date.now();
      return got + mods;
    }).catch(e => { console.warn('sync', e); if (!(e instanceof ApiError)) report('error', 'sync: ' + (e && e.message || e)); state = 'error'; err = e.message; return 0; })
      .then(n => { running = null; show(); if (n && uid() === me) redraw(); if (again) { again = false; soon(3000); } return n; });
    return running;
  }
  // new data arrived: redraw only where nobody is in the middle of something
  function redraw(){ if (LOCK || document.querySelector('.modal') || /^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName)) return; if (/^#?\/?($|account$|market|class$)/.test(location.hash)) route(); }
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
    const from = prefs; keep(s); ACCT = uid(); modsDirty = true; last = 0; err = ''; state = 'idle';
    await loadState(); await loadPrefs(from); modulesChanged(); show(); access();
  }
  /* things done on this device before signing in */
  async function guestStuff(){
    const p = await DB.get('progress'), ms = ((await DB.get('modules')) || []).filter(m => !m._bundled || ownCount(m));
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
  async function clearDevice(){
    const old = ACCT; clearTimeout(timer); clearTimeout(saveTimer); saveTimer = null; keep(null); ACCT = '';
    for (const k of ['progress', 'modules', 'hiddenBundled', 'prefs', 'classes', 'work', 'drafts']) await DB.del(k + '@' + old);
    for (const k of (await DB.get('wlIdx')) || []) await DB.del('wl:' + k);   // Wikipedia pages they read
    for (const k of (await DB.get('wl2Idx')) || []) await DB.del('wl2:' + k);
    for (const k of ['wlIdx', 'wl2Idx', 'prefs', 'desmosSite']) await DB.del(k);
    try { ['zb_theme', 'zb_custom_themes', 'zb_dz', 'zb_calc_graph', 'zb_calc_sci', 'zb_calc_g3'].forEach(k => localStorage.removeItem(k)); } catch(e) {}
    history.replaceState(null, '', '#/'); location.reload();   // nothing of theirs stays in memory either
    await new Promise(() => {});
  }
  const mail = u => u + '@users.zerobloat.invalid';
  const password = async (name, pass) => { name = name.trim().toLowerCase(); let t; try { t = await send('/auth/v1/token?grant_type=password', {body: {email: mail(name), password: pass}}); } catch(e) { if (e.code === 'invalid_credentials') report('signin_failed', '', {who: name}); throw e; } return enter(t, name); };
  /* what the server says this person may do. It checks again every time, so this only decides which buttons show */
  let may = {};
  /* messages from the admin, one at a time, and never over practice or a test: then they wait for the next page */
  function letters(){
    const m = (may.messages || [])[0], me = uid(); if (!m || document.querySelector('.modal')) return;
    if (document.body.classList.contains('locked') || /^#\/work\//.test(location.hash)) return;
    const d = modal(`<h2 style="margin-top:0">A message from the admin</h2><p class="clnote" id="admsg">${esc(m.body)}</p><p class="small muted">${esc(new Date(m.at).toLocaleString([], {dateStyle: 'medium', timeStyle: 'short'}))}</p><button class="btn pri" data-close>Got it</button>`);
    d.addEventListener('click', e => { if (d.isConnected || uid() !== me) return; may.messages = may.messages.filter(x => x.id !== m.id); rpc('my_message_seen', {p_id: m.id}).catch(() => {}); letters(); });
  }
  window.addEventListener('hashchange', () => setTimeout(letters, 0));
  async function access(){ const had = may.full_sat; may = {}; if (uid() && online() && !S.dead) try { may = await rpc('my_access'); if ('desmos' in may) Dz.tidy(may); if (had !== undefined && had !== may.full_sat) { modsDirty = true; soon(500); } } catch(e) {} const b = $('#adminbtn'); if (b) b.hidden = !may.admin; Cls.badge(); letters(); if (may.admin && /^#\/account$/.test(location.hash) && !document.querySelector('.modal')) route(); return may; }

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
    uid, status, show, run, soon, password, googleGo, guestStuff, takeGuest, upload, download, addLib, place, pack, putFile, dropFile, mine, bankCount, ownCount, setLessons, getDesmos, setDesmos, submit, report, access, may: () => may, send, rpc, account, COLS, switchTo,
    me: () => S, google: () => google,
    touch: () => soon(3000), touchModules: () => { modsDirty = true; soon(3000); },
    signup: (u, p) => account({do: 'signup', username: u, password: p}),
    async nameIt(s, username){ S = s; try { const r = await account({do: 'name', username}, true); await switchTo({...s, name: r.username}); } catch(e) { if (!uid()) S = null; throw e; } },
    async setPassword(p){ await send('/auth/v1/user', {auth: true, method: 'PUT', body: {password: p}}); },
    /* what would be lost if this device were cleared now */
    unsaved(){
      const L = Cls.unsent(); if (changes().length) L.push('your latest answers or settings');
      mine().forEach(m => { const c = m._cloud || {}; if (!c.id || c.edited) L.push(`${c.edited ? 'changes to ' : ''}the module “${modTitle(m)}”`); });
      modules.forEach(m => { if (ownCount(m) && !m._bank) L.push(`the question bank for “${modTitle(m)}”`); });
      return L;
    },
    /* signing out takes this person's things off the device. They're in the account */
    async signOut(){
      clearTimeout(timer); if (running) await running;
      if (online() && !S.dead) { modsDirty = true; await run(); }
      const left = this.unsaved(); if (left.length && !confirm(`Not saved to your account yet: ${left.join(', ')}. ${online() ? '' : "You're offline, so it can't be saved right now. "}Signing out deletes it from this device for good. Sign out anyway?`)) return false;
      if (online() && !S.dead) await send('/auth/v1/logout?scope=local', {auth: true, method: 'POST'}).catch(() => {});
      await clearDevice(); return true;
    },
    async deleteAccount(){ await account({do: 'delete'}, true); await clearDevice(); },
    /* wiping goes to the server first, or the next sync would bring everything back */
    async wipe(){
      if (!uid()) return true;
      if (!online()) { toast("You're offline. Go online to delete progress from your account.", 4500); return false; }
      if (running) await running;
      try { const r = await rpc('wipe_items'), y = sync(); P._sync = {rev: 0, epoch: r.epoch, seen: {}, rm: y.rm, rmlib: y.rmlib, rmf: y.rmf, rmbank: y.rmbank}; return true; } catch(e) { toast(e.message, 4500); return false; }
    },
    removeText: m => (!uid() ? 'Remove this module?' : m._bundled ? 'Remove these lessons? You can bring them back from Marketplace > My modules.' : m._cloud && m._cloud.vis === 'public' ? 'Remove this module? It also comes out of your account and the marketplace. People who already added it keep their copy.' : 'Remove this module from your account and every device?') + (uid() && ownCount(m) ? ' Your question bank for it is deleted too.' : '') + ' Your stats for it stay.',
    forget(m){ if (!uid()) return; const y = sync(), c = m._cloud || {}; if (c.id) { (y.rm = y.rm || []).push(c.id); if (c.file) (y.rmf = y.rmf || []).push(c.file); } if (m._from) (y.rmlib = y.rmlib || []).push(m._from.id); if (m._bank) (y.rmbank = y.rmbank || []).push(m.id); saveProgress(); },
    async start(){
      show(); access();
      addEventListener('error', e => { if (e.message) report('error', `${e.message} (${String(e.filename || '').split('/').pop()}:${e.lineno || 0})`); });
      addEventListener('unhandledrejection', e => { const x = e.reason; if (!(x instanceof ApiError)) report('error', 'promise: ' + (x && x.message || x)); });
      const flip = on => { document.documentElement.classList.toggle('offline', !on); const c = $('#netchip'); if (c) c.hidden = on; show(); if (on) soon(500); };
      flip(online());
      if (window.Net) Net.on(on => { flip(on); if (on) access(); if (/^#\/(account|market|admin)/.test(location.hash) && !document.querySelector('.modal')) route(); });
      addEventListener('visibilitychange', () => { if (document.hidden) { if (timer) run(); } else soon(1500); });
      setInterval(() => { if (!document.hidden) run(); }, 300000);
      // another tab signed in or out: start clean rather than save one person's work under another's name
      addEventListener('storage', e => { if (e.key !== SK) return; const was = ACCT; read(); if (uid() !== was) location.reload(); });
      if (ONWEB && online()) send('/auth/v1/settings').then(s => { google = !!(s.external && s.external.google); if (/^#\/account/.test(location.hash) && !uid()) route(); }).catch(() => {});
      await googleBack();
    },
  };
})();

/* ---------- settings that follow the account ----------
   prefs, the theme and custom themes each become one synced item in P.set: {key: {v, ts}}. The newest change to a key wins.
   What the browser keeps (prefs@account, zb_theme) is a copy, so the right theme is there on the first frame and offline. */
const prefsBase = () => ({panel: 'pop', history: []});
const needsLogin = () => ONWEB && !Cloud.uid();   // the website needs an account; the downloaded file doesn't
function noteSettings(ts){
  if (!ACCT || !P) return; const S = P.set = P.set || {}; let n = 0;
  const put = (k, v) => { v = v === undefined ? null : JSON.parse(JSON.stringify(v)); const o = S[k]; if (o ? canon(o.v) === canon(v) : v === null) return; S[k] = {v, ts: ts || Date.now()}; n++; };
  Object.keys(prefs).forEach(k => put('p:' + k, prefs[k]));
  put('theme', window.ZBT.saved());
  const mine = window.ZBT.customs(); mine.forEach(t => put('ct:' + t.id, t));
  Object.keys(S).forEach(k => { if (k.startsWith('ct:') && S[k].v && !mine.some(t => 'ct:' + t.id === k)) put(k, null); });
  if (n) saveProgress();
}
function applySettings(){
  const S = P.set || {}, themes = [];
  for (const k in S) { const v = S[k].v; if (k.startsWith('p:')) { if (v === null) delete prefs[k.slice(2)]; else prefs[k.slice(2)] = v; } if (k.startsWith('ct:') && v) themes.push(v); }
  window.ZBT.restore(themes, S.theme && S.theme.v); bbCfg = null;
  DB.set(AK('prefs'), prefs); syncModeBtn();
  const hid = hiddenMods(), n = modules.length; modules = modules.filter(m => !(m._bundled && hid.includes(m.id))); if (modules.length !== n) { DB.set(AK('modules'), modules); modulesChanged(); }
}
/* on opening, and on signing in. from = what was picked before signing in: it fills an empty account, and loses to anything already saved there */
async function loadPrefs(from){
  prefs = Object.assign(prefsBase(), (await DB.get(AK('prefs'))) || from || (await DB.get('prefs')) || {});
  if (!ACCT) return window.ZBT.restore(null, prefs.theme ? {...window.ZBT.saved(), id: prefs.theme} : null);
  if (P.set) applySettings(); else { const h = await DB.get(AK('hiddenBundled')); if (h && h.length) P.set = {hidden: {v: h, ts: 1}}; noteSettings(1); await DB.set(AK('prefs'), prefs); }
}
const hiddenMods = () => ((P.set || {}).hidden || {}).v || [];
function setHidden(list){ (P.set = P.set || {}).hidden = {v: list, ts: Date.now()}; saveProgress(); }

/* ---------- account page ---------- */
const offNote = what => `<div class="empty"><b>You're offline.</b><br>${what} Everything already on this device works as normal: <a href="#/">back to your library</a>.</div>`;
async function signedIn(){
  const g = await Cloud.guestStuff();
  if (g.any) {
    const bits = [g.n && `${g.n.toLocaleString()} answers, lessons and card ratings`, g.ms.length && `${g.ms.length} module${g.ms.length > 1 ? 's' : ''}`].filter(Boolean).join(' and ');
    const m = modal(`<h2 style="margin-top:0">Bring this device's stuff with you?</h2><p>There ${g.ms.length === 1 && !g.n ? 'is' : 'are'} ${bits} here from before you signed in. If they're yours, move them into <b>${esc(Cloud.me().name)}</b>. If this is a shared computer and they're someone else's, leave them.</p>
      <div class="row"><button class="btn pri" data-g="1">Move them in</button><button class="btn" data-g="0">Leave them</button></div>`);
    m.addEventListener('click', async e => { const b = e.target.closest('[data-g]'); if (!b) return; m.remove(); if (b.dataset.g === '1') { await Cloud.takeGuest(g); toast('Moved into your account.'); } Cloud.run(); route(); });
  } else if (ONWEB && P._sync === undefined && online()) {   // first time on this device: wait for their things rather than show an empty library
    app().innerHTML = '<div class="empty" role="status"><b>Getting your things…</b></div>'; await Promise.race([Cloud.run(), new Promise(r => setTimeout(r, 15000))]);
  } else Cloud.run();
  if (ONWEB && /^#\/account/.test(location.hash)) { history.replaceState(null, '', '#/'); lastHash = location.hash; }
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
const LOGNOTE = 'To keep the site running, the admin can see a 30-day log of sign-ins, syncs, modules you share and errors. The admin can also see totals of your study: which modules and classes you use, how many questions you answered, how many were right, time spent and which days. Never your password, your answers or your notes. If you join a class, its teacher sees the work they set you and your practice in modules they gave the class.';
function viewAccount(tab){
  if (!Cloud.uid()) return viewSignIn(tab);
  crumbs([['Library', '#/'], ['Account']]);
  const me = Cloud.me(), n = Cloud.mine().length, may = Cloud.may(), banks = modules.reduce((s, m) => s + Cloud.ownCount(m), 0);
  app().innerHTML = `<div class="settings"><h1>${esc(me.name)}</h1>
    ${may.admin ? '<section class="setc" data-online><h2>Admin</h2><p class="small muted">People, modules waiting for you, reports, logs and storage.</p><a class="btn pri" href="#/admin">Open the admin console</a></section>' : ''}
    <section class="setc"><h2>Sync</h2><p id="syncline">${esc(Cloud.status())}</p><p class="small muted">Everything is saved to your account: answers, stats, lessons read, card ratings, notes, tests, your modules and question banks, your theme and all your settings. This device keeps a copy so the app works offline. Files you load for this device only, like a Wikipedia download or a Desmos copy, stay here.</p>
      ${me.dead ? '<button class="btn pri" data-ac="again">Sign in again</button>' : '<button class="btn" data-ac="sync" data-online>Sync now</button>'}</section>
    <section class="setc" data-online><h2>Classes</h2><p class="small muted">${may.teacher ? 'You can make classes, set homework and tests, and see how everyone is doing.' : 'Got a code from your teacher? Join their class here.'}</p><a class="btn" href="#/class">${may.teacher ? 'Open your classes' : 'Join a class'}</a></section>
    <section class="setc"><h2>Your modules</h2><p>${n ? `${n} of your own.` : 'None of your own yet.'}${banks ? ` Question bank: ${banks.toLocaleString()} questions.` : ''}${may.full_sat && !may.admin ? ' You have the SAT.' : ''} Only you can see them until one is approved for the marketplace.</p><div class="row"><a class="btn" href="#/market/mine">Manage my modules</a><a class="btn" href="#/market" data-online>Browse the marketplace</a></div></section>
    ${me.google ? '' : `<section class="setc" data-online><h2>Password</h2><form class="acf" id="acpw"><label>New password<input class="inp" type="password" name="p" autocomplete="new-password" minlength="8" maxlength="72" required></label><p class="acerr" role="alert"></p><button class="btn">Change password</button></form>
      <p class="small muted">Lost your recovery code? <button class="btn sm ghost" data-ac="code">Get a new one</button> The old one stops working.</p></section>`}
    <section class="setc"><h2>Sign out</h2><button class="btn" data-ac="out">Sign out</button><p class="small muted">Your things come off this device and are there when you sign in again. It checks first that everything has been saved.</p></section>
    <section class="setc"><h2>Privacy</h2><p class="small muted">${LOGNOTE}</p></section>
    <section class="setc danger" data-online><h2>Delete account</h2><p class="small muted">Deletes your account and everything in it from the server, including modules on the marketplace. It can't be undone. Export a backup first if you want to keep anything. Log entries go within 30 days.</p><button class="btn bad" data-ac="del">Delete my account</button></section></div>`;
  const pw = $('#acpw'); if (pw) pw.onsubmit = async e => { e.preventDefault(); const msg = $('.acerr', pw); msg.textContent = ''; try { await Cloud.setPassword(pw.p.value); pw.reset(); toast('Password changed.'); } catch(x) { msg.textContent = x.message; } };
  app().onclick = async e => {
    const b = e.target.closest('[data-ac]'); if (!b) return; const k = b.dataset.ac;
    if (k === 'sync') { Cloud.touchModules(); Cloud.run(); }
    if (k === 'again') viewSignIn('in', me.name);
    if (k === 'code') { b.disabled = true; try { showCode((await Cloud.account({do: 'code'}, true)).code); } catch(x) { toast(x.message, 4500); } b.disabled = false; }
    if (k === 'out') { b.disabled = true; b.textContent = 'Saving everything first…'; if (!await Cloud.signOut()) route(); }
    if (k === 'del') { if (prompt(`This can't be undone. Type your username (${me.name}) to delete the account.`) !== me.name) return; b.disabled = true; try { await Cloud.deleteAccount(); } catch(x) { toast(x.message, 5000); b.disabled = false; } }
  };
}
