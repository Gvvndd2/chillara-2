// ---------------------------------------------------------------- settings
const backedUp = () => { const d = +conf().backupAt || 0; return d ? `Last backup ${niceDate(localToday(new Date(d)))}` : "No backup saved yet"; };
const WHERE = { cloud: "Saved to this private Claude page. Your phone and laptop show the same entries when you open it signed in.", local: "Saved in this browser on this device. Nothing is sent anywhere. Clearing the browser's site data deletes it, so keep a backup.", memory: "This browser is blocking storage, so entries will be lost when you close the page. Save a backup before you leave." };
VIEW.prefs = () => {
  const c = conf(), mo = motion(), h = hourly(state, today()), n = vals(state, "txns").length;
  return `<header class="top"><button class="icb" data-a="go" data-to="home" aria-label="Back">${icon("back")}</button><h1>Settings</h1></header>${demoBar()}<div class="two-up enter"><div class="stack">
  ${panel("Look", `<form data-l="prefs" class="stack">${opts("theme", [["auto", "Automatic"], ["light", "Light"], ["dark", "Dark"]], c.theme || "auto", "Theme", "seg")}<fieldset><legend>Accent colour</legend><div class="swatches">${Object.entries(ACCENTS).map(([k, a]) => `<label style="--sw:${okl(k === "mercury" ? 0.55 : a.light, a.c, a.h)}"><input type="radio" name="accent" value="${k}"${(c.accent || "cobalt") === k ? " checked" : ""}><i></i>${a.name}</label>`).join("")}</div></fieldset></form>`)}
  ${panel("Animation, sound and touch", `<form data-l="prefs" class="stack">${opts("motion", [["full", "Full"], ["reduced", "Reduced"], ["off", "Off"]], mo, "Animations", "seg")}${DEVICE_CALM.matches ? `<small>Your device asks for less motion${c.motion && c.motion !== "reduced" ? ", and you chose otherwise here" : ", so this starts at Reduced"}.</small>` : ""}${check("sound", "Sounds", c.sound !== false)}<label class="field"><span>Volume</span><input type="range" name="volume" id="i-volume" min="0" max="100" step="5" value="${Math.round((c.volume ?? 0.5) * 100)}" style="--v:${Math.round((c.volume ?? 0.5) * 100)}"${c.sound === false ? " disabled" : ""}></label>${check("haptic", "Vibration", c.haptic !== false, navigator.vibrate ? "" : "This device does not support it")}</form>`)}
  ${panel("Prices as hours of work", `<form data-l="prefs" class="stack">${check("hoursOn", "Show what a price costs in work", c.hoursOn, h ? `One hour of your work is worth ${f(h)}` : "Add your monthly income or an hourly rate first")}<div class="two">${field("Hours you work a month", input("workHours", c.workHours, 'inputmode="numeric"'))}${field("Or a fixed hourly rate", moneyIn("hourly", c.hourly))}</div><small>Without a rate, your monthly income is divided by the hours. As a student, count study and work together.</small></form>`)}
  <section class="panel desk"><header><h2>Keyboard</h2></header><div class="keysl">${KEYS.map(([k, t]) => `<kbd>${k}</kbd><span>${t}</span>`).join("")}</div></section></div>
  <div class="stack">
  ${panel("Your data", `<p>${WHERE[mode]}</p><p class="dim" style="margin:6px 0 12px">${plural(n, "entry", "entries")}. ${backedUp()}.</p>${aside.length ? `<p class="note warn" style="margin-bottom:12px">${plural(aside.length, "damaged record")} could not be read and ${aside.length === 1 ? "is" : "are"} left out of your totals. Nothing was deleted, and your next backup file will hold ${aside.length === 1 ? "it" : "them"} too.</p>` : ""}<div class="btns"><button class="btn main" data-a="backup">Save a backup</button><button class="btn" data-a="restore">Restore a backup</button><button class="btn" data-a="csv">Export CSV</button><button class="btn" data-a="import">Import CSV</button></div>
  <ul class="rows" style="margin-top:12px">${oldData ? `<li><button class="row" data-a="bringold"><span class="t"><b>Bring in the old Chillara</b><small>${plural(vals(oldData, "txns").length, "entry", "entries")} found on this device</small></span>${icon("right")}</button></li>` : ""}<li><button class="row" data-a="mm"><span class="t"><b>Money Manager export</b><small>One month, only what is new</small></span>${icon("right")}</button></li><li><button class="row" data-a="remind"><span class="t"><b>Calendar reminders</b><small>A nightly check and your bills</small></span>${icon("right")}</button></li>${!conf().demo && !n ? `<li><button class="row" data-a="sample"><span class="t"><b>Load sample data</b><small>To see how everything looks</small></span>${icon("right")}</button></li>` : ""}<li><button class="row" data-a="erase"><span class="t"><b style="color:var(--bad)">Erase everything</b></span>${icon("right")}</button></li></ul>`)}
  ${panel("Payment methods", `<ul class="rows">${vals(state, "accounts").filter((a) => a.type !== "before").sort((a, b) => !!a.archived - !!b.archived || byRank(a, b)).map((a) => `<li><button class="row" data-a="account" data-id="${esc(a.id)}">${icoin({ bank: "phone", wallet: "phone", cash: "in", card: "card", friends: "friends", savings: "plan", invest: "trend", loan: "warn" }[a.type] || "in")}<span class="t"><b>${esc(a.name)}</b><small>${ACC_TYPES[a.type]}${a.archived ? ", closed" : LIVE_TYPES.includes(a.type) ? "" : ", not in money left"}</small></span><span class="amt">${m(balances(state, today())[a.id])}</span></button></li>`).join("")}</ul>`, '<button class="link" data-a="account">Add</button>')}
  ${["expense", "income"].map((k) => panel(k === "expense" ? "Spending categories" : "Income categories", `<ul class="rows">${vals(state, "cats").filter((x) => x.kind === k).sort((a, b) => !!a.archived - !!b.archived || byRank(a, b)).map((x) => `<li><button class="row" data-a="cat" data-id="${esc(x.id)}">${coin(x.id)}<span class="t"><b>${esc(x.name)}</b></span><span class="dim">${x.archived ? "hidden" : x.essential ? "usually a need" : x.draw ? "not counted as earned" : ""}</span></button></li>`).join("")}</ul>`, `<button class="link" data-a="cat" data-k="${k}">Add</button>`)).join("")}
  <p class="dim" style="padding:0 4px">Chillara 2. Font: Mona Sans, SIL Open Font License.</p></div></div>`;
};
const KEYS = [["N", "New expense"], ["/", "Search entries"], ["Q", "Type an entry or a question"], ["1 to 4", "Switch tabs"], ["P", "Hide or show amounts"], ["Ctrl Z", "Undo the last change"], ["Esc", "Close"], ["?", "Show these keys"]];
let prefTimer;
LIVE.prefs = (form, el) => {
  const k = el.name, o = {};
  if (["theme", "accent", "motion"].includes(k)) o[k] = el.value;
  else if (["sound", "haptic", "hoursOn"].includes(k)) o[k] = el.checked;
  else if (k === "volume") { o.volume = +el.value / 100; el.style.setProperty("--v", el.value); }
  else if (k === "workHours") { const v = Number(el.value); if (!(v > 0 && v <= 744)) return; o.workHours = v; }
  else if (k === "hourly") { const v = el.value.trim() ? money(el.value) : 0; if (v === null || v < 0) return; o.hourly = v; }
  clearTimeout(prefTimer);
  const typed = ["volume", "workHours", "hourly"].includes(k);
  prefTimer = setTimeout(async () => {
    await commit([setting(o)]);
    applyLook();
    if (k === "volume" || k === "sound" && el.checked) sound("saved");
    if (k === "haptic" && el.checked) buzz(20);
    if (!typed) { const y = scrollY, id = document.activeElement?.id, nm = document.activeElement?.name, vl = document.activeElement?.value; draw(); scrollTo(0, y); (id ? document.getElementById(id) : nm && $(`[name="${nm}"][value="${vl}"]`))?.focus({ preventScroll: true }); }
  }, typed ? 250 : 0);
};
// Apply theme, accent, motion and privacy to the page, and remember them for the first paint next time.
function applyLook() {
  const c = conf(), r = document.documentElement;
  r.dataset.mode = isDark() ? "dark" : "light";
  r.dataset.accent = ACCENTS[c.accent] ? c.accent : "cobalt";
  r.dataset.motion = motion();
  if (c.privacy) r.dataset.priv = ""; else delete r.dataset.priv;
  device.set("look", JSON.stringify({ theme: c.theme || "auto", accent: c.accent || "cobalt", motion: c.motion || "", privacy: !!c.privacy }));
  const bg = getComputedStyle(r).backgroundColor;
  $('meta[name="theme-color"]')?.setAttribute("content", bg);
  if (Orb.cv?.isConnected) { Orb.to = liquidOf(r.dataset.health || "ok"); if (!lively()) Orb.col = { ...Orb.to }; Orb.kick(); }
}

// ---------------------------------------------------------------- payment methods and categories
ACT.account = (el) => {
  const a = state.accounts[el.dataset.id] || { type: "bank" }, debt = ["loan", "card"].includes(a.type), b = a.id ? balances(state, today())[a.id] : 0, used = a.id && vals(state, "txns").some((t) => t.account === a.id || t.to === a.id);
  sheet(a.id ? a.name : "New payment method", `<form data-f="account" data-l="account" data-id="${esc(a.id || "")}">${field("Name", input("name", a.name || "", `maxlength="40" ${a.id ? "" : 'autofocus autocapitalize="words"'}`))}${used ? `<input type="hidden" name="type" value="${esc(a.type)}">` : field("Kind", select("type", Object.entries(ACC_TYPES).filter(([k]) => k !== "before" && (k !== "friends" || a.type === "friends")), a.type))}
  ${a.type === "friends" ? `<p class="dim">Balances with friends are changed under Plan, People.</p>` : `<div class="two"><label class="field"><span id="ballab"></span><input name="bal" id="i-bal" inputmode="decimal" placeholder="0" autocomplete="off" value="${a.id ? plain(debt ? -b : b) : ""}"></label><span id="limwrap">${field("Card limit", moneyIn("limit", a.limit))}</span></div><small id="balhint"></small>`}
  ${field("Name in Money Manager", input("mm", a.mm || ""), "Only if it is different there")}${errLine}<div class="btns foot"><button class="btn main">Save</button>${a.id && a.type !== "friends" ? `<button type="button" class="btn ${a.archived ? "" : "bad"}" data-a="${a.archived ? "reopen" : "closeacc"}" data-id="${esc(a.id)}">${a.archived ? "Open again" : used ? "Close it" : "Delete"}</button>` : ""}</div></form>`);
  LIVE.account($("#sheet form"));
};
LIVE.account = (form) => {
  const t = form.type?.value;
  if (!$("#ballab", form)) return;
  $("#ballab", form).textContent = ["loan", "card"].includes(t) ? "You owe now" : "Balance now";
  $("#limwrap", form).hidden = t !== "card";
  $("#balhint", form).textContent = t === "card" ? "Type what you owe as a normal number. It is taken out of money left." : ["savings", "invest", "loan"].includes(t) ? "Not counted in money left." : "Changing this corrects the starting balance. It does not add an entry.";
};
FORM.account = async (form) => {
  const d = data(form), old = state.accounts[form.dataset.id], debt = ["loan", "card"].includes(d.type), v = d.bal?.trim() ? money(d.bal) : 0, limit = d.limit?.trim() ? money(d.limit) : 0;
  if (!d.name.trim()) return fail(form, "Give it a name.");
  if (vals(state, "accounts").some((a) => a.id !== old?.id && a.name.toLowerCase() === d.name.trim().toLowerCase())) return fail(form, "Another one already has that name.");
  if (v === null || limit === null || limit < 0) return fail(form, "One of the amounts is not a number.");
  if (old && form.bal && !d.bal.trim()) return fail(form, "Type the balance, or 0 if it is empty.");
  const flow = old ? balances(state, today())[old.id] - (old.opening || 0) : 0, a = { rank: 7, ...old || {}, name: d.name.trim(), type: d.type, opening: d.type === "friends" ? old?.opening || 0 : (debt ? -v : v) - flow, limit: d.type === "card" ? limit : undefined, mm: d.mm.trim() || undefined };
  closeSheet();
  await save([rec("accounts", a)], `${a.name} saved`);
};
ACT.closeacc = async (el) => {
  const a = state.accounts[el.dataset.id], form = $("#sheet form"), used = vals(state, "txns").some((t) => t.account === a.id || t.to === a.id), tied = [...vals(state, "recur").filter((r) => !r.paused && (r.account === a.id || r.to === a.id)), ...vals(state, "goals").filter((g) => g.account === a.id)];
  if (tied.length) return fail(form, `${tied.map((x) => x.name).join(", ")} still uses this. Change that first.`);
  if (isSpendable(a) && accs(isSpendable).length < 2) return fail(form, "Keep at least one way to pay.");
  if (used && balances(state, today())[a.id] !== 0) return fail(form, "Move what is left to another method first, so your totals stay right.");
  closeSheet();
  await save([{ t: "accounts", id: a.id, v: used ? { ...a, archived: true } : null }], used ? `${a.name} closed. Its history stays` : `${a.name} deleted`, { sound: "deleted" });
};
ACT.reopen = async (el) => { const a = { ...state.accounts[el.dataset.id] }; delete a.archived; closeSheet(); await save([{ t: "accounts", id: a.id, v: a }], `${a.name} is open again`); };
ACT.cat = (el) => {
  const c = state.cats[el.dataset.id] || { kind: el.dataset.k }, used = c.id && vals(state, "txns").some((t) => t.parts?.some((p) => p.cat === c.id)), others = cats(c.kind).filter((x) => x.id !== c.id);
  sheet(c.id ? c.name : "New category", `<form data-f="cat" data-id="${esc(c.id || "")}" data-k="${c.kind}">${field("Name", input("name", c.name || "", `maxlength="30" ${c.id ? "" : 'autofocus autocapitalize="sentences"'}`))}${c.kind === "expense" ? `<fieldset><legend>Icon</legend><div class="pickc" style="grid-template-columns:repeat(auto-fill,minmax(54px,1fr))">${CAT_ICONS.map((k) => `<label><input type="radio" name="icon" value="${k}" aria-label="${k}"${(c.icon || c.id) === k ? " checked" : ""}>${icoin(k)}</label>`).join("")}</div></fieldset>${check("essential", "Usually a need", c.essential, "New entries here start as a need")}` : check("draw", "Not counted as earned", c.draw, "For money from trading or savings. It adds to money left but not to your savings rate")}
  ${used && others.length ? field("Move all its entries to", select("move", [["", "Keep them here"], ...others.map((x) => [x.id, x.name])], ""), "Merges this category into the other one") : ""}${field("Name in Money Manager", input("mm", c.mm || ""), "Only if it is different there")}${errLine}<div class="btns foot"><button class="btn main">Save</button>${c.id ? `<button type="button" class="btn" data-a="hidecat" data-id="${esc(c.id)}">${c.archived ? "Show again" : used ? "Hide" : "Delete"}</button>` : ""}</div></form>`);
};
FORM.cat = async (form) => {
  const d = data(form), old = state.cats[form.dataset.id], k = form.dataset.k, name = d.name.trim();
  if (!name) return fail(form, "Give it a name.");
  if (vals(state, "cats").some((c) => c.id !== old?.id && c.kind === k && c.name.toLowerCase() === name.toLowerCase())) return fail(form, "That category already exists.");
  closeSheet();
  if (d.move) {
    const ops = [{ t: "cats", id: old.id, v: null }];
    for (const t of vals(state, "txns")) if (t.parts?.some((p) => p.cat === old.id)) { const by = {}; for (const p of t.parts) { const c = p.cat === old.id ? d.move : p.cat; by[c] = (by[c] || 0) + p.amount; } ops.push({ t: "txns", id: t.id, v: { ...t, parts: Object.entries(by).map(([cat, amount]) => ({ cat, amount })) } }); }
    for (const r of vals(state, "recur")) if (r.cat === old.id) ops.push({ t: "recur", id: r.id, v: { ...r, cat: d.move } });
    for (const b of vals(state, "budgets")) if (b.cat === old.id) ops.push({ t: "budgets", id: b.id, v: null });
    return save(ops, `Merged into ${state.cats[d.move].name}`);
  }
  await save([rec("cats", { rank: 50, ...old || {}, name, kind: k, icon: d.icon || old?.icon, essential: !!d.essential, draw: !!d.draw || undefined, mm: d.mm.trim() || undefined })], `${name} saved`);
};
ACT.hidecat = async (el) => {
  const c = state.cats[el.dataset.id], form = $("#sheet form"), used = vals(state, "txns").some((t) => t.parts?.some((p) => p.cat === c.id));
  if (!c.archived && vals(state, "recur").some((r) => r.cat === c.id)) return fail(form, "A bill still uses this category. Change the bill first.");
  if (!c.archived && cats(c.kind).length < 2) return fail(form, "Keep at least one category.");
  closeSheet();
  await save([{ t: "cats", id: c.id, v: c.archived ? { ...c, archived: false } : used ? { ...c, archived: true } : null }], c.archived ? `${c.name} is back` : used ? `${c.name} is hidden. Its history stays` : `${c.name} deleted`);
};

// ---------------------------------------------------------------- backup, restore, import, export
ACT.backup = () => sheet("Save a backup", `<form data-f="backup"><p>One file with everything. Keep it somewhere other than this device, such as your own Google Drive.</p>${field("Password (optional)", input("pass", "", 'type="password" autocomplete="new-password"'), "With one, nobody can read the file without it, including you")}${errLine}<div class="btns foot"><button class="btn main">Save backup file</button></div></form>`);
FORM.backup = async (form) => {
  const p = form.pass.value;
  if (p && p.length < 8) return fail(form, "Use at least 8 characters, or leave it empty.");
  const b = makeBackup(state, Date.now(), aside), body = p ? await encrypt(b, p) : b;
  if (!await saveFile(`chillara-backup-${today()}.json`, JSON.stringify(body), "application/json")) return;
  closeSheet();
  await commit([setting({ backupAt: Date.now() })]);
  draw();
  toast("Backup file saved", { sub: p ? "Remember the password. It cannot be recovered." : "Anyone with the file can read it." });
};
let RB = null;
ACT.restore = async () => {
  const file = await pickFile(".json,application/json");
  if (!file) return;
  let o;
  try { o = JSON.parse(await file.text()); } catch { return toast("That file is not a Chillara backup.", { tone: "warn" }); }
  if (o?.enc) { RB = o; return sheet("This backup has a password", `<form data-f="unlock">${field("Password", input("pass", "", 'type="password" autocomplete="off" autofocus'))}${errLine}<div class="btns foot"><button class="btn main">Open</button></div></form>`); }
  try { takeOver(readBackup(o), "file"); } catch (e) { toast(e.message, { tone: "warn", long: true }); }
};
FORM.unlock = async (form) => { try { takeOver(readBackup(await decrypt(RB, form.pass.value)), "file"); } catch (e) { fail(form, e.message); } };
let TO = null;
// Old backups, new backups and the old app's own data all arrive here.
function takeOver(N, from) {
  if (!N) return;
  for (const t of TABLES) N[t] ||= {};
  const n = vals(N, "txns"), here = vals(state, "txns").filter((t) => !t.demo).length, days = n.map((t) => t.date).sort();
  TO = N;
  sheet(from === "old" ? "Bring in your old Chillara" : "Restore this backup", `<p><b>${plural(n.length, "entry", "entries")}</b>${days.length ? ` from ${niceDate(days[0])} ${days[0].slice(0, 4)} to ${niceDate(days.at(-1))} ${days.at(-1).slice(0, 4)}` : ""}, ${plural(vals(N, "accounts").length, "payment method")}, ${plural(vals(N, "goals").length, "goal")}.</p>${here ? `<p class="note" style="margin-top:12px">You have ${plural(here, "entry", "entries")} here now. Merge keeps both, and what you deleted here stays deleted. Replace swaps yours for the file's.</p>` : ""}<div class="btns" style="margin-top:18px">${here ? '<button class="btn main" data-a="takemerge">Merge</button><button class="btn bad" data-a="takeall">Replace</button>' : '<button class="btn main" data-a="takeall">Bring it in</button>'}<button class="btn" data-a="close">Cancel</button></div>`);
}
async function swap(N, text) {
  const was = state, look = {};
  for (const k of ["theme", "accent", "motion", "sound", "volume", "haptic", "privacy"]) if (conf()[k] !== undefined && state.settings.main?.[k] !== undefined) look[k] = conf()[k];
  N.settings = { main: { ...N.settings.main || {}, ...look, demo: false, id: "main" } };
  // Income from trading existed only as a transfer in version 1, so make sure the category is there.
  if (!vals(N, "cats").some((c) => c.draw)) N.cats = { ...N.cats, trading: { id: "trading", name: "From trading", kind: "income", draw: true, rank: 3, created: Date.now(), u: Date.now() } };
  closeSheet();
  await replaceAll(N);
  await award();
  applyLook();
  Orb.first = true;
  for (const k in shown) delete shown[k];
  go("home");
  draw();
  toast(text, { undo: async () => { await replaceAll(was); applyLook(); } });
}
ACT.takeall = () => swap(TO, `${plural(vals(TO, "txns").length, "entry", "entries")} brought in`);
ACT.takemerge = () => {
  const clean = Object.fromEntries(TABLES.map((t) => [t, Object.fromEntries(Object.entries(state[t]).filter(([, v]) => !v.demo || t === "settings"))]));
  return swap(merge(clean, TO), "Merged");
};
ACT.csv = async () => { if (await saveFile(`chillara-${today()}.csv`, exportCSV(state), "text/csv")) toast("CSV file saved"); };
let CSV = null;
ACT.import = async () => {
  const file = await pickFile(".csv,.tsv,.txt,text/csv");
  if (!file) return;
  const rows = parseCSV(await file.text()), h = Math.max(0, rows.findIndex((r) => { const g = guessMap(r); return g.date >= 0 && (g.amount >= 0 || g.debit >= 0 || g.credit >= 0); }));
  if (rows.length - h < 2) return toast("That file has no rows to import.", { sub: "If it is an Excel file, save it as CSV first.", tone: "warn" });
  CSV = { rows: rows.slice(h), map: guessMap(rows[h]) };
  const o = [["-1", "Not in the file"], ...CSV.rows[0].map((x, i) => [String(i), x || `Column ${i + 1}`])], F = (k, n) => field(n, select("m-" + k, o, String(CSV.map[k])));
  sheet("Check the import", `<form data-f="import" data-l="import"><div class="two">${F("date", "Date")}${field("Date order", select("order", [["dmy", "Day first"], ["mdy", "Month first"]], guessOrder(CSV.rows.slice(1).map((r) => r[CSV.map.date] || ""))))}</div><div class="two">${F("amount", "Amount")}${field("Plain amounts are", select("positive", [["expense", "Spending"], ["income", "Income"]], "expense"))}</div><details><summary>Other columns</summary><div class="stack"><div class="two">${F("debit", "Money out")}${F("credit", "Money in")}</div><div class="two">${F("type", "Kind")}${F("cat", "Category")}</div><div class="two">${F("note", "Note")}${F("account", "Paid with")}</div></div></details>${field("If no payment method is given, use", select("account", accOpts(isSpendable), accs(isSpendable)[0]?.id))}<div id="prev"></div>${errLine}<div class="btns foot"><button class="btn main">Import</button></div></form>`);
  LIVE.import($("#sheet form"));
};
LIVE.import = (form) => {
  const d = data(form), map = { ...CSV.map };
  for (const k of ["date", "amount", "debit", "credit", "type", "cat", "note", "account"]) map[k] = +d["m-" + k];
  const r = CSV.r = buildImport(state, CSV.rows, map, { order: d.order, account: d.account, positive: d.positive, mkId: uid, now: Date.now() });
  $("#prev").innerHTML = `<p><b>${r.add.length} to add</b>, ${r.dups} already here${r.errors.length ? `, ${r.errors.length} cannot be read` : ""}.</p>${r.add.length ? `<ul class="rows">${r.add.slice(0, 4).map((t) => `<li class="row"><span class="t"><b>${esc(t.note || t.type)}</b><small>${niceDate(t.date)} ${t.date.slice(0, 4)}, ${t.type}</small></span><span class="amt">${m(t.amount)}</span></li>`).join("")}</ul>` : ""}${r.accounts.length ? `<p>New payment methods: ${r.accounts.map((a) => esc(a.name) + (LIVE_TYPES.includes(a.type) ? "" : " (not in money left)")).join(", ")}</p>` : ""}${r.cats.length ? `<p>New categories: ${r.cats.map((a) => esc(a.name)).join(", ")}</p>` : ""}${r.errors.length ? `<details><summary>What could not be read</summary><ul>${r.errors.slice(0, 20).map((e) => `<li>Line ${e.line}: ${esc(e.why)}</li>`).join("")}</ul></details>` : ""}`;
};
FORM.import = async (form) => {
  LIVE.import(form);
  const r = CSV.r;
  if (!r.add.length) return fail(form, "There is nothing new to add.");
  closeSheet();
  await save([...r.accounts.map((v) => ({ t: "accounts", id: v.id, v })), ...r.cats.map((v) => ({ t: "cats", id: v.id, v })), ...r.add.map((v) => ({ t: "txns", id: v.id, v }))], `${plural(r.add.length, "entry", "entries")} imported`);
};
let MMS = null;
ACT.mm = () => {
  const ms = [...new Set([monthOf(today()), ...vals(state, "txns").map((t) => monthOf(t.date))])].sort().reverse();
  MMS ||= { ym: ms[0], kind: "android" };
  const p = mmPlan(state, MMS.ym), x = mmFile(state, p.fresh, MMS.kind);
  sheet("Money Manager export", `<form data-f="mm" data-l="mm"><p>For the Money Manager app by Realbyte. Only entries you have not exported before go in, so nothing is added twice.</p><div class="two">${field("Month", select("ym", ms.map((q) => [q, longMonth(q)]), MMS.ym))}${field("Money Manager is on", select("kind", [["android", "Android"], ["iphone", "iPhone"]], MMS.kind))}</div><p class="note"><b>${plural(p.fresh.length, "new entry", "new entries")}</b>${p.changed.length || p.gone ? `. ${p.changed.length + p.gone} changed or deleted since the last export, correct those by hand in Money Manager` : ""}.</p>${p.fresh.length ? `<small>These names must exist there with the same spelling: ${[...x.accounts, ...x.cats, ...x.income].map(esc).join(", ")}.</small>` : ""}<small>${MMS.kind === "android" ? "In Money Manager: More, Backup, Import Excel File, then choose the file. Make a backup there first." : "Rename the file to import.tsv, copy it into the MoneyManager folder with Finder or iTunes, then More, Backup."}</small>${errLine}<div class="btns foot"><button class="btn main"${p.fresh.length ? "" : " disabled"}>Save the file</button></div></form>`);
};
LIVE.mm = (form) => { MMS = { ym: form.ym.value, kind: form.kind.value }; ACT.mm(); };
FORM.mm = async () => {
  const p = mmPlan(state, MMS.ym), ext = window.claude?.use ? "txt" : "tsv";
  if (!await saveFile(`money-manager-${MMS.ym}.${ext}`, mmFile(state, p.fresh, MMS.kind).text, "text/tab-separated-values")) return;
  closeSheet();
  await commit([{ t: "exports", id: "mm:" + MMS.ym, v: mmMark(state, MMS.ym, p.fresh, Date.now()) }]);
  toast(`${plural(p.fresh.length, "entry", "entries")} exported`, { sub: ext === "txt" ? "Rename the file so it ends in .tsv before importing." : "" });
};
ACT.remind = () => sheet("Calendar reminders", `<form data-f="ics"><p>A web page cannot remind you while it is closed, but your phone's calendar can. This saves a file. Open it on your phone to add the reminders.</p>${field("Nightly money check at", input("time", "21:30", 'type="time"'), "Clear the time to leave it out")}<div class="btns foot"><button class="btn main">Save calendar file</button></div></form><small>If your bills change, delete the old reminders before adding a new file.</small>`);
FORM.ics = async (form) => { if (await saveFile("chillara-reminders.ics", calendar(state, today(), form.time.value), "text/calendar")) { closeSheet(); toast("Calendar file saved", { sub: "Open it on your phone to add the reminders." }); } };
ACT.erase = () => confirmSheet("Erase everything?", "Every entry, budget, goal and setting will be deleted. Save a backup first if you might want it back.", "Erase everything", async () => {
  const was = state;
  await replaceAll(emptyState());
  applyLook();
  Orb.first = true;
  go("home");
  draw();
  toast("Everything erased", { undo: async () => { await replaceAll(was); applyLook(); } });
});
