# ADR-0003 — Yerel veri tabanı: SQLite + FTS5

- **Statü:** Kabul edildi (2026-12-10, kullanıcı onayı). İlk öneri: 2026-12-10
- **İş paketi:** E3.02 (fizibilite), E3.03 (uygulama, onaydan sonra)
- **Kanıt:** `desktop/prototip/veri/sqlite-depo.ts`, `test/prototip/sqlite-depo.test.ts` (10 test),
  `desktop/prototip/olcum/sonuc/veri-olcum.md`, `docs/BENCHMARKS.md` "Masaüstü prototipi"

## Bağlam

Masaüstü uygulaması on binlerce kişisel kayıt, ileride şahıs, eser, pasaj ve fiş kayıtları ile
yerleşik kataloğun büyük bölümünü tutacak. Arama, eklentideki aramayla aynı sonucu vermeli
(Türkçe İ/ı, Arapça transkripsiyon işaretleri) ve hızlı olmalı. Word eklentisinin IndexedDB'si
yerinde kalır (ADR-0004).

## Seçenekler

1. SQLite + FTS5 (`unicode61 remove_diacritics 2` ya da `trigram` dizinleyici)
2. Bellek içi çekirdek dizini (bugünkü `SearchIndex`) + JSON dosyası
3. Gömülü belge veri tabanları (LevelDB, IndexedDB'nin masaüstü karşılıkları): tam metin araması
   ve işlem (transaction) desteği zayıf, şema geçişi ve yedekleme araçları yok; elendi.

## Ölçüm (Linux, Node 22 `node:sqlite` SQLite 3.53; sentetik ilahiyat kütüphanesi)

Arama sorguları: 10 önek sorgusu ve 2 iç-dizgi sorgusu ("turidi", "tazan"); her biri 15 kez.

| Kayıt | Yöntem | Yazma | Dosya | Arama p50 / p95 | Çekirdekle aynı ilk 20 | Çekirdeğin sonuçlarını bulma |
| --- | --- | --- | --- | --- | --- | --- |
| 10.000 | FTS5 trigram | 546 ms | 14,2 MB | 1,7 / 8,9 ms | 12/12 | %100 |
| 10.000 | FTS5 unicode61 | 504 ms | 9,0 MB | 1,4 / 8,7 ms | 10/12 | %82,6 |
| 10.000 | Çekirdek (bellek) | 212 ms dizin | — | 5,0 / 11,7 ms | taban | taban |
| 50.000 | FTS5 trigram | 2,9 sn | 67 MB | 9,4 / 62,8 ms | 12/12 | %100 |
| 50.000 | Çekirdek (bellek) | 0,7 sn dizin | — | 29,2 / 99,5 ms | taban | taban |
| 200.000 | FTS5 trigram | 16,4 sn | 267 MB | 71,7 / 349 ms | 12/12 | %100 |
| 200.000 | Çekirdek (bellek) | 3,6 sn dizin | — | 121,8 / 430 ms | taban | taban |

- `unicode61` yalnız sözcük başı eşleştirir; çekirdek sözcük içini de eşleştirir ("turidi" →
  "Mâtürîdî"). Bu yüzden `unicode61` sonuçların %17,4'ünü kaçırıyor: eklentiyle tutarsız.
- İlk denemede FTS5 adayları JSON çözülüp çekirdek dizinine verildi; aday sınırı (5.000) yüzünden
  200.000 kayıtta sonuçların ancak %36'sı bulunuyordu. Çözüm: çekirdeğin puanlaması (`scoreWords`)
  veri tabanındaki normalleştirilmiş sütunlarda çalıştırılır, yalnız ilk 20 kaydın verisi okunur.
  Sınır kalktı, eşlik %100 oldu.
- p95'i belirleyen, binlerce kayıtta geçen yaygın sözcükler ("usul", "tefsir"). 200.000 kayıtta
  349 ms ≈100 ms hedefinin üstünde (KI-071).
- Soğuk açılış + ilk arama: 10.000 kayıtta 5 ms, 200.000 kayıtta 175 ms. Eklentideki bellek içi
  dizin aynı kütüphanede açılışta 0,2–3,6 sn dizin kuruyor.

## Karar (önerilen)

1. **SQLite**, tek dosya, WAL kipi. Electron'da `node:sqlite` (Electron 45'te Node 24.23, SQLite
   3.54, FTS5 açık; prototipte doğrulandı); Tauri seçilirse `rusqlite` (bundled, FTS5 açık;
   prototipte doğrulandı).
2. **Kişisel kütüphane için FTS5 `trigram`** + çekirdek puanlaması. Üç harften kısa sözcükte tam
   tarama (normalleştirilmiş sütunda, JSON çözmeden). Dosya `unicode61`'e göre ≈%50 büyük;
   eklentiyle aynı sonuç için gerekli.
3. **Yerleşik katalog** (milyonlarca kayıt) ayrı bir veri tabanı dosyasında, salt okunur;
   dizinleyici seçimi katalog boyutuyla ayrıca ölçülecek (E4.02). Katalog toplama oturumunun
   alanına dokunulmadı.
4. **Kayıt düzeni:** ADR-0004 zarfı (`uid`, `kind`, `key`, `schema`, JSON `data`, mezar taşı,
   değişiklik sırası). Kayıt türüne özel tablolar (şahıs, eser, pasaj, fiş) gerektiğinde JSON
   verisinden üretilmiş sütun ve dizinlerle eklenir; kaynak gerçek her zaman zarftır.
5. **Şema geçişi:** her geçiş tek işlemde (SQLite'ta DDL işleme dahildir); öncesinde
   `VACUUM INTO` ile tam kopya. Başarısız geçiş veri tabanını değiştirmez (test). Geri dönüş
   kopyadan geri yüklemedir, aşağı geçiş betikleri yazılmaz (test: v2 → v1).
6. **Yedekleme:** dönen yedek (`VACUUM INTO`, en yeni N kopya), eşitleme öncesi zorunlu kopya,
   Künye'nin bugünkü tam yedek biçimiyle (JSON) dışa aktarma.

## Sonuçlar

- Masaüstünde arama eklentiden hızlı ve aynı sıralı; büyük kütüphanede açılış beklemesi yok.
- Trigram dizini dosyayı büyütür (200.000 kayıtta 267 MB). Kişisel kütüphane için kabul edilebilir;
  katalog için ayrı karar.
- Tauri seçilirse şema, geçiş ve puanlama Rust tarafında yeniden yazılmalı ya da SQL ve
  puanlama web görünümünde (TypeScript) tutulup yalnız SQL çalıştırma Rust'a bırakılmalı
  (ADR-0002).
