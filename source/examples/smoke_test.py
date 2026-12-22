import sys, asyncio, json
from playwright.async_api import async_playwright
F = sys.argv[1]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width':1280,'height':900}, accept_downloads=True)
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
        await pg.goto('file://' + F); await pg.wait_for_timeout(600)
        await pg.screenshot(path='s_home.jpg', type='jpeg', quality=70)
        mid = await pg.evaluate("__zb.modules()[0].id")
        ch = await pg.evaluate("__zb.modules()[0].chapters[0].id")
        for h in ['', '/syllabus', '/marks', '/mug', '/practice', '/stats', '/c/'+ch, '/c/'+ch+'/syllabus']:
            await pg.evaluate(f"location.hash='#/m/{mid}{h}'"); await pg.wait_for_timeout(500)
            name = 's_' + (h.strip('/').replace('/','_') or 'module') + '.jpg'
            await pg.screenshot(path=name, type='jpeg', quality=70, full_page=True)
            print(h or '/', 'ok', len(await pg.inner_text('#app')))
        # practice run: all questions in module
        await pg.evaluate(f"location.hash='#/m/{mid}/practice'"); await pg.wait_for_timeout(300)
        ns = await pg.query_selector_all('[data-g=n]'); await ns[-1].click(); await pg.click('[data-act=go]'); await pg.wait_for_timeout(300)
        for k in range(2000):
            if await pg.query_selector('h1:has-text("Session results")'): break
            if await pg.query_selector('#qbody .opt:not([disabled])') and await pg.query_selector('#sub [data-c]'):
                opts = await pg.query_selector_all('#qbody .opt'); await opts[0].click(); await opts[-1].click()
                await pg.click('[data-c=unsure]')
            elif await pg.query_selector('#num:not([disabled])'):
                await pg.fill('#num', '6'); await pg.click('[data-c=sure]')
            elif await pg.query_selector('#ans') and await pg.query_selector('[data-c]'):
                await pg.fill('#ans', 'test'); await pg.click('[data-c=sure]')
            elif await pg.query_selector('[data-g]'):
                await pg.click('[data-g="0.5"]')
            elif await pg.query_selector('[data-x=next]'):
                await pg.click('[data-x=next]')
            await pg.wait_for_timeout(120)
        await pg.screenshot(path='s_results.jpg', type='jpeg', quality=70, full_page=True)
        print('results:', (await pg.inner_text('.stats'))[:200].replace('\n',' '))
        await pg.evaluate(f"location.hash='#/m/{mid}/stats'"); await pg.wait_for_timeout(400)
        await pg.screenshot(path='s_stats2.jpg', type='jpeg', quality=70, full_page=True)
        # mug drill
        await pg.evaluate(f"location.hash='#/m/{mid}/mug'"); await pg.wait_for_timeout(300)
        await pg.click('[data-act=drill]'); await pg.wait_for_timeout(200); await pg.click('#fl'); await pg.wait_for_timeout(500)
        await pg.screenshot(path='s_flash.jpg', type='jpeg', quality=70)
        await pg.keyboard.press('3'); await pg.keyboard.press('1'); await pg.wait_for_timeout(200)
        # export
        await pg.evaluate("location.hash='#/settings'"); await pg.wait_for_timeout(400)
        async with pg.expect_download() as dl:
            await pg.click('[data-act=export]')
        d = await dl.value; path = await d.path(); data = json.load(open(path))
        print('export', d.suggested_filename, data['kind'], len(data['modules']), 'mods', len(data['progress']['attempts']), 'attempts', len(data['progress']['mug']), 'mug')
        # wipe & restore in fresh context
        pg2 = await (await b.new_context(accept_downloads=True)).new_page()
        pg2.on('pageerror', lambda e: errs.append('pg2 '+str(e)))
        await pg2.goto('file://' + F); await pg2.wait_for_timeout(500)
        await pg2.evaluate("t => __zb.importText(t, 'x.zerobloat')", open(path).read()); await pg2.wait_for_timeout(300)
        print('restored attempts', await pg2.evaluate("__zb.progress().attempts.length"))
        # search
        await pg.evaluate("location.hash='#/'"); await pg.wait_for_timeout(200)
        await pg.keyboard.press('/'); await pg.keyboard.type('variable'); await pg.wait_for_timeout(200)
        print('search hits', len(await pg.query_selector_all('.sres')))
        await pg.screenshot(path='s_search.jpg', type='jpeg', quality=70)
        # mobile
        await pg.keyboard.press('Escape')
        pg3 = await b.new_page(viewport={'width':390,'height':844}); await pg3.goto('file://'+F+'#/m/'+mid+'/c/'+ch); await pg3.wait_for_timeout(600)
        await pg3.screenshot(path='s_mobile.jpg', type='jpeg', quality=70)
        print('ERRORS:', errs)
        await b.close()
asyncio.run(main())
