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
| Derleme ve dağıtım | `scripts/` | `build.mjs` (esbuild, manifest, sürüm, şerit parmak izi, kurulum betikleri), `manifest.mjs` (şerit), `ribbon-fit.mjs` (şerit genişlik bütçesi), `icons.mjs`, `smoke.mjs`, `fakeword.mjs` (smoke ve benchmark için ortak sahte Office.js) |
| Performans laboratuvarı | `bench/`, `scripts/bench.mjs`, `src/addin/perf.ts` | Tohumlu yapay derlem (`bench/lib/corpus.ts`), çekirdek motor ölçümü (`bench/core.ts`), taklit Word ölçümü (`bench/fakeword.ts`), gerçek Word deneme belgeleri (`bench/docx.ts`); sonuçlar `bench/results/`. Pencere içi ölçüm kaydı `perf.ts`: her `Word.run`'da `context.sync` süresi ve sayısı, işlem süreleri; Bilgi sekmesinden panoya kopyalanır. Yöntem: `docs/BENCHMARKS.md`, `docs/GERCEK-WORD-OLCUM.md` |

## Veri

- **Kişisel kütüphane:** IndexedDB'de; Zotero veri modeliyle (37 tür, alanlar, roller, ek olarak
  İSNAD rolleri). Günlük ve toplu işlem öncesi geri yükleme noktaları.
- **Belge durumu:** belge ayarlarında (`Office.context.document.settings`) JSON: atıflar
  (kaynak kimlikleri, yer bilgisi), atıf yapılan eserlerin kopyası, son yazılan metinler,
  kaynakça ayarları. Atıflar belgede `DERKENAR:` etiketli içerik denetimleridir.
- **Belge durumu içeriği:** `documentState` atıf yapılan eserlerin yalnız künyesini yazar
  (etiket, koleksiyon, not, ek yok; `src/core/docstate.ts`).
- **Belgedeki kütüphane yedeği (isteğe bağlı, varsayılan kapalı):** bütün kütüphanenin
  sıkıştırılmış kopyası CustomXML bölümünde (ad alanı `LIBRARY_NS`). Kopya `owner`
  (kütüphane kimliği, `meta.libraryId`) ve `deleted` (silme izleri) taşır; içerik değişmediyse
  yeniden yazılmaz. Kendi yedeğiniz sessizce birleşir; başka kütüphanenin yedeği yalnız
  listeden seçilen kayıtlarla eklenir (`restoreFromDocument`, `adoptCopy`). Açma 200 MB ile
  sınırlı (`gunzipLimited`). Belge verisi ve teslim temizliği: `pane/docdata.ts`.
- **Depo güvenliği (`store.ts`):** okuma/yazma hatası `StorageError` olarak yükselir ve yazımı
  durdurur; şema yükseltmesinden önce bütün depolar `derkenar-guvenlik` veri tabanına kopyalanır
  ve Bilgi sekmesinden geri yüklenebilir; çok depolu yazım `writeAll` ile tek işlemde.
  Çevrimiçi kütüphane anahtarı AES-GCM ile mühürlü (`secret.ts`, dışa aktarılamaz anahtar).
- **Arayüz güvenliği:** dış veriden gelen bütün adresler `src/core/safeurl.ts` süzgecinden
  geçer (`h()` URL öznitelikleri dahil); not HTML'i `pane/notehtml.ts` ile yeni bir ağaçta
  kurulur; pencerelerde CSP (`scripts/csp.mjs`, derlemede eklenir, `connect-src` servis
  listesi `docs/VERI-LISANSLARI.md` ile aynı).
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

Sonuç: yazma artımlı, okuma ve biçimleme tam. Biçimlemenin maliyeti atıf sayısıyla karesel
büyür ve değişiklik olmasa da ödenir (taban ölçüm `docs/BENCHMARKS.md`; iş paketleri E2.03 ve
E2.04).

## Yayın kanalları ve aktarım denetimi

- `scripts/build.mjs`: `CHANNEL` (kararli/deneme), `SHARED_DATA` (deneme kanalı yerleşik veriyi
  kararlıdan okur), `RELEASE_VERSION` (etiketten sürüm). `src/addin/channel.ts` derlemede gömülen
  kanalı verir; deneme kanalı `derkenar-deneme` veritabanını kullanır. `release.json` kökte
  yayımlanan etiketi tutar. Politika: `docs/SURUM.md`.
- `src/core/exportloss.ts`: dışa aktarılan metin Künye'nin içe aktarıcısıyla geri okunur, geri
  gelmeyen alan/rol/not/etiket/koleksiyon sayılır (`io.ts` iletisi). `importers.ts`
  `mergeReimport`: kayıplı biçimden yeniden içe aktarmada biçimin taşımadığı bilgi korunur.

## Hedef yapı ve kararlar

- Word eklentisi korunur; Künye Desktop eklendiğinde ikisi ortak çekirdeği kullanır (E3.01).
  `src/core` ve `vefeyat/src/core` Office'e bağımlı olmamalıdır; yeni kod bu kurala uyar.
- Eklenti, masaüstü uygulaması kurulu ya da açık değilken temel işlevlerini sürdürür.
- Yerel veri tabanı (SQLite) ve masaüstü kabuğu (Electron ya da Tauri) E3.02'deki fizibiliteden
  önce seçilmez.
- Katalog büyüklüğü dipnot ekleme yolunu etkilemez: katalog tembel ve parçalı yüklenir;
  milyonlarca kayıt açılışta belleğe alınmaz.
- Vefeyât ile katalog ortak şahıs kimliklerine geçer (E4.04, E4.06).
