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
const ask = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const finished = (tx) => new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(tx.error || new Error("Saving failed")); });

/* A quick copy of everything in localStorage, which can be read before the first paint. Real storage can take from a
   tenth of a second to a few seconds to answer. The copy is only for showing: real storage always replaces it. */
const COPY = "chillara2.copy";
let copyTimer;
function readCopy() {
  try { const o = JSON.parse(localStorage.getItem(COPY) || "null"); return o?.v === 1 && Object.keys(o.s.accounts).length ? { ...emptyState(), ...o.s } : null; } catch { return null; }
}
function writeCopy() {
  clearTimeout(copyTimer);
  copyTimer = 0;
  try {
    const t = Object.keys(state.accounts).length && mode !== "memory" ? JSON.stringify({ v: 1, s: state }) : "";
    if (t && t.length < 2e6) localStorage.setItem(COPY, t); else localStorage.removeItem(COPY);
  } catch { try { localStorage.removeItem(COPY); } catch {} }
}
const copySoon = () => { clearTimeout(copyTimer); copyTimer = setTimeout(writeCopy, 900); };
addEventListener("pagehide", () => copyTimer && writeCopy());
document.addEventListener("visibilitychange", () => document.hidden && copyTimer && writeCopy());

async function readAll(db) {
  const st = db.transaction(STORE).objectStore(STORE), [keys, recs] = await Promise.all([ask(st.getAllKeys()), ask(st.getAll())]), N = emptyState();
  keys.forEach((k, i) => { const j = k.indexOf(":"), t = k.slice(0, j); if (N[t]) N[t][k.slice(j + 1)] = recs[i]; });
  return N;
}
async function openLocal() {
  const rq = indexedDB.open(DB_NAME, 1);
  rq.onupgradeneeded = () => rq.result.createObjectStore(STORE);
  idb = await ask(rq);
  idb.onversionchange = () => idb.close();
  state = await readAll(idb);
  mode = "local";
  try {
    chan = new BroadcastChannel(DB_NAME);
    chan.onmessage = async () => { state = await readAll(idb); copySoon(); onOutside(); };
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
    const N = { ...was };
    for (const t of new Set(all.map((a) => a[0]))) N[t] = { ...N[t] };
    for (const [t, id, v] of all) if (v) N[t][id] = v; else delete N[t][id];
    if (idb) {
      const tx = idb.transaction(STORE, "readwrite"), st = tx.objectStore(STORE);
      for (const [t, id, v] of all) v ? st.put(v, t + ":" + id) : st.delete(t + ":" + id);
      await finished(tx);
      chan?.postMessage(1);
    }
    if (cloud) await cloud.write(all, was);
    state = N;
    copySoon();
    return back;
  });
  queue = run.catch(() => {});
  return run;
}
function replaceAll(N) {
  const run = queue.then(async () => {
    if (idb) {
      const tx = idb.transaction(STORE, "readwrite"), st = tx.objectStore(STORE);
      st.clear();
      for (const t of TABLES) for (const [id, v] of Object.entries(N[t])) st.put(v, t + ":" + id);
      await finished(tx);
      chan?.postMessage(1);
    }
    if (cloud) await cloud.replace(N);
    state = N;
    writeCopy();
  });
  queue = run.catch(() => {});
  return run;
}
