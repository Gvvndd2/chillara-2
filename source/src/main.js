// ---------------------------------------------------------------- frame, routes, keys
const NAV = [["home", "Home", "1"], ["entries", "Entries", "2"], ["add", "Add expense", "N"], ["plan", "Plan", "3"], ["insights", "Insights", "4"]];
const ORDER = ["home", "entries", "plan", "insights", "prefs"], lastTab = { plan: "budgets", insights: "overview" };
let route = "home", onScreen = "";
const LOGO = '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14" fill="var(--wash)"/><path d="M2.600 15c4.500-3 9 2.500 13.400 0s9-2.500 13.400 0a13.500 13.500 0 0 1-26.800 0z" fill="var(--ac)"/><circle cx="16" cy="16" r="14" fill="none" stroke="var(--ac)" stroke-width="2.500" stroke-dasharray="2 2.400"/></svg>';
function nav() {
  const n = $(".nav"), top = route.split("-")[0], ready = accs().length > 0;
  n.hidden = !ready;
  document.body.classList.toggle("bare", !ready);
  if (!n.firstChild) n.innerHTML = `<div class="brand">${LOGO}Chillara</div>` + NAV.map(([k, t, key]) => k === "add" ? `<button class="add" data-a="add" aria-label="Add expense">${icon("plus")}<em>${t}</em><kbd>${key}</kbd></button>` : `<button data-a="tab" data-to="${k}">${icon(k)}<em>${t}</em><kbd>${key}</kbd></button>`).join("");
  $$("[data-to]", n).forEach((b) => b.dataset.to === top ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
}
ACT.tab = (el) => { const t = el.dataset.to; go(lastTab[t] ? `${t}-${lastTab[t]}` : t); };
function read() {
  const h = location.hash.slice(1), [a, b] = h.split("-");
  if (lastTab[a]) { const k = VIEW[h] ? b : lastTab[a]; lastTab[a] = k; return `${a}-${k}`; }
  return VIEW[h] && h !== "welcome" ? h : "home";
}
let openedIn = 0;
let seenDay = today$();
function today$() { return localToday(); }
draw = () => {
  const app = $("#app"), q = $("#q")?.value, ready = accs().length > 0, view = ready ? route : "welcome", same = onScreen === view;
  if (!ready) document.documentElement.dataset.health = "idle";
  app.innerHTML = VIEW[view]();
  if (same || !lively() && motion() === "off") $(".enter")?.classList.remove("enter");
  onScreen = view;
  if (q && $("#q")) $("#q").value = q;
  nav();
  const cv = $(".orb canvas");
  if (cv) Orb.mount(cv, ready ? dayPlan(state, today()) : { fill: 0.58, health: "ok" });
  const tb = $(".tabs"), on = tb && $("[aria-current]", tb);
  if (on) tb.scrollLeft = on.offsetLeft - (tb.clientWidth - on.offsetWidth) / 2;
  runChart();
  whatIfOut();
  if (same) roll(app); else for (const el of $$("[data-n]", app)) { if (shown[el.dataset.n] !== undefined && lively()) { roll(app); break; } shown[el.dataset.n] = el.textContent; }
  document.title = ready && view === "home" ? "Chillara 2" : `${{ entries: "Entries", prefs: "Settings", welcome: "Welcome" }[view] || (view.startsWith("plan") ? "Plan" : view.startsWith("insights") ? "Insights" : "Chillara")}, Chillara 2`;
};
addEventListener("hashchange", () => {
  SAID = null;
  const was = ORDER.indexOf(route.split("-")[0]);
  route = read();
  const now = ORDER.indexOf(route.split("-")[0]);
  document.documentElement.style.setProperty("--dir", Math.sign(now - was));
  draw();
  scrollTo(0, 0);
});

document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-a]");
  if (!b || b.disabled) return;
  const fn = ACT[b.dataset.a];
  if (fn) Promise.resolve(fn(b)).catch((err) => { console.error(err); if (!$("#toast").matches(":popover-open")) toast("That did not save. Nothing was changed.", { tone: "warn" }); });
});
let sending = false;
document.addEventListener("submit", async (e) => {
  const fm = e.target, fn = FORM[fm.dataset.f];
  e.preventDefault();
  if (!fn || sending) return;
  sending = true;                                   // a double tap must not save twice
  const err = $(".err", fm);
  if (err) err.hidden = true;
  try { await fn(fm); } catch (x) { console.error(x); } finally { sending = false; }
});
// Enter sends. Shift and Enter starts a new line. Some phone keyboards only report the line break, so both are caught.
document.addEventListener("beforeinput", (e) => { if (e.target.id === "q" && e.inputType === "insertLineBreak" && !shiftDown) { e.preventDefault(); e.target.form.requestSubmit(); } });
let shiftDown = false;
document.addEventListener("keydown", (e) => { shiftDown = e.shiftKey; if (e.target.id === "q" && e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.target.form.requestSubmit(); } }, true);
document.addEventListener("input", (e) => {
  const el = e.target;
  if (el.id === "q" && !CSS.supports("field-sizing", "content")) { el.style.height = "auto"; el.style.height = Math.min(140, el.scrollHeight) + "px"; }
  if (el.id === "find") { Q.q = el.value; Q.n = 80; $("#results").innerHTML = resultList(); return; }
  if (el.dataset.cut) { cuts[el.dataset.cut] = +el.value; whatIfOut(); return; }
  const fm = el.closest("form[data-l]");
  if (fm) LIVE[fm.dataset.l]?.(fm, el);
});
$("#sheet").addEventListener("click", (e) => { if (e.target.id === "sheet") closeSheet(); });
$("#recap").addEventListener("keydown", (e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); ACT.rstep({ dataset: { v: e.key === "ArrowRight" ? 1 : -1 } }); } });
document.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase(), typing = e.target.closest?.("input:not([type=radio],[type=checkbox],[type=range]),textarea,select");
  if (!accs().length || $("dialog[open]")) return;
  if ((e.ctrlKey || e.metaKey) && k === "z" && !e.shiftKey && !typing) { if (undoOps) { e.preventDefault(); ACT.undo(); } return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (typing) { if (k === "escape") e.target.blur(); return; }
  const does = { n: () => ACT.add(), "/": () => { if (route !== "entries") location.hash = "entries"; setTimeout(() => $("#find")?.focus(), route === "entries" ? 0 : 30); }, q: () => { if (route !== "home") location.hash = "home"; setTimeout(() => $("#q")?.focus(), 30); }, p: ACT.priv, "?": () => sheet("Keyboard", `<div class="keysl">${KEYS.map(([a, t]) => `<kbd>${a}</kbd><span>${t}</span>`).join("")}</div>`), 1: () => go("home"), 2: () => go("entries"), 3: () => go("plan-" + lastTab.plan), 4: () => go("insights-" + lastTab.insights) }[k];
  if (does) { e.preventDefault(); does(); }
});
let wide;
addEventListener("resize", () => { clearTimeout(wide); wide = setTimeout(() => { if (Orb.cv?.isConnected) { Orb.size(); Orb.kick(); } runChart(); }, 120); });
// Back from the background: the day or month may have changed.
document.addEventListener("visibilitychange", async () => {
  if (document.hidden) return;
  Orb.kick();
  if (today$() !== seenDay) { seenDay = today$(); Orb.first = true; if (accs().length) await autoLog(); draw(); }
});
setInterval(() => { if (!document.hidden && today$() !== seenDay) document.dispatchEvent(new Event("visibilitychange")); }, 6e4);
for (const q of ["(prefers-color-scheme: dark)", "(prefers-reduced-motion: reduce)"]) matchMedia(q).addEventListener("change", () => { applyLook(); draw(); });
new MutationObserver(() => { if ((conf().theme || "auto") === "auto" && document.documentElement.dataset.mode !== (isDark() ? "dark" : "light")) applyLook(); }).observe(document.documentElement, { attributeFilter: ["data-theme"] });

// First paint uses the remembered look, before storage opens.
try { const l = JSON.parse(device.get("look") || "null"); if (l) { state = { ...state, settings: { main: { id: "main", ...l, motion: l.motion || undefined } } }; } } catch {}
applyLook();
(async () => {
  // A change from another tab or device. Never pull a form out from under your fingers: wait until it is closed or left.
  let stale = false;
  const catchUp = () => {
    const el = document.activeElement, quick = el?.id === "q";
    if ($("dialog[open]") || !quick && el?.closest?.("#app form,#find")) { stale = true; return; }
    stale = false;
    const at = quick ? el.selectionStart : 0;
    draw();
    if (quick) { $("#q")?.focus({ preventScroll: true }); $("#q")?.setSelectionRange(at, at); }
  };
  onOutside = () => { applyLook(); catchUp(); };
  for (const id of ["#sheet", "#recap"]) $(id).addEventListener("close", () => stale && setTimeout(catchUp, 0));
  document.addEventListener("focusout", () => stale && setTimeout(catchUp, 0));
  onFail = (text) => toast(text, { tone: "warn", long: true });
  const quick = readCopy(), sign = (S) => TABLES.map((t) => Object.values(S[t]).reduce((a, r) => a + (r.u || 0) % 1e9 + 1, 0)).join();
  route = read();
  if (quick) { state = quick; applyLook(); draw(); }
  const seen = quick && sign(quick), shownAs = route;
  await openStore();
  applyLook();
  if (accs().length) await autoLog();
  if (!quick || sign(state) !== seen) quick && route === shownAs ? catchUp() : draw();
  openedIn = Math.round(performance.now());
  // The first Chillara's data matters only before this one has any, so it never holds up a normal opening.
  setTimeout(() => readOld().then((o) => { if ((oldData = o) && (!accs().length || route === "prefs")) catchUp(); }), accs().length ? 4000 : 0);
  if (mode === "memory") toast("This browser is not saving your entries.", { sub: "Open the page in a normal window, not a private one.", tone: "warn", long: true });
  if (!conf().demo && vals(state, "txns").length > 20 && Date.now() - (+conf().backupAt || +conf().askedAt || 0) > 14 * 864e5 && mode !== "cloud") { await commit([setting({ askedAt: Date.now() })]); toast("Two weeks without a backup.", { act: { a: "backup", text: "Save one" }, long: true }); }
})();
