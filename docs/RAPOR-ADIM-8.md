# Adım 8 raporu — Künye Masaüstü ilk sürümü

- **Tarih:** 2026-12-10
- **Dal:** `claude/adim-8-kunye-desktop` (origin/main 28b3803 üzerinde). Kullanıcı onayıyla
  2026-12-10'da main'e birleştirildi (f7909d8); kurulum paketi yalnız CI yapıtıdır, imzasızdır.
- **İş paketleri:** E3.03 yerel veri tabanı katmanı, E3.04 Künye Masaüstü, E3.05 Word eşitlemesi
  (dosya paketi bölümü). Statüler `docs/PROGRESS.md`'de.
- **Kapsam dışı:** tahkik, argüman, yapay zekâ modülleri; PDF işaretleme ve tam metin (E3.06).
- **Kabul kriterleri:** `docs/ACCEPTANCE.md` AC-E3.04-1…11, AC-E3.05-1…3.

## Ne yapıldı

| Teslim | Yer |
| --- | --- |
| Veri katmanı üretim konumunda, şema 2 (liste dizinleri) ve geçişi | `desktop/veri/` |
| Kütüphane servisi (liste, arama, kaynak, koleksiyon, etiket, kayıtlı arama, mükerrer, aktarım, yedek, ek, önizleme) | `desktop/kutuphane/servis.ts` |
| Katalog servisi (DİA paketli, makale/kitap parçalı ve önbellekli, Vefeyât) | `desktop/kutuphane/katalog.ts`, `src/core/sharded.ts` |
| Word eşitlemesi (dosya paketi, üç yollu, çakışma kaydı) | `desktop/kutuphane/word-esitleme.ts` |
| Electron uygulaması: ana süreç, işçi süreç, preload, sandbox'lı arayüz | `desktop/app/src/` |
| Windows kurulum paketi (NSIS) ve kurulum denemesi | `desktop/app/package.json`, `desktop/app/test/kurulum-sina.mjs`, `.github/workflows/masaustu-uygulama.yml` |
| Dağıtım, imza ve güvenli kurulum raporu | `docs/MASAUSTU-DAGITIM.md` |

Eklentinin davranışı değişmedi: parçalı katalog araması `src/addin/pane/builtin.ts`'ten
`src/core/sharded.ts`'e taşındı (aynı kod, yükleyici dışarıdan verilir), eklenti onu kullanıyor.

Ekran görüntüsü (Linux kabı, uçtan uca denemenin sonu, yapay veri):

![Künye Masaüstü](img/kunye-masaustu.png)

## Mimari özet

- **Üç süreç.** Ana süreç pencere, menü, dosya pencereleri, geri yükleme ve güncellemeyi yönetir.
  İşçi süreç (`utilityProcess`) veri tabanını, kataloğu ve Word eşitlemesini taşır; ağır iş
  arayüzü kilitlemez. Arayüz sandbox'ta, Node erişimsiz, sıkı CSP ile çalışır; ana sürece yalnız
  izin listesindeki yöntemlerle ulaşır, istek Künye'nin kendi sayfasından gelmiyorsa reddedilir.
- **Tembel yükleme.** Açılışta yalnız sayılar, koleksiyon ağacı ve etiketler gelir. Liste 200
  satırlık sayfalarla ve sanal kaydırmayla dolar. Sıralama `item_meta` dizinleri üzerinden yapılır,
  arama FTS5 trigram dizini ve çekirdek puanlamasıyla.
- **Word eşitlemesi.** Eklentiye değişiklik gerekmeden dosya paketiyle çalışır. Word'ün tam
  yedeği son ortak tabana göre üç yollu birleştirilir. İki tarafta değişen alan çakışma olarak iki
  değeriyle saklanır ve sorulur. Word'e verilen pakette yalnız tabandan farklı kayıtlar bulunur;
  eklentinin içe aktarma kuralı Word'de sonradan yapılan düzenlemeyi korur. Canlı eşitleme (yerel
  API) KI-066 denemesine bağlı.

## Doğrulama

| Deneme | Ortam | Sonuç |
| --- | --- | --- |
| `npm test` (çekirdek, eklenti, masaüstü servisleri) | Linux kabı, CI | 972/972 (yerel); CI `test` iş akışı başarılı |
| Masaüstü servis testleri (`test/masaustu/`) | Linux kabı | 32/32 (kütüphane 17, katalog 5, Word eşitlemesi 7, güncelleme 3) |
| Uçtan uca (`desktop/app/test/uctan-uca.mjs`, 27 denetim) | Linux kabı (Xvfb), CI Linux, CI Windows, CI macOS (paketlenmemiş) | 27/27: Linux kabı, CI Linux ve CI Windows (çalıştırma 48652779141). CI macOS: önceki çalıştırmada (48651042508) o günkü 26 denetimin hepsi geçti |
| Kurulum, güncelleme (0.1.0 → 0.1.1), kaldırma, yeniden kurma | CI Windows (`windows-latest`) | 9/9 (48652779141): sessiz kurulum 36 sn, kısayol, kaldırıcı; ilk açılış 652 ms ve taşıma; 0.1.0 → 0.1.1 güncellemede sürüm yenilendi, 3 kaynak yerinde; kaldırmada program silindi, `%APPDATA%\Künye\kutuphane` kaldı; yeniden kurulumda 3 kaynak. İlk çalıştırmada (48651042508) betik kaldırıcıyı yanlış adla (`Uninstall Künye.exe`; doğrusu `Uninstall Kunye.exe`) aradığı için iki denetim kalmıştı; betik düzeltildi, uygulama değişmedi |
| Paketli uygulamada uçtan uca | CI Windows | 27/27 (kurulu `Kunye.exe` ile) |
| Tip denetimi (`desktop/tsconfig.json`, `desktop/app/tsconfig.json`) | Linux kabı, CI | Temiz |
| `npm audit --omit=dev` (masaüstü uygulaması) | CI | 0 uyarı (paketleme aracında 12 uyarı, KI-075) |

**Yapılmayanlar:** kullanıcının bilgisayarında kurulum; gerçek Word ile dosya paketi eşitlemesi
(eklentinin içe aktarma kuralı testte birebir kopyalanarak sınandı, Word'de değil); macOS ve Linux
paket kurulumu; imza.

## Ölçümler

`docs/BENCHMARKS.md` "Künye Masaüstü". Linux kabında, 100.000 yapay kaynakla: ilk liste sayfası
105 ms, sonraki sayfa 1–2 ms, sıralama değişimi 68 ms, arama 83–173 ms; açılıştan ilk sayfaya
416 ms (boş kütüphane 242 ms). Windows'ta ve kullanıcının bilgisayarında ölçülmedi.

## Kabul kriterleri ve kullanıcının ölçütleri

| Ölçüt | Durum |
| --- | --- |
| Mevcut kütüphanelerin güvenli taşınması | Eklenti yedeğinden taşıma, sayı doğrulaması, taşıma öncesi kopya (uçtan uca) |
| Zotero aktarımının çalışması | RDF, CSL JSON, BibTeX, RIS içe; RDF ve diğer biçimler dışa (test + uçtan uca). RDF'te anahtarlar yenilenir (KI-077) |
| Word eşitlemesinde veri kaybı olmaması | Üç yollu birleştirme, çakışmada iki değer, alıştan önce yedek (7 test + uçtan uca). Gerçek Word'de denenmedi |
| Masaüstü kapalıyken Word'ün çalışması | Eklentide masaüstüne bağımlılık yok; eklentide bu adımda yalnız parçalı katalog kodunun yeri ve iki içe aktarma yolu değişti (smoke CI'da) |
| Çevrimdışı kaynak yönetimi | Uçtan uca denemede arayüzden ağa hiç istek çıkmıyor; DİA, Vefeyât, önizleme paketli |
| Kurulum, kaldırma, güncelleme, geri yükleme testleri | Geri yükleme uçtan uca; kurulum/güncelleme/kaldırma CI Windows'ta (yukarıdaki tablo) |

## Açık konular

- KI-073 imza yok (kararlı sürüm ölçütü; sertifika kararı kullanıcıda).
- KI-074 yalnız Windows sanal makinesinde doğrulandı; macOS ve Linux desteklenmiş sayılmaz.
- KI-075…080: paketleme aracı uyarıları, ilk Word eşitlemesinde çok çakışma, RDF anahtarları,
  deneme kancaları, not biçimi, mükerrer taraması süresi.
- Kullanıcının denemesi için: CI yapıtı `kunye-masaustu-windows-x64-imzasiz` (imzasız; SmartScreen
  uyarısı beklenir).
