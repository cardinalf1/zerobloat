#!/usr/bin/env python3
"""Build zeroBloat into one self-contained HTML file.

usage:
  python3 build.py                      -> zerobloat/zeroBloat.html, the default app, with no modules in it
  python3 build.py --bundle             -> zerobloat/zeroBloat_with_modules.html, every *.zbmod.json one folder below zerobloat/ built in
  python3 build.py OUT.html [MOD ...]   -> custom output; with the listed modules built in
  --no-dict   leave out the WordNet dictionary (assets/wordnet.zbdict, ~5.6 MB)
  --desmos PATH  embed a Desmos calculator.js you have (PRIVATE builds only: never share or commit a file built this way;
                 by default no Desmos copy or key is in the file and each person adds their own key in Settings)
  --run       put Python and Java inside the file (about 14 MB more), so code runs with no internet at all;
              without it they are downloaded from the website the first time someone presses Run, then kept in the browser
  --web DIR   the website version, which asks people to sign in and gets its lessons from the server: DIR/index.html, the dictionary as its own file, and a service worker so it opens with no internet
  --no-wiki   leave out the libzim WASM engine (assets/libzim-wasm.*, ~3 MB); the pure-JS ZIM reader stays
Bundled modules load on first open; users can still import more.
"""
import json, sys, glob, os, base64, re
here = os.path.dirname(os.path.abspath(__file__))
argv = sys.argv[1:]
desmos_path = None
if '--desmos' in argv:
    i = argv.index('--desmos'); desmos_path = argv[i + 1]; del argv[i:i + 2]
web = None
if '--web' in argv:
    i = argv.index('--web'); web = argv[i + 1]; del argv[i:i + 2]
flags = {a for a in argv if a.startswith('--')}
args = [a for a in argv if not a.startswith('--')]
if web:
    assert not desmos_path, 'the website never carries a Desmos copy'
    os.makedirs(web, exist_ok=True); args.insert(0, os.path.join(web, 'index.html')); flags |= {'--no-dict', '--no-wiki'}
bundle = '--bundle' in flags
root = os.path.dirname(here)
out = args[0] if args else os.path.join(root, 'zeroBloat_with_modules.html' if bundle else 'zeroBloat.html')
mods = args[1:] or ([] if not bundle else sorted(p for p in glob.glob(os.path.join(root, '*', '*.zbmod.json')) if '/source/' not in p.replace(os.sep, '/')))
src = lambda n: open(os.path.join(here, 'src', n), encoding='utf-8').read()
asset = lambda n: os.path.join(here, 'assets', n)
jsonsafe = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')   # \/ is a valid JSON escape
bundled, seen = [], {}
mods = sorted(mods, key=os.path.getmtime, reverse=True)   # same id twice: keep the newest file
for p in mods:
    m = json.load(open(p, encoding='utf-8'))
    assert m.get('id') and isinstance(m.get('chapters'), list), p + ': not a module'
    if m['id'] in seen:
        print('skip duplicate', p); continue
    seen[m['id']] = p; bundled.append(m)
    print('bundled', os.path.basename(p), m.get('version'), len(m['chapters']), 'chapters')
FACES = [('Inter','Inter-Regular',400),('Inter','Inter-Medium',500),('Inter','Inter-SemiBold',600),('Inter','Inter-Bold',700),
         ('Inter Display','InterDisplay-ExtraBold',800),('JetBrains Mono','JetBrainsMono-Regular',400),('JetBrains Mono','JetBrainsMono-SemiBold',600)]
fonts = "@font-face{font-family:'Bricolage';font-weight:300 800;font-stretch:75%% 100%%;font-style:normal;font-display:swap;src:url(data:font/woff2;base64,%s) format('woff2')}" % \
    base64.b64encode(open(os.path.join(here, 'fonts', 'BricolageGrotesque-Variable.woff2'), 'rb').read()).decode()
fonts += ''.join("@font-face{font-family:'%s';font-weight:%d;font-style:normal;font-display:swap;src:url(data:font/woff2;base64,%s) format('woff2')}" %
                (fam, w, base64.b64encode(open(os.path.join(here, 'fonts', f + '.woff2'), 'rb').read()).decode()) for fam, f, w in FACES)
kdir = os.path.join(here, 'assets', 'katex')
import re
katex_css = re.sub(r'src:url\(fonts/([\w-]+)\.woff2\) format\("woff2"\)[^;}]*', lambda mo: 'src:url(data:font/woff2;base64,%s) format("woff2")' % base64.b64encode(open(os.path.join(kdir, mo.group(1) + '.woff2'), 'rb').read()).decode(), open(os.path.join(kdir, 'katex.min.css'), encoding='utf-8').read())
assert 'url(fonts' not in katex_css
js = src('app.js').replace('/*FEATURES*/', src('net.js') + '\n' + src('rich.js') + '\n' + src('levels.js') + '\n' + src('times.js') + '\n' + src('safe.js') + '\n' + src('cloud.js') + '\n' + src('market.js') + '\n' + src('front.js') + '\n' + src('admin.js') + '\n' + src('class.js') + '\n' + src('teacher.js') + '\n' + src('exam.js') + '\n' + src('ai.js') + '\n' + src('classstats.js') + '\n' + src('blackbook.js') + '\n' + src('bbtest.js') + '\n' + src('bbloop.js') + '\n' + src('bbbank.js') + ''.join('\n' + open(asset(n), encoding='utf-8').read() for n in ('bb-engine.js', 'bb-coach.js')) + '\n' + src('blocks.js') + '\n' + src('run.js') + '\n' + src('steps.js') + '\n' + src('zim.js') + '\n' + src('wiki.js') + '\n' + src('features.js') + '\n' + src('select.js') + '\n' + src('translate.js') + '\n' + src('desmos.js') + '\n' + src('home.js') + '\n' + src('easy.js') + '\n' + re.sub(r'^export ', '', open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../supabase/functions/maker/styles.js'), encoding='utf-8').read(), flags=re.M) + '\n' + src('maker.js') + '\n' + src('makehere.js') + '\nconst RC = (() => {\n' + re.sub(r'^export ', '', open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../supabase/functions/maker/realcheck.js'), encoding='utf-8').read(), flags=re.M) + '\nreturn {checkFile, factsOf, alike, subjectWords, className, hostOf, VERDICTS}; })();' + '\n' + src('findfiles.js'))
for chunk in (js, src('theme.js'), src('runbox.js'), src('stepbox.js'), src('space3d.js'), src('trbox.js'), open(asset('fzstd.umd.js')).read()):
    assert '</script' not in chunk.lower()
b64 = lambda p: base64.b64encode(open(p, 'rb').read()).decode()
fmt_text = open(os.path.join(root, 'MODULE_FORMAT.md') if os.path.exists(os.path.join(root, 'MODULE_FORMAT.md')) else asset('MODULE_FORMAT.md'), encoding='utf-8').read()
RUN = {k: open(asset('run/%s.zbrun' % k), 'rb').read() for k in ('python', 'java')}   # the code runner's engines (tools/mkrun.py)
TR = open(asset('tr/engine.zbrun'), 'rb').read()   # the translator's engine (tools/langs.py)
parts = {
    '/*FONTS*/': fonts, '/*KATEXCSS*/': katex_css, '/*KATEX*/': open(os.path.join(kdir, 'katex.min.js'), encoding='utf-8').read(), '/*CSS*/': src('app.css'), '/*THEME*/': src('theme.js'),
    '/*IFKIT*/': src('ifkit.js'),
    '/*RUN*/': jsonsafe({'url': 'run/' if web else 'https://zerobloat.cardinalsystems.org/run/', **{k: {'size': len(b), 'sha': __import__('hashlib').sha256(b).hexdigest()} for k, b in RUN.items()}, 'libs': json.load(open(asset('run/libs.json')))}),
    '/*RUNBOX*/': src('stepbox.js') + '\n' + src('runbox.js'), '/*SPACE3D*/': src('space3d.js'), '/*THREE*/': b64(asset('run/three.min.js.gz')),
    '/*TR*/': jsonsafe({'url': 'tr/' if web else 'https://zerobloat.cardinalsystems.org/tr/', 'engine': {'size': len(TR), 'sha': __import__('hashlib').sha256(TR).hexdigest()}, 'langs': json.load(open(asset('tr/langs.json'), encoding='utf-8'))}), '/*TRBOX*/': src('trbox.js'),
    '/*RUNPY*/': b64(asset('run/python.zbrun')) if '--run' in flags else '', '/*RUNJAVA*/': b64(asset('run/java.zbrun')) if '--run' in flags else '',
    '/*CALCURL*/': jsonsafe('calc/' if web else 'https://zerobloat.cardinalsystems.org/calc/'),   # the graphing calculator: source/calc, with GeoGebra and MathLive added by tools/calc.py in pages.yml
    '/*WIKIURL*/': jsonsafe('wiki/' if web else 'https://zerobloat.cardinalsystems.org/wiki/'),   # packed by tools/wikipack.py, in pages.yml
    '/*SKILL*/': jsonsafe(open(asset('SKILL.md'), encoding='utf-8').read()),
    '/*FORMAT*/': jsonsafe(fmt_text),
    '/*EXAMPLE*/': jsonsafe(open(asset('example-demand-supply.zbmod.json'), encoding='utf-8').read()),
    '/*BBROOM*/': jsonsafe({k: open(asset('bb-room.' + k), encoding='utf-8').read() for k in ('js', 'css')}),
    '/*DICT*/': '' if '--no-dict' in flags else b64(asset('wordnet.zbdict')),
    '/*LIBZIMJS*/': '""' if '--no-wiki' in flags else jsonsafe(open(asset('libzim-wasm.js'), encoding='utf-8').read()),
    '/*LIBZIMWASM*/': '' if '--no-wiki' in flags else b64(asset('libzim-wasm.wasm')),
    '/*DESMOS*/': '' if not desmos_path else __import__('base64').b64encode(__import__('gzip').compress(open(desmos_path, 'rb').read())).decode(),
    '/*FZSTD*/': open(asset('fzstd.umd.js')).read(),
    '/*JS*/': js,
    '/*BUNDLED*/': jsonsafe(bundled),
}
CALC = ['index.html', 'calc.css', 'lang.js', 'engine.js', 'view.js', 'calc.js']
html = src('index.html')
# one pass, so text inside one part can never be mistaken for another placeholder
import re
html = re.sub('|'.join(re.escape(k) for k in parts), lambda mo: parts[mo.group(0)], html)
if web:
    import hashlib, shutil
    # a second wall behind safe.js: even if something slipped through, the page (and every lesson frame inside it) can only talk to these places
    CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; " \
          "img-src 'self' data: blob: https://*.wikimedia.org https://*.wikipedia.org; media-src 'self' data: blob:; worker-src 'self' blob:; frame-src 'self' blob: data:; " \
          "connect-src 'self' data: blob: https://rtohgtwswxurjtdwarqy.supabase.co https://*.wikipedia.org https://*.wikimedia.org; object-src 'none'; base-uri 'none'; form-action 'none'"
    html = html.replace('<html lang="en">', '<html lang="en" data-web="1">', 1).replace('<meta charset="utf-8">', '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="%s"><link rel="manifest" href="app.webmanifest">' % CSP, 1)
    ver = hashlib.sha256(html.encode()).hexdigest()[:12]
    open(os.path.join(web, 'sw.js'), 'w').write(open(os.path.join(here, 'web', 'sw.js')).read().replace('__VER__', ver).replace('__CALC__', hashlib.sha256(b''.join(open(os.path.join(here, 'calc', f), 'rb').read() for f in CALC) + open(os.path.join(here, 'tools', 'calc.py'), 'rb').read()).hexdigest()[:12]))
    for f in ('app.webmanifest', 'icon.svg'): shutil.copy(os.path.join(here, 'web', f), web)
    shutil.copy(asset('wordnet.zbdict'), os.path.join(web, 'dict.zbdict'))
    os.makedirs(os.path.join(web, 'run'), exist_ok=True)
    for k in RUN: shutil.copy(asset('run/%s.zbrun' % k), os.path.join(web, 'run'))   # the Python libraries go in run/lib: tools/libs.py, in pages.yml
    os.makedirs(os.path.join(web, 'tr'), exist_ok=True); shutil.copy(asset('tr/engine.zbrun'), os.path.join(web, 'tr'))   # the languages go beside it: tools/langs.py, in pages.yml
    os.makedirs(os.path.join(web, 'calc'), exist_ok=True)   # the graphing calculator's own files; tools/calc.py puts GeoGebra and MathLive beside them, in pages.yml
    for f in CALC: shutil.copy(os.path.join(here, 'calc', f), os.path.join(web, 'calc'))
    open(os.path.join(web, '.nojekyll'), 'w').close()
open(out, 'w', encoding='utf-8').write(html)
if desmos_path: print('WARNING: this file has Desmos built in. Keep it private.')
print('wrote', out, round(len(html.encode()) / 1024), 'KB')
