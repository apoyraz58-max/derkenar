# Adım 3 raporu: akademik doğruluk ve kararlı sürüm adayı

Dal: `claude/adim-3-akademik` (main'e birleştirilmedi, etiket konmadı, canlıya alınmadı).
Önerilen aday: **0.4.0-rc.1**.

## Commit'ler

| Commit | Konu |
| --- | --- |
| 974b91d | İSNAD denetim listesi testleri; klasik adlar; Türkçe sıralama (ayn, harf-i tarif); DİA cildi bir kez; Ansiklopedi-Web editörü; yazmada varak; kılavuz farklarının gerekçe kaydı |
| bea9f45 | İSNAD metin içi: "ts.", tam tarih, e-posta kaynakçası |
| 015eeb7 | Dışa aktarım kayıp bildirimi; RIS bozuk DOI, sayısal olmayan tarih ve not satırı düzeltmeleri; HTML rapor notları temizlenir |
| 5af5b53 | Yeniden içe aktarma, eşitleme ve belge dönüştürmede kullanıcı verisi korunur |
| 5b12967 | Kararlı/deneme kanalı, sürüm politikası, gerçek Word kontrol listesi |

## 1. İSNAD 2 incelemesi

Kılavuz örnekleri (`test/fixtures/isnad`) üç raporla karşılaştırıldı (`npm run report:isnad`).

| Rapor | Sonuç |
| --- | --- |
| Dipnotlu (ilk atıf, sonraki atıf, kaynakça) | 414 karşılaştırma: 282 birebir, 40 yalnız dizgi farkı, 92 farklı. 94 farkın hepsi gerekçeli; gerekçesiz 0 |
| Kaynakça | 144 satırdan 138'i birebir; 6 fark incelendi (KI-010) |
| Metin içi | 324 karşılaştırmadan 257 uyuşuyor; 87 örnek eşleştirilemedi; 67 fark gerekçesiz (KI-045) |
| Serbest künye | 150 metinden 149'u okundu; yazar 114/115, cilt 28/32, sayı 16/19 |

Gerekçe kaydı (`guide-differences.json`) bir farkı ancak Künye'nin çıktısı kayda geçen çıktıyla
aynı kaldıkça gerekçeli sayar; çıktı değişirse fark yeniden açılır. Gerekçeler üç türdür:
kılavuzun kendi tutarsızlığı ya da dizgi hatası, örnek kaydının kılavuzdan farklı verisi, ve
bilinçli karar (aşağıda).

### Denetim listesi

`test/isnad-checklist.test.ts` (20 test) şunları sabitler: ilk ve sonraki atıf, aynı müellifin
farklı eserleri ve a.mlf., çok ciltli eser ve DİA'da cildin bir kez yazılması, bir dipnotta
birden çok kaynak, "Bk." ön eki, roller (çev., haz., nşr., thk.), yazma nüsha ve varak, eksik
alanlar (b.y., y.y., ts.), tez, kitap bölümü, bildiri, Türkçe sıralama, klasik adlar (Müslim,
Ebû Dâvûd, Teftâzânî), kısa atıfların künye sanılmaması, Ansiklopedi-Web, metin içi.

### Kararlar (test beklentisi değil, gerekçeli akademik karar)

- **Kasım 1996** (Aristoteles): kılavuzun ay yazan tek kitap örneği; öteki bütün kitap örnekleri
  yalnız yıl yazar. Künye kitapta yıl yazar.
- **Baskı yalnız kaynakçada**: kılavuz sözlük örneklerinden birinde baskıyı dipnota da yazmış,
  ötekilerde yazmamış; Künye kaynakçaya yazar.
- **05 Haziran**: kılavuz bir örnekte günü sıfırla yazmış, ötekilerde sıfırsız.
- **(AYM), K.** virgülü: kılavuz Yargıtay örneğinde virgül koymuş, AYM'de koymamış; Künye ikisinde
  aynı yazar.
- **Şârih**: İSNAD 2 kısaltma listesinde şârih kısaltması yok; şârih şerhin yazarı olarak girilir.
  Listedeki "tsh." ve "drl." Künye'de henüz yok (KI-048).
- **Tek numaralı dergi**: "AÜİFD 37" gibi tek numaranın cilt mi sayı mı olduğu metinden kesin
  çıkmaz; tahmin edilmez, "cilt mi sayı mı" diye işaretlenir. Bu yüzden serbest künyede cilt ve
  sayı eşiği (AC-E1.05-2) karşılanmadı; test beklentisi gevşetilmedi.

### Kullanıcının elle düzenlediği atıflar

Word'de elle değiştirilen atıfın üzerine yazılmaz (önceden vardı). Yeni: başka bir atıf
programında elle düzenlenmiş atıf (alan kodunda `dontUpdate`) Künye'ye çevrilirken yazıldığı
gibi korunur; iletide sayısı söylenir, istenirse Künye'nin metnine döndürülür.

## 2. Dış kütüphane uyumluluğu

| Yol | Bulgu | Durum |
| --- | --- | --- |
| RDF dışa/içe | Yalnız Künye'ye özgü atıf sistemi seçimi kaybolur | Bildiriliyor |
| CSL JSON | Not, etiket, koleksiyon kaybolur | Bildiriliyor |
| RIS | Bozuk DOI bütün dışa aktarımı düşürüyordu | Düzeltildi: DOI nota |
| RIS, BibTeX | "1374/1955", "Güz 2013" tarihleri hiç yazılmıyordu | Düzeltildi: milâdî yıl + "Tarih:" satırı, geri okunurken tarih yeniden kurulur |
| RIS, BibTeX | Not satırları birleşiyor, nâşir gibi roller bozuluyordu | Düzeltildi |
| RIS, BibTeX | Arşivdeki yeri, sayfa sayısı, dergi kısaltması, muhakkik (BibTeX) vb. taşınamaz | Bildiriliyor (KI-049) |
| Yeniden içe aktarma | Kayıplı biçimden gelen kayıt kütüphanedekinin notlarını, etiketlerini, alanlarını siliyordu | Düzeltildi |
| Eşitleme | Atıf sistemi seçimi siliniyordu | Düzeltildi |
| Belge dönüştürme | Elle düzenlenmiş atıf eziliyordu | Düzeltildi |
| HTML rapor | Not HTML'i temizlenmeden yazılıyordu (dışa aktarılan dosyada betik) | Düzeltildi |

Kayıp denetimi bir tabloya değil gidiş-dönüşe dayanır: dışa aktarılan metin Künye'nin kendi
içe aktarıcısıyla geri okunur (en çok 500 kayıt) ve her kayıt karşılaştırılır.

## 3. Sürüm yönetimi

Ayrıntı `docs/SURUM.md`.
- Kök kararlı sürüm `release.json`'daki etiketten, `deneme/` `main`'den yayımlanır.
  `release.json` boş bırakıldı: birleştirildiğinde kök eskisi gibi `main`'den yapılır, canlı
  sitede kendiliğinden bir değişiklik olmaz. Deneme kanalı ek olarak çıkar.
- Deneme kanalı ayrı eklentidir (ayrı Id, "Künye (deneme)" sekmesi) ve ayrı kütüphane kullanır;
  kararlı kütüphaneyi açmaz. Yerleşik veriyi kararlıdan okur (Pages 1 GB sınırı, KI-050).
- Geri dönüş: `release.json`'a önceki etiket, ya da elle çalıştırmada etiket girişi.
- Kurulum sayfası ve betikleri kanal başına ad, klasör ve manifest dosyası kullanır.
- Gerçek Word kontrol listesi: `docs/GERCEK-WORD-KONTROL.md`.

## Testler

`npm run typecheck` temiz · `npm test` 850/850 · `npm run build` (kararlı, deneme, etiketli
derleme) · `npm run smoke` 152/152 (taklit Word) · `npm run report:isnad` geçti · `npm audit`
0 uyarı. Gerçek Word'de hiçbir şey denenmedi; Pages iş akışı çalıştırılmadı.

## Kararlı sürüm için açık kalanlar

`docs/SURUM.md` §3 ölçütlerine göre 0.4.0 henüz kararlı ilan edilemez; aday `-rc` kalır:
- Açık P0: KI-006 (büyük belgede biçimleme maliyeti, E2).
- Açık P1: KI-005 (gerçek Word doğrulaması), KI-030 (veri lisansı, kullanıcı kararıyla
  ertelendi), KI-031 (Word'e tek seferde okuma/yazma, ölçülecek), KI-008 (ilk etiket ve geri
  dönüş denemesi onay bekliyor).
- `docs/GERCEK-WORD-KONTROL.md` zorunlu satırları boş.
- İSNAD: KI-045 (metin içi farkların gerekçe kaydı), KI-011, KI-046, KI-048.

## Kullanıcı onayı gerekenler

1. Dalın `main`'e birleştirilmesi: kök eskisi gibi `main`'in son hâlini yayımlar (bu dalın düzeltmeleri canlıya çıkar), deneme kanalı ek olarak açılır.
2. `v0.4.0-rc.1` etiketi ve `release.json`'a yazılması (kök bu etikete bağlanır).
3. Gerçek Word denemeleri.
