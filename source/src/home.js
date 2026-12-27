// ---------------------------------------------------------------- first run
let oldData = null;
// The browser threw the real storage away, but the quick copy of it is still here.
const lostView = () => { const l = vals(lost, "txns"), d = l.map((t) => t.date).sort().at(-1); return `<div class="hello"><h1>Your entries can be brought back</h1>
  <section class="panel"><p>This browser cleared the app's storage. A copy with <b>${plural(l.length, "entry", "entries")}</b>${d ? `, the last from ${niceDate(d)} ${d.slice(0, 4)},` : ""} is still on this device.</p><div class="btns" style="margin-top:14px"><button class="btn main" data-a="unlose">Bring them back</button><button class="btn" data-a="restore">Open a backup file instead</button><button class="btn bad" data-a="dropcopy">Start empty</button></div></section></div>`; };
ACT.unlose = async () => { const N = { ...emptyState(), ...lost }, n = vals(N, "txns").length; await replaceAll(N); applyLook(); go("home"); draw(); toast(`${plural(n, "entry", "entries")} brought back`, { sub: "Save a backup file now, in case it happens again.", act: { a: "backup", text: "Save one" }, long: true }); };
ACT.dropcopy = () => confirmSheet("Delete the copy?", "It is the last copy on this device. Without a backup file, these entries are gone for good.", "Delete it", async () => { await replaceAll(emptyState()); draw(); });
VIEW.welcome = () => lost ? lostView() : `<div class="hello">
  <span class="orb" style="--cut:42%"><canvas aria-hidden="true"></canvas></span>
  <h1>Know what is left before you spend it</h1>
  ${oldData ? `<div class="note"><b>Your old Chillara is on this device.</b> It has ${plural(vals(oldData, "txns").length, "entry", "entries")}. Bring them over and nothing in the old app changes.<div class="btns" style="margin-top:10px"><button class="btn main" data-a="bringold">Bring in my old data</button></div></div>` : ""}
  <form data-f="welcome" class="panel">
    <div class="two">${field("In your bank now", moneyIn("bank", 0))}${field("Cash in hand", moneyIn("cash", 0))}</div>
    ${field("This money must last until", input("until", monthEnd(today()), 'type="date"'), "When you expect money again. You can change it any time.")}
    <details><summary>I get a fixed amount every month</summary><div class="two">${field("How much", moneyIn("income", 0))}${field("Next arrives on", input("next", addMonths(monthOf(today()), 1) + "-01", 'type="date"'))}</div></details>
    <details><summary>I use a credit card</summary><div class="two">${field("You owe on it now", moneyIn("owed", 0))}${field("Card limit", moneyIn("limit", 0))}</div></details>
    <details id="owing"><summary>I owe someone, or someone owes me</summary>${debtRows()}</details>
    ${errLine}<button class="btn main">Start</button>
  </form>
  <div class="btns"><button class="btn" data-a="sample">Look around with sample data</button><button class="btn" data-a="restore">Open a backup file</button></div>
  <small>${mode === "cloud" ? "Your entries are saved to this private Claude page, so your phone and laptop show the same data." : "Your entries are saved in this browser on this device and are never sent anywhere."}</small></div>`;
/* What was owed before the app. That money moved long ago and today's bank balance already knows about it, so an entry here
   only says who owes whom. */
const debtRow = (i) => `<div class="debt"><div class="two">${field("Who", input(`who${i}`, "", 'autocapitalize="words" maxlength="60" placeholder="Rahul"'))}${field("How much", moneyIn(`amt${i}`, 0))}</div>${opts(`way${i}`, [["me", "I owe them"], ["they", "They owe me"]], "me", "Who owes whom", "seg quiet")}</div>`;
const debtRows = () => `<small style="display:block;margin-bottom:10px">Money from before today. Your bank and cash stay as you typed them.</small><div class="debts">${debtRow(0)}</div><button type="button" class="btn sm" data-a="moredebt">Add another person</button>`;
ACT.moredebt = (el) => { const box = $(".debts", el.parentElement), i = box.children.length; box.insertAdjacentHTML("beforeend", debtRow(i)); $(`[name=who${i}]`, box).focus(); };
function readDebts(form) {
  const list = [], n = $$(".debt", form).length;
  for (let i = 0; i < n; i++) {
    const [w, a] = ["who", "amt"].map((k) => $(`[name=${k}${i}]`, form)), who = w.value.trim(), raw = a.value.trim(), v = raw ? money(raw) : 0;
    if (!who && !raw) continue;
    if (!who) return { bad: `Who is the ${raw} with?`, el: w };
    if (!(v > 0)) return { bad: raw ? `The amount for ${who} is not a number above zero.` : `How much is it with ${who}?`, el: a };
    list.push({ who, v, way: $(`[name=way${i}]:checked`, form).value });
  }
  return { list };
}
const debtOps = (list) => {
  if (!list.length) return [];
  const fr = friendAcc()?.id || "friends", bf = beforeAcc()?.id || "before", now = Date.now();
  return [...needFriends(), ...needBefore(), ...list.map((x, i) => rec("txns", { type: "transfer", date: today(), amount: x.v, account: x.way === "me" ? fr : bf, to: x.way === "me" ? bf : fr, person: x.who, note: "", tags: [], created: now + i }))];
};
const badDebt = (form, q) => { const d = q.el.closest("details"); if (d) d.open = true; q.el.focus(); return fail(form, q.bad); };
ACT.olddebt = () => sheet("What was owed before", `<form data-f="debts">${debtRows()}${errLine}<div class="btns foot"><button class="btn main">Save</button></div></form>`);
FORM.debts = async (form) => {
  const q = readDebts(form);
  if (q.bad) return badDebt(form, q);
  if (!q.list.length) return badDebt(form, { bad: "Type a name and an amount.", el: $("[name=who0]", form) });
  closeSheet();
  await save(debtOps(q.list), q.list.length === 1 ? q.list[0].way === "me" ? `You owe ${q.list[0].who} ${f(q.list[0].v)}` : `${q.list[0].who} owes you ${f(q.list[0].v)}` : `${q.list.length} people added`, { sound: "saved", info: "Money left did not change." });
};
// Not everybody has a salary. Without a fixed monthly amount, the days are counted to the date somebody picks, and to the
// end of the month when that date has passed or none was picked.
const goodUntil = (d) => okDay(d) && d >= today(), dayAfter = (d) => d === monthEnd(today()) ? undefined : addDays(d, 1);
FORM.until = async (form) => {
  const d = data(form).until;
  if (!goodUntil(d)) return fail(form, "Pick today or a later date.");
  closeSheet();
  await save([setting({ nextIncome: dayAfter(d) })], `Counting to ${niceDate(d)}`);
};
FORM.welcome = async (form) => {
  const d = data(form), v = {};
  for (const k of ["bank", "cash", "income", "owed", "limit"]) {
    v[k] = d[k]?.trim() ? money(d[k]) : 0;
    if (v[k] === null || v[k] < 0) return fail(form, "One of the amounts is not a number.");
  }
  if (v.income && !(isDate(d.next) && d.next >= today())) return fail(form, "Pick today or a later date for your next money.");
  if (!v.income && !goodUntil(d.until)) return fail(form, "Pick today or a later date for how long this money must last.");
  const owed = readDebts(form);
  if (owed.bad) return badDebt(form, owed);
  const now = Date.now(), ops = [...baseCats(now), ...debtOps(owed.list)];
  ops.push(rec("accounts", { id: "bank1", name: "Bank / UPI", type: "bank", opening: v.bank, rank: 0 }), rec("accounts", { id: "cash", name: "Cash", type: "cash", opening: v.cash, rank: 1 }));
  if (v.owed || v.limit) ops.push(rec("accounts", { id: "card", name: "Credit card", type: "card", opening: -v.owed, limit: v.limit, rank: 2 }));
  if (v.income) ops.push(rec("recur", { id: "r-home", type: "income", name: "Monthly money", amount: v.income, account: "bank1", cat: "home", freq: "monthly", every: 1, start: d.next }));
  ops.push(setting({ demo: false, started: today(), ...(v.income ? {} : { nextIncome: dayAfter(d.until) }) }));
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
  <button data-a="go" data-to="insights-overview"><span>Against last month</span><strong class="${s.diff > 0 ? "" : s.diff < 0 ? "plus" : ""}">${s.diff === null ? "–" : m((s.diff > 0 ? "+" : "") + f(s.diff), "diff")}</strong><span>${s.diff === null ? "no data yet" : s.partial ? `${s.diff > 0 ? "more" : s.diff < 0 ? "less" : "the same"} by this day` : `${s.diff > 0 ? "more than" : s.diff < 0 ? "less than" : "same as"} last month`}</span></button>
  <button data-a="rate"><span>Savings rate</span><strong>${s.rate === null ? "–" : `<span class="m" data-n="rate" style="font:inherit;color:inherit">${s.rate < -999 ? "−999" : String(s.rate).replace("-", "−")}%</span>`}</strong><span>${s.rate === null ? "log income to see it" : s.rate < 0 ? "spent more than earned" : "of income kept"}</span></button></dl>`;
}
const orbSize = (t) => { const n = t.length; return n <= 6 ? 46 : n <= 7 ? 42 : n <= 9 ? 34 : n <= 11 ? 28 : n <= 14 ? 22 : 17; };
function orb(p) {
  const t = f(p.left), days = plural(p.days, "day"), label = p.capped ? "Left of your limit" : "Money left", foot = p.left < 0 ? "you are over" : p.days === 1 ? "last day" : `${days} to go`;
  const face = (c, extra = "") => `<span class="face ${c}" ${extra}><span>${label}</span><strong class="m"${c === "dry" ? ' data-n="left"' : ' data-n="left2"'} style="--fs:${orbSize(t)}">${t}</strong><span>${foot}</span></span>`;
  return `<button class="orb" data-a="how" data-on="${liquidOf(p.health).on}" aria-label="${label}, ${foot}. ${TONE[p.health]}. Show how this is worked out"><canvas aria-hidden="true"></canvas>${face("dry")}${face("wet", 'aria-hidden="true"')}</button>`;
}
VIEW.home = () => {
  const d = today(), p = dayPlan(state, d), ym = monthOf(d), s = monthStats(state, ym, d), st = streak(state, d), by = spendByCat(state, ym + "-01", d);
  const bud = Object.fromEntries(budgets(state, ym).map((b) => [b.cat, b])), list = cats().filter((c) => by[c.id] > 0 || bud[c.id]).sort((a, b) => (by[b.id] || 0) - (by[a.id] || 0)).slice(0, 8);
  const due = pending(state, addDays(d, 7)).slice(0, 4), fav = favourites(state, d, 3), ins = insights(state, d).out[0], recent = vals(state, "txns").sort((a, b) => byWhen(b, a)).slice(0, 6);
  const wait = vals(state, "impulses").filter((i) => i.status === "waiting" && i.ready <= Date.now())[0], g = mainGoal(state, d), card = accs((a) => a.type === "card" && a.limit > 0).map((a) => ({ a, owed: -balances(state, d)[a.id] })).filter((x) => x.owed > 0)[0];
  document.documentElement.dataset.health = p.health;
  const last = addMonths(ym, -1), hasLast = +d.slice(8) <= 7 && vals(state, "txns").some((t) => t.type === "expense" && monthOf(t.date) === last);
  return `<header class="top"><h1>${longMonth(ym)}</h1><button class="streak${st.done ? "" : " off"}" data-a="streak" aria-label="${st.count} day logging streak${st.done ? "" : ", today not logged yet"}">${icon("flame")}<span class="num" data-n="streak">${st.count}</span></button>${headBtns()}</header>${demoBar()}
  <div class="home enter"><div class="orbp">${orb(p)}${keys(p, s)}${quickForm()}${saidCard()}${fav.length ? `<div class="favs">${fav.map((t) => `<button class="chip" data-a="again" data-id="${esc(t.id)}">${esc(t.note)} ${m(t.amount)}</button>`).join("")}</div>` : ""}</div>
  <div class="stack">
  ${hasLast ? panel("", `<div class="row"><span class="t"><b>Your ${longMonth(last)} recap is ready</b><small>A one-minute look back</small></span><button class="btn main sm" data-a="recap" data-id="${last}">${icon("play")}Watch</button></div>`) : ""}
  ${wait ? panel("", `<div class="row"><span class="t"><b>Still want ${esc(wait.name)}?</b><small>The 24 hours are up</small></span><button class="btn main sm" data-a="go" data-to="plan-wait">Decide</button></div>`) : ""}
  ${panel("Where it is going", list.length ? `<div class="coins">${list.map((c) => { const b = bud[c.id], l = b ? level(b) : "", pc = b ? pctOf(b) : undefined; return `<button class="coinb" data-a="catsheet" data-id="${esc(c.id)}" aria-label="${esc(c.name)}, ${f(by[c.id] || 0)}${b ? `, ${pc}% of budget` : ""}"><span class="coin ${b ? "lim" : ""} ${l === "near" || l === "full" ? "near" : l === "over" ? "over" : ""}" data-coin="${esc(c.id)}"${b ? ` style="--p:${Math.min(100, pc)}"` : ""}>${catIcon(c.id)}</span><span>${esc(c.name)}<br><b>${m(by[c.id] || 0, "c-" + c.id)}</b></span></button>`; }).join("")}</div>` : empty("food", "No spending this month", "Type it the way you would say it: lunch 120, auto 60 and lent rahul 200."), list.length ? '<button class="link" data-a="go" data-to="plan-budgets">Budgets</button>' : "")}
  ${ins ? panel("", insightRow(ins)) : ""}
  ${card ? panel(card.a.name, `<p style="margin-bottom:10px"><b>${m(card.owed)}</b> owed of ${m(card.a.limit)}</p>${bar(card.owed * 100 / card.a.limit, card.owed > card.a.limit * 0.8 ? "near" : "")}<small style="display:block;margin-top:8px">Already taken out of money left.</small>`, `<button class="link" data-a="paycard" data-id="${esc(card.a.id)}">Pay it</button>`) : ""}</div>
  <div class="stack">
  ${due.length ? panel("Due this week", `<ul class="rows">${due.map(dueRow).join("")}</ul>`) : ""}
  ${g ? (() => { const q = goalState(state, g, d); return panel(g.name, `<p style="margin-bottom:10px"><b>${m(q.saved)}</b> of ${m(g.target)}</p>${bar(q.pct)}`, `<button class="link" data-a="fund" data-id="${esc(g.id)}">Add money</button>`); })() : ""}
  ${owePanel(p)}
  ${recent.length ? panel("Latest", `<ul class="rows">${recent.map((t) => row(t)).join("")}</ul>`, '<button class="link" data-a="go" data-to="entries">All entries</button>') : ""}</div></div>`;
};
// Old debts are not in any other number on this page, so say them here.
function owePanel(p) {
  const l = friendBalances(state), sum = (s) => l.reduce((a, x) => a + Math.max(0, x.balance * s), 0), owe = sum(-1), owed = sum(1), held = l.reduce((a, x) => a + x.aside, 0);
  if (!owe && !owed) return "";
  return panel("Money with people", `${pair([["They owe you", owed, "owed"], ["You owe", owe, "owe"]])}<small style="display:block;margin-top:8px">${owe ? held === owe ? "What you owe is kept out of safe per day." : held ? `${m(held)} of it is kept out of safe per day.` : "What you owe is not taken out of safe per day." : "Not counted until it comes back."}</small>`, '<button class="link" data-a="go" data-to="plan-friends">See who</button>');
}
const headBtns = () => `<button class="icb" data-a="priv" aria-pressed="${!!conf().privacy}" aria-label="${conf().privacy ? "Show amounts" : "Hide amounts"}">${icon(conf().privacy ? "hide" : "eye")}</button><button class="icb" data-a="go" data-to="prefs" aria-label="Settings">${icon("gear")}</button>`;
const demoBar = () => conf().demo ? '<div class="demo"><span>This is sample data</span><button class="btn sm" data-a="unsample">Remove it</button></div>' : "";
const quickForm = () => `<form class="quick" data-f="quick"><label class="sr" for="q">Type what you spent, or ask a question</label><textarea id="q" name="q" rows="1" autocomplete="off" autocapitalize="off" enterkeyhint="send" placeholder="lunch 120, auto 60, or ask me"></textarea><button class="btn main sm" id="qb" aria-label="Send">${icon("up")}</button></form>`;
const insightRow = (i) => `<div class="insight ${i.bad ? "bad" : ""}">${icon({ leak: "warn", proj: "trend", odd: "spark", draw: "warn", needs: "split" }[i.k])}<h3 class="${/₹/.test(i.title) ? "m" : ""}">${esc(i.title)}</h3><p class="m">${esc(i.text)}</p></div>`;

ACT.priv = async () => { await commit([setting({ privacy: !conf().privacy })]); applyLook(); draw(); buzz(8); };
ACT.how = () => {
  const p = dayPlan(state, today()), b = balances(state, today()), L = (n, v, sign = "") => `<li class="row"><span class="t"><b>${esc(n)}</b></span><span class="amt">${sign}${m(v)}</span></li>`;
  sheet("How this is worked out", `<ul class="rows">${accs((a) => LIVE_TYPES.includes(a.type)).map((a) => `<li><button class="row" data-a="account" data-id="${esc(a.id)}"><span class="t"><b>${esc(a.name)}</b>${a.type === "card" ? "<small>what you owe counts against you</small>" : ""}</span><span class="amt">${m(b[a.id])}</span></button></li>`).join("")}
  ${p.capped ? L(`Monthly limit ${f(conf().cap)}, still unspent`, p.capLeft) : ""}<li class="row"><span class="t"><b>Money left</b><small>${p.capped ? "The limit is lower than your balance, so it decides" : "All of the above added up"}</small></span><span class="amt">${m(p.left)}</span></li>
  ${p.billTotal ? L(`Bills due by ${niceDate(p.end)}`, p.billTotal, "−") : ""}${p.goalTotal ? L("Goal money not set aside yet", p.goalTotal, "−") : ""}${p.owedTotal ? L("Kept aside to pay people back", p.owedTotal, "−") : ""}
  <li class="row"><span class="t"><b>Safe per day</b><small class="wrap">${m(Math.max(0, p.free + p.spentToday))} free this morning, over ${plural(p.days, "day")} to ${niceDate(p.end)}${p.capped ? "" : p.fixed ? ", the day before your next income" : p.assumed ? ", the end of the month" : ", the date you picked"}. Rounded down.</small></span><span class="amt">${m(p.perDay)}</span></li>
  ${p.oldDebt ? `<li class="row"><span class="t"><b>You owe from before</b><small class="wrap">Not taken out above. Pay it back in parts, and log each part.</small></span><span class="amt">${m(p.oldDebt)}</span></li>` : ""}</ul>
  <p class="note ${{ watch: "warn", bad: "bad" }[p.health] || ""}" style="margin-top:12px"><b>${TONE[p.health]}.</b> ${Math.round(p.fill * 100)}% of the money is left, with ${Math.round(p.timeLeft * 100)}% of the month to go. Lit marks on the orb's rim are days of the month already gone. If the liquid is lower than the unlit part of the rim, money is running out faster than the month.</p>
  ${p.fixed || p.capped ? "" : `<form data-f="until" style="margin-top:16px">${field("This money must last until", input("until", p.end, 'type="date"'), "Change it when money comes in.")}${errLine}<button class="btn main">Save the date</button></form>`}
  <div class="btns" style="margin-top:14px"><button class="btn" data-a="go" data-to="prefs">Fix a balance</button></div>`);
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

// ---------------------------------------------------------------- the box: type what happened, or ask
let SAID = null;     // the last thing you said and what came of it
const catChips = (list, on, attrs) => `<div class="opts">${list.map((c) => `<button class="btn sm" data-a="aifix" data-cat="${esc(c)}" ${attrs}${c === on ? ' aria-pressed="true"' : ""}>${esc(catName(c))}</button>`).join("")}</div>`;
function saidCard() {
  if (!SAID) return "";
  const a = SAID, ids = (a.ids || []).filter((id) => state.txns[id]), un = a.unsure || {};
  const item = (id) => { const t = state.txns[id], u = un[id]; return row(t).replace("</li>", "").replace('class="swipe"', 'class="saidrow"').replace(/<i aria-hidden="true">.*?<\/i>(?=<button)/, "") + (t.date !== today() && a.logged ? `<small class="when">${dayName(t.date)}</small>` : "") + (u?.will ? `<div class="fix"><small>Will ${esc(u.will)} pay you back? I will remember.</small><div class="opts">${[["yes", "Yes"], ["maybe", "Maybe"], ["no", "No, my treat"], ["not", "Not a person"]].map(([v, x]) => `<button class="btn sm" data-a="aiwill" data-id="${esc(id)}" data-v="${v}"${v === "maybe" ? ' aria-pressed="true"' : ""}>${x}</button>`).join("")}</div></div>` : "") + (u?.list ? `<div class="fix"><small>Where does this go? I will remember.</small>${catChips(u.list, t.parts?.[0]?.cat, `data-id="${esc(id)}"`).replace("</div>", u.who ? `<button class="btn sm" data-a="aifriend" data-id="${esc(id)}">Lent to ${esc(u.who)}</button></div>` : "</div>")}</div>` : "") + "</li>"; };
  return `<section class="panel said${a.fresh ? " fresh" : ""}" id="said" aria-live="polite"><header><p class="q">${esc(a.q)}</p><button class="icb" data-a="hush" aria-label="Close this reply">${icon("x")}</button></header>
  ${a.text ? `<p class="${/\d/.test(a.text) ? "m " : ""}a">${esc(a.text)}</p>` : ""}${ids.length ? `<ul class="rows">${ids.map(item).join("")}</ul>` : ""}
  ${(a.hold || []).map((h, i) => `<div class="note"><p>Is <b class="m">${f(h.t.amount)}</b> for "${esc(h.t.note)}" something you paid for?</p><div class="btns" style="margin-top:8px"><button class="btn sm main" data-a="aihold" data-i="${i}">Yes, log it</button><button class="btn sm" data-a="hush">No</button></div></div>`).join("")}
  ${a.misses?.length ? `<p class="note warn">No price for ${a.misses.map((x) => `"${esc(x)}"`).join(", ")}. Type it with one, like ${esc(a.misses[0].split(" ").slice(-2).join(" "))} 20.</p>` : ""}
  ${a.back || a.act || a.chips ? `<div class="btns">${a.act ? `<button class="btn sm" data-a="${a.act.a}" data-id="${esc(a.act.id || "")}" data-to="${esc(a.act.to || "")}" data-v="${a.act.v || ""}" data-name="${esc(a.act.name || "")}">${esc(a.act.text)}</button>` : ""}${a.back ? `<button class="btn sm" data-a="saidundo">Undo ${ids.length > 1 ? "all" : "this"}</button>` : ""}${(a.chips || []).map((q) => `<button class="btn sm" data-a="sayit" data-q="${esc(q)}">${esc(q)}</button>`).join("")}</div>` : ""}</section>`;
}
function say(o) {
  SAID = { ...o, fresh: true };
  if (!HOVER.matches) document.activeElement?.blur();          // put the phone keyboard away so the reply is visible
  draw();
  SAID.fresh = false;
  $("#said")?.scrollIntoView({ block: "nearest", behavior: lively() ? "smooth" : "auto" });
  if (HOVER.matches) $("#q")?.focus({ preventScroll: true });
}
ACT.hush = () => { SAID = null; draw(); };
ACT.sayit = (el) => { $("#q").value = el.dataset.q; return FORM.quick(); };
ACT.saidundo = async () => { const b = SAID?.back; if (!b) return; SAID = null; await commit(b); undoOps = null; hideToast(); draw(); Orb.splash(6); sound("deleted"); toast("Undone. Nothing was kept."); };
ACT.waitfor = async (el) => { const now = Date.now(); SAID = null; await save([rec("impulses", { name: el.dataset.name, amount: +el.dataset.v, added: now, ready: now + 864e5, status: "waiting" })], `${el.dataset.name} can wait until tomorrow`, { sound: "saved" }); };
// One tap puts it right, and the next time you type that word it knows.
ACT.aifix = async (el) => {
  const t = state.txns[el.dataset.id], c = el.dataset.cat;
  if (!t?.parts) return;
  const v = { ...t, parts: [{ cat: c, amount: t.amount }], fixed: true };
  if (t.type === "expense") v.label = state.cats[c].essential ? "need" : "want";
  if (SAID?.unsure?.[t.id]) { delete SAID.unsure[t.id].list; if (!SAID.unsure[t.id].will) delete SAID.unsure[t.id]; }
  await save([{ t: "txns", id: t.id, v }], `${t.note ? `"${t.note}"` : "That"} goes in ${catName(c)}. Learned.`, { sound: "saved", undo: false });
};
// The answer is kept on the entry, so the next one for this person starts with it.
ACT.aiwill = async (el) => {
  const t = state.txns[el.dataset.id], a = el.dataset.v, who = SAID.unsure[t.id].will, v = { ...t };
  if (a === "not") { delete v.person; delete v.gave; v.note = `${t.note || ""} for ${who}`.trim(); }
  else if (a === "yes") { Object.assign(v, { type: "transfer", to: friendAcc()?.id || "friends" }); for (const k of ["parts", "label", "gave", "fixed"]) delete v[k]; }
  else v.gave = a === "no" ? "gift" : "maybe";
  delete SAID.unsure[t.id].will;
  if (!SAID.unsure[t.id].list || a === "yes") delete SAID.unsure[t.id];
  await save([...(a === "yes" ? needFriends() : []), { t: "txns", id: t.id, v }], { yes: `${who} owes you ${f(t.amount)}`, maybe: `${f(t.amount)} may come back from ${who}`, no: `Your treat for ${who}`, not: "Fixed. It is your own spending." }[a], { sound: "saved", undo: false });
};
ACT.aifriend = async (el) => {
  const t = state.txns[el.dataset.id], who = SAID.unsure[t.id].who, fr = needFriends(), v = { ...t, type: "transfer", to: friendAcc()?.id || "friends", person: who, note: "" };
  delete v.parts; delete v.label;
  delete SAID.unsure[t.id];
  await save([...fr, { t: "txns", id: t.id, v }], `${who} owes you ${f(t.amount)}`, { sound: "saved", undo: false });
};
ACT.aihold = async (el) => { const h = SAID.hold[+el.dataset.i], x = rec("txns", stampNow(h.t)); SAID = { ...SAID, text: "", hold: [], logged: true, ids: [x.id], unsure: { [x.id]: { list: h.list } } }; SAID.back = await save([x], "", { sound: "saved", after: () => landed(h.t, { x: innerWidth / 2, y: innerHeight / 2 }) }); draw(); };

FORM.quick = async () => {
  const box = $("#q"), q = box.value.trim().slice(0, 1000);
  if (!q) return ACT.add({ dataset: {} });
  const done = () => { box.value = ""; }, d = today(), cmd = command(state, q);
  if (cmd) {
    done();
    if (cmd.undo) return SAID?.back ? ACT.saidundo() : undoOps ? ACT.undo() : toast("There is nothing to undo.");
    if (cmd.drop) { const t = vals(state, "txns").sort((a, b) => b.created - a.created)[0]; SAID = null; return t ? ACT.del({ dataset: { id: t.id } }) : toast("There is nothing to delete."); }
    SAID = null;
    if (cmd.wait) return ACT.waitfor({ dataset: { name: cmd.wait, v: cmd.v } });
    if (cmd.cap) return save([setting({ cap: cmd.v })], `Monthly limit: ${f(cmd.v)}`, { sound: "saved" });
    const ym = monthOf(d), old = vals(state, "budgets").find((b) => b.cat === cmd.budget && b.from === ym);
    return save([rec("budgets", { ...old || { cat: cmd.budget, from: ym }, amount: cmd.v, zero: cmd.v === 0 })], `${catName(cmd.budget)} budget: ${f(cmd.v)} a month`, { sound: "saved" });
  }
  if (isAsking(q)) { done(); return say({ q, ...answer(state, q, d) }); }
  const r = understand(state, q, d, nowTime());
  if (r.bad) return say({ q, text: r.bad });
  if (!r.items.length && !r.quiet.length) {
    const a = answer(state, q, d);
    if (!a.lost && !(r.misses.length && guess(state, r.misses[0]).cat)) { done(); return say({ q, ...a }); }
    return say({ q, misses: r.misses.length ? r.misses : null, ...(r.misses.length ? {} : a) });
  }
  if (r.quiet.length) { done(); SAID = null; return ACT.quiet({ dataset: { id: r.quiet[0] } }); }

  const b = $("#qb").getBoundingClientRect(), from = { x: b.x + b.width / 2, y: b.y + b.height / 2 }, now = Date.now(), ops = [], unsure = {}, ids = [], hold = r.items.filter((i) => i.doubt);
  const go = r.items.filter((i) => !i.doubt);
  if (go.some((i) => i.t && [i.t.account, i.t.to].includes("friends"))) ops.push(...needFriends());
  if (go.some((i) => i.t && [i.t.account, i.t.to].includes("before"))) ops.push(...needBefore());
  go.forEach((i, n) => {
    if (i.bill) return ops.push(rec("recur", { ...i.bill, start: d }));
    const bad = checkTxn(i.t, withOps(ops));
    if (bad) { r.misses.push(i.t.note || bad); return; }
    const x = rec("txns", { ...stampNow(i.t), created: now + n });
    ops.push(x);
    ids.push(x.id);
    if (!i.sure && i.list || i.will) unsure[x.id] = { ...(!i.sure && i.list ? { list: i.list, who: i.will ? null : i.who } : {}), will: i.will };
  });
  done();
  const keep = (p) => p.catch((e) => { const now = $("#q"); if (now) now.value = q; throw e; });      // a failed save gives you your words back
  const one = ids.length === 1 && go.length === 1 && !Object.keys(unsure).length && !hold.length && !r.misses.length, t = go.find((i) => i.t)?.t;
  if (one) {
    SAID = null;
    const plainDebt = ["owe", "owed"].includes(go[0].kind), after = t.person && friendBook(withOps(ops)).find((x) => x.key === t.person.trim().toLowerCase())?.balance || 0, wasOwed = go[0].kind === "lend" && (friendBook(state).find((x) => x.key === t.person.trim().toLowerCase())?.balance || 0) < 0;
    const info = plainDebt ? `Money left did not change.${t.aside ? " Kept out of safe per day." : ""}` : wasOwed ? after < 0 ? `You still owe ${t.person} ${f(-after)}` : after > 0 ? `${t.person} now owes you ${f(after)}` : `You and ${t.person} are square` : t.gave ? `For ${t.person}, ${t.gave === "maybe" ? "may come back" : "your treat"}` : go[0].kind === "got" ? `${t.person} paid you back` : go[0].kind === "lend" ? `Given to ${t.person}` : go[0].kind === "back" ? `From ${t.person}` : t.parts ? `${catName(t.parts[0].cat)}, ${accName(t.account)}${t.label ? `, ${t.label}` : ""}${t.date === d ? "" : `, ${dayName(t.date).toLowerCase()}`}${t.time ? `, ${niceTime(t.time)}` : ""}` : `${accName(t.account)} to ${accName(t.to)}`;
    await keep(save(ops, plainDebt ? after < 0 ? `You owe ${t.person} ${f(-after)}` : after > 0 ? `${t.person} owes you ${f(after)}` : `You and ${t.person} are square` : `${f(t.amount)} saved`, { sound: "saved", act: { a: "edit", id: ids[0], text: "Edit" }, after: () => landed(t, from), info }));
    if (HOVER.matches) $("#q")?.focus();
    return;
  }
  const spent = go.filter((i) => i.t?.type === "expense").reduce((a, i) => a + i.t.amount, 0), bills = go.filter((i) => i.bill).map((i) => `${i.bill.name} is now a ${i.bill.freq} bill.`);
  let back = null;
  SAID = null;
  if (ops.length) back = await keep(save(ops, "", { sound: "saved", after: () => go.filter((i) => i.t).slice(0, 4).forEach((i, n) => setTimeout(() => landed(i.t, from), n * 70)) }));
  say({ q, logged: true, ids, unsure, hold, misses: r.misses, back, text: [ids.length > 1 ? `Logged ${ids.length}.${spent ? ` ${f(spent)} spent.` : ""}` : ids.length ? "Logged." : "", ...bills].filter(Boolean).join(" ") });
  undoOps = back;
};
const stampNow = (t) => t.time || t.date !== today() ? t : { ...t, time: nowTime() };      // no time said: today's entries get the time they were logged
const landed = (t, from) => { Orb.splash(); if (t.type === "expense") fly(from, t.parts[0].cat); };
const withOps = (ops) => { const N = { ...state }; for (const o of ops) N[o.t] = { ...N[o.t], [o.id]: o.v }; return N; };
function needFriends() {
  return friendAcc() ? [] : [rec("accounts", { id: "friends", name: "Friends", type: "friends", opening: 0, rank: 8 })];
}
function needBefore() {
  return beforeAcc() ? [] : [rec("accounts", { id: "before", name: "From before", type: "before", opening: 0, rank: 9 })];
}
ACT.again = async (el) => {
  const o = state.txns[el.dataset.id], b = el.getBoundingClientRect(), t = { type: "expense", date: today(), time: nowTime(), amount: o.amount, account: o.account, note: o.note, tags: o.tags || [], parts: o.parts, label: o.label };
  const x = rec("txns", t);
  await save([x], `${f(t.amount)} ${t.note} saved`, { sound: "saved", act: { a: "edit", id: x.id, text: "Edit" }, after: () => landed(t, { x: b.x + b.width / 2, y: b.y }) });
};
