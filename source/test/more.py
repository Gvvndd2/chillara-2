import asyncio,json,re,sys
from playwright.async_api import async_playwright
MOCK='''(()=>{const K='__cloud';const ls=()=>JSON.parse(localStorage.getItem(K)||'{}');const subs=[];const merge=(a,b)=>{for(const k in b)a[k]=b[k]&&typeof b[k]==='object'&&!Array.isArray(b[k])?merge(a[k]||{},b[k]):b[k];return a};
const snap=(cache)=>{const d=ls();return{docs:Object.keys(d).sort().map(id=>({id,exists:true,data:()=>d[id]})),metadata:{fromCache:cache}}};const fire=()=>subs.forEach(f=>f(snap(false)));
const put=(id,v)=>new Promise((ok,no)=>setTimeout(()=>{if(window.__fail)return no({code:'quota_exceeded'});const d=ls();v===null?delete d[id]:d[id]=v;localStorage.setItem(K,JSON.stringify(d));fire();ok()},25));
const doc=id=>({set:v=>put(id,v),update:v=>{const d=ls();if(!d[id])return Promise.reject({code:'invalid_argument'});return put(id,merge(d[id],v))},delete:()=>put(id,null)});
const db={collection:()=>({doc,onSnapshot(f){subs.push(f);setTimeout(()=>f(snap(true)),10);setTimeout(()=>f(snap(false)),60)}})};addEventListener('storage',fire);
window.__dl=[];window.claude={use:async n=>n==='db'?db:n==='downloads'?{save:async o=>{window.__dl.push([o.filename,typeof o.data==='string'?o.data:await o.data.text()]);return{status:'saved'}}}:null}})();'''
ok=0;bad=0
def yes(n,c,i=''):
    global ok,bad
    if c: ok+=1
    else: bad+=1; print('FAIL',n,i)
async def run():
    async with async_playwright() as pw:
        b=await pw.chromium.launch()
        # 1. set up the real old app, use it, then open the new one on the same address
        c=await b.new_context(viewport={'width':1200,'height':900},accept_downloads=True); p=await c.new_page(); await p.goto('http://localhost:8123/old/index.html'); await p.wait_for_selector('[name=n0]')
        for k,v in {'b0':'5000','b1':'1200','b2':'300','co':'2000','cl':'9000','inc':'8000','next':'2027-01-05','food':'3500'}.items(): await p.fill(f'[name={k}]',v)
        await p.locator('form button.main').first.click(); await p.wait_for_timeout(500)
        for q in ['80 chai cash','1.2k shoes card want','lent 200 rahul','45.50 auto']:
            await p.fill('#q',q); await p.press('#q','Enter'); await p.wait_for_timeout(250)
        await p.evaluate("location.hash='settings-backup'"); await p.wait_for_timeout(200)
        async with p.expect_download() as d: await p.click('[data-a=plainback]')
        await (await d.value).save_as('/tmp/old-backup.json'); O=json.load(open('/tmp/old-backup.json')); A={k:v for k,v in O['data']['accounts'].items()}
        bal={k:v['opening'] for k,v in A.items()}
        for t in O['data']['txns'].values():
            s=t['amount']
            if t['type']=='transfer': bal[t['account']]-=s; bal[t['to']]+=s
            else: bal[t['account']]+= -s if t['type']=='expense' else s
        want=sum(v for k,v in bal.items() if A[k]['type'] in('bank','cash','wallet','card'))
        print('old app entries:',[(t['type'],t['amount'],t.get('note'),t.get('person')) for t in O['data']['txns'].values()],'expected left',want/100)
        fm=lambda v:'₹'+(f'{v//100:,}' if v%100==0 else f'{v/100:,.2f}')
        n=await c.new_page(); errs=[]; n.on('pageerror',lambda e:errs.append(str(e))); await n.goto('http://localhost:8123/index.html'); await n.wait_for_selector('.hello'); yes('old data is found',await n.locator('[data-a=bringold]').count()==1); await n.click('[data-a=bringold]'); await n.click('[data-a=takeall]'); await n.wait_for_selector('.keys'); await n.wait_for_timeout(500)
        L=await n.evaluate("document.querySelector('.orb .dry strong').textContent"); yes('money left matches old data',L==fm(want),(L,fm(want))); await n.evaluate("location.hash='entries'"); await n.wait_for_timeout(200); yes('all entries came',await n.locator('#results .row').count()==len(O['data']['txns'])); await n.evaluate("location.hash='plan-budgets'"); await n.wait_for_timeout(200); yes('food budget came','₹3,500' in await n.inner_text('#app'))
        old=await p.evaluate("new Promise(r=>{const q=indexedDB.open('chillara');q.onsuccess=()=>{const g=q.result.transaction('rec').objectStore('rec').getAllKeys();g.onsuccess=()=>r(g.result.length)}})"); yes('old data untouched',old>10); yes('no errors',not errs,errs); await n.screenshot(path='/tmp/v_old.png'); await c.close()
        # 2. the same file on a different device
        c=await b.new_context(viewport={'width':390,'height':800}); n=await c.new_page(); await n.goto('http://localhost:8123/index.html'); await n.wait_for_selector('.hello')
        async with n.expect_file_chooser() as fc: await n.click('[data-a=restore]')
        await (await fc.value).set_files('/tmp/old-backup.json'); await n.click('[data-a=takeall]'); await n.wait_for_selector('.keys'); await n.wait_for_timeout(500); L=await n.evaluate("document.querySelector('.orb .dry strong').textContent"); yes('old backup file opens',L==fm(want),L); await c.close()
        # 3. saved to a Claude page: two devices, one set of data
        c=await b.new_context(viewport={'width':1200,'height':900}); await c.add_init_script(MOCK); p=await c.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e)))
        U='http://localhost:8124/index.html'
        await p.goto(U); await p.wait_for_selector('.hello'); yes('says it is shared','phone and laptop show the same' in await p.inner_text('.hello')); await p.fill('#i-bank','5000'); await p.click('.hello form .main'); await p.wait_for_selector('.keys')
        q=await c.new_page(); q.on('pageerror',lambda e:errs.append(str(e))); await q.goto(U); await q.wait_for_selector('.keys')
        async def left(x): await x.wait_for_timeout(700); return await x.evaluate("document.querySelector('.orb .dry strong').textContent")
        await p.fill('#q','250 lunch cash'); await p.press('#q','Enter'); yes('first device',await left(p)=='₹4,750'); yes('second device follows',await left(q)=='₹4,750',await left(q))
        await q.evaluate("location.hash='entries'"); await q.wait_for_timeout(100); await q.click('#results .row'); await q.click('#sheet .foot .bad'); await q.wait_for_timeout(300); yes('delete reaches the first',await left(p)=='₹5,000',await left(p)); await q.click('#toast [data-a=undo]'); yes('undo reaches the first',await left(p)=='₹4,750')
        await q.click('#results .row'); await q.fill('#i-date','2026-11-20') if False else None; await q.fill('#i-amount','300'); await q.click('#sheet .foot .main'); yes('edit reaches the first',await left(p)=='₹4,700',await left(p))
        await p.evaluate('window.__fail=1'); await p.fill('#q','99 chai cash'); await p.press('#q','Enter'); await p.wait_for_timeout(300); t=await p.inner_text('#toast'); yes('a failed save is told','did not save' in t,t); await p.evaluate('window.__fail=0'); yes('and not counted',await left(p)=='₹4,700')
        await p.evaluate("location.hash='prefs'"); await p.wait_for_timeout(150); await p.click('[data-a=backup]'); await p.click('#sheet .foot .main'); await p.wait_for_timeout(300); yes('download goes through Claude',(await p.evaluate('__dl[0][0]')).startswith('chillara-backup')); await p.reload(); await p.wait_for_selector('.keys,.demo,.top'); await p.evaluate("location.hash='home'"); yes('kept after reload',await left(p)=='₹4,700'); yes('cloud errors',not errs,errs); await c.close(); await b.close()
    print(ok,'passed,',bad,'failed')
asyncio.run(run())
