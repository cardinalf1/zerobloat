"""Wikipedia articles rendered as zeroBloat pages: python3 wiki_test.py APP.html FILE.zim"""
import asyncio, sys
from playwright.async_api import async_playwright
import sys
APP=sys.argv[1]; ZIM=sys.argv[2]  # build with --no-wiki; any Wikipedia .zim (e.g. wikipedia_en_ray_charles_maxi)
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=await b.new_page(viewport={'width':1400,'height':950})
    errs=[]; pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console',lambda m: m.type=='error' and errs.append(m.text))
    await pg.goto('file://'+APP); await pg.wait_for_timeout(1200)
    await pg.evaluate("document.body.insertAdjacentHTML('beforeend','<input type=file id=zf>')")
    await pg.set_input_files('#zf',ZIM)
    await pg.evaluate("__zb.connectZim(document.getElementById('zf').files[0])"); await pg.wait_for_timeout(2500)
    await pg.keyboard.press('/'); await pg.click('[data-pt=wiki]'); await pg.wait_for_timeout(1500)
    print('home links', await pg.evaluate("document.querySelectorAll('.zw-list a[data-wp]').length"))
    await pg.screenshot(path='home.png')
    await pg.evaluate("document.querySelector('.zpanel .pb') && 0")
    await pg.fill('#wq','Ray Charles'); await pg.wait_for_timeout(1200)
    for l in await pg.query_selector_all('#wsug .sres'):
      t=(await l.inner_text()).strip()
      if t=='Ray Charles': await l.click(); break
    await pg.wait_for_timeout(2500)
    info=await pg.evaluate("""()=>{const a=document.querySelector('.wart');return {title:a.querySelector('.zw-title').innerText, toc:a.querySelectorAll('.zw-toc .chip').length, ib:!!a.querySelector('.zw-ib'), figs:a.querySelectorAll('.zw-fig').length, imgsLoaded:[...a.querySelectorAll('img')].filter(i=>i.complete&&i.naturalWidth>0).length, imgs:a.querySelectorAll('img').length, refs:a.querySelectorAll('.zw-ref').length, more:[...a.querySelectorAll('.zw-more>summary')].map(s=>s.innerText), links:a.querySelectorAll('a[data-wp]').length, ext:a.querySelectorAll('a.zw-ext').length, styleAttrs:a.querySelectorAll('[style]').length, scripts:a.querySelectorAll('script,iframe,style').length, onattr:[...a.querySelectorAll('*')].some(e=>[...e.attributes].some(x=>x.name.startsWith('on'))), tabs:a.querySelectorAll('.zw-tab').length, frames:document.querySelectorAll('.zpanel iframe').length}}""")
    print(info)
    await pg.screenshot(path='art_dark.png')
    # jump via toc
    await pg.click('.zw-toc .chip >> nth=2'); await pg.wait_for_timeout(800)
    print('jumped scrollTop', await pg.evaluate("document.querySelector('.zpanel .pb').scrollTop"))
    # wide panel docked
    await pg.screenshot(path='art_jump.png')
    # internal link
    n=await pg.evaluate("(()=>{const a=[...document.querySelectorAll('.wart .zw-body a[data-wp]')].find(a=>a.offsetParent&&!a.closest('.zw-ib'));a.click();return a.innerText})()")
    await pg.wait_for_timeout(2500)
    print('clicked',n,'->',await pg.evaluate("document.querySelector('.zw-title').innerText"))
    await pg.click('[data-wb]'); await pg.wait_for_timeout(2000)
    print('back ->',await pg.evaluate("document.querySelector('.zw-title').innerText"))
    # light theme
    await pg.evaluate("ZBT.setMode && ZBT.setMode('light')"); await pg.wait_for_timeout(500)
    await pg.evaluate("document.querySelector('.zpanel .pb').scrollTop=0")
    await pg.screenshot(path='art_light.png')
    print('ERR',errs); await b.close()
asyncio.run(main())
