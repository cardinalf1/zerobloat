/* ---------- Desmos: graph + calculator in the panel, and live Desmos graphs inside lessons ----------
   No Desmos key ships in this file. Each person adds their own free key once (Settings > Desmos) and the app saves an
   offline copy of the calculator in this browser, or they load a calculator.js file they already have.
   A private build can embed a copy with build.py --desmos PATH; never share a file built that way. */
const DESMOS_URL = 'https://www.desmos.com/api/v1.11/calculator.js';
const Dz = (() => {
  let loading = null, graph = null, sci = null, graphEl = null, sciEl = null;
  const inline = new Map();   // element -> live calculator
  const park = () => { let p = $('#dzpark'); if (!p) { p = document.createElement('div'); p.id = 'dzpark'; p.hidden = true; document.body.appendChild(p); } return p; };
  async function gunzipB64(b64){
    const bin = Uint8Array.from(atob(b64.replace(/\s+/g, '')), c => c.charCodeAt(0));
    return await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  }
  async function source(){
    const emb = document.getElementById('zb-desmos-gz');
    if (emb && emb.textContent.trim().length > 100) { try { return await gunzipB64(emb.textContent); } catch(e) {} }
    return (await DB.get('desmos')) || null;
  }
  function load(){
    if (window.Desmos) return Promise.resolve(true);
    if (loading) return loading;
    loading = (async () => {
      const src = await source(); if (!src) { loading = null; return false; }
      const s = document.createElement('script'); s.textContent = src; document.head.appendChild(s);
      if (!window.Desmos) { loading = null; return false; }
      return true;
    })();
    return loading;
  }
  const dark = () => !!(window.ZBT && window.ZBT.current().dark);
  const palette = () => { const c = (window.ZBT && window.ZBT.current().c) || {}; return [c.c1, c.c2, c.c3, c.c4, c.c5].filter(Boolean); };
  function expr(e, i, pfx){
    const o = typeof e === 'string' ? {latex: e} : Object.assign({}, e);
    o.id = pfx + (o.id || i);
    if (!o.color && (!o.type || o.type === 'expression')) o.color = palette()[i % 5] || undefined;
    return o;
  }
  function setGraph(calc, spec, pfx){
    pfx = pfx || 'zb';
    const old = calc.getExpressions().filter(e => String(e.id).startsWith(pfx + '_') || String(e.id).startsWith(pfx));
    calc.removeExpressions(old);
    (spec.expressions || []).forEach((e, i) => calc.setExpression(expr(e, i, pfx + '_')));
    if (spec.bounds) calc.setMathBounds(spec.bounds);
  }
  function graphOpts(extra){ return Object.assign({invertedColors: dark(), border: false, keypad: true, expressions: true, settingsMenu: true, zoomButtons: true, autosize: true}, extra || {}); }
  function bigGraph(){ if (!graph) { graphEl = document.createElement('div'); graphEl.className = 'dz-big'; graph = Desmos.GraphingCalculator(graphEl, graphOpts()); } return graphEl; }
  function bigSci(){ if (!sci) { sciEl = document.createElement('div'); sciEl.className = 'dz-big'; sci = Desmos.ScientificCalculator(sciEl, {invertedColors: dark(), border: false}); } return sciEl; }
  return {
    load, ready: () => !!window.Desmos,
    park(){ const p = park(); [graphEl, sciEl].forEach(el => el && el.parentNode !== p && p.appendChild(el)); },
    resize(){ [graph, sci].forEach(c => c && c.resize && c.resize()); inline.forEach(c => c.resize && c.resize()); },
    theme(){ [graph, sci].forEach(c => c && c.updateSettings({invertedColors: dark()})); inline.forEach(c => c.updateSettings({invertedColors: dark()})); },
    async mount(pb, kind, spec){
      if (!(await load())) return false;
      pb.innerHTML = ''; pb.classList.add('dz-pb');
      pb.appendChild(kind === 'calc' ? bigSci() : bigGraph());
      if (kind === 'graph' && spec) setGraph(graph, spec, 'zb');
      setTimeout(() => this.resize(), 30);
      return true;
    },
    /* "Visualize in Desmos": the big graph in the panel, with this block's expressions */
    show(spec){ if (LOCK) return toast('The panel is off until you finish. The graph under the answer still works.'); openPanel('graph', spec); },
    /* live graph inside a lesson or a solution */
    inline(el, spec){
      load().then(ok => {
        if (!ok || !el.isConnected) return;
        const c = Desmos.GraphingCalculator(el, graphOpts({keypad: false, settingsMenu: false, expressionsCollapsed: !!spec.collapsed, expressions: spec.list !== false, lockViewport: !!spec.lock}));
        setGraph(c, spec, 'b'); inline.set(el, c);
      });
    },
    cleanup(){ inline.forEach((c, el) => { if (!el.isConnected) { try { c.destroy(); } catch(e) {} inline.delete(el); } }); },
    /* offline copy from the person's own key */
    async fetchCopy(key){
      key = String(key || '').trim(); if (!/^[A-Za-z0-9]{12,64}$/.test(key)) throw new Error('That does not look like a Desmos key. Get yours at desmos.com/my-api.');
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 30000);
      let r;
      try { r = await fetch(`${DESMOS_URL}?apiKey=${encodeURIComponent(key)}`, {signal: ctl.signal}); }
      catch(e) { throw new Error(e.name === 'AbortError' ? 'Desmos did not answer in time.' : 'Could not reach Desmos. Are you online?'); }
      finally { clearTimeout(t); }
      if (r.status === 403) throw new Error('Desmos does not recognise this key. Check it at desmos.com/my-api.');
      if (!r.ok) throw new Error(`Desmos answered with an error (HTTP ${r.status}). Try again later.`);
      const txt = await r.text(); if (!/Desmos/.test(txt.slice(0, 50000))) throw new Error('Desmos sent something that is not the calculator.');
      await DB.set('desmos', txt); loading = null; return txt.length;
    },
    async fromFile(f){ const txt = await f.text(); if (!/Desmos/.test(txt.slice(0, 50000)) || !/GraphingCalculator/.test(txt)) throw new Error('That file is not the Desmos calculator script.'); await DB.set('desmos', txt); loading = null; return txt.length; },
    async remove(){ await DB.set('desmos', null); },
    async status(){ if (document.getElementById('zb-desmos-gz') && document.getElementById('zb-desmos-gz').textContent.trim().length > 100) return 'built in'; return (await DB.get('desmos')) ? 'saved' : 'none'; }
  };
})();

/* plot-block expressions (a*x+2, sqrt(x)) → Desmos LaTeX, so every plot gets an "Open in Desmos" button */
function exprToLatex(s){
  s = String(s).replace(/\s+/g, '');
  if (/[?:<>=!&|%]/.test(s)) return null;
  const fn = {sin: '\\sin', cos: '\\cos', tan: '\\tan', asin: '\\arcsin', acos: '\\arccos', atan: '\\arctan', log: '\\ln', exp: '\\exp', min: '\\min', max: '\\max', floor: '\\operatorname{floor}', ceil: '\\operatorname{ceil}', round: '\\operatorname{round}', sign: '\\operatorname{sign}'};
  let out = '', i = 0;
  const group = j => { let d = 0, k = j; for (; k < s.length; k++) { if (s[k] === '(') d++; else if (s[k] === ')') { d--; if (!d) break; } } return k; };
  while (i < s.length) {
    const m = /^[A-Za-z_]\w*/.exec(s.slice(i));
    if (m) {
      const w = m[0];
      if ((w === 'sqrt' || w === 'abs' || w === 'pow') && s[i + w.length] === '(') {
        const a = i + w.length, b = group(a), inner = exprToLatex(s.slice(a + 1, b)); if (inner == null) return null;
        if (w === 'sqrt') out += `\\sqrt{${inner}}`;
        else if (w === 'abs') out += `\\left|${inner}\\right|`;
        else { const parts = s.slice(a + 1, b).split(','); if (parts.length !== 2) return null; out += `\\left(${exprToLatex(parts[0])}\\right)^{${exprToLatex(parts[1])}}`; }
        i = b + 1; continue;
      }
      out += fn[w] || (w === 'PI' ? '\\pi' : w === 'E' ? 'e' : w.length > 1 ? w.split('').join('_') .replace(/^(\w)_(.*)$/, (_, a, r) => a + '_{' + r.replace(/_/g, '') + '}') : w);
      i += w.length; continue;
    }
    if (s.startsWith('**', i)) { out += '^'; i += 2; continue; }
    if (s[i] === '*') { out += '\\cdot '; i++; continue; }
    if (s[i] === '^' && s[i + 1] === '(') { const b = group(i + 1), inner = exprToLatex(s.slice(i + 2, b)); if (inner == null) return null; out += `^{${inner}}`; i = b + 1; continue; }
    out += s[i] === '(' ? '\\left(' : s[i] === ')' ? '\\right)' : s[i]; i++;
  }
  return out;
}
function plotToDesmos(b){
  const ex = [];
  for (const c of b.curves || []) { const l = exprToLatex(c.expr); if (l == null) return null; ex.push({latex: 'y=' + l, color: c.color}); }
  for (const p of b.params || []) { if (p.id.length > 1 && !/^[a-z]$/i.test(p.id)) { /* multi-letter params become subscripts, same as above */ }
    ex.push({latex: exprToLatex(p.id) + '=' + (p.value != null ? p.value : p.min), sliderBounds: {min: String(p.min), max: String(p.max), step: String(p.step || '')}}); }
  const [x0, x1] = b.x || [0, 10], [y0, y1] = b.y || [0, 10];
  return {expressions: ex, bounds: {left: x0 - (x1 - x0) * .05, right: x1, bottom: y0 - (y1 - y0) * .05, top: y1}};
}

/* lesson block: {type:"desmos", title, expressions:[...], bounds:{left,right,bottom,top}, height, caption, list, lock} */
function desmosBlock(b){
  const w = document.createElement('div'); w.className = 'dzb';
  const list = (b.expressions || []).map(e => typeof e === 'string' ? e : e.latex).filter(Boolean);
  w.innerHTML = `<div class="hd"><b>${inline(b.title || 'Graph it in Desmos')}</b><span class="spacer"></span><button class="btn sm ghost" data-dz="big">⤢ Open in the big graph</button></div>
    <div class="dz-in" style="height:${Math.max(240, Math.min(640, b.height || 380))}px"><div class="dz-off"><p class="small muted">Desmos isn't set up on this device yet, so here's what this graph plots:</p><ul class="mono small">${list.map(l => `<li>${texHtml(esc(l))}</li>`).join('')}</ul><a class="btn sm" href="#/settings/desmos">Set up Desmos (takes a minute)</a></div></div>
    ${b.caption ? `<div class="small muted md" style="margin-top:8px">${md(b.caption)}</div>` : ''}`;
  const box = $('.dz-in', w);
  Dz.load().then(ok => { if (!ok) return; box.innerHTML = ''; const el = document.createElement('div'); el.className = 'dz-live'; box.appendChild(el); Dz.inline(el, b); });
  w.addEventListener('click', e => { if (e.target.closest('[data-dz=big]')) Dz.show(b); });
  return w;
}
/* a "Visualize in Desmos" button for any block or question that carries desmos:{expressions,bounds} */
function desmosButton(spec, label){
  const bt = document.createElement('button'); bt.className = 'btn sm dzbtn'; bt.textContent = label || '📈 Visualize in Desmos';
  bt.onclick = () => Dz.show(spec); return bt;
}

async function desmosPage(pb, kind, spec){
  pb.innerHTML = '<div class="muted small">Loading Desmos…</div>';
  const ok = await Dz.mount(pb, kind, spec);
  if (ok) return;
  pb.classList.remove('dz-pb');
  pb.innerHTML = `<h2 class="pt">${kind === 'calc' ? 'Calculator' : 'Graph'}</h2><p>This uses Desmos, and Desmos needs a free key. You add it once and the app saves an offline copy, so after that it works with no internet.</p>
    <ol class="small"><li>Get a free key at <b>desmos.com/my-api</b>.</li><li>Open <a href="#/settings/desmos">Settings › Desmos</a>, paste it, press <b>Get offline copy</b>.</li></ol>
    <p class="small muted">Already have the <code>calculator.js</code> file? Drop it on the Library page or load it in Settings.</p>`;
}

addEventListener('zb-theme', () => Dz.theme());
window.Dz = Dz;
Dz.latex = exprToLatex; Dz.render = b => renderBlock(b, {});   // for tests and the module maker preview
