import asyncio
from playwright.async_api import async_playwright
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=await b.new_page(viewport={'width':1300,'height':900})
    errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file:///home/claude/v2/out_nowasm.html'); await pg.wait_for_timeout(1200)
    await pg.keyboard.press('/'); await pg.wait_for_timeout(200)
    if not await pg.eval_on_selector('#panel','e=>e.classList.contains("pop")'): await pg.click('[data-pm]')
    vis=lambda: pg.eval_on_selector('#panel','e=>!e.hidden')
    await pg.fill('#panel input','run'); await pg.wait_for_timeout(500)
    print('pop', await pg.eval_on_selector('#panel','e=>e.classList.contains("pop")'))
    r=await pg.query_selector_all('#panel .sres'); print('results',len(r), [await x.inner_text() for x in r][:6])
    # click a dictionary result
    d=[x for x in r if 'ictionar' in (await x.get_attribute('data-h') or '') or 'dict' in (await x.evaluate('e=>e.dataset.i'))]
    await pg.click('[data-pt=dict]'); await pg.fill('#dq','running'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(800)
    await pg.click('#dr .chip'); await pg.wait_for_timeout(300)
    print('after chip visible', await vis(), await pg.inner_text('#dr h2'))
    await pg.click('[data-pt=search]'); await pg.fill('#panel input','marginal cost'); await pg.wait_for_timeout(600)
    t=await pg.query_selector('#panel .sres'); print('first', await t.inner_text()); await t.click(); await pg.wait_for_timeout(400)
    print('after result visible', await vis(), await pg.evaluate('location.hash'))
    await pg.mouse.click(60,600); await pg.wait_for_timeout(200); print('outside click closes', not await vis())
    print('ERR',errs); await b.close()
asyncio.run(main())
