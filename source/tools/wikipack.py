#!/usr/bin/env python3
"""Simple English Wikipedia for the website: takes Kiwix's no-pictures .zim and repacks it small enough for GitHub Pages.
usage: python3 wikipack.py DEST              finds the newest edition, downloads it, checks it, packs it into DEST (the website build does this; it is not kept in the repo)
       python3 wikipack.py DEST FILE.zim     packs a file you already have
       python3 wikipack.py --newest          prints the newest edition's name

DEST/index.json        {name, date, dir, articles, packs, main}
DEST/<dir>/titles.zst  one article per line in pack order, a blank line after each pack, then "=" and one "other name<TAB>article number" per line
DEST/<dir>/N.zst       pack N: u32 count, count+1 u32 offsets, then the articles' HTML, one after another
Every article keeps all its text, tables, maths and references. Styles, scripts, navigation boxes and unused attributes go, because the app drops them anyway
(wikiBuild in features.js). Links to other articles become "./Title"; links to Wikipedia's own servers become plain text.
Text is CC BY-SA 4.0; the app names the source under every article. Needs: pip install zstandard lxml"""
import datetime, hashlib, json, mmap, multiprocessing, os, posixpath, re, shutil, struct, sys, time, urllib.error, urllib.parse, urllib.request
import zstandard
from lxml import etree, html as LH

HOST, STEM = 'https://download.kiwix.org/zim/wikipedia/', 'wikipedia_en-simple_all_nopic_'
PACK = 1_000_000          # bytes of HTML in a pack before compression: about 250 KB to fetch for an article
BUDGET = 560_000_000      # GitHub Pages allows 1 GB for the whole site, and the rest of it is about 390 MB
u32 = lambda b, o: struct.unpack_from('<I', b, o)[0]
u64 = lambda b, o: struct.unpack_from('<Q', b, o)[0]

def fetch(url, to=None):
    for i in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'zerobloat-build'}), timeout=180) as r:
                if not to: return r.read()
                h = hashlib.sha256()
                with open(to, 'wb') as f:
                    while b := r.read(1 << 20): f.write(b); h.update(b)
                return h.hexdigest()
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
            if i == 3: raise
        except OSError:
            if i == 3: raise
        time.sleep(3 * 2 ** i)

def newest():
    """Kiwix makes a new edition every few months and removes old ones, so no single file can be pinned. Its published SHA-256 comes from the same place."""
    d = datetime.date.today().replace(day=1)
    for _ in range(14):
        name = STEM + d.strftime('%Y-%m') + '.zim'; s = fetch(HOST + name + '.sha256')
        if s: return name, s.decode().split()[0]
        d = (d - datetime.timedelta(days=1)).replace(day=1)
    sys.exit('Kiwix has no ' + STEM + '* from the last 14 months')

# ---- reading a .zim (https://wiki.openzim.org/wiki/ZIM_file_format; the app's own reader is zim.js)
class Zim:
    def __init__(s, path):
        with open(path, 'rb') as f: s.b = b = mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ)
        if u32(b, 0) != 72173914: sys.exit(path + ' is not a .zim file')
        s.n, s.nc, s.up, s.cp, mimes, s.main = u32(b, 24), u32(b, 28), u64(b, 32), u64(b, 48), u64(b, 56), u32(b, 64); s.end = u64(b, 72)
        s.mimes = []; o = mimes
        while b[o]: z = b.find(b'\0', o); s.mimes.append(b[o:z].decode()); o = z + 1
    def entry(s, i):
        """(namespace, path, title, redirect target or None, mime, cluster, blob)"""
        b = s.b; o = u64(b, s.up + 8 * i); m = struct.unpack_from('<H', b, o)[0]; red = m == 0xffff; p = o + (12 if red else 16)
        z = b.find(b'\0', p); path = b[p:z].decode(); y = b.find(b'\0', z + 1)
        return chr(b[o + 3]), path, b[z + 1:y].decode() or path, u32(b, o + 8) if red else None, '' if red else s.mimes[m], 0 if red else u32(b, o + 8), 0 if red else u32(b, o + 12)
    def cluster(s, n):
        a = u64(s.b, s.cp + 8 * n); z = u64(s.b, s.cp + 8 * n + 8) if n + 1 < s.nc else s.end; kind = s.b[a]; raw = s.b[a + 1:z]
        if kind & 15 == 5: raw = zstandard.ZstdDecompressor().decompressobj().decompress(raw)
        elif kind & 15 > 1: sys.exit('compression %d in the .zim is not supported' % (kind & 15))
        w, rd = (8, u64) if kind & 16 else (4, u32)
        return lambda i: raw[rd(raw, i * w):rd(raw, i * w + w)]

# ---- making an article small, without losing anything the app shows
# the same list as W_KILL in features.js, but <math> is turned into its TeX first
KILL_TAGS = set('script style link meta iframe object embed form input button select textarea noscript base audio video source track canvas svg template img picture map'.split())
KILL_CLS = set('navbox navbox-styles authority-control sistersitebox side-box mw-editsection noprint metadata ambox mbox-small portalbox portal-bar sidebar vertical-navbox mw-cite-backlink mw-empty-elt sortkey mw-jump-link catlinks printfooter mw-footer mw-kartographer-maplink geo-nondefault gallery infobox-image'.split())
KILL_ID = {'mw-navigation', 'footer'}
KEEP_CLS = set('infobox infobox-above infobox-title infobox-header infobox-subheader infobox-label infobox-below wikitable sortable hatnote dablink rellink templatequote mw-ref reference references mw-heading'.split())
KEEP_ATTR = {'colspan', 'rowspan', 'scope', 'start', 'reversed', 'type'}
OURS = re.compile(r'(^|\.)(wikipedia|wikimedia|wiktionary|wikidata|mediawiki|wikibooks|wikiquote|wikisource|wikinews|wikiversity|wikivoyage|wikimediafoundation|kiwix)\.org$')
PLAIN = {'span', 'font', 'center', 'big', 'tt'}   # a tag with nothing left on it says nothing

def gone(el, keep_tail=True):
    p = el.getparent()
    if p is None: return
    if keep_tail and el.tail:
        q = el.getprevious()
        if q is not None: q.tail = (q.tail or '') + el.tail
        else: p.text = (p.text or '') + el.tail
    p.remove(el)

def clean(raw, path, known):
    """known: path -> the article it leads to. Returns (html, title)"""
    doc = LH.document_fromstring(raw, parser=LH.HTMLParser(encoding='utf-8'))
    body = doc.find('body'); body = doc if body is None else body
    root = next(iter(body.xpath('.//*[@id="mw-content-text"]') or body.xpath('.//*[contains(concat(" ",@class," ")," mw-parser-output ")]')), body)
    h1 = body.find('.//h1'); title = (h1.text_content() if h1 is not None else doc.findtext('.//title') or path.replace('_', ' ')).strip()
    if h1 is not None and any(a is root for a in h1.iterancestors()): gone(h1)
    here = posixpath.dirname(path)
    # maths first: its TeX is in <math alttext> or the picture's alt
    for m in root.xpath('.//*[contains(concat(" ",@class," ")," mwe-math-element ")]'):
        x = m.xpath('.//*[local-name()="math"][@alttext]/@alttext') or m.xpath('.//img/@alt')
        big = m.xpath('.//*[contains(@class,"mwe-math-mathml-display") or contains(@class,"mwe-math-fallback-image-display")]')
        for c in list(m): m.remove(c)
        m.text = None; m.attrib.clear()
        if not x: continue
        m.set('class', 'mwe-math-element'); inner = m
        if big: inner = etree.SubElement(m, 'span'); inner.set('class', 'mwe-math-mathml-display')
        etree.SubElement(inner, 'math').set('alttext', x[0])
    for el in list(root.iter()):
        if el is root or el.getparent() is None: continue
        if not isinstance(el.tag, str): gone(el); continue
        cls = set((el.get('class') or '').split())
        if el.tag in KILL_TAGS or cls & KILL_CLS or el.get('id') in KILL_ID or re.search(r'display:\s*none', el.get('style') or '') \
           or el.tag == 'math' and 'mwe-math' not in ''.join(a.get('class') or '' for a in el.iterancestors('span')): gone(el)
    # a picture's frame says nothing without the picture
    for el in root.xpath('.//figure | .//div[contains(concat(" ",@class," ")," thumb ")]'): gone(el)
    used = {urllib.parse.unquote(h[1:]) for h in root.xpath('.//a/@href[starts-with(.,"#")]')}
    drop = []
    for el in root.iter():
        if el is root: continue
        at = dict(el.attrib); el.attrib.clear()
        if el.tag == 'math': el.set('alttext', at['alttext']); continue
        cls = [c for c in (at.get('class') or '').split() if c in KEEP_CLS or c.startswith('mwe-math')]
        if 'mw-halign' in (at.get('class') or ''): cls = []
        if cls: el.set('class', ' '.join(cls))
        if at.get('id') and (at['id'] in used or re.match(r'h[2-6]$', el.tag)): el.set('id', at['id'])
        for k in KEEP_ATTR:
            if k in at: el.set(k, at[k])
        if el.tag == 'a':
            h = (at.get('href') or '').strip(); u = urllib.parse.urlsplit(h if not h.startswith('//') else 'https:' + h) if re.match(r'(https?:)?//', h) else None
            if u:
                if not OURS.search((u.hostname or '').lower()): el.set('href', h)
            elif h.startswith('#'): el.set('href', h)
            elif h and not re.match(r'[a-z][a-z0-9+.-]*:', h, re.I) or h.startswith('./'):
                p, _, frag = h.partition('#'); p = urllib.parse.unquote(p.split('?')[0]); to = known.get(posixpath.normpath(posixpath.join(here, p))) or known.get(posixpath.normpath(p))
                if to: el.set('href', './' + urllib.parse.quote(to, safe="/:,()!'*") + ('#' + frag if frag else ''))
            if not el.get('href'): drop.append(el)
        elif el.tag in PLAIN and not el.attrib: drop.append(el)
    for el in drop: el.drop_tag()
    out = LH.tostring(root, encoding='unicode', with_tail=False); out = out[out.index('>') + 1:out.rindex('</')] if '</' in out else ''
    tidy = lambda t: re.sub(r'\s*\n\s*', '\n', re.sub(r'[ \t]+', ' ', t))
    return ''.join(x if x.startswith('<pre') else tidy(x) for x in re.split(r'(<pre\b.*?</pre>)', out, flags=re.S)).strip(), title   # spaces count in code

# ---- packing
Z = KNOWN = None
def work(job):
    """one run of clusters -> finished packs: [(titles, compressed)]"""
    cctx = zstandard.ZstdCompressor(level=19); packs, cur, names, size, raw, bad = [], [], [], 0, 0, 0
    def flush():
        nonlocal cur, names, size
        if not cur: return
        off, o = [0], 0
        for a in cur: o += len(a); off.append(o)
        packs.append((names, cctx.compress(struct.pack('<%dI' % (len(off) + 1), len(cur), *off) + b''.join(cur)))); cur, names, size = [], [], 0
    last = None
    for cl, blob, path in job:
        if cl != last: get, last = Z.cluster(cl), cl
        src = get(blob); raw += len(src)
        try: h, title = clean(src, path, KNOWN)
        except (etree.ParserError, etree.XMLSyntaxError, ValueError) as e: bad += 1; print('skipped', path, e); continue
        # the page's own heading differs from its address only now and then ("iPhone" lives at IPhone): keep it in front of the text
        a = ('<h1>%s</h1>' % title.replace('&', '&amp;').replace('<', '&lt;') + h).encode(); cur.append(a); names.append(path); size += len(a)
        if size >= PACK: flush()
    flush(); return packs, raw, bad

def pack(src, dest, name):
    global Z, KNOWN
    Z = Zim(src); arts, reds, ids, t0 = [], [], {}, time.time()
    for i in range(Z.n):
        ns, path, title, to, mime, cl, blob = Z.entry(i)
        if ns != 'C' or '\n' in path or '\t' in path: continue
        if to is not None: reds.append((i, path, to))
        elif mime.startswith('text/html'): arts.append((cl, blob, path)); ids[i] = path
    if not arts: sys.exit('no articles found: is this an old .zim?')
    hop = {i: to for i, _, to in reds}
    def end(i):
        for _ in range(8):
            if i in ids: return ids[i]
            i = hop.get(i)
        return None
    KNOWN = {p: p for p in ids.values()}; KNOWN.update((p, e) for i, p, _ in reds if (e := end(i)))
    main = Z.entry(Z.main)[1] if Z.main != 0xffffffff else ''; main = end(Z.main) or KNOWN.get(main) or 'Main_Page'
    arts.sort(); step = 1500; jobs = [arts[i:i + step] for i in range(0, len(arts), step)]
    ver = re.sub(r'\D', '', name)[-6:] or 'x'; ver = f'{ver}-{hashlib.sha256(b"%d %d" % (len(arts), os.path.getsize(src)) + open(__file__, "rb").read()).hexdigest()[:8]}'
    shutil.rmtree(dest, ignore_errors=True); out = os.path.join(dest, ver); os.makedirs(out)
    lines, num, n, total, raw, bad = [], {}, 0, 0, 0, 0
    with multiprocessing.get_context('fork').Pool() as pool:
        for packs, r, b in pool.imap(work, jobs):
            raw += r; bad += b
            for names, z in packs:
                open(os.path.join(out, f'{n}.zst'), 'wb').write(z); total += len(z); n += 1
                for p in names: num[p] = len(num)
                lines += names + ['']
    lines.append('=')
    fold = lambda s: s.replace('_', ' ').lower()
    lines += [f'{p}\t{num[KNOWN[p]]}' for _, p, _ in reds if KNOWN.get(p) in num and fold(p) != fold(KNOWN[p])]
    t = zstandard.ZstdCompressor(level=19).compress('\n'.join(lines).encode()); open(os.path.join(out, 'titles.zst'), 'wb').write(t); total += len(t)
    d = re.search(r'(\d{4}-\d\d)', name)
    json.dump({'name': name, 'date': d.group(1) if d else '', 'dir': ver, 'articles': len(num), 'packs': n, 'main': main}, open(os.path.join(dest, 'index.json'), 'w'))
    print(f'{len(num)} articles ({bad} skipped), {n} packs, {raw / 1e6:.0f} MB of pages -> {total / 1e6:.1f} MB (titles {len(t) / 1e6:.1f} MB), {time.time() - t0:.0f} s')
    if bad > len(arts) / 100: sys.exit('more than 1 in 100 articles could not be read')
    if total > BUDGET: sys.exit(f'too big: the website has room for {BUDGET / 1e6:.0f} MB')

if __name__ == '__main__':
    a = sys.argv[1:]
    if a == ['--newest']: print(newest()[0])
    elif len(a) == 2: pack(a[1], a[0], os.path.basename(a[1]))
    elif len(a) == 1:
        name, want = newest(); tmp = os.path.abspath(a[0]).rstrip('/') + '.zim'; print('downloading', name)
        got = fetch(HOST + name, tmp)
        if got != want: sys.exit(f'{name}: SHA-256 is {got}, Kiwix says {want}')
        print('sha256', got, os.path.getsize(tmp)); pack(tmp, a[0], name); os.remove(tmp)
    else: sys.exit(__doc__)
