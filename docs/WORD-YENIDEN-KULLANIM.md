# Masaüstü bileşenlerinin Word'de yeniden kullanımı

ADR-0007 (2026-12-16) masaüstü geliştirmesini askıya aldı. Bu belge masaüstü için yazılmış kodun
hangisinin Word eklentisinde doğrudan kullanılabileceğini, hangisinin uyarlama isteyeceğini,
hangisinin Word'e taşınamayacağını kaydeder. Ölçüt kodun bağımlılığıdır: `src/core/**` Word'den ve
Node'dan bağımsızdır (sınır `test/core-boundary.test.ts` ile denetlenir); `desktop/**`'taki
`node:fs`, `node:sqlite`, `node:crypto`, Electron ve yerel HTTP bağımlılıkları Word penceresinde
(WebView2, WKWebView, tarayıcı) yoktur.

Bu değerlendirme bağımlılık taramasına dayanır (2026-12-16, `origin/main` 59a86d0). Word'de
kullanım için her modül, bağlandığı iş paketinde ayrıca test edilir ve gerçek Word'de doğrulanır.

## Doğrudan kullanılabilir (platformdan bağımsız çekirdek)

| Modül | Ne yapar | Word'de bugün | Hedef iş paketi |
| --- | --- | --- | --- |
| `src/core/otorite/` (kimlik, tarih, kaynak, ad, sahis, teshis, liste, ad-ara, kart, ek, katalog) | Şahıs otoritesi, kaynaklı bilgi, alfabeler arası ad arama, şahıs kartı verisi | Kullanılıyor (Şahıslarım, şahıs kartı, Vefeyât) | W3.03 |
| `src/core/otorite/eser.ts` | Künye ID: eser → versiyon → baskı → nüsha → pasaj (IFLA LRM) | Kullanılmıyor | W3.04, W4.02 |
| `src/core/otorite/iliski.ts` | Kaynaklı ilmî ilişkiler, kronolojik tutarlılık | Kullanılmıyor (yalnız masaüstü) | W5.04 |
| `src/core/otorite/dizin.ts` | Tembel, dilimli otorite erişimi | Kullanılmıyor | W3.03 (büyük otorite verisinde bellek) |
| `src/core/pagemap.ts` | Fiziksel sayfa ↔ basılı sayfa eşlemesi | Kullanılmıyor | W4.02, W5.03 |
| `src/core/sayfa-kunye.ts` | Web sayfası üstverisinden künye (saf, ağsız) | Kullanılmıyor (Connector) | W3.06 (adres yapıştırarak künye) |
| `src/core/shamela.ts`, `src/core/transcription.ts` | Şâmile kayıtları, transkripsiyonsuz yazım | Kullanılıyor | W3.05, W4.03 |
| `src/core/work-map.ts`, `src/core/citation-suggestions.ts` | Eser kullanım haritası, atıf önerileri | Kullanılıyor (Adım 12) | W2.02, W2.03 |
| `vefeyat/src/core/` | Vefeyât katalog, ad eşleştirme, tarih | Kullanılıyor | W3.03 |

## Uyarlanarak kullanılabilir

| Modül | Engel | Uyarlama |
| --- | --- | --- |
| `desktop/veri/esitleme.ts`, `desktop/veri/uzak-esitleme.ts` | Bağımlılığı yok; ama karşı tarafı masaüstü SQLite | Kayıt düzeyinde birleştirme ve çakışma kuralları, Word'de iki kanal ya da iki cihaz arasındaki kütüphane birleştirmesi için çekirdeğe taşınabilir. Önce kullanım ihtiyacı belirlenmeli |
| `desktop/kutuphane/katla.ts` | Yok (17 satır, saf) | Arapça hareke, tatvil, elif normalleştirmesi; Word içi Arap harfli arama için `src/core`'a taşınabilir (W3.05, W4.03) |
| `desktop/kutuphane/atlas.ts` | `iliskiler.ts` üzerinden masaüstü servisine bağlı | Grafik dolaşma mantığı saftır; Word'de küçük bir "ilişkiler" görünümü gerekirse çekirdeğe ayrılabilir (W5.04) |
| `desktop/kutuphane/tabakat.ts` | Sayfa metnini SQLite tam metin dizininden okur | Aday satır ve doğrulama kuralları saf; Word'de kaynak metni olmadığı için ancak W4.02/W4.03 metin deposu kurulursa |
| `desktop/kutuphane/kart-verisi.ts` | Masaüstü servis tiplerine bağlı | Çekirdekteki `otorite/kart-verisi.ts` zaten Word'de kullanılıyor; masaüstü eki gerekmez |
| OCR ve PDF'ten künye (Tesseract.js, pdf.js) | — | Word'de zaten var (ilk kullanımda yüklenir) |

## Word'e taşınamaz (askıda kalır)

| Bileşen | Neden |
| --- | --- |
| `desktop/veri/sqlite-depo.ts`, `desktop/kutuphane/metin-dizini.ts`, `geri-yukle.ts` | `node:sqlite`, `node:fs` |
| `desktop/kutuphane/servis.ts`, `belge.ts`, `word-esitleme.ts`, `connector.ts`, `kimlik-dizini.ts`, `iliskiler.ts`, `guvenli-indirme.ts`, `pdf-metin.ts` | Masaüstü servisine, dosya sistemine ya da ağ soketlerine bağlı |
| `desktop/yerel-api/` | Yerel HTTP; Word'den erişimi hiç denenmedi (KI-066) |
| `desktop/app/` (Electron arayüzü, PDF okuyucu) | Electron |
| `connector/` (tarayıcı eklentisi) | Ayrı ürün; masaüstüne bağlı alma yolu askıda |

## Word'de dikkat edilecek sınırlar

- Depolama: IndexedDB kotası tarayıcı motoruna göre değişir ve WebView2/WKWebView'de
  ölçülmedi. Fiş, pasaj ve Şâmile metinleri gibi büyük veriler için iş başında ölçüm gerekir.
- Bellek: büyük tezde (700–1.500 sayfa) belge okuması ve otorite verisi aynı pencerede tutulur;
  dilimli yükleme (`dizin.ts` deseni) tercih edilir.
- Word.run sonucu: gerçek Word, bir isteği reddedip hata yakalandığında `Word.run`'ı sonuçsuz
  döndürebiliyor (KI-131). Yeni Word kodu okunan değeri `Word.run` dönüşüne bağlamaz.
