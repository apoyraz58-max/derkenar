# Adım 7 raporu — Ortak çekirdek ve masaüstü mimarisi

- **Tarih:** 2026-12-10
- **Dal:** `claude/adim-7-masaustu-mimari` (Adım 6 dalının üzerinde; main'e birleştirilmedi)
- **İş paketleri:** E3.01 (Geliştiriliyor), E3.02 (Gerçek ortam doğrulaması bekliyor)
- **Kararlar:** `docs/adr/0001…0005`. Hepsi **Önerildi**, kullanıcı onayı bekliyor.
- **Genel bakış:** `docs/MASAUSTU-MIMARI.md` (veri modeli, eşitleme, geçiş planı, karşılaştırma)

## Ne yapıldı

| Teslim | Yer | Durum |
| --- | --- | --- |
| Yeniden kullanılabilirlik çözümlemesi | `docs/MASAUSTU-MIMARI.md` §2, `npm run check:core` | Ölçüldü: çekirdek %48,6, sınır ihlali 0 |
| Platform sınırının derlemede korunması | `test/core-boundary.test.ts` | Her `npm test`'te |
| Mimari karar kayıtları | `docs/adr/` | 5 kayıt, Önerildi |
| Teknik prototip | `desktop/prototip/` | Eşitleme, SQLite, yerel API, iki kabuk |
| Veri modeli | `docs/MASAUSTU-MIMARI.md` §4 | Zarf, SQLite şeması v1, IndexedDB tarafı |
| Geçiş planı | `docs/MASAUSTU-MIMARI.md` §7 | 6 aşama, her aşamada geri alma |
| Teknoloji karşılaştırması | ADR-0002, `docs/BENCHMARKS.md` | Linux yerelde; Windows ve macOS GitHub sanal makinesinde ölçüldü (macOS Electron boyutu yeniden ölçülüyor) |
| Kabul kriterleri | `docs/ACCEPTANCE.md` AC-E3.01-1…5, AC-E3.02-1…9 | Yazıldı |

Eklentinin davranışı değişmedi. Çekirdekteki tek değişiklik: `src/core/search.ts`'te puanlama ve
sıralama işlevleri dışa açıldı; SearchIndex aynı işlevleri kullanıyor, çekirdek testleri geçiyor.

## Önemli bulgular

1. **Çekirdek zaten Word'den bağımsız.** `src/core` DOM kitaplığı olmadan derleniyor. Prototip
   masaüstü çekirdeği değiştirmeden kullandı. 300 atıf ve kaynakçanın çıktısı Node, Electron
   (Chromium) ve Tauri'de (WebKit) bayt bayt aynı (özet `d26fcc4c`). Paylaşılamayan kısım eklenti
   arayüzü: panel modüllerinin hepsi `pane/core.ts` üzerinden Word katmanına bağlı.
2. **SQLite + FTS5, eklentinin aramasıyla aynı sırayı ancak doğru kurulumla veriyor.**
   - Sözcük başı dizinleyici (`unicode61`) sonuçların %17'sini kaçırıyor: çekirdek sözcük içini
     de eşleştiriyor.
   - İlk denemede aday sınırı yüzünden 200.000 kayıtta eşlik %36'ya düştü.
   - Trigram dizini + veri tabanında çekirdek puanlaması ile her ölçekte 12/12, %100. Tipik
     aramada çekirdekten hızlı: 50.000 kayıtta p50 9 ms, çekirdekte 29 ms.
3. **Eşitleme** tabana göre alan düzeyinde birleştiriyor: kayıp yok, çakışmada iki değer saklanıyor.
   18 senaryo testi var: çevrimdışı birikim, mezar taşı, silme/düzenleme, anahtar çakışması, üç
   kopya, yarıda kalan tur, yeni şema. Tabanları yalnız masaüstü tutuyor; eklentinin deposu
   büyümüyor.
   - Prototipte iki hata bulundu ve düzeltildi: kopyaya özgü alanlar karşı tarafa sızıyordu;
     tur sırasında yapılan düzenleme sonraki turda merkezin değişikliğini geri alabiliyordu.
4. **Yerel API**: gerçek Chromium'da yabancı origin'in istekleri hem tarayıcıda hem sunucuda
   engellendi. Eşleştirmeyi yalnız izinli origin tamamladı.
   - Henüz bilinmeyen: Word'ün kendi web görünümlerinden (WebView2, WKWebView, Word Online iframe)
     127.0.0.1'e ulaşılıp ulaşılamadığı (KI-066). Bu, canlı eşitlemenin önündeki en büyük belirsizlik.
     Erişilemeyen ortam için dosya paketi yolu tasarlandı.
5. **Electron ve Tauri** (Linux ölçümü):
   - Electron daha hızlı açılıyor (1,0 sn; Tauri 1,9 sn).
   - Tauri daha az bellek kullanıyor (240 MB; Electron 342 MB) ve ≈50 kat küçük (1,6 MB;
     Electron 86 MB).
   - Electron kodun yeniden kullanımında açık ara önde: arka uç TypeScript. Tauri'de ≈700 satır
     Rust'ta yeniden yazılmalı.
   - Öneri: Electron. Windows ölçümü öneriyi değiştirmedi: Electron açılışta önde, bellek eşit,
     Tauri yalnız kurulum boyutunda (2 / 154 MB) üstün (ADR-0002).
6. **Mahremiyet bulgusu:** Electron kullanıcıya sormadan Google'dan yazım denetimi sözlüğü
   indirmeye çalışıyordu. Prototipte kapatıldı (KI-068).

## Testler

| Takım | Sonuç |
| --- | --- |
| `npm run typecheck` (Künye, bench, Vefeyât, masaüstü prototipi) | Temiz |
| `npm test` | 49 dosya, 933 test geçti (yeni: 3 sınır, 18 eşitleme, 10 SQLite, 14 yerel API) |
| Gerçek Chromium origin denemesi | Geçti (`desktop/prototip/olcum/sonuc/tarayici-guvenlik.txt`) |
| Electron ve Tauri çıktı eşliği | Aynı (`d26fcc4c`) |
| `npm run build`, `npm run smoke` | Derleme başarılı; taklit Word'de 152/152 smoke denetimi geçti |

## Yapılmayanlar ve neden

- **Kesin teknoloji kararı:** istendiği gibi verilmedi. Üç platform ölçüldü ama kullanıcının
  bilgisayarında değil (Linux bu kapta, Windows ve macOS GitHub sanal makinesinde). Kullanıcı
  onayı gerekir.
- **Word'den yerel API'ye erişim denemesi:** gerçek Word gerektirir (KI-066).
- **Dosya paketiyle eşitleme:** tasarlandı, prototiplenmedi (E3.05).
- **Eklenti tarafında IndexedDB bağdaştırıcısı ve uid ataması:** onaydan sonra (geçiş planı aşama 2).
- **Çekirdek taşımaları** (Vefeyât mantık modülleri, katalog veri kaynağı): onaydan sonra (ADR-0001).

## Onayınızı bekleyen kararlar

1. ADR-0001: ortak çekirdek kuralı ve taşıma listesi.
2. ADR-0002: Electron (önerilen) ya da Tauri. Karar, kurulum boyutuna ne kadar değer verildiğine bağlı.
3. ADR-0003: SQLite + FTS5 trigram.
4. ADR-0004: uid + üç yönlü birleştirme, yıldız düzeni, tabanlar masaüstünde.
5. ADR-0005: 127.0.0.1 API + eşleştirme; dosya paketi yedek yol.
6. KI-066 denemesi: deneme kanalında geçici bir "bağlantı dene" düğmesiyle, gerçek Word'de.
