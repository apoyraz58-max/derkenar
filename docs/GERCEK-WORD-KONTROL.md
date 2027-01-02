# Gerçek Word kontrol listesi

Kararlı sürümden önce gerçek Word'de denenmesi gereken işlevler. Buradaki hiçbir satır
taklit Word'de (Playwright + sahte Office.js, `npm run smoke`) geçmiş olması nedeniyle
"denendi" sayılmaz. Her deneme bir **kopya belgede** yapılır.

Sütunlar: **W** Windows Microsoft 365 · **M** Mac Microsoft 365 · **O** Word Online.
Hücre değerleri: `—` denenmedi · `✓` geçti (tarih, sürüm) · `✗` kaldı (KI numarası) ·
`y/d` bu platformda yok.

**Zorunlu** satırlar kararlı sürüm ölçütüdür (`docs/SURUM.md` §3): en az W ve M'de `✓`
olmadan sürüm `-rc` kalır. Ayrıntılı deneme yönergesi: `docs/WORD-DENEME.md` §5.

0.5.0 öncesi kısa tur: `docs/SON-DENEME.md`.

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

## Güvenlik ve veri bütünlüğü (W1.08)

Her satır bir **kopya belgede** ya da gerçek paketteki sentetik belgelerle denenir
(`dist/kunye-gercek-word-paketi.zip`); kişisel kütüphane ve tez kullanılmaz. Belge içi denetim
için kopyanın uzantısı `.zip` yapılıp `customXml/item*.xml` dosyalarına bakılır.

| # | İşlev | Nasıl | Zorunlu | W | M | O |
|---|---|---|---|---|---|---|
| G1 | Kütüphane gömülmez | atıflı belgeyi kaydet; `customXml` içinde `https://apoyraz58-max.github.io/derkenar/library` ad alanı yok, atıf durumunda not, etiket, hesap adı yok (KI-003) | evet | — | — | — |
| G2 | Eski kütüphane yedeğinin temizliği | 0.2 dönemi yedekli bir kopya: yalnız AC-ATIF-22 koşullarında kalkar; korumalı, imzalı ya da değişmiş kopyada dokunulmaz; metin ve diğer XML aynı kalır | evet | — | — | — |
| G3 | Yedek ve geri yükleme | tam yedek al, yeni profilde geri yükle; kayıt, koleksiyon, not, Şahıslar sayıları aynı (D5 ile birlikte) | evet | — | — | — |
| G4 | Sürüm yükseltmede veri | eski sürümle kayıt ekle, yeni sürüme geç (K3); kayıtlar ve belge atıfları okunur, veri tabanı adı `derkenar` | evet | — | — | — |
| G5 | Tarayıcı deposu hatası | Word Online'da özel pencere ya da depolama kapalı: Künye açılır, hatayı açıkça söyler, belgeye yazmaz | hayır | y/d | y/d | — |
| G6 | Eşitleme çakışması | aynı kaydı iki yerde değiştir, eşitle (D4): sessiz üzerine yazma yok, seçim sorulur | hayır | — | — | — |
| G7 | Elle düzeltilmiş atıf | bir dipnotu Word'de elle değiştir (A6), güncelle ve Nihai denetim: metin korunur, bildirilir | evet | — | — | — |
| G8 | Zararlı kaynakça dosyası | paketteki `guvenlik/zararli.json`, `.ris`, `.bib` dosyalarını içe aktar, birini belgeye ekle, kaynakça oluştur: betik çalışmaz, uyarı penceresi açılmaz, `javascript:` / `data:` / `vbscript:` / `file:` adresi bağlantı olmaz, `<script>` metni düz yazı görünür, Word hata vermez, 200.000 karakterlik başlıkta bölme donmaz (atıfta "…" ile kesilir) | evet | — | — | — |
| G9 | Kesilen güncelleme | Hızlı yazımda atıf ekle, güncelleme bitmeden Word'ü kapat; yeniden aç: geçici atıflar listelenir, kesinleştirilir, dipnot kaybolmaz | evet | — | — | — |

Taklit Word ve birim testi karşılıkları: G1 `test/privacy.test.ts`; G2 `test/legacycleanup.test.ts`;
G3 `test/backup.test.ts`; G8 `test/zararli-veri.test.ts` (içe aktarma, kaçırma, adres süzgeci,
denetim karakteri, uzun alan); G9 `npm run bench:word` "kesilen güncelleme" evresi. Bunlar gerçek
Word denemesinin yerini tutmaz.

## Diğer

| # | İşlev | Nasıl | Zorunlu | W | M | O |
|---|---|---|---|---|---|---|
| X1 | Fotoğraftan / PDF'ten ekle | iç kapak fotoğrafı, makale PDF'i | hayır | — | — | — |
| X2 | Şahıslar tablosu, EI3 | İngilizce belgede adlar EI3 | hayır | — | — | — |
| X3 | Vefeyât sekmesi | ölüm tarihi ekleme; Künye atıfı içindeki ad ilk geçiş sayılmaz | evet | — | — | — |
| X4 | Klavye kısayolları, paylaşılan çalışma zamanı | prototip `manifest-kisayol.xml`; adımlar `docs/KISAYOL-PROTOTIPI.md` "Gerçek Word'de denenecekler" (KI-016) | hayır | — | — | — |
| X5 | Şerit genişliği | dar ekranda gruplar küçülür, kesilmez (KI-017) | hayır | — | — | — |
