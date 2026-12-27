function parseCSV(text, sep) {
  text = text.replace(/^\uFEFF/, "");
  if (!sep) {
    const l = text.split(/\r?\n/, 1)[0];
    sep = ["	", ";", ","].sort((a, b) => l.split(b).length - l.split(a).length)[0];
  }
  const rows = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += c;
    } else if (c === '"' && cell === "") q = true;
    else if (c === sep) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((x) => x.trim()));
}
var guard = (s) => /^[=+\-@\t]/.test(s) || /^'/.test(s) ? "'" + s : s;
var unguard = (s) => /^'[=+\-@\t']/.test(s) ? s.slice(1) : s;
var cell = (s) => /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
var writeCSV = (rows) => "\uFEFF" + rows.map((r) => r.map((x) => cell(String(x ?? ""))).join(",")).join("\r\n") + "\r\n";
var HEAD = ["Date", "Time", "Type", "Amount", "Account", "To account", "Category", "Note", "Person", "Tags", "Need or want", "Paid for them", "ID"];
function exportCSV(S, list = vals(S, "txns")) {
  const c = cfg(S), rows = [HEAD], open = new Map(gaveBook(S).flatMap((x) => x.items.map((i) => [i.t.id, i.open]))), kind = (t) => t.gave === "gift" ? "treat" : t.gave === "gone" ? "let go" : t.gave ? open.get(t.id) ? "maybe" : "came back" : t.aside ? "keep aside" : "";
  for (const t of [...list].sort(byWhen)) {
    const line = (amt, cat) => rows.push([t.date, t.time || "", t.type, plain(amt, c.dec), guard(S.accounts[t.account]?.name || ""), guard(S.accounts[t.to]?.name || ""), guard(cat), guard(t.note || ""), guard(t.person || ""), guard((t.tags || []).join(" ")), t.label || "", kind(t), t.id]);
    if (t.type === "transfer") line(t.amount, "");
    else for (const p of t.parts) line(p.amount, S.cats[p.cat]?.name || "");
  }
  return writeCSV(rows);
}
var NAMES = {
  date: ["date", "txn date", "transaction date", "value date", "day"],
  time: ["time", "txn time", "transaction time"],
  type: ["type", "income/expense", "kind", "dr/cr", "cr/dr"],
  amount: ["amount", "inr", "value", "transaction amount"],
  debit: ["debit", "withdrawal", "withdrawals", "paid out", "debit amount", "withdrawal amt."],
  credit: ["credit", "deposit", "deposits", "paid in", "credit amount", "deposit amt."],
  account: ["account", "accounts", "from"],
  to: ["to account", "to"],
  cat: ["category"],
  note: ["note", "narration", "description", "details", "particulars", "remarks", "merchant", "name"],
  person: ["person"],
  tags: ["tags", "tag"],
  label: ["label", "need or want"],
  gave: ["paid for them"],
  id: ["id"]
};
function guessMap(head) {
  const h = head.map((x) => x.trim().toLowerCase()), m = {};
  for (const [k, list] of Object.entries(NAMES)) {
    let i = -1;
    for (const n of list) if ((i = h.indexOf(n)) >= 0) break;
    if (i < 0 && k !== "id" && k !== "to" && k !== "type") i = h.findIndex((x) => list.some((n) => n.length > 3 && x.startsWith(n)));
    m[k] = i;
  }
  return m;
}
var MN = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
function parseDate(s, order = "dmy") {
  s = s.trim();
  let y, m, d, x;
  if (x = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s)) [, y, m, d] = x;
  else if (x = /^(\d{1,2})[-/. ]([a-z]{3})[a-z]*[-/. ,]+(\d{2,4})/i.exec(s)) {
    d = x[1];
    m = MN.indexOf(x[2].toLowerCase()) + 1;
    y = x[3];
  } else if (x = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(s)) {
    y = x[3];
    [d, m] = order === "mdy" ? [x[2], x[1]] : [x[1], x[2]];
  } else return null;
  if (String(y).length === 2) y = "20" + y;
  const r = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return isDate(r) ? r : null;
}
function parseClock(s) {
  const x = /(?:^|[ T,])(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?(?:\.\d+)?\s*([ap])?\.?m?/i.exec(s);
  if (!x) return "";
  const h = x[3] ? +x[1] % 12 + (/p/i.test(x[3]) ? 12 : 0) : +x[1], r = `${String(h).padStart(2, "0")}:${x[2]}`;
  return isTime(r) ? r : "";
}
function guessOrder(col) {
  let dmy = 0, mdy = 0;
  for (const s of col) {
    const x = /^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/.exec(s.trim());
    if (x) {
      if (+x[1] > 12) dmy++;
      if (+x[2] > 12) mdy++;
    }
  }
  return mdy > dmy ? "mdy" : "dmy";
}
var kindOf = (s) => {
  s = s.trim().toLowerCase();
  return /^(exp|debit|dr|withdraw|spent|paid)/.test(s) ? "expense" : /^(inc|credit|cr|deposit)/.test(s) ? "income" : /^refund/.test(s) ? "refund" : /^transfer[- ]?in/.test(s) ? "skip" : /^transfer/.test(s) ? "transfer" : null;
};
var norm = (s) => (s || "").trim().toLowerCase().replace(/\s+/g, " ");
var natural = (S, t) => [t.date, t.type, t.amount, norm(S.accounts[t.account]?.name), norm(S.accounts[t.to]?.name), norm(t.note)].join("|");
function buildImport(S, rows, map, { order = "dmy", account, positive = "expense", mkId, now }) {
  const c = cfg(S), T = { ...S, accounts: { ...S.accounts }, cats: { ...S.cats } }, res = { add: [], dups: 0, errors: [], accounts: [], cats: [] };
  const seen = Object.create(null);
  for (const t of vals(S, "txns")) {
    const k = t.importKey || natural(S, t);
    seen[k] = (seen[k] || 0) + 1;
  }
  const used = {}, get = (r, k) => map[k] >= 0 ? unguard((r[map[k]] || "").trim()) : "";
  const acc = (name) => {
    const n = norm(name), hit = vals(T, "accounts").find((a2) => norm(a2.name) === n);
    if (hit) return hit.id;
    // The names this app gives its own methods say what they are. Loans to friends must not come back as money in a bank.
    const a = { id: mkId(), name: name.trim(), type: { friends: "friends", savings: "savings", investments: "invest", cash: "cash", "credit card": "card", loan: "loan", "from before": "before" }[n] || "bank", opening: 0, u: now, created: now };
    T.accounts[a.id] = a;
    res.accounts.push(a);
    return a.id;
  };
  const cat = (name, kind) => {
    const n = norm(name) || (kind === "income" ? "other income" : "other"), hit = vals(T, "cats").find((x2) => norm(x2.name) === n && x2.kind === kind);
    if (hit) return hit.id;
    const x = { id: mkId(), name: name.trim() || (kind === "income" ? "Other income" : "Other"), kind: kind, u: now, created: now };
    T.cats[x.id] = x;
    res.cats.push(x);
    return x.id;
  };
  const groups = [], byId = Object.create(null);
  rows.slice(1).forEach((r, i) => {
    const line = i + 2, bad = (why) => res.errors.push({ line, why });
    const date = parseDate(get(r, "date"), order);
    if (!date) return bad("The date could not be read");
    let type = kindOf(get(r, "type")), raw = get(r, "amount"), amt;
    if (type === "skip") {
      res.skippedIn = (res.skippedIn || 0) + 1;
      return;
    }
    const out = parseMoney(get(r, "debit") || "x", c.dec), cr = parseMoney(get(r, "credit") || "x", c.dec);
    if (out) {
      amt = Math.abs(out);
      type ||= "expense";
    } else if (cr) {
      amt = Math.abs(cr);
      type ||= "income";
    } else {
      const dc = /\b(dr|cr)\.?$/i.exec(raw);
      if (dc) {
        raw = raw.replace(dc[0], "");
        type ||= dc[1].toLowerCase() === "dr" ? "expense" : "income";
      }
      amt = parseMoney(raw, c.dec);
      if (amt === null) return bad("The amount could not be read");
      type ||= amt < 0 ? positive === "expense" ? "income" : "expense" : positive;
      amt = Math.abs(amt);
    }
    if (!amt) return bad("The amount is zero");
    const own = parseClock(get(r, "time")), inDate = parseClock(get(r, "date").replace(/^\S+(?=[ T])/, "").replace(/^T/, " ")), time = own || (inDate === "00:00" ? "" : inDate);      // midnight in a date column means no time was kept
    const id = get(r, "id"), aName = get(r, "account");
    if (type === "transfer" && !get(r, "to") && !get(r, "cat")) return bad("The transfer has no destination account");
    const g = { line, id, date, time, type, amt, aName, toName: get(r, "to") || get(r, "cat"), cat: get(r, "cat"), note: get(r, "note"), person: get(r, "person"), tags: get(r, "tags").split(/[\s,]+/).filter(Boolean), label: norm(get(r, "label")), gave: { maybe: "maybe", "let go": "gone", treat: "gift" }[norm(get(r, "gave"))], aside: norm(get(r, "gave")) === "keep aside" };
    if (id && byId[id] && type !== "transfer") byId[id].parts.push([g.cat, amt]);
    else {
      g.parts = [[g.cat, amt]];
      if (id) byId[id] = g;
      groups.push(g);
    }
  });
  for (const g of groups) {
    if (g.id && Object.hasOwn(S.txns, g.id)) {
      res.dups++;
      continue;
    }
    const t = { id: g.id && !S.tomb["txns:" + g.id] ? g.id : mkId(), type: g.type, date: g.date, ...(g.time ? { time: g.time } : {}), amount: g.parts.reduce((s, p) => s + p[1], 0), note: g.note, tags: g.tags, created: now, u: now };
    const accName2 = g.aName || S.accounts[account]?.name || "", key = [t.date, t.type, t.amount, norm(accName2), g.type === "transfer" ? norm(g.toName) : "", norm(t.note)].join("|");
    used[key] = (used[key] || 0) + 1;
    if (used[key] <= (seen[key] || 0)) {
      res.dups++;
      continue;
    }
    t.importKey = key;
    if (!g.aName && !S.accounts[account]) {
      res.errors.push({ line: g.line, why: "No account given" });
      continue;
    }
    t.account = g.aName ? acc(g.aName) : account;
    if (g.type === "transfer") { t.to = acc(g.toName); if (g.aside && onlyOwed(T, t)) t.aside = true; }
    else t.parts = g.parts.map(([n, a]) => ({ cat: cat(n, g.type === "income" ? "income" : "expense"), amount: a }));
    if (g.person) t.person = g.person;
    if (g.gave && g.person && t.type === "expense") t.gave = g.gave;
    if (["need", "want", "regret"].includes(g.label)) t.label = g.label;
    const e = checkTxn(t, T);
    if (e) res.errors.push({ line: g.line, why: e });
    else res.add.push(t);
  }
  return res;
}
var MM = {
  android: { head: ["Date", "Account", "Category", "Subcategory", "Note", "Amount", "Income/Expense", "Tag", "Description"], exp: "Expenses", inc: "Income", tr: "Transfer-Out" },
  iphone: { head: ["Date", "Account", "Category", "Subcategory", "Note", "Amount", "Income/Expense", "Description"], exp: "Expense", inc: "Income", tr: "Transfer out" }
};
var tidy = (s) => String(s || "").replace(/[\s"]+/g, " ").trim();
var stamp = (t) => [t.type, t.date, t.amount, t.account, t.to || "", t.note || "", (t.parts || []).map((p) => p.cat + p.amount).join("+")].join("|");
function mmPlan(S, ym) {
  const [a, z] = monthRange(ym), done = S.exports["mm:" + ym]?.ids || {};
  const all = vals(S, "txns").filter((t) => t.date >= a && t.date <= z && !onlyOwed(S, t)).sort(byWhen);      // no money moved, so there is nothing to tell another app
  return { all, fresh: all.filter((t) => !done[t.id]), changed: all.filter((t) => done[t.id] && done[t.id] !== stamp(t)), gone: Object.keys(done).filter((id) => !all.some((t) => t.id === id)).length, last: S.exports["mm:" + ym]?.at };
}
function mmFile(S, list, kind = "android") {
  const f = MM[kind], c = cfg(S), rows = [f.head], names = { accounts: /* @__PURE__ */ new Set(), cats: /* @__PURE__ */ new Set(), income: /* @__PURE__ */ new Set() };
  const an = (id) => {
    const a = S.accounts[id], n = tidy(a?.mm || a?.name || "Unknown");
    names.accounts.add(n);
    return n;
  };
  const row = (t, cat, amt, word) => {
    const [y, m, d] = t.date.split("-"), extra = [t.person, t.label].filter(Boolean).join(", ");
    const r = [`${m}/${d}/${y}`, an(t.account), cat, "", tidy(t.note), plain(amt, c.dec), word];
    if (kind === "android") r.push(tidy((t.tags || []).join(" ")));
    rows.push([...r, tidy(extra)]);
  };
  for (const t of list) {
    if (t.type === "transfer") row(t, an(t.to), t.amount, f.tr);
    else for (const p of t.parts) {
      const k = S.cats[p.cat];
      let n = tidy(k?.mm || k?.name || "Other");
      if (t.type === "refund") n = "Refund";
      (t.type === "expense" ? names.cats : names.income).add(n);
      row(t, n, p.amount, t.type === "expense" ? f.exp : f.inc);
    }
  }
  return { text: rows.map((r) => r.join("	")).join("\r\n") + "\r\n", rows: rows.length - 1, accounts: [...names.accounts], cats: [...names.cats], income: [...names.income] };
}
var mmMark = (S, ym, list, now) => ({ id: "mm:" + ym, at: now, ids: { ...S.exports["mm:" + ym]?.ids || {}, ...Object.fromEntries(list.map((t) => [t.id, stamp(t)])) }, u: now });
function calendar(S, today, nightly) {
  const esc = (s) => s.replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n"), D = (d) => d.replace(/-/g, "");
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Chillara//EN", "CALSCALE:GREGORIAN"];
  const ev = (uid2, date, name, rule, time, alarm) => L.push("BEGIN:VEVENT", `UID:${uid2}@chillara`, `DTSTAMP:${D(today)}T000000Z`, time ? `DTSTART:${D(date)}T${time}00` : `DTSTART;VALUE=DATE:${D(date)}`, ...time ? ["DURATION:PT5M"] : [], ...rule ? ["RRULE:" + rule] : [], `SUMMARY:${esc(name)}`, "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(name)}`, `TRIGGER:${alarm}`, "END:VALARM", "END:VEVENT");
  if (nightly) ev("nightly", today, "Chillara: 2-minute money check", "FREQ=DAILY", nightly.replace(":", ""), "PT0S");
  for (const r of vals(S, "recur")) if (r.type !== "income" && !r.paused) for (const d of occurrences(r, today, addDays(today, 365))) ev(r.id + D(d), d, `Pay ${r.name}: ${plain(r.amount, cfg(S).dec)}`, "", "0900", `-P${r.remind ?? 2}D`);
  L.push("END:VCALENDAR");
  return L.join("\r\n") + "\r\n";
}
// aside: records too damaged to show. They go along untouched, so that nothing is ever quietly lost.
var makeBackup = (S, now, aside = []) => ({ app: "chillara", v: 2, at: now, data: Object.fromEntries(TABLES.map((t) => [t, S[t]])), ...(aside.length ? { aside } : {}) });
function readBackup(o) {
  if (!o || o.app !== "chillara" || !o.data || typeof o.data !== "object" || !TABLES.some((t) => o.data[t] && typeof o.data[t] === "object")) throw new Error("This is not a Chillara backup.");
  if (o.v > 2) throw new Error("This backup was made by a newer version of Chillara. Update the app first.");
  const S = emptyState();
  for (const t of TABLES) for (const [id, r] of Object.entries(o.data[t] || {})) {
    const v = wholeRec(t, id, r);
    if (!v) throw new Error(`The backup has a broken ${{ accounts: "payment method", cats: "category", txns: "entry", budgets: "budget", recur: "bill or income", goals: "goal", impulses: "wait list item" }[t] || "part"}${t === "txns" && okDay(r?.date) ? ` (${r.date})` : isText(r?.name) ? ` (${r.name.slice(0, 40)})` : ""}, so nothing was changed.`);
    S[t][id] = v;
  }
  for (const t of vals(S, "txns")) {
    const e = checkTxn(t, S);
    if (e) throw new Error(`The backup has a broken entry (${t.date}), so nothing was changed.`);
  }
  return S;
}
function merge(A, B2) {
  const R = emptyState();
  for (const t of TABLES) for (const id of /* @__PURE__ */ new Set([...Object.keys(A[t]), ...Object.keys(B2[t])])) {
    const a = A[t][id], b = B2[t][id];
    R[t][id] = !a ? b : !b ? a : (b.u || 0) > (a.u || 0) ? b : a;
  }
  for (const k of Object.values(R.exports)) {
    const a = A.exports[k.id]?.ids, b = B2.exports[k.id]?.ids;
    if (a && b) R.exports[k.id] = { ...k, ids: { ...a, ...b, ...k.ids } };
  }
  for (const x of Object.values(R.tomb)) {
    const i = x.id.indexOf(":"), t = x.id.slice(0, i), id = x.id.slice(i + 1);
    const r = R[t]?.[id];
    if (r) {
      if ((r.u || 0) <= x.u) delete R[t][id];
      else delete R.tomb[x.id];
    }
  }
  const back = (t, id) => {
    if (id && !R[t][id]) {
      const r = A[t][id] || B2[t][id];
      if (r) {
        R[t][id] = { ...r, archived: true };
        delete R.tomb[t + ":" + id];
      }
    }
  };
  for (const t of Object.values(R.txns)) {
    back("accounts", t.account);
    back("accounts", t.to);
    for (const p of t.parts || []) back("cats", p.cat);
  }
  const seen = {};
  for (const t of Object.values(R.txns).sort((a, b) => a.created - b.created || (a.id < b.id ? -1 : 1))) if (t.recur) {
    const k = t.recur + "|" + t.recurDate;
    if (seen[k]) {
      delete R.txns[t.id];
      R.tomb["txns:" + t.id] = { id: "txns:" + t.id, u: t.u + 1 };
    } else seen[k] = 1;
  }
  return R;
}
var b64 = (u) => {
  let s = "";
  for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
  return btoa(s);
};
var un64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
var ROUNDS = 6e5;
async function keyFrom(pass, salt, rounds) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: rounds }, k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function encrypt(obj, pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyFrom(pass, salt, ROUNDS), new TextEncoder().encode(JSON.stringify(obj)));
  return { app: "chillara", enc: 1, rounds: ROUNDS, salt: b64(salt), iv: b64(iv), data: b64(new Uint8Array(data)) };
}
async function decrypt(o, pass) {
  try {
    const d = await crypto.subtle.decrypt({ name: "AES-GCM", iv: un64(o.iv) }, await keyFrom(pass, un64(o.salt), Math.min(o.rounds, 5e6)), un64(o.data));
    return JSON.parse(new TextDecoder().decode(d));
  } catch {
    throw new Error("Wrong password, or the file is damaged.");
  }
}
async function pinHash(pin, salt = b64(crypto.getRandomValues(new Uint8Array(16)))) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  return { salt, hash: b64(new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: un64(salt), iterations: 3e5 }, k, 256))) };
}
