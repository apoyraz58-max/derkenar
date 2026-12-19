# Evre 1 raporu: atıf motoru (2026-12-17)

Dal: `claude/evre-1-atif-motoru`. `main`'e birleştirilmedi, yayımlanmadı.

**Özet karar: kararlı Word beta adayı hazırlanmadı.** Evre kabul kriterlerinin dördü gerçek Word
gerektiriyor ve hiçbiri gerçek Word'de sınanmadı. Bu ortamda Word yok; bütün ölçümler taklit
Word'dendir.

## 1. Yapılanlar

| Paket | Commit | Ne |
|---|---|---|
| 1.1 | a90e935 | Belgede kaynakça/kısaltma listesi yoksa güncellemede kaynakça hesaplanmaz; atıf yazma tek Word gidiş-dönüşü (önce 2) |
| 1.1 | a6d04d2 | Dipnot numarasını okumayan stillerde (İSNAD) citeproc'a tek numara: ilk dipnotu silmek ya da başa eklemek bütün atıfları yeniden biçimlendirmez; çıktı tam hesapla aynı (testle) |
| 1.1 | d092b2b | Taklit Word ölçümünde S1 (yazmaya dönüş) / S2 (güncelleme bitti) senaryoları; kesilen güncelleme evresi; gerçek Word paketine K13, K14 |
| 1.2 | 56a257c | İSNAD metin içi: "Kabul", ileti saati, mevsim adı tarihten düşer (KI-046) |
| 1.2 | 8bec861 | Serbest künyede baş harf noktası; rapor müellifi tam adla karşılaştırır, metinde basılmayan alanları ayrı listeler |
| 1.3 | 14303c3 | Sentetik zararlı kaynakça testi; Word'e denetim karakteri gitmez; 10.000 karakterden uzun alan atıfta kesilir (200.000 karakterlik başlık ≈4 sn donduruyordu); kontrol listesine G1–G9 |
| 1.4 | c413410 | Paylaşılan çalışma zamanı ve yedi kısayol için ayrı `manifest-kisayol.xml` prototipi |

## 2. Performans (taklit Word, s700 = 4.900 atıf, Word gecikmesi 0)

| İşlem | Hedef | Önce | Sonra |
|---|---|---:|---:|
| Kaynak arama (p50) | 100–300 ms | 7 ms | 5,6 ms (ilk arama 263 ms) |
| Atıf önizleme (p50 / en kötü) | ≈100 ms | 5–26 ms | 6,9 / 24,5 ms |
| Yeni dipnot: yazmaya dönüş (S1) | < 1 sn | — | 20–36 ms |
| Yeni dipnot: güncelleme bitti (S2) | 1–2 sn | 420 ms | 188–227 ms |
| İlk dipnotu silme | 1–2 sn | 1.707 ms | 97 ms |
| Dipnot taşıma | 1–2 sn | 1.168 ms | 96 ms |
| Nihai denetim | — | 708 ms | 94 ms |
| Kaynakça oluşturma | — | 451 ms | 967 ms (istenince hesaplanıyor) |
| En uzun donma, atıf işlemlerinde | yok | — | ≈215 ms |
| En uzun donma, kaynakça ve açılış | < 500 ms | — | 913 ms ve 738 ms ✗ |

Ayrıntı: `docs/BENCHMARKS.md` "2026-12-17". **Hiçbir hedef gerçek Word'de doğrulanmadı.**
Gerçek Word'ün her gidiş-dönüşü bu sürelere eklenecek. Ölçüm aracı Word süresini ve Künye
süresini ayrı yazar.

Zotero karşılaştırması bu ortamda yapılamadı. Yöntem ve formlar gerçek Word paketinde
(`docs/GERCEK-WORD-PERFORMANS.md`).

## 3. Akademik doğruluk

| Rapor | Sonuç |
|---|---|
| İSNAD dipnot | gerekçesiz fark 0 (94 gerekçeli) |
| İSNAD metin içi | 260/325 (önce 257/324); gerekçe kaydı yok (KI-045) |
| Kaynakça geri okuma | 138/144, değişmedi |
| Serbest künye: müellif | 109/112 (artık tam adla karşılaştırılıyor; eski soyad karşılaştırması 8 hatayı gizliyordu) |
| Serbest künye: cilt | 28/28, metinde basılmamış 4 ayrı listede |
| Serbest künye: sayı | 16/19; tek numaralı dergi tahmin edilmez |

İstenen işlevlerin her biri için mevcut otomatik testler var. Testler bu evrede yeniden
yazılmadı; kapsamları dosya taramasıyla doğrulandı. Artımlı motorun çıktısı ekleme, silme,
taşıma ve paylaşılan dipnot adımlarında tam motorla karşılaştırılıyor
(`test/incremental.test.ts`). İşlevler:

- ilk ve sonraki atıf;
- a.mlf.;
- katkı rolleri;
- cilt, sayfa, varak;
- hicrî/milâdî tarih;
- çok kaynaklı dipnot;
- yazma nüsha;
- DİA ve EI3 adları;
- elle düzeltilmiş atıf;
- stil değişikliği;
- başka programın belgesinden geçiş.

"a.g.e." üretilmez; atıflara ölüm tarihi girmez. Bu kurallara dokunulmadı.

Yeni bulunan sorun KI-146: serbest künyede "Soyad, Ad vd." okununca "vd" ada yazılıyor. Kayıt
modelinde "diğer yazarlar" bilgisinin nasıl tutulacağına karar verilmesi gerekiyor.

## 4. Güvenlik ve veri bütünlüğü

Taklit Word ve birim testleriyle sınananlar:

- belgeye kütüphane gömülmemesi;
- eski XML temizliği;
- yedek ve geri yükleme;
- zararlı CSL JSON, RIS ve BibTeX;
- kesilen güncelleme.

Bu evrede bulunan iki açık giderildi:

- NUL gibi denetim karakterleri Word'e gidiyordu;
- çok uzun bir alan bölmeyi saniyelerce donduruyordu.

Gerçek Word'de yapılacaklar `docs/GERCEK-WORD-KONTROL.md` G1–G9 satırlarında. Zararlı
dosyalar paketin `guvenlik/` klasöründe.

## 5. Kısayollar

Prototip `docs/KISAYOL-PROTOTIPI.md`'de. Yapılanlar:

- yedi işlem: atıf penceresi, imleçteki atıfı düzenleme, son kaynak, kaynakça, belge denetimi, şahıs arama, ölüm tarihi;
- Word'ün Alt+Shift harfleri ve AltGr ile çakışmayan tuşlar;
- desteklemeyen Word için olağan manifest, yani şerit ve bölme.

Taklit Word'de işlevler Word'ün çağırdığı gibi çağrılarak sınandı. Gerçek Word'de, Mac'te ve
Online'da denenmedi. Varsayılan kurulumda yok.

Güvenlik, otomatik güncelleme ve bellek etkisi yazılı olarak değerlendirildi, ölçülmedi.

## 6. Doğrulama

| Komut | Sonuç |
|---|---|
| `npm test` | 83 dosya, 1.328 test geçti |
| `npm run typecheck` | geçti |
| `npm run build` | geçti |
| `npm run smoke` | Künye "smoke ok" (kısayol adımlarıyla); Vefeyât 202/202 |
| `npm run report:isnad` | 9 test geçti |

## 7. Kalan engeller

| Engel | Önem | Gereken |
|---|---|---|
| Hiçbir ölçüm ve kontrol satırı gerçek Word'de yapılmadı (W1.01, KI-063) | kapı | Windows M365'te gerçek Word paketinin uygulanması |
| KI-006 | P0, kısmen | gerçek Word ölçümüyle kapatılabilir ya da P2'ye indirilebilir |
| KI-051: kaynakça 0,9 sn ve açılış 0,7 sn tek görev | P1 | kaynakça hesabının dilimlenmesi |
| KI-052: önizleme | P1, kısmen | gerçek Word ölçümü |
| KI-045 metin içi gerekçe kaydı, KI-146 "vd." | P2 | — |
| W1.07 destek matrisi | — | başlanmadı |

## 8. Sonraki adım önerisi

Önce W1.01 yapılmalı: gerçek Word paketi (`npm run paket:gercek-word`) Windows M365'te
uygulanmalı. Bu adım K1–K14, G1–G9 ve X4 sonuçlarını, P0/P1 durumunu ve beta adayı kararını
belirler. Bu arada yapılabilecek kod işi KI-051'deki kaynakça dilimlemesidir. Evre 2'ye
geçiş, gerçek Word sonuçları gelmeden önerilmez.
