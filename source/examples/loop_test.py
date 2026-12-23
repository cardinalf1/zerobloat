"""The learning loop: Learn this, mistake reasons, rules notes, ten questions after a lesson, Up next, Mistakes, Stats.
usage: loop_test.py APP.html [SCREENSHOT_DIR]     (APP must have the SAT module; keep screenshots out of the repo)"""
import sys, asyncio, os
from playwright.async_api import async_playwright
F, OUT = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else None)
fails = []
def check(name, ok, info=''):
    print(('ok   ' if ok else 'FAIL ') + name, info, flush=True); ok or fails.append(name)
# a made-up history: weak at transitions, slow at circles, two finished tests
SEED = """() => { const P = __zb.progress(), m = __zb.modules().find(m => m.id === 'sat-digital'), now = Date.now(), D = 864e5; let n = 0;
  const add = (cid, k, right, ms, o = {}) => m.chapters.find(c => c.id === cid).questions.filter(q => q.uid && !q.active).slice(o.from || 0, (o.from || 0) + k).forEach((q, i) => P.attempts.push({id: 's' + n++, mid: m.id, cid, qid: q.id, sid: o.sid || 'seed', ts: now - (o.ago || 3) * D + i, kind: q.kind, slowMs: 9e4, timeMs: ms, firstMs: ms, changes: 0, conf: o.mode ? 'test' : 'sure', score: i < right ? 1 : 0, resp: i < right ? q.answer : 0, hesitant: false, ...(o.mode ? {mode: o.mode} : {})}));
  add('tra', 10, 3, 40000); add('circles', 10, 9, 200000); add('wic', 20, 19, 30000); add('lin1', 20, 18, 60000); add('bou', 5, 5, 50000, {mode: 'test', sid: 'T1', from: 40});
  P.sessions.push({id: 'seed', mid: m.id, ts: now - 3 * D, end: now - 3 * D, qids: [], n: 60, label: 'drill'});
  const est = (a, b) => ({configVersion: 1, total: {low: a, high: b, mid: (a + b) / 2}, sections: [{section: 'rw', low: a / 2, high: b / 2}, {section: 'math', low: a / 2, high: b / 2}]});
  P.tests = {}; [[40, 1100, 1240], [20, 1220, 1360]].forEach(([ago, a, b], i) => { P.tests['T' + i] = {id: 'T' + i, mid: m.id, rec: {id: 'T' + i, status: 'finished', startedAt: now - ago * D, test: {kind: 'full'}}, mods: {}, report: {kind: 'full', startedAt: now - ago * D, estimate: est(a, b), sections: []}}; }); }"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--no-sandbox'])
        cx = await b.new_context(viewport={'width': 1360, 'height': 900}); cx.set_default_timeout(8000); pg = await cx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + os.path.abspath(F)); await pg.wait_for_function('window.__zb && __zb.modules().length')
        async def shot(n, full=True):
            if OUT: await pg.screenshot(path=f'{OUT}/{n}.png', full_page=full)
        go = lambda h: pg.evaluate("h => { const t = '#/m/sat-digital' + h; if (location.hash === t) dispatchEvent(new Event('hashchange')); else location.hash = t; }", h)
        P = lambda e: pg.evaluate('() => { const P = __zb.progress(); return ' + e + ' }')
        right = lambda: pg.evaluate("() => { const o = __zb.progress().open, r = o.refs[o.i], q = __zb.modules().flatMap(m => m.chapters.flatMap(c => c.questions)).find(q => q.id === r[2]); return q.answer; }")

        # ---- lesson, then ten questions on the same skill
        await go('/c/tra/start'); await pg.wait_for_selector('.bbten', state='attached')
        while await pg.locator('.bbten:visible').count() == 0:   # step through the lesson's screens
            nx = pg.locator('#art button:visible').filter(has_text='Continue').or_(pg.locator('#art button:visible').filter(has_text='Next')).or_(pg.locator('#art button:visible').filter(has_text='Show')).last
            if not await nx.count(): break
            await nx.click(); await pg.wait_for_timeout(60)
        check('a lesson ends with ten questions', await pg.locator('.bbten:visible').count() == 1); await shot('lp_lesson')
        if await pg.locator('.bbten:visible').count(): await pg.click('.bbten button')
        else: await pg.evaluate("document.querySelector('.bbten button').click()")
        await pg.wait_for_selector('.opt'); refs = await P('P.open.refs'); check('all ten on that skill', len(refs) == 10 and {r[1] for r in refs} == {'tra'}); check('starting them marks the lesson read', await P("!!P.read['sat-digital/tra/start']"))
        # ---- a miss: Learn this, a reason, a rule
        a = await right(); await pg.locator('.opt').nth((a + 1) % 4).click(); await pg.click('[data-c=sure]'); await pg.wait_for_selector('.bbmiss'); await shot('lp_miss')
        await pg.click('.bbmiss [data-why=misread]'); check('reason is saved', await P("P.attempts.at(-1).why") == 'misread')
        await pg.click('.bbmiss summary'); await pg.fill('.bbmiss textarea', ''); await pg.type('.bbmiss textarea', 'abcd 1 However'); await pg.keyboard.press('Enter')
        check('typing a rule neither answers nor moves on', await pg.locator('.bbmiss').count() == 1); check('rule is saved for the skill', (await P("P.notes['sat-digital/tra'].text")).startswith('abcd 1 However'))
        await pg.click('[data-x=next]'); a = await right(); await pg.locator('.opt').nth(a).click(); await pg.click('[data-c=sure]'); await pg.wait_for_selector('.verdict.ok'); check('no nagging when you get it right', await pg.locator('.bbmiss').count() == 0)
        await pg.click('[data-x=next]'); a = await right(); await pg.locator('.opt').nth((a + 1) % 4).click(); await pg.click('[data-c=guess]'); check('a guess suggests "guessed"', 'guessed' in await pg.inner_text('.bbmiss .f'))
        href = await pg.get_attribute('.bbmiss a', 'href'); await pg.click('.bbmiss a'); await pg.wait_for_selector('.chap'); check('Learn this opens a lesson on that skill', '/c/tra/' in href and not href.endswith('/start'), href)
        check('search is unlocked again', await pg.evaluate("!document.body.classList.contains('locked')")); await go('/bb'); await pg.wait_for_selector('.bbnext'); check('the drill waits first in Up next', 'Finish your drill: 3 of 10' in await pg.inner_text('.bbnext'))

        # ---- Mistakes
        await go('/bb/mistakes'); await pg.wait_for_selector('details.log'); check('mistakes list has both', await pg.locator('details.log').count() == 2); await pg.click('[data-mf=why][data-v=misread]'); check('filter by reason', await pg.locator('details.log').count() == 1)
        await pg.click('details.log summary'); await pg.wait_for_selector('.log .bbmiss'); check('the rule follows the skill', 'However' in await pg.input_value('.log .bbmiss textarea')); await shot('lp_mistakes')

        # ---- with a history: Up next, Stats
        await pg.evaluate(SEED); await go('/bb'); await pg.wait_for_selector('.bbalso'); await shot('lp_upnext', False)
        await pg.evaluate("delete __zb.progress().open"); await go('/bb'); t = await pg.inner_text('.bbnext') + await pg.inner_text('.bbalso'); check('reviews first, then the weak skill\'s lesson, then a test', t.index('Review') < t.index('Learn: Transitions') < t.index('Take a test'), t.replace('\n', ' ')[:200])
        await go('/stats'); await pg.wait_for_selector('.bbsrc'); d = await pg.inner_text('#app'); n1 = int(await pg.inner_text('.stats .stat:first-child .v')); check('practice stats leave tests out', n1 == 63 and 'Test history' not in d, n1); check('headline numbers come first', d.index('Attempts') < d.index('Pacing')); check('pacing names the slow skill', 'Circles' in d.split('Skills eating your clock')[1][:80] if 'Skills eating your clock' in d else False); await shot('lp_stats')
        await pg.click('[data-src=test]'); await pg.wait_for_selector('.bbrange'); check('test stats: only tests, with history', int(await pg.inner_text('.stats .stat:first-child .v')) == 5 and await pg.locator('.bbrange').count() == 6); await shot('lp_stats_test')
        await pg.click('[data-src=all]'); await pg.wait_for_timeout(100); check('both together', int(await pg.inner_text('.stats .stat:first-child .v')) == 68)
        await pg.click('[data-src=drill]')
        # ---- other subjects are untouched, phone fits
        if await pg.evaluate("__zb.modules().length > 1"):
            await pg.evaluate("location.hash = '#/m/' + __zb.modules().find(m => m.id !== 'sat-digital').id + '/stats'"); await pg.wait_for_timeout(200); check('other subjects keep their stats page', await pg.locator('.bbsrc').count() == 0)
        await pg.set_viewport_size({'width': 390, 'height': 800})
        for h in ('/bb', '/bb/mistakes', '/stats', '/c/tra/start'):
            await go(h); await pg.wait_for_timeout(200); w = await pg.evaluate('document.documentElement.scrollWidth'); check('fits a phone: ' + h, w <= 390, w)
        await go('/bb'); await shot('lp_phone')
        check('no page errors', not errs, errs[:3]); await b.close()
    print('FAILED: ' + ', '.join(fails) if fails else 'all good'); sys.exit(bool(fails))
asyncio.run(main())
