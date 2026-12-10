# Gerçek Word'de performans ölçümü (protokol)

Bu belge, Künye'nin gerçek Word'deki performansının nasıl ölçüleceğini anlatır. Şimdiye kadar
gerçek Word'de **hiçbir ölçüm yapılmadı**. Taklit Word (Chromium + sahte Office.js) ve çekirdek
motor ölçümleri `docs/BENCHMARKS.md`'dedir; onlar gerçek Word ölçümü yerine geçmez.

## 1. Deneme belgeleri

```bash
npm run bench:docx                       # bütün profiller → dist/bench-docs/*.docx
```

```bash
npm run bench:docx -- --profile=s300     # tek profil
```

```bash
npm run bench:docx -- --citations=1000   # atıf sayısına göre (sayfa ≈ atıf / 7)
```

| Profil | Tahmini sayfa | Dipnot |
| --- | ---: | ---: |
| s100 | 100 | 700 |
| s300 | 300 | 2.100 |
| s500 | 500 | 3.500 |
| s700 | 700 | 4.900 |
| s1000 | 1.000 | 7.000 |
| s1500 | 1.500 | 10.500 |
| s1500-yogun | 1.500 | 20.000 |

Üretilen dosyalar 0,1 MB (s100) ile 2,8 MB (s1500-yogun) arasındadır; yapay metnin sözcük
dağarcığı küçük olduğundan gerçek bir tezden daha iyi sıkışır. Belgelerin Word'de açıldığı henüz
denenmedi (yalnız XML geçerliliği ve alan kodlarının okunabilirliği denetlendi).

Belgeler tohumla üretilir; her makinede aynıdır ve depoya konmaz. İçerik yapaydır: Türkçe
akademik metin, beş paragrafta bir Arapça alıntı, dipnotlarda 1–3 kaynak (çok ciltli eser cilt/
sayfa, yazma eser varak, DİA maddesi, makale, kitap bölümü, tez). Atıflar yaygın kaynak
yöneticisi biçiminde alandır (`ADDIN ZOTERO_ITEM CSL_CITATION`); belgenin sonunda bir kaynakça
alanı vardır.

**Sayfa sayısı tahmindir** (sayfada 260 sözcük; A4, Times New Roman 12 punto, 1,5 satır aralığı,
dipnotlar 10 punto). Ölçüm kaydına Word'ün durum çubuğunda görünen sayfa sayısı yazılır (belge
tamamen dizildikten sonra).

## 2. Hazırlık

1. Word'ü kapatıp açın. Word sürümünü (Dosya → Hesap → Word Hakkında) ve kanalını not edin.
2. İşletim sistemi, işlemci, bellek ve diskin türünü not edin.
3. Künye'nin sürümünü Bilgi sekmesinden not edin.
4. Deneme belgesini açın; durum çubuğunda sayfa sayısı sabitlenene kadar bekleyin.

## 3. Ölçüm adımları

Pencere kaydı son 300 olayı tutar; on adımın hepsi buna sığar. Her adımdan sonra kronometre
süresini (insanın gördüğü bekleme) de yazın: Word'ün dizgi ve ekran yenileme süresi pencere
kaydında görünmez.

1. **Çevirme (ilk açılış, soğuk):** Künye'yi açın; Belge sekmesinde "Künye atıflarına çevir".
   Bitene kadar geçen süre. Bu, bütün atıfların ilk yazımıdır.
2. **Kaydedip yeniden açma (sıcak):** Belgeyi kaydedin, Word'ü kapatın, açın, Künye'yi açın.
   Pencerenin hazır olması ve açılıştaki güncelleme.
3. **Kaynak arama:** Atıf sekmesinde beş arama.
4. **Yeni dipnot:** Belgenin ortasına, sepetten bir kaynak, sayfa numarasıyla.
5. **Dipnot düzenleme:** İmleci bir atıfa koyup sayfa numarasını değiştirme.
6. **Dipnot silme:** Bir dipnotu Word'de silme; Künye'nin kendiliğinden güncellemesi.
7. **Dipnot taşıma:** Bir paragrafı (dipnotuyla) kesip belgenin sonuna doğru yapıştırma.
8. **Tam güncelleme:** Belge sekmesinde "Nihai denetim" (eski adı "Belgeyi güncelle").
9. **Kaynakça:** "Kaynakça ekle / güncelle".
10. **Belge denetimi:** Denetim sekmesinde "İSNAD denetimi yap".
11. **Dosya boyutu:** Çevirmeden önce ve sonra .docx boyutu (Dosya Gezgini/Finder).

Sonunda Bilgi sekmesinde **Performans kaydı → Panoya kopyala**. Panodaki JSON her işlemin
toplam süresini, bunun ne kadarının Word çağrısında (`wordMs`, `context.sync` beklemesi) geçtiğini,
gidiş-dönüş sayısını ve Künye'nin kendi hesap süresini (plan, citeproc, kaynakça evreleri) içerir.

Kullanıcının kendi tezinde ölçüm yapılırsa JSON'da belge metni yoktur; atıf sayısı, süreler ve
boyutlar vardır. Yine de paylaşmadan önce gözden geçirin.

## 4. Kayıt

`docs/BENCHMARKS.md`'deki "Gerçek Word" bölümüne şu bilgilerle bir satır eklenir:

| Alan | Örnek |
| --- | --- |
| Tarih | 2026-12-10 |
| Künye sürümü / commit | 0.4.0-dev / d3e527e |
| Word | Microsoft 365, Sürüm 2511 (Derleme …), Mevcut Kanal |
| İşletim sistemi | Windows 11 23H2 |
| Donanım | işlemci, çekirdek, bellek, disk |
| Belge | s300; Word'e göre N sayfa; 2.100 dipnot; .docx X MB → Y MB |
| İşlem | süre (kronometre), Künye kaydı: toplam / Word / JS / gidiş-dönüş |

Taklit Word ile gerçek Word sonuçları aynı tabloya karıştırılmaz.
