# Adım 9A raporu — PDF araştırma merkezi (test ve performans)

- **Tarih:** 2026-12-11
- **Dal:** `claude/adim-9a-pdf` (origin/main 5883605 üzerinde). 2026-12-11'de kullanıcı onayıyla
  `main`'e birleştirildi (c4ee02c). Sonraki düzeltmeler ve kapanış: `docs/RAPOR-ADIM-9.md`
- **İş paketi:** E3.06 PDF araştırma merkezi. 9B (Künye Connector, E3.07) ayrı dalda ve ayrı
  raporda (`docs/RAPOR-ADIM-9B.md`); iki paket birbirinden bağımsız birleştirilebilir.
- **Kabul kriterleri:** `docs/ACCEPTANCE.md` AC-E3.06-1…14.
- **Sınanan ortam:** Linux kabı (4 çekirdek Xeon 2,1 GHz, Node 22.23, Electron 45.7.0, Xvfb,
  yazılım çizimi). GitHub CI'da (run 48845974613) Linux, Windows (paketlenmemiş ve kurulu uygulama) ve macOS'ta uçtan uca geçti; taranmış sayfa görüntüleri sabit dosyadır (`desktop/app/test/ornek/`), çünkü her koşuda sistem yazı tipiyle çizilince Windows'ta OCR girdisi farklılaşıyordu. **Kullanıcının
  bilgisayarında ve gerçek taranmış kitaplarla denenmedi.**

## Ne yapıldı

| Teslim | Yer |
| --- | --- |
| Basılı sayfa ↔ fiziksel sayfa eşlemesi (çekirdek, platformdan bağımsız) | `src/core/pagemap.ts` |
| Belge (baskı, cilt, eser, sayfa eşlemesi), işaret, fiş, eser veri modeli; taşınabilir işaret dosyası | `desktop/kutuphane/belge.ts`, şema 3 (`desktop/veri/sqlite-depo.ts`) |
| Metin işçisi: ayrı süreçte pdf.js ile sayfa sayfa metin çıkarma, FTS5 trigram tam metin dizini (ayrı veri tabanı) | `desktop/app/src/metin/metin.ts`, `desktop/kutuphane/pdf-metin.ts`, `desktop/kutuphane/metin-dizini.ts` |
| Arapça duyarlı katlama (harekesiz, elif biçimleri, ى/ي, ة/ه) | `desktop/kutuphane/katla.ts` |
| `kunye://app` iç adresi; ekler HTTP Range ile parça parça | `desktop/app/src/ana/protokol.ts` |
| PDF okuyucu: sekmeler, yan yana iki bölme, küçük resimler, içindekiler, işaretler listesi, arama; renkli işaret, alt çizgi, metne/sayfaya bağlı açıklama, yer imi; seçimden fiş ve atıf önizlemesi; basılı sayfa düzeltmesi, cilt ve eser; işaretlerin dışa/içe aktarımı | `desktop/app/src/arayuz/okuyucu.ts` |
| Kaynaklar arası tam metin araması ve fiş listesi | `desktop/app/src/arayuz/arastirma.ts` |
| İsteğe bağlı OCR (görünmez, kum havuzlu pencere; tur, ara, eng dil verisi uygulamayla gelir) | `desktop/app/src/ocr/`, `desktop/app/src/ana/main.ts` |

### Mimari kurallar ve nasıl sağlandıkları

- **Özgün PDF değişmez.** PDF'ye hiçbir yazma yolu yok; işaretler veri tabanında ayrı kayıt
  (`annotation`), PDF kullanıcı uzayında dikdörtgen. Uçtan uca denemede işlem öncesi ve sonrası
  SHA-256 aynı (büyük PDF ve taranmış PDF).
- **Taşınabilir işaretler.** `kunye-isaretler` v1 JSON: belge bilgisi (sayfa eşlemesi, cilt,
  özgün dosyanın SHA-256'sı), işaretler, fişler. Başka bir PDF'ye özeti tutmadan alınmaz
  (kullanıcı açıkça zorlamadıkça).
- **Büyük PDF belleğe tümüyle alınmaz.** Okuyucu ve OCR penceresi PDF'yi `PDFDataRangeTransport`
  ile 64 KB'lık Range istekleriyle okur; metin işçisi dosyayı yoldan parça parça okur. Okuyucuda
  en fazla 10 sayfa çizili tutulur, uzaklaşan sayfanın tuvali bırakılır.
- **OCR, metin çıkarma ve dizin atıf motorundan ayrı.** Metin çıkarma ve dizin ayrı yardımcı
  süreçte ve ayrı SQLite dosyasında (`<kullanıcı verisi>/metin-dizini/metin.sqlite`); veri işçisi
  (atıf motoru, kütüphane) o dosyayı açmaz. OCR ayrı pencerede; sonucu yalnız metin işçisine gider.
  Dizin türetilmiş veridir: silinirse PDF'lerden yeniden kurulur, yedeğe girmez.
- **Fiziksel sayfa ≠ basılı sayfa.** Eşleme PDF'nin kendi sayfa etiketlerinden kurulur; kullanıcı
  düzeltmesi önceliklidir ve PDF etiketiyle ezilmez. Numarasız sayfaya numara uydurulmaz; fiş
  basılı ve fiziksel sayfayı ayrı saklar, atıfta basılı sayfa kullanılır.
- **Eser ve baskı.** PDF eki bir kaynak kaydına (baskı) aittir; cilt numarası ve isteğe bağlı eser
  kimliği belge bilgisinde. Çok ciltli eserde her cilt aynı kaynağa ayrı PDF eki olarak eklenir.

## Testler

| Katman | Dosya | Sonuç |
| --- | --- | --- |
| Birim: sayfa eşlemesi | `test/pagemap.test.ts` | 7/7 |
| Birim: belge, işaret, fiş, eser, taşınabilir dosya | `test/masaustu/belge.test.ts` | 9/9 |
| Birim: metin çıkarma, dizin, Arapça arama, OCR kuralları, iptal | `test/masaustu/metin.test.ts` | 6/6 |
| Birim: `kunye://` Range ve yol güvenliği | `test/masaustu/protokol.test.ts` | 3/3 |
| Regresyon: bütün masaüstü testleri | `test/masaustu`, `test/prototip` | geçti |
| Uçtan uca (gerçek Electron, Playwright) | `desktop/app/test/pdf-uctan-uca.mjs` | **38/38** (Linux kabı, art arda iki çalıştırmada aynı) |
| Uçtan uca regresyon (Adım 8) | `desktop/app/test/uctan-uca.mjs` | 27/27 |
| Tip denetimi | `npm run typecheck`, `desktop/app` tsc | temiz |

Uçtan uca denemenin denetimleri: PDF'nin parça parça okunması; yalnız görünen sayfaların
çizilmesi; basılı/fiziksel sayfa göstergesi ve iki yönlü sayfaya gitme; içindekiler; seçimden
renkli işaret, alt çizgi, metne bağlı açıklama, sayfa notu, yer imi; seçimden fiş ve İSNAD atıf
önizlemesi (basılı sayfayla; "a.g.e." ve ölüm tarihi yok); PDF içinde arama ve sayfada vurgulama;
basılı sayfa düzeltmesi; işaretlerin dışa aktarımı, silinen işaretin dosyadan geri alınması,
başka PDF'ye özet denetimi; iki PDF yan yana; kaynaklar arası tam metin araması (şapkasız
yazımla); fiş listesi; taranmış belgede metinsiz sayfa tespiti, OCR, Türkçe ve Arapça OCR
metninin aranması; PDF'lerin değişmediği; arayüzden ağa istek olmadığı; konsolda hata olmadığı.

Bütün PDF'ler yapaydır (`test/masaustu/yapay-pdf.ts`; taranmış sayfalar Chromium tuvalinde
çizilen JPEG'ler). Kullanıcı verisi kullanılmadı.

## Performans

Yöntem ve komutlar `docs/BENCHMARKS.md` "PDF araştırma merkezi (Adım 9A)". Bu kapta ölçüldü;
Windows'ta ve kullanıcının bilgisayarında **ölçülmedi**.

| Ölçüm | Sonuç |
| --- | --- |
| Metin çıkarma + dizinleme (yapay kitap, sayfa başına 40 satır) | 300 s: 0,87 sn · 1.000 s: 2,6 sn · 3.000 s: 7,4 sn (≈400 sayfa/sn) |
| Dizinleme sırasında en yüksek RSS artışı | iki ölçümde 3.000 sayfa için +3,6 MB ve +40 MB, 1.000 sayfa için +17 MB; çöp toplamaya bağlı dalgalanıyor, sayfa sayısıyla doğrusal büyümüyor (ilk PDF'de pdf.js ısınması +45–48 MB) |
| 3.000 sayfalık PDF'yi açma (10,3 MB) | 41 ms; okunan 227 KB; 1., 1500. ve 3000. sayfanın metni okunduktan sonra 355 KB (dosyanın %3,4'ü) |
| Okuyucuda 800 sayfalık PDF'yi açma (2,2 MB) | 186–228 ms; okunan 180 KB (3 istek) |
| Okuyucuda 60 sayfa kaydırma | çizili sayfa ≤10; arayüz süreci 261 → 316 MB, GPU 157 MB, yardımcı süreçler 404 MB (Linux, paylaşılan bellek çift sayılır) |
| Tam metin araması, 4.300 sayfa, en kötü durum (her sayfa eşleşiyor) | ortanca 88 ms, p95 169 ms; tek PDF içinde ortanca 133 ms, p95 198 ms |
| Seyrek sorgu ("fiziksel sayfa 2999") | 3,9 ms |
| OCR, 2 taranmış sayfa (A4, 150 dpi görüntü) | 2,8 sn (dil verisi yükleme dahil) |

İlk ölçümde en kötü durum araması ortanca 675 ms idi. Neden: her eşleşen sayfanın metni yeniden
katlanıyordu. Çözüm: 3 harf ve üstü sözcüklerde trigram eşleşmesi zaten tam alt dize olduğundan
doğrulama kaldırıldı, sayımlar dizinden alındı, metin yalnız gösterilen sonuçlar için okunup
sözcükleri gerektikçe katlandı. Sonuç: 88 ms. Kısa sözcüklü sorgularda doğrulama 1.000 adayla
sınırlı; aşılırsa toplam "en az" diye bildirilir.

Ayrıca bulunan: yapay PDF üreticisinin düz ve dağınık sayfa ağacı pdf.js'e bütün dosyayı
okutuyordu (ölçüm hatası). Üretici, gerçek PDF yazıcıları gibi dengeli ve bir arada duran
ağaç kuracak şekilde düzeltildi. **Not:** Gerçek bir PDF'nin sayfa ağacı kötü kurulmuşsa pdf.js
açılışta dosyanın büyük kısmını okuyabilir (KI-088).

## Güvenlik ve veri bütünlüğü

- Arayüz yine sandbox'ta; CSP'ye yalnız `connect-src 'self'` ve `worker-src 'self'` eklendi (aynı
  iç adres). OCR penceresi ayrı, kum havuzlu, yalnız iş ve sonuç yolu açık; `wasm-unsafe-eval`
  yalnız o pencerenin CSP'sinde. Pencere kütüphane çağrısı yapamaz (`trusted()` yalnız ana
  arayüzü kabul eder).
- `kunye://app/ek/<anahtar>`: anahtar düzenli ifadeyle denetlenir, yol ek klasörüyle sınırlı,
  yalnız GET/HEAD, `..` ve ters bölü reddedilir; `veri/` dışarı verilmez (birim test).
- İçe aktarılan işaret dosyası 50 MB ile sınırlı, biçim ve özet denetimli; geçersiz alanlar
  atılır.
- Silinen ek: belge ve işaretler temizlenir, fişler korunur (bağları kaldırılır), dizinden çıkar.

## Kalan sorunlar

KI-081…088 (`docs/KNOWN-ISSUES.md`). Özetle: çekirdeğin `fold`'u Arapça harekeyi boşluğa
çeviriyor (eklenti aramasında; tam metinde ayrı katlama var); Künye yedeği (JSON) işaret ve
fişleri taşımıyor (tam yedek taşıyor); OCR yalnız yapay sayfalarla denendi, Arapça sözcük
aralarını yer yer düşürüyor; arama vurgusu metin parçası düzeyinde; sayfa numarası düzeltmesi
önek desteklemiyordu (sonradan giderildi, `docs/RAPOR-ADIM-9.md`); parola korumalı ve döndürülmüş PDF denenmedi; kötü sayfa ağacında açılış
dosyanın büyük kısmını okuyabilir.

## Bağımsız denetim için

```bash
npm ci
npx vitest run test/pagemap.test.ts test/masaustu
cd desktop/app && npm ci && node derle.mjs
node test/pdf-uctan-uca.mjs --ekran pdf.png     # Linux'ta Xvfb kendiliğinden açılır
node --expose-gc test/pdf-olcum.mjs              # ölçüm
```
