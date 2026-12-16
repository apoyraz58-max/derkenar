# Adım 9 elle deneme kılavuzu: PDF merkezi ve Künye Connector

Otomatik testler Linux kabında, yapay PDF'lerle ve Playwright'ın Chromium'uyla yapıldı
(`docs/RAPOR-ADIM-9A.md`, `docs/RAPOR-ADIM-9B.md`). Bu kılavuz, yalnız gerçek makinede ve gerçek
tarayıcıda yapılabilecek denemeleri sıralar. Sonuçlar aşağıdaki tablolara yazılır; denenmemiş
satır boş kalır, "geçti" sayılmaz.

Kişisel veri: denemede kendi kitaplarınızı ve kütüphanenizi kullanabilirsiniz, ama dosyalar,
ekran görüntüleri ve kütüphane verisi depoya konmaz. Sorun bildirirken yalnız davranışı ve
(paylaşılabiliyorsa) yayımlanmış bir eserin adını yazın.

## Hazırlık

1. **Künye Masaüstü (Windows):** GitHub → Actions → "masaustu-uygulama" → `main`'deki son başarılı
   çalıştırma → yapıt `kunye-masaustu-windows-x64-imzasiz`. Paket imzasızdır; SmartScreen
   uyarısında "Ek bilgi → Yine de çalıştır" (`docs/MASAUSTU-DAGITIM.md`).
2. **Künye Connector:** aynı çalıştırmanın `kunye-connector-paketlenmemis` yapıtı (içinde
   `chrome/` ve `firefox/`), ya da depoda `npm run build:connector` → `connector/dist/`.
   Kurulum adımları `connector/README.md`.
3. Masaüstünde Eşitleme → "Connector bağlantısını aç" → "Eşleştirme kodu göster"; kodu eklentiye
   yazın.

## A. Künye Connector (KI-091)

Her satırı Chrome, Edge ve Firefox'ta ayrı deneyin. "Beklenen" sütunu ölçüttür.

| # | Deneme | Beklenen |
| --- | --- | --- |
| C1 | Eklentiyi yükleyin; araç çubuğu simgesine tıklayın (herhangi bir makale sayfasında) | Pencere açılır, Künye logosu görünür; sayfa yalnız tıklamayla okunur |
| C2 | İlk "Masaüstüne bağlan" | Tarayıcı 127.0.0.1 erişim izni sorar; izin verilmezse bağlanmaz, künye yine indirilebilir |
| C3 | Yanlış kod, sonra doğru kod | Yanlışta "kod yanlış"; doğruda eşleşir, masaüstündeki listede tarayıcı görünür |
| C4 | DergiPark makalesi | Başlık, yazarlar, dergi, cilt/sayı, sayfa, yıl, DOI doğru; alanların kaynağı yazılı |
| C5 | DİA maddesi | Künye yerleşik DİA kataloğundan; madde yazarı ve cilt doğru |
| C6 | Yayıncı sayfası (Brill, Springer, Taylor & Francis ya da benzeri) | Başlık, yazar, DOI doğru; özet varsa gelir |
| C7 | DSpace/açık arşiv kaydı (ör. bir üniversite deposu) | Dublin Core alanları doğru; yazar adları doğru bölünmüş (KI-092) |
| C8 | Kütüphane kataloğu (COinS kullanan, ör. WorldCat ya da bir OPAC) | Kitap: başlık, yazar, yayınevi, yer, yıl, ISBN |
| C9 | Üstverisi olmayan sayfa (ör. bir haber sitesinin ana sayfası) | "künye bilgisi … bulunamadı" uyarısı; uydurma künye yok |
| C10 | C4'teki makaleyi kaydedin, sonra aynı sayfada yeniden açın | İlk kayıtta tek kayıt; ikincide "zaten var", ikinci kayıt açılmaz |
| C11 | Erişime açık bir makalede "PDF'yi de indir" | PDF masaüstünde ek olarak görünür, okuyucuda açılır |
| C12 | Erişimi kapalı (abonelik isteyen) bir makalede PDF | İndirilmez, künye yine kaydedilir; çerez gönderilmediği için erişim duvarı aşılmaz |
| C13 | Masaüstü kapalıyken "Dosya olarak indir" ve "Panoya kopyala" | Dosya Word'deki Künye'de içe aktarılır; panodaki CSL JSON yapıştırılabilir |
| C14 | Masaüstünde bağlantıyı kaldırın, eklentiden kaydetmeyi deneyin | "Masaüstü bu eklentiyi tanımıyor: yeniden eşleştirin." iletisi; yeni kodla yeniden bağlanılabilir |
| C15 | Tarayıcının ağ panelinde (F12 → Ağ, eklenti penceresinde) istekleri izleyin | Yalnız eklentinin kendi dosyaları ve 127.0.0.1 |

## B. PDF araştırma merkezi (KI-083, KI-086, KI-087, KI-088)

| # | Deneme | Beklenen |
| --- | --- | --- |
| P1 | Metinli, 300+ sayfalık bir kitap PDF'si ekleyin, açın, hızla kaydırın | Akıcı kaydırma; açılış birkaç saniyeyi geçmez; Görev Yöneticisi'nde Künye'nin belleğini not edin |
| P2 | Ön sayfaları Roma rakamlı kitapta sayfa düzeltmesi (ör. fiz. 15 → 1) | Basılı sayfa göstergesi ve fişlerdeki sayfa doğru |
| P3 | Önekli numaralı ek bölüm (ör. "A-1"): Önek alanına "A-" yazın ya da numarayı "A-1" diye yazın (KI-085) | Bölüm listesinde ve fişlerde "A-1, A-2…" |
| P4 | Taranmış Türkçe kitap: "Metin tanıma (OCR)…" | Metin aranabilir olur; OCR işareti görünür; hataları not edin |
| P5 | Taranmış Arapça kitap (nesih) | Aranabilirlik; sözcük aralarının düşüp düşmediğini not edin |
| P6 | Osmanlıca (nesih/talik) taranmış sayfa | Doğruluğu not edin; OCR sonucunu sayfa görüntüsüyle karşılaştırmadan fişe almayın |
| P7 | Parola korumalı PDF | Anlaşılır hata ya da parola sorusu; uygulama çökmez |
| P8 | Bozuk (yarım indirilmiş) PDF | Anlaşılır hata; dizin "hata" durumunda; diğer PDF'ler etkilenmez |
| P9 | Döndürülmüş sayfalı PDF | Sayfa doğru yönde; seçim ve işaret yerinde |
| P10 | İşaretleri dışa aktarın, PDF'yi silip yeniden ekleyin, işaret dosyasını içe aktarın | İşaretler geri gelir; başka PDF'ye aktarmada uyarı |
| P11 | Seçimden fiş, fişten Word'e atıf (dosya paketiyle eşitleme) | Atıfta basılı sayfa; "a.g.e." ve ölüm tarihi yok |
| P12 | Kaynaklar arası tam metin araması (Türkçe şapkasız, Arapça harekesiz) | Eşleşmeler bulunur |
| P13 | Yerleşik katalogda PDF bağlantılı makale bulun ve PDF aç düğmesine basın | Tarayıcıda doğru PDF açılır, kütüphaneye kayıt eklenmez |
| P14 | İki yerel PDF ekli kaydı seçip ayrıntıların üstünden ikinci cildi açın | Künye okuyucusu ikinci dosyayı açar |
| P15 | Katalogda karşılığı olan bağlantısız makalede PDF bul düğmesine basın | Eşleşme varsa PDF aç düğmesi gelir, kayıt değişmez |

## Sonuç tabloları

Tarih, sürüm (masaüstü "Hakkında" ya da yapıtın çalıştırma numarası), işletim sistemi ve
tarayıcı sürümünü yazın. Sonuç: geçti / kaldı / kısmen; kaldıysa kısa açıklama.

### Connector

| # | Chrome | Edge | Firefox | Not |
| --- | --- | --- | --- | --- |
| C1 | | | | |
| C2 | | | | |
| C3 | | | | |
| C4 | | | | |
| C5 | | | | |
| C6 | | | | |
| C7 | | | | |
| C8 | | | | |
| C9 | | | | |
| C10 | | | | |
| C11 | | | | |
| C12 | | | | |
| C13 | | | | |
| C14 | | | | |
| C15 | | | | |

### PDF merkezi

| # | Sonuç | Süre / bellek | Not |
| --- | --- | --- | --- |
| P1 | | | |
| P2 | | | |
| P3 | | | |
| P4 | | | |
| P5 | | | |
| P6 | | | |
| P7 | | | |
| P8 | | | |
| P9 | | | |
| P10 | | | |
| P11 | | | |
| P12 | | | |
| P13 | | | |
| P14 | | | |
| P15 | | | |

Sonuçlar gelince `docs/PROGRESS.md` (E3.06, E3.07), `docs/ACCEPTANCE.md` ve ilgili
`docs/KNOWN-ISSUES.md` satırları güncellenir.
