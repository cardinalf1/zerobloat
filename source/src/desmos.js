/* ---------- Desmos: graph + calculator in the panel, and live Desmos graphs inside lessons ----------
   No Desmos key ships in this file. Each person adds their own free key once (Settings > Desmos) and the app saves an
   offline copy of the calculator in this browser, or they load a calculator.js file they already have.
   A private build can embed a copy with build.py --desmos PATH; never share a file built that way.
   With an account (2.21.0) an admin switches Desmos on for chosen people (Admin > People). Their browser gets the calculator from the
   site's own private storage, never from desmos.com, and keeps a copy for offline use until the switch goes off.
   Desmos 3D (2.19.0) comes in the same calculator.js: Desmos.Calculator3D. Desmos switches it on per key, so has3d() asks first. */
const DESMOS_URL = 'https://www.desmos.com/api/v1.11/calculator.js';
/* ---------- the graphing calculator everyone has (2.24.0) ----------
   zeroBloat's own list, keypad, sliders, tables and fits (source/calc), with GeoGebra drawing the graph. It runs in a frame of its own, from this site,
   and is called the graphing calculator in the app. People an admin switches Desmos on for get Desmos instead (Dz.load says which).
   Gg.make() gives back the same few functions a Desmos calculator has, so everything below works with either. */
const CALC_URL = (() => { try { return JSON.parse(document.getElementById('zb-calcurl').textContent); } catch(e) { return ''; } })();
const Gg = (() => {
  const ok = () => !!CALC_URL && (ONWEB || online());   // the website keeps a copy for offline use; a downloaded copy of the app gets it from the site
  const cur = () => (window.ZBT && window.ZBT.current()) || {c: {}};
  const HEX = /^#[0-9a-f]{6}$/i;
  function theme(plain){
    const c = plain ? {} : cur().c, v = (k, d) => HEX.test(c[k] || '') ? c[k] : d, cs = getComputedStyle(document.documentElement), bg = v('card', '#ffffff'), text = v('text', '#1c1c1f');
    const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
    return {bg, side: bg, card: v('card2', bg), text, muted: v('muted', mix(text, bg, .35)), line: v('line2', mix(text, bg, .8)), acc: v('acc', '#3b5bdb'), onacc: v('on-acc', '#ffffff'), bad: v('bad', '#c92a2a'), axis: mix(text, bg, .15), grid: mix(text, bg, .68), poi: mix(text, bg, .4),
      pal: plain || !c.c1 ? ['#2d70b3', '#c74440', '#fa7e19', '#388c46', '#6042a6'] : [c.c1, c.c2, c.c3, c.c4, c.c5].filter(x => HEX.test(x || '')), r: plain ? '8px' : cs.getPropertyValue('--r').trim(), font: 'Inter, ui-sans-serif, system-ui, sans-serif', dark: parseInt(bg.slice(1, 3), 16) + parseInt(bg.slice(3, 5), 16) + parseInt(bg.slice(5, 7), 16) < 380};
  }
  const live = new Set();
  const hear = e => { const m = e.data && e.data.zbcalc; if (!m) return; for (const g of live) if (g.f.contentWindow === e.source) return g.hear(m); };
  addEventListener('message', hear);
  function make(kind, el, o){
    o = o || {}; const at = el.ownerDocument.defaultView; if (at && at !== window) at.addEventListener('message', hear);   // the test room is a page of its own, and the calculator answers the page it's in
    const f = document.createElement('iframe'); f.className = 'gg-frame'; f.style.cssText = 'display:block;width:100%;height:100%;border:0'; f.title = 'Graphing calculator'; f.src = CALC_URL + 'index.html?GeoGebraDebug=false';   // GeoGebra loads itself differently on localhost unless told not to, and tests should see what the site does
    f.setAttribute('allow', 'clipboard-write'); el.appendChild(f);
    let up = false, state = o.state || null, queue = []; const say = m => { if (f.contentWindow) f.contentWindow.postMessage({zbcalc: m}, '*'); };
    const g = {f, _gg: true, _ex: new Map(),
      hear(m){
        if (m.t === 'ready') { up = true; say({m: 'init', kind, theme: theme(o.plain), state, opt: {list: o.expressions !== false, collapsed: !!o.expressionsCollapsed, lock: !!o.lockViewport, inline: !!o.inline}}); queue.forEach(say); if (!state) queue = queue.filter(q => q.m === 'set'); else queue = []; }   // moving a frame on the page reloads it, so it's handed back what it had
        if (m.t === 'state') { state = m.state; queue = []; if (o.onstate) o.onstate(state); }
        if (m.t === 'slash') { const s = $('#search'); if (s && !LOCK) s.focus(); }
      },
      tell(m){ if (up) say(m); if (!up || !state) queue.push(m); },
      getExpressions(){ return [...g._ex.values()]; },
      removeExpressions(L){ const ids = L.map(e => e.id); ids.forEach(i => g._ex.delete(i)); g._rm = true; },
      setExpression(e){ g._ex.set(e.id, e); (g._new = g._new || []).push(e); if (!g._t) g._t = Promise.resolve().then(() => { const L = g._new; g._t = g._new = null; g.tell({m: 'set', set: L, remove: g._rm ? 'zb_' : null, bounds: g._b, opt: g._o, pick: g._pick}); g._rm = g._b = g._o = g._pick = null; }); },
      setMathBounds(b){ if (kind === 'graph3d') g._o = {home3: b}; else g._b = b; if (!g._t) { const B = g._b, O = g._o; g._b = g._o = null; g.tell({m: 'set', set: [], bounds: B, opt: O}); } },
      moved(){ up = false; }, getState: () => state, updateSettings(){}, resize(){}, theme(){ say({m: 'theme', theme: theme(o.plain)}); },
      destroy(){ live.delete(g); f.remove(); }};
    live.add(g); return g;
  }
  return {ok, make, theme};
})();
window.Gg = Gg;
const Dz = (() => {
  let loading = null;
  const inline = new Map();   // element -> live calculator
  const park = () => { let p = $('#dzpark'); if (!p) { p = document.createElement('div'); p.id = 'dzpark'; p.hidden = true; document.body.appendChild(p); } return p; };
  async function gunzipB64(b64){
    const bin = Uint8Array.from(atob(b64.replace(/\s+/g, '')), c => c.charCodeAt(0));
    return await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  }
  const looksRight = js => /Desmos/.test(js.slice(0, 50000)) && /GraphingCalculator/.test(js);
  async function source(){
    const emb = document.getElementById('zb-desmos-gz');
    if (emb && emb.textContent.trim().length > 100) { try { return await gunzipB64(emb.textContent); } catch(e) {} }
    return (await own()) || (await site());
  }
  /* a copy this person loaded themselves. Before 2.21.0 the website saved everyone's shared copy in the same place, so there it only counts with the mark */
  const own = async () => (!ONWEB || await DB.get('desmosOwn')) ? (await DB.get('desmos')) || null : null;
  /* the account's calculator. The server is asked each time there is internet, so turning someone off takes effect the next time they open the app */
  let nope = {}; let why = '';   // off: not switched on, empty: switched on but no calculator put in yet, fail: couldn't get it
  async function site(){
    const me = Cloud.uid(); if (!me) { why = 'off'; return null; }
    if (nope.uid === me && Date.now() - nope.at < 60000) { why = nope.why; return null; }   // every graph in a lesson asks, the server only hears it once a minute
    let c = await DB.get('desmosSite'); if (c && c.uid !== me) c = null;
    let r; try { if (!online()) throw 0; r = await Cloud.rpc('my_desmos'); } catch(e) { why = 'fail'; return c ? c.js : null; }
    if (!r || !r.hash) { why = r ? 'empty' : 'off'; nope = {uid: me, at: Date.now(), why}; await DB.del('desmosSite'); return null; }
    if (c && c.hash === r.hash) return c.js;
    try { const js = await Cloud.getDesmos(r.hash); if (Cloud.uid() !== me) return null; await DB.set('desmosSite', {uid: me, hash: r.hash, js}); return js; }
    catch(e) { why = 'fail'; return c ? c.js : null; }
  }
  function load(){
    if (window.Desmos) return Promise.resolve(true);
    if (loading) return loading;
    loading = (async () => {
      const src = await source();
      if (!src) { loading = null; return false; }
      const s = document.createElement('script'); s.textContent = src; document.head.appendChild(s);
      if (!window.Desmos) { loading = null; return false; }
      return true;
    })();
    return loading;
  }
  /* which calculator this person gets: 'desmos' if it's on for them (or in this file), 'gg' for everyone else, null when there's neither (a downloaded copy with no internet) */
  let eng = null;
  async function pickEng(){ eng = (await load()) ? 'desmos' : Gg.ok() ? 'gg' : null; try { eng === 'desmos' ? localStorage.setItem('zb_dz', '1') : why === 'fail' || localStorage.removeItem('zb_dz'); } catch(e) {} return eng; }
  /* the word on buttons: Desmos only for people who have it */
  const named = () => { if (window.Desmos || eng === 'desmos') return true; if (eng === 'gg') return false; const e = document.getElementById('zb-desmos-gz'); if (e && e.textContent.trim().length > 100) return true; try { return localStorage.getItem('zb_dz') === '1'; } catch(e) { return false; } };
  const word = s => named() ? s : String(s).replace(/\b(in|on) Desmos 3D\b/gi, 'in 3D').replace(/\b(in|on|with) Desmos\b/gi, 'on the graph').replace(/\bDesmos 3D\b/gi, '3D graph').replace(/\bDesmos\b/gi, 'graph');
  /* Desmos wears the app's theme: background, text, accent and the expression colours all come from it.
     Dz.plain(true) turns that off (for a future exam mode that has to look like the real test). */
  let PLAIN = false;
  const cur = () => (window.ZBT && window.ZBT.current()) || {c: {}};
  const palette = () => { const c = cur().c; return [c.c1, c.c2, c.c3, c.c4, c.c5].filter(Boolean); };
  function themeOpts(){
    if (PLAIN) return {invertedColors: false, backgroundColor: '#ffffff', textColor: '#000000'};
    const c = cur().c; if (!c.bg) return {};
    const o = {invertedColors: false, backgroundColor: c.card || c.bg, textColor: c.text};
    if (c.acc) o.accentColor = c.acc;
    return o;
  }
  function colorsOpt(){
    if (PLAIN) return {};
    const c = cur().c; if (!c.c1) return {};
    return {colors: {BLUE: c.c1, RED: c.c2, ORANGE: c.c3, GREEN: c.c4, PURPLE: c.c5, BLACK: c.text}};
  }
  const safe = (calc, o) => { try { calc.updateSettings(o); } catch(e) { try { const {accentColor, ...rest} = o; calc.updateSettings(rest); } catch(e2) {} } };
  /* ---- 3D ---- */
  const has3d = () => !!(window.Desmos && typeof Desmos.Calculator3D === 'function' && (!Desmos.enabledFeatures || Desmos.enabledFeatures.Calculator3D !== false));
  /* the 3D box paints its background from the graph's state, and shows it darker than the colour it was given (it skips the last sRGB step), so undo that first */
  function paint3(calc){
    const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(themeOpts().backgroundColor || '').trim()); if (!hex) return;
    const h = hex[1].length === 3 ? hex[1].replace(/./g, '$&$&') : hex[1];
    const bg = '#' + [0, 2, 4].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return Math.round(255 * (v <= .0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - .055)).toString(16).padStart(2, '0'); }).join('');
    try { const st = calc.getState(); if (st.graph.backgroundColor3d === bg) return; st.graph.backgroundColor3d = bg; calc.setState(st); } catch(e) {}
  }
  /* AIs and people write vector((0,0,0),(1,2,3)); Desmos wants \operatorname{vector} */
  const latex3 = s => String(s).replace(/\\vec\s*\{([^{}]*)\}/g, '$1').replace(/(^|[^\\{A-Za-z])\\?(vector|segment|sphere|triangle|distance|midpoint)(?=\s*(?:\(|\\left))/g, '$1\\operatorname{$2}')
    .replace(/(^|[^\\{A-Za-z])(sin|cos|tan|ln|log|exp|pi|theta|rho|phi)(?![A-Za-z])/g, '$1\\$2 ').replace(/(^|[^\\A-Za-z])sqrt\(([^()]*)\)/g, '$1\\sqrt{$2}').replace(/\*/g, '\\cdot ').replace(/<=/g, '\\le ').replace(/>=/g, '\\ge ');
  const strs = o => o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v)])) : o;   // Desmos ignores a slider end given as a number
  function expr3(e, i){
    const o = typeof e === 'string' ? {latex: e} : Object.assign({}, e);
    if (o.latex != null) o.latex = latex3(o.latex);
    ['sliderBounds', 'parametricDomain', 'parametricDomain3Du', 'parametricDomain3Dv'].forEach(k => { if (o[k]) o[k] = strs(o[k]); });
    return expr(o, i, '');
  }
  /* range: 5 is -5 to 5 every way; bounds: {x: [a, b], y: [a, b], z: [a, b]} */
  function bounds3(spec){
    const b = spec.bounds || {}, r = Math.abs(+spec.range) || 5, o = {};
    ['x', 'y', 'z'].forEach(k => { const v = Array.isArray(b[k]) ? b[k].map(Number) : [b[k + 'min'], b[k + 'max']].map(v => v == null ? NaN : +v), ok = v[0] < v[1]; o[k + 'min'] = ok ? v[0] : -r; o[k + 'max'] = ok ? v[1] : r; });
    return o;
  }
  const GK = {graph: 'graph', sci: 'calc', g3: 'graph3d'};
  function make(kind, el, extra){
    if (eng !== 'desmos') return Gg.make(GK[kind], el, Object.assign({plain: PLAIN}, extra));
    const base = kind === 'sci' ? {border: false} : Object.assign({border: false, keypad: true, expressions: true, settingsMenu: true, zoomButtons: true, autosize: true}, extra || {});
    const F = kind === 'sci' ? Desmos.ScientificCalculator : kind === 'g3' ? Desmos.Calculator3D : Desmos.GraphingCalculator;
    let calc;
    try { calc = F(el, Object.assign({}, base, themeOpts(), kind === 'sci' ? {} : colorsOpt())); }
    catch(e) { calc = F(el, base); safe(calc, themeOpts()); }
    if (kind === 'g3') paint3(calc);
    return calc;
  }
  function expr(e, i, pfx){
    const o = typeof e === 'string' ? {latex: e} : Object.assign({}, e);
    o.id = pfx + (o.id || i);
    if (eng === 'desmos' && !o.color && (!o.type || o.type === 'expression') && !PLAIN) o.color = palette()[i % 5] || undefined;
    return o;
  }
  function setGraph(calc, spec, pfx, three){
    pfx = pfx || 'zb';
    if (!spec.add) calc.removeExpressions(calc.getExpressions().filter(e => String(e.id).startsWith(pfx + '_')));
    const n = spec.add ? calc.getExpressions().filter(e => e.latex).length : 0; if (calc._gg) calc._pick = !!spec.add;
    (spec.expressions || []).forEach((e, i) => { const x = three ? expr3(e, i + n) : expr(e, i + n, ''); x.id = pfx + '_' + x.id; calc.setExpression(x); });
    if (three) { if (spec.bounds || spec.range) calc.setMathBounds(bounds3(spec)); } else if (spec.bounds) calc.setMathBounds(spec.bounds);
  }
  /* each panel keeps its own big graph and calculator, so two panels can show two graphs */
  const KIND = {graph: 'graph', calc: 'sci', graph3d: 'g3'}, KINDS = Object.values(KIND);
  /* the graph in the panel is still there after closing the app */
  const keep = k => { if (LOCK) return {}; let st = null; try { st = JSON.parse(localStorage.getItem('zb_calc_' + k) || 'null'); } catch(e) {} return {state: st, onstate: v => { try { localStorage.setItem('zb_calc_' + k, JSON.stringify(v)); } catch(e) {} }}; };
  const slot = p => p._dz || (p._dz = {});
  function big(p, kind){
    const s = slot(p), k = KIND[kind];
    if (s[k] && !!s[k]._gg !== (eng !== 'desmos')) { try { s[k].destroy(); } catch(e) {} s[k + 'El'].remove(); s[k] = null; }   // Desmos was switched on or off meanwhile
    if (!s[k]) { const el = document.createElement('div'); el.className = 'dz-big'; s[k] = make(k, el, eng === 'desmos' ? null : keep(k)); s[k + 'El'] = el; }
    return s;
  }
  /* a frame that's moved on the page starts again, unless the browser can move it whole */
  const move = (to, el, c) => { if (el.parentNode === to) return; if (c && c._gg && el.isConnected && to.isConnected && to.moveBefore) try { return void to.moveBefore(el, null); } catch(e) {} to.appendChild(el); if (c && c._gg) c.moved(); };
  const each = fn => { $$('.zpanel').forEach(p => { const s = p._dz; if (s) KINDS.forEach(k => s[k] && fn(s[k], k === 'g3')); }); inline.forEach(c => fn(c, !!c._zb3)); };
  const api = {
    load, source, has3d, pick: pickEng, engine: () => eng, named, word, why: () => why, latex3, ready: () => !!window.Desmos,
    plain(on){ PLAIN = !!on; this.theme(); },
    park(p){ const pk = park(); (p ? [p] : $$('.zpanel')).forEach(x => { const s = x._dz; if (s) KINDS.forEach(k => s[k + 'El'] && move(pk, s[k + 'El'], s[k])); }); },
    drop(p){ const s = p._dz; if (!s) return; KINDS.forEach(k => { try { if (s[k]) s[k].destroy(); } catch(e) {} }); KINDS.map(k => k + 'El').forEach(k => { const el = s[k]; if (el && el.parentNode) el.parentNode.removeChild(el); }); p._dz = null; },
    resize(){ each(c => c.resize && c.resize()); },
    theme(){ const o = themeOpts(), co = colorsOpt(); each((c, three) => { if (c._gg) return c.theme(); safe(c, o); if (co.colors && c.setExpression) safe(c, co); if (three) paint3(c); }); },
    async mount(pb, kind, spec){
      nope = {}; if (!(await pickEng())) return false;
      if (eng === 'desmos' && kind === 'graph3d' && !has3d()) return 'no3d';
      const p = pb.closest('.zpanel') || document.body;
      const s = big(p, kind);
      pb.innerHTML = ''; pb.classList.add('dz-pb');
      move(pb, s[KIND[kind] + 'El'], s[KIND[kind]]);
      if (kind !== 'calc' && spec) setGraph(s[KIND[kind]], spec, 'zb', kind === 'graph3d');
      setTimeout(() => this.resize(), 30);
      return true;
    },
    /* plot an equation typed in the / menu: it joins whatever is already on the graph */
    plot(latex){ return openGraph({expressions: [{latex, id: 'q' + Date.now().toString(36)}], add: true}); },
    plot3(latex){ return openGraph({expressions: [{latex, id: 'q' + Date.now().toString(36)}], add: true}, true); },
    /* "Visualize in Desmos": the big graph in the panel, with this block's expressions */
    show(spec, three){ return openGraph(spec, three); },
    /* live graph inside a lesson or a solution */
    inline(el, spec){
      pickEng().then(ok => {
        if (!ok || !el.isConnected) return;
        if (ok === 'gg') return this.inline3(el, spec, true);
        const c = make('graph', el, {keypad: false, settingsMenu: false, expressionsCollapsed: !!spec.collapsed, expressions: spec.list !== false, lockViewport: !!spec.lock});
        setGraph(c, spec, 'b'); inline.set(el, c);
      });
    },
    /* The same in 3D. A browser keeps about 16 of these pictures alive at once, so each one is only drawn while it is near the screen;
       scrolling back brings it back the way it was left. */
    inline3(el, spec, flat){
      let c = null, state = null;
      const gg = () => { if (c) return; c = make(flat ? 'graph' : 'g3', el, {inline: true, lockViewport: !!spec.lock, expressions: spec.list !== false, expressionsCollapsed: spec.collapsed != null ? !!spec.collapsed : el.clientWidth < 560, state}); c._zb3 = !flat; if (!state) setGraph(c, spec, 'b', !flat); inline.set(el, c); };
      const on = () => { if (eng !== 'desmos') return gg(); if (c) return; c = make('g3', el, {keypad: false, settingsMenu: false, expressionsCollapsed: spec.collapsed != null ? !!spec.collapsed : el.clientWidth < 560, expressions: spec.list !== false}); c._zb3 = true;
        if (state) { try { c.setState(state); } catch(e) {} paint3(c); } else setGraph(c, spec, 'b', true); inline.set(el, c); };
      const off = () => { if (!c) return; try { state = c.getState(); c.destroy(); } catch(e) {} inline.delete(el); c = null; el.innerHTML = ''; };
      const io = new IntersectionObserver(L => { if (!el.isConnected) { io.disconnect(); return off(); } L[L.length - 1].isIntersecting ? on() : off(); }, {rootMargin: '250px'});
      io.observe(el);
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
      await DB.set('desmos', txt); await DB.set('desmosOwn', true); loading = null; return txt.length;
    },
    async fromFile(f){ const txt = await f.text(); if (!looksRight(txt)) throw new Error('That file is not the Desmos calculator script.'); await DB.set('desmos', txt); await DB.set('desmosOwn', true); loading = null; return txt.length; },
    async remove(){ await DB.del('desmos'); await DB.del('desmosOwn'); loading = null; },
    looksRight, saved: () => DB.get('desmos'),
    /* what the server says about this person: drop the account's copy when it's off, and the copies the website gave everyone before 2.21.0 */
    async tidy(may){ if (may.desmos || may.admin) nope = {}; if (!may.desmos) await DB.del('desmosSite'); if (ONWEB && !may.admin && !(await DB.get('desmosOwn'))) await DB.del('desmos'); },
    async status(){ if (document.getElementById('zb-desmos-gz') && document.getElementById('zb-desmos-gz').textContent.trim().length > 100) return 'built in'; return (await own()) ? 'saved' : (await site()) ? 'account' : 'none'; }
  };
  return api;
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

/* lesson block: {type:"desmos", title, expressions:[...], bounds:{left,right,bottom,top}, height, caption, list, lock}
   and {type:"desmos3d", title, expressions:[...], range or bounds:{x:[a,b],y:[a,b],z:[a,b]}, height, caption, list}.
   Any block or question can also carry desmos3d:{button, expressions, ...}: a button that opens it underneath (extraButtons in run.js). */
function desmosBlock(b, three){
  const w = document.createElement('div'); w.className = 'dzb';
  const list = (b.expressions || []).map(e => typeof e === 'string' ? e : e.latex).filter(Boolean);
  w.innerHTML = `<div class="hd"><b>${inline(Dz.word(b.title || (three ? '3D graph' : 'Graph')))}</b><span class="spacer"></span><button class="btn sm ghost" data-dz="big">⤢ Open in the big ${three ? '3D ' : ''}graph</button></div>
    <div class="dz-in" style="height:${Math.max(240, Math.min(640, b.height || (three ? 440 : 380)))}px"><div class="dz-off"><p class="small muted">The graph needs internet${ONWEB ? '' : ' the first time, or your own Desmos copy'}. Here's what it plots:</p><ul class="mono small">${list.map(l => `<li>${texHtml(esc(three ? Dz.latex3(l) : l))}</li>`).join('')}</ul>${ONWEB ? '' : '<a class="btn sm" href="#/settings/desmos">Set up Desmos (takes a minute)</a>'}</div></div>
    ${b.caption ? `<div class="small muted md" style="margin-top:8px">${md(b.caption)}</div>` : ''}`;
  const box = $('.dz-in', w);
  Dz.pick().then(ok => { if (!ok) return;
    if (ok === 'desmos' && three && !Dz.has3d()) { $('.dz-off p', box).textContent = NO3D + ' Here is what this graph plots:'; const a = $('.dz-off a', box); if (a) a.remove(); return; }
    box.innerHTML = ''; const el = document.createElement('div'); el.className = 'dz-live'; box.appendChild(el); three ? Dz.inline3(el, b) : Dz.inline(el, b); });
  w.addEventListener('click', e => { if (e.target.closest('[data-dz=big]')) Dz.show(b, three); });
  return w;
}
const NO3D = "The Desmos copy on this device can't draw in 3D. Desmos switches 3D on for each key, so this key may not have it.";
/* a "Visualize in Desmos" button for any block or question that carries desmos:{expressions,bounds} */
function desmosButton(spec, label){
  const bt = document.createElement('button'); bt.className = 'btn sm dzbtn'; bt.textContent = Dz.word(label || '📈 Visualize in Desmos');
  bt.onclick = () => Dz.show(spec); return bt;
}

async function desmosPage(pb, kind, spec){
  pb.innerHTML = '<div class="muted small">Opening the calculator…</div>';
  const ok = await Dz.mount(pb, kind, spec);
  if (ok === true) return;
  pb.classList.remove('dz-pb');
  const name = {calc: 'Calculator', graph: 'Graph', graph3d: '3D graph'}[kind];
  if (ok === 'no3d') { pb.innerHTML = `<h2 class="pt">${name}</h2><p>${NO3D}</p><p class="small muted">The 3D scenes inside lessons don't need Desmos and still work.</p>`; return; }
  pb.innerHTML = `<h2 class="pt">${name}</h2><p>The graphing calculator needs internet${ONWEB ? ' the first time' : ' in this downloaded copy'}. Connect and open this again.</p>
    ${ONWEB ? '' : '<p class="small muted">Have a Desmos copy? Load it in <a href="#/settings/desmos">Settings › Desmos</a> and it works with no internet.</p>'}<p class="small muted">The plots and 3D scenes inside lessons still work.</p>`;
}

addEventListener('zb-theme', () => Dz.theme());
window.Dz = Dz;
Dz.latex = exprToLatex; Dz.render = b => renderBlock(b, {}); Dz.parse = t => parseEasy(t);   // for tests and the module maker preview

/* ---------- the / menu does maths: "4+5", "sqrt(2)*3", "15% of 80", or plots "y = x^2" in Desmos ---------- */
const QC = (() => {
  const FN = {sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
    ln: Math.log, log: Math.log10, exp: Math.exp, floor: Math.floor, ceil: Math.ceil, round: Math.round};
  const CONST = {pi: Math.PI, 'π': Math.PI, e: Math.E};
  function tokens(s){
    const out = []; let i = 0;
    s = s.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/\*\*/g, '^').replace(/,(?=\d{3}\b)/g, '');
    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }
      const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
      if (num) { out.push({t: 'n', v: parseFloat(num[0])}); i += num[0].length; continue; }
      const w = /^[a-zπ]+/i.exec(s.slice(i));
      if (w) { const k = w[0].toLowerCase(); if (FN[k]) out.push({t: 'f', v: k}); else if (k in CONST) out.push({t: 'n', v: CONST[k]}); else if (k === 'of') out.push({t: 'o', v: '*'}); else return null; i += w[0].length; continue; }
      if ('+-*/^()%!'.includes(ch)) { out.push({t: ch === '(' || ch === ')' ? ch : 'o', v: ch}); i++; continue; }
      return null;
    }
    // implicit multiplication: 2(3), 2pi, (1)(2), 3sqrt(4)
    const r = [];
    out.forEach((tk, j) => { const p = r[r.length - 1]; if (p && (p.t === 'n' || p.t === ')' || (p.t === 'o' && (p.v === '%' || p.v === '!'))) && (tk.t === 'n' || tk.t === '(' || tk.t === 'f')) r.push({t: 'o', v: '*'}); r.push(tk); });
    return r;
  }
  function evaluate(s){
    const tk = tokens(s); if (!tk || !tk.length) return null;
    let i = 0;
    const peek = () => tk[i], next = () => tk[i++];
    const fact = n => { if (n < 0 || n > 170 || n % 1) throw 0; let r = 1; for (let k = 2; k <= n; k++) r *= k; return r; };
    function primary(){
      const t = next(); if (!t) throw 0;
      if (t.t === 'n') return t.v;
      if (t.t === '(') { const v = add(); if (!peek() || peek().t !== ')') throw 0; next(); return v; }
      if (t.t === 'f') { const v = peek() && peek().t === '(' ? primary() : unary(); return FN[t.v](v); }
      if (t.t === 'o' && t.v === '-') return -unary();
      if (t.t === 'o' && t.v === '+') return unary();
      throw 0;
    }
    function postfix(){ let v = primary(); while (peek() && peek().t === 'o' && (peek().v === '%' || peek().v === '!')) { const o = next().v; v = o === '%' ? v / 100 : fact(v); } return v; }
    function power(){ const b = postfix(); if (peek() && peek().v === '^') { next(); return Math.pow(b, unary()); } return b; }
    function unary(){ if (peek() && peek().t === 'o' && peek().v === '-') { next(); return -unary(); } return power(); }
    function mul(){ let v = unary(); while (peek() && peek().t === 'o' && (peek().v === '*' || peek().v === '/')) { const o = next().v, w = unary(); v = o === '*' ? v * w : v / w; } return v; }
    function add(){ let v = mul(); while (peek() && peek().t === 'o' && (peek().v === '+' || peek().v === '-')) { const o = next().v, w = mul(); v = o === '+' ? v + w : v - w; } return v; }
    try { const v = add(); if (i !== tk.length || !isFinite(v)) return null; return v; } catch(e) { return null; }
  }
  const fmt = v => { if (Math.abs(v) >= 1e15 || (Math.abs(v) < 1e-6 && v !== 0)) return v.toExponential(6).replace(/\.?0+e/, 'e'); return String(+v.toPrecision(12)); };
  /* "y = x^2 + 3", "x^2+y^2=25", "f(x)=sin x", "2x+3", "y>x": something Desmos can plot */
  const splitXyz = t => t.replace(/(?<![A-Za-z])[xyz]{2,}(?![A-Za-z(])/g, w => w.split('').join('*'));   // xy is x times y
  /* the same for 3D: "z = x^2 - y^2", "x + 2y + 3z = 6", "x^2 + y^2" (a height for every x and y), or a point like (1, 2, 3) */
  function plottable3(q){
    const s = q.trim(); if (s.length > 120) return null;
    if (/^\(\s*-?[\d.]+(\s*,\s*-?[\d.]+){2}\s*\)$/.test(s)) return s.replace(/\s+/g, '');
    const v = s.replace(/sqrt|sin|cos|tan|log|ln|abs|exp|pi|theta/gi, ' '), has = c => v.includes(c), rel = /[=<>≤≥]/.test(s);
    if (rel ? !has('z') : !(has('x') && has('y')) || has('z')) return null;
    if (/[a-z]{2,}/i.test(v.replace(/[xyz]+/g, ' '))) return null;
    const l = plottable(rel ? s : 'z=' + s, true); return l;
  }
  function plottable(q, three){
    const s = splitXyz(q.trim());
    if (s.length < 2 || s.length > 120 || /\s{2,}/.test(s)) return null;
    if (!(three ? /[xyz]/i : /[xy]/i).test(s) || /[a-wz]{3,}/i.test(s.replace(/sqrt|sin|cos|tan|log|ln|abs|exp|pi|theta/gi, ''))) return null;
    if (!/^[\sxyXY0-9+\-*/^().=<>≤≥,a-z|θπ]+$/i.test(s)) return null;
    const hasOp = /[=<>≤≥+\-*/^]|\d[xy]|\b(sin|cos|tan|sqrt|log|ln|abs|exp)\b/i.test(s);
    if (!hasOp) return null;
    const sides = s.split(/(<=|>=|=|<|>|≤|≥)/);
    const conv = t => { const l = exprToLatex(t.replace(/\b(sin|cos|tan|log|ln|sqrt|abs|exp)\s+([a-z0-9]+)/gi, '$1($2)').replace(/\bln\(/gi, 'log(').replace(/π/g, 'PI').replace(/\bpi\b/gi, 'PI')); return l; };
    const parts = sides.map((p, k) => k % 2 ? ({'<=': '\\le ', '>=': '\\ge ', '≤': '\\le ', '≥': '\\ge '}[p] || p) : conv(p));
    if (parts.some(x => x == null || x === '')) return null;
    let latex = parts.join('');
    if (sides.length === 1) latex = 'y=' + latex;
    return latex;
  }
  return {evaluate, fmt, plottable, plottable3};
})();
