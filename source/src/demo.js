var CATS = [["food", "Food", 1], ["travel", "Travel"], ["outings", "Outings"], ["college", "College", 1], ["phone", "Phone", 1], ["shopping", "Shopping"], ["health", "Health", 1], ["other", "Other"], ["unrecorded", "Unrecorded"]];
var INCOME = [["home", "From home"], ["work", "Earned"], ["gift", "Gift"], ["trading", "From trading"], ["oincome", "Other income"]];
function baseCats(now) {
  return [...CATS.map(([id, name, essential], i) => ({ id, name, kind: "expense", essential: !!essential, rank: i })), ...INCOME.map(([id, name], i) => ({ id, name, kind: "income", rank: i, ...(id === "trading" ? { draw: true } : {}) }))].map((v) => ({ t: "cats", id: v.id, v: { ...v, created: now } }));
}
function demo(today, now) {
  const ops = [...baseCats(now)], put = (t, v) => ops.push({ t, id: v.id, v: { created: now, ...v, ...(t === "settings" ? {} : { demo: true }) } });
  let seed = 11, n = 0;
  const R = (k) => (seed = (seed * 1103515245 + 12345) % 2147483648) % k;
  put("settings", { id: "main", demo: true });
  [["bank1", "Main bank", "bank", 9e4], ["bank2", "Second bank", "bank", 6e4], ["cash", "Cash", "cash", 8e4], ["card", "Credit card", "card", 0, 9e5], ["friends", "Friends", "friends", 0], ["savings", "Savings", "savings", 0], ["invest", "Investments", "invest", 25e5]].forEach(([id, name, type, opening, limit], i) => put("accounts", { id, name, type, opening, limit, rank: i }));
  const payday = +today.slice(8) >= 5 ? monthOf(today) : addMonths(monthOf(today), -1), first = addMonths(payday, -2) + "-05";
  const inc = { id: "r-home", type: "income", name: "Home", amount: 8e5, account: "bank1", cat: "home", freq: "monthly", every: 1, start: first };
  const net = { id: "r-phone", type: "expense", name: "Phone recharge", amount: 29900, account: "bank1", cat: "phone", freq: "monthly", every: 1, start: addMonths(payday, -2) + "-28", sub: true };
  const music = { id: "r-music", type: "expense", name: "Music plan", amount: 5900, account: "card", cat: "other", freq: "monthly", every: 1, start: addMonths(payday, -2) + "-18", sub: true };
  for (const r of [inc, net, music]) {
    put("recur", r);
    for (const d of occurrences(r, r.start, today)) put("txns", recurTxn(r, d, `d-${r.id}-${d}`, now - 1e6 + ++n));
  }
  const tx = (d, o) => put("txns", { id: "d" + ++n, type: "expense", date: d, account: "bank1", tags: [], note: "", created: now - 1e6 + n, ...o, parts: o.type === "transfer" ? void 0 : o.parts || [{ cat: o.cat, amount: o.amount }], cat: void 0 });
  const food = [["Chai", 1500, "cash"], ["Lunch", 12e3, "bank1"], ["Dinner", 16e3, "card"], ["Snacks", 6e3, "bank2"], ["Juice", 5e3, "bank1"]];
  for (let i = diffDays(first, today); i >= 0; i--) {
    const d = addDays(today, -i), wd = weekday(d);
    if (R(11) !== 0) {
      tx(d, { note: "Chai", amount: 1500, account: "cash", cat: "food", label: "want" });
      const k = food[1 + R(4)];
      tx(d, { note: k[0], amount: k[1], account: k[2], cat: "food", label: "need" });
    }
    if (R(4) === 0) tx(d, { note: ["Auto", "Bus", "Metro"][R(3)], amount: 2e3 + R(6) * 1e3, cat: "travel", label: "need" });
    if (wd === 6 && R(3)) tx(d, { note: ["Movie", "Pizza outing", "Mall"][R(3)], amount: 35e3 + R(5) * 9e3, account: "card", cat: "outings", label: ["want", "regret"][R(2)], tags: ["friends"] });
    if (i === 40) tx(d, { note: "T-shirt", amount: 69900, account: "card", cat: "shopping", label: "regret" });
    if (i === 33) tx(d, { type: "refund", note: "T-shirt return", amount: 69900, account: "card", cat: "shopping" });
    if (i === 30) tx(d, { type: "transfer", amount: 15e4, account: "bank1", to: "card", note: "Card bill" });
    if (i === 24) tx(d, { type: "transfer", amount: 6e4, to: "friends", person: "Rahul", note: "Trip share" });
    if (i === 20) tx(d, { note: "Stationery and snacks", amount: 26e3, parts: [{ cat: "college", amount: 18e3 }, { cat: "food", amount: 8e3 }] });
    if (i === 12) tx(d, { type: "transfer", amount: 2e5, account: "invest", to: "bank1", note: "Withdrawal" });
    if (i === 15) tx(d, { note: "Recharge", amount: 29900, person: "Mom", gave: "gift", cat: "phone", label: "need" });
    if (i === 6 || i === 2) tx(d, { note: "Chai", amount: i === 6 ? 4000 : 1000, account: "cash", person: "Amal", gave: "maybe", cat: "food", label: "want" });
    if (i === 9) tx(d, { note: "Lunch, Anu paid", amount: 14e3, account: "friends", person: "Anu", cat: "food" });
  }
  put("goals", { id: "g1", name: "Emergency fund", target: 1e6, monthly: 1e5, account: "savings", rank: 0 });
  for (const m of [0, 1]) tx(addMonths(payday, m - 1) + "-06" > today ? today : addMonths(payday, m - 1) + "-06", { type: "transfer", amount: 1e5, to: "savings", goal: "g1", note: "Emergency fund" });
  const from = monthOf(first);
  put("budgets", { id: "b1", cat: "food", from, amount: 38e4 });
  put("budgets", { id: "b2", cat: "outings", from, amount: 1e5, rollover: true });
  put("budgets", { id: "b3", cat: "travel", from, amount: 6e4 });
  put("impulses", { id: "w1", name: "Wireless earbuds", amount: 149900, added: now - 30 * 36e5, ready: now - 6 * 36e5, status: "waiting" });
  put("impulses", { id: "w2", name: "Sneakers", amount: 249900, added: now - 9 * 864e5, ready: now - 8 * 864e5, status: "skipped", decided: now - 7 * 864e5 });
  return ops;
}
