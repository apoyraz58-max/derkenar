// Builds the Office add-in into dist/addin.
//   BASE_URL  where taskpane.html will be served (default: GitHub Pages).
//             Example for a local server: BASE_URL=https://localhost:3000/ npm run build
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { cspMeta } from "./csp.mjs";
import { shortcutManifest } from "./kisayol-manifest.mjs";

const root = new URL("../", import.meta.url);
const out = new URL("dist/addin/", root);
const pkg = JSON.parse(await readFile(new URL("package.json", root), "utf8"));

let baseUrl = process.env.BASE_URL ?? "https://apoyraz58-max.github.io/derkenar/";
if (!baseUrl.endsWith("/")) baseUrl += "/";
if (!baseUrl.startsWith("https://") && !process.env.ALLOW_HTTP) throw new Error("BASE_URL must use https:// (Office requires it).");

// Release channel (docs/SURUM.md): "kararli" at the site root, "deneme" under deneme/. The test
// channel is a second add-in (its own Id and name) so both can be installed side by side, keeps
// its library in its own database, and with SHARED_DATA reads the large built-in data (data/)
// from the stable build instead of publishing a second copy (GitHub Pages limit, KI-015).
const channel = process.env.CHANNEL ?? "kararli";
if (!["kararli", "deneme"].includes(channel)) throw new Error(`CHANNEL must be "kararli" or "deneme", not "${channel}".`);
const sharedData = process.env.SHARED_DATA ?? "";
if (sharedData && !/^(\.\.\/)+$/.test(sharedData)) throw new Error(`SHARED_DATA must be a relative parent path such as "../", not "${sharedData}".`);
/** The test channel's add-in Id: fixed, so an update replaces the installed test add-in. */
const DENEME_ID = "5d0c3a8e-9f41-4b7a-a2c6-31e8f04b9d17";

// Manifest versions are four numbers: 0.1.<CI run>.0, so Word replaces its cached ribbon.
// A stable build is made from a release tag (RELEASE_VERSION=0.4.0-rc.1, from v0.4.0-rc.1): that is
// its version, and its manifest version is 0.4.0.<CI run>.
const release = process.env.RELEASE_VERSION ?? "";
if (release && !/^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/.test(release)) throw new Error(`RELEASE_VERSION must look like 0.4.0 or 0.4.0-rc.1, not "${release}".`);
const numbers = (release || pkg.version).split(/[.-]/).filter((p) => /^\d+$/.test(p)).slice(0, release ? 3 : 2);
const manifestVersion = [...numbers, process.env.GITHUB_RUN_NUMBER ?? "0", ...(release ? [] : ["0"])].join(".");
const version = release || (process.env.GITHUB_RUN_NUMBER ? `${pkg.version.replace(/-dev$/, "")}.${process.env.GITHUB_RUN_NUMBER}` : pkg.version);

await rm(out, { recursive: true, force: true });
await mkdir(new URL("assets/", out), { recursive: true });

// ES modules with code splitting: the BibTeX/RIS parser loads only when a file is imported.
for (const entry of ["taskpane", "commands", "legacy-check"]) {
  const { metafile } = await build({
    metafile: true,
    entryPoints: [new URL(`src/addin/${entry}.ts`, root).pathname],
    outdir: out.pathname,
    entryNames: "[name]",
    chunkNames: "chunks/[name]-[hash]",
    bundle: true,
    splitting: true,
    format: "esm",
    target: ["es2018"],
    minify: true,
    sourcemap: true,
    legalComments: "external",
    define: { __VERSION__: JSON.stringify(version), __CHANNEL__: JSON.stringify(channel), __DATA_BASE__: JSON.stringify(sharedData) },
    // The Vefeyât tab reads vefeyat/src/addin/taskpane.html as text.
    loader: { ".html": "text" },
    logLevel: "warning",
  });
  // AC-11P-1. Ortak parçalar üzerinden gelen dolaylı bağımlılıkları da denetle.
  const seen = new Set();
  function checkStartup(file) {
    if (seen.has(file)) return;
    seen.add(file);
    const chunk = metafile.outputs[file];
    for (const [name, input] of Object.entries(chunk.inputs)) {
      if (input.bytesInOutput && /(?:^|\/)src\/core\/otorite\//.test(name)) {
        throw new Error(`${name} açılışta yükleniyor (${entry}). Otorite kodunu istek üzerine yükleyin.`);
      }
    }
    for (const dep of chunk.imports) {
      if (!dep.external && dep.kind !== "dynamic-import") checkStartup(dep.path);
    }
  }
  const main = Object.keys(metafile.outputs).find((path) => path.endsWith("/" + entry + ".js"));
  if (!main) throw new Error("Derleme giriş dosyası bulunamadı: " + entry);
  checkStartup(main);
}

await cp(new URL("src/addin/taskpane.css", root), new URL("taskpane.css", out));
for (const file of ["taskpane.html", "commands.html"]) {
  const html = (await readFile(new URL(`src/addin/${file}`, root), "utf8")).replace(/(src|href)="(taskpane|commands)\.(js|css)"/g, `$1="$2.$3?v=${version}"`)
    // Logos and icons too: a new version is a new address, so Word cannot show a cached old picture.
    .replace(/(src|href|srcset)="(assets\/[^"?]+)"/g, `$1="$2?v=${version}"`)
    // Content Security Policy (scripts/csp.mjs), first thing after the charset.
    .replace(/(<meta charset="utf-8" \/>)/, `$1\n    ${cspMeta(channel)}`);
  if (!html.includes("Content-Security-Policy")) throw new Error(`${file}: CSP eklenemedi`);
  await writeFile(new URL(file, out), html);
}
await cp(new URL("assets/icons/", root), new URL("assets/icons/", out), { recursive: true });
for (const f of await readdir(new URL("assets/", root))) if (/^icon-\d+\.png$/.test(f)) await cp(new URL(`assets/${f}`, root), new URL(`assets/${f}`, out));
await cp(new URL("assets/logo/", root), new URL("assets/logo/", out), { recursive: true });

// Fotoğraftan / PDF'ten ekle: text recognition and the PDF reader, served with the add-in and loaded on first use.
const vendor = new URL("vendor/", out);
const nm = (p) => new URL(`node_modules/${p}`, root);
await mkdir(new URL("tesseract/", vendor), { recursive: true });
await mkdir(new URL("tessdata/", vendor), { recursive: true });
await mkdir(new URL("pdfjs/", vendor), { recursive: true });
for (const f of ["tesseract.min.js", "worker.min.js"]) await cp(nm(`tesseract.js/dist/${f}`), new URL(`tesseract/${f}`, vendor));
for (const f of ["tesseract-core-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js"]) await cp(nm(`tesseract.js-core/${f}`), new URL(`tesseract/${f}`, vendor));
for (const lang of ["tur", "eng"]) await cp(nm(`@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`), new URL(`tessdata/${lang}.traineddata.gz`, vendor));
for (const f of ["pdf.min.mjs", "pdf.worker.min.mjs"]) await cp(nm(`pdfjs-dist/legacy/build/${f}`), new URL(`pdfjs/${f}`, vendor));

// CSL styles and locales (CC BY-SA 3.0), loaded by the pane on demand.
await cp(new URL("data/styles/", root), new URL("styles/", out), { recursive: true });
// Dergilerin makale şablonları (scripts/dergi-sablon.mjs): panel seçilen derginin dosyasını okur.
await cp(new URL("data/dergi-sablon/", root), new URL("dergi-sablon/", out), { recursive: true });
// Istılah: sözlük terimlerinin Wikidata adları (CC0), panel ilk sözlük işinde okur.
await cp(new URL("data/istilah/", root), new URL("istilah/", out), { recursive: true });
// Kitap adları (W3.07): the works of the Şamile and OpenITI catalogue, read only: [title, author, OpenITI, classical].
{
  const { entries } = JSON.parse(gunzipSync(await readFile(new URL("data/catalog/catalog.json.gz", root))).toString("utf8"));
  const rows = entries.map((e) => [e.title, e.authors[0]?.dia ?? e.authors[0]?.name ?? "", e.catalog === "OpenITI" ? 1 : 0, e.authors.some((a) => a.death) ? 1 : 0]);
  await writeFile(new URL("istilah/eserler.json", out), JSON.stringify({ entries: rows }));
}

// Yerleşik veritabanı (DİA maddeleri, Künye makale kataloğu): data/builtin/ kaynaklarından parçalar.
// With SHARED_DATA the pane reads them from the stable build (see channel above).
if (sharedData) console.log(`Yerleşik veritabanı: ${sharedData}data/ (kararlı sürümünki) kullanılır`);
else {
  const tmp = new URL("dist/builtin-gen.mjs", root);
  await build({ entryPoints: [new URL("scripts/builtin.ts", root).pathname], outfile: tmp.pathname, bundle: true, platform: "node", format: "esm", logLevel: "warning" });
  const { writeBuiltin } = await import(tmp.href);
  for (const note of writeBuiltin(root, new URL("data/", out))) console.log(`Yerleşik veritabanı: ${note}`);
  await rm(tmp, { force: true });
  // Kayıtların bilim alanı (isteğe bağlı süzgeç): yukarıdaki parçaların üzerinden.
  const fields = new URL("dist/alan-gen.mjs", root);
  await build({ entryPoints: [new URL("scripts/alan.ts", root).pathname], outfile: fields.pathname, bundle: true, platform: "node", format: "esm", logLevel: "warning" });
  const { writeFields } = await import(fields.href);
  for (const note of writeFields(root, new URL("data/", out))) console.log(`Yerleşik veritabanı: ${note}`);
  await rm(fields, { force: true });
}

// The book catalog (Şamile + OpenITI, reviewed entries), read by the pane on first need.
await cp(new URL("data/catalog/", root), new URL("catalog/", out), { recursive: true });

// Vefeyât sekmesi (vefeyat/ alt ağacı): paneli Künye'nin gölge kökünde çalışır; stil, logolar,
// DİA kataloğu, ek kataloglar ve kısayol listesi vefeyat/ altında yayımlanır.
{
  const vf = new URL("vefeyat/", root);
  const vout = new URL("vefeyat/", out);
  await mkdir(vout, { recursive: true });
  let css = (await readFile(new URL("src/addin/taskpane.css", vf), "utf8")).replace(/:root\b/g, ":host").replace(/^body\s*\{/m, ".vf-body {");
  // Künye's pane already has its padding and background.
  css += "\n.vf-body { padding: 0; background: transparent; }\n/* Texts that name Künye's ribbon instead of Vefeyât's own tab. */\n.vf-own { display: none !important; }\n.vf-kunye { display: inline !important; }\n";
  await writeFile(new URL("taskpane.css", vout), css);
  await cp(new URL("assets/logo/", vf), new URL("assets/logo/", vout), { recursive: true });
  await cp(new URL("assets/icons/", vf), new URL("assets/icons/", vout), { recursive: true });
  await cp(new URL("data/catalog.csv", vf), new URL("catalog.csv", vout));
  await cp(new URL("manifest/shortcuts.json", vf), new URL("shortcuts.json", vout));
  const extrasIndex = new URL("data/wikidata/index.json", vf);
  if (existsSync(extrasIndex)) {
    const extras = JSON.parse(await readFile(extrasIndex, "utf8"));
    await mkdir(new URL("catalogs/", vout), { recursive: true });
    for (const extra of extras) await cp(new URL(`data/wikidata/${extra.id}.csv`, vf), new URL(extra.file, vout));
    await writeFile(new URL("catalogs.json", vout), JSON.stringify(extras));
  }
  if (existsSync(new URL("docs/vefeyat-deneme.docx", vf))) await cp(new URL("docs/vefeyat-deneme.docx", vf), new URL("vefeyat-deneme.docx", vout));
}

const sourceTemplate = await readFile(new URL("manifest/manifest.template.xml", root), "utf8");
const template = channel === "deneme"
  ? sourceTemplate
      .replace(/<Id>[^<]+<\/Id>/, `<Id>${DENEME_ID}</Id>`)
      .replace('<DisplayName DefaultValue="Künye"/>', '<DisplayName DefaultValue="Künye (deneme)"/>')
      .replace('<bt:String id="Tab" DefaultValue="Künye"/>', '<bt:String id="Tab" DefaultValue="Künye (deneme)"/>')
      .replace('<bt:String id="Ctx" DefaultValue="Künye"/>', '<bt:String id="Ctx" DefaultValue="Künye (deneme)"/>')
  : sourceTemplate;
if (channel === "deneme" && (!template.includes(DENEME_ID) || (template.match(/Künye \(deneme\)/g) ?? []).length !== 3)) throw new Error("deneme manifest could not be made");
const addinId = template.match(/<Id>([^<]+)<\/Id>/)[1];

// Word draws the ribbon from the manifest it installed, not the published one. The pane
// addresses in the manifest carry a fingerprint of the ribbon (its XML and its icons);
// version.json carries the published one, so the pane can say when to install again.
const ribbon = createHash("sha256").update(template);
for (const dir of ["assets/icons/", "assets/"]) {
  for (const f of (await readdir(new URL(dir, root))).sort()) if (/\.png$/.test(f)) ribbon.update(f).update(await readFile(new URL(dir + f, root)));
}
const ribbonId = ribbon.digest("hex").slice(0, 10);
const pane = `${baseUrl}taskpane.html`;
await writeFile(new URL("manifest.xml", out), template.replaceAll("{{BASE_URL}}", baseUrl).replaceAll("{{VERSION}}", manifestVersion)
  .replaceAll(`${pane}?`, `${pane}?rib=${ribbonId}&amp;`).replaceAll(`${pane}"`, `${pane}?rib=${ribbonId}"`));
// Keyboard-shortcut manifest (W1.04 prototype, Word with SharedRuntime 1.1): the same add-in
// and Id; the ribbon runs functions in the pane. Installed instead of manifest.xml, never beside it.
await writeFile(new URL("manifest-kisayol.xml", out), shortcutManifest(template).replaceAll("{{BASE_URL}}", baseUrl).replaceAll("{{VERSION}}", manifestVersion)
  .replaceAll(`${pane}?`, `${pane}?rib=${ribbonId}&amp;`).replaceAll(`${pane}"`, `${pane}?rib=${ribbonId}"`));
await cp(new URL("manifest/shortcuts.json", root), new URL("shortcuts.json", out));
await writeFile(new URL("version.json", out), JSON.stringify({ version, ribbon: ribbonId, channel }));

// One-step install and update: a page and the scripts it hands out (install/).
// The test channel installs beside the stable one: its own name, folder and manifest file.
const test = channel === "deneme";
const channelNote = test
  ? '<p class="note"><b>Deneme kanalı.</b> Henüz kararlı sürüme girmemiş değişiklikleri dener; hata içerebilir. Kararlı Künye\'nin yanına ayrı bir eklenti olarak kurulur ve <b>ayrı bir kütüphane</b> kullanır: kararlı kütüphanenize dokunmaz. Kaynaklarınızı denemek için kararlı Künye\'den "Künye yedeği" alıp burada içe aktarın. Kararlı sürüm: <a href="../kur.html">kur.html</a>.</p>'
  : '<p class="note">Yeni özellikleri kararlı sürümden önce denemek isteyenler için ayrı bir <a href="deneme/kur.html">deneme kanalı</a> vardır; ayrı kütüphane kullanır.</p>';
const fill = (text) => text.replaceAll("{{BASE_URL}}", baseUrl).replaceAll("{{ADDIN_ID}}", addinId)
  .replaceAll("{{NAME}}", test ? "Künye (deneme)" : "Künye").replaceAll("{{DIR}}", test ? "Kunye-deneme" : "Kunye")
  .replaceAll("{{FILE}}", test ? "kunye-deneme" : "kunye").replaceAll("{{CHANNEL_NOTE}}", channelNote);
const install = (name) => readFile(new URL(`install/${name}`, root), "utf8").then(fill).then((t) => {
  const left = /\{\{\w+\}\}/.exec(t);
  if (left) throw new Error(`install/${name}: ${left[0]} doldurulmadı`);
  return t;
});
await writeFile(new URL("kur.html", out), (await install("kur.html")).replace(/(src|href)="(assets\/[^"?]+)"/g, `$1="$2?v=${version}"`));
await writeFile(new URL("kur-windows.txt", out), await install("kur.ps1"));
await writeFile(new URL("kur-mac.sh", out), (await install("kur.sh")).replace(/\r\n/g, "\n"));
console.log(`Built Künye ${version} [${channel}] (manifest ${manifestVersion}) for ${baseUrl}`);
