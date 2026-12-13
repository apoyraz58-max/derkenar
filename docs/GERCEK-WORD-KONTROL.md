# Gerçek Word kontrol listesi

Kararlı sürümden önce gerçek Word'de denenmesi gereken işlevler. Buradaki hiçbir satır
taklit Word'de (Playwright + sahte Office.js, `npm run smoke`) geçmiş olması nedeniyle
"denendi" sayılmaz. Her deneme bir **kopya belgede** yapılır.

Sütunlar: **W** Windows Microsoft 365 · **M** Mac Microsoft 365 · **O** Word Online.
Hücre değerleri: `—` denenmedi · `✓` geçti (tarih, sürüm) · `✗` kaldı (KI numarası) ·
`y/d` bu platformda yok.

**Zorunlu** satırlar kararlı sürüm ölçütüdür (`docs/SURUM.md` §3): en az W ve M'de `✓`
olmadan sürüm `-rc` kalır. Ayrıntılı deneme yönergesi: `docs/WORD-DENEME.md` §5.

Son güncelleme: 0.4.0-rc.1 adayı. Bu listedeki hiçbir satır henüz gerçek Word'de denenmedi.

## Kurulum, güncelleme, kanal

| # | İşlev | Nasıl | Zorunlu | W | M | O |
|---|---|---|---|---|---|---|
| K1 | Kurulum satırı | `kur.html`'deki satır; şeritte "Künye" sekmesi çıkar | evet | — | — | y/d |
| K2 | Word Online manifest yükleme | `kur.html` → manifesti indir → Eklentimi Karşıya Yükle | evet | y/d | y/d | — |
| K3 | Güncelleme sonrası kütüphane | yeni sürümle ilk açılış; kayıt sayısı aynı | evet | — | — | — |
| K4 | Şerit değişince uyarı | "yeniden kurun" uyarısı ve kurulum satırının yeniden çalışması | evet | — | — | y/d |
| K5 | Deneme kanalı yan yana | `deneme/kur.html`; iki sekme ("Künye", "Künye (deneme)") birlikte; deneme kütüphanesi boş başlar, kararlı kütüphane değişmez | evet | — | — | — |
| K6 | Kaldırma | `KUNYE_KALDIR=1`; yalnız o kanal kalkar, belge atıfları durur | hayır | — | — | y/d |
| K7 | Pencere açılıyor (CSP) | Künye ve Vefeyât sekmeleri; katalog araması; DOI sorgusu | evet | — | — | — |
| K8 | Yerleşik veri deneme kanalında | denemede DİA/katalog araması sonuç verir (veri `../data/`'dan) | evet | — | — | — |

## Atıf ve kaynakça

| # | İşlev | Nasıl | Zorunlu | W | M | O |
|---|---|---|---|---|---|---|
| A1 | Dipnota atıf, otomatik güncelleme | araya atıf ekle, dipnot sil; ilk/sonraki atıf ve a.mlf. kendiliğinden düzelir | evet | — | — | — |
| A2 | Çok ciltli eser, cilt/sayfa | "Cilt" alanı; DİA maddesinde cilt bir kez | evet | — | — | — |
| A3 | Bir dipnotta birden çok kaynak | "; " ile ayrılır; sonraki atıfta kısa biçim | evet | — | — | — |
| A4 | Açıklamalı dipnot | açıklama metni ve içindeki atıf; güncellemede açıklama değişmez | evet | — | — | — |
| A5 | Kaynakça | imleç sonda → Kaynakça; Türkçe sıralama (ayn ve el- yok sayılır) | evet | — | — | — |
| A6 | Elle düzenlenen atıf | atıf metnini Word'de değiştir; Künye üzerine yazmaz; Denetim'de "Elle yazılanı koru" / "Künye'nin metnine dön" | evet | — | — | — |
| A7 | Stil değiştirme | dipnotlu ↔ metin içi; iki atıflı dipnot tek "(…; …)" olur, geri döner | evet | — | — | — |
| A8 | Metin içi İSNAD | "(Kara, 2005: 45)"; tarihsiz eserde "ts." | hayır | — | — | — |
| A9 | Metin kutusu | imleç metin kutusundayken atıf reddedilir | hayır | — | — | — |
| A10 | Word 2016/2019 | dipnot yerine metne ekleme (WordApi 1.5 yok), KI-019 | hayır | — | — | y/d |

## Mevcut belgeler

| # | İşlev | Nasıl | Zorunlu | W | M | O |
|---|---|---|---|---|---|---|
| B1 | Başka atıf programıyla yazılmış belge | İncele ve karşılaştır → Künye kopyasını indir. Özgün belgede eski alanlar çalışıyor. Kopyayı kaydedip yeniden açınca atıflar düzenlenebiliyor, dipnot numaraları ve kaynakça yerinde | evet | — | — | — |
| B2 | O programda elle düzenlenmiş atıf | çeviride yazıldığı gibi kalır; iletide sayısı | evet | — | — | — |
| B3 | El yazısı dipnotları tara | tam/kısa künye, a.g.e., Bk., yazma eser 77b, âyet; açıklamalar değişmez | evet | — | — | — |
| B4 | El yazısı dipnot çevirisi | taradıktan sonra araya dipnot ekleyip çevir; yanlış dipnota yazmaz | evet | — | — | — |
| B5 | Seçili kaynakçayı oku | hepsi okununca Künye kaynakçası gelir | hayır | — | — | — |
| B6 | Başkasının belgesi | yedekli belge başka bilgisayarda; kayıtlar kendiliğinden eklenmez | evet | — | — | — |
| B7 | Teslim temizliği | "Düz Metne Çevir" sonrası `customXml`'de Künye verisi kalmaz | evet | — | — | — |

## Aktarım ve eşitleme

| # | İşlev | Nasıl | Zorunlu | W | M | O |
|---|---|---|---|---|---|---|
| D1 | RDF içe aktarma | atıf programından RDF; koleksiyon, not, etiket gelir | evet | — | — | — |
| D2 | Dışa aktarma kayıp bildirimi | RIS/BibTeX dışa aktar; iletide taşınamayan bilgiler sayılır | hayır | — | — | — |
| D3 | Yeniden içe aktarma | RIS'i geri al; mevcut kayıtların notu, etiketi, alanları silinmez | evet | — | — | — |
| D4 | Çevrimiçi kütüphane eşitleme | al, gönder, çakışma; atıf sistemi seçimi korunur | hayır | — | — | — |
| D5 | Künye yedeği | tam yedek al, başka profile geri yükle | evet | — | — | — |

## Diğer

| # | İşlev | Nasıl | Zorunlu | W | M | O |
|---|---|---|---|---|---|---|
| X1 | Fotoğraftan / PDF'ten ekle | iç kapak fotoğrafı, makale PDF'i | hayır | — | — | — |
| X2 | Şahıslar tablosu, EI3 | İngilizce belgede adlar EI3 | hayır | — | — | — |
| X3 | Vefeyât sekmesi | ölüm tarihi ekleme; Künye atıfı içindeki ad ilk geçiş sayılmaz | evet | — | — | — |
| X4 | Klavye kısayolları, paylaşılan çalışma zamanı | KI-016; henüz yok | hayır | y/d | y/d | y/d |
| X5 | Şerit genişliği | dar ekranda gruplar küçülür, kesilmez (KI-017) | hayır | — | — | — |
