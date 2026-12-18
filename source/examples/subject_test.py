import asyncio
from playwright.async_api import async_playwright
F='file:///home/claude/v2/bt/subj.html'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=await b.new_page(viewport={'width':1360,'height':1000})
    errs=[]; pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console',lambda m: m.type=='error' and errs.append(m.text))
    await pg.goto(F); await pg.wait_for_timeout(1500)
    print('subjects', await pg.eval_on_selector_all('.subj h3','e=>e.map(x=>x.innerText)'), 'chapters', await pg.eval_on_selector_all('.subj-ch li','e=>e.length'))
    await pg.screenshot(path='bt/home.png')
    href=await pg.get_attribute('.subj-main','href'); print(href)
    await pg.goto(F+href); await pg.wait_for_timeout(500); await pg.screenshot(path='bt/subject.png', full_page=False)
    await pg.goto(F+href+'/syllabus'); await pg.wait_for_timeout(500); await pg.screenshot(path='bt/syllabus.png', full_page=True)
    await pg.goto(F+href+'/c/cost-revenue/syllabus'); await pg.wait_for_timeout(500); await pg.screenshot(path='bt/chsyl.png')
    # practice + stats on subject
    await pg.goto(F+href+'/practice'); await pg.wait_for_timeout(400)
    await pg.goto(F+href+'/stats'); await pg.wait_for_timeout(400)
    await pg.goto(F+href+'/mug'); await pg.wait_for_timeout(400)
    await pg.goto(F+href+'/marks'); await pg.wait_for_timeout(400)
    # old module url redirects
    await pg.goto(F+'#/m/isc-xii-economics'); await pg.wait_for_timeout(400); print('old url h1', await pg.inner_text('h1'))
    print('ERR', errs); await b.close()
asyncio.run(main())
