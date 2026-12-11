# Künye yol haritası

Bu dosya ürün vizyonunu, evreleri ve kalıcı kimlikli iş paketlerini tutar. İş paketlerinin
güncel statüsü `docs/PROGRESS.md`'de, kabul kriterleri `docs/ACCEPTANCE.md`'dedir. Kimlikler
değişmez: bir iş paketi iptal edilirse kimliği "İptal" notuyla kalır, yeniden kullanılmaz.

## Vizyon

Künye; kaynakları, şahısları, eserleri, pasajları, ilmî görüşleri, argümanları ve bunların
ilişkilerini ortak bir veri modeli ve çekirdek üzerinde yöneten bir araştırma ekosistemi olacak.
Bileşenler birbirinden kopuk programlar değildir; aynı atıf motorunu, veri modelini ve veri
erişim katmanını kullanır.

## Vizyon ile bugünkü durum

"Var" bugün kodda ve testte olan demektir; gerçek Word doğrulaması ayrıca `docs/PROGRESS.md`'de.

| Bileşen | Bugün | İş paketi |
| --- | --- | --- |
| Künye Word: atıf, kaynakça, İSNAD 2/APA 7/Chicago 18, otomatik dipnot güncelleme, denetim, eski belgeleri dönüştürme (el yazısı dipnot, kaynakça, metin içi, başka programın atıfları) | Var (0.3.0-dev). Taklit Word'de uçtan uca test; gerçek Word'de kısmen denendi | E1.08, E2.* |
| Kişisel kütüphane: koleksiyon, etiket, not, ek, arama, içe/dışa aktarma, çevrimiçi kütüphane eşitleme, geri yükleme noktaları | Var; IndexedDB + belgede sıkıştırılmış kopya | E1.03, E1.04 |
| Künye Katalog | Var: 17.601 DİA maddesi, kitap kataloğu (README'de 174.880; son derlemede 208.941 kayıt), DergiPark/TR Dizin/İSAM makaleleri; parçalı statik dizin | K.*, E4.01, E4.02 |
| Vefeyât | Var: ölüm tarihi ekleme, ad yazımı denetimi, döküm, toplu düzeltme, DİA bağlantısı, şahıs dizini, EI3; Künye'ye gömülü | E4.04, E5.07 |
| Fotoğraftan/PDF'ten kaynak ekleme (OCR) | Var (Tesseract.js, pdf.js; ilk kullanımda yüklenir) | — |
| Kurulum ve güncelleme | Betikle kurulum (Windows PowerShell, Mac), kurulum sayfası, şerit değişince uyarı | E1.06, E1.07 |
| Künye Desktop, yerel veri tabanı | Yok | E3.* |
| Künye ID (eser, baskı, nüsha kimlikleri) | Ortak çekirdek var (Adım 11, `src/core/otorite/`, ADR-0006); hiçbir yüzeye bağlanmadı. Katalogda kaynak kimliğinden türetilen kalıcı kayıt numaraları var | E4.05 |
| Künye Fiş, Hafıza, Argüman, Mukayese, Tahkik, Editör | Yok | E4.03, E5.*, E6.01 |
| Künye Connector (tarayıcı) | Yok | E3.07 |
| PDF okuma, işaretleme, tam metin arama | Yok (pencerede yalnız PDF'ten künye okuma) | E3.06 |
| Künye AI / MCP | Yok | E6.04, E6.05 |
| Arapça ve İngilizce arayüz | Yok (arayüz Türkçe; İngilizce atıf ve EI3 ad yazımı var) | E6.06 |

## Evreler

Evreler sırayla tamamlanır; katalog hattı (K) güvenli olduğu ölçüde paralel sürer. Bir evre,
iş paketlerinin hepsi "Tamamlandı" olmadan ve açık kritik/yüksek sorun varken bitmiş sayılmaz.

### E0 — Proje hafızası

| Kimlik | İş paketi | Bağımlılık |
| --- | --- | --- |
| E0.01 | Kalıcı talimatlar, yol haritası, kabul kriterleri temeli, ilerleme takibi | — |

### E1 — Teknik sağlamlaştırma

| Kimlik | İş paketi | Bağımlılık |
| --- | --- | --- |
| E1.01 | Kapsamlı teknik denetim: kod, mimari, veri akışları, güvenlik yüzeyi, hata yolları; bulgular KNOWN-ISSUES'a | E0.01 |
| E1.02 | Bağımlılık güvenliği: açık güvenlik uyarıları giderilir, CI'da bağımlılık denetimi | — |
| E1.03 | Belge mahremiyeti: belgedeki kütüphane kopyası yalnız belgede kullanılan kaynaklar; kapatınca ve teslim temizliğinde kopya silinir | E1.01 |
| E1.04 | Veri bütünlüğü ve yedekleme: IndexedDB kaybı, belge kopyasından geri yükleme, birleştirme, geri yükleme noktaları, çökme anında yarım yazma | E1.01 |
| E1.05 | İSNAD doğruluğu: kılavuz kaynakça örneklerinin tamamı, serbest künyede cilt/sayı, klasik müellif ad yapıları | E1.01 |
| E1.06 | Kararlı sürüm yönetimi: kararlı ve deneme kanalı, sürüm etiketi, sürüm notları, geri dönüş | E1.02 |
| E1.07 | Kurulum güvenilirliği: Windows/Mac betiklerinin gerçek doğrulaması; imzalı dağıtım ve Microsoft Marketplace yolunun değerlendirmesi | E1.06 |
| E1.08 | Gerçek Word doğrulama programı: kontrol listesi, sonuç kaydı, büyük tez kopyasıyla deneme | E0.01 (kullanıcı katılımı gerekir) |
| E1.09 | Paylaşılan çalışma zamanı (SharedRuntime) ve klavye kısayolları | E1.08 |
| E1.10 | Arayüz güvenliği: not temizleyicisi, bağlantı adresi süzgeci, içerik güvenliği politikası (denetimde eklendi: F-01, F-05, F-06) | E1.01 |
| E1.11 | Dönüştürme ve konum güvenliği: dipnot çevirisinde hedef doğrulama, metin kutusu/üstbilgi, karışık not sırası (denetimde eklendi: F-04, F-16, F-17) | E1.01 |

### E2 — Performans mühendisliği

| Kimlik | İş paketi | Bağımlılık |
| --- | --- | --- |
| E2.01 | Benchmark altyapısı: sentetik büyük belge (5.000–20.000 atıf), Künye işlem maliyetinin Word'den ayrı ölçümü, sonuçların BENCHMARKS'a yazılması | E1.01 |
| E2.02 | Gerçek Word'de ölçüm: pencerede ölçüm kaydı (Word çağrısı / Künye işlemi ayrımı), büyük tez kopyasında | E2.01, E1.08 |
| E2.03 | Hızlı atıf ekleme: yeni atıfta tüm belge okunmadan yalnız etkilenen atıfların biçimlenmesi | E2.01 |
| E2.04 | Artımlı güncelleme motoru: değişiklik algılama, kısmi okuma, güvenli önbellek | E2.01 |
| E2.05 | Çalışma kipleri: hızlı yazım, akıllı güncelleme, nihai denetim | E2.04 |
| E2.06 | Arama ve atıf önizleme ≈100 ms (kütüphane + yerleşik katalog) | E2.01 |
| E2.07 | Zotero ile karşılaştırmalı ölçüm | E2.02 |

### E3 — Masaüstü uygulaması

Güvenlik, kararlılık ve performans sorunları (E1, E2) giderilmeden başlanmaz.

| Kimlik | İş paketi | Bağımlılık |
| --- | --- | --- |
| E3.01 | Ortak çekirdek: `src/core` ve `vefeyat/src/core`'un Word'den bağımsız paket olarak ayrılması | E1.01, E2.04 |
| E3.02 | Fizibilite: Electron ve Tauri, SQLite yerel veri tabanı, Word eklentisiyle veri paylaşımı | E3.01 |
| E3.03 | Yerel veri tabanı katmanı (Word eklentisi masaüstü kapalıyken de çalışır) | E3.02 |
| E3.04 | Künye Desktop iskeleti | E3.03 |
| E3.05 | Word ↔ Desktop güvenli eşitleme: periyodik, boşta, eklenti masaüstünü hiç beklemez (ADR-0004 ek karar) | E3.04 |
| E3.06 | PDF okuyucu, işaretleme, tam metin arama | E3.04 |
| E3.07 | Künye Connector: tarayıcıdan kaynak toplama | E3.05 |

### E4 — Akademik veri altyapısı

| Kimlik | İş paketi | Bağımlılık |
| --- | --- | --- |
| E4.01 | Katalog kaydında kaynak kökeni, son doğrulama tarihi ve kullanıcının hata bildirimi | K.01 |
| E4.02 | Üç katmanlı arama: kişisel kütüphane, yerleşik katalog, haricî kaynaklar | E2.06 |
| E4.03 | Künye Tahkik: bibliyografik ve ilmî kaynak doğrulama | E4.01 |
| E4.04 | Vefeyât şahıs otoritesi: kalıcı şahıs kimlikleri, çok dilli ad ve transkripsiyon, bağlamsal teşhis | E1.01 |
| E4.05 | Künye ID: eser, baskı ve yazma nüsha kimlikleri; tahkik ve neşirlerin ayrılması | E4.04 |
| E4.06 | Katalog ile Vefeyât'ın ortak şahıs kimlikleri | E4.04, E4.05 |
| E4.07 | Word'de şahıs kartı: biyografi, kendi eserleri ve baskıları, hakkındaki araştırmalar, biyografik kaynaklar, ilgili fişler (Adım 11D) | E4.04, E4.06 |
| E4.08 | Uluslararası yazım ve eşleştirme: DİA, EI3, IJMES, Arapça; çağdaş araştırmacılarda ORCID ve açık kayıtlar (Adım 11H) | E4.04 |

### E5 — Özgün araştırma araçları

| Kimlik | İş paketi | Bağımlılık |
| --- | --- | --- |
| E5.01 | Künye Fiş: akademik fişleme | E3.03 |
| E5.02 | Araştırma projeleri ve Künye Hafıza | E5.01 |
| E5.03 | Künye Argüman: görüş, delil, itiraz | E5.01 |
| E5.04 | Akıllı dipnotlar | E2.05 |
| E5.05 | Künye Mukayese: metin ve pasaj karşılaştırma | E3.06 |
| E5.06 | Baskılar arası pasaj ve sayfa eşleştirme | E4.05, E5.05 |
| E5.07 | Vefeyât ileri: şahıs-eser, hoca-talebe, silsile, ihtilaflı bilgi, kronolojik tutarlılık, tabakat motoru | E4.04 |
| E5.08 | Tabakat motoru pilotu: izinli neşirlerden Hanefî fukahâsı indeksi, doğrulanmış cilt/sayfa, karşılaştırma, Fiş ve Tahkik'e aktarma (Adım 11F) | E5.07 |
| E5.09 | Vefeyât Atlası (masaüstü): ağ, silsile, kronoloji, coğrafya, kurumlar; belirsizlik gösterimi (Adım 11G) | E5.07, E3.04 |

### E6 — Akademik ekosistem

| Kimlik | İş paketi | Bağımlılık |
| --- | --- | --- |
| E6.01 | Künye Editör: belge ve dergi yazım kuralları denetimi | E1.05 |
| E6.02 | Atıf otopilotu | E4.02 |
| E6.03 | Literatür keşfi | E4.02 |
| E6.04 | Açık API ve MCP | E3.03 |
| E6.05 | İsteğe bağlı yapay zekâ (zorunlu değil, ücretli API şartı yok) | E6.04 |
| E6.06 | Arapça ve İngilizce arayüz | E1.01 |

### K — Katalog hattı (paralel)

Ayrı zamanlanmış oturumun işidir; günlüğü `docs/KATALOG-ILERLEME.md`, yöntemi
`docs/BIBLIYOGRAFIK-KATALOG.md` ve `docs/ILAHIYAT-KATALOG-ALGORITMASI.md`.

| Kimlik | İş paketi | Bağımlılık |
| --- | --- | --- |
| K.01 | Türkiye ilahiyat ve genel kitap kataloğu (ISAM, K10plus, DNB, Crossref, yayınevleri) | — |
| K.02 | Türkiye akademik makaleleri (DergiPark, TR Dizin, İSAM) | — |
| K.03 | Lisansüstü tezler | E1.01 (lisans incelemesi) |
| K.04 | Arapça klasik ve modern İslâmî eserler | E4.05 |
| K.05 | Yazma eser nüshaları | E4.05 |
| K.06 | Uluslararası İslâm araştırmaları literatürü | K.02 |
| K.07 | Ansiklopedi maddeleri ve kitap bölümleri | K.01 |
| K.08 | DergiPark'ın tamamı ve sürekli güncelleme (kullanıcı kararı 2026-12-11; aşağıda) | K.02 |

**K.08 kararı.** Kullanıcı: "Öncelik her zaman ilahiyat ama tüm makaleler olmalı"; DergiPark tam
olmalı ve en geç ayda bir güncellenmeli; yeni makaleler eklentide ve masaüstünde "Yeni" diye
görünmeli. Kitaplar sonra. Önerilen tasarım (iş başlarken kesinleşir, katalog alanına dokunmadan
önce kullanıcıya sorulur):

- Toplama merkezde: zamanlanmış iş (haftalık) DergiPark OAI-PMH'den yalnız son turdan beri
  eklenen/değişen kayıtları alır; her kullanıcının masaüstü ayrıca toplamaz. Eklenti yeni
  makaleleri masaüstüne ihtiyaç duymadan doğrudan yayın adresinden alır.
- Tamlık: her turda dergi başına DergiPark kayıt sayısı katalogla karşılaştırılır, eksik dergi
  raporlanır ve sonraki turda tamamlanır.
- Öncelik: ilahiyat dergileri önce toplanır, aramada önce gelir ve eklentinin yerleşik
  kataloğunda kalır; öteki alanlar ayrı parçalarda.
- "Yeni": her kayda kataloğa eklenme tarihi yazılır; eklenti ve masaüstü son bakıştan sonra
  gelenleri "Yeni" diye gösterir, "Yeni makaleler" listesi takip edilen dergilerle süzülebilir.
- Veri kanalı: katalog güncellemesi kod sürümünden ayrı yayımlanır (bugün veri yalnız kararlı
  sürüm etiketiyle ulaşıyor); kod değişmez, eklenti küçük fark dosyasını boşta alır. Her turun
  onaysız yayımlanması için kullanıcının bir kerelik genel onayı gerekir (yalnız veri).
- Açık sorular: bütün DergiPark (>1 milyon makale) GitHub Pages'in 1 GB sınırını aşar (bugün
  yerleşik veri ≈530 MB); ilahiyat dışı parçaların barındırma yeri ölçülerek seçilir. DergiPark
  üstverisinin yeniden dağıtım şartları `docs/BIBLIYOGRAFIK-KATALOG.md`'de doğrulanır.

## Sıradaki adım

E1.01 denetim raporu hazır (`docs/AUDIT-E1.md`); statüsü `docs/PROGRESS.md`'de (bağımsız denetimden sonra kapanır). Adım 2 için önerilen sıra: E1.10, E1.03, E1.02,
E1.11, E2.01 (yalnız ölçüm altyapısı, P0 performans bulgusu nedeniyle öne alındı), E1.06, E1.04,
E1.05; E1.08 kullanıcı katılımıyla paralel.
