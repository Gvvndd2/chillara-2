const PLAN = [["budgets", "Budgets"], ["bills", "Bills"], ["goals", "Goals"], ["wait", "Wait list"], ["friends", "People"]];
const planPage = (k, body) => `<header class="top"><h1>Plan</h1>${headBtns()}</header>${demoBar()}${tabs("plan", PLAN, k)}<div class="stack enter">${body}</div>`;

// ---------------------------------------------------------------- budgets
const LEVEL = { near: "near", full: "near", over: "over", ok: "" };
function budgetLine(b, tap) {
  const l = level(b), p = pctOf(b), text = l === "over" ? `${m(b.spent - b.limit)} over` : l === "full" ? "all used" : l === "near" ? `${p}% used` : `${m(b.left)} left`;
  const inner = `<span><b>${esc(catName(b.cat))}</b><span class="tag ${LEVEL[l]}">${text}</span></span>${bar(b.limit > 0 ? p : b.spent > 0 ? 100 : 0, LEVEL[l], pace(monthOf(today()), today()))}<small>${m(b.spent)} of ${m(b.limit)}${b.carry ? `, with ${m(b.carry)} carried over` : ""}${b.amount === 0 && !b.carry ? ", a no-spend category" : ""}</small>`;
  return tap ? `<li><button class="budget" data-a="budget" data-id="${esc(b.cat)}">${inner}</button></li>` : `<div class="budget">${inner}</div>`;
}
VIEW["plan-budgets"] = () => {
  const d = today(), ym = monthOf(d), b = budgets(state, ym).sort((x, y) => pctOf(y) - pctOf(x)), spent = spendByCat(state, ym + "-01", d), rest = cats().filter((c) => c.id !== "unrecorded" && !b.some((x) => x.cat === c.id)), cap = conf().cap, tot = totalSpent(state, ym + "-01", d);
  return planPage("budgets", `<div class="two-up">${panel("Category budgets", b.length ? `<ul class="rows grow">${b.map((x) => budgetLine(x, true)).join("")}</ul><small>The dark mark is where today falls in the month.</small>` : empty("plan", "No budgets yet", "Pick the one category you worry about most and set a number for it."))}
  <div class="stack">${panel("Whole month", cap ? `<p style="margin-bottom:10px"><b>${m(tot)}</b> of ${m(cap)}</p>${bar(tot * 100 / cap, tot > cap ? "over" : tot > cap * 0.8 ? "near" : "", pace(ym, d))}` : `<p class="dim">Set one limit for everything, and money left will never show more than it allows.</p>`, `<button class="link" data-a="cap">${cap ? "Change" : "Set a limit"}</button>`)}
  ${rest.length ? panel("Without a budget", `<ul class="rows">${rest.map((c) => `<li><button class="row" data-a="budget" data-id="${esc(c.id)}">${coin(c.id)}<span class="t"><b>${esc(c.name)}</b><small>${spent[c.id] ? `${m(spent[c.id])} this month` : "nothing this month"}</small></span><span class="link">Set</span></button></li>`).join("")}</ul>`) : ""}</div></div>`);
};
ACT.budget = (el) => {
  const c = state.cats[el.dataset.id], ym = monthOf(today()), b = budgetRec(state, c.id, ym), on = b && (b.amount || b.zero), past = [1, 2, 3].map((i) => spendByCat(state, ...monthRange(addMonths(ym, -i)))[c.id] || 0).filter((v) => v > 0), avg = past.length ? Math.round(past.reduce((x, y) => x + y, 0) / past.length / 1e4) * 1e4 : 0;
  sheet(`${c.name} budget`, `<form data-f="budget" data-id="${esc(c.id)}">${field("For each month", input("amount", on ? plain(b.amount) : "", 'inputmode="decimal" placeholder="No budget" autofocus'), avg ? `You usually spend about ${f(avg)}. Type 0 for a no-spend category.` : "Leave empty for no budget. Type 0 for a no-spend category.")}${check("rollover", "Carry over to next month", b?.rollover, "Unused money is added, overspending is taken off")}${errLine}<div class="btns foot"><button class="btn main">Save budget</button></div></form><small>The change starts this month. Earlier months keep their old budget.</small>`);
};
FORM.budget = async (form) => {
  const d = data(form), c = state.cats[form.dataset.id], ym = monthOf(today()), blank = !d.amount.trim(), v = blank ? 0 : money(d.amount);
  if (v === null || v < 0) return fail(form, "That is not an amount.");
  const old = vals(state, "budgets").find((b) => b.cat === c.id && b.from === ym);
  closeSheet();
  await save([rec("budgets", { ...old || { cat: c.id, from: ym }, amount: v, zero: !blank && v === 0, rollover: !!d.rollover })], blank ? `${c.name} has no budget now` : `${c.name}: ${f(v)} a month`);
};
ACT.cap = () => sheet("Limit for the whole month", `<form data-f="cap">${field("Spend at most", moneyIn("cap", conf().cap, "autofocus"), "Everything counts, bills included. Leave empty for no limit.")}${errLine}<div class="btns foot"><button class="btn main">Save limit</button></div></form>`);
FORM.cap = async (form) => {
  const v = form.cap.value.trim() ? money(form.cap.value) : 0;
  if (v === null || v < 0) return fail(form, "That is not an amount.");
  closeSheet();
  await save([setting({ cap: v })], v ? `Monthly limit: ${f(v)}` : "Monthly limit removed");
};

// ---------------------------------------------------------------- bills and income
const FREQ = [["monthly", "month"], ["weekly", "week"], ["yearly", "year"], ["daily", "day"]];
const often = (r) => { const n = r.every || 1, w = Object.fromEntries(FREQ)[r.freq]; return n === 1 ? `every ${w}` : `every ${n} ${w}s`; };
const nextOf = (r) => occurrences(r, today(), addDays(today(), 1500))[0];
const perYear = (r) => { const e = Math.max(1, r.every || 1); return Math.round(r.amount * { daily: 365, weekly: 365 / 7, monthly: 12, yearly: 1 }[r.freq] / e); };
const dueRow = (o) => { const n = diffDays(today(), o.date), inc = o.r.type === "income"; return `<li class="row due">${o.r.cat ? coin(o.r.cat, n < 0 && !inc ? "over" : "") : icoin("move")}<span class="t"><b>${esc(o.r.name)}</b><small>${inc ? n < 0 ? "expected" : "arrives" : n < 0 ? "was due" : "due"} ${dayName(o.date).replace(/^(To|Yes)/, (x) => x.toLowerCase())}, ${m(o.r.amount)}</small></span><button class="btn sm" data-a="paid" data-id="${esc(o.r.id)}" data-date="${o.date}">${inc ? "Arrived" : "Paid"}</button><button class="icb" data-a="skipbill" data-id="${esc(o.r.id)}" data-date="${o.date}" aria-label="Skip ${esc(o.r.name)} this time">${icon("x")}</button></li>`; };
VIEW["plan-bills"] = () => {
  const d = today(), all = vals(state, "recur").sort((a, b) => (nextOf(a) || "9") < (nextOf(b) || "9") ? -1 : 1), due = pending(state, addDays(d, 14)), subs = findSubs(state, d), on = all.filter((r) => r.type === "expense" && !r.paused), yr = on.reduce((s, r) => s + perYear(r), 0), sub = on.filter((r) => r.sub).reduce((s, r) => s + perYear(r), 0);
  const line = (r) => `<li><button class="row" data-a="bill" data-id="${esc(r.id)}">${r.cat ? coin(r.cat) : icoin("move")}<span class="t"><b>${esc(r.name)}</b><small>${r.paused ? "paused" : `${often(r)}${nextOf(r) ? `, next ${niceDate(nextOf(r))}` : ", ended"}`}${r.auto ? ", logs itself" : ""}</small></span><span class="amt ${r.type === "income" ? "plus" : ""}">${m(r.amount)}${r.type === "expense" && !r.paused ? `<small>${m(perYear(r))} a year</small>` : ""}</span></button></li>`;
  const group = (t, k, none) => { const l = all.filter((r) => r.type === k); return panel(t, l.length ? `<ul class="rows">${l.map(line).join("")}</ul>` : `<p class="dim">${none}</p>`, `<button class="link" data-a="bill" data-k="${k}">Add</button>`); };
  return planPage("bills", `${yr ? `<div class="panel two"><div><span class="dim">Bills cost you each year</span><p class="big">${m(yr, "yr")}</p></div><div><span class="dim">of which subscriptions</span><p class="big">${m(sub, "yrs")}</p></div></div>` : ""}
  ${due.length ? panel("Due in the next 14 days", `<ul class="rows">${due.map(dueRow).join("")}</ul>`) : ""}
  ${subs.map((t) => `<div class="note warn"><div class="row"><span class="t"><b>${esc(t.note)} looks like a subscription</b><small class="wrap">${m(t.amount)} about once a month</small></span><button class="btn sm" data-a="foundsub" data-id="${esc(t.id)}">Track it</button></div></div>`).join("")}
  <div class="two-up">${all.some((r) => r.type === "expense") ? group("Bills and subscriptions", "expense", "") : panel("Bills and subscriptions", empty("repeat", "Nothing repeating yet", "Add your recharge, streaming or rent. You will see due dates and what each one costs a year.", '<button class="btn main" data-a="bill" data-k="expense">Add a bill</button>'))}
  <div class="stack">${group("Income", "income", "Only for a fixed amount that comes regularly. If yours does not, tap Money left on Home and pick a date.")}${group("Regular transfers", "transfer", "For example a card bill or money you always send to savings.")}</div></div>`);
};
ACT.foundsub = async (el) => {
  const t = state.txns[el.dataset.id];
  await save([rec("recur", { type: "expense", name: t.note, amount: t.amount, account: t.account, cat: t.parts[0].cat, freq: "monthly", every: 1, sub: true, start: occurrences({ freq: "monthly", start: t.date }, addDays(t.date, 1), addDays(t.date, 40))[0] })], `${t.note} is tracked now`);
};
ACT.paid = async (el) => {
  const r = state.recur[el.dataset.id], b = el.getBoundingClientRect(), t = recurTxn(r, el.dataset.date, `auto-${r.id}-${el.dataset.date}`, Date.now(), today());      // one id per due date, so it can never be paid twice
  if (handled(state).has(r.id + "|" + el.dataset.date)) return;
  if (t.date === today()) t.time = nowTime();
  const bad = checkTxn(t, state);
  if (bad) return toast(bad, { tone: "warn" });
  await save([{ t: "txns", id: t.id, v: t }], `${r.name}: ${f(r.amount)} logged`, { sound: "saved", act: { a: "edit", id: t.id, text: "Edit" }, after: () => { Orb.splash(); if (r.type === "expense") fly({ x: b.x + b.width / 2, y: b.y + 20 }, r.cat); } });
};
ACT.skipbill = async (el) => { const r = state.recur[el.dataset.id]; if (r.skipped?.includes(el.dataset.date)) return; await save([{ t: "recur", id: r.id, v: { ...r, skipped: [...r.skipped || [], el.dataset.date] } }], `${r.name} skipped for ${niceDate(el.dataset.date)}`); };
ACT.bill = (el) => {
  const r = el.dataset.id ? state.recur[el.dataset.id] : { type: el.dataset.k || "expense" }, inc = r.type === "income", tr = r.type === "transfer", acc = r.account || startAcc("expense"), own = (a) => a.type !== "friends";
  sheet(r.id ? r.name : inc ? "New regular income" : tr ? "New regular transfer" : "New bill", `<form data-f="bill" data-id="${esc(r.id || "")}" data-k="${esc(r.type)}">${field("Name", input("name", r.name || "", `autocapitalize="sentences" maxlength="60" ${r.id ? "" : "autofocus"}`))}
  <div class="two">${field("Amount", moneyIn("amount", r.amount))}${field(r.id ? "First date" : inc ? "Next date" : "Next due", input("start", r.start || today(), 'type="date"'))}</div>
  <div class="two">${field("Repeats every", input("every", r.every || 1, 'type="number" min="1" max="60" inputmode="numeric"'))}${field("Period", select("freq", FREQ.map(([v, t]) => [v, t + "s"]), r.freq || "monthly"))}</div>
  ${tr ? `<div class="two">${field("From", select("account", accOpts(own, acc), acc))}${field("To", select("to", accOpts(own, r.to), r.to || accs((a) => own(a) && a.id !== acc)[0]?.id))}</div>` : `${opts("account", accOpts(isSpendable, acc), acc, inc ? "Into" : "Paid with")}${catPick(inc ? "income" : "expense", r.cat || cats(inc ? "income" : "expense")[0]?.id)}`}
  ${inc || tr ? "" : check("sub", "This is a subscription", r.sub ?? false)}${check("auto", "Log it by itself on the day", r.auto, "Leave off if the date or amount changes")}
  ${field("Ends on (optional)", input("end", r.end || "", 'type="date"'))}${errLine}<div class="btns foot"><button class="btn main">Save</button>${r.id ? `<button type="button" class="btn" data-a="pause" data-id="${esc(r.id)}">${r.paused ? "Resume" : "Pause"}</button><button type="button" class="btn bad" data-a="delbill" data-id="${esc(r.id)}">Delete</button>` : ""}</div></form>`);
};
FORM.bill = async (form) => {
  const d = data(form), old = state.recur[form.dataset.id], k = form.dataset.k, amount = money(d.amount), every = Number(d.every);
  if (!d.name.trim()) return fail(form, "Give it a name.");
  if (!(amount > 0)) return fail(form, "Enter an amount above zero.");
  if (!okDay(d.start)) return fail(form, "Pick a date.");
  if (!Number.isInteger(every) || every < 1 || every > 60) return fail(form, "Repeats every must be a whole number from 1 to 60.");
  if (d.end && d.end < d.start) return fail(form, "The end date is before the first date.");
  if (k === "transfer" && d.to === d.account) return fail(form, "The two must be different.");
  if (k !== "transfer" && !d.cat) return fail(form, "Choose a category.");
  const r = { ...old || {}, type: k, name: d.name.trim(), amount, account: d.account, freq: d.freq, every, start: d.start, auto: !!d.auto, end: d.end || undefined, sub: !!d.sub };
  if (k === "transfer") r.to = d.to; else r.cat = d.cat;
  if (old && (old.start !== r.start || old.freq !== r.freq || (old.every || 1) !== every)) r.skipped = [...old.skipped || [], ...alreadyDone(state, old, r, today())];
  closeSheet();
  await save([rec("recur", r)], `${r.name} saved`);
  await autoLog();
};
ACT.pause = async (el) => {
  const r = state.recur[el.dataset.id], v = { ...r, paused: !r.paused };
  // On resume, dates that passed while it was paused are skipped, not billed.
  if (r.paused) v.skipped = [...r.skipped || [], ...pending({ ...state, recur: { [r.id]: v } }, addDays(today(), -1)).map((o) => o.date)];
  closeSheet();
  await save([{ t: "recur", id: r.id, v }], r.paused ? `${r.name} is active again` : `${r.name} is paused`);
};
ACT.delbill = async (el) => { const r = state.recur[el.dataset.id]; closeSheet(); await save([{ t: "recur", id: r.id, v: null }], `${r.name} deleted. Past entries stay`, { sound: "deleted" }); };
async function autoLog() {
  const ops = pending(state, today()).filter((o) => o.r.auto).map((o) => { const id = `auto-${o.r.id}-${o.date}`; return { t: "txns", id, v: recurTxn(o.r, o.date, id, Date.now()) }; }).filter((o) => !checkTxn(o.v, state) && !state.tomb["txns:" + o.id]);
  if (ops.length) await save(ops, `${plural(ops.length, "bill or income", "bills or income")} logged by itself`);
}

// ---------------------------------------------------------------- goals
VIEW["plan-goals"] = () => {
  const l = vals(state, "goals").sort((a, b) => (a.rank || 0) - (b.rank || 0)), d = today();
  return planPage("goals", (l.length ? `<div class="two-up">${l.map((g) => {
    const q = goalState(state, g, d), full = q.left === 0;
    const say = full ? "Reached. Well done." : g.paused ? "Paused, so nothing is set aside." : `${g.by && g.by > d ? `Needs <b>${m(q.need)} a month</b> to be ready by ${niceDate(g.by)} ${g.by.slice(0, 4)}.` : g.by ? "The date has passed. Pick a new one." : ""} ${g.monthly ? `At ${m(g.monthly)} a month you get there in ${longMonth(q.finish)}.` : g.by ? "" : "Set a date or a monthly amount to see a plan."}`;
    return panel(g.name, `<p class="big" style="margin-bottom:4px">${m(q.saved, "g-" + g.id)}</p><p class="dim" style="margin-bottom:12px">of ${m(g.target)}, ${q.pct}% there</p><div class="grow">${bar(q.pct, full ? "" : q.late ? "near" : "")}</div><p style="margin-top:12px">${say}</p><div class="btns" style="margin-top:14px"><button class="btn main sm" data-a="fund" data-id="${esc(g.id)}">Add money</button><button class="btn sm" data-a="fund" data-id="${esc(g.id)}" data-k="out">Take out</button></div>`, `<button class="link" data-a="goal" data-id="${esc(g.id)}">Edit</button>`);
  }).join("")}</div><div class="btns"><button class="btn" data-a="goal">New goal</button></div>` : panel("", empty("plan", "Save for something", "A small emergency fund is a good first goal. It stops a bad week from turning into borrowing.", '<button class="btn main" data-a="goal">Set a goal</button>'))));
};
ACT.goal = (el) => {
  const g = state.goals[el.dataset.id] || {};
  sheet(g.id ? "Edit goal" : "New goal", `<form data-f="goal" data-l="goal" data-id="${esc(g.id || "")}">${field("What for", input("name", g.name || "", `autocapitalize="sentences" maxlength="60" ${g.id ? "" : "autofocus"}`))}<div class="two">${field("Target", moneyIn("target", g.target))}${field("Ready by (optional)", input("by", g.by || "", `type="date" min="${today()}"`))}</div>
  ${field("Save each month", moneyIn("monthly", g.monthly), "This much is kept out of safe per day until you set it aside")}<p class="note" id="gneed" hidden></p>${g.id ? check("paused", "Pause this goal", g.paused) : field("Already saved", moneyIn("opening", 0))}${errLine}<div class="btns foot"><button class="btn main">Save goal</button>${g.id ? `<button type="button" class="btn bad" data-a="delgoal" data-id="${esc(g.id)}">Delete</button>` : ""}</div></form>`);
  LIVE.goal($("#sheet form"));
};
LIVE.goal = (form) => {
  const t = money(form.target.value), old = state.goals[form.dataset.id], have = old ? goalState(state, old, today()).saved : money(form.opening?.value || "0") || 0, el = $("#gneed"), ok = t > have && isDate(form.by.value) && form.by.value > today();
  el.hidden = !ok;
  if (ok) { const need = Math.ceil((t - have) / Math.max(1, Math.round(diffDays(today(), form.by.value) / 30.4375))); el.innerHTML = `You need ${m(need)} a month. <button type="button" class="link" data-a="useneed" data-v="${amountIn(need)}">Use this</button>`; }
};
ACT.useneed = (el) => { $("#i-monthly").value = el.dataset.v; };
FORM.goal = async (form) => {
  const d = data(form), old = state.goals[form.dataset.id], target = money(d.target), monthly = d.monthly.trim() ? money(d.monthly) : 0, opening = d.opening?.trim() ? money(d.opening) : 0;
  if (!d.name.trim()) return fail(form, "Give the goal a name.");
  if (!(target > 0)) return fail(form, "Enter a target above zero.");
  if (monthly === null || monthly < 0 || opening === null || opening < 0) return fail(form, "One of the amounts is not a number.");
  if (d.by && !okDay(d.by)) return fail(form, "Pick a valid date.");
  const ops = [];
  let account = old?.account || accs((a) => a.type === "savings")[0]?.id;
  if (!account) { account = "savings"; ops.push(rec("accounts", { id: account, name: "Savings", type: "savings", opening: 0, rank: 9 })); }
  ops.push(rec("goals", { opening, rank: vals(state, "goals").length, ...old || {}, name: d.name.trim(), target, monthly, by: d.by || undefined, account, paused: !!d.paused }));
  closeSheet();
  await save(ops, `${d.name.trim()} saved`);
};
ACT.delgoal = async (el) => { const g = state.goals[el.dataset.id]; closeSheet(); await save([{ t: "goals", id: g.id, v: null }], `${g.name} deleted. The money stays in savings`, { sound: "deleted" }); };
ACT.fund = (el) => {
  const g = state.goals[el.dataset.id], out = el.dataset.k === "out", q = goalState(state, g, today()), acc = startAcc("expense");
  sheet(out ? `Take from ${g.name}` : `Add to ${g.name}`, `<form data-f="fund" data-id="${esc(g.id)}" data-k="${out ? "out" : "in"}"><label class="amount"><span aria-hidden="true">₹</span><span class="sr">Amount</span><input name="amount" id="i-amount" inputmode="decimal" placeholder="0" autocomplete="off" value="${out ? "" : amountIn(q.due)}" autofocus></label>${opts("account", accOpts(isSpendable, acc), acc, out ? "Back into" : "From")}<small>${out ? `${m(q.saved)} is in this goal.` : "It leaves money left and stays yours. Move it in your real bank too, so you are not tempted."}</small>${errLine}<div class="btns foot"><button class="btn main">${out ? "Take out" : "Add money"}</button></div></form>`);
};
FORM.fund = async (form) => {
  const d = data(form), g = state.goals[form.dataset.id], v = money(d.amount), out = form.dataset.k === "out";
  if (!(v > 0)) return fail(form, "Enter an amount above zero.");
  if (out && v > goalState(state, g, today()).saved) return fail(form, "There is not that much in this goal.");
  const t = { type: "transfer", date: today(), time: nowTime(), amount: v, account: out ? g.account : d.account, to: out ? d.account : g.account, goal: g.id, note: g.name, tags: [] }, bad = checkTxn(t, state);
  if (bad) return fail(form, bad);
  closeSheet();
  await save([rec("txns", t)], out ? `${f(v)} taken from ${g.name}` : `${f(v)} set aside for ${g.name}`, { sound: "saved", after: () => Orb.splash(8) });
};

// ---------------------------------------------------------------- 24-hour wait list
const leftOf = (i) => { const h = (i.ready - Date.now()) / 36e5; return h <= 0 ? "ready to decide" : h < 1 ? `${Math.ceil(h * 60)} min to go` : `${Math.ceil(h)} hours to go`; };
VIEW["plan-wait"] = () => {
  const l = vals(state, "impulses").sort((a, b) => a.ready - b.ready), on = l.filter((i) => i.status === "waiting"), done = l.filter((i) => i.status !== "waiting").sort((a, b) => b.decided - a.decided), saved = skippedTotal(state);
  return planPage("wait", `<div class="two-up"><div class="stack">${panel("Thinking of buying something?", `<form data-f="wait" data-l="wait" class="stack">${field("What is it", input("name", "", 'autocapitalize="sentences" maxlength="60"'))}${field("Price", moneyIn("amount", 0))}<p class="note" id="price" hidden></p>${errLine}<button class="btn main">Wait 24 hours</button></form>`)}
  ${on.length ? panel("Waiting", `<ul class="rows">${on.map((i) => `<li style="padding:12px 0"><div class="row" style="padding:0 0 8px;min-height:0">${icoin("clock")}<span class="t"><b>${esc(i.name)}</b><small>${leftOf(i)}${conf().hoursOn && workMinutes(state, i.amount, today()) ? `, ${sayMinutes(workMinutes(state, i.amount, today()))} of work` : ""}</small></span><span class="amt">${m(i.amount)}</span></div><div class="btns"><button class="btn sm ${i.ready <= Date.now() ? "main" : ""}" data-a="skipit" data-id="${esc(i.id)}">Skip it</button><button class="btn sm" data-a="buyit" data-id="${esc(i.id)}"${i.ready > Date.now() ? " disabled" : ""}>Buy it</button><button class="link" data-a="dropit" data-id="${esc(i.id)}">Remove</button></div></li>`).join("")}</ul>`) : ""}</div>
  <div class="stack"><section class="panel"><span class="dim">Saved by skipping</span><p class="big">${m(saved, "skipped")}</p><p class="dim">${done.length ? `${done.filter((i) => i.status === "skipped").length} skipped, ${done.filter((i) => i.status === "bought").length} bought after waiting` : "Each thing you skip adds its price here."}</p></section>
  ${done.length ? panel("Decided", `<ul class="rows">${done.slice(0, 20).map((i) => `<li class="row"><span class="t"><b>${esc(i.name)}</b><small>${i.status === "skipped" ? "skipped" : "bought"} ${niceDate(localToday(new Date(i.decided)))}</small></span><span class="amt ${i.status === "skipped" ? "plus" : ""}">${m(i.amount)}</span></li>`).join("")}</ul>`) : ""}</div></div>`);
};
LIVE.wait = (form) => {
  const v = money(form.amount.value), el = $("#price"), d = today();
  el.hidden = !(v > 0);
  if (!(v > 0)) return;
  const p = dayPlan(state, d), g = mainGoal(state, d), h = conf().hoursOn && sayMinutes(workMinutes(state, v, d)), after = Math.max(0, Math.floor((p.free + p.spentToday - v) / p.days / 100) * 100);
  el.innerHTML = [`Safe per day would go from ${m(p.perDay)} to <b>${m(after)}</b>.`, v > p.free ? "You cannot cover it from money left." : "", h ? `It costs ${h} of your work.` : "", g?.monthly ? `It equals ${plural(Math.ceil(v * 30 / g.monthly), "day")} of saving for ${esc(g.name)}.` : ""].filter(Boolean).join(" ");
};
FORM.wait = async (form) => {
  const d = data(form), v = money(d.amount), now = Date.now();
  if (!d.name.trim()) return fail(form, "What is it?");
  if (!(v > 0)) return fail(form, "Enter the price.");
  await save([rec("impulses", { name: d.name.trim(), amount: v, added: now, ready: now + 864e5, status: "waiting" })], `${d.name.trim()} can wait until tomorrow`, { sound: "saved" });
};
ACT.skipit = async (el) => { const i = state.impulses[el.dataset.id]; await save([{ t: "impulses", id: i.id, v: { ...i, status: "skipped", decided: Date.now() } }], `${f(i.amount)} kept`, { sound: "saved" }); };
ACT.dropit = async (el) => { const i = state.impulses[el.dataset.id]; await save([{ t: "impulses", id: i.id, v: null }], `${i.name} removed`, { sound: "deleted" }); };
ACT.buyit = (el) => { const i = state.impulses[el.dataset.id]; openEntry({ wait: i.id, mode: "expense", amount: amountIn(i.amount), note: i.name, date: today(), cat: suggest(state, i.name) || cats()[0].id, picked: false, account: startAcc("expense"), label: "want", labelSet: true, person: "", dir: "to", to: "" }); };

// ---------------------------------------------------------------- people
const palOpen = new Map();                          // which names are expanded, and whether all their entries show
const PAL_ROWS = 10;
const palState = (v) => v > 0 ? `owes you ${m(v)}` : v < 0 ? `you owe ${m(-v)}` : "all square";
const person = (k) => ({ loan: friendBook(state).find((x) => x.key === k), gave: gaveBook(state).find((x) => x.key === k) });
function palWhat({ t, v, was }, who) {
  if (t.gave) return "You let it go";
  if (onlyOwed(state, t)) return v > 0 ? "Owed to you, from before" : t.aside ? "You have to pay" : "You owed, from before";
  if (t.type === "expense") return `${who} paid for you`;
  if (t.type === "refund") return "Refund";
  return v > 0 ? was < 0 ? "You paid back" : "You gave" : was > 0 ? `${who} paid you back` : `${who} gave you`;
}
// Everything between you and one person: loans, what may come back, and what you simply paid for.
function palInner(k) {
  const { loan, gave } = person(k), who = (loan || gave).person, all = palOpen.get([...palOpen.keys()].find((x) => x.endsWith(":" + k))) === "all", own = (t) => [t.account, t.to].find((a) => a && !["friends", "before"].includes(state.accounts[a]?.type));
  const log = [...(loan?.items || []).map((i) => ({ t: i.t, b: palWhat(i, who), s: palState(i.after) })),
    ...(gave?.items || []).filter((i) => state.accounts[i.t.account]?.type !== "friends").map((i) => ({ t: i.t, b: i.t.gave === "gift" ? "Your treat" : "You paid", s: i.t.gave === "gift" ? "" : i.open ? i.got ? `${m(i.got)} came back` : "may come back" : i.t.gave === "gone" ? "let go" : "came back", open: i.open })),
    ...vals(state, "txns").filter((t) => t.of && t.person?.trim().toLowerCase() === k).map((t) => ({ t, b: `${who} paid you back`, s: "" }))].sort((a, b) => byWhen(b.t, a.t));
  const l = all ? log : log.slice(0, PAL_ROWS), opens = log.filter((i) => i.open).length, cells = (list) => `<div class="palsum">${list.map(([n, v, c]) => `<div><span class="dim">${esc(n)}</span><b class="${c || ""}">${v}</b></div>`).join("")}</div>`, ym = monthOf(today());
  return `<div class="palin">${loan ? cells([["From you", m(loan.from)], [`From ${who}`, m(loan.got)], [loan.balance > 0 ? "Owes you" : loan.balance < 0 ? "You owe" : "Left", m(Math.abs(loan.balance)), loan.balance > 0 ? "plus" : ""]]) : ""}
  ${gave ? cells([[`Spent on ${who}`, m(gave.kept)], ["This month", m(keptIn(gave, ym + "-01", "9999"))], ["Paid you back", gave.tries ? `${gave.paid} of ${plural(gave.tries, "time")}` : gave.open ? "not yet" : "not asked"]]) : ""}
  <ul class="palog">${l.map((i) => { const t = i.t, a = own(t); return `<li><button class="row" data-a="edit" data-id="${esc(t.id)}"><span class="t"><b class="wrap">${esc(i.b)}</b><small class="wrap">${esc([dayName(t.date) + (t.time ? ` ${niceTime(t.time)}` : ""), t.note, a ? `${t.to === a || t.type === "refund" ? "into" : "from"} ${accName(a)}` : t.parts && !t.gave ? catName(t.parts[0].cat) : ""].filter(Boolean).join(", "))}</small></span><span class="amt">${m(t.amount)}<small>${i.s}</small></span></button>${i.open && opens > 1 ? `<div class="btns two-b"><button class="btn sm" data-a="gotback" data-id="${esc(k)}" data-t="${esc(t.id)}">Got it back</button><button class="btn sm" data-a="letgo" data-id="${esc(k)}" data-t="${esc(t.id)}">Let it go</button></div>` : ""}</li>`; }).join("")}</ul>
  <div class="btns">${log.length > l.length ? `<button class="btn sm" data-a="palall" data-id="${esc(k)}">Show all ${log.length}</button>` : ""}<button class="btn sm" data-a="add" data-k="friends" data-p="${esc(who)}">Add entry</button>${loan?.balance > 0 ? `<button class="btn sm" data-a="letloan" data-id="${esc(k)}"><span>Let ${m(loan.balance)} go</span></button>` : ""}</div></div>`;
}
// kind says which list the row is in. The same person can be in more than one.
const palRow = (kind, x, sub, amt, cls = "", btn = "", under = "") => {
  const id = `${kind}:${x.key}`, on = palOpen.has(id);
  return `<li class="pal"><div class="row"><button class="palbtn" data-a="pal" data-id="${esc(id)}" aria-expanded="${on}">${icoin("friends")}<span class="t"><b>${esc(x.person)}${icon("down")}</b><small class="wrap">${sub}</small></span>${amt ? `<span class="amt ${cls}">${amt}</span>` : ""}</button>${btn}</div>${under}<div class="fold"${on ? "" : " hidden"}>${on ? palInner(x.key) : ""}</div></li>`;
};
const times = (n) => n === 1 ? "once" : `${n} times`;
VIEW["plan-friends"] = () => {
  const ym = monthOf(today()) + "-01", book = friendBook(state), gave = gaveBook(state), l = book.filter((x) => x.balance).sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance)), owed = l.reduce((s, x) => s + Math.max(0, x.balance), 0), owe = l.reduce((s, x) => s + Math.max(0, -x.balance), 0);
  const open = gave.filter((x) => x.open).sort((a, b) => b.open - a.open), spent = gave.filter((x) => x.kept).map((x) => ({ ...x, now: keptIn(x, ym, "9999") })).sort((a, b) => b.now - a.now || b.kept - a.kept), done = book.filter((x) => !x.balance).sort((a, b) => a.last < b.last ? 1 : -1), add = '<button class="link" data-a="add" data-k="friends">Add</button>', sum = (a, k) => a.reduce((s, x) => s + x[k], 0);
  for (const x of done) { const was = palOpen.get("loan:" + x.key); if (was) { palOpen.delete("loan:" + x.key); palOpen.set("done:" + x.key, was); } }      // settling moves an open name, it does not close it
  if (!book.length && !gave.length) return planPage("friends", panel("", empty("friends", "Nobody here yet", "When you pay for someone, add it here. Say if they will pay you back, may, or if it is your treat.", '<button class="btn main" data-a="add" data-k="friends">Add money with someone</button><button class="btn" data-a="olddebt">Add what was owed before</button>')));
  return planPage("friends", `${l.length ? `<div class="panel">${pair([["They owe you", owed, "owed"], ["You owe", owe, "owe"]])}</div>` : ""}
  ${panel("Open balances", l.length ? `<ul class="rows">${l.map((x) => palRow("loan", x, `${x.balance > 0 ? "owes you" : "you owe"} ${sinceOf(x)}`, m(Math.abs(x.balance)), x.balance > 0 ? "plus" : "", `<button class="btn sm" data-a="settle" data-id="${esc(x.person)}" aria-label="Settle with ${esc(x.person)}">Settle</button>`)).join("")}</ul>` : '<p class="dim">Everyone is square. Nobody owes anybody.</p>', add) + '<button class="btn" data-a="olddebt">Add what was owed before</button>'}
  ${open.length ? panel("May come back", `<ul class="rows">${open.map((x) => { const i = x.items.filter((q) => q.open); return palRow("maybe", x, `${i.length === 1 && i[0].t.note ? esc(i[0].t.note) : times(i.length)}, ${i.length === 1 ? "" : "since "}${niceDate(i[0].t.date)}`, m(x.open), "", "", `<div class="btns two-b"><button class="btn sm" data-a="gotback" data-id="${esc(x.key)}">Got it back</button><button class="btn sm" data-a="letgo" data-id="${esc(x.key)}">Let it go</button></div>`); }).join("")}</ul><small>Already counted as spent. It stays here until you choose.</small>`, `<b>${m(sum(open, "open"))}</b>`) : ""}
  ${spent.length ? panel("Spent on people", `<ul class="rows">${spent.map((x) => palRow("for", x, `${x.items.length === 1 ? "" : `${times(x.items.length)}, last `}${niceDate(x.items.at(-1).t.date)}`, `${m(x.kept)}<small>${x.now ? `${m(x.now)} this month` : "none this month"}</small>`)).join("")}</ul>`, `<span class="dim">${m(sum(spent, "now"))} this month</span>`) : ""}
  ${done.length ? panel("Settled", `<ul class="rows">${done.map((x) => palRow("done", x, `square since ${niceDate(x.last)}`)).join("")}</ul>`) : ""}
  <p class="dim">Tap a name to see every entry. A loan does not count as spending. A maybe or a treat does.</p>`);
};
// Opens and closes in place, so the rest of the page and your scroll position stay put.
ACT.pal = (el) => {
  const id = el.dataset.id, li = el.closest(".pal"), box = $(".fold", li), on = !palOpen.has(id);
  if (on) palOpen.set(id, "some"); else palOpen.delete(id);
  el.setAttribute("aria-expanded", on);
  box.getAnimations().forEach((a) => a.cancel());
  if (on) { box.innerHTML = palInner(id.slice(id.indexOf(":") + 1)); box.hidden = false; }
  const h = box.scrollHeight, end = () => { if (!palOpen.has(id)) { box.hidden = true; box.innerHTML = ""; } };
  if (!lively()) return end();
  const a = box.animate([{ height: on ? 0 : h + "px", opacity: on ? 0 : 1 }, { height: on ? h + "px" : 0, opacity: on ? 1 : 0 }], { duration: on ? 260 : 180, easing: "cubic-bezier(.2,.8,.2,1)" });
  a.onfinish = end;
};
ACT.palall = (el) => { for (const k of palOpen.keys()) if (k.endsWith(":" + el.dataset.id)) palOpen.set(k, "all"); draw(); };
const openItems = (el) => (person(el.dataset.id).gave?.items || []).filter((i) => i.open && (!el.dataset.t || i.t.id === el.dataset.t));
ACT.gotback = (el) => {
  const l = openItems(el), sum = l.reduce((s, i) => s + i.open, 0);
  if (!sum) return;
  const from = l[0].t.account, into = state.accounts[from]?.type === "card" || !isSpendable(state.accounts[from]) || state.accounts[from].archived ? startAcc("income") : from;
  sheet(`Back from ${l[0].t.person}`, `<form data-f="gotback" data-id="${esc(el.dataset.id)}" data-t="${esc(el.dataset.t || "")}">${field("How much came back", moneyIn("amount", sum), `${f(sum)} is open. Type less if only part of it came.`)}${opts("account", accOpts((a) => isSpendable(a) && a.type !== "card", into), into, "Into")}${errLine}<div class="btns foot"><button class="btn main">Save</button></div></form>`);
};
FORM.gotback = async (form) => {
  const d = data(form), v = money(d.amount), sum = openItems(form).reduce((s, i) => s + i.open, 0), who = openItems(form)[0]?.t.person;
  if (!(v > 0)) return fail(form, "Enter an amount above zero.");
  if (v > sum) return fail(form, `Only ${f(sum)} is open. If they gave more, add the rest as money they gave you.`);
  if (!d.account) return fail(form, "Where did it go?");
  const ops = paysFor(state, form.dataset.id, v, form.dataset.t || null).list.map((x) => rec("txns", { ...refundOf(x.t, x.v, d.account), date: today(), time: nowTime() }));
  closeSheet();
  await save(ops, `${f(v)} back from ${who}`, { sound: "saved", after: () => Orb.splash() });
};
ACT.letgo = async (el) => {
  const l = openItems(el), sum = l.reduce((s, i) => s + i.open, 0);
  if (l.length) await save(l.map((i) => ({ t: "txns", id: i.t.id, v: { ...i.t, gave: "gone" } })), `${f(sum)} let go`, { sound: "saved", info: "It was already counted as spent" });
};
// A loan was not spending. Letting it go makes it spending today, and the balance becomes zero.
ACT.letloan = async (el) => {
  const x = person(el.dataset.id).loan, c = cats().find((q) => q.id === "other" || /^other/i.test(q.name)) || cats()[0];
  if (x?.balance > 0) await save([rec("txns", { type: "expense", date: today(), time: nowTime(), amount: x.balance, account: friendAcc().id, person: x.person, gave: "gone", note: "Loan let go", tags: [], parts: [{ cat: c.id, amount: x.balance }] })], `${x.person} owes you nothing now`, { sound: "saved", info: `${f(x.balance)} counts as spent today` });
};
ACT.settle = (el) => {
  const x = friendBalances(state).find((p) => p.person === el.dataset.id);
  if (x) openEntry({ mode: "friends", dir: x.balance > 0 ? "back" : "to", amount: amountIn(Math.abs(x.balance)), note: "", person: x.person, date: today(), cat: cats()[0]?.id, account: startAcc("expense"), label: "", to: "" });
};
ACT.paycard = (el) => { const o = -balances(state, today())[el.dataset.id]; openEntry({ mode: "move", amount: amountIn(Math.max(0, o)), note: "Card bill", date: today(), cat: cats()[0]?.id, account: accs((a) => a.type === "bank")[0]?.id || startAcc("expense"), to: el.dataset.id, label: "", person: "", dir: "to" }); };
