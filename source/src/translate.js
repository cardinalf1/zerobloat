/* ---------- translation, on this device ----------
   The engine and the language models are Mozilla's, the ones Firefox uses (source/tools/langs.py). A language is downloaded once, checked against
   the hash built into the app and kept in this browser; after that it needs no internet. The text being translated never leaves the device. */
const TR_META = embedded('zb-tr') || {langs: {}};
const TR_MAX = 5000;   // characters in one go
const Tr = (() => {
  const L = TR_META.langs, pairOf = (lang, back) => back ? lang + '-en' : 'en-' + lang, filesOf = pair => (L[pair.replace(/^en-|-en$/g, '')] || {pairs: {}}).pairs[pair];
  const total = fs => Object.values(fs).reduce((a, f) => a + f.size, 0), mb = n => Math.round(n / 1e6) + ' MB';
  const err = (m, k) => Object.assign(new Error(m), {k});
  async function sha(buf){ if (!crypto.subtle) throw err('This browser can\'t check the download, so it was not used. Try the website, or a newer browser.'); return [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(b => b.toString(16).padStart(2, '0')).join(''); }
  async function get(name, f, tell){
    let r; try { r = await fetch(TR_META.url + name + '?v=' + f.sha.slice(0, 12)); } catch(e) {}
    if (!r || !r.ok) throw err(r && Net.online ? 'That download isn\'t there right now. Try again later.' : 'This needs the internet once, to download. After that it works offline.');
    const rd = r.body.getReader(), parts = []; let n = 0;
    try { while (true) { const {done, value} = await rd.read(); if (done) break; parts.push(value); n += value.length; tell(value.length); if (n > f.size) break; } } catch(e) { throw err('The download stopped halfway. Check your connection and try again.'); }
    const buf = await new Blob(parts).arrayBuffer(); if (await sha(buf) !== f.sha) throw err('The download arrived damaged. Reload the page and try again.');
    return buf;
  }
  const have = async pair => !!(await DB.get('tr:' + pair));
  const engineKept = async () => { const k = await DB.get('tr:engine'); return k && k.sha === TR_META.engine.sha ? k.buf : null; };
  const busy = {};   // pair -> {p: promise, at: 0..1}
  function download(pair, on){
    const b = busy[pair] = busy[pair] || {on: new Set(), at: 0}; if (on) b.on.add(on); if (b.p) return b.p;
    return b.p = (async () => {
      const fs = filesOf(pair); if (!fs) throw err('That language isn\'t in this copy of zeroBloat.');
      let buf = await engineKept(), n = 0; const all = total(fs) + (buf ? 0 : TR_META.engine.size), tell = k => { n += k; b.at = Math.min(1, n / all); b.on.forEach(f => f(b.at)); };
      if (!buf) { buf = await get('engine.zbrun', TR_META.engine, tell); await DB.set('tr:engine', {sha: TR_META.engine.sha, buf}); }
      const out = {}; for (const k of Object.keys(fs)) out[k] = await get(pair + '.' + k, fs[k], tell);
      await DB.set('tr:' + pair, out);
    })().finally(() => { delete busy[pair]; });
  }
  const size = async pair => mb(total(filesOf(pair)) + (await engineKept() ? 0 : TR_META.engine.size));
  async function remove(pair){ await DB.del('tr:' + pair); if (loaded === pair) stop(); }

  /* the worker sits in a hidden frame with no origin and no network, like the code runner's: Safari won't start a worker made by a page opened from a file.
     It is started when needed, closed after two quiet minutes, because a loaded language takes a few hundred MB of memory */
  const CSP = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:; connect-src blob:";
  const BOX = `<!doctype html><meta http-equiv="Content-Security-Policy" content="${CSP}"><script>var w;onmessage=function(e){if(e.source!==parent)return;if(w)return w.postMessage(e.data);w=new Worker(URL.createObjectURL(new Blob([e.data.box],{type:'text/javascript'})));w.onmessage=function(m){parent.postMessage({zbtr:m.data},'*')};w.onerror=function(x){parent.postMessage({zbtr:{broken:String(x.message||'the worker did not start')}},'*')}}<\/script>`;
  let w = null, loaded = '', n = 0, wait = new Map(), idle = 0, chain = Promise.resolve();
  function stop(){ clearTimeout(idle); if (w) w.remove(); w = null; loaded = ''; wait.forEach(x => x.no(err('Stopped.', 'stop'))); wait.clear(); }
  const ask = (m) => new Promise((ok, no) => { const id = ++n; wait.set(id, {ok, no}); w.contentWindow.postMessage({id, ...m}, '*'); });
  addEventListener('message', e => {
    if (!w || e.source !== w.contentWindow || !e.data || !e.data.zbtr) return; const d = e.data.zbtr;
    if (d.broken) { wait.forEach(x => x.no(new Error(d.broken))); return stop(); }
    const x = wait.get(d.id); if (!x) return; wait.delete(d.id); if (d.ok) x.ok(String(d.s)); else x.no(new Error(String(d.s)));
  });
  async function ready(pair){
    if (!w) {
      const buf = await engineKept(); if (!buf) throw err('', 'need');
      const f = w = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1; f.className = 'runbox'; f.title = 'Translator'; f.srcdoc = BOX;
      await new Promise(ok => { f.onload = ok; document.body.appendChild(f); }); if (w !== f) throw err('Stopped.', 'stop');
      f.contentWindow.postMessage({box: document.getElementById('zb-trbox').textContent}, '*');
      await ask({engine: buf});
    }
    if (loaded !== pair) { const files = await DB.get('tr:' + pair); if (!files) throw err('', 'need'); loaded = ''; await ask({load: pair, files}); loaded = pair; }
  }
  function run(pair, text){
    const go = async () => {
      clearTimeout(idle);
      try {
        await ready(pair); let s = (await ask({text})).trim();
        if (!/\s/.test(text.trim())) s = s.replace(/^(\S+)(\s+\1)+$/u, '$1');   // a single word sometimes comes back twice
        return s;
      } catch(e) { if (e.k) throw e; console.error('translate', e); stop(); throw err('Translation needs a newer browser, or this device is low on memory. Update the browser or close some tabs, then try again.'); }
      finally { clearTimeout(idle); idle = setTimeout(stop, 120000); }
    };
    const p = chain.then(go); chain = p.catch(() => {}); return p;
  }
  return {langs: L, pairOf, filesOf, have, download, busy: pair => busy[pair], size, remove, run, stop, running: () => !!w};
})();

/* text in Hindi's own script is translated into English; everything else starts as English. The other scripts have no model back into English. */
const trBack = (lang, text) => lang === 'hi' && (text.match(/[\u0900-\u097f]/g) || []).length > (text.match(/[A-Za-z]/g) || []).length;
/* the Translate tab in the / panel */
async function trPage(pb, arg){
  const codes = Object.keys(Tr.langs); if (!codes.length) { pb.innerHTML = '<div class="empty small">Translation isn\'t in this copy of the app.</div>'; return; }
  const text = String(arg || pb._trText || '').slice(0, TR_MAX); if (/[\u0900-\u097f]/.test(text) && trBack('hi', text) && arg) prefs.trTo = 'hi';
  let lang = Tr.langs[prefs.trTo] ? prefs.trTo : 'hi', back = trBack(lang, text), seq = 0, tmr = 0;
  const opts = codes.map(k => `<option value="${k}">${esc(Tr.langs[k].name)} · ${esc(Tr.langs[k].own)}</option>`).join('');
  pb.innerHTML = `<div class="trbar"><span class="trl" data-a></span><button type="button" class="pico pbox" data-swap title="Swap the languages" aria-label="Swap the languages">${P_ICON.swap}</button><span class="trl" data-b></span></div>
    <div class="row trgtrow"><a class="trgt" data-gtb target="_blank" rel="noopener noreferrer" title="Opens Google Translate in a new tab, with your text filled in. That sends the text to Google."><span class="gt-g">G</span>Google Translate ↗</a></div>
    <textarea class="trin" rows="3" maxlength="${TR_MAX}" aria-label="Text to translate" placeholder="Type or paste something, or highlight text in a lesson and press Translate">${esc(text)}</textarea>
    <div class="trout" aria-live="polite"></div><div class="trfoot small muted"></div>`;
  const inp = $('.trin', pb), out = $('.trout', pb), foot = $('.trfoot', pb), alive = () => pb.isConnected && inp.isConnected, name = () => Tr.langs[lang].name;
  const pair = () => Tr.pairOf(lang, back), sel = `<select class="trsel" aria-label="Language">${opts}</select>`;
  // the explicit Google Translate button: always there, carries whatever is typed, and opens Google only when pressed
  const gtUrl = t => `https://translate.google.com/?sl=${back ? lang : 'en'}&tl=${back ? 'en' : lang}&op=translate${t ? '&text=' + encodeURIComponent(t.slice(0, 4500)) : ''}`;
  const gtSync = () => { const a = $('[data-gtb]', pb); if (!a) return; a.href = gtUrl(inp.value.trim()); a.setAttribute('aria-disabled', !Net.online); a.title = Net.online ? 'Opens Google Translate in a new tab, with your text filled in. That sends the text to Google.' : 'Google Translate needs the internet.'; };
  function bar(){
    const a = $('[data-a]', pb), b = $('[data-b]', pb); a.innerHTML = back ? sel : 'English'; b.innerHTML = back ? 'English' : sel; $('.trsel', pb).value = lang; a.classList.toggle('en', !back); b.classList.toggle('en', back);
    $('[data-swap]', pb).disabled = !Tr.filesOf(Tr.pairOf(lang, !back)); inp.lang = back ? lang : 'en'; inp.dir = back && lang === 'ur' ? 'rtl' : 'ltr'; gtSync();
  }
  async function footer(){
    const kept = []; for (const k of codes) for (const p of Object.keys(Tr.langs[k].pairs)) if (await Tr.have(p)) kept.push([p, p.startsWith('en-') ? Tr.langs[k].name : Tr.langs[k].name + ' to English']);
    if (!alive()) return; foot.innerHTML = `<p>Translated on this device, so your text isn't sent anywhere. It gets things wrong sometimes, exam terms most of all. Google Translate is often better, but it opens Google's website and sends it the text.</p>` + (kept.length ? `<details><summary>Downloaded languages</summary>${kept.map(([p, n]) => `<div class="row"><span>${esc(n)}</span><button type="button" class="btn sm ghost" data-rm="${p}" aria-label="Remove ${esc(n)}">Remove</button></div>`).join('')}</details>` : '');
  }
  async function go(){
    const my = ++seq, p = pair(), t = inp.value.trim(), mine = () => my === seq && alive();
    gtSync();
    if (Tr.busy(p)) return fetching(p);
    if (!await Tr.have(p)) { const s = await Tr.size(p); if (!mine()) return;
      out.innerHTML = `<div class="trneed"><b>${esc(back ? name() + ' to English' : name())} is a one-time download (${s}).</b><p>After that it works with no internet.</p><button type="button" class="btn pri" data-get>Download ${esc(name())}</button></div>`; return; }
    if (!mine()) return; if (!t) { out.innerHTML = ''; return; }
    out.innerHTML = '<div class="muted small">Translating…</div>';
    try { const s = await Tr.run(p, t); if (!mine()) return;
      out.innerHTML = `<div class="trres" lang="${back ? 'en' : lang}" dir="${!back && lang === 'ur' ? 'rtl' : 'ltr'}"></div><div class="row"><button type="button" class="btn sm" data-cp>Copy</button></div>`; $('.trres', out).textContent = s; }
    catch(e) { if (!mine() || e.k === 'stop') return; if (e.k === 'need') { await Tr.remove(p); return go(); } out.innerHTML = `<div class="small trbad">${esc(e.message)}</div>`; }
  }
  async function fetching(p){
    const my = ++seq, mine = () => my === seq && alive(), draw = at => { if (mine()) { const b = $('.bar > i', out), t = $('[data-pc-t]', out); if (b) b.style.width = Math.round(at * 100) + '%'; if (t) t.textContent = Math.round(at * 100) + '%'; } };
    out.innerHTML = `<div class="trneed"><div class="row"><b>Downloading ${esc(name())}</b><span class="spacer"></span><span class="mono small" data-pc-t>0%</span></div><div class="bar"><i style="width:0"></i></div></div>`;
    try { const d = Tr.download(p, draw); const b = Tr.busy(p); if (b) draw(b.at); await d; if (mine()) { footer(); go(); } }
    catch(e) { if (mine()) out.innerHTML = `<div class="trneed"><p class="trbad">${esc(e.message)}</p><button type="button" class="btn" data-get>Try again</button></div>`; }
  }
  inp.addEventListener('input', () => { pb._trText = inp.value; gtSync(); clearTimeout(tmr); tmr = setTimeout(go, 500); });
  pb.onchange = e => { if (!e.target.matches('.trsel')) return; lang = prefs.trTo = e.target.value; savePrefs(); if (!Tr.filesOf(pair())) back = false; bar(); go(); };
  pb.onclick = async e => {
    if (e.target.closest('[data-get]')) return fetching(pair());
    if (e.target.closest('[data-swap]')) { const r = $('.trres', out); if (r) { inp.value = r.textContent.slice(0, TR_MAX); pb._trText = inp.value; } back = !back; bar(); return go(); }
    if (e.target.closest('[data-cp]')) return selCopy($('.trres', out).textContent);
    const x = e.target.closest('[data-rm]'); if (x) { await Tr.remove(x.dataset.rm); footer(); go(); }
  };
  pb._trText = text; bar(); footer(); go(); if (!text) inp.focus();
}
