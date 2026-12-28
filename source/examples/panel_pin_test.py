"""The / panel's pin: a floating panel pinned where it was dragged stays open on outside clicks and Esc, survives a reload,
and hides again once unpinned. A second (non-primary) panel pins on its own.  usage: python3 panel_pin_test.py APP.html"""
import asyncio, sys
from playwright.async_api import async_playwright
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome'); ctx=await b.new_context(viewport={'width':1300,'height':900}); pg=await ctx.new_page()
    errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+sys.argv[1]); await pg.wait_for_timeout(1500)
    vis="[...document.querySelectorAll('.zpanel')].filter(x=>!x.hidden).length"
    ok=[]
    def chk(n, c): ok.append(c); print(('ok   ' if c else 'FAIL ')+n)
    await pg.keyboard.press('/'); await pg.wait_for_timeout(400)
    # drag it somewhere odd first
    box=await pg.locator('.zpanel .ph').bounding_box(); await pg.mouse.move(box['x']+box['width']-200, box['y']+12); await pg.mouse.down(); await pg.mouse.move(700, 300, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(300)
    pos=await pg.evaluate("document.querySelector('.zpanel').style.left")
    chk('pin button shows on a float', await pg.is_visible('[data-ppin]'))
    await pg.click('[data-ppin]'); await pg.wait_for_timeout(300)
    chk('pinned ring', await pg.evaluate("document.querySelector('.zpanel').classList.contains('pinned')"))
    await pg.mouse.click(20, 850); await pg.wait_for_timeout(300); chk('outside click leaves it', await pg.evaluate(vis) == 1)
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300); chk('Esc leaves it', await pg.evaluate(vis) == 1)
    chk('still where it was dragged', await pg.evaluate("document.querySelector('.zpanel').style.left") == pos)
    await pg.reload(); await pg.wait_for_timeout(1500); await pg.keyboard.press('/'); await pg.wait_for_timeout(400)
    chk('pin survives a reload', await pg.evaluate("document.querySelector('.zpanel').classList.contains('pinned')"))
    await pg.click('[data-ppin]'); await pg.wait_for_timeout(300)
    await pg.mouse.click(20, 850); await pg.wait_for_timeout(300); chk('unpinned hides on outside click', await pg.evaluate(vis) == 0)
    # second panel pins by itself
    await pg.keyboard.press('/'); await pg.wait_for_timeout(300); await pg.click('[data-pnew]'); await pg.wait_for_timeout(400)
    await pg.locator('.zpanel >> nth=1').locator('[data-ppin]').click(); await pg.wait_for_timeout(200)
    await pg.mouse.click(20, 850); await pg.wait_for_timeout(300); chk('only the pinned second panel stays', await pg.evaluate(vis) == 1)
    # docked: no pin button
    await pg.locator('.zpanel:not([hidden])').locator('[data-pm=right]').click(); await pg.wait_for_timeout(300)
    chk('no pin button when docked', not await pg.locator('.zpanel:not([hidden])').locator('[data-ppin]').is_visible())
    chk('no page errors', not errs); print(errs)
    print('PASS' if all(ok) else 'FAIL'); await b.close()
asyncio.run(main())
