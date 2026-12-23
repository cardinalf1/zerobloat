"""Test mode: one module, a section, the full test; clock, break, resume, routing, results.
usage: test_mode_test.py APP.html [SCREENSHOT_DIR]     (APP must have the SAT module and Desmos built in)
The page's clock is faked, so 32 minutes pass in an instant."""
import sys, json, asyncio, os
from playwright.async_api import async_playwright
F, OUT = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else None)
fails = []
def check(name, ok, info=''):
    print(('ok   ' if ok else 'FAIL ') + name, info, flush=True); ok or fails.append(name)
MIN = 60000
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--no-sandbox'])
        await asyncio.gather(run(b, 'short'), run(b, 'full')); await b.close()   # two separate browsers' worth of data, side by side
    print('FAILED: ' + ', '.join(fails) if fails else 'all good'); sys.exit(bool(fails))
async def run(b, part):
    cx = await b.new_context(viewport={'width': 1360, 'height': 850}); cx.set_default_timeout(10000); pg = await cx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
    await pg.clock.install()
    async def load():
        await pg.goto('file://' + os.path.abspath(F)); await pg.wait_for_function('window.__zb && __zb.modules().length')
        await pg.evaluate("location.hash = '#/m/sat-digital/bb/test'"); await pg.wait_for_selector('#btform')
    async def shot(n, full=False):
        if OUT: await pg.screenshot(path=f'{OUT}/{n}.png', full_page=full)
    P = lambda e: pg.evaluate('() => { const P = __zb.progress(), T = Object.values(P.tests || {}).sort((a, b) => b.rec.startedAt - a.rec.startedAt); return ' + e + ' }')
    fr = pg.frame_locator('#bbroom')
    room = lambda: next(f for f in pg.frames if f.parent_frame and f != pg.main_frame and f.url.startswith('about:srcdoc'))
    btn = lambda name: fr.get_by_role('button', name=name, exact=True)
    async def start(kind):
        await pg.click(f'[data-k={kind}]'); await pg.click('[data-act=btstart]'); await btn('Start module').click(); await fr.get_by_text('Question 1 of').wait_for()
    async def key():   # answers to the module on screen, from the bank
        return await pg.evaluate("""() => { const P = __zb.progress(), t = Object.values(P.tests).find(t => t.rec.status === 'in_progress'), s = Object.values(t.mods).find(s => s.status === 'in_progress');
          const by = {}; __zb.modules().forEach(m => m.chapters.forEach(c => c.questions.forEach(q => by[q.id] = q))); return s.queueIds.map(id => { const q = by[id]; return q.kind === 'mcq' ? q.answer : q.accepted[0]; }); }""")
    async def answer(a, i):
        if isinstance(a, int): await fr.locator('ol > li > button:first-child').nth(a).click()
        else: await fr.get_by_label(f'Answer for question {i + 1}').fill(str(a))
    async def module(right):   # answers the first `right` questions, then hands it in
        k = await key()
        for i, a in enumerate(k):
            if i < right: await answer(a, i)
            await btn('Next').click()
            if i < len(k) - 1: await fr.get_by_text(f'Question {i + 2} of').first.wait_for()
        await btn('Submit module').click(); await btn('Submit').click()

    await load()
    if part == 'short':
      # ---- one module: clock, no answers on screen, resume, time runs out
      await shot('tm_setup', True); await start('rw1')
      txt = await room().inner_text('body'); check('module opens with its clock', '32:0' in txt or '31:5' in txt)
      k = await key(); check('27 questions, all with a key', len(k) == 27)
      look = lambda: room().evaluate("(() => { const b = document.querySelector('ol > li > button[aria-pressed=true]'); return b.className + b.firstElementChild.className; })()")
      await answer(k[0], 0); right = await look(); await pg.clock.run_for(20000)
      await btn('Mark for Review').click(); await btn('Next').click(); await fr.get_by_text('Question 2 of').first.wait_for(); await answer((k[1] + 1) % 4, 1); await shot('tm_rw')
      wrong = await look(); html = (await room().inner_html('#root')).lower()
      check('a right and a wrong pick look the same during the test', right == wrong and not any(w in html for w in ('best answer because', 'is incorrect because', 'is correct because')), right[:80])
      await room().evaluate("document.body.focus()"); await pg.keyboard.press('/'); check('search stays shut', await pg.locator('.zpanel:visible, #panel:visible').count() == 0)
      await pg.reload(); await pg.wait_for_selector('#btform'); card = await pg.inner_text('.bbnext'); check('unfinished test is offered after a reload', '32 min left' in card or '31 min left' in card, card.split('\n')[-3:]); await shot('tm_resume')
      await pg.clock.run_for(3 * MIN); await pg.click('[data-act=btgo]'); await btn('Start module').or_(btn('Resume module')).or_(btn('Continue module')).first.click() if not await fr.get_by_text('of 27').count() else None
      await fr.get_by_text('of 27').first.wait_for(); left = await room().inner_text('body'); check('the clock ran while it was closed', '28:' in left[:200], left[:90].replace('\n', ' '))
      prog = await P("Object.values(T[0].mods)[0]"); pr = [prog['progress'][q] for q in prog['queueIds'][:2]]
      check('answers and flags survived', pr[0]['response'] == 'ABCD'[k[0]] and pr[0]['flagged'] and pr[1]['response'] == 'ABCD'[(k[1] + 1) % 4])
      await pg.clock.run_for(24 * MIN); await pg.clock.run_for(1000); check('5 minute warning', await fr.get_by_role('heading', name='5 minutes left').count() == 1); await btn('OK').click()
      await pg.clock.run_for(6 * MIN); await pg.wait_for_selector('.stats')
      r = await P('T[0].report'); mod = r['sections'][0]['modules'][0]
      check('time up hands it in', mod['submittedBy'] == 'timer' and mod['correct'] == 1 and mod['total'] == 27); check('no score for one module', r['estimate'] is None and 'Estimated' not in await pg.inner_text('.stats'))
      at = await P("P.attempts.filter(a => a.mode === 'test')"); check('only questions reached are filed', len(at) == 2 and at[0]['score'] == 1 and at[1]['score'] == 0, len(at))
      await pg.locator('details.log summary').nth(1).click(); await pg.wait_for_function("document.querySelectorAll('details.log .body')[1].innerHTML"); t = await pg.locator('details.log .body').nth(1).inner_text(); check('results show the solution', len(t) > 80, len(t)); await shot('tm_rep_module', True)
      used = set((await P('T[0].mods[Object.keys(T[0].mods)[0]].queueIds')))

      # ---- Math section, everything right: harder module 2, calculator
      await pg.click('a[href$="/bb/test"].btn'); await start('math')
      await btn('Calculator').click(); await pg.clock.run_for(3000); await room().wait_for_selector('.dcg-container', timeout=20000); await pg.clock.run_for(1500); await shot('tm_calc')
      check('Desmos opens, unthemed', await room().evaluate("getComputedStyle(document.querySelector('.dcg-container')).backgroundColor") in ('rgb(255, 255, 255)', 'rgba(0, 0, 0, 0)'))
      await btn('Close calculator').click(); await btn('Reference').click(); await shot('tm_ref'); await btn('Close reference').click()
      await module(22); await btn('Start module').wait_for(); await pg.reload(); await pg.wait_for_selector('.bbnext'); await pg.click('[data-act=btgo]'); await btn('Start module').click()
      k2 = await key(); await module(22); await pg.wait_for_selector('.stats'); r = await P('T[0].report'); e = r['estimate']['sections'][0]
      check('all right goes to the harder module', r['sections'][0]['modules'][1]['tier'] == 'harder'); check('44 of 44 estimates near the top', e['high'] == 800 and e['low'] >= 700, e)
      ids = await P('T.flatMap(t => Object.values(t.mods).flatMap(m => m.queueIds))'); check('no question came twice, across tests', len(ids) == len(set(ids)) == 27 + 44, len(ids))
      await shot('tm_rep_math', True)
    else:
      # ---- full test: weak first module, break, leaving on the break
      await start('full'); await module(2); await btn('Start module').click(); await module(1)
      await fr.get_by_text('The break cannot be ended early').wait_for(); await shot('tm_break'); await pg.clock.run_for(4 * MIN)
      await pg.reload(); await pg.wait_for_selector('.bbnext'); check('on the break after a reload', 'On the break' in await pg.inner_text('.bbnext')); await pg.click('[data-act=btgo]')
      t = await room().inner_text('body') if await fr.get_by_role('timer').inner_text() else ''; check('break kept counting', '5:5' in t or '6:0' in t, t[:60].replace('\n', ' '))
      await pg.clock.run_for(6 * MIN + 1000); await btn('Start module').click(); await module(3); await btn('Start module').click(); await module(0); await pg.wait_for_selector('.stats')
      r = await P('T[0].report'); tot = r['estimate']['total']; check('weak first module goes to the easier one', all(s['modules'][1]['tier'] == 'easier' for s in r['sections']))
      check('total is a range that adds up', tot['low'] < tot['high'] and tot['low'] == sum(s['low'] for s in r['estimate']['sections']) and 400 <= tot['low'] <= tot['high'] <= 1600, tot); await shot('tm_rep_full', True)
      ids = await P('T.flatMap(t => Object.values(t.mods).flatMap(m => m.queueIds))'); check('no question came twice, in one test', len(ids) == len(set(ids)) == 98, len(ids))
      act = await pg.evaluate("ids => __zb.modules().flatMap(m => m.chapters.flatMap(c => c.questions)).filter(q => ids.includes(q.id) && (q.active || !q.uid)).length", ids); check('no Bluebook or original questions', act == 0)
      await pg.evaluate("location.hash = '#/m/sat-digital/bb/past'"); await pg.wait_for_timeout(200); check('tests stay out of past drills', 'Full test' not in await pg.inner_text('#app'))

      # ---- discard, repeats, phone
      await pg.evaluate("location.hash = '#/m/sat-digital/bb/test'"); await start('math1'); await btn('More options').click(); await fr.get_by_role('menuitem', name='Exit (the clock keeps running)').click()
      await pg.wait_for_selector('.bbnext'); await pg.click('[data-act=btdrop]'); await pg.wait_for_timeout(200); check('discard clears it', await pg.locator('.bbnext').count() == 0 and await P('T[0].rec.status') == 'abandoned')
      await pg.set_viewport_size({'width': 390, 'height': 800}); await shot('tm_phone_setup', True); await start('rw1'); await shot('tm_phone')
      check('fits a phone', await room().evaluate('document.documentElement.scrollWidth') <= 391)
      await pg.evaluate("history.back()"); await pg.wait_for_timeout(300); check('back closes the room', await pg.locator('#bbroom').count() == 0)
    check(f'no page errors ({part})', not errs, errs[:3])
asyncio.run(main())
