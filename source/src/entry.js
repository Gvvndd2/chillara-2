// ---------------------------------------------------------------- add and edit
let E = null;
const modeOf = (t) => { const fr = (id) => state.accounts[id]?.type === "friends"; if (t.gave && t.type === "expense") return "friends"; return t.type === "transfer" ? fr(t.to) || fr(t.account) ? "friends" : "move" : t.type === "expense" && fr(t.account) ? "friends" : t.type; };
ACT.add = (el) => {
  if (!accs().length) return go("home");
  const k = el?.dataset?.k || "expense";
  openEntry({ mode: k, amount: "", note: "", date: el?.dataset?.date || today(), cat: el?.dataset?.cat || (k === "income" ? cats("income")[0]?.id : usual(state, "expense", "cat") || cats()[0]?.id), picked: !!el?.dataset?.cat, account: startAcc(k), label: "", person: el?.dataset?.p || "", dir: "to", to: "" });
};
const letLoanGo = (t) => t.gave === "gone" && state.accounts[t.account]?.type === "friends";
const startAcc = (k) => { const l = accs(isSpendable), u = usual(state, k === "income" ? "income" : "expense", "account"); return l.some((a) => a.id === u) ? u : (l.find((a) => a.type === "bank") || l[0])?.id; };
ACT.edit = (el) => {
  const t = state.txns[el.dataset.id];
  if (!t) return;
  const mode = modeOf(t), fr = (id) => state.accounts[id]?.type === "friends", owed = onlyOwed(state, t);
  openEntry({ id: t.id, mode, amount: amountIn(t.amount), note: t.note || "", date: t.date, time: t.time || "", timeSet: true, cat: t.parts?.[0]?.cat || cats()[0]?.id, picked: true, account: owed ? startAcc("expense") : fr(t.account) ? t.to || startAcc("expense") : t.account, aside: !!t.aside, label: t.label || "", labelSet: true, person: t.person || "", will: !t.gave ? "yes" : t.gave === "maybe" ? "maybe" : "no", willSet: true, dir: owed ? fr(t.to) ? "owed" : "owe" : t.gave && !fr(t.account) ? "to" : t.type === "expense" ? "paidme" : fr(t.to) ? "to" : "back", to: t.to || "" });
};
function openEntry(e) {
  E = e;
  E.will ??= debtNow() ? "yes" : willOf(state, E.person || "", money(E.amount) || 0);
  E.aside ??= true;
  E.time ??= E.date === today() ? nowTime() : "";
  const back = document.activeElement;
  renderEntry();
  if (!E.id) $("#sheet #i-amount")?.focus();
}
// What you owe this person already, not counting the entry that is open.
function debtNow() {
  if (E.mode !== "friends" || E.dir !== "to") return 0;
  const k = (E.person || "").trim().toLowerCase(), x = k && friendBook(state).find((q) => q.key === k);
  return x ? Math.max(0, (x.items.find((i) => i.t.id === E.id)?.v || 0) - x.balance) : 0;
}
// Giving money to somebody you owe is paying them back, so "will they pay you back" would be the wrong question.
function willBox() {
  const o = debtNow();
  return `${o ? opts("will", [["yes", "Paying them back"], ...(E.will === "maybe" ? [["maybe", "Maybe"]] : []), ["no", "My treat"]], E.will, "What is it", "seg") : opts("will", [["yes", "Yes"], ["maybe", "Maybe"], ["no", "No"]], E.will, "Will they pay you back?", "seg")}<small id="willsay" style="display:block;margin-top:6px">${willSay(o)}</small>`;
}
function willSay(o = debtNow()) {
  const v = money(E.amount) || 0;
  if (!o || E.will !== "yes") return WILL[E.will];
  return !v ? `You owe them ${f(o)}. Paying it back is not spending.` : v < o ? `You will still owe ${f(o - v)}. It is not spending.` : v === o ? "This clears what you owe. It is not spending." : `This clears the ${f(o)} you owe, and they then owe you ${f(v - o)}.`;
}
function renderEntry() {
  const inc = E.mode === "income", fr = E.mode === "friends", mv = E.mode === "move", ref = E.mode === "refund", old = E.id && state.txns[E.id], many = old?.parts?.length > 1;
  const people = [...new Set(vals(state, "txns").map((t) => t.person).filter(Boolean))].slice(0, 30), own = accs((a) => a.type !== "friends").map((a) => [a.id, a.name]);
  const day = E.date === today() ? "0" : E.date === addDays(today(), -1) ? "1" : "x";
  const loan = fr && E.dir === "to" && E.will === "yes", off = old && letLoanGo(old), plain = fr && (E.dir === "owe" || E.dir === "owed"), showCat = !mv && !plain && !(fr && E.dir === "back"), hid = loan ? " hidden" : "", will = (q) => opts("will", [["yes", "Yes"], ["maybe", "Maybe"], ["no", "No"]], E.will, q, "seg");
  sheet(E.id ? "Edit entry" : ref ? "New refund" : "New entry", `<form data-f="entry" data-l="entry">
  ${opts("mode", [["expense", "Expense"], ["income", "Income"], ["friends", "People"], ["move", "Move"], ...(ref ? [["refund", "Refund"]] : [])], E.mode, "Kind of entry", "seg quiet")}
  <div><label class="amount"><span aria-hidden="true">${esc(f(0).replace(/[\d.,\s]/g, ""))}</span><span class="sr">Amount</span><input id="i-amount" name="amount" inputmode="decimal" autocomplete="off" enterkeyhint="done" placeholder="0" value="${esc(E.amount)}"></label><small id="cost" class="m" aria-live="polite" style="display:block;min-height:21px;margin-top:6px"></small></div>
  ${fr ? (off ? '<p class="note">You let this loan go, so it counts as spending.</p><input type="hidden" name="dir" value="paidme">' : opts("dir", [["to", "I gave or paid for them"], ["back", "They gave me money"], ["paidme", "They paid for me"], ["owe", "I owe them"], ["owed", "They owe me"]], E.dir, "What happened")) + field("Who", input("person", E.person, 'list="people" autocapitalize="words"')) + `<datalist id="people">${people.map((p) => `<option value="${esc(p)}">`).join("")}</datalist>` : ""}
  ${plain ? `<p class="note">No money moves. This only remembers who owes whom, for example from before you started here.</p>${E.dir === "owe" ? check("aside", "Keep it out of safe per day", E.aside, "On if you pay it back soon. Off for an old debt you pay in parts.") : ""}` : ""}${fr && E.dir === "to" ? `<div id="wwill">${willBox()}</div>` : ""}${showCat ? `<div id="wcat"${hid}>${catPick(inc ? "income" : "expense", E.cat)}</div>` : ""}${many ? `<p class="note">This entry was split across ${old.parts.map((p) => `${esc(catName(p.cat))} ${m(p.amount)}`).join(", ")}. Changing the amount or category puts it all in one.</p>` : ""}
  ${field("Note", input("note", E.note, `placeholder="${inc ? "optional" : mv ? "optional, such as card bill" : "optional, such as lunch"}" autocapitalize="sentences"`))}
  <fieldset><legend class="sr">Date</legend><div class="opts"><label><input type="radio" name="day" value="0"${day === "0" ? " checked" : ""}><span>Today</span></label><label><input type="radio" name="day" value="1"${day === "1" ? " checked" : ""}><span>Yesterday</span></label><label class="wt"><span class="sr">Time, optional</span><input type="time" name="time" id="i-time" value="${esc(E.time)}" style="opacity:1;position:static;height:44px;min-height:44px;padding:6px 10px"></label><label class="wd"><span class="sr">Another date</span><input type="date" name="date" id="i-date" max="${today()}" value="${E.date}" style="opacity:1;position:static;height:44px;min-height:44px;padding:6px 12px${day === "x" ? ";border-color:var(--ac)" : ""}"></label></div></fieldset>
  ${mv ? `<div class="two">${field("From", select("account", own, E.account))}${field("To", select("to", own, E.to || own.find((a) => a[0] !== E.account)?.[0]))}</div><small>Moving money is not spending. Use it for a cash withdrawal, a card bill or money sent to savings.</small>` : plain || fr && E.dir === "paidme" ? "" : opts("account", accOpts(isSpendable, E.account), E.account, inc || E.dir === "back" && fr ? "Into" : "Paid with")}
  ${!inc && !mv && !plain && !(fr && E.dir === "back") ? `<div id="wlab"${hid}>` + opts("label", [["need", "Need"], ["want", "Want"], ...(E.label === "regret" ? [["regret", "Regret"]] : [])], E.label || (state.cats[E.cat]?.essential ? "need" : "want"), "Need or want", "seg quiet") + "</div>" : ""}
  ${E.mode === "expense" && !E.id ? `<details${E.share ? " open" : ""}><summary>Part of this is for someone else</summary><div class="two">${field("Their share", input("share", E.share || "", 'inputmode="decimal" placeholder="0"'))}${field("Who", input("person", E.person, 'list="people" autocapitalize="words" placeholder="Rahul, Anu"'))}</div><div style="margin-top:12px">${will("Will they pay you back?")}</div><datalist id="people">${people.map((p) => `<option value="${esc(p)}">`).join("")}</datalist></details>` : ""}
  ${E.mode === "expense" && E.id ? '<button type="button" class="link" data-a="torefund">This was a refund, not a purchase</button>' : ""}
  ${errLine}<div class="btns foot"><button class="btn main">${E.id ? "Save changes" : "Save"}</button>${E.id ? `<button type="button" class="btn bad" data-a="del" data-id="${esc(E.id)}">Delete</button>` : ""}</div></form>`);
  costLine();
}
function readEntry(form) {
  const d = data(form);
  for (const k of ["amount", "note", "account", "to", "cat", "label", "person", "dir", "share", "date", "time", "will"]) if (d[k] !== undefined) E[k] = d[k];
  if (form.aside) E.aside = form.aside.checked;
}
function costLine() {
  const el = $("#cost"), v = money($("#sheet #i-amount")?.value), out = [];
  if (!el) return;
  if (v > 0) {
    if (/\+/.test($("#sheet #i-amount").value)) out.push(`= ${f(v)}`);
    if (conf().hoursOn && E.mode === "expense") { const h = sayMinutes(workMinutes(state, v, today())); if (h) out.push(`${h} of your work`); }
  }
  el.textContent = out.join(", ");
}
LIVE.entry = (form, el) => {
  const was = E.mode + E.dir + E.cat;
  readEntry(form);
  const d = data(form);
  if (el.name === "mode") {
    E.mode = d.mode;
    if (E.mode === "income" !== (state.cats[E.cat]?.kind === "income")) { E.cat = cats(E.mode === "income" ? "income" : "expense")[0]?.id; E.picked = false; }
    E.account = startAcc(E.mode);
    const card = E.mode === "move" && accs((a) => a.type === "card")[0];
    if (E.mode === "move" && !E.to) E.to = card ? card.id : accs((a) => a.id !== E.account && a.type !== "friends")[0]?.id || "";
    renderEntry();
    $("#sheet #i-amount").focus();
    return;
  }
  if (el.name === "dir") return renderEntry();
  if (el.name === "day") { E.date = d.day === "1" ? addDays(today(), -1) : today(); $("#i-date").value = E.date; $("#i-date").style.borderColor = ""; }
  if (el.name === "date") { const r = $(`[name=day][value="${E.date === today() ? 0 : E.date === addDays(today(), -1) ? 1 : 9}"]`, form); $$("[name=day]", form).forEach((x) => { x.checked = x === r; }); el.style.borderColor = r ? "" : "var(--ac)"; }
  if (el.name === "will") E.willSet = true;
  if (!E.willSet && ["person", "amount", "share"].includes(el.name) && E.person.trim()) {
    const w = debtNow() ? "yes" : willOf(state, E.person.split(",")[0], money(E.mode === "friends" ? E.amount : E.share || "") || 0), r = $(`[name=will][value=${w}]`, form);
    if (r) { E.will = w; r.checked = true; }
  }
  if (el.name === "person" && $("#wwill")) $("#wwill").innerHTML = willBox();
  if (E.mode === "friends" && $("#willsay")) { $("#willsay").textContent = willSay(); $("#wcat").hidden = $("#wlab").hidden = E.will === "yes"; }
  if (el.name === "time") E.timeSet = true;
  if ((el.name === "day" || el.name === "date") && !E.timeSet) $("#i-time").value = E.time = E.date === today() ? nowTime() : "";      // the time now says nothing about another day
  if (el.name === "cat") E.picked = true;
  if (el.name === "label") E.labelSet = true;
  if (el.name === "note" && !E.picked && E.mode !== "income") {
    const c = suggest(state, E.note);
    if (c && c !== E.cat) { E.cat = c; const r = $(`[name=cat][value="${CSS.escape(c)}"]`, form); if (r) r.checked = true; }
  }
  if (!E.labelSet && (el.name === "cat" || el.name === "note")) { const r = $(`[name=label][value=${guessLabel(state, E.note, E.cat)}]`, form); if (r) r.checked = true; }
  if (el.name === "amount") costLine();
};
ACT.torefund = () => { readEntry($("#sheet form")); E.mode = "refund"; renderEntry(); };
FORM.entry = async (form) => {
  readEntry(form);
  const amount = money(E.amount), old = E.id && state.txns[E.id], ops = [], note = E.note.trim().slice(0, 200);
  if (amount === null) { $("#sheet #i-amount").focus(); return fail(form, "That amount is not a number."); }
  if (!(amount > 0)) { $("#sheet #i-amount").focus(); return fail(form, "Enter an amount above zero."); }
  if (!isDate(E.date)) return fail(form, "Pick a date.");
  if (!okDay(E.date)) return fail(form, "Check the year of that date.");
  if (E.date > today()) return fail(form, "That date is in the future. Add it under Plan, Bills instead.");
  if (E.time) E.time = E.time.slice(0, 5);
  if (E.time && !isTime(E.time)) return fail(form, "That time is not complete.");
  if (E.time && E.date === today() && E.time > nowTime()) return fail(form, "That time has not come yet today. Check am and pm.");
  const keep = old ? Object.fromEntries(["id", "created", "recur", "recurDate", "goal", "importKey", "fixed", "demo"].filter((k) => old[k] !== undefined).map((k) => [k, old[k]])) : {};
  const t = { ...keep, type: E.mode === "friends" ? E.dir === "paidme" || E.dir === "to" && E.will !== "yes" ? "expense" : "transfer" : E.mode === "move" ? "transfer" : E.mode, date: E.date, ...(E.time ? { time: E.time } : {}), amount, note, tags: old?.tags || [], account: E.account };
  if (E.mode === "friends") {
    if (!E.person.trim()) return fail(form, "Who was it?");
    t.person = E.person.trim().slice(0, 60);
    const id = friendAcc()?.id || "friends", bf = beforeAcc()?.id || "before", given = E.dir === "to" && E.will !== "yes", plain = E.dir === "owe" || E.dir === "owed";
    if (!given) ops.push(...needFriends());
    if (plain) { ops.push(...needBefore()); t.account = E.dir === "owe" ? id : bf; t.to = E.dir === "owe" ? bf : id; if (E.dir === "owe" && E.aside) t.aside = true; }
    if (old && letLoanGo(old) && E.dir === "paidme") t.gave = "gone";
    if (given) t.gave = E.will === "maybe" ? "maybe" : old?.gave === "gone" ? "gone" : "gift";
    else if (plain) {}
    else if (E.dir === "back" && !old) return backIn(form, t, amount);
    else if (E.dir === "paidme") t.account = id; else if (E.dir === "back") { t.to = E.account; t.account = id; } else t.to = id;
  } else if (t.type === "transfer") t.to = E.to;
  if (t.type !== "transfer") {
    delete t.goal;
    if (t.type !== "income" && E.label) t.label = E.label;
    const same = old?.parts?.length > 1 && old.amount === amount && old.parts[0].cat === E.cat;
    t.parts = same ? old.parts : [{ cat: E.cat, amount }];
    if (old?.parts?.length === 1 && old.parts[0].cat !== E.cat) t.fixed = true;
  }
  if (old?.of && t.type === "refund") Object.assign(t, { of: old.of, person: old.person });
  const cameBack = old ? vals(state, "txns").filter((x) => x.of === old.id).reduce((s, x) => s + x.amount, 0) : 0;
  if (cameBack && (t.type !== "expense" || t.amount < cameBack)) return fail(form, `${f(cameBack)} of this already came back. Delete that entry first.`);
  const share = E.mode === "expense" && !E.id && E.share?.trim() ? money(E.share) : 0;
  if (share === null || share < 0) return fail(form, "Their share is not a number.");
  if (share) {
    if (share >= amount) return fail(form, "Their share must be less than the total. If it was all for them, use People.");
    const who = [...new Set(E.person.split(",").map((x) => x.trim()).filter(Boolean))];
    if (!who.length) return fail(form, "Who is the other part for?");
    if (E.will === "yes") ops.push(...needFriends());
    const id = friendAcc()?.id || "friends";
    t.amount = amount - share;
    t.parts = [{ cat: E.cat, amount: t.amount }];
    splitEven(share, who.length).forEach((v, i) => { if (v) ops.push(rec("txns", { date: E.date, ...(E.time ? { time: E.time } : {}), amount: v, account: E.account, person: who[i], note, tags: [], ...(E.will === "yes" ? { type: "transfer", to: id } : { type: "expense", gave: E.will === "maybe" ? "maybe" : "gift", parts: [{ cat: E.cat, amount: v }], label: E.label || "want" }) })); });
  }
  const bad = checkTxn(t, withOps(ops));
  if (bad) return fail(form, bad);
  const x = rec("txns", t);
  ops.push(x);
  if (E.wait && state.impulses[E.wait]) ops.push({ t: "impulses", id: E.wait, v: { ...state.impulses[E.wait], status: "bought", decided: Date.now() } });
  const b = $("#sheet .foot .main").getBoundingClientRect(), from = { x: b.x + b.width / 2, y: b.y };
  closeSheet();
  await save(ops, old ? "Changes saved" : `${f(t.amount)} saved${share ? E.will === "yes" ? `, ${f(share)} owed to you` : `, and ${f(share)} for ${E.person.trim()}` : ""}`, { sound: "saved", act: old ? null : { a: "edit", id: x.id, text: "Edit" }, after: () => { if (!old) landed(t, from); else Orb.splash(6); } });
};
ACT.del = async (el) => {
  const t = state.txns[el.dataset.id];
  if (!t) return;
  closeSheet();
  await save([{ t: "txns", id: t.id, v: null }, ...vals(state, "txns").filter((x) => x.of === t.id).map((x) => ({ t: "txns", id: x.id, v: null }))], `${t.note || (t.parts ? catName(t.parts[0].cat) : "Entry")} deleted`, { sound: "deleted", after: () => Orb.splash(8) });
};

// They gave you money: it settles a loan first, then what might come back, and only then counts as you owing them.
async function backIn(form, t, amount) {
  const k = t.person.toLowerCase(), loan = Math.max(0, friendBook(state).find((x) => x.key === k)?.balance || 0), { list, left } = paysFor(state, k, amount - Math.min(amount, loan)), rest = Math.min(amount, loan) + left, ops = [], when = { date: t.date, ...(t.time ? { time: t.time } : {}) };
  if (rest) ops.push(...needFriends(), rec("txns", { ...t, amount: rest, to: E.account, account: friendAcc()?.id || "friends" }));
  for (const x of list) ops.push(rec("txns", { ...refundOf(x.t, x.v, E.account), ...when }));
  const bad = ops.filter((o) => o.t === "txns").map((o) => checkTxn(o.v, withOps(ops))).find(Boolean);
  if (bad) return fail(form, bad);
  closeSheet();
  await save(ops, `${f(amount)} from ${t.person} saved`, { sound: "saved", after: () => Orb.splash() });
}
const WILL = { yes: "A loan. They owe you until they pay.", maybe: "Counts as spent. If it comes back, you add it with one tap.", no: "Your treat. Counts as spent, and nobody owes you." };

// ---------------------------------------------------------------- one entry as a row
const isOpen = (t) => t.amount > vals(state, "txns").reduce((s, x) => s + (x.of === t.id ? x.amount : 0), 0);
function describe(t) {
  const fr = (id) => state.accounts[id]?.type === "friends", mode = modeOf(t);
  if (t.type === "transfer") {
    if (onlyOwed(state, t)) return { ic: icoin("friends"), title: t.note || t.person, sub: `Owed ${fr(t.to) ? "by" : "to"} ${t.person}${t.aside ? "" : ", from before"}`, amt: f(t.amount), cls: "dim" };
    if (mode === "friends") return { ic: icoin("friends"), title: t.note || t.person, sub: fr(t.to) ? `Gave ${t.person} from ${accName(t.account)}` : `${t.person} gave you, into ${accName(t.to)}`, amt: f(t.amount), cls: "dim" };
    return { ic: icoin(t.goal ? "plan" : "move"), title: t.note || "Moved money", sub: `${accName(t.account)} to ${accName(t.to)}`, amt: f(t.amount), cls: "dim" };
  }
  if (t.type === "refund" && t.of) return { ic: icoin("friends"), title: `${t.person} paid you back`, sub: [t.note, `into ${accName(t.account)}`].filter(Boolean).join(", "), amt: "+" + f(t.amount), cls: "plus" };
  if (t.gave) return { ic: coin(t.parts[0].cat), title: t.note || t.person, sub: [t.note ? `For ${t.person}` : catName(t.parts[0].cat), { maybe: isOpen(t) ? "may come back" : "came back", gone: "let go", gift: "your treat" }[t.gave], fr(t.account) ? null : accName(t.account)].filter(Boolean).join(", "), amt: f(t.amount), cls: "" };
  const c = t.parts[0].cat, name = t.parts.length > 1 ? `Split, ${t.parts.length} categories` : catName(c);
  return { ic: coin(c), title: t.note || catName(c), sub: [t.note ? name : null, fr(t.account) ? `${t.person || "A friend"} paid` : accName(t.account), t.type === "refund" ? "refund" : t.label].filter(Boolean).join(", "), amt: (t.type === "expense" ? "" : "+") + f(t.amount), cls: t.type === "expense" ? "" : "plus" };
}
const row = (t) => { const d = describe(t); return `<li class="swipe" data-id="${esc(t.id)}"><i aria-hidden="true"><span>${icon("edit")}Edit</span><span>Delete${icon("trash")}</span></i><button class="row" data-a="edit" data-id="${esc(t.id)}">${d.ic}<span class="t"><b>${esc(d.title)}</b><small>${esc(d.sub)}</small></span><span class="amt ${d.cls}">${m(d.amt)}${t.time ? `<small>${niceTime(t.time)}</small>` : ""}</span></button></li>`; };

// Swipe right to edit, left to delete. A tap still opens the entry.
let sw = null;
addEventListener("pointerdown", (e) => { const li = e.pointerType !== "mouse" && e.target.closest?.(".swipe"); sw = li ? { li, r: $(".row", li), x: e.clientX, y: e.clientY, dx: 0, on: false } : null; });
addEventListener("pointermove", (e) => {
  if (!sw) return;
  const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
  if (!sw.on) { if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; } if (Math.abs(dx) < 10) return; sw.on = true; sw.r.classList.add("drag"); }
  sw.dx = Math.max(-150, Math.min(150, dx));
  sw.li.dataset.d = sw.dx > 0 ? "e" : "d";
  sw.r.style.transform = `translateX(${sw.dx}px)`;
}, { passive: true });
const swipeEnd = (e) => {
  if (!sw) return;
  const s = sw;
  sw = null;
  if (!s.on) return;
  s.r.classList.remove("drag");
  s.r.style.transform = "";
  setTimeout(() => { delete s.li.dataset.d; }, 200);
  const stop = (c) => { c.stopPropagation(); c.preventDefault(); };   // the finger lifting is not a tap
  addEventListener("click", stop, true);
  setTimeout(() => removeEventListener("click", stop, true), 60);
  if (e.type === "pointerup" && Math.abs(s.dx) > 76) ACT[s.dx > 0 ? "edit" : "del"]({ dataset: { id: s.li.dataset.id } });
};
addEventListener("pointerup", swipeEnd);
addEventListener("pointercancel", swipeEnd);

// ---------------------------------------------------------------- all entries
const Q0 = { q: "", type: "", cat: "", acc: "", label: "", when: "", sort: "new", n: 80 };
let Q = { ...Q0 };
function found() {
  const w = Q.q.toLowerCase().trim().split(/\s+/).filter(Boolean), d = today(), from = { month: monthOf(d) + "-01", last: addMonths(monthOf(d), -1) + "-01", "30": addDays(d, -29), "90": addDays(d, -89) }[Q.when], to = Q.when === "last" ? monthRange(addMonths(monthOf(d), -1))[1] : "9999";
  const list = vals(state, "txns").filter((t) => {
    if (from && (t.date < from || t.date > to)) return false;
    const mode = modeOf(t);
    if (Q.type && mode !== Q.type) return false;
    if (Q.cat && !t.parts?.some((p) => p.cat === Q.cat)) return false;
    if (Q.acc && t.account !== Q.acc && t.to !== Q.acc) return false;
    if (Q.label && !(t.type === "expense" && (Q.label === "need" ? t.label === "need" : t.label && t.label !== "need"))) return false;
    if (!w.length) return true;
    const hay = [t.note, t.person, ...(t.tags || []), ...(t.parts || []).map((p) => catName(p.cat)), accName(t.account), t.to ? accName(t.to) : "", plain(t.amount), dayName(t.date), longMonth(monthOf(t.date))].join(" ").toLowerCase();
    return w.every((x) => hay.includes(x));
  });
  const newest = (a, b) => byWhen(b, a);
  return list.sort({ new: newest, old: (a, b) => -newest(a, b), high: (a, b) => b.amount - a.amount || newest(a, b), low: (a, b) => a.amount - b.amount || newest(a, b) }[Q.sort]);
}
const spendOf = (list) => list.reduce((s, t) => s + (t.type === "expense" ? t.amount : t.type === "refund" ? -t.amount : 0), 0);
function resultList() {
  const all = found(), list = all.slice(0, Q.n), filtered = Q.q || Q.type || Q.cat || Q.acc || Q.label || Q.when;
  if (!all.length) return filtered ? empty("search", "Nothing matches", "Try fewer words or clear the filters.", '<button class="btn" data-a="clearq">Clear filters</button>') : empty("entries", "No entries yet", "Your spending, income and money with friends will be listed here.", '<button class="btn main" data-a="add">Add an expense</button>');
  let out = "", day = "";
  if (Q.sort === "new" || Q.sort === "old") {
    const groups = [];
    for (const t of list) { if (t.date !== day) groups.push([day = t.date, []]); groups.at(-1)[1].push(t); }
    out = groups.map(([d, l]) => `<div class="day"><span>${dayName(d)}</span><span class="dim">${spendOf(l) ? m(spendOf(l)) : ""}</span></div><ul class="rows">${l.map(row).join("")}</ul>`).join("");
  } else out = `<ul class="rows">${list.map(row).join("")}</ul>`;
  return `${filtered ? `<p style="margin-bottom:10px"><b>${plural(all.length, "entry", "entries")}</b>, ${m(spendOf(all))} spent</p>` : ""}${out}${all.length > list.length ? `<div class="btns" style="margin-top:12px"><button class="btn" data-a="moreq">Show ${Math.min(80, all.length - list.length)} more</button></div>` : ""}`;
}
VIEW.entries = () => `<header class="top"><h1>Entries</h1>${headBtns()}</header>${demoBar()}<div class="stack enter">
  <div class="search">${icon("search")}<label class="sr" for="find">Search entries</label><input id="find" type="search" autocomplete="off" placeholder="Search notes, people, amounts" value="${esc(Q.q)}"></div>
  <form class="filters" id="filters" data-l="filters">${[["type", [["", "All kinds"], ["expense", "Expenses"], ["income", "Income"], ["refund", "Refunds"], ["friends", "People"], ["move", "Moves"]]], ["cat", [["", "All categories"], ...vals(state, "cats").sort(byRank).map((c) => [c.id, c.name])]], ["acc", [["", "All methods"], ...vals(state, "accounts").filter((a) => a.type !== "before").sort(byRank).map((a) => [a.id, a.name])]], ["label", [["", "Needs and wants"], ["need", "Needs only"], ["want", "Wants only"]]], ["when", [["", "Any time"], ["month", "This month"], ["last", "Last month"], ["30", "Last 30 days"], ["90", "Last 90 days"]]], ["sort", [["new", "Newest first"], ["old", "Oldest first"], ["high", "Largest first"], ["low", "Smallest first"]]]].map(([k, o]) => select(k, o, Q[k], `aria-label="${{ type: "Kind", cat: "Category", acc: "Payment method", label: "Need or want", when: "Time", sort: "Sort" }[k]}"`)).join("")}</form>
  <section class="panel" id="results">${resultList()}</section></div>`;
LIVE.filters = (form) => { Object.assign(Q, data(form), { n: 80 }); $("#results").innerHTML = resultList(); };
ACT.clearq = () => { Q = { ...Q0 }; draw(); };
ACT.moreq = () => { Q.n += 80; $("#results").innerHTML = resultList(); };
ACT.catsheet = (el) => {
  const c = state.cats[el.dataset.id], ym = monthOf(today()), b = budgetState(state, c.id, ym), l = vals(state, "txns").filter((t) => t.date >= ym + "-01" && t.parts?.some((p) => p.cat === c.id)).sort((x, y) => byWhen(y, x));
  sheet(c.name, `${b ? budgetLine(b) : `<p>${m(spendByCat(state, ym + "-01", today())[c.id] || 0)} this month, with no budget set.</p>`}<div class="btns" style="margin:12px 0"><button class="btn main sm" data-a="add" data-cat="${esc(c.id)}">Add here</button><button class="btn sm" data-a="budget" data-id="${esc(c.id)}">${b ? "Change budget" : "Set a budget"}</button></div><ul class="rows">${l.slice(0, 30).map((t) => row(t).replace('class="swipe"', "")).join("")}</ul>${l.length > 30 ? `<small>Showing the latest 30 of ${l.length}.</small>` : ""}`);
};
