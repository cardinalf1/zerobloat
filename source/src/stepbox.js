/* Stepping through code, the worker's half (src/runbox.js loads it; src/steps.js draws it). It only records: after the run, the app walks through the recording.
   A step is JSON: {l: line about to run, k: 'l' line | 'r' a function gives back | 'x' error | 'e' the end, f: [frames, oldest first: {n: name, l: line, v: [[name, value]]}],
   h: {id: object}, r: value given back, x: error text, m: frames left out, o: how much had been printed}.
   A value is a number (an id in h) or [kind, text], kind: n number, s text, b true/false/none, o anything else.
   An object is {k: 'seq'|'set'|'map'|'obj', t: type, v: items, n: how many there really are}.
   Python has sys.settrace. Java has nothing like it, so the source gets recording calls written into it (instrument), never on a new line, so line numbers stay right. */
self.zbSteps = (function(){
  'use strict';
  var MAX = 1000, SIZE = 5e6;
  var PY = [
    'class _Halt(BaseException): pass',
    'def _tracer():',
    '    import json, types, enum, collections',
    '    from js import zbStep as _st',
    '    ids, keep, S = {}, [], {"n": 0, "size": 0, "fly": None, "last": None}',
    '    FN = (types.FunctionType, types.BuiltinFunctionType, types.MethodType, type)',
    '    def cut(s, m=160): return s if len(s) <= m else s[:m] + "\\u2026"',
    '    def text(e):',
    '        try: s = str(e)',
    '        except BaseException: s = ""',
    '        return cut(type(e).__name__ + (": " + s if s else ""), 300)',
    '    def enc(v, heap, todo):',
    '        if v is None or v is True or v is False: return ["b", repr(v)]',
    '        t = type(v)',
    '        if isinstance(v, enum.Enum): return ["o", t.__name__ + "." + str(v._name_)]',
    '        if isinstance(v, int): return ["n", int.__repr__(v) if v.bit_length() < 500 else "a whole number with about " + str(int(v.bit_length() * 0.30103) + 1) + " digits"]',
    '        if isinstance(v, float): return ["n", float.__repr__(v)]',
    '        if t is complex: return ["n", repr(v)]',
    '        if isinstance(v, str): return ["s", cut(str.__repr__(v[:200]))]',
    '        if isinstance(v, (bytes, range, slice)): return ["o", cut(repr(v))]',
    '        if isinstance(v, type): return ["o", "class " + v.__name__]',
    '        if isinstance(v, FN): return ["o", "function " + getattr(v, "__name__", "")]',
    '        if isinstance(v, types.ModuleType): return ["o", "module"]',
    '        if isinstance(v, types.GeneratorType): return ["o", "generator " + v.__name__]',
    '        mine = t.__module__ == "__main__"',
    '        if isinstance(v, BaseException) and not mine: return ["o", text(v)]',
    '        if not mine and not isinstance(v, (list, tuple, dict, set, frozenset, collections.deque, type({}.keys()), type({}.values()), type({}.items()))):',
    '            if t.__module__ == "builtins": return ["o", t.__name__.replace("_", " ")]',
    '            try: return ["o", cut(repr(v), 400)]',
    '            except BaseException: return ["o", t.__name__]',
    '        r = ids.get(id(v))',
    '        if r is None: r = ids[id(v)] = len(ids) + 1; keep.append(v)',   // kept alive, so an id is never used twice
    '        if r not in heap:',
    '            if len(heap) >= 150: return ["o", "\\u2026"]',
    '            heap[r] = None; todo.append((r, v))',
    '        return r',
    '    def body(v, E):',
    '        t = type(v); name = t.__name__',
    '        if isinstance(v, dict): return {"k": "map", "t": name, "n": dict.__len__(v), "v": [[E(a), E(b)] for a, b in _first(dict.items(v), 40)]}',
    '        if isinstance(v, tuple) and isinstance(getattr(t, "_fields", None), tuple): return {"k": "obj", "t": name, "n": len(t._fields), "v": [[str(a), E(b)] for a, b in _first(zip(t._fields, tuple.__iter__(v)), 40)]}',
    '        for c, k in ((list, "seq"), (tuple, "seq"), (collections.deque, "seq"), (set, "set"), (frozenset, "set")):',
    '            if isinstance(v, c): return {"k": k, "t": name, "n": c.__len__(v), "v": [E(x) for x in _first(c.__iter__(v), 50)]}',
    '        if t.__module__ != "__main__": return {"k": "seq", "t": name, "n": len(v), "v": [E(x) for x in _first(v, 50)]}',
    '        at = {}',
    '        for c in reversed(t.__mro__):',
    '            sl = c.__dict__.get("__slots__", ())',
    '            for s in ((sl,) if isinstance(sl, str) else tuple(sl)):',
    '                try: at[s] = object.__getattribute__(v, s)',
    '                except BaseException: pass',
    '        at.pop("__dict__", None); at.pop("__weakref__", None)',
    '        try: at.update(object.__getattribute__(v, "__dict__"))',
    '        except BaseException: pass',
    '        return {"k": "obj", "t": name, "n": len(at), "v": [[str(a), E(b)] for a, b in _first(at.items(), 40)]}',
    '    def show(k, v):',
    '        if k[:1] == "." or (k[:2] == "__" and k[-2:] == "__") or isinstance(v, types.ModuleType): return False',
    '        return not (isinstance(v, FN) and getattr(v, "__name__", None) == k)',
    '    def snap(f, k, ret=None, err=None):',
    '        if S["n"] >= ' + MAX + ' or S["size"] > ' + SIZE + ': S["fly"] = f; _st("!"); raise _Halt()',
    '        heap, todo, fr, g = {}, [], [], f',
    '        E = lambda v: enc(v, heap, todo)',
    '        while g:',
    '            if g.f_code.co_filename == "main.py" and g.f_code.co_name not in SKIP: fr.append(g)',
    '            g = g.f_back',
    '        fr.reverse(); more = max(0, len(fr) - 24)',
    '        if more: fr = fr[:2] + fr[2 + more:]',
    '        out = []',
    '        for g in fr:',
    '            nm = g.f_code.co_name; me = {"n": "" if nm == "<module>" else "lambda" if nm == "<lambda>" else nm, "l": g.f_lineno, "v": [[a, E(b)] for a, b in _first((x for x in list(g.f_locals.items()) if show(*x)), 40)]}',
    '            out.append(me)',
    '        s = {"l": f.f_lineno, "k": k, "f": out, "h": heap, "m": more}',
    '        if ret is not None: s["r"] = E(ret[0])',
    '        if err: s["x"] = err',
    '        while todo:',
    '            r, v = todo.pop(0)',
    '            try: heap[r] = body(v, E)',
    '            except Exception: heap[r] = {"k": "obj", "t": type(v).__name__, "n": 0, "v": []}',
    '        s = json.dumps(s); S["n"] += 1; S["size"] += len(s); _st(s)',
    '    def t(f, ev, arg):',
    '        try:',
    '            if ev == "call": return t if f.f_code.co_filename == "main.py" and f.f_code.co_name not in SKIP else None',
    '            if ev == "line": S["fly"] = None; snap(f, "l")',
    '            elif ev == "exception":',
    '                S["fly"] = f; e = arg[1]',
    '                if not isinstance(e, (StopIteration, StopAsyncIteration, GeneratorExit, SystemExit, _Need, _Halt)) and e is not S["last"]: S["last"] = e; snap(f, "x", err=text(e))',
    '            elif ev == "return":',
    '                if S["fly"] is f: S["fly"] = None',
    '                elif f.f_code.co_name == "<module>": snap(f, "e")',
    '                elif not (arg is None and f.f_code.co_flags & 0x20): snap(f, "r", ret=(arg,))',
    '        except RecursionError: pass',
    '        return t',
    '    return t',
    'SKIP = ("<genexpr>", "<listcomp>", "<dictcomp>", "<setcomp>")',
    'def _first(it, n):',
    '    out = []',
    '    for x in it:',
    '        if len(out) >= n: break',
    '        out.append(x)',
    '    return out',
    'def _run_steps(code, seed):',
    '    global _steps',
    '    _steps = _tracer()',
    '    try: return _run(code, seed)',
    '    finally: sys.settrace(None); _steps = None'].join('\n');

  /* ---------- Java: writes the recording calls into the source ---------- */
  var OPEN = {'(': 1, '[': 1, '{': 1}, SHUT = {')': 1, ']': 1, '}': 1}, NUM = /^(byte|short|int|long|float|double|char)$/, PRIM = /^(byte|short|int|long|float|double|char|boolean)$/;
  var WORDS = /^(if|else|while|do|for|switch|case|return|throw|break|continue|try|catch|finally|new|this|super|instanceof|assert|synchronized|yield|class|interface|enum|void|null|true|false|import|package|default|extends|implements|throws|public|private|protected|static|final|abstract|native|transient|volatile|strictfp)$/;
  var MODS = /^(public|private|protected|static|final|abstract|native|synchronized|transient|volatile|strictfp|default|sealed)$/, ID = /^[A-Za-z_$]/;
  /* safe: leave out what can stop a correct program from compiling (values given back, variables with no first value, the last look before a method ends) */
  function instrument(code, safe){
    var b = code.replace(/\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*|"""[\s\S]*?(?:"""|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?/g, function(m){ return (m[0] === '/' ? ' ' : '0').repeat(m.length); });
    var T = [], m, re = /[A-Za-z_$][\w$]*|\d[\w.]*|->|::|\S/g, ln = 1, at = 0, put = [], classes = {};
    while ((m = re.exec(b))) { for (; at < m.index; at++) if (code[at] === '\n') ln++; T.push({s: m[0], i: m.index, e: re.lastIndex, l: ln}); }
    if (T.length > 60000) throw new Error('too long');
    var N = T.length, s = function(i){ return i < N ? T[i].s : ''; }, ins = function(p, x){ put.push([p, put.length, x]); };
    for (var q = 0; q < N; q++) if (T[q].s === 'class' && s(q - 1) !== '.' && ID.test(s(q + 1))) classes[s(q + 1)] = 1;
    var bad = function(){ throw new Error('not understood'); };
    function match(i){ for (var d = 0; i < N; i++) { if (OPEN[T[i].s]) d++; else if (SHUT[T[i].s] && !--d) return i; } return bad(); }
    function args(i){   // after <...>, or -1 when it is only "less than"
      for (var d = 0; i < N; i++) { var x = T[i].s; if (x === '<') d++; else if (x === '>') { if (!--d) return i + 1; } else if (!(ID.test(x) || /^[,.?\[\]&@]$/.test(x))) return -1; }
      return -1;
    }
    function notes(i){ while (s(i) === '@' && s(i + 1) !== 'interface' || s(i) === 'final') { if (s(i) === 'final') { i++; continue; } i += 2; while (s(i) === '.') i += 2; if (s(i) === '(') i = match(i) + 1; } return i; }
    function type(i){
      if (!ID.test(s(i)) || WORDS.test(s(i))) return -1;
      i++; while (true) { if (s(i) === '<') { i = args(i); if (i < 0) return -1; } if (s(i) === '.' && ID.test(s(i + 1))) i += 2; else break; }
      while (s(i) === '[' && s(i + 1) === ']') i += 2;
      return i;
    }
    function upto(i, stop){   // the next of these at this level
      for (; i < N; i++) { if (stop.indexOf(T[i].s) >= 0) return i; if (OPEN[T[i].s]) i = match(i); else if (SHUT[T[i].s]) return bad(); }
      return bad();
    }
    var sets = function(i, j, c){ var out = ''; c.vars.forEach(function(v){ if (v.un) for (var k = i; k < j; k++) if (T[k].s === v.n && s(k - 1) !== '.' && s(k + 1) === '=' && s(k + 2) !== '=') { out += 'ZbT.set("' + v.n + '");'; break; } }); return out; };
    var kid = function(c){ return {vars: c.vars.slice(), extra: c.extra, wrap: c.wrap}; };
    function vals(c){
      var seen = {}, L = []; c.vars.concat(c.extra || []).slice().reverse().forEach(function(v){ if (!seen[v.n]) { seen[v.n] = 1; if (!v.hide) L.unshift(v); } });
      return '"' + L.map(function(v){ return (v.un ? '?' : '') + v.n; }).join(',') + '",new Object[]{' + L.map(function(v){ return v.n; }).join(',') + '}';
    }
    var step = function(i, c){ return 'ZbT.s(' + T[i].l + ',' + vals(c) + ');'; }, look = function(i, c){ return 'ZbT.c(' + T[i].l + ',' + vals(c) + ')&&('; };
    // "int a = 1, b, c[] = {..}": from the first name to the ; (or : or ) ) that ends it
    function names(i, first, fixed, c, field){
      while (true) {
        var n = s(i), j = i + 1, dims = 0; if (!ID.test(n)) bad(); while (s(j) === '[' && s(j + 1) === ']') { j += 2; dims++; }
        var v = {n: n}; c.vars.push(v);
        if (s(j) === '=') { for (j++; ; j++) { if (s(j) === '<') { var a = args(j); if (a > 0) j = a; } if (s(j) === ',' || s(j) === ';' || s(j) === ')') break; if (OPEN[s(j)]) j = match(j); else if (j >= N || SHUT[s(j)]) bad(); } }
        else if (!field) { if (fixed || safe) v.hide = true; else { v.un = true; ins(T[j - 1].e, first === 'boolean' && !dims ? '=false' : NUM.test(first) && !dims ? '=0' : '=null'); } }
        if (s(j) !== ',') return j; i = j + 1;
      }
    }
    function local(i){   // is a variable declared here? where are its type and its name?
      var t = notes(i), e = type(t); if (e < 0 || !ID.test(s(e)) || WORDS.test(s(e)) || s(e) === 'instanceof') return null;
      var x = s(e + 1); if (!/^[=;,:\[]$/.test(x) || x === '=' && s(e + 2) === '=') return null;
      var fixed = false; for (var k = i; k < t; k++) if (s(k) === 'final') fixed = true;
      return {name: e, first: s(e - 1) === ']' ? 'x[]' : s(t), fixed: fixed};
    }
    function block(i, c, before){ if (s(i) !== '{') bad(); var end = match(i), ok = true, j = i + 1; if (before) ins(T[i].e, before); while (j < end) { var r = stmt(j, c); j = r.end; ok = r.ok; } return {end: end + 1, ok: ok}; }
    function sub(i, c, before){ c = kid(c); if (s(i) === '{') return block(i, c, before); ins(T[i].i, '{' + (before || '')); var r = stmt(i, c); ins(T[r.end - 1].e, '}'); return r; }
    function stmt(i, c, quiet){
      var x = s(i), r, r2, e, j, k, go = function(){ if (!quiet) ins(T[i].i, step(i, c)); };
      if (x === '{') return block(i, kid(c));
      if (x === ';') return {end: i + 1, ok: true};
      if (ID.test(x) && s(i + 1) === ':' && x !== 'default') { go(); r = stmt(i + 2, c, true); return {end: r.end, ok: false}; }
      if (x === 'if') { go(); e = match(i + 1); r = sub(e + 1, c, sets(i + 2, e, c)); if (s(r.end) !== 'else') return {end: r.end, ok: true}; r2 = sub(r.end + 1, c); return {end: r2.end, ok: r.ok || r2.ok}; }
      if (x === 'while') {
        e = match(i + 1); var ever = e === i + 3 && s(i + 2) === 'true'; if (ever) go(); else { ins(T[i + 1].e, look(i, c)); ins(T[e].i, ')'); }
        r = sub(e + 1, c, sets(i + 2, e, c)); return {end: r.end, ok: !ever};
      }
      if (x === 'do') { r = sub(i + 1, c); if (s(r.end) !== 'while') bad(); e = match(r.end + 1); var on = e === r.end + 3 && s(r.end + 2) === 'true'; if (!on) { ins(T[r.end + 1].e, look(r.end, c)); ins(T[e].i, ')'); } return {end: e + 2, ok: r.ok && !on}; }
      if (x === 'for') {
        go(); e = match(i + 1); k = kid(c); var d = s(i + 2) === ';' ? null : local(i + 2);
        if (d && s(d.name + 1) === ':') { k.vars.push({n: s(d.name)}); r = sub(e + 1, k, step(i, k)); return {end: r.end, ok: true}; }
        j = d ? names(d.name, d.first, d.fixed, k) : upto(i + 2, [';']); if (s(j) !== ';') bad(); var j2 = upto(j + 1, [';']), endless = j2 === j + 1 || j2 === j + 2 && s(j + 1) === 'true';
        if (!endless) { ins(T[j].e, look(i, k)); ins(T[j2].i, ')'); }
        r = sub(e + 1, k, sets(i + 2, e, k)); return {end: r.end, ok: !endless};
      }
      if (x === 'switch') {
        go(); e = match(i + 1); var z = match(e + 1), done = true, def = false; j = e + 2; r = {ok: true};
        if (s(e + 1) !== '{') bad(); var any = false; k = kid(c);
        while (j < z) {
          if (s(j) === 'case' || s(j) === 'default') { if (s(j) === 'default') def = true; k = kid(c); j = upto(j, [':', '->']); if (s(j++) === ':') continue; if (s(j) === '{') { r = block(j, k); any = any || r.ok; j = r.end; } else { if (s(j) !== 'throw') any = true; j = upto(j, [';']) + 1; } r = {ok: false}; continue; }
          if (s(j) === 'break') any = true; r = stmt(j, k); j = r.end;
        }
        return {end: z + 1, ok: !def || any || r.ok};
      }
      if (x === 'try') {
        go(); k = kid(c); j = i + 1;
        if (s(j) === '(') { e = match(j); for (var p = j + 1; p < e; ) { var w = local(p); if (w) { k.vars.push({n: s(w.name)}); } while (p < e && s(p) !== ';') p = OPEN[s(p)] ? match(p) + 1 : p + 1; p++; } j = e + 1; }
        r = block(j, k); var ok = r.ok; j = r.end;
        while (s(j) === 'catch') { e = match(j + 1); k = kid(c); k.vars.push({n: s(e - 1)}); r = block(e + 1, k); ok = ok || r.ok; j = r.end; }
        if (s(j) === 'finally') { r = block(j + 1, kid(c)); ok = ok && r.ok; j = r.end; }
        return {end: j, ok: ok};
      }
      if (x === 'synchronized' && s(i + 1) === '(') { go(); r = block(match(i + 1) + 1, kid(c)); return r; }
      if (x === 'return') { go(); e = upto(i, [';']); if (e > i + 1 && c.wrap && !safe) { ins(T[i + 1].i, ' ZbT.r('); ins(T[e].i, ')'); } return {end: e + 1, ok: false}; }
      if (x === 'throw' || x === 'break' || x === 'continue' || x === 'yield' && s(i + 1) !== '=') { go(); return {end: upto(i, [';']) + 1, ok: false}; }
      for (j = notes(i); /^(abstract|static|sealed|strictfp)$/.test(s(j)); ) j = notes(j + 1);
      if (kindAt(j)) return {end: klass(j), ok: true};
      var v = local(i);
      if (v) { if (s(v.name + 1) === ':') bad(); go(); var had = c.vars.length; j = names(v.name, v.first, v.fixed, c); if (s(j) !== ';') bad(); ins(T[j].e, c.vars.slice(had).filter(function(y){ return y.un; }).map(function(y){ return 'ZbT.un("' + y.n + '");'; }).join('') + sets(i, j, {vars: c.vars.slice(0, had)})); return {end: j + 1, ok: true}; }
      if (/^(else|case|catch|finally|default)$/.test(x) || SHUT[x]) bad();
      go(); e = upto(i, [';']); ins(T[e].e, sets(i, e, c)); return {end: e + 1, ok: true};
    }
    function kindAt(i){ var x = s(i); return x === 'class' || x === 'interface' || x === 'enum' ? x : x === '@' && s(i + 1) === 'interface' ? 'note' : x === 'record' && ID.test(s(i + 1)) && /^[(<]$/.test(s(i + 2)) ? 'record' : ''; }
    function params(i, e){ var L = []; while (i < e) { i = notes(i); i = type(i); if (i < 0) bad(); while (s(i) === '.') i++; if (s(i) === 'this') i++; else { if (!ID.test(s(i))) bad(); L.push({n: s(i)}); i++; } while (s(i) === '[') i += 2; if (i < e && s(i++) !== ',') bad(); } return L; }
    function method(i, k, name, stat, ret, K){   // i: the (
      var e = match(i), P = params(i + 1, e), j = e + 1; while (s(j) !== '{' && s(j) !== ';') { if (j >= N) bad(); j = s(j) === '(' ? match(j) + 1 : j + 1; }
      if (s(j) === ';') return j + 1; var end = match(j); if (K.dry) return end + 1;
      var c = {vars: P, extra: K.top && !safe ? K.fields.map(function(f){ return {n: f.n}; }) : [], wrap: ret && ret !== 'void' && !/^(byte|short|char)$/.test(ret)}, p = j + 1, from = T[j].e;
      if (!ret) for (var q = p; q < end; ) { var h = q; q = upto(q, [';', '{']); if (s(q) === '{') { q = match(q) + 1; continue; } if (/^(this|super)$/.test(s(h)) && s(h + 1) === '(' || s(h + 1) === '.' && s(h + 2) === 'super') { p = q + 1; from = T[q].e; break; } q++; }
      var nm = ret ? (K.top || K.main || !K.name ? '' : K.name + '.') + name : 'new ' + name;
      ins(from, 'ZbT.in("' + nm + '",' + (stat || K.top ? 'null' : 'this') + ',' + T[i].l + ');try{');
      var ok = true; while (p < end) { var r = stmt(p, c); p = r.end; ok = r.ok; }
      if (ok && !safe && (!ret || ret === 'void')) ins(T[end].i, 'ZbT.e(' + T[end].l + ',' + vals(c) + ');');
      ins(T[end].i, '}catch(Throwable zbE){ZbT.x(zbE);throw zbE;}finally{ZbT.out();}'); return end + 1;
    }
    function members(i, end, K){
      while (i < end) {
        var x = s(i), stat = false; if (x === ';') { i++; continue; } if (K.top && (x === 'import' || x === 'package')) { i = upto(i, [';']) + 1; continue; }
        while (true) { x = s(i); if (x === '@' && s(i + 1) !== 'interface') i = notes(i); else if (x === 'non') i += 3; else if (MODS.test(x)) { if (x === 'static') stat = true; i++; } else break; }
        if (x === '{') { i = match(i) + 1; continue; }
        if (kindAt(i)) { i = K.dry ? upto(i, ['{']) : klass(i); if (K.dry) i = match(i) + 1; continue; }
        if (x === '<') { i = args(i); if (i < 0) bad(); }
        if (s(i) === K.name && s(i + 1) === '(') { i = method(i + 1, K, K.name, false, '', K); continue; }
        if (s(i) === K.name && s(i + 1) === '{') { i = match(i + 1) + 1; continue; }
        var t = i, e = s(i) === 'void' ? i + 1 : type(i); if (e < 0 || !ID.test(s(e))) bad();
        if (s(e + 1) === '(') { i = method(e + 1, K, s(e), stat, s(e - 1) === ']' ? 'x[]' : s(t), K); continue; }
        var F = {vars: []}; i = names(e, s(t), false, F, true); if (s(i) !== ';') bad(); i++; F.vars.forEach(function(f){ f.stat = stat; if (!K.top || K.dry) K.fields.push(f); });
      }
    }
    function klass(i){
      var kind = kindAt(i), name, j; if (kind === 'note') return match(upto(i, ['{'])) + 1;
      name = s(i + 1); j = i + 2; if (s(j) === '<') { j = args(j); if (j < 0) bad(); }
      var K = {name: name, fields: [], main: false}, up = ''; if (kind === 'record') { var e = match(j); K.fields = params(j + 1, e); j = e + 1; }
      var imp = -1, per = -1; for (; s(j) !== '{'; j++) { if (j >= N) bad(); if (s(j) === 'implements') imp = j; if (s(j) === 'permits') per = j; if (s(j) === 'extends' && kind === 'class') up = s(j + 1); }
      var end = match(j), mine = kind === 'class' || kind === 'record';
      for (var q = j + 1; q < end; q++) { if (s(q) === 'main' && s(q + 1) === '(' && s(q - 1) === 'void') K.main = true; if (s(q) === '{') q = match(q); }
      if (mine) ins(imp >= 0 ? T[imp].e : T[per >= 0 ? per : j].i, imp >= 0 ? ' ZbObj,' : ' implements ZbObj ');
      var from = j + 1; if (kind === 'enum') { from = j + 1; while (from < end && s(from) !== ';') from = OPEN[s(from)] ? match(from) + 1 : from + 1; }
      members(from, end, K);
      if (mine) {
        var pairs = function(L, o){ return 'new Object[]{' + L.map(function(f){ return '"' + f.n + '",' + o + '.' + f.n; }).join(',') + '}'; }, I = K.fields.filter(function(f){ return !f.stat; }), S = K.fields.filter(function(f){ return f.stat; });
        ins(T[end].i, ' public Object[] zbF(){return ' + (up && classes[up] && s(i + 1) !== up ? 'ZbT.j(super.zbF(),' + pairs(I, 'this') + ')' : pairs(I, 'this')) + ';} public String zbN(){return "' + name + '";}' +
          (S.length ? ' static{ZbT.reg(new ZbObj(){public Object[] zbF(){return ' + pairs(S, name) + ';}public String zbN(){return "' + name + '";}});}' : ''));
      }
      return end + 1;
    }
    var top = {top: true, name: '', fields: []}; top.dry = true; members(0, N, top); top.dry = false; members(0, N, top);
    put.sort(function(x, y){ return x[0] - y[0] || x[1] - y[1]; }); var out = '', last = 0; put.forEach(function(p){ out += code.slice(last, p[0]) + p[2]; last = p[0]; }); return out + code.slice(last);
  }
  var ZBT = `import java.util.*;
interface ZbObj { Object[] zbF(); String zbN(); }
final class ZbHalt extends Error { ZbHalt() { super("stop"); } }
final class ZbT {
  static final class F { String n; Object self; int l; String[] names = {}; Object[] v = {}; HashSet<String> on = new HashSet<>(); Object ret; boolean has; }
  private static final ArrayList<F> st = new ArrayList<>(); private static final ArrayList<ZbObj> stat = new ArrayList<>(); private static final IdentityHashMap<Object, Integer> ids = new IdentityHashMap<>();
  private static final Thread home = Thread.currentThread(); private static int n; private static long size; private static boolean quiet, dead; private static Throwable fly, last;
  private static boolean off() { return quiet || Thread.currentThread() != home; }
  static void reg(ZbObj o) { stat.add(o); }
  static Object[] j(Object[] a, Object[] b) { Object[] c = new Object[a.length + b.length]; System.arraycopy(a, 0, c, 0, a.length); System.arraycopy(b, 0, c, a.length, b.length); return c; }
  static void in(String name, Object self, int l) { if (off()) return; F f = new F(); f.n = name; f.self = self; f.l = l; if (st.size() > 0) fly = null; st.add(f); }
  static void out() { if (off() || st.isEmpty()) return; F f = st.get(st.size() - 1); if (fly == null && !dead) emit(st.size() == 1 ? 'e' : 'r', null); st.remove(st.size() - 1); }
  private static void keep(int l, String names, Object[] v) { if (st.isEmpty()) return; F f = st.get(st.size() - 1); f.l = l; f.names = names.isEmpty() ? new String[0] : names.split(","); f.v = v; fly = null; }
  static void s(int l, String names, Object[] v) { if (off() || st.isEmpty()) return; keep(l, names, v); emit('l', null); }
  static boolean c(int l, String names, Object[] v) { s(l, names, v); return true; }
  static void e(int l, String names, Object[] v) { if (!off()) keep(l, names, v); }
  static void set(String x) { if (!off() && !st.isEmpty()) st.get(st.size() - 1).on.add(x); }
  static void un(String x) { if (!off() && !st.isEmpty()) st.get(st.size() - 1).on.remove(x); }
  static void x(Throwable t) { if (off()) return; if (t != last && !(t instanceof ZbHalt)) { last = t; emit('x', "" + t); } fly = t; }
  private static void ret(Object o) { if (off() || st.isEmpty()) return; F f = st.get(st.size() - 1); f.ret = o; f.has = true; fly = null; }
  static int r(int v) { ret(v); return v; } static long r(long v) { ret(v); return v; } static float r(float v) { ret(v); return v; } static double r(double v) { ret(v); return v; } static boolean r(boolean v) { ret(v); return v; } static char r(char v) { ret(v); return v; } static <T> T r(T v) { ret(v); return v; }
  private static String q(String s) { StringBuilder b = new StringBuilder("\\""); for (int i = 0; i < s.length(); i++) { char c = s.charAt(i); if (c == '"' || c == '\\\\') b.append('\\\\').append(c); else if (c < 32 || c > 126) { String h = Integer.toHexString(c); b.append("\\\\u"); for (int k = h.length(); k < 4; k++) b.append('0'); b.append(h); } else b.append(c); } return b.append('"').toString(); }
  private static String cut(String s, int m) { return s.length() > m ? s.substring(0, m) + (char) 0x2026 : s; }
  private static String lit(String s, String by) { return by + cut(s, 160).replace("\\\\", "\\\\\\\\").replace("\\n", "\\\\n").replace("\\t", "\\\\t") + by; }
  private static String v(char k, String s) { return "[\\"" + k + "\\"," + q(s) + "]"; }
  private static LinkedHashMap<Integer, String> heap; private static ArrayDeque<Object> todo;
  private static String enc(Object o) {
    if (o == null) return v('b', "null"); if (o instanceof Boolean) return v('b', "" + o); if (o instanceof String) return v('s', lit((String) o, "\\"")); if (o instanceof Character) return v('s', lit("" + o, "'")); if (o instanceof Number) return v('n', cut("" + o, 160));
    if (o instanceof ZbObj || o instanceof Collection || o instanceof Map || o instanceof Map.Entry || o.getClass().isArray()) {
      Integer id = ids.get(o); if (id == null) { id = ids.size() + 1; ids.put(o, id); }
      if (!heap.containsKey(id)) { if (heap.size() >= 150) return v('o', "" + (char) 0x2026); heap.put(id, ""); todo.add(o); } return "" + id; }
    if (o instanceof Enum) return v('o', ((Enum<?>) o).name()); if (o instanceof CharSequence) return v('s', lit(o.toString(), "\\""));
    String s; try { s = "" + o; } catch (RuntimeException e) { s = "@"; } if (s.indexOf('@') >= 0) { s = "" + o.getClass().getSimpleName(); if (s.startsWith("Zb")) s = s.substring(2); if (s.isEmpty() || s.indexOf('$') >= 0 || s.indexOf("ambda") >= 0) s = "function"; } return v('o', cut(s, 300)); }
  private static String name(Object o) { String s = o.getClass().getSimpleName(); if (s != null) for (String k : new String[]{"ArrayList", "LinkedList", "ArrayDeque", "PriorityQueue", "Stack", "Vector", "LinkedHashSet", "HashSet", "TreeSet", "LinkedHashMap", "HashMap", "TreeMap"}) if (s.equals(k)) return s; return o instanceof List ? "List" : o instanceof Set ? "Set" : o instanceof Map ? "Map" : "Collection"; }
  private static String wrap(String k, String t, int n, StringBuilder b) { return "{\\"k\\":\\"" + k + "\\",\\"t\\":" + q(t) + ",\\"n\\":" + n + ",\\"v\\":[" + b + "]}"; }
  private static void add(StringBuilder b, String s) { if (b.length() > 0) b.append(','); b.append(s); }
  private static String fields(Object[] p) { StringBuilder b = new StringBuilder(); for (int i = 0; i < p.length && i < 80; i += 2) add(b, "[" + q((String) p[i]) + "," + enc(p[i + 1]) + "]"); return b.toString(); }
  private static String body(Object o) {
    StringBuilder b = new StringBuilder(); int k = 0;
    if (o instanceof ZbObj) { Object[] p = ((ZbObj) o).zbF(); return wrap("obj", ((ZbObj) o).zbN(), p.length / 2, new StringBuilder(fields(p))); }
    if (o instanceof Map) { Map<?, ?> m = (Map<?, ?>) o; for (Map.Entry<?, ?> e : m.entrySet()) { if (k++ >= 40) break; add(b, "[" + enc(e.getKey()) + "," + enc(e.getValue()) + "]"); } return wrap("map", name(o), m.size(), b); }
    if (o instanceof Map.Entry) { Map.Entry<?, ?> e = (Map.Entry<?, ?>) o; return wrap("obj", "Entry", 2, new StringBuilder("[\\"key\\"," + enc(e.getKey()) + "],[\\"value\\"," + enc(e.getValue()) + "]")); }
    if (o instanceof Collection) { Collection<?> c = (Collection<?>) o; for (Object x : c) { if (k++ >= 50) break; add(b, enc(x)); } return wrap(o instanceof Set ? "set" : "seq", name(o), c.size(), b); }
    int len; String t;
    if (o instanceof int[]) { int[] a = (int[]) o; len = a.length; t = "int[]"; for (; k < len && k < 50; k++) add(b, enc(a[k])); } else if (o instanceof double[]) { double[] a = (double[]) o; len = a.length; t = "double[]"; for (; k < len && k < 50; k++) add(b, enc(a[k])); }
    else if (o instanceof char[]) { char[] a = (char[]) o; len = a.length; t = "char[]"; for (; k < len && k < 50; k++) add(b, enc(a[k])); } else if (o instanceof boolean[]) { boolean[] a = (boolean[]) o; len = a.length; t = "boolean[]"; for (; k < len && k < 50; k++) add(b, enc(a[k])); }
    else if (o instanceof long[]) { long[] a = (long[]) o; len = a.length; t = "long[]"; for (; k < len && k < 50; k++) add(b, enc(a[k])); } else if (o instanceof byte[]) { byte[] a = (byte[]) o; len = a.length; t = "byte[]"; for (; k < len && k < 50; k++) add(b, enc(a[k])); }
    else if (o instanceof float[]) { float[] a = (float[]) o; len = a.length; t = "float[]"; for (; k < len && k < 50; k++) add(b, enc(a[k])); } else if (o instanceof short[]) { short[] a = (short[]) o; len = a.length; t = "short[]"; for (; k < len && k < 50; k++) add(b, enc(a[k])); }
    else { Object[] a = (Object[]) o; len = a.length; t = o instanceof String[] ? "String[]" : "array"; for (; k < len && k < 50; k++) add(b, enc(a[k])); }
    return wrap("seq", t, len, b); }
  private static void emit(char k, String err) {
    if (dead || n >= ${MAX} || size > ${SIZE}) { if (!dead) { dead = true; say("!"); } if (k == 'r' || k == 'e' || k == 'x') return; throw new ZbHalt(); }
    quiet = true; try {
      heap = new LinkedHashMap<>(); todo = new ArrayDeque<>(); int more = Math.max(0, st.size() - 24); StringBuilder fr = new StringBuilder();
      StringBuilder g = new StringBuilder(); for (ZbObj o : stat) { String s = fields(o.zbF()); if (!s.isEmpty()) add(g, s); } if (g.length() > 0) add(fr, "{\\"n\\":\\"static\\",\\"l\\":0,\\"v\\":[" + g + "]}");
      for (int i = 0; i < st.size(); i++) { if (i >= 2 && i < 2 + more) continue; F f = st.get(i); StringBuilder b = new StringBuilder();
        if (f.self != null && (!(f.self instanceof ZbObj) || ((ZbObj) f.self).zbF().length > 0)) add(b, "[\\"this\\"," + enc(f.self) + "]");
        for (int j = 0; j < f.names.length; j++) { String x = f.names[j]; if (x.startsWith("?")) { x = x.substring(1); if (!f.on.contains(x)) continue; } if (i == 0 && x.equals("args") && f.v[j] instanceof String[] && ((String[]) f.v[j]).length == 0) continue; add(b, "[" + q(x) + "," + enc(f.v[j]) + "]"); }
        add(fr, "{\\"n\\":" + q(f.n) + ",\\"l\\":" + f.l + ",\\"v\\":[" + b + "]}"); }
      F top = st.get(st.size() - 1); String r = k == 'r' && top.has ? ",\\"r\\":" + enc(top.ret) : "";
      while (!todo.isEmpty()) { Object o = todo.poll(); heap.put(ids.get(o), body(o)); }
      StringBuilder h = new StringBuilder(); for (Map.Entry<Integer, String> e : heap.entrySet()) add(h, "\\"" + e.getKey() + "\\":" + e.getValue());
      String s = "{\\"l\\":" + top.l + ",\\"k\\":\\"" + k + "\\",\\"f\\":[" + fr + "],\\"h\\":{" + h + "},\\"m\\":" + more + r + (err == null ? "" : ",\\"x\\":" + q(cut(err, 300))) + "}"; n++; size += s.length(); say(s);
    } finally { quiet = false; } }
  private static void say(String s) { System.out.flush(); System.err.flush(); System.err.print((char) 28 + s + (char) 29); System.err.flush(); }
}
`;
  return {PY: PY, ZBT: ZBT, instrument: instrument, MAX: MAX};
})();
