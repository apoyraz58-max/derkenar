# ADR-0001 — Ortak çekirdek ve platform sınırı

- **Statü:** Kabul edildi (2026-12-10, kullanıcı onayı). İlk öneri: 2026-12-10
- **İş paketi:** E3.01
- **Kanıt:** `scripts/core-boundary.mjs`, `test/core-boundary.test.ts`, `docs/MASAUSTU-MIMARI.md` §2

## Bağlam

Word eklentisi ile masaüstü uygulaması iki ayrı yazılım olmamalı: veri modeli, atıf motoru, İSNAD
biçimlendirme, şahıs ve eser otoritesi, katalog arama, doğrulama, içe/dışa aktarma ve testler
ortak kullanılmalı. Bunun için önce bugünkü kodun ne kadarının Word'den bağımsız olduğu ölçüldü.

## Ölçüm (2026-12-10, `npm run check:core`)

| Katman | Satır | Pay |
| --- | --- | --- |
| Ortak çekirdek (`src/core`, `vefeyat/src/core`) | 14.349 | %48,6 |
| Eklenti katmanı (`src/addin`, `vefeyat/src/addin`) | 15.146 | %51,4 |
| — platform yüzeyi taşımayan eklenti modülleri | 2.377 | %8,1 |
| — Word API'sini doğrudan kullanan modüller | 3.591 | %12,2 |

- `src/core` DOM kitaplığı olmadan (`lib: ES2022`) tip denetiminden geçiyor: Office.js, DOM,
  IndexedDB ve eklenti kodu kullanmıyor. Çekirdek sınırı ihlali: 0.
- Prototip masaüstü uygulaması (Electron ana süreci ve web görünümü, Tauri web görünümü) çekirdeği
  **değiştirmeden** içe aktarıyor: atıf motoru, İSNAD stili ve arama aynı paketten çalışıyor; 300
  atıf ve kaynakçanın çıktı özeti Node, Electron ve Tauri'de aynı (`d26fcc4c`, ADR-0002).
- Eklenti modüllerinin hepsi `pane/core.ts` üzerinden birbirine ve dolaylı olarak `word.ts`'e
  bağlı. Arayüz kodu bugünkü hâliyle masaüstüne taşınamaz; taşınacak olan çekirdektir.
- Vefeyât'ın eklenti klasöründeki saf mantık modülleri (`logic`, `inventory`, `bulk`, `health`,
  `persons`, `prefs`, `submit`, `wikidata-live`; 2.377 satırın çoğu) platform yüzeyi taşımıyor:
  masaüstüne taşınacak ilk adaylar.

## Karar (önerilen)

1. **Yeniden yazım yok.** Masaüstü uygulaması `src/core` ve `vefeyat/src/core`'u olduğu gibi
   kullanır. Ortak çekirdek ayrı bir npm paketine şimdi bölünmez; aynı depoda göreli içe aktarma
   yeterli (tek sürüm, tek test takımı). Paket bölme ancak ikinci bir depo gerekirse.
2. **Sınır derlemede korunur.** `test/core-boundary.test.ts` her `npm test`'te çekirdeğin Office,
   DOM, IndexedDB, tarayıcı depolaması ve eklenti kodu kullanmadığını denetler. Ağ (`fetch`)
   çekirdekte yalnız bugünkü dış kaynak sorgularında (DOI, ISBN) serbesttir.
3. **Platform bağımlılıkları arayüzle verilir.** Çekirdeğe yeni eklenen her yetenek depoyu,
   ağı ve saati parametre olarak alır (eşitleme çekirdeği buna örnek: `crypto.getRandomValues`
   dışında platform kullanmaz).
4. **Taşınacak modüller adım adım.** Onaydan sonra, davranış değiştirmeden ve her biri ayrı
   commit'te:
   - Vefeyât'ın saf mantık modülleri `vefeyat/src/core`'a.
   - `pane/builtin.ts`'teki katalog yükleme, bir "veri kaynağı" arayüzüyle çekirdeğe. Eklenti
     `fetch` ile, masaüstü dosya ya da SQLite ile okur.
   - `src/addin/store.ts`, `SyncStore` arayüzünü uygulayan bir IndexedDB bağdaştırıcısına
     dönüştürülür; mevcut şema ve veritabanı adı (`derkenar`) korunur.
   - Eşitleme çekirdeği (`desktop/prototip/veri/esitleme.ts`) `src/core/sync`'e.

## Bu adımda çekirdekte yapılan tek değişiklik

`src/core/search.ts`: puanlama `scoreWords`, arama metni `searchEntry` ve sıralama anahtarı
`sortKey`/`compareSortKeys` dışa açıldı. SearchIndex aynı işlevleri kullanıyor; davranış
değişmedi (çekirdek testleri geçiyor). Masaüstü veri tabanı aynı puanlamayı kullanarak çekirdekle
birebir aynı arama sırasını veriyor (ADR-0003). Kopya kod yok.

## Sonuçlar

- Yeni bir masaüstü özelliği, çekirdeğe yazılırsa eklentide de çalışır; eklentiye özgü kalması
  gereken yalnız Word işlemleri ve arayüz yerleşimidir.
- Arayüz paylaşımı (eklenti paneli ile masaüstü penceresinin ortak bileşenleri) bu kararın
  kapsamında değildir: `pane/` modüllerinin `pane/core.ts` küresel durumundan ayrılması ayrı bir
  iş paketidir (E3.04 öncesi değerlendirilecek).
