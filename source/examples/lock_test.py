import asyncio, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width':1400,'height':900})
        pg.on('console', lambda m: print('C', m.text[:300]))
        await pg.goto('file://'+sys.argv[1]); await pg.wait_for_timeout(1200)
        await pg.evaluate("""()=>{const p=document.getElementById('panel');new MutationObserver(()=>console.log('panel hidden='+p.hidden+' '+new Error().stack.split('\\n').slice(1,4).join(' | '))).observe(p,{attributes:true,attributeFilter:['hidden']});}""")
        m = await pg.evaluate("__zb.modules()[0].id")
        await pg.keyboard.press('/'); await pg.wait_for_timeout(200)
        await pg.evaluate(f"location.hash='#/m/{m}/practice'"); await pg.wait_for_timeout(300); await pg.click('[data-act=go]'); await pg.wait_for_timeout(300)
        for k in range(12):
            if await pg.query_selector('h1:has-text("How")'): break
            if await pg.query_selector('button.opt:not([disabled])'): await (await pg.query_selector_all('button.opt'))[0].click(); await pg.click('[data-c=sure]')
            elif await pg.query_selector('#num:not([disabled])'): await pg.fill('#num','1'); await pg.click('[data-c=sure]')
            elif await pg.query_selector('#sub [data-c]'): await pg.click('#sub [data-c=unsure]')
            elif await pg.query_selector('#fb [data-g]'): await pg.click('#fb [data-g="1"]')
            elif await pg.query_selector('[data-x=next]'): await pg.click('[data-x=next]')
            await pg.wait_for_timeout(80)
        print('panel hidden at end', await pg.evaluate("document.getElementById('panel').hidden"))
        await b.close()
asyncio.run(main())
