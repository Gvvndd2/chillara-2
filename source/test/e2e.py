# Uses the app the way a person does, on a phone-sized and a laptop-sized screen.
import asyncio, json, re, sys, os
from playwright.async_api import async_playwright
URL='http://localhost:8123/index.html'
HOOK='''window.__s=[];window.__v=[];const A=window.AudioContext;const co=A.prototype.createOscillator;A.prototype.createOscillator=function(){window.__s.push(1);return co.call(this)};navigator.vibrate=p=>{window.__v.push(p);return true};'''
ok=0; bad=[]
def eq(name,a,b):
    global ok
    if a==b: ok+=1
    else: bad.append(f'{name}: got {a!r}, wanted {b!r}'); print('FAIL',bad[-1])
def yes(name,c,info=''): eq(name+(f' [{info}]' if info and not c else ''),bool(c),True)
class App:
    def __init__(s,pg): s.p=pg
    async def t(s,sel): return re.sub(r'\s+',' ',(await s.p.locator(sel).first.inner_text())).strip()
    async def left(s): await s.p.wait_for_timeout(420); return await s.p.evaluate("document.querySelector('.orb .dry strong').textContent")
    async def go(s,h): await s.p.evaluate(f"location.hash='{h}'"); await s.p.wait_for_timeout(120)
    async def toast(s): await s.p.wait_for_selector('#toast:popover-open'); return await s.t('#toast p')
    async def click(s,sel): await s.p.locator(sel).first.click(); await s.p.wait_for_timeout(90)
    async def sounds(s): n=await s.p.evaluate('__s.length'); await s.p.evaluate('__s.length=0'); return n
    async def say(s,x): await s.go('home'); await s.p.fill('#q',x); await s.p.press('#q','Enter'); await s.p.wait_for_selector('#said'); await s.p.wait_for_timeout(120); return await s.t('#said')
    async def quick(s,x): await s.go('home'); await s.p.fill('#q',x); await s.p.press('#q','Enter'); await s.p.wait_for_timeout(120); return await s.toast()
async def ctx(b,w,h,touch,**k):
    c=await b.new_context(viewport={'width':w,'height':h},has_touch=touch,is_mobile=touch,accept_downloads=True,**k); await c.add_init_script(HOOK); pg=await c.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    await pg.clock.install(time='2026-12-26T18:00:00'); await pg.goto(URL); await pg.wait_for_selector('.hello'); return c,pg,App(pg),errs
async def setup(a):
    p=a.p; await p.fill('#i-bank','6000'); await p.fill('#i-cash','1,000'); await p.click('.hello summary:has-text("fixed amount")'); await p.fill('#i-income','8000'); await p.fill('#i-next','2027-01-05'); await a.click('.hello summary:has-text("credit card")'); await p.fill('#i-owed','500.50'); await p.fill('#i-limit','9000'); await a.click('.hello form .btn.main'); await p.wait_for_selector('.keys')

async def main_flow(b,w,h,touch,calm=False):
    tag='phone' if touch else 'laptop'; tag+=' calm' if calm else ''
    c,p,a,errs=await ctx(b,w,h,touch,**({'reduced_motion':'reduce'} if calm else {}))
    await p.fill('#i-bank','abc'); await a.click('.hello form .btn.main'); yes(tag+' bad setup refused',await p.locator('.hello .err').is_visible())
    await setup(a); eq(tag+' money left',await a.left(),'₹6,499.50'); eq(tag+' no sound on opening',await a.sounds(),0)
    if calm:
        eq('reduced motion followed',await p.evaluate("document.documentElement.dataset.motion"),'reduced')
        await a.go('prefs'); await a.click('[name=motion][value=off]'); await a.click('#i-sound'); await a.go('home')
        eq('motion off',await p.evaluate("document.documentElement.dataset.motion"),'off'); await a.sounds()
    m=await a.quick('250 lunch cash'); yes(tag+' quick add',m.startswith('₹250 saved') and 'Food, Cash, need' in m,m); eq(tag+' left after',await a.left(),'₹6,249.50')
    n=await a.sounds(); yes(tag+' saved sound',(n>0)!=calm,n)
    await a.say('nonsense'); yes(tag+' says what is missing','No price for' in await a.t('#said'),await a.t('#said')); await a.click('#said [data-a=hush]'); eq(tag+' nothing saved',await a.left(),'₹6,249.50')
    # full form
    if touch: await a.click('.nav .add')
    else: await p.keyboard.press('Escape'); await p.evaluate('document.activeElement.blur()'); await p.keyboard.press('n')
    await p.wait_for_selector('#sheet[open]'); yes(tag+' amount focused',await p.evaluate("document.activeElement.id==='i-amount'"))
    await p.keyboard.press('Enter'); yes(tag+' empty amount refused',await p.locator('#sheet .err').is_visible())
    await p.keyboard.type('120+45.5'); eq(tag+' adds up',await a.t('#cost'),'= ₹165.50'); await p.fill('#i-note','Movie'); await p.wait_for_timeout(50)
    eq(tag+' category follows note',await p.evaluate("document.querySelector('#sheet [name=cat]:checked').value"),'outings')
    await a.click('#sheet [name=account][value=card]'); await a.click('#sheet .foot .main'); yes(tag+' saved',(await a.toast()).startswith('₹165.50 saved')); eq(tag+' card spend counts',await a.left(),'₹6,084')
    # edit, delete, undo
    await a.go('entries'); eq(tag+' two entries',await p.locator('#results .row').count(),2)
    await a.click('#results .row >> text=Movie'); await p.fill('#i-amount','200'); await a.click('#sheet .foot .main'); await a.go('home'); eq(tag+' edited',await a.left(),'₹6,049.50')
    await a.go('entries'); await a.click('#results .row >> text=Movie'); await a.click('#sheet .foot .bad'); eq(tag+' deleted',await p.locator('#results .row').count(),1); await a.click('#toast [data-a=undo]'); eq(tag+' undo',await p.locator('#results .row').count(),2)
    if not touch:
        await a.click('#results .row >> text=Movie'); await a.click('#sheet .foot .bad'); await p.keyboard.press('Control+z'); await p.wait_for_timeout(100); eq('ctrl z',await p.locator('#results .row').count(),2)
    # income, search, filter, sort
    await a.quick('+8000 home'); eq(tag+' income',await a.left(),'₹14,049.50'); yes(tag+' savings rate','94%' in await a.t('.keys'),await a.t('.keys'))
    await a.quick('90 bus upi yesterday'); await a.go('entries'); await p.fill('#find','bus'); eq(tag+' search',await p.locator('#results .row').count(),1); await p.fill('#find','zzz'); yes(tag+' no match','Nothing matches' in await a.t('#results')); await a.click('#results [data-a=clearq]')
    await p.select_option('#i-acc','card'); eq(tag+' filter method',await p.locator('#results .row').count(),1); await p.select_option('#i-acc',''); await p.select_option('#i-type','income'); eq(tag+' filter kind',await p.locator('#results .row').count(),1); await p.select_option('#i-type','expense'); await p.select_option('#i-sort','high'); eq(tag+' sort',await p.locator('#results .row b').all_inner_texts(),['Lunch','Movie','Bus']); await a.click('#results .row'); await a.click('#sheet [data-a=close]')
    # budgets
    await a.go('plan-budgets'); await a.click('[data-a=budget][data-id=food]'); await p.fill('#i-amount','500'); await a.click('#sheet .foot .main'); await a.sounds()
    m=await a.quick('150 dinner'); yes(tag+' 80% warning','80% of its budget' in m,m); m=await a.quick('100 snacks'); yes(tag+' 100% warning','whole budget' in m,m); m=await a.quick('1 toffee food'); yes(tag+' over warning','₹1 over' in m,m)
    # bills
    await a.go('plan-bills'); await a.click('.empty [data-a=bill]'); await p.fill('#i-name','Recharge'); await p.fill('#i-amount','299'); await a.click('#sheet [name=cat][value=phone]'); await a.click('#sheet .foot .main'); yes(tag+' yearly cost','₹3,588' in await a.t('.big'))
    before=await a.go('home') or await a.left(); await a.click('[data-a=paid]'); yes(tag+' bill paid','₹299 logged' in await a.toast())
    # goal
    await a.go('plan-goals'); await a.click('.empty [data-a=goal]'); await p.fill('#i-name','Shoes'); await p.fill('#i-target','1200'); await p.fill('#i-by','2027-06-26'); await p.wait_for_timeout(60); yes(tag+' monthly need','₹200 a month' in await a.t('#gneed'),await a.t('#gneed')); await a.click('[data-a=useneed]'); await a.click('#sheet .foot .main'); yes(tag+' goal plan','Needs ₹200 a month' in await a.t('#app')); await a.sounds()
    await a.click('[data-a=fund]'); await p.fill('#i-amount','1200'); await a.click('#sheet .foot .main'); yes(tag+' goal reached','fully funded' in await a.toast()); eq(tag+' confetti only when lively',await p.locator('.confetti').count(),0 if calm else 1); yes(tag+' goal sound',(await a.sounds()>=4)!=calm)
    # wait list
    await a.go('plan-wait'); await p.fill('#i-name','Earbuds'); await p.fill('#i-amount','1499'); await p.wait_for_timeout(60); yes(tag+' price check','Safe per day would go' in await a.t('#price')); await a.click('[data-f=wait] .main'); yes(tag+' cannot buy early',await p.locator('[data-a=buyit]').is_disabled())
    # friends
    await a.quick('lent 200 rahul'); await a.go('plan-friends'); yes(tag+' owed','Rahul' in await a.t('#app') and '₹200' in await a.t('.big')); yes(tag+' friend starts closed',not await p.locator('.fold').is_visible())
    y0=await p.evaluate('scrollY'); await a.click('[data-a=pal]'); await p.wait_for_timeout(350); x=await a.t('.fold'); yes(tag+' friend opens in place','You gave' in x and 'owes you ₹200' in x and 'From Rahul' in x and 'plan-friends' in p.url,x); eq(tag+' page did not jump',await p.evaluate('scrollY'),y0); eq(tag+' says it is open',await p.get_attribute('[data-a=pal]','aria-expanded'),'true')
    await a.click('.palog [data-a=edit]'); await p.fill('#i-amount','250'); await a.click('#sheet .foot .main'); x=await a.t('.fold'); yes(tag+' edit updates it, still open','owes you ₹250' in x,x)
    await a.click('.fold [data-a=add]'); eq(tag+' name filled in',await p.input_value('#i-person'),'Rahul'); await p.click('#sheet [data-a=close]')
    await a.click('[data-a=pal]'); await p.wait_for_timeout(350); yes(tag+' friend closes',not await p.locator('.fold').is_visible()); await a.click('[data-a=pal]')
    await a.click('[data-a=settle]'); await a.click('#sheet .foot .main'); x=await a.t('#app'); yes(tag+' settled','Everyone is square' in x and 'square since' in x); yes(tag+' settled history kept','paid you back' in x and 'You gave' in x and 'all square' in x,x)
    # maybe, treats, letting go
    await a.go('home'); L=await a.left(); m=await a.quick('chai 10 for rahul'); yes(tag+' small amount is a maybe','may come back' in m,m); yes(tag+' counted at once',await a.left()!=L)
    x=await a.say('juice 30 for sreejith'); yes(tag+' asks about a new name','Will Sreejith pay you back' in x,x); await a.click('#said [data-a=aiwill][data-v=no]'); m=await a.quick('juice 40 for sreejith'); yes(tag+' remembers the answer','your treat' in m,m)
    m=await a.quick('flowers 200 for mom'); yes(tag+' mom is a treat','For Mom, your treat' in m,m)
    await a.go('plan-friends'); x=await a.t('#app'); yes(tag+' lists',all(q in x for q in ('May come back','Spent on people','Mom','Sreejith')) and 'You owe' not in x,x[:300])
    await a.click('[data-a=gotback]'); await p.fill('#i-amount','99'); await a.click('#sheet .foot .main'); yes(tag+' too much refused','is open' in await a.t('#sheet .err')); await p.fill('#i-amount','4'); await a.click('#sheet .foot .main'); x=await a.t('#app'); yes(tag+' part came back','₹6' in x and 'May come back' in x,x[:300])
    await a.click('[data-a=letgo]'); x=await a.t('#app'); yes(tag+' let go','May come back' not in x and 'Rahul' in x,x[:300]); await a.click('#toast [data-a=undo]'); yes(tag+' undo let go','May come back' in await a.t('#app'))
    await a.click('.pal [data-a=pal][data-id="maybe:rahul"]'); await p.wait_for_timeout(300); x=await a.t('.fold:not([hidden])'); yes(tag+' history has it all','paid you back' in x and 'You paid' in x and 'You gave' in x,x); await a.click('[data-a=pal][data-id="maybe:rahul"]')
    await a.quick('rahul gave me 6 back'); await a.go('plan-friends'); yes(tag+' typed payback closes it','May come back' not in await a.t('#app'))
    await a.quick('lent rahul 80'); await a.go('plan-friends'); await a.click('[data-a=pal][data-id="loan:rahul"]'); await p.wait_for_timeout(300); await a.click('[data-a=letloan]'); x=await a.toast(); yes(tag+' loan let go','owes you nothing' in x and 'counts as spent' in x,x); yes(tag+' balance is zero','Everyone is square' in await a.t('#app'))
    await a.click('.nav .add'); await a.click('#sheet label:has([name=mode][value=friends])'); await p.fill('#i-amount','700'); await p.fill('#i-person','Gf'); await p.wait_for_timeout(80); yes(tag+' form knows close people',await p.is_checked('[name=will][value=no]') and await p.locator('#wcat').is_visible()); await a.click('#sheet label:has([name=will][value=yes])'); yes(tag+' loan needs no category',not await p.locator('#wcat').is_visible()); await a.click('#sheet label:has([name=will][value=no])'); await a.click('#sheet .foot .main'); yes(tag+' treat saved','Gf' in await a.t('#app'))
    await a.click('.nav .add'); await p.fill('#i-amount','300'); await a.click('#sheet summary'); await p.fill('#i-share','100'); await p.fill('#i-person','Neha'); await a.click('#sheet label:has([name=will][value=maybe])'); await a.click('#sheet .foot .main'); x=await a.t('#app'); yes(tag+' shared part can be a maybe','Neha' in x and '₹100' in x,x[:400])
    # time
    await a.quick('chai 11 at 5:30 pm'); await a.go('entries'); x=await a.t('#results'); yes(tag+' typed time shows','5:30 pm' in x,x[:200])
    await a.click('.nav .add'); t0=await p.input_value('#i-time'); yes(tag+' time filled in',re.fullmatch('18:[0-9][0-9]',t0),t0); await p.fill('#i-amount','13'); await p.fill('#i-note','Timed'); await p.fill('#i-time','23:50'); await a.click('#sheet .foot .main'); yes(tag+' future time refused','not come yet' in await a.t('#sheet .err')); await p.fill('#i-time','09:05'); await a.click('#sheet .foot .main'); x=await a.t('#results'); yes(tag+' chosen time shows','9:05 am' in x)
    await a.click('.nav .add'); await a.click('#sheet label:has([name=day][value="1"])'); eq(tag+' yesterday has no time until set',await p.input_value('#i-time'),''); await p.click('#sheet [data-a=close]')
    await a.click('#results .row:has-text("Timed")'); eq(tag+' edit keeps time',await p.input_value('#i-time'),'09:05'); await p.fill('#i-time',''); await a.click('#sheet .foot .main'); yes(tag+' time can be removed','9:05 am' not in await a.t('#results'))
    # calendar, no-spend day
    await a.go('insights-calendar'); await a.click('[data-a=day][data-id="2026-12-20"]'); await a.click('#app [data-a=quiet]'); yes(tag+' no-spend','A no-spend day' in await a.t('#app .two-up'))
    # what if
    await a.go('insights-whatif'); await p.evaluate("(()=>{const r=document.querySelector('[data-cut=food]');r.value=50;r.dispatchEvent(new Event('input',{bubbles:true}))})()"); await p.wait_for_timeout(500); y=await a.t('#w-year'); yes(tag+' what-if shows money',y!='₹0',y); await a.click('#w-go'); yes(tag+' cuts to budgets','Budget' in await a.t('#app'))
    # review
    await a.go('insights-review'); await p.fill('#i-own','Eat at the mess on weekdays'); await a.click('[data-f=review] .main'); yes(tag+' review kept','Eat at the mess' in await a.t('#app'))
    # recap
    await a.go('insights-overview'); await a.click('[data-a=recap]'); await p.wait_for_selector('#recap[open]'); n=await p.locator('#recap article').count(); yes(tag+' recap cards',n>=5,n)
    for _ in range(n): await a.click('#recap [data-v="1"]'); await p.wait_for_timeout(450 if not calm else 60)
    eq(tag+' recap ends',await p.locator('#recap[open]').count(),0)
    # next day: wait list opens up, then skip
    await p.clock.fast_forward(25*3600*1000); await p.wait_for_timeout(150); await a.go('plan-wait'); await a.click('[data-a=skipit]'); await p.wait_for_timeout(420); yes(tag+' skipped total','₹1,499' in await a.t('#app .stack:nth-child(2) .big'),await a.t('#app'))
    # everything survives a reload
    await a.go('home'); L=await a.left(); await p.reload(); await p.wait_for_selector('.keys'); eq(tag+' saved after reload',await a.left(),L)
    # privacy
    await a.click('[data-a=priv]'); yes(tag+' amounts blurred','blur' in await p.evaluate("getComputedStyle(document.querySelector('.orb .m')).filter")); await p.reload(); await p.wait_for_selector('.keys'); yes(tag+' privacy remembered',await p.evaluate("'priv' in document.documentElement.dataset")); await a.click('[data-a=priv]')
    # new month
    await p.clock.fast_forward(6*86400*1000); await p.wait_for_timeout(1200); yes(tag+' new month',(await a.t('.top h1')).startswith('January') and 'recap is ready' in await a.t('.home')); yes(tag+' month starts at zero','Spent this month ₹0' in await a.t('.keys'),await a.t('.keys'))
    eq(tag+' errors',errs,[]); await c.close()

async def settings(b):
    c,p,a,errs=await ctx(b,1280,800,False); await setup(a); await a.go('prefs')
    D="document.documentElement.dataset."
    for t in ('dark','light'): await a.click(f'[name=theme][value={t}]'); eq('theme '+t,await p.evaluate(D+'mode'),t)
    for x in ('orchid','fern','mercury'):
        await a.click(f'[name=accent][value={x}]'); eq('accent '+x,await p.evaluate(D+'accent'),x)
    for x in ('reduced','off','full'): await a.click(f'[name=motion][value={x}]'); eq('motion '+x,await p.evaluate(D+'motion'),x)
    await a.sounds(); await a.click('#i-sound'); await a.quick('10 chai'); eq('sound off is silent',await a.sounds(),0); await a.go('prefs'); yes('volume locked when off',await p.locator('#i-volume').is_disabled()); await a.click('#i-sound'); yes('sound on plays',await a.sounds()>0)
    await p.evaluate("(()=>{const r=document.querySelector('#i-volume');r.value=0;r.dispatchEvent(new Event('input',{bubbles:true}))})()"); await p.clock.run_for(400); await p.wait_for_timeout(100); await a.sounds(); await a.quick('10 chai'); eq('volume zero is silent',await a.sounds(),0)
    v=await p.evaluate('__v.length'); yes('vibrates',v>0); await a.go('prefs'); await a.click('#i-haptic'); await p.evaluate('__v.length=0'); await a.quick('10 chai'); eq('vibration off',await p.evaluate('__v.length'),0)
    await a.go('prefs'); await a.click('#i-hoursOn'); await p.keyboard.press('Escape'); await a.go('home'); await p.evaluate('document.activeElement.blur()'); await p.keyboard.press('n'); await p.keyboard.type('250'); yes('hours of work','5 h of your work' in await a.t('#cost'),await a.t('#cost')); await p.keyboard.press('Escape')
    await p.wait_for_timeout(100); await p.reload(); await p.wait_for_selector('.keys')
    eq('all remembered',await p.evaluate(f"[{D}mode,{D}accent,{D}motion].join()"),'light,mercury,full'); await a.go('prefs'); eq('switches remembered',await p.evaluate("['sound','haptic','hoursOn'].map(k=>document.getElementById('i-'+k).checked).join()+document.getElementById('i-volume').value"),'true,false,true0')
    # keys
    await a.go('home'); await p.keyboard.press('/'); await p.wait_for_timeout(120); eq('slash',await p.evaluate('document.activeElement.id'),'find'); await p.keyboard.press('Escape'); await p.keyboard.press('3'); await p.wait_for_timeout(80); yes('3 opens plan',(await a.t('.top h1'))=='Plan'); await p.keyboard.press('q'); await p.wait_for_timeout(120); eq('q',await p.evaluate('document.activeElement.id'),'q'); await p.keyboard.type('n'); eq('typing n does not open the form',await p.locator('#sheet[open]').count(),0); await p.fill('#q',''); await p.keyboard.press('Escape'); await p.keyboard.press('?'); yes('? help','New expense' in await a.t('#sheet')); await p.keyboard.press('Escape')
    # backup, erase, restore, CSV
    await a.quick('45.50 bus card'); L=await a.left(); await a.go('prefs'); await a.click('[data-a=backup]')
    await p.fill('#i-pass','longenough1')
    async with p.expect_download() as d: await a.click('#sheet .foot .main')
    f1='/tmp/bk1.json'; await (await d.value).save_as(f1); yes('password backup is unreadable','bus' not in open(f1).read())
    await p.wait_for_timeout(200); await a.click('[data-a=backup]')
    async with p.expect_download() as d: await a.click('#sheet .foot .main')
    f2='/tmp/bk2.json'; await (await d.value).save_as(f2); J=json.load(open(f2)); n=len(J['data']['txns'])
    async with p.expect_download() as d: await a.click('[data-a=csv]')
    f3='/tmp/x.csv'; await (await d.value).save_as(f3); eq('csv rows',len(open(f3,encoding='utf-8-sig').read().strip().split('\n')),n+1)
    await a.click('[data-a=erase]'); await a.click('[data-a=sure]'); await p.wait_for_selector('.hello')
    async with p.expect_file_chooser() as fc: await a.click('[data-a=restore]')
    await (await fc.value).set_files(f1); await p.wait_for_selector('#i-pass'); await p.fill('#i-pass','wrong'); await a.click('#sheet .foot .main'); await p.wait_for_timeout(900); yes('wrong password told','Wrong password' in await a.t('#sheet .err')); await p.fill('#i-pass','longenough1'); await a.click('#sheet .foot .main'); await p.wait_for_selector('[data-a=takeall]'); await a.click('[data-a=takeall]'); await p.wait_for_selector('.keys'); eq('restored exactly',await a.left(),L)
    await a.go('prefs')
    async with p.expect_file_chooser() as fc: await a.click('[data-a=import]')
    await (await fc.value).set_files(f3); await p.wait_for_selector('#prev'); yes('import finds no doubles','0 to add' in await a.t('#prev'),await a.t('#prev')); await p.keyboard.press('Escape')
    open('/tmp/junk.json','w').write('{"a":1}')
    async with p.expect_file_chooser() as fc: await a.click('[data-a=restore]')
    await (await fc.value).set_files('/tmp/junk.json'); await p.wait_for_timeout(150); yes('junk refused','not a Chillara backup' in await a.toast()); await a.go('home'); eq('junk changed nothing',await a.left(),L)
    # money manager + calendar files
    await a.go('prefs'); await a.click('[data-a=mm]')
    async with p.expect_download() as d: await a.click('#sheet .foot .main')
    yes('money manager file',(await d.value).suggested_filename=='money-manager-2026-12.tsv'); await p.wait_for_timeout(150); await a.click('[data-a=remind]')
    async with p.expect_download() as d: await a.click('#sheet .foot .main')
    yes('calendar file',(await d.value).suggested_filename.endswith('.ics')); eq('settings errors',errs,[]); await c.close()

async def talk(b,touch):
    tag='phone ai' if touch else 'laptop ai'
    c,p,a,errs=await ctx(b,390 if touch else 1300,780,touch); await setup(a); await c.set_offline(True); await a.sounds()
    m=await a.say('lunch 120 cash, auto 60 and lent rahul 200'); yes(tag+' logs three','Logged 3. ₹180 spent' in m and 'Gave Rahul' in m,m); eq(tag+' money left after three',await a.left(),'₹6,119.50'); eq(tag+' one sound',(await a.sounds())>0,True)
    if touch: yes('keyboard put away',await p.evaluate("document.activeElement.id!=='q'"))
    await p.wait_for_timeout(400); bx=await p.locator('#said').bounding_box(); yes(tag+' reply is on screen',bx['y']<560,bx)
    await a.click('#said [data-a=saidundo]'); eq(tag+' undo all',await a.left(),'₹6,499.50')
    m=await a.say('zorbing 500'); yes(tag+' asks where it goes','Where does this go' in m,m); await a.click('#said [data-a=aifix][data-cat=other]') if await p.locator('#said [data-cat=outings]').count()==0 else await a.click('#said [data-cat=outings]'); yes(tag+' learned','Learned' in await a.toast()); 
    m=await a.quick('zorbing 700'); yes(tag+' remembers next time','saved' in m and ('Outings' in m or 'Other' in m) ,m); eq(tag+' both counted',await a.left(),'₹5,299.50')
    m=await a.say('my roll number is 45'); yes(tag+' does not log a non-expense','something you paid for' in m,m); eq(tag+' still the same',await a.left(),'₹5,299.50'); await a.click('#said [data-a=hush]')
    m=await a.say('chai 15, samosa, bus 20'); yes(tag+' says which price is missing','No price for "samosa"' in m and 'Logged 2' in m,m)
    m=await a.say('how much on food this month?'); yes(tag+' answers','₹15 on Food this month' in m,m); m=await a.say('and travel?'); yes(tag+' follows up','₹20 on Travel this month' in m,m)
    m=await a.say('how much is left'); yes(tag+' answer matches the orb',(await a.left()) in m,m)
    m=await a.say('can i afford 3000 shoes?'); yes(tag+' affords','Safe per day drops' in m,m); await a.click('#said [data-a=waitfor]'); await a.go('plan-wait'); yes(tag+' on the wait list','Shoes' in await a.t('#app'))
    m=await a.quick('set food budget 3000'); yes(tag+' budget by typing','Food budget: ₹3,000' in m,m); m=await a.quick('delete last'); yes(tag+' delete by typing','deleted' in m,m)
    m=await a.say('who is the president'); yes(tag+' admits limits',"can't answer" in m,m); await a.click('#said [data-a=sayit]'); await p.wait_for_timeout(100); yes(tag+' suggestion works','last week' in await a.t('#said'))
    await a.go('entries'); await a.go('home'); eq(tag+' reply cleared on leaving',await p.locator('#said').count(),0)
    await p.fill('#q','line one'); await p.press('#q','Shift+Enter'); await p.keyboard.type('tea 10'); eq(tag+' new line',await p.input_value('#q'),'line one\ntea 10'); await p.fill('#q','')
    eq(tag+' errors',errs,[]); await c.close()

async def sample_and_old(b):
    c,p,a,errs=await ctx(b,390,780,True); await a.click('[data-a=sample]'); await p.wait_for_selector('.demo'); await a.quick('77 mine cash'); await a.click('[data-a=unsample]'); await p.wait_for_timeout(200); eq('own entry survives',await a.left(),'−₹77'); await a.go('entries'); eq('only mine left',await p.locator('#results .row').count(),1); yes('label gone',await p.locator('.demo').count()==0)
    # swipe
    async def swipe(dx):
        bx=await p.locator('#results .swipe').first.bounding_box(); s=await c.new_cdp_session(p); x,y=bx['x']+170,bx['y']+25
        await s.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
        for i in range(1,7): await s.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x+dx*i/6,'y':y}]})
        await s.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]}); await p.wait_for_timeout(250)
    await swipe(120); eq('swipe right edits',await p.locator('#sheet[open]').count(),1); await a.click('#sheet [data-a=close]'); await swipe(30); eq('small swipe does nothing',await p.locator('#sheet[open]').count(),0); await swipe(-120); eq('swipe left deletes',await p.locator('#results .swipe').count(),0); eq('sample errors',errs,[]); await c.close()
    # the real old app, on the same address
    c=await b.new_context(viewport={'width':1200,'height':850}); p=await c.new_page(); a=App(p); await p.goto('http://localhost:8123/old/index.html'); await p.wait_for_timeout(500)
    print('old first screen:',(await p.locator('body').inner_text())[:300].replace('\n',' | ')); return c,p,a
async def old_part(b):
    c,p,a=await sample_and_old(b)
    names=await p.evaluate("[...document.querySelectorAll('input,select')].map(i=>i.name+':'+i.type).join(' ')"); print(names)
    await c.close()
async def run():
    async with async_playwright() as pw:
        b=await pw.chromium.launch()
        which=sys.argv[1:] or ['ai','phone','laptop','calm','settings','old']
        if 'ai' in which: await talk(b,True); await talk(b,False)
        if 'phone' in which: await main_flow(b,390,780,True)
        if 'laptop' in which: await main_flow(b,1440,900,False)
        if 'calm' in which: await main_flow(b,390,780,True,True)
        if 'settings' in which: await settings(b)
        if 'old' in which: await old_part(b)
        await b.close()
    print(ok,'passed,',len(bad),'failed'); sys.exit(bool(bad))
asyncio.run(run())
