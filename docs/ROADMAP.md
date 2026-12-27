# Künye yol haritası

Bu dosya ürün vizyonunu, evreleri ve kalıcı kimlikli iş paketlerini tutar. İş paketlerinin
güncel statüsü `docs/PROGRESS.md`'de, kabul kriterleri `docs/ACCEPTANCE.md`'dedir. Kimlikler
değişmez: bir iş paketi iptal edilirse kimliği "İptal" notuyla kalır, yeniden kullanılmaz.

## Strateji (2026-12-16, ADR-0007)

Aktif hedef, Microsoft Word için ilahiyat, İslâm araştırmaları ve beşerî bilimlerde Zotero'dan
daha hızlı, güvenilir ve kapsamlı bir akademik yazım ve araştırma eklentisidir. Bütün temel
özellikler masaüstü uygulaması kurulmadan çalışır. Masaüstü geliştirmesi **askıdadır**: kodu,
prototipleri, testleri ve belgeleri korunur, yeni iş yapılmaz (aşağıda "Askıya alınanlar").

Yeni iş paketleri `W<evre>.<sıra>` kimliğini taşır (W1–W6). Eski E0–E6 ve K kimlikleri,
statüleri ve geçmiş kayıtları korunur; hangi eski paketin hangi yeni pakete devredildiği
"Eski kimliklerin eşlemesi" tablosundadır. Masaüstünde yazılmış bileşenlerin Word'de yeniden
kullanımı: `docs/WORD-YENIDEN-KULLANIM.md`.

## Vizyon

Künye; kaynakları, şahısları, eserleri, pasajları, ilmî görüşleri, argümanları ve bunların
ilişkilerini ortak bir veri modeli ve çekirdek üzerinde yönetir. Word eklentisinin sekiz temel
üstünlüğü ve onları taşıyan evreler:

| # | Üstünlük | Evre |
| --- | --- | --- |
| 1 | Büyük akademik belgelerde olağanüstü hızlı atıf ekleme | W1, W2 |
| 2 | Kapsamlı ve doğrulanmış yerleşik bibliyografik katalog | W3 (katalog toplama K hattında) |
| 3 | İleri düzey Vefeyât ve eser otorite sistemi | W3, W5 |
| 4 | Klavye merkezli akademik yazım | W2 |
| 5 | Word içinde kaynaklı fişleme ve literatür araştırması | W4 |
| 6 | İlmî tahkik ve metin mukayesesi | W5 |
| 7 | Akademik terim ve transkripsiyon denetimi | W3 |
| 8 | Editöryal denetim ve teslim hazırlığı | W6 |

## Bugün Word'de olanlar

"Var" kodda ve testte olan demektir; gerçek Word doğrulaması ayrıca `docs/PROGRESS.md`'de ve
`docs/GERCEK-WORD-KONTROL.md`'de. Kararlı kanal 2026-12-16'da `v0.5.0-beta.3.11`.

| Bileşen | Bugün | Yeni evre |
| --- | --- | --- |
| Atıf, kaynakça, İSNAD 2 / APA 7 / Chicago 18, otomatik dipnot güncelleme, artımlı motor, çalışma kipleri | Var; taklit Word'de uçtan uca. Gerçek Word'de kullanıcı kullanıyor, sistemli doğrulama yok | W1.02–W1.05 |
| Atıf yaşam döngüsü (Adım 12): bitişik atıflar, atıf içinden ekleme, tekrar önleme, silme/taşıma/geri alma, önizleme | Var (AC-ATIF-1…8) | W1.05 |
| Sözlük madde atıfları ve sözlük tanıma | Var (AC-SOZ-1…8) | W1.05 |
| Teslim öncesi belge denetimi, eser kullanım haritası, atıf asistanı | Var (AC-ATIF-9…14) | W1.05; W2.02, W2.03, W6.03 temeli |
| Başka programın atıflarını ayrı DOCX'e dönüştürme, karma belge, eski yedeği ayırma | Var (AC-ATIF-17…22) | W1.05, W1.08 |
| Eski belge dönüştürme (el yazısı dipnot, kaynakça, metin içi) | Var | W1.05 |
| Kişisel kütüphane, içe/dışa aktarma, çevrimiçi eşitleme, geri yükleme noktaları | Var (IndexedDB) | W1.08 |
| Yerleşik katalog: DİA, kitap, makale, Şâmile | Var; parçalı statik dizin (toplama K hattında) | W3.01, W3.02 |
| Vefeyât (gömülü): ölüm tarihi, ad yazımı, döküm, toplu düzeltme, şahıs dizini, EI3 | Var | W1.06, W3.03 |
| Şahıslarım, şahıs kartı, alfabeler arası ad arama (Adım 11, 11D, 11H) | Var | W3.03 |
| Fotoğraftan/PDF'ten künye (OCR) | Var (ilk kullanımda yüklenir) | W3.06 |
| Kararlı/deneme kanalı, kurulum betikleri, şerit uyarısı | Var | W1.09 |
| Künye ID çekirdeği (eser, baskı, nüsha, pasaj) | Çekirdekte var, Word yüzeyi yok | W3.04, W4.02 |
| Fiş, Pasaj, Meclis, Radar, Köprü, Tahkik, Mizan, Editör | Yok | W4–W6 |

## Evreler

Evreler sırayla tamamlanır; katalog hattı (K) güvenli olduğu ölçüde paralel sürer. Bir evre
şu üç koşul olmadan tamamlanmış sayılmaz: (1) iş paketlerinin zorunlu kabul kriterleri
karşılanmış, (2) o evrenin paketlerine bağlı açık P0/P1 sorun yok, (3) evrenin gerektirdiği
gerçek Word testleri `docs/GERCEK-WORD-KONTROL.md`'de kaydedilmiş. Düşük riskli, onaylanmış iş
paketlerinde onay beklenmez; büyük mimari değişiklik, veri geçişi ve yayın kullanıcıya sorulur.

Bütün evrelerde geçerli şartlar: 700–1.500 sayfalık belgelerde performans gerilemesi yok
(ölçümle, `docs/BENCHMARKS.md`); büyük işlemler yalnız istendiğinde çalışır; her Office.js
özelliğinin platform ve Word sürümü desteği W1.07 matrisinde kayıtlı; şerit ve pencere gereksiz
düğmeyle doldurulmaz; temel özellikler ücretli yapay zekâ API'sine bağlı değildir.

W2–W6 tanımları başlangıç tanımıdır. Her paket başlarken mevcut kod incelenir, kabul
kriterleri `docs/ACCEPTANCE.md`'ye yazılır; adı tek başına kapsamı belli etmeyen paketlerin
(işaretli: ¹) kapsamı iş başlamadan kullanıcıyla kesinleşir.

### Evre 1 — Kusursuz atıf motoru, gerçek Word performansı, güvenlik ve doğruluk

| Kimlik | İş paketi | Devraldığı | Bağımlılık |
| --- | --- | --- | --- |
| W1.01 | Gerçek Word doğrulama turu: Windows M365 önce, sonra Mac ve Word Online; kontrol listesinin zorunlu satırları kayıtla doldurulur | E1.08 | kullanıcı katılımı |
| W1.02 | Gerçek Word performansı: 700, 1.000 ve 1.500 sayfalık deneme belgelerinde atıf ekleme, güncelleme, kaynakça, kaydetme; Word süresi ve Künye süresi ayrı | E2.02, E2.07 | W1.01 |
| W1.03 | Büyük belgede pencere tepkisi: uzun işlerin dilimlenmesi (donma yok), atıf önizlemesi ve arama ≈100 ms | E2.04 (kalan), E2.06 | — |
| W1.04 | Atıf biçimi doğruluğu: İSNAD 2 kılavuzunun kalan farkları, serbest künye, metin içi; APA 7 ve Chicago 18 gerileme kümesi | E1.05 | — |
| W1.05 | Atıf yaşam döngüsü ve belge bütünlüğü: Adım 12, sözlük ve dönüştürme yollarının (AC-ATIF-1…22, AC-SOZ-1…8) gerçek Word kapanışı ve bulunan hataların giderilmesi | E2.03, Adım 12 | W1.01 |
| W1.06 | Vefeyât'ın Word güvenilirliği: seçim okuma, `Word.run` sonuç kaybı, büyük belgede döküm ve denetim | E4.04 (Word kısmı) | W1.01 |
| W1.07 | Office.js destek matrisi: her özelliğin gerektirdiği API kümesi; Word 2016/2019/2021/M365, Mac, Online; çalışma anında özellik denetimi ve açıklamalı geri çekilme | yeni | — |
| W1.08 | Güvenlik, mahremiyet ve veri bütünlüğü kapanışı: CSP, belge mahremiyeti ve IndexedDB'nin gerçek Word'de (WebView2, WKWebView) doğrulanması; yedek ve geri yükleme | E1.03, E1.04, E1.10, E1.11 | W1.01 |
| W1.09 | Yayın ve kurulum güvenilirliği: kararlı/deneme kanalı, etiket ve geri dönüş disiplini (tek yayın sorumlusu), kurulum betiklerinin Windows ve Mac'te doğrulanması | E1.06, E1.07 | — |
| W1.10 | Tezi başka atıf programından taşıma: dipnot metni aynen, yeni atıflar kısa künyeyle, eksiksiz kaynakça (kullanıcı isteği 2026-12-22) | yeni (temel: AC-ATIF-17…20) | W1.05 |

### Evre 2 — Künye Komut, dipnot hafızası, atıf pusulası, akıllı iç atıflar, kaynaklandırma görevleri

| Kimlik | İş paketi | Devraldığı | Bağımlılık |
| --- | --- | --- | --- |
| W2.01 | Künye Komut: klavyeden açılan tek komut satırı (ara, ekle, cilt/sayfa, git, güncelle); paylaşılan çalışma zamanı ve kısayollar | E1.09 | W1.07 |
| W2.02 | Dipnot hafızası: belgede ve kullanıcının önceki atıflarında yazılmış kaynak + konum + açıklama birlikte hatırlanır, yeniden kullanılır | yeni (temel: atıf asistanı AC-ATIF-11/12) | W1.05 |
| W2.03 | Atıf pusulası¹: imlecin olduğu yerde kaynağın belgedeki kullanımı, ilk/sonraki atıf durumu ve sıradaki biçim | yeni (temel: eser kullanım haritası AC-ATIF-13/14) | W1.05 |
| W2.04 | Akıllı iç atıflar: "bk. yukarıda, dn. …, s. …" gibi belge içi göndermeler alan olarak tutulur, numara değişince güncellenir | E5.04 | W1.05 |
| W2.05 | Kaynaklandırma görevleri: metinde kaynak bekleyen yerler işaretlenir, liste hâlinde izlenir, teslimden önce bildirilir | yeni | W1.05 |
| W2.06 | Hızlı atıf: katalogdaki ya da yapıştırılan künyedeki eser, kütüphaneye eklenmeden Künye Komut'tan tek Enter ile dipnot olur (kullanıcı isteği 2026-12-22) | yeni | W2.01, W3.02 |

### Evre 3 — Bibliyografik katalog, Vefeyât, Künye ID, Istılah, kaynak doğrulama

| Kimlik | İş paketi | Devraldığı | Bağımlılık |
| --- | --- | --- | --- |
| W3.01 | Katalog kaydında köken, son doğrulama tarihi, kullanıcı hata bildirimi; veri lisansı kararı (KI-030) | E4.01 | K.01, K.02 |
| W3.02 | Üç katmanlı arama: kişisel kütüphane, yerleşik katalog, haricî kaynaklar | E4.02 | W1.03 |
| W3.03 | Vefeyât şahıs otoritesi Word'de: kalıcı kimlik, çok dilli yazım, bağlamsal teşhis, şahıs kartı | E4.04, E4.07, E4.08 | W1.06 |
| W3.04 | Künye ID Word yüzeyi: eser, baskı, nüsha kimlikleri; katalogla ortak kimlik | E4.05, E4.06 | W3.03 |
| W3.05 | Istılah: akademik terim ve transkripsiyon denetimi (DİA/İSNAD çevriyazısı, ż kuralı, EI3) | yeni | W1.04 |
| W3.06 | Kaynak doğrulama: künyenin katalog ve haricî kayıtla karşılaştırılması, eksik/çelişen alanların bildirimi | E4.03 (bibliyografik kısım) | W3.01 |
| W3.07 | Kitap adları denetimi: metindeki eser adlarının yazılışı ve italikliği | yeni (kullanıcı isteği 2026-12-27) | W3.05 |

### Evre 4 — Künye Fiş, Pasaj, Şâmile, Meclis, Radar

| Kimlik | İş paketi | Devraldığı | Bağımlılık |
| --- | --- | --- | --- |
| W4.01 | Künye Fiş: Word içinde kaynaklı fişleme (alıntı, konum, not), fişten atıf | E5.01 (Word'de) | W3.04 |
| W4.02 | Pasaj: eser içi pasaj kaydı ve atıfa bağlanması (Künye ID pasaj düzeyi, sayfa eşlemesi) | E4.05 (pasaj), yeni | W4.01 |
| W4.03 | Şâmile¹: Şâmile kayıtlarıyla çalışma (künye, bölüm, Arap harfli arama); metin kullanımı lisans incelemesinden sonra | yeni | W3.02 |
| W4.04 | Meclis¹: kapsamı kullanıcıyla kesinleşecek (öneri: görüş, delil ve itirazların kaynaklı kaydı) | E5.03 (öneri) | W4.01 |
| W4.05 | Radar¹: literatür takibi; yeni makale ve kitapların izlenen konu ve dergilere göre gösterilmesi | E6.03, K.08 ("Yeni") | W3.02 |

### Evre 5 — Künye Köprü, Tahkik, baskı eşleştirme, nakil zinciri, Mizan

| Kimlik | İş paketi | Devraldığı | Bağımlılık |
| --- | --- | --- | --- |
| W5.01 | Künye Köprü¹: kapsamı kullanıcıyla kesinleşecek (öneri: masaüstü olmadan dış araç ve kaynaklarla veri alışverişi) | E3.07 (öneri, askıda) | W3.02 |
| W5.02 | Tahkik: bibliyografik ve ilmî kaynak doğrulama, nüsha ve metin mukayesesi | E4.03, E5.05 | W4.02 |
| W5.03 | Baskı eşleştirme: baskılar arası pasaj ve sayfa eşlemesi | E5.06 | W4.02, W3.04 |
| W5.04 | Nakil zinciri: bir bilginin kaynaktan kaynağa aktarımının kaynaklı kaydı ve kronolojik tutarlılık | E5.07 | W3.03, W4.02 |
| W5.05 | Mizan¹: kapsamı kullanıcıyla kesinleşecek | — | W5.02 |

### Evre 6 — Künye Editör, dergi profilleri, kaynakça çapraz denetimi, revizyon raporu, teslim sihirbazı, beta

| Kimlik | İş paketi | Devraldığı | Bağımlılık |
| --- | --- | --- | --- |
| W6.01 | Künye Editör: belge yazım kuralları denetimi | E6.01 | W1.04, W3.05 |
| W6.02 | Dergi profilleri: dergi ve kurum yazım kuralları paketleri (kullanıcı isteğiyle öne alındı 2026-12-22) | E6.01 (kısım) | — |
| W6.03 | Kaynakça çapraz denetimi: dipnot ↔ kaynakça ↔ kütüphane tutarlılığı | yeni (temel: AC-ATIF-9/10) | W1.05 |
| W6.04 | Revizyon raporu: iki sürüm arasında atıf ve kaynak değişikliklerinin raporu | yeni | W6.03 |
| W6.05 | Teslim sihirbazı: denetim, temizlik ve dışa aktarmanın tek akışta toplanması | yeni (temel: teslim temizliği, belge denetimi) | W6.01, W6.03 |
| W6.06 | Beta sürümü: kararlı beta ölçütleri, gerçek Word doğrulaması tamam, sürüm notları | E1.06 (kısım) | W1–W6 |

## Eski kimliklerin eşlemesi

| Eski | Yeni | Not |
| --- | --- | --- |
| E0.01 | — | Proje hafızası; bu belgeyle sürer |
| E1.01, E1.02 | — | Kapandı / denetim bekliyor; yeni pakete taşınmadı |
| E1.03, E1.04, E1.10, E1.11 | W1.08 | Gerçek Word doğrulaması W1.08'de |
| E1.05 | W1.04 | |
| E1.06, E1.07 | W1.09 | |
| E1.08 | W1.01 | |
| E1.09 | W2.01 | |
| E2.01 | — | Ölçüm altyapısı; W1.02 kullanır |
| E2.02, E2.07 | W1.02 | |
| E2.03, E2.05 | W1.05 | Gerçek Word kapanışı |
| E2.04, E2.06 | W1.03 | |
| E3.01 | — | Ortak çekirdek kuralı sürer (ADR-0001, `test/core-boundary.test.ts`); paket askıda |
| E3.02–E3.07 | — | **Askıda** |
| E4.01, E4.02 | W3.01, W3.02 | |
| E4.03 | W3.06, W5.02 | |
| E4.04, E4.07, E4.08 | W3.03 (Word kısmı W1.06) | Masaüstü otorite deposu askıda |
| E4.05, E4.06 | W3.04, W4.02 | |
| E5.01 | W4.01 | Word içinde, masaüstüsüz |
| E5.02 | — | Askıda (Künye Hafıza masaüstü veri tabanına bağlıydı); W2.02 ayrı ve dar kapsamlı |
| E5.03 | W4.04 (öneri) | |
| E5.04 | W2.04 | |
| E5.05 | W5.02 | |
| E5.06 | W5.03 | |
| E5.07 | W5.04 | Word yüzeyi; masaüstü ilişki ekranı askıda |
| E5.08 | — | **Askıda** (masaüstü PDF ve tam metin dizinine bağlı) |
| E5.09 | — | **Askıda** (masaüstü Atlas) |
| E6.01 | W6.01, W6.02 | |
| E6.02 | — | Sonra değerlendirilecek (W3.02'den sonra) |
| E6.03 | W4.05 | |
| E6.04 | — | **Askıda** (masaüstü veri tabanına bağlı) |
| E6.05 | — | Sonra; isteğe bağlı, ücretli API şartı yok |
| E6.06 | — | Sürekli iş; her evrede Türkçe, Arapça, İngilizce gözetilir |
| K.01–K.08 | — | Değişmedi; ayrı katalog oturumunun işi |

## Askıya alınanlar

ADR-0007 ile 2026-12-16'dan itibaren: E3.02–E3.07, E5.08, E5.09, E6.04 ve E4.04/E4.05/E5.07'nin
masaüstü kısımları (SQLite otorite deposu, masaüstü ilişki ekranı). Askıdaki paket son
statüsüyle durur; tamamlanmış sayılmaz. Kod: `desktop/`, `connector/`, masaüstü iş akışı
`.github/workflows/masaustu-uygulama.yml`. Masaüstüne bağlı bilinen sorunlar `docs/KNOWN-ISSUES.md`
"Masaüstü askısı" bölümünde.

## Önceki iş paketleri (E0–E6)

Kimlikleri ve tanımları değişmeden korunur. Statüleri `docs/PROGRESS.md`'de.

#### E0 — Proje hafızası

| Kimlik | İş paketi | Bağımlılık |
| --- | --- | --- |
| E0.01 | Kalıcı talimatlar, yol haritası, kabul kriterleri temeli, ilerleme takibi | — |

#### E1 — Teknik sağlamlaştırma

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

#### E2 — Performans mühendisliği

| Kimlik | İş paketi | Bağımlılık |
| --- | --- | --- |
| E2.01 | Benchmark altyapısı: sentetik büyük belge (5.000–20.000 atıf), Künye işlem maliyetinin Word'den ayrı ölçümü, sonuçların BENCHMARKS'a yazılması | E1.01 |
| E2.02 | Gerçek Word'de ölçüm: pencerede ölçüm kaydı (Word çağrısı / Künye işlemi ayrımı), büyük tez kopyasında | E2.01, E1.08 |
| E2.03 | Hızlı atıf ekleme: yeni atıfta tüm belge okunmadan yalnız etkilenen atıfların biçimlenmesi | E2.01 |
| E2.04 | Artımlı güncelleme motoru: değişiklik algılama, kısmi okuma, güvenli önbellek | E2.01 |
| E2.05 | Çalışma kipleri: hızlı yazım, akıllı güncelleme, nihai denetim | E2.04 |
| E2.06 | Arama ve atıf önizleme ≈100 ms (kütüphane + yerleşik katalog) | E2.01 |
| E2.07 | Zotero ile karşılaştırmalı ölçüm | E2.02 |

#### E3 — Masaüstü uygulaması (askıda, ADR-0007)

2026-12-16'dan beri askıda. Kod, test ve belgeler korunur; yeni geliştirme ve masaüstü sürümü yok.

| Kimlik | İş paketi | Bağımlılık |
| --- | --- | --- |
| E3.01 | Ortak çekirdek: `src/core` ve `vefeyat/src/core`'un Word'den bağımsız paket olarak ayrılması | E1.01, E2.04 |
| E3.02 | Fizibilite: Electron ve Tauri, SQLite yerel veri tabanı, Word eklentisiyle veri paylaşımı | E3.01 |
| E3.03 | Yerel veri tabanı katmanı (Word eklentisi masaüstü kapalıyken de çalışır) | E3.02 |
| E3.04 | Künye Desktop iskeleti | E3.03 |
| E3.05 | Word ↔ Desktop güvenli eşitleme: periyodik, boşta, eklenti masaüstünü hiç beklemez (ADR-0004 ek karar) | E3.04 |
| E3.06 | PDF okuyucu, işaretleme, tam metin arama | E3.04 |
| E3.07 | Künye Connector: tarayıcıdan kaynak toplama | E3.05 |

#### E4 — Akademik veri altyapısı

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

#### E5 — Özgün araştırma araçları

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

#### E6 — Akademik ekosistem

| Kimlik | İş paketi | Bağımlılık |
| --- | --- | --- |
| E6.01 | Künye Editör: belge ve dergi yazım kuralları denetimi | E1.05 |
| E6.02 | Atıf otopilotu | E4.02 |
| E6.03 | Literatür keşfi | E4.02 |
| E6.04 | Açık API ve MCP | E3.03 |
| E6.05 | İsteğe bağlı yapay zekâ (zorunlu değil, ücretli API şartı yok) | E6.04 |
| E6.06 | Arapça ve İngilizce arayüz | E1.01 |

## K — Katalog hattı (paralel, değişmedi)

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

Evre 1. Önerilen sıra: W1.01 (kullanıcıyla gerçek Word turu; W1.05, W1.06, W1.08 bunun
kayıtlarını kullanır) ile paralel W1.07 (destek matrisi) ve W1.03 (donma ve önizleme); ardından
W1.02 ölçümü, W1.04 kalan İSNAD farkları, W1.09 yayın düzeni. Açık iş paketleri ve
kriterleri `docs/ACCEPTANCE.md` "Evre 1".
