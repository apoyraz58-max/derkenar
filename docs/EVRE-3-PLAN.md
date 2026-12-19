# Evre 3 — Künye akademik bilgi altyapısı: envanter ve plan

2026-12-18. Kabul kriterleri `docs/ACCEPTANCE.md` (AC-W3-*), statüler `docs/PROGRESS.md` (W3.01–W3.06).
Ürün vaadi: araştırmacı Word'den ayrılmadan kaynakların büyük çoğunluğunu bulur, doğru baskıyı seçer,
güvenilir atıf yapar. Bu belge evrenin başında ne olduğunu, ne yapılacağını ve neyin karar beklediğini yazar.

## 1. Envanter (ölçüm, 2026-12-18)

### Word eklentisinde gerçekten yayımlanmış veri

| Katalog | Kayıt | Biçim | Kaynak |
| --- | --- | --- | --- |
| Künye kitap kataloğu | 219.227 denetlenmiş baskı | 6.477 parça, parça başına 250 kayıt; sözcük dizini ilk üç harfe göre | `dist/addin/data/kitap/meta.json` |
| Künye makale kataloğu | 1.244.662 kesin makale | 14.957 parça | `dist/addin/data/makale/meta.json` |
| TDV İslâm Ansiklopedisi | 17.601 madde | tek dosya, ilk aramada iner | `dist/addin/data/dia.json` |
| Şamile + OpenITI | 11.361 eser (Şamile 8.598, OpenITI 2.763) | tek dosya, gzip 1,2 MB | `data/catalog/catalog.json.gz` |

Her kitap ve makale kaydında kalıcı kimlik (`KTP…`, `DKR…`), doğrulama biçimi (`iki`, `oclc`,
`kutuphane`, `tek`; makalede DOI kayıt ajansı, iki kaynak, dergi arşivi) ve kitapta kaynak listesi
(`k10plus,dnb` …) var. **Çelişkili alanlar yayımlanmış kayıtta saklanmıyor** (yalnız toplama veri
tabanında inceleme kuyruğu olarak).

### Üretim (toplama) veri tabanı

Toplama ayrı zamanlanmış oturumda yapılıyor; veri tabanı o oturumun çalışma dizininde (`work/`), bu
depoda değil. Bu oturumdan okunamadı. Son kayıtlı tam kurulum (`docs/KATALOG-ILERLEME.md`,
2026-12-06): 203.366 baskı, 185.912 eser, ilahiyat 34.057; ISAM incelemesi 4.001, K10plus incelemesi
13.394. Yayımlanmış kitap sayısı (219.227) bu kurulumdan sonraki paketlemeden. **Üretim ile yayım
arasındaki fark ancak toplama oturumunun raporuyla kesinleşir** (W3.01 görevi).

### Diğer altyapı

| Alan | Durum |
| --- | --- |
| Şahıs/eser otoritesi (`src/core/otorite`, ≈2.900 satır) | Kimlik, tarih rivayetleri, kaynak, ad varyantları, teşhis, ilişkiler, eser modeli, kart verisi çekirdekte var. Word'de Şahıslarım, şahıs kartı ve alfabeler arası arama kullanıyor (W3.03 "Geliştiriliyor") |
| Vefeyât (gömülü) | Ölüm tarihi, ad yazımı, döküm, şahıs dizini, teslim temizliği çalışıyor; korunacak |
| Künye ID (eser, baskı, nüsha, pasaj) | Çekirdekte var, Word yüzeyi yok (W3.04) |
| Istılah | **2026-12-19 başlandı** (W3.05): DİA kaynaklı sözlük, terim yazımı denetimi, belge sözlüğü; Arapça/İngilizce yok (KI-162) |
| Kaynak doğrulama | **Bu evrede başlandı** (W3.06, aşağıda) |

## 2. Yapılanlar

### W3.06 Kaynak doğrulama — otomatik testleri başarılı

- Çekirdek `src/core/dogrulama.ts`: kayıt, katalog adaylarıyla DOI, ISBN (10/13 eşit), başlık
  (alt başlık farkı tanınır), yazar soyadı, yayınevi (yayınevi sözcükleri atılarak), yer, yıl
  (hicrî/milâdî ikisi de), baskı, cilt, sayı, sayfa üzerinden karşılaştırılır. Altı sonuç.
  Yazarı farklı aynı başlık eşleşme sayılmaz. Birden çok baskıda kayıt birini ayırt etmiyorsa
  "Baskısı belirsiz".
- Pencere: kayıt düzenleyicide ⋯ → Kataloğa göre doğrula; Denetim'de seçili kapsam için toplu.
  Düzeltme yalnız "Kataloğunkini al" / "Bu baskı" ile. Dışarıya istek yok.
- Testler: `test/dogrulama.test.ts` (14), smoke (aynı kayıt doğrulanır, yer değişince çelişkili,
  kayıt kendiliğinden değişmez, alınca doğrulanır, toplu doğrulama).
- Açık: haricî kaynaklar ve ölçüm (KI-158, KI-159).

### W3.02 Üç katmanlı arama — otomatik testleri başarılı (2026-12-19)

- Atıf arama kutusu: kütüphane, yerleşik katalog ("kütüphanede yok") ve istenince haricî kaynaklar
  (Crossref, K10plus; "doğrulanmadı"). Çekirdek `src/core/haricarama.ts`: belirleyici süzgeç,
  DOI/ISBN/başlık+yıl ile mükerrer ayıklama, kaynak başına hata ve zaman aşımı.
- Testler: `test/haricarama.test.ts` (7), smoke (istek yalnız düğmeyle, süzgeç, ekleme, tekrar
  önerilmeme). Gerçek servis ölçümü `docs/BENCHMARKS.md`. Açık: Türkçe dizinler (KI-163).

### W3.04 Künye ID Word yüzeyi — baskı katmanı (2026-12-19)

- Atıf aramasında "Baskılar": kütüphane + Künye kitap kataloğu, aynı eser olabilecek baskılar
  (başlık + müellif soyadı iskeleti; birleştirme yok), doğrulanmışlık, tahkik/tercüme, baskı kimliği.
  Belgeye özgü baskı tercihi (`DocState.editions`), sepette tercih dışı baskı uyarısı, Denetim'de
  karışık baskı. Çekirdek `src/core/baskilar.ts`; testler `test/baskilar.test.ts` (6), smoke.
- Açık: eser, versiyon, nüsha, pasaj kimlikleri ve eser ilişkileri Word'de (AC-W3.04-8, KI-164).

## 3. Sıra ve kararlar

| Sıra | Paket | Ne yapılacak | Engel / karar |
| --- | --- | --- | --- |
| 1 | W3.06 | Haricî kaynak (Crossref DOI, isteğe bağlı) ve bağımsız test envanteri | Test envanteri için gerçek kaynakçalar: kullanıcı verisi depoya girmez, yayımlanmış makalelerin kaynakçaları kullanılabilir |
| 2 | W3.02 (3.1'in arama kısmı) | Kütüphane + yerleşik katalog + isteğe bağlı haricî kaynak tek arama kutusunda. Katalogdaki kaynak zaten tek tıkla atıfa giriyor (kütüphaneye kendiliğinden eklenerek) | — |
| 3 | W3.01 | Kayıtta köken, doğrulama, kalıcı kimlik zaten var; **çelişkili alanların yayımlanması** ve parça sisteminin optimizasyonu | **Katalog dosyaları ayrı oturumun alanı**: `scripts/builtin.ts`, `data/builtin/` değişikliği için kullanıcı onayı ve oturumla eşgüdüm |
| 4 | W3.05 | Istılah: çekirdek model (tercih edilen yazım, Arapça, İngilizce, varyantlar, disiplin, eş sesli uyarısı, kaynak kılavuz), belge sözlüğü, tutarlılık denetimi | Başlangıç sözlüğü maddeleri DİA/EI3 kaynaklı olmalı; uydurulmaz. Az sayıda kaynaklı maddeyle başlanır |
| 5 | W3.04 | Künye ID Word yüzeyi: eser araması bütün doğrulanmış baskıları gösterir, belgeye özgü baskı tercihi | Mevcut atıfların baskı/sayfası birleştirmeyle değişmez |
| 6 | W3.03 | Vefeyât otoritesi: Word'de seçili şahıstan kapsamlı kart; bağlamsal teşhis; dış kimlik bağlantıları | Otomatik birleştirme yok; Künye atıflarına ölüm tarihi girmez |
| 7 | W3.02 tez/yazma | YÖK Tez, TYEK, İSAM erişim ve yeniden dağıtım şartlarının incelenmesi; alan modeli (tez: yazar, başlık, üniversite, enstitü, tür, danışman, yıl, tez no, bağlantı; yazma: müellif, eser, kütüphane, koleksiyon, demirbaş, varak, müstensih, istinsah tarihi, nüsha özellikleri) | **Toplu veri, şartlar doğrulanmadan yayımlanmaz.** Katalog bilgisi ile "nüsha incelendi" ayrı alan |

## 4. Ölçüm hedefleri (kayıt; gerçekleşmiş değil)

| Ölçü | Hedef | Durum |
| --- | --- | --- |
| Türkçe ilahiyat makaleleri kapsama | %98 | Ölçülmedi |
| Türkçe ilahiyat kitapları kapsama | %95 | Ölçülmedi |
| Bibliyografik alan doğruluğu | %99 | Ölçülmedi |
| Doğru şahıs / eser / baskı eşleşmesi, yanlış birleştirme, mükerrer kayıt, arama süresi | — | Ölçülmedi |

Ölçüm için gereken bağımsız envanter: eğitimde ve geliştirmede kullanılmamış, yayımlanmış akademik
çalışmaların kaynakçaları; her künye elle doğrulanmış "altın" kayıtla. Envanter kurulmadan bu
tablodaki hiçbir satır doldurulmaz.
