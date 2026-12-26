# An installed copy finds a new version, offers it, and keeps every entry.
import asyncio, os, shutil, subprocess, sys, tempfile
from playwright.async_api import async_playwright
SITE=os.path.join(os.path.dirname(__file__),'..','dist','app'); D=tempfile.mkdtemp(); ok=True
def check(n,c):
    global ok; ok&=bool(c); print('ok  ' if c else 'FAIL',n)
def put(mark):
    for f in os.listdir(SITE):
        if os.path.isfile(os.path.join(SITE,f)): shutil.copy(os.path.join(SITE,f),D)
    for f in ('index.html','sw.js'):
        p=os.path.join(D,f); s=open(p).read(); s=s.replace('</body>',f'<i id="mark" hidden>{mark}</i></body>') if f=='index.html' else s.replace('const V = "chillara2-',f'const V = "chillara2-{mark}'); open(p,'w').write(s)
SERVER='''import http.server,sys
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(s): s.send_header("Cache-Control","max-age=600"); super().end_headers()
    def log_message(s,*a): pass
http.server.ThreadingHTTPServer(("",8131),H).serve_forever()'''       # the same ten-minute cache as GitHub Pages
async def main():
    put('one'); srv=subprocess.Popen([sys.executable,'-c',SERVER],cwd=D); await asyncio.sleep(1); U='http://localhost:8131/'
    try:
        async with async_playwright() as pw:
            b=await pw.chromium.launch(); c=await b.new_context(viewport={'width':390,'height':844}); p=await c.new_page(); mark=lambda: p.evaluate("document.querySelector('#mark').textContent")
            await p.goto(U); await p.wait_for_selector('.hello'); await p.fill('#i-bank','5000'); await p.click('.hello form .btn.main'); await p.fill('#q','lunch 120'); await p.press('#q','Enter'); await p.wait_for_timeout(1200)
            check('no message the first time','new version' not in await p.inner_text('#toast')); await p.reload(); await p.wait_for_timeout(800); check('saved copy runs',await mark()=='one')
            put('two'); await p.reload(); await p.wait_for_selector('#toast:popover-open:has-text("A new version is ready")',timeout=8000); check('still the saved copy, and it says so',await mark()=='one')
            await p.click('#toast [data-a=reload]'); await p.wait_for_timeout(1200); check('one tap opens the new version',await mark()=='two'); check('entries kept','Lunch' in await p.inner_text('#app'))
            await c.set_offline(True); await p.reload(); await p.wait_for_timeout(600); check('new version works offline',await mark()=='two'); await b.close()
    finally: srv.terminate()
asyncio.run(main()); sys.exit(not ok)
