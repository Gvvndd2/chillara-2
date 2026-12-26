// One test for every logic fault the audit found. Each fails on the version before the fix.
import { readFileSync as r } from "node:fs";
import assert from "node:assert/strict";
const src = ["core", "ai", "io", "demo"].map((n) => r(new URL(`../src/${n}.js`, import.meta.url), "utf8")).join("\n");
const X = new Function(src + "\nreturn {parseMoney,emptyState,baseCats,vals,words,checkTxn,occurrences,pending,addDays,demo,exportCSV,parseCSV,guessMap,buildImport,balances,spendable,makeBackup,readBackup,parseSay:typeof understand==='function'?understand:null,alreadyDone:typeof alreadyDone==='function'?alreadyDone:null,wholeRec:typeof wholeRec==='function'?wholeRec:null}")();
let n = 0, bad = 0;
const t = (name, fn) => { try { fn(); n++; } catch (e) { bad++; console.log("FAIL", name, "|", String(e.message).split("\n")[0]); process.exitCode = 1; } };
const mk = () => { const S = X.emptyState(); for (const c of X.baseCats(1)) S.cats[c.id] = c.v; for (const [id, type, opening] of [["bank1", "bank", 500000], ["cash", "cash", 100000], ["friends", "friends", 0]]) S.accounts[id] = { id, name: { bank1: "Bank / UPI", cash: "Cash", friends: "Friends" }[id], type, opening, u: 1, created: 1 }; return S; };
const txn = (o) => ({ id: "t1", type: "expense", date: "2026-12-05", amount: 5000, account: "bank1", note: "", tags: [], parts: [{ cat: "food", amount: 5000 }], created: 1, u: 1, ...o });

t("a comma that is really a decimal point is refused, not read as a hundred times more", () => {
  for (const x of ["12,50", "1,5", "1,2,3", "1.234,56", "1,23,45"]) assert.equal(X.parseMoney(x), null, x);
  for (const [x, v] of [["1,00,000", 1e7], ["12,34,567.50", 123456750], ["1,234", 123400], ["100,000", 1e7], ["₹ 1,00,000.00\n", 1e7]]) assert.equal(X.parseMoney(x), v, x);
});
t("Hindi, Telugu and Malayalam words stay whole", () => { for (const w of ["चाय", "किराया", "టీ", "ఛార్జ్", "ചായ"]) assert.deepEqual(X.words(w), [w]); });
t("names that JavaScript already uses are not accounts or categories", () => { const S = mk(); assert.ok(X.checkTxn(txn({ account: "constructor" }), S)); assert.ok(X.checkTxn(txn({ parts: [{ cat: "toString", amount: 5000 }] }), S)); });
t("a half-typed year is refused", () => { const S = mk(); assert.ok(X.checkTxn(txn({ date: "0002-12-05" }), S)); assert.equal(X.checkTxn(txn(), S), null); });
t("moving a paid bill does not make the same months due again", () => {
  const S = mk(), old = { id: "r", type: "expense", name: "Rent", amount: 50000, account: "bank1", cat: "other", freq: "monthly", every: 1, start: "2026-10-05" };
  for (const m of ["10", "11", "12"]) S.txns["p" + m] = txn({ id: "p" + m, recur: "r", recurDate: `2026-${m}-05`, date: `2026-${m}-05` });
  for (const [start, first] of [["2026-10-07", "2027-01-07"], ["2026-10-25", "2027-01-25"], ["2026-10-31", "2027-01-31"], ["2026-10-01", "2027-01-01"]]) {
    const r = { ...old, start }; r.skipped = X.alreadyDone ? X.alreadyDone(S, old, r, "2026-12-27") : []; S.recur = { r };
    assert.equal(X.pending(S, "2027-02-10")[0].date, first, start);
  }
  const w = { ...old, freq: "weekly", start: "2026-12-05" }; w.skipped = X.alreadyDone ? X.alreadyDone(S, old, w, "2026-12-27") : []; S.recur = { r: w };
  assert.equal(X.pending(S, "2027-01-10")[0].date, "2026-12-12");
});
t("an unpaid month stays due when the bill is moved", () => {
  const S = mk(), old = { id: "r", type: "expense", name: "Rent", amount: 50000, account: "bank1", cat: "other", freq: "monthly", every: 1, start: "2026-10-05" }; S.txns.p = txn({ id: "p", recur: "r", recurDate: "2026-10-05" });
  const r = { ...old, start: "2026-10-07" }; r.skipped = X.alreadyDone ? X.alreadyDone(S, old, r, "2026-12-27") : []; S.recur = { r };
  assert.deepEqual(X.pending(S, "2026-12-31").map((x) => x.date), ["2026-11-07", "2026-12-07"]);
});
t("loans come back from a CSV file as loans, not as money in a bank", () => {
  const S = mk(); S.txns.l = txn({ id: "l", type: "transfer", to: "friends", person: "Rahul", amount: 60000, parts: undefined });
  const E = mk(); delete E.accounts.friends; const rows = X.parseCSV(X.exportCSV(S)); let k = 0;
  const res = X.buildImport(E, rows, X.guessMap(rows[0]), { account: "bank1", mkId: () => "n" + ++k, now: 5 }); for (const a of res.accounts) E.accounts[a.id] = a; for (const x of res.add) E.txns[x.id] = x;
  assert.equal(X.spendable(E), 540000);
});
t("a backup with a broken record anywhere is refused, and says which", () => {
  const S = mk(); S.recur.r = { id: "r", type: "expense", name: "Rent", amount: 5000, account: "bank1", cat: "other", freq: "monthly", every: 1, start: "2026-10-05" }; S.goals.g = { id: "g", name: "Fund", target: 5000, monthly: 0, opening: 0, account: "bank1" };
  const B = () => JSON.parse(JSON.stringify(X.makeBackup(S, 1))); assert.ok(X.readBackup(B()));
  for (const f of [(b) => { b.data.accounts.bank1.opening = "x"; }, (b) => { b.data.accounts.bank1.type = '"><svg>'; }, (b) => { b.data.recur.r.start = "soon"; }, (b) => { b.data.goals.g.monthly = "50"; }, (b) => { b.data.cats.food.kind = 3; }]) { const b = B(); f(b); assert.throws(() => X.readBackup(b), /nothing was changed/); }
});
t("a backup with a nonsense currency still opens, with rupees", () => { const S = mk(); S.settings.main = { id: "main", code: "??", locale: "zz zz", cap: "x", theme: "dark" }; const N = X.readBackup(JSON.parse(JSON.stringify(X.makeBackup(S, 1)))); assert.deepEqual(N.settings.main, { id: "main", theme: "dark" }); });
t("nothing the app itself makes counts as damaged", () => {
  assert.ok(X.wholeRec); const S = X.emptyState(); for (const { t, id, v } of X.demo("2026-12-20", 1798300000000)) if (v) S[t][id] = v;
  for (const tb of Object.keys(S)) for (const [id, r] of Object.entries(S[tb])) assert.equal(X.wholeRec(tb, id, r), r, tb + " " + id);
});
console.log(`audit: ${n} of ${n + bad} passed`);
