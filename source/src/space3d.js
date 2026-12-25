/* zb.scene3d(el, spec): 3D scenes from plain data, drawn with three.js inside the sandboxed interactive frame.
   z points up, like in a maths book. Every number in a scene can be an expression of the sliders ("2*a", "cos(k)") and of t, the seconds
   since it started playing. Documented in MODULE_FORMAT.md ("3D scenes"). Keep this file free of the closing script tag. */
(function(){
  var FN = {sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, atan2: Math.atan2, sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, log: Math.log, ln: Math.log, exp: Math.exp, min: Math.min, max: Math.max, pow: Math.pow,
    floor: Math.floor, ceil: Math.ceil, round: Math.round, sign: Math.sign, hypot: Math.hypot, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, deg: function(x){ return x * 180 / Math.PI; }, rad: function(x){ return x * Math.PI / 180; }, PI: Math.PI, pi: Math.PI, E: Math.E};
  var CPK = {H: ['#f2f2f2', .31], C: ['#4a4a4a', .5], N: ['#3b62ff', .48], O: ['#ff3b30', .46], F: ['#7ee07e', .42], Cl: ['#3fd13f', .6], Br: ['#a5402d', .66], I: ['#8a2be2', .74], S: ['#ffd633', .6], P: ['#ff9130', .62], Na: ['#ab5cf2', .7], K: ['#8f40d4', .8], Mg: ['#57d357', .66], Ca: ['#46c946', .76], Fe: ['#e06633', .66], Cu: ['#c88033', .66], Zn: ['#8a8fb8', .66], B: ['#ffb5b5', .5], Si: ['#d9b48f', .6], Al: ['#bfa6a6', .64], He: ['#c9ffff', .4]};
  function compile(src, names){
    if (typeof src === 'number') return function(){ return src; };
    var s = String(src).replace(/\^/g, '**'), toks = s.match(/[A-Za-z_]\w*|(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|\*\*|[-+*\/%(),<>=?:!&|]|\s+/g) || [];
    if (!s.trim() || toks.join('') !== s) throw new Error('"' + src + '" is not a formula this scene understands');
    var body = toks.map(function(t){
      if (!/^[A-Za-z_]/.test(t)) return t;
      var i = names.indexOf(t); if (i >= 0) return 'V[' + i + ']';
      if (Object.prototype.hasOwnProperty.call(FN, t)) return 'F.' + t;
      throw new Error('"' + t + '" in "' + src + '" is not a slider here'); }).join('').replace(/(^|[(,?:<>=!&|])(\s*)-\s*(V\[\d+\]|F\.\w+|[\d.]+)\s*\*\*/g, '$1$2-1*$3**');   // -x^2 means -(x^2)
    var f; try { f = new Function('V', 'F', '"use strict";return (' + body + ');'); } catch(e) { throw new Error('"' + src + '" is not a finished formula'); }
    return function(V){ return +f(V, FN); };
  }
  var num = function(v, dp){ v = Number(v); if (!isFinite(v)) return 'undefined'; var s = v.toFixed(dp == null ? 2 : dp); if (dp == null) s = s.replace(/\.?0+$/, ''); return s === '-0' ? '0' : s; };
  // "angle = {deg(a)}°" -> function
  function template(s, C){ var parts = String(s == null ? '' : s).split(/\{([^{}]+)\}/).map(function(p, i){ return i % 2 ? C(p) : p; }); return function(V){ return parts.map(function(p){ return typeof p === 'function' ? num(p(V)) : p; }).join(''); }; }

  zb.scene3d = function(el, spec){
    spec = spec || {}; var T = window.THREE, host = zb.el('div', {class: 's3'}), view = zb.el('div', {class: 's3v'}), labels = zb.el('div', {class: 's3l', 'aria-hidden': 'true'}), side = zb.el('div', {class: 's3c'}), err = zb.el('div', {class: 's3e', role: 'alert'});
    if (!document.getElementById('s3css')) document.head.appendChild(zb.el('style', {id: 's3css', text:
      '.s3{height:100%;min-height:240px;display:flex;flex-direction:column;background:var(--card);color:var(--text);font:14px/1.45 var(--font)}.s3v{position:relative;flex:1;min-height:0;overflow:hidden}.s3v canvas{display:block;outline-offset:-3px;cursor:grab}.s3v canvas:active{cursor:grabbing}.s3v canvas:focus-visible{outline:2px solid var(--acc)}' +
      '.s3l{position:absolute;inset:0;pointer-events:none;overflow:hidden}.s3l span{position:absolute;left:0;top:0;white-space:nowrap;font:700 13px/1 var(--font);color:var(--strong);text-shadow:0 0 3px var(--card),0 0 3px var(--card),0 0 5px var(--card)}.s3l .ax{color:var(--muted);font:700 13px/1 var(--mono)}.s3l .tk{color:var(--dim);font:500 12px/1 var(--mono)}' +
      '.s3b{position:absolute;right:8px;top:8px;display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end}.s3b button{font:600 12px var(--font);min-width:30px;padding:5px 9px;color:var(--text);background:var(--card2);border:1px solid var(--line2);border-radius:calc(var(--r)*.6);cursor:pointer}.s3b button:hover{border-color:var(--acc)}.s3b button.on{background:var(--hl);border-color:var(--acc)}' +
      '.s3m{padding:10px 14px 0;font-weight:600}.s3c{padding:8px 14px 12px;display:flex;flex-direction:column;gap:4px}.s3c:empty{display:none}.s3r{display:flex;flex-wrap:wrap;gap:6px 18px;margin-top:4px}.s3r div{font-size:13px;color:var(--muted)}.s3r b{font:700 15px var(--mono);color:var(--strong);margin-left:6px;font-variant-numeric:tabular-nums}.s3g{font-weight:600;color:var(--ok)}.s3e{padding:12px 14px;color:var(--bad);font-weight:600}.s3e:empty{display:none}'}));
    el.appendChild(host); if (spec.mission) host.appendChild(zb.el('div', {class: 's3m', text: spec.mission})); host.appendChild(err); host.appendChild(view); host.appendChild(side);
    var oops = function(m){ err.textContent = m; };
    var ren; try { ren = new T.WebGLRenderer({antialias: true, alpha: true}); } catch(e) { view.style.display = 'none'; oops('This device can\'t draw 3D right now. Try another browser, or turn on graphics acceleration in its settings.'); return {set: function(){}, get: function(){}}; }
    ren.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); view.appendChild(ren.domElement); view.appendChild(labels);
    ren.domElement.tabIndex = 0; ren.domElement.setAttribute('role', 'img'); ren.domElement.setAttribute('aria-label', (spec.alt || spec.title || '3D scene') + '. Drag to turn it, or use the arrow keys. Plus and minus zoom.');

    /* the box everything sits in */
    var R = spec.range == null ? 5 : spec.range, rg = function(k){ var r = typeof R === 'number' ? [-R, R] : R[k] || R.x || [-5, 5]; r = [+r[0], +r[1]]; return r[0] < r[1] ? r : [-5, 5]; }, X = rg('x'), Y = rg('y'), Z = rg('z');
    var span = Math.max(X[1] - X[0], Y[1] - Y[0], Z[1] - Z[0]), mid = new T.Vector3((X[0] + X[1]) / 2, (Y[0] + Y[1]) / 2, (Z[0] + Z[1]) / 2), U = span / 10;   // U: one "unit" of drawing thickness
    var scene = new T.Scene(), cam = new T.PerspectiveCamera(38, 1, span / 100, span * 30); cam.up.set(0, 0, 1);
    var ctl = new T.OrbitControls(cam, ren.domElement); ctl.target.copy(mid); ctl.enableDamping = false; ctl.enableZoom = false; ctl.enablePan = false; ctl.minDistance = span * .4; ctl.maxDistance = span * 8;
    scene.add(new T.AmbientLight(0xffffff, 1.7)); var sun = new T.DirectionalLight(0xffffff, 2.1); scene.add(sun); scene.add(sun.target);
    var fit = 1, look = function(az, elv, zoom){ var d = span * 1.95 / (zoom || 1) * fit, a = az * Math.PI / 180, e = Math.max(-89.9, Math.min(89.9, elv)) * Math.PI / 180; cam.position.set(mid.x + d * Math.cos(e) * Math.cos(a), mid.y + d * Math.cos(e) * Math.sin(a), mid.z + d * Math.sin(e)); ctl.update(); draw(); };
    var C0 = Array.isArray(spec.camera) ? spec.camera : [35, 24, 1];

    /* sliders */
    var P = (Array.isArray(spec.params) ? spec.params : []).slice(0, 6), names = P.map(function(p){ return String(p.id); }).concat('t'), V = P.map(function(p){ return +(p.value != null ? p.value : p.min); }).concat(0);
    var C = function(x, extra){ return compile(x, extra ? names.concat(extra) : names); };
    var vec = function(a, extra){ if (!Array.isArray(a) || a.length < 3) throw new Error('a position needs three numbers, like [1, 2, 3]'); var f = a.slice(0, 3).map(function(x){ return C(x, extra); }); return function(W){ return new T.Vector3(f[0](W), f[1](W), f[2](W)); }; };

    /* pieces that sit in the scene: each has up(V) that puts it in place again */
    var parts = [], tags = [], frame = new T.Group(), body = new T.Group(); scene.add(frame); scene.add(body); var ci = 0;
    var colour = function(o){ var c = o.color, i = ci; if (c == null) ci++; return function(){ var t = zb.theme, s = c == null ? zb.color(i) : /^\d$/.test(c) ? zb.color(+c) : t[String(c)] && /^(ok|bad|warn|acc|text|muted|strong)$/.test(c) ? t[c] : String(c); var k = new T.Color(); try { k.setStyle(s); } catch(e) {} return k; }; };
    var solid = function(o, extra){ var m = new T.MeshStandardMaterial(Object.assign({roughness: .55, metalness: .05, side: T.DoubleSide}, extra || {})); if (o.opacity != null || (extra && extra.opacity)) { m.transparent = true; m.opacity = o.opacity != null ? Math.max(0, Math.min(1, +o.opacity)) : extra.opacity; m.depthWrite = m.opacity > .95; } return m; };
    var tag = function(cls, text, at, col){ var s = zb.el('span', {class: cls || ''}); labels.appendChild(s); var g = {el: s, at: at || new T.Vector3(), text: text || '', col: col}; s.textContent = g.text; tags.push(g); return g; };
    var UP = new T.Vector3(0, 1, 0);
    var rod = function(mesh, a, b, r){ var d = b.clone().sub(a), l = d.length(); mesh.visible = l > 1e-9; if (!mesh.visible) return; mesh.position.copy(a).addScaledVector(d, .5); mesh.quaternion.setFromUnitVectors(UP, d.divideScalar(l)); mesh.scale.set(r, l, r); };
    var CYL = new T.CylinderGeometry(1, 1, 1, 20), CONE = new T.ConeGeometry(1, 1, 24), BALL = new T.SphereGeometry(1, 36, 24);
    var arrow = function(mat, thick){ var g = new T.Group(), a = new T.Mesh(CYL, mat), h = new T.Mesh(CONE, mat); g.add(a); g.add(h); g.put = function(p, q){ var d = q.clone().sub(p), l = d.length(); g.visible = l > 1e-9; if (!g.visible) return; var hl = Math.min(.42 * U * thick * 1.3, l * .45), neck = q.clone().addScaledVector(d, -hl / l); rod(a, p, neck, .055 * U * thick); rod(h, neck, q, .15 * U * thick); }; return g; };
    var mesh2 = function(nu, nv){   // a grid of points that can move
      var g = new T.BufferGeometry(), pos = new Float32Array((nu + 1) * (nv + 1) * 3), ix = []; for (var i = 0; i < nu; i++) for (var j = 0; j < nv; j++) { var a = i * (nv + 1) + j, b = a + nv + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
      g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.full = ix; g.setIndex(ix); return g; };
    var wires = function(nu, nv, every){ var ix = []; for (var i = 0; i <= nu; i++) for (var j = 0; j <= nv; j++) { var a = i * (nv + 1) + j; if (i < nu && j % every === 0) ix.push(a, a + nv + 1); if (j < nv && i % every === 0) ix.push(a, a + 1); } return ix; };
    var tidy = function(g){ var p = g.attributes.position.array, n = p.length / 3, bad = false, ok = new Uint8Array(n); for (var i = 0; i < n; i++) { ok[i] = isFinite(p[i * 3]) && isFinite(p[i * 3 + 1]) && isFinite(p[i * 3 + 2]) ? 1 : 0; if (!ok[i]) { bad = true; p[i * 3] = p[i * 3 + 1] = p[i * 3 + 2] = 0; } }   // holes where the formula has no value
      if (g.full) { var src = g.full; g.setIndex(bad ? src.filter(function(_, k){ var q = k - k % 3; return ok[src[q]] && ok[src[q + 1]] && ok[src[q + 2]]; }) : src); } g.attributes.position.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere(); };
    var clip = [new T.Plane(new T.Vector3(0, 0, 1), -Z[0] + span * 1e-3), new T.Plane(new T.Vector3(0, 0, -1), Z[1] + span * 1e-3)]; ren.localClippingEnabled = true;
    function sheet(o, at, nu, nv, col){   // at(W, i/nu, j/nv) -> point
      var g = mesh2(nu, nv), m = solid(o, {opacity: .82}), me = new T.Mesh(g, m); m.clippingPlanes = o.clip === false ? null : clip; body.add(me); var lg = new T.BufferGeometry(); lg.setAttribute('position', g.attributes.position); lg.setIndex(wires(nu, nv, 4));
      var lm = new T.LineBasicMaterial({transparent: true, opacity: .38, clippingPlanes: m.clippingPlanes}), li = new T.LineSegments(lg, lm); if (o.wire !== false) body.add(li);
      return function(W){ var p = g.attributes.position.array, k = 0; for (var i = 0; i <= nu; i++) for (var j = 0; j <= nv; j++) { var q = at(W, i / nu, j / nv); p[k++] = q[0]; p[k++] = q[1]; p[k++] = q[2]; } tidy(g); lg.computeBoundingSphere(); var c = col(); m.color.copy(c); lm.color.set(zb.theme.dark ? '#ffffff' : '#000000').lerp(c, .55); };
    }
    var MAKE = {
      vector: function(o){ var a = vec(o.from || [0, 0, 0]), b = vec(o.to), col = colour(o), m = solid(o), g = arrow(m, +o.thick || 1), tx = template(o.label, C), l = o.label ? tag('', '', null, col) : null; body.add(g); var cp = null;
        if (o.components) { cp = [0, 1, 2].map(function(){ var x = new T.Mesh(CYL, solid({opacity: .55})); body.add(x); return x; }); }
        return function(W){ var p = a(W), q = b(W); m.color.copy(col()); g.put(p, q); if (l) { l.at.copy(p).lerp(q, 1).add(q.clone().sub(p).setLength(.35 * U)); l.text = tx(W); }
          if (cp) { var c1 = new T.Vector3(q.x, p.y, p.z), c2 = new T.Vector3(q.x, q.y, p.z), S = [p, c1, c2, q]; cp.forEach(function(x, i){ x.material.color.copy(m.color); rod(x, S[i], S[i + 1], .022 * U); }); } }; },
      point: function(o){ var a = vec(o.at), col = colour(o), m = solid(o), s = new T.Mesh(BALL, m), tx = template(o.label, C), l = o.label ? tag('', '', null, col) : null; body.add(s); s.scale.setScalar((+o.size || 1) * .13 * U);
        return function(W){ s.position.copy(a(W)); m.color.copy(col()); if (l) { l.at.copy(s.position); l.dy = -16; l.text = tx(W); } }; },
      line: function(o){ var a = vec(o.through || o.from), dir = o.dir ? vec(o.dir) : null, b = dir ? null : vec(o.to), col = colour(o), m = solid(o), n = o.dash ? 24 : 1, S = [], tx = template(o.label, C), l = o.label ? tag('', '', null, col) : null; for (var i = 0; i < n; i++) { var x = new T.Mesh(CYL, m); body.add(x); S.push(x); }
        return function(W){ var p = a(W), q; if (dir) { var d = dir(W); if (d.length() < 1e-9) d.set(1, 0, 0); d.setLength(span * .75); q = p.clone().add(d); p = p.clone().sub(d); } else q = b(W); m.color.copy(col()); S.forEach(function(x, i){ rod(x, p.clone().lerp(q, i / n), p.clone().lerp(q, (i + (o.dash ? .55 : 1)) / n), (+o.thick || 1) * .032 * U); }); if (l) { l.at.copy(p).lerp(q, dir ? .8 : .5); l.dy = -12; l.text = tx(W); } }; },
      plane: function(o){ var col = colour(o), at, N = o.normal ? vec(o.normal) : null, th = o.through ? vec(o.through) : null, dd = o.d != null ? C(o.d) : null, u = o.u ? vec(o.u) : null, v = o.v ? vec(o.v) : null, base, a, b, half = span * .5, tx = template(o.label, C), l = o.label ? tag('', '', null, col) : null;
        if (!N && !(u && v)) throw new Error('a plane needs "normal" (with "through" or "d"), or "u" and "v"');
        var f = sheet(Object.assign({opacity: .45, clip: false}, o), function(W, i, j){ var s = (i * 2 - 1) * half, t = (j * 2 - 1) * half; return [base.x + a.x * s + b.x * t, base.y + a.y * s + b.y * t, base.z + a.z * s + b.z * t]; }, 12, 12, col);
        return function(W){ var n = N ? N(W) : u(W).cross(v(W)); if (n.length() < 1e-9) n = new T.Vector3(0, 0, 1); base = th ? th(W) : dd ? n.clone().multiplyScalar(dd(W) / n.lengthSq()) : new T.Vector3(); n.normalize(); var c = mid.clone().sub(base); base = base.add(c.sub(n.clone().multiplyScalar(c.dot(n)))); a = Math.abs(n.z) > .95 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 0, 1).cross(n); a.sub(n.clone().multiplyScalar(a.dot(n))).normalize(); b = n.clone().cross(a); f(W); if (l) { l.at.copy(base).addScaledVector(a, half * .8).addScaledVector(b, half * .8); l.text = tx(W); } }; },
      surface: function(o){ var col = colour(o), n = Math.max(8, Math.min(120, Math.round(+o.detail || 56))); n -= n % 4;
        if (o.x != null && o.y != null) { var f = [o.x, o.y, o.z].map(function(e){ return C(e, ['u', 'v']); }), r = [].concat(o.u || [0, '2*PI'], o.v || [0, '2*PI']).map(function(e){ return C(e); }); return sheet(o, function(W, i, j){ var L = W.concat(r[0](W) + (r[1](W) - r[0](W)) * i, r[2](W) + (r[3](W) - r[2](W)) * j); return [f[0](L), f[1](L), f[2](L)]; }, n, n, col); }
        var z = C(o.z, ['x', 'y']), dx = o.over && o.over.x || X, dy = o.over && o.over.y || Y; return sheet(o, function(W, i, j){ var x = +dx[0] + (dx[1] - dx[0]) * i, y = +dy[0] + (dy[1] - dy[0]) * j; return [x, y, z(W.concat(x, y))]; }, n, n, col); },
      curve: function(o){ var f = [o.x, o.y, o.z].map(function(e){ return C(e, ['s']); }), a = C(o.from != null ? o.from : 0), b = C(o.to != null ? o.to : '2*PI'), col = colour(o), m = solid(o), me = new T.Mesh(new T.BufferGeometry(), m), n = Math.max(20, Math.min(600, +o.detail || 160)), tx = template(o.label, C), l = o.label ? tag('', '', null, col) : null; body.add(me);
        return function(W){ var pts = [], lo = a(W), hi = b(W); for (var i = 0; i <= n; i++) { var L = W.concat(lo + (hi - lo) * i / n), p = new T.Vector3(f[0](L), f[1](L), f[2](L)); if (isFinite(p.x + p.y + p.z) && (!pts.length || p.distanceTo(pts[pts.length - 1]) > span * 1e-5)) pts.push(p); } me.geometry.dispose(); me.visible = pts.length > 1; if (me.visible) me.geometry = new T.TubeGeometry(new T.CatmullRomCurve3(pts), n, (+o.thick || 1) * .045 * U, 8); m.color.copy(col()); if (l && pts.length) { l.at.copy(pts[pts.length - 1]); l.dy = -14; l.text = tx(W); } }; },
      sphere: function(o){ var a = vec(o.at || [0, 0, 0]), r = C(o.r != null ? o.r : 1), col = colour(o), m = solid(o), s = new T.Mesh(BALL, m), tx = template(o.label, C), l = o.label ? tag('', '', null, col) : null; body.add(s); return function(W){ s.position.copy(a(W)); var k = Math.abs(r(W)) || 1e-6; s.scale.setScalar(k); m.color.copy(col()); if (l) { l.at.copy(s.position); l.at.z += k + .3 * U; l.text = tx(W); } }; },
      box: function(o){ var a = vec(o.at || [0, 0, 0]), z = vec(o.size || [1, 1, 1]), col = colour(o), m = solid(o), g = new T.BoxGeometry(1, 1, 1), s = new T.Mesh(g, m), lm = new T.LineBasicMaterial(), e = new T.LineSegments(new T.EdgesGeometry(g), lm), tx = template(o.label, C), l = o.label ? tag('', '', null, col) : null; s.add(e); body.add(s); return function(W){ var d = z(W); s.position.copy(a(W)); s.scale.set(Math.abs(d.x) || 1e-6, Math.abs(d.y) || 1e-6, Math.abs(d.z) || 1e-6); m.color.copy(col()); lm.color.set(zb.theme.strong); if (l) { l.at.copy(s.position); l.at.z += Math.abs(d.z) / 2 + .3 * U; l.text = tx(W); } }; },
      cylinder: function(o, cone){ var a = vec(o.from || [0, 0, 0]), b = vec(o.to || [0, 0, 2]), r = C(o.r != null ? o.r : 1), col = colour(o), m = solid(o), s = new T.Mesh(cone === true ? new T.ConeGeometry(1, 1, 48) : new T.CylinderGeometry(1, 1, 1, 48), m), tx = template(o.label, C), l = o.label ? tag('', '', null, col) : null; body.add(s); return function(W){ var p = a(W), q = b(W); rod(s, p, q, Math.abs(r(W)) || 1e-6); m.color.copy(col()); if (l) { l.at.copy(q); l.at.z += .3 * U; l.text = tx(W); } }; },
      cone: function(o){ return MAKE.cylinder(o, true); },
      polygon: function(o){ var ps = (o.points || []).slice(0, 60).map(function(p){ return vec(p); }), col = colour(o), m = solid(o, {opacity: .5}), g = new T.BufferGeometry(), me = new T.Mesh(g, m), lm = new T.LineBasicMaterial(), lg = new T.BufferGeometry(), tx = template(o.label, C), l = o.label ? tag('', '', null, col) : null; if (ps.length < 3) throw new Error('a polygon needs at least three points'); body.add(me); body.add(new T.LineLoop(lg, lm)); var ix = []; for (var i = 1; i < ps.length - 1; i++) ix.push(0, i, i + 1); g.setIndex(ix);
        return function(W){ var q = ps.map(function(f){ return f(W); }); g.setFromPoints(q); lg.setFromPoints(q); g.computeVertexNormals(); g.computeBoundingSphere(); lg.computeBoundingSphere(); var c = col(); m.color.copy(c); lm.color.copy(c); if (l) { l.at.set(0, 0, 0); q.forEach(function(p){ l.at.add(p); }); l.at.divideScalar(q.length); l.text = tx(W); } }; },
      angle: function(o){ var c = vec(o.at || [0, 0, 0]), a = vec(o.from), b = vec(o.to), r = +o.r || 1.2 * U, col = colour(o), m = solid(o), me = new T.Mesh(new T.BufferGeometry(), m), l = tag('', '', null, col), tx = o.label ? template(o.label, C) : null; body.add(me);
        return function(W){ var p = c(W), x = a(W).normalize(), y = b(W), th = x.angleTo(y), e = y.clone().sub(x.clone().multiplyScalar(y.dot(x))); me.geometry.dispose(); me.visible = th > 1e-3 && e.length() > 1e-9; l.hide = !me.visible; if (!me.visible) return; e.normalize(); var pt = function(k, R){ return p.clone().addScaledVector(x, Math.cos(k) * R).addScaledVector(e, Math.sin(k) * R); }, pts = []; for (var i = 0; i <= 24; i++) pts.push(pt(th * i / 24, r)); me.geometry = new T.TubeGeometry(new T.CatmullRomCurve3(pts), 32, .028 * U, 6); m.color.copy(col()); l.at.copy(pt(th / 2, r + .45 * U)); l.text = tx ? tx(W) : num(th * 180 / Math.PI, 0) + '°'; }; },
      text: function(o){ var a = vec(o.at), tx = template(o.text != null ? o.text : o.label, C), l = tag('', '', null, o.color == null ? null : colour(o)); return function(W){ l.at.copy(a(W)); l.text = tx(W); }; },
      field: function(o){ var f = [o.x, o.y, o.z].map(function(e){ return C(e, ['x', 'y', 'z']); }), n = Math.max(2, Math.min(7, Math.round(+o.n) || 5)), col = colour(o), m = solid(o), A = []; for (var i = 0; i < n * n * n; i++) { var g = arrow(m, .55); body.add(g); A.push(g); }
        return function(W){ var L = [], big = 0; for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) for (var k = 0; k < n; k++) { var p = new T.Vector3(X[0] + (X[1] - X[0]) * (i + .5) / n, Y[0] + (Y[1] - Y[0]) * (j + .5) / n, Z[0] + (Z[1] - Z[0]) * (k + .5) / n), S = W.concat(p.x, p.y, p.z), d = new T.Vector3(f[0](S), f[1](S), f[2](S)); if (!isFinite(d.x + d.y + d.z)) d.set(0, 0, 0); big = Math.max(big, d.length()); L.push([p, d]); } m.color.copy(col()); L.forEach(function(q, i){ var s = big ? span / n * .85 / big : 0; A[i].put(q[0], q[0].clone().addScaledVector(q[1], s)); }); }; },
      molecule: function(o){ var at = (o.atoms || []).slice(0, 200).map(function(a){ return {p: vec(a.at), el: String(a.el || 'C'), l: a.label}; }), B = (o.bonds || []).slice(0, 400), k = +o.scale || 1, M = [], bm = new T.MeshStandardMaterial({color: '#9a9a9a', roughness: .6}), bs = [], ls = [];
        at.forEach(function(a){ var c = CPK[a.el] || ['#ff66cc', .5], s = new T.Mesh(BALL, new T.MeshStandardMaterial({color: c[0], roughness: .4})); s.scale.setScalar(c[1] * k); body.add(s); M.push(s); ls.push(o.names === false ? null : tag('', a.l || a.el)); });
        B.forEach(function(b){ if (!at[b[0]] || !at[b[1]]) throw new Error('a bond points at an atom that is not in the list'); for (var i = 0, n = Math.max(1, Math.min(3, b[2] || 1)); i < n; i++) { var r = new T.Mesh(CYL, bm); body.add(r); bs.push([b[0], b[1], i - (n - 1) / 2, r]); } });
        return function(W){ var p = at.map(function(a){ return a.p(W); }); M.forEach(function(s, i){ s.position.copy(p[i]); if (ls[i]) { ls[i].at.copy(p[i]); ls[i].on = true; } }); bs.forEach(function(b){ var u = p[b[0]], v = p[b[1]], d = v.clone().sub(u), sh = new T.Vector3(0, 0, 1).cross(d); if (sh.length() < 1e-6) sh.set(1, 0, 0); sh.setLength(b[2] * .2 * k); rod(b[3], u.clone().add(sh), v.clone().add(sh), .07 * k); }); }; }
    };

    /* axes, floor grid and ticks */
    var step = (function(){ var r = span / 5, p = Math.pow(10, Math.floor(Math.log10(r))), m = r / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; })();
    function axes(){
      while (frame.children.length) { var x = frame.children[0]; frame.remove(x); if (x.geometry && x.geometry !== CYL && x.geometry !== CONE) x.geometry.dispose(); }
      var t = zb.theme, z0 = Z[0] <= 0 && Z[1] >= 0 ? 0 : Z[0], first = !axes.done; axes.done = true;
      if (spec.grid !== false) { var pts = [], q; for (q = Math.ceil(X[0] / step) * step; q <= X[1] + 1e-9; q += step) pts.push(new T.Vector3(q, Y[0], z0), new T.Vector3(q, Y[1], z0)); for (q = Math.ceil(Y[0] / step) * step; q <= Y[1] + 1e-9; q += step) pts.push(new T.Vector3(X[0], q, z0), new T.Vector3(X[1], q, z0)); frame.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({color: new T.Color(t.line2 || '#888'), transparent: true, opacity: .75}))); }
      if (spec.axes === false) return;
      var o = new T.Vector3(X[0] <= 0 && X[1] >= 0 ? 0 : X[0], Y[0] <= 0 && Y[1] >= 0 ? 0 : Y[0], z0), nm = Array.isArray(spec.axisLabels) ? spec.axisLabels : ['x', 'y', 'z'], mat = new T.MeshBasicMaterial({color: new T.Color(t.muted || '#888')});
      [['x', X], ['y', Y], ['z', Z]].forEach(function(a, i){ var p = o.clone(), q = o.clone(); p[a[0]] = a[1][0]; q[a[0]] = a[1][1] + .5 * U; var g = arrow(mat, .42); g.put(p, q); frame.add(g); if (!first) return; q[a[0]] += .4 * U; tag('ax', String(nm[i] == null ? a[0] : nm[i]), q.clone()); if (spec.ticks !== false) for (var k = Math.ceil(a[1][0] / step) * step; k <= a[1][1] + 1e-9; k += step) if (Math.abs(k) > 1e-9) { var w = o.clone(); w[a[0]] = k; var g2 = tag('tk', num(k, step < 1 ? undefined : 0), w); g2.dy = 9; } });
    }

    var read = (Array.isArray(spec.readouts) ? spec.readouts : []).slice(0, 8), goal = null, goalBox = null, hit = false;
    try {
      (Array.isArray(spec.objects) ? spec.objects : []).slice(0, 80).forEach(function(o, i){ if (!o || !Object.prototype.hasOwnProperty.call(MAKE, o.type)) throw new Error('object ' + (i + 1) + ': there is no "' + (o && o.type) + '"'); try { var show = o.show != null ? C(o.show) : null, k0 = body.children.length, t0 = tags.length, f = MAKE[o.type](o), mine = body.children.slice(k0), mt = tags.slice(t0); parts.push(function(W){ var v = !show || !!show(W); mine.forEach(function(m){ m.visible = v; }); mt.forEach(function(g){ g.off = !v; }); if (v) f(W); }); } catch(e) { throw new Error('object ' + (i + 1) + ' (' + o.type + '): ' + e.message); } });
      read = read.map(function(r){ var f = C(r.expr != null ? r.expr : r.value), b = zb.el('b'), d = zb.el('div', {text: r.label || ''}); d.appendChild(b); return {f: f, b: b, d: d, r: r}; });
      if (spec.goal && spec.goal.when != null) goal = C(spec.goal.when);
    } catch(e) { oops('This scene has a mistake in it. ' + e.message + '.'); }

    /* controls */
    var sl = P.map(function(p, i){ var s = zb.slider({label: String(p.label || p.id), min: +p.min, max: +p.max, step: +p.step || (p.max - p.min) / 100, value: V[i], unit: p.unit, dp: p.dp, parent: side, onInput: function(v){ V[i] = v; update(); }}); return s; });
    if (read.length && read[0].b) { var rr = zb.el('div', {class: 's3r'}); read.forEach(function(r){ rr.appendChild(r.d); }); side.appendChild(rr); }
    if (goal) { goalBox = zb.el('div', {class: 's3g', role: 'status'}); side.appendChild(goalBox); }
    var bar = zb.el('div', {class: 's3b'}), btn = function(t, title, f){ var b = zb.el('button', {type: 'button', title: title, 'aria-label': title, text: t, onclick: f}); bar.appendChild(b); return b; };
    var usesT = /\bt\b/.test(JSON.stringify([spec.objects, spec.readouts])), playing = false, spin = false, raf = 0, prev = 0, pb = null, calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (usesT) pb = btn('▶ Play', 'Play or pause', function(){ play(!playing); });
    var sb = btn('⟳', 'Turn it slowly', function(){ spin = !spin; sb.classList.toggle('on', spin); loop(); }); btn('Top', 'Look from above', function(){ look(-90, 89.9, 1); }); btn('Side', 'Look from the side', function(){ look(-90, 0, 1); }); btn('+', 'Zoom in', function(){ zoom(.8); }); btn('−', 'Zoom out', function(){ zoom(1.25); }); btn('↺', 'Back to the start', function(){ look(C0[0], C0[1], C0[2]); });
    view.appendChild(bar);
    function zoom(k){ var d = cam.position.clone().sub(ctl.target); d.setLength(Math.max(ctl.minDistance, Math.min(ctl.maxDistance, d.length() * k))); cam.position.copy(ctl.target).add(d); ctl.update(); draw(); }
    function play(on){ playing = on; if (pb) { pb.textContent = on ? '❚❚ Pause' : '▶ Play'; pb.classList.toggle('on', on); } loop(); }
    function loop(){ cancelAnimationFrame(raf); prev = 0; if (playing || spin) raf = requestAnimationFrame(tick); }
    function tick(now){ var dt = prev ? Math.min(.05, (now - prev) / 1000) : 0; prev = now; if (spin) { var d = cam.position.clone().sub(ctl.target).applyAxisAngle(new T.Vector3(0, 0, 1), dt * .5); cam.position.copy(ctl.target).add(d); ctl.update(); } if (playing) { V[P.length] += dt; update(); } else draw(); raf = requestAnimationFrame(tick); }
    ren.domElement.addEventListener('pointerdown', function(){ ctl.enableZoom = true; });   // the wheel scrolls the lesson until they've touched the scene
    view.addEventListener('mouseleave', function(){ ctl.enableZoom = false; });
    ren.domElement.addEventListener('keydown', function(e){ var K = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[e.key]; if (K) { e.preventDefault(); var s = new T.Spherical(), d = cam.position.clone().sub(ctl.target), y = new T.Vector3(d.x, d.z, -d.y); s.setFromVector3(y); s.theta += K[0] * .12; s.phi = Math.max(.01, Math.min(Math.PI - .01, s.phi + K[1] * .12)); y.setFromSpherical(s); cam.position.copy(ctl.target).add(new T.Vector3(y.x, -y.z, y.y)); ctl.update(); draw(); } if (e.key === '+' || e.key === '=') zoom(.8); if (e.key === '-') zoom(1.25); });
    ctl.addEventListener('change', function(){ draw(); });

    var W0 = 0, H0 = 0;
    function draw(){
      if (!W0) return; var d = cam.position.clone().sub(ctl.target); sun.target.position.copy(mid); sun.position.copy(mid).add(d).add(new T.Vector3(-d.y * .5, d.x * .5, span)); ren.render(scene, cam);
      var v = new T.Vector3(), used = []; tags.forEach(function(g){ if (g.last !== g.text) { g.el.textContent = g.last = g.text; g.w = 0; } if (g.off || g.hide || !g.text || !isFinite(g.at.x + g.at.y + g.at.z)) { g.el.style.display = 'none'; return; } v.copy(g.at).project(cam); if (v.z > 1) { g.el.style.display = 'none'; return; } g.el.style.display = '';
        if (!g.w) g.w = g.el.offsetWidth; var x = (v.x + 1) / 2 * W0, y = (1 - v.y) / 2 * H0 + (g.dy || 0); g.box = [x - g.w / 2, y - 7, x + g.w / 2, y + 7];
        g.el.style.transform = 'translate(-50%,-50%) translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)'; if (!g.el.className) used.push(g.box); if (g.col) g.el.style.color = '#' + g.col().lerp(new T.Color(zb.theme.strong || '#888'), .35).getHexString(); });
      tags.forEach(function(g){ if (g.el.className !== 'tk' || !g.box || g.el.style.display === 'none') return; var b = g.box, hitBox = used.some(function(u){ return b[0] < u[2] + 3 && b[2] > u[0] - 3 && b[1] < u[3] && b[3] > u[1]; }); if (hitBox) g.el.style.display = 'none'; else used.push(b); });   // numbers on the axes give way to labels
    }
    function update(){
      try { parts.forEach(function(f){ f(V); }); if (read.length && read[0].b) read.forEach(function(r){ r.b.textContent = num(r.f(V), r.r.dp) + (r.r.unit ? ' ' + r.r.unit : ''); }); } catch(e) { oops('This scene has a mistake in it. ' + e.message + '.'); }
      if (goal && ready) { var g = !!goal(V); if (g && !hit) { hit = true; zb.check(true); } goalBox.textContent = g ? String(spec.goal.say || 'That\'s it.') : ''; }
      draw();
    }
    var ready = false;
    function size(){ var w = view.clientWidth, h = view.clientHeight; if (!w || !h || (w === W0 && h === H0)) return; var first = !W0; W0 = w; H0 = h; ren.setSize(w, h); cam.aspect = w / h; var f = Math.max(1, 1.15 / cam.aspect); cam.updateProjectionMatrix(); if (first) { fit = f; look(C0[0], C0[1], C0[2]); } else { var d = cam.position.clone().sub(ctl.target).multiplyScalar(f / fit); fit = f; cam.position.copy(ctl.target).add(d); ctl.update(); draw(); } }
    new ResizeObserver(size).observe(view);
    zb.onTheme(function(){ axes(); update(); }); size(); update(); ready = true;
    if (spec.spin && !calm) { spin = true; sb.classList.add('on'); } if (usesT && spec.play !== false && !calm) play(true); else loop();
    var api = {set: function(id, v){ var i = names.indexOf(id); if (i >= 0 && i < P.length) sl[i].set(v); }, get: function(id){ return V[names.indexOf(id)]; }, look: look, play: play, scene: body, camera: cam, renderer: ren, draw: draw};
    (zb.scenes = zb.scenes || []).push(api); return api;
  };
})();
