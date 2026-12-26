// Joins the source files into one page. No minifying, so the result stays readable.
import { readFileSync as r, writeFileSync as w, mkdirSync, copyFileSync } from "node:fs";
import { createHash } from "node:crypto";
const src = ["core", "ai", "io", "demo", "store", "fx", "base", "home", "entry", "plan", "insights", "prefs", "main"].map((n) => `// ==================== ${n}.js\n` + r(`src/${n}.js`, "utf8")).join("\n");
const face = (f, range) => `@font-face{font-family:"Chillara Sans";font-weight:400 780;font-stretch:100% 125%;font-display:block;src:url(data:font/woff2;base64,${r(f).toString("base64")}) format("woff2");unicode-range:${range}}\n`;
const font = face("mona.woff2", "U+0020-00FF,U+2013-2014,U+2018-201D,U+2022,U+2026,U+2212") + face("rupee.woff2", "U+20B9");
const page = (head, tail = "") => r("src/index.html", "utf8").replace("<!--HEAD-->", () => head).replace("/*FONT*/", () => font).replace("/*CSS*/", () => r("src/style.css", "utf8")).replace("/*JS*/", () => `{\n${src}\n${tail}}`);
mkdirSync("dist/app", { recursive: true });
mkdirSync("dist/artifact", { recursive: true });
const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline';font-src data:;img-src data: blob: 'self';manifest-src 'self';worker-src 'self';connect-src 'self';base-uri 'none';form-action 'none'">`;
const app = page(`${csp}\n<link rel="icon" href="icon.svg"><link rel="apple-touch-icon" href="icon-192.png"><link rel="manifest" href="manifest.webmanifest">`, `if (/^https?:$/.test(location.protocol) && "serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});\n`);
w("dist/app/index.html", app);
w("dist/artifact/index.html", page(""));
w("dist/Chillara.html", page(`${csp}\n<link rel="icon" href="data:image/svg+xml;base64,${Buffer.from(r("public/icon.svg")).toString("base64")}">`));
const v = createHash("sha1").update(app).digest("hex").slice(0, 10);
w("dist/app/sw.js", r("src/sw.js", "utf8").replaceAll("VERSION", v));
for (const f of ["manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png", "icon-mask.png"]) copyFileSync("public/" + f, "dist/app/" + f);
copyFileSync("FONT-LICENSE.txt", "dist/app/FONT-LICENSE.txt");
console.log("built", v, (app.length / 1024).toFixed(0) + " KB");
