/* The graph itself: GeoGebra draws, this file steers it. 2D has a clear sheet on top that takes every touch, so panning, zooming, tracing and
   dragging points work the same everywhere; 3D turns with GeoGebra's own controls. */
class ZView {
  constructor(el, o){ this.el = el; this.three = o.three; this.o = o; this.v = {l: -10, r: 10, b: -10, t: 10}; this.b3 = null; this.have = new Map(); this.api = null; this.over = []; this.sel = null; this.pois = []; this.tip = null; this.set = {grid: true, axes: true, nums: true, polar: false};
    el.innerHTML = `<div class="ggb"></div>${this.three ? '' : '<canvas class="sheet"></canvas>'}`; this.box = el.firstChild; this.cv = el.querySelector('canvas'); this.ready = this.boot(); if (this.cv) this.hands(); }
  async boot(){
    if (!window.GGBApplet) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'ggb/deployggb.js'; s.onload = ok; s.onerror = () => no(new Error('The graph could not load.')); document.head.appendChild(s); });
    const w = Math.max(80, this.el.clientWidth), h = Math.max(80, this.el.clientHeight); this.w = w; this.h = h;
    await new Promise((ok, no) => { const t = setTimeout(() => no(new Error('The graph took too long to load.')), 60000);
      const a = new GGBApplet({appName: 'classic', perspective: this.three ? 'T' : 'G', width: w + 2, height: h + 2, showToolBar: false, showAlgebraInput: false, showMenuBar: false, showResetIcon: false, enableRightClick: false, enableLabelDrags: false, enableShiftDragZoom: true, showZoomButtons: false, showFullscreenButton: false,
        errorDialogsActive: false, enableFileFeatures: false, enableUndoRedo: false, useBrowserForJS: false, borderColor: 'transparent', borderRadius: 0, language: 'en', preventFocus: true, disableAutoScale: true, allowStyleBar: false, showLogging: false, appletOnLoad: api => { clearTimeout(t); this.api = api; ok(); }}, true);
      a.setHTML5Codebase('ggb/HTML5/5.0/web3d/'); const d = document.createElement('div'); d.id = 'ggbox'; this.box.appendChild(d); a.inject('ggbox'); });
    this.api.setErrorDialogsActive(false); this.square(); this.paint(); this.go(); return this; }
  /* same scale both ways, like graph paper, unless the ranges were typed in */
  square(){ const {l, r, b, t} = this.v; if (this.loose) return; const s = (r - l) / this.w, c = (b + t) / 2; this.v.b = c - s * this.h / 2; this.v.t = c + s * this.h / 2; }
  setView(v, loose){ if (![v.l, v.r, v.b, v.t].every(Number.isFinite) || v.r - v.l < 1e-9 || v.t - v.b < 1e-9 || v.r - v.l > 1e12) return; this.v = {...v}; this.loose = loose; this.go(); }
  go(){ if (!this.api) return; if (this.three) { const b = this.b3 || {xmin: -5, xmax: 5, ymin: -5, ymax: 5, zmin: -5, zmax: 5}; this.api.setCoordSystem(b.xmin, b.xmax, b.ymin, b.ymax, b.zmin, b.zmax, false); if (!this.turned) { this.turned = true; this.api.evalCommand('SetViewDirection((-1.9,-1,-1.1),false)'); } return; }   /* GeoGebra's own starting angle sees x+y+z=3 exactly edge-on, so start looking from where all three axes are positive */
    const {l, r, b, t} = this.v; this.api.setCoordSystem(l, r, b, t); this.draw(); }
  zoom(k, x, y){ if (this.three) { const b = this.b3 = {...(this.b3 || {xmin: -5, xmax: 5, ymin: -5, ymax: 5, zmin: -5, zmax: 5})}; for (const a of 'xyz') { const m = (b[a + 'min'] + b[a + 'max']) / 2, h = (b[a + 'max'] - b[a + 'min']) / 2 * k; b[a + 'min'] = m - h; b[a + 'max'] = m + h; } this.go(); return; }
    const v = this.v; if (x === undefined) { x = (v.l + v.r) / 2; y = (v.b + v.t) / 2; } this.setView({l: x + (v.l - x) * k, r: x + (v.r - x) * k, b: y + (v.b - y) * k, t: y + (v.t - y) * k}, this.loose); this.moved(); }
  home(){ this.loose = false; this.b3 = this.o.home3 || null; this.turned = false; if (!this.three) { this.v = this.o.home ? {...this.o.home} : {l: -10, r: 10, b: -10, t: 10}; if (this.o.home) this.loose = this.o.homeLoose; else this.square(); } this.go(); this.moved(); }
  moved(){ clearTimeout(this.mt); this.mt = setTimeout(() => { this.findPois(); this.draw(); this.o.onview && this.o.onview(); }, 120); }
  resize(){ const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h || (w === this.w && h === this.h) || !this.api) return; const {l, r, b, t} = this.v, sx = (r - l) / this.w, sy = (t - b) / this.h, cx = (l + r) / 2, cy = (b + t) / 2; this.w = w; this.h = h;
    this.api.setSize(w + 2, h + 2); if (!this.three) { this.v = {l: cx - sx * w / 2, r: cx + sx * w / 2, b: cy - sy * h / 2, t: cy + sy * h / 2}; this.go(); this.moved(); } }
  paint(th){ if (th) this.th = th; if (!this.api || !this.th) return; const T = this.th, S = this.set;
    if (this.three) { this.api.evalXML(`<euclidianView3D><evSettings axes="${S.axes}" grid="${S.grid}"/><plate show="${S.grid}"/></euclidianView3D>`); this.api.setGraphicsOptions(3, {bgColor: T.bg}); }
    else { this.api.setGraphicsOptions(1, {bgColor: T.bg, axesColor: T.axis, gridColor: T.grid, gridType: S.polar ? 2 : 3}); this.api.setGridVisible(1, !!S.grid); this.api.setAxesVisible(1, !!S.axes, !!S.axes); }
    this.draw(); }

  /* ---- what's on it: list of {key, t, s, fb, color, ...style} ---- */
  show(list){
    if (!this.api) { this.want = list; return; } const A = this.api, seen = new Set(); this.over = [];
    A.setRepaintingActive(false);
    try { for (const d of list) {
      const own = x => { this.over.push({...x, color: d.color, w: d.width, dash: d.dash, op: d.opacity}); };
      if (!d.s) { own(d); continue; }
      const N = 'Z_{' + d.key + '}', cmd = d.s(N), was = this.have.get(d.key); seen.add(d.key); let o = was;
      if (!was || was.cmd !== cmd) {
        if (was && (was.t !== d.t || d.t === 'poly' || d.t === 'shape' || was.fail || was.head !== cmd.slice(0, N.length + 5))) { this.drop(d.key); o = null; }
        let L = null; try { L = A.evalCommandGetLabels(cmd); } catch(e) {}
        const ok = L && A.exists(L.split(',')[0]) && (d.t === 'points' || d.t === 'shape' || A.isDefined(L.split(',')[0]));
        o = {cmd, t: d.t, head: cmd.slice(0, N.length + 5), names: ok ? L.split(',') : [], fail: !ok}; this.have.set(d.key, o);
      }
      if (o.fail) { if (d.fb) own(d.fb); else if (d.onfail) d.onfail(); continue; }
      const st = [d.color, d.width, d.dash, d.opacity, d.size, d.pstyle, d.label, d.fill, d.t].join('|');
      if (o.st !== st) { o.st = st; const [r, g, b] = [1, 3, 5].map(i => parseInt(d.color.slice(i, i + 2), 16));
        o.names.forEach((n, i) => { A.setColor(n, r, g, b); A.setVisible(n, true); A.setFixed(n, true, false); A.setLabelVisible(n, false); if (d.t !== 'surface') A.setLineThickness(n, d.width); A.setLineStyle(n, d.t === 'region' ? 0 : {solid: 0, dash: 1, dot: 2}[d.dash] || 0);
          if (d.t === 'points') { A.setPointSize(n, d.size); A.setPointStyle(n, {dot: 0, open: 2, cross: 1}[d.pstyle] || 0); }
          if (['region', 'poly', 'shape', 'surface'].includes(d.t)) A.setFilling(n, d.fill);
          if (d.t === 'points' && !i && d.label) { A.setCaption(n, d.label); A.setLabelStyle(n, 3); A.setLabelVisible(n, true); } }); }
    } for (const k of [...this.have.keys()]) if (!seen.has(k)) this.drop(k); } finally { A.setRepaintingActive(true); }
    this.draw(); }
  drop(k){ const o = this.have.get(k); if (o) { try { o.names.slice(0, 1).forEach(n => this.api.deleteObject(n)); } catch(e) {} this.have.delete(k); } }

  /* ---- the sheet on top ---- */
  X(x){ return (x - this.v.l) / (this.v.r - this.v.l) * this.w; } Y(y){ return (this.v.t - y) / (this.v.t - this.v.b) * this.h; }
  x(X){ return this.v.l + X / this.w * (this.v.r - this.v.l); } y(Y){ return this.v.t - Y / this.h * (this.v.t - this.v.b); }
  draw(){ if (!this.cv || this.raf) return; this.raf = requestAnimationFrame(() => { this.raf = 0; this.drawNow(); }); }
  drawNow(){
    const k = devicePixelRatio || 1, c = this.cv, g = c.getContext('2d'); if (c.width !== Math.round(this.w * k) || c.height !== Math.round(this.h * k)) { c.width = Math.round(this.w * k); c.height = Math.round(this.h * k); } g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, this.w, this.h); g.lineJoin = 'round';
    for (const o of this.over) { g.strokeStyle = g.fillStyle = o.color; g.lineWidth = (o.w || 5) / 2; g.globalAlpha = o.op == null ? 1 : o.op; const dash = d => g.setLineDash(d === 'dash' ? [8, 6] : d === 'dot' ? [2, 5] : []); dash(o.dash);
      if (o.t === 'path') this.path(g, o); if (o.t === 'contour') this.contour(g, o.g);
      if (o.t === 'region') { const q = 3; g.globalAlpha = .22; for (let Y = 0; Y < this.h; Y += q) { let s = -1; const y = this.y(Y + q / 2); for (let X = 0; X <= this.w; X += q) { const on = X < this.w && o.test(this.x(X + q / 2), y); if (on && s < 0) s = X; if (!on && s >= 0) { g.fillRect(s, Y, X - s, q); s = -1; } } } g.globalAlpha = 1;
        o.edges.forEach(e => { dash(e.dash ? 'dash' : 'solid'); this.contour(g, e.g, (x, y) => { const h = 4 * (this.v.r - this.v.l) / this.w, u = 4 * (this.v.t - this.v.b) / this.h; return o.test(x + h, y) || o.test(x - h, y) || o.test(x, y + u) || o.test(x, y - u); }); }); } }
    g.setLineDash([]); g.globalAlpha = 1; const T = this.th || {};
    for (const p of this.pois) { g.beginPath(); g.arc(this.X(p[0]), this.Y(p[1]), 4.5, 0, 7); g.fillStyle = T.poi || '#999'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = T.bg || '#fff'; g.stroke(); }
    if (this.tip) { const [a, b] = this.tip.p, X = this.X(a), Y = this.Y(b), s = this.tip.text || `(${this.near(a, 0)}, ${this.near(b, 1)})`; g.beginPath(); g.arc(X, Y, 6, 0, 7); g.fillStyle = this.tip.color || T.text; g.fill(); g.lineWidth = 2; g.strokeStyle = T.bg; g.stroke();
      g.font = `600 13px ${T.font || 'sans-serif'}`; const w = g.measureText(s).width + 16; let x = X + 10, y = Y - 34; if (x + w > this.w - 4) x = X - w - 10; if (y < 4) y = Y + 12; g.fillStyle = T.card; g.strokeStyle = T.line; g.lineWidth = 1; g.beginPath(); g.roundRect ? g.roundRect(x, y, w, 24, 7) : g.rect(x, y, w, 24); g.fill(); g.stroke(); g.fillStyle = T.text; g.textBaseline = 'middle'; g.fillText(s, x + 8, y + 12.5); }
  }
  /* as many digits as the zoom deserves */
  near(v, k){ const s = k ? this.v.t - this.v.b : this.v.r - this.v.l, d = Math.max(0, Math.min(12, 3 - Math.floor(Math.log10(s / 20)))), r = +v.toFixed(d); return (Math.abs(r) >= 1e7 || (r && Math.abs(r) < 1e-4)) ? ZL.say(+v.toPrecision(5)) : String(r === 0 ? 0 : r).replace('-', '−'); }
  path(g, o){ const free = o.a === undefined, a = free ? this.v.l : o.a, b = free ? this.v.r : o.b, n = free ? Math.min(900, this.w) : 1500, H = this.h; let pen = false, pY = 0; g.beginPath(); for (let i = 0; i <= n; i++) { const [x, y] = o.path(a + (b - a) * i / n), X = this.X(x), Y = this.Y(y); if (!isFinite(X) || !isFinite(Y)) { pen = false; continue; } const Z = Math.max(-H * 4, Math.min(H * 5, Y)); if (pen && free && Math.abs(Z - pY) > H * 1.5) pen = false; pen ? g.lineTo(X, Z) : g.moveTo(X, Z); pen = true; pY = Z; } g.stroke(); }
  contour(g, f, keep){ const q = 6, nx = Math.ceil(this.w / q), ny = Math.ceil(this.h / q); let up = []; const row = j => Array.from({length: nx + 1}, (_, i) => f(this.x(i * q), this.y(j * q))); up = row(0); g.beginPath();
    for (let j = 0; j < ny; j++) { const dn = row(j + 1); for (let i = 0; i < nx; i++) { const a = up[i], b = up[i + 1], c = dn[i + 1], d = dn[i], P = [], e = (p, r, x0, y0, x1, y1) => { if ((p > 0) !== (r > 0) && isFinite(p) && isFinite(r)) { const t = p / (p - r), X = x0 + (x1 - x0) * t, Y = y0 + (y1 - y0) * t, m = Math.abs(f(this.x(X), this.y(Y))); if (m <= Math.max(Math.abs(p), Math.abs(r))) P.push([X, Y]); } }; const x = i * q, y = j * q; e(a, b, x, y, x + q, y); e(b, c, x + q, y, x + q, y + q); e(c, d, x + q, y + q, x, y + q); e(d, a, x, y + q, x, y); for (let k = 0; k + 1 < P.length; k += 2) { if (keep && !keep(this.x(P[k][0]), this.y(P[k][1]))) continue; g.moveTo(...P[k]); g.lineTo(...P[k + 1]); } } up = dn; } g.stroke(); }

  /* ---- the points worth tapping: where the chosen curve crosses the axes and the others, and its tops and bottoms ---- */
  select(id, curves, others, color){ this.sel = id == null ? null : {id, curves, others, color}; this.findPois(); this.draw(); }
  roots(h, lo, hi, n){ const R = []; let a = lo, fa = h(a); for (let i = 1; i <= n; i++) { const b = lo + (hi - lo) * i / n, fb = h(b); if (fa === 0) R.push(a); else if (isFinite(fa) && isFinite(fb) && (fa < 0) !== (fb < 0) && fb !== 0) { let p = a, q = b, fp = fa; for (let k = 0; k < 60; k++) { const m = (p + q) / 2, fm = h(m); if ((fm < 0) === (fp < 0)) { p = m; fp = fm; } else q = m; } const m = (p + q) / 2, at = Math.abs(h(m)); if (at <= 1e-6 * (Math.abs(fa) + Math.abs(fb)) + 1e-12) R.push(m); } a = b; fa = fb; } return R; }
  findPois(){ this.pois = []; const S = this.sel; if (!S || this.three) return; const {l, r, b, t} = this.v, n = 1201, w = r - l, P = [], put = (x, y) => { if (!isFinite(x) || !isFinite(y) || y < b || y > t || x < l || x > r) return; const z = v => Math.abs(v) < 1e-9 * w ? 0 : v; x = z(x); y = z(y); if (!P.some(p => Math.abs(this.X(p[0]) - this.X(x)) < 3 && Math.abs(this.Y(p[1]) - this.Y(y)) < 3) && P.length < 120) P.push([x, y]); };
    const lo = l - w * .0037, hi = r + w * .0041;
    for (const c of S.curves.slice(0, 12)) {
      if (c.f) { const f = c.f; this.roots(f, lo, hi, n).forEach(x => put(x, 0)); put(0, f(0)); const step = (hi - lo) / n;
        for (let i = 1; i < n; i++) { const x = lo + i * step, a = f(x - step), m = f(x), d = f(x + step); if (!isFinite(a + m + d) || (m - a) * (d - m) > 0 || (m === a && m === d)) continue; let p = x - step, q = x + step; const s = m >= a && m >= d ? 1 : -1; if (s === 1 ? !(m >= a && m >= d) : !(m <= a && m <= d)) continue; for (let k = 0; k < 80; k++) { const u = p + (q - p) * .382, v = p + (q - p) * .618; s * f(u) > s * f(v) ? q = v : p = u; } const e = (p + q) / 2, fe = f(e); if (Math.abs(fe - m) < Math.abs(a - m) + Math.abs(d - m) + 1e-9) { const e2 = this.snap(e, w); put(Math.abs(f(e2) - fe) <= 1e-9 * (1 + Math.abs(fe)) ? e2 : e, fe); } } }
      if (c.g) { this.roots(x => c.g(x, 0), lo, hi, n).forEach(x => put(x, 0)); this.roots(y => c.g(0, y), b - 1e-3 * (t - b), t, n).forEach(y => put(0, y)); }
      for (const o of S.others.slice(0, 40)) { if (o === c) continue;
        if (c.f && o.f) this.roots(x => c.f(x) - o.f(x), lo, hi, n).forEach(x => put(x, c.f(x))); else if (c.f && o.g) this.roots(x => o.g(x, c.f(x)), lo, hi, n).forEach(x => put(x, c.f(x))); else if (c.g && o.f) this.roots(x => c.g(x, o.f(x)), lo, hi, n).forEach(x => put(x, o.f(x))); else if (c.g && o.g) this.meet(c.g, o.g).forEach(p => put(...p)); }
    } this.pois = P; }
  snap(x, w){ const k = Math.pow(10, 5 - Math.floor(Math.log10(w))); return Math.round(x * k) / k; }
  meet(f, g){ const R = [], {l, r, b, t} = this.v, h = 1e-6 * (r - l); for (let i = 0; i <= 24; i++) for (let j = 0; j <= 24; j++) { let x = l + (r - l) * i / 24 + h, y = b + (t - b) * j / 24 + h, ok = false; for (let k = 0; k < 30; k++) { const a = f(x, y), c = g(x, y), fx = (f(x + h, y) - f(x - h, y)) / 2 / h, fy = (f(x, y + h) - f(x, y - h)) / 2 / h, gx = (g(x + h, y) - g(x - h, y)) / 2 / h, gy = (g(x, y + h) - g(x, y - h)) / 2 / h, D = fx * gy - fy * gx; if (!isFinite(D) || Math.abs(D) < 1e-14) break; const dx = (a * gy - c * fy) / D, dy = (fx * c - gx * a) / D; x -= dx; y -= dy; if (Math.hypot(dx, dy) < 1e-10 * (r - l)) { ok = true; break; } } if (ok && !R.some(p => Math.hypot(p[0] - x, p[1] - y) < 1e-6 * (r - l))) R.push([x, y]); } return R; }
  /* the closest curve or point to a touch, within reach px */
  hit(X, Y, items, reach){ let best = {d: reach}; const T = (d, o) => { if (d < best.d) best = {d, ...o}; };
    for (const it of items) { (it.pts || []).forEach(p => T(Math.hypot(this.X(p[0]) - X, this.Y(p[1]) - Y) - 6, {id: it.id, p, point: true, drag: it.drag, color: it.color}));
      it.curves.forEach(c => { const p = this.onCurve(c, X, Y); if (p) T(Math.hypot(this.X(p[0]) - X, this.Y(p[1]) - Y), {id: it.id, c, p, color: it.color}); }); } return best.id === undefined ? null : best; }
  onCurve(c, X, Y){ const x = this.x(X), y = this.y(Y); let best = null, bd = Infinity; const T = (a, b) => { const d = Math.hypot(this.X(a) - X, this.Y(b) - Y); if (d < bd) { bd = d; best = [a, b]; } };
    if (c.f) { for (let k = -14; k <= 14; k++) { const a = this.x(X + k); T(a, c.f(a)); } } else if (c.p) { const n = 1200; for (let i = 0; i <= n; i++) T(...c.p(c.a + (c.b - c.a) * i / n)); }
    else if (c.g) { let a = x, b = y; const h = 1e-5 * (this.v.r - this.v.l); for (let k = 0; k < 25; k++) { const g = c.g(a, b), gx = (c.g(a + h, b) - c.g(a - h, b)) / 2 / h, gy = (c.g(a, b + h) - c.g(a, b - h)) / 2 / h, m = gx * gx + gy * gy; if (!isFinite(g) || !(m > 1e-18)) break; a -= g * gx / m; b -= g * gy / m; } if (Math.abs(c.g(a, b)) < 1e-6 * (1 + Math.abs(c.g(x, y)))) T(a, b); } return best; }
  hands(){ const c = this.cv, P = new Map(); let mode = null, st = null; const at = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * this.w / r.width, (e.clientY - r.top) * this.h / r.height]; }, lock = () => this.o.locked && this.o.locked();
    const tipAt = (X, Y) => { let q = null, d = 16; for (const p of this.pois) { const e = Math.hypot(this.X(p[0]) - X, this.Y(p[1]) - Y); if (e < d) { d = e; q = p; } } return q; };
    c.addEventListener('pointerdown', e => { if (e.button) return; c.setPointerCapture(e.pointerId); const [X, Y] = at(e); P.set(e.pointerId, [X, Y]); this.o.ontouch && this.o.ontouch(); if (P.size === 2) { mode = 'pinch'; const [a, b] = [...P.values()]; st = {d: Math.hypot(a[0] - b[0], a[1] - b[1]), v: {...this.v}, m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]}; this.tip = null; return; }
      const near = tipAt(X, Y), h = this.hit(X, Y, this.o.items(), e.pointerType === 'mouse' ? 9 : 20); st = {X, Y, v: {...this.v}, moved: false};
      if (h && h.point && h.drag) { mode = 'drag'; st.h = h; this.tip = {p: h.p, color: h.color}; } else if (near) { mode = 'poi'; this.tip = {p: near, color: this.sel.color}; } else if (h) { mode = 'trace'; st.h = h; this.tip = {p: h.p, color: h.color}; this.o.onselect(h.id); const q = !h.point && tipAt(this.X(h.p[0]), this.Y(h.p[1])); if (q) this.tip.p = q; } else { mode = 'pan'; }
      this.draw(); });
    c.addEventListener('pointermove', e => { const [X, Y] = at(e); if (!P.has(e.pointerId)) { if (e.pointerType === 'mouse' && !P.size) { const p = tipAt(X, Y); if (p || (this.tip && this.tip.hover)) { this.tip = p ? {p, color: this.sel.color, hover: true} : null; this.draw(); } c.style.cursor = p ? 'pointer' : 'grab'; } return; } P.set(e.pointerId, [X, Y]);
      if (mode === 'pinch' && P.size === 2) { if (lock()) return; const [a, b] = [...P.values()], k = st.d / Math.max(10, Math.hypot(a[0] - b[0], a[1] - b[1])), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], v = st.v, px = (v.r - v.l) / this.w, py = (v.t - v.b) / this.h, x = v.l + st.m[0] * px, y = v.t - st.m[1] * py; this.setView({l: x - m[0] * px * k, r: x + (this.w - m[0]) * px * k, t: y + m[1] * py * k, b: y - (this.h - m[1]) * py * k}, this.loose); return this.moved(); }
      if (Math.hypot(X - st.X, Y - st.Y) > 3) st.moved = true; if (!st.moved) return;
      if (mode === 'pan' && !lock()) { const v = st.v, dx = (X - st.X) / this.w * (v.r - v.l), dy = (Y - st.Y) / this.h * (v.t - v.b); this.tip = null; c.style.cursor = 'grabbing'; this.setView({l: v.l - dx, r: v.r - dx, b: v.b + dy, t: v.t + dy}, this.loose); this.moved(); }
      if (mode === 'trace' && st.h.c) { const p = tipAt(X, Y) || this.onCurve(st.h.c, X, Y); if (p) { this.tip = {p, color: st.h.color}; this.draw(); } }
      if (mode === 'drag') { this.o.ondrag(st.h.id, this.x(X), this.y(Y), (this.v.r - this.v.l) / this.w); } });
    const up = e => { P.delete(e.pointerId); if (mode === 'pan' && st && !st.moved) { this.tip = null; this.o.onselect(null); } if (mode === 'drag') { this.tip = null; this.o.ondrag(null); } if (P.size) { mode = null; } else { mode = null; c.style.cursor = 'grab'; } this.draw(); }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', e => { if (lock() || (this.o.inline && !e.ctrlKey && !this.used)) return; e.preventDefault(); const [X, Y] = at(e); this.tip = null; this.zoom(Math.pow(1.0016, Math.max(-150, Math.min(150, e.deltaY * (e.deltaMode ? 30 : 1)))), this.x(X), this.y(Y)); }, {passive: false});
    c.addEventListener('pointerdown', () => { this.used = true; }); c.addEventListener('pointerleave', () => { if (this.tip && this.tip.hover) { this.tip = null; this.draw(); } }); }
}
