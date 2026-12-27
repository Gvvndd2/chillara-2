// Builds the page for the old address into dist/moved. Run it from source/: node moved/build.mjs
import { readFileSync as r, writeFileSync as w, mkdirSync, copyFileSync } from "node:fs";
import { createHash } from "node:crypto";
const face = (f, range) => `@font-face{font-family:"Chillara Sans";font-weight:400 780;font-stretch:100% 125%;font-display:block;src:url(data:font/woff2;base64,${r(f).toString("base64")}) format("woff2");unicode-range:${range}}\n`;
const js = `{\n${["src/core.js", "src/io.js", "moved/page.js"].map((f) => r(f, "utf8")).join("\n")}\n}`;
const page = r("moved/index.html", "utf8").replace("/*FONT*/", () => face("mona.woff2", "U+0020-00FF,U+2013-2014,U+2018-201D,U+2022,U+2026,U+2212")).replace("/*JS*/", () => js);
mkdirSync("dist/moved", { recursive: true });
w("dist/moved/index.html", page);
w("dist/moved/sw.js", r("src/sw.js", "utf8").replaceAll("VERSION", createHash("sha1").update(page).digest("hex").slice(0, 10)));
for (const f of ["manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png", "icon-mask.png"]) copyFileSync("public/" + f, "dist/moved/" + f);
copyFileSync("FONT-LICENSE.txt", "dist/moved/FONT-LICENSE.txt");
w("dist/moved/README.md", "# Chillara 2 has moved\n\nThe app is at https://chillara-app.github.io/. This branch only holds the page that says so at the old address. The source is on the `main` branch.\n");
w("dist/moved/.nojekyll", "");
console.log("moved page", (page.length / 1024).toFixed(0) + " KB");
