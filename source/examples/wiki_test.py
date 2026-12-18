import asyncio
from playwright.async_api import async_playwright
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=await b.new_page(viewport={'width':1400,'height':950})
    errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file:///home/claude/v2/out_nowasm.html'); await pg.wait_for_timeout(1200)
    await pg.evaluate("document.body.insertAdjacentHTML('beforeend','<input type=file id=zf>')")
    await pg.set_input_files('#zf','/home/claude/v2/deps/libzim/wikipedia_en_ray_charles_maxi_2023-09.zim')
    await pg.evaluate("__zb.connectZim(document.getElementById('zf').files[0])"); await pg.wait_for_timeout(2500)
    await pg.keyboard.press('/'); await pg.click('[data-pt=wiki]'); await pg.wait_for_timeout(300)
    await pg.fill('#wq','Ray Charles'); await pg.wait_for_timeout(1200)
    links=await pg.query_selector_all('#wsug .sres')
    for l in links:
      if (await l.inner_text()).strip().startswith('Ray Charles') and 'album' not in (await l.inner_text()) and 'born' not in (await l.inner_text()): await l.click(); break
    await pg.wait_for_timeout(5000)
    fr=[f for f in pg.frames if f!=pg.main_frame][-1]
    info=await fr.evaluate("""()=>({imgs:[...document.images].filter(i=>i.naturalWidth>0).length, total:document.images.length, infobox:!!document.querySelector('.infobox'), ibw:(document.querySelector('.infobox')||{}).offsetWidth, ibfloat:getComputedStyle(document.querySelector('.infobox')).float, styles:document.styleSheets.length, h1:(document.querySelector('h1')||{}).innerText})""")
    print(info)
    await pg.screenshot(path='zimtest/w_dark.png')
    await fr.evaluate("document.querySelector('a[data-zb]') && 0")
    # internal link
    n=await fr.evaluate("(()=>{const a=[...document.querySelectorAll('a[data-zb]')].find(a=>a.offsetParent&&!a.closest('.infobox'));a.click();return a.innerText})()")
    await pg.wait_for_timeout(3000); fr=[f for f in pg.frames if f!=pg.main_frame][-1]
    print('clicked',n,'->',await fr.evaluate("(document.querySelector('h1')||{}).innerText"))
    await pg.click('[data-wt]'); await pg.wait_for_timeout(3000)
    await pg.screenshot(path='zimtest/w_light.png')
    print('ERR',errs); await b.close()
asyncio.run(main())
