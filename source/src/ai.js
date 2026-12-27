// The offline assistant. Nothing here uses the internet.
//   learn()  builds a word -> category table from a starter list plus your own entries. Your corrections count most.
//   guess()  picks a category for a note with naive Bayes over that table, and forgives spelling mistakes.
//   understand() turns a sentence into entries: "lunch 120, auto 60 and lent rahul 200" is three.
//   answer() replies to questions by running the same sums as the rest of the app.

const LEX = {
  food: "bfast brkfst veg nonveg chai tea chaya coffee kaapi lunch dinner breakfast brunch supper snack snacks food foods mess canteen biryani biriyani swiggy zomato juice porotta parotta paratha parantha shawarma pizza burger meals meal water milk milkshake maggi hotel restaurant cafe dosa idli puttu kappa mandi alfaham chicken beef mutton fish egg eggs omelette rice choru curry roti naan samosa vada pakoda momos noodles manchurian fries sandwich roll wrap icecream cake biscuit biscuits chips chocolate kurkure lays pepsi coke cola sprite soda lassi lime sharbat shake fruit fruits banana apple mango orange bread jam butter groceries grocery vegetables curd blinkit instamart zepto dominos kfc mcdonalds subway bakery thattukada dhaba kulcha chole bhature rajma tiffin nuts peanuts kebab soup pasta donut puffs thali ate eat drink drinks buttermilk popcorn sweets halwa",
  travel: "auto rickshaw bus cab uber ola rapido train metro petrol fuel diesel flight ticket tickets taxi irctc parking toll scooter ride fare travel redbus airport railway bike cycle pass",
  outings: "movie movies cinema theatre outing trip party game gaming bowling mall pvr inox turf concert fest trek picnic tour museum zoo park arcade snooker oyo stay ticket tickets resort entry",
  college: "book books pen pens pencil print prints printing printout printouts xerox photocopy lab notebook notes fee fees exam record stationery file files assignment calculator course udemy project tuition college library textbook",
  phone: "recharge jio airtel vi bsnl data wifi internet sim mobile netflix spotify hotstar youtube subscription icloud phone topup",
  shopping: "shirt tshirt shoes shoe amazon flipkart myntra dress clothes jeans hoodie jacket sweater cap watch bag backpack sandals chappal slippers socks belt perfume uniqlo zara decathlon ajio meesho trousers pants earbuds earphones headphones charger cable gadget mouse keyboard bedsheet blanket bucket pillow lamp saree sari churidar kurta kurti toy teddy shopping gloves thermals cover case temperedglass stand",
  health: "medicine medicines tablet tablets doctor pharmacy hospital gym protein whey creatine haircut barber salon clinic checkup dentist ors shampoo soap toothpaste facewash moisturizer sunscreen lotion trimmer razor health",
  other: "laundry donation zakat sadaqah charity fine repair courier locker tip gift tailor flowers flower bouquet rent electricity maintenance bangles"
};
const FAMILY = "mom mum mummy mother umma amma dad daddy father uppa achan papa parents home family ikka chettan brother sister bro uncle aunt aunty grandpa grandma vappa".split(" ");
const NOBODY = new Set("me my mine him her them someone friend friends everyone guard driver beggar shop shopkeeper waiter sir teacher owner landlord barber the this that it bank atm work office college hostel mess canteen store online job shopkeeper back his cousin boss client customer seller selling sale food zerodha groww trading broker market company app website refund".split(" "));
// "maybe he pays back" on its own says something about the entry next to it.
const ABOUT_BACK = /\b(may ?be|might|not sure|idk|dunno|don'?t know|no idea|my treat|pays? (?:me |it )*back|(?:will|won'?t|would|may|does ?n'?t|need ?n'?t) (?:not |have to |need to )?(?:pay|return|give))\b/i;
// Words after "for" that are never a person, however unfamiliar they look.
const THINGS = new Set("semester sem month months week weeks year years day days night nights class classes trip room rooms work project office birthday event function fest festival eid onam vishu christmas diwali ramadan journey use fun free later tomorrow tonight today morning evening afternoon exam test interview meeting presentation event dept department batch group team club hour hours minute minutes person people persons two three four five six seven eight nine ten one all both each poor needy charity masjid mosque church temple orphanage community".split(" "));
const FILL = new Set("i we me my a an the some of is was were am are been be had have has just also really so ok okay hey please pls paid pay paying spent spend spending bought buy buying purchased purchase took take taken got get cost costs costed worth total bill around about approx roughly only rs rupees did do done made make went came log add note put entry expense expenses there here now then again today and for on at to from in by with via using through each per it its this that vangi vaangi kazhichu".split(" "));
const EDGE = new Set("and for on at to from in by with via using through of the a an my is was - & :".split(" "));
// Words that say little on their own: "metro recharge" is about the metro.
const WEAK = new Set("recharge ticket tickets pass entry subscription bottle fee fees file record stay card order delivery".split(" "));
const esc4re = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ---------------------------------------------------------------- learning
let brain = null;
function learn(S) {
  if (brain && brain.t === S.txns && brain.c === S.cats) return brain;
  const table = new Map(), notes = new Map(), people = new Set(), mine = new Set(), byKey = {};
  const put = (w, cat, v) => { let r = table.get(w); if (!r) table.set(w, r = {}); r[cat] = (r[cat] || 0) + v; };
  const live = vals(S, "cats").filter((c) => c.kind === "expense" && !c.archived);
  for (const c of live) {
    const n = words(c.name);
    for (const w of n) if (w.length > 2) put(w, c.id, 5);
    for (const k of Object.keys(LEX)) if (c.id === k || n.includes(k)) byKey[k] ??= c.id;
  }
  for (const [k, list] of Object.entries(LEX)) if (byKey[k]) for (const w of new Set(list.split(" "))) put(w, byKey[k], 2);
  for (const t of vals(S, "txns")) {
    if (t.person) people.add(t.person.toLowerCase());
    if (!t.note || t.type !== "expense" || t.parts?.length !== 1 || !S.cats[t.parts[0].cat] || S.cats[t.parts[0].cat].archived) continue;
    const w = words(t.note), cat = t.parts[0].cat, v = t.fixed ? 8 : 1.5, key = w.join(" ");
    for (const x of new Set(w)) if (x.length > 1 && !FILL.has(x) && !/^\d+$/.test(x)) { put(x, cat, v); mine.add(x); }
    const n = notes.get(key) || { cats: {}, accs: {}, last: 0 };
    n.cats[cat] = (n.cats[cat] || 0) + (t.fixed ? 20 : 1);
    if (SPEND.has(S.accounts[t.account]?.type) || S.accounts[t.account]?.type === "card") n.accs[t.account] = (n.accs[t.account] || 0) + 1;
    notes.set(key, n);
  }
  return brain = { t: S.txns, c: S.cats, table, notes, people, mine, live };
}
// Spelling distance, stopped early when it is already too far.
function far(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const r = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) { r[j] = Math.min(p[j] + 1, r[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); low = Math.min(low, r[j]); }
    if (low > max) return max + 1;
    p = r;
  }
  return p[b.length];
}
function known(W, w) {
  const hit = W.table.get(w) || (w.length > 3 && w.endsWith("s") && W.table.get(w.slice(0, -1)));
  if (hit) return { r: hit, k: 1 };
  if (w.length < 4) return null;
  const max = w.length > 6 ? 2 : 1;
  let best = null, d = max + 1;
  for (const v of W.table.keys()) if (v.length > 3 && v[0] === w[0]) { const x = far(w, v, max); if (x < d) { d = x; best = v; } }
  return best ? { r: W.table.get(best), k: 0.7 - d * 0.1, as: best } : null;
}
function guess(S, note) {
  const W = learn(S), w = words(note).filter((x) => !FILL.has(x) || ["for", "at", "from", "in", "with", "to"].includes(x)), n = W.notes.get(words(note).join(" "));
  if (n) { const l = Object.entries(n.cats).sort((a, b) => b[1] - a[1]), all = l.reduce((s, x) => s + x[1], 0); return { cat: l[0][0], p: l[0][1] / all, list: l.map((x) => x[0]), seen: true }; }
  const C = Math.max(1, W.live.length), score = Object.fromEntries(W.live.map((c) => [c.id, 0]));
  let proof = 0, after = false;
  const items = w.filter((x) => !EDGE.has(x)), hits = [];
  for (const x of w) {
    if (EDGE.has(x)) { after = items.length > 1; continue; }
    const k = known(W, x);
    if (k) hits.push({ x, k, after, weak: WEAK.has(x) && !W.mine.has(x) });
  }
  // Vague words, and words after "at" or "for", only step back when something better was said.
  const clear = hits.some((h) => !h.weak && !h.after), solid = hits.some((h) => !h.weak);
  for (const h of hits) {
    const all = Object.values(h.k.r).reduce((a, b) => a + b, 0), wt = h.k.k * (h.weak && solid ? 0.4 : 1) * (h.after && clear ? 0.45 : 1) * (h.x === items.at(-1) && !h.after ? 1.15 : 1);
    proof += wt;
    for (const c of W.live) score[c.id] += wt * Math.log(((h.k.r[c.id] || 0) + 0.12) / (all + 0.12 * C));   // naive Bayes: words vote independently
  }
  const l = Object.entries(score).sort((a, b) => b[1] - a[1]);
  if (!proof || !l.length) return { cat: null, p: 0, list: [] };
  const top = l[0][1], sum = l.reduce((s, x) => s + Math.exp(x[1] - top), 0);
  return { cat: l[0][0], p: 1 / sum, list: l.map((x) => x[0]), seen: false };
}
function suggest(S, note, kind = "expense") {
  if (kind === "expense") { const g = guess(S, note); return g.p >= 0.5 ? g.cat : null; }
  const w = words(note), full = w.join(" ");
  if (!w.length) return null;
  const same = vals(S, "txns").filter((t) => t.type === kind && t.parts?.length === 1 && words(t.note).join(" ") === full && S.cats[t.parts[0].cat]).sort((a, b) => b.u - a.u)[0];
  if (same) return same.parts[0].cat;
  const has = (re) => w.some((x) => re.test(x)), c = (id, re) => vals(S, "cats").find((x) => x.kind === kind && !x.archived && (x.id === id || re.test(x.name)))?.id;
  return vals(S, "cats").find((x) => x.kind === kind && !x.archived && words(x.name).some((y) => !["from", "other", "income"].includes(y) && w.includes(y)))?.id
    || has(/^(zerodha|trading|trade|trades|stocks?|shares?|profits?|withdrawal|groww)$/) && c("trading", /trad|invest/i)
    || has(new RegExp(`^(${FAMILY.join("|")}|allowance|pocket)$`)) && c("home", /home|allowance|parents/i)
    || has(/^(gift|eidi|birthday|prize|won)$/) && c("gift", /gift/i)
    || has(/^(salary|stipend|freelance|work|shop|sold|selling|sale|client|internship|job|earned|tuition|project)$/) && c("work", /earn|work|salary|job/i) || null;
}

// ---------------------------------------------------------------- numbers and dates in words
const ONES = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, nooru: 100, irunooru: 200, munnooru: 300, anjooru: 500, ayiram: 1e3, pathu: 10, irupathu: 20, muppathu: 30, nalpathu: 40, ambathu: 50, pachas: 50 };
const TIMES = { hundred: 100, sau: 100, thousand: 1e3, hazar: 1e3, lakh: 1e5, lac: 1e5 };
function wordNumbers(s) {
  const w = s.split(" "), out = [];
  for (let i = 0; i < w.length; i++) {
    const big = /^(₹|rs\.?)?\d+(\.\d+)?$/i.test(w[i]) && TIMES[w[i + 1]?.toLowerCase()];     // "1.5 lakh", "5 hundred"
    if (big) { out.push(String(Math.round(+w[i].replace(/^\D+/, "") * big * 100) / 100)); i++; continue; }
    let j = i, total = 0, cur = 0, any = false;
    for (; j < w.length; j++) {
      const x = w[j].toLowerCase().replace(/-/g, " ").split(" "), y = x.map((q) => ONES[q]);
      if (y.every((q) => q !== undefined)) { const v = y.reduce((a, b) => a + b, 0); if (any && cur % 100 && !(cur % 10 === 0 && v < 10)) break; cur += v; any = true; }
      else if (TIMES[x[0]] && x.length === 1 && (any || x[0] !== "sau")) { const k = TIMES[x[0]]; cur = (cur || 1) * k; if (k >= 1e3) { total += cur; cur = 0; } any = true; }
      else if (x[0] === "and" && any && (cur && cur % 100 === 0 || total) && ONES[w[j + 1]?.toLowerCase()] !== undefined && !/^\d/.test(w[j + 2] || "")) continue;
      else if (/^(a|half)$/.test(x[0]) && !any && TIMES[w[j + 1]?.toLowerCase()]) continue;
      else break;
    }
    if (any) { out.push(String(total + cur)); i = j - 1; } else out.push(w[i]);
  }
  return out.join(" ");
}
const MONTHS = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const WEEK = "sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs?(?:day)?)?|fri(?:day)?|sat(?:urday)?";
const monthNo = (x) => MON.findIndex((y) => y.toLowerCase() === x.slice(0, 3).toLowerCase()) + 1;
// Replaces every date in the text by " @2026-12-25 ".
function markDates(s, today) {
  let bad = null;
  const put = (d) => { if (!isDate(d)) { bad = "That date does not exist."; return " "; } if (d > today) { bad = "That date is in the future. Add it under Plan, Bills."; return " "; } return ` @${d.replace(/-/g, "")} `; };   // written without dashes here, so a later rule cannot read it as another date
  const past = (mo, day, y) => { const Y = y ? +(String(y).length === 2 ? "20" + y : y) : +today.slice(0, 4), d = `${Y}-${pad(mo)}-${pad(day)}`; return put(!y && isDate(d) && d > addDays(today, 45) ? `${Y - 1}${d.slice(4)}` : d); };   // "25 dec" said on 20 dec is a future date, said in January it was last month
  const R = (re, fn) => { s = s.replace(new RegExp(re, "gi"), (...a) => fn(...a)); };
  R("(?:\\b(?:at|around|about|by) )?\\b(?:\\d{1,2}(?:[:.]\\d{2})? ?(?:am|pm)|\\d{1,2}:\\d{2})\\b", (x) => {                                                       // a time becomes @t1730, with a q when nobody said am or pm
    const [, h, mi, ap] = x.match(/(\d{1,2})(?:[:.](\d{2}))? ?(am|pm)?/i), H = ap ? +h % 12 + (/p/i.test(ap) ? 12 : 0) : +h;
    if (+h > (ap ? 12 : 23) || ap && !+h || +(mi || 0) > 59) { bad = "That time does not exist."; return " "; }
    return ` @t${pad(H)}${mi || "00"}${!ap && +h > 0 && +h < 13 ? "q" : ""} `;
  });
  R("\\b(?:the )?day before (?:yesterday|yday)\\b", () => put(addDays(today, -2)));
  R("\\b(?:yesterday|ystd|yday|yesterdy|yesterda|yest|innale|last night)\\b(?:'s)?(?: (?:morning|evening|night|afternoon))?", () => put(addDays(today, -1)));
  R("\\bkal\\b", () => put(addDays(today, -1)));
  R("\\b(?:today|tdy|aaj|innu|tonight|this (?:morning|evening|afternoon))\\b(?:'s)?", () => put(today));
  R("\\btomorrow\\b", () => put(addDays(today, 1)));
  R("\\b(\\d{1,3}) days? (?:ago|back|before)\\b", (_, n) => put(addDays(today, -n)));
  R("\\b(?:a|1) week (?:ago|back)\\b", () => put(addDays(today, -7)));
  R("\\b(\\d{1,2})[/-](\\d{1,2})(?:[/-](\\d{4}|\\d{2}))?\\b(?![/-])", (_, a, b, y) => past(+b, +a, y));
  R(`\\b(?:on )?(?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${MONTHS})\\b(?: (20\\d{2})\\b)?`, (_, a, b, y) => past(monthNo(b), +a, y));
  R(`\\b(?:on )?(${MONTHS}) (\\d{1,2})(?:st|nd|rd|th)?\\b(?!\\d|\\.\\d)`, (_, b, a) => past(monthNo(b), +a));
  R("\\b(?:on )?(?:the )?(\\d{1,2})(?:st|nd|rd|th)\\b", (_, a) => { const ym = +a <= +today.slice(8) ? monthOf(today) : addMonths(monthOf(today), -1); return put(`${ym}-${pad(+a)}`); });
  R(`\\b(?:on |last |this )?(${WEEK})\\b(?:'s)?`, (_, a) => put(addDays(today, -((weekday(today) - DAYS.findIndex((x) => x.startsWith(a.slice(0, 3).toLowerCase())) + 7) % 7 || 7))));
  return { s: s.replace(/@(\d{4})(\d\d)(\d\d)/g, "@$1-$2-$3"), bad };
}
const UNIT = "ml|gm|gms|kg|kgs|ltr|litres?|gb|mb|km|kms|hrs?|hours?|mins?|minutes?|people|persons|pcs|pieces|plates?";
function tidyText(text) {
  let s = " " + text.replace(/[“”"()]/g, " ").replace(/[’‘`]/g, "'").replace(/\s*\n+\s*/g, " ; ") + " ";
  s = s.replace(/\d{1,3}(?:,\d{2,3})*,\d{3}(?![\d,]*\d)/g, (x) => x.replace(/,/g, ""));
  s = s.replace(/(\d+(?:\.\d+)?)((?:\+\d+(?:\.\d+)?)+)/g, (x) => String(x.split("+").reduce((a, b) => a + Math.round(+b * 100), 0) / 100));
  s = s.replace(/(\d+(?:\.\d+)?) ?[x×*] ?(\d+)(?![\d.])/gi, (_, a, b) => ` ₹${Math.round(+a * +b * 100) / 100} `);
  s = s.replace(/([,;&])/g, " $1 ").replace(/\.(?=\s)/g, " . ").replace(/([!?])/g, " ").replace(/ +/g, " ");
  s = s.replace(/(\p{L})[-=:](?=[₹\d])/gu, "$1 ");
  s = s.replace(/\b(?:the )?(?:other|another) (?:one|guy|person|friend)(?= (?:owes?|has|have|should|will|must)\b)/gi, "someone");      // before "one" becomes a number, and apart from "my friend"
  s = wordNumbers(s);
  s = s.replace(new RegExp(`(\\d+(?:\\.\\d+)?) ?(${UNIT})\\b`, "gi"), "$1$2");
  s = s.replace(/(^|\s)(\+)\s?(?:₹|rs\.? ?)?(?=\d)/gi, "$1 @in ");
  const num = (n, k) => Math.round(+n * (k ? /^k/i.test(k) ? 1e3 : 1e5 : 1) * 100) / 100;
  s = s.replace(/(?:₹|\brs\.?|\binr) ?(\d+(?:\.\d+)?) ?(k|lakhs?|lac)?\b(?: ?\/-)?/gi, (_, n, k) => ` ¤${num(n, k)} `);
  s = s.replace(/(^|\s)(\d+(?:\.\d+)?) ?(k|lakhs?|lac)?\s?(?:₹|rs\b\.?|rupees?\b|rupaye\b|roopa\b|bucks\b|inr\b|\/-)/gi, (_, a, n, k) => `${a} ¤${num(n, k)} `);
  s = s.replace(/(^|\s)(\d+(?:\.\d+)?)(k)\b/gi, (_, a, n, k) => `${a}¤${num(n, k)} `);
  s = s.replace(/\b(\p{L}{3,})(\d{2,})\b/gu, "$1 $2").replace(/(^|\s)(\d{2,})(\p{L}{3,})\b/gu, (x, a, n, w) => new RegExp(`^(${UNIT})$`, "i").test(w) ? x : `${a}${n} ${w}`);
  return s.replace(/ [-=:] /g, " ").replace(/:(?=\s)/g, " ").replace(/ +/g, " ");
}

// ---------------------------------------------------------------- reading a sentence
function methods(S) {
  const list = vals(S, "accounts").filter((a) => !a.archived && isSpendable(a)).sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99)), bank = list.find((a) => a.type === "bank"), card = list.find((a) => a.type === "card"), cash = list.find((a) => a.type === "cash"), out = [];
  for (const a of [...list].sort((x, y) => y.name.length - x.name.length)) out.push([a.name, a.id]);
  for (const a of list) if (/\s/.test(a.name) && a.name.split(/\s/)[0].length > 2 && !["main", "second", "credit", "bank", "my"].includes(a.name.split(/\s/)[0].toLowerCase())) out.push([a.name.split(/\s/)[0], a.id]);
  if (bank) for (const n of ["debit card", "google pay", "phone pe", "phonepe", "g pay", "gpay", "paytm", "bhim", "upi", "bank"]) out.push([n, bank.id]);
  if (card) for (const n of ["credit card", "creditcard", "cc", "card"]) out.push([n, card.id]);
  if (cash) for (const n of ["cash", "hand cash"]) out.push([n, cash.id]);
  return { out, bank, card, cash, list };
}
const cap1 = (x) => x[0].toUpperCase() + x.slice(1);

function understand(S, text, today, now) {
  const W = learn(S), M = methods(S), out = { items: [], misses: [], quiet: [], bad: null };
  const caps = new Set((text.match(/(?<=\S\s+)\p{Lu}\p{Ll}+/gu) || []).map((x) => x.toLowerCase()));
  text = text.replace(/\b((?:will|'ll|gonna|going to)\s+(?:pay|return|give)\b[^,.;\d]*?)\s+(?:by |on )?(?:tomorrow|tmrw|tmr|next (?:week|month)|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/gi, "$1");      // when they will pay is not when you paid
  const { s: marked, bad } = markDates(tidyText(text), today);
  if (bad) { out.bad = bad; return out; }
  if (/\b(no|zero|nothing|didn'?t|did not|haven'?t|not) (?:\w+ )?(?:spen[dt]|spending|expenses?)\b|\bspent (?:nothing|zero|0)\b|\bno[- ]spend\b|^ *nothing(?: +(?:@\S+|at all|so far))* *$/i.test(marked) && !/[¤\s]\d/.test(marked.replace(/@\S+/g, "").replace(/spent 0/i, ""))) { out.quiet.push(marked.match(/@(\d{4}-\S+)/)?.[1] || today); return out; }

  // 1. cut into clauses, keeping what joined them
  const bits = marked.split(/ (;|,|\.|and|then|also|plus|aur|pinne|&|\+)(?= )/i), raw = [];
  for (let i = 0; i < bits.length; i += 2) { const t = bits[i].replace(/ +/g, " ").trim(), sep = i ? bits[i - 1].toLowerCase() : ""; if (t) raw.push({ t: ` ${t} `, sep: /^(and|&|aur|plus|\+)$/.test(sep) ? "and" : sep ? "," : "" }); }
  const clauses = raw.map((c) => mark(c, M));
  // 2. clauses without an amount describe a neighbour, set the scene for everyone, or are missing their price
  const all = { date: null, acc: null, time: null }, list = [];
  for (let i = 0; i < clauses.length; i++) {
    const c = clauses[i];
    if (c.nums) { list.push(c); continue; }
    if (ABOUT_BACK.test(c.t) && (list.length || clauses[i + 1])) { const to = list.at(-1) || clauses[i + 1]; to === list.at(-1) ? to.t = to.t.trimEnd() + c.t : to.t = c.t.trimEnd() + to.t; to.date ||= c.date; continue; }
    const w = c.t.trim().split(" ").filter((x) => x && !FILL.has(x.toLowerCase()) && !/^(all|everything|both|total|cash)$/i.test(x) && !/^[@%]/.test(x));
    if (!w.length) {
      if (c.date) i === 0 ? c.first = true : all.date = c.date;
      if (c.acc) all.acc = c.acc;
      if (c.time) list.length ? list.at(-1).time ||= c.time : all.time = c.time;
      if (c.first) all.lead = c.date;
      continue;
    }
    const prev = list.at(-1), next = clauses[i + 1], isItem = w.some((x) => known(W, x.toLowerCase())), names = prev && /\b(split|shared?|divided|with)\b/i.test(prev.t) && w.length === 1 && !isItem;
    if (names || prev && c.sep === "and" && !next?.nums || prev && c.sep === "and" && /^ ?(?:\S+ )?[¤\d]/.test(prev.t.trim()) && next?.sep !== "and") Object.assign(prev, { t: prev.t.trimEnd() + " and" + c.t, date: prev.date || c.date, acc: prev.acc || c.acc, time: prev.time || c.time });
    else if (next && (next.sep === "and" || !isItem || i === 0)) { next.t = c.t.trimEnd() + (next.sep === "and" ? " and" : "") + next.t; next.date ||= c.date; next.acc ||= c.acc; next.time ||= c.time; next.sep = c.sep; next.nums = count(next.t); }
    else if (prev && !isItem) prev.t = prev.t.trimEnd() + c.t;
    else out.misses.push(clean(c.t));
  }
  // 3. a clause with several prices is several entries
  const pieces = list.flatMap((c) => slice(c));
  // 4. a day said once at the start carries on, said once at the end covers the lot
  let day = all.lead || null;
  const said = pieces.filter((p) => p.date);
  if (said.length === 1 && pieces.at(-1) === said[0] && pieces.length > 1) all.date ||= said[0].date;
  if (/\b(all|everything|both)\b/i.test(marked) && !all.acc) { const a = pieces.filter((p) => p.acc); if (a.length === 1) all.acc = a[0].acc; }
  for (const p of pieces) {
    if (p.date) day = p.date;
    const item = meaning(S, W, M, p, caps, today);
    if (!item) { out.misses.push(clean(p.t)); continue; }
    item.date = item.now ? today : p.date || all.date || day || today;
    if (item.t) item.t.date = item.date;
    const tm = item.t && (p.time || all.time);
    if (tm) {
      item.t.time = settleTime(tm, /morning|evening|night|dinner|breakfast|afternoon/i.test(p.t) ? p.t : pieces.length > 1 ? "" : text, item.date, today, now);
      if (now && item.date === today && item.t.time > now) { out.bad = `${niceTime(item.t.time)} has not come yet today. Check am and pm, or add "yesterday".`; return out; }
    }
    if (!p.acc && all.acc && item.t && ["expense", "refund"].includes(item.t.type) && isSpendable(S.accounts[item.t.account])) item.t.account = all.acc;
    out.items.push(item);
    for (const x of item.also || []) out.items.push({ kind: "got", sure: true, date: item.date, t: { ...x, date: item.date, ...(item.t.time ? { time: item.t.time } : {}) } });
    for (const x of item.more || []) out.items.push({ kind: "lend", sure: true, date: item.date, t: { ...x, date: item.date, ...(item.t.time ? { time: item.t.time } : {}), account: item.t.account } });
  }
  return out;
}
const count = (t) => (t.match(/(?<=\s)¤?\d+(?:\.\d+)?(?=\s)/g) || []).length;
const clean = (t) => t.replace(/[@%]\S+|¤/g, " ").replace(/ +/g, " ").trim();
// Notes the day and the payment method, and takes them out of the words.
function mark(c, M) {
  let t = c.t, acc = null, date = null, time = null;
  t = t.replace(/ @t(\d{4}q?)(?= )/g, (_, x) => { time = x; return " "; });
  t = t.replace(/ @(\d{4}-\d{2}-\d{2})(?= )/g, (_, d) => { date = d; return " "; });
  if (!/\b(card|cc)\b.{0,12}\b(bill|due|dues|payment|repay|balance)\b|\b(paid off|recharged?|repaid|refilled|cleared?) (?:the |my )?(?:credit ?)?card\b|\bwithdr[ae]w|\batm\b|\bdeposit/i.test(t))
    for (const [n, id] of M.out) {
      const re = new RegExp(` (?:paid )?(?:by |from |via |in |with |using |on |through |thru )?(?:my |the )?${/card/i.test(n) ? "(?<!\\b(?:id|visiting|greeting|gift|sim|memory|birthday|sd|metro|bus|library|report) )" : ""}${esc4re(n)}(?: transfer| payment)?(?= )`, "i");
      if (re.test(t)) { t = t.replace(re, " "); acc = id; break; }
    }
  return { ...c, t: t.replace(/ +/g, " "), acc, date, time, nums: count(t) };
}
// "5:30" with no am or pm: the words decide, then the latest one that has already happened today.
function settleTime(x, words, date, today, now) {
  const h = +x.slice(0, 2), mi = x.slice(2, 4), am = `${pad(h % 12)}:${mi}`, pm = `${pad(h % 12 + 12)}:${mi}`;
  if (x[4] !== "q") return `${x.slice(0, 2)}:${mi}`;
  if (/\b(morning|breakfast|bfast|brkfst)\b/i.test(words)) return am;
  if (/\b(evening|night|dinner|tonight|supper|afternoon)\b/i.test(words)) return pm;
  if (date === today && now) return pm <= now ? pm : am <= now ? am : pm;
  return h > 6 && h < 12 ? am : pm;
}
function slice(c) {
  const w = c.t.trim().split(" "), isNum = (x) => /^¤?\d+(?:\.\d+)?$/.test(x), money = w.filter((x) => x[0] === "¤").length;
  if (c.nums < 2 || /\bmy (share|part)\b|\beach\b|\bways\b/i.test(c.t)) return [c];
  if (money) {                                                 // prices are marked, so plain numbers are counts
    if (money === 1) return [c];
  }
  const price = (i) => isNum(w[i]) && (!money || w[i][0] === "¤"), first = w.findIndex((x) => !EDGE.has(x.toLowerCase()) && !FILL.has(x.toLowerCase())), last = w.findLastIndex((x) => !FILL.has(x.toLowerCase()));
  const cuts = [], leads = isNum(w[first]) && !isNum(w[last]) && !(+w[first] <= 12 && w.filter((_, i) => price(i)).length === 2 && +w[first] * 4 < +w.filter((_, i) => price(i))[1] && w.length - 1 - w.findLastIndex((_, i) => price(i)) === 0);
  if (leads) { let at = 0; w.forEach((x, i) => { if (price(i) && i > first) { cuts.push(w.slice(at, i)); at = i; } }); cuts.push(w.slice(at)); }
  else {
    let at = 0;
    w.forEach((x, i) => {
      if (!price(i)) return;
      const before = w.slice(at, i).some((y) => !isNum(y) && !FILL.has(y.toLowerCase())), later = w.slice(i + 1).some((_, j) => price(i + 1 + j));
      if (!before && later && !isNum(w[i + 1])) return;        // "2 chai 30": the 2 is how many
      cuts.push(w.slice(at, i + 1)); at = i + 1;
    });
    if (at < w.length) cuts.length ? cuts[cuts.length - 1].push(...w.slice(at)) : cuts.push(w.slice(at));
  }
  return cuts.map((x) => ({ ...c, t: ` ${x.join(" ")} `, nums: x.filter(isNum).length }));
}
// The price in a piece: the marked one, else the one after for/at/of, else the last (a first small one is a count).
function price(t) {
  const n = [...t.matchAll(/(?<=\s)(¤?)(\d+(?:\.\d+)?)(?=\s)/g)].map((m) => ({ i: m.index, len: m[0].length, v: Math.round(+m[2] * 100), sure: !!m[1] }));
  if (!n.length) return null;
  const share = t.match(/\bmy (?:share|part)(?: is| was|:)? (?=¤?\d)/i), pick = share && n.find((x) => x.i >= share.index + share[0].length) || n.find((x) => x.sure) || n.find((x) => /\b(for|at|of|cost|costs|worth|paid|spent)\s$/i.test(t.slice(0, x.i))) || n.at(-1);
  let v = pick.v, rest = t.slice(0, pick.i) + "#" + t.slice(pick.i + pick.len);
  const other = n.find((x) => x !== pick);
  if (/\beach\b/i.test(t) && other && other.v <= 5e3) v = pick.v * Math.round(other.v / 100);
  return { v, rest, total: share ? n.find((x) => x !== pick)?.v : null };
}
function noteOf(t) {
  let w = t.replace(/#|¤|\beach\b/gi, " ").replace(/@in/g, " ").trim().split(/ +/).filter(Boolean);
  const verb = new Set("i we just had have has ate drank paid pay spent spend bought buy purchased took take got get for on a an the some my rs worth did it was is cost costs log add went came and also then put gave with me at to from of in vangi kazhichu total bill only around about".split(" "));
  while (w.length && verb.has(w[0].toLowerCase())) w.shift();
  while (w.length > 1 && /^(all|everything|both|each)$/i.test(w.at(-1))) w.pop();
  while (w.length && (EDGE.has(w.at(-1).toLowerCase()) || /^(rs|rupees|only|cost|costs|costed|was|total|bill|vangi|kazhichu|i|paid|spent)$/i.test(w.at(-1)))) w.pop();
  const n = w.join(" ").replace(/ for (?:about|around)?$/i, "").slice(0, 200);
  return n && cap1(n);
}
// "i have to give rahul 1000" has not happened yet, so no money may leave an account for it.
const MUST = "(?:^ (?:and )?(?:i |we )?|\\bi |\\bi'?m )(?:(?:still|also|just) )?(?:am )?(?:(?:have|need|got|supposed|ought|yet) to|should|must|gotta|will|gonna) ", HAND = "(?:give|pay|return|repay|send|transfer)(?: back)?";
const PAL = "(?:(?:my|our|a|one|the|another|other) )*(?:(?:friend|frnd|roommate|classmate|senior|junior) )?(\\p{L}+)", SOMEONE = /^(friend|frnd|roommate|classmate|senior|junior|someone|somebody|one)$/;
const BEFORE = /\b(?:from|since) (?:long |a long time )?(?:before|earlier|last (?:year|month|sem(?:ester)?))\b|\blong (?:back|ago)\b|\bbefore(?= *[#.]? *$)|\b(?:an? )?old (?:debts?|loans?|dues?)\b/gi;
/* A sentence about who owes whom, where no money moves now. Returns the person, which way, whether it is from before the
   app, and what is left of the words. */
function owing(text, known) {
  const old = new RegExp(BEFORE.source, "i").test(text), q = text.replace(BEFORE, " ").replace(/\b(?:still|already|in total|totally)\b/gi, " ").replace(/ +/g, " ");
  const at = (way, list, loose = true) => { for (const re of list) { const x = q.match(new RegExp(re, "iu")), n = x?.[1]; if (n && (known(n.toLowerCase(), loose) || SOMEONE.test(n.toLowerCase()))) return { way, old, n, rest: q.replace(x[0], " ").replace(/\b(?:back|me|them|him|her)\b/gi, " ") }; } return null; };
  return at("owe", [`\\bi owe # to ${PAL}`, `\\bi (?:owe|owed) ${PAL}`, `^ (?:and )?owe (?:# to )?${PAL}`, `${MUST}${HAND} (?:# )?(?:back )?(?:to )?${PAL}`, `^ (?:# )?to ${HAND} (?:# )?(?:back )?(?:to )?${PAL}`, `^ (\\p{L}+?)(?:i?nu|kku|kk)? # kodu(?:kk|k)a(?:nam|n)\\b`, `^ (\\p{L}+) ko # (?:dena|dene)(?: hai| he| h)?\\b`, ...(old ? [`\\b(?:borrowed|took|taken)\\b.*?\\bfrom ${PAL}`] : [])])
    || at("owed", [`^ (?:and )?${PAL} (?:owes?|owed) (?:me )?`, `${MUST}(?:get|collect|receive|take)(?: back)? (?:# )?(?:back )?from ${PAL}`, `^ (?:# )?to (?:get|collect|receive) (?:# )?(?:back )?from ${PAL}`, ...(old ? [`\\b(?:lent|loaned|gave|given)(?: #)?(?: to)? ${PAL}`] : [])])
    || at("owed", [`^ (?:and )?${PAL} (?:(?:has|have|needs?|yet|(?:is )?supposed) to|should|must|will) ${HAND}`], false);
}
function meaning(S, W, M, p, caps, today) {
  const a = price(p.t);
  if (!a || !(a.v > 0) || !Number.isSafeInteger(a.v)) return null;
  const whole = a.rest.replace(/ +/g, " "), must = new RegExp(MUST + HAND + "\\b", "i").test(whole);
  // Did they say whether it is coming back? Take that out of the words, so it does not end up in the note.
  let tone = null;
  const says = (t, re) => { if (re.test(a.rest)) { tone ??= t; a.rest = a.rest.replace(re, " "); } };
  says("no", /\b(?:(?:as )?my treat\b|treat\b|for free|(?:and |but )?(?:he|she|they)? ?(?:no need|need ?n[o']?t|does ?n[o']?t have|won'?t|will not|not going|never)(?: to)? (?:pay|return|give)\b[^#]*)/i);
  says("maybe", /\b(?:and |but )?(?:i |i'?m )?(?:may ?be|might|not sure|idk|dunno|(?:do not|don'?t) know|no idea|let'?s see)\b(?:(?: (?:if|whether|when))?(?: \p{L}+)? (?:will|would|can|might|may|pays|returns|gives)(?: (?:pay|return|give))?(?: (?:me|it))*(?: back)?|[^#]*$|)/iu);
  says("maybe", /\b(?:and |but )?(?:if (?:he|she|they)|(?:he|she|they)? ?may (?:or|not|pay|return|give|come))\b(?:[^#]*$|)/i);
  if (!must) says("yes", /\b(?:and |but )?(?:he|she|they)?(?: (?:said|says|told me|promised))?(?: (?:he|she|they))? ?(?:will|'ll|gonna|should|has to|have to|must) (?:pay|return|give)\b[^#]*/i);
  if (/\b(gift|gifted|treated)\b/i.test(a.rest)) tone ??= "no";
  const s = a.rest.toLowerCase().replace(/ +/g, " "), fr = vals(S, "accounts").find((x) => x.type === "friends")?.id || "friends", bank = M.bank?.id || M.list[0]?.id;
  const isName = (w, strong) => !!w && !FAMILY.includes(w) && !CLOSE.has(w) && !NOBODY.has(w) && (W.people.has(w) || !FILL.has(w) && /^\p{L}{3,}$/u.test(w) && (caps.has(w) || strong && !known(W, w)));
  const N = "(\\p{L}+)", try_ = (...res) => { for (const [re, strong] of res) { const m = s.match(new RegExp(re, "iu")); const n = m?.slice(1).find((x) => x && isName(x, strong)); if (n) return { n, m }; } return null; };
  const usualAcc = (note) => { const k = W.notes.get(words(note).join(" ")), l = k && Object.entries(k.accs).filter(([id]) => isSpendable(S.accounts[id]) && !S.accounts[id].archived).sort((x, y) => y[1] - x[1])[0]?.[0]; const u = l || usual(S, "expense", "account"); return isSpendable(S.accounts[u]) && !S.accounts[u].archived ? u : bank; };
  const strip = (n, ...more) => noteOf(a.rest.replace(new RegExp(`\\b(?:(?:to|from|for|by|with) (?:(?:my|our|a) )?(?:(?:friend|frnd|roommate|classmate|senior|junior) )?)?${n}(?:'s)?\\b`, "iu"), " ").replace(new RegExp(`\\b(${["lent", "lend", "loaned", "gave", "given", "give", "sent", "send", "transferred", "returned", "repaid", "back", "borrowed", "owes?", "me", "received", "got", "collected", "paid", "loan", "koduthu", "diya", "diye", "thannu", "ko", "ne", "treated", "gifted", ...more].join("|")})\\b`, "gi"), " "));
  const friend = (n, way, note = strip(n)) => ({ kind: way ? "back" : "lend", sure: true, t: { type: "transfer", amount: a.v, account: way ? fr : p.acc || usualAcc(note), to: way ? p.acc || bank : fr, person: cap1(n), note, tags: [] } });
  const spend = (note, o = {}) => {
    const g = guess(S, note), other = vals(S, "cats").find((c) => c.kind === "expense" && !c.archived && (c.id === "other" || /^other/i.test(c.name)))?.id || W.live[0]?.id, cat = g.p >= 0.35 ? g.cat : other;
    const label = /\b(regret)\b/.test(s) ? "regret" : /\bneed(ed)?\b/.test(s) ? "need" : /\bwant(ed)?\b/.test(s) ? "want" : null, n2 = label ? noteOf(note.replace(/\b(need(ed)?|want(ed)?|regret)\b/gi, " ")) : note;
    return { kind: "expense", sure: g.p >= 0.6, list: g.cat ? [...new Set([...g.list.filter((x) => x !== "unrecorded").slice(0, 4), other])] : W.live.filter((x) => x.id !== "unrecorded").sort((x, y) => (x.rank ?? 9) - (y.rank ?? 9)).map((x) => x.id).slice(0, 9), t: { type: "expense", amount: a.v, account: p.acc || usualAcc(n2), note: n2, tags: [], parts: [{ cat, amount: a.v }], label: label || guessLabel(S, n2, cat), ...o } };
  };
  const nameOf = (n) => /^(gf|bf)$/.test(n) ? n.toUpperCase() : cap1(n);
  // Money for someone: a loan, a maybe or a treat. soft means only "for rahul" was said, so a new name gets asked about.
  const forWhom = (n, note, soft) => {
    const old = W.people.has(n) || CLOSE.has(n), owes = !soft && friendBook(S).some((q) => q.key === n && q.balance < 0), will = tone || (owes ? "yes" : soft && !old ? "maybe" : willOf(S, n, a.v));
    if (will === "yes") return friend(n, false, note);
    const e = spend(note, { person: nameOf(n), gave: will === "no" ? "gift" : "maybe" });
    if (!note) e.sure = true;
    if (!old && !tone) e.will = nameOf(n);
    return e;
  };
  // Money back pays off a loan first, then what might come back. Anything more is a loan to you.
  const gotBack = (n) => {
    const e = friend(n, true), loan = Math.max(0, friendBook(S).find((q) => q.key === n)?.balance || 0), { list, left } = paysFor(S, n, a.v - Math.min(a.v, loan)), into = e.t.to;
    if (!list.length) return e;
    const refunds = list.map((q) => refundOf(q.t, q.v, into)), rest = Math.min(a.v, loan) + left;
    if (rest) { e.t.amount = rest; e.also = refunds; return e; }
    return { kind: "got", sure: true, t: refunds[0], also: refunds.slice(1) };
  };
  const earn = (note, why) => { const c = suggest(S, `${note} ${why || ""}`, "income"), other = vals(S, "cats").find((x) => x.kind === "income" && !x.archived && /^other/i.test(x.name))?.id || vals(S, "cats").find((x) => x.kind === "income" && !x.archived)?.id; return { kind: "income", sure: !!c, list: vals(S, "cats").filter((x) => x.kind === "income" && !x.archived).sort((x, y) => (x.rank ?? 9) - (y.rank ?? 9)).map((x) => x.id).slice(0, 4), t: { type: "income", amount: a.v, account: p.acc || bank, note, tags: [], parts: [{ cat: c || other, amount: a.v }] } }; };
  const move = (from, to, note, extra) => from && to && from !== to ? { kind: "move", sure: true, t: { type: "transfer", amount: a.v, account: from, to, note, tags: [], ...extra } } : null;
  let r, x;

  // who owes whom. With a thing named, somebody paid for it. Without one, or from before, nothing moved.
  const near0 = (n) => CLOSE.has(n) || FAMILY.includes(n) && n !== "home", o = !/\b(card|cc)\b/.test(s) && !/\b(?:split|shared?|divided)\b/.test(s) && owing(whole, (n, loose) => isName(n, true) || loose && near0(n));
  if (o) {
    const note = noteOf(o.rest), person = nameOf(SOMEONE.test(o.n.toLowerCase()) ? o.n.toLowerCase().replace("frnd", "friend") : o.n), bf = vals(S, "accounts").find((q) => q.type === "before")?.id || "before";
    if (!note || o.old) return { kind: o.way, sure: true, now: must, t: { type: "transfer", amount: a.v, account: o.way === "owe" ? fr : bf, to: o.way === "owe" ? bf : fr, person, note, tags: [], ...(o.way === "owe" && !o.old ? { aside: true } : {}) } };
    if (o.way === "owe") return spend(note, { account: fr, person });
    return friend(o.n, false, note);
  }
  // paying the card, cash machine, savings
  if (/\b(card|cc)\b.{0,12}\b(bill|due|dues|payment|repay|balance)\b|\b(paid off|recharged?|repaid|refilled|cleared?) (?:the |my )?(?:credit ?)?card\b/.test(s) && (r = move(bank, M.card?.id, "Card bill"))) return r;
  if (/\bwithdr[ae]w|\bwithdrawn\b|\batm\b/.test(s) && !/\b(zerodha|trading|groww|broker)\b/.test(s) && (r = move(bank, M.cash?.id, "Cash withdrawal"))) return r;
  if (/\bdeposit(ed)?\b/.test(s) && (r = move(M.cash?.id, bank, "Cash deposit"))) return r;
  if (/\b(saved|set aside|setting aside)\b|\b(put|moved?|added?|kept)\b.*\b(savings?|goal|fund)\b/.test(s) && !/\bsaved on\b/.test(s)) {
    const g = activeGoals(S).find((q) => words(q.name).some((y) => y.length > 3 && words(s).includes(y))) || mainGoal(S, today), to = g?.account || vals(S, "accounts").find((q) => q.type === "savings" && !q.archived)?.id;
    if ((r = move(p.acc || bank, to, g?.name || "Savings", g ? { goal: g.id } : {}))) return r;
  }
  // a bill shared with friends
  if ((/\b(split|shared?|divided|between)\b/.test(s) || a.total) && (x = s.match(/\b(?:with|between|among)\s+(?:me\s+(?:and\s+)?)?(.+)$/u))) {
    const who = x[1].replace(/#.*$/, "").split(/\s+(?:and\s+|&\s+)?/).filter((n) => !/^(me|and|equally|split|shared?|divided|half|between|each|friends?|my|the|share|is|was|rs|#|people)$/.test(n) && isName(n, true));
    if (who.length) {
      const total = a.total ? a.total : a.v, parts = a.total ? null : splitEven(total, who.length + 1), mine = a.total ? a.v : parts[0], rest = a.total ? splitEven(Math.max(0, total - a.v), who.length) : parts.slice(1);
      const e = spend(noteOf(a.rest.replace(/\b(with|between|among|my (share|part))\b.*$/i, " ").replace(/\b(split|shared?|divided|equally)\b/gi, " ")));
      e.t.amount = mine; e.t.parts[0].amount = mine;
      e.more = who.map((n, i) => ({ type: "transfer", amount: rest[i], to: fr, person: cap1(n), note: e.t.note, tags: [] })).filter((y) => y.amount > 0);
      return e;
    }
  }
  if ((x = s.match(/\bsplit (?:in |into |between |among )?(\d+|#)? ?(?:ways|people)?/)) && /\bways\b/.test(s)) { const n = +(p.t.match(/(\d+) ways/)?.[1] || 0); if (n > 1) { const e = spend(noteOf(a.rest.replace(/\bsplit.*$/i, " "))); e.t.amount = splitEven(a.v, n)[0]; e.t.parts[0].amount = e.t.amount; e.sure = false; return e; } }

  // family and partner: never a debt unless you say lent or borrowed
  const Q = `(?:my )?(${[...CLOSE].join("|")})`, near = s.match(new RegExp(`\\b${Q}\\b`))?.[1];
  if (near) {
    const go = (re) => new RegExp(re).test(s);
    if (go(`\\b(?:lent|loaned)\\b.*\\b${Q}\\b`)) return friend(near, false);
    if (go(`\\bborrowed\\b.*\\bfrom ${Q}\\b`)) return friend(near, true);
    if (go(`\\b(?:returned|repaid|paid back|gave back)\\b.*\\b${Q}\\b`) && friendBook(S).some((q) => q.key === near && q.balance < 0)) return friend(near, false);
    if (!go(`\\bfrom ${Q}\\b|\\b(?:received|allowance|pocket money|salary|refund)\\b`) && go(`\\b(?:gave|given|give|sent|send|transferred|paid|bought|got|gift|gifted|ordered|recharged|for|to)\\b(?:.* |  *)${Q}\\b|^ ${Q}(?:'s)? (?!gave|give|gives|sent|send|sends|paid|pays|transferred|returned|lent|loaned|got|bought|#)\\p{L}`.replace("\\p{L}", "[a-z]"))) return forWhom(near, strip(near));
  }
  // friends: they paid for me, I owe them
  if ((r = try_([`^ ${N} paid (?:# )?(?:for )(?:my |our |me)`, true], [`\\bi owe ${N}`, true], [`\\bowe ${N} #`, true]))) { const e = spend(strip(r.n, "owe", "i"), { account: fr, person: cap1(r.n) }); return e; }
  // money coming back or borrowed
  if ((r = try_([`\\b(?:got|received|collected|took|borrowed|get)\\b.*\\bfrom ${N}`, true], [`^ ${N} (?:has |have )?(?:returned|repaid|gave|gives|sent|transferred|paid)\\b(?=.*\\b(?:me|back)\\b)`, true], [`^ ${N} (?:returned|repaid)\\b`, true], [`^ ${N} (?:lent|loaned|gave|sent) (?:me )?#`, true], [`\\b${N} (?:se|ne) # (?:diya|diye|liya|mila)`, true], [`^ ${N} # thannu`, true]))) return /\b(borrowed|took|lent|loaned)\b/.test(s) ? friend(r.n, true) : gotBack(r.n);
  // money going to a friend
  if ((r = try_([`\\b(?:returned|repaid|paid back|gave back|give back)\\b.*?\\b(?:to )?${N}`, false], [`\\b(?:returned|repaid|paid back|gave back)\\b.*?\\bto ${N}`, true], [`\\bpaid ${N} back\\b`, true], [`\\b(?:lent|lend|loaned)\\b(?: #)?(?: to)? ${N}`, true], [`\\b(?:lent|lend|loaned)\\b.*\\bto ${N}`, true], [`^ ${N} (?:owes|borrowed)\\b`, true], [`^ ${N}(?:inu|nu)? # koduthu`, true], [`\\b${N} ko # (?:diya|diye)`, true]))) return friend(/koduthu/.test(s) ? r.n.replace(/(i?nu)$/, "") || r.n : r.n, false);
  if ((r = try_([`\\b(?:gave|given|give|sent|send|transferred|treated|gifted)\\b(?: #)?(?: to)? ${N}`, true], [`\\b(?:gave|sent|transferred)\\b.*\\bto ${N}`, true]))) return forWhom(r.n, strip(r.n), false);
  if ((r = try_([`\\b(?:bought|got|ordered) ${N} (?:a|an|some|the|his|her)\\b`, true], [`\\bpaid ${N} #`, false]))) return forWhom(r.n, strip(r.n), true);
  if ((r = s.match(/\bfor (?:my |our |a )?(?:friend |frnd |roommate |classmate |senior |junior )?(\p{L}+)(?:'s)?(?= )/u)) && !THINGS.has(r[1]) && !CLOSE.has(r[1])) {
    const n = r[1], end = new RegExp(`\\bfor (?:\\p{L}+ )*${n} (?:# *)?$`, "u").test(s), note = strip(n);
    if (isName(n, false) || end && isName(n, true) && guess(S, note).p >= 0.6) return forWhom(n, note, true);
  }
  if ((r = try_([`^ ${N} paid\\b`, false], [`^ ${N} paid\\b.*\\bfor\\b`, true]))) { const e = spend(strip(r.n), { account: fr, person: cap1(r.n) }); return e; }

  if (/\brefund(ed)?\b|\breturned\b.*\bgot\b|\bgot\b.*\b(refund|for returning)\b/.test(s)) { const e = spend(noteOf(a.rest.replace(/\b(refund(ed)?|returned|returning|got|received|back)\b/gi, " "))); delete e.t.label; e.t.type = "refund"; e.kind = "refund"; return e; }
  const fam = FAMILY.find((q) => new RegExp(`\\b${q}\\b`).test(s));
  if (/@in/.test(s) || !/\b(charges?|fees?|delivery|cod)\b/.test(s) && /\b(received|earned|salary|stipend|credited|income|allowance|pocket money|kitti|cashback|won)\b/.test(s) || /\bgot (?:paid )?#/.test(s) || /\bgot\b.*\bfrom\b/.test(s) || /\bsold\b/.test(s) || /\bwithdr[ae]w\b.*\b(zerodha|trading|groww|broker)\b/.test(s) || fam && new RegExp(`\\b${fam}\\b.*\\b(gave|sent|transferred|send|gives?|paid me)\\b|\\bfrom ${fam}\\b`).test(s) || /^ # from (home|dad|mom)\b/.test(s)) {
    const why = s;
    return earn(noteOf(a.rest.replace(/@in/g, " ").replace(/\b(received|earned|credited|income|got|gave|sent|transferred|withdr[ae]w|me|kitti|from|paid)\b/gi, " ")) || "", why);
  }
  const note = noteOf(a.rest);
  const e = spend(note);
  if (!note) e.sure = false;
  if (must) e.doubt = true;                  // "have to pay the mess bill 2500" is not paid yet
  // A sentence with a number in it is not always spending. When nothing says it is, ask first.
  const odd = words(note).filter((w) => !FILL.has(w)).length;
  if (/\broll (no|number)\b|\broom (no |number )?#|\bcall \w+ at #|\b(meet\w*|class|exam|lecture|lab) (is )?(at|in|on) (room )?#|\b(otp|password|marks|percent(age)?)\b/.test(s) && !/\b(fee|fees|rent|paid|bill)\b/.test(s)) e.doubt = true;
  if (!guess(S, note).cat && !/¤/.test(p.t) && !/\b(paid|pay|spent|spend|bought|buy|cost|costs|purchased|ordered|for)\b/.test(s) && (odd > 2 || /\b(call|meet|meeting|exam|roll|number|remind|reminder|class|age|score|marks|percent|pages?|chapter|room|gate|pin|otp|password)\b/.test(s))) e.doubt = true;
  if (!e.sure && /^\p{L}{3,}$/u.test(note) && isName(note.toLowerCase(), true)) e.who = cap1(note);
  // "netflix 199 every month"
  if ((x = s.match(/\b(?:every|per|each|a) (month|week|year)\b|\b(monthly|weekly|yearly)\b/)) && !/\b(this|last)\b/.test(s)) {
    const n = noteOf(note.replace(/\b(every|per|a|each)? ?(month|week|year|monthly|weekly|yearly)\b/gi, " ")), g = guess(S, n), k = (x[1] || x[2]).slice(0, 4);
    return { kind: "bill", sure: true, bill: { type: "expense", name: cap1(n || "Bill"), amount: a.v, account: p.acc || usualAcc(n), cat: g.cat || e.t.parts[0].cat, freq: k === "mont" ? "monthly" : k === "week" ? "weekly" : "yearly", every: 1, sub: g.cat === "phone" || /netflix|spotify|prime|youtube|hotstar|icloud|music|subscription/i.test(n) } };
  }
  return e;
}

// ---------------------------------------------------------------- answering
const ASKS = /^\s*(?:hey |ok |so |and )?(how|what|whats|what's|where|wheres|which|who|whom|when|why|(?:can|could|should|shall|will|am|do|did) (?:i|we|you|my|it)|does|is|are|show(?! tickets?)|tell|compare|list|average|avg|give me|ethra|kitna|kitne|any|help|hi|hii+|hello|hey|thanks|thank you)\b/i;
const isAsking = (text) => /\?\s*$/.test(text) || ASKS.test(text) && !/^\s*(do|did|any)\b.*\d/i.test(text) || /^\s*(last|this) (week|month|year)\s*$|^\s*(yesterday|today)\s*$|^\s*have i\b|\bno[- ]spend days\b|^\s*(latest|recent) /i.test(text) || /^\s*(biggest|top|total|balance|summary|left|money left|safe|streak|bills|goals?|budgets?)\b[^\d]*$/i.test(text) || /^\s*(and|what about|how about)\b[^\d]*\??\s*$/i.test(text);
function periodOf(s, today) {
  const ym = monthOf(today), R = (a, z, n) => ({ a, z: z > today ? today : z, n }), w = weekStart(today);
  let m;
  if (/\bday before yesterday\b/.test(s)) return R(addDays(today, -2), addDays(today, -2), "on " + niceDate(addDays(today, -2)));
  if (/\b(yesterday|innale|last night)\b/.test(s)) return R(addDays(today, -1), addDays(today, -1), "yesterday");
  if (/\b(today|innu|aaj|tonight)\b/.test(s)) return R(today, today, "today");
  if ((m = s.match(/\b(?:last|past|in) (\d{1,3}) days\b/))) return R(addDays(today, 1 - m[1]), today, `in the last ${m[1]} days`);
  if (/\blast week\b/.test(s)) return R(addDays(w, -7), addDays(w, -1), "last week");
  if (/\bthis week\b|\bthe week\b|\bweek\b/.test(s)) return R(w, today, "this week");
  if (/\blast month\b|\bprevious month\b/.test(s)) return { ...R(...monthRange(addMonths(ym, -1)), "last month"), ym: addMonths(ym, -1) };
  if (/\b(this|the) year\b/.test(s)) return R(today.slice(0, 4) + "-01-01", today, "this year");
  if (/\b(ever|all time|so far in total|overall)\b/.test(s)) return R("0000-01-01", today, "in total");
  if (new RegExp(`\\d(?:st|nd|rd|th)?(?: of)? (?:${MONTHS})\\b`).test(s) && (m = markDates(` ${s} `, today).s.match(/@(\d{4}-\d{2}-\d{2})/))) return R(m[1], m[1], "on " + niceDate(m[1]));
  if ((m = s.match(new RegExp(`\\b(?:in |for |during )?(${MONTHS})\\b(?! \\d)`))) && !(m[1] === "may" && !/\b(in|for|during) may\b/.test(s))) { let y = +today.slice(0, 4), k = `${y}-${pad(monthNo(m[1]))}`; if (k > ym) k = `${y - 1}${k.slice(4)}`; return { ...R(...monthRange(k), "in " + niceMonth(k)), ym: k }; }
  const d = markDates(` ${s} `, today).s.match(/@(\d{4}-\d{2}-\d{2})/);
  if (d) return R(d[1], d[1], "on " + niceDate(d[1]));
  return { ...R(ym + "-01", today, "this month"), ym, plain: !/\bmonth\b/.test(s) };
}
let lastAsk = null;
function answer(S, text, today) {
  const c = cfg(S), f = (v) => fmt(v, c), W = learn(S), s = ` ${text.toLowerCase().replace(/[’‘]/g, "'").replace(/[?!.,]/g, " ").replace(/ +/g, " ").trim()} `, has = (re) => re.test(s), p = periodOf(s, today), P = dayPlan(S, today), out = (t, o = {}) => ({ text: t, ...o });
  const txns = vals(S, "txns"), ex = txns.filter((t) => t.type === "expense");
  const plural2 = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`, name = (id) => S.cats[id]?.name || "Other";
  const uses = P.owedTotal ? "Bills, goals and what you have to pay back" : "Bills and goals";
  const HELP = ["How much on food last week?", "Can I afford 1500 shoes?", "Who owes me?", "Where is my money going?"];
  const amount = () => { const x = price(tidyText(text).replace(/¤?\b\d+ days?\b/g, " ")); return x?.v || 0; };

  if (has(/^ (hi+|hello|hey|help)( there)? $/) || has(/what can you do|how do (i|you) (use|work)|who are you/)) return out("Type what you spent and I log it, even several at once: lunch 120, auto 60 and lent rahul 200. Or ask me about your money. I work offline and only know what you have logged.", { chips: HELP });
  if (has(/^ (thanks|thank you|thank u|ok thanks)/)) return out("Good. Keep logging, that is the part that works.");

  // can I afford it
  const catHere = vals(S, "cats").filter((x) => x.kind === "expense" && !x.archived).find((x) => s.includes(` ${x.name.toLowerCase()} `)), room = catHere && budgetState(S, catHere.id, monthOf(today));
  if (room && !/\d/.test(s) && has(/\bcan i spend\b/)) return out(room.left > 0 ? `${f(Math.min(room.left, Math.max(0, P.free)))} more on ${catHere.name} this month, to stay in budget.` : `Nothing. ${catHere.name} is ${f(-room.left)} over its budget.`);
  if (has(/\b(afford|can i (buy|spend|get|order)|should i (buy|get|spend|order)|okay to (buy|spend)|worth buying)\b/) || /\d/.test(s) && has(/^ (is|are|would|will)\b.*\b(ok|okay|fine|too much|alright|worth it|good price|expensive)\b/)) {
    const v = amount();
    if (!v) return has(/spend/) ? out(P.free <= 0 ? `Nothing. ${uses} already use up what you have left.` : `Up to ${f(Math.max(0, P.todayLeft))} today and still make it to ${niceDate(P.end)}.`) : out("How much is it? For example: can I afford 1500 shoes?");
    const g = mainGoal(S, today), after = Math.max(0, Math.floor((P.free + P.spentToday - v) / P.days / 100) * 100), item = noteOf(tidyText(text).replace(/[¤]?\d+(\.\d+)?/g, " ").replace(/\b(can|could|should|shall|i|afford|buy|get|order|spend|okay|to|worth|buying|now|for|a|an|the|new|this|rs)\b/gi, " ")), say = [];
    if (v > P.free) say.push(`No. You have ${f(Math.max(0, P.free))} free after ${uses.toLowerCase()}, and this is ${f(v)}.`);
    else if (v <= P.todayLeft) say.push(`Yes. It fits in the ${f(P.todayLeft)} you can still spend today.`);
    else say.push(`You have the money, but it is not free. Safe per day drops from ${f(P.perDay)} to ${f(after)} for the next ${plural2(P.days, "day")}.`);
    if (g?.monthly && v > P.todayLeft) say.push(`It equals ${plural2(Math.ceil(v * 30 / g.monthly), "day")} of saving for ${g.name}.`);
    const h = c.hoursOn && sayMinutes(workMinutes(S, v, today));
    if (h) say.push(`That is ${h} of your work.`);
    if (v > P.todayLeft) say.push("If it is a want, give it 24 hours.");
    return out(say.join(" "), v > P.todayLeft ? { act: { a: "waitfor", text: "Put it on the wait list", v, name: item ? cap1(item) : "Something I want" } } : {});
  }
  if (has(/\b(next|when|until|till|days?)\b/) && has(/\b(money|income|salary|allowance|paid)\b/) && has(/\b(comes?|coming|arrives?|get|next|expected)\b/) && !has(/\b(run out|last)\b/)) return out(P.assumed ? "I don't know when your next money comes. Tap Money left on Home to set a date." : !P.fixed ? `You said this money must last until ${niceDate(addDays(P.next, -1))}, ${plural2(diffDays(today, P.next), "day")} counting today.` : `${niceDate(P.next)}, in ${plural2(diffDays(today, P.next), "day")}.`);
  if (has(/\b(last|latest|recent)\b.*\b(entries|entry|purchases?|expenses|transactions?)\b/)) { const n = Math.min(10, +(s.match(/\b(\d+)\b/)?.[1] || 5)), l = [...txns].sort((a, b) => byWhen(b, a)).slice(0, n); return out(`Your last ${l.length}.`, { ids: l.map((t) => t.id) }); }
  if (has(/\bno[- ]spend\b/)) { const spentOn = new Set(ex.map((t) => t.date)), n = Object.keys(S.checkins).filter((d) => d >= p.a && d <= p.z && !spentOn.has(d)).length; return out(`${plural2(n, "no-spend day")} ${p.n}.`); }
  const bill = has(/\b(paid|pay)\b/) && vals(S, "recur").find((r) => r.type === "expense" && words(r.name).some((w) => w.length > 3 && words(s).includes(w)));
  if (bill) { const l = txns.filter((t) => t.recur === bill.id).sort((a, b) => a.date < b.date ? 1 : -1)[0], due = pending({ ...S, recur: { [bill.id]: bill } }, addDays(today, 40))[0]; return out(`${l ? `${bill.name} was last paid on ${niceDate(l.date)}.` : `${bill.name} has not been paid yet.`}${due ? ` ${f(bill.amount)} is ${due.date < today ? "overdue since" : "due on"} ${niceDate(due.date)}.` : ""}`); }
  // friends
  const fr = friendBalances(S), who = fr.find((x) => s.includes(` ${x.person.toLowerCase()} `) || s.includes(` ${x.person.toLowerCase()}'s `)) || [...W.people].filter((x) => s.includes(` ${x} `)).map((x) => ({ person: txns.find((t) => t.person?.trim().toLowerCase() === x)?.person || cap1(x), balance: 0 }))[0];
  const gb = gaveBook(S), his = who && gb.find((x) => x.key === who.person.toLowerCase()), open = gb.filter((x) => x.open).sort((x, y) => y.open - x.open), openSum = open.reduce((a, x) => a + x.open, 0), names = (l, v) => l.map((x) => `${x.person} ${f(v(x))}`).join(", "), people = { a: "go", to: "plan-friends", text: "See the list" };
  if (has(/\b(maybe|may|might|could)\b.*\b(back|return|pay)\b|\bmaybes?\b/) && !/\d/.test(s)) { const l = his ? open.filter((x) => x === his) : open; return out(l.length ? `${f(l.reduce((a, x) => a + x.open, 0))} may come back: ${names(l, (x) => x.open)}.` : his ? `Nothing from ${who.person} is waiting to come back.` : "Nothing is waiting to come back.", l.length ? { act: people } : {}); }
  if (!has(/\b(card|cc)\b/) && has(/\b(owe|owes|owed|debts?|lent|borrowed)\b/) || who && has(/\b(settle|balance|square)\b/)) {
    if (who) return out(`${who.balance > 0 ? `${who.person} owes you ${f(who.balance)}, ${sinceOf(who)}.` : who.balance < 0 ? `You owe ${who.person} ${f(-who.balance)}, ${sinceOf(who)}.` : `You and ${who.person} are square.`}${his?.open ? ` Another ${f(his.open)} may come back.` : ""}`, who.balance ? { act: { a: "settle", id: who.person, text: "Settle it" } } : {});
    const mine = has(/\bdo i owe\b|\bi owe\b/), l = fr.filter((x) => mine ? x.balance < 0 : x.balance > 0).sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));
    return out((l.length ? `${mine ? "You owe" : "You are owed"} ${f(l.reduce((a, x) => a + Math.abs(x.balance), 0))}: ${l.map((x) => `${x.person} ${f(Math.abs(x.balance))}`).join(", ")}.${mine ? "" : " Ask for the oldest one today."}` : mine ? "You owe nobody." : "Nobody owes you anything.") + (!mine && openSum ? ` ${f(openSum)} more may come back: ${names(open, (x) => x.open)}.` : ""));
  }
  if (who && has(/\bhow (many times|often)\b|\b(pays?|paid|gives?|gave) (me )?back\b|\breturns?\b/) && his?.tries) return out(`${who.person} paid you back ${his.paid} of ${plural2(his.tries, "time")}.${his.open ? ` ${f(his.open)} is still open.` : ""}`);
  if ((who || has(/\b(people|others|friends|everyone|someone|family)\b/)) && has(/\b(spen[dt]|spending|cost|give|gave|given|treat(ed|s)?|gift(s|ed)?|how much|total|paid|send|sent)\b/)) {
    const all = p.plain, a = all ? "0000" : p.a, z = all ? "9999" : p.z, when = all ? "so far" : p.n;
    if (!who) { const l = gb.map((x) => ({ person: x.person, v: keptIn(x, a, z) })).filter((x) => x.v).sort((x, y) => y.v - x.v); return out(l.length ? `${f(l.reduce((t, x) => t + x.v, 0))} on other people ${when}: ${names(l.slice(0, 5), (x) => x.v)}.` : `Nothing on other people ${when}.`, l.length ? { act: people } : {}); }
    const l = (his?.items || []).filter((i) => i.t.date >= a && i.t.date <= z && i.t.amount > i.got), v = l.reduce((t, i) => t + i.t.amount - i.got, 0);
    const lent = txns.filter((t) => !onlyOwed(S, t) && (t.person || "").toLowerCase() === who.person.toLowerCase() && S.accounts[t.to]?.type === "friends" && t.date >= a && t.date <= z).reduce((t, x) => t + x.amount, 0);
    return out(`${l.length ? `${f(v)} on ${who.person} ${when}, ${l.length === 1 ? "one time" : `across ${l.length} times`}.` : lent ? "" : `Nothing on ${who.person} ${when}.`}${lent ? `${l.length ? " You also" : "You"} lent ${who.person} ${f(lent)}${l.length ? "" : ` ${when}`}.` : ""}${who.balance > 0 ? ` ${f(who.balance)} is still owed to you.` : who.balance < 0 ? ` You owe ${who.person} ${f(-who.balance)}.` : ""}`, { ids: l.sort((x, y) => byWhen(y.t, x.t)).slice(0, 3).map((i) => i.t.id) });
  }
  // will it last
  if (has(/\b(run out|last (me )?(till|until)|make it|end of (the )?month|month end|enough)\b/) || has(/\bwill i\b/) && has(/\b(over|spend)\b/)) {
    const q = projection(S, today);
    if (!q) return out("Log some spending first, then I can work out where the month is heading.");
    if (q.wait) return out(`I need ${plural2(q.wait, "more day")} of entries before I can estimate that.`);
    const need = q.pace + P.billTotal, money = P.left;
    return out(`At your pace of about ${f(Math.round(q.perDay / 100) * 100)} a day, you will have spent ${f(Math.round(q.total / 1e3) * 1e3)} by month end. ${need > money ? `You have ${f(Math.max(0, money))} left, so you run short by about ${f(Math.round((need - money) / 1e3) * 1e3)}. Keep it under ${f(P.perDay)} a day.` : `You have ${f(money)} left, so it lasts.`}`);
  }
  // how to do better
  if (has(/\b(save more|spend less|cut|reduce|improve|stop wasting|wasting|advice|tips?|suggest|what should i do)\b/)) {
    const m = monthlyByCat(S, today).cats.filter((x) => !S.cats[x.cat].essential)[0], i = insights(S, today).out.find((x) => x.k === "leak");
    if (!m && !i) return out("Log for a week first. I would only be guessing.");
    const x = i ? S.cats[i.cat].name : name(m.cat);
    return out(`Start with ${x}. ${i ? i.text : `You spend about ${f(m.v)} a month on it.`} Change that one thing this week, not everything.`, { act: { a: "go", to: "insights-whatif", text: "Try the sliders" } });
  }
  if (has(/\b(goals?|saving for|savings? goal)\b/) || activeGoals(S).some((g) => s.includes(g.name.toLowerCase()))) {
    const g = activeGoals(S).find((x) => s.includes(x.name.toLowerCase())) || mainGoal(S, today);
    if (!g) return out("You have no active goal. Set one under Plan, Goals.");
    const q = goalState(S, g, today);
    return out(q.left === 0 ? `${g.name} is fully funded.` : `${g.name}: ${f(q.saved)} of ${f(g.target)}, ${q.pct}% there.${g.monthly && q.finish ? ` At ${f(g.monthly)} a month you finish in ${niceMonth(q.finish)}.` : ""}${q.due ? ` You still need to set aside ${f(q.due)} now.` : ""}`);
  }
  if (has(/\b(bills?|due|subscriptions?|upcoming)\b/)) {
    const l = pending(S, addDays(today, 14), ["expense"]), subs = vals(S, "recur").filter((r) => r.type === "expense" && !r.paused);
    if (has(/subscription/)) { const q = subs.filter((r) => r.sub); return out(q.length ? `${plural2(q.length, "subscription")}, about ${f(q.reduce((a, r) => a + perMonth(r), 0))} a month: ${q.map((r) => `${r.name} ${f(r.amount)}`).join(", ")}.` : "No subscriptions are tracked. Add them under Plan, Bills."); }
    return out(l.length ? `${f(l.reduce((a, o) => a + o.r.amount, 0))} due in the next 14 days: ${l.map((o) => `${o.r.name} ${f(o.r.amount)} on ${niceDate(o.date)}`).join(", ")}.` : "Nothing is due in the next 14 days.");
  }
  const cat = (() => { const l = vals(S, "cats").filter((x) => x.kind === "expense"); return l.find((x) => s.includes(` ${x.name.toLowerCase()} `)) || l.find((x) => words(x.name).some((w) => w.length > 3 && words(s).includes(w))); })();
  if (has(/\bbudgets?\b/)) {
    const l = budgets(S, monthOf(today)), b = cat && l.find((x) => x.cat === cat.id);
    if (!l.length) return out("You have no budgets yet. One for the category you worry about most is enough.", { act: { a: "go", to: "plan-budgets", text: "Set one" } });
    if (cat && !b) return out(`${cat.name} has no budget.`);
    const say = (x) => x.spent > x.limit ? `${name(x.cat)} is ${f(x.spent - x.limit)} over` : `${name(x.cat)} has ${f(x.left)} left`;
    return out(b ? `${say(b)}. You have used ${f(b.spent)} of ${f(b.limit)}.` : `${l.sort((x, y) => pctOf(y) - pctOf(x)).map(say).join(", ")}.`);
  }
  if (has(/\bstreak\b/)) { const q = streak(S, today); return out(`${plural2(q.count, "day")} in a row.${q.done ? "" : " Today is not logged yet."}`); }
  if (has(/\b(safe|allowed to spend|per day|a day|each day|daily)\b/) && !has(/\b(average|avg|usually|normally|did i)\b/)) return out(P.free <= 0 ? `Nothing is safe to spend. ${uses} already use up what is left.` : `${f(P.perDay)} a day until ${niceDate(P.end)}. Today you have ${P.todayLeft >= 0 ? `${f(P.todayLeft)} left` : `gone ${f(-P.todayLeft)} over`}.`);
  if (has(/\b(left|remaining|balance|have in|do i have|money in|how much money)\b|\bowe\b.*\b(card|cc)\b/) && !has(/\b(spent|spend|spending)\b/)) {
    const a = vals(S, "accounts").filter((x) => !x.archived && x.type !== "before").find((x) => s.includes(` ${x.name.toLowerCase()} `)) || methods(S).out.map(([n, id]) => s.includes(` ${n.toLowerCase()} `) && S.accounts[id]).find(Boolean);
    if (a) { const b = balances(S, today)[a.id]; return out(a.type === "card" ? b < 0 ? `You owe ${f(-b)} on ${a.name}${a.limit ? `, out of a ${f(a.limit)} limit` : ""}.` : `You owe nothing on ${a.name}.` : `${f(b)} in ${a.name}.`); }
    return out(`${f(P.left)}, and it has to last ${plural2(P.days, "day")}, to ${niceDate(P.end)}.${P.billTotal ? ` ${f(P.billTotal)} of it is for bills.` : ""} That is ${f(P.perDay)} a day.`);
  }
  // earned
  if (has(/\b(earn|earned|income|receive|received|get from|got from|come in|came in)\b/)) { const v = txns.filter((t) => t.type === "income" && t.date >= p.a && t.date <= p.z).reduce((a, t) => a + t.amount, 0); return out(v ? `${f(v)} came in ${p.n}.${drawn(S, p.a, p.z) ? ` ${f(drawn(S, p.a, p.z))} of that was from trading or savings, not income.` : ""}` : `No income is logged ${p.n}.`); }
  if (!ex.length) return out("I have nothing to look at yet. Log a few expenses, then ask again.", { chips: ["lunch 120 cash", "auto 60"] });

  const inP = ex.filter((t) => t.date >= p.a && t.date <= p.z), total = totalSpent(S, p.a, p.z);
  if (has(/\bsav(e|ed|ing|ings)\b/)) { const m = monthStats(S, p.ym || monthOf(today), today); return out(m.rate === null ? `No income is logged ${p.n}, so there is nothing to compare your spending with.` : m.rate >= 0 ? `You kept ${m.rate}% of what you earned ${p.n}: ${f(m.income - m.spent)} of ${f(m.income)}.` : `You spent ${f(m.spent - m.income)} more than you earned ${p.n}.`); }
  // compare months
  if (has(/\b(compare|compared|vs|versus|than last|more or less|why)\b/)) {
    const ym = p.ym && p.ym !== monthOf(today) && !has(/last month|than/) ? p.ym : monthOf(today), m = monthStats(S, ym, today);
    if (m.diff === null) return out("There is no earlier month to compare with yet.");
    const prev = addMonths(ym, -1), to = m.partial ? `${prev}-${pad(Math.min(+today.slice(8), daysIn(prev)))}` : monthRange(prev)[1], A = spendByCat(S, ym + "-01", m.partial ? today : monthRange(ym)[1]), B = spendByCat(S, prev + "-01", to);
    const ch = [...new Set([...Object.keys(A), ...Object.keys(B)])].map((k) => ({ k, d: (A[k] || 0) - (B[k] || 0) })).sort((x, y) => m.diff >= 0 ? y.d - x.d : x.d - y.d)[0];
    return out(`${f(m.spent)} against ${f(m.prev)}${m.partial ? " by the same day last month" : " the month before"}: ${f(Math.abs(m.diff))} ${m.diff > 0 ? "more" : m.diff < 0 ? "less" : "difference"}.${ch && ch.d && Math.sign(ch.d) === Math.sign(m.diff) ? ` The main reason is ${name(ch.k)}, ${ch.d > 0 ? "up" : "down"} ${f(Math.abs(ch.d))}.` : ""}`);
  }
  // what are we asking about: a category, or a word from your notes
  const stop = new Set("how much did i spend spent spending on in for the last this month week year today yesterday day days total have what is was my of money much many times time and about show me tell all a an past average avg per usually biggest most expensive expense expenses purchase top list give where does go going which category number buy bought eat ate drink went get often ethra kitna so far do at to from innale innu aaj kal cheythu chilavaayi chilavu rate savings save saved cost costs me cheap worth can more less with using by paid pay did last first thing things stuff item items purchases entries much".split(" "));
  const left = words(s).filter((w) => !stop.has(w) && !new RegExp(`^(${MONTHS}|${WEEK}|\\d+(st|nd|rd|th)?)$`).test(w)), inNotes = (w) => ex.some((t) => words(t.note).includes(w));
  let word = left.find(inNotes) || left.at(-1) || null, topic = null;
  const way = !cat && !left.some(inNotes) && methods(S).out.find(([n]) => s.includes(` ${n.toLowerCase()} `));
  if (way) topic = { hit: (t) => t.account === way[1], n: S.accounts[way[1]].name };
  else if (cat) topic = { cat: cat.id, n: cat.name };
  else if (word) {
    const hit = (t) => words(t.note).some((w) => w === word || w === word + "s" || w + "s" === word || word.length > 4 && far(w, word, 1) < 2);
    if (ex.some(hit)) topic = { hit, n: word };
    else { const k = known(W, word), g = k && Object.entries(k.r).sort((a, b) => b[1] - a[1])[0][0]; topic = g ? { hit: () => false, n: word, g } : null; if (!topic) word = "?" + word; }
  }
  const follow = has(/^ (and|what about|how about) /);
  if (follow && lastAsk) { if (!topic) topic = lastAsk.topic; if (p.plain && lastAsk.p) Object.assign(p, lastAsk.p); }
  const part = (t) => topic.cat ? t.parts?.filter((x) => x.cat === topic.cat).reduce((a, x) => a + x.amount, 0) || 0 : topic.hit(t) ? t.amount : 0;
  const rows = topic ? ex.filter((t) => t.date >= p.a && t.date <= p.z && part(t) > 0) : inP;
  if (topic || has(/\b(spend|spent|spending|total|how much|ethra|kitna)\b/)) lastAsk = { topic, p };

  if (has(/\bhow (many times|often)\b/) && topic) return out(rows.length ? `${plural2(rows.length, "time")} ${p.n}, ${f(rows.reduce((a, t) => a + part(t), 0))} in all.` : `Not once ${p.n}.`);
  if (has(/\b(average|avg|usually|normally)\b/)) { const from = p.a < ex.map((t) => t.date).sort()[0] ? ex.map((t) => t.date).sort()[0] : p.a, d = Math.max(1, diffDays(from, p.z) + 1), v = topic ? ex.filter((t) => t.date >= from && t.date <= p.z).reduce((a, t) => a + part(t), 0) : totalSpent(S, from, p.z); return out(`About ${f(Math.round(v / d / 100) * 100)} a day${topic ? ` on ${topic.n}` : ""} ${p.n}.`); }
  if (has(/\b(biggest|largest|most expensive|highest|costliest)\b/) && !has(/\bcategory|leak\b/)) { const t = [...rows].sort((a, b) => b.amount - a.amount)[0]; return out(t ? `${f(t.amount)} on ${t.note || name(t.parts[0].cat)}, ${niceDate(t.date)}.` : `Nothing was spent ${p.n}.`, t ? { ids: [t.id] } : {}); }
  if (has(/\bleaks?\b/)) { const w = insights(S, today).out.find((x) => x.k === "leak"); if (w) return out(`${w.title}. ${w.text}`, { act: { a: "go", to: "insights-whatif", text: "Try the sliders" } }); }
  if (has(/\bwhere\b|\bmost\b|\bleak\b|\bcategor|\bbreak ?down\b|\bsummary\b|\bgoing\b/) && !topic) {
    const l = Object.entries(spendByCat(S, p.a, p.z)).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 4), w = insights(S, today).out.find((x) => x.k === "leak");
    return out(l.length ? `${f(total)} ${p.n}. ${l.map(([k, v]) => `${name(k)} ${f(v)} (${Math.round(v * 100 / Math.max(1, total))}%)`).join(", ")}.${w && p.ym === monthOf(today) ? ` The part you can cut is ${S.cats[w.cat].name}.` : ""}` : `Nothing was spent ${p.n}.`);
  }
  if (topic) {
    const refund = topic.cat ? (spendByCat(S, p.a, p.z)[topic.cat] || 0) : rows.reduce((a, t) => a + part(t), 0), n = rows.length;
    if (!n) return out(`Nothing on ${topic.n} ${p.n}.`);
    const b = topic.cat && p.ym === monthOf(today) && budgetState(S, topic.cat, p.ym);
    return out(`${f(refund)} on ${topic.n} ${p.n}, across ${plural2(n, "purchase")}.${b ? b.spent > b.limit ? ` That is ${f(b.spent - b.limit)} over your budget.` : ` ${f(b.left)} of the budget is left.` : ""}`, { ids: [...rows].sort((a, b2) => b2.amount - a.amount).slice(0, 3).map((t) => t.id) });
  }
  if (word?.[0] === "?" && has(/\b(spend|spent|on|for)\b/)) return out(`I found nothing about "${word.slice(1)}" in your entries.`, { chips: HELP });
  if (has(/\b(spend|spent|spending|total|how much|expenses?|show|list|what did i|ethra|kitna|buy|bought)\b/) || follow || !p.plain && s.trim().split(" ").length < 3) {
    const l = [...inP].sort((a, b) => b.amount - a.amount);
    return out(l.length ? `${f(total)} ${p.n}, across ${plural2(l.length, "purchase")}.` : S.checkins[p.a] && p.a === p.z ? `Nothing ${p.n}. It was a no-spend day.` : `Nothing is logged ${p.n}.`, { ids: l.slice(0, 3).map((t) => t.id) });
  }
  return out("I can't answer that. I only know what you have logged, and I work without the internet. Try one of these.", { chips: HELP, lost: true });
}

// Short orders rather than entries: undo, budgets, and things to wait for.
function command(S, text) {
  const s = ` ${text.toLowerCase().replace(/[?!.,]/g, " ").replace(/ +/g, " ").trim()} `, cat = () => vals(S, "cats").filter((c) => c.kind === "expense" && !c.archived).find((c) => s.includes(` ${c.name.toLowerCase()} `));
  if (/^ (undo|undo that|undo last|cancel that|delete that|remove that|oops) $/.test(s)) return { undo: true };
  if (/^ (delete|remove|cancel) (the |my )?(last|latest|previous)( one| entry| expense)? $/.test(s)) return { drop: true };
  let m;
  if (/\bbudget\b|\blimit\b/.test(s) && /\d/.test(s) && (m = price(tidyText(text)))) { const c = cat(); return c ? { budget: c.id, v: m.v } : /\b(month|monthly|total|overall|everything)\b/.test(s) ? { cap: true, v: m.v } : null; }
  if (/\b(want to buy|wanna buy|thinking of (buying|getting)|planning to buy|thinking about buying|tempted)\b/.test(s) && (m = price(tidyText(text)))) return { wait: cap1(noteOf(tidyText(text).replace(/¤?\b\d+(\.\d+)?\b/g, " ").replace(/\b(i|want|wanna|to|buy|buying|getting|thinking|of|about|planning|tempted|by|for|a|an|the|new|am|im|i'm)\b/gi, " ")) || "Something I want"), v: m.v };
  return null;
}
