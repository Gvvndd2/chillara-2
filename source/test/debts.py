"""Money owed from before the app, and money that has to be paid back.
Serve dist/app first, then: python3 test/debts.py [address]"""
import asyncio, sys, json
from playwright.async_api import async_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8123/"
R = []
def ok(name, good, note=""): R.append(bool(good)); print(("ok   " if good else "FAIL ") + name + (f"   [{str(note)[:400]}]" if not good else ""))
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        async def fresh(w=390, h=844, scheme="light"):
            c = await b.new_context(viewport={"width": w, "height": h}, is_mobile=True, has_touch=True, timezone_id="Asia/Kolkata", reduced_motion="reduce", color_scheme=scheme, accept_downloads=True); p = await c.new_page(); p.errs = []; p.on("pageerror", lambda e: p.errs.append(str(e))); await p.clock.install(time="2026-12-27T14:00:00+05:30"); await p.goto(URL); await p.wait_for_selector(".hello"); return c, p
        flat = "e=>e.innerText.replace(/\\s+/g,' ')"
        async def home(p): return await p.eval_on_selector("main", flat)
        async def nums(p): return await p.evaluate("[...document.querySelectorAll('.keys button')].slice(0,2).map(e=>e.innerText.replace(/\\s+/g,' ')).join(' | ') + ' | left ' + document.querySelector('.orb .dry strong').innerText")
        async def fill(p, who=(), start=True):
            await p.fill("#i-bank", "3000"); await p.fill("#i-cash", "500"); await p.fill("#i-until", "2027-01-20")
            if who: await p.click("#owing summary")
            for i, (n, a, way) in enumerate(who):
                if i: await p.click("[data-a=moredebt]")
                await p.fill(f"[name=who{i}]", n); await p.fill(f"[name=amt{i}]", a)
                if way == "they": await p.click(f"label:has([name=way{i}][value=they])")
            if start: await p.click(".hello form .btn.main"); await p.wait_for_timeout(700)
        async def say(p, t): await p.fill("#q", t); await p.press("#q", "Enter"); await p.wait_for_timeout(500); return (await p.inner_text("#toast")).replace("\n", " ")
        async def people(p): await p.evaluate("location.hash='plan-friends'"); await p.wait_for_timeout(300); return await home(p)
        async def back(p): await p.evaluate("location.hash='home'"); await p.wait_for_timeout(400)
        both = [("Rahul", "10000", "me"), ("Anu", "3000", "they")]

        c, p = await fresh(); await fill(p, both); x = await nums(p)
        ok("old debts leave money left alone", "left ₹3,500" in x, x); ok("safe per day is the same as without them", "₹140 for 25 days" in x, x); ok("and nothing counts as spent", "Spent this month ₹0" in x, x)
        x = await home(p); ok("the home page says what is owed", "You owe ₹10,000" in x and "They owe you ₹3,000" in x and "not taken out of safe per day" in x, x); ok("setting up is not a logged day", (await p.inner_text(".streak")).strip() == "0", await p.inner_text(".streak"))
        await p.screenshot(path="/tmp/shots/d-home.png", full_page=True)
        await p.click(".orb"); await p.wait_for_timeout(300); x = await p.eval_on_selector("#sheet", flat); ok("the money left window explains it", "You owe from before" in x and "₹10,000" in x and "Not taken out above" in x and "₹140" in x, x); await p.screenshot(path="/tmp/shots/d-how.png"); await p.click("#sheet [data-a=close]")
        x = await people(p); ok("people page: both, from before", "They owe you ₹3,000 You owe ₹10,000" in x and "you owe from before" in x and "owes you from before" in x, x); await p.screenshot(path="/tmp/shots/d-people.png")
        await p.click("[data-a=pal][data-id='loan:rahul']"); await p.wait_for_timeout(300); x = await home(p); ok("one name opened", "You owed, from before" in x and "From before" not in x.replace("you owe from before", ""), x); await back(p)
        await p.reload(); await p.wait_for_timeout(700); ok("kept after a reload", "left ₹3,500" in await nums(p) and "You owe ₹10,000" in await home(p))
        t = await say(p, "paid rahul back 2000"); x = await nums(p); ok("paying back part of it takes it from the bank", "left ₹1,500" in x and "₹60" in x and "Spent this month ₹0" in x, x); ok("and says what is still owed", "still owe Rahul ₹8,000" in t, t); ok("the home page follows", "You owe ₹8,000" in await home(p))
        t = await say(p, "anu gave me 1000 back"); x = await nums(p); ok("money coming back goes in, and is not income", "left ₹2,500" in x and "They owe you ₹2,000" in await home(p) and "log income to see it" in await home(p), x)
        await people(p); await p.click("[data-a=settle][data-id=Rahul]"); await p.wait_for_timeout(300); x = await p.eval_on_selector("#sheet", flat); ok("settle no longer asks if they will pay you back", "Will they pay you back" not in x and "Paying them back" in x and "clears what you owe" in x, x); await p.screenshot(path="/tmp/shots/d-settle.png")
        await p.fill("#i-amount", "500"); await p.wait_for_timeout(100); x = await p.inner_text("#willsay"); ok("a part payment says what stays", "still owe ₹7,500" in x, x); await p.click("#sheet .foot .main"); await p.wait_for_timeout(500); x = await home(p); ok("and is saved", "You owe ₹7,500" in x, x)
        await p.click("[data-a=settle][data-id=Anu]"); await p.wait_for_timeout(300); await p.click("#sheet .foot .main"); await p.wait_for_timeout(500); x = await home(p); ok("settling what somebody owes you", "They owe you ₹0" in x and "Settled" in x, x); await back(p); x = await nums(p); ok("the money arrives", "left ₹4,000" in x, x)
        x = await say(p, "who do i owe"); ok("asking works", "You owe ₹7,500: Rahul" in await p.inner_text("#said"), await p.inner_text("#said")); await say(p, "do i owe rahul"); ok("and says from before", "from before" in await p.inner_text("#said"), await p.inner_text("#said"))
        ok("no errors", not p.errs, p.errs); await c.close()

        # typed, not from the start screen
        c, p = await fresh(); await fill(p); t = await say(p, "i owe my friend 10k from before and other one owes me 3k from before"); x = await nums(p); ok("typed exactly as asked: nothing goes negative", "left ₹3,500" in x and "₹140" in x and "Spent this month ₹0" in x, x); x = await home(p); ok("both are remembered", "You owe ₹10,000" in x and "They owe you ₹3,000" in x, x); await c.close()
        c, p = await fresh(); await fill(p); t = await say(p, "i have to give rahul 1000"); x = await nums(p); ok("'have to give' takes nothing from the bank", "left ₹3,500" in x and "Spent this month ₹0" in x, x); ok("and is kept out of safe per day", "₹100 for 25 days" in x, x); ok("and the message says so", "You owe Rahul ₹1,000" in t and "Kept out of safe per day" in t, t)
        await p.click(".orb"); await p.wait_for_timeout(300); x = await p.eval_on_selector("#sheet", flat); ok("the window lists it", "Kept aside to pay people back −₹1,000" in x, x); await p.click("#sheet [data-a=close]")
        t = await say(p, "gave rahul 1000"); x = await nums(p); ok("giving it pays it back, and the daily number does not move", "left ₹2,500" in x and "₹100 for 25 days" in x and "Spent this month ₹0" in x, x); ok("and you are square", "square" in t, t)
        t = await say(p, "borrowed 1000 from rahul"); x = await nums(p); ok("borrowed money is in the bank but not free to spend", "left ₹3,500" in x and "₹100 for 25 days" in x, x)
        t = await say(p, "i owe rahul 5000 from before"); x = await nums(p); ok("old and new with one person stay apart", "₹100 for 25 days" in x and "₹1,000 of it is kept out" in await home(p), x)
        t = await say(p, "paid rahul back 1500"); x = await nums(p); ok("paying back uses the kept money first", "left ₹2,000" in x and "₹80 for 25 days" in x and "You owe ₹4,500" in await home(p), x)
        await p.click("#toast [data-a=undo]") if await p.locator("#toast [data-a=undo]").count() else await say(p, "undo"); await p.wait_for_timeout(400); x = await nums(p); ok("undo", "left ₹3,500" in x and "₹100" in x, x)
        await say(p, "have to pay mess bill 2500"); x = await nums(p); ok("a bill not paid yet is asked about, not logged", "left ₹3,500" in x and "something you paid for" in await p.inner_text("#said"), x); ok("no errors", not p.errs, p.errs); await c.close()

        # what is wrong is said, and nothing typed is lost
        c, p = await fresh(); await fill(p, [("Rahul", "", "me")]); ok("a missing amount is said", "How much is it with Rahul" in await p.inner_text(".hello .err")); await p.fill("[name=amt0]", "abc"); await p.click(".hello form .btn.main"); ok("a wrong amount is said", "not a number above zero" in await p.inner_text(".hello .err")); await p.fill("[name=who0]", ""); await p.fill("[name=amt0]", "500"); await p.click(".hello form .btn.main"); ok("a missing name is said", "Who is the 500 with" in await p.inner_text(".hello .err")); await p.fill("[name=amt0]", ""); await p.click(".hello form .btn.main"); await p.wait_for_timeout(600); ok("an empty row is skipped", "left ₹3,500" in await nums(p) and "Money with people" not in await home(p))
        x = await people(p); ok("an empty people page offers old debts", "Add what was owed before" in x, x); await p.click("[data-a=olddebt]"); await p.click("#sheet .foot .main"); ok("saving nothing is refused", "Type a name" in await p.inner_text("#sheet .err")); await p.fill("#sheet [name=who0]", "O'Brien <b>x</b>"); await p.fill("#sheet [name=amt0]", "250.50"); await p.click("#sheet .foot .main"); await p.wait_for_timeout(500); x = await home(p); ok("added later, with an odd name", "O'Brien <b>x</b>" in x and "₹250.5" in x, x)
        await p.click("[data-a=pal]"); await p.wait_for_timeout(250); await p.click(".palog [data-a=edit]"); await p.wait_for_timeout(300); x = await p.eval_on_selector("#sheet", flat); ok("an old debt can be edited", "No money moves" in x and "Paid with" not in x and not await p.is_checked("#i-aside"), x); await p.screenshot(path="/tmp/shots/d-edit.png"); await p.fill("#i-amount", "700"); await p.check("#i-aside"); await p.click("#sheet .foot .main"); await p.wait_for_timeout(500); await back(p); x = await nums(p); ok("the new amount and the switch are used", "₹112 for 25 days" in x and "left ₹3,500" in x, x)
        await people(p); await p.click(".palog [data-a=edit]"); await p.wait_for_timeout(300); await p.click("label:has([name=dir][value=owed])"); await p.wait_for_timeout(200); await p.click("#sheet .foot .main"); await p.wait_for_timeout(500); x = await home(p); ok("the direction can be turned round", "They owe you ₹700 You owe ₹0" in x, x)
        await p.click(".palog [data-a=edit]"); await p.wait_for_timeout(300); await p.click("label:has([name=dir][value=to])"); await p.wait_for_timeout(200); await p.click("label:has([name=will][value=yes])"); await p.click("#sheet .foot .main"); await p.wait_for_timeout(500); await back(p); x = await nums(p); ok("turned into a real loan, the money leaves the bank", "left ₹2,800" in x, x)
        await people(p); await p.click(".palog [data-a=edit]"); await p.wait_for_timeout(300); await p.click("#sheet [data-a=del]"); await p.wait_for_timeout(500); await back(p); ok("deleted, everything is as before", "left ₹3,500" in await nums(p))
        await p.click("[data-a=add]"); await p.click("label:has([name=mode][value=friends])"); await p.click("label:has([name=dir][value=owe])"); await p.wait_for_timeout(200); await p.fill("#i-amount", "350"); await p.fill("#i-person", "Nihal"); ok("the form keeps new debts aside unless you say not to", await p.is_checked("#i-aside")); await p.click("#sheet .foot .main"); await p.wait_for_timeout(500); x = await nums(p); ok("added from the form", "₹126 for 25 days" in x and "left ₹3,500" in x, x); ok("no errors", not p.errs, p.errs); await c.close()

        # files, settings, limits
        c, p = await fresh(); await fill(p, both); await say(p, "i have to give Nihal 700"); want = await nums(p); wh = await home(p); await p.evaluate("location.hash='prefs'"); await p.wait_for_timeout(300); x = await home(p); ok("the helper account is not shown as a payment method", "From before" not in x and "Friends" in x, x[:600])
        async with p.expect_download() as d: await p.click("[data-a=backup]"); await p.wait_for_timeout(300); (await p.locator("#sheet .btn.main").click()) if await p.locator("#sheet[open] .btn.main").count() else None
        await (await d.value).save_as("/tmp/d-backup.json")
        async with p.expect_download() as d: await p.click("main [data-a=csv]"); await p.wait_for_timeout(200); (await p.locator("#sheet .btn.main").click()) if await p.locator("#sheet[open] .btn.main").count() else None
        csv = open(await (await d.value).path(), encoding="utf-8-sig").read(); ok("the CSV has them", csv.count("From before") == 3 and "keep aside" in csv, csv)
        await p.evaluate("location.hash='entries'"); await p.wait_for_timeout(300); x = await home(p); ok("entries read well", "Owed to Rahul, from before" in x and "Owed by Anu, from before" in x and "Owed to Nihal" in x and "From before" not in x, x); await c.close()
        c, p = await fresh()
        async with p.expect_file_chooser() as fc: await p.click("[data-a=restore]")
        await (await fc.value).set_files("/tmp/d-backup.json"); await p.wait_for_timeout(900)
        if await p.locator("#sheet[open] .btn.main").count(): await p.click("#sheet[open] .btn.main"); await p.wait_for_timeout(900)
        await back(p); await p.wait_for_timeout(300); ok("a backup brings everything back", await nums(p) == want and "You owe ₹10,700" in await home(p) and "₹700 of it" in await home(p), (want, await nums(p))); await c.close()
        c, p = await fresh(); await fill(p, both); await say(p, "monthly limit 1000"); x = await nums(p); ok("with a monthly limit: old debts change nothing", "left ₹1,000" in x and "₹200" in x, x); await say(p, "i have to give Nihal 2400"); x = await nums(p); ok("money above the limit covers a new debt", "₹200" in x, x); await say(p, "i have to give Nihal 600"); x = await nums(p); ok("and what it cannot cover comes off", "₹100 for 5 days" in x, x); await c.close()
        c, p = await fresh(); await fill(p); await say(p, "i have to give rahul 9000"); x = await nums(p); ok("a new debt bigger than your money: nothing is spare", "Safe per day ₹0 nothing spare" in x and "left ₹3,500" in x, x); await say(p, "can i afford 100"); x = await p.inner_text("#said"); ok("and the answer says why", "have to pay back" in x, x); await c.close()

        for w, h, s in ((320, 568, "light"), (390, 844, "dark"), (844, 390, "light")):
            c, p = await fresh(w, h, s); await fill(p, [*both, ("Mohammed Nihal", "12500", "me")], start=False); o = await p.evaluate("[document.documentElement.scrollWidth-innerWidth, Math.min(...[...document.querySelectorAll('#owing input:not([type=radio])')].map(e=>parseFloat(getComputedStyle(e).fontSize))), Math.min(...[...document.querySelectorAll('#owing .opts span, #owing .btn')].map(e=>e.getBoundingClientRect().height))]"); await p.locator("#owing").scroll_into_view_if_needed(); await p.screenshot(path=f"/tmp/shots/d-start-{w}.png", full_page=True); await p.click(".hello form .btn.main"); await p.wait_for_timeout(700); q = await p.evaluate("document.documentElement.scrollWidth-innerWidth"); await people(p); z = await p.evaluate("document.documentElement.scrollWidth-innerWidth"); await p.click("[data-a=olddebt]"); await p.wait_for_timeout(300); y = await p.evaluate("(()=>{const e=document.querySelector('#sheet');return e.scrollWidth-e.clientWidth})()"); await p.screenshot(path=f"/tmp/shots/d-old-{w}.png"); ok(f"fits at {w} by {h}", o[0] <= 0 and o[1] >= 16 and o[2] >= 36 and q <= 0 and z <= 0 and y <= 0, (o, q, z, y)); await c.close()
        await b.close()
    print(f"\n{sum(R)} of {len(R)} passed"); sys.exit(sum(R) != len(R))
asyncio.run(main())
