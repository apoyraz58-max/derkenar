# Künye mimarisi

Bugünkü yapı (0.3.0-dev) ve hedef yapıya geçişte bilinen kararlar. Kod değiştikçe güncellenir.
Bilinen mimari riskler `docs/KNOWN-ISSUES.md`'de "mimari" etiketiyle durur.

## Çalışma ortamı

- Office eklentisi (Office.js; Word API 1.5 dipnot için). Windows, Mac ve Word Online'da aynı kod.
  VBA yok. Arayüz bir görev penceresi (`taskpane.html`) ve şerit komutlarıdır; komutlar pencereyi
  `taskpane.html?action=…` adresiyle açar.
- Sunucu yok: eklenti, yerleşik veri parçaları ve kurulum betikleri GitHub Pages'ten statik
  olarak sunulur. `main`'e her gönderim CI'da test edilip yayımlanır (`.github/workflows/pages.yml`).
- Derleme: esbuild, ES modülleri ve kod bölme; ağır parçalar (BibTeX/RIS, OCR, pdf.js,
  Vefeyât) ilk kullanımda yüklenir. Hedef ES2018.

## Katmanlar

| Katman | Klasör | Sorumluluk |
| --- | --- | --- |
| Çekirdek (Word'den bağımsız) | `src/core/` | Zotero veri modeli ve CSL dönüşümü (`zotero.ts`), citeproc sarmalayıcı (`engine.ts`), belge durumu ve güncelleme planı (`docstate.ts`), İSNAD denetimi ve kipleri (`isnad*.ts`), içe/dışa aktarma (`importers.ts`, `exporters.ts`, `rdf.ts`, `zoteroexport.ts`), arama dizini (`search.ts`), serbest künye ve el yazısı dipnot tanıma (`freetext.ts`, `handnotes.ts`), yerleşik katalog biçimleri (`builtin.ts`), kütüphane kopyası (`librarycopy.ts`), geri yükleme noktaları (`snapshots.ts`), ad ve transkripsiyon (`names.ts`, `transcription.ts`, `dia.ts`) |
| Word erişimi | `src/addin/word.ts` | Bütün `Word.run` çağrıları: atıf ekleme, okuma, güncelleme yazımı, kaynakça, dipnot tarama, kütüphane kopyasını CustomXML'e yazma |
| Yerel depo | `src/addin/store.ts` | IndexedDB `derkenar` (items, collections, searches, meta) |
| Pencere | `src/addin/pane/` | Sekmeler: Atıf (`cite.ts`), Kütüphane (`library.ts`, `editor.ts`), Belge ve otomatik güncelleme (`document.ts`), Denetim (`check.ts`), Aktar (`io.ts`), Veri bilgisi (`info.ts`), Vefeyât köprüsü (`vefeyat.ts`), yerleşik katalog araması (`builtin.ts`) |
| Vefeyât | `vefeyat/` | Ayrı çekirdek (`vefeyat/src/core`) ve pencere (`vefeyat/src/addin`); Künye penceresinde `#vefeyat-host` gölge DOM'unda tembel yüklenir. `vefeyat/src/addin/host.ts` gömülü çalışmayı bildirir |
| Katalog araçları | `src/catalog/`, `katalog/`, `scripts/builtin.ts` | Toplama, doğrulama, birleştirme (Node/Python); derlemede pencerenin okuyacağı parçalar üretilir |
| Derleme ve dağıtım | `scripts/` | `build.mjs` (esbuild, manifest, sürüm, şerit parmak izi, kurulum betikleri), `manifest.mjs` (şerit), `ribbon-fit.mjs` (şerit genişlik bütçesi), `icons.mjs`, `smoke.mjs` |

## Veri

- **Kişisel kütüphane:** IndexedDB'de; Zotero veri modeliyle (37 tür, alanlar, roller, ek olarak
  İSNAD rolleri). Günlük ve toplu işlem öncesi geri yükleme noktaları.
- **Belge durumu:** belge ayarlarında (`Office.context.document.settings`) JSON: atıflar
  (kaynak kimlikleri, yer bilgisi), atıf yapılan eserlerin kopyası, son yazılan metinler,
  kaynakça ayarları. Atıflar belgede `DERKENAR:` etiketli içerik denetimleridir.
- **Belgedeki kütüphane kopyası:** bütün kütüphanenin sıkıştırılmış kopyası CustomXML
  bölümünde (ad alanı `LIBRARY_NS`), her değişiklikten 4 sn sonra yeniden yazılır. Önbellek
  silinince kütüphane buradan geri gelir. Mahremiyet sorunu: KNOWN-ISSUES KI-003.
- **Yerleşik katalog:** DİA tek dosya; makale ve kitap katalogları sözcüklerin ilk üç harfine
  göre dizin parçaları (`t/<abc>.json`) ve 250'şer kayıtlık kayıt parçaları (`r/<n>.json`).
  Pencere yalnız aranan sözcüğün parçalarını indirir ve oturum boyunca saklar.

## Otomatik güncelleme akışı (bugün)

1. İzleyici (`document.ts`) belge değişince ya da aralıkla çalışır; aralık son okuma süresine
   göre uzar (1,5–8 sn).
2. `word.refreshDocument` belgedeki bütün atıf denetimlerini okur (2–3 gidiş-dönüş).
3. `docstate.planRefresh` bütün atıfları citeproc ile yeniden biçimler, yalnız değişen metinleri
   ve gerekirse kaynakçayı yazılacaklar listesine koyar; elle değiştirilmiş atıfları korur.
4. Yalnız değişenler Word'e yazılır.

Sonuç: yazma artımlı, okuma ve biçimleme tam. 5.000–20.000 atıfta bu yapı ölçülmedi; hedefler ve
ölçüm planı `docs/BENCHMARKS.md`, iş paketleri E2.03 ve E2.04.

## Hedef yapı ve kararlar

- Word eklentisi korunur; Künye Desktop eklendiğinde ikisi ortak çekirdeği kullanır (E3.01).
  `src/core` ve `vefeyat/src/core` Office'e bağımlı olmamalıdır; yeni kod bu kurala uyar.
- Eklenti, masaüstü uygulaması kurulu ya da açık değilken temel işlevlerini sürdürür.
- Yerel veri tabanı (SQLite) ve masaüstü kabuğu (Electron ya da Tauri) E3.02'deki fizibiliteden
  önce seçilmez.
- Katalog büyüklüğü dipnot ekleme yolunu etkilemez: katalog tembel ve parçalı yüklenir;
  milyonlarca kayıt açılışta belleğe alınmaz.
- Vefeyât ile katalog ortak şahıs kimliklerine geçer (E4.04, E4.06).
