"""Desmos for everyone on the website: a signed-in browser gets the admin's key from the account and fetches the calculator.
The account and desmos.com are mocked (the build container can reach neither). Two runs: desmos.com allows fetch (offline copy
saved), and desmos.com refuses fetch (the script tag fallback). A signed-out run shows the sign-in note.
usage: python3 desmos_web_test.py /path/to/desmos_calculator.js   (expects /tmp/wk/site built with: build.py --web /tmp/wk/site --empty)"""
import asyncio, sys, threading, http.server, functools, re
from playwright.async_api import async_playwright
JS=open(sys.argv[1], encoding='utf-8').read()
errs3=[]
class H(http.server.SimpleHTTPRequestHandler):
  def log_message(self, *a): pass
async def run(b, cors, signed=True):
  ctx=await b.new_context(viewport={'width':1300,'height':900}, service_workers='block'); seen=[]
  async def dz(route):
    seen.append(route.request.url.split('?')[1] if '?' in route.request.url else '')
    h={'Content-Type':'application/javascript'}
    if cors: h['Access-Control-Allow-Origin']='*'
    await route.fulfill(status=200, headers=h, body=JS)
  await ctx.route(re.compile(r'https://www\.desmos\.com/.*'), dz)
  await ctx.route(re.compile(r'https://.*\.supabase\.co/.*'), lambda r: r.fulfill(status=503, body=''))
  pg=await ctx.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.goto('http://127.0.0.1:8766/'); await pg.wait_for_timeout(1500)
  if signed: await pg.evaluate("""()=>{ const C=__zb.Cloud; C.uid=()=>'u-test'; C.rpc=async n=>{ if(n==='desmos_key') return 'abcdef123456ABCD'; throw new Error('mock: '+n); }; }""")
  await pg.evaluate("__zb.openPanel('graph')"); await pg.wait_for_timeout(4000)
  r=await pg.evaluate("""async()=>[!!window.Desmos, !!document.querySelector('.dcg-container, .dcg-calculator-api-container'), (document.querySelector('.zpanel .pb')||{innerText:''}).innerText.slice(0,80)]""")
  if signed:   # and in 3D, behind the website's security policy
    await pg.evaluate("__zb.openPanel('graph3d', {expressions: ['z=x^2-y^2']})"); await pg.wait_for_timeout(2500)
    r.append(await pg.evaluate("()=>!!document.querySelector('.zpanel[data-tab=graph3d] .dcg-calculator-api-container, .zpanel[data-tab=graph3d] .dcg-container')")); print('3D drawn:', r[3])
  print('cors' if cors else 'no-cors', 'signed in' if signed else 'signed out', '| Desmos:', r[0], '| graph drawn:', r[1], '| text:', repr(r[2]), '| desmos.com asked with:', seen, '| errors:', errs[:3])
  errs3.extend(errs); await ctx.close(); return r, seen
async def main():
  srv=http.server.ThreadingHTTPServer(('127.0.0.1', 8766), functools.partial(H, directory='/tmp/wk/site')); threading.Thread(target=srv.serve_forever, daemon=True).start()
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    a,_=await run(b, True); c,_=await run(b, False); d,s=await run(b, True, False)
    ok = a[0] and a[1] and c[0] and c[1] and a[3] and c[3] and not errs3 and not d[0] and 'Sign in' in d[2] and not s
    print('PASS' if ok else 'FAIL'); await b.close()
  srv.shutdown()
asyncio.run(main())
