// Effects. Each one checks the setting itself, so nothing here can slow down or block saving.
const DEVICE_CALM = matchMedia("(prefers-reduced-motion: reduce)");
const COARSE = matchMedia("(pointer: coarse)");
const motion = () => conf().motion || (DEVICE_CALM.matches ? "reduced" : "full");
const lively = () => motion() === "full";

// ---- sound: short tones made on the spot, only after a tap
let audio = null;
function tone(at, from, to, len, vol, type = "sine") {
  const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(audio.destination);
  o.start(t);
  o.stop(t + len + 0.02);
}
const TUNES = {
  saved: [[0, 420, 400, 0.07, 0.5], [0.045, 560, 540, 0.06, 0.28]],
  deleted: [[0, 300, 170, 0.15, 0.5, "triangle"]],
  warning: [[0, 392, 388, 0.16, 0.5], [0.17, 311, 306, 0.22, 0.5]],
  goal: [[0, 523, 523, 0.26, 0.4, "triangle"], [0.09, 659, 659, 0.26, 0.4, "triangle"], [0.18, 784, 784, 0.28, 0.4, "triangle"], [0.27, 1047, 1047, 0.5, 0.42, "triangle"]]
};
let lastSound = null;
function sound(name) {
  const c = conf();
  if (c.sound === false || !(c.volume ?? 0.5)) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();
    const v = c.volume ?? 0.5;
    for (const [at, a, b, len, vol, type] of TUNES[name]) tone(at, a, b, len, vol * v * 0.5, type);
    lastSound = name;
  } catch {}
}
const buzz = (p) => { if (conf().haptic !== false) try { navigator.vibrate?.(p); } catch {} };

// ---- numbers that roll: only the digits that changed move
const shown = {};
function roll(root = document) {
  for (const el of $$("[data-n]", root)) {
    const k = el.dataset.n, now = el.textContent, old = shown[k];
    shown[k] = now;
    if (old === undefined || old === now || !lively()) continue;
    const a = old.padStart(now.length), out = [];
    for (let i = 0; i < now.length; i++) {
      const was = a[a.length - now.length + i], c = now[i];
      out.push(was === c || !/\d/.test(c) ? esc(c) : `<i class="dg"><b>${esc(c)}</b><b aria-hidden="true">${esc(was)}</b></i>`);
    }
    el.innerHTML = out.join("");
    setTimeout(() => { if (el.isConnected && el.querySelector(".dg")) el.textContent = now; }, 340);
  }
}

// ---- a saved expense drops into its category
function fly(from, cat) {
  const to = $(`[data-coin="${CSS.escape(cat)}"]`) || $('.nav [data-to="entries"]');
  if (!to || !from || !lively()) return;
  const b = to.getBoundingClientRect();
  if (b.bottom < 0 || b.top > innerHeight || b.right < 0 || b.left > innerWidth) return;
  const c = document.createElement("div"), s = 34, x0 = from.x - s / 2, y0 = from.y - s / 2, x1 = b.x + b.width / 2 - s / 2, y1 = b.y + b.height / 2 - s / 2;
  c.className = "flyer coin";
  c.innerHTML = catIcon(cat);
  document.body.append(c);
  const go = c.animate([
    { transform: `translate(${x0}px,${y0}px) scale(1.25)`, easing: "cubic-bezier(.3,0,.7,.6)" },
    { transform: `translate(${(x0 + x1) / 2}px,${Math.min(y0, y1) - 50}px) scale(1.1) rotateY(180deg)`, easing: "cubic-bezier(.3,.4,.6,1)" },
    { transform: `translate(${x1}px,${y1}px) scale(.7) rotateY(360deg)` }], { duration: 300, fill: "both" });
  go.onfinish = go.oncancel = () => { c.remove(); to.animate([{ transform: "scale(1)" }, { transform: "scale(1.16)" }, { transform: "scale(1)" }], { duration: 240, easing: "ease-out" }); };
}

function confetti() {
  if (!lively()) return;
  const c = document.createElement("canvas"), x = c.getContext("2d"), W = c.width = innerWidth, H = c.height = innerHeight, t0 = performance.now();
  c.className = "confetti";
  // inside the open dialog if there is one, otherwise it would be hidden behind it
  (document.querySelector("dialog[open]") || document.body).append(c);
  const p = accentOf(), cols = [okl(p.l, p.c, p.h), okl(0.82, 0.13, 85), okl(0.9, 0.02, p.h), okl(0.7, 0.16, 25)];
  const bits = Array.from({ length: 80 }, (_, i) => ({ x: W / 2 + (Math.random() - 0.5) * 80, y: H * 0.42, a: Math.random() * 7, vx: (Math.random() - 0.5) * 13, vy: -7 - Math.random() * 9, r: 3 + Math.random() * 5, c: cols[i % 4] }));
  const step = (t) => {
    const k = (t - t0) / 1500;
    if (k >= 1) return c.remove();
    x.clearRect(0, 0, W, H);
    x.globalAlpha = Math.min(1, (1 - k) * 2.5);
    for (const b of bits) {
      b.x += b.vx; b.y += b.vy; b.vy += 0.36; b.vx *= 0.985; b.a += 0.16;
      x.fillStyle = b.c;
      x.beginPath();
      x.ellipse(b.x, b.y, b.r, b.r * Math.abs(Math.cos(b.a)) + 0.6, 0, 0, 7);
      x.fill();
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ---- colour: every surface is tinted by the accent's hue, so each accent is a full theme
const ACCENTS = {
  cobalt: { name: "Cobalt", h: 263, c: 0.2, light: 0.5, dark: 0.62 },
  orchid: { name: "Orchid", h: 335, c: 0.19, light: 0.53, dark: 0.66 },
  fern: { name: "Fern", h: 152, c: 0.13, light: 0.5, dark: 0.68 },
  mercury: { name: "Mercury", h: 250, c: 0.014, light: 0.45, dark: 0.8 }
};
const okl = (l, c, h, a = 1) => `oklch(${l.toFixed(3)} ${c.toFixed(3)} ${h.toFixed(1)}${a < 1 ? ` / ${a}` : ""})`;
const isDark = () => { const t = conf().theme || "auto"; return t === "dark" || t === "auto" && (document.documentElement.dataset.theme ? document.documentElement.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches); };
const accentOf = () => { const a = ACCENTS[conf().accent] || ACCENTS.cobalt; return { h: a.h, c: a.c, l: isDark() ? a.dark : a.light }; };
function liquidOf(health) {
  const d = isDark(), a = accentOf();
  if (health === "watch") return { l: d ? 0.8 : 0.78, c: 0.15, h: 74, on: "dark" };
  if (health === "bad") return { l: d ? 0.64 : 0.57, c: 0.2, h: 27, on: "light" };
  return { ...a, on: a.l > 0.72 ? "dark" : "light" };
}

/* ---- the orb
   Liquid height = money left out of this month's money. Ticks on the rim = days of the month, lit when gone.
   Liquid lower than the unlit share of the rim means money is running out before the month does. */
const Orb = {
  lvl: 0, vel: 0, target: 0, amp: 0, tilt: 0, tiltTo: 0, col: null, to: null, run: false, seen: true, first: true, awake: 0, cut: "",
  mount(canvas, d) {
    this.cv = canvas;
    this.dim = daysIn(monthOf(today()));
    this.day = +today().slice(8);
    this.target = d.fill;
    this.to = liquidOf(d.health);
    const jump = this.first || !lively();
    if (!lively()) { this.lvl = this.target; this.col = { ...this.to }; this.vel = 0; }
    if (this.first) { this.first = false; this.lvl = lively() ? Math.max(0, this.target - 0.18) : this.target; this.amp = 7; }
    if (!this.col) this.col = { ...this.to };
    if (!jump && Math.abs(this.target - this.lvl) > 0.002) this.amp = Math.min(16, 6 + Math.abs(this.target - this.lvl) * 60);
    this.io?.disconnect();
    this.io = new IntersectionObserver((e) => { this.seen = e.at(-1).isIntersecting; this.kick(); });
    this.io.observe(canvas);
    this.size();
    this.cut = "";
    this.wake();
  },
  size() {
    const w = this.cv.clientWidth, r = Math.min(2, devicePixelRatio || 1);
    if (!w) return;
    this.w = w;
    if (this.cv.width !== Math.round(w * r) || this.cv.height !== this.cv.width) { this.cv.width = this.cv.height = Math.round(w * r); }
    this.cx = this.cv.getContext("2d");
    this.cx.setTransform(r, 0, 0, r, 0, 0);
  },
  wake(ms = 4500) { this.awake = Math.max(this.awake, performance.now() + ms); this.kick(); },
  splash(n = 12) { if (lively()) { this.awake = performance.now() + 4500; this.amp = Math.min(18, this.amp + n); this.kick(); } },
  kick() {
    if (!this.cv?.isConnected) return;
    if (!lively()) { this.draw(0); return; }
    if (this.run) return;
    this.run = true;
    let last = 0;
    const step = (t) => {
      if (!this.run || !this.cv?.isConnected || !this.seen || document.hidden || !lively()) { this.run = false; return; }
      requestAnimationFrame(step);
      if (t - last < 30) return;          // about 30 frames a second is enough for liquid, and kinder to the battery
      last = t;
      this.vel = (this.vel + (this.target - this.lvl) * 0.07) * 0.78;
      this.lvl += this.vel;
      // On a phone the liquid comes to rest after a few seconds, so the phone can rest too. Touch, tilt or a new entry wakes it.
      const rest = COARSE.matches && t > this.awake;
      this.amp += ((rest ? 0 : 2.4) - this.amp) * (rest ? 0.07 : 0.035);
      this.tilt += (this.tiltTo - this.tilt) * 0.08;
      for (const k of ["l", "c"]) this.col[k] += (this.to[k] - this.col[k]) * 0.09;
      this.col.h += (((this.to.h - this.col.h + 540) % 360) - 180) * 0.09;
      this.draw(t / 1000);
      if (rest && this.amp < 0.12 && Math.abs(this.vel) < 0.0002) this.run = false;
    };
    requestAnimationFrame(step);
  },
  draw(t) {
    const x = this.cx, w = this.w, m = w / 2, r = m - 17, q = this.col, dark = isDark();
    if (!x || !w) return;
    x.clearRect(0, 0, w, w);
    // rim: one tick a day
    const edge = dark ? 0.42 : 0.8;
    for (let i = 0; i < this.dim; i++) {
      const a = -Math.PI / 2 + (i + 0.5) / this.dim * Math.PI * 2, gone = i < this.day, now = i === this.day - 1, r1 = m - (now ? 1 : 4), r0 = m - 11;
      x.strokeStyle = gone ? okl(q.l, q.c, q.h) : okl(edge, Math.min(q.c, 0.02), q.h);
      x.lineWidth = now ? 4 : 2.5;
      x.lineCap = "round";
      x.beginPath();
      x.moveTo(m + Math.cos(a) * r0, m + Math.sin(a) * r0);
      x.lineTo(m + Math.cos(a) * r1, m + Math.sin(a) * r1);
      x.stroke();
    }
    // glass
    x.save();
    x.beginPath();
    x.arc(m, m, r, 0, 7);
    x.clip();
    let g = x.createRadialGradient(m, m * 0.7, r * 0.2, m, m, r);
    g.addColorStop(0, dark ? okl(0.27, Math.min(q.c, 0.03), q.h) : okl(0.995, 0.002, q.h));
    g.addColorStop(1, dark ? okl(0.2, Math.min(q.c, 0.03), q.h) : okl(0.925, Math.min(q.c, 0.022), q.h));
    x.fillStyle = g;
    x.fillRect(0, 0, w, w);
    // liquid
    const lv = Math.max(0, Math.min(1, this.lvl)), y = m + r - lv * 2 * r, on = lively(), A = on ? this.amp * Math.min(1, lv * 14) * Math.min(1, (1 - lv) * 14) : 0;
    const wave = (px, s, k, ph) => y + Math.sin(px / w * k + t * s + ph) * A + Math.sin(px / w * k * 1.9 - t * s * 0.7 + ph) * A * 0.35 + (px - m) * Math.tan(this.tilt);
    const fillWave = (s, k, ph, style) => {
      x.beginPath();
      x.moveTo(0, w);
      for (let px = 0; px <= w; px += 4) x.lineTo(px, wave(px, s, k, ph));
      x.lineTo(w, w);
      x.fillStyle = style;
      x.fill();
    };
    if (lv > 0.002) {
      fillWave(1.1, 6, 2, okl(q.l + 0.09, q.c * 0.8, q.h, 0.45));
      g = x.createLinearGradient(0, y, 0, m + r);
      g.addColorStop(0, okl(q.l + 0.04, q.c, q.h));
      g.addColorStop(1, okl(q.l - (dark ? 0.2 : 0.13), q.c, q.h + 4));
      fillWave(1.5, 7, 0, g);
      // bright line where liquid meets air
      x.beginPath();
      for (let px = 0; px <= w; px += 4) x.lineTo(px, wave(px, 1.5, 7, 0));
      x.strokeStyle = okl(Math.min(0.97, q.l + 0.24), q.c * 0.5, q.h, 0.8);
      x.lineWidth = 1.5;
      x.stroke();
      if (on) for (let i = 0; i < 7; i++) {
        const p = (t * (0.05 + i * 0.011) + i * 0.37) % 1, bx = m + Math.sin(i * 2.4 + t * 0.5) * r * 0.55, by = m + r - p * lv * 2 * r;
        x.beginPath();
        x.arc(bx, by, 1.2 + i % 3 * 0.9, 0, 7);
        x.fillStyle = okl(0.98, 0.01, q.h, 0.28 * (1 - p));
        x.fill();
      }
    }
    // light on the glass
    g = x.createRadialGradient(m - r * 0.42, m - r * 0.55, 0, m - r * 0.42, m - r * 0.55, r * 0.75);
    g.addColorStop(0, `rgba(255,255,255,${dark ? 0.2 : 0.55})`);
    g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g;
    x.fillRect(0, 0, w, w);
    x.restore();
    x.beginPath();
    x.arc(m, m, r - 0.75, 0, 7);
    x.strokeStyle = dark ? "rgba(255,255,255,.16)" : okl(0.45, 0.04, q.h, 0.22);
    x.lineWidth = 1.5;
    x.stroke();
    // the number is drawn twice in the page, dark above the liquid and light inside it
    const cut = y.toFixed(1) + "px";
    if (cut !== this.cut) this.cv.parentElement.style.setProperty("--cut", this.cut = cut);
  }
};
// Tilting a phone tilts the liquid. Browsers refuse this inside a framed page, so it is not asked for there.
if (self === top) addEventListener("deviceorientation", (e) => { if (e.gamma !== null && Math.abs(e.gamma) < 80) {
  const to = Math.max(-0.3, Math.min(0.3, -e.gamma * Math.PI / 180 * 0.55));
  if (Math.abs(to - Orb.tiltTo) > 0.03) { Orb.tiltTo = to; Orb.wake(2500); }
} });
addEventListener("pointerdown", () => Orb.cv?.isConnected && Orb.wake(), { passive: true });

// ---- cards lean towards the pointer, desktop only
const HOVER = matchMedia("(hover: hover) and (pointer: fine)");
let leaning = null;
addEventListener("pointermove", (e) => {
  if (!HOVER.matches || e.pointerType !== "mouse" || !lively()) return;
  if (Orb.cv?.isConnected) Orb.tiltTo = (e.clientX / innerWidth - 0.5) * -0.12;
  const c = e.target.closest?.(".tilt");
  if (leaning && leaning !== c) leaning.style.transform = "";
  leaning = c;
  if (!c) return;
  const b = c.getBoundingClientRect(), x = (e.clientX - b.x) / b.width - 0.5, y = (e.clientY - b.y) / b.height - 0.5;
  c.style.transform = `perspective(900px) rotateX(${(-y * 2.4).toFixed(2)}deg) rotateY(${(x * 2.8).toFixed(2)}deg)`;
}, { passive: true });
document.addEventListener("pointerleave", () => { if (leaning) leaning.style.transform = ""; leaning = null; });
