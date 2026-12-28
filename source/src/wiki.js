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
    try { if (f._remote) throw new Error('remote file: JS reader'); await startWasm(f); }
    catch (e) { console.warn('libzim wasm failed, using JS reader', e); if (worker) worker.terminate(); worker = null; js = await new ZimReader(f).open(); mode = 'js'; }
    if (!js) { try { js = await new ZimReader(f).open(); } catch (e) { js = null; } }
    info = {name: f.name, size: f.size, mode, remote: !!f._remote, title: js && js.meta.Title || f.name.replace(/\.zim$/, ''), fulltext: false};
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

/* A .zim file on a web server (Cloudflare R2 or any host that answers Range requests with CORS):
   looks like a Blob to ZimReader, and fetches only the byte ranges it reads, in cached 64 KB blocks. */
class RemoteZim {
  constructor(url, size){ this.url = url; this.size = size; this.name = decodeURIComponent(url.split('/').pop().split('?')[0]) || 'shared.zim'; this._remote = true; this.blocks = new Map(); }
  static async open(url){
    const r = await fetch(url, {headers: {Range: 'bytes=0-0'}});
    if (r.status !== 206) throw new Error(r.ok ? 'the server ignores Range requests' : 'the server said ' + r.status);
    const m = /\/(\d+)\s*$/.exec(r.headers.get('Content-Range') || '');
    if (!m) throw new Error('no Content-Range (expose it in the bucket CORS settings)');
    return new RemoteZim(url, +m[1]);
  }
  async range(a, b){   // [a, b)
    const r = await fetch(this.url, {headers: {Range: `bytes=${a}-${b - 1}`}});
    if (r.status !== 206 && r.status !== 200) throw new Error('shared Wikipedia: ' + r.status);
    const buf = new Uint8Array(await r.arrayBuffer());
    return r.status === 200 ? buf.slice(a, b) : buf;
  }
  async read(a, b){
    b = Math.min(b, this.size); if (b <= a) return new ArrayBuffer(0);
    const B = 65536;
    if (b - a > 4 * B) return (await this.range(a, b)).buffer;
    const first = Math.floor(a / B), last = Math.floor((b - 1) / B), out = new Uint8Array(b - a);
    const need = []; for (let i = first; i <= last; i++) if (!this.blocks.has(i)) need.push(i);
    if (need.length) { const lo = need[0] * B, hi = Math.min(this.size, (need[need.length - 1] + 1) * B), d = await this.range(lo, hi);
      for (let i = need[0]; i <= need[need.length - 1]; i++) { this.blocks.set(i, d.subarray((i - need[0]) * B, (i - need[0] + 1) * B)); }
      while (this.blocks.size > 512) this.blocks.delete(this.blocks.keys().next().value); }
    for (let i = first; i <= last; i++) { const blk = this.blocks.get(i), s0 = i * B, from = Math.max(a, s0), to = Math.min(b, s0 + blk.length); out.set(blk.subarray(from - s0, to - s0), from - a); }
    return out.buffer;
  }
  slice(a, b){ return {arrayBuffer: () => this.read(a, b == null ? this.size : b)}; }
}

/* Live Wikipedia (Simple English by default) through the public Wikimedia REST APIs. No key. Browsers that aren't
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
