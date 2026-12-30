"""Live Wikipedia pictures on the website build: real Parsoid picture markup, a CSP page served over http, and an upload.wikimedia.org
mock that answers 429 to picture requests with no Referer (what Wikimedia does). Also the lazy markup (data-src, srcset, placeholder spans).
usage: python3 wiki_img_test.py   (expects /tmp/wk/site built with: build.py --web /tmp/wk/site --no-wiki --empty)"""
import asyncio, json, re, base64, threading, http.server, functools
from playwright.async_api import async_playwright
PNG=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')
U='//upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Leaf_1.jpg/'
ART='''<!DOCTYPE html><html prefix="dc: http://purl.org/dc/terms/ mw: http://mediawiki.org/rdf/"><head><meta charset="utf-8"><title>Leaf</title><base href="//simple.wikipedia.org/wiki/"></head>
<body id="mwAA" lang="en" class="mw-content-ltr sitedir-ltr ltr mw-body-content parsoid-body mediawiki mw-parser-output" dir="ltr"><section data-mw-section-id="0" id="mwAQ">
<table class="infobox"><tbody><tr><th class="infobox-above">Leaf</th></tr><tr><td class="infobox-image" colspan="2"><span class="mw-default-size" typeof="mw:File/Frameless" id="mwBg"><a href="./File:Leaf_1.jpg" class="mw-file-description"><img resource="./File:Leaf_1.jpg" src="UU250px-Leaf_1.jpg" decoding="async" data-file-width="3000" data-file-height="2000" data-file-type="bitmap" height="167" width="250" srcset="UU500px-Leaf_1.jpg 2x" class="mw-file-element"/></a></span><div class="infobox-caption">A green leaf</div></td></tr></tbody></table>
<p id="mwCA">A <b>leaf</b> is the green part of a plant.</p>
<figure class="mw-default-size" typeof="mw:File/Thumb" id="mwDA"><a href="./File:Leaf_2.png" class="mw-file-description"><img resource="./File:Leaf_2.png" src="UU220px-Leaf_2.png" decoding="async" data-file-width="800" data-file-height="600" data-file-type="bitmap" height="165" width="220" class="mw-file-element"/></a><figcaption id="mwDQ">Parts of a leaf</figcaption></figure>
<figure class="mw-halign-left" typeof="mw:File/Thumb"><a href="./File:Lazy.jpg" class="mw-file-description"><img data-src="UU220px-Lazy.jpg" width="220" height="150" class="mw-file-element"/></a><figcaption>Lazy one</figcaption></figure>
<figure typeof="mw:File/Thumb"><a href="./File:Set.jpg" class="mw-file-description"><img srcset="UU220px-Set.jpg 1x, UU440px-Set.jpg 2x" width="220" height="150" class="mw-file-element"/></a><figcaption>Srcset one</figcaption></figure>
<figure typeof="mw:File/Thumb"><span class="pcs-lazy-load-placeholder" data-src="UU220px-Span.jpg" data-width="220" data-height="150"></span><figcaption>Placeholder one</figcaption></figure>
<figure typeof="mw:File/Thumb"><a href="./File:Gone.jpg" class="mw-file-description"><img src="UU250px-Gone.jpg" width="250" height="150" class="mw-file-element"/></a><figcaption>Refused one</figcaption></figure>
<p>Inline <span typeof="mw:File"><a href="./File:Icon.svg" class="mw-file-description"><img src="UU20px-Icon.svg.png" width="20" height="20" class="mw-file-element"/></a></span> icon.</p>
</section></body></html>'''.replace('UU', U)
class H(http.server.SimpleHTTPRequestHandler):
  def log_message(self, *a): pass
async def main():
  srv=http.server.ThreadingHTTPServer(('127.0.0.1', 8765), functools.partial(H, directory='/tmp/wk/site')); threading.Thread(target=srv.serve_forever, daemon=True).start()
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome'); ctx=await b.new_context(viewport={'width':1300,'height':900}, service_workers='block')
    seen=[]
    async def wp(route):
      u=route.request.url
      if route.request.method=='OPTIONS': return await route.fulfill(status=204, headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Api-User-Agent'})
      if '/search/title' in u: return await route.fulfill(status=200, headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/json'}, body=json.dumps({'pages':[{'key':'Leaf','title':'Leaf'}]}))
      if '/page/html/' in u: return await route.fulfill(status=200, headers={'Access-Control-Allow-Origin':'*','Content-Type':'text/html'}, body=ART)
      return await route.fulfill(status=200, headers={'Access-Control-Allow-Origin':'*'}, body='')
    async def up(route):
      ref=route.request.headers.get('referer',''); seen.append((route.request.url.split('/')[-1], ref))
      w=re.search(r'/(\d+)px-[^/]*$', route.request.url.split('?')[0])
      if not ref or 'Gone' in route.request.url or (w and int(w.group(1)) not in (20,40,60,120,250,330,500,960,1280,1920,3840)):
        return await route.fulfill(status=429, headers={'Access-Control-Allow-Origin':'*'} if 'Gone' in route.request.url else {}, body='Too many requests')
      await route.fulfill(status=200, headers={'Content-Type':'image/png'}, body=PNG)
    await ctx.route(re.compile(r'https://(en|simple)\.wikipedia\.org/.*'), wp)
    await ctx.route(re.compile(r'https://upload\.wikimedia\.org/.*'), up)
    pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if 'Content Security' in m.text else None)
    await pg.goto('http://127.0.0.1:8765/'); await pg.wait_for_timeout(1200)
    print('csp:', await pg.evaluate("!!document.querySelector('meta[http-equiv=Content-Security-Policy]')"))
    # the website wants an account first: open the panel directly, as a signed-in person would
    await pg.evaluate("()=>{ const C=__zb.Cloud; C.uid=()=>'u-test'; }"); await pg.evaluate("__zb.openPanel('wiki')"); await pg.wait_for_timeout(1200)
    await pg.click('[data-zf]'); await pg.wait_for_timeout(1000)   # pictures only come with the Full Wikipedia switch
    await pg.fill('#wq','leaf'); await pg.wait_for_timeout(900); await pg.click('#wsug .sres'); await pg.wait_for_timeout(1500)
    for i in range(10): await pg.evaluate("document.querySelector('.zpanel .pb').scrollTop += 300"); await pg.wait_for_timeout(120)
    await pg.wait_for_timeout(2500)
    await pg.wait_for_timeout(2500)
    r=await pg.evaluate("[...document.querySelectorAll('.wart img')].map(i=>[i.src.split('/').pop().split('?')[0], i.naturalWidth])")
    print('images:', r); print('figures:', await pg.evaluate("document.querySelectorAll('.wart .zw-fig').length"), '| hidden notes:', await pg.evaluate("document.querySelectorAll('.zw-noimg').length"))
    print('requests:', seen); print('errors:', errs)
    note=await pg.evaluate("[...document.querySelectorAll('.wart .zw-noimg')].map(n=>n.innerText)"); print('notes:', note)
    ok = len(r) == 6 and all(w > 0 for _, w in r) and not errs and len(note) == 1 and '429' in note[0] and all(re.search(r'/(20|250|330)px-', u) for u, _ in [(x[0] if '/' in x[0] else '/'+x[0], 0) for x in r])
    await pg.screenshot(path='/tmp/wk/img.png')
    print('PASS' if ok else 'FAIL'); await b.close()
  srv.shutdown()
asyncio.run(main())
