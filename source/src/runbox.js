/* The code runner's worker. It runs inside a Web Worker, inside a sandboxed frame with no origin (see src/run.js), so code here has
   no page, no storage, no account and no network. It is embedded as text; keep it free of the closing script tag.
   App -> worker: {files} once, then {run: {lang, code, inputs, eof, seed}}.
   A run with trace: true is recorded step by step: {t: 'step', s: a JSON list of [printed so far, step]}, and {t: 'full'} when the recording is full.
   Worker -> app: {t: 'ready'} {t: 'stage', s} {t: 'out', k: 'out'|'err'|'in', s} {t: 'pic', b, s} {t: 'need'} {t: 'flood'} {t: 'late'} {t: 'done', ok, ms}
   Python libraries: {t: 'want', names} asks the app for libraries by name; it answers {libs: {file: bytes}} or {libs: null, why}.
   Asking for input: there is no way to pause a program here, so when it wants a line that hasn't been typed yet the run ends with 'need',
   and the app runs it again from the top with the new line added. Random numbers use the same seed each time, so nothing changes on the way. */
(function(){
  'use strict';
  var F = {}, eng = null, MAX = 200000;
  var send = self.postMessage.bind(self), post = function(t, o){ send(Object.assign({t: t}, o || {})); };
  var url = function(name, type){ return URL.createObjectURL(new Blob([F[name]], {type: type || 'text/javascript'})); };
  self.fetch = function(u){
    var n = String(u && u.url || u).split('/').pop();
    return F[n] ? Promise.resolve(new Response(F[n], {headers: {'Content-Type': /wasm$/.test(n) ? 'application/wasm' : 'application/octet-stream'}})) : Promise.reject(new TypeError('There is no internet in here.'));
  };
  // a program may use up to 512 MB, or 1 GB once it has libraries (Python; the browser itself limits Java)
  var cap = 512, grow = WebAssembly.Memory.prototype.grow;
  WebAssembly.Memory.prototype.grow = function(n){ if (this.buffer.byteLength + n * 65536 > cap * 1048576) throw new RangeError('out of memory'); return grow.call(this, n); };

  /* ---------- output: grouped, so a printing loop doesn't send a message per character ---------- */
  var buf = '', kind = 'out', last = 0, total = 0, frozen = false, quick = 0;
  function flush(){ sendSteps(); if (buf) { post('out', {k: kind, s: buf}); buf = ''; } last = performance.now(); }
  function emit(k, s){
    if (frozen || !s) return;
    if (k !== kind) { flush(); kind = k; }
    buf += s; total += s.length;
    if (total > MAX) { flush(); frozen = true; post('flood'); return; }
    if (buf.length > 4000 || (s.slice(-1) === '\n' && quick++ < 300) || performance.now() - last > 50 && quick >= 300) flush();   // the first lines go out at once, so they're there if the program then hangs
  }
  /* ---------- the recording, when a run is being stepped through (src/stepbox.js) ---------- */
  var steps = [], stepLen = 0, stepAt = 0, halted = false;
  function sendSteps(){ if (steps.length) { post('step', {s: '[' + steps.join(',') + ']'}); steps = []; stepLen = 0; } stepAt = performance.now(); }
  function stepped(s){ if (s === '!') { sendSteps(); flush(); frozen = halted = true; post('full'); return; } if (frozen) return; steps.push('[' + total + ',' + s + ']'); stepLen += s.length; if (steps.length >= 40 || stepLen > 150000 || performance.now() - stepAt > 200) sendSteps(); }
  /* ---------- typed input ---------- */
  var inp = {lines: [], i: 0, eof: true, need: false};
  function line(){   // the next typed line, or null at the end
    if (inp.i < inp.lines.length) { var s = inp.lines[inp.i++]; emit('in', s + '\n'); return s; }
    if (!inp.eof && !inp.need) { inp.need = true; flush(); frozen = true; post('need'); }
    return null;
  }
  function start(r){ buf = ''; kind = 'out'; total = 0; frozen = false; last = 0; quick = 0; steps = []; stepLen = 0; halted = false; inp = {lines: r.inputs || [], i: 0, eof: !!r.eof, need: false}; }
  var random = Math.random;
  function seeded(n){ var a = n >>> 0; return function(){ a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // whatever asks the browser for randomness gets the same answers in a rerun too
  var cryptoRandom = Math.random;
  try { Object.getPrototypeOf(self.crypto).getRandomValues = function(a){ var u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (var i = 0; i < u.length; i++) u[i] = cryptoRandom() * 256; return a; }; } catch(e) {}

  /* ---------- Python: Pyodide ---------- */
  var PY = [
    'import sys, io, builtins, traceback, linecache, random',
    'from js import zbOut as _o, zbLine as _l, zbPic as _p',
    '_steps = None',
    'class _Need(BaseException): pass',
    'class _Out(io.TextIOBase):',
    '    encoding = "utf-8"',
    '    def __init__(self, k): self.k = k',
    '    def writable(self): return True',
    '    def write(self, s):',
    '        if not isinstance(s, str): raise TypeError("write() argument must be str, not " + type(s).__name__)',
    '        _o(self.k, s); return len(s)',
    'def _line():',
    '    s = _l()',
    '    if s[0] == "N": raise _Need()',
    '    return None if s[0] == "E" else s[1:]',
    'class _In(io.TextIOBase):',
    '    encoding = "utf-8"',
    '    def readable(self): return True',
    '    def readline(self, size=-1):',
    '        s = _line(); return "" if s is None else s + "\\n"',
    '    def read(self, size=-1): return "".join(iter(self.readline, ""))',
    'def _input(prompt="", /):',
    '    sys.stdout.write(str(prompt)); s = _line()',
    '    if s is None: raise EOFError("the program asked for more input than it was given")',
    '    return s',
    'builtins.input = _input',
    'def _wants(code, names):',   // the libraries a program imports, read without running it
    '    import ast',
    '    try: tree = ast.parse(code)',
    '    except Exception: return []',
    '    full = set()',
    '    for n in ast.walk(tree):',
    '        if isinstance(n, ast.Import): full |= {a.name for a in n.names}',
    '        elif isinstance(n, ast.ImportFrom) and n.module and not n.level: full |= {n.module} | {n.module + "." + a.name for a in n.names}',
    '    return sorted(x for x in full if x.split(".")[0] in names)',
    'def _ready(mods):',   // import them before the clock starts, because the first import of a big library is slow
    '    import importlib, os, warnings',
    '    os.environ["MPLBACKEND"] = "Agg"',
    '    keep = sys.stdout, sys.stderr; sys.stdout = sys.stderr = io.StringIO()',
    '    try:',
    '        for m in mods:',
    '            try: importlib.import_module(m)',
    '            except BaseException: pass',
    '        if "matplotlib" in sys.modules:',
    '            import matplotlib.pyplot as plt',
    '            plt.show = _show',
    '        if "PIL" in sys.modules:',
    '            import PIL.Image',
    '            PIL.Image.Image.show = _image',
    '    finally: sys.stdout, sys.stderr = keep',
    'def _image(im, title=None, **k):',
    '    b = io.BytesIO(); im = im if im.mode in ("RGB", "RGBA", "L", "1", "P") else im.convert("RGB"); im.save(b, "PNG"); _p(b.getbuffer(), str(title or ""), 1)',
    'def _show(*a, **k):',
    '    import matplotlib.pyplot as plt',
    '    for n in plt.get_fignums():',
    '        f = plt.figure(n)',
    '        if f.axes or f.texts or f.images or f.lines or f.patches:',
    '            b = io.BytesIO(); f.savefig(b, format="png", dpi=f.dpi * 1.6)',
    '            t = [x for x in [f.get_suptitle()] + [ax.get_title() for ax in f.axes] if x]',
    '            _p(b.getbuffer(), "; ".join(t), 1.6)',
    '    plt.close("all")',
    'def _fresh(seed):',
    '    plt = sys.modules.get("matplotlib.pyplot")',
    '    if plt: plt.close("all"); plt.rcdefaults(); plt.switch_backend("Agg"); plt.show = _show',
    '    if "numpy" in sys.modules: sys.modules["numpy"].random.seed(seed % 2**32)',
    'def _run(code, seed):',
    '    sys.stdout, sys.stderr, sys.stdin = _Out("out"), _Out("err"), _In()',
    '    sys.argv = ["main.py"]; random.seed(seed); _fresh(seed)',
    '    linecache.cache["main.py"] = (len(code), None, [x + "\\n" for x in code.split("\\n")], "main.py")',
    '    try:',
    '        prog = compile(code, "main.py", "exec")',
    '        if _steps: sys.settrace(_steps)',
    '        exec(prog, {"__name__": "__main__", "__file__": "main.py", "__builtins__": builtins})',
    '        sys.settrace(None)',
    '        if "matplotlib.pyplot" in sys.modules: _show()',   // charts that were drawn but never shown
    '        return True',
    '    except _Need: return False',
    '    except _Halt: return True',
    '    except SystemExit as e:',
    '        sys.settrace(None)',
    '        if isinstance(e.code, str): sys.stderr.write(e.code + "\\n")',
    '        return not e.code',
    '    except BaseException as e:',
    '        sys.settrace(None)',
    '        tb = e.__traceback__',
    '        while tb and tb.tb_frame.f_code.co_filename != "main.py": tb = tb.tb_next',
    '        sys.stderr.write("".join(traceback.format_exception(type(e), e, tb)))',
    '        if isinstance(e, ModuleNotFoundError): sys.stderr.write("(" + str(e.name).split(".")[0] + " is not available here. Python\'s own modules work, and so do NumPy, pandas, matplotlib, seaborn, SciPy, SymPy, scikit-learn, statsmodels, NetworkX and Pillow.)\\n")',
    '        return False'].join('\n') + '\n' + self.zbSteps.PY;
  async function python(){
    var asm = await import(url('pyodide.asm.mjs')), m = await import(url('pyodide.mjs'));
    self.zbOut = emit; self.zbStep = stepped; self.zbLine = function(){ var s = line(); return s != null ? 'L' + s : inp.need ? 'N' : 'E'; };
    self.zbPic = function(b, title, scale){ if (frozen) return; flush(); var u = b.getBuffer ? b.getBuffer('u8') : null, c = u ? u.data.slice() : b.slice(); if (u) u.release(); if (b.destroy) b.destroy(); post('pic', {b: c, s: String(title).slice(0, 300), x: scale}); };
    var lock = JSON.parse(new TextDecoder().decode(F['pyodide-lock.json'])), L = libs || {}, from = {}, got = {};
    Object.keys(L).forEach(function(k){ var v = L[k]; lock.packages[k] = Object.assign({}, lock.packages[k] || {package_type: 'package', install_dir: 'site', unvendored_tests: false}, {name: k, version: v.version, file_name: v.file, sha256: v.sha, imports: v.imports, depends: v.deps}); v.imports.forEach(function(i){ from[i] = k; }); });
    var py = await m.loadPyodide({createPyodideModule: asm.default, indexURL: 'https://none.invalid/', packageBaseUrl: 'https://none.invalid/', stdLibURL: 'https://none.invalid/python_stdlib.zip', lockFileContents: lock});
    var ns = py.globals.get('dict')(); py.runPython(PY, {globals: ns}); var run = ns.get('_run'), trace = ns.get('_run_steps'), wants = ns.get('_wants'), ready = ns.get('_ready');
    async function libraries(code){
      var w = wants(code, Object.keys(from)), mods = w.toJs ? w.toJs() : []; if (w.destroy) w.destroy(); if (!mods.length) return;
      var need = [], add = function(k){ if (!L[k] || got[k] || need.indexOf(k) >= 0) return; need.push(k); L[k].deps.forEach(add); };
      mods.forEach(function(x){ add(from[x.split('.')[0]]); });
      if (need.length) {
        cap = 1024; var a = await new Promise(function(f){ answer = f; post('want', {names: need}); });
        if (!a.libs) throw new Error(a.why || 'The libraries could not be fetched.');
        Object.assign(F, a.libs); post('stage', {s: 'libs'});
        var bad = []; await py.loadPackage(need, {messageCallback: function(){}, errorCallback: function(x){ bad.push(x); }, checkIntegrity: false});
        need.forEach(function(k){ delete F[L[k].file]; if (py.loadedPackages[k]) got[k] = 1; else bad.push(k); });
        if (bad.length) throw new Error('A library could not be loaded: ' + bad.join(', '));
      }
      post('stage', {s: 'libs'}); ready(py.toPy(mods));
    }
    return async function(r){ await libraries(r.code); cryptoRandom = seeded(r.seed); post('stage', {s: 'run'}); return (r.trace ? trace : run)(r.code, r.seed); };
  }

  /* ---------- Java: javac and TeaVM ---------- */
  // same length, with the insides of comments and strings blanked, so braces and names in them don't count
  function bare(s){ return s.replace(/\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*|"""[\s\S]*?(?:"""|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?/g, function(m){ return m.replace(/[^\n]/g, ' '); }); }
  // Every loop checks the clock now and then, so an endless one ends by itself. Browsers can stop a busy worker from outside, but Safari
  // sometimes freezes while it does. Nothing moves to another line, so error lines stay right.
  function ticks(code){
    var b = bare(code), put = [], re = /\b(while|for|do)\b/g, m, T = 'ZbIn.t();';
    while ((m = re.exec(b))) {
      var i = re.lastIndex, d = 0;
      if (m[1] !== 'do') { while (/\s/.test(b[i])) i++; if (b[i] !== '(') continue; do { if (b[i] === '(') d++; else if (b[i] === ')') d--; i++; } while (d && i < b.length); if (d) continue; }
      while (/\s/.test(b[i])) i++;
      if (b[i] === '{') { put.push([i + 1, T]); continue; }
      if (m[1] === 'do' || /[;}]\s*$/.test(b.slice(0, m.index)) && b[i] === ';' || /^(?:if|for|while|do|try|switch|synchronized|return|break|continue|throw|yield)\b/.test(b.slice(i, i + 13))) continue;   // "} while (x);" ends a do loop
      var e = i; for (d = 0; e < b.length && !(b[e] === ';' && !d); e++) { if (/[({\[]/.test(b[e])) d++; else if (/[)}\]]/.test(b[e])) d--; if (d < 0) break; }
      if (b[e] === ';' && !d) put.push([i, '{' + T], [e + 1, '}']);
    }
    put.map(function(p, k){ return [p[0], k, p[1]]; }).sort(function(x, y){ return y[0] - x[0] || y[1] - x[1]; }).forEach(function(p){ code = code.slice(0, p[0]) + p[2] + code.slice(p[0]); }); return code;
  }
  function plan(code){   // where to start, what the file is called, and the source with System.in pointed at ZbIn
    var b = bare(code), pk = /^\s*(?:@[\w.]+\s*)*package\s+[\w.\s]+;/.exec(b);
    if (pk) { var gap = b.slice(0, pk[0].length).replace(/[^\n]/g, ' '); b = gap + b.slice(gap.length); code = code.slice(0, gap.length).replace(/[^\n]/g, ' ') + code.slice(gap.length); }
    var m, depth = 0, types = [], cur = null, tok = /[{}]|\b(class|interface|enum|record)\s+([A-Za-z_$][\w$]*)|\bvoid\s+main\s*\(([^)]*)\)/g, loose = false;
    while ((m = tok.exec(b))) {
      if (m[0] === '{') depth++;
      else if (m[0] === '}') { depth--; if (depth <= 0) cur = null; }
      else if (m[1]) { if (depth === 0) { cur = {name: m[2], pub: /\bpublic\s+(?:(?:final|abstract|sealed|strictfp)\s+)*$/.test(b.slice(Math.max(0, m.index - 60), m.index))}; types.push(cur); } }
      else if (depth === 0) loose = true;
      else if (depth === 1 && cur) { var before = /[^;{}]*$/.exec(b.slice(0, m.index))[0]; cur.main = {st: /\bstatic\b/.test(before), args: !!m[3].trim()}; }
    }
    var withMain = types.filter(function(t){ return t.main; }), go = withMain[withMain.length - 1], pub = types.find(function(t){ return t.pub; });
    // System.in and Scanner become the versions below, unless the program has a Scanner of its own
    var own = types.some(function(t){ return t.name === 'Scanner'; }), out = '', at = 0, re = own ? /\bSystem\s*\.\s*in\b/g : /\bSystem\s*\.\s*in\b|\bimport\s+java\s*\.\s*util\s*\.\s*Scanner\s*;|(?:\bjava\s*\.\s*util\s*\.\s*)?\bScanner\b/g;
    while ((m = re.exec(b))) { out += code.slice(at, m.index) + (/^System/.test(m[0]) ? 'ZbIn.IN' : /^import/.test(m[0]) ? '' : 'ZbScanner') + m[0].replace(/[^\n]/g, ''); at = m.index + m[0].length; }
    out = ticks(out + code.slice(at));
    if (loose) return {code: out, file: 'Main.java', main: 'Main', direct: true};
    if (!go) return {error: types.length ? 'There is no main method, so there is nowhere to start. Add this inside your class:\n\n    public static void main(String[] args) {\n        // call your methods here\n    }\n' : 'Put your code in a class with a main method:\n\npublic class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello");\n    }\n}\n'};
    return {code: out, file: (pub || go).name + '.java', main: go.name, call: (go.main.st ? go.name : 'new ' + go.name + '()') + '.main(' + (go.main.args ? 'new String[0]' : '') + ')'};
  }
  // reads one typed line at a time, so Scanner and BufferedReader never ask for a line before the program needs it
  var ZBIN = 'final class ZbIn extends java.io.InputStream { static final java.io.InputStream IN = new ZbIn(System.in); private final java.io.InputStream in; private ZbIn(java.io.InputStream i) { in = i; }\n' +
    ' private static int n; static void t() { if ((++n & 16383) == 0) { System.err.print((char) 31); System.err.flush(); } }\n public int read() throws java.io.IOException { return in.read(); }\n public int available() { return 0; }\n' +
    ' public int read(byte[] b, int o, int n) throws java.io.IOException { if (n == 0) return 0; int c = in.read(); if (c < 0) return -1; int k = 0; while (true) { b[o + k++] = (byte) c; if (c == 10 || k >= n) return k; c = in.read(); if (c < 0) return k; } } }\n';
  // TeaVM's own Scanner reads everything there is before it gives back the first number, so nothing could be asked in between
  var ZBSCAN = `import java.util.*; import java.util.regex.*;
class ZbScanner implements Iterator<String>, java.io.Closeable {
  private final java.io.InputStream in; private final java.io.Reader rd; private final StringBuilder buf = new StringBuilder(); private int pos; private boolean eof, closed; private Pattern delim;
  public ZbScanner(java.io.InputStream i) { in = Objects.requireNonNull(i); rd = null; }
  public ZbScanner(java.io.InputStream i, String cs) { this(i); }
  public ZbScanner(java.io.Reader r) { rd = Objects.requireNonNull(r); in = null; }
  public ZbScanner(String s) { in = null; rd = null; buf.append(s); eof = true; }
  private boolean more() { if (eof) return false; if (pos > 4096) { buf.delete(0, pos); pos = 0; }
    try { if (rd != null) { int c, n = 0; while ((c = rd.read()) >= 0) { buf.append((char) c); n++; if (c == 10) return true; } eof = true; return n > 0; }
      java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream(); int c; while ((c = in.read()) >= 0) { o.write(c); if (c == 10) break; } if (c < 0) eof = true; if (o.size() == 0) return false; buf.append(new String(o.toByteArray(), "UTF-8")); return true; } catch (java.io.IOException e) { eof = true; return false; } }
  private void open() { if (closed) throw new IllegalStateException("Scanner closed"); }
  private int end;
  private int peek() { open();   // start of the next token, or -1; its end goes in "end"
    if (delim == null) { int i = pos; while (true) { while (i < buf.length() && Character.isWhitespace(buf.charAt(i))) i++; if (i < buf.length()) break; int gone = pos; if (!more()) return -1; if (pos != gone) i -= gone; }
      int j = i; while (true) { while (j < buf.length() && !Character.isWhitespace(buf.charAt(j))) j++; if (j < buf.length() || eof) break; int was = pos; boolean m = more(); if (pos != was) { i -= was; j -= was; } if (!m) break; } end = j; return i; }
    while (true) { Matcher m = delim.matcher(buf); int i = pos; m.region(i, buf.length()); if (m.lookingAt()) { if (m.hitEnd() && !eof) { more(); continue; } i = m.end(); } if (i >= buf.length()) { if (more()) continue; return -1; }
      m = delim.matcher(buf); if (m.find(i) && (eof || !m.hitEnd())) { end = m.start(); return i; } if (!more()) { m = delim.matcher(buf); end = m.find(i) ? m.start() : buf.length(); return i; } } }
  private String look() { int i = peek(); return i < 0 ? null : buf.substring(i, end); }
  public boolean hasNext() { return peek() >= 0; }
  public String next() { String s = look(); if (s == null) throw new NoSuchElementException("the program asked for more input than it was given"); pos = end; return s; }
  private interface P<T> { T go(String s); }
  private <T> T as(P<T> p) { String s = look(); if (s == null) throw new NoSuchElementException("the program asked for more input than it was given"); try { T v = p.go(s); pos = end; return v; } catch (RuntimeException e) { throw new InputMismatchException("For input string: \\"" + s + "\\""); } }
  private boolean can(P<?> p) { String s = look(); if (s == null) return false; try { p.go(s); return true; } catch (RuntimeException e) { return false; } }
  private static Boolean bool(String s) { if (s.equalsIgnoreCase("true")) return true; if (s.equalsIgnoreCase("false")) return false; throw new IllegalArgumentException(); }
  public int nextInt() { return as(s -> Integer.parseInt(s)); } public boolean hasNextInt() { return can(s -> Integer.parseInt(s)); }
  public long nextLong() { return as(s -> Long.parseLong(s)); } public boolean hasNextLong() { return can(s -> Long.parseLong(s)); }
  public short nextShort() { return as(s -> Short.parseShort(s)); } public boolean hasNextShort() { return can(s -> Short.parseShort(s)); }
  public byte nextByte() { return as(s -> Byte.parseByte(s)); } public boolean hasNextByte() { return can(s -> Byte.parseByte(s)); }
  public double nextDouble() { return as(s -> Double.parseDouble(s)); } public boolean hasNextDouble() { return can(s -> Double.parseDouble(s)); }
  public float nextFloat() { return as(s -> Float.parseFloat(s)); } public boolean hasNextFloat() { return can(s -> Float.parseFloat(s)); }
  public boolean nextBoolean() { return as(s -> bool(s)); } public boolean hasNextBoolean() { return can(s -> bool(s)); }
  public java.math.BigInteger nextBigInteger() { return as(s -> new java.math.BigInteger(s)); } public java.math.BigDecimal nextBigDecimal() { return as(s -> new java.math.BigDecimal(s)); }
  private int eol() { while (true) { int i = buf.indexOf("\\n", pos); if (i >= 0) return i; if (!more()) return -1; } }
  public boolean hasNextLine() { open(); return eol() >= 0 || pos < buf.length(); }
  public String nextLine() { open(); int i = eol(); if (i < 0 && pos >= buf.length()) throw new NoSuchElementException("No line found"); int e = i < 0 ? buf.length() : i; String s = buf.substring(pos, e); pos = i < 0 ? e : i + 1; return s.endsWith("\\r") ? s.substring(0, s.length() - 1) : s; }
  public ZbScanner useDelimiter(String p) { return useDelimiter(Pattern.compile(p)); } public ZbScanner useDelimiter(Pattern p) { delim = p; return this; } public ZbScanner useLocale(Locale l) { return this; }
  public void close() { closed = true; }
}
`.replace(/\\\\/g, '\\');
  var boot = function(p){ return 'public final class ZbRun { public static void main(String[] a) { try { ' + p.call + '; } catch (Throwable t) { String s = "\\u001eException in thread \\"main\\" " + t; for (Throwable c = t; c != null; c = c.getCause()) { if (c != t) s += "\\nCaused by: " + c;' +
    ' StackTraceElement[] st = c.getStackTrace(); int n = 0; if (st != null) for (StackTraceElement e : st) if (("" + e.getFileName()).equals("' + p.file + '") && n++ < 12) s += "\\n\\tat " + e.getClassName() + "." + e.getMethodName() + "(line " + e.getLineNumber() + ")"; } System.err.println(s); } } }\n'; };
  var TRAPS = [[/out.of.bounds/i, 'java.lang.ArrayIndexOutOfBoundsException: that position is not in the array'], [/\bnull\b/i, 'java.lang.NullPointerException: something here is null'],
    [/cast/i, 'java.lang.ClassCastException'], [/call stack|recursion/i, 'java.lang.StackOverflowError: a method kept calling itself'], [/memory|array.*(large|length)/i, 'java.lang.OutOfMemoryError']];
  async function java(){
    var rt = await import(url('runtime.mjs')), base = 'https://none.invalid/', diag = [], cache = {};
    var c = (await rt.load(base + 'compiler.wasm', {})).exports.createCompiler();
    c.setSdk(new Int8Array(F['compile-classlib.bin'])); c.setTeaVMClasslib(new Int8Array(F['runtime-classlib.bin']));
    c.onDiagnostic(function(d){ var g = function(k){ try { return d[k] == null ? '' : String(d[k]); } catch(e) { return ''; } }; diag.push({sev: g('severity'), file: g('fileName'), line: g('lineNumber'), msg: g('message')}); });
    var undo = null;   // turns a crash address into a line number
    try { undo = (await rt.load(base + 'deobfuscator.wasm', {})).exports; } catch(e) {}
    var fail = function(s){ emit('err', s); return false; };
    var said = function(p){ var E = diag.filter(function(d){ return d.sev === 'error'; }); return E.map(function(d){ return (!d.file || /^Zb/.test(d.file) || !+d.line ? '' : 'line ' + d.line + ': ') + d.msg.replace(/ZbScanner/g, 'Scanner').replace(/ZbIn\.IN/g, 'System.in'); }).join('\n') + '\n' + (E.length > 1 ? E.length + ' errors' : '1 error') + '\n'; };
    function build(r){
      var key = (r.trace ? 'T' : 'R') + r.code; if (cache.code === key) return cache;
      var p = plan(r.code); if (p.error) return p;
      if (r.trace) {   // the program as written first, so its own mistakes are reported in its own words
        load(p); if (!c.compile()) return {error: said()};
        for (var safe = 0; safe < 2; safe++) { var q = null; try { q = plan(self.zbSteps.instrument(r.code, !!safe)); } catch(e) {} if (!q || q.error) continue; load(q); c.addSourceFile('ZbT.java', self.zbSteps.ZBT); if (c.compile()) return made(q, key); if (self.zbDebug) self.zbDebug(said(), q.code); }
        return {error: 'This program uses something the step-by-step view can\'t follow yet. Press Run it live instead.\n'};
      }
      load(p); return c.compile() ? made(p, key) : {error: said()};
    }
    function load(p){
      diag = []; c.clearSourceFiles(); c.addSourceFile(p.file, p.code); c.addSourceFile('ZbIn.java', ZBIN); if (/\bZbScanner\b/.test(p.code)) c.addSourceFile('ZbScanner.java', ZBSCAN); if (!p.direct) c.addSourceFile('ZbRun.java', boot(p));
    }
    function made(p, key){
      if (!c.generateWebAssembly({outputName: 'app', mainClass: p.direct ? p.main : 'ZbRun', optimizationLevel: 'SIMPLE'})) return {error: said()};
      var w = c.getWebAssemblyOutputFile('app.wasm'); if (!w) return {error: 'The program could not be built.\n'};
      cache = {code: key, wasm: w, file: p.file}; return cache;
    }
    return async function(r){
      post('stage', {s: 'build'}); var b = build(r); if (b.error) return fail(b.error);
      Math.random = seeded(r.seed); var ok = true, rec = null, bytes = [], enc = new TextEncoder(), ended = false, app = null;
      late = false; var until = Infinity, none = function(){ throw new Error('Files and pictures are not available here.'); };
      try {
        app = await rt.load(b.wasm, {stackDeobfuscator: {enabled: true, infoLocation: 'embedded', path: base + 'deobfuscator.wasm'}, installImports: function(o){
          var k = o.teavmConsole = o.teavmConsole || {};
          k.readStdin = function(){ if (!bytes.length) { var s = line(); if (s == null) return -1; bytes = Array.from(enc.encode(s + '\n')); } return bytes.shift(); };
          var halt = function(){ if (total > MAX) throw new Error('stopped'); };   // ends a printing loop from the inside, because Safari is slow to stop a busy worker
          k.putcharStdout = function(ch){ halt(); emit('out', String.fromCharCode(ch & 65535)); };
          k.putcharStderr = function(ch){ if (rec !== null) { if (ch === 29) { var x = rec; rec = null; stepped(x); } else rec += String.fromCharCode(ch & 65535); return; } if (ch === 28 && r.trace) { rec = ''; return; } if (ch === 31) { if (performance.now() > until) { late = true; throw new Error('out of time'); } return; } halt(); if (ch === 30) ok = false; else emit('err', String.fromCharCode(ch & 65535)); };
          o.teavmFile = new Proxy({}, {get: function(){ return none; }, has: function(){ return true; }});
        }});
        post('stage', {s: 'run'});
        until = performance.now() + (r.limit || 10000);
        app.exports.main([], function(){ ended = true; });
        while (!ended) { var stop = app.instance.exports.teavm_stopped; if (typeof stop === 'function' && stop()) break; flush(); await new Promise(function(f){ setTimeout(f, 4); }); }
      } catch(e) {
        ok = false; if (halted) return true; if (late) return false; var msg = String(e && e.message || e), T = TRAPS.find(function(t){ return t[0].test(msg); }), where = '';
        try { var at = [], re = /wasm-function\[\d+\]:0x([0-9a-f]+)/g, m; while ((m = re.exec(e.stack || ''))) at.push(parseInt(m[1], 16));
          var D = undo && app && at.length ? undo.createForModule(app.module) : null, n = 0, mine = function(f){ return (f.file === b.file || f.fileName === b.file) && (f.line || f.lineNumber) > 0; };
          for (var i = 0; D && i < at.length && n < 12; i++) {
            var fr = Array.from(D.deobfuscate([at[i]])), hit = fr.filter(mine), near = '';
            // an array write that ends a method has no line of its own, so take the one just before it
            for (var k = 1; !hit.length && k < 32 && fr[0] && !/^(org\.|java\.|Zb)/.test(fr[0].className); k++) { hit = Array.from(D.deobfuscate([at[i] - k])).filter(function(f){ return mine(f) && f.className === fr[0].className && (f.method || f.methodName) === (fr[0].method || fr[0].methodName); }); near = 'near '; }
            hit.forEach(function(f){ n++; where += '\n\tat ' + f.className + '.' + (f.method || f.methodName) + '(' + near + 'line ' + (f.line || f.lineNumber) + ')'; });
          }
          } catch(x) {}
        emit('err', 'Exception in thread "main" ' + (T ? T[1] : msg) + where + '\n');
      } finally { Math.random = random; }
      return ok || halted;
    };
  }

  var late = false, busy = Promise.resolve(), libs = null, answer = null;
  self.onmessage = function(e){
    var d = e.data || {};
    if ('libs' in d && !d.files) { if (answer) { var f = answer; answer = null; f(d); } return; }
    if (d.files) { F = d.files; libs = d.libs; busy = (d.lang === 'java' ? java() : python()).then(function(f){ eng = f; post('ready'); }, function(x){ post('broken', {s: String(x && x.message || x)}); }); return; }
    if (d.run) busy = busy.then(async function(){
      start(d.run); var ok = false, t = performance.now();
      try { ok = await eng(d.run); } catch(x) { emit('err', String(x && x.message || x) + '\n'); }
      if (late) post('late'); flush(); post('done', {ok: !!ok && !inp.need, need: inp.need, ms: Math.round(performance.now() - t)});
    });
  };
})();
