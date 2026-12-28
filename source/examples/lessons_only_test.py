"""The default app: SAT lessons with their own 222 questions, and adding a question bank to it.
usage: lessons_only_test.py APP.html [SAVE.blackbook] [SCREENSHOT_DIR]
SAVE is a .blackbook file with questions in it (private: never commit one, and keep screenshots out of the repo)."""
import sys, asyncio, os, json, tempfile, random
from playwright.async_api import async_playwright
F, SAVE, OUT = (sys.argv + [None] * 3)[1:4]
fails = []
def check(name, ok, info=''):
    print(('ok   ' if ok else 'FAIL ') + name, info, flush=True); ok or fails.append(name)
BANK = {'kind': 'zerobloat-bank', 'questions': [
    {'skill': 'TRA', 'level': 'easy', 'band': 2, 'stem': f'Test item {i}: pick the word **{w}**.', 'options': ['however', 'therefore', 'instead', 'also'], 'answer': k, 'solution': 'It says so.'}
    for i, (k, w) in enumerate([(0, 'however'), (1, 'therefore'), (2, 'instead'), (3, 'also')] * 4)] + [
    {'id': 'g1', 'skill': 'lin1', 'stem': 'If $3x = 12$, what is $x$?', 'accepted': ['4'], 'solution': 'Divide by 3.'}, {'skill': 'nope', 'stem': 'x', 'accepted': ['1']}, {'skill': 'TRA', 'stem': 'no answer'}]}
NQ = "__zb.modules().find(m => m.id === 'sat-digital').chapters.reduce((s, c) => s + c.questions.length, 0)"
OWN = 222   # the original questions that come with the lessons
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--no-sandbox'])
        async def fresh():
            cx = await b.new_context(viewport={'width': 1280, 'height': 900}); cx.set_default_timeout(8000); pg = await cx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('file://' + os.path.abspath(F)); await pg.wait_for_function('window.__zb && __zb.modules().length'); return pg
        errs = []; pg = await fresh()
        async def shot(n):
            if OUT: await pg.screenshot(path=f'{OUT}/{n}.png')
        async def go(h, pg=pg):
            await pg.evaluate("h => { const t = '#/m/sat-digital' + h; if (location.hash === t) dispatchEvent(new Event('hashchange')); else location.hash = t; }", h); await pg.wait_for_timeout(250)
        async def add(f, pg=pg):
            async with pg.expect_file_chooser() as fc: await pg.locator('[data-act=import]').first.click()
            await (await fc.value).set_files(f)
        text = lambda: pg.inner_text('#app')
        # ---- no bank
        check('only the SAT is built in, with its own questions and no bank', await pg.evaluate("__zb.modules().map(m => m.id).join()") == 'sat-digital' and await pg.evaluate(NQ) == OWN and await pg.evaluate("__zb.modules()[0].chapters.every(c => c.questions.every(q => /^or-/.test(q.id)))"))
        await pg.evaluate("location.hash = '#/'"); await pg.wait_for_timeout(300); t = await text(); check('home shows the lessons', '8 units · 32 chapters · 228 lessons · 222 questions' in t); await shot('lo_home')
        await go(''); await shot('lo_subject')
        for h in ('/practice', '/bb', '/bb/mistakes', '/bb/past'):
            await go(h); check(h + ' works without a bank', await pg.locator('.bbbare').count() == 0 and len(await text()) > 40)
        await go('/bb/test'); check('a test asks for a bank', await pg.locator('.bbbare [data-act=import]').count() == 1)
        await shot('lo_bare'); await go('/bb/notes'); check('rules notes still work', await pg.locator('textarea').count() > 20)
        await go('/c/tra/start'); check('a lesson opens and ends with questions', await pg.locator('#art').count() == 1 and await pg.locator('.bbten').count() == 1); await shot('lo_lesson')
        await go('/c/tra'); check('no zero counts in a chapter', '(0)' not in await text()); await go('/stats'); check('stats page opens', len(await text()) > 40); await shot('lo_stats')
        # ---- a bank you wrote
        with tempfile.TemporaryDirectory() as d:
            f = os.path.join(d, 'my-bank.json'); json.dump(BANK, open(f, 'w')); bad = os.path.join(d, 'odd.blackbook'); open(bad, 'wb').write(b'not a zip')
            await go('/bb'); await add(bad); await pg.wait_for_timeout(300); check('a broken file is refused politely', await pg.locator('.toast').count() == 1 and await pg.evaluate(NQ) == OWN)
            await add(f); await pg.wait_for_function(NQ + f' === {OWN + 17}'); await pg.wait_for_timeout(300); say = ' '.join(await pg.locator('.toast').all_inner_texts()); check('own bank is added, odd ones reported', '17 questions added' in say and "2 didn't fit" in say, say)
            check('right answers survive the shuffle', await pg.evaluate("__zb.modules()[0].chapters.find(c => c.id === 'tra').questions.filter(q => q.stem.startsWith('Test item')).every(q => q.stem.includes('**' + q.options[q.answer] + '**'))"))
            check('the drill page takes over', await pg.locator('.bbbare').count() == 0); await shot('lo_drill')
            await go('/c/tra/start'); check('lessons now end with questions', await pg.locator('.bbten').count() == 1)
            await go('/bb'); await add(f); await pg.wait_for_timeout(400); check('the same file twice adds nothing', await pg.evaluate(NQ) == OWN + 17)
        await go('/bb/test'); check('the test page copes with a small bank', await pg.locator('.bbbare').count() == 0); await shot('lo_test')
        await pg.reload(); await pg.wait_for_function('window.__zb && __zb.modules().length'); check('the bank is still there after a reload', await pg.evaluate(NQ) == OWN + 17)
        await pg.evaluate("""() => new Promise(r => { const q = indexedDB.open('zerobloat'); q.onsuccess = () => { const s = q.result.transaction('kv', 'readwrite').objectStore('kv'), g = s.get('modules'); g.onsuccess = () => { g.result[0].version = 'old'; s.put(g.result, 'modules').onsuccess = r; }; }; })""")
        await pg.reload(); await pg.wait_for_function('window.__zb && __zb.modules().length'); check('new lessons keep the bank', await pg.evaluate(NQ) == OWN + 17 and 'open' in await pg.evaluate("__zb.modules()[0].version"))
        # ---- a .blackbook file
        if SAVE:
            pg = await fresh(); await go('/bb', pg); await add(SAVE, pg); await pg.wait_for_function(NQ + ' > 4000', timeout=60000); await pg.wait_for_timeout(1500)
            check('blackbook file: bank and answers', await pg.evaluate('__zb.progress().attempts.length') > 0, ' '.join(await pg.locator('.toast').all_inner_texts()))
            await go('/bb/test', pg); check('a full test can start', await pg.locator('button:visible').filter(has_text='tart').count() > 0); await shot('lo_test_full')
            await pg.reload(); await pg.wait_for_function('window.__zb && __zb.modules().length'); check('and it survives a reload', await pg.evaluate(NQ) > 4000)
            await pg.context.storage_state(path=os.environ['STATE'], indexed_db=True) if os.environ.get('STATE') else None
        check('no page errors', not errs, errs[:3]); await b.close()
    print('all good' if not fails else f'{len(fails)} FAILED: {fails}'); sys.exit(bool(fails))
asyncio.run(main())
