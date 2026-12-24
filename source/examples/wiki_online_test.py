"""Live Wikipedia, the shared copy (Range reads), offline fallback and the / popup stash, with Wikipedia and the server mocked.
usage: python3 wiki_online_test.py   (expects /tmp/wk/zbw.html built with --no-wiki --empty, and the Ray Charles test .zim)"""
import asyncio, json, re, base64
from playwright.async_api import async_playwright
ZIM='/home/claude/v2/deps/libzim/wikipedia_en_ray_charles_maxi_2023-09.zim'
ZB=open(ZIM,'rb').read()
PNG=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')
def page(t):
  return f'''<!DOCTYPE html><html><head><title>{t.replace('_',' ')}</title><base href="//simple.wikipedia.org/wiki/"><link rel="stylesheet" href="/w/load.php"><style>.x{{}}</style></head>
<body class="mw-content-ltr mw-parser-output"><section data-mw-section-id="0"><p><b>{t.replace('_',' ')}</b> is how plants make food from light.<sup class="mw-ref reference"><a href="./{t}#cite_note-1">[1]</a></sup> It needs <a rel="mw:WikiLink" href="./Chlorophyll">chlorophyll</a> and <a href="./Pornography">bad link</a> and <a href="./File:X.png">file</a>.</p>
<table class="infobox"><tbody><tr><th class="infobox-above">{t}</th></tr><tr><th class="infobox-label">Type</th><td class="infobox-data">Process</td></tr></tbody></table>
<figure typeof="mw:File/Thumb"><a href="./File:Leaf.png"><img src="//upload.wikimedia.org/leaf.png" width="220" height="150"></a><figcaption>A leaf</figcaption></figure>
<p>Math: <span class="mwe-math-element"><span class="mwe-math-mathml-inline"><math alttext="{{\\displaystyle 6CO_2 + 6H_2O}}"></math></span><img src="//wikimedia.org/api/rest_v1/media/math/render/svg/abc" class="mwe-math-fallback-image-inline"></span></p></section>
<section data-mw-section-id="1"><h2 id="How_it_works">How it works</h2><p>Light hits the leaf.</p><section data-mw-section-id="2"><h3 id="Light">Light</h3><p>More text.</p></section></section>
<section data-mw-section-id="3"><h2 id="Uses">Uses</h2><p>Food.</p></section>
<section data-mw-section-id="4"><h2 id="References">References</h2><ol class="mw-references references"><li id="cite_note-1">A source.</li></ol></section></body></html>'''
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome'); ctx=await b.new_context(viewport={'width':1300,'height':900})
    calls=[]
    async def wp(route):
      u=route.request.url; calls.append(u)
      if '/search/title' in u:
        q=re.search(r'q=([^&]*)',u).group(1)
        return await route.fulfill(status=200, headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/json'}, body=json.dumps({'pages':[{'key':'Photosynthesis','title':'Photosynthesis','description':'how plants eat'},{'key':'Pornography','title':'Pornography'}]}))
      if '/search/page' in u:
        return await route.fulfill(status=200, headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/json'}, body=json.dumps({'pages':[{'key':'Photosynthesis','title':'Photosynthesis','excerpt':'plants <span class="searchmatch">light</span>'}]}))
      if '/page/html/' in u:
        t=u.split('/page/html/')[1]
        return await route.fulfill(status=200, headers={'Access-Control-Allow-Origin':'*','Content-Type':'text/html'}, body=page(t))
      if route.request.method=='OPTIONS': return await route.fulfill(status=204, headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Api-User-Agent'})
      return await route.fulfill(status=200, headers={'Access-Control-Allow-Origin':'*'}, body='')
    async def up(route): await route.fulfill(status=200, headers={'Content-Type':'image/png'}, body=PNG)
    nranges=[0]
    async def zim(route):
      h=route.request.headers.get('range','')
      if route.request.method=='OPTIONS': return await route.fulfill(status=204, headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Range'})
      m=re.match(r'bytes=(\d+)-(\d+)',h); a,z=int(m.group(1)),int(m.group(2)); nranges[0]+=1
      await route.fulfill(status=206, headers={'Access-Control-Allow-Origin':'*','Access-Control-Expose-Headers':'Content-Range','Content-Range':f'bytes {a}-{z}/{len(ZB)}','Content-Type':'application/octet-stream'}, body=ZB[a:z+1])
    await ctx.route(re.compile(r'https://simple\.wikipedia\.org/.*'), wp)
    await ctx.route(re.compile(r'https://upload\.wikimedia\.org/.*'), up)
    await ctx.route(re.compile(r'https://zim\.test/.*'), zim)
    pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file:///tmp/wk/zbw.html'); await pg.wait_for_timeout(1000)
    # ---- live
    await pg.keyboard.press('/'); await pg.click('[data-pt=wiki]'); await pg.wait_for_timeout(1500)
    print('live main title:', await pg.evaluate("(document.querySelector('.zw-title')||{}).innerText"), '| footer:', await pg.evaluate("document.querySelector('.zpanel .pb p.small').innerText.slice(0,60)"))
    await pg.fill('#wq','photo'); await pg.wait_for_timeout(900)
    print('suggest:', await pg.evaluate("[...document.querySelectorAll('#wsug .sres b')].map(b=>b.innerText)"))
    await pg.click('#wsug .sres'); await pg.wait_for_timeout(1200)
    info=await pg.evaluate("""()=>{const a=document.querySelector('.wart');return {t:a.querySelector('.zw-title').innerText, toc:[...a.querySelectorAll('.zw-toc .chip')].map(c=>c.innerText), ib:!!a.querySelector('.zw-ib'), fig:a.querySelectorAll('.zw-fig img').length, imgok:[...a.querySelectorAll('img')].filter(i=>i.naturalWidth>0).length, tex:a.querySelectorAll('.katex').length, more:[...a.querySelectorAll('.zw-more>summary')].map(s=>s.innerText), links:[...a.querySelectorAll('a[data-wp]')].map(x=>x.dataset.wp), anchors:[...a.querySelectorAll('a[href^="#w-"]')].length, badlink:a.innerHTML.includes('Pornography')&&!!a.querySelector('a[data-wp="@Pornography"]')}}""")
    print(info)
    print('tex html:', await pg.evaluate("(document.querySelector('.zw-tex')||{}).outerHTML"))
    await pg.click('a[data-wp="@Chlorophyll"]'); await pg.wait_for_timeout(1000)
    print('nav ->', await pg.evaluate("document.querySelector('.zw-title').innerText"))
    # ---- popup stash and restore
    await pg.evaluate("document.querySelector('.zpanel .pb').scrollTop=120"); st=await pg.evaluate("document.querySelector('.zpanel .pb').scrollTop")
    await pg.mouse.click(30, 600); await pg.wait_for_timeout(300)
    print('after outside click hidden:', await pg.evaluate("document.querySelector('#panel').hidden"))
    await pg.keyboard.press('/'); await pg.wait_for_timeout(400)
    print('restored:', await pg.evaluate("[document.querySelector('#panel').hidden, document.querySelector('.zw-title').innerText, document.querySelector('.zpanel .pb').scrollTop]"), 'was', st)
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200); await pg.keyboard.press('/'); await pg.wait_for_timeout(300)
    print('esc+/ restored:', await pg.evaluate("[document.querySelector('#panel').hidden, document.querySelector('.zw-title').innerText]"))
    # pinned panel should not close on outside click
    await pg.click('[data-pm=right]'); await pg.wait_for_timeout(300); await pg.mouse.click(30, 600); await pg.wait_for_timeout(300)
    print('pinned stays open:', await pg.evaluate("!document.querySelector('#panel').hidden"))
    await pg.click('[data-pm=pop]'); await pg.wait_for_timeout(200)
    # ---- shared copy
    await pg.evaluate("document.querySelector('.zw-src').open=true")
    await pg.fill('[data-wurl]','https://zim.test/rc.zim'); await pg.press('[data-wurl]','Tab'); await pg.wait_for_timeout(4000)
    print('shared footer:', await pg.evaluate("document.querySelector('.zpanel .pb p.small').innerText.slice(0,70)"), 'ranges', nranges[0], 'title', await pg.evaluate("(document.querySelector('.zw-title')||{}).innerText"))
    await pg.fill('#wq','Ray Charles'); await pg.wait_for_timeout(2500)
    for l in await pg.query_selector_all('#wsug .sres'):
      if (await l.inner_text()).strip()=='Ray Charles': await l.click(); break
    await pg.wait_for_timeout(4000)
    print('shared article:', await pg.evaluate("[document.querySelector('.zw-title').innerText, document.querySelectorAll('.zw-ib').length, [...document.querySelectorAll('.wart img')].filter(i=>i.naturalWidth>0).length]"), 'ranges', nranges[0])
    await pg.screenshot(path='/tmp/lv/shared.png')
    # ---- offline
    await ctx.set_offline(True); await pg.wait_for_timeout(800)
    await pg.evaluate("__zb.Wiki.close()")
    await pg.click('[data-pt=wiki]'); await pg.wait_for_timeout(1200)
    print('offline page:', await pg.evaluate("document.querySelector('.zpanel .pb').innerText.slice(0,80)"))
    print('ERR',errs); await b.close()
asyncio.run(main())
