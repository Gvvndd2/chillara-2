"""Starting without a monthly income: the days are counted to a date the person picks.
Serve dist/app first, then: python3 test/noincome.py [address]"""
import asyncio, sys
from playwright.async_api import async_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8123/"
R = []
def ok(name, good, note=""): R.append(bool(good)); print(("ok   " if good else "FAIL ") + name + (f"   [{str(note)[:300]}]" if not good else ""))
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        async def fresh(w=390, h=844, scheme="light"):
            c = await b.new_context(viewport={"width": w, "height": h}, is_mobile=True, has_touch=True, timezone_id="Asia/Kolkata", reduced_motion="reduce", color_scheme=scheme); p = await c.new_page(); p.errs = []; p.on("pageerror", lambda e: p.errs.append(str(e))); await p.clock.install(time="2026-12-27T14:00:00+05:30"); await p.goto(URL); await p.wait_for_selector(".hello"); return c, p
        key = lambda p: p.evaluate("document.querySelector('.keys button').innerText.replace(/\\s+/g,' ')")
        async def start(p, until=None):
            await p.fill("#i-bank", "3000"); await p.fill("#i-cash", "500")
            if until: await p.fill("#i-until", until)
            await p.click(".hello form .btn.main"); await p.wait_for_timeout(700)
        c, p = await fresh(); x = await p.inner_text("#app"); ok("the start screen does not ask everybody for a monthly amount", not await p.locator("#i-income").is_visible() and "must last until" in x, x); ok("it suggests the end of this month", await p.input_value("#i-until") == "2026-12-31")
        await start(p); ok("left as it is: counts to the end of the month", "₹700 for 5 days" in await key(p), await key(p)); await p.clock.set_fixed_time("2027-01-02T09:00:00+05:30"); await p.reload(); await p.wait_for_timeout(600); ok("and rolls on to the next month by itself", "for 30 days" in await key(p), await key(p)); await c.close()
        c, p = await fresh(); await start(p, "2026-12-20"); ok("a date in the past is refused, and says why", "later date" in await p.inner_text(".hello .err")); await start(p, "2027-01-20"); ok("a picked date is used: 3,500 over 25 days", "₹140 for 25 days" in await key(p), await key(p))
        await p.reload(); await p.wait_for_timeout(600); ok("and kept after a reload", "₹140 for 25 days" in await key(p))
        await p.fill("#q", "got 2000 from home"); await p.press("#q", "Enter"); await p.wait_for_timeout(600); ok("money from home is added", "₹220 for 25 days" in await key(p), await key(p))
        await p.click(".orb"); await p.wait_for_timeout(300); x = await p.inner_text("#sheet"); ok("the money left window says it is your date", "the date you picked" in x and await p.input_value("#sheet #i-until") == "2027-01-20", x)
        await p.fill("#sheet #i-until", "2026-12-01"); await p.click("#sheet form .btn.main"); await p.wait_for_timeout(300); ok("the window refuses a past date too", await p.locator("#sheet[open]").count() and "later date" in await p.inner_text("#sheet .err")); await p.fill("#sheet #i-until", "2027-02-04"); await p.click("#sheet form .btn.main"); await p.wait_for_timeout(500); ok("changing the date there works", "for 40 days" in await key(p) and "₹137" in await key(p), await key(p))
        await p.click("#toast [data-a=undo]"); await p.wait_for_timeout(500); ok("and can be undone", "for 25 days" in await key(p), await key(p))
        await p.fill("#q", "when does my next money come"); await p.press("#q", "Enter"); await p.wait_for_timeout(500); x = await p.inner_text(".said"); ok("asking about it gives your date", "20 Jan" in x, x)
        await p.clock.set_fixed_time("2027-01-21T09:00:00+05:30"); await p.reload(); await p.wait_for_timeout(600); ok("when the date has passed, it counts to the end of the month", "for 11 days" in await key(p), await key(p)); await p.click(".orb"); await p.wait_for_timeout(300); await p.fill("#sheet #i-until", "2027-01-31"); await p.click("#sheet form .btn.main"); await p.wait_for_timeout(500); ok("picking the end of the month is the same as no date", "for 11 days" in await key(p)); ok("no errors", not p.errs, p.errs); await c.close()
        c, p = await fresh(); await p.click(".hello summary:has-text('fixed amount')"); await p.fill("#i-income", "8000"); await p.fill("#i-next", "2027-01-05"); await start(p); ok("a fixed monthly amount still works", "for 9 days" in await key(p), await key(p)); await p.click(".orb"); await p.wait_for_timeout(300); x = await p.inner_text("#sheet"); ok("and then no date is asked for", "next income" in x and not await p.locator("#sheet #i-until").count(), x); await c.close()
        for w, h, s in ((320, 568, "light"), (390, 844, "dark"), (844, 390, "light")):
            c, p = await fresh(w, h, s); o = await p.evaluate("document.documentElement.scrollWidth-innerWidth"); await p.screenshot(path=f"/tmp/shots/ni-{w}.png"); await start(p, "2027-01-20"); await p.click(".orb"); await p.wait_for_timeout(500); await p.locator("#sheet form .btn.main").scroll_into_view_if_needed(); d = await p.evaluate("(()=>{const e=document.querySelector('#sheet'),z=parseFloat(getComputedStyle(document.querySelector('#sheet #i-until')).fontSize);return [e.scrollWidth-e.clientWidth,z]})()"); await p.screenshot(path=f"/tmp/shots/ni-how-{w}.png"); ok(f"fits at {w} by {h}", o <= 0 and d[0] <= 0 and d[1] >= 16, (o, d)); await c.close()
        await b.close()
    print(f"\n{sum(R)} of {len(R)} passed"); sys.exit(sum(R) != len(R))
asyncio.run(main())
