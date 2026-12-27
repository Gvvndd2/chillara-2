// The page at the old address. It adds nothing and changes nothing. It can only hand over what is still stored here, and erase it.
const $ = (s) => document.querySelector(s), here = $("#here"), some = (n) => n === 1 ? "1 entry" : `${n.toLocaleString("en-IN")} entries`;
const DB = "chillara-2", COPY = "chillara2.copy";
const isFull = (S) => Object.keys(S.accounts).length || Object.keys(S.txns).length;
// Looks without creating: a database that is not there must not appear just because somebody checked.
const openOld = () => new Promise((ok, no) => {
  const rq = indexedDB.open(DB, 1);
  let made = false;
  rq.onupgradeneeded = () => { made = true; rq.transaction.abort(); };
  rq.onsuccess = () => ok(rq.result);
  rq.onerror = (e) => { e.preventDefault(); made ? ok(null) : no(rq.error); };
  setTimeout(() => no(new Error("slow")), 8000);
});
async function find() {
  const S = emptyState(), aside = [];
  let failed = false;
  try {
    const db = await openOld();
    if (db) {
      db.onversionchange = () => db.close();
      const st = db.transaction("rec").objectStore("rec"), get = (rq) => new Promise((ok, no) => { rq.onsuccess = () => ok(rq.result); rq.onerror = () => no(rq.error); });
      const [keys, recs] = await Promise.all([get(st.getAllKeys()), get(st.getAll())]);
      db.close();
      keys.forEach((k, i) => {
        const j = String(k).indexOf(":"), t = String(k).slice(0, j), id = String(k).slice(j + 1);
        if (!Object.hasOwn(S, t)) return;
        const v = wholeRec(t, id, recs[i]);
        if (v) S[t][id] = v; else aside.push({ key: k, rec: recs[i] });
      });
    }
  } catch (e) { console.warn("The old storage could not be read", e); failed = true; }
  // The quick copy counts only when the real storage has nothing.
  if (!isFull(S) && !aside.length) try { const c = JSON.parse(localStorage.getItem(COPY)); if (c?.s && isFull({ ...emptyState(), ...c.s })) return { S: { ...emptyState(), ...c.s }, aside, failed }; } catch {}
  return { S, aside, failed };
}
let found = null, saved = false;
function show() {
  const n = Object.keys(found.S.txns).length;
  if (!isFull(found.S) && !found.aside.length) {
    here.innerHTML = found.failed ? "<h2>This device did not answer</h2><p>Entries may still be stored here. Close other tabs of the old app, then open this page again. Do not clear your browser data yet.</p>" : "<h2>Nothing is left here</h2><p>No Chillara 2 entries are stored at this old address on this device.</p>";
    return;
  }
  here.innerHTML = `<h2>${some(n)} still stored here</h2><p>Not in the new app yet? Save them as a file, then tap <b>Open a backup file</b> at the new address.</p>
    <form><label>Password for the file<input type="password" id="pass" autocomplete="new-password" placeholder="leave empty for none"></label><button class="main">Save a backup</button><p class="dim" id="said" role="status">Without a password, anyone who has the file can read it. A forgotten password cannot be recovered.</p></form>
    <button class="bad" id="erase">Erase them from here</button>
    <div class="two" id="sure" hidden><p><b>Erase ${some(n)} from this old address?</b> Only do this when the new app shows the same entries and the same money left.${saved ? "" : " You have not saved a backup on this page."}</p><button class="bad" id="yes">Yes, erase them here</button><button id="no">Keep them</button></div>`;
  $("form").onsubmit = async (e) => {
    e.preventDefault();
    const p = $("#pass").value, b = makeBackup(found.S, Date.now(), found.aside);
    $("#said").textContent = "Preparing the file…";
    try {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(p ? await encrypt(b, p) : b)], { type: "application/json" }));
      a.download = `chillara-backup-${localToday()}.json`;
      document.body.append(a); a.click(); a.remove();
      saved = true;
      $("#said").textContent = "Saved to your downloads. Now open it at the new address.";
    } catch (x) { console.error(x); $("#said").textContent = "The file could not be made. Nothing was changed."; }
  };
  $("#erase").onclick = () => { $("#sure").hidden = false; $("#erase").hidden = true; $("#no").focus(); };
  $("#no").onclick = () => { $("#sure").hidden = true; $("#erase").hidden = false; $("#erase").focus(); };
  $("#yes").onclick = async () => {
    try {
      await new Promise((ok, no) => { const rq = indexedDB.deleteDatabase(DB); rq.onsuccess = ok; rq.onerror = () => no(rq.error); rq.onblocked = () => no(new Error("open in another tab")); });
      localStorage.removeItem(COPY); localStorage.removeItem("chillara2.look");
      found = await find(); show();
    } catch (x) { console.error(x); $("#sure p").textContent = "They could not be erased. Close other tabs of the old app and try again."; }
  };
}
find().then((r) => { found = r; show(); });
if (/^https?:$/.test(location.protocol) && "serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
