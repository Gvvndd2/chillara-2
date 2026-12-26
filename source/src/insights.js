const SIGHTS = [["overview", "Overview"], ["calendar", "Calendar"], ["whatif", "What if"], ["review", "Weekly review"], ["badges", "Badges"]];
let IM = null, dayPick = null, cuts = {};
const im = () => IM && IM <= monthOf(today()) ? IM : monthOf(today());
const sightPage = (k, body) => `<header class="top"><h1>Insights</h1>${headBtns()}</header>${demoBar()}${tabs("insights", SIGHTS, k)}<div class="stack enter">${body}</div>`;
const monthPick = () => { const c = im(), first = vals(state, "txns").map((t) => t.date).sort()[0] || today(); return `<div class="month"><button class="icb" data-a="im" data-v="-1" aria-label="Previous month"${c <= monthOf(first) ? " disabled" : ""}>${icon("back")}</button><b>${longMonth(c)}</b><button class="icb" data-a="im" data-v="1" aria-label="Next month"${c >= monthOf(today()) ? " disabled" : ""}>${icon("right")}</button></div>`; };
ACT.im = (el) => { IM = addMonths(im(), +el.dataset.v); dayPick = null; draw(); };
const has = () => vals(state, "txns").some((t) => t.type === "expense");

// ---------------------------------------------------------------- overview
VIEW["insights-overview"] = () => {
  if (!has()) return sightPage("overview", panel("", empty("insights", "Nothing to read yet", "Log a few days of spending. Patterns start showing after about five entries.", '<button class="btn main" data-a="add">Add an expense</button>')));
  const c = im(), d = today(), now = c === monthOf(d), s = monthStats(state, c, d), r = monthReport(state, c, d), list = r.cats.filter((x) => x.v > 0), top = list[0]?.v || 1, lab = r.labels, want = lab.want + lab.regret, tot = Math.max(1, lab.need + want + Math.max(0, lab.none)), ins = now ? insights(state, d) : { out: [], need: 0 };
  const six = trend(state, d, 6).filter((x, i, a) => a.slice(0, i + 1).some((y) => y.spent > 0)), hi = Math.max(1, ...six.map((x) => x.spent));
  return sightPage("overview", `${monthPick()}<div class="two-up"><div class="stack">
  <section class="panel tilt"><span class="dim">Spent</span><p class="big">${m(s.spent, "ov-spent")}</p><p class="dim">${s.diff === null ? "No earlier month to compare with." : `${m(Math.abs(s.diff))} ${s.diff > 0 ? "more" : s.diff < 0 ? "less" : "difference"} than ${longMonth(addMonths(c, -1))}${s.partial ? " by the same day" : ""}.`}</p><div class="btns" style="margin-top:14px"><button class="btn main sm" data-a="recap" data-id="${c}">${icon("play")}Watch the recap</button></div></section>
  ${panel("By category", list.length ? `<div class="grow">${list.map((x) => `<button class="cat" data-a="seecat" data-id="${esc(x.cat)}">${coin(x.cat)}<span><b>${esc(x.name)}</b><span class="amt">${m(x.v)}</span></span><span style="align-items:center">${bar(x.v * 100 / top).replace('class="bar', 'style="flex:1" class="bar')}<small style="width:38px;text-align:end">${x.pct}%</small></span></button>`).join("")}</div>` : `<p class="dim">Nothing spent in ${longMonth(c)}.</p>`)}</div>
  <div class="stack">${ins.out.length ? panel("What stands out", ins.out.map(insightRow).join("")) : ins.need ? panel("What stands out", `<p class="dim">${plural(ins.need, "more expense")} and this starts finding patterns.</p>`) : ""}
  ${panel("Day by day", `<div class="chart" id="run" data-ym="${c}"></div><div class="legend"><span><i></i>${longMonth(c)}</span><span><i class="b"></i>${longMonth(addMonths(c, -1))}</span></div>`)}
  ${panel("Needs and wants", `<div class="split" role="img" aria-label="Needs ${Math.round(lab.need * 100 / tot)}%, wants ${Math.round(want * 100 / tot)}%">${[["", lab.need], ["b", want], ["c", lab.none]].filter((x) => x[1] > 0).map(([k, v]) => `<i class="${k}" style="--w:${v * 100 / tot}"></i>`).join("")}</div><div class="legend" style="margin-top:10px"><span><i></i>Needs ${m(lab.need)}, ${Math.round(lab.need * 100 / tot)}%</span><span><i class="b"></i>Wants ${m(want)}, ${Math.round(want * 100 / tot)}%</span>${lab.none > 0 ? `<span>Not marked ${m(lab.none)}</span>` : ""}</div>`)}
  ${six.length > 1 ? panel("Month by month", `<div class="cols grow">${six.map((x) => `<button class="col" data-a="tomonth" data-id="${x.ym}"${x.ym === c ? ' aria-current="true"' : ""} aria-label="${longMonth(x.ym)}, ${f(x.spent)}"><span><i style="--w:${x.spent * 100 / hi}"></i></span><em style="font-style:normal;text-align:center">${niceMonth(x.ym).slice(0, 3)}<br><span class="m" style="display:inline">${short(x.spent)}</span></em></button>`).join("")}</div>`) : ""}</div></div>`);
};
const short = (v) => { const r = v / 100, c = f(0).replace(/[\d.,\s]/g, ""); return r >= 1e7 ? `${c}${(r / 1e7).toFixed(1)}Cr` : r >= 1e5 ? `${c}${(r / 1e5).toFixed(1)}L` : r >= 1e4 ? `${c}${Math.round(r / 1e3)}k` : r >= 1e3 ? `${c}${+(r / 1e3).toFixed(1)}k` : `${c}${Math.round(r)}`; };
ACT.tomonth = (el) => { IM = el.dataset.id; draw(); };
ACT.seecat = (el) => { const c = im(), t = monthOf(today()); Q = { ...Q0, cat: el.dataset.id, when: c === t ? "month" : c === addMonths(t, -1) ? "last" : "" }; go("entries"); };

// Running total this month against last month.
function runChart() {
  const el = $("#run");
  if (!el) return;
  const c = el.dataset.ym, d = today(), last = addMonths(c, -1), W = Math.max(240, el.clientWidth), H = 190, L = 44, R = 8, T = 12, B = 24, n = Math.max(daysIn(c), daysIn(last));
  const line = (ym, end) => { const by = {}, out = []; eachSpend(state, ym + "-01", end, (_, v, t) => { by[+t.date.slice(8)] = (by[+t.date.slice(8)] || 0) + v; }); let s = 0; for (let i = 1; i <= +end.slice(8); i++) out.push(s += by[i] || 0); return out; };
  const a = line(c, c === monthOf(d) ? d : monthRange(c)[1]), b = line(last, monthRange(last)[1]), top = nice(Math.max(1e4, ...a, ...b)), x = (i) => L + (W - L - R) * i / (n - 1), y = (v) => T + (H - T - B) * (1 - Math.max(0, v) / top), path = (l) => l.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Running total: ${f(a.at(-1) || 0)} so far, against ${f(b[a.length - 1] ?? b.at(-1) ?? 0)} by the same day last month">
  ${[0, 0.5, 1].map((k) => `<line x1="${L}" x2="${W - R}" y1="${y(top * k)}" y2="${y(top * k)}" stroke="var(--line)"/><text class="m" x="${L - 8}" y="${y(top * k) + 4}" text-anchor="end">${short(top * k)}</text>`).join("")}${[1, 10, 20, n].map((k) => `<text x="${x(k - 1)}" y="${H - 4}" text-anchor="${k === 1 ? "start" : k === n ? "end" : "middle"}">${k}</text>`).join("")}
  <path d="${path(b)}" fill="none" stroke="var(--mid)" stroke-width="2" stroke-linejoin="round"/><path id="ln" d="${path(a)}" fill="none" stroke="var(--act)" stroke-width="2.500" stroke-linejoin="round" stroke-linecap="round" pathLength="1"/><circle cx="${x(a.length - 1)}" cy="${y(a.at(-1) || 0)}" r="5" fill="var(--act)" stroke="var(--card)" stroke-width="2"/>
  <g id="cross" hidden><line id="cl" y1="${T}" y2="${H - B}" stroke="var(--dim)"/><circle id="ca" r="4.500" fill="var(--act)" stroke="var(--card)" stroke-width="2"/></g></svg><div class="tip" hidden></div>`;
  if (lively()) $("#ln").animate([{ strokeDasharray: "1", strokeDashoffset: 1 }, { strokeDasharray: "1", strokeDashoffset: 0 }], { duration: 300, easing: "ease-out" });
  const tip = $(".tip", el), cross = $("#cross"), hide = () => { tip.hidden = true; cross.setAttribute("hidden", ""); };
  el.onpointermove = el.onpointerdown = (e) => {
    const r = el.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.round((e.clientX - r.x - L) / (W - L - R) * (n - 1))));
    cross.removeAttribute("hidden");
    $("#cl").setAttribute("x1", x(i)); $("#cl").setAttribute("x2", x(i));
    $("#ca").style.display = a[i] === undefined ? "none" : "";
    if (a[i] !== undefined) { $("#ca").setAttribute("cx", x(i)); $("#ca").setAttribute("cy", y(a[i])); }
    tip.hidden = false;
    tip.innerHTML = `<b>Day ${i + 1}</b><br>${a[i] === undefined ? "" : `${niceMonth(c).slice(0, 3)} ${m(a[i])}<br>`}${b[i] === undefined ? "" : `${niceMonth(last).slice(0, 3)} ${m(b[i])}`}`;
    tip.style.left = Math.max(66, Math.min(W - 66, x(i))) + "px";
  };
  el.onpointerleave = hide;
}
const nice = (v) => { const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= v); };

// ---------------------------------------------------------------- calendar
VIEW["insights-calendar"] = () => {
  const c = im(), d = today(), [a, z] = monthRange(c), by = {}, start = weekday(a) === 0 ? 6 : weekday(a) - 1;
  eachSpend(state, a, z, (_, v, t) => { by[t.date] = (by[t.date] || 0) + v; });
  const top = Math.max(1, ...Object.values(by)), quiet = Object.keys(state.checkins).filter((x) => x >= a && x <= z && !by[x]).length, pick = dayPick && monthOf(dayPick) === c ? dayPick : c === monthOf(d) ? d : null;
  const shade = (v) => v > 0 ? 14 + Math.round(86 * (v / top) ** 0.7) : 0;
  const l = pick ? vals(state, "txns").filter((t) => t.date === pick).sort((x, y) => y.created - x.created) : [];
  return sightPage("calendar", `${monthPick()}<div class="two-up">${panel("", `<div class="heat">${["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((x) => `<span>${x}</span>`).join("")}${"<i></i>".repeat(start)}${Array.from({ length: daysIn(c) }, (_, i) => { const x = `${c}-${pad(i + 1)}`, v = by[x] || 0, s = shade(v); return `<button data-a="day" data-id="${x}" style="--s:${s}" class="${s > 70 ? "hi" : ""} ${!v && state.checkins[x] ? "no" : ""} ${x === d ? "now" : ""}" aria-pressed="${x === pick}" aria-label="${niceDate(x)}, ${v ? f(v) : state.checkins[x] ? "no-spend day" : "nothing logged"}"${x > d ? " disabled" : ""}>${i + 1}</button>`; }).join("")}</div>
  <div class="legend" style="margin-top:14px"><span>Darker means more spent. Highest day ${m(top > 1 ? top : 0)}.</span><span><i style="background:var(--good);width:7px;height:7px;border-radius:50%"></i>No-spend day (${quiet})</span></div>`)}
  ${pick ? panel(dayName(pick), `${l.length ? `<p style="margin-bottom:6px"><b>${m(by[pick] || 0)}</b> spent</p><ul class="rows">${l.map(row).join("")}</ul>` : state.checkins[pick] ? '<p>A no-spend day.</p>' : '<p class="dim">Nothing logged on this day.</p>'}<div class="btns" style="margin-top:12px"><button class="btn sm" data-a="add" data-date="${pick}">Add to this day</button>${!by[pick] ? state.checkins[pick] ? `<button class="btn sm" data-a="unquiet" data-id="${pick}">Remove the no-spend mark</button>` : `<button class="btn sm" data-a="quiet" data-id="${pick}">Mark as no-spend</button>` : ""}</div>`) : panel("", '<p class="dim">Tap a day to see what you spent.</p>')}</div>`);
};
ACT.day = (el) => { dayPick = el.dataset.id; draw(); $(`[data-id="${dayPick}"]`)?.focus({ preventScroll: true }); };
ACT.unquiet = async (el) => { await save([{ t: "checkins", id: el.dataset.id, v: null }], "Mark removed"); };

// ---------------------------------------------------------------- what if
VIEW["insights-whatif"] = () => {
  const b = monthlyByCat(state, today());
  if (!b.cats.length) return sightPage("whatif", panel("", empty("trend", "Nothing to try yet", "Once you have some spending, sliders here show what a cut is worth over a year.", '<button class="btn main" data-a="add">Add an expense</button>')));
  const list = b.cats.slice(0, 7);
  return sightPage("whatif", `<div class="two-up">${panel("Spend less on", `${list.map((x) => `<div style="padding:10px 0"><label for="cut-${esc(x.cat)}" class="row" style="min-height:0;padding:0">${coin(x.cat)}<span class="t"><b>${esc(catName(x.cat))}</b><small>${m(x.v)} a month now</small></span><span class="amt" id="o-${esc(x.cat)}"></span></label><input type="range" id="cut-${esc(x.cat)}" data-cut="${esc(x.cat)}" min="0" max="100" step="5" value="${cuts[x.cat] || 0}"></div>`).join("")}<small>Based on your last ${plural(b.span, "day")}${b.span < 30 ? ", so treat it as a rough guess" : ""}.</small>`)}
  <section class="panel tilt" style="position:sticky;top:12px"><span class="dim">You would keep each year</span><p class="big" style="font-size:52px" id="w-year"></p><p id="w-say" style="margin-top:8px"></p><div class="btns" style="margin-top:16px"><button class="btn main" data-a="makebudget" id="w-go">Turn into budgets</button><button class="btn" data-a="zerocut">Reset</button></div></section></div>`);
};
function whatIfOut() {
  if (!$("#w-year")) return;
  const list = monthlyByCat(state, today()).cats.slice(0, 7), mo = cutSaving(list, cuts), g = mainGoal(state, today()), q = g && goalState(state, g, today());
  for (const x of list) { const r = $(`[data-cut="${CSS.escape(x.cat)}"]`), c = cuts[x.cat] || 0; r.style.setProperty("--v", c); $("#o-" + CSS.escape(x.cat)).innerHTML = c ? `−${c}%<small class="m">${f(Math.round(x.v * c / 100))} less</small>` : "no cut"; r.setAttribute("aria-valuetext", c ? `${c} percent less` : "no cut"); }
  $("#w-year").innerHTML = m(mo * 12, "w-year");
  let say = "Move a slider to see what a smaller habit is worth.";
  if (mo) { say = `${m(mo)} a month.`; if (q?.left > 0) { const now = g.monthly > 0 ? Math.ceil(q.left / g.monthly) : null, then = Math.ceil(q.left / (g.monthly + mo)); say += now && now > then ? ` ${esc(g.name)} would be full ${plural(now - then, "month")} sooner.` : ` Put towards ${esc(g.name)}, it fills in ${plural(then, "month")}.`; } }
  $("#w-say").innerHTML = say;
  $("#w-go").disabled = !mo;
  roll($("#app"));
}
ACT.zerocut = () => { cuts = {}; draw(); };
ACT.makebudget = async () => {
  const ym = monthOf(today()), list = monthlyByCat(state, today()).cats.filter((x) => cuts[x.cat] > 0), ops = list.map((x) => { const old = vals(state, "budgets").find((b) => b.cat === x.cat && b.from === ym), v = Math.round(x.v * (100 - cuts[x.cat]) / 1e4 / 10) * 1e3; return rec("budgets", { ...old || { cat: x.cat, from: ym }, amount: v, zero: v === 0 }); });
  if (!ops.length) return;
  cuts = {};
  await save(ops, `${plural(ops.length, "budget")} set from your cuts`);
  go("plan-budgets");
};

// ---------------------------------------------------------------- weekly review
VIEW["insights-review"] = () => {
  if (!has()) return sightPage("review", panel("", empty("check", "Your first review comes after some spending", "Each week you see where the money went and pick one thing to change. Only one.", '<button class="btn main" data-a="add">Add an expense</button>')));
  const w = weekReport(state, today()), diff = w.spent - w.before, past = vals(state, "reviews").filter((r) => r.action).sort((a, b) => a.id < b.id ? 1 : -1), name = `${niceDate(w.a)} to ${niceDate(w.z)}`;
  return sightPage("review", `<div class="two-up"><div class="stack">
  <section class="panel tilt"><span class="dim">${name}</span><p class="big">${m(w.spent)}</p><p class="dim">${w.hasPrev ? `${m(Math.abs(diff))} ${diff > 0 ? "more" : "less"} than the week before.` : "No earlier week to compare with."} Logged on ${w.logged} of 7 days${w.quiet ? `, ${plural(w.quiet, "no-spend day")}` : ""}.</p></section>
  ${w.last && w.last.done === undefined ? panel("Last time you chose", `<p><b>${esc(w.last.action)}</b></p><p class="dim">Did it happen?</p><div class="btns" style="margin-top:12px"><button class="btn main sm" data-a="did" data-id="${w.last.id}" data-v="1">Yes</button><button class="btn sm" data-a="did" data-id="${w.last.id}" data-v="">Not this time</button></div>`) : ""}
  ${panel("Where it went", w.by.length ? `<ul class="rows">${w.by.slice(0, 4).map(([c, v]) => `<li class="row">${coin(c)}<span class="t"><b>${esc(catName(c))}</b></span><span class="amt">${m(v)}</span></li>`).join("")}</ul>${w.wants[0] ? `<p class="note" style="margin-top:10px">Biggest want: ${esc(w.wants[0].note || catName(w.wants[0].parts[0].cat))}, ${m(w.wants[0].amount)}. Would you buy it again?</p>` : ""}` : '<p class="dim">Nothing was spent.</p>')}</div>
  <div class="stack">${w.done?.action ? panel("Your one change", `<div class="row">${icoin("check")}<span class="t"><b style="white-space:normal">${esc(w.done.action)}</b><small>chosen for the coming week</small></span></div><div class="btns" style="margin-top:8px"><button class="btn sm" data-a="redo" data-id="${w.id}">Change it</button></div>`) : panel("One change for next week", `<form data-f="review" data-id="${w.id}" class="stack">${opts("pick", w.ideas.map((x) => [x, x]), w.ideas[0], "Pick one")}${field("Or write your own", input("own", "", 'maxlength="100" autocapitalize="sentences"'))}${errLine}<button class="btn main">Finish the review</button></form>`)}
  ${past.length ? panel("Earlier changes", `<ul class="rows">${past.slice(0, 8).map((r) => `<li class="row"><span class="t"><b style="white-space:normal">${esc(r.action)}</b><small>week of ${niceDate(r.id)}</small></span>${r.done === undefined ? "" : `<span class="tag ${r.done ? "good" : ""}">${r.done ? "done" : "missed"}</span>`}</li>`).join("")}</ul>`) : ""}</div></div>`);
};
ACT.did = async (el) => { const r = state.reviews[el.dataset.id]; await save([{ t: "reviews", id: r.id, v: { ...r, done: !!el.dataset.v } }], el.dataset.v ? "Good. That is how it sticks." : "Fine. Pick something smaller this time."); };
ACT.redo = async (el) => { await save([{ t: "reviews", id: el.dataset.id, v: null }], "", {}); };
FORM.review = async (form) => {
  const d = data(form), a = d.own.trim() || d.pick;
  if (!a) return fail(form, "Pick or write one change.");
  await save([{ t: "reviews", id: form.dataset.id, v: { id: form.dataset.id, action: a, at: Date.now() } }], "Review done", { sound: "saved" });
};

// ---------------------------------------------------------------- badges
const BADGE_ICON = { first: "check", week: "flame", month: "flame", hundred: "flame", quiet: "moon", under: "plan", skip: "clock", saver: "in", goal: "cup", review: "entries", settled: "friends", early: "repeat" };
VIEW["insights-badges"] = () => {
  const l = badgeState(state, today()), n = l.filter((b) => b.got).length;
  return sightPage("badges", `<p>${n ? `${n} of ${l.length} earned.` : "These reward good habits, never spending."} Once earned, a badge stays.</p>${panel("", `<div class="badges">${l.sort((a, b) => !!b.got - !!a.got).map((b) => `<div class="badge ${b.got ? "got" : ""}"><span class="coin ${b.got ? "" : "lim"}" style="--p:${b.n * 100 / b.at}">${icon(BADGE_ICON[b.id])}</span><span><b>${b.name}</b><small>${b.text}</small><small>${b.got ? niceDate(localToday(new Date(b.got))) : b.at > 1 ? `${b.n} of ${b.at}` : ""}</small></span></div>`).join("")}</div>`)}`);
};

// ---------------------------------------------------------------- recap
ACT.recap = (el) => {
  const r = recap(state, el.dataset.id, today()), d = $("#recap"), M = longMonth(r.ym), huge = (t) => `<p class="huge m" style="font-size:min(${Math.round(150 / Math.max(7, String(t).length))}vw,84px)">${t}</p>`;
  if (!r.count) return toast(`Nothing was spent in ${M}, so there is no recap.`);
  const L = r.r.labels, all = Math.max(1, L.need + r.wants + Math.max(0, L.none)), want = Math.round(r.wants * 100 / all), need = Math.round(L.need * 100 / all), sea = (n) => `<svg class="sea" style="--f:${Math.max(8, Math.min(78, Math.round(n)))}" viewBox="0 0 800 1000" preserveAspectRatio="none" aria-hidden="true"><path d="M0 14C70-6 130-6 200 14S330 34 400 14S530-6 600 14S730 34 800 14V1000H0Z"/></svg>`, cards = [
    [r.m.income ? r.m.spent * 60 / r.m.income : 45, `<h2>${M}${r.m.partial ? " so far" : ""}</h2>${huge(f(r.m.spent))}<p>went out across ${plural(r.count, "purchase")}.${r.m.diff !== null ? ` That is <span class="m">${f(Math.abs(r.m.diff))}</span> ${r.m.diff > 0 ? "more" : "less"} than ${longMonth(addMonths(r.ym, -1))}${r.m.partial ? " by the same day" : ""}.` : ""}</p>`],
    r.top[0] && [r.top[0].pct * 0.8, `<h2>Most of it went to</h2>${huge(esc(r.top[0].name))}<p><span class="m">${f(r.top[0].v)}</span>, or ${r.top[0].pct}% of everything.${r.top[1] ? ` Then ${esc(r.top[1].name)}${r.top[2] ? ` and ${esc(r.top[2].name)}` : ""}.` : ""}</p>`],
    r.m.rate !== null && [Math.max(8, r.m.rate), `<h2>${r.m.rate >= 0 ? "You kept" : "You overspent by"}</h2>${huge(r.m.rate >= 0 ? `${r.m.rate}%` : f(r.m.spent - r.m.income))}<p>${r.m.rate >= 0 ? `of the <span class="m">${f(r.m.income)}</span> you earned.` : `compared with the <span class="m">${f(r.m.income)}</span> you earned.`}</p>`],
    r.r.labels.need + r.wants > 0 && [want * 0.8, `<h2>Wants took</h2>${huge(want + "%")}<div class="split" style="max-width:340px"><i style="--w:${want}"></i><i class="b" style="--w:${100 - want}"></i></div><p>Things you needed were ${need}%.${L.none > 0 ? " The rest was not marked." : ""}</p>`],
    r.habit && [r.logged * 60 / r.days, `<h2>Your best habit</h2><p style="font-size:30px;line-height:1.25;font-weight:640;color:#fff" class="m">${esc(r.habit)}</p><p>${r.quiet ? `${plural(r.quiet, "no-spend day")} this month.` : "Keep that one."}</p>`],
    [16, `<h2>Your biggest leak</h2><p style="font-size:30px;line-height:1.25;font-weight:640;color:#fff" class="m">${esc(r.leak ? r.leak.text : r.biggest ? `${f(r.biggest.amount)} on ${r.biggest.note || catName(r.biggest.parts[0].cat)} was the largest single purchase.` : "None found.")}</p>`],
    [50, `<h2>One thing for next month</h2><p style="font-size:30px;line-height:1.25;font-weight:640;color:#fff" class="m">${esc(r.change)}</p><div class="btns"><button class="btn" data-a="closerecap">Done</button></div>`]].filter(Boolean).map(([n, h]) => sea(n) + `<div>${h}</div>`);
  d.innerHTML = `<div class="bars" aria-hidden="true">${cards.map((_, i) => `<i class="${i ? "" : "on"}"></i>`).join("")}</div><button class="icb x" data-a="closerecap" aria-label="Close">${icon("x")}</button><div class="reel" tabindex="0" autofocus>${cards.map((c, i) => `<article aria-label="${i + 1} of ${cards.length}">${c}</article>`).join("")}</div><div class="step"><button class="icb" data-a="rstep" data-v="-1" aria-label="Previous">${icon("back")}</button><button class="icb" data-a="rstep" data-v="1" aria-label="Next">${icon("right")}</button></div>`;
  d.showModal();
  const reel = $(".reel", d);
  reel.onscroll = () => { const i = Math.round(reel.scrollLeft / reel.clientWidth); $$(".bars i", d).forEach((b, j) => b.classList.toggle("on", j <= i)); };
};
ACT.closerecap = () => $("#recap").close();
ACT.rstep = (el) => { const r = $("#recap .reel"), i = Math.round(r.scrollLeft / r.clientWidth) + +el.dataset.v; if (i >= $$("article", r).length) return ACT.closerecap(); r.scrollTo({ left: i * r.clientWidth, behavior: lively() ? "smooth" : "auto" }); };
