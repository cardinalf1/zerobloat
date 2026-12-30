/* Wikipedia / any Kiwix ZIM, offline. Engine: libzim compiled to WASM (openzim/javascript-libzim, GPL-3) in a Web Worker,
   which gives title suggestions AND full-text search (when the ZIM has its Xapian index, e.g. *_maxi / *_nopic files).
   Fallback: the small pure-JS ZimReader (title search only). */
const Wiki = (() => {
  let worker = null, file = null, js = null, mode = null, info = null;
  const b64 = id => { const el = document.getElementById(id); if (!el) return null; const s = atob(el.textContent.trim()); const u = new Uint8Array(s.length); for (let i=0;i<s.length;i++) u[i] = s.charCodeAt(i); return u; };
  function call(msg, transfer=[]){
    return new Promise((res, rej) => { const ch = new MessageChannel(); const t = setTimeout(() => rej(new Error('Wikipedia engine timed out')), 60000);
      ch.port1.onmessage = e => { clearTimeout(t); res(e.data); }; worker.postMessage(msg, [ch.port2, ...transfer]); });
  }
  async function startWasm(f){
    const glueEl = document.getElementById('zb-libzim-js'), wasm = b64('zb-libzim-wasm');
    if (!glueEl || !wasm) throw new Error('WASM engine not bundled');
    if (!wasm.length) throw new Error('WASM engine not bundled');
    const glue = JSON.parse(glueEl.textContent).replace('Module={};Module["onRuntimeInitialized"]', 'Module={wasmBinary:self.__zbWasm};Module["onRuntimeInitialized"]');
    if (!glue) throw new Error('WASM engine not bundled');
    // one blob (file:// pages can't importScripts a second blob): our listener grabs the wasm bytes first, then the libzim glue
    const boot = `self.__zbWasm=null;self.addEventListener('message',function(e){if(e.data&&e.data.zbWasm){self.__zbWasm=e.data.zbWasm;e.stopImmediatePropagation();}});\n`;
    const w = new Worker(URL.createObjectURL(new Blob([boot, glue], {type:'text/javascript'})));
    w.postMessage({zbWasm: wasm}, [wasm.buffer]);
    worker = w;
    const r = await Promise.race([call({action: 'init', files: [f]}), new Promise((_, rej) => setTimeout(() => rej(new Error('engine init timed out')), 20000))]);
    if (r !== 'runtime initialized') throw new Error('engine init failed');
    mode = 'wasm';
  }
  async function open(f){
    close(); file = f;
    try { await startWasm(f); }
    catch (e) { console.warn('libzim wasm failed, using JS reader', e); if (worker) worker.terminate(); worker = null; js = await new ZimReader(f).open(); mode = 'js'; }
    if (!js) { try { js = await new ZimReader(f).open(); } catch (e) { js = null; } }
    info = {name: f.name, size: f.size, mode, title: js && js.meta.Title || f.name.replace(/\.zim$/, ''), fulltext: false};
    if (mode === 'wasm') { try { const r = await call({action: 'search', text: 'the', numResults: 1}); info.fulltext = !!(r.results && r.results.length); } catch(e) {} }
    return info;
  }
  function close(){ if (worker) worker.terminate(); worker = null; js = null; file = null; mode = null; info = null; }
  const pfx = () => js ? js.contentNs : 'C';
  async function suggest(q, n=10){
    if (mode === 'wasm') { const r = await call({action: 'suggest', text: q, numResults: n}); return (r.suggestions||[]).map(s => ({path: s.path, title: s.title})); }
    return (await js.searchTitles(q, n)).map(e => ({path: e.url, title: e.title}));
  }
  async function search(q, n=20){
    if (mode === 'wasm' && info.fulltext) { const r = await call({action: 'searchWithSnippets', text: q, numResults: n}); return (r.results||[]).map(s => ({path: s.path, title: s.title, snippet: s.snippet})); }
    return suggest(q, n);
  }
  async function get(path){
    path = String(path).replace(/^\/+/, '');
    const cands = [path]; try { const d = decodeURIComponent(path); if (d !== path) cands.push(d); } catch(e) {}
    for (const p of cands) {
      if (mode === 'wasm') {
        let r = await call({action: 'getEntryByPath', path: p, follow: true});
        // old files split namespaces (A articles, I pictures, - styles), new ones keep one: try the other spellings of the same path
        const ns = /^[A-Z\-]\//.test(p), alts = ns ? [p.slice(2)] : ['A/' + p, 'I/' + p, '-/' + p];
        for (const a of alts) { if (r.content && r.content.length) break; r = await call({action: 'getEntryByPath', path: a, follow: true}); }
        if (r.content && r.content.length) return {path: p, mime: r.mimetype, data: r.content};
        continue;
      }
      // new ZIMs keep everything in one namespace (C) with full paths; old ones split A (articles), I (images), - (css/js)
      let e = await js.find(pfx(), p);
      const m = !e && /^([A-Z\-])\/(.+)$/.exec(p);
      if (m) e = await js.find(m[1], m[2]);
      if (!e && !m) for (const n of ['A', 'I', '-']) { if (n === pfx()) continue; e = await js.find(n, p); if (e) break; }
      if (!e) continue;
      e = await js.resolve(e);
      return {path: e.url, mime: e.mimeType, data: await js.data(e)};
    }
    return null;
  }
  async function main(){
    if (js) { const e = await js.mainEntry(); if (e) return e.url; }
    return null;
  }
  return {open, close, suggest, search, get, main, info: () => info, ready: () => !!mode};
})();

/* Our own copy of Simple English Wikipedia, every article without its pictures. The website build packs it from Kiwix's
   file (tools/wikipack.py) and serves it from the same address as the app, so nothing here talks to Wikipedia.
   titles.zst comes once per visit; an article comes with its pack of neighbours, about 250 KB. */
const WikiOurs = (() => {
  const base = () => embedded('zb-wikiurl') || 'wiki/';
  let meta = null, list = null, loading = null; const packs = new Map();
  async function grab(p, what){
    let r; try { r = await fetch(base() + p, what === 'index' ? {cache: 'no-cache'} : {}); } catch(e) { throw new Error('Couldn\'t reach zeroBloat\'s Wikipedia. Check the internet and try again.'); }
    if (r.status === 404 && what !== 'index') { loading = null; packs.clear(); throw new Error('zeroBloat\'s Wikipedia was just updated. Try that again.'); }   // a newer copy replaced the one this page knew
    if (!r.ok) throw new Error(r.status === 404 && what === 'index' ? 'This copy of zeroBloat has no Wikipedia of its own.' : 'zeroBloat\'s Wikipedia said ' + r.status + '. Reload the page and try again.');
    return r;
  }
  const load = () => loading || (loading = (async () => {
    meta = await (await grab('index.json', 'index')).json();
    const text = new TextDecoder().decode(fzstd.decompress(new Uint8Array(await (await grab(meta.dir + '/titles.zst')).arrayBuffer())));
    const cut = text.lastIndexOf('\n=') , arts = text.slice(0, cut < 0 ? undefined : cut).split('\n'), also = cut < 0 ? '' : text.slice(cut + 3);
    const key = [], at = [], by = new Map(); let pack = 0, n = 0;
    for (const k of arts) { if (!k) { pack++; n = 0; continue; } by.set(k, key.length); key.push(k); at.push([pack, n++]); }
    const names = key.map((k, i) => [k.replace(/_/g, ' ').toLowerCase(), i, null]);
    if (also) for (const l of also.split('\n')) { const t = l.indexOf('\t'); if (t < 0) continue; const nm = l.slice(0, t), i = +l.slice(t + 1); if (!by.has(nm)) by.set(nm, i); names.push([nm.replace(/_/g, ' ').toLowerCase(), i, nm]); }
    list = {key, at, by, names};
  })().catch(e => { loading = null; throw e; }));
  // whole title, then titles that start with the words, then a word that starts with them, then anywhere; short titles first
  function find(words, q, n){
    const best = new Map();
    for (const [nm, i, alias] of list.names) {
      let ok = true; for (const w of words) if (!nm.includes(w)) { ok = false; break; }
      if (!ok) continue;
      const s = (nm === q ? 0 : nm.startsWith(q) ? 1000 : (' ' + nm).includes(' ' + q) ? 2000 : words.every(w => (' ' + nm).includes(' ' + w)) ? 3000 : 4000) + Math.min(nm.length, 900) + (alias ? .5 : 0);
      const b = best.get(i); if (!b || s < b.s) best.set(i, {s, alias});
    }
    return [...best].sort((a, b) => a[1].s - b[1].s).slice(0, n).map(([i, b]) => ({path: '@' + list.key[i], title: list.key[i].replace(/_/g, ' '), also: b.alias ? 'Also called ' + b.alias.replace(/_/g, ' ') : ''}));
  }
  async function suggest(q, n = 10){
    await load(); q = String(q).replace(/_/g, ' ').trim().toLowerCase().replace(/\s+/g, ' '); if (!q) return [];
    const words = q.split(' '), r = find(words, q, n); if (r.length || words.length < 2) return r;
    // nothing has every word: go by the longest ones
    for (const w of words.filter(w => w.length > 3).sort((a, b) => b.length - a.length)) { const x = find([w], w, n); if (x.length) return x; }
    return [];
  }
  async function get(t){
    await load(); const k = String(t).replace(/ /g, '_'), i = list.by.get(k) ?? list.by.get(k.charAt(0).toUpperCase() + k.slice(1)); if (i === undefined) return null;
    const [p, n] = list.at[i]; let d = packs.get(p);
    if (!d) { d = fzstd.decompress(new Uint8Array(await (await grab(meta.dir + '/' + p + '.zst')).arrayBuffer())); packs.set(p, d); if (packs.size > 6) packs.delete(packs.keys().next().value); }
    const v = new DataView(d.buffer, d.byteOffset, d.byteLength), count = v.getUint32(0, true), from = 4 * (count + 2);
    return {html: new TextDecoder().decode(d.subarray(from + v.getUint32(4 + 4 * n, true), from + v.getUint32(8 + 4 * n, true))), key: list.key[i]};
  }
  const when = () => { const m = /^(\d{4})-(\d\d)$/.exec(meta && meta.date || ''); return m ? new Date(+m[1], m[2] - 1).toLocaleString('en', {month: 'long', year: 'numeric'}) : ''; };
  return {suggest: async (q, n) => (await suggest(q, n)).map(x => ({...x, desc: x.also})), search: async (q, n) => (await suggest(q, n)).map(x => ({...x, snippet: esc(x.also)})), get, main: async () => { await load(); return '@' + meta.main; }, title: () => 'Simple English Wikipedia', when};
})();

/* Full Wikipedia, live, through the public Wikimedia REST APIs. Used only while the "Full Wikipedia" switch is on. No key. Browsers that aren't
   logged in get about 200 requests a minute per IP address, so articles are kept on the device (the last 80) and
   come back from there first, even offline. */
const WikiLive = (() => {
  const host = () => 'https://' + ((typeof prefs !== 'undefined' && prefs.wikiLang) || 'en') + '.wikipedia.org';
  const H = {'Api-User-Agent': 'zeroBloat (https://github.com/cardinalf1/zerobloat)'};
  const key = t => String(t).replace(/ /g, '_');
  async function json(u){ const r = await fetch(u, {headers: H}); if (!r.ok) throw new Error('Wikipedia said ' + r.status); return r.json(); }
  async function suggest(q, n){ const d = await json(host() + '/w/rest.php/v1/search/title?q=' + encodeURIComponent(q) + '&limit=' + (n || 10)); return (d.pages || []).map(p => ({path: '@' + p.key, title: p.title, desc: p.description})); }
  async function search(q, n){ const d = await json(host() + '/w/rest.php/v1/search/page?q=' + encodeURIComponent(q) + '&limit=' + (n || 20)); return (d.pages || []).map(p => ({path: '@' + p.key, title: p.title, snippet: (p.excerpt || '').replace(/<span class="searchmatch">(.*?)<\/span>/g, '<b>$1</b>')})); }
  // saved copies are kept per wiki, so a short Simple English copy from before 2.14 never stands in for the full English article
  const ck = t => host().slice(8) + ':' + key(t);
  async function cached(t){ try { const c = await DB.get('wl2:' + ck(t)); return c && c.html ? c : null; } catch(e) { return null; } }
  async function remember(t, html){
    try { await DB.set('wl2:' + ck(t), {html, at: Date.now()}); const idx = (await DB.get('wl2Idx') || []).filter(x => x !== ck(t)); idx.push(ck(t));
      while (idx.length > 80) await DB.set('wl2:' + idx.shift(), null); await DB.set('wl2Idx', idx); } catch(e) {}
  }
  async function get(t){
    const c = await cached(t);
    if (c && (Date.now() - c.at < 7 * 864e5 || !Net.online)) return {html: c.html, cached: true};
    try {
      const r = await fetch(host() + '/api/rest_v1/page/html/' + encodeURIComponent(key(t)), {headers: H});
      if (r.status === 404) return null;
      if (!r.ok) throw new Error('Wikipedia said ' + r.status + (r.status === 429 ? ' (too many requests from this network, try again in a minute)' : ''));
      const html = await r.text(); remember(t, html); return {html};
    } catch(e) { if (c) return {html: c.html, cached: true}; throw e; }
  }
  return {suggest, search, get, main: () => '@Main_Page', title: () => host() === 'https://en.wikipedia.org' ? 'Wikipedia' : host() === 'https://simple.wikipedia.org' ? 'Simple English Wikipedia' : 'Wikipedia (' + host().slice(8) + ')'};
})();
