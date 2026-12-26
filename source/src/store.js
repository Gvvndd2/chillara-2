// Storage. Three places, tried in order:
//   1. the page's own cloud database, when this is opened as a private Claude page (phone and laptop share it)
//   2. IndexedDB in this browser
//   3. memory only, with a clear warning
// Every write is a list of {t: table, id, v: record or null}. commit() returns the list that undoes it.
const DB_NAME = "chillara-2", STORE = "rec";
let state = emptyState(), idb = null, cloud = null, chan = null, mode = "memory", ready;
// Nothing is written before storage has answered. Until then the screen shows the quick copy below.
let queue = new Promise((ok) => { ready = ok; });
let onOutside = () => {}, onFail = () => {};
let aside = [];                                     // records in storage that are too damaged to use, kept there untouched
let lost = null;                                    // the quick copy, when the browser has thrown the real storage away
const ask = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const finished = (tx) => new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(tx.error || new Error("Saving failed")); });

/* A quick copy of everything in localStorage, which can be read before the first paint. Real storage can take from a
   tenth of a second to a few seconds to answer. The copy is only for showing: real storage always replaces it. */
const COPY = "chillara2.copy";
let copyTimer;
function readCopy() {
  try { const o = JSON.parse(localStorage.getItem(COPY) || "null"); return o?.v === 1 && Object.keys(o.s.accounts).length ? { ...emptyState(), ...o.s } : null; } catch { return null; }
}
function writeCopy(erased) {
  clearTimeout(copyTimer);
  copyTimer = 0;
  // Without working storage, or with nothing in it, this copy may be the last one there is. Only erasing removes it.
  if (erased !== true && (mode === "memory" || !Object.keys(state.accounts).length)) return;
  try {
    const t = erased === true ? "" : JSON.stringify({ v: 1, s: state });
    if (t && t.length < 2e6) localStorage.setItem(COPY, t); else localStorage.removeItem(COPY);
  } catch { try { localStorage.removeItem(COPY); } catch {} }
}
const copySoon = () => { clearTimeout(copyTimer); copyTimer = setTimeout(writeCopy, 900); };
addEventListener("pagehide", () => copyTimer && writeCopy());
document.addEventListener("visibilitychange", () => document.hidden && copyTimer && writeCopy());

async function readAll(db) {
  const st = db.transaction(STORE).objectStore(STORE), [keys, recs] = await Promise.all([ask(st.getAllKeys()), ask(st.getAll())]), N = emptyState();
  const bad = [];
  keys.forEach((k, i) => {
    const j = String(k).indexOf(":"), t = String(k).slice(0, j), id = String(k).slice(j + 1);
    if (!Object.hasOwn(N, t)) return;
    const v = wholeRec(t, id, recs[i]);
    if (v) N[t][id] = v; else bad.push({ key: k, rec: recs[i] });
  });
  if (db === idb) aside = bad;
  return N;
}
async function openDb() {
  const rq = indexedDB.open(DB_NAME, 1);
  rq.onupgradeneeded = () => rq.result.createObjectStore(STORE);
  idb = await ask(rq);
  idb.onversionchange = () => idb.close();
}
/* One write, all of it or none of it. Phones can close storage behind a page that sat in the background, and every save
   after that would fail. So open it once more, and if it came back empty, put everything on screen back in as well. */
async function write(fn) {
  const go = (extra) => { const tx = idb.transaction(STORE, "readwrite"), st = tx.objectStore(STORE), end = finished(tx); extra?.(st); fn(st); return end; };
  try { await go(); } catch (e) {
    if (e?.name !== "InvalidStateError") throw e;
    await openDb();
    const n = await ask(idb.transaction(STORE).objectStore(STORE).count());
    await go(n ? null : (st) => { for (const t of TABLES) for (const [id, v] of Object.entries(state[t])) st.put(v, t + ":" + id); });
  }
}
async function openLocal() {
  const quick = Object.keys(state.accounts).length ? state : null;
  await openDb();
  state = await readAll(idb);
  if (quick && !Object.keys(state.accounts).length && !Object.keys(state.txns).length) lost = quick;
  mode = "local";
  try {
    chan = new BroadcastChannel(DB_NAME);
    // In line with this tab's own saves, so that neither can overwrite what the other just read.
    chan.onmessage = () => { queue = queue.then(async () => { state = await readAll(idb); lost = null; copySoon(); onOutside(); }).catch((e) => console.warn("Could not read the other tab's change", e)); };
  } catch {}
  navigator.storage?.persist?.().catch(() => {});
}
// The first Chillara kept its data in a database called "chillara" on the same address. Read it, never change it.
async function readOld() {
  try {
    if (indexedDB.databases && !(await indexedDB.databases()).some((d) => d.name === "chillara")) return null;
    let fresh = false;
    const rq = indexedDB.open("chillara");
    rq.onupgradeneeded = () => { fresh = true; rq.transaction.abort(); };
    const db = await ask(rq);
    if (fresh || !db.objectStoreNames.contains(STORE)) { db.close(); return null; }
    const N = await readAll(db);
    db.close();
    return Object.keys(N.txns).length + Object.keys(N.accounts).length && !N.settings.main?.demo ? N : null;
  } catch { return null; }
}

/* Cloud copy: one collection "app". Small tables are one document each, entries are one document a month.
   A record is stored as text, so an edit replaces it whole, and a deleted record becomes null. */
const bucket = (t, v) => t === "txns" ? "txns-" + monthOf(v.date) : t;
async function openCloud(use) {
  const db = await Promise.race([use("db"), new Promise((ok) => setTimeout(ok, 12e3, null))]);
  if (!db) return false;
  const known = new Set(), col = db.collection("app");
  const build = (snap) => {
    const N = emptyState();
    known.clear();
    for (const d of snap.docs) {
      known.add(d.id);
      const { t, recs } = d.data() || {};
      if (N[t]) for (const [id, s] of Object.entries(recs || {})) if (typeof s === "string") {
        try { const v = JSON.parse(s); if (!N[t][id] || (N[t][id].u || 0) < v.u) N[t][id] = v; } catch {}
      }
    }
    return N;
  };
  let live = false, busy = 0;
  await new Promise((ok, no) => {
    const timer = setTimeout(() => no(new Error("The online copy did not answer")), 12e3);
    col.onSnapshot((snap) => {
      if (snap.metadata.fromCache) return;
      if (busy && live) return;
      const N = build(snap), same = live && JSON.stringify(N) === JSON.stringify(state);
      state = N;
      if (!live) { live = true; clearTimeout(timer); ok(); } else if (!same) { copySoon(); onOutside(); }
    }, (e) => { clearTimeout(timer); live ? onFail("The online copy stopped answering. Reload the page before adding more.") : no(e); });
  });
  cloud = {
    async write(all, old) {
      const docs = {};
      const put = (t, name, id, v) => ((docs[name] ||= { t, recs: {} }).recs[id] = v ? JSON.stringify(v) : null);
      for (const [t, id, v] of all) {
        const o = old[t][id];
        if (v) { put(t, bucket(t, v), id, v); if (o && bucket(t, o) !== bucket(t, v)) put(t, bucket(t, o), id, null); }
        else if (o) put(t, bucket(t, o), id, null);
      }
      busy++;
      try {
        for (const [name, body] of Object.entries(docs)) {
          const go = () => known.has(name) ? col.doc(name).update(body) : col.doc(name).set(body);
          try { await go(); } catch (e) { if (e?.code !== "unavailable") throw e; await new Promise((r) => setTimeout(r, 700)); await go(); }
          known.add(name);
        }
      } finally { busy--; }
    },
    async replace(N) {
      busy++;
      try {
        const docs = {};
        for (const t of TABLES) for (const [id, v] of Object.entries(N[t])) (docs[bucket(t, v)] ||= { t, recs: {} }).recs[id] = JSON.stringify(v);
        for (const name of new Set([...known, ...Object.keys(docs)])) docs[name] ? await col.doc(name).set(docs[name]) : await col.doc(name).delete();
        known.clear();
        for (const k of Object.keys(docs)) known.add(k);
      } finally { busy--; }
    }
  };
  mode = "cloud";
  return true;
}
async function openStore() {
  const use = window.claude?.use?.bind(window.claude), had = Object.keys(state.accounts).length > 0;
  try {
    if (use) try { if (await openCloud(use)) return; } catch (e) {
      console.warn("Online copy unavailable", e);
      if (had) { mode = "away"; onFail("The online copy did not answer. You can look, but nothing saves until you reload."); return; }
    }
    try { await openLocal(); } catch (e) { console.warn("Browser storage unavailable", e); idb = null; }
  } finally { if (mode !== "memory" && mode !== "away") copySoon(); ready(); }
}

function commit(ops) {
  const run = queue.then(async () => {
    if (mode === "away") throw new Error("The online copy is not connected");
    const now = Date.now(), all = [], back = [], was = state;
    for (const { t, id, v } of ops) {
      const old = was[t][id], tk = t + ":" + id;
      back.unshift({ t, id, v: old || null });
      if (v) {
        all.push([t, id, { ...v, id, u: Math.max(now, (old?.u || 0) + 1, (was.tomb[tk]?.u || 0) + 1) }]);
        if (was.tomb[tk]) all.push(["tomb", tk, null]);
      } else if (old) {
        all.push([t, id, null]);
        all.push(["tomb", tk, { id: tk, u: Math.max(now, (old.u || 0) + 1) }]);
      }
    }
    if (idb) {
      await write((st) => { for (const [t, id, v] of all) v ? st.put(v, t + ":" + id) : st.delete(t + ":" + id); });
      chan?.postMessage(1);
    }
    if (cloud) await cloud.write(all, was);
    const N = { ...state };
    for (const t of new Set(all.map((a) => a[0]))) N[t] = { ...N[t] };
    for (const [t, id, v] of all) if (v) N[t][id] = v; else delete N[t][id];
    state = N;
    lost = null;
    copySoon();
    return back;
  });
  queue = run.catch(() => {});
  return run;
}
function replaceAll(N) {
  const run = queue.then(async () => {
    if (idb) {
      await write((st) => {
        st.clear();
        for (const t of TABLES) for (const [id, v] of Object.entries(N[t])) st.put(v, t + ":" + id);
      });
      aside = [];
      chan?.postMessage(1);
    }
    if (cloud) await cloud.replace(N);
    state = N;
    lost = null;
    writeCopy(!Object.keys(N.accounts).length);
  });
  queue = run.catch(() => {});
  return run;
}
