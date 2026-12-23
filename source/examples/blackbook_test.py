"""Blackbook tab: drills, calculator in Math, resume, notes and .blackbook import.
usage: blackbook_test.py APP.html                          drills, calculator, resume, notes
       blackbook_test.py APP.html SAVE.blackbook          import; totals must match the save file
       add a folder at the end to get screenshots (use '' for no save)   (APP must have the SAT module and Desmos built in)"""
import sys, json, asyncio, os
from playwright.async_api import async_playwright
F, SAVE, OUT = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else ''), (sys.argv[3] if len(sys.argv) > 3 else None)
fails = []
def check(name, ok, info=''):
    print(('ok   ' if ok else 'FAIL ') + name, info); ok or fails.append(name)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--no-sandbox'])
        cx = await b.new_context(viewport={'width': 1360, 'height': 900}); cx.set_default_timeout(8000); pg = await cx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + os.path.abspath(F)); await pg.wait_for_function('window.__zb && __zb.modules().length')
        async def shot(n, full=False):   # only when a folder is given: the pictures show question bank content
            if OUT: await pg.screenshot(path=f'{OUT}/{n}.png', full_page=full)
        go = lambda h: pg.evaluate("h => { const t = '#/m/sat-digital' + h; if (location.hash === t) dispatchEvent(new Event('hashchange')); else location.hash = t; }", h)
        P = lambda e: pg.evaluate('() => { const P = __zb.progress(); return ' + e + ' }')
        if not SAVE:
            await go('/practice'); await pg.wait_for_selector('#bbform')
            check('tab is called Blackbook', 'Blackbook' in await pg.inner_text('.tabs'))
            await shot('bb_empty')
            base = int((await pg.inner_text('#bbform .row .muted')).split()[0].replace(',', ''))
            await pg.check('#bbact'); on = int((await pg.inner_text('#bbform .row .muted')).split()[0].replace(',', ''))
            check('Bluebook questions are off until switched on', on - base == 2019, f'{base} -> {on}'); await pg.uncheck('#bbact')
            # Math drill, answers after each question, calculator
            await pg.click('[data-g=sec][data-v=math]'); await pg.click('[data-g=n][data-v="5"]'); await pg.click('[data-act=bbgo]'); await pg.wait_for_selector('[data-x=calc]')
            ids = await P('P.open.refs.map(r => r[2])')
            act = await pg.evaluate("ids => __zb.modules().find(m => m.id === 'sat-digital').chapters.flatMap(c => c.questions).filter(q => ids.includes(q.id) && q.active).length", ids)
            check('drill has 5 questions, none from Bluebook tests', len(ids) == 5 and act == 0)
            await pg.keyboard.press('/'); check('search stays locked', await pg.is_hidden('#panel'))
            await pg.click('[data-x=calc]'); await pg.wait_for_selector('#panel .dcg-container', timeout=20000); await pg.wait_for_timeout(400)
            check('only calculator tabs open mid-drill', (await pg.inner_text('#panel .ptabs')).split() == ['Graph', 'Calculator', 'Reference'])
            await pg.click('#panel .dcg-mathquill-wrapper, #panel .dcg-expressionitem'); await pg.keyboard.type('y=ab+3'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(200)
            check('typing in Desmos does not answer the question', await P('P.attempts.length') == 0 and not await pg.query_selector('.opt.sel'))
            await shot('bb_calc'); await pg.click('#panel [data-pt=ref]'); await pg.wait_for_selector('.refg'); await shot('bb_ref'); await pg.click('#panel [data-pc]')
            async def answer(conf='sure'):
                if await pg.query_selector('.opt'): await pg.click('.opt >> nth=0')
                else: await pg.fill('#num', '1')
                await pg.click(f'[data-c={conf}]')
            await answer(); await pg.wait_for_selector('.verdict'); await shot('bb_feedback'); await pg.click('[data-x=next]'); await answer()
            # walk out and resume after a reload
            await pg.wait_for_timeout(400); await pg.reload(); await pg.wait_for_function('window.__zb && __zb.modules().length'); await go('/bb'); await pg.wait_for_selector('.bbnext')
            t = await pg.inner_text('.bbnext'); check('unfinished drill offered', '2 of 5' in t, t.replace('\n', ' | ')); await pg.click('[data-act=bbnext]')
            for _ in range(3): await answer('unsure'); await pg.click('[data-x=next]')
            await pg.wait_for_selector('.stats'); s = await P('({n: P.attempts.length, s: P.sessions.length, sn: P.sessions[0].n, open: !!P.open, sids: new Set(P.attempts.map(a => a.sid)).size})')
            check('resumed drill is one session of 5', s == {'n': 5, 's': 1, 'sn': 5, 'open': False, 'sids': 1}, s)
            # answers at the end, timed
            await go('/bb'); await pg.wait_for_selector('#bbform'); await pg.click('[data-g=sec][data-v=rw]'); await pg.click('[data-g=end][data-v="1"]'); await pg.click('[data-g=timed][data-v="1"]'); await pg.click('[data-act=bbgo]'); await pg.wait_for_selector('.opt')
            check('no calculator in Reading and Writing', not await pg.query_selector('[data-x=calc]')); clk = await pg.inner_text('#clk'); check('countdown at test pace', clk == '5:55', clk); await shot('bb_rw')
            for k in range(5):
                check(f'question {k+1} shows no verdict', not await pg.query_selector('.verdict')); await answer()
            await pg.wait_for_selector('.stats'); await shot('bb_results', True); check('answers come at the end', len(await pg.query_selector_all('details.log')) == 5)
            # quick sets
            for q in ['mathhard', 'rwhard', 'grammar', 'rand']:
                await go('/bb'); await pg.wait_for_selector('[data-q]'); await pg.click(f'[data-q={q}]'); await pg.wait_for_selector('#qbody'); n = await P('P.open.refs.length')
                check('quick set ' + q, n == {'mathhard': 15, 'rwhard': 15, 'grammar': 10, 'rand': 20}[q], n)
            # chapter link, notes
            await go('/practice/bou'); await pg.wait_for_selector('#bbform'); check('chapter link preselects the skill', await pg.get_attribute('[data-g=ch][data-v=bou]', 'aria-pressed') == 'true')
            await go('/bb/notes'); await pg.wait_for_selector('#nt-lin1'); await pg.fill('#nt-lin1', 'my note'); await pg.wait_for_timeout(300); check('note saved', await P("P.notes['sat-digital/lin1'].text") == 'my note')
            # another subject keeps plain Practice
            if await pg.evaluate("__zb.modules().some(m => m.id === 'isc-xii-economics')"):
                await pg.evaluate("location.hash = '#/m/isc-xii-economics/practice'"); await pg.wait_for_selector('[data-act=go]'); check('other subjects unchanged', 'Practice' in await pg.inner_text('.tabs'))
        else:
            raw = open(SAVE, 'rb').read(); import zipfile, io
            z = json.loads(zipfile.ZipFile(io.BytesIO(raw)).read('progress.json')); want = [a for a in z['attempts'] if a['status'] == 'final' and a['response']]
            await go('/bb'); await pg.wait_for_selector('[data-act=import]')
            for r in (1, 2):
                async with pg.expect_file_chooser() as fc: await pg.click('[data-act=import]')
                await (await fc.value).set_files(SAVE); await pg.wait_for_selector('.toast'); print('    toast:', await pg.inner_text('.toast >> nth=-1'))
                got = await P('({a: P.attempts.length, k: P.attempts.reduce((s, x) => s + x.score, 0), s: P.sessions.length, f: Object.keys(P.flags).length, n: Object.keys(P.notes || {}).length, t: P.attempts.reduce((s, x) => s + x.timeMs, 0)})')
                exp = {'a': len(want), 'k': sum(a['correct'] for a in want), 's': len({a['sessionId'] for a in want}), 'f': len({f['questionId'] for f in z['flags']}), 'n': len({n['skillCode'] for n in z['rulesNotes']}), 't': sum(a['timeMs'] for a in want)}
                check(f'import {r} matches Blackbook', got == exp, f'{got} vs {exp}'); await pg.wait_for_timeout(5600)
            await shot('bb_home', True); await go('/bb/past'); await pg.wait_for_selector('.bbpast'); await shot('bb_past'); await pg.click('.bbpast .card'); await pg.wait_for_selector('details.log'); await go('/bb/notes'); await pg.wait_for_selector('.bbnote'); await shot('bb_notes')
            await go('/stats'); await pg.wait_for_selector('.stats'); await go('/bb'); await pg.click('[data-q=weak]'); await pg.wait_for_selector('#qbody'); check('weakest set mixes skills', await P('new Set(P.open.refs.map(r => r[1])).size') == 4)
        check('no page errors', not errs, errs[:3]); await b.close()
    print('FAILED: ' + ', '.join(fails) if fails else 'all passed'); sys.exit(bool(fails))
asyncio.run(main())
