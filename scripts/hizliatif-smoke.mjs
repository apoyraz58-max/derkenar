// Hızlı atıf (W2.06): a catalog work or a typed reference becomes a footnote with one Enter,
// in the fake Word, without entering the library. Part of `npm run smoke`.
import { FAKE } from "./fakeword.mjs";

export async function smokeHizliAtif(browser, base, fail) {
  const context = await browser.newContext({ viewport: { width: 380, height: 900 } });
  const d = await context.newPage();
  const errs = [];
  d.on("pageerror", (e) => errs.push(e.message));
  await d.route("https://appsforoffice.microsoft.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: FAKE }));
  await d.goto(base + "taskpane.html?action=insert");
  await d.waitForSelector("#summary:has-text('kaynak')");
  const summary = await d.textContent("#summary");
  const notes = () => d.evaluate(() => window.__notes());
  const state = () => d.evaluate(() => JSON.parse(window.__doc.settings.derkenar));
  const komut = async (text) => {
    if (await d.$eval("#komut", (e) => e.hidden)) await d.keyboard.press("Control+k");
    await d.waitForSelector("#komut:not([hidden])");
    await d.fill("#komut-q", text);
  };
  const noteCount = (n, what) => d.waitForFunction((k) => window.__notes().length === k, n, { timeout: 10000 }).catch(async () => fail(`${what}: ${(await notes()).length} dipnot; ${await d.textContent("#message")}`));
  const chosen = (text, what) => d.waitForSelector(`#komut-list [aria-selected="true"]:has-text("${text}")`, { timeout: 20000 }).catch(async () => fail(`${what}: ${await d.textContent("#komut-list")}`));

  // Katalogdaki eser: tek Enter ile dipnot; kütüphaneye girmez.
  await komut("umdetül kari 1/45");
  await chosen("1/45", "katalog satırı");
  if (!/ʿ?Umdetü.l-[ḳk]/.test(await d.textContent('#komut-list [aria-selected="true"]'))) fail("ilk satır yazılan eser değil: " + (await d.textContent("#komut-list")));
  if (!(await d.textContent('#komut-list [aria-selected="true"]')).includes("kütüphaneye eklenmez")) fail("katalog satırı kütüphaneye eklenmediğini söylemiyor");
  await d.waitForSelector("#komut-preview:has-text('Atıf:')");
  const preview = (await d.textContent("#komut-preview")).replace(/^Atıf: /, "").trim();
  if ((await notes()).length) fail("önizleme belgeye yazdı");
  await d.press("#komut-q", "Enter");
  await noteCount(1, "katalogdan atıf");
  await d.waitForSelector("#message:has-text('Eser kütüphaneye alınmadı')");
  const first = (await notes())[0];
  if (!first.includes("1/45") || first.trim() !== preview) fail(`dipnot önizlemeden farklı: "${first}" / "${preview}"`);
  if ((await d.textContent("#summary")) !== summary) fail("eser kütüphaneye girdi: " + (await d.textContent("#summary")));

  // Aynı eser yeniden: belgedeki kayıt kullanılır, dipnot kısalır.
  await komut("umdetül kari 2/7");
  await chosen("2/7", "belgedeki eser");
  await d.press("#komut-q", "Enter");
  await noteCount(2, "aynı esere ikinci atıf");
  await d.waitForFunction((len) => window.__notes()[1].length < len, first.length, { timeout: 8000 }).catch(async () => fail("ikinci atıf kısalmadı: " + (await notes())[1]));
  if (Object.keys((await state()).items).length !== 1) fail("aynı eser belgede iki kayıt oldu");

  // Yapıştırılan künye, sonundaki sayfayla. İki komut arka arkaya: ikincisi kaybolmaz.
  await komut("Ali Deneme, Yapay Fıkıh Kitabı (İstanbul: Örnek Yayınları, 2010), 45.");
  await chosen("Yapay Fıkıh Kitabı — s. 45", "yazılan künye");
  await d.press("#komut-q", "Enter");
  await d.keyboard.press("Control+k");
  await d.fill("#komut-q", "93");
  await d.press("#komut-q", "Enter");
  await noteCount(4, "arka arkaya iki atıf");
  const all = await notes();
  if (!all.some((n) => n.includes("Yapay Fıkıh Kitabı") && n.includes("Örnek Yayınları") && n.includes("45"))) fail("yazılan künyenin dipnotu: " + all.join(" | "));
  if (!all.some((n) => n.includes("93"))) fail("arka arkaya ikinci atıf: " + all.join(" | "));
  if ((await d.textContent("#summary")) !== summary) fail("yazılan künye kütüphaneye girdi");

  // Kataloglara ulaşılamazsa söylenir; belgedeki eserle atıf sürer.
  await d.route("**/data/**", (r) => r.abort());
  await komut("bidayetül müctehid 1/3");
  await d.waitForSelector("#komut-list:has-text('Kataloglara ulaşılamadı')", { timeout: 15000 }).catch(async () => fail("çevrimdışı: " + (await d.textContent("#komut-list"))));
  await komut("yapay fıkıh 12");
  await chosen("Yapay Fıkıh Kitabı — s. 12", "çevrimdışı belgedeki eser");
  await d.press("#komut-q", "Enter");
  await noteCount(5, "çevrimdışı atıf");

  // İstenirse kütüphaneye alınır; anahtar aynı kalır.
  const keys = Object.keys((await state()).items).sort();
  await d.click("#tab-belge");
  await d.evaluate(() => document.getElementById("import-doc").click());
  await d.waitForSelector("#message:has-text('2 kaynak kütüphaneye alındı')").catch(async () => fail("kütüphaneye alma: " + (await d.textContent("#message"))));
  if (Object.keys((await state()).items).sort().join() !== keys.join()) fail("kütüphaneye alınca belgedeki kayıt değişti");
  if (errs.length) fail("Hızlı atıf sayfa hataları: " + errs.join(" | "));
  console.log("Hızlı atıf: katalogdan ve yazılan künyeden, kütüphaneye eklemeden; ilk dipnot: " + first);
  await context.close();
}
