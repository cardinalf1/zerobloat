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
        if ((!r.content || !r.content.length) && !/^[A-Z\-]\//.test(p)) r = await call({action: 'getEntryByPath', path: 'A/' + p, follow: true});
        if (r.content && r.content.length) return {path: p, mime: r.mimetype, data: r.content};
        continue;
      }
      // new ZIMs keep everything in one namespace (C) with full paths; old ones split A (articles), I (images), - (css/js)
      let e = await js.find(pfx(), p);
      const m = !e && /^([A-Z\-])\/(.+)$/.exec(p);
      if (m) e = await js.find(m[1], m[2]);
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
