/* zb kit: runs inside every `interactive` iframe (sandboxed, no network). It gives the page the app's current
   theme as CSS variables (--bg, --card, --text, --muted, --line, --acc, --ok, --bad, --c1..--c5, --font, --display,
   --mono, --r) that update live when the student switches theme, plus small themed helpers:
     zb.theme, zb.color(i), zb.onTheme(fn), zb.check(ok), zb.slider({...}), zb.plot(el, {...}), zb.el(tag, attrs, ...kids)
   Documented in MODULE_FORMAT.md ("Interactives"). Keep this file free of the closing script tag. */
(function(){
  var subs = [], root = document.documentElement;
  var zb = window.zb = {theme: {}};
  function apply(v){
    var t = {};
    for (var k in v) { root.style.setProperty('--' + k, v[k]); t[k.replace(/-(\w)/g, function(_, c){ return c.toUpperCase(); })] = v[k]; }
    t.dark = !!v.dark && v.dark !== '0'; root.classList.toggle('zb-dark', t.dark); root.classList.toggle('zb-light', !t.dark);
    zb.theme = t; subs.slice().forEach(function(f){ try { f(t); } catch(e) { console.error(e); } });
  }
  zb.onTheme = function(f){ subs.push(f); if (zb.theme.bg) f(zb.theme); return f; };
  zb.color = function(i){ var t = zb.theme; return [t.c1, t.c2, t.c3, t.c4, t.c5][((i || 0) % 5 + 5) % 5] || t.acc; };
  zb.css = function(name){ return getComputedStyle(root).getPropertyValue('--' + name).trim(); };
  zb.check = function(ok){ parent.postMessage({zb: 'check', ok: !!ok}, '*'); };
  window.addEventListener('message', function(e){ if (!e.data || !e.data.zbTheme) return; if (e.data.zbFonts != null) { var st = document.getElementById('zb-fonts'); if (st) st.textContent = e.data.zbFonts; } apply(e.data.zbTheme); });
  if (window.__zbTheme) apply(window.__zbTheme);

  zb.el = function(tag, attrs){
    var n = document.createElement(tag), kids = [].slice.call(arguments, 2);
    for (var k in attrs || {}) { var v = attrs[k]; if (k === 'class') n.className = v; else if (k === 'style') n.style.cssText = v; else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v); else if (k === 'text') n.textContent = v; else n.setAttribute(k, v); }
    kids.forEach(function(c){ if (c != null) n.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(c) : c); });
    return n;
  };
  var fmt = function(v, dp){ return dp == null ? String(Math.round(v * 1000) / 1000) : Number(v).toFixed(dp); };
  /* zb.slider({label, min, max, step, value, unit, dp, onInput(v)}) -> element; .value, .set(v) */
  zb.slider = function(o){
    var out = zb.el('output', {class: 'zb-out'}), inp = zb.el('input', {type: 'range', min: o.min, max: o.max, step: o.step || 1, value: o.value != null ? o.value : o.min});
    var w = zb.el('label', {class: 'zb-slider'}, zb.el('span', {class: 'zb-lab', text: o.label || ''}), inp, out);
    var upd = function(fire){ var v = +inp.value; out.textContent = fmt(v, o.dp) + (o.unit ? ' ' + o.unit : ''); inp.style.setProperty('--p', ((v - inp.min) / (inp.max - inp.min) * 100) + '%'); if (fire && o.onInput) o.onInput(v); };
    inp.addEventListener('input', function(){ upd(true); });
    w.set = function(v){ inp.value = v; upd(true); }; Object.defineProperty(w, 'value', {get: function(){ return +inp.value; }});
    upd(false); if (o.parent) o.parent.appendChild(w); return w;
  };
  /* zb.plot(el, {x:[min,max], y:[min,max], xLabel, yLabel, height, grid}) -> p
     p.curve(f, {color, label, dash, width, id})   f(x) -> y, redrawn by p.draw()
     p.point(x, y, {label, color, drag: 'x'|'y'|'xy', snap, onDrag(x, y), r})  -> handle with .x .y .set(x, y)
     p.vline(x, {label, color, dash}), p.hline(y, {...}), p.area(f, g, {color}), p.text(x, y, s, {color, anchor})
     p.draw(fn)  fn(p) runs on every redraw (theme change, resize, or p.draw()) so everything follows the theme
     p.ghost()  keeps a faint copy of the current curves, so a change stays visible */
  zb.plot = function(el, o){
    o = o || {}; var NS = 'http://www.w3.org/2000/svg', pad = {l: 46, r: 14, t: 14, b: 40};
    var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'zb-plot'); el.appendChild(svg);
    var W = 600, H = o.height || 340, X = o.x || [0, 10], Y = o.y || [0, 10], user = null, ghosts = [], stat = [], dyn = [], items = [], inDraw = false;
    var add = function(it){ (inDraw ? dyn : stat).push(it); return it; };
    var sx = function(x){ return pad.l + (x - X[0]) / (X[1] - X[0]) * (W - pad.l - pad.r); };
    var sy = function(y){ return H - pad.b - (y - Y[0]) / (Y[1] - Y[0]) * (H - pad.t - pad.b); };
    var ix = function(px){ return X[0] + (px - pad.l) / (W - pad.l - pad.r) * (X[1] - X[0]); };
    var iy = function(py){ return Y[0] + (H - pad.b - py) / (H - pad.t - pad.b) * (Y[1] - Y[0]); };
    var mk = function(tag, a, parent){ var n = document.createElementNS(NS, tag); for (var k in a) n.setAttribute(k, a[k]); (parent || svg).appendChild(n); return n; };
    var nice = function(lo, hi){ var r = (hi - lo) / 6, p = Math.pow(10, Math.floor(Math.log10(r))), m = r / p; return (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p; };
    var path = function(f){ var d = '', n = 220, pen = false; for (var i = 0; i <= n; i++) { var x = X[0] + (X[1] - X[0]) * i / n, y = f(x); if (!isFinite(y)) { pen = false; continue; } y = Math.max(Y[0] - (Y[1] - Y[0]), Math.min(Y[1] + (Y[1] - Y[0]), y)); d += (pen ? 'L' : 'M') + sx(x).toFixed(1) + ' ' + sy(y).toFixed(1); pen = true; } return d; };
    var p = {svg: svg, sx: sx, sy: sy};
    p.curve = function(f, a){ add({k: 'curve', f: f, a: a || {}}); return p; };
    p.area = function(f, g, a){ add({k: 'area', f: f, g: g, a: a || {}}); return p; };
    p.vline = function(x, a){ add({k: 'v', x: x, a: a || {}}); return p; };
    p.hline = function(y, a){ add({k: 'h', y: y, a: a || {}}); return p; };
    p.text = function(x, y, s, a){ add({k: 't', x: x, y: y, s: s, a: a || {}}); return p; };
    p.point = function(x, y, a){ a = a || {}; var h = {k: 'pt', x: x, y: y, a: a, set: function(nx, ny){ h.x = nx; h.y = ny; render(); }}; add(h); return h; };
    p.ghost = function(){ ghosts = stat.concat(dyn).filter(function(i){ return i.k === 'curve'; }).map(function(i){ return path(i.f); }).slice(-4); render(); return p; };
    p.clear = function(){ stat = []; ghosts = []; return p; };
    p.draw = function(fn){ if (fn) user = fn; render(); return p; };
    function col(a, i){ return a.color ? (/^\d$/.test(a.color) ? zb.color(+a.color) : a.color) : zb.color(i); }
    function render(){
      var t = zb.theme; if (!t.bg) return;
      W = Math.max(280, el.clientWidth || 600); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('height', H);
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      dyn = []; if (user) { inDraw = true; try { user(p); } catch(e) { console.error(e); } inDraw = false; } items = stat.concat(dyn);
      var gx = nice(X[0], X[1]), gy = nice(Y[0], Y[1]), g = mk('g', {class: 'zb-grid'});
      if (o.grid !== false) {
        for (var x = Math.ceil(X[0] / gx) * gx; x <= X[1] + 1e-9; x += gx) { mk('line', {x1: sx(x), x2: sx(x), y1: sy(Y[0]), y2: sy(Y[1])}, g); mk('text', {x: sx(x), y: H - pad.b + 16, 'text-anchor': 'middle', class: 'zb-tick'}, g).textContent = fmt(x); }
        for (var y = Math.ceil(Y[0] / gy) * gy; y <= Y[1] + 1e-9; y += gy) { mk('line', {x1: sx(X[0]), x2: sx(X[1]), y1: sy(y), y2: sy(y)}, g); mk('text', {x: pad.l - 7, y: sy(y) + 4, 'text-anchor': 'end', class: 'zb-tick'}, g).textContent = fmt(y); }
      }
      mk('line', {x1: sx(X[0]), x2: sx(X[1]), y1: sy(Math.max(Y[0], 0)), y2: sy(Math.max(Y[0], 0)), class: 'zb-axis'});
      mk('line', {x1: sx(Math.max(X[0], 0)), x2: sx(Math.max(X[0], 0)), y1: sy(Y[0]), y2: sy(Y[1]), class: 'zb-axis'});
      if (o.xLabel) mk('text', {x: W - pad.r, y: H - 6, 'text-anchor': 'end', class: 'zb-axlab'}).textContent = o.xLabel;
      if (o.yLabel) mk('text', {x: sx(X[0]) + 8, y: pad.t + 12, class: 'zb-axlab'}).textContent = o.yLabel;
      ghosts.forEach(function(d){ mk('path', {d: d, class: 'zb-ghost'}); });
      var ci = 0;
      items.forEach(function(i){ var a = i.a, c;
        if (i.k === 'area') { var d = path(i.f), back = ''; for (var k = 220; k >= 0; k--) { var xx = X[0] + (X[1] - X[0]) * k / 220, yy = i.g(xx); if (isFinite(yy)) back += 'L' + sx(xx).toFixed(1) + ' ' + sy(yy).toFixed(1); } mk('path', {d: d + back + 'Z', fill: a.color || t.hl, stroke: 'none', opacity: a.opacity || .5}); }
        if (i.k === 'curve') { c = col(a, ci++); mk('path', {d: path(i.f), stroke: c, 'stroke-width': a.width || 2.6, fill: 'none', 'stroke-dasharray': a.dash ? '7 6' : '', 'stroke-linecap': 'round', class: 'zb-curve'});
          if (a.label) { var lx = a.labelAt != null ? a.labelAt : X[1] - (X[1] - X[0]) * .04, ly = i.f(lx); if (isFinite(ly)) mk('text', {x: sx(lx), y: sy(ly) - 8, 'text-anchor': 'end', fill: c, class: 'zb-clab'}).textContent = a.label; } }
        if (i.k === 'v') { mk('line', {x1: sx(i.x), x2: sx(i.x), y1: sy(Y[0]), y2: sy(Y[1]), stroke: a.color || t.muted, 'stroke-dasharray': a.dash === false ? '' : '4 5'}); if (a.label) mk('text', {x: sx(i.x) + 5, y: pad.t + 12, class: 'zb-axlab'}).textContent = a.label; }
        if (i.k === 'h') { mk('line', {x1: sx(X[0]), x2: sx(X[1]), y1: sy(i.y), y2: sy(i.y), stroke: a.color || t.muted, 'stroke-dasharray': a.dash === false ? '' : '4 5'}); if (a.label) mk('text', {x: sx(X[1]) - 4, y: sy(i.y) - 6, 'text-anchor': 'end', class: 'zb-axlab'}).textContent = a.label; }
        if (i.k === 't') mk('text', {x: sx(i.x), y: sy(i.y), 'text-anchor': a.anchor || 'middle', fill: a.color || t.text, class: 'zb-clab'}).textContent = i.s;
      });
      items.filter(function(i){ return i.k === 'pt'; }).forEach(function(h){ var a = h.a, c = a.color ? col(a, 0) : t.acc;
        if (a.guides) { mk('line', {x1: sx(h.x), x2: sx(h.x), y1: sy(h.y), y2: sy(Math.max(Y[0], 0)), class: 'zb-guide'}); mk('line', {x1: sx(h.x), x2: sx(Math.max(X[0], 0)), y1: sy(h.y), y2: sy(h.y), class: 'zb-guide'}); }
        if (a.drag) mk('circle', {cx: sx(h.x), cy: sy(h.y), r: (a.r || 6) + 9, fill: c, opacity: .16, class: 'zb-halo'});
        var dot = mk('circle', {cx: sx(h.x), cy: sy(h.y), r: a.r || 6, fill: c, stroke: t.card, 'stroke-width': 2, class: a.drag ? 'zb-drag' : ''});
        if (a.label) mk('text', {x: sx(h.x) + 10, y: sy(h.y) - 10, class: 'zb-plab'}).textContent = typeof a.label === 'function' ? a.label(h.x, h.y) : a.label;
        if (a.drag) dot.addEventListener('pointerdown', function(e){ e.preventDefault(); dot.setPointerCapture(e.pointerId); dragging = h; });
      });
    }
    var dragging = null;
    svg.addEventListener('pointermove', function(e){ if (!dragging) return; var r = svg.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width, py = (e.clientY - r.top) * H / r.height, a = dragging.a;
      var nx = a.drag === 'y' ? dragging.x : Math.max(X[0], Math.min(X[1], ix(px))), ny = a.drag === 'x' ? dragging.y : Math.max(Y[0], Math.min(Y[1], iy(py)));
      if (a.snap) { nx = Math.round(nx / a.snap) * a.snap; if (a.drag !== 'x') ny = Math.round(ny / a.snap) * a.snap; }
      if (a.onDrag) { var r2 = a.onDrag(nx, ny); if (r2) { nx = r2[0]; ny = r2[1]; } }
      dragging.x = nx; dragging.y = ny; render(); });
    window.addEventListener('pointerup', function(){ if (dragging && dragging.a.onDrop) dragging.a.onDrop(dragging.x, dragging.y); dragging = null; });
    zb.onTheme(render); window.addEventListener('resize', render);
    return p;
  };
})();
