# Opening on a phone whose storage is slow: the last known numbers show at once, and nothing is lost or wrong.
import asyncio, sys
from playwright.async_api import async_playwright
ok=True
def check(n,c,i=''):
    global ok; ok&=bool(c); print('ok  ' if c else 'FAIL',n,'' if c else i)
SLOW='''(()=>{let n=0;const r=requestAnimationFrame;window.requestAnimationFrame=f=>{n++;return r(f)};window.__raf=()=>{const x=n;n=0;return x};
if(localStorage.getItem('slow')){const o=IDBFactory.prototype.open;IDBFactory.prototype.open=function(...a){const q=o.apply(this,a);Object.defineProperty(q,'onsuccess',{set(f){q.addEventListener('success',e=>setTimeout(()=>f.call(q,e),2500))}});return q}}})()'''
async def main():
    async with async_playwright() as pw:
        b=await pw.chromium.launch(); c=await b.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True); await c.add_init_script(SLOW); p=await c.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e)))
        left=lambda: p.evaluate("document.querySelector('.orb .dry strong')?.textContent")
        async def add(x): await p.fill('#q',x); await p.press('#q','Enter')
        await p.goto('http://localhost:8123/index.html'); await p.wait_for_selector('.hello'); await p.fill('#i-bank','5000'); await p.click('.hello form .btn.main'); await add('lunch 120'); await p.wait_for_timeout(2000)
        await p.evaluate("localStorage.setItem('slow','1')"); await p.reload(); await p.wait_for_timeout(700); check('numbers show before storage answers',await left()=='₹4,880',await left())
        await add('auto 60'); await p.wait_for_timeout(300); check('typing early waits for storage',await left()=='₹4,880',await left()); await p.wait_for_timeout(3200); check('and is saved once it answers',await left()=='₹4,820',await left())
        await p.evaluate("localStorage.removeItem('slow')"); await p.reload(); await p.wait_for_timeout(900); check('still there after a reload',await left()=='₹4,820',await left())
        await p.evaluate("(()=>{const o=JSON.parse(localStorage.getItem('chillara2.copy'));for(const t of Object.values(o.s.txns)){t.amount=100;t.parts[0].amount=100;t.u=1}localStorage.setItem('chillara2.copy',JSON.stringify(o));localStorage.setItem('slow','1')})()"); await p.reload(); await p.wait_for_timeout(700); w=await left(); await p.wait_for_timeout(3600); check('an out-of-date copy is corrected',w=='₹4,998' and await left()=='₹4,820',f'{w} then {await left()}')
        await p.evaluate("localStorage.setItem('chillara2.copy','{broken')"); await p.evaluate("localStorage.removeItem('slow')"); await p.reload(); await p.wait_for_timeout(900); check('a damaged copy does no harm',await left()=='₹4,820',await left())
        await p.wait_for_timeout(9000); await p.evaluate('__raf()'); await p.wait_for_timeout(1500); n=await p.evaluate('__raf()'); check('the liquid rests when nobody touches it',n==0,n); await p.touchscreen.tap(200,300); await p.wait_for_timeout(500); n=await p.evaluate('__raf()'); check('a touch wakes it',n>5,n)
        await p.evaluate("document.querySelector('#sheet').close()"); await p.evaluate("location.hash='prefs'"); await p.wait_for_timeout(300); await p.click('[data-a=erase]'); await p.wait_for_timeout(300); f=p.locator('#sheet input'); 
        if await f.count(): await f.first.fill('erase')
        await p.locator('#sheet .btn.bad').first.click(); await p.wait_for_timeout(700); check('erasing also erases the copy',await p.evaluate("localStorage.getItem('chillara2.copy')")is None); await p.reload(); await p.wait_for_timeout(600); check('and it stays erased',await p.locator('.hello').count()==1)
        check('no errors',not errs,errs); await b.close()
asyncio.run(main()); sys.exit(not ok)
