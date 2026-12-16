# Künye Masaüstü: ortak çekirdek ve masaüstü mimarisi

> **Askıda (2026-12-16, ADR-0007).** Masaüstü geliştirmesi askıya alındı; aktif hedef Word
> eklentisi. Bu belge ve kod kayıt için korunur, yeni masaüstü sürümü yayımlanmaz. Word'de
> yeniden kullanılabilecek bileşenler: `docs/WORD-YENIDEN-KULLANIM.md`.

**Statü:** mimari prototip doğrulandı (Linux yerelde; Windows ve macOS GitHub sanal makinesinde ölçüldü). Kararlar
`docs/adr/`'de; hepsi 2026-12-10'da **kabul edildi**, kabuk Electron. Kapsamlı masaüstü geliştirmesi
geçiş planının sırasıyla, KI-066 gerçek Word denemesinden sonra başlar. Adım 7, E3.01–E3.02. Rapor: `docs/RAPOR-ADIM-7.md`.

## 1. Hedef

Word eklentisi ve masaüstü uygulaması, birbirinden kopuk iki yazılım değil, aynı çekirdeği
kullanan iki yüzdür:

```
┌─────────────────────── Ortak çekirdek (TypeScript, platformdan bağımsız) ───────────────────────┐
│ veri modeli · atıf/kaynakça motoru · İSNAD · şahıs/eser otoritesi · katalog arama · doğrulama  │
│ içe/dışa aktarma · eşitleme (prototip) · araştırma fişleri (E5.01) · ortak test takımı          │
└───────────────┬───────────────────────────────────────────────────────┬─────────────────────────┘
                │                                                       │
   Word eklentisi (Office.js)                              Masaüstü uygulaması (kabuk: ADR-0002)
   IndexedDB `derkenar` (değişmez)                         SQLite + FTS5 (ADR-0003)
   Word Online, Windows, Mac                               Windows, macOS, Linux
                │                                                       │
                └──── yerel API 127.0.0.1 (ADR-0005) / dosya paketi ────┘
                         eşitleme: merkez masaüstü (ADR-0004)
```

- Masaüstü kapalı ya da kurulu değilken eklenti bugünkü gibi eksiksiz çalışır.
- Word Online desteği korunur: eklenti kendi IndexedDB'siyle çalışır; masaüstüyle bağlantı
  doğrulanamazsa dosya paketiyle eşitlenir.

## 2. Yeniden kullanılabilirlik çözümlemesi (E3.01)

Ölçüm `npm run check:core` (`scripts/core-boundary.mjs`), 2026-12-10:

| Katman | Satır | Pay | Masaüstünde |
| --- | --- | --- | --- |
| `src/core` + `vefeyat/src/core` | 14.349 | %48,6 | Olduğu gibi kullanılır (prototipte doğrulandı) |
| Eklenti modülleri: platform yüzeyi taşımayan | 2.377 | %8,1 | Çekirdeğe taşınacak (Vefeyât mantık modülleri) |
| Eklenti modülleri: Word API'si doğrudan | 3.591 | %12,2 | Word'e özgü kalır |
| Eklenti arayüzü ve depo (geri kalan) | 9.178 | %31,1 | Arayüz yeniden düzenlenmeden taşınamaz (`pane/core.ts` küresel durumu) |

Çözümleme notları:

- Çekirdek DOM kitaplığı olmadan tip denetiminden geçiyor; sınır ihlali yok. `test/core-boundary.test.ts`
  bunu her `npm test`'te korur.
- Bütün eklenti panel modülleri `pane/core.ts` üzerinden `word.ts`'e geçişli bağlı. Paylaşılabilir
  olan arayüz değil çekirdektir. Masaüstü arayüzü çekirdeği çağıran yeni bir kabuktur; panel
  bileşenlerinin paylaşılması ayrı bir karardır (ADR-0001 "Sonuçlar").
- Yetenek başına durum:

| Yetenek | Yer | Masaüstüne hazır mı |
| --- | --- | --- |
| Bibliyografik veri modeli | `src/core/zotero.ts`, `types.ts` | Evet (uid ve şema sürümü ADR-0004'le eklenir) |
| Atıf ve kaynakça motoru | `src/core/engine.ts`, `docstate.ts` | Evet: çıktı Node, Electron ve Tauri'de aynı (§8) |
| İSNAD biçimlendirme | `src/core/isnad*.ts`, `data/styles/` | Evet |
| Şahıs otoritesi | `src/core/persons.ts`, `vefeyat/src/core` | Evet; Vefeyât mantık modülleri eklenti klasöründe (taşınacak) |
| Eser otoritesi | Yok (E4.05) | Çekirdekte yazılacak |
| Katalog arama | `src/core/builtin.ts` + `pane/builtin.ts` yükleyici | Arama evet; yükleyici `fetch`'e bağlı (veri kaynağı arayüzü) |
| Veri doğrulama | `src/core/isnad.ts` `checkItem`, `citecheck.ts` | Evet |
| İçe/dışa aktarma | `src/core/importers.ts`, `exporters.ts`, `zoteroexport.ts` | Evet |
| Araştırma fişleri | Yok (E5.01) | Kayıt türü `fis` eşitleme zarfında ayrıldı |
| Test altyapısı | vitest, `test/` | Ortak; prototip testleri aynı takımda (`test/prototip/`) |

## 3. Katmanlar ve bağımlılık kuralı

1. **Çekirdek** yalnız ECMAScript ve `crypto.getRandomValues` kullanır. Depo, ağ, saat ve dosya
   gerektiren yetenek bunları parametre ya da arayüz olarak alır.
2. **Platform bağdaştırıcıları**: eklentide IndexedDB, Office.js ve `fetch`; masaüstünde SQLite,
   dosya sistemi ve yerel API.
3. **Arayüz**: eklentide görev bölmesi; masaüstünde pencere. İkisi de çekirdeği çağırır.

## 4. Veri modeli

### 4.1 Kayıt zarfı (iki depoda ve aktarımda aynı)

| Alan | Tür | Açıklama |
| --- | --- | --- |
| `uid` | UUIDv7 | Kalıcı küresel kimlik; zamanla sıralanır, hiç değişmez |
| `kind` | metin | `item` (bugünkü kütüphane kaydı), `collection`, `search`, `person`, `work`, `fis`, `setting` |
| `key` | 8 karakter | Belge ve Zotero uyumu için anahtar; çakışmada değişebilir, eski anahtar takma ad olur |
| `schema` | tamsayı | Kaydı yazan mantıksal şema sürümü (bugün 1) |
| `data` | JSON / null | Kaydın kendisi (`item` için bugünkü `Item`); `null` = mezar taşı |
| `changedAt`, `changedBy` | metin | Bilgi amaçlı; birleştirme kararında kullanılmaz |

### 4.2 Masaüstü SQLite şeması (v1)

| Tablo | İçerik |
| --- | --- |
| `meta` | `schema_version`, `replica_id`, `seq`, geçiş öncesi kopya yolları |
| `records` | Zarf; `seq` yerel değişiklik sırası; `(kind, key)` canlı kayıtlarda benzersiz |
| `search` | FTS5 trigram dizini (içeriksiz; `contentless_delete`) |
| `search_meta` | Çekirdek puanlaması için normalleştirilmiş metin ve sıralama anahtarı |
| `bases` | Her uç için son anlaşılan taban (yalnız merkezde) |
| `cursors` | Her eş için gönderilen/alınan sıra |
| `conflicts` | Çakışmalar: yol, iki değer, seçilen, çözüldü mü |
| `key_aliases` | Eski anahtar → uid |
| `files` | Ek dosyaları (eklentideki `files` deposunun karşılığı; büyük dosyalar ileride dosya sisteminde) |

İleride şahıs, eser, pasaj ve fiş için türe özel sütunlar ve dizinler JSON'dan türetilir; kaynak
gerçek zarftır.

### 4.3 Eklenti tarafı (IndexedDB `derkenar`, değişmez)

- Depolar aynı kalır (`items`, `collections`, `meta`, `searches`, `files`); `DB_VERSION` artmaz.
- Eşitleme açılınca her kayda `uid` alanı eklenir (bir kerelik, bugünkü yazım yoluyla).
- `meta` deposuna: `replica_id`, merkez imleci, yerel sıra, çözülmemiş çakışmalar.
- Taban tutulmaz (ADR-0004: tabanlar merkezde).

### 4.4 Şema sürümleri

- **Fiziksel şema** (SQLite tabloları; IndexedDB depoları) ve **mantıksal şema** (zarfın `schema`
  alanı, `data`'nın biçimi) ayrıdır.
- Fiziksel geçiş: SQLite'ta tek işlem + öncesinde `VACUUM INTO` kopyası; IndexedDB'de bugünkü
  `backupBeforeUpgrade`.
- Mantıksal geçiş: yeni alanlar eklenir, eski alanlar silinmez. Okuyan sürüm bilmediği alanı
  korur. Daha yeni şemayla yazılmış kayıt gelirse eşitleme durur ("uygulamayı güncelleyin").

### 4.5 PDF araştırma merkezi (Adım 9A, E3.06)

- **Belge bilgisi** (`document`): PDF eki başına baskı, cilt, isteğe bağlı eser kimliği ve sayfa
  eşlemesi (`src/core/pagemap.ts`; kullanıcı düzeltmesi PDF etiketinden önce gelir). **İşaret**
  (`annotation`) PDF kullanıcı uzayında dikdörtgenlerle; **fiş** basılı ve fiziksel sayfayı ayrı
  saklar. Şema 3. Özgün PDF'ye yazma yolu yoktur.
- **Süreçler:** metin çıkarma ve tam metin dizini ayrı yardımcı süreçte (`metin.cjs`) ve ayrı
  SQLite dosyasında (`metin-dizini/metin.sqlite`, FTS5 trigram, türetilmiş, yedeğe girmez); veri
  işçisi (kütüphane, atıf motoru) bu dosyayı açmaz. OCR görünmez, kum havuzlu bir pencerede
  (tesseract.js); sonucu yalnız metin işçisine gider.
- **Okuma:** arayüz ekleri `kunye://app/ek/<anahtar>` adresinden HTTP Range ile alır; pdf.js
  `PDFDataRangeTransport` ile 64 KB'lık parçalar okur, en çok 10 sayfa çizili tutulur.
- Ayrıntı ve ölçüm: `docs/RAPOR-ADIM-9A.md`, `docs/BENCHMARKS.md`.

## 5. Eşitleme

Tasarım ve gerekçe: ADR-0004. İstenen başlıkların karşılığı:

| Soru | Çözüm | Kanıt |
| --- | --- | --- |
| Kalıcı kayıt kimlikleri | UUIDv7 `uid`; `key` uyum için korunur, çakışmada takma ad | `esitleme.test.ts` "kalıcı kimlik", "aynı anahtarı taşırsa" |
| Veri şeması sürümleri | Zarfta `schema`; yeni şemada durma; bilinmeyen alan korunur | "daha yeni şemayla", "tanınmayan alanlar" |
| Çakışma yönetimi | Tabana göre alan düzeyinde üç yönlü birleştirme; çakışma kaydı | "aynı alan iki tarafta farklı" |
| Silinen kayıtların eşitlenmesi | Mezar taşı; çöp kutusu ayrı alan; temizlik bütün eşler görünce + 90 gün | "mezar taşı", "çöp kutusu", `sqlite-depo.test.ts` "mezar taşları" |
| Çevrimdışı değişiklikler | Yerel sıra + imleç; biriken değişiklik tek turda | "çevrimdışı birikmiş" |
| Yedekleme | Eşitleme ve geçiş öncesi kopya; dönen yedek; tam yedek (JSON) | `sqlite-depo.test.ts` "dönen yedek" |
| Veri geçişlerinin geri alınması | Geçiş öncesi kopyadan geri yükleme; başarısız geçiş hiçbir şeyi değiştirmez | "başarısız şema geçişi", "eski şemaya geri dönülür" |
| Aynı kaydın iki tarafta değiştirilmesi | Farklı alanlar birleşir; aynı alan sorulur; aynı değer çakışma değildir; tur sırasındaki düzenleme ezilmez | "farklı alanlarındaki", "aynı değere", `uzak-esitleme.ts` `skipped` |
| Word Online desteği | Eklenti kendi deposuyla tam çalışır; masaüstüne yerel API ya da dosya paketiyle bağlanır | "üç kopya ... yıldız düzeninde yakınsar"; KI-066 |

## 6. Güvenli iletişim

ADR-0005. Özet: 127.0.0.1, eşleştirme kodu + HMAC kanıtı, origin'e bağlı kapsamlı jeton, Host
denetimi, yalnız JSON, izinli origin'e CORS, kayıt türü kapsamı, geri alma. Gerçek Chromium'da
yabancı origin'in istekleri tarayıcıda ve sunucuda engellendi
(`desktop/prototip/olcum/sonuc/tarayici-guvenlik.txt`).

## 7. Geçiş planı

Her aşama ayrı, geri alınabilir commit'lerle; her aşamada eklenti masaüstü olmadan çalışır.

| Aşama | İş | Geri alma | Önkoşul |
| --- | --- | --- | --- |
| 0 | Kararların onayı (ADR-0001…0005: 2026-12-10 kabul, Electron); KI-066 denemesi; kullanıcının bilgisayarında açılış ölçümü | — | Onay tamam; KI-066 bekliyor |
| 1 | Çekirdek taşımaları (ADR-0001 madde 4): Vefeyât mantık modülleri, katalog veri kaynağı arayüzü, eşitleme çekirdeği `src/core/sync` | Commit geri alma; davranış değişmez, testler aynı | Onay |
| 2 | Eklentide IndexedDB bağdaştırıcısı (`SyncStore`); `uid` ataması kapalı bayrakla | Bayrak kapalı = bugünkü davranış; `uid` alanı zararsız ek alan | 1 |
| 3 | Masaüstü iskeleti (E3.04): seçilen kabuk, SQLite deposu, tam yedekten **içe aktarma** (bugünkü Künye yedek biçimi) | Masaüstü veri tabanı silinir; eklenti etkilenmez | 2 |
| 4 | Dosya paketiyle eşitleme (Word Online dahil her yerde) | Eşitlemeyi kapatma; ilk eşitleme öncesi iki tarafta kopya | 3 |
| 5 | Yerel API ile canlı eşitleme (KI-066 olumluysa) | Eşleştirmeyi geri alma; dosya paketi yolu kalır | 4, gerçek Word denemesi |
| 6 | Çakışma çözme arayüzü (eklenti ve masaüstü) | — | 4 |

İlk aktarım ayrıntısı:

1. Eklentide tam yedek alınır (bugünkü "Tam yedek"); masaüstü bu dosyayı içe aktarır. IndexedDB
   kaynağı **silinmez**.
2. Eklenti `uid` atar ve yazar; masaüstü aynı `uid`'leri yedekten okur (yedek biçimine `uid`
   eklenir; eski yedeklerde `uid` yoksa masaüstü atar, ilk eşitlemede eklenti anahtar eşleşmesiyle
   kabul eder: aynı `key` + aynı içerik = aynı kayıt).
3. İlk eşitleme turu iki tarafı karşılaştırır; fark yoksa hiçbir şey yazılmaz.
4. Geri dönüş: eşitlemeyi kapatmak yeterlidir; eklentinin verisi hiç taşınmadığı için kayıp
   yoktur. Masaüstü tarafında geçiş öncesi kopya geri yüklenebilir.

Uyumluluk güvenceleri: `DERKENAR:` etiketleri, IndexedDB adı `derkenar`, CustomXML ad alanı ve
eski Vefeyât verisi bu planla değişmez; belgeler `key`'le çalışmayı sürdürür.

## 8. Teknoloji karşılaştırması (E3.02)

Ayrıntı ve karar: ADR-0002. Sonuç dosyaları: `desktop/prototip/olcum/sonuc/kabuk-olcum-*.md`.
İki kabuk aynı ortak arayüz paketini yükler. Paket 300 atıf ve kaynakçayı üretir, 10.000 kayıtta
arama dizini kurar. Çıktı özeti üç ortamda aynıdır (`d26fcc4c`).

## 9. Doğrulanmamış olanlar ve deneme yöntemi

| Konu | Neden önemli | Deneme |
| --- | --- | --- |
| WebView2 (Windows Word) → `http://127.0.0.1` | Canlı eşitleme | Deneme kanalında, eklentiye geçici bir "bağlantı dene" düğmesi; masaüstü prototipi açıkken `merhaba` çağrısı |
| WKWebView (Mac Word) → `http://127.0.0.1` | Karma içerik engeli | Aynı |
| Word Online iframe → `http://127.0.0.1` | Yerel ağ erişimi izninin iframe'e devri | Aynı; Chrome ve Edge'de |
| Windows ve macOS'ta açılış/bellek | Teknoloji kararı | `masaustu-prototip.yml` (GitHub makinesi); kullanıcının bilgisayarında elle |
| Gerçek IndexedDB ile eşitleme süresi | Kullanıcı deneyimi | E3.05'te taklit Word smoke + gerçek Word |

Bu denemeler kullanıcının onayıyla ve deneme kanalında yapılır; kararlı sürüme girmez. KI-066 kılavuzu ve sonuç formu: `docs/KI-066-DENEME.md`.
