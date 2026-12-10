# E1.01 — Kapsamlı teknik denetim raporu

| | |
| --- | --- |
| Tarih | 2026-12-09 |
| Denetlenen kod | `main` = **32742c7** (Adım 0 belgeleri 3570b8b, kod değişikliği yok) |
| Dal | `claude/adim-1-denetim` |
| Yöntem | Kaynak kodu okuma (öncelik: veri akışı, Word çağrıları, dış veri girişleri), mevcut test/derleme/smoke çalıştırma, hedefli deneyler (sentetik ölçüm, Chromium'da güvenlik denemesi, ayrıştırıcı denemesi) |
| Sınır | Gerçek Word'de hiçbir şey denenmedi. Kodun tamamı satır satır okunmadı: 30.000 satırı aşan TypeScript'te risk taşıyan yollar okundu; neyin ne derinlikte incelendiği §1a'da. Katalog verisinin kayıt kayıt doğruluğu denetlenmedi |

Önem dereceleri: **P0** kritik güvenlik, veri kaybı ya da temel işlev bozukluğu; **P1** yüksek
önemli akademik doğruluk, güvenilirlik ya da performans sorunu; **P2** orta; **P3** düşük.
Her bulgunun kalıcı kimliği `docs/KNOWN-ISSUES.md`'dedir (KI-…).

## 1. Özet

Künye işlevce zengin ve birim/taklit Word testleri sağlam (773 test, 152 + 143 Vefeyât denetimi,
uçtan uca Künye senaryosu). Denetim dört ağır sorun buldu:

1. **Pencerede kod çalıştırma (P0, KI-021).** Not temizleyicisi üç kat iç içe etiketle
   aşılıyor; içe aktarılan ya da belgeden gelen bir not açılınca betik çalışıyor. Chromium'da
   doğrulandı.
2. **Kütüphanenin belgelere yayılması (P0, KI-003 genişletildi, KI-022).** Pencere açılan her
   belgeye bütün kütüphane yazılıyor; başkasının belgesini açınca onun kütüphanesi sessizce
   sizinkine katılıyor ve oradan sizin bütün belgelerinize geçiyor. Birinci maddeyle birleşince
   bir belge, açan herkesin penceresinde kod çalıştırabilir.
3. **Büyük belgede güncelleme maliyeti karesel (P0 hedef ölçekte, KI-006 ölçüldü).** Word hiç
   katılmadan, yalnız Künye'nin biçimleme işi: 1.000 atıf 1,3 sn, 5.000 atıf 17 sn, 10.000 atıf
   67–77 sn; her değişiklikte, hiçbir şey değişmese de. 5.000–20.000 atıf hedefi bugünkü
   mimariyle karşılanamaz.
4. **Dipnot dönüştürmede yanlış dipnotun üzerine yazma (P1, KI-024).** Tarama ile çevirme
   arasında belgede dipnot eklenir ya da silinirse çeviri sıra numarasıyla başka dipnotlara yazılır.

Bunlara ek olarak yayın hattı, onay kuralına aykırı biçimde `main`'e otomatik gönderim yapıyor
(KI-029), içerik güvenliği politikası yok (KI-026) ve klasik müellif adları dipnot biçiminden
yanlış okunuyor (KI-012 doğrulandı).

## 1a. İnceleme kapsamı

Derinlik: **Okundu** = adı geçen işlevler satır satır okundu · **Tarandı** = örüntü araması ve
kısmi okuma · **Davranış** = kod okunmadan deneyle ya da mevcut test/raporla değerlendirildi ·
**İncelenmedi**. "İncelenmedi" olan modüllerde bulgu olmaması sorun olmadığı anlamına gelmez;
bunlar ilgili iş paketinde ikinci geçişle incelenir.

| Modül (denetim kapsamı) | Dosya ve işlevler | Derinlik | Bulgular |
| --- | --- | --- | --- |
| Word ve Office.js | `src/addin/word.ts`: `loadState`, `saveState`, `insertCitation`, `insertCitationAt`, `insertionPoint`, `locate`, `readOrder`, `refreshDocument`, `fillBibliography`, `readLibraryCopy`, `writeLibraryCopy`, `handNotes`, `replaceNotes`; `unlinkAll` (tarandı) | Okundu | F-04, F-08, F-12, F-16, F-17 |
| İlk/sonraki atıf güncellemesi | `src/core/docstate.ts` `planRefresh`, `commitPlan`; `src/addin/pane/document.ts` `refresh` (gövde), `nextDelay`, `tick`, `nudge`, `watcherInfo` | Okundu + ölçüm | F-03, F-23, F-24 |
| CSL ve citeproc | `src/core/engine.ts` `renderCitations`, `preview`, `citeItem`, `tidy`, `bibliography`, `noRepeatedName` (baş kısmı) | Okundu | F-03 |
| İSNAD biçimlendirme | `src/core/isnad.ts`, `isnadstyle.ts`, `isnadmodes.ts` | Davranış (depodaki İSNAD raporları, `npm run report:isnad`) | KI-010, KI-011, F-26 |
| Kütüphane yönetimi | `src/addin/pane/core.ts` `h`, `setMessage`, `libraryChanged`, `scheduleCopy`, `saveLibraryCopy`, `restoreFromDocument`, `loadLibrary`, `putItems`, `saveItem`, `takeSnapshot`, `restoreSnapshot`; `src/addin/pane/library.ts`, `src/core/library.ts`, `src/core/snapshots.ts` | Okundu (core.ts); İncelenmedi (library.ts, snapshots.ts) | F-02, F-14 |
| IndexedDB ve belgeye gömülen veri | `src/addin/store.ts` `open`, `all`, `write`, `getMeta`; `src/core/librarycopy.ts` `packLibrary`, `unpackLibrary`, `mergeLibrary` | Okundu | F-02, F-14, F-15 |
| Kaynak düzenleyici ve notlar | `src/addin/pane/editor.ts` `links`, ek listesi, dosya açma; `src/addin/pane/richnote.ts` `cleanNoteHtml`, `richNote` | Okundu + Chromium denemesi | F-01, F-05 |
| Arayüz güvenliği (genel) | `src/**/*.ts`, `vefeyat/src/**/*.ts`: `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval`, `new Function`, `href` öznitelikleri; iki `taskpane.html`'de CSP | Tarandı | F-01, F-05, F-06 |
| Yerleşik katalog (istemci) | `src/addin/pane/builtin.ts` `Sharded`, `shardedSearch`, `searchAll`, `builtinHits`, `builtinArticleFor`; `src/addin/pane/cite.ts` `resultRow`, `builtinRows` (baş kısmı), `wireCite`; `src/core/builtin.ts` `itemOpenLink`, `withArticleLinks`, `matchArticle` | Okundu | F-19 |
| Katalog verisi ve lisans | `dist/addin/data` boyut ve dosya sayısı; `docs/BIBLIYOGRAFIK-KATALOG.md` lisans tablosu; `src/catalog/`, `katalog/`, `scripts/builtin.ts` | Tarandı (boyut, belge); İncelenmedi (toplama kodu) | F-11, F-19 |
| Vefeyât entegrasyonu | `src/addin/pane/vefeyat.ts` (gövdeye HTML yazımı); `document.ts` `tick` (Vefeyât görünürken bekleme); `vefeyat/src/**` | Tarandı (vefeyat.ts, güvenlik örüntüleri); İncelenmedi (Vefeyât çekirdeği ve pencere mantığı; davranış: 152 + 143 smoke) | F-24, F-29 |
| Şâmile | `src/core/shamela.ts` (veri biçimi ve kaynak açıklaması), `src/addin/pane/catalog.ts` (içe aktarma yeri) | Tarandı | — |
| Serbest künye | `src/core/freetext.ts` `parseReference` | Davranış (beş örnekle deneme, `freetext-report.txt`) | F-09, F-18, KI-011 |
| El yazısı dipnot dönüştürme | `src/addin/pane/handnotes.ts` `scan`, `convert`; `src/core/handnotes.ts` | Okundu (pencere); Davranış (çekirdek: `isnad-handnotes.txt`, testler) | F-04 |
| PDF ve OCR | `src/addin/pane/scan.ts`: Tesseract işçisi, pdf.js `getDocument` (`isEvalSupported: false`), işçi adresi (eklentinin kendi `vendor/`), 200 MB sınırı; `src/core/pagetext.ts` | Tarandı (scan.ts); İncelenmedi (pagetext.ts) | — (bulgu yok) |
| Zotero içe/dışa aktarma ve eşitleme | `src/addin/pane/io.ts` eşitleme ayarları, API anahtarının saklanması, yedek dışa aktarma; `src/core/importers.ts` istek başlıkları, sürüm/412 işleme; `rdf.ts`, `exporters.ts`, `zotero.ts`, `zoteroexport.ts` | Tarandı (io.ts, importers.ts); İncelenmedi (diğerleri; davranış: birim testleri) | F-07, F-25 |
| Ağ istekleri | `src/core`, `src/addin`, `vefeyat/src` içindeki bütün `https://` adresleri; manifest `AppDomains` | Tarandı | F-21, F-29 |
| Kurulum ve güncelleme | `install/kur.ps1`, `install/kur.sh`, `install/kur.html`, `scripts/build.mjs` (şerit parmak izi), `src/addin/taskpane.ts` `checkForUpdate`, `showRibbonNotice` | Okundu | F-22 |
| Yayın hattı ve CI | `.github/workflows/pages.yml`, `test.yml`, `wikidata.yml` | Okundu | F-10, F-13 |
| Manifest ve şerit | `manifest/manifest.template.xml` (izinler, AppDomains, gereksinimler); `scripts/manifest.mjs`, `scripts/ribbon-fit.mjs` | Tarandı | KI-017 |
| Bağımlılıklar | `package.json`; `npm audit` (üretim ve tümü) | Okundu | F-07, F-20 |
| Test altyapısı | `test/core.test.ts` (performans eşikleri), `test/report.*.ts`, `scripts/smoke.mjs` (yapı, çalıştırma), `vitest*.config.ts` | Tarandı | F-13, F-26, F-27 |
| Arayüz ve kullanılabilirlik | `src/addin/taskpane.html` (yapı, yardım metinleri); şerit testleri | Tarandı | F-24, F-30 |
| İncelenmeyen diğer modüller | `src/core/search.ts` (yalnız test), `names.ts`, `transcription.ts`, `dia.ts`, `persons.ts`, `scripture.ts`, `abbreviations.ts`, `citecheck.ts`, `isbn.ts`, `searchquery.ts`, `zoterodoc.ts`, `vefeyat-import.ts`; `src/addin/pane/check.ts`, `catalog.ts` (gövde), `library.ts`, `persons.ts`, `picker.ts`, `translit.ts`, `vefeyat-import.ts`, `info.ts` (kopya satırı dışında); `src/addin/commands.ts` | İncelenmedi | — |

## 2. Başlangıç test sonuçları (32742c7)

| Komut | Sonuç |
| --- | --- |
| `npm run typecheck` | Geçti |
| `npm test` | 37/37 dosya, 773/773 test |
| `npm run build` | Geçti |
| `node scripts/smoke.mjs` | Geçti |
| `npm run smoke:vefeyat` | 152/152 |
| `vefeyat/scripts/smoke.mjs` | 143/143 |
| `npm run report:isnad` | 5/7 rapor dosyası geçti; 2'si `REPORT` ortam değişkeni verilmediği için yazamadan düştü (KI-036). Depodaki rapor dosyaları değişmedi (aynı sonuç) |
| `npm audit --omit=dev` | 1 yüksek (`@xmldom/xmldom`), 1 orta (`fflate`) |
| `npm audit` (geliştirme dahil) | 8 uyarı: 2 kritik, 2 yüksek, 4 orta (`vitest` zinciri, `esbuild`, `tinypool`) |
| CI | `test.yml`: typecheck, test, build. `pages.yml`: test, build, yayın. **Smoke CI'da çalışmıyordu** (KI-033); bağımsız doğrulama için `test.yml`'e smoke işi eklendi (bu dalda, §2a) |

Sentetik ölçüm (Node 22, bu kapsayıcı, `planRefresh` + citeproc, Word yok; betik:
`docs/AUDIT-E1.md` §7):

| Atıf | Eser | İlk güncelleme | Hiçbir şey değişmemişken | Ortaya bir atıf eklenince (yazılacak 1) | Belge durumu JSON |
| --- | --- | --- | --- | --- | --- |
| 1.000 | 200 | 1.325 ms | 1.432 ms | 1.057 ms | 0,20 MB |
| 5.000 | 1.000 | 16.961 ms | 16.489 ms | 16.216 ms | 1,02 MB |
| 10.000 | 2.000 | 66.873 ms | 69.468 ms | 77.202 ms | 2,06 MB |

## 2a. Bağımsız smoke doğrulaması (CI)

Taklit Word smoke testleri GitHub Actions'ta, bu kapsayıcıdan bağımsız olarak çalıştırılır
(`.github/workflows/test.yml`, `smoke` işi: `npm ci`, Playwright 1.63.0 + Chromium kurulumu,
`npm run build`, `npm run smoke` = Künye smoke + Künye içindeki Vefeyât smoke). Sonuç aşağıya
çalıştırma bağlantısıyla yazılır.

| Commit | Çalıştırma | Sonuç |
| --- | --- | --- |
| be45df2 (kod 32742c7 ile aynı; yalnız belge ve CI dosyası değişti) | [48344827437](https://github.com/apoyraz58-max/derkenar/actions/runs/48344827437) | Geçti: Künye smoke "smoke ok", Vefeyât (gömülü) 152/152; aynı çalıştırmada typecheck, 773 test ve build (`core` işi) geçti |

## 3. Bulgular

### P0

**F-01 · Not temizleyicisi aşılıyor: pencerede betik çalışır** — KI-021
- Dosya: `src/addin/pane/richnote.ts`, `cleanNoteHtml` ve `richNote` (`area.innerHTML = cleanNoteHtml(html)`).
- Neden: izin verilmeyen etiket çocuklarıyla değiştirilir, ama açığa çıkan çocuklar o geçişte
  dolaşılmaz; iki geçiş yapılır. Üç kat iç içe izinsiz etiketin içindeki `<img onerror>` temizlenmeden kalır.
- Yeniden üretme: `node <betik> src/addin/pane/richnote.ts` (§7 xss.cjs). Girdi
  `<x><y><img src=a onerror=…></y></x>` → çıktı `<img src="a" onerror="…">`; Chromium'da
  onerror iki kez çalıştı (3 ve 4 katlı girdiler).
- Not nereden gelir: RDF/CSL JSON içe aktarma, çevrimiçi kütüphane eşitlemesi, Künye yedeği ve
  **belgedeki kütüphane kopyası** (F-02 ile başkasının belgesinden).
- Sonuç: Betik pencerenin bütün yetkileriyle çalışır: belgeyi okuyup değiştirme
  (`ReadWriteDocument`), kütüphane, saklanan çevrimiçi kütüphane API anahtarı, ağ istekleri.
- Çözüm: Temizleyici özyinelemeli olsun (açığa çıkan düğümler de dolaşılsın) ya da düğüm
  ağacı yeniden kurulsun (yalnız izinli etiket ve öznitelik kopyalanır); `innerHTML` yerine
  kurulan düğümler eklensin. İç içe ve bilinen XSS kalıplarıyla birim testi. F-06 (CSP) ikinci savunma.

**F-02 · Kütüphane her açılan belgeye yazılıyor, belgeler arasında yayılıyor** — KI-003, KI-022
- Dosyalar: `src/addin/pane/core.ts` `loadLibrary` → `libraryChanged` → `scheduleCopy` →
  `saveLibraryCopy`; `restoreFromDocument`; `src/core/librarycopy.ts` `mergeLibrary`.
- Akış: Pencere açılınca, hiçbir değişiklik olmasa da 4 sn sonra bütün kütüphane (notlar,
  koleksiyonlar, kayıtlı aramalar, etiket renkleri, kullanılmayan kaynaklar) belgeye yazılır
  (`keepLibrary` varsayılan açık). Belgede başka birinin kopyası varsa `mergeLibrary` onun
  kayıtlarını anahtar birleşimiyle sizin kütüphanenize ekler, ardından birleşik kütüphane
  açtığınız her belgeye yazılır.
- Yeniden üretme (taklit Word): smoke'taki "1b" adımı kopyadan geri yüklemeyi zaten gösteriyor;
  iki farklı kütüphaneli iki pencereyle aynı belge açılırsa ikinci pencerenin kütüphanesi
  birincinin kayıtlarını alır (Adım 2'de test olarak yazılacak).
- Sonuç: Dergiye ya da danışmana gönderilen her belge yazarın bütün yayımlanmamış kütüphanesini
  taşır; bir ortak yazarın belgesi kütüphanenizi kalıcı olarak değiştirir; F-01 ile birleşince
  belge yoluyla kod çalıştırma.
- Çözüm (E1.03): Belgeye yalnız o belgede atıf yapılan ve kaynakçaya elle eklenen eserler
  yazılsın (notlar ve koleksiyonlar hariç); açılışta değişiklik yoksa yazılmasın; başka
  kütüphaneden gelen kayıtlar sessizce eklenmesin, kullanıcıya listelenip onayla alınsın
  (geri yükleme yalnız kütüphane boşken kendiliğinden); eski tam kopyalar okunmaya devam etsin.

**F-03 · Güncelleme maliyeti atıf sayısıyla karesel** — KI-006
- Dosyalar: `src/core/docstate.ts` `planRefresh`; `src/core/engine.ts` `renderCitations`
  (`rebuildProcessorState` bütün atıflarla); `src/addin/pane/document.ts` `tick` → `refresh`.
- Yeniden üretme: §2 tablosu, betik §7 `olcum.test.ts` (`test/` altına konup `npx vitest run`).
- Sonuç: Her atıf ekleme, silme ya da taşımada bütün belge yeniden biçimlenir. 5.000 atıfta
  değişiklik başına 17 sn, 10.000'de 70 sn civarı yalnız Künye hesabı; Word'ün okuma/yazma süresi
  bunun üstüne eklenir. Pencere bu sürede tek iş parçacığında meşgul, arayüz donar.
  1.000 atıfa kadar kullanılabilir (≈1,3 sn).
- Çözüm (E2.03, E2.04): Değişen noktadan sonrasını yeniden biçimleyen artımlı yol
  (citeproc'un `processCitationCluster` ile sıralı ekleme; önceki/sonraki atıf bağlamı), eser
  bazında "ilk atıf" dizini, biçimleme önbelleği; tam yeniden kurma yalnız stil değişince.
  Eşdeğerlik testi: artımlı sonuç tam sonuçla birebir aynı olmalı.

### P1

**F-04 · Dipnot dönüştürme sıra numarasıyla yazıyor** — KI-024
- Dosyalar: `src/addin/pane/handnotes.ts` `scan`/`convert`; `src/addin/word.ts` `replaceNotes`.
- Neden: Tarama sonucu (`plan`, dipnotların sıra numarasıyla) bellekte bekler; "… dipnotu atıfa
  çevir" düğmesi belgeyi yeniden okumadan `notes.items[w.index]` içeriğini değiştirir.
  Metnin hâlâ aynı olduğu denetlenmez.
- Yeniden üretme: Dipnotları tara → listede beklerken belgenin başına bir dipnot ekleyin →
  çevirin: her atıf bir sonraki dipnota yazılır, son dipnotun metni kaybolur.
- Sonuç: Tezin dipnot metinleri sessizce değişir (Geri Al ile dönülebilir, fark edilirse).
- Çözüm: Çevirmeden önce dipnotları yeniden okuyup her hedefin metnini taramadaki metinle
  karşılaştırın; tutmayan dipnota yazmayın ve listeleyin. Taklit Word'de test.

**F-05 · Tehlikeli bağlantı adresleri** — KI-025
- Dosyalar: `src/addin/pane/editor.ts` `links()` (`item.fields.url` süzülmeden `href`),
  ek listesi (`att.url`, yalnız `zotero:` ayıklanıyor); `src/addin/pane/core.ts` `h()` `href`'i
  olduğu gibi yazar.
- Yeniden üretme: URL alanı `javascript:alert(1)` olan bir RIS kaydı içe aktarın, düzenleyicide
  "Bağlantıyı aç"a tıklayın.
- Sonuç: Tıklamayla pencerede betik.
- Çözüm: `h()` içinde `href`/`src` için yalnız `https:`, `http:`, `mailto:` (ve bilinçli
  `blob:`) kabul eden tek bir süzgeç; testle.

**F-06 · İçerik güvenliği politikası yok** — KI-026
- Dosya: `src/addin/taskpane.html`, `vefeyat/src/addin/taskpane.html` (CSP meta yok).
- Çözüm: `script-src 'self'` (ve Office.js adresi), `object-src 'none'`, `base-uri 'none'`;
  satır içi olay işleyicisi kullanılmadığı doğrulanarak. Gerçek Word'de doğrulanmalı (Office.js
  yükleme ve WebView2 davranışı).

**F-07 · Üretim bağımlılığında yüksek önemli güvenlik uyarısı** — KI-001, KI-002
- `@xmldom/xmldom` 0.8.10 (≤0.8.14 etkilenir; düzeltme 0.8.15) RDF içe/dışa aktarmada;
  `fflate` 0.8.2 (`unzipSync` ZIP64 sonsuz döngü; düzeltme 0.8.4) `.docx` okumada.
- Çözüm (E1.02): Sürüm yükseltme, ilgili testler, CI'da `npm audit --omit=dev --audit-level=high`.

**F-08 · Teslim ve "Düz Metne Çevir" kütüphane kopyasını ve atıf durumunu bırakıyor** — KI-004
- `src/addin/word.ts` `unlinkAll` yalnız içerik denetimlerini kaldırır; CustomXML kütüphane
  kopyası ve belge ayarındaki `derkenar` durumu (atıf yapılan eserlerin tam kayıtları) kalır.
- Çözüm (E1.03): Teslim işleminde ikisini de silme seçeneği (varsayılan: sil), testle.

**F-09 · Klasik müellif adı dipnot biçiminden yanlış okunuyor** — KI-012 (doğrulandı)
- Dosya: `src/core/freetext.ts` `parseReference`.
- Yeniden üretme: "Ebü'l-Hüseyn Müslim b. el-Haccâc, el-Câmiʿu's-sahîh, thk. … (Kahire: …,
  1374/1955), 1/45." → yazar `{lastName: "Haccâc", firstName: "Ebü'l-Hüseyn Müslim b. el-"}`.
  Kaynakça biçiminden ("Müslim, Ebü'l-Hüseyn Müslim b. el-Haccâc.") doğru okunuyor. Atıf
  motorundaki `noRepeatedName` (engine.ts) doğru kaydı doğru basıyor; sorun okumada.
- Sonuç: Eski dipnotlardan ve yapıştırılan künyelerden kurulan kayıtlarda yanlış esas ad;
  kaynakça sıralaması ve kısa künye yanlış.
- Çözüm (E1.05): Nesepli adlarda ("b.", "bin", "İbn") esas adın DİA/Şahıslar tablosu/Vefeyât
  kataloğundan belirlenmesi; bulunamazsa kayıt "kontrol edilecek" işaretiyle. Klasik ad test kümesi.

**F-10 · Yayın hattı onaysız canlıya gönderiyor** — KI-008, KI-029
- `.github/workflows/wikidata.yml` her pazartesi `main`'e commit atıp `pages.yml`'i başlatıyor;
  katalog oturumu da `main`'e doğrudan gönderiyor. `main` = bütün kullanıcıların çalıştırdığı
  sürüm; kararlı kanal yok.
- Çözüm (E1.06): Kararlı kanal ayrı yayın (etiketli sürüm), `main` deneme kanalı ya da
  otomatik gönderimlerin dala/çekme isteğine dönmesi; kullanıcı onayıyla yükseltme.

**F-11 · Katalog verilerinin yeniden dağıtım izni belgelenmemiş** — KI-030
- `docs/BIBLIYOGRAFIK-KATALOG.md` İSAM için "otomatik arşivleme yetkisi ayrıca
  değerlendirilmeli" diyor; buna rağmen İSAM, DergiPark, TR Dizin ve DİA üstverisi yerleşik
  katalogda herkese açık yayımlanıyor (`data/builtin/`, Pages'te ≈459 MB).
- Sonuç: Hukuki ve sürdürülebilirlik riski; bir kaynağın itirazı kataloğun bir bölümünü kaldırtabilir.
- Çözüm: Kaynak başına lisans/izin tablosu (dayanak, tarih), izinsiz kaynaklar için yazılı izin
  ya da yalnız bağlantı/kimlik tutma. Katalog oturumunun alanı; kullanıcı kararı gerekir.

**F-12 · Büyük belgede tek seferlik Word okuma/yazma** — KI-031 (gerçek Word'de doğrulanmalı)
- `src/addin/word.ts` `locate` bütün atıf metinlerini, `refreshDocument` bütün yazımları tek
  `context.sync()` ile yapar; stil değişince 20.000 atıf tek pakette yazılır.
- Risk: Word Online'ın istek/yanıt boyutu sınırı ve masaüstünde uzun donma. Ölçülmedi.
- Çözüm: Gerçek Word ölçümü (E2.02); gerekiyorsa parçalı yazım (ör. 500'erli) ve ilerleme göstergesi.

**F-13 · Gerçek Word doğrulaması ve CI'da smoke yok** — KI-005, KI-033
- Taklit Word testi yalnız elle çalıştırılıyor; CI'da yok. Gerçek Word listesi §6.

### P2

| Kimlik | Bulgu | Dosya / kanıt | Çözüm |
| --- | --- | --- | --- |
| F-14 · KI-023 | `store.all()` hatayı yutup boş liste döner: IndexedDB okunamazsa kütüphane boş görünür, kullanıcı boş kütüphaneyle çalışmaya başlar (kayıtlar diskte durur, ama arada alınan yedek ve belge kopyası eksik olur) | `src/addin/store.ts` `all` | Okuma hatası kullanıcıya gösterilsin; o oturumda belgeye kopya yazımı ve geri yükleme noktası durdurulsun |
| F-15 · KI-032 | Kalıcı silinen kayıtlar ve koleksiyonlar eski belge kopyasından geri gelir (silme izi yok) | `src/core/librarycopy.ts` `mergeLibrary` | Silme izi (tombstone) ya da F-02 çözümüyle onaylı birleştirme |
| F-16 · KI-034 | Metin kutusu, üstbilgi/altbilgi içindeki atıflar okunmaz; dipnot eklenemeyen yerde (`insertCitation` NotAllowed yedeği) atıf metin kutusuna yazılır ve hiç güncellenmez | `src/addin/word.ts` `insertCitation`, `locate` | Bu konumlarda atıfı engelleyip kullanıcıya söylemek ya da konumları da okumak |
| F-17 · KI-035 | Dipnot, sonnot ve gövdedeki atıflar ayrı gruplar olarak sıralanır (sonnotlar dipnotlardan, gövde atıfları notlardan sonra); karışık belgede "ilk atıf" sırası belge sırasından farklı olabilir | `src/addin/word.ts` `locate` | Belge sırasına göre birleşik sıralama ya da karışık kullanımın uyarıyla engellenmesi |
| F-18 · KI-037 | Kısa hadis atfı "Buhârî, "Îmân", 2." serbest künye ayrıştırıcısında makale (`journalArticle`) olarak okunuyor; el yazısı dipnot yolu bunu ayrıca ele alıyor (`SHORT_UNKNOWN`), yapıştırma yolu doğrulanmalı | `src/core/freetext.ts` | Hadis/kütüb-i sitte kalıbının ayrıştırıcıda tanınması, testle |
| F-19 · KI-015 | Yerleşik veri ≈459 MB, 27.175 dosya (GitHub Pages 1 GB sınırına doğru); `dia.json` 4,6 MB ilk aramada bütünüyle indirilip ayrıştırılır; en büyük dizin parçaları ≈0,6 MB | `dist/addin/data`, `src/addin/pane/builtin.ts` `loadDia` | Boyut raporu ve eşik CI'da; DİA'nın da parçalanması |
| F-20 · KI-038 | Geliştirme bağımlılıklarında 2 kritik, 2 yüksek uyarı (vitest zinciri, esbuild geliştirme sunucusu) | `npm audit` | vitest ve esbuild yükseltme (E1.02) |
| F-21 · KI-039 | Gizlilik politikası yok; pencere ağ üzerinden çok sayıda üçüncü tarafa sorgu gönderir (Crossref, DataCite, Google Books, Open Library, K10plus, DNB, PubMed, arXiv, Wikidata, DİA, DergiPark) | Kod taraması; manifestte `SupportUrl` var, gizlilik adresi yok | Gizlilik belgesi; Marketplace için zorunlu (E1.07) |
| F-22 · KI-009 | Kurulum betikleri imzasız ve bütünlük denetimsiz çalıştırılıyor; Windows betiği gerçek makinede denenmedi | `install/kur.ps1` | E1.07 |
| F-23 · KI-007 | Belge durumu JSON'u 10.000 atıfta 2,06 MB, her kayıtta bütünüyle yazılır | §2 tablosu | E2.04 kapsamında ölçüp bölmek |
| F-24 · KI-040 | Vefeyât sekmesi açıkken Künye'nin otomatik güncellemesi durur | `src/addin/pane/document.ts` `tick` | Bilinçli tasarım; arayüzde belirtilmeli ya da sekme kapanınca hemen güncelleme (var: ilk tıkta) |

### P3

| Kimlik | Bulgu | Dosya / kanıt |
| --- | --- | --- |
| F-25 · KI-041 | Çevrimiçi kütüphane API anahtarı IndexedDB'de düz metin (yerel depoda olağan; F-01 ile okunabilir) | `src/addin/pane/io.ts` |
| F-26 · KI-036 | `npm run report:isnad` iki raporda `REPORT` değişkeni olmadan düşüyor | `test/report.bibliography.ts:44`, `test/report.othertypes.ts:41` |
| F-27 · KI-018 | Vefeyât tek başına smoke'ta kararsız denetim | Oturum kayıtları |
| F-28 · KI-013 | Belgelerde kitap sayısı tutarsız | README / derleme |
| F-29 · KI-042 | Wikidata canlı aramasına yazılan şahıs adları gider; arayüzde belirtilmiyor | `vefeyat/src` Wikidata araması |
| F-30 · KI-020 | Arayüz yalnız Türkçe | — |

## 4. Özellik envanteri

Durum: **Çalışıyor** = otomatik testli ve kullanıcı gerçek Word'de kullanıyor; **Doğrulanmamış**
= otomatik testli (taklit Word), gerçek Word'de kayıtlı deneme yok; **Kısmen** = bilinen eksik
ya da sınırla; **Deneysel** = yeni, az kullanılmış; **Eksik** = yok.

| Alan | Özellik | Durum | Kanıt / not |
| --- | --- | --- | --- |
| Atıf | Arama (Türkçe/transkripsiyon katlamalı), sepet, cilt/sayfa, ön ek, hızlı biçim ("gazzali 1/45") | Çalışıyor | smoke, `test/core.test.ts` |
| Atıf | Dipnot/sonnot/metin içine ekleme, mevcut atıfa ekleme | Çalışıyor (dipnot); Kısmen (metin kutusu F-16) | smoke |
| Atıf | Otomatik güncelleme (ilk tam, sonraki kısa; ekleme/silme/taşıma) | Çalışıyor ≤1.000 atıf; hedef ölçekte bozuk (F-03) | smoke, ölçüm |
| Atıf | Elle değiştirilen atıfı koruma, Denetim'de seçim | Doğrulanmamış | smoke |
| Atıf | Stil değiştirme (İSNAD dipnotlu/metin içi, APA 7, Chicago 18), dipnot↔metin içi taşıma | Doğrulanmamış | smoke; WORD-DENEME §5.7 |
| Atıf | Atıf kalıpları | Doğrulanmamış | smoke |
| Kaynakça | Ekle/düzenle, atıfsız eser, çıkarma, türlere ayırma, kısaltmalar listesi | Doğrulanmamış | smoke |
| İSNAD | Roller (thk., nşr., haz., sad.), hicrî/milâdî, varak, b.y./y.y./ts., kipler (hadis, Kur'ân, İncil, sözlük) | Çalışıyor (kılavuz örneklerinde %95,8) | raporlar |
| İSNAD | Yazım denetimi ve tek tıkla düzeltme | Çalışıyor | `test/isnad*.test.ts` |
| Kütüphane | Koleksiyon, etiket, renk, not, ek dosya, ilgili kaynaklar, yinelenenler, çöp, gelişmiş/kayıtlı arama | Doğrulanmamış (çoğu) | smoke |
| Kütüphane | Kaynak düzenleyici (37 tür, roller, canlı önizleme) | Doğrulanmamış | smoke |
| Kütüphane | Notlar (biçimli) | Kısmen: güvenlik açığı F-01 | — |
| Kütüphane | Geri yükleme noktaları | Doğrulanmamış | smoke |
| Kütüphane | Belgedeki kopya ve geri yükleme | Çalışıyor ama mahremiyet ve yayılma sorunu (F-02) | smoke 1b |
| Ekleme | DOI/ISBN/PMID/arXiv ile | Doğrulanmamış (ağ servisleri smoke'ta taklit) | smoke |
| Ekleme | Serbest künye yapıştırma (liste, eski usul, RIS/BibTeX) | Çalışıyor (149/150 örnek); klasik adlarda Kısmen (F-09) | raporlar |
| Ekleme | Fotoğraftan/PDF'ten (OCR) | Deneysel, doğrulanmamış | smoke 9b2 |
| Aktarma | İçe: RDF, CSL JSON, BibTeX, RIS, yedek; dışa: RDF, CSL JSON, CSV, RIS, BibTeX, yedek, HTML | Çalışıyor (birim) | `test/` |
| Aktarma | Çevrimiçi kütüphane eşitleme (al/gönder, 412 çakışma) | Doğrulanmamış (taklit API) | smoke |
| Dönüştürme | Başka programın Word atıfları → Künye | Doğrulanmamış | smoke |
| Dönüştürme | El yazısı dipnot tarama ve çevirme | Doğrulanmamış; F-04 riski | smoke, WORD-DENEME §5.1 |
| Dönüştürme | Seçili kaynakçayı okuma, metin içi atıf tarama | Doğrulanmamış | WORD-DENEME §5.2–3 |
| Katalog | DİA (17.601), kitap (208.941 kayıt), makale kataloğu araması ve tek tıkla ekleme | Çalışıyor (taklit), lisans riski F-11 | smoke |
| Katalog | Şâmile kataloğu (kullanıcının içe aktardığı, pakete girmez) | Doğrulanmamış | `src/core/shamela.ts`, `test/` |
| Katalog | Şahıslar tablosu (EI3 İngilizce adlar, Vefeyât ek kataloğu) | Doğrulanmamış | WORD-DENEME §5.5 |
| Vefeyât | Ölüm tarihi ekleme, ad yazımı, denetim, toplu düzeltme, döküm, dizin, sağlık, geçmiş, teslim temizliği | Doğrulanmamış (Künye içinde); eski Vefeyât eklentisi kullanıcıda gerçek Word'de kullanılmıştı | `docs/VEFEYAT-ESITLIK.md` |
| Vefeyât | Eski Vefeyât verisini belgeden alma | Doğrulanmamış | `test/vefeyat-import.test.ts` |
| Arayüz | Tek şerit (6 grup), sağ tık menüsü, şerit genişlik bütçesi | Kısmen doğrulandı (kullanıcı ekran görüntüleri) | `test/ribbon.test.ts` |
| Arayüz | Klavye kısayolları, paylaşılan çalışma zamanı | Eksik | KI-016 |
| Dağıtım | Kurulum sayfası, Windows/Mac betikleri, şerit parmak izi uyarısı | Deneysel; Windows doğrulanmamış | KI-009 |
| Dağıtım | Kararlı/deneme kanalı, sürüm notları, geri dönüş | Eksik | KI-008 |
| Eksik (vizyon) | Masaüstü, PDF okuyucu, tarayıcı eklentisi, Fiş, Argüman, Mukayese, Tahkik, Hafıza, Editör, AI/MCP, Künye ID, Arapça/İngilizce arayüz | Eksik | `docs/ROADMAP.md` |

Önceki yol haritasında (Gemini ve dış değerlendirme önerileri) zaten yapılanlar: düzenleyici
önizlemesinde HTML sızıntısı giderildi (0a26dda), dosya adları `kunye-`, büyük dosya sınırı,
yerleşik aramada gecikme ve sınırlı eşzamanlılık (2460949), kopya boyutu uyarısı (ab1791e),
kolay kurulum (e5c9b77, 32742c7). Açık kalanlar KNOWN-ISSUES'ta.

## 5. Risk analizi

| Risk | Olasılık | Etki | Bulgular | Azaltma |
| --- | --- | --- | --- | --- |
| Paylaşılan belgeyle kod çalıştırma ya da kütüphane sızıntısı | Orta (belge paylaşımı akademide olağan) | Çok yüksek | F-01, F-02, F-05, F-06 | E1.10 + E1.03 önce |
| Büyük tezde kullanılamazlık | Yüksek (hedef kitle doktora tezi) | Yüksek | F-03, F-12, F-23 | E2.01 ölçüm hemen, E2.03–04 |
| Dönüştürmede tez metninin bozulması | Düşük–orta | Yüksek | F-04, F-16 | E1.11 |
| Hatalı güncellemenin herkese anında yayılması | Orta | Yüksek | F-10 | E1.06 |
| Katalog verisine hukuki itiraz | Bilinmiyor | Orta–yüksek | F-11 | Kullanıcı kararı, kaynak başına izin |
| Gerçek Word'e özgü davranış farkı | Yüksek | Orta–yüksek | F-13, F-12, F-06 | E1.08 |
| Akademik yanlışlık (ad, künye) | Orta | Orta | F-09, F-18, KI-010/011 | E1.05 |

## 6. Gerçek Word'de doğrulanması gerekenler

Her madde E1.08 kontrol listesine girer. (G = gerçek Word gerekli; taklit Word'de geçti.)

1. Atıf ekleme, düzenleme, dipnot silme/taşıma sonrası otomatik güncelleme (Windows, Mac, Online).
2. 1.000+ atıflı tez kopyasında güncelleme süresi ve yazarken donma (F-03, F-12; E2.02).
3. Stil değiştirme ve dipnot↔metin içi taşıma, iki atıflı dipnot (WORD-DENEME §5.7).
4. Elle değiştirilen atıfın korunması.
5. El yazısı dipnot tarama ve çevirme; tarama ile çevirme arasında belge değişince davranış (F-04).
6. Seçili kaynakçayı okuma, metin içi atıf tarama.
7. Başka programın Word atıflarını dönüştürme.
8. Metin kutusu, üstbilgi, yorum içinde atıf ekleme (F-16).
9. Sonnot kullanımı ve dipnot+sonnot karışık belge (F-17).
10. Belgedeki kütüphane kopyası: önbellek silinince geri gelme; iki bilgisayarda aynı belge (F-02, F-15).
11. Teslim öncesi temizlik ve Düz Metne Çevir sonrası belgede kalan veri (F-08; .docx açılıp CustomXML ve ayarlar incelenerek).
12. CSP eklendikten sonra pencerenin ve Office.js'in yüklenmesi (F-06).
13. Fotoğraftan/PDF'ten ekleme (OCR'ın WebView2 ve Mac WebKit'te çalışması).
14. Şahıslar tablosu ve EI3; Vefeyât sekmesinin bütün akışları; eski Vefeyât verisinin aktarımı.
15. Şerit: farklı ekran genişliklerinde sıkışma; sağ tık menüsü; şerit değişince uyarı.
16. Kurulum betikleri (Windows Akıllı Uygulama Denetimi açık/kapalı, Mac) ve kaldırma.
17. Word 2016 / Office 2019 davranışı (dipnot yok, ES2018) (KI-019).

## 7. Yeniden üretme betikleri

Denetimde kullanılan iki betik depoya alınmadı (kalıcı ölçüm altyapısı E2.01'de kurulacak);
içerikleri burada:

- **Ölçüm** (`test/zz-olcum.test.ts` olarak geçici): `emptyState`, `putCitation`, `planRefresh`,
  `commitPlan` ile N atıf (eser sayısı N/5, en az 200), İSNAD dipnotlu stil; ilk güncelleme,
  değişmeden ikinci güncelleme ve ortaya bir atıf ekleyerek üçüncü güncelleme süreleri ve
  `JSON.stringify(state).length`.
- **Not temizleyici** (`xss.cjs`): `richnote.ts`'teki `cleanNoteHtml` esbuild ile JavaScript'e
  çevrilip Chromium sayfasında çalıştırılır; 2, 3 ve 4 katlı iç içe izinsiz etiket içindeki
  `<img onerror>` denenir.
- **Ayrıştırıcı denemesi**: `parseReference` ile Müslim, Gazzâlî, İbn Haldûn, Buhârî ve İnalcık
  örnekleri (F-09, F-18).

## 8. Önceliklendirilmiş iş listesi (Adım 2 ve sonrası)

| Sıra | İş paketi | Kapsadığı bulgular | Neden bu sırada |
| --- | --- | --- | --- |
| 1 | **E1.10** Arayüz güvenliği (yeni) | F-01, F-05, F-06 | P0; küçük, yerel değişiklik; diğer işlerin önkoşulu |
| 2 | **E1.03** Belge mahremiyeti | F-02, F-08, F-15 | P0; geriye uyumluluk dikkat ister |
| 3 | **E1.02** Bağımlılık güvenliği | F-07, F-20 | P1; bağımsız, hızlı |
| 4 | **E1.11** Dönüştürme güvenliği (yeni) | F-04, F-16 | P1; tez metnini korur |
| 5 | **E2.01** Benchmark altyapısı (öne alındı, yalnız ölçüm) | F-03, F-12, F-23 | P0'ın çözümü E2'de; ölçüm altyapısı şimdiden kurulmalı |
| 6 | **E1.06** Kararlı sürüm ve yayın hattı | F-10 | P1; kural ihlalini kapatır |
| 7 | **E1.04** Veri bütünlüğü | F-14, F-15 | P2 |
| 8 | **E1.05** İSNAD doğruluğu | F-09, F-18, KI-010, KI-011 | P1 akademik doğruluk |
| 9 | **E1.08** Gerçek Word programı | §6, F-12, F-13 | Kullanıcı katılımıyla, paralel |
| 10 | **E1.07**, **E1.09** | F-21, F-22, KI-016 | E1.06 ve E1.08'den sonra |
| — | F-11 katalog lisansları | F-11 | Kullanıcı ve katalog oturumu kararı |

Kabul kriterleri `docs/ACCEPTANCE.md`'de (E1.10, E1.11 ve güncellenen E1.03, E2.01 satırları).
