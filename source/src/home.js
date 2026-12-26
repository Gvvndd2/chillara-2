// ---------------------------------------------------------------- first run
let oldData = null;
VIEW.welcome = () => `<div class="hello">
  <span class="orb" style="--cut:42%"><canvas aria-hidden="true"></canvas></span>
  <h1>Know what is left before you spend it</h1>
  ${oldData ? `<div class="note"><b>Your old Chillara is on this device.</b> It has ${plural(vals(oldData, "txns").length, "entry", "entries")}. Bring them over and nothing in the old app changes.<div class="btns" style="margin-top:10px"><button class="btn main" data-a="bringold">Bring in my old data</button></div></div>` : ""}
  <form data-f="welcome" class="panel">
    <div class="two">${field("In your bank now", moneyIn("bank", 0))}${field("Cash in hand", moneyIn("cash", 0))}</div>
    <div class="two">${field("You get each month", moneyIn("income", 0))}${field("Next arrives on", input("next", addMonths(monthOf(today()), 1) + "-01", 'type="date"'))}</div>
    <details><summary>I use a credit card</summary><div class="two">${field("You owe on it now", moneyIn("owed", 0))}${field("Card limit", moneyIn("limit", 0))}</div></details>
    ${errLine}<button class="btn main">Start</button>
  </form>
  <div class="btns"><button class="btn" data-a="sample">Look around with sample data</button><button class="btn" data-a="restore">Open a backup file</button></div>
  <small>${mode === "cloud" ? "Your entries are saved to this private Claude page, so your phone and laptop show the same data." : "Your entries are saved in this browser on this device and are never sent anywhere."}</small></div>`;
FORM.welcome = async (form) => {
  const d = data(form), v = {};
  for (const k of ["bank", "cash", "income", "owed", "limit"]) {
    v[k] = d[k]?.trim() ? money(d[k]) : 0;
    if (v[k] === null || v[k] < 0) return fail(form, "One of the amounts is not a number.");
  }
  if (v.income && !(isDate(d.next) && d.next >= today())) return fail(form, "Pick today or a later date for your next money.");
  const now = Date.now(), ops = baseCats(now);
  ops.push(rec("accounts", { id: "bank1", name: "Bank / UPI", type: "bank", opening: v.bank, rank: 0 }), rec("accounts", { id: "cash", name: "Cash", type: "cash", opening: v.cash, rank: 1 }));
  if (v.owed || v.limit) ops.push(rec("accounts", { id: "card", name: "Credit card", type: "card", opening: -v.owed, limit: v.limit, rank: 2 }));
  if (v.income) ops.push(rec("recur", { id: "r-home", type: "income", name: "Monthly money", amount: v.income, account: "bank1", cat: "home", freq: "monthly", every: 1, start: d.next }));
  ops.push(setting({ demo: false, started: today() }));
  await save(ops, "Ready. Log your first expense.", { undo: false });
  go("home");
};
ACT.sample = async () => {
  await commit(demo(today(), Date.now()));
  await award();
  draw();
  scrollTo(0, 0);
  toast("Sample data loaded.", { sub: "One tap on Remove clears it." });
};
// Removes only sample records. Anything you added yourself stays, with the payment method it used.
ACT.unsample = async () => {
  const ops = [], mine = vals(state, "txns").filter((t) => !t.demo), used = new Set(mine.flatMap((t) => [t.account, t.to])), usedCats = new Set(mine.flatMap((t) => (t.parts || []).map((p) => p.cat)));
  for (const t of TABLES) for (const r of vals(state, t)) if (r.demo && t !== "settings") {
    if (t === "accounts" && used.has(r.id)) { const v = { ...r, opening: 0 }; delete v.demo; ops.push({ t, id: r.id, v }); }
    else if (t === "cats" && (mine.length || usedCats.has(r.id))) { const v = { ...r }; delete v.demo; ops.push({ t, id: r.id, v }); }
    else ops.push({ t, id: r.id, v: null });
  }
  ops.push(setting({ demo: false }));
  const back = await commit(ops);
  if (!mine.length) await commit(Object.keys(state.tomb).map((id) => ({ t: "tomb", id, v: null }))).catch(() => {});
  for (const k in shown) delete shown[k];
  Orb.first = true;
  go("home");
  draw();
  toast("Sample data removed.", { undo: back });
};
ACT.bringold = () => takeOver(oldData, "old");

// ---------------------------------------------------------------- home
const TONE = { ok: "On track", idle: "Nothing logged yet", watch: "Running low", bad: "Nearly out" };
function keys(p, s) {
  const over = p.todayLeft < 0;
  return `<dl class="keys tilt">
  <button data-a="how"><span>Safe per day</span><strong>${m(p.perDay, "perday")}</strong><span>${p.free <= 0 ? "nothing spare" : over ? `${m(-p.todayLeft)} over today` : p.spentToday > 0 ? `${m(p.todayLeft)} left today` : `for ${plural(p.days, "day")}`}</span></button>
  <button data-a="go" data-to="insights-overview"><span>Spent this month</span><strong>${m(s.spent, "spent")}</strong><span>${p.spentToday > 0 ? `${m(p.spentToday)} today` : "nothing today"}</span></button>
  <button data-a="go" data-to="insights-overview"><span>Against last month</span><strong class="${s.diff > 0 ? "" : s.diff < 0 ? "plus" : ""}">${s.diff === null ? "–" : m((s.diff > 0 ? "+" : "") + f(s.diff), "diff")}</strong><span>${s.diff === null ? "no data yet" : s.diff > 0 ? "more by this day" : s.diff < 0 ? "less by this day" : "the same so far"}</span></button>
  <button data-a="rate"><span>Savings rate</span><strong>${s.rate === null ? "–" : `<span class="m" data-n="rate" style="font:inherit;color:inherit">${s.rate < -999 ? "−999" : String(s.rate).replace("-", "−")}%</span>`}</strong><span>${s.rate === null ? "log income to see it" : s.rate < 0 ? "spent more than earned" : "of income kept"}</span></button></dl>`;
}
const orbSize = (t) => { const n = t.length; return n <= 6 ? 46 : n <= 7 ? 42 : n <= 9 ? 34 : n <= 11 ? 28 : n <= 14 ? 22 : 17; };
function orb(p) {
  const t = f(p.left), days = plural(p.days, "day"), label = p.capped ? "Left of your limit" : "Money left", foot = p.left < 0 ? "you are over" : p.days === 1 ? "last day" : `${days} to go`;
  const face = (c, extra = "") => `<span class="face ${c}" ${extra}><span>${label}</span><strong class="m"${c === "dry" ? ' data-n="left"' : ' data-n="left2"'} style="--fs:${orbSize(t)}px">${t}</strong><span>${foot}</span></span>`;
  return `<button class="orb" data-a="how" data-on="${liquidOf(p.health).on}" aria-label="${label}, ${foot}. ${TONE[p.health]}. Show how this is worked out"><canvas aria-hidden="true"></canvas>${face("dry")}${face("wet", 'aria-hidden="true"')}</button>`;
}
VIEW.home = () => {
  const d = today(), p = dayPlan(state, d), ym = monthOf(d), s = monthStats(state, ym, d), st = streak(state, d), by = spendByCat(state, ym + "-01", d);
  const bud = Object.fromEntries(budgets(state, ym).map((b) => [b.cat, b])), list = cats().filter((c) => by[c.id] > 0 || bud[c.id]).sort((a, b) => (by[b.id] || 0) - (by[a.id] || 0)).slice(0, 8);
  const due = pending(state, addDays(d, 7)).slice(0, 4), fav = favourites(state, d, 3), ins = insights(state, d).out[0], recent = vals(state, "txns").sort((a, b) => a.date === b.date ? b.created - a.created : a.date < b.date ? 1 : -1).slice(0, 6);
  const wait = vals(state, "impulses").filter((i) => i.status === "waiting" && i.ready <= Date.now())[0], g = mainGoal(state, d), card = accs((a) => a.type === "card" && a.limit > 0).map((a) => ({ a, owed: -balances(state, d)[a.id] })).filter((x) => x.owed > 0)[0];
  document.documentElement.dataset.health = p.health;
  const last = addMonths(ym, -1), hasLast = +d.slice(8) <= 7 && vals(state, "txns").some((t) => t.type === "expense" && monthOf(t.date) === last);
  return `<header class="top"><h1>${longMonth(ym)}</h1><button class="streak${st.done ? "" : " off"}" data-a="streak" aria-label="${st.count} day logging streak${st.done ? "" : ", today not logged yet"}">${icon("flame")}<span class="num" data-n="streak">${st.count}</span></button>${headBtns()}</header>${demoBar()}
  <div class="home enter"><div class="orbp">${orb(p)}${keys(p, s)}${quickForm()}${fav.length ? `<div class="favs">${fav.map((t) => `<button class="chip" data-a="again" data-id="${esc(t.id)}">${esc(t.note)} ${m(t.amount)}</button>`).join("")}</div>` : ""}</div>
  <div class="stack">
  ${hasLast ? panel("", `<div class="row"><span class="t"><b>Your ${longMonth(last)} recap is ready</b><small>A one-minute look back</small></span><button class="btn main sm" data-a="recap" data-id="${last}">${icon("play")}Watch</button></div>`) : ""}
  ${wait ? panel("", `<div class="row"><span class="t"><b>Still want ${esc(wait.name)}?</b><small>The 24 hours are up</small></span><button class="btn main sm" data-a="go" data-to="plan-wait">Decide</button></div>`) : ""}
  ${panel("Where it is going", list.length ? `<div class="coins">${list.map((c) => { const b = bud[c.id], l = b ? level(b) : "", pc = b ? pctOf(b) : undefined; return `<button class="coinb" data-a="catsheet" data-id="${esc(c.id)}" aria-label="${esc(c.name)}, ${f(by[c.id] || 0)}${b ? `, ${pc}% of budget` : ""}"><span class="coin ${b ? "lim" : ""} ${l === "near" || l === "full" ? "near" : l === "over" ? "over" : ""}" data-coin="${esc(c.id)}"${b ? ` style="--p:${Math.min(100, pc)}"` : ""}>${catIcon(c.id)}</span><span>${esc(c.name)}<br><b>${m(by[c.id] || 0, "c-" + c.id)}</b></span></button>`; }).join("")}</div>` : empty("food", "No spending this month", "Type something like 80 chai above, or press the plus button."), list.length ? '<button class="link" data-a="go" data-to="plan-budgets">Budgets</button>' : "")}
  ${ins ? panel("", insightRow(ins)) : ""}
  ${card ? panel(card.a.name, `<p style="margin-bottom:10px"><b>${m(card.owed)}</b> owed of ${m(card.a.limit)}</p>${bar(card.owed * 100 / card.a.limit, card.owed > card.a.limit * 0.8 ? "near" : "")}<small style="display:block;margin-top:8px">Already taken out of money left.</small>`, `<button class="link" data-a="paycard" data-id="${esc(card.a.id)}">Pay it</button>`) : ""}</div>
  <div class="stack">
  ${due.length ? panel("Due this week", `<ul class="rows">${due.map(dueRow).join("")}</ul>`) : ""}
  ${g ? (() => { const q = goalState(state, g, d); return panel(g.name, `<p style="margin-bottom:10px"><b>${m(q.saved)}</b> of ${m(g.target)}</p>${bar(q.pct)}`, `<button class="link" data-a="fund" data-id="${esc(g.id)}">Add money</button>`); })() : ""}
  ${recent.length ? panel("Latest", `<ul class="rows">${recent.map((t) => row(t)).join("")}</ul>`, '<button class="link" data-a="go" data-to="entries">All entries</button>') : ""}</div></div>`;
};
const headBtns = () => `<button class="icb" data-a="priv" aria-pressed="${!!conf().privacy}" aria-label="${conf().privacy ? "Show amounts" : "Hide amounts"}">${icon(conf().privacy ? "hide" : "eye")}</button><button class="icb" data-a="go" data-to="prefs" aria-label="Settings">${icon("gear")}</button>`;
const demoBar = () => conf().demo ? '<div class="demo"><span>This is sample data</span><button class="btn sm" data-a="unsample">Remove it</button></div>' : "";
const quickForm = () => `<form class="quick" data-f="quick"><label class="sr" for="q">Quick add, for example 250 lunch cash</label><input id="q" name="q" autocomplete="off" autocapitalize="off" enterkeyhint="done" placeholder="250 lunch cash"><button class="btn main sm" id="qb">Add</button></form>`;
const insightRow = (i) => `<div class="insight ${i.bad ? "bad" : ""}">${icon({ leak: "warn", proj: "trend", odd: "spark", draw: "warn", needs: "split" }[i.k])}<h3 class="${/₹/.test(i.title) ? "m" : ""}">${esc(i.title)}</h3><p class="m">${esc(i.text)}</p></div>`;

ACT.priv = async () => { await commit([setting({ privacy: !conf().privacy })]); applyLook(); draw(); buzz(8); };
ACT.how = () => {
  const p = dayPlan(state, today()), b = balances(state, today()), L = (n, v, sign = "") => `<li class="row"><span class="t"><b>${esc(n)}</b></span><span class="amt">${sign}${m(v)}</span></li>`;
  sheet("How this is worked out", `<ul class="rows">${accs((a) => LIVE_TYPES.includes(a.type)).map((a) => `<li><button class="row" data-a="account" data-id="${esc(a.id)}"><span class="t"><b>${esc(a.name)}</b>${a.type === "card" ? "<small>what you owe counts against you</small>" : ""}</span><span class="amt">${m(b[a.id])}</span></button></li>`).join("")}
  ${p.capped ? L(`Monthly limit ${f(conf().cap)}, still unspent`, p.capLeft) : ""}<li class="row"><span class="t"><b>Money left</b><small>${p.capped ? "The limit is lower than your balance, so it decides" : "All of the above added up"}</small></span><span class="amt">${m(p.left)}</span></li>
  ${p.billTotal ? L(`Bills due by ${niceDate(p.end)}`, p.billTotal, "−") : ""}${p.goalTotal ? L("Goal money not set aside yet", p.goalTotal, "−") : ""}
  <li class="row"><span class="t"><b>Safe per day</b><small class="wrap">${m(Math.max(0, p.free + p.spentToday))} free this morning, over ${plural(p.days, "day")} to ${niceDate(p.end)}${p.capped ? "" : p.assumed ? ", the end of the month" : ", the day before your next income"}. Rounded down.</small></span><span class="amt">${m(p.perDay)}</span></li></ul>
  <p class="note ${{ watch: "warn", bad: "bad" }[p.health] || ""}" style="margin-top:12px"><b>${TONE[p.health]}.</b> ${Math.round(p.fill * 100)}% of the money is left, with ${Math.round(p.timeLeft * 100)}% of the month to go. Lit marks on the orb's rim are days of the month already gone. If the liquid is lower than the unlit part of the rim, money is running out faster than the month.</p>
  <div class="btns" style="margin-top:14px"><button class="btn" data-a="go" data-to="prefs">Fix a balance</button>${p.assumed && !p.capped ? '<button class="btn" data-a="bill" data-k="income">Add your monthly income</button>' : ""}</div>`);
};
ACT.rate = () => {
  const s = monthStats(state, monthOf(today()), today());
  sheet("Savings rate", s.rate === null ? `<p>No income is logged for ${longMonth(monthOf(today()))} yet. Log it when it arrives, and this shows the share you keep.</p><div class="btns" style="margin-top:14px"><button class="btn main" data-a="add" data-k="income">Log income</button></div>` : `<ul class="rows"><li class="row"><span class="t"><b>Income this month</b></span><span class="amt">${m(s.income)}</span></li><li class="row"><span class="t"><b>Spent</b></span><span class="amt">−${m(s.spent)}</span></li><li class="row"><span class="t"><b>Kept</b></span><span class="amt">${m(s.income - s.spent)}</span></li></ul>${s.drawn ? `<p class="note warn" style="margin-top:12px">${m(s.drawn)} from trading or savings is left out, because it is not new money.</p>` : ""}`);
};
ACT.streak = () => {
  const d = today(), st = streak(state, d), missed = st.missed.slice(0, 5);
  sheet(`${plural(st.count, "day")} in a row`, `<p>A day counts if you log something, or mark it as a no-spend day. One missed day a week is forgiven.</p>
  ${st.done ? '<p class="note" style="margin-top:12px">Today is counted.</p>' : `<div class="btns" style="margin-top:14px"><button class="btn main" data-a="quiet" data-id="${d}">I spent nothing today</button><button class="btn" data-a="add">Log an expense</button></div>`}
  ${missed.length ? `<h3 style="margin:20px 0 6px">Days with nothing logged</h3><ul class="rows">${missed.map((x) => `<li class="row"><span class="t"><b>${dayName(x)}</b></span><button class="btn sm" data-a="quiet" data-id="${x}">No spend</button><button class="btn sm" data-a="add" data-date="${x}">Add</button></li>`).join("")}</ul>` : ""}`);
};
ACT.quiet = async (el) => {
  const d = el.dataset.id, stay = $("#sheet").open && d !== today();
  if (!isDate(d) || d > today()) return;
  if (!stay) closeSheet();
  await save([{ t: "checkins", id: d, v: { id: d, at: Date.now() } }], `${dayName(d)} is a no-spend day.`, { sound: "saved" });
  if (stay) ACT.streak();
};

// ---------------------------------------------------------------- quick add
let lastFrom = null;
FORM.quick = async (form) => {
  const q = $("#q").value.trim();
  if (!q) return ACT.add({ dataset: {} });
  const r = parseQuick(state, q, today());
  if (r.error) return toast(r.error, { tone: "warn" });
  const t = r.t, ops = [], b = $("#qb").getBoundingClientRect(), from = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  if (t.type === "transfer" && !t.to) { ops.push(...needFriends()); t.to = "friends"; }
  if (t.type === "expense" && !t.label) t.label = guessLabel(state, t.note, t.parts[0].cat);
  const bad = checkTxn(t, withOps(ops));
  if (bad) return toast(bad, { tone: "warn" });
  const x = rec("txns", t);
  ops.push(x);
  $("#q").value = "";
  await save(ops, `${f(t.amount)} saved`, { sound: "saved", act: { a: "edit", id: x.id, text: "Edit" }, after: () => landed(t, from), info: t.parts ? `${catName(t.parts[0].cat)}, ${accName(t.account)}${t.label ? `, ${t.label}` : ""}${r.sure ? "" : ", category is a guess"}` : `${t.person} owes you` });
  if (HOVER.matches) $("#q")?.focus();
};
const landed = (t, from) => { Orb.splash(); if (t.type === "expense") fly(from, t.parts[0].cat); };
const withOps = (ops) => { const N = { ...state }; for (const o of ops) N[o.t] = { ...N[o.t], [o.id]: o.v }; return N; };
function needFriends() {
  return friendAcc() ? [] : [rec("accounts", { id: "friends", name: "Friends", type: "friends", opening: 0, rank: 8 })];
}
ACT.again = async (el) => {
  const o = state.txns[el.dataset.id], b = el.getBoundingClientRect(), t = { type: "expense", date: today(), amount: o.amount, account: o.account, note: o.note, tags: o.tags || [], parts: o.parts, label: o.label };
  const x = rec("txns", t);
  await save([x], `${f(t.amount)} ${t.note} saved`, { sound: "saved", act: { a: "edit", id: x.id, text: "Edit" }, after: () => landed(t, { x: b.x + b.width / 2, y: b.y }) });
};
