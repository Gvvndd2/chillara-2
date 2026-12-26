var TABLES = ["settings", "accounts", "cats", "txns", "budgets", "recur", "goals", "impulses", "reviews", "checkins", "exports", "badges", "tomb"];
var emptyState = () => Object.fromEntries(TABLES.map((t) => [t, {}]));
var vals = (S, t) => Object.values(S[t]);
var cfg = (S) => ({ code: "INR", locale: "en-IN", dec: 2, cap: 0, workHours: 160, hoursOn: false, ...S.settings.main || {} });
var pad = (n) => String(n).padStart(2, "0");
var toDay = (d) => {
  const [y, m, dd] = d.split("-").map(Number);
  return Date.UTC(y, m - 1, dd) / 864e5;
};
var fromDay = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
var addDays = (d, n) => fromDay(toDay(d) + n);
var diffDays = (a, b) => toDay(b) - toDay(a);
var monthOf = (d) => d.slice(0, 7);
var daysIn = (ym2) => {
  const [y, m] = ym2.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};
var addMonths = (ym2, n) => {
  const [y, m] = ym2.split("-").map(Number);
  const t = y * 12 + m - 1 + n;
  return `${Math.floor(t / 12)}-${pad((t % 12 + 12) % 12 + 1)}`;
};
var weekday = (d) => (toDay(d) + 4) % 7;
var isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || "") && fromDay(toDay(d)) === d;
var localToday = (now = /* @__PURE__ */ new Date()) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
var weekStart = (d) => addDays(d, -((weekday(d) + 6) % 7));
function parseMoney(text, dec = 2) {
  let s = String(text ?? "").trim().replace(/[₹$€£¥\s]|rs\.?|inr/gi, "").replace(/,/g, "");
  const m = /^([+-]?)(\d*)(?:\.(\d*))?(k|l)?$/i.exec(s);
  if (!m || !m[2] && !m[3]) return null;
  let int = m[2] || "0", frac = m[3] || "";
  const shift = m[4] ? m[4].toLowerCase() === "k" ? 3 : 5 : 0;
  const digits = dec + shift;
  if (frac.length > digits) {
    if (/[1-9]/.test(frac.slice(digits))) return null;
    frac = frac.slice(0, digits);
  }
  const v = Number(int + frac.padEnd(digits, "0"));
  if (!Number.isSafeInteger(v) || v > 1e14) return null;
  return m[1] === "-" && v ? -v : v;
}
function plain(v, dec = 2) {
  const s = String(Math.abs(v)).padStart(dec + 1, "0");
  const i = dec ? s.slice(0, -dec) : s, f = dec ? s.slice(-dec) : "";
  return (v < 0 ? "-" : "") + i + (/[1-9]/.test(f) ? "." + f : "");
}
var nf = {};
function fmt(v, c = {}) {
  const { code = "INR", locale = "en-IN", dec = 2 } = c, whole = dec === 0 || v % 10 ** dec === 0;
  const k = code + locale + dec + whole;
  nf[k] ||= new Intl.NumberFormat(locale, { style: "currency", currency: code, minimumFractionDigits: whole ? 0 : dec, maximumFractionDigits: dec });
  return nf[k].format(v / 10 ** dec).replace("-", "−");
}
function splitEven(total, n) {
  const b = Math.floor(total / n), r = total - b * n;
  return Array.from({ length: n }, (_, i) => b + (i < r ? 1 : 0));
}
var ACC_TYPES = {
  bank: "Bank",
  cash: "Cash",
  wallet: "Wallet",
  card: "Credit card",
  friends: "Friends",
  savings: "Savings",
  invest: "Investments",
  loan: "Loan"
};
var SPEND = /* @__PURE__ */ new Set(["bank", "cash", "wallet"]);
var isSpendable = (a) => !!a && (SPEND.has(a.type) || a.type === "card");
function effects(t) {
  if (t.type === "transfer") return [[t.account, -t.amount], [t.to, t.amount]];
  return [[t.account, t.type === "expense" ? -t.amount : t.amount]];
}
function balances(S, asOf = "9999-12-31") {
  const b = {};
  for (const a of vals(S, "accounts")) b[a.id] = a.opening || 0;
  for (const t of vals(S, "txns")) if (t.date <= asOf) for (const [a, v] of effects(t)) b[a] = (b[a] || 0) + v;
  return b;
}
var spendable = (S, asOf) => {
  const b = balances(S, asOf);
  return vals(S, "accounts").filter(isSpendable).reduce((s, a) => s + b[a.id], 0);
};
var netWorth = (S, asOf) => Object.values(balances(S, asOf)).reduce((s, v) => s + v, 0);
function checkTxn(t, S) {
  if (!["expense", "income", "refund", "transfer"].includes(t.type)) return "Choose what kind of entry this is.";
  if (!Number.isSafeInteger(t.amount) || t.amount <= 0) return "Enter an amount above zero.";
  if (!isDate(t.date)) return "Pick a valid date.";
  if (!S.accounts[t.account]) return "Choose an account.";
  if (t.type === "transfer") {
    if (!S.accounts[t.to]) return "Choose where the money went.";
    if (t.to === t.account) return "The two accounts must be different.";
  } else {
    if (!t.parts?.length || t.parts.some((p) => !S.cats[p.cat])) return "Choose a category.";
    if (t.parts.some((p) => !Number.isSafeInteger(p.amount) || p.amount <= 0)) return "Every part of the split needs an amount.";
    const sum = t.parts.reduce((s, p) => s + p.amount, 0);
    if (sum !== t.amount) return "The split must add up to the total.";
  }
  return null;
}
function eachSpend(S, from, to, fn) {
  for (const t of vals(S, "txns")) {
    if (t.date < from || t.date > to || t.type !== "expense" && t.type !== "refund") continue;
    for (const p of t.parts) fn(p.cat, t.type === "refund" ? -p.amount : p.amount, t);
  }
}
function spendByCat(S, from, to) {
  const o = {};
  eachSpend(S, from, to, (c, v) => {
    o[c] = (o[c] || 0) + v;
  });
  return o;
}
var totalSpent = (S, from, to) => {
  let s = 0;
  eachSpend(S, from, to, (_, v) => {
    s += v;
  });
  return s;
};
var totalIncome = (S, from, to) => vals(S, "txns").reduce((s, t) => s + (t.type === "income" && t.date >= from && t.date <= to ? t.amount : 0), 0);
var monthRange = (ym2) => [ym2 + "-01", `${ym2}-${pad(daysIn(ym2))}`];
function budgetRec(S, cat, ym2) {
  let best = null;
  for (const b of vals(S, "budgets")) if (b.cat === cat && b.from <= ym2 && (!best || b.from > best.from)) best = b;
  return best;
}
function budgetState(S, cat, ym2) {
  const b = budgetRec(S, cat, ym2);
  if (!b || !b.amount && !b.zero) return null;
  const spentIn = (m) => {
    let s = 0;
    eachSpend(S, ...monthRange(m), (c, v) => {
      if (c === cat) s += v;
    });
    return s;
  };
  let carry = 0;
  if (b.rollover) {
    let m = vals(S, "budgets").filter((x) => x.cat === cat).map((x) => x.from).sort()[0];
    for (; m < ym2; m = addMonths(m, 1)) {
      const r = budgetRec(S, cat, m);
      carry = r?.amount && r.rollover ? carry + r.amount - spentIn(m) : 0;
    }
  }
  const spent = spentIn(ym2), limit = b.amount + carry;
  return { cat, amount: b.amount, carry, limit, spent, left: limit - spent, rollover: !!b.rollover };
}
var budgets = (S, ym2) => vals(S, "cats").filter((c) => !c.archived).map((c) => budgetState(S, c.id, ym2)).filter(Boolean);
function occurrences(r, from, to) {
  const out = [], every = Math.max(1, r.every || 1), end = r.end && r.end < to ? r.end : to;
  const skip = new Set(r.skipped || []);
  const push = (d) => {
    if (d >= from && d <= end && !skip.has(d)) out.push(d);
  };
  if (r.freq === "weekly" || r.freq === "daily") {
    const step = every * (r.freq === "weekly" ? 7 : 1);
    const k = Math.max(0, Math.ceil(diffDays(r.start, from) / step));
    for (let d = addDays(r.start, k * step), i = 0; d <= end && i < 5e3; d = addDays(d, step), i++) push(d);
  } else {
    const step = every * (r.freq === "yearly" ? 12 : 1), day = +r.start.slice(8);
    for (let i = 0, ym2 = monthOf(r.start); i < 5e3 && ym2 <= monthOf(end); i++, ym2 = addMonths(ym2, step))
      push(`${ym2}-${pad(Math.min(day, daysIn(ym2)))}`);
  }
  return out;
}
var handled = (S) => new Set(vals(S, "txns").filter((t) => t.recur).map((t) => t.recur + "|" + t.recurDate));
function pending(S, to, kinds) {
  const h = handled(S), out = [];
  for (const r of vals(S, "recur")) {
    if (r.paused || kinds && !kinds.includes(r.type)) continue;
    for (const d of occurrences(r, r.start, to)) if (!h.has(r.id + "|" + d)) out.push({ r, date: d });
  }
  return out.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
}
function recurTxn(r, date, id, now, paidOn = date) {
  const t = { id, type: r.type, date: paidOn, amount: r.amount, account: r.account, note: r.name, tags: [], recur: r.id, recurDate: date, created: now, u: now };
  if (r.type === "transfer") {
    t.to = r.to;
    if (r.goal) t.goal = r.goal;
  } else t.parts = [{ cat: r.cat, amount: r.amount }];
  if (r.type === "expense") t.label = "need";
  return t;
}
function spendEffect(S, r) {
  return effects(r).reduce((s, [a, v]) => s + (isSpendable(S.accounts[a]) ? v : 0), 0);
}
var perMonth = (r) => {
  const e = Math.max(1, r.every || 1);
  return Math.round(r.freq === "daily" ? r.amount * 365 / 12 / e : r.freq === "weekly" ? r.amount * 365 / 84 / e : r.freq === "yearly" ? r.amount / 12 / e : r.amount / e);
};
function payCycle(S, today2) {
  const inc = vals(S, "recur").filter((r) => r.type === "income" && !r.paused);
  let next = null, prev = null, who = null;
  for (const r of inc) {
    const n = occurrences(r, addDays(today2, 1), addDays(today2, 800))[0];
    if (n && (!next || n < next)) {
      next = n;
      who = r;
    }
    const p = occurrences(r, r.start, today2).at(-1);
    if (p && (!prev || p > prev)) prev = p;
  }
  const manual = cfg(S).nextIncome;
  if (!next && manual > today2) next = manual;
  const assumed = !next;
  if (!next) next = addMonths(monthOf(today2), 1) + "-01";
  return { next, prev: prev || monthOf(today2) + "-01", assumed, who, days: Math.max(1, diffDays(today2, next)) };
}
function goalState(S, g, today2) {
  let saved = g.opening || 0;
  const cyc = payCycle(S, today2);
  let inCycle = 0;
  for (const t of vals(S, "txns")) if (t.goal === g.id && t.type === "transfer") {
    const v = t.to === g.account ? t.amount : t.account === g.account ? -t.amount : 0;
    saved += v;
    if (t.date >= cyc.prev) inCycle += v;
  }
  const left = Math.max(0, g.target - saved);
  const due = g.done || g.paused ? 0 : Math.min(left, Math.max(0, (g.monthly || 0) - Math.max(0, inCycle)));
  const months = left === 0 ? 0 : g.monthly > 0 ? Math.ceil(left / g.monthly) : null;
  const finish2 = months === null ? null : addMonths(monthOf(today2), months - (due > 0 ? 1 : 0));
  let need = null;
  if (g.by && left > 0 && g.by > today2) need = Math.ceil(left / Math.max(1, Math.round(diffDays(today2, g.by) / 30.4375)));
  return { saved, left: left, due, inCycle, months: months, finish: finish2, need, pct: g.target ? Math.min(100, Math.max(0, Math.floor(saved * 100 / g.target))) : 0, late: need !== null && (g.monthly || 0) < need };
}
var activeGoals = (S) => vals(S, "goals").filter((g) => !g.done && !g.paused);
var mainGoal = (S, today2) => activeGoals(S).filter((g) => goalState(S, g, today2).left > 0).sort((a, b) => (a.rank || 0) - (b.rank || 0))[0] || null;
var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
var niceDate = (d) => `${+d.slice(8)} ${MON[+d.slice(5, 7) - 1]}`;
var niceMonth = (ym2) => `${MON[+ym2.slice(5, 7) - 1]} ${ym2.slice(0, 4)}`;
function friendBalances(S) {
  const o = {};
  for (const t of vals(S, "txns")) for (const [a, v] of effects(t)) if (S.accounts[a]?.type === "friends") {
    const p = (t.person || "Someone").trim(), k = p.toLowerCase();
    o[k] ||= { person: p, balance: 0, last: "" };
    o[k].balance += v;
    if (t.date > o[k].last) o[k].last = t.date;
  }
  return Object.values(o).filter((x) => x.balance !== 0);
}
function dailyAverage(S, today2) {
  const first = vals(S, "txns").filter((t) => t.type === "expense" && !t.recur && t.date <= today2).map((t) => t.date).sort()[0];
  const span2 = first ? Math.min(60, diffDays(first, today2) + 1) : 0;
  if (span2 >= 7) {
    let sum = 0;
    eachSpend(S, addDays(today2, 1 - span2), today2, (_, v, t) => {
      if (!t.recur && isSpendable(S.accounts[t.account])) sum += v;
    });
    return { sum: Math.max(0, sum), span: span2, basis: `your last ${span2} days of everyday spending` };
  }
  const billCats = new Set(vals(S, "recur").filter((r) => r.type === "expense").map((r) => r.cat));
  const b = budgets(S, monthOf(today2)).filter((x) => !billCats.has(x.cat)).reduce((s, x) => s + x.amount, 0);
  return { sum: b, span: daysIn(monthOf(today2)), basis: b ? "your budgets, until there are 7 days of entries" : "no spending history yet" };
}
var SEED = {
  food: "chai tea coffee lunch dinner breakfast snack snacks food mess canteen biryani swiggy zomato juice porotta shawarma pizza burger meals water milk maggi hotel restaurant",
  travel: "auto bus cab uber ola rapido train metro petrol fuel flight ticket taxi irctc parking toll",
  outings: "movie outing trip party cinema game bowling mall",
  college: "book books pen print printing xerox lab notebook fee exam record stationery",
  phone: "recharge jio airtel vi data wifi internet",
  shopping: "shirt shoes amazon flipkart myntra dress clothes jeans",
  health: "medicine doctor pharmacy hospital gym protein haircut"
};
var words = (s) => (s || "").toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
function suggest(S, note, kind2 = "expense") {
  const w = words(note);
  if (!w.length) return null;
  const full = w.join(" "), score = {};
  for (const t of vals(S, "txns")) {
    if (t.type !== kind2 || t.parts?.length !== 1 || !t.note) continue;
    const tw = words(t.note), cat = t.parts[0].cat;
    if (S.cats[cat]?.archived) continue;
    const recent = 1 + (t.u || 0) / 1e15;
    if (tw.join(" ") === full) score[cat] = (score[cat] || 0) + 5 * recent;
    else {
      const hit = w.filter((x) => x.length > 2 && tw.includes(x)).length;
      if (hit) score[cat] = (score[cat] || 0) + hit * recent / tw.length;
    }
  }
  const corrected = vals(S, "txns").filter((t) => t.fixed && t.type === kind2 && t.parts?.length === 1 && words(t.note).join(" ") === full).sort((a, b) => b.u - a.u)[0];
  if (corrected && S.cats[corrected.parts[0].cat]) return corrected.parts[0].cat;
  const best = Object.entries(score).sort((a, b) => b[1] - a[1])[0];
  if (best) return best[0];
  if (kind2 !== "expense") return vals(S, "cats").find((c) => c.kind === kind2 && !c.archived && words(c.name).some((x) => x !== "from" && x !== "other" && x !== "income" && w.includes(x)))?.id || null;
  for (const c of vals(S, "cats")) if (c.kind === "expense" && !c.archived) {
    const n = words(c.name);
    if (w.some((x) => n.includes(x))) return c.id;
    for (const [k, list2] of Object.entries(SEED)) if (n.includes(k) && w.some((x) => list2.split(" ").includes(x))) return c.id;
  }
  return null;
}
function usual(S, type, field2) {
  const n = {};
  const list2 = vals(S, "txns").filter((t) => t.type === type).sort((a, b) => b.created - a.created).slice(0, 40);
  list2.forEach((t, i) => {
    const k = field2 === "cat" ? t.parts?.[0]?.cat : t[field2];
    if (k) n[k] = (n[k] || 0) + 1 / (1 + i / 8);
  });
  return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}
var DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
function parseQuick(S, text, today2) {
  const c = cfg(S);
  let s = " " + text.trim().replace(/\s+/g, " ") + " ";
  const take = (re) => {
    const m2 = re.exec(s);
    if (m2) s = (s.slice(0, m2.index) + " " + s.slice(m2.index + m2[0].length)).replace(/ +/g, " ");
    return m2;
  };
  const tags = [];
  for (let m2; m2 = take(/ #([\p{L}\p{N}_-]+)(?= )/u); ) tags.push(m2[1].toLowerCase());
  let date = today2, m;
  if (take(/ (yesterday|ystd)(?= )/i)) date = addDays(today2, -1);
  else if (take(/ today(?= )/i)) date = today2;
  else if ((m = take(/ (\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?(?= )/)) || (m = take(/ (\d{1,2}) (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?= )/i))) {
    const mo = /\d/.test(m[2]) ? +m[2] : MON.findIndex((x) => x.toLowerCase() === m[2].toLowerCase()) + 1;
    let y = +(m[3] || today2.slice(0, 4)), d = `${y}-${pad(mo)}-${pad(+m[1])}`;
    if (!isDate(d)) return { error: "That date does not exist." };
    if (!m[3] && d > today2) d = `${y - 1}${d.slice(4)}`;
    if (!isDate(d)) return { error: "That date does not exist." };
    date = d;
  } else if (m = take(/ (?:on |last )?(sun|mon|tue|wed|thu|fri|sat)(?:day|sday|nesday|rsday|urday)?(?= )/i)) {
    const w = DAYS.findIndex((x) => x.startsWith(m[1].toLowerCase()));
    date = addDays(today2, -((weekday(today2) - w + 7) % 7 || 7));
  }
  if (date > today2) return { error: "That date is in the future. Add it as a bill in Plan instead." };
  let label = (m = take(/ (need|want|regret)(?= )/i)) ? m[1].toLowerCase() : null;
  let account = null;
  const firstBank = vals(S, "accounts").filter((a) => !a.archived && a.type === "bank").sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99))[0]?.id;
  const accs2 = vals(S, "accounts").filter((a) => !a.archived).sort((a, b) => b.name.length - a.name.length);
  for (const a of accs2) {
    const names = [a.name, ...a.type === "card" ? ["credit card", "card", "cc"] : a.type === "cash" ? ["cash"] : a.id === firstBank ? ["gpay", "phonepe", "paytm", "upi", "bank"] : [], ...a.name.includes(" ") ? [a.name.split(" ")[0]] : []];
    for (const n of names) if (n.length > 1 && take(new RegExp(` (?:by |from |via |in |with )?${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?= )`, "i"))) {
      account = a.id;
      break;
    }
    if (account) break;
  }
  m = take(/ ([+-]?)(?:₹|rs\.?|inr)? ?(\d[\d,]*(?:\.\d+)?|\.\d+)(k)?(?: ?(?:₹|rs|rupees))?(?= )/i);
  if (!m) return { error: 'Start with an amount, like "80 chai".' };
  const amount = parseMoney(m[2] + (m[3] || ""), c.dec);
  if (!amount) return { error: "Enter an amount above zero." };
  let type = m[1] === "+" ? "income" : "expense", person = null, to = null;
  const friends = accs2.find((a) => a.type === "friends");
  if ((m = take(/ (?:lent|lend|gave)(?: to)? ([\p{L}]+)(?= )/iu))) {
    type = "transfer";
    person = m[1];
    to = friends?.id || null;
    if (friends && account === friends.id) account = null;
  } else if (take(/ refund(?:ed)?(?= )/i)) type = "refund";
  else if (take(/ (?:received|got|income)(?= )/i)) type = "income";
  const note = s.replace(/ (?:for|on|to)(?= *$)/i, "").trim().replace(/\s+/g, " ");
  account ||= type === "income" ? usual(S, "income", "account") : null;
  account ||= type === "income" ? firstBank || null : usual(S, "expense", "account");
  if (!S.accounts[account] || S.accounts[account].archived) account = accs2.filter(isSpendable).sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99))[0]?.id;
  const t = { type, date, amount, account, note, tags };
  if (label) t.label = label;
  if (type === "transfer") {
    t.to = to;
    t.person = person[0].toUpperCase() + person.slice(1);
    return { t, sure: true };
  }
  const kind2 = type === "income" ? "income" : "expense";
  const known = suggest(S, note, kind2), other = vals(S, "cats").find((x) => x.kind === kind2 && /^other/i.test(x.name) && !x.archived);
  const cat = known || (kind2 === "income" ? usual(S, "income", "cat") : null) || other?.id || vals(S, "cats").find((x) => x.kind === kind2 && !x.archived)?.id;
  t.parts = [{ cat, amount }];
  return { t, sure: !!known };
}
function streak(S, today2) {
  const days = /* @__PURE__ */ new Set([...vals(S, "txns").filter((t) => !t.recur).map((t) => t.date), ...Object.keys(S.checkins)]);
  const done2 = days.has(today2);
  let d = done2 ? today2 : addDays(today2, -1), n = 0, since = 7, first = [...days].sort()[0];
  const forgiven = [];
  while (first && d >= first) {
    if (days.has(d)) {
      n++;
      since++;
    } else if (since >= 6 && days.has(addDays(d, -1))) {
      forgiven.push(d);
      since = 0;
    } else break;
    d = addDays(d, -1);
  }
  const missed = [];
  for (let i = 1; i <= 7 && first; i++) {
    const x = addDays(today2, -i);
    if (x > first && !days.has(x)) missed.push(x);
  }
  return { count: n, done: done2, missed, forgiven };
}
function labels(S, from, to) {
  const o = { need: 0, want: 0, regret: 0, none: 0 }, regretCat = {};
  eachSpend(S, from, to, (c, v, t) => {
    o[t.label || "none"] += v;
    if (t.label === "regret") regretCat[c] = (regretCat[c] || 0) + v;
  });
  return { ...o, regretTop: Object.entries(regretCat).sort((a, b) => b[1] - a[1])[0] || null };
}
function alerts(S, today2) {
  const f = (v) => fmt(v, cfg(S)), out = [], ym2 = monthOf(today2), dom = +today2.slice(8);
  const now = spendByCat(S, ym2 + "-01", today2);
  const first = vals(S, "txns").map((t) => t.date).sort()[0] || today2;
  const months = [1, 2, 3].map((i) => addMonths(ym2, -i)).filter((m) => m >= monthOf(first));
  if (months.length) {
    const past = months.map((m) => spendByCat(S, m + "-01", `${m}-${pad(Math.min(dom, daysIn(m)))}`));
    for (const [c, v] of Object.entries(now)) {
      const avg = Math.round(past.reduce((s, p) => s + (p[c] || 0), 0) / past.length);
      if (avg > 0 && v > avg * 1.5 && v - avg >= 2e4 && S.cats[c]) out.push({ kind: "rise", cat: c, v: v - avg, text: `${S.cats[c].name} is ${f(v)} so far. By this day you usually spend about ${f(avg)}.` });
    }
  }
  const by = {};
  for (const t of vals(S, "txns")) if (t.type === "expense" && !t.recur && t.parts.length === 1) (by[t.parts[0].cat] ||= []).push(t);
  for (const [c, list2] of Object.entries(by)) {
    const old = list2.filter((t) => t.date < addDays(today2, -7)).map((t) => t.amount).sort((a, b) => a - b);
    if (old.length < 5) continue;
    const med = old[old.length >> 1];
    for (const t of list2) if (t.date >= addDays(today2, -7) && t.date <= today2 && t.amount > med * 4 && t.amount - med >= 2e4) out.push({ kind: "big", id: t.id, v: t.amount, text: `${f(t.amount)} on ${t.note || S.cats[c]?.name} is far above your usual ${f(med)} for ${S.cats[c]?.name}.` });
  }
  return out.sort((a, b) => b.v - a.v);
}
function monthReport(S, ym2, today2) {
  const f = (v) => fmt(v, cfg(S)), [a, z] = monthRange(ym2), prev = monthRange(addMonths(ym2, -1));
  const spent = totalSpent(S, a, z), income = totalIncome(S, a, z), now = spendByCat(S, a, z), before = spendByCat(S, ...prev);
  const prevSpent = totalSpent(S, ...prev), hasPrev = vals(S, "txns").some((t) => t.date >= prev[0] && t.date <= prev[1]);
  let saved = 0, drawn = 0, lent = 0;
  for (const t of vals(S, "txns")) if (t.type === "transfer" && t.date >= a && t.date <= z) {
    const A = S.accounts[t.account]?.type, B2 = S.accounts[t.to]?.type;
    if (B2 === "savings" || B2 === "invest") saved += t.amount;
    if (A === "savings") saved -= t.amount;
    if (A === "invest") {
      saved -= t.amount;
      drawn += t.amount;
    }
    if (B2 === "friends") lent += t.amount;
    if (A === "friends") lent -= t.amount;
  }
  const lab = labels(S, a, z), bud = budgets(S, ym2), wins = [], leaks = [];
  const name = (c) => S.cats[c]?.name || "Removed category";
  const cats2 = Object.entries(now).filter((x) => x[1] !== 0).sort((x, y) => y[1] - x[1]).map(([cat, v]) => ({ cat, name: name(cat), v, pct: spent > 0 ? Math.round(v * 100 / spent) : 0, diff: hasPrev ? v - (before[cat] || 0) : null }));
  for (const b of bud) if (b.left < 0) leaks.push({ w: -b.left, text: `${name(b.cat)} went ${f(-b.left)} over its ${f(b.limit)} budget.`, change: `Set a weekly limit of ${f(Math.floor(b.amount / 4 / 1e3) * 1e3 || b.amount)} for ${name(b.cat)}.` });
  if (lab.regret > 0) leaks.push({ w: lab.regret * 1.2, text: `${f(lab.regret)} went on things you marked as regret, mostly ${name(lab.regretTop[0])}.`, change: `Put every ${name(lab.regretTop[0])} purchase above ${f(2e4)} on the waiting list for 24 hours.` });
  if (drawn > 0) leaks.push({ w: drawn, text: `${f(drawn)} came out of investments to cover spending.`, change: "Decide one fixed amount you may withdraw, and only on payday." });
  if (lent > 0) leaks.push({ w: lent * 0.8, text: `${f(lent)} more was lent to friends than came back.`, change: "Collect what is owed before lending again." });
  if (hasPrev && ym2 < monthOf(today2)) {
    const up = cats2.filter((c) => c.diff >= 2e4 && !leaks.some((l) => l.text.startsWith(c.name))).sort((x, y) => y.diff - x.diff)[0];
    if (up) leaks.push({ w: up.diff * 0.7, text: `${up.name} rose by ${f(up.diff)} from the month before.`, change: `Set a budget for ${up.name} at last month's ${f(up.v - up.diff)}.` });
  }
  const small = {};
  eachSpend(S, a, z, (c, v, t) => {
    if (v > 0 && v <= 1e4 && !t.recur) {
      (small[c] ||= [0, 0])[0]++;
      small[c][1] += v;
    }
  });
  const sm = Object.entries(small).filter((x) => x[1][0] >= 10).sort((x, y) => y[1][1] - x[1][1])[0];
  if (sm) leaks.push({ w: sm[1][1] * 0.5, text: `${sm[1][0]} small ${name(sm[0])} payments added up to ${f(sm[1][1])}.`, change: `Skip one small ${name(sm[0])} buy every other day.` });
  if (saved > 0) wins.push(`You set aside ${f(saved)}.`);
  if (hasPrev && ym2 < monthOf(today2) && spent < prevSpent) wins.push(`You spent ${f(prevSpent - spent)} less than the month before.`);
  const under = bud.filter((b) => b.left >= 0 && b.spent > 0);
  if (under.length && ym2 < monthOf(today2)) wins.push(`${under.length} of ${bud.length} budgets held: ${under.map((b) => name(b.cat)).join(", ")}.`);
  const skipped = vals(S, "impulses").filter((i) => i.status === "skipped" && i.decided && localToday(new Date(i.decided)).startsWith(ym2));
  if (skipped.length) wins.push(`You waited and skipped ${f(skipped.reduce((s, i) => s + i.amount, 0))} of impulse buys.`);
  const logged = new Set(vals(S, "txns").filter((t) => t.date >= a && t.date <= z).map((t) => t.date)).size;
  if (logged) wins.push(`You logged on ${logged} days.`);
  leaks.sort((x, y) => y.w - x.w);
  const change = leaks[0]?.change || (income > 0 && saved <= 0 ? "Move a small amount to a goal on the day income arrives." : "Keep the same plan next month.");
  return { ym: ym2, income, spent, saved, drawn, net: income - spent, prevSpent: hasPrev ? prevSpent : null, cats: cats2, labels: lab, budgets: bud, wins, leaks: leaks.slice(0, 4), change, logged };
}
function trend(S, today2, n = 6) {
  return Array.from({ length: n }, (_, i) => addMonths(monthOf(today2), i - n + 1)).map((ym2) => {
    const [a, z] = monthRange(ym2), end = z > today2 ? today2 : z;
    return { ym: ym2, spent: totalSpent(S, a, z), income: totalIncome(S, a, z), worth: netWorth(S, end), labels: labels(S, a, z) };
  });
}
function favourites(S, today2, n = 4) {
  const o = {}, from = addDays(today2, -45);
  for (const t of vals(S, "txns")) {
    if (t.type !== "expense" || t.recur || !t.note || t.parts.length !== 1 || t.person || t.date < from || t.date > today2) continue;
    if (!S.accounts[t.account] || S.accounts[t.account].archived || S.cats[t.parts[0].cat]?.archived) continue;
    const k = words(t.note).join(" ") + "|" + t.amount;
    (o[k] ||= { n: 0, t }).n++;
    if (t.created > o[k].t.created) o[k].t = t;
  }
  return Object.values(o).filter((x) => x.n >= 3).sort((a, b) => b.n - a.n).slice(0, n).map((x) => x.t);
}
function findSubs(S, today2) {
  const g = {}, known = new Set(vals(S, "recur").map((r) => words(r.name).join(" "))), out = [];
  for (const t of vals(S, "txns")) if (t.type === "expense" && !t.recur && t.note && t.parts.length === 1) {
    const k = words(t.note).join(" ");
    if (!known.has(k)) (g[k] ||= []).push(t);
  }
  for (const list2 of Object.values(g)) {
    list2.sort((a, b) => a.date < b.date ? -1 : 1);
    if (list2.length < 2 || list2.length > 24) continue;
    const gaps = list2.slice(1).map((t, i) => diffDays(list2[i].date, t.date)), last = list2.at(-1), amts = list2.map((t) => t.amount);
    if (gaps.every((d) => d >= 26 && d <= 35) && Math.max(...amts) <= Math.min(...amts) * 1.15 && diffDays(last.date, today2) <= 40) out.push(last);
  }
  return out;
}
var pace = (ym2, today2) => monthOf(today2) === ym2 ? Math.round(+today2.slice(8) * 100 / daysIn(ym2)) : 100;

// ---------------------------------------------------------------- new in version 2
// All money is whole paise. Nothing below ever multiplies a rupee fraction.
const LIVE_TYPES = ["bank", "cash", "wallet", "card"];
const monthEnd = (d) => monthRange(monthOf(d))[1];

/* Money left, and what is safe per day.
   left   = what is in your spending accounts, minus what you owe on cards (or what remains of your monthly limit, if that is less)
   free   = left, minus bills due before the money runs out or renews, minus goal money not yet set aside
   perDay = free at the start of today, divided by the days it has to last */
function dayPlan(S, today) {
  const c = cfg(S), ym = monthOf(today), have = spendable(S, today), spent = totalSpent(S, ym + "-01", today);
  const capLeft = c.cap > 0 ? c.cap - spent : null, capped = capLeft !== null && capLeft < have;
  const left = capped ? capLeft : have;
  const pay = payCycle(S, today), end = capped ? monthEnd(today) : addDays(pay.next, -1), days = diffDays(today, end) + 1;
  const bills = pending(S, end, ["expense", "transfer"]).map((o) => ({ ...o, cost: capped && o.r.type !== "expense" ? 0 : -spendEffect(S, o.r) })).filter((o) => o.cost > 0 && !o.r.goal);
  const billTotal = bills.reduce((s, b) => s + b.cost, 0);
  const goalTotal = capped ? 0 : activeGoals(S).reduce((s, g) => s + goalState(S, g, today).due, 0);
  let today$ = 0;
  eachSpend(S, today, today, (_, v, t) => { if (!t.recur && isSpendable(S.accounts[t.account])) today$ += v; });
  const free = left - billTotal - goalTotal, morning = free + today$;
  const perDay = free > 0 && morning > 0 ? Math.floor(morning / days / 100) * 100 : 0;
  // the orb: how much of this month's money is still there, against how much of the month is still there
  const pool = Math.max(0, left) + Math.max(0, spent), fill = pool > 0 ? Math.max(0, left) / pool : 0;
  const dim = daysIn(ym), timeLeft = (dim - +today.slice(8) + 1) / dim;
  const health = !pool ? "idle" : left <= 0 || free < 0 || fill < 0.06 || fill < timeLeft * 0.35 ? "bad" : fill < 0.22 || fill < timeLeft * 0.75 ? "watch" : "ok";
  return { have, capLeft, capped, left, spent, bills, billTotal, goalTotal, free, days, end, next: pay.next, assumed: pay.assumed, spentToday: today$, perDay, todayLeft: perDay - today$, pool, fill, timeLeft, health };
}

// Income that is really your own savings or investments coming back does not count as earned.
const isDraw = (S, t) => t.type === "income" && !!S.cats[t.parts?.[0]?.cat]?.draw;
function drawn(S, from, to) {
  let v = 0;
  for (const t of vals(S, "txns")) if (t.date >= from && t.date <= to) {
    if (isDraw(S, t)) v += t.amount;
    else if (t.type === "transfer") {
      const a = S.accounts[t.account]?.type, b = S.accounts[t.to]?.type;
      if (a === "invest" && b !== "invest") v += t.amount;
    }
  }
  return v;
}
const earned = (S, from, to) => vals(S, "txns").reduce((s, t) => s + (t.type === "income" && t.date >= from && t.date <= to && !isDraw(S, t) ? t.amount : 0), 0);

function monthStats(S, ym, today) {
  const [a, z] = monthRange(ym), to = z > today ? today : z, prev = addMonths(ym, -1), [pa, pz] = monthRange(prev);
  const dom = +to.slice(8), pTo = z > today ? `${prev}-${pad(Math.min(dom, daysIn(prev)))}` : pz;
  const spent = totalSpent(S, a, to), income = earned(S, a, to), before = totalSpent(S, pa, pTo);
  const hasPrev = vals(S, "txns").some((t) => t.date >= pa && t.date <= pTo);
  return { spent, income, drawn: drawn(S, a, to), prev: hasPrev ? before : null, diff: hasPrev ? spent - before : null, rate: income > 0 ? Math.round((income - spent) * 100 / income) : null, partial: z > today };
}

const pctOf = (b) => b.limit > 0 ? Math.floor(Math.max(0, b.spent) * 100 / b.limit) : b.spent > 0 ? 999 : 0;
const level = (b) => { const p = pctOf(b); return b.spent > b.limit ? "over" : p >= 100 ? "full" : p >= 80 ? "near" : "ok"; };
// Budgets that crossed 80% or 100% between two states. Compares states, so edits and imports are covered too.
function crossings(before, after, ym) {
  const rank = { ok: 0, near: 1, full: 2, over: 3 }, out = [];
  for (const b of budgets(after, ym)) {
    const old = budgetState(before, b.cat, ym), was = old && old.limit === b.limit ? rank[level(old)] : 0, now = rank[level(b)];
    if (now > was && old) out.push({ ...b, level: level(b) });
  }
  return out.sort((x, y) => rank[y.level] - rank[x.level]);
}

// Month-end estimate: what is spent, plus everyday spending at your recent pace, plus bills still to come.
function projection(S, today) {
  const ym = monthOf(today), end = monthEnd(today), rest = diffDays(today, end);
  const first = vals(S, "txns").filter((t) => t.type === "expense" && !t.recur && t.date <= today).map((t) => t.date).sort()[0];
  if (!first) return null;
  const span = Math.min(28, diffDays(first, today) + 1);
  if (span < 5) return { wait: 5 - span };
  let sum = 0;
  eachSpend(S, addDays(today, 1 - span), today, (_, v, t) => { if (!t.recur) sum += v; });
  const spent = totalSpent(S, ym + "-01", today), bills = pending(S, end, ["expense"]).reduce((s, o) => s + o.r.amount, 0);
  const pace = Math.max(0, Math.round(sum * rest / span));
  return { total: spent + pace + bills, spent, pace, bills, perDay: Math.max(0, Math.round(sum / span)), span, rest };
}

// Average month per category, from up to 90 days. Used by the what-if sliders.
function monthlyByCat(S, today) {
  const first = vals(S, "txns").filter((t) => t.type === "expense" && t.date <= today).map((t) => t.date).sort()[0];
  if (!first) return { span: 0, cats: [] };
  const span = Math.min(90, diffDays(first, today) + 1), by = spendByCat(S, addDays(today, 1 - span), today);
  return { span, cats: Object.entries(by).filter(([c, v]) => v > 0 && S.cats[c]).map(([cat, v]) => ({ cat, v: Math.round(v * 365 / 12 / Math.max(span, 14) / 100) * 100 })).sort((a, b) => b.v - a.v) };
}
const cutSaving = (list, cuts) => list.reduce((s, x) => s + Math.round(x.v * (cuts[x.cat] || 0) / 100), 0);

function monthlyIncome(S, today) {
  const planned = vals(S, "recur").filter((r) => r.type === "income" && !r.paused).reduce((s, r) => s + perMonth(r), 0);
  if (planned) return planned;
  const got = [1, 2, 3].map((i) => earned(S, ...monthRange(addMonths(monthOf(today), -i)))).filter((v) => v > 0);
  if (got.length) return Math.round(got.reduce((a, b) => a + b, 0) / got.length);
  return earned(S, monthOf(today) + "-01", today);
}
// Paise per hour, and the price of something as minutes of work.
function hourly(S, today) {
  const c = cfg(S);
  return c.hourly > 0 ? c.hourly : c.workHours > 0 ? Math.floor(monthlyIncome(S, today) / c.workHours) : 0;
}
const workMinutes = (S, amount, today) => { const h = hourly(S, today); return h > 0 ? Math.round(amount * 60 / h) : null; };
const sayMinutes = (m) => m === null ? "" : m < 60 ? `${Math.max(1, m)} min` : m < 6e3 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}` : `${Math.round(m / 60).toLocaleString("en-IN")} h`;

const skippedTotal = (S, from = 0) => vals(S, "impulses").filter((i) => i.status === "skipped" && (i.decided || 0) >= from).reduce((s, i) => s + i.amount, 0);
const needOf = (S, t) => t.label === "need" ? "need" : t.label ? "want" : null;
// The need/want guess for a quick entry: what you chose last time for the same note, else the category's default.
function guessLabel(S, note, cat) {
  const k = words(note).join(" ");
  if (k) {
    const last = vals(S, "txns").filter((t) => t.label && t.type === "expense" && words(t.note).join(" ") === k).sort((a, b) => b.u - a.u)[0];
    if (last) return last.label === "need" ? "need" : "want";
  }
  return S.cats[cat]?.essential ? "need" : "want";
}

function insights(S, today) {
  const f = (v) => fmt(v, cfg(S)), ym = monthOf(today), out = [], m = monthStats(S, ym, today), n = vals(S, "txns").filter((t) => t.type === "expense").length;
  if (n < 5) return { out, need: 5 - n };
  const from = addDays(today, -29), by = {}, count = {};
  eachSpend(S, from, today, (c, v, t) => { if (needOf(S, t) !== "need" && !t.recur) { by[c] = (by[c] || 0) + v; count[c] = (count[c] || 0) + (v > 0 ? 1 : 0); } });
  const leak = Object.entries(by).filter(([c, v]) => v > 0 && S.cats[c]).sort((a, b) => b[1] - a[1])[0];
  if (leak) out.push({ k: "leak", title: `${S.cats[leak[0]].name} is your biggest leak`, text: `${f(leak[1])} on wants in the last 30 days, across ${count[leak[0]]} ${count[leak[0]] === 1 ? "purchase" : "purchases"}. Halving it saves about ${f(Math.floor(leak[1] * 6 / 1e4) * 1e4)} a year.`, cat: leak[0] });
  const p = projection(S, today), money = Math.max(cfg(S).cap || 0, 0) || m.income;
  if (p?.total) out.push({ k: "proj", title: `Heading for ${f(Math.round(p.total / 1e3) * 1e3)} by month end`, text: `${f(p.spent)} spent, about ${f(Math.round(p.perDay / 100) * 100)} a day for ${p.rest} more ${p.rest === 1 ? "day" : "days"}${p.bills ? `, plus ${f(p.bills)} in bills` : ""}.${money ? p.total > money ? ` That is ${f(p.total - money)} more than ${cfg(S).cap ? "your limit" : "you earned"}.` : ` That stays within ${cfg(S).cap ? "your limit" : "what you earned"}.` : ""}`, bad: money > 0 && p.total > money });
  for (const a of alerts(S, today).slice(0, 2)) out.push({ k: "odd", title: a.kind === "big" ? "Unusually large" : "Higher than usual", text: a.text, id: a.id, cat: a.cat });
  if (m.drawn > 0) out.push({ k: "draw", title: `${f(m.drawn)} came from savings or trading`, text: "It keeps money left looking healthy, but it is not income. It is left out of your savings rate.", bad: true });
  const lab = labels(S, ym + "-01", today), w = lab.want + lab.regret, tot = lab.need + w + Math.max(0, lab.none);
  if (tot > 0) out.push({ k: "needs", title: `${Math.round(w * 100 / tot)}% of this month went on wants`, text: `Needs ${f(lab.need)}, wants ${f(w)}${lab.none > 0 ? `, not marked ${f(lab.none)}` : ""}.` });
  return { out, need: 0 };
}

const weekSpan = (d) => { const a = weekStart(d); return [a, addDays(a, 6)]; };
function weekReport(S, today) {
  // On Sunday the week is ending, so review it. On other days review the last full week.
  const [a, z] = weekday(today) === 0 ? weekSpan(today) : weekSpan(addDays(weekStart(today), -1)), pa = addDays(a, -7), pz = addDays(a, -1);
  const spent = totalSpent(S, a, z), before = totalSpent(S, pa, pz), by = Object.entries(spendByCat(S, a, z)).filter((x) => x[1] > 0).sort((x, y) => y[1] - x[1]);
  const wants = vals(S, "txns").filter((t) => t.type === "expense" && !t.recur && t.date >= a && t.date <= z && needOf(S, t) !== "need").sort((x, y) => y.amount - x.amount);
  const days = new Set(vals(S, "txns").filter((t) => t.date >= a && t.date <= z).map((t) => t.date)), quiet = Object.keys(S.checkins).filter((d) => d >= a && d <= z && !days.has(d)).length;
  const f = (v) => fmt(v, cfg(S)), ideas = [], top = by.find(([c]) => !S.cats[c]?.essential) || by[0], round = (v) => Math.max(5e3, Math.floor(v / 5e3) * 5e3);
  if (top && S.cats[top[0]]) ideas.push(`Keep ${S.cats[top[0]].name} under ${f(round(top[1] * 0.7))}`);
  if (wants[0] && wants[0].amount >= 2e4) ideas.push(`Wait 24 hours before any want above ${f(round(wants[0].amount / 2))}`);
  const owe = friendBalances(S).filter((x) => x.balance > 0).sort((x, y) => y.balance - x.balance)[0];
  if (owe) ideas.push(`Ask ${owe.person} for the ${f(owe.balance)} they owe`);
  const g = mainGoal(S, today), due = g && goalState(S, g, today).due;
  if (due) ideas.push(`Move ${f(due)} to ${g.name}`);
  if (days.size + quiet < 6) ideas.push("Log every payment before putting the phone away");
  ideas.push("Have two no-spend days");
  return { a, z, id: a, spent, before, hasPrev: vals(S, "txns").some((t) => t.date >= pa && t.date <= pz), by, wants, logged: days.size + quiet, quiet, ideas: ideas.slice(0, 4), done: S.reviews[a], last: vals(S, "reviews").filter((r) => r.id < a && r.action).sort((x, y) => x.id < y.id ? 1 : -1)[0] };
}

function recap(S, ym, today) {
  const [a, z] = monthRange(ym), to = z > today ? today : z, m = monthStats(S, ym, today), r = monthReport(S, ym, today), f = (v) => fmt(v, cfg(S));
  const ex = vals(S, "txns").filter((t) => t.type === "expense" && t.date >= a && t.date <= to), days = diffDays(a, to) + 1;
  const spentDays = new Set(ex.map((t) => t.date)), quiet = Object.keys(S.checkins).filter((d) => d >= a && d <= to && !spentDays.has(d)).length;
  const biggest = [...ex].sort((x, y) => y.amount - x.amount)[0], wants = r.labels.want + r.labels.regret, start = Date.parse(a + "T00:00:00"), end = Date.parse(addDays(z, 1) + "T00:00:00");
  const skipped = vals(S, "impulses").filter((i) => i.status === "skipped" && i.decided >= start && i.decided < end).reduce((s, i) => s + i.amount, 0);
  const logged = new Set([...vals(S, "txns").filter((t) => t.date >= a && t.date <= to && !t.recur).map((t) => t.date), ...Object.keys(S.checkins).filter((d) => d >= a && d <= to)]).size;
  const held = r.budgets.filter((b) => b.spent <= b.limit);
  const habits = [skipped > 0 && [skipped / 1e3 + 40, `You waited, then skipped ${f(skipped)} of impulse buys.`], r.saved > 0 && [60, `You set aside ${f(r.saved)}.`], held.length && held.length === r.budgets.length && [55, `Every budget held: ${held.length} of ${held.length}.`], quiet >= 2 && [30 + quiet, `${quiet} days with no spending at all.`], logged >= 3 && [logged * 100 / days / 2, `You logged on ${logged} of ${days} days.`]].filter(Boolean).sort((x, y) => y[0] - x[0]);
  return { ym, m, r, biggest, wants, quiet, logged, days, skipped, habit: habits[0]?.[1] || null, leak: r.leaks[0] || null, top: r.cats.filter((c) => c.v > 0).slice(0, 3), change: r.change, count: ex.length };
}

// Longest run of logged or no-spend days, so old milestones stay earned.
const BADGES = [
  { id: "first", name: "First entry", text: "Log one expense", at: 1, now: (S) => vals(S, "txns").filter((t) => t.type === "expense").length },
  { id: "week", name: "Seven days", text: "Log 7 days in a row", at: 7, streak: true },
  { id: "month", name: "Thirty days", text: "Log 30 days in a row", at: 30, streak: true },
  { id: "hundred", name: "Hundred days", text: "Log 100 days in a row", at: 100, streak: true },
  { id: "quiet", name: "Quiet days", text: "Have 5 no-spend days", at: 5, now: (S, d) => { const s = new Set(vals(S, "txns").filter((t) => t.type === "expense").map((t) => t.date)); return Object.keys(S.checkins).filter((x) => x <= d && !s.has(x)).length; } },
  { id: "under", name: "Month under budget", text: "Finish a month with every budget held", at: 1, now: (S, d) => { const first = vals(S, "budgets").map((b) => b.from).sort()[0]; let n = 0; if (first) for (let m = first; m < monthOf(d); m = addMonths(m, 1)) { const b = budgets(S, m); if (b.length && vals(S, "txns").some((t) => t.type === "expense" && monthOf(t.date) === m) && b.every((x) => x.spent <= x.limit)) n++; } return n; } },
  { id: "skip", name: "Slept on it", text: "Skip 3 impulse buys after waiting", at: 3, now: (S) => vals(S, "impulses").filter((i) => i.status === "skipped").length },
  { id: "saver", name: "First goal money", text: "Put money towards a goal", at: 1, now: (S) => vals(S, "txns").some((t) => t.goal && t.type === "transfer" && S.goals[t.goal]?.account === t.to) ? 1 : 0 },
  { id: "goal", name: "Goal reached", text: "Fill a savings goal", at: 1, now: (S, d) => vals(S, "goals").filter((g) => g.target > 0 && goalState(S, g, d).left === 0).length },
  { id: "review", name: "Four reviews", text: "Finish 4 weekly reviews", at: 4, now: (S) => vals(S, "reviews").filter((r) => r.action).length },
  { id: "settled", name: "All square", text: "Have a friend's balance return to zero", at: 1, now: (S) => { const o = {}; for (const t of vals(S, "txns")) for (const [a, v] of effects(t)) if (S.accounts[a]?.type === "friends") { const k = (t.person || "").toLowerCase(); (o[k] ||= [0, 0])[0] += v; o[k][1]++; } return Object.values(o).filter((x) => x[1] > 1 && x[0] === 0).length; } },
  { id: "early", name: "Bills on time", text: "Pay 5 bills by their due date", at: 5, now: (S) => vals(S, "txns").filter((t) => t.recur && t.type === "expense" && t.date <= t.recurDate).length }
];
const badgeState = (S, today) => { const s = streak(S, today).count; return BADGES.map((b) => { const n = b.streak ? s : b.now(S, today), got = S.badges[b.id]; return { ...b, n: Math.min(b.at, n), got: got?.at || 0, due: !got && n >= b.at }; }); };
