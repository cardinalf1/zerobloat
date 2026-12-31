/* The language of the calculator page: reads LaTeX the way people type it for Desmos (y=mx+b, f(x)=…, [1...10], {x>0}, y_1~mx_1+b)
   and works out what it means. Nothing here draws. engine.js turns the results into GeoGebra commands.
   Every number a slider holds is put in as a plain number, so GeoGebra only ever sees finished formulas. */
const ZL = (() => {
  class Bad extends Error {}
  class Undef extends Error { constructor(n){ super('undef'); this.name_ = n; } }
  const bad = m => { throw new Bad(m); };

  /* ---------- reading ---------- */
  const GREEK = 'alpha beta gamma delta epsilon varepsilon zeta eta theta iota kappa lambda mu nu xi rho sigma tau phi varphi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Phi Psi Omega'.split(' ');
  const FN1 = 'sin cos tan csc sec cot arcsin arccos arctan arccsc arcsec arccot sinh cosh tanh csch sech coth arcsinh arccosh arctanh ln log exp sqrt cbrt abs floor ceil round sign sgn'.split(' ');
  const FNN = ('min max mod gcd lcm nCr nPr mean average median total sum length count stdev stdevp std var varp mad quantile quartile corr covar covariance spearman sort shuffle unique join distance midpoint polygon segment vector triangle sphere circle ' +
    'histogram dotplot boxplot normaldist binomialdist poissondist uniformdist tdist repeat dot cross').split(' ');
  const ALIAS = {ceiling: 'ceil', arsinh: 'arcsinh', arcosh: 'arccosh', artanh: 'arctanh', asin: 'arcsin', acos: 'arccos', atan: 'arctan', sgn: 'sign', average: 'mean', std: 'stdev', covariance: 'covar', ncr: 'nCr', npr: 'nPr', signum: 'sign', sum: 'total'};
  const FNS = new Set([...FN1, ...FNN, ...Object.keys(ALIAS)]), WORDS = [...FNS, 'infinity', 'infty', 'theta', 'pi', 'for', 'with'].filter(w => w.length > 1).sort((a, b) => b.length - a.length);
  const SKIP = new Set(['left', 'right', 'mleft', 'mright', 'bigl', 'bigr', 'Bigl', 'Bigr', 'big', 'Big', 'displaystyle', 'textstyle', 'quad', 'qquad', 'limits', 'nolimits', 'placeholder', 'differentialD_']);
  const SYM = {cdot: '*', times: '*', ast: '*', div: '/', le: '<=', leq: '<=', leqslant: '<=', ge: '>=', geq: '>=', geqslant: '>=', lt: '<', gt: '>', sim: '~', vert: '|', mid: '|', lvert: '|', rvert: '|', ldots: '...', dots: '...', cdots: '...', dotsc: '...',
    lbrace: '{(', rbrace: ')}', lbrack: '[', rbrack: ']', lparen: '(', rparen: ')', prime: "'", colon: ':', to: '->', rightarrow: '->', '{': '{(', '}': ')}', '%': '%', ne: '!=', neq: '!='};
  function lex(s){
    const out = []; let i = 0; const push = (t, v) => out.push({t, v});
    s = String(s).replace(/−/g, '-').replace(/·|×|⋅/g, '\\cdot ').replace(/÷/g, '/').replace(/≤/g, '\\le ').replace(/≥/g, '\\ge ').replace(/π/g, '\\pi ').replace(/θ/g, '\\theta ').replace(/∞/g, '\\infty ').replace(/√/g, '\\sqrt').replace(/²/g, '^{2}').replace(/³/g, '^{3}').replace(/…/g, '...').replace(/\*\*/g, '^');
    while (i < s.length) {
      const c = s[i]; let m;
      if (/\s|&/.test(c)) { i++; continue; }
      if ((m = /^(\d+(?:\.(?!\.)\d*)?|\.\d+)/.exec(s.slice(i)))) { push('n', m[0]); i += m[0].length; continue; }
      if (c === '\\') {
        if ((m = /^\\(operatorname|mathrm|text|mathbf|mathit|textrm)\*?\s*\{([^{}]*)\}/.exec(s.slice(i)))) { i += m[0].length; const w = m[2].trim(); if (w) push(FNS.has(w) || FNS.has(w.toLowerCase()) ? 'f' : 'w', FNS.has(w) ? w : FNS.has(w.toLowerCase()) ? w.toLowerCase() : w); continue; }
        m = /^\\([A-Za-z]+|.)/.exec(s.slice(i)); if (!m) { i++; continue; }
        const w = m[1]; i += m[0].length;
        if (w === 'left' || w === 'right' || w === 'mleft' || w === 'mright') { while (s[i] === ' ') i++; if (s[i] === '.') { i++; continue; } if (s[i] === '|' || s.startsWith('\\vert', i) || s.startsWith('\\lvert', i) || s.startsWith('\\rvert', i)) { push(/left/.test(w) ? 'abs(' : 'abs)', '|'); i += s[i] === '|' ? 1 : s.startsWith('\\vert', i) ? 5 : 6; } continue; }
        if (SKIP.has(w) || ',;:! '.includes(w)) continue;
        if (SYM[w]) { push('o', SYM[w]); continue; }
        if (w === 'exponentialE') { push('v', 'e'); continue; }
        if (w === 'differentialD') { push('v', 'd'); continue; }
        if (w === 'imaginaryI') { push('v', 'i'); continue; }
        if (['frac', 'dfrac', 'tfrac', 'sqrt', 'int', 'prod', 'infty', 'token', 'binom'].includes(w)) { push('c', w[1] === 'f' && w !== 'infty' ? 'frac' : w); continue; }
        if (w === 'sum') { push('c', 'sum'); continue; }
        if (w === 'pi') { push('v', 'pi'); continue; }
        if (GREEK.includes(w)) { push('v', w === 'varepsilon' ? 'epsilon' : w === 'varphi' ? 'phi' : w); continue; }
        if (FNS.has(w)) { push('f', w); continue; }
        if (w === 'lfloor' || w === 'rfloor' || w === 'lceil' || w === 'rceil') { push('o', w); continue; }
        bad(`I don't know “\\${w}”.`);
      }
      if (/[A-Za-z]/.test(c)) {
        const run = /^[A-Za-z]+/.exec(s.slice(i))[0], w = api.sci && run.startsWith('ans') ? 'ans' : WORDS.find(w => run.startsWith(w) && s[i + w.length] !== '_');
        if (w) { i += w.length; push(w === 'pi' || w === 'theta' || w === 'ans' ? 'v' : w === 'infinity' || w === 'infty' ? 'c' : w === 'for' || w === 'with' ? 'w' : 'f', w === 'infinity' ? 'infty' : w); continue; }
        push('v', c); i++; continue;
      }
      const two = s.slice(i, i + 2);
      if (s.startsWith('...', i)) { push('o', '...'); i += 3; continue; }
      if (['<=', '>=', '->', '!='].includes(two)) { push('o', two); i += 2; continue; }
      if ('+-*/^_()[]{}=<>~|!,\':%.'.includes(c)) { push('o', c); i++; continue; }
      bad(`I can't read “${c}”.`);
    }
    return out;
  }
  const num = v => ['num', v], isN = a => Array.isArray(a) && a[0] === 'num';
  function parse(src){
    const T = lex(src); let p = 0;
    if (!T.length) return null;
    const pk = (k = 0) => T[p + k] || {t: 'end', v: ''}, is = (v, k) => { const t = pk(k); return t.t === 'o' && t.v === v; };
    const eat = v => { if (!is(v)) bad(v === ')' ? 'A bracket isn\'t closed.' : v === ']' ? 'A list needs a closing ].' : v === ')}' ? 'A { needs a closing }.' : 'Something is missing here.'); p++; };
    const subName = () => { /* after _ */ if (is('{')) { p++; let s = ''; while (!is('}') && pk().t !== 'end') s += T[p++].v; eat('}'); return s; } return String(T[p++].v); };
    const name = v => { if (is('_')) { p++; return v + '_' + subName(); } return v; };
    const group = () => { if (is('{')) { p++; if (is('}')) bad('There\'s an empty box to fill in.'); const e = tuple('}'); eat('}'); return e; } const t = T[p]; if (!t) bad('Something is missing here.');
      if (t.t === 'n' && t.v.length > 1 && !/\./.test(t.v)) { T.splice(p, 1, {t: 'n', v: t.v[0]}, {t: 'n', v: t.v.slice(1)}); }   // \frac12
      return atom(); };
    const tuple = end => { const a = [cmp()]; while (is(',')) { p++; a.push(cmp()); } return a.length > 1 ? ['pt', ...a] : a[0]; };
    const args = () => { eat('('); if (is(')')) { p++; return []; } const a = [cmp()]; while (is(',')) { p++; a.push(cmp()); } eat(')'); return a; };
    const CMP = ['<', '>', '<=', '>=', '=', '~', '!='];
    function cmp(){
      const a = [add()], ops = [];
      while (pk().t === 'o' && CMP.includes(pk().v)) { ops.push(T[p++].v); a.push(add()); }
      if (is('->')) bad('Actions (a → a + 1) aren\'t in this calculator.');
      return ops.length ? ['cmp', a, ops] : a[0];
    }
    function add(){ let a = mul(); while (is('+') || is('-')) { const o = T[p++].v; a = [o, a, mul()]; } return a; }
    const starts = () => { const t = pk(); return t.t === 'n' || t.t === 'v' || t.t === 'f' || (t.t === 'c') || t.t === 'abs(' || (t.t === 'o' && ['(', '[', '{(', '{', 'lfloor', 'lceil'].includes(t.v)) || (t.t === 'o' && t.v === '|' && !BAR); };
    let BAR = 0;
    function mul(){
      let a = un();
      for (;;) {
        if (is('*')) { p++; a = ['*', a, un()]; }
        else if (is('/')) { p++; a = ['/', a, un()]; }
        else if (is('%')) { p++; if (pk().t === 'w' && pk().v === 'of') { p++; a = ['*', ['/', a, num(100)], un()]; } else if (pk().t === 'v' && pk().v === 'o' && pk(1).v === 'f') { p += 2; a = ['*', ['/', a, num(100)], un()]; } else a = ['/', a, num(100)]; }
        else if (starts()) a = ['*', a, pow()];
        else return a;
      }
    }
    function un(){ if (is('-')) { p++; return ['neg', un()]; } if (is('+')) { p++; return un(); } return pow(); }
    function pow(){
      let a = post(atom());
      if (is('^')) { p++; const e = is('-') ? un() : group(); a = post(a[0] === 'app' && a[2].length === 1 && !a[3] ? ['apow', a, e] : ['^', a, e]); }
      return a;
    }
    function post(a){
      for (;;) {
        if (is('!')) { p++; a = ['call', 'fact', [a]]; }
        else if (is('[')) { if (a[0] === 'num') return a; p++; const i = cmp(); let r = i; if (is('...')) { p++; r = ['range', i, null, is(']') ? null : cmp()]; } else if (is(',')) { const L = [i]; while (is(',')) { p++; if (is('...')) { p++; r = ['range', L[0], L[1], cmp()]; break; } L.push(cmp()); r = ['list', L]; } if (r[0] !== 'range') r = ['list', L]; } eat(']'); a = ['idx', a, r]; }
        else if (is('.') && (pk(1).t === 'f' || pk(1).t === 'v' || pk(1).t === 'w')) { p++; const t = T[p++]; let w = t.v; while (t.t === 'v' && pk().t === 'v' && !['x', 'y', 'z'].includes(w)) w += T[p++].v; a = ['dot', a, w, is('(') ? args() : null]; }
        else return a;
      }
    }
    const pwr = () => { p++; return is('-') ? un() : group(); };
    function fnArg(){   // \sin 2x, \ln x: takes what's multiplied together, stops at + and -
      if (is('(')) { const a = args(); return a; }
      if (is('-')) { p++; return [['neg', fnArg()[0]]]; }
      let a = pow(); while (starts() && pk().t !== 'f') a = ['*', a, pow()]; return [a];
    }
    function atom(){
      const t = T[p++]; if (!t) bad('Something is missing here.');
      if (t.t === 'n') return num(parseFloat(t.v));
      if (t.t === 'v') {
        const n = name(t.v); let pr = 0; while (is("'")) { p++; pr++; }
        if (is('^') && pk(1).v === '{' && pk(2).v === "'") { p += 2; while (is("'")) { p++; pr++; } eat('}'); }
        if (pr) return ['prime', n, pr, is('(') ? args() : null];
        if (is('(') && !['e', 'pi'].includes(n)) return ['app', n, args()];
        return ['var', n];
      }
      if (t.t === 'f') {
        let f = ALIAS[t.v] || t.v, e = null, base = null;
        if (is('_')) { p++; if (is('{')) { p++; base = cmp(); eat('}'); } else base = atom(); }
        if (is('^')) e = pwr();
        let a = FNN.includes(f) || FNN.includes(t.v) ? args() : fnArg();
        if (e && isN(e[0] === 'neg' ? e[1] : e) && e[0] === 'neg' && e[1][1] === 1) { const inv = {sin: 'arcsin', cos: 'arccos', tan: 'arctan', csc: 'arccsc', sec: 'arcsec', cot: 'arccot', sinh: 'arcsinh', cosh: 'arccosh', tanh: 'arctanh'}[f]; if (inv) { f = inv; e = null; } }
        if (f === 'log' && base) a = [a[0], base];
        const r = ['call', f, a]; return e ? ['^', r, e] : r;
      }
      if (t.t === 'c') {
        if (t.v === 'infty') return num(Infinity);
        if (t.v === 'frac') {
          if (is('{') && pk(1).v === 'd' && pk(2).v === '}' && pk(3).v === '{' && pk(4).v === 'd' && pk(5).t === 'v') { p += 5; const v = name(T[p++].v); eat('}'); return ['d', v, mul()]; }
          const a = group(), b = group(); return ['/', a, b];
        }
        if (t.v === 'binom') { const a = group(), b = group(); return ['call', 'nCr', [a, b]]; }
        if (t.v === 'sqrt') { let n = null; if (is('[')) { p++; n = cmp(); eat(']'); } const a = group(); return n ? ['root', a, n] : ['call', 'sqrt', [a]]; }
        if (t.v === 'sum' || t.v === 'prod') { eat('_'); eat('{'); const v = name(T[p++].v); eat('='); const a = cmp(); eat('}'); eat('^'); const b = group(); return [t.v, v, a, b, mul()]; }
        if (t.v === 'int') {
          let a = null, b = null; for (let k = 0; k < 2; k++) if (is('_')) { p++; a = group(); } else if (is('^')) { p++; b = group(); }
          if (!a || !b) bad('An integral needs a start and an end.');
          let d = 0, q = p; for (; q < T.length; q++) { if (T[q].t === 'c' && T[q].v === 'int') d++; if (T[q].t === 'v' && T[q].v === 'd' && T[q + 1] && T[q + 1].t === 'v') { if (!d) break; d--; } }
          if (q >= T.length) bad('Finish the integral with dx.');
          const rest = T.splice(q); let body; if (p >= T.length) body = num(1); else { body = add(); if (p < T.length) bad('I can\'t read this integral.'); }
          T.push(...rest); p++; const v = name(T[p++].v); return ['int', v, a, b, body];
        }
        bad('That isn\'t in this calculator.');
      }
      if (t.t === 'abs(' || (t.t === 'o' && t.v === '|')) { const o = BAR; BAR = t.t === 'o' ? 1 : 0; const a = cmp(); BAR = o; if (pk().t === 'abs)' || is('|')) p++; else bad('Close the | bars.'); return ['call', 'abs', [a]]; }
      if (t.t === 'o') {
        if (t.v === 'lfloor' || t.v === 'lceil') { const a = cmp(); eat('r' + t.v.slice(1)); return ['call', t.v.slice(1), [a]]; }
        if (t.v === '(') { const o = BAR; BAR = 0; const a = tuple(')'); eat(')'); BAR = o; return a; }
        if (t.v === '{') { if (is('}')) bad('There\'s an empty box to fill in.'); const a = tuple('}'); eat('}'); return a; }
        if (t.v === '[') {
          if (is(']')) { p++; return ['list', []]; }
          const L = [cmp()]; if (pk().t === 'w' && pk().v === 'for') { p++; const F = []; do { if (is(',')) p++; const c = cmp(); if (c[0] !== 'cmp' || c[1][0][0] !== 'var') bad('Write it like [n^2 for n=[1...5]].'); F.push([c[1][0][1], c[1][1]]); } while (is(',')); eat(']'); return ['for', L[0], F]; }
          let r = null;
          if (is('...')) { p++; r = ['range', L[0], null, cmp()]; }
          while (!r && is(',')) { p++; if (is('...')) { p++; if (is(',')) p++; r = ['range', L[0], L[L.length - 1], cmp(), L.length]; break; } L.push(cmp()); if (is('...')) { p++; r = ['range', L[0], L[L.length - 1], cmp(), L.length]; } }
          eat(']'); return r || ['list', L];
        }
        if (t.v === '{(') {   // {x>0: 1, 2} or {x>0}
          const P = []; let els = null;
          for (;;) { const c = cmp(); if (is(':')) { p++; P.push([c, cmp()]); } else if (c[0] === 'cmp') P.push([c, num(1)]); else { els = c; } if (is(',')) { p++; continue; } break; }
          eat(')}'); return ['piece', P, els];
        }
        if (t.v === ')' || t.v === ']' || t.v === ')}') bad('There\'s an extra closing bracket.');
      }
      bad(t.t === 'w' ? `I don't know “${t.v}”.` : 'I can\'t read this yet.');
    }
    const r = tuple(); if (p < T.length) bad('I can\'t read the end of this.'); return r;
  }

  /* ---------- numbers ---------- */
  const lg = [676.5203681218851, -1259.1392167224028, 771.3234287776531, -176.6150291621406, 12.507343278686905, -.13857109526572012, 9.984369578019572e-6, 1.5056327351493116e-7];
  function gamma(z){ if (z < .5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z)); z--; let x = .9999999999998099; lg.forEach((c, i) => x += c / (z + i + 1)); const t = z + 7.5; return Math.sqrt(2 * Math.PI) * Math.pow(t, z + .5) * Math.exp(-t) * x; }
  const fact = n => { if (n < 0 && n % 1 === 0) return NaN; if (n % 1 === 0 && n < 171) { let r = 1; for (let k = 2; k <= n; k++) r *= k; return r; } return n > 170 ? Infinity : gamma(n + 1); };
  const gcd = (a, b) => { a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b)); while (b) [a, b] = [b, a % b]; return a; };
  function nCr(n, r){ n = Math.round(n); r = Math.round(r); if (r < 0 || r > n) return 0; r = Math.min(r, n - r); let v = 1; for (let k = 1; k <= r; k++) v = v * (n - r + k) / k; return Math.round(v); }
  function erf(x){ const t = Math.abs(x); let s; if (t < 3) { let a = t, k = 0; s = t; while (Math.abs(a) > 1e-17 && k < 200) { k++; a *= -t * t / k; s += a / (2 * k + 1); } s *= 2 / Math.sqrt(Math.PI); } else { let f = 0; for (let k = 60; k > 0; k--) f = k / 2 / (t + f); s = 1 - Math.exp(-t * t) / Math.sqrt(Math.PI) / (t + f); } return x < 0 ? -s : s; }
  const F = {
    sin: Math.sin, cos: Math.cos, tan: x => Math.abs(Math.cos(x)) < 1e-15 ? NaN : Math.tan(x), csc: x => 1 / Math.sin(x), sec: x => 1 / Math.cos(x), cot: x => Math.cos(x) / Math.sin(x),
    arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan, arccsc: x => Math.asin(1 / x), arcsec: x => Math.acos(1 / x), arccot: x => Math.PI / 2 - Math.atan(x),
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, csch: x => 1 / Math.sinh(x), sech: x => 1 / Math.cosh(x), coth: x => 1 / Math.tanh(x), arcsinh: Math.asinh, arccosh: Math.acosh, arctanh: Math.atanh,
    ln: x => x < 0 ? NaN : Math.log(x), log: (x, b) => x < 0 ? NaN : b === undefined ? Math.log10(x) : Math.log(x) / Math.log(b), exp: Math.exp, sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, floor: Math.floor, ceil: Math.ceil,
    round: (x, n) => { const k = Math.pow(10, n || 0); return Math.round(x * k) / k; }, sign: Math.sign, mod: (a, b) => a - b * Math.floor(a / b), gcd, lcm: (a, b) => a && b ? Math.abs(Math.round(a) * Math.round(b)) / gcd(a, b) : 0, nCr, nPr: (n, r) => nCr(n, r) * fact(Math.round(r)), fact,
    min: Math.min, max: Math.max, normpdf: (x, m, s) => Math.exp(-((x - m) ** 2) / 2 / s / s) / s / Math.sqrt(2 * Math.PI), normcdf: (x, m, s) => .5 * (1 + erf((x - m) / s / Math.SQRT2)),
    pow: (a, b) => a < 0 && b % 1 ? NaN : Math.pow(a, b), oddpow: (a, p, q) => { const r = Math.pow(Math.abs(a), p / q); return a < 0 && Math.abs(p) % 2 ? -r : r; },
    S: (a, b, f) => { let s = 0; for (let k = Math.round(a); k <= b && k < a + 1e5; k++) s += f(k); return s; }, M: (a, b, f) => { let s = 1; for (let k = Math.round(a); k <= b && k < a + 1e5; k++) s *= f(k); return s; },
    I: (a, b, f) => {   // adaptive Gauss-Kronrod is overkill here: Simpson, halving where it bends; ends at infinity are folded in
      if (a === b) return 0; if (a > b) return -F.I(b, a, f);
      if (!isFinite(a) || !isFinite(b)) { const g = t => { const c = Math.cos(t); return c < 1e-12 ? 0 : f(Math.tan(t)) / c / c; }, r = F.I(Math.max(-Math.PI / 2, Math.atan(a)), Math.min(Math.PI / 2, Math.atan(b)), x => { const v = g(x); return isFinite(v) ? v : 0; }); return r; }
      const e = 1e-10 * (b - a), g = x => { let v = f(x); if (!isFinite(v)) { v = f(x + e); if (!isFinite(v)) v = f(x - e); } return v; };
      const go = (a, b, fa, fm, fb, w, tol, d) => { const m = (a + b) / 2, l = (a + m) / 2, r = (m + b) / 2, fl = g(l), fr = g(r), L = (m - a) / 6 * (fa + 4 * fl + fm), R = (b - m) / 6 * (fm + 4 * fr + fb), k = L + R - w; return d <= 0 || Math.abs(k) <= 15 * tol ? L + R + k / 15 : go(a, m, fa, fl, fm, L, tol / 2, d - 1) + go(m, b, fm, fr, fb, R, tol / 2, d - 1); };
      let s = 0; const n = 8, h = (b - a) / n; for (let k = 0; k < n; k++) { const x = a + k * h, y = x + h, fa = g(x), fm = g((x + y) / 2), fb = g(y); s += go(x, y, fa, fm, fb, h / 6 * (fa + 4 * fm + fb), 1e-10, 22); } return s; },
    N: (f, x) => { const h = 1e-5 * Math.max(1, Math.abs(x)); return (8 * (f(x + h) - f(x - h)) - f(x + 2 * h) + f(x - 2 * h)) / (12 * h); }
  };
  const srt = a => [...a].sort((x, y) => x - y), avg = a => a.reduce((s, v) => s + v, 0) / a.length, va = (a, k) => { const m = avg(a); return a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - k); };
  const quant = (a, q) => { const s = srt(a), i = (s.length - 1) * q, f = Math.floor(i); return s[f] + (i - f) * ((s[f + 1] ?? s[f]) - s[f]); };
  const med = a => { const s = srt(a), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
  const quart = (a, k) => { const s = srt(a), n = s.length, h = Math.floor(n / 2); return k <= 0 ? s[0] : k >= 4 ? s[n - 1] : k === 2 ? med(s) : k === 1 ? med(s.slice(0, h)) : med(s.slice(n - h)); };
  const cov = (a, b, k) => { const n = Math.min(a.length, b.length), x = a.slice(0, n), y = b.slice(0, n), mx = avg(x), my = avg(y); return x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0) / (n - k); };
  const rank = a => a.map(v => { const l = a.filter(w => w < v).length, e = a.filter(w => w === v).length; return l + (e + 1) / 2; });
  const STAT = {mean: avg, median: med, total: a => a.reduce((s, v) => s + v, 0), length: a => a.length, count: a => a.length, stdev: a => Math.sqrt(va(a, 1)), stdevp: a => Math.sqrt(va(a, 0)), var: a => va(a, 1), varp: a => va(a, 0), mad: a => { const m = avg(a); return avg(a.map(v => Math.abs(v - m))); }, min: a => Math.min(...a), max: a => Math.max(...a), gcd: a => a.reduce(gcd), lcm: a => a.reduce(F.lcm)};
  const STAT2 = {corr: (a, b) => cov(a, b, 1) / Math.sqrt(va(a, 1) * va(b, 1)), covar: (a, b) => cov(a, b, 1), spearman: (a, b) => STAT2.corr(rank(a), rank(b))};

  /* ---------- meaning: put in every definition, unroll every list ---------- */
  class L { constructor(a){ this.a = a; } }
  const V = n => ['var', n];
  function has(a, n){ if (a instanceof L) return a.a.some(x => has(x, n)); if (!Array.isArray(a)) return false; if (a[0] === 'var') return typeof n === 'string' ? a[1] === n : n(a[1]); return a.some(x => has(x, n)); }
  const free = a => { const s = new Set(); (function go(a){ if (a instanceof L) return a.a.forEach(go); if (!Array.isArray(a)) return; if (a[0] === 'var') { if (a[1][0] !== '$') s.add(a[1]); return; } a.forEach(go); })(a); return s; };
  const subst = (a, n, w) => a instanceof L ? new L(a.a.map(x => subst(x, n, w))) : !Array.isArray(a) ? a : a[0] === 'var' ? (a[1] === n ? w : a) : a.map(x => subst(x, n, w));
  const TRIG = ['sin', 'cos', 'tan', 'csc', 'sec', 'cot'], ARC = ['arcsin', 'arccos', 'arctan', 'arccsc', 'arcsec', 'arccot'];
  /* small sums made tidy: numbers are worked out, and times 1 or plus 0 vanish */
  function mk(o, a, b){
    if (o === 'neg') return isN(a) ? num(-a[1]) : a[0] === 'neg' ? a[1] : ['neg', a];
    if (isN(a) && isN(b)) return num(o === '+' ? a[1] + b[1] : o === '-' ? a[1] - b[1] : o === '*' ? a[1] * b[1] : o === '/' ? a[1] / b[1] : F.pow(a[1], b[1]));
    if (o === '+' && isN(a) && a[1] === 0) return b; if ((o === '+' || o === '-') && isN(b) && b[1] === 0) return a; if (o === '-' && isN(a) && a[1] === 0) return mk('neg', b);
    if (o === '*') { if (isN(a) && a[1] === 1) return b; if (isN(b) && b[1] === 1) return a; const one = x => x[0] === 'if' && x[1].length === 1 && isN(x[1][0][1]) && x[1][0][1][1] === 1 && !x[2]; if (one(a)) return ['if', [[a[1][0][0], b]], null]; if (one(b)) return ['if', [[b[1][0][0], a]], null]; }
    if ((o === '/' || o === '^') && isN(b) && b[1] === 1) return a; if (o === '^' && isN(b) && b[1] === 0) return num(1);
    return [o, a, b];
  }
  const call = (f, ...a) => a.every(isN) && F[f] ? num(F[f](...a.map(x => x[1]))) : ['call', f, a];

  function deriv(a, v){
    if (!has(a, v)) return num(0);
    const z = x => isN(x) && x[1] === 0, add = (x, y) => mk('+', x, y), mul = (x, y) => z(x) || z(y) ? num(0) : mk('*', x, y), D = x => deriv(x, v);
    switch (a[0]) {
      case 'var': return num(1);
      case '+': case '-': return mk(a[0], D(a[1]), D(a[2]));
      case 'neg': return mk('neg', D(a[1]));
      case '*': return add(mul(D(a[1]), a[2]), mul(a[1], D(a[2])));
      case '/': return !has(a[2], v) ? mk('/', D(a[1]), a[2]) : mk('/', mk('-', mul(D(a[1]), a[2]), mul(a[1], D(a[2]))), mk('^', a[2], num(2)));
      case '^': if (!has(a[2], v)) return mul(mul(a[2], mk('^', a[1], mk('-', a[2], num(1)))), D(a[1])); if (!has(a[1], v)) return mul(mul(a, call('ln', a[1])), D(a[2])); return mul(a, add(mul(D(a[2]), call('ln', a[1])), mk('/', mul(a[2], D(a[1])), a[1])));
      case 'oddpow': return mul(mul(num(a[2] / a[3]), ['oddpow', a[1], a[2] - a[3], a[3]]), D(a[1]));
      case 'if': return ['if', a[1].map(([c, x]) => [c, D(x)]), a[2] && D(a[2])];
      case 'int': if (!has(a[2], v) && !has(a[4], v)) return mul(subst(a[4], a[1], a[3]), D(a[3])); break;
      case 'sum': if (!has(a[2], v) && !has(a[3], v)) return ['sum', a[1], a[2], a[3], D(a[4])]; break;
      case 'call': { const [, f, [u, w]] = a, c = (g, ...x) => call(g, ...(x.length ? x : [u])), sq = x => mk('^', x, num(2)), one = num(1);
        if (w && has(w, v)) break;
        const T = {sin: () => c('cos'), cos: () => mk('neg', c('sin')), tan: () => sq(c('sec')), sec: () => mul(c('sec'), c('tan')), csc: () => mk('neg', mul(c('csc'), c('cot'))), cot: () => mk('neg', sq(c('csc'))),
          arcsin: () => mk('/', one, c('sqrt', mk('-', one, sq(u)))), arccos: () => mk('/', num(-1), c('sqrt', mk('-', one, sq(u)))), arctan: () => mk('/', one, add(one, sq(u))), arccot: () => mk('/', num(-1), add(one, sq(u))),
          sinh: () => c('cosh'), cosh: () => c('sinh'), tanh: () => sq(c('sech')), ln: () => ['if', [[['cmp', [u, num(0)], ['>']], mk('/', one, u)]], null], log: () => ['if', [[['cmp', [u, num(0)], ['>']], mk('/', one, mul(u, w ? c('ln', w) : num(Math.LN10)))]], null],
          exp: () => a, sqrt: () => mk('/', one, mul(num(2), a)), cbrt: () => mul(num(1 / 3), ['oddpow', u, -2, 3]), abs: () => c('sign'), floor: () => num(0), ceil: () => num(0), round: () => num(0), sign: () => num(0)};
        if (T[f]) return mul(T[f](), D(u)); }
    }
    const k = '$d' + (++UID); return ['nd', k, subst(a, v, V(k)), V(v)];
  }
  let UID = 0;

  /* env: {get(name) → {fn: params, ast} | {ast} | {val: node} | null, deg, free: Set of names that stay letters} */
  function norm(a, E, sub){
    sub = sub || {}; const N = x => norm(x, E, sub);
    const ew = (xs, f) => { if (!xs.some(x => x instanceof L)) return f(xs); const n = Math.min(...xs.filter(x => x instanceof L).map(x => x.a.length)); if (n > 5000) bad('That list is too long.'); return new L(Array.from({length: n}, (_, i) => ew(xs.map(x => x instanceof L ? x.a[i] : x), f))); };
    const op = (o, x, y) => ew([x, y], ([x, y]) => { const px = x[0] === 'pt', py = y[0] === 'pt';
      if (px || py) {
        if (px && py && (o === '+' || o === '-')) { if (x.length !== y.length) bad('Those points don\'t have the same number of coordinates.'); return ['pt', ...x.slice(1).map((v, i) => mk(o, v, y[i + 1]))]; }
        if (px && py && o === '*') return x.slice(1).map((v, i) => mk('*', v, y[i + 1])).reduce((s, v) => mk('+', s, v));
        if (o === '*' && px !== py) return ['pt', ...(px ? x : y).slice(1).map(v => mk('*', v, px ? y : x))];
        if (o === '/' && px && !py) return ['pt', ...x.slice(1).map(v => mk('/', v, y))];
        bad('Points can only be added, taken away, or multiplied by a number.');
      }
      if (x[0] === 'shape' || y[0] === 'shape' || x[0] === 'dist' || y[0] === 'dist') bad('That can\'t be used in a sum.');
      return mk(o, x, y); });
    const nums = (x, what) => { if (x instanceof L) return x.a.map(v => isN(v) ? v[1] : bad(what || 'This needs a list of numbers.')); if (isN(x)) return [x[1]]; bad(what || 'This needs a list of numbers.'); };
    const fnOf = (n, args) => { const d = E.get(n); if ((E.depth = (E.depth || 0) + 1) > 60) { E.depth = 0; bad('This function uses itself.'); } if (d.fn.length !== args.length) { E.depth--; bad(`${show(n)} needs ${d.fn.length} value${d.fn.length === 1 ? '' : 's'}: ${show(n)}(${d.fn.map(show).join(', ')}).`); }
      const s = {}; d.fn.forEach((q, i) => s[q] = args[i]); try { return norm(d.ast, E, s); } finally { E.depth--; } };
    const isFn = n => { if (n in sub) return false; const d = E.free.has(n) ? null : E.get(n); return !!(d && d.fn); };
    switch (a[0]) {
      case 'num': return a;
      case 'var': {
        const n = a[1]; if (n in sub) return sub[n]; if (E.free.has(n)) return a;
        const d = E.get(n); if (d) { if (d.fn) bad(`${show(n)} is a function. Write ${show(n)}(${d.fn.map(show).join(', ')}).`); if (d.val) return d.val; if (d.busy) bad(`${show(n)} is defined using itself.`); d.busy = true; try { return d.val = norm(d.ast, E, {}); } finally { d.busy = false; } }
        if (n === 'e') return num(Math.E); if (n === 'pi') return num(Math.PI); if (n === 'tau') return num(2 * Math.PI);
        throw new Undef(n);
      }
      case '+': case '-': case '*': case '/': return op(a[0], N(a[1]), N(a[2]));
      case 'neg': return ew([N(a[1])], ([x]) => x[0] === 'pt' ? ['pt', ...x.slice(1).map(v => mk('neg', v))] : mk('neg', x));
      case '^': {
        const e = a[2], b = N(a[1]); let q = null;
        if (e[0] === '/' || (e[0] === 'neg' && e[1][0] === '/')) { const f = e[0] === 'neg' ? e[1] : e, p1 = N(f[1]), q1 = N(f[2]); if (isN(p1) && isN(q1) && p1[1] % 1 === 0 && q1[1] % 1 === 0 && q1[1]) { const g = gcd(p1[1], q1[1]) || 1, s = e[0] === 'neg' ? -1 : 1; if (Math.abs(q1[1] / g) % 2 === 1 && Math.abs(q1[1] / g) > 1) q = [s * p1[1] / g * Math.sign(q1[1]), Math.abs(q1[1] / g)]; } }
        if (q) return ew([b], ([x]) => isN(x) ? num(F.oddpow(x[1], ...q)) : ['oddpow', x, ...q]);
        return op('^', b, N(e));
      }
      case 'apow': { const n = a[1][1]; return isFn(n) ? N(['^', ['app', n, a[1][2], 1], a[2]]) : N(['*', V(n), ['^', a[1][2][0], a[2]]]); }
      case 'root': { const n = N(a[2]); return isN(n) && n[1] % 2 && n[1] % 1 === 0 ? N(['^', a[1], ['/', num(1), n]]) : N(['^', a[1], ['/', num(1), a[2]]]); }
      case 'app': { const n = a[1]; if (isFn(n)) { const xs = a[2].map(N); return ew(xs, ys => fnOf(n, ys)); }
        if (!(n in sub) && !E.free.has(n) && !E.get(n) && !['e', 'pi', 'tau'].includes(n)) throw new Undef(n); if (!a[2].length) bad('Those brackets are empty.'); return N(['*', V(n), a[2].length === 1 ? a[2][0] : ['pt', ...a[2]]]); }
      case 'prime': { const d = E.get(a[1]); if (!d || !d.fn) { if (d) bad(`${show(a[1])} isn't a function, so ${show(a[1])}′ has no meaning.`); throw new Undef(a[1]); } if (d.fn.length !== 1) bad('Use d/dx for a function of more than one letter.'); const k = '$p' + (++UID); let b = fnOf(a[1], [V(k)]); for (let i = 0; i < a[2]; i++) b = ew([b], ([x]) => x[0] === 'pt' ? ['pt', ...x.slice(1).map(v => deriv(v, k))] : deriv(x, k)); const at = a[3] ? N(a[3][0]) : V('x'); return ew([b, at], ([x, w]) => fold(subst(x, k, w))); }
      case 'd': { const k = '$p' + (++UID), b = norm(a[2], E, {...sub, [a[1]]: V(k)}), at = N(V(a[1])); return ew([b, at], ([x, w]) => fold(subst(x[0] === 'pt' ? ['pt', ...x.slice(1).map(v => deriv(v, k))] : deriv(x, k), k, w))); }
      case 'sum': case 'prod': case 'int': { const k = '$s' + (++UID), lo = N(a[2]), hi = N(a[3]), b = norm(a[4], E, {...sub, [a[1]]: V(k)});
        return ew([lo, hi, b], ([lo, hi, b]) => { if (b[0] === 'pt') bad('Sums and integrals work on numbers here.');
          if (a[0] !== 'int' && isN(lo) && isN(hi) && !isFinite(hi[1])) bad('A sum can\'t go on for ever here. Give it a last number.');
          if (a[0] !== 'int' && isN(lo) && isN(hi) && hi[1] - lo[1] <= 60) { let s = num(a[0] === 'sum' ? 0 : 1); for (let n = Math.round(lo[1]); n <= hi[1]; n++) s = mk(a[0] === 'sum' ? '+' : '*', s, fold(subst(b, k, num(n)))); return s; }
          return fold([a[0], k, lo, hi, b]); }); }
      case 'list': return new L([].concat(...a[1].map(x => { const v = N(x); return v instanceof L ? bad('A list can\'t hold another list.') : [v]; })));
      case 'range': { const s = N(a[1]), t = a[2] && N(a[2]), e = a[3] && N(a[3]); if (![s, t || s, e].every(x => x && isN(x))) bad('A list like [1...10] needs plain numbers.');
        const st = t ? (t[1] - s[1]) / ((a[4] || 2) - 1) : (e[1] >= s[1] ? 1 : -1), n = Math.floor((e[1] - s[1]) / st + 1e-9) + 1; if (!st || !(n >= 0)) return new L([]); if (n > 5000) bad('That list is too long.'); return new L(Array.from({length: n}, (_, i) => num(+(s[1] + i * st).toPrecision(14)))); }
      case 'for': { let out = [sub]; for (const [n, l] of a[2]) { const v = N(l); if (!(v instanceof L)) bad(`${show(n)} needs a list, like [1...5].`); out = [].concat(...out.map(s => v.a.map(x => ({...s, [n]: x})))); if (out.length > 5000) bad('That list is too long.'); } return new L(out.map(s => { const v = norm(a[1], E, s); return v instanceof L ? bad('A list can\'t hold another list.') : v; })); }
      case 'idx': { const l = N(a[1]); if (!(l instanceof L)) { if (l[0] !== 'pt' && a[2][0] !== 'list' && a[2][0] !== 'range') return op('*', l, N(a[2])); bad('Only a list can have [ ] after it.'); }
        if (a[2][0] === 'range' && !a[2][3]) return new L(l.a.slice(N(a[2][1])[1] - 1));
        if (a[2][0] === 'cmp') { const c = N(a[2]); return c instanceof L ? new L(l.a.filter((_, i) => c.a[i] && isN(c.a[i]) && c.a[i][1])) : isN(c) && c[1] ? l : new L([]); }
        const i = N(a[2]), pick = x => isN(x) ? l.a[Math.round(x[1]) - 1] || num(NaN) : bad('A place in a list has to be a number.'); return i instanceof L ? new L(i.a.map(pick)) : pick(i); }
      case 'dot': { const o = N(a[1]), w = ALIAS[a[2]] || a[2];
        if (['x', 'y', 'z'].includes(w)) return ew([o], ([p]) => p[0] === 'pt' ? p['xyz'.indexOf(w) + 1] || bad('That point has no z.') : bad(`.${w} works on a point.`));
        const X = (a[3] || []).map(N);
        if (o[0] === 'dist') { const [, k, m, s] = o; if (k === 'normal') { if (w === 'pdf') return ew(X, ([x]) => call('normpdf', x, m, s)); if (w === 'cdf') return ew(X, ([x, y]) => y ? mk('-', call('normcdf', y, m, s), call('normcdf', x, m, s)) : call('normcdf', x, m, s)); if (w === 'inversecdf') return ew(X, ([q]) => { if (!isN(q)) bad('inversecdf needs a number.'); let lo = m[1] - 40 * s[1], hi = m[1] + 40 * s[1]; for (let i = 0; i < 100; i++) { const c = (lo + hi) / 2; F.normcdf(c, m[1], s[1]) < q[1] ? lo = c : hi = c; } return num((lo + hi) / 2); }); }
          const P = x => o[1] === 'binomial' ? nCr(m[1], x) * Math.pow(s[1], x) * Math.pow(1 - s[1], m[1] - x) : o[1] === 'poisson' ? Math.exp(x * Math.log(m[1]) - m[1] - Math.log(fact(x))) : 0;
          if (k === 'uniform') { const f = x => Math.max(0, Math.min(1, (x - m[1]) / (s[1] - m[1]))); return ew(X, xs => { const v = xs.map(x => isN(x) ? x[1] : bad('This needs numbers.')); return num(w === 'pdf' ? (v[0] >= m[1] && v[0] <= s[1] ? 1 / (s[1] - m[1]) : 0) : v.length > 1 ? f(v[1]) - f(v[0]) : f(v[0])); }); }
          if (w === 'pdf' || w === 'cdf') return ew(X, xs => { const v = xs.map(x => isN(x) ? x[1] : bad('This needs numbers.')); if (w === 'pdf') return num(v[0] % 1 || v[0] < 0 ? 0 : P(v[0])); let s = 0; const lo = v.length > 1 ? Math.max(0, Math.ceil(v[0])) : 0, hi = v[v.length - 1]; for (let k = lo; k <= hi && k < lo + 1e4; k++) s += P(k); return num(s); }); }
        if (FNS.has(w) && !['pdf', 'cdf'].includes(w)) return norm(['call', w, [V('$o'), ...X.map((_, i) => V('$x' + i))]], E, {...sub, $o: o, ...Object.fromEntries(X.map((x, i) => ['$x' + i, x]))});
        bad(`I don't know “.${a[2]}”.`); }
      case 'cmp': { const xs = a[1].map(N); return ew(xs, ys => { if (ys.some(y => y[0] === 'pt')) bad('Points can\'t be compared.'); if (ys.every(isN)) return num(+a[2].every((o, i) => test(o, ys[i][1], ys[i + 1][1]))); return ['cmp', ys, a[2]]; }); }
      case 'piece': { const flat = []; a[1].forEach(([c, v]) => flat.push(N(c), N(v))); if (a[2]) flat.push(N(a[2]));
        return ew(flat, xs => { const build = pick => { const P = []; let els = a[2] ? pick(xs[xs.length - 1]) : null; for (let i = 0; i < a[1].length; i++) { const c = xs[2 * i], v = pick(xs[2 * i + 1]); if (isN(c)) { if (c[1]) { els = v; break; } continue; } P.push([c, v]); } return P.length ? ['if', P, els] : els || num(NaN); };
          const pt = xs.find((x, i) => x[0] === 'pt'); return pt ? ['pt', ...pt.slice(1).map((_, i) => build(v => v[0] === 'pt' ? v[i + 1] : v))] : build(v => v); }); }
      case 'pt': return ew(a.slice(1).map(N), xs => { if (xs.some(x => x[0] === 'pt')) bad('A point\'s coordinates have to be numbers.'); if (xs.length > 3) bad('A point has two or three coordinates.'); return ['pt', ...xs]; });
      case 'call': {
        const f = a[1], X = a[2].map(N);
        if (!X.length) { if (f === 'normaldist') return ['dist', 'normal', num(0), num(1)]; if (f === 'uniformdist') return ['dist', 'uniform', num(0), num(1)]; bad(`${f}( ) needs something inside.`); }
        const one = X.length === 1 && X[0] instanceof L ? X[0] : X.length > 1 && !X.some(x => x instanceof L) ? new L(X) : X[0];
        if (STAT[f] && (f !== 'gcd' && f !== 'lcm' || X.length === 1)) { if (one instanceof L) { if (f === 'length' || f === 'count') return num(one.a.length); if (!one.a.length) return num(f === 'total' ? 0 : NaN); if (one.a.every(isN)) return num(STAT[f](nums(one)));
            if (f === 'total') return one.a.reduce((s, v) => op('+', s, v)); if (f === 'mean') return op('/', one.a.reduce((s, v) => op('+', s, v)), num(one.a.length)); if (f === 'min' || f === 'max') return one.a.reduce((s, v) => ['call', f, [s, v]]); bad(`${f} needs a list of numbers.`); }
          if ((f === 'min' || f === 'max') && X.length > 1) return ew(X, xs => xs.reduce((s, v) => call(f, s, v))); return norm(['call', f, [V('$l')]], E, {$l: new L([X[0]])}); }
        if (STAT2[f]) return num(STAT2[f](nums(X[0]), nums(X[1] || bad(`${f} needs two lists.`))));
        if (f === 'quantile' || f === 'quartile') { const l = nums(X[0]); if (!X[1]) bad(`${f} needs a list and a number.`); return ew([X[1]], ([q]) => num(f === 'quantile' ? quant(l, q[1]) : quart(l, Math.round(q[1])))); }
        if (f === 'sort') { if (!X[1]) return new L(srt(nums(X[0])).map(num)); const k = nums(X[1]); return new L(X[0].a.map((v, i) => [k[i], v]).sort((p, q) => p[0] - q[0]).map(p => p[1])); }
        if (f === 'unique') return new L([...new Set(nums(X[0]))].map(num)); if (f === 'shuffle') { let s = 7; return new L(X[0].a.map(v => [(s = s * 16807 % 2147483647), v]).sort((p, q) => p[0] - q[0]).map(p => p[1])); }
        if (f === 'join') return new L([].concat(...X.map(x => x instanceof L ? x.a : [x]))); if (f === 'repeat') return new L(Array.from({length: Math.max(0, Math.min(5000, X[1][1]))}, () => X[0]));
        if (f === 'distance' || f === 'midpoint' || f === 'dot' || f === 'cross') return ew(X, ([p, q]) => { if (!q || p[0] !== 'pt' || q[0] !== 'pt') bad(`${f} needs two points.`); if (f === 'midpoint') return op('/', op('+', p, q), num(2)); if (f === 'dot') return op('*', p, q);
          if (f === 'cross') { const [, a1, a2, a3 = num(0)] = p, [, b1, b2, b3 = num(0)] = q, m = (s, t, u, v) => mk('-', mk('*', s, t), mk('*', u, v)); return ['pt', m(a2, b3, a3, b2), m(a3, b1, a1, b3), m(a1, b2, a2, b1)]; }
          const d = op('-', p, q); return call('sqrt', op('*', d, d)); });
        if (f === 'polygon' || f === 'triangle') return ['shape', 'polygon', ...(X[0] instanceof L && X.length === 1 ? X[0].a : X[0] instanceof L ? X[0].a.map((x, i) => ['pt', x, X[1].a[i]]) : X)];
        if (['segment', 'vector', 'sphere', 'circle'].includes(f)) return ew(X, xs => { if (xs.length !== 2) bad(`${f} needs two things in the brackets.`); return ['shape', f, ...xs]; });
        if (f === 'histogram' || f === 'dotplot' || f === 'boxplot') return ['shape', f, new L(nums(X[0]).map(num)), X[1] || num(f === 'histogram' ? 1 : 0)];
        if (/dist$/.test(f)) { if (f === 'tdist') bad('tdist isn\'t in this calculator yet.'); return ew(X, xs => ['dist', f.slice(0, -4), xs[0], xs[1] || num(f === 'binomialdist' ? .5 : 1)]); }
        if (X.length > 2 || (X.length > 1 && ['sin', 'cos', 'tan', 'sqrt', 'ln', 'abs', 'floor', 'ceil', 'exp'].includes(f))) bad(`${f} takes one value.`);
        return ew(X, xs => { if (f === 'abs' && xs[0][0] === 'pt') return call('sqrt', op('*', xs[0], xs[0])); if (xs.some(x => x[0] === 'pt' || x[0] === 'shape' || x[0] === 'dist')) bad(`${f} needs a number, not a point.`);
          if (['nCr', 'nPr', 'mod', 'gcd', 'lcm'].includes(f) && xs.length < 2) bad(`${f} needs two values.`);
          if (E.deg && TRIG.includes(f)) { const u = xs[0]; if (isN(u) && u[1] % 15 === 0) { const r = F[f](u[1] * Math.PI / 180); return num(Math.abs(r) > 1e15 ? NaN : +r.toFixed(15)); } return call(f, mk('*', u, num(Math.PI / 180))); } if (E.deg && ARC.includes(f)) return mk('*', call(f, xs[0]), num(180 / Math.PI));
          return f === 'exp' ? mk('^', num(Math.E), xs[0]) : call(f, ...xs); });
      }
    }
    bad('I can\'t work this out.');
  }
  const test = (o, a, b) => o === '<' ? a < b : o === '>' ? a > b : o === '<=' ? a <= b : o === '>=' ? a >= b : o === '!=' ? a !== b : Math.abs(a - b) < 1e-12 * Math.max(1, Math.abs(a));
  /* after putting something in: work out whatever became plain numbers */
  function fold(a){
    if (!Array.isArray(a) || a[0] === 'num' || a[0] === 'var') return a;
    if (['+', '-', '*', '/', '^', 'neg'].includes(a[0])) return mk(a[0], fold(a[1]), a[2] && fold(a[2]));
    if (a[0] === 'call') return call(a[1], ...a[2].map(fold));
    if (a[0] === 'oddpow') { const x = fold(a[1]); return isN(x) ? num(F.oddpow(x[1], a[2], a[3])) : ['oddpow', x, a[2], a[3]]; }
    if (a[0] === 'pt') return ['pt', ...a.slice(1).map(fold)];
    const b = a.map(x => Array.isArray(x) ? foldIn(x) : x);
    if (!free(b).size && !has(b, n => n[0] === '$' && !bound(b).has(n))) return num(+fn(b, [])());
    return b;
  }
  const foldIn = x => typeof x[0] === 'string' ? fold(x) : x.map(y => Array.isArray(y) ? foldIn(y) : y);
  const bound = a => { const s = new Set(); (function go(a){ if (!Array.isArray(a)) return; if (['sum', 'prod', 'int', 'nd'].includes(a[0])) s.add(a[1]); a.forEach(go); })(a); return s; };

  /* ---------- a finished formula as a JavaScript function ---------- */
  const id = n => 'v' + n.replace(/[^A-Za-z0-9]/g, c => '_' + c.charCodeAt(0));
  function code(a){
    switch (a[0]) {
      case 'num': return Object.is(a[1], NaN) ? 'NaN' : `(${a[1]})`;
      case 'var': return id(a[1]);
      case '+': case '-': case '*': case '/': return `(${code(a[1])}${a[0]}${code(a[2])})`;
      case 'neg': return `(-${code(a[1])})`;
      case '^': return isN(a[2]) && a[2][1] === 2 && a[1][0] === 'var' ? `(${code(a[1])}*${code(a[1])})` : `F.pow(${code(a[1])},${code(a[2])})`;
      case 'oddpow': return `F.oddpow(${code(a[1])},${a[2]},${a[3]})`;
      case 'call': return `F.${a[1]}(${a[2].map(code).join(',')})`;
      case 'cmp': return '(' + a[2].map((o, i) => o === '=' ? `Math.abs(${code(a[1][i])}-${code(a[1][i + 1])})<1e-12` : `${code(a[1][i])}${o === '!=' ? '!==' : o}${code(a[1][i + 1])}`).join('&&') + ')';
      case 'if': return '(' + a[1].map(([c, v]) => `${code(c)}?${code(v)}:`).join('') + (a[2] ? code(a[2]) : 'NaN') + ')';
      case 'sum': case 'prod': case 'int': return `F.${{sum: 'S', prod: 'M', int: 'I'}[a[0]]}(${code(a[2])},${code(a[3])},${id(a[1])}=>${code(a[4])})`;
      case 'nd': return `F.N(${id(a[1])}=>${code(a[2])},${code(a[3])})`;
    }
    bad('I can\'t work this out.');
  }
  const fn = (a, ps) => new Function('F', `return (${ps.map(id).join(',')})=>${Array.isArray(a) && a[0] === 'rows' ? '[' + a[1].map(code).join(',') + ']' : code(a)}`)(F);

  /* ---------- y_1 ~ m x_1 + b: least squares ---------- */
  function regress(l, r, ps){
    const A = l instanceof L ? l.a : [l], B = r instanceof L ? r.a : [r], n = l instanceof L && r instanceof L ? Math.min(A.length, B.length) : Math.max(A.length, B.length), rows = [];
    for (let i = 0; i < n; i++) { const p = A[A.length === 1 ? 0 : i], q = B[B.length === 1 ? 0 : i]; if (isN(p) && !isFinite(p[1])) continue; rows.push(mk('-', q, p)); }
    if (!rows.length) bad('There are no numbers to fit yet.'); if (rows.length < ps.length) bad(`${ps.length} unknowns need at least ${ps.length} points.`);
    const f = fn(['rows', rows], ps), m = ps.length, sse = v => { let s = 0; for (const e of v) s += e * e; return s === s ? s : Infinity; };
    const lm = p => { let v = f(...p), s = sse(v), k = 1e-3; for (let it = 0; it < 200 && isFinite(s); it++) {
        const J = p.map((x, j) => { const h = 1e-6 * Math.max(1e-3, Math.abs(x)), a = [...p], b = [...p]; a[j] += h; b[j] -= h; const u = f(...a), w = f(...b); return u.map((y, i) => (y - w[i]) / (2 * h)); });
        const G = J.map(a => J.map(b => a.reduce((t, y, i) => t + y * b[i], 0))), g = J.map(a => a.reduce((t, y, i) => t + y * v[i], 0)); let better = false;
        for (let q = 0; q < 12; q++) { const M = G.map((row, i) => row.map((y, j) => i === j ? y * (1 + k) + 1e-300 : y)), d = solve(M, g); if (d) { const t = p.map((x, i) => x - d[i]), w = f(...t), z = sse(w); if (z < s) { const small = s - z <= 1e-15 * s; p = t; v = w; s = z; k = Math.max(k / 10, 1e-15); better = !small; break; } } k *= 6; }
        if (!better) break; }
      const J = p.map((x, j) => { const h = 1e-4 * Math.max(1, Math.abs(x)), a = [...p], b = [...p]; a[j] += h; b[j] -= h; const u = f(...a), w = f(...b); return u.map((y, i) => (y - w[i]) / (2 * h)); }), d = isFinite(s) && solve(J.map(a => J.map(b => a.reduce((t, y, i) => t + y * b[i], 0))), J.map(a => a.reduce((t, y, i) => t + y * v[i], 0)));
      if (d) { const t = p.map((x, i) => x - d[i]), z = sse(f(...t)); if (z <= s * (1 + 1e-12)) { p = t; s = z; } }   // one last full step: exact for straight lines and polynomials
      return {p, s}; };
    let best = {s: Infinity}, seed = 1; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647, y = A.filter(isN).map(a => a[1]), sst = y.length === A.length && y.length ? y.reduce((t, w) => t + (w - avg(y)) ** 2, 0) : 0; let same = 0;
    for (let k = 0; k < 60; k++) { const p = k === 0 ? ps.map(() => 1) : ps.map(() => (rnd() < .4 ? -1 : 1) * Math.pow(10, rnd() * (k < 20 ? 1.5 : 4) - (k < 20 ? 1 : 2))), r = lm(p); if (isFinite(best.s) && Math.abs(r.s - best.s) <= 1e-7 * (best.s + 1e-12)) same++; else if (r.s < best.s) { best = r; same = 0; } if (best.s <= 1e-14 * (sst || 1) || same >= 4) break; }
    if (!best.p) bad('I couldn\'t fit that. Check for missing numbers.');
    const tidy = best.p.map(x => { const t = +x.toPrecision(10), q = Math.round(t * 1e9) / 1e9; return Math.abs(t - q) < 1e-11 ? q : t; });
    return {params: Object.fromEntries(ps.map((n, i) => [n, sse(f(...tidy)) <= best.s * (1 + 1e-9) + 1e-18 ? tidy[i] : best.p[i]])), r2: sst ? 1 - best.s / sst : null, resid: f(...best.p).map(x => -x)};
  }
  function solve(M, g){ const n = g.length, A = M.map((r, i) => [...r, g[i]]); for (let i = 0; i < n; i++) { let k = i; for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[k][i])) k = j; if (!A[k][i]) return null; [A[i], A[k]] = [A[k], A[i]]; for (let j = i + 1; j < n; j++) { const q = A[j][i] / A[i][i]; if (q) for (let c = i; c <= n; c++) A[j][c] -= q * A[i][c]; } } const x = Array(n); for (let i = n - 1; i >= 0; i--) { let s = A[i][n]; for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c]; x[i] = s / A[i][i]; } return x.every(isFinite) ? x : null; }

  /* ---------- the same formula for GeoGebra ---------- */
  const NO = Symbol('no');   // GeoGebra has no such function: engine.js draws it from points instead
  const gn = v => { if (!isFinite(v)) throw NO; const s = String(v); if (!/e/.test(s)) return v < 0 ? `(${s})` : s; const [m, e] = s.split('e'); return `(${m}*10^(${+e}))`; };
  const GF = {arcsin: 'asin', arccos: 'acos', arctan: 'atan', arcsinh: 'asinh', arccosh: 'acosh', arctanh: 'atanh', sign: 'sgn', ln: 'ln'};
  function ggb(a, map){
    const g = x => ggb(x, map), c = () => a[2].map(g);
    switch (a[0]) {
      case 'num': return gn(a[1]);
      case 'var': if (map && map[a[1]]) return map[a[1]]; if (a[1][0] === '$') throw NO; return a[1];
      case '+': case '-': case '*': case '/': return `(${g(a[1])}${a[0]}${g(a[2])})`;
      case 'neg': return `(-${g(a[1])})`;
      case '^': return `(${g(a[1])}^(${g(a[2])}))`;
      case 'oddpow': { const r = a[3] === 3 ? `cbrt(${g(a[1])})` : `nroot(${g(a[1])},${a[3]})`; return a[2] === 1 ? r : a[2] < 0 ? `(1/(${r}^${-a[2]}))` : `(${r}^${a[2]})`; }
      case 'if': return `If(${a[1].map(([q, v]) => `${g(q)},${g(v)}`).join(',')}${a[2] ? ',' + g(a[2]) : ''})`;
      case 'cmp': return '(' + a[2].map((o, i) => `${g(a[1][i])}${o === '=' ? '==' : o === '~' ? NOPE() : o}${g(a[1][i + 1])}`).join(' && ') + ')';
      case 'call': { const f = a[1], x = c();
        if (f === 'log') return x[1] ? `(ln(${x[0]})/ln(${x[1]}))` : `log10(${x[0]})`; if (f === 'mod') return `(${x[0]}-${x[1]}*floor(${x[0]}/${x[1]}))`; if (f === 'min' || f === 'max') return `((${x[0]}+${x[1]}${f === 'min' ? '-' : '+'}abs(${x[0]}-${x[1]}))/2)`;
        if (f === 'normpdf') return `(exp(-((${x[0]}-${x[1]})^2)/(2*${x[2]}^2))/(${x[2]}*2.5066282746310002))`; if (f === 'normcdf') return `(0.5*(1+erf((${x[0]}-${x[1]})/(${x[2]}*1.4142135623730951))))`;
        if (f === 'arccot') return `(1.5707963267948966-atan(${x[0]}))`; if (f === 'arcsec' || f === 'arccsc') return `${f === 'arcsec' ? 'acos' : 'asin'}(1/${x[0]})`;
        if (['nCr', 'nPr', 'gcd', 'lcm', 'fact'].includes(f) || (f === 'round' && x[1])) throw NO; return `${GF[f] || f}(${x[0]})`; }
    }
    throw NO;
  }
  const NOPE = () => { throw NO; };

  const show = n => { const [a, b] = n.split('_'), g = {theta: 'θ', pi: 'π', alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', lambda: 'λ', mu: 'μ', omega: 'ω', phi: 'φ', sigma: 'σ', epsilon: 'ε', rho: 'ρ', tau: 'τ'}[a] || a; return b ? g + [...b].map(c => '₀₁₂₃₄₅₆₇₈₉'[c] || c).join('') : g; };
  const tex = n => { const [a, b] = n.split('_'); return (a.length > 1 ? '\\' + a + (b ? '' : ' ') : a) + (b ? `_{${b}}` : ''); };
  /* 0.3333333333, 1.2×10⁻⁹ */
  const say = v => { if (typeof v !== 'number' || v !== v) return 'undefined'; if (!isFinite(v)) return v < 0 ? '−∞' : '∞'; if (v && (Math.abs(v) >= 1e12 || Math.abs(v) < 1e-6)) { if (Math.abs(v) < 1e-15) return '0'; const [m, e] = v.toExponential(6).split('e'); return `${+m} × 10${[...String(+e)].map(c => c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]).join('')}`.replace('-', '−'); } return String(+v.toPrecision(11)).replace('-', '−'); };
  const api = {sci: false, parse, norm, fn, ggb, NO, L, Bad, Undef, has, free, subst, isN, num, V, mk, regress, show, tex, say, F, deriv, FNS};
  return api;
})();
if (typeof module !== 'undefined') module.exports = ZL;
