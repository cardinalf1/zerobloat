/* What each line of the list means, and what to draw for it. ZL (lang.js) does the reading; this file decides between a curve, a slider,
   a table, a region… and writes the GeoGebra command. A few things GeoGebra has no command for come back as plain functions (path, region, contour),
   which view.js draws over the graph itself. */
const ZE = (() => {
  const {parse, norm, fn, ggb, NO, L, Undef, has, free, subst, isN, num, V, regress, show, tex, say} = ZL;
  const bad = m => { throw new ZL.Bad(m); };
  const lone = (a, n) => Array.isArray(a) && a[0] === 'var' && a[1] === n;
  /* names a line uses, before anything is put in */
  function names(a){ const s = new Set(); (function go(a, B){ if (!Array.isArray(a)) return; const t = a[0];
    if (t === 'var') { if (!B.includes(a[1])) s.add(a[1]); return; } if (t === 'app' || t === 'prime') { if (!B.includes(a[1])) s.add(a[1]); (a[t === 'app' ? 2 : 3] || []).forEach(x => go(x, B)); return; }
    if (t === 'sum' || t === 'prod' || t === 'int') { go(a[2], B); go(a[3], B); go(a[4], [...B, a[1]]); return; }
    if (t === 'for') { a[2].forEach(([n, l]) => go(l, B)); go(a[1], [...B, ...a[2].map(x => x[0])]); return; }
    if (t === 'd') { go(a[2], B); return; } if (t === 'dot') { go(a[1], B); (a[3] || []).forEach(x => go(x, B)); return; }
    a.forEach(x => Array.isArray(x) && go(x, B)); })(a, []); return s; }
  const G = (a, m) => { try { return ggb(a, m); } catch(e) { if (e === NO) return null; throw e; } };
  const RES = ['x', 'y', 'z', 'e', 'pi', 'tau', 'theta'];

  function compute(items, o){
    const three = !!o.three, sci = !!o.sci, defs = Object.create(null), R = new Map(), rows = [], twice = new Set(), used = new Set(); let regN = 0;
    ZL.sci = sci;
    const define = (n, d) => { if (defs[n]) twice.add(n); else defs[n] = d; };
    items.forEach(it => {
      const r = {id: it.id}; R.set(it.id, r); if (it.type === 'note' || it.type === 'folder') return;
      if (it.type === 'table') { r.cols = it.cols.map(c => { const q = {}; try { q.ast = c.latex ? parse(c.latex) : null; } catch(e) { q.err = e.message; } q.raw = c.vals; return q; });
        r.cols.forEach((q, i) => { if (!q.ast) return; if (q.ast[0] === 'var' && !RES.includes(q.ast[1])) { q.name = q.ast[1]; define(q.name, {col: q}); } }); rows.push({it, r, table: true}); return; }
      let a; try { a = parse(it.latex || ''); } catch(e) { r.err = e.message; return; }
      if (!a) { r.empty = true; return; }
      names(a).forEach(n => used.add(n + '|' + it.id)); rows.push({it, r, a});
    });
    const usedBy = n => [...used].some(k => k.startsWith(n + '|') && !k.startsWith(n + '|' + usedBy.not));
    rows.forEach(w => { const a = w.a; if (!a || a[0] !== 'cmp') return; const [l, r] = a[1];
      if (a[2].length === 1 && a[2][0] === '~') { w.reg = ++regN; return; }
      if (a[2].length !== 1 || a[2][0] !== '=') return;
      if (l[0] === 'app' && l[2].length && l[2].every(x => x[0] === 'var') && !RES.includes(l[1])) { w.def = l[1]; w.fn = l[2].map(x => x[1]); define(l[1], {fn: w.fn, ast: r}); return; }
      if (l[0] === 'var' && !RES.includes(l[1])) { usedBy.not = w.it.id; if (l[1] === 'r' && !three && (names(r).has('theta') || !usedBy('r'))) return; w.def = l[1]; define(l[1], {ast: r}); }
    });
    /* fits: every letter nobody has defined is what the fit has to find */
    rows.filter(w => w.reg).forEach(w => { w.ps = [...names(w.a)].filter(n => !defs[n] && !['e', 'pi', 'tau'].includes(n)); w.ps.forEach(n => defs[n] = {reg: w}); defs['e_' + w.reg] = defs['e_' + w.reg] || {reg: w, resid: true}; });
    const E = {deg: !!o.deg, free: new Set(three ? ['x', 'y', 'z'] : ['x', 'y']), get(n){ const d = defs[n]; if (!d) return null; if (twice.has(n)) bad(`${show(n)} is defined more than once.`);
      if (d.col && !d.val) d.val = column(d.col); if (d.reg && !d.val) { runReg(d.reg); if (!d.val) bad(d.reg.r.err || 'The fit didn\'t work.'); } return d; }};
    ['t', 'theta', 'u', 'v', 'r'].forEach(n => { if (!defs[n]) E.free.add(n); });
    const ans = {v: null}; if (sci) Object.defineProperty(defs, 'ans', {get: () => ans.v ? {val: ans.v} : null});
    function column(q){ if (q.list) return q.list; q.list = new L(q.raw.map(s => { s = String(s ?? '').trim(); if (!s) return num(NaN); try { const v = norm(parse(s), E); return isN(v) ? v : num(NaN); } catch(e) { return num(NaN); } })); let n = q.list.a.length; while (n && q.list.a[n - 1][1] !== q.list.a[n - 1][1]) n--; q.list = new L(q.list.a.slice(0, n)); return q.list; }
    function runReg(w){ if (w.done) return; if (w.busy) bad('This fit depends on itself.'); w.busy = true;
      const F = {...E, free: new Set([...E.free, ...w.ps]), get: n => w.ps.includes(n) ? null : E.get(n)};
      const l = norm(w.a[1][0], F), r = norm(w.a[1][1], F); w.done = true; if (!w.ps.length) bad('A fit needs a letter to find, like m or b.');
      const k = [...free(l), ...free(r)].find(n => !w.ps.includes(n)); if (k) bad(`Use a list from a table, like ${show(k)}₁, not ${show(k)}.`);
      const f = regress(l, r, w.ps); w.fit = f; w.ps.forEach(n => defs[n].val = num(f.params[n])); const e = defs['e_' + w.reg]; if (e && e.resid) e.val = new L(f.resid.map(num)); }
    const dom = (it, k, lo, hi) => { const d = it[k] || {}, v = (s, z) => { if (s === undefined || s === null || s === '') return z; try { const q = norm(parse(String(s)), E); return isN(q) && isFinite(q[1]) ? q[1] : z; } catch(e) { return z; } }; return [v(d.min, lo), v(d.max, hi)]; };
    const only = (a, ok) => { const u = [...free(a)].find(n => !ok.includes(n)); if (u) throw new Undef(u); };

    rows.forEach(w => { const {it, r, a} = w; r.draw = []; r.curves = [];
      try {
        if (w.table) return table(w);
        if (w.reg) return reg(w);
        const D = r.draw;
        if (w.def && !w.fn) { if (twice.has(w.def)) bad(`${show(w.def)} is defined more than once.`); const rhs = a[1][1], lit = rhs[0] === 'num' ? rhs[1] : rhs[0] === 'neg' && rhs[1][0] === 'num' ? -rhs[1][1] : null;
          if (lit !== null) { r.slider = {name: w.def, val: lit}; if (sci) ans.v = num(lit); return; }
          const v = E.get(w.def).val || norm(V(w.def), E); if (free(v).size) { only(v, ['t', 'u', 'v'].filter(n => E.free.has(n) && isPt(v))); } if (sci && isN(v)) ans.v = v; r.value = free(v).size ? null : v; shapes(v, w); return; }
        if (w.fn) { if (twice.has(w.def)) bad(`${show(w.def)} is defined more than once.`); const F = {...E, free: new Set([...E.free, ...w.fn])}, v = norm(a[1][1], F, Object.fromEntries(w.fn.map(n => [n, V(n)]))); each(v, x => only(x, [...w.fn, ...(x[0] === 'pt' ? ['t'] : [])]));
          if (sci) return; const main = w.fn[0];
          if (w.fn.length === 1) return each(v, x => x[0] === 'pt' ? shapes(subst(x, main, V('t')), w) : equation(V(three ? 'z' : 'y'), subst(x, main, V('x')), '=', w));
          if (three && w.fn.length === 2) return each(v, x => x[0] !== 'pt' && equation(V('z'), swap(x, w.fn), '=', w)); return; }
        if (a[0] === 'cmp') { if (sci) { const v = norm(a, E); if (isN(v)) { r.text = v[1] ? 'true' : 'false'; return; } bad('Equations are solved on the graph. Open the Graph tab.'); }
          const xs = a[1].map(x => norm(x, E)); r.eq = true;
          return zip(xs, ys => { if (ys.some(y => y[0] === 'pt' || y[0] === 'shape')) bad('Points can\'t go in an equation. Use .x or .y.');
            if (!three && ys.some(y => has(y, 'theta') || has(y, 'r'))) return polar(ys, a[2], w);
            ys.forEach(y => only(y, three ? ['x', 'y', 'z'] : ['x', 'y']));
            if (a[2].length === 1) equation(ys[0], ys[1], a[2][0], w); else region(ys, a[2], w); }); }
        const v = norm(a, E); if (sci && !isPt(v)) { each(v, x => only(x, [])); if (isN(v)) ans.v = v; r.value = v; return; }
        if (v instanceof L && !v.a.length) { r.value = v; return; }
        const f = v instanceof L ? v.a[0] : v;
        if (f[0] === 'pt' || f[0] === 'shape' || f[0] === 'dist') { r.value = a[0] === 'pt' || f[0] !== 'pt' || free(v).size ? null : v; return shapes(v, w); }
        if (!free(v).size) { r.value = v; if (v instanceof L && !three) r.listOnly = true; return; }
        each(v, x => { if (!three) { only(x, has(x, 'theta') ? ['theta'] : ['x']); has(x, 'theta') ? polar([V('r'), x], ['='], w) : equation(V('y'), x, '=', w); } else { only(x, ['x', 'y']); equation(V('z'), x, '=', w); } });
      } catch(e) {
        if (e instanceof Undef) { const all = a ? [...names(a)].filter(n => !defs[n] && !RES.includes(n) && !(w.fn || []).includes(n) && !(['t', 'u', 'v'].includes(n) && a[0] === 'pt') && !(n === 'r' && w.a[0] === 'cmp' && lone(w.a[1][0], 'r'))) : []; r.undef = [...new Set(all.length ? all : [e.name_])]; if (r.undef.some(n => ['x', 'y', 'z', 'theta'].includes(n)) || !r.undef.length) { r.undef = null; r.err = `${show(e.name_)} can't be used here.`; } }
        else if (e instanceof ZL.Bad) r.err = e.message; else { r.err = e instanceof RangeError ? 'This is too big to work out.' : 'I can\'t work this out.'; if (o.debug) console.log(it.latex, e); }
        r.draw = []; r.curves = [];
      }
    });
    function isPt(v){ const f = v instanceof L ? v.a[0] : v; return !!f && f[0] === 'pt'; }
    function each(v, f){ if (v instanceof L) { if (v.a.length > 200 && v.a[0] && v.a[0][0] !== 'pt') bad('That\'s more than 200 curves on one line.'); v.a.forEach(f); } else f(v); }
    function zip(xs, f){ const n = Math.min(...xs.map(x => x instanceof L ? x.a.length : Infinity)); if (n === Infinity) return f(xs); if (n > 200) bad('That\'s more than 200 curves on one line.'); for (let i = 0; i < n; i++) f(xs.map(x => x instanceof L ? x.a[i] : x)); }
    const swap = (x, [p, q]) => subst(subst(subst(subst(x, p, V('$1')), q, V('$2')), '$1', V('x')), '$2', V('y'));

    function equation(l, r, op, w){
      const D = w.r.draw, C = w.r.curves, up = three ? 'z' : 'y';
      if (op === '!=') bad('≠ can\'t be drawn.');
      if (op !== '=') return region([l, r], [op], w);
      if (!free(l).size && !free(r).size) { w.r.text = ZL.fn(['cmp', [l, r], ['=']], [])() ? 'true' : 'false'; return; }
      if (lone(r, up) && !lone(l, up)) [l, r] = [r, l];
      if (lone(l, up) && has(r, up) && r[0] === 'if' && r[1].length === 1 && !r[2] && !has(r[1][0][1], up)) r = ['if', [[subst(r[1][0][0], up, r[1][0][1]), r[1][0][1]]], null];   // y = x^2 {y > 1}
      if (lone(l, up) && !has(r, up)) {
        if (three) { const s = G(r); if (s === null) bad('That can\'t be drawn in 3D.'); D.push({t: 'surface', s: N => `${N}(x,y)=${s}`}); return; }
        const s = G(r), f = fn(r, ['x']); C.push({f}); D.push(s === null ? {t: 'path', path: t => [t, f(t)]} : {t: 'curve', s: N => `${N}(x)=${s}`, fb: {t: 'path', path: t => [t, f(t)]}}); return;
      }
      const s1 = G(l), s2 = G(r); if (three) { if (s1 === null || s2 === null) bad('That can\'t be drawn in 3D.'); D.push({t: 'surface', s: N => `${N}: ${s1}=${s2}`}); return; }
      const d = ['-', l, r], g = fn(d, ['x', 'y']); C.push({g}); const fb = {t: 'contour', g};
      D.push(s1 === null || s2 === null ? fb : {t: 'curve', s: N => `${N}: ${s1}=${s2}`, fb});
    }
    function region(ys, ops, w){
      if (ops.some(o => o === '=' || o === '~' || o === '!=')) bad('Use < and > here, or one = on its own.');
      if (!ys.some(y => free(y).size)) { w.r.text = ZL.fn(['cmp', ys, ops], [])() ? 'true' : 'false'; return; }
      const conds = []; ys = ys.map(y => { while (y[0] === 'if' && y[1].length === 1 && !y[2]) { conds.push(y[1][0][0]); y = y[1][0][1]; } return y; });
      if (three) { if (ops.length > 1) bad('Use one < or > at a time in 3D.'); const up = lone(ys[0], 'z') && !has(ys[1], 'z'), s1 = G(ys[0]), s2 = G(ys[1]); if (s1 === null || s2 === null) bad('That can\'t be drawn in 3D.'); w.r.note = 'Only the edge is drawn in 3D.'; w.r.draw.push({t: 'surface', faint: true, s: N => up ? `${N}(x,y)=${s2}` : `${N}: ${s1}=${s2}`}); return; }
      const all = ['cmp', ys, ops], test = fn(conds.reduce((s, c) => ['if', [[c, s]], num(0)], ['if', [[all, num(1)]], num(0)]), ['x', 'y']);
      const edges = ops.map((o, i) => ({g: fn(['-', ys[i], ys[i + 1]], ['x', 'y']), dash: o === '<' || o === '>'})), fb = {t: 'region', test, edges};
      edges.forEach((e, i) => w.r.curves.push(lone(ys[i], 'y') && !has(ys[i + 1], 'y') ? {f: fn(ys[i + 1], ['x'])} : lone(ys[i + 1], 'y') && !has(ys[i], 'y') ? {f: fn(ys[i], ['x'])} : {g: e.g}));
      const s = conds.length || ops.length > 1 || !((lone(ys[0], 'y') && !has(ys[1], 'y')) || (lone(ys[1], 'y') && !has(ys[0], 'y'))) || JSON.stringify(ys).includes('"if"') ? null : G(all);   // GeoGebra leaves some of the harder ones blank, so only y < f(x) goes to it
      w.r.draw.push(s === null ? fb : {t: 'region', s: N => `${N}: ${s.slice(1, -1)}`, fb});
    }
    function polar(ys, ops, w){
      let [l, r] = ys; if (ops.length > 1 || ops[0] !== '=') bad('Shading with r isn\'t in this calculator. Use x and y.');
      if (lone(r, 'r')) [l, r] = [r, l]; if (!lone(l, 'r') || has(r, 'r')) bad('Write it as r = …, or use x and y.'); only(r, ['theta']);
      const [p, q] = dom(w.it, 'dom', 0, o.deg ? 4320 : 12 * Math.PI), k = o.deg ? Math.PI / 180 : 1, f = fn(r, ['theta']), s = G(r, {theta: 't'}); w.r.domain = {v: 'theta', key: 'dom', d: [p, q]};
      const path = t => { const v = f(t); return [v * Math.cos(t * k), v * Math.sin(t * k)]; }; w.r.curves.push({p: path, a: p, b: q});
      w.r.draw.push(s === null ? {t: 'path', path, a: p, b: q} : {t: 'curve', s: N => `${N}=Curve(${s}*cos(t*${k}),${s}*sin(t*${k}),t,${p},${q})`, fb: {t: 'path', path, a: p, b: q}});
    }
    function shapes(v, w){
      const D = w.r.draw, P = p => { const c = p.slice(1).map(x => isN(x) ? x[1] : NaN); if (three && c.length === 2) c.push(0); if (!three && c.length === 3) bad('A point with three numbers goes on the 3D graph.'); return c; }, S = p => { const c = P(p); if (!c.every(isFinite)) bad('That needs points with plain numbers.'); return `(${c.map(x => ggb(num(x))).join(',')})`; };
      const L1 = v instanceof L ? v.a : [v], pts = [];
      L1.forEach(p => {
        if (p[0] === 'num' || !['pt', 'shape', 'dist'].includes(p[0])) return;
        if (p[0] === 'dist') { if (three) return; if (p[1] === 'normal') return equation(V('y'), ZL.mk('*', num(1), ['call', 'normpdf', [V('x'), p[2], p[3]]]), '=', w); if (p[1] === 'uniform') return equation(V('y'), ['if', [[['cmp', [p[2], V('x'), p[3]], ['<=', '<=']], num(1 / (p[3][1] - p[2][1]))]], num(0)], '=', w); return; }
        if (p[0] === 'shape') { const k = p[1];
          if (k === 'boxplot') { if (three) return; D.push({t: 'shape', s: N => `${N}=BoxPlot(${p[3][1] || 1},0.5,{${p[2].a.map(x => ggb(x)).join(',')}})`}); return; }
          if (k === 'histogram') { const d = p[2].a.map(x => x[1]).filter(isFinite), h = p[3][1] || 1; if (!d.length || h <= 0) return; const lo = Math.floor(Math.min(...d) / h) * h, n = Math.min(2000, Math.floor((Math.max(...d) - lo) / h) + 1), c = Array(n).fill(0); d.forEach(x => c[Math.min(n - 1, Math.floor((x - lo) / h + 1e-9))]++); D.push({t: 'shape', s: N => `${N}=Histogram({${Array.from({length: n + 1}, (_, i) => ggb(num(+(lo + i * h).toPrecision(12)))).join(',')}},{${c.join(',')}})`}); return; }
          if (k === 'dotplot') { const seen = {}; const q = p[2].a.map(x => x[1]).sort((a, b) => a - b).map(x => [x, seen[x] = (seen[x] || 0) + 1]); w.r.pts = q; D.push({t: 'points', n: 2, s: N => `${N}={${[...q, [NaN, NaN]].map(c => c[0] === c[0] ? `(${ggb(num(c[0]))},${c[1]})` : '(?,?)').join(',')}}`}); return; }
          if (k === 'circle' || k === 'sphere') { const [, , c, r] = p; if (c[0] !== 'pt') bad(`${k} needs a centre and a radius, like ${k}((0,0${three ? ',0' : ''}),2).`); const rad = isN(r) ? r[1] : r[0] === 'pt' ? Math.hypot(...P(r).map((x, i) => x - P(c)[i])) : NaN; if (!(rad > 0)) bad('The radius has to be more than 0.'); if (k === 'circle' && three) bad('Use sphere in 3D.'); if (k === 'sphere' && !three) bad('Spheres go on the 3D graph.'); D.push({t: k === 'sphere' ? 'surface' : 'curve', s: N => `${N}=${k === 'sphere' ? 'Sphere' : 'Circle'}(${S(c)},${ggb(num(rad))})`}); if (k === 'circle') { const [cx, cy] = P(c); w.r.curves.push({g: (x, y) => (x - cx) ** 2 + (y - cy) ** 2 - rad * rad}); } return; }
          if (p.slice(2).some(x => x instanceof L || x[0] !== 'pt')) bad(`${k} needs points, like ${k}((0,0),(1,2)).`); const cmd = {polygon: 'Polygon', segment: 'Segment', vector: 'Vector'}[k];
          if (k === 'polygon' && p.length < 5) bad('A polygon needs at least three points.'); D.push({t: k === 'polygon' ? 'poly' : 'line', s: N => `${N}=${cmd}(${p.slice(2).map(S).join(',')})`}); return; }
        const fr = [...free(p)]; if (!fr.length) { const c = P(p); if (c.every(isFinite)) pts.push(c); return; }
        if (fr.every(n => n === 't')) { const [lo, hi] = dom(w.it, 'dom', 0, 1), m = p.slice(1).map(x => G(x)), fs = p.slice(1).map(x => fn(x, ['t'])); w.r.domain = {v: 't', key: 'dom', d: [lo, hi]}; if (three && m.length === 2) m.push('0');
          if (!three) { if (m.length > 2) bad('A point with three numbers goes on the 3D graph.'); const path = t => [fs[0](t), fs[1](t)]; w.r.curves.push({p: path, a: lo, b: hi}); D.push(m.some(x => x === null) ? {t: 'path', path, a: lo, b: hi} : {t: 'curve', s: N => `${N}=Curve(${m.join(',')},t,${lo},${hi})`, fb: {t: 'path', path, a: lo, b: hi}}); return; }
          if (m.some(x => x === null)) bad('That can\'t be drawn in 3D.'); D.push({t: 'curve', s: N => `${N}=Curve(${m.join(',')},t,${lo},${hi})`}); return; }
        if (three && fr.every(n => n === 'u' || n === 'v')) { const m = p.slice(1).map(x => G(x, {u: 'u', v: 'v'})); if (m.length < 3) m.push('0'); if (m.some(x => x === null)) bad('That can\'t be drawn in 3D.'); const a = dom(w.it, 'domU', 0, 1), b = dom(w.it, 'domV', 0, 1); w.r.domain = {v: 'u', key: 'domU', d: a}; w.r.domain2 = {v: 'v', key: 'domV', d: b}; D.push({t: 'surface', s: N => `${N}=Surface(${m.join(',')},u,${a[0]},${a[1]},v,${b[0]},${b[1]})`}); return; }
        only(p, three ? ['t', 'u', 'v'] : ['t']); bad('Use u and v together, or t on its own.');
      });
      if (pts.length) { if (pts.length > 2000) bad('That\'s more than 2,000 points on one line.'); w.r.pts = pts; const q = p => `(${p.map(x => ggb(num(x))).join(',')})`; D.push({t: 'points', n: pts.length, s: N => pts.length > 1 || v instanceof L ? `${N}={${pts.map(q).join(',')}}` : `${N}=${q(pts[0])}`}); if (w.it.join && pts.length > 1) D.push({t: 'line', s: N => `${N}=Polyline(${pts.map(q).join(',')})`});
        /* (a, b) made of sliders can be dragged */
        if (!(v instanceof L) && w.a && w.a[0] === 'pt' && !three) { const m = w.a.slice(1).map(c => c[0] === 'var' && defs[c[1]] && defs[c[1]].ast && (defs[c[1]].ast[0] === 'num' || (defs[c[1]].ast[0] === 'neg' && defs[c[1]].ast[1][0] === 'num')) ? c[1] : null); if (m.some(Boolean)) w.r.drag = m; } }
    }
    function table(w){ const {it, r} = w, first = r.cols[0]; let n = 0;
      r.cols.forEach((q, i) => { if (q.err) return; try { if (q.name) { if (twice.has(q.name)) bad(`${show(q.name)} is defined more than once.`); q.vals = column(q).a.map(x => x[1]); } else if (q.ast) { const v = norm(q.ast, E); each(v, x => only(x, [])); q.vals = v instanceof L ? v.a.map(x => x[1]) : (first.vals || []).map(() => v[1]); q.calc = true; } else q.vals = q.raw.map(() => NaN); } catch(e) { q.err = e instanceof Undef ? `${show(e.name_)} isn't defined.` : e.message; q.vals = []; q.calc = !q.name; } n = Math.max(n, q.vals.length); });
      r.pts = [];
      if (sci || !first || !first.vals) return;
      r.cols.slice(1).forEach((q, i) => { if (!q.vals) return; const P = first.vals.map((x, k) => [x, q.vals[k]]).filter(p => isFinite(p[0]) && isFinite(p[1]) && p[1] !== undefined), c = it.cols[i + 1]; if (!P.length || c.hidden) return; const s = p => `(${ggb(num(p[0]))},${ggb(num(p[1]))}${three ? ',0' : ''})`; r.pts.push(...P);
        if (c.mode !== 'line') r.draw.push({t: 'points', n: P.length, color: c.color, s: N => `${N}={${P.map(s).join(',')}}`}); if ((c.mode === 'line' || c.mode === 'both') && P.length > 1) r.draw.push({t: 'line', color: c.color, s: N => `${N}=Polyline(${P.map(s).join(',')})`}); }); }
    function reg(w){ const {r} = w; if (sci) bad('Fits are on the Graph tab.'); runReg(w); r.fit = {params: Object.entries(w.fit.params), r2: w.fit.r2, resid: 'e_' + w.reg};
      const [l, q] = w.a[1], lists = [...names(q)].filter(n => defs[n] && !w.ps.includes(n) && defs[n].val instanceof L); if (three || l[0] !== 'var' || lists.length !== 1) return;
      const F = {...E, free: new Set([...E.free, '$x']), get: n => n === lists[0] ? {ast: V('x')} : E.get(n)}, v = norm(q, F); if (!(v instanceof L) && [...free(v)].every(n => n === 'x')) equation(V('y'), v, '=', w); }
    return {R, defs};
  }
  /* what a line shows on its right */
  function text(v){ if (!v) return ''; if (v instanceof L) { const n = v.a.length; return `[${v.a.slice(0, 12).map(text).join(', ')}${n > 12 ? `, … ${n} in all` : ''}]`; } if (isN(v)) return say(v[1]); if (v[0] === 'pt') return `(${v.slice(1).map(text).join(', ')})`; return ''; }
  return {compute, text, names};
})();
if (typeof module !== 'undefined') module.exports = ZE;
