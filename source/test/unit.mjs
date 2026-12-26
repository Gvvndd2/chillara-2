// Checks the sums against numbers worked out separately, plus the awkward cases.
import { readFileSync as r } from "node:fs";
import assert from "node:assert/strict";
const src = ["core", "ai", "io", "demo"].map((n) => r(new URL(`../src/${n}.js`, import.meta.url), "utf8")).join("\n");
const X = new Function(src + "\nreturn {friendBook,gaveBook,keptIn,paysFor,refundOf,willOf,byWhen,niceTime,parseMoney,plain,fmt,emptyState,dayPlan,monthStats,budgets,budgetState,level,pctOf,crossings,projection,monthlyByCat,cutSaving,hourly,workMinutes,sayMinutes,insights,weekReport,recap,badgeState,streak,understand,answer,isAsking,baseCats,demo,totalSpent,totalIncome,balances,spendable,addMonths,addDays,daysIn,weekday,occurrences,pending,goalState,friendBalances,exportCSV,parseCSV,guessMap,buildImport,makeBackup,readBackup,merge,encrypt,decrypt,vals,checkTxn,mmPlan,mmFile,calendar,splitEven,drawn,earned,TABLES,recurTxn,guessLabel,skippedTotal,diffDays,monthOf}")();
let n = 0;
const t = (name, fn) => { try { const p = fn(); if (p?.then) return p.then(() => { n++; }, (e) => { console.error("FAIL", name, e.message); process.exitCode = 1; }); n++; } catch (e) { console.error("FAIL", name, "\n ", e.message.split("\n").slice(0, 6).join("\n  ")); process.exitCode = 1; } };
const mk = (o = {}) => { const S = X.emptyState(); for (const c of X.baseCats(1)) S.cats[c.id] = c.v; for (const a of [{ id: "bank1", name: "Bank / UPI", type: "bank", opening: 500000, rank: 0 }, { id: "cash", name: "Cash", type: "cash", opening: 100000, rank: 1 }, { id: "card", name: "Credit card", type: "card", opening: 0, limit: 900000, rank: 2 }, { id: "friends", name: "Friends", type: "friends", opening: 0 }, { id: "savings", name: "Savings", type: "savings", opening: 0 }]) S.accounts[a.id] = a; S.settings.main = { id: "main", ...o }; return S; };
let k = 0;
const add = (S, o) => { const id = o.id || "t" + ++k; S.txns[id] = { id, type: "expense", account: "bank1", note: "", tags: [], created: k, u: k, ...o, parts: o.type === "transfer" ? undefined : o.parts || [{ cat: o.cat || "food", amount: o.amount }] }; return S.txns[id]; };
const D = "2026-12-20";

t("money has no rounding errors", () => {
  assert.equal(X.parseMoney("0.1") + X.parseMoney("0.2"), 30);
  assert.equal(X.parseMoney("19.99") * 3, 5997);
  let s = 0; for (let i = 0; i < 1000; i++) s += X.parseMoney("0.07"); assert.equal(s, 7000);
  assert.equal(X.fmt(s), "₹70"); assert.equal(X.fmt(12345678950), "₹12,34,56,789.50");
});
t("bad amounts are refused", () => { for (const b of ["", "abc", "1.2.3", "12e5", "1.999", "--5", "NaN", "∞", "1".repeat(20)]) assert.equal(X.parseMoney(b), null, b); assert.equal(X.parseMoney("1,20,000"), 12000000); assert.equal(X.parseMoney("₹ 80"), 8000); assert.equal(X.parseMoney("1.2k"), 120000); });
t("money left, bills and safe per day", () => {
  const S = mk(); add(S, { date: D, amount: 25000 }); add(S, { date: "2026-12-03", amount: 100000, account: "card" });
  S.recur.b = { id: "b", type: "expense", name: "Recharge", amount: 30000, account: "bank1", cat: "phone", freq: "monthly", every: 1, start: "2026-12-28" };
  const p = X.dayPlan(S, D);
  assert.equal(p.left, 600000 - 125000); assert.equal(p.billTotal, 30000); assert.equal(p.days, 12);
  assert.equal(p.perDay, Math.floor((475000 - 30000 + 25000) / 12 / 100) * 100); assert.equal(p.todayLeft, p.perDay - 25000);
  assert.equal(p.pool, 600000); assert.ok(Math.abs(p.fill - 475 / 600) < 1e-9);
});
t("next income shortens or lengthens the days", () => { const S = mk(); S.recur.i = { id: "i", type: "income", name: "Home", amount: 800000, account: "bank1", cat: "home", freq: "monthly", every: 1, start: "2027-01-05" }; const p = X.dayPlan(S, D); assert.equal(p.days, 16); assert.equal(p.next, "2027-01-05"); });
t("monthly limit wins when it is lower", () => { const S = mk({ cap: 200000 }); add(S, { date: D, amount: 50000 }); const p = X.dayPlan(S, D); assert.equal(p.capped, true); assert.equal(p.left, 150000); });
t("paying the card bill is not spending", () => { const S = mk(); add(S, { date: D, amount: 90000, account: "card" }); const a = X.dayPlan(S, D).left; add(S, { type: "transfer", date: D, amount: 90000, account: "bank1", to: "card" }); assert.equal(X.dayPlan(S, D).left, a); assert.equal(X.totalSpent(S, "2026-12-01", D), 90000); });
t("trading money is not earned income", () => { const S = mk(); add(S, { type: "income", date: D, amount: 800000, cat: "home" }); add(S, { type: "income", date: D, amount: 300000, cat: "trading" }); add(S, { date: D, amount: 400000 }); const m = X.monthStats(S, "2026-12", D); assert.equal(m.income, 800000); assert.equal(m.drawn, 300000); assert.equal(m.rate, 50); assert.equal(X.dayPlan(S, D).left, 600000 + 1100000 - 400000); });
t("compares with last month up to the same day", () => { const S = mk(); add(S, { date: "2026-11-05", amount: 10000 }); add(S, { date: "2026-11-25", amount: 99900 }); add(S, { date: "2026-12-02", amount: 15000 }); const m = X.monthStats(S, "2026-12", D); assert.equal(m.diff, 5000); assert.equal(X.monthStats(S, "2026-11", D).diff, null); });
t("31 March compares with 28 February", () => { const S = mk(); add(S, { date: "2027-02-28", amount: 100 }); add(S, { date: "2027-03-31", amount: 300 }); assert.equal(X.monthStats(S, "2027-03", "2027-03-31").diff, 200); });
t("budget warnings at 80 and 100", () => {
  const S = mk(); S.budgets.b = { id: "b", cat: "food", from: "2026-12", amount: 100000 }; const x = add(S, { date: D, amount: 79900 });
  assert.equal(X.level(X.budgetState(S, "food", "2026-12")), "ok");
  const go = (v) => { const A = { ...S, txns: { ...S.txns, z: { ...x, id: "z", amount: v, parts: [{ cat: "food", amount: v }] } } }; return X.crossings(S, A, "2026-12").map((c) => c.level).join(); };
  assert.equal(go(99), ""); assert.equal(go(100), "near"); assert.equal(go(20100), "full"); assert.equal(go(20101), "over");
});
t("a zero budget means spend nothing", () => { const S = mk(); S.budgets.b = { id: "b", cat: "shopping", from: "2026-12", amount: 0, zero: true }; let b = X.budgetState(S, "shopping", "2026-12"); assert.equal(X.pctOf(b), 0); assert.equal(X.level(b), "ok"); add(S, { date: D, amount: 1, cat: "shopping" }); b = X.budgetState(S, "shopping", "2026-12"); assert.equal(X.level(b), "over"); S.budgets.c = { id: "c", cat: "food", from: "2026-12", amount: 0 }; assert.equal(X.budgetState(S, "food", "2026-12"), null); });
t("rollover carries over", () => { const S = mk(); S.budgets.b = { id: "b", cat: "food", from: "2026-11", amount: 100000, rollover: true }; add(S, { date: "2026-11-10", amount: 70000 }); assert.equal(X.budgetState(S, "food", "2026-12").limit, 130000); });
t("projection", () => { const S = mk(); for (let i = 0; i < 10; i++) add(S, { date: X.addDays(D, -i), amount: 10000 }); const p = X.projection(S, D); assert.equal(p.total, 100000 + 11 * 10000); const E = mk(); assert.equal(X.projection(E, D), null); add(E, { date: D, amount: 5 }); assert.equal(X.projection(E, D).wait, 4); });
t("month ends", () => { const S = mk(); assert.equal(X.dayPlan(S, "2026-12-31").days, 1); assert.equal(X.dayPlan(S, "2028-02-01").days, 29); assert.deepEqual(X.occurrences({ freq: "monthly", every: 1, start: "2027-01-31" }, "2027-01-01", "2027-04-30"), ["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]); });
t("large and empty", () => { const S = mk(); assert.equal(X.dayPlan(X.emptyState(), D).perDay, 0); assert.equal(X.dayPlan(X.emptyState(), D).health, "idle"); for (let i = 0; i < 50; i++) add(S, { type: "income", date: D, amount: 1e14, cat: "home" }); assert.ok(Number.isSafeInteger(X.dayPlan(S, D).left)); });
t("more money out than in", () => { const S = mk(); add(S, { date: D, amount: 700000 }); const p = X.dayPlan(S, D); assert.equal(p.left, -100000); assert.equal(p.fill, 0); assert.equal(p.health, "bad"); });
const demo2 = X.emptyState(); for (const o of X.demo("2026-12-27", Date.parse("2026-12-27T10:00:00"))) demo2[o.t][o.id] = { u: 1, ...o.v, id: o.id };
t("typed entries", () => {
  const S = mk(), q = (s) => { const r = X.understand(S, s, D); if (r.bad || !r.items.length) return r.bad || "nothing"; const t = r.items[0].t; assert.equal(X.checkTxn(t, S), null); return [t.type, t.amount, t.parts?.[0].cat || t.person, t.account, t.date, t.note].join("|"); };
  assert.equal(q("250 lunch cash"), `expense|25000|food|cash|${D}|Lunch`); assert.equal(q("80 chai upi"), `expense|8000|food|bank1|${D}|Chai`); assert.equal(q("1.2k shoes card yesterday"), `expense|120000|shopping|card|2026-12-19|Shoes`); assert.equal(q("lent 200 rahul"), `transfer|20000|Rahul|bank1|${D}|`); assert.equal(q("+8000 home"), `income|800000|home|bank1|${D}|Home`); assert.equal(q("45.50 auto gpay"), `expense|4550|travel|bank1|${D}|Auto`); assert.equal(q("chai"), "nothing"); assert.equal(q("0 chai"), "nothing"); assert.match(q("50 bus 32/13"), /date/); assert.match(q("50 bus 25 dec"), /future/); assert.match(q("50 bus 5 nov"), /2026-11-05/); assert.match(q("50 bus 5 may"), /2026-05-05/);
  assert.equal(q("0.1 toffee"), `expense|10|other|bank1|${D}|Toffee`); assert.equal(q("99999999999999999999 chai"), "nothing");
});
t("it learns from a correction", () => {
  const S = mk(); assert.equal(X.understand(S, "zorbing 500", D).items[0].sure, false);
  S.txns = { ...S.txns, z: { id: "z", type: "expense", date: D, amount: 50000, account: "cash", note: "zorbing", tags: [], parts: [{ cat: "outings", amount: 50000 }], label: "want", fixed: true, created: 1, u: 1 } };
  const i = X.understand(S, "zorbing 700", D).items[0]; assert.equal(i.t.parts[0].cat, "outings"); assert.equal(i.sure, true); assert.equal(i.t.account, "cash"); assert.equal(i.t.label, "want");
  assert.equal(X.understand(S, "zorbing with amal 900", D).items[0].t.parts[0].cat, "outings");
});
t("answers match sums done separately", () => {
  const d = "2026-12-27", all = X.vals(demo2, "txns").filter((x) => x.type === "expense"), sum = (fn) => all.filter(fn).reduce((s, x) => s + x.amount, 0), has = (q, v) => assert.ok(X.answer(demo2, q, d).text.includes(X.fmt(v)), `${q}: ${X.answer(demo2, q, d).text} should have ${X.fmt(v)}`);
  has("how much did i spend last week", sum((x) => x.date >= "2026-12-14" && x.date <= "2026-12-20")); has("how much on chai this month", sum((x) => x.note === "Chai" && x.date >= "2026-12-01" && x.date <= d)); has("spent with card this month", sum((x) => x.account === "card" && x.date >= "2026-12-01" && x.date <= d));
  has("total spent yesterday", sum((x) => x.date === "2026-12-26")); has("food in november", all.filter((x) => x.date.startsWith("2026-11")).reduce((s, x) => s + x.parts.filter((p) => p.cat === "food").reduce((a, p) => a + p.amount, 0), 0)); has("how much is left", X.dayPlan(demo2, d).left);
});
t("entries and questions are told apart", () => { for (const q of ["can of coke 40", "show tickets 300", "did laundry 80", "lunch 120", "total bill 450 dinner", "do dhaba dinner 200"]) assert.equal(X.isAsking(q), false, q); for (const q of ["how much on food", "is 300 for pizza ok", "can i buy shoes for 900", "lunch 120?", "who owes me", "last week", "balance"]) assert.equal(X.isAsking(q), true, q); });
t("a shared bill adds up to the paisa", () => { const r = X.understand(mk(), "dinner 100 split with rahul and anu", D).items; assert.equal(r.reduce((s, i) => s + i.t.amount, 0), 10000); assert.equal(r.length, 3); });
t("work hours", () => { const S = mk({ workHours: 160 }); S.recur.i = { id: "i", type: "income", name: "x", amount: 800000, account: "bank1", cat: "home", freq: "monthly", every: 1, start: "2027-01-01" }; assert.equal(X.hourly(S, D), 5000); assert.equal(X.workMinutes(S, 25000, D), 300); assert.equal(X.sayMinutes(300), "5 h"); assert.equal(X.sayMinutes(90), "1 h 30 min"); assert.equal(X.workMinutes(mk(), 100, D), null); });
t("what-if", () => { const S = mk(); for (let i = 0; i < 90; i++) add(S, { date: X.addDays(D, -i), amount: 10000 }); const m = X.monthlyByCat(S, D); assert.equal(m.cats[0].v, 304200); assert.equal(X.cutSaving(m.cats, { food: 50 }) * 12, Math.round(m.cats[0].v / 2) * 12); assert.equal(X.cutSaving(m.cats, {}), 0); });
t("goals", () => { const S = mk(); S.goals.g = { id: "g", name: "Trip", target: 1200000, monthly: 100000, account: "savings", by: "2027-12-20" }; assert.equal(X.goalState(S, S.goals.g, D).need, 100000); add(S, { type: "transfer", date: D, amount: 1200000, to: "savings", goal: "g" }); assert.equal(X.goalState(S, S.goals.g, D).left, 0); assert.equal(X.badgeState(S, D).find((b) => b.id === "goal").due, true); });
t("streak counts no-spend days", () => { const S = mk(); for (let i = 0; i < 4; i++) add(S, { date: X.addDays(D, -i), amount: 100 }); for (let i = 4; i < 7; i++) S.checkins[X.addDays(D, -i)] = { id: X.addDays(D, -i) }; assert.equal(X.streak(S, D).count, 7); assert.equal(X.badgeState(S, D).find((b) => b.id === "week").due, true); });
t("times in a sentence", () => {
  const S = mk(), at = (q, now = "22:00") => { const r = X.understand(S, q, D, now); return r.bad || r.items.map((i) => `${i.t.amount / 100}@${i.t.time || "-"}`).join(" "); };
  for (const [q, want, now] of [["chai 15 at 5:30 pm", "15@17:30"], ["chai 15", "15@-"], ["lunch 120 at 1pm, auto 60 at 6.15 pm", "120@13:00 60@18:15"], ["lunch 120, auto 60 at 5 pm", "120@- 60@17:00"], ["at 9am breakfast 40", "40@09:00"], ["dinner 180 at 8:30", "180@20:30"], ["breakfast 40 at 8:30", "40@08:30"], ["chai 15 at 7:30", "15@19:30"], ["chai 15 at 7:30", "15@07:30", "12:00"], ["yesterday dinner 200 at 9:15 pm", "200@21:15"], ["snacks 45 13:20", "45@13:20"], ["12:05 am maggi 50", "50@00:05"], ["lent rahul 200 at 4 pm", "200@16:00"], ["dinner 600 split with rahul and anu at 9 pm", "200@21:00 200@21:00 200@21:00"], ["lunch 120, at 1 pm", "120@13:00"], ["chai 15 around 5pm yesterday", "15@17:00"]]) assert.equal(at(q, now), want, q);
  assert.match(at("dinner 200 at 9 pm", "14:00"), /^9:00 pm has not come yet/); assert.match(at("dinner 200 at 25:10"), /does not exist/); assert.equal(X.niceTime("00:05"), "12:05 am"); assert.equal(X.niceTime("12:00"), "12:00 pm");
  const w = X.understand(S, "chai 15 at 5:30 pm", D).items[0].t; assert.equal(w.note, "Chai"); assert.equal(X.checkTxn({ ...w, account: "cash" }, S), null); assert.equal(X.checkTxn({ ...w, account: "cash", time: "25:00" }, S), "Pick a valid time.");
});
t("times order a day and survive a spreadsheet", () => {
  const S = mk(); add(S, { id: "b", date: D, time: "18:00", amount: 100, note: "b" }); add(S, { id: "a", date: D, time: "09:00", amount: 200, note: "a" }); add(S, { id: "o", date: D, amount: 300, note: "o" });
  assert.deepEqual(X.vals(S, "txns").sort(X.byWhen).map((x) => x.id), ["o", "a", "b"]);
  const rows = X.parseCSV(X.exportCSV(S)), r = X.buildImport(mk(), rows, X.guessMap(rows[0]), { mkId: () => "n" + ++k, now: 5 }); assert.deepEqual(r.add.map((x) => x.time), [undefined, "09:00", "18:00"]);
  const m = X.parseCSV("Date,Account,Category,Note,Amount,Income/Expense\n12/20/2026 13:05:10,Cash,Food,Tea,15,Expense\n12/20/2026 00:00:00,Cash,Food,Bun,10,Expense\n12/20/2026,Cash,Food,Egg,8,Expense"), q = X.buildImport(mk(), m, X.guessMap(m[0]), { mkId: () => "n" + ++k, now: 5, order: "mdy" }); assert.deepEqual(q.add.map((x) => x.time), ["13:05", undefined, undefined]);
});
t("maybes, treats and money that comes back", () => {
  const S = mk(), put = (q, d = D) => { const r = X.understand(S, q, d); for (const i of r.items) { const id = "p" + ++k; assert.equal(X.checkTxn(i.t, S), null, q); S.txns = { ...S.txns, [id]: { id, created: k, u: k, ...i.t } }; } return r.items; }, who = (n) => X.gaveBook(S).find((x) => x.key === n), spent = () => X.totalSpent(S, "2026-12-01", "2026-12-31"), left = () => Object.values(X.balances(S)).reduce((a, b) => a + b, 0);
  const l0 = left(); put("chai 10 for amal"); put("lent rahul 600"); assert.equal(X.vals(S, "txns").length, 2);
  put("juice 25 for Amal", "2026-12-10"); assert.deepEqual([who("amal").open, who("amal").kept, spent()], [3500, 3500, 3500]); assert.equal(X.friendBalances(S).length, 1);
  assert.deepEqual(X.paysFor(S, "amal", 2500).list.map((x) => x.v), [2500]); assert.deepEqual(X.paysFor(S, "amal", 3000).list.map((x) => x.v), [2500, 500]); assert.equal(X.paysFor(S, "amal", 5000).left, 1500);
  put("amal gave me 25 back"); assert.deepEqual([who("amal").open, who("amal").kept, spent(), who("amal").paid, who("amal").tries], [1000, 1000, 1000, 1, 1]); assert.equal(left(), l0 - 1000);
  const m = X.vals(S, "txns").find((t) => t.gave === "maybe" && t.amount === 1000); S.txns = { ...S.txns, [m.id]: { ...m, gave: "gone" } }; assert.deepEqual([who("amal").open, who("amal").kept, spent(), who("amal").tries], [0, 1000, 1000, 2]);
  put("amal gave me 10 back"); assert.equal(X.friendBalances(S).find((x) => x.key === "amal").balance, -1000, "after letting go, money from them is owed");
  put("flowers 200 for mom"); assert.equal(who("mom").items[0].t.gave, "gift"); assert.equal(X.friendBalances(S).some((x) => x.key === "mom"), false); assert.equal(X.keptIn(who("mom"), "2026-12-01", "2026-12-31"), 20000);
  put("rahul gave me 650 back"); assert.equal(X.friendBalances(S).find((x) => x.key === "rahul").balance, -5000);
});
t("what you spend on people is never called a leak", () => {
  const S = mk(); for (let i = 0; i < 6; i++) add(S, { date: D, amount: 1000, note: "Chai", label: "want" }); add(S, { date: D, amount: 90000, cat: "other", person: "Mom", gave: "gift", note: "Saree", label: "want" }); const m = add(S, { date: D, amount: 5000, person: "Rahul", gave: "maybe", note: "Juice", label: "want" });
  const l = X.insights(S, D).out.find((x) => x.k === "leak"); assert.equal(l.cat, "food"); assert.match(l.text, /₹60 on wants/);
  add(S, X.refundOf(m, 5000, "bank1") && { date: D, ...X.refundOf(m, 5000, "bank1") }); assert.match(X.insights(S, D).out.find((x) => x.k === "leak").text, /₹60 on wants/); assert.match(X.insights(S, D).out.find((x) => x.k === "needs").text, /wants ₹960/);
});
t("the answer for each person is remembered", () => {
  const S = mk(); let n = 0; const has = (person, amount, o) => { const id = "w" + ++n; S.txns = { ...S.txns, [id]: { id, created: n, date: D, note: "", tags: [], amount, person, account: "bank1", ...o } }; }, loan = { type: "transfer", to: "friends" }, gave = (g) => ({ type: "expense", gave: g, parts: [] });
  assert.deepEqual([X.willOf(S, "Mom", 90000), X.willOf(S, "my gf", 1000), X.willOf(S, "Rahul", 1000), X.willOf(S, "Rahul", 20000), X.willOf(S, "", 0)], ["no", "no", "maybe", "yes", "yes"]);
  has("Rahul", 60000, loan); assert.deepEqual([X.willOf(S, "rahul", 1000), X.willOf(S, "Rahul", 30000)], ["maybe", "yes"]);
  has("Rahul", 1000, loan); assert.equal(X.willOf(S, "Rahul", 2000), "yes"); has("Anu", 50000, gave("gift")); assert.equal(X.willOf(S, "Anu", 1000), "no"); has("Mom", 50000, loan); assert.equal(X.willOf(S, "mom", 60000), "yes");
});
t("a friend's history adds up", () => {
  const S = mk(), lend = (date, amount, back) => add(S, { type: "transfer", date, amount, ...(back ? { account: "friends", to: "bank" } : { to: "friends" }), person: back ? "rahul" : "Rahul" });
  lend("2026-12-03", 60000); lend("2026-12-20", 1000); let x = X.friendBook(S)[0];
  assert.deepEqual([x.balance, x.since, x.last, x.items.map((i) => i.after)], [61000, "2026-12-03", "2026-12-20", [60000, 61000]]);
  lend("2026-12-21", 61000, true); x = X.friendBook(S)[0]; assert.deepEqual([x.balance, x.from, x.got, x.items.length], [0, 61000, 61000, 3]); assert.equal(X.friendBalances(S).length, 0);
  lend("2026-12-22", 5000, true); lend("2026-12-24", 9000); x = X.friendBook(S)[0]; assert.deepEqual([x.balance, x.since], [4000, "2026-12-24"]);
  assert.equal(x.from - x.got, x.balance);
});
t("friends", () => { const S = mk(); add(S, { type: "transfer", date: D, amount: 20000, to: "friends", person: "Rahul" }); assert.equal(X.friendBalances(S)[0].balance, 20000); assert.equal(X.totalSpent(S, "2026-12-01", D), 0); add(S, { type: "transfer", date: D, amount: 20000, account: "friends", to: "bank1", person: "rahul" }); assert.equal(X.friendBalances(S).length, 0); assert.equal(X.badgeState(S, D).find((b) => b.id === "settled").due, true); });
t("splitting a bill loses nothing", () => { assert.deepEqual(X.splitEven(10000, 3), [3334, 3333, 3333]); });
const demo = X.emptyState(); for (const o of X.demo("2026-12-26", Date.parse("2026-12-26T10:00:00"))) demo[o.t][o.id] = { u: 1, ...o.v, id: o.id };
t("sample data adds up and is marked", () => { assert.ok(X.TABLES.every((x) => ["settings", "cats"].includes(x) || X.vals(demo, x).every((v) => v.demo))); for (const x of X.vals(demo, "txns")) assert.equal(X.checkTxn(x, demo), null); const b = X.balances(demo); let all = 0; for (const x of X.vals(demo, "accounts")) all += x.opening; for (const x of X.vals(demo, "txns")) all += x.type === "expense" ? -x.amount : x.type === "transfer" ? 0 : x.amount; assert.equal(Object.values(b).reduce((p, q) => p + q, 0), all); });
t("sample screens have content", () => { const i = X.insights(demo, "2026-12-26").out; assert.ok(i.length >= 3); const w = X.weekReport(demo, "2026-12-26"); assert.equal(w.a, "2026-12-14"); assert.equal(X.weekReport(demo, "2026-12-27").a, "2026-12-21"); assert.ok(X.recap(demo, "2026-11", "2026-12-26").habit); console.log("  sample:", X.fmt(X.dayPlan(demo, "2026-12-26").left), X.dayPlan(demo, "2026-12-26").health, X.dayPlan(demo, "2026-12-26").fill.toFixed(2)); });
t("CSV out and in again", () => { const rows = X.parseCSV(X.exportCSV(demo)), r = X.buildImport(demo, rows, X.guessMap(rows[0]), { mkId: () => "n" + ++k, now: 5 }); assert.equal(r.add.length, 0); assert.equal(r.errors.length, 0); const E = mk(), r2 = X.buildImport(E, rows, X.guessMap(rows[0]), { mkId: () => "n" + ++k, now: 5 }); assert.equal(r2.add.length, X.vals(demo, "txns").length); assert.equal(r2.add.reduce((s, x) => s + x.amount, 0), X.vals(demo, "txns").reduce((s, x) => s + x.amount, 0)); assert.deepEqual(r2.add.map((x) => x.label || "").sort(), X.vals(demo, "txns").map((x) => x.label || "").sort()); });
t("a version 1 backup opens", () => { const b = JSON.parse(JSON.stringify(X.makeBackup(demo, 1))); b.v = 1; delete b.data.badges; const S = X.readBackup(b); assert.deepEqual(S.txns, JSON.parse(JSON.stringify(demo.txns))); assert.throws(() => X.readBackup({ app: "x" })); b.v = 3; assert.throws(() => X.readBackup(b), /newer/); b.v = 2; Object.values(b.data.txns)[0].amount = 1.5; assert.throws(() => X.readBackup(b), /broken/); });
await t("password backup", async () => { const e = await X.encrypt({ a: 1 }, "password1"); assert.deepEqual(await X.decrypt(e, "password1"), { a: 1 }); await assert.rejects(X.decrypt(e, "nope")); });
t("merge keeps the newer edit", () => { const A = mk(), B = mk(); add(A, { id: "x", date: D, amount: 100, u: 5 }); add(B, { id: "x", date: D, amount: 200, u: 9 }); add(B, { id: "y", date: D, amount: 300, u: 9 }); const M = X.merge(A, B); assert.equal(M.txns.x.amount, 200); assert.equal(X.vals(M, "txns").length, 2); });
t("Money Manager and calendar files", () => { assert.match(X.mmFile(demo, X.mmPlan(demo, "2026-12").fresh).text, /^Date\tAccount/); assert.match(X.calendar(demo, "2026-12-26", "21:30"), /RRULE:FREQ=DAILY/); });
console.log(`${n} checks passed`);
