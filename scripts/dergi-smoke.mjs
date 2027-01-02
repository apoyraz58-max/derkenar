// Dergi şablonuna uydurma (W6.02) in the fake Word: preview writes nothing, only ticked groups are
// applied, untouched parts stay, and a Word without the API sets says so. Part of `npm run smoke`;
// alone (after `npm run build`): node scripts/dergi-smoke.mjs
import { FAKE } from "./fakeword.mjs";

export async function smokeDergi(browser, base, fail) {
  const open = async (setup) => {
    const context = await browser.newContext({ viewport: { width: 380, height: 900 } });
    const d = await context.newPage();
    const errs = [];
    d.on("pageerror", (e) => errs.push(e.message));
    await d.route("https://appsforoffice.microsoft.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: FAKE }));
    await d.goto(base + "taskpane.html");
    await d.waitForSelector("#summary:has-text('kaynak')");
    await d.evaluate(setup);
    await d.evaluate(() => {
      const t = (text, more = {}) => ({ kind: "text", text, ...more });
      window.__doc.flow.push(
        t("Makalenin Adı", { fmt: { alignment: "Centered", font: { size: 16, bold: true } } }),
        t("Öz", { style: "Heading1" }),
        t("Bu makale kısa bir özdür."),
        t("Anahtar Kelimeler: Fıkıh, Usul, İstihsan"),
        t("Giriş", { style: "Heading1", fmt: { font: { size: 14 } } }),
        t("Ana metnin ilk paragrafı."),
        t("Hücre", { inTable: true }),
        t("Blok alıntı.", { fmt: { leftIndent: 28, rightIndent: 28 } }),
        t("Karışık Latin.", { words: [{ text: "Karışık ", font: { name: "Calibri", size: 11 } }, { text: "Latin.", font: { name: "Arial", size: 12 } }] }),
        t("İbare: قال fıkıh", { words: [{ text: "İbare: ", font: { name: "Calibri", size: 10 } }, { text: "قال ", font: { name: "Traditional Arabic", size: 14 } }, { text: "fıkıh", font: { name: "Arial", size: 10 } }] }),
        t("Eser adı çoğunlukta.", { words: [{ text: "Uzun Eser Adı ", font: { name: "Calibri", size: 11, italic: true } }, { text: "adlı", font: { name: "Calibri", size: 11, italic: false } }] }),
        t("Bütünüyle italik paragraf.", { fmt: { font: { italic: true } } }),
        { fn: { controls: [], text: "Elle biçimlenmiş dipnot.", layout: { text: "Elle biçimlenmiş dipnot.", fmt: { font: { name: "Arial", size: 12 } } } } },
        t("Sonuç", { style: "Heading1" }),
        t("Sonuç metni."),
        t("Kaynakça", { style: "Heading1" }),
        t("Topaloğlu, Bekir. Kelâm Terimleri Sözlüğü. İstanbul: İSAM, 2010."),
      );
    });
    await d.click("#tab-belge");
    await d.click("#journal-box summary");
    return { d, errs, context };
  };
  const flow = (d) => d.evaluate(() => window.__doc.flow.map((x) => {
    // The look: the paragraph's own values over its style's.
    const s = window.__doc.styles[x.named];
    return { text: x.text, named: x.named, fmt: s ? { ...s.format, ...x.fmt, font: { ...s.font, ...x.fmt?.font } } : x.fmt };
  }));
  const at = (list, text) => list.find((x) => x.text?.startsWith(text)).fmt ?? {};
  const result = (d, text, what) => d.waitForSelector(`#journal-result:has-text("${text}")`, { timeout: 8000 }).catch(async () => fail(`${what}: ${await d.textContent("#journal-box")} / ${await d.textContent("#message")}`));

  {
    const { d, errs, context } = await open(() => { window.__doc.desktop = true; });
    if (!(await d.$eval("#journal-check", (e) => e.disabled))) fail("dergi seçilmeden denetim açık");
    await d.selectOption("#journal", "vanid");
    await d.waitForFunction(() => JSON.parse(window.__doc.settings.derkenar ?? "{}").journal === "vanid", null, { timeout: 8000 }).catch(() => fail("seçilen dergi belgeye kaydedilmedi"));
    await d.click("#journal-check");
    await result(d, "Seçilenleri uydur", "fark listesi");
    if (await d.evaluate(() => window.__doc.layoutWrites ?? 0)) fail("önizleme belgenin biçimini değiştirdi");
    const text = await d.textContent("#journal-result");
    for (const want of ["Calibri → Cambria", "Punto: 12 → 8 (1 dipnot paragrafı)", "Punto (yeni dipnotlar için stil): 10 → 8", "Öz: 5 kelime; dergi 250–500 istiyor", "Anahtar Kelimeler: 3 tane; dergi en az 5 istiyor", "Bulunamayan bölüm: Abstract, Keywords"]) if (!text.includes(want)) fail(`fark listesinde "${want}" yok: ${text}`);
    if (text.includes("Sayfa düzeni")) fail("kenar boşlukları zaten uygun, yine de fark gösterildi");
    // Kaynakça işareti kalkar: ona dokunulmaz.
    await d.uncheck('#journal-result input[value="kaynakca"]');
    await d.click("#journal-apply");
    await d.waitForSelector("#message:has-text('Van İlahiyat Dergisi: ')", { timeout: 8000 }).catch(async () => fail(`uydurma: ${await d.textContent("#message")}`));
    const f = await flow(d);
    const body = at(f, "Ana metnin");
    if (body.font?.name !== "Cambria" || body.font?.size !== 10 || body.lineSpacing !== 15 || Math.abs(body.firstLineIndent - 28.35) > 0.01 || body.alignment !== "Justified" || body.spaceAfter !== 0) fail(`ana metin: ${JSON.stringify(body)}`);
    if (at(f, "Giriş").font?.size !== 11 || at(f, "Giriş").font?.bold !== true) fail(`başlık: ${JSON.stringify(at(f, "Giriş"))}`);
    if (at(f, "Bu makale").font?.size !== 9) fail(`öz: ${JSON.stringify(at(f, "Bu makale"))}`);
    if (JSON.stringify(at(f, "Makalenin Adı")) !== JSON.stringify({ alignment: "Centered", font: { size: 16, bold: true } })) fail(`kapak değişti: ${JSON.stringify(at(f, "Makalenin Adı"))}`);
    for (const x of ["Hücre", "Topaloğlu"]) if (Object.keys(at(f, x)).some((k) => k !== "font") || Object.keys(at(f, x).font ?? {}).length) fail(`"${x}" değişti: ${JSON.stringify(at(f, x))}`);
    if (at(f, "Blok").leftIndent !== 28 || at(f, "Blok").font?.name) fail("blok alıntı değişti");
    const latin = await d.evaluate(() => window.__doc.flow.find((x) => x.text === "Karışık Latin.").words.map((w) => w.font.name + w.font.size));
    if (latin.join() !== "Cambria10,Cambria10") fail(`karışık yazı tipi: ${latin}`);
    const words = await d.evaluate(() => window.__doc.flow.find((x) => x.text?.startsWith("İbare")).words.map((w) => w.font.name + w.font.size));
    if (words.join() !== "Cambria10,Traditional Arabic14,Cambria10") fail(`Arapça ibareli paragraf: ${words}`);
    // Ana metin ve Öz kendi stilinde; başlık, kapak, tablo ve işareti kalkan kaynakça değil.
    const named = (list, x) => list.find((y) => y.text?.startsWith(x)).named ?? "";
    for (const [x, want] of [["Ana metnin", "Künye Ana Metin"], ["Sonuç metni", "Künye Ana Metin"], ["Karışık", "Künye Ana Metin"], ["İbare", "Künye Ana Metin"], ["Bu makale", "Künye Öz"], ["Anahtar", "Künye Öz"], ["Giriş", ""], ["Makalenin", ""], ["Hücre", ""], ["Blok", ""], ["Topaloğlu", ""]]) if (named(f, x) !== want) fail(`"${x}" stili: ${named(f, x)}`);
    const styles = await d.evaluate(() => window.__doc.styles);
    if (Object.keys(styles).sort().join() !== "Künye Ana Metin,Künye Öz") fail(`oluşturulan stiller: ${Object.keys(styles)}`);
    if (styles["Künye Ana Metin"].font.size !== 10 || styles["Künye Öz"].font.size !== 9 || styles["Künye Ana Metin"].format.lineSpacing !== 15) fail(`stil değerleri: ${JSON.stringify(styles)}`);
    if (Object.keys(await d.evaluate(() => window.__doc.flow.find((x) => x.text === "Ana metnin ilk paragrafı.").fmt.font ?? {})).length) fail("stilin verdiği biçim paragrafa yeniden yazıldı");
    const italics = await d.evaluate(() => [window.__doc.flow.find((x) => x.text?.startsWith("Eser adı")).words.map((w) => w.font.italic), window.__doc.flow.find((x) => x.text?.startsWith("Bütünüyle")).fmt.font.italic]);
    if (JSON.stringify(italics) !== "[[true,false],true]") fail(`italik kayboldu: ${JSON.stringify(italics)}`);
    const note = await d.evaluate(() => window.__doc.flow.find((x) => x.fn).fn.layout.fmt);
    if (note.font.name !== "Cambria" || note.font.size !== 8) fail(`elle biçimlenmiş dipnot değişmedi: ${JSON.stringify(note)}`);
    if (!(await d.textContent("#message")).includes("1 dipnot paragrafı")) fail("dipnot sayısı bildirilmedi");
    if ((await d.evaluate(() => window.__doc.noteStyle.font.size)) !== 8) fail("dipnot stili değişmedi");
    const heads = await d.evaluate(() => [1, 2, 3].map((l) => window.__doc.headStyles[l]).map((s) => [s.font.name, s.font.size, s.font.bold, s.font.color, s.format.spaceBefore, s.format.spaceAfter].join()));
    if (heads.some((x) => x !== "Cambria,11,true,#000000,6,3")) fail(`başlık stilleri: ${heads.join(" | ")}`);
    // Uygulamadan sonra yalnız işareti kaldırılan kalır.
    const left = await d.$$eval("#journal-result input[type=checkbox]", (l) => l.map((x) => x.value));
    if (left.join() !== "kaynakca") fail(`uydurduktan sonra kalan: ${left}`);
    // Başka dergi: kenar boşlukları değişir.
    await d.selectOption("#journal", "cuid");
    await d.click("#journal-check");
    await result(d, "Sağ kenar: 2,5 cm → 2 cm", "sayfa düzeni farkı");
    await context.close();
    if (errs.length) fail("dergi sayfa hatası: " + errs.join("; "));
  }
  {
    const { d, errs, context } = await open(() => { window.__doc.desktop = true; });
    await d.selectOption("#journal", "samer");
    await d.click("#journal-check");
    await result(d, "Sayfa düzeni", "sayfa düzeni");
    await d.click("#journal-apply");
    await d.waitForSelector("#message:has-text('sayfa düzeni')", { timeout: 8000 }).catch(async () => fail(`sayfa düzeni: ${await d.textContent("#message")}`));
    const page = await d.evaluate(() => window.__doc.pages[0]);
    if (Math.abs(page.topMargin - 56.7) > 0.05 || Math.abs(page.leftMargin - 56.7) > 0.05) fail(`kenar boşluğu: ${JSON.stringify(page)}`);
    await context.close();
    if (errs.length) fail("dergi sayfa hatası: " + errs.join("; "));
  }
  // Dergi değişince: yenisinin söylemediği ölçü ilk hâline döner, yalnız Normal isteyende Künye stili kalkar.
  {
    const { d, errs, context } = await open(() => { window.__doc.desktop = true; });
    const before = await flow(d);
    const put = async (id, name) => {
      await d.selectOption("#journal", id);
      await d.click("#journal-check");
      await result(d, "Seçilenleri uydur", `${id}: fark listesi`);
      await d.click("#journal-apply");
      await d.waitForSelector(`#message:has-text('${name}: ')`, { timeout: 8000 }).catch(async () => fail(`${id}: ${await d.textContent("#message")}`));
      return flow(d);
    };
    const one = at(await put("vanid", "Van İlahiyat Dergisi"), "Ana metnin");
    if (one.spaceAfter !== 0 || Math.abs(one.firstLineIndent - 28.35) > 0.01) fail(`birinci dergi: ${JSON.stringify(one)}`);
    const two = at(await put("did", "Diyanet İlmî Dergi"), "Ana metnin");
    if (two.font?.name !== "Times New Roman" || two.font?.size !== 12) fail(`ikinci dergi: ${JSON.stringify(two)}`);
    if (two.spaceAfter !== 8 || two.spaceBefore || two.firstLineIndent || (two.alignment ?? "Left") !== "Left") fail(`önceki derginin aralığı kaldı: ${JSON.stringify(two)}`);
    const last = await put("auifd", "Ankara Üniversitesi İlahiyat Fakültesi Dergisi");
    const worn = last.filter((x) => /^Künye /.test(x.named ?? "")).map((x) => x.text);
    if (worn.length) fail(`Künye stili kaldı: ${worn.join(" | ")}`);
    if (at(last, "Ana metnin").font?.name !== "Cambria" || (at(last, "Ana metnin").font?.size ?? 11) !== 11 || (at(last, "Ana metnin").alignment ?? "Left") !== "Left") fail(`üçüncü dergi: ${JSON.stringify(at(last, "Ana metnin"))}`);
    if (last.map((x) => x.text).filter(Boolean).slice(0, 6).join() !== before.map((x) => x.text).filter(Boolean).slice(0, 6).join()) fail("dergi değişince metin değişti");
    if (await d.$("#journal-apply")) fail(`üçüncü dergiden sonra fark kaldı: ${await d.textContent("#journal-result")}`);
    await context.close();
    if (errs.length) fail("dergi sayfa hatası: " + errs.join("; "));
  }
  // Eski Word: sayfa düzeni ve dipnot stili okunamaz; elle yapılacak yazılır, yapılmış gösterilmez.
  {
    const { d, errs, context } = await open(() => { window.__doc.footnotes = false; });
    await d.selectOption("#journal", "samer");
    await d.click("#journal-check");
    await result(d, "sayfa düzenini eklentilere açmıyor", "eski Word: sayfa");
    await result(d, "Dipnot Metni stilini eklentilere açmıyor", "eski Word: dipnot");
    await d.click("#journal-apply");
    await d.waitForSelector("#message:has-text('uyduruldu')", { timeout: 8000 });
    const m = await d.textContent("#message");
    if (/dipnot|sayfa düzeni/.test(m)) fail(`eski Word'de yapılmayan iş yapılmış gösterildi: ${m}`);
    await context.close();
    if (errs.length) fail("dergi sayfa hatası: " + errs.join("; "));
  }
  // Giriş sayfası: var olan bölüm yeniden yazılmaz, eksikler derginin sırasıyla eklenir.
  {
    const { d, errs, context } = await open(() => { window.__doc.desktop = true; });
    const before = (await flow(d)).map((x) => x.text).filter(Boolean);
    await d.selectOption("#journal", "milel");
    await d.click("#journal-front");
    await d.waitForSelector("#journal-front-add", { timeout: 8000 }).catch(async () => fail(`giriş formu: ${await d.textContent("#message")}`));
    if (await d.evaluate(() => window.__doc.layoutWrites ?? 0)) fail("giriş formu belgeye yazdı");
    const on = await d.$$eval("#journal-front-box input[type=checkbox]", (l) => l.filter((x) => x.checked).map((x) => x.value));
    if (on.join() !== "yazar,abstract,keywords,bilgi") fail(`eksik bölümler: ${on}`);
    await d.fill('[data-front="yazar"]', "Deneme Yazarı");
    await d.fill('[data-front="baslikEn"]', "Test Title");
    await d.click("#journal-front-add");
    await d.waitForSelector("#message:has-text('giriş sayfası eklendi')", { timeout: 8000 }).catch(async () => fail(`giriş: ${await d.textContent("#message")}`));
    const all = await d.evaluate(() => window.__doc.flow.map((x) => ({ text: x.text, fmt: x.fmt, table: x.tableAfter?.length })));
    const names = all.map((x) => x.text);
    const order = ["Makalenin Adı", "Deneme Yazarı | [ORCID] | [E-posta]", "Öz", "Anahtar Kelimeler: Fıkıh, Usul, İstihsan", "Test Title", "Abstract", "Keywords", "Giriş"].map((t) => names.indexOf(t));
    if (order.some((x, i) => x < 0 || (i && x < order[i - 1]))) fail(`giriş sırası: ${names.join(" / ")}`);
    if (!all.some((x) => x.table === 9)) fail("makale bilgileri tablosu yok");
    if (before.some((t) => !names.includes(t))) fail("giriş eklenirken belge metni değişti");
    const t = all.find((x) => x.text === "Test Title").fmt;
    if (t.alignment !== "Centered" || t.font.size !== 12 || t.font.bold !== true) fail(`İngilizce başlık biçimi: ${JSON.stringify(t)}`);
    // Yeniden açınca hiçbiri eksik görünmez; yazar bilgisi hatırlanır.
    await d.click("#journal-front");
    await d.waitForSelector("#journal-front-add");
    if ((await d.inputValue('[data-front="yazar"]')) !== "Deneme Yazarı") fail("yazar bilgisi hatırlanmadı");
    if (await d.$$eval("#journal-front-box input[value=abstract]", (l) => l[0].checked)) fail("eklenen Abstract yine eksik göründü");
    await context.close();
    if (errs.length) fail("giriş sayfa hatası: " + errs.join("; "));
  }
  // Word bir adımı reddederse gerisi eklenir; sonuç ve hata düğmenin yanında, ekranda görünür.
  for (const [refuse, want] of [[["style"], "metin stilleri"], [["table", "break"], "makale bilgileri tablosu"], [["insert"], "metnini eklemeyi reddetti"], [[], "giriş sayfası eklendi"]]) {
    const { d, errs, context } = await open(() => {});
    await d.setViewportSize({ width: 350, height: 600 });
    await d.evaluate((r) => { window.__doc.refuse = r; }, refuse);
    await d.selectOption("#journal", "takrir");
    await d.click("#journal-front");
    await d.waitForSelector("#journal-front-add", { timeout: 8000 });
    await d.click("#journal-front-add");
    const said = await d.waitForSelector("#journal-front-box .j-said", { timeout: 8000 }).catch(() => fail(`giriş sonucu yanında yazmıyor (${refuse})`));
    const text = await said.textContent();
    if (!text.includes(want)) fail(`${refuse}: ${text}`);
    await d.waitForTimeout(200);
    const box = await said.evaluate((e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: innerHeight }; });
    if (box.top < 0 || box.bottom > box.h) fail(`${refuse}: sonuç ekranda görünmüyor ${JSON.stringify(box)}`);
    const flow = await d.evaluate(() => window.__doc.flow.map((x) => ({ text: x.text, size: x.fmt?.font?.size })));
    const abs = flow.find((x) => x.text?.startsWith("[Abstract"));
    if (refuse.includes("insert") ? abs : abs?.size !== 10) fail(`${refuse}: Abstract satırı ${JSON.stringify(abs)}`);
    if (refuse.includes("insert") && !(await d.$("#journal-front-add"))) fail("hata olunca doldurulan form kapandı");
    await context.close();
    if (errs.length) fail("giriş sayfa hatası: " + errs.join("; "));
  }
  // Yanlış dergi: Künye'nin eklediği giriş ve üst yazılar gider, belge eski hâline döner.
  const addFront = async (d, id) => {
    await d.selectOption("#journal", id);
    await d.waitForFunction((x) => JSON.parse(window.__doc.settings.derkenar ?? "{}").journal === x, id, { timeout: 8000 });
    await d.click("#journal-front");
    await d.waitForSelector("#journal-front-add", { timeout: 8000 });
    await d.click("#journal-front-add");
    await d.waitForSelector("#journal-front-box .j-said", { timeout: 8000 }).catch(() => fail(`${id}: giriş eklenmedi`));
    return d.textContent("#journal-front-box .j-said");
  };
  const pageTexts = (d) => d.evaluate(() => Object.fromEntries(Object.entries(window.__doc.pageLines).map(([k, x]) => [k, x.text]).filter(([, t]) => t)));
  {
    const { d, errs, context } = await open(() => { window.__doc.desktop = true; });
    const names = await d.$$eval("#journal option", (l) => l.slice(1).map((x) => x.textContent));
    if (names.join() !== [...names].sort((a, b) => a.localeCompare(b, "tr", { sensitivity: "base" })).join()) fail(`dergiler alfabetik değil: ${names.join(" / ")}`);
    const before = await d.evaluate(() => JSON.stringify(window.__doc.flow.map((x) => [x.text, { ...x.fmt, font: { ...x.fmt?.font } }])));
    await addFront(d, "takrir");
    const lines = await pageTexts(d);
    if (lines.headerPrimary !== "[Makale başlığı] • 7" || lines.headerEvenPages !== "7 • [Makale başlığı (İngilizce)]" || !lines.headerFirstPage?.startsWith("Takrir ")) fail(`üst yazılar: ${JSON.stringify(lines)}`);
    if (!(await d.evaluate(() => window.__doc.pages[0].differentFirstPageHeaderFooter && window.__doc.pages[0].oddAndEvenPagesHeaderFooter))) fail("ilk/çift sayfa üst yazıları ayrılmadı");
    await d.selectOption("#journal", "vanid");
    await d.waitForSelector("#journal-front-box .j-said:has-text('Takrir için eklenen giriş sayfası kaldırıldı')", { timeout: 8000 }).catch(async () => fail(`eski giriş: ${await d.textContent("#journal-front-box")} / ${await d.textContent("#message")}`));
    const after = await d.evaluate(() => JSON.stringify(window.__doc.flow.map((x) => [x.text, { ...x.fmt, font: { ...x.fmt?.font } }])));
    if (after !== before) fail(`giriş kaldırılınca belge eski hâline dönmedi: ${after}`);
    if (Object.keys(await pageTexts(d)).length) fail(`üst yazı kaldı: ${JSON.stringify(await pageTexts(d))}`);
    if (await d.evaluate(() => (window.__doc.orphans ?? []).some((x) => x.tableAfter) || Object.keys(window.__doc.bookmarks).length || JSON.parse(window.__doc.settings.derkenar).front)) fail("tablo, işaret ya da kayıt kaldı");
    await context.close();
    if (errs.length) fail("giriş sayfa hatası: " + errs.join("; "));
  }
  // Kullanıcının yazdığı yer sorulmadan silinmez; belgede olan üst yazıya dokunulmaz.
  for (const keep of [true, false]) {
    const { d, errs, context } = await open(() => { window.__doc.desktop = true; window.__doc.pageLines.headerPrimary = { text: "Benim üst yazım" }; });
    const said = await addFront(d, "kiid");
    if (!said.includes("üst yazısı (belgede zaten yazı var)")) fail(`dolu üst yazı bildirilmedi: ${said}`);
    await d.evaluate(() => { window.__doc.flow.find((x) => x.text?.startsWith("[Abstract")).text = "My own abstract."; window.__doc.flow.find((x) => x.tableAfter?.[0][0] === "Research Article").tableAfter[4][1] = "Based on my thesis."; });
    await d.selectOption("#journal", "hid");
    await d.waitForSelector("#journal-front-keep", { timeout: 8000 }).catch(async () => fail(`sorulmadı: ${await d.textContent("#journal-front-box")}`));
    if (!(await d.textContent("#journal-front-box")).includes("My own abstract.")) fail("kullanıcının yazdığı gösterilmedi");
    if (!(await d.evaluate(() => window.__doc.flow.some((x) => x.text === "Keywords: [at least 5 keywords, the discipline first, ending with a full stop]")))) fail("sorulmadan silindi");
    await d.click(keep ? "#journal-front-keep" : "#journal-front-all");
    await d.waitForSelector("#journal-front-box .j-said:has-text('kaldırıldı')", { timeout: 8000 }).catch(async () => fail(`kaldırma: ${await d.textContent("#message")}`));
    const left = await d.evaluate(() => ({ texts: window.__doc.flow.map((x) => x.text).filter(Boolean), tables: [...window.__doc.flow, ...(window.__doc.orphans ?? [])].filter((x) => x.tableAfter).length }));
    if (left.texts.includes("My own abstract.") !== keep || left.tables !== (keep ? 1 : 0) || left.texts.some((t) => t.startsWith("Keywords:")) || !left.texts.includes("Bu makale kısa bir özdür.")) fail(`kaldırma (${keep}): ${JSON.stringify(left)}`);
    const lines = await pageTexts(d);
    if (JSON.stringify(lines) !== '{"headerPrimary":"Benim üst yazım"}') fail(`üst yazılar: ${JSON.stringify(lines)}`);
    await context.close();
    if (errs.length) fail("giriş sayfa hatası: " + errs.join("; "));
  }
  // Künye kaynakçayı yenileyince Künye Kaynakça stilinin girintisi kalır; stil başkaysa Künye'ninki yazılır.
  {
    const { d, errs, context } = await open(() => { window.__doc.desktop = true; });
    await d.selectOption("#journal", "vanid");
    await d.click("#bibliography");
    await d.waitForFunction(() => window.__doc.flow.some((x) => x.cc?.indentWrites), null, { timeout: 8000 }).catch(() => fail("kaynakça yazılmadı"));
    const again = (style) => d.evaluate(async (s) => {
      const cc = window.__doc.flow.find((x) => x.cc?.indentWrites !== undefined).cc;
      cc.paraStyle = s; cc.indentWrites = 0; cc.paras = [];
      document.querySelector("#bibliography").click();
      for (let i = 0; i < 80 && !cc.paras.flat().length; i++) await new Promise((r) => setTimeout(r, 50));
      return { written: cc.paras.flat().length, indents: cc.indentWrites };
    }, style);
    const own = await again("Künye Kaynakça"), other = await again("Normal");
    if (!own.written || own.indents) fail(`stilli kaynakça: ${JSON.stringify(own)}`);
    if (!other.written || !other.indents) fail(`stilsiz kaynakça: ${JSON.stringify(other)}`);
    await context.close();
    if (errs.length) fail("kaynakça sayfa hatası: " + errs.join("; "));
  }
  // Şablonun kendisi: dosya bir kez seçilir, makale içine yerleştirilir, açık belge değişmez, yeni belge açılır.
  {
    const { build } = await import("esbuild");
    const out = await build({ entryPoints: [new URL("../test/makale-docx.ts", import.meta.url).pathname], bundle: true, format: "esm", platform: "node", write: false });
    const { ARTICLE, docx, template, p } = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].contents).toString("base64"));
    const { d, errs, context } = await open(() => { window.__doc.desktop = true; });
    await d.evaluate((bytes) => {
      const data = bytes;
      Office.FileType = { Compressed: "compressed" };
      Office.context.document.getFileAsync = (_t, _o, cb) => cb({ status: "succeeded", value: { size: data.length, sliceCount: 1, getSliceAsync: (_i, c) => c({ status: "succeeded", value: { data } }), closeAsync: (c) => c() } });
      const run = Word.run;
      Word.run = (fn) => run((c) => fn(Object.assign(c, { application: { createDocument: (b) => ({ open() { if (window.__doc.noOpen) throw new Error("Word: NotImplemented"); window.__opened = b; } }) } })));
    }, [...docx(ARTICLE)]);
    // Reading a format makes an empty object in the fake Word; only written values count.
    const shape = () => d.evaluate(() => JSON.stringify(window.__doc.flow.map((x) => [x.text, x.fmt]), (_k, v) => (v && typeof v === "object" && !Array.isArray(v) && !Object.values(v).some((y) => y !== undefined && !(y && typeof y === "object" && !Object.keys(y).length)) ? undefined : v)));
    const before = await shape();
    if (await d.isVisible("#journal-template")) fail("dergi seçilmeden şablon bölümü açık");
    // Künye ile gelen şablon: dosya istenmez.
    await d.selectOption("#journal", "usul");
    await d.waitForSelector("#journal-template-file:has-text('tarihinde alındı')", { timeout: 8000 });
    if (await d.isVisible("#journal-template-pick")) fail("Künye'deki şablon varken dosya istendi");
    await d.click("#journal-template-fit");
    await d.waitForSelector("#journal-template-open", { timeout: 15000 }).catch(async () => fail(`hazır şablon: ${await d.textContent("#journal-template")}`));
    const built = await d.textContent("#journal-template-result");
    if (built.includes("⚠") || !built.includes("kâğıt 16 × 23,5 cm")) fail(`hazır şablon sonucu: ${built}`);
    if (process.env.SMOKE_SCREENSHOT) await (await d.$("#journal-box")).screenshot({ path: `${process.env.SMOKE_SCREENSHOT}/dergi-hazir.png` });
    // Bağlantı yokken: kullanılmış şablon açılır, indirilmemiş olan açıklanır.
    await context.route("**/dergi-sablon/**", (r) => r.abort());
    await d.click("#journal-template-fit");
    await d.waitForSelector("#journal-template-open", { timeout: 15000 }).catch(() => fail("şablon çevrimdışı açılmadı"));
    await d.selectOption("#journal", "sakaifd");
    await d.waitForSelector("#journal-template-which option:has-text('İngilizce makale, yazar bilgisi yok')", { state: "attached", timeout: 8000 });
    await d.click("#journal-template-fit");
    await d.waitForSelector("#journal-template-result .error:has-text('indirilemedi')", { timeout: 8000 }).catch(() => fail("çevrimdışı indirme hatası söylenmedi"));
    await context.unroute("**/dergi-sablon/**");
    await d.selectOption("#journal-template-which", { label: "İngilizce makale, yazar bilgisi yok" });
    await d.click("#journal-template-fit");
    await d.waitForSelector("#journal-template-open", { timeout: 15000 }).catch(() => fail("ikinci şablon açılmadı"));
    // Şablonu Künye'de olmayan dergi: açık belgede düzenleme öndedir, şablon eklemek isteğe bağlıdır.
    await d.selectOption("#journal", "bilimname");
    await d.waitForSelector("#journal-inline-about:has-text(\"Künye'de yok\")", { timeout: 8000 });
    if (await d.isVisible("#journal-template-pick")) fail("şablonu olmayan dergide dosya öne kondu");
    if (!(await d.evaluate(() => document.getElementById("journal-inline").nextElementSibling?.id === "journal-template"))) fail("açık belgede düzenleme önde değil");
    await d.click("#journal-check");
    await d.waitForSelector("#journal-apply", { timeout: 8000 }).catch(async () => fail(`açık belgede düzenleme: ${await d.textContent("#journal-inline")}`));
    if (process.env.SMOKE_SCREENSHOT) await (await d.$("#journal-box")).screenshot({ path: `${process.env.SMOKE_SCREENSHOT}/dergi-yok.png` });
    await d.click("#journal-template-title");
    if (await d.isVisible("#journal-template-which") || !(await d.isVisible("#journal-template-pick"))) fail("şablonu olmayan dergide dosya eklenemedi");
    // Kullanıcının kendi şablonu.
    await d.selectOption("#journal", "usul");
    await d.waitForSelector("#journal-template-file:has-text('tarihinde alındı')", { timeout: 8000 });
    await d.selectOption("#journal-template-which", "kendi");
    await d.waitForSelector("#journal-template-file:has-text('bir kez indirin')", { timeout: 8000 });
    if (!(await d.$eval("#journal-template-fit", (e) => e.disabled))) fail("şablon seçilmeden düğme açık");
    const pick = (name, bytes) => d.setInputFiles("#journal-template-pick", { name, mimeType: "application/octet-stream", buffer: Buffer.from(bytes) });
    await pick("form.docx", docx([p("Telif formu")]));
    await d.waitForSelector("#journal-template-result .error:has-text('makale şablonunu seçin')", { timeout: 8000 }).catch(async () => fail(`yanlış dosya: ${await d.textContent("#journal-template")}`));
    await pick("Usul_Makale_Sablonu.docx", template());
    await d.waitForSelector("#journal-template-open", { timeout: 8000 }).catch(async () => fail(`şablon: ${await d.textContent("#journal-template")}`));
    const said = await d.textContent("#journal-template-result");
    if (said.includes("⚠") || !said.includes("kâğıt 16 × 23,5 cm") || !said.includes("Arapça öz")) fail(`şablon sonucu: ${said}`);
    if ((await shape()) !== before) fail("şablona yerleştirme açık belgeyi değiştirdi");
    await d.click("#journal-template-open");
    await d.waitForFunction(() => window.__opened?.startsWith("UEsD"), null, { timeout: 8000 }).catch(() => fail("yeni belge açılmadı"));
    if (process.env.SMOKE_SCREENSHOT) await (await d.$("#journal-box")).screenshot({ path: `${process.env.SMOKE_SCREENSHOT}/dergi-sablon.png` });
    await d.evaluate(() => { window.__doc.noOpen = true; });
    await d.click("#journal-template-open");
    await d.waitForSelector("#message:has-text('indirip açın')", { timeout: 8000 }).catch(() => fail("açılamayınca indirme söylenmedi"));
    if (!(await d.$eval("#journal-template-result a[download]", (a) => a.download.endsWith(".docx") && a.href.startsWith("blob:")))) fail("indirme bağlantısı yok");
    // Şablon hatırlanır, başka dergiye karışmaz.
    await d.selectOption("#journal", "milel");
    await d.waitForSelector("#journal-template-file:has-text('tarihinde alındı')", { timeout: 8000 });
    if (await d.textContent("#journal-template-result")) fail("önceki derginin sonucu ekranda kaldı");
    await d.selectOption("#journal", "usul");
    await d.waitForSelector("#journal-template-file:has-text('Usul_Makale_Sablonu.docx')", { timeout: 8000 }).catch(() => fail("şablon hatırlanmadı"));
    // Künye'deki şablona dönülebilir.
    await d.selectOption("#journal-template-which", "usul.docx");
    await d.waitForSelector("#journal-template-file:has-text('tarihinde alındı')", { timeout: 8000 });
    // Büyük makale: 6.000 paragraf.
    if (process.env.DERGI_PERF) {
      const big = docx([...ARTICLE.slice(0, 10), ...Array.from({ length: 6000 }, () => ARTICLE[9]), ...ARTICLE.slice(10)]);
      await d.evaluate((b) => { const data = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)); Office.context.document.getFileAsync = (_t, _o, cb) => cb({ status: "succeeded", value: { size: data.length, sliceCount: 1, getSliceAsync: (_i, c) => c({ status: "succeeded", value: { data } }), closeAsync: (c) => c() } }); }, Buffer.from(big).toString("base64"));
      const t0 = Date.now();
      await d.click("#journal-template-fit");
      await d.waitForSelector("#journal-template-open", { timeout: 100000 });
      console.log(`şablona yerleştirme, 6.000 paragraf: ${Date.now() - t0} ms`);
    }
    await context.close();
    if (errs.length) fail("şablon sayfa hatası: " + errs.join("; "));
  }
  // Künye Komut.
  {
    const { d, context } = await open(() => {});
    await d.click("#tab-atif");
    await d.keyboard.press("Control+k");
    await d.fill("#komut-q", ">dergi");
    await d.press("#komut-q", "Enter");
    await d.waitForSelector("#journal-box[open]", { timeout: 8000 }).catch(() => fail(">dergi kutuyu açmadı"));
    if (process.env.SMOKE_SCREENSHOT) {
      await d.selectOption("#journal", "vanid");
      await d.click("#journal-check");
      await result(d, "Seçilenleri uydur", "ekran");
      await (await d.$("#journal-box")).screenshot({ path: `${process.env.SMOKE_SCREENSHOT}/dergi.png` });
      await d.click("#journal-front");
      await d.waitForSelector("#journal-front-add");
      await (await d.$("#journal-front-box")).screenshot({ path: `${process.env.SMOKE_SCREENSHOT}/dergi-giris.png` });
    }
    await context.close();
  }
}

if (process.argv[1]?.endsWith("dergi-smoke.mjs")) {
  const { createRequire } = await import("node:module");
  const { createServer } = await import("node:http");
  const { readFile } = await import("node:fs/promises");
  const { chromium } = createRequire(import.meta.url)("playwright");
  const dist = new URL("../dist/addin/", import.meta.url);
  const types = { html: "text/html", js: "text/javascript", css: "text/css", xml: "application/xml", csl: "application/xml" };
  const server = createServer(async (req, res) => {
    try {
      const path = new URL(`.${new URL(req.url, "http://x").pathname}`, dist);
      const body = await readFile(path);
      res.writeHead(200, { "content-type": types[path.pathname.split(".").pop()] ?? "application/octet-stream" }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const browser = await chromium.launch();
  try {
    await smokeDergi(browser, `http://127.0.0.1:${server.address().port}/`, (m) => { throw new Error(m); });
    console.log("dergi smoke ok");
  } finally {
    await browser.close();
    server.close();
  }
}
