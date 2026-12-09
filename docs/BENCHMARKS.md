# Performans hedefleri ve ölçümler

Ölçülmemiş hız iddia edilmez. Her ölçümde ortam yazılır: **birim** (Node, vitest; Word yok),
**taklit Word** (Chromium + sahte Office.js; Word gecikmesi yok), **gerçek Word** (sürüm, işletim
sistemi, belge). Word'ün kendi gecikmesi ile Künye'nin işlem maliyeti ayrı yazılır.

## Hedefler

Hedef belge: 700–1.500 sayfa, 5.000–20.000 atıf.

| Kimlik | İşlem | Hedef | Ölçüm ortamı | İş paketi |
| --- | --- | --- | --- | --- |
| B-01 | Kaynak arama (kişisel kütüphane) | ≈100 ms | birim + gerçek Word | E2.06 |
| B-02 | Kaynak arama (yerleşik katalog, ilk sonuç) | ölçülecek; hedef E2.06'da konacak (ağ dahil) | taklit + gerçek Word | E2.06 |
| B-03 | Atıf önizleme | ≈100 ms | birim + taklit Word | E2.06 |
| B-04 | Yeni dipnot ekleme (atıf sepetten belgeye) | < 1 sn | gerçek Word | E2.03 |
| B-05 | Dipnot düzenleme | < 1 sn | gerçek Word | E2.03 |
| B-06 | Olağan artımlı güncelleme (bir atıf eklendi/silindi/taşındı) | 1–2 sn | gerçek Word | E2.04 |
| B-07 | Yazarken arayüz donması | en uzun donma ölçülecek; hedef E2.01'de konacak | taklit + gerçek Word | E2.01 |
| B-08 | Tam güncelleme (zorla, bütün atıflar) | ölçülecek; hedef E2.01'de konacak | birim + gerçek Word | E2.04 |
| B-09 | Pencere açılışı | ölçülecek | gerçek Word | E2.01 |

## Bugüne kadarki ölçümler

| Tarih | Kimlik | Ölçüm | Ortam | Kaynak |
| --- | --- | --- | --- | --- |
| 2026-12-09 | B-01 | 20.000 kayıtlık kütüphanede bir arama < 100 ms (test eşiği; süre yazdırılmıyor) | birim | `test/core.test.ts` "20 000 items under 100 ms" |
| 2026-12-09 | B-08 | 1.000 atıflık güncelleme planı < 6.000 ms (test eşiği; süre yazdırılmıyor). Eşik hedef değil, gerileme denetimi | birim | `test/core.test.ts` "1000 notes render in a few seconds" |
| 2026-12-09 | B-08 | `planRefresh` (İSNAD dipnotlu, citeproc tam yeniden kurma): 1.000 atıf 1.325 ms; 5.000 atıf 16.961 ms; 10.000 atıf 66.873 ms. Hiçbir şey değişmeden ikinci güncelleme aynı maliyette (1.432 / 16.489 / 69.468 ms); ortaya bir atıf ekleyince 1.057 / 16.216 / 77.202 ms. Karesel büyüme | birim (Node 22, Word yok) | `docs/AUDIT-E1.md` §2, §7 |
| 2026-12-09 | — | Belge durumu JSON: 1.000 atıf 0,20 MB; 5.000 atıf 1,02 MB; 10.000 atıf 2,06 MB | birim | aynı |
| 2026-12-09 | B-07 | Vefeyât şahıs dökümü, 3.000 paragraf: gömülü: döküm 350 ms, en uzun donma 106 ms; tek başına: 383 / 103 ms (aynı ölçüm daha önce 522 / 146 ms) | taklit Word | `npm run smoke:vefeyat` |
| 2026-12-09 | — | 20.000 kayıtlık kütüphane yedeği: XML 0,3 MB (sıkıştırılmış), paketleme 249 ms, açma 186 ms, "değişmedi" denetimi 65 ms, birleştirme 14 ms. 5.000 atıflı belge durumu (yalnız künye) 2,03 MB, 13 ms | birim (Node 22) | `test/privacy.test.ts` |

Gerçek Word'de hiçbir ölçüm yok. Otomatik güncellemede pencere, son belge okumasının süresini
gösterir ("bir okuma N ms"); bu, gerçek Word'de ilk ölçüm kaynağı olabilir (E2.02).

## Ölçüm planı (E2.01)

1. Sentetik belge üreticisi: 1.000 / 5.000 / 20.000 atıf, karışık türler, tekrar eden eserler,
   ibid/kısa künye durumları.
2. Künye maliyeti (birim): `planRefresh`, citeproc biçimleme, kaynakça, durum JSON'unun boyutu ve
   serileştirme süresi; ortanca ve 95. yüzdelik.
3. Taklit Word: uçtan uca ekleme ve güncelleme süreleri, en uzun donma.
4. Gerçek Word: pencereye ölçüm kaydı (Word çağrısı süresi / Künye işlem süresi ayrı) ve
   kullanıcının büyük tez kopyasında deneme (E2.02).
5. Sonuçlar bu dosyaya tarih, ortam ve commit kimliğiyle yazılır; gerileme eşikleri testlere konur.
