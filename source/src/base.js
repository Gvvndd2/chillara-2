// Shared helpers: state access, saving with undo, messages, sheets, form pieces.
const ACT = {}, FORM = {}, VIEW = {}, LIVE = {};
const S = () => state, today = () => localToday(), conf = () => cfg(state), f = (v) => fmt(v, conf());
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const uid = () => crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)];
const amountIn = (v) => v ? plain(v, conf().dec) : "";
// "120+45.50" is allowed, because bills are often two things
function money(text) {
  const parts = String(text ?? "").trim().replace(/\+\s*$/, "").split("+").map((x) => parseMoney(x, conf().dec));
  return parts.some((x) => x === null) ? null : parts.reduce((a, b) => a + b, 0);
}
const m = (v, key) => `<span class="m num"${key ? ` data-n="${esc(key)}"` : ""}>${typeof v === "number" ? f(v) : v}</span>`;
// Two amounts side by side, small enough to stay on one line on a phone.
const pair = (list) => { const n = Math.max(...list.map(([, v]) => f(v).length)), z = n <= 7 ? 28 : n <= 9 ? 23 : n <= 11 ? 19 : 15; return `<div class="two">${list.map(([t, v, k]) => `<div><span class="dim">${esc(t)}</span><p class="big" style="font-size:${z}px;white-space:nowrap">${m(v, k)}</p></div>`).join("")}</div>`; };
const byRank = (a, b) => (a.rank ?? 99) - (b.rank ?? 99) || (a.created || 0) - (b.created || 0);
const accs = (fn = () => true) => vals(state, "accounts").filter((a) => !a.archived && a.type !== "before" && fn(a)).sort(byRank);
const cats = (kind = "expense") => vals(state, "cats").filter((c) => c.kind === kind && !c.archived).sort(byRank);
const catName = (id) => state.cats[id]?.name || "Removed category", accName = (id) => state.accounts[id]?.name || "Removed method";
const friendAcc = () => vals(state, "accounts").find((a) => a.type === "friends");
const beforeAcc = () => vals(state, "accounts").find((a) => a.type === "before");
const nowTime = () => clockOf(new Date());
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const dayName = (d) => { const n = diffDays(d, today()); return n === 0 ? "Today" : n === 1 ? "Yesterday" : n === -1 ? "Tomorrow" : `${WD[weekday(d)]} ${niceDate(d)}${d.slice(0, 4) === today().slice(0, 4) ? "" : " " + d.slice(0, 4)}`; };
const FULLMON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const longMonth = (ym) => FULLMON[+ym.slice(5) - 1] + (ym.slice(0, 4) === today().slice(0, 4) ? "" : " " + ym.slice(0, 4));
const rec = (t, o) => { const id = o.id || uid(); return { t, id, v: { created: Date.now(), ...o, id } }; };
const setting = (o) => ({ t: "settings", id: "main", v: { ...state.settings.main || {}, ...o, id: "main" } });
const device = { get(k) { try { return localStorage.getItem("chillara2." + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem("chillara2." + k, v); } catch {} } };

const P = {
  home: "M4 11.500 12 5l8 6.500V19a1 1 0 0 1-1 1h-4.500v-5.500h-5V20H5a1 1 0 0 1-1-1z", entries: "M9 6h11M9 12h11M9 18h7M4.500 6h.01M4.500 12h.01M4.500 18h.01",
  plan: "M12 3.500a8.500 8.500 0 1 0 8.500 8.500M12 8a4 4 0 1 0 4 4M12 12l7-7M16 4.500V8h3.500", insights: "M4 20V12M9.500 20V5M15 20v-9M20.500 20V8",
  up: "M12 19V5.500M6 11l6-6 6 6", plus: "M12 5v14M5 12h14", x: "M6 6l12 12M18 6 6 18", back: "M15 5l-7 7 7 7", down: "M5 9l7 7 7-7", right: "M9 5l7 7-7 7", search: "M11 4.500a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM16 16l4.500 4.500",
  gear: "M4 7h9M17.500 7H20M4 17h2.500M11 17h9M15.200 4.800a2.200 2.200 0 1 0 0 4.400 2.200 2.200 0 0 0 0-4.400zM8.800 14.800a2.200 2.200 0 1 0 0 4.400 2.200 2.200 0 0 0 0-4.400z",
  eye: "M2.500 12S6 5.800 12 5.800 21.500 12 21.500 12 18 18.200 12 18.200 2.500 12 2.500 12zM12 9.300a2.700 2.700 0 1 0 0 5.400 2.700 2.700 0 0 0 0-5.400z", hide: "M4 4l16 16M9.500 6.200A9 9 0 0 1 12 5.800c6 0 9.500 6.200 9.500 6.200a17 17 0 0 1-3 3.700M6 8a16 16 0 0 0-3.500 4S6 18.200 12 18.200a9 9 0 0 0 4-.9",
  edit: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4", trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13", check: "M5 12.500l4.500 4.500L19 7.500", flame: "M12 3c.8 4 5 5.600 5 10.200a5 5 0 0 1-10 0c0-2 1-3.200 2-4.200.4 1.500 1.200 2 1.800 2C11.500 8.500 10.800 5.500 12 3z",
  clock: "M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM12 7.500V12l3 2", warn: "M12 4 2.800 19.500h18.400zM12 10v4M12 16.800h.01", trend: "M4 16l5-5 4 3.500 7-8M15 6.500h5v5", split: "M12 3.500v17M4 8h5M4 12h5M4 16h5M15 8h5M15 12h5M15 16h5", spark: "M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3", play: "M8 5l11 7-11 7z", cup: "M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1.500 4.500 3.500 4.500M17 6h3c0 3-1.500 4.500-3.500 4.500M12 14v4M8.500 20h7", moon: "M19 14.500A7.500 7.500 0 1 1 9.500 5a6 6 0 0 0 9.500 9.500z",
  in: "M12 4v10M8 10.500l4 4 4-4M5 19.500h14", move: "M5 9h13l-3-3M19 15H6l3 3", friends: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.500 19c0-3 2.500-5 5.500-5s5.500 2 5.500 5M16 5.300a3 3 0 0 1 0 5.500M17.300 14.300c2 .7 3.200 2.400 3.200 4.700", repeat: "M5 11V9.500A2.500 2.500 0 0 1 7.500 7H18l-3-3M19 13v1.500a2.500 2.500 0 0 1-2.500 2.500H6l3 3", card: "M3.500 6.500h17v11h-17zM3.500 10.500h17M7 14.500h3",
  food: "M4 11.500h16a8 8 0 0 1-5 7.400V20H9v-1.100a8 8 0 0 1-5-7.400zM9.500 8c0-1.500 1-1.500 1-3M14 8c0-1.500 1-1.500 1-3", travel: "M5.500 5h13v11.500h-13zM5.500 11h13M8 16.500V19M16 16.500V19M8.700 13.800h.01M15.300 13.800h.01", outings: "M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM15.500 8.500l-2 5-5 2 2-5z", college: "M4 6c3-1 6-1 8 1 2-2 5-2 8-1v12.500c-3-1-6-1-8 1-2-2-5-2-8-1zM12 7v12", phone: "M8 3.500h8a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1zM11 17.500h2", shopping: "M5.500 8.500h13l1 11.500h-15zM9 8.500V7.500a3 3 0 0 1 6 0v1", health: "M12 20S4 15 4 9.700A4.200 4.200 0 0 1 12 7.600a4.200 4.200 0 0 1 8 2.100C20 15 12 20 12 20z",
  other: "M6 12h.01M12 12h.01M18 12h.01", unrecorded: "M9.500 9a2.500 2.500 0 1 1 3.500 2.300c-.7.400-1 .900-1 1.900M12 17h.01", gift: "M4 9h16v4H4zM6 13v7h12v-7M12 9v11M12 9C10 9 8 8 8 6.500S10.500 4 12 9c1.500-5 4-4 4-2.500S14 9 12 9z", gym: "M6.500 8v8M3.500 10v4M17.500 8v8M20.500 10v4M6.500 12h11", music: "M9 18V6l10-2v12M6.500 15.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM16.500 13.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z", coffee: "M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10.500h1.500a2.500 2.500 0 0 1 0 5H16M8 6V4M12.500 6V4", game: "M8 8h8a5 5 0 0 1 5 5c0 2.500-1 4.500-2.500 4.500S16 15 15 15H9c-1 0-2 2.500-3.500 2.500S3 15.500 3 13a5 5 0 0 1 5-5zM8 10.500v3M6.500 12h3M16 12h.01", car: "M4 15v-3l2-5h12l2 5v3zM4 12h16M7 15v2.500M17 15v2.500", plane: "M3 13l18-8-6 16-3-7z", scissors: "M6.500 5a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM6.500 14a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM8.500 9 20 17M8.500 15 20 7", bolt: "M13 3 5 14h6l-1 7 8-11h-6z", house: "M4 11.500 12 5l8 6.500V20H4zM10 20v-5h4v5", pet: "M12 12c-2.500 0-5 3-5 5.200S9 20 12 20s5-.6 5-2.800S14.500 12 12 12zM6 9h.01M10 6h.01M14 6h.01M18 9h.01", home2: "M12 4v10M8 10.500l4 4 4-4M5 19.500h14"
};
const icon = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;
const CAT_ICONS = ["food", "coffee", "travel", "car", "plane", "outings", "game", "music", "college", "phone", "bolt", "house", "shopping", "gift", "health", "gym", "scissors", "pet", "friends", "other"];
const HINT = [[/food|mess|meal|snack|chai/i, "food"], [/travel|bus|train|auto|fuel/i, "travel"], [/shop|cloth/i, "shopping"], [/health|medic/i, "health"], [/gym|fit/i, "gym"], [/phone|recharge|subscr/i, "phone"], [/stud|book|college/i, "college"], [/gift/i, "gift"], [/rent|home|hostel/i, "house"]];
function catIcon(id) {
  const c = state.cats[id];
  if (!c) return icon("other");
  if (c.icon && P[c.icon]) return icon(c.icon);
  if (c.kind === "income") return icon(c.id === "gift" ? "gift" : c.draw ? "trend" : "in");
  if (P[c.id] && CAT_ICONS.concat("unrecorded").includes(c.id)) return icon(c.id);
  const h = HINT.find(([re]) => re.test(c.name));
  return h ? icon(h[1]) : `<span aria-hidden="true">${esc([...c.name][0]?.toUpperCase() || "?")}</span>`;
}
const coin = (id, cls = "", p) => `<span class="coin ${cls}"${p === undefined ? "" : ` style="--p:${Math.min(100, p)}"`}>${catIcon(id)}</span>`;
const icoin = (n, cls = "") => `<span class="coin ${cls}">${icon(n)}</span>`;

// ---- drawing
let draw = () => {};
const go = (r) => { closeSheet(); if ($("#recap").open) $("#recap").close(); if (location.hash === "#" + r) { draw(); scrollTo(0, 0); } else location.hash = r; };
ACT.go = (el) => go(el.dataset.to);

// ---- messages
let undoOps = null, toastTimer;
function toast(text, { sub, tone = "", undo, act, long, stay } = {}) {
  const t = $("#toast");
  undoOps = undo || null;
  t.className = tone;
  t.innerHTML = `<p>${esc(text)}${sub ? `<small>${esc(sub)}</small>` : ""}</p>${act ? `<button data-a="${act.a}" data-id="${esc(act.id || "")}">${esc(act.text)}</button>` : ""}${undo ? '<button data-a="undo">Undo</button>' : ""}`;
  try { if (t.matches(":popover-open")) t.hidePopover(); t.showPopover(); } catch {}
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, stay ? 6e4 : undo || long ? 8000 : 4500);
}
const hideToast = () => { try { $("#toast").hidePopover(); } catch {} };
ACT.undo = async () => {
  const u = undoOps;
  undoOps = null;
  hideToast();
  if (!u) return;
  if (typeof u === "function") await u(); else await commit(u);
  draw();
  Orb.splash(6);
  toast("Undone.");
};

/* Save changes, then react: budget warnings, goals reached, badges, sound.
   Saving always finishes first. Effects only ever start afterwards. */
async function save(ops, text, o = {}) {
  const before = state, d = today(), ym = monthOf(d);
  let back;
  try { back = await commit(ops); } catch (e) {
    console.error(e);
    toast("That did not save.", { sub: e?.code === "invalid_argument" ? "Only the owner of this page can save here." : e?.code === "quota_exceeded" ? "The online storage is full. Save a backup from Settings." : "Your device may be out of space or offline. Nothing was changed.", tone: "warn", long: true });
    throw e;
  }
  const over = crossings(before, state, ym)[0];
  const hit = vals(state, "goals").find((g) => goalState(state, g, d).left === 0 && before.goals[g.id] && goalState(before, before.goals[g.id], d).left > 0);
  const got = vals(state, "txns").length || vals(state, "impulses").length ? badgeState(state, d).filter((b) => b.due) : [];
  if (got.length) await commit(got.map((b) => ({ t: "badges", id: b.id, v: { id: b.id, at: Date.now(), ...(conf().demo ? { demo: true } : {}) } }))).catch(() => {});
  draw();
  if (o.after) o.after();
  const mile = got.find((b) => b.streak), party = hit || mile;
  let sub, tone = "";
  if (party) { confetti(); sound("goal"); buzz([20, 40, 20, 40, 60]); sub = hit ? `${hit.name} is fully funded.` : `Badge earned: ${mile.name}.`; }
  else if (over) {
    tone = "warn"; sound("warning"); buzz([30, 60, 30]);
    sub = over.level === "near" ? `${catName(over.cat)} is at ${pctOf(over)}% of its budget.` : over.level === "full" ? `${catName(over.cat)} has used its whole budget.` : `${catName(over.cat)} is ${f(over.spent - over.limit)} over budget.`;
  } else {
    if (o.sound) sound(o.sound);
    if (o.sound) buzz(o.sound === "deleted" ? 18 : 10);
    if (got.length) sub = `Badge earned: ${got[0].name}.`;
  }
  if (o.info) sub = sub ? `${o.info}. ${sub}` : o.info;
  if (text || sub) toast(text || sub, { sub: text ? sub : "", tone, undo: o.undo === false ? null : back, act: o.act });
  return back;
}

// Badges already earned by data that arrives in one go (sample, restore) are added without a celebration.
async function award() {
  const got = badgeState(state, today()).filter((b) => b.due);
  if (got.length) await commit(got.map((b) => ({ t: "badges", id: b.id, v: { id: b.id, at: Date.now(), ...(conf().demo ? { demo: true } : {}) } }))).catch(() => {});
}

// ---- sheets
function sheet(title, body) {
  const d = $("#sheet");
  d.innerHTML = `<header><h2 id="sh">${esc(title)}</h2><button class="icb" data-a="close" aria-label="Close">${icon("x")}</button></header><div class="body">${body}</div>`;
  if (!d.open) d.showModal();
  d.scrollTop = 0;
  $("[autofocus]", d)?.focus();
  return d;
}
let shut = { at: -1e4 };                            // when and where a tap last closed a sheet
const closeSheet = () => { const d = $("#sheet"); if (d.open) { d.close(); shut = { at: performance.now(), x: lastTap.x, y: lastTap.y }; } };
const lastTap = { x: -99, y: -99 };
addEventListener("pointerdown", (e) => { lastTap.x = e.clientX; lastTap.y = e.clientY; }, true);
ACT.close = closeSheet;
let sureFn = null;
function confirmSheet(title, text, yes, fn) {
  sureFn = fn;
  sheet(title, `<p>${esc(text)}</p><div class="btns" style="margin-top:18px"><button class="btn bad" data-a="sure">${esc(yes)}</button><button class="btn" data-a="close">Cancel</button></div>`);
}
ACT.sure = async () => { const fn = sureFn; sureFn = null; closeSheet(); await fn?.(); };
const fail = (form, text) => { const e = $(".err", form); e.textContent = text; e.hidden = false; e.scrollIntoView({ block: "nearest" }); };

// ---- form pieces
const errLine = '<p class="err" role="alert" hidden></p>';
const field = (label, inner, hint) => `<label class="field"><span>${esc(label)}</span>${inner}${hint ? `<small>${esc(hint)}</small>` : ""}</label>`;
const input = (name, value = "", attrs = "") => `<input name="${name}" id="i-${name}" value="${esc(value)}" autocomplete="off" ${attrs}>`;
const moneyIn = (name, value, attrs = "") => input(name, value ? amountIn(value) : "", `inputmode="decimal" placeholder="0" ${attrs}`);
const select = (name, opts, cur, attrs = "") => `<select name="${name}" id="i-${name}" ${attrs}>${opts.map(([v, t]) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(t)}</option>`).join("")}</select>`;
const check = (name, text, on, hint, attrs = "") => `<label class="check"><span>${esc(text)}${hint ? `<small>${esc(hint)}</small>` : ""}</span><input type="checkbox" role="switch" name="${name}" id="i-${name}"${on ? " checked" : ""} ${attrs}></label>`;
const opts = (name, list, cur, legend, cls = "") => `<fieldset><legend${cls.includes("quiet") ? ' class="sr"' : ""}>${esc(legend)}</legend><div class="opts ${cls}">${list.map(([v, t]) => `<label><input type="radio" name="${name}" value="${esc(v)}"${v === cur ? " checked" : ""}><span>${esc(t)}</span></label>`).join("")}</div></fieldset>`;
const catPick = (kind, cur, name = "cat") => `<fieldset><legend class="sr">Category</legend><div class="pickc">${withKept(cats(kind).filter((c) => c.id !== "unrecorded"), state.cats[cur]).map((c) => `<label><input type="radio" name="${name}" value="${esc(c.id)}"${c.id === cur ? " checked" : ""}>${coin(c.id)}<em>${esc(c.name)}</em></label>`).join("")}</div></fieldset>`;
const withKept = (list, kept) => kept && !list.includes(kept) ? [...list, kept] : list;
const accOpts = (fn, cur) => withKept(accs(fn), state.accounts[cur]).map((a) => [a.id, a.name]);
const data = (form) => Object.fromEntries(new FormData(form));
const bar = (w, cls = "", at) => `<span class="bar ${cls}"><b style="--w:${Math.max(0, Math.min(100, w))}"></b>${at === undefined ? "" : `<u style="--at:${Math.min(99, at)}"></u>`}</span>`;
const empty = (ic, title, text, btns = "") => `<div class="empty">${icoin(ic)}<h3>${esc(title)}</h3><p>${esc(text)}</p>${btns ? `<div class="btns">${btns}</div>` : ""}</div>`;
const panel = (title, body, side = "", cls = "") => `<section class="panel tilt ${cls}">${title ? `<header><h2>${esc(title)}</h2>${side}</header>` : ""}${body}</section>`;
const tabs = (base, list, cur) => `<div class="tabs" role="navigation" aria-label="Sections">${list.map(([k, t]) => `<button data-a="go" data-to="${base}-${k}"${k === cur ? ' aria-current="page"' : ""}>${esc(t)}</button>`).join("")}</div>`;

// ---- files
async function saveFile(name, text, type = "text/plain") {
  if (window.claude?.use) {
    const d = await window.claude.use("downloads").catch(() => null);
    if (d) { try { await d.save({ filename: name, data: new Blob([text], { type }) }); return true; } catch { toast("The file was not saved.", { sub: "Try again and accept the download." }); return false; } }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: type + ";charset=utf-8" }));
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
  return true;
}
const pickFile = (accept) => new Promise((ok) => {
  const i = document.createElement("input");
  i.type = "file"; i.accept = accept;
  i.onchange = () => ok(i.files[0] || null);
  i.click();
});
