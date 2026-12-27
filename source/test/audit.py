"""Browser checks for every fault the audit found. Each fails on the version before the fix.
Serve dist/app first, then: python3 test/audit.py [address]"""
import asyncio, json, sys
from playwright.async_api import async_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8123/"
R = []
def ok(name, good, note=""):
    R.append(bool(good)); print(("ok   " if good else "FAIL ") + name + (f"   [{str(note)[:160]}]" if note != "" and not good else ""))
DB = "n=>new Promise(ok=>{const r=indexedDB.open('chillara-2');r.onsuccess=()=>{const s=r.result.transaction('rec').objectStore('rec'),k=s.getAllKeys(),v=s.getAll();v.onsuccess=()=>{r.result.close();ok(Object.fromEntries(k.result.map((x,i)=>[x,v.result[i]]).filter(([x])=>x.startsWith(n))))}}})"
PUT = "o=>new Promise(ok=>{const r=indexedDB.open('chillara-2');r.onsuccess=()=>{const t=r.result.transaction('rec','readwrite');for(const[k,v]of Object.entries(o))t.objectStore('rec').put(v,k);t.oncomplete=()=>{r.result.close();ok()}}})"
LEFT = "document.querySelector('.orb .dry strong')?.textContent"

async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        async def fresh(init=None, setup=True):
            c = await b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, timezone_id="Asia/Kolkata", reduced_motion="reduce")
            if init: await c.add_init_script(init)
            p = await c.new_page(); p.errs = []; p.on("pageerror", lambda e: p.errs.append(str(e))); await p.goto(URL)
            if setup:
                await p.wait_for_selector(".hello"); await p.fill("#i-bank", "5000"); await p.fill("#i-cash", "1000"); await p.click(".hello form .btn.main"); await p.wait_for_selector(".home")
            return c, p
        async def go(p, h): await p.evaluate(f"location.hash='{h}'"); await p.wait_for_timeout(200)
        async def say(p, x): await go(p, "home"); await p.fill("#q", x); await p.press("#q", "Enter"); await p.wait_for_timeout(350)
        async def bill(p, name):
            await go(p, "plan-bills"); await p.locator("[data-a=bill][data-k=expense]").first.click(); await p.fill("#sheet #i-name", name); await p.fill("#sheet #i-amount", "199"); await p.click("#sheet .foot .main"); await p.wait_for_timeout(500)
        text = lambda p: p.evaluate("document.querySelector('#app').innerText")

        # a refused save must say why where it can be seen, not under the Save button
        c, p = await fresh()
        for w, h in ((390, 844), (390, 508), (320, 568), (844, 390)):
            await p.set_viewport_size({"width": w, "height": h}); await p.click(".nav .add"); await p.fill("#sheet #i-amount", "12,50"); await p.wait_for_timeout(400); await p.click("#sheet .foot .main"); await p.wait_for_timeout(400)
            v = await p.evaluate("(()=>{const e=document.querySelector('#sheet .err'),r=e.getBoundingClientRect(),t=document.elementFromPoint(r.left+20,r.top+r.height/2),s=document.querySelector('#sheet .foot .main').getBoundingClientRect();return [e.contains(t),r.bottom<=s.top+1,r.top>0,e.textContent]})()"); ok(f"the reason for a refused save can be seen at {w} by {h}", all(v), v); await p.evaluate("document.querySelector('#sheet').close()"); await p.wait_for_timeout(200)
        await c.close()

        # storage that never answers
        c, p = await fresh("IDBFactory.prototype.open=function(){return {}}", setup=False); await p.wait_for_timeout(9000)
        ok("never stuck on Opening your money", "Opening your money" not in await text(p) and await p.locator("[data-a='again$']").count(), await text(p)); await c.close()

        # one damaged record
        c, p = await fresh(); await say(p, "lunch 120"); await p.wait_for_timeout(1000)
        await p.evaluate(PUT, {"txns:zz": 5, "recur:zz": {"id": "zz", "type": "expense", "name": "x", "amount": 5, "freq": "monthly", "account": "bank", "cat": "food", "u": 1}}); await p.evaluate("localStorage.removeItem('chillara2.copy')"); await p.reload(); await p.wait_for_timeout(900)
        ok("damaged records are left out, and the rest still opens", await p.evaluate(LEFT) == "₹5,880" and not p.errs, await text(p))
        await go(p, "prefs"); ok("Settings says how many", "2 damaged records" in await text(p)); ok("they stay in storage", len(await p.evaluate(DB, "")) and "txns:zz" in await p.evaluate(DB, "txns:"))
        async with p.expect_download() as d: await p.click("[data-a=backup]"); await p.click("#sheet .foot .main")
        ok("and they go into the backup file", len(json.load(open(await (await d.value).path())).get("aside", [])) == 2); await c.close()

        # a page that cannot be drawn offers a rescue file
        c, p = await fresh(); await say(p, "lunch 120"); await p.evaluate("(()=>{Array.prototype.sort=function(){throw new Error('broken')}})()"); await p.evaluate("location.hash='plan-bills'"); await p.wait_for_timeout(300)
        r = await p.locator("[data-a=rescue]").count(); n = 0
        if r:
            async with p.expect_download() as d: await p.click("[data-a=rescue]")
            n = len(json.load(open(await (await d.value).path()))["data"]["txns"])
        ok("a page that breaks says so and saves a rescue file", r and n == 1, n); await c.close()

        # the browser threw the database away
        c, p = await fresh(); await say(p, "lunch 120"); await p.wait_for_timeout(1200); await p.evaluate("new Promise(ok=>{const r=indexedDB.deleteDatabase('chillara-2');r.onsuccess=r.onblocked=ok})"); await p.reload(); await p.wait_for_timeout(1500)
        u = p.locator("[data-a=unlose]"); has = await u.count()
        if has: await u.click(); await p.wait_for_timeout(700)
        ok("lost storage: the surviving copy can be brought back", has and await p.evaluate(LEFT) == "₹5,880" and len(await p.evaluate(DB, "txns:")) == 1, await text(p)); await c.close()

        # the phone closes storage behind a sleeping page
        c, p = await fresh("(()=>{const o=IDBFactory.prototype.open;window.__dbs=[];IDBFactory.prototype.open=function(...a){const r=o.apply(this,a);r.addEventListener('success',()=>window.__dbs.push(r.result));return r}})()"); await say(p, "lunch 120"); await p.evaluate("window.__dbs.forEach(d=>d.close())"); await say(p, "auto 60")
        ok("saving still works after the phone closed storage", len(await p.evaluate(DB, "txns:")) == 2 and await p.evaluate(LEFT) == "₹5,820", await p.evaluate(LEFT)); await c.close()

        # a save that fails after the form closed
        c, p = await fresh("(()=>{const f=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...a){const r=f.apply(this,a);if(window.__full)this.transaction.abort();return r}})()"); await p.click(".nav .add"); await p.fill("#sheet #i-amount", "75"); await p.fill("#sheet #i-note", "Big form"); await p.evaluate("window.__full=true"); await p.click("#sheet .foot .main"); await p.wait_for_timeout(500)
        o = await p.locator("#sheet[open]").count(); ok("a failed save brings the form back with everything in it", o and await p.input_value("#sheet #i-note") == "Big form")
        await p.evaluate("window.__full=false")
        if o: await p.click("#sheet .foot .main"); await p.wait_for_timeout(500)
        ok("and saving again works", len(await p.evaluate(DB, "txns:")) == 1); await c.close()

        # double taps, by position
        c, p = await fresh(); await bill(p, "Aaa"); await bill(p, "Bbb"); await p.wait_for_timeout(500)
        async def tap2(sel):
            x = await p.locator(sel).first.bounding_box(); x = (x["x"] + x["width"] / 2, x["y"] + x["height"] / 2); await p.touchscreen.tap(*x); await p.wait_for_timeout(110); await p.touchscreen.tap(*x); await p.wait_for_timeout(600)
        await tap2("[data-a=paid]"); n = len(await p.evaluate(DB, "txns:")); ok("a double tap on Paid pays one bill", n == 1, n)
        await go(p, "home"); await p.wait_for_timeout(500); await p.click(".nav .add"); await p.fill("#sheet #i-amount", "10"); await p.wait_for_timeout(700); await tap2("#sheet .foot .main"); ok("a double tap on Save does not press what is behind it", not await p.locator("dialog[open]").count() and len(await p.evaluate(DB, "txns:")) == n + 1)
        await p.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close())")
        for _ in range(3): await say(p, "chai 15 cash")
        n = len(await p.evaluate(DB, "txns:")); await go(p, "home"); await p.wait_for_timeout(400); await p.dblclick(".favs .chip"); await p.wait_for_timeout(600); k = len(await p.evaluate(DB, "txns:")) - n; ok("a double tap on a quick chip logs once", k == 1, k)

        # back with a window open
        await go(p, "home"); await go(p, "plan-goals"); await p.click("[data-a=goal]"); await p.go_back(); await p.wait_for_timeout(600); ok("back closes the window and stays on the page", not await p.locator("dialog[open]").count() and await p.evaluate("location.hash") == "#plan-goals" and "Goals" in await text(p), await p.evaluate("location.hash"))
        await p.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close())")
        for h in ("constructor", "__proto__", "plan-toString"): await p.evaluate(f"location.hash='{h}'"); await p.reload(); await p.wait_for_timeout(400); ok(f"a strange address (#{h}) still opens", await p.locator("#app h1").count() and not p.errs, p.errs); p.errs.clear()
        # the Wait list has an amount box too, behind the form
        await p.evaluate("location.hash='home'"); await p.reload(); await p.wait_for_selector(".home"); await go(p, "plan-wait"); await p.click(".nav .add"); await p.wait_for_timeout(200); ok("a new entry on the Wait list page starts in its own amount box", await p.evaluate("!!document.activeElement.closest('#sheet')&&document.activeElement.name=='amount'")); await p.evaluate("document.querySelector('#sheet').close()")
        # a cleared balance is not a balance of zero
        await go(p, "prefs"); await p.click("[data-a=account]:has-text('Cash')"); await p.fill("#sheet #i-bal", ""); await p.click("#sheet .foot .main"); await p.wait_for_timeout(300); ok("an emptied balance is not saved as zero", await p.locator("#sheet[open]").count()); await c.close()

        # script in a backup file
        c, p = await fresh(); await say(p, "lunch 120"); await go(p, "prefs")
        async with p.expect_download() as d: await p.click("[data-a=backup]"); await p.click("#sheet .foot .main")
        o = json.load(open(await (await d.value).path())); bad = '"><img src=x onerror="window.__xss=1">'
        for a in o["data"]["accounts"].values(): a["opening"] = bad; a["created"] = bad
        open("/tmp/bad-backup.json", "w").write(json.dumps(o)); await p.wait_for_timeout(300)
        async with p.expect_file_chooser() as f: await p.click("[data-a=restore]")
        await (await f.value).set_files("/tmp/bad-backup.json"); await p.wait_for_timeout(400)
        if await p.locator("[data-a=takeall]").count(): await p.click("[data-a=takeall]"); await p.wait_for_timeout(500)
        for h in ("home", "prefs", "plan-budgets"): await go(p, h)
        await go(p, "prefs")
        for i in range(2): await p.locator("[data-a=account][data-id]").nth(i).click(); await p.wait_for_timeout(150); await p.evaluate("document.querySelector('#sheet').close()")
        ok("a script hidden in a backup file does not run", not await p.evaluate("window.__xss")); ok("and the entries that were here are untouched", len(await p.evaluate(DB, "txns:")) == 1 and "NaN" not in await text(p)); await c.close()

        # another site on this address emptied the offline copy
        c, p = await fresh(); await p.evaluate("navigator.serviceWorker.ready"); await p.reload(); await p.wait_for_timeout(1200); await p.evaluate("caches.keys().then(k=>Promise.all(k.map(x=>caches.delete(x))))"); await p.reload(); await p.wait_for_timeout(1500); await c.set_offline(True)
        try: await p.reload(); await p.wait_for_timeout(600); good = await p.evaluate(LEFT) == "₹6,000"
        except Exception as e: good = False
        ok("one visit online repairs an emptied offline copy", good); await c.close()

        # two tabs
        c, p = await fresh(); q = await c.new_page(); await q.goto(URL); await q.wait_for_selector(".home"); J = "(async()=>{for(let i=0;i<12;i++){for(let k=0;k<400;k++){const q=document.querySelector('#q');q.value='%s '+(10+i);q.form.requestSubmit();if(!q.value)break;await new Promise(r=>setTimeout(r,15))}await new Promise(r=>setTimeout(r,30))}})()"
        await asyncio.gather(p.evaluate(J % "chai"), q.evaluate(J % "auto")); await p.wait_for_timeout(1500); a = [await x.evaluate(LEFT) for x in (p, q)]; await p.reload(); await p.wait_for_timeout(700); a.append(await p.evaluate(LEFT)); ok("two tabs saving at once agree with storage", len(set(a)) == 1 and len(await p.evaluate(DB, "txns:")) == 24, a); await c.close()
        # layout at the smallest size
        c, p = await fresh(); await p.set_viewport_size({"width": 320, "height": 568}); await p.reload(); await p.wait_for_timeout(700)
        f = await p.evaluate("(()=>{const o=document.querySelector('.orb').getBoundingClientRect(),r=document.createRange();r.selectNodeContents(document.querySelector('.orb .dry strong'));const t=r.getBoundingClientRect();return [Math.round(o.width),Math.round(t.width)]})()"); ok("money left fits inside the orb on a small phone", f[1] < f[0] * 0.95, f)
        await p.set_viewport_size({"width": 844, "height": 390}); await p.wait_for_timeout(500); f = await p.evaluate("(()=>{const o=document.querySelector('.orb').getBoundingClientRect(),r=document.createRange();r.selectNodeContents(document.querySelector('.orb .dry strong'));const t=r.getBoundingClientRect();return [Math.round(o.width),Math.round(t.width)]})()"); ok("and with the phone on its side", f[1] < f[0] * 0.95, f); await p.set_viewport_size({"width": 320, "height": 568}); await go(p, "plan-bills")
        await p.set_viewport_size({"width": 390, "height": 844}); d = await c.new_cdp_session(p); await d.send("Emulation.setSafeAreaInsetsOverride", {"insets": {"top": 59, "topMax": 59, "bottom": 34, "bottomMax": 34}}); await p.click("[data-a=bill][data-k=expense]"); await p.wait_for_timeout(500)
        f = await p.evaluate("[document.querySelector('#sheet').getBoundingClientRect().top,innerHeight-document.querySelector('#sheet .foot .main').getBoundingClientRect().bottom]"); ok("Save stays above the iPhone home bar, and windows below the notch", f[0] >= 59 and f[1] >= 34, f); await p.evaluate("document.querySelector('#sheet').close()"); await p.set_viewport_size({"width": 320, "height": 568})
        s = await p.evaluate("[...document.querySelectorAll('.panel>header .link')].map(e=>Math.round(Math.min(e.getBoundingClientRect().height,e.getBoundingClientRect().width))).filter(x=>x<44)"); ok("small links in panel headings are 44 px to touch", not s, s); await c.close()
        await b.close()
    print(f"\n{sum(R)} of {len(R)} passed"); sys.exit(sum(R) != len(R))
asyncio.run(main())
