import asyncio, sys, json
from playwright.async_api import async_playwright
F = 'file://' + sys.argv[1]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(accept_downloads=True, viewport={'width':1400,'height':900}); pg = await ctx.new_page(); errs=[]
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type=='error' and errs.append(m.text[:200]))
        await pg.goto(F); await pg.wait_for_timeout(1500)
        print('home h2:', await pg.eval_on_selector_all('#app h2', 'e=>e.map(x=>x.textContent)'))
        print('gloss terms:', await pg.evaluate('__zb.gloss().length'), (await pg.evaluate('__zb.gloss().slice(0,8).map(g=>g.term)')))
        m = await pg.evaluate("__zb.modules()[0].id"); c = await pg.evaluate("__zb.modules()[0].chapters[1]"); 
        await pg.evaluate(f"location.hash='#/m/{m}/c/{c['id']}/{c['submodules'][1]['id']}'"); await pg.wait_for_timeout(800)
        n = await pg.eval_on_selector_all('a.gl', 'e=>e.length'); print('gl links in lesson:', n)
        if n:
            await pg.hover('a.gl >> nth=0'); await pg.wait_for_timeout(200)
            print('tip:', (await pg.inner_text('#tip'))[:120].replace('\n',' | '))
            await pg.screenshot(path='shots/tip.jpg', type='jpeg', quality=70)
            await pg.click('a.gl >> nth=0'); await pg.wait_for_timeout(300)
            print('panel term:', (await pg.inner_text('#panel .pb'))[:150].replace('\n',' | '))
            await pg.screenshot(path='shots/term.jpg', type='jpeg', quality=70)
        # search
        await pg.keyboard.press('Escape'); await pg.keyboard.press('/'); await pg.wait_for_timeout(200)
        await pg.keyboard.type('margnal cost'); await pg.wait_for_timeout(1500)
        print('search groups:', await pg.eval_on_selector_all('.sgrp', 'e=>e.map(x=>x.textContent)'), 'results', await pg.eval_on_selector_all('.sres', 'e=>e.length'))
        await pg.screenshot(path='shots/search.jpg', type='jpeg', quality=70)
        await pg.keyboard.press('Enter'); await pg.wait_for_timeout(400); print('after enter hash', await pg.evaluate('location.hash'))
        # dictionary
        await pg.evaluate("document.querySelector('[data-pt=dict]') || null")
        await pg.evaluate("window.__zb && 0")
        await pg.keyboard.press('/'); await pg.wait_for_timeout(200); await pg.click('[data-pt=dict]'); await pg.wait_for_timeout(200)
        await pg.fill('#dq', 'running'); await pg.press('#dq', 'Enter'); await pg.wait_for_timeout(4000)
        print('dict:', (await pg.inner_text('#dr'))[:200].replace('\n',' | '))
        await pg.screenshot(path='shots/dict.jpg', type='jpeg', quality=70)
        # popup mode toggle
        await pg.click('[data-pm]'); await pg.wait_for_timeout(200); print('pop?', await pg.evaluate("document.querySelector('#panel').classList.contains('pop')"))
        await pg.click('[data-pm]'); await pg.click('[data-pc]')
        # wiki via JS reader
        await pg.evaluate("location.hash='#/'"); await pg.wait_for_timeout(300)
        await pg.keyboard.press('/'); await pg.click('[data-pt=wiki]'); await pg.wait_for_timeout(300)
        await pg.evaluate("()=>{const i=document.createElement('input');i.type='file';i.id='zf';document.body.appendChild(i)}")
        await pg.set_input_files('#zf', sys.argv[2]); await pg.evaluate("__zb.connectZim(document.getElementById('zf').files[0])"); await pg.wait_for_timeout(3000)
        print('wiki:', (await pg.inner_text('#panel .pb'))[:200].replace('\n',' | '))
        await pg.fill('#wq', 'ray'); await pg.wait_for_timeout(1200); print('wiki sug', await pg.eval_on_selector_all('#wsug .sres', 'e=>e.map(x=>x.textContent)'))
        await pg.click('#wsug .sres >> nth=1'); await pg.wait_for_timeout(2500)
        await pg.screenshot(path='shots/wiki.jpg', type='jpeg', quality=70)
        fr = pg.frame_locator('.wframe'); print('article h1:', (await fr.locator('body').inner_text())[:100].replace('\n',' '))
        await pg.click('[data-pc]')
        # practice lock
        await pg.evaluate(f"location.hash='#/m/{m}/practice'"); await pg.wait_for_timeout(300); await pg.click('[data-act=go]'); await pg.wait_for_timeout(300)
        await pg.keyboard.press('/'); await pg.wait_for_timeout(200); print('panel during practice hidden:', await pg.evaluate("document.querySelector('#panel').hidden"), 'gl in Q:', await pg.eval_on_selector_all('#app a.gl','e=>e.length'))
        for k in range(30):
          try:
            if await pg.query_selector('h1:has-text("Session results")'): break
            if await pg.query_selector('button.opt:not([disabled])'): await (await pg.query_selector_all('button.opt'))[0].click(timeout=3000); await pg.click('[data-c=sure]')
            elif await pg.query_selector('#num:not([disabled])'): await pg.fill('#num','1'); await pg.click('[data-c=sure]')
            elif await pg.query_selector('#sub [data-c]'): await pg.click('#sub [data-c=unsure]')
            elif await pg.query_selector('#fb [data-g]'): await pg.click('#fb [data-g="1"]')
            elif await pg.query_selector('[data-x=next]'): await pg.click('[data-x=next]')
            await pg.wait_for_timeout(80)
          except Exception as e:
            await pg.screenshot(path='shots/fail.jpg', type='jpeg'); print('FAIL', k, str(e)[:300]); break
        await pg.evaluate(f"location.hash='#/m/{m}/stats'"); await pg.wait_for_timeout(500)
        print('stats h2:', await pg.eval_on_selector_all('#app h2', 'e=>e.map(x=>x.textContent)'))
        await pg.screenshot(path='shots/stats.jpg', type='jpeg', quality=70, full_page=True)
        # make page downloads
        await pg.evaluate("location.hash='#/make'"); await pg.wait_for_timeout(300)
        for k in ['skill','example','format']:
            async with pg.expect_download() as dl: await pg.click(f'[data-dl={k}]')
            d = await dl.value; print('dl', d.suggested_filename, len(open(await d.path(),'rb').read()))
        await pg.screenshot(path='shots/make.jpg', type='jpeg', quality=70, full_page=True)
        # import example module, check home grouping
        ex = open('/home/claude/v2/assets/example-demand-supply.zbmod.json').read()
        await pg.evaluate("t=>__zb.importText(t,'ex.zbmod.json')", ex); await pg.evaluate("location.hash='#/'"); await pg.wait_for_timeout(400)
        print('home h2 after:', await pg.eval_on_selector_all('#app h2', 'e=>e.map(x=>x.textContent)'))
        await pg.screenshot(path='shots/home.jpg', type='jpeg', quality=70, full_page=True)
        print('ERRORS', errs); await b.close()
asyncio.run(main())
