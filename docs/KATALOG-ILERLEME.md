# Katalog ilerleme günlüğü

Saatlik zamanlanmış çalışma bu dosyayı okuyarak kaldığı yerden devam eder. Yeni girdiler en üste eklenir. Yöntem ve kaynak ayrıntıları `docs/BIBLIYOGRAFIK-KATALOG.md` dosyasında, anlık görüntü özetleri `data/catalog/snapshots/` altındadır.






## 2026-12-19 — İhtilaflı baskılar da yayımlanır (kullanıcı kararı: "İşaretleyip yayımla")

- **Toplama oturumu için yapılacak:** `npm run catalog -- builtin-export --db <DB>` yeniden çalıştırılıp `data/builtin/kitap-N.jsonl.gz` yenilenmeli. Bu oturumda üretim veri tabanı yok; dosyalar yeniden üretilmedi, yayımlanmış veride henüz ihtilaflı kayıt yok.
- `builtinBooks` artık künye ya da katkı çelişkisi açık kalan baskıları atlamıyor (önceki sayımda 1.548). Bu baskılarda `BookRec`'in 15. öğesi ihtilaflı alanlar: `[alan, [[değer, kaynaklar], …]]`, ilk değer kayıtta gösterilen (kaynak önceliğiyle seçilen). Yalnız yerleşik kayda giren alanlar (başlık, yayınevi, yer, yıl, baskı, cilt, sayfa sayısı, dil) ve `creators:<rol>` ("Soyadı, Adı; …"). İki bağımsız kaynaklı ihtilaflı baskının `how` değeri `ihtilaf`.
- Kimlik çelişkisi (`identifier-conflict`, inceleme kuyruğu) değişmedi: o ham kayıtlar baskıya bağlanmadığı için yayımlanmaz.
- `builtin-export` çıktısına `disputed` sayısı eklendi. Kayıt numaraları (KTP…) değişmez; yalnız yeni baskılar eklenir.

## 2026-12-19 — Yayın paketlemesi: daha küçük parçalar (kullanıcı onayıyla, W3.01)

- Toplama dosyalarına (`data/builtin/*.jsonl.gz`, `data/catalog/`, toplayıcılar) dokunulmadı; kayıtlar, sıraları ve kimlikleri aynı. Değişen yalnız `scripts/builtin.ts` paketleyicisi ve aramanın okuyuşu (`src/core/sharded.ts`).
- Kayıt parçası 250 yerine 50 kayıt ve `r50/` klasöründe (`meta.records`); 64 KB'ı aşan dizin parçası bir harf uzun öneklere bölünür (`meta.split`). Eski meta okunmaya devam eder.
- Ölçüm (`scripts/bench-katalog.mjs`, 30 sorgu): sorgu başına ortanca 1.189 → 354 KB gzip; sonuçlar aynı. Site 629 → 700 MB (Pages denetimi 950 MB). Ayrıntı `docs/BENCHMARKS.md`.
- Toplama oturumu için: yeni kayıt eklemek değişmedi; derleme yeni düzeni kendisi üretir.

## 2026-12-17 — Şamile kartlarından eksik yayınevi ve yer (kullanıcı onayıyla)

- Sorun (kullanıcı örneği: İbn Emîru Hâc, et-Takrîr ve't-tahbîr, Şamile no. 21605): katalogda yalnız "1318/1900" vardı; kart "الطبعة: الأولى، بالمطبعة الكبرى الأميرية، ببولاق مصر ١٣١٦ - ١٣١٨ هـ" diyor (yayınevi ayrı alanda değil, baskı satırında). Dâru'l-Kütübi'l-İlmiyye'nin bu baskıyı ofsetle çoğalttığı kartta ayrıca yazılı.
- Tarihi olup yayınevi olmayan Şamile kayıtları (tez ve dergi dışında 269) shamela.ws kartlarından yeniden okundu. Çoğu gerçekten "بدون ناشر" / "-" / "*" / "حقوق الطبع للمؤلف" / "طبع على نفقة …": boş kaldı.
- 29 kayıtta kartta açıkça yazılı yayınevi ya da yer dolduruldu; yalnız boş alanlar, mevcut yazımlarla (ör. "el-Matbaatü’l-Kübra’l-Emîriyye", "Dâru İbn Kesîr", çok yayıncı " - " ile). Tahmin yok: "مصر" gibi yalnız ülke yazan yerler ve "طبع على نفقة" gibi yayıncı olmayanlar boş bırakıldı; birden çok baskı listeleyen kart (9231), tez kartı (13595) ve "شركة إس بي" (151045, yalnız yer) dokunulmadı.
- Tarih biçimi değişmedi (aralık yazılan kartlarda son yıl kalıyor, ör. 1318/1900); aralığı göstermek ayrı karar.
- Test: Takrîr kaydının yer/yayınevi/tarih/cilt sayısı. typecheck, 1.375 test geçti.

## 2026-12-06 — ISAM hukuk sınıfındaki İslam hukuku (kullanıcı kararı)

- Sorun (kullanıcı örneği: Sabri Erturhan): ISAM'da İslam hukuku kitaplarının bir kısmı 3xx sınıfında ("347.22 ERT.İ 2008" İslam ceza hukuku etrafındaki tartışmalar; "347.22 ERT.İ 2003" İslam ceza hukukunda içtima). Toplama sorgusu yalnız 2xx'i alıyordu. "Zina" ve "Temel Fıkıh Bilgileri" ISAM, K10plus ve DNB'de yok (yayınevi sitesi ya da Millî Kütüphane gerekir; Millî Kütüphane engelli).
- Kullanıcı kararı: "evet, başlık kuralıyla İslam hukuku kitaplarını say". Kural: ISAM 3xx kartı, başlığı İslam hukukunu adlandırıyorsa (İslam … hukuku, fıkıh/fıkh, şer'i/şeriat, mecelle, fetva, muamelat, vakıf hukuku, Islamic law) `isam-islam-hukuku:<sınıf>` konusu alır ve ilahiyat sayılır. Sınıf tek başına saydırmaz.
- Toplayıcı: `--shelf 3` (ISAM sınıfı) ve `--words` (kelime araması) eklendi; kelime araması kendi sorgu anahtarıyla kaldığı yerden sürer.
- Ölçüm: `--shelf 3 --words islam` toplam 10.010 kitap (≈201 sayfa, ≈17 saat). İlk sayfada 347.22 (fıkıh), 330.297 (İslam iktisadı), 320.297 (İslam siyaseti), 396.297 (İslam'da kadın), 332.8297 (İslami bankacılık), 377.8 (din eğitimi) sınıfları görüldü. Bu sorgu öncelikli toplanıyor; kalan diller (`--lang=-tur,-ota`, 185. sayfaya doğru) ondan sonra sürecek.
- Komut: `collect --source isam --file data/catalog/isam/din.jsonl --shelf 3 --words islam --limit 23`.
- typecheck, 319 test, build geçti.

## 2026-12-06 — Aynı ISBN'li yeni basımlar ayrı baskı; ilahiyat 34.057

- ISAM kimlik çakışmaları (3.082) teşhis edildi: başlık farkı 709, yalnız yıl farkı 589, hiçbiri tek başına değil (yazar/ikinci ISBN) 389, yayınevi 196 … Yıl farkı: aynı ISBN'le başka yılda yapılan basım (ör. "Din Üzerine", Sol 1995/2008; "Der Islam", TDV 1996/2010).
- Kural: başlık, yazar, yayınevi ve yer aynı, yıl farklıysa yeni basım ayrı baskı açılır ve kimliği paylaşır ("shared-identifier" bilgisi). Yer de farklıysa incelemede kalır. Test eklendi.
- Tam kurulum (ISAM sayfa 139'a kadar): 203.366 baskı (önce 202.121), 185.912 eser; ilahiyat 34.057 = doğrudan 32.795 + eser kanıtı 1.262. ISAM: 27.090 kayıt, 21.076 baskı, 3.423 eşleşme, 4.001 inceleme (önce 4.497). K10plus incelemesi 14.085 → 13.394.
- Başlık eşdeğerliği: "œ/æ/ß", baştaki sıfırlar ("02 - 04 Şubat") ve "Hz." = "Hazreti" aynı yazım sayılıyor (ISAM başlık farkı örneklerinden). Sonraki kurulumda uygulanır.
- Not: ISAM başlıklarında görülen "&ldquo;" ve kesik başlıklar ("Kur", "Le grand livre … de l") eski v1 kartlardandı; v1 kartların hepsi artık v2 ile yenilendi.
- Engel: Open Library API denemesi oturumun izin denetimine takıldı; kullanıcı kararı bekliyor.
- typecheck, 318 test, build geçti.

## 2026-12-06 — Eser kanıtıyla ilahiyat 33.326

- Kullanıcı: "geliştirmeye devam et, hedef tüm ilahiyat kitaplarını kataloglamak".
- Ölçüm 1 (ISAM kapsamı): Türkiye baskısı sayılmayan 10.304 v2 kartın yer dağılımı çıkarıldı. Neredeyse tamamı gerçekten yurt dışı (Beyrut 2.031, Riyad 672, Kahire 648, London 442 …) ya da yeri ve yayınevi yazılmamış ("[y.y.] : [y.y.]", 2.133). Kaçak tek Türkiye yazımı "Dârülhilâfetilaliyye" (38 kart; İstanbul): tanıma listesine eklendi, sonraki kurulumda uygulanır.
- Ölçüm 2 (eser düzeyi): ilahiyat sınıflı baskısı olan 28.248 eserde 1.089 sınıfsız ya da başka sınıflı baskı vardı (ör. Makâlât'ın 2009 ve 2013 TDV baskıları; Yunus Emre 1955). Örnekler elle incelendi: aynı metnin başka yıl/yayınevi baskıları. Bu baskılar artık eser kanıtıyla sayılıyor.
- Sonuç (aynı katalog, yeniden kurulum gerekmedi): ilahiyat 33.326 = doğrudan 32.237 + eser kanıtı 1.089. `catalog stats` iki sayıyı ayrı veriyor.
- typecheck, 316 test, build geçti.
- ISAM kalan diller dilimi (140–162) sürüyor.

## 2026-12-06 08:20 — Tam kurulum (kalan diller 93. sayfa)

- ISAM kalan diller (`--lang=-tur,-ota`, toplam 54.781): 93. sayfa tamam (4.650 kart), 94–116 dilimi sürüyor; din.jsonl 43.396 satır. v2 artışı ≥5.000 → tam kurulum yapıldı (yeni rol yazımları dahil).
- Sonuç: 202.121 baskı (önce 201.522), 185.875 eser; ilahiyat 32.237 (önce 31.638).
- ISAM: 27.017 Türkiye kaydı (önce 26.222), 20.550 baskı, 3.329 eşleşme, 4.497 inceleme. Arapça ağırlıklı yeni kartların çoğu yurt dışı baskısı (Beyrut, Kahire …), `--only-tr` ile dışarıda kalıyor; Türkiye payı ≈%17.
- Geçersiz ISBN 831.
- Sıradaki: dilimler sürsün; bir sonraki kurulum v2 kartları ≈36.950'yi geçince.

## 2026-12-06 07:50 — Zamanlanmış çalışma: ISAM rol yazımları

- ISAM kalan diller (`--lang=-tur,-ota`, toplam 54.781): 70. sayfa tamam, 71–93 dilimi sürüyor; din.jsonl 42.246 satır. Son kurulumdan beri v2 artışı ≈4.900 (<5.000) → bu dilim bitince tam kurulum.
- Katalog (son kurulum): 201.522 baskı, ilahiyat 31.638; ISAM 4.405 incelemede; geçersiz ISBN 831.
- Kalite işi: v2 ISAM sorumluluk cümlelerindeki rol önekleri sayıldı. Tanınmayan sık yazımlar eklendi: "çeviri" (366), "mütercimi" (122), "mütercimler" (42), "edit." (40), "haz.lar" (56) → ≈620 katkı cümlesi artık rol alıyor (sonraki kurulumda uygulanır). Belirsiz olanlar bilerek dışarıda: "red." (172), "tashih" (137), "i'dad" (102), "yay." (36), "şerh/şrh." (≈106; sistemde şârih rolü yok).
- typecheck, 315 test, build geçti.
- Sıradaki: dilim bitince commit + tam kurulum; ardından şârih rolü için çekirdek (zotero.ts) desteği değerlendirilebilir.

## 2026-12-06 — Osmanlıca bitti, kalan diller dışlamayla

- ISAM Osmanlıca (`--lang ota`) 51. sayfada bitti: 2.534 v2 kart. din.jsonl 38.796 satır.
- Dil sınırsız sorgu 1. sayfadan başlayıp Türkçe ve Osmanlıca kartları yeniden çekecekti (≈588 sayfa, ≈49 saat). Toplayıcıya dışlama eklendi: `--lang=-tur,-ota` (eşittirle yazılmalı). ISAM kabul etti: toplam 54.781 (84.160 − Türkçe − Osmanlıca ile örtüşüyor). İlk sayfa Arapça eserlerle geldi.
- Sıradaki: `collect --source isam --file data/catalog/isam/din.jsonl --lang=-tur,-ota --limit 23` dilimleri (≈1.096 sayfa). Kurulum: son kurulumdan beri v2 artışı ≈2.600 (<5.000), yeniden kurulum yok.
- Kalite işi: dışlama seçeneği ve testi; typecheck, 315 test, build geçti.

## Sıradaki adım

0. Yer bilgisi olmayan Crossref kitapları (6572 ISBN) için kapsam kanıtı gerekiyor. Bu ISBN’ler K10plus, DNB ve LoC’de bulunamadı (500 ve 40 ISBN’lik örneklemlerde sıfır isabet). LoC SRU servisi 210 numaralı portta çalışıyor ve vekil sunucu bu bağlantıyı kesiyor (`lx2.loc.gov:210`). Kalan yollar:
   - Yayınevi sitelerinin künye sayfaları. Bunun için kullanıcının alan adlarını onaylaması gerekir.
   - Kullanıcının bir kural kararı vermesi. Öneri: Crossref üye adresinin Türkiye olması ile ISBN’in Türkiye grubunda (978-975, 978-605, 978-625) olması birlikte kapsam kanıtı sayılabilir. Ancak KKTC yayınevleri de Türkiye ISBN ajansını kullanır. Bu nedenle kural otomatik uygulanmamalı, kullanıcıya sorulmalıdır.
1. İnceleme kuyruğu. Baskı numarası ayrıştırması tamamlandı. Kalan kimlik çelişkilerinin büyük bölümünde yayınevi adı farklı yazılmıştır (“İş Bankası Kültür Yayınları” ile “Türkiye İş Bankası Kültür Yayınları”, “Timaş” ile “Timas”). Kanıtlı bir yayınevi adı eşdeğerliği gerekir. Bunun için ISBN yayıncı öneki iyi bir dayanaktır, ancak önek tablosu izin listesi dışındadır. Ayrıca cilt ayrımı (“. 01” ve “. 02” gibi ekler) ele alınmalıdır.
3. DNB (`services.dnb.de`) ve Library of Congress (`lx2.loc.gov`) ile sayfa sayısı ve ISBN gibi eksik alanlar tamamlanmalı. Önce lisans ve kullanım koşulları doğrulanmalı.
4. Yeni açık kaynaklar değerlendirilmeli. Millî Kütüphane toplu verisi kurumla yazışma gerektirir. Bu adım kullanıcıya bildirilecek, otomatik yürütülmeyecek.

## Açık notlar

- Veritabanları konteynerde `work/` altındadır ve konteyner yenilenince silinir. Yeniden kurmak için `scripts/catalog-rebuild.sh` kullanılır. Betik eksik anlık görüntüleri indirir ve yaklaşık 6 dakika sürer. Crossref verisi zamanla değiştiğinden yeniden indirilen dosyanın özeti kayıttan farklı olabilir.
- Özgür 1277 (Yarman/Yaman) incelemede kalır.
- Ağ izin listesi dışındaki alan adları istenmez, bu dosyaya not edilir.

## Günlük

### 2026-12-03 07:55 UTC

- Zamanlanmış çalıştırma. ISAM toplayıcısı çalışmıyordu: 2 Aralık 21:35’ten sonra, oturum boşta kalınca konteynerle birlikte kapanmış. `setsid nohup` ile başlatılan bağımsız süreç konteyneri ayakta tutmuyor.
- Toplayıcı yeniden başlatıldı. Artık oturumun izlediği arka plan işi olarak, 2 saatlik dilimlerle (23 sayfa) çalışıyor; her dilim bitince yeniden başlatılıp veri commit edilecek.
- ISAM ilerlemesi: 3 sayfa, 150 kayıt (toplam 84.160). Katalog yeniden kurulmadı (artış küçük).
- Durum: 176.428 benzersiz baskı, 11.808 ilahiyat baskısı, 124 geçersiz ISBN.

### 2026-12-02 21:55 UTC

- **ISAM Kütüphanesi kaynağı eklendi.** Kullanıcı onayı 2 Aralık 2026’da alındı. Kaynak, ISAM’ın Yordam kataloğu (katalog.isam.org.tr).
  - Robots kuralları: istekler arası en az 300 saniye (Crawl-delay). Engellenen bot listesinde değiliz.
  - Yalnız herkese açık sonuç listeleri isteniyor; kayıt ayrıntı sayfası istenmiyor. Liste kartı şu alanları veriyor: başlık/sorumluluk, ana giriş (yazar), yer: yayınevi, yıl, sayfa, ISAM raf sınıflaması ve ISBN (kapak görselinin alt metni).
  - Kapsam: “Din” sınıfındaki (2xx) 84.160 kitap. 50’şer kayıtlık 1.684 sayfa ve istek başına 5 dakikayla yaklaşık 140 saat sürecek.
  - Toplayıcı: `scripts/isam-collect.sh`. Kaldığı yerden devam ediyor; son istek zamanını ayrı bir dosyada tutuyor. Veri commit edilebilsin diye `data/catalog/isam/din.jsonl` dosyasına yazıyor.
  - İçe aktarma `--only-tr` ile yapılıyor (yalnız Türkiye’de basılanlar). Ana giriş yazar sayılıyor. Editör ve mütercim yalnız sorumluluk bildiriminde açıkça yazılmışsa alınıyor (“haz.”, “yay. haz.”, “çev.”, “ed.”). ISAM raf sınıfı 2xx ilahiyat sayılıyor.
- İlk sayfa (50 kayıt) alındı. Arka planda toplama başladı.
- Testler: 270 geçti. Typecheck ve build temiz.
- **Sıradaki:** her çalıştırmada toplayıcının çalıştığını denetle; durmuşsa yeniden başlat. `data/catalog/isam/din.jsonl` dosyasını commit et; kataloğu yeniden kurup ilahiyat sayısını yaz.

### 2026-12-02 21:15 UTC

- **Yeni hedef (kullanıcı kararı):** önce Türkiye’de yayımlanmış tüm ilahiyat ve din bilimleri kitapları tamamlanacak, sonra diğer alanlara geçilecek. Uzun vadeli hedef 1 milyon baskı olarak kalıyor. Zamanlanmış görevin talimatı buna göre güncellendi.
- **Ölçüt:** MARC adaptörü artık kütüphane sınıflamasını `subject` kanıtı olarak saklıyor: BK, RVK, SSG/FID (084), DDC (082), LCC (050). Sınıflama İSNAD atıfına girmez ve alan çelişkisi üretmez. `isTheologyCode` şu kodları ilahiyat sayıyor: BK 11.*, RVK B*, SSG 0/1/6,22, FID RELBI, LCC BL–BX, DDC/DNB 2xx. `catalog stats` çıktısına `theology` sayısı eklendi.
- **Durum:** 176.428 benzersiz baskının 11.808’i kütüphane sınıflamasıyla ilahiyat ve din bilimleri. En büyük gruplar BK 11.84 (İslam’ın uygulaması, fıkıh) ve 11.83 (İslam düşüncesi). Crossref ve Özgür kayıtlarında sınıflama olmadığından bu sayı alt sınırdır.
- **Kaynak taraması:**
  - Open Library verisi CC0 lisanslı (123 bin Türkçe eser, yaklaşık 7.400 İslam konulu). Ancak toplu döküm dosyaları archive.org’da ve bu alan adı ağ politikasınca engelli. Arama API’si eser düzeyinde ve baskıları karıştırıyor; baskı düzeyi için eser başına `editions.json` isteği gerekiyor (yaklaşık 8.500 istek, saniyede 1).
  - ISAM Kütüphanesi (kutuphane.isam.org.tr, Yordam kataloğu) erişilebilir ve robots.txt dosyası yok. Türkiye’deki ilahiyat yayınlarının en kapsamlı kataloğu olabilir, ancak kullanıcı onayı olmadan toplu veri alınmayacak.
  - Engelli alan adları: mkutup.gov.tr (Millî Kütüphane), yayin.diyanet.gov.tr, archive.org.
- Testler: 266 geçti. Typecheck ve build temiz.
- **Sıradaki:** Open Library baskı adaptörü (ilahiyat konulu Türkçe eserlerin baskıları, yalnız Türkiye yayın yeri olanlar). ISAM için kullanıcı kararı bekleniyor.

### 2026-12-02 20:45 UTC

- Kullanıcı isteğiyle zamanlanmış görev günde iki çalıştırmaya seyreltildi (İstanbul saatiyle 10:47 ve 22:47). Sistem görevi kapatmıştı, yeniden açıldı.
- İSNAD “bozuk karakter” denetimi daraltıldı. Türkmence (ý’den sonra ünlü: “Geldiýew”, “Golýazmalar”), Çekçe, Slovakça (ě, ľ, á, í …) ve İzlandaca (“Indriðason”) adlar artık bozuk sayılmıyor. Gerçek 1254 kodlama hataları (“Kýlýç”, “TÜRKÝYE”, “Matbaasý”) yakalanmaya devam ediyor. Yerleşik kitap verisinde uyarı alan kayıt sayısı 23’ten 11’e indi; kalanların çoğu gerçek kaynak hatası.
- Kalan tekil sorun: “Çðnkü” gibi kayıtlarda ð, ü yerine yazılmış. Önerilen düzeltme (ğ) yanlış olabilir; bu kayıtlar uyarıyla birlikte elle düzeltilmeli.
- Katalog verisi değişmedi: 176.428 benzersiz baskı, 124 geçersiz ISBN.
- Testler: 265 geçti. Typecheck ve build temiz.

### 2026-12-02 13:45 UTC

- 28 Kasım 00:41 ile 2 Aralık 13:41 arasındaki 110 saatlik tetikleme bu oturuma geç ve toplu ulaştı. Oturumun işçi süreci bu sürede defalarca yeniden başladı. Hepsi tek bir kısa çalıştırma olarak ele alındı.
- Kullanıcının kota uyarısı nedeniyle yeni iş başlatılmadı. Katalog ve kod değişmedi, `work/katalog.sqlite` yerinde.
- Durum değişmedi: 176.428 benzersiz baskı, 124 geçersiz ISBN.
- Sıradaki: önceki girdideki küçük iş (`isnad:encoding` 23 baskı, `isnad:name-split` 14 ad). Saatlik görevin seyreltilmesi ya da durdurulması için kullanıcı kararı bekleniyor.

### 2026-11-27 23:45 UTC

- Saatlik çalıştırma kısa tutuldu: kullanıcı kotanın dolmak üzere olduğunu bildirdi. Katalog yeniden kurulmadı, kod değişmedi.
- Bu arada kullanıcı isteğiyle `main`’e alınanlar: yerleşik kitap veritabanının yenilenmesi (`f44df8a`), Atıf sekmesindeki yerleşik ve katalog satırlarına Düzenle düğmesi ve sağ tık (`e34b7e9`), künye düzenleyicisine kaydetme göstergesi (`1e58218`).
- Durum değişmedi: 176.428 benzersiz baskı, 164.213 eser, 124 geçersiz ISBN. İnceleme kodları: 7527 kapsam kanıtı eksikliği, 6495 kimlik çelişkisi, 4475 olası mükerrer, 2161 kapsam çelişkisi.
- Sıradaki (küçük, güvenli): `isnad:encoding` hatalı 23 baskı (bozuk Türkçe karakter) ve `isnad:name-split` 14 ad için kaynak kanıtına dayalı düzeltme incelemesi; ardından katalog güncellenince `builtin-export`.

### 2026-11-27 23:30 UTC

- Saatlik çalıştırma: İbranî takvimli yıllar milâdîye çevriliyor. Kataloğun verdiği karşılık varsa o yazılıyor (“5688 [1928]” → 1928). Yoksa yılın kapsadığı iki milâdî yıl yazılıyor (“5722” → 1961/1962). Matbaa öncesine düşen ya da kataloğun verdiği karşılıkla tutmayan yıllar (“5145”, “5658 [1913]”) incelemede kaldı.
- Kullanıcı bildirimiyle İSNAD düzeltmeleri:
  - MARC ön ad sırası. 700$a “Tiryaki, Bilgin Kübra” ile 245$c “Kübra Bilgin Tiryaki” ayrışınca başlık sayfası sırası alınıyor (kanıt yolu `+245$c`, 87 kayıt).
  - Crossref’te editör ve 4 ya da daha fazla yazar birlikte olan kitaplarda yazarlar bölüm yazarıdır. Bunlar katkıcı (`contributor`) olarak saklanıyor; atıf editörle yapılıyor.
  - Başlıkta parantezli ek (“Değişe(meye)n”) ve fazla birleşik nokta (“İnci̇li̇”) düzeltildi. Başlıktaki Arapça kitap adı artık bütün başlığı küçük harfte bırakmıyor.
  - Yerleşik kitap dışa aktarımında baskı alanı numaraya indirgeniyor (“Gözden geçirilmiş … 2. basım” → 2). İSNAD dipnotta baskıyı yazmaz, kaynakçada “2. Basım” yazar.
- Katalog yeniden kuruldu: 176.428 benzersiz baskı, 164.213 eser. `data/builtin/kitap-*.jsonl.gz` yeniden üretildi: 174.880 baskı, 11.565 satır değişti.
- Eksik alan oranları: baskı numarası %62,9, ISBN %48,3, sayfa sayısı %29,2, dil %8,4, yayınevi %8,1, tarih %1,5, yayın yeri %1,1.
- Testler: 265 geçti. Typecheck ve build temiz.
- Not: yerleşik veritabanı güncellemesi şimdilik yalnız çalışma dalında. Eklentiye yansıması için `main`’e alınması gerekiyor (kullanıcı onayı).

### 2026-11-27 22:30 UTC

- Kullanıcı isteğiyle: denetimi tamamlanan kitaplar, DİA ve makalelerle aynı düzende eklentinin yerleşik veritabanına eklendi. Bunun için `main` dalı çalışma dalına birleştirildi (çakışma yok).
- `npm run catalog -- builtin-export` komutu `data/builtin/kitap-1.jsonl.gz` ve `kitap-2.jsonl.gz` dosyalarını üretiyor (toplam 10 MB). İçerikte 174.880 baskı var. Kaynaklar arasında künye ya da katkı çelişkisi açık kalan 1548 baskı alınmadı.
- Doğrulama yolları: 168.398 kütüphane kataloğu kaydı (K10plus ya da DNB), 1227 iki bağımsız kaynakta tutan, 656 ortak WorldCat numaralı, 4599 yalnız yayınevi bildirimli (“tek kaynak”). Kayıt numarası (`KTP…`) kaynak kimliğinden türetiliyor ve yeniden kurulumda değişmiyor.
- Derleme kitap parçalarını üretiyor (6323 dizin, 700 kayıt parçası). Eklentinin Atıf sekmesi kitapları makalelerin yanında arıyor ve tek tıkla İSNAD kaydı olarak ekliyor.
- Katalog güncel kodla yeniden kuruldu: 176.428 benzersiz baskı, incelemede 21.435 kayıt, 124 geçersiz ISBN.
- Testler: 263 geçti. Typecheck ve build temiz.
- Not: katalog büyüdükçe veya düzeltildikçe `builtin-export` yeniden çalıştırılıp `data/builtin/kitap-*.jsonl.gz` commit edilmeli.

### 2026-11-27 08:50 UTC

- Yapılan: 30 rastgele baskıda İSNAD denetimi yapıldı. Kural gerektiren yeni bir sorun bulunmadı, yalnız kaynaktan gelen tekil yazım hataları görüldü. Kod değişmedi, katalog yeniden kurulmadı.
- Durum değişmedi: 176.429 benzersiz baskı, incelemede 21.434 kayıt, 124 geçersiz ISBN.
- Değerlendirme: otomatik denetim ve izinli kaynaklarda getiri çok düştü. Saatlik çalıştırmanın seyreltilmesi ve kullanıcı kararları bekleniyor.

### 2026-11-27 07:55 UTC

- Yapılan: yayın yeri bilinen yurt dışı şehir olan kabul edilmiş baskılar denetlendi (57). Bunların 56’sı ortak yayın, yani yayın yerleri arasında bir Türkiye şehri de var, kabul doğru. Tek hata “Frankfurt am Main” idi: çok kelimeli yazım yurt dışı listesindeki “frankfurt” ile eşleşmiyordu, düzeltildi. Tek kaydı etkilediği için katalog yeniden kurulmadı, değişiklik sonraki kurulumda uygulanacak.
- Durum değişmedi: 176.429 benzersiz baskı, incelemede 21.434 kayıt, 124 geçersiz ISBN.
- Testler: 240 geçti. Typecheck ve build temiz.

### 2026-11-27 07:20 UTC

- Yapılan: İSNAD denetimi sürdü. Yayınevi ve yerdeki “[u.a.]” katalogcu eki çıkarıldı (643 yayınevi). “s.a”, “o.J”, “n.d” gibi tarihsiz kısaltmaları tarih sayılmıyor (74 değer). İSNAD bunlarda “ts.” yazar. Parantezli tarih “(1983)” yalınlaştırıldı. Katalog yeniden kuruldu (9 dakika 39 saniye).
- Durum: 176.429 benzersiz baskı, 164.211 eser. OCLC ile bağlanan 1105 kayıt, bağlı bölüm 29.651.
- İncelemede 21.434 kayıt var: 7526 kapsam kanıtı eksikliği, 6496 kimlik çelişkisi, 4475 olası mükerrer, 2160 kapsam çelişkisi, 1232 birden çok ISBN ve 23 başlık eksikliği.
- 124 geçersiz ISBN kaydedildi.
- Eksik alan oranları: baskı numarası %62,9, ISBN %48,3, sayfa sayısı %29,2, dil %8,4, yayınevi %8,1, katkı %5,2, tarih %1,5, yayın yeri %1,1.
- Testler: 240 geçti. Typecheck ve build temiz.

### 2026-11-27 06:25 UTC

- Yapılan: “19XX-”, “20XX”, “18XX-” gibi belirsiz yıl yer tutucuları artık tarih sayılmıyor. İSNAD bu durumda “ts.” yazar, özgün değer ham kayıtta kalır (yaklaşık 2500 baskı). Başlıklardaki Almanca katalogcu cilt notları çıkarıldı (“[Schülerbd.]”, “[Hauptbd.]”, “[Text]”, 531 başlık).
- Geri alınan deneme: başlıkta “ / ” sonrasındaki sorumluluk bildirimini kesmek denendi. Bazı ders kitaplarında yazar yalnız bu bildirimde geçtiği için onlarca farklı kitap aynı başlığa düştü (“çok fazla aday”). Değişiklik geri alındı, sorumluluk bildirimi başlıkta kalıyor.
- Etki: tarihi yer tutucu olan ve aynı başlık-yazarla tarihli bir baskısı bulunan 523 kayıt artık ayrı baskı sayılmıyor, olası mükerrer olarak incelemede. Daha önce yalnız sahte tarih farkı yüzünden ayrı sayılıyorlardı.
- Durum: 176.445 benzersiz baskı (−523), 164.215 eser. OCLC ile bağlanan 1102 kayıt.
- İncelemede 21.430 kayıt var: 7526 kapsam kanıtı eksikliği, 6507 kimlik çelişkisi, 4458 olası mükerrer, 2160 kapsam çelişkisi, 1232 birden çok ISBN ve 23 başlık eksikliği.
- 124 geçersiz ISBN kaydedildi.
- Eksik alan oranları: baskı numarası %62,9, ISBN %48,3, sayfa sayısı %29,2, dil %8,4, yayınevi %8,1, katkı %5,2, tarih %1,5 (yer tutucular çıkarıldı), yayın yeri %1,1.
- Testler: 240 geçti. Typecheck ve build temiz.

### 2026-11-27 05:05 UTC

- Yapılan: İSNAD denetimi sürdü. Semt listesi kalan bileşik yerlerden genişletildi (Yenibosna, Harbiye, Vezneciler, Etiler, Vefa, Osmanbey, Konak vb. ve yazım varyantları). Bileşik yer yazımı kalan baskı 1888’den 1286’ya indi. Katalog yeniden kuruldu (8 dakika 53 saniye).
- Örneklemde görülen ama düzeltilmeyen tekil sorunlar: başlıkta K10plus katalogcu notu (“[Schülerbd.]”), “19XX-” biçiminde belirsiz tarih, Türkçe harfleri kaynakta kaybolmuş başlıklar (“Anlatmazsam Catlarim”). Sonuncusu kanıtsız düzeltme gerektirdiği için dokunulmadı.
- Durum: 176.968 benzersiz baskı, 164.354 eser.
- İncelemede 20.995 kayıt var: 7526 kapsam kanıtı eksikliği, 6585 kimlik çelişkisi, 3867 olası mükerrer, 2160 kapsam çelişkisi, 1232 birden çok ISBN ve 22 başlık eksikliği.
- 124 geçersiz ISBN kaydedildi.
- Eksik alan oranları: baskı numarası %63,0, ISBN %48,4, sayfa sayısı %29,4, dil %8,3, yayınevi %8,1, katkı %5,2, yayın yeri %1,1.
- Testler: 239 geçti. Typecheck ve build temiz.

### 2026-11-27 04:10 UTC

- Yapılan: İSNAD denetiminde semt düzeltmesinin bazı yazımları kaçırdığı görüldü. İSNAD şehir listesinde Üsküdar, Kadıköy, Fatih ve Beyoğlu da bulunduğu için “Üsküdar, İstanbul” il sanılıyordu. Ayrıca boşluksuz tire (“Cağaloğlu-İstanbul”) ve köşeli parantez (“Üsküdar, [Istanbul]”) tanınmıyordu. İl denetimi artık yalnız 81 ile bakıyor. Katalog yeniden kuruldu (8 dakika 34 saniye).
- Durum: 176.968 benzersiz baskı. Bileşik yer yazımı kalan baskı 1888 (çoğu “Konya - Ankara” gibi iki şehirli ya da yabancı yer).
- İncelemede 21.007 kayıt var: 7526 kapsam kanıtı eksikliği, 6597 kimlik çelişkisi (önceki 6760), 3867 olası mükerrer, 2160 kapsam çelişkisi, 1232 birden çok ISBN ve 22 başlık eksikliği.
- 124 geçersiz ISBN kaydedildi.
- Eksik alan oranları: baskı numarası %63,0, ISBN %48,4, sayfa sayısı %29,4, dil %8,3, yayınevi %8,1, katkı %5,2, yayın yeri %1,1.
- Testler: 239 geçti. Typecheck ve build temiz.

### 2026-11-27 03:15 UTC

- Yapılan: İSNAD denetimi sürdü. Kaynakta kesik gelen Osmanlı takvim notları onarıldı (“1343 [h” → “1343 [h]”, “1341 ([māl.]” → “1341 [māl.]”, 1377 baskı). Milâdî karşılık hesaplanmadı, çünkü kanıtsız veri olurdu. Yayın yeri yalnız “Turkey/Türkiye” olan kayıtlarda değer ülke kanıtı olarak saklanıyor, yer boş kalıyor (İSNAD “y.y.” yazar, 154 baskı). Başlıktaki “: :” tek iki noktaya indirildi. Katalog yeniden kuruldu (9 dakika 51 saniye).
- Durum: 176.968 benzersiz baskı, 164.354 eser. Kesik tarih kalmadı.
- İncelemede 21.163 kayıt var: 7526 kapsam kanıtı eksikliği, 6760 kimlik çelişkisi, 3867 olası mükerrer, 2160 kapsam çelişkisi, 1232 birden çok ISBN ve 22 başlık eksikliği.
- 124 geçersiz ISBN kaydedildi.
- Eksik alan oranları: baskı numarası %63,0, ISBN %48,4, sayfa sayısı %29,4, dil %8,3, yayınevi %8,1, katkı %5,2, yayın yeri %1,1.
- Testler: 239 geçti. Typecheck ve build temiz.

### 2026-11-27 02:20 UTC

- Yapılan: İSNAD denetiminde bir kapsam hatası görüldü. Ülke kodu Türkiye olan kayıtlarda yayın yerine hiç bakılmıyordu, örneğin Burkina Faso’da basılmış bir kitap kabul edilmişti. Ülke kodu Türkiye ve yer tanınmayan 2993 baskı incelendi. Bunların çoğu İstanbul ve Ankara’nın başka dillerdeki yazımları ya da ilçe adlarıydı. Tanıma listesi genişletildi ve bilinen yurt dışı yerler kapsam çelişkisi sayıldı. Katalog yeniden kuruldu (10 dakika 16 saniye).
- Durum: 176.968 benzersiz baskı (net −62; 301 yurt dışı baskı incelemeye alındı), 164.354 eser. Ülke kodu Türkiye olup yeri tanınmayan baskı sayısı 2993’ten 1191’e indi.
- İncelemede 21.170 kayıt var: 7526 kapsam kanıtı eksikliği, 6767 kimlik çelişkisi, 3867 olası mükerrer, 2160 kapsam çelişkisi, 1232 birden çok ISBN ve 22 başlık eksikliği.
- 124 geçersiz ISBN kaydedildi.
- Eksik alan oranları: baskı numarası %63,0, ISBN %48,4, sayfa sayısı %29,4, dil %8,3, yayınevi %8,1, katkı %5,2, yayın yeri %1,0.
- Testler: 238 geçti. Typecheck ve build temiz.

### 2026-11-27 00:55 UTC

- Saatlik çalıştırmalar (21:42–00:41) işçi süreci yeniden başlatıldığı için birikti ve tek bir çalıştırmada birleştirildi.
- Yapılan: kaynak metne gömülü MARC alt alan işaretleri temizlendi (yaklaşık 230 değer, örnek “Roman$dSelim Erdoğan”, “$nBarış Kitap”). `$b` alt başlık işareti olarak “: ” yazılıyor, diğer işaretlerden sonrası atılıyor. Katalog yeniden kuruldu (9 dakika 50 saniye). Artık artık kalmadı.
- Durum: 177.030 benzersiz baskı, 164.422 eser. OCLC ile bağlanan 1089 kayıt, bağlı bölüm 29.651.
- İncelemede 20.921 kayıt var: 7593 kapsam kanıtı eksikliği, 6753 kimlik çelişkisi, 3864 olası mükerrer, 1859 kapsam çelişkisi, 1234 birden çok ISBN ve 22 başlık eksikliği.
- 124 geçersiz ISBN kaydedildi.
- Eksik alan oranları: baskı numarası %63,0, ISBN %48,4, sayfa sayısı %29,4, dil %8,3, yayınevi %8,1, katkı %5,2, yayın yeri %1,0.
- Testler: 238 geçti. Typecheck ve build temiz.
- Değerlendirme: izinli kaynaklarda ve otomatik kurallarda kazanç küçülüyor. Saatlik çalıştırma her seferinde yaklaşık 10 dakikalık yeniden kurulum harcıyor. Kullanıcı kararları (yayınevi alan adları, Crossref kuralı, kimliksiz çiftler, KKTC) gelene kadar sıklığın azaltılması önerilir.

### 2026-11-26 21:10 UTC

- Yapılan: MARC 111/711 toplantı adları artık yazar sayılmıyor, `meetingName` kanıtı olarak saklanıyor (4473 kayıt). Bildiri kitaplarındaki “Sempozyum Adı, Sempozyum Adı…” tekrarı kalktı. Katalog yeniden kuruldu (10 dakika 19 saniye).
- Durum: 177.032 benzersiz baskı (−12 çift), 164.427 eser. OCLC ile bağlanan 1088 kayıt, bağlı bölüm 29.651.
- İncelemede 20.920 kayıt var: 7593 kapsam kanıtı eksikliği, 6753 kimlik çelişkisi, 3863 olası mükerrer, 1859 kapsam çelişkisi, 1234 birden çok ISBN ve 22 başlık eksikliği.
- 124 geçersiz ISBN kaydedildi.
- Eksik alan oranları: baskı numarası %63,0, ISBN %48,4, sayfa sayısı %29,4, dil %8,3, yayınevi %8,1, katkı %5,2 (editörsüz bildiri kitapları artık yazarsız), yayın yeri %1,0.
- Testler: 237 geçti. Typecheck ve build temiz.

### 2026-11-26 20:15 UTC

- Yapılan: İSNAD başlık biçimlendirmesinde ISBD ayırıcısı (“ : ”) artık “: ” yazılıyor. Ardından parantez geliyorsa yalnız boşluk kalıyor (“Kendi Hattıyla : (İnceleme)” → “Kendi Hattıyla (İnceleme)”). Boşluksuz iki noktaya dokunulmuyor (“10:30”). Kural Word eklentisiyle ortak. “ : ” artığı taşıyan başlıklar 3666’dan 4’e indi. Katalog yeniden kuruldu (10 dakika 18 saniye).
- Durum: 177.044 benzersiz baskı, 164.374 eser. OCLC ile bağlanan 1085 kayıt, bağlı bölüm 29.651.
- İncelemede 20.911 kayıt var: 7593 kapsam kanıtı eksikliği, 6754 kimlik çelişkisi, 3849 olası mükerrer, 1859 kapsam çelişkisi, 1234 birden çok ISBN ve 22 başlık eksikliği.
- 124 geçersiz ISBN kaydedildi.
- Eksik alan oranları: baskı numarası %63,0, ISBN %48,5, sayfa sayısı %29,4, dil %8,3, yayınevi %8,1, katkı %4,8, yayın yeri %1,0.
- Testler: 236 geçti. Typecheck ve build temiz.
- Sıradaki: kongre ve kurum kitaplarında başlığı tekrarlayan kurum yazarı. MARC alan işareti artıkları (“$n”, “@n”).

### 2026-11-26 19:20 UTC

- Yapılan: İSNAD çıktısı 40 rastgele baskıda denetlendi. En yaygın sorun semtli yayın yeriydi (“Cağaloğlu, İstanbul”: 13.095 baskı). İSNAD yer biçimlendirmesi artık semti atıp şehri yazıyor. Kural Word eklentisiyle ortak. Katalog yeniden kuruldu (10 dakika).
- Denetimde görülen diğer sorunlar sıradaki işe kaldı: başlıkta “ : (” noktalama artığı, kongre kitaplarında başlığı tekrarlayan kurum yazarı, kaynaktan gelen “$n”/“@n” alan işareti artıkları.
- Durum: 177.044 benzersiz baskı, 164.374 eser. OCLC ile bağlanan 1085 kayıt, bağlı bölüm 29.651.
- İncelemede 20.911 kayıt var: 7593 kapsam kanıtı eksikliği, 6754 kimlik çelişkisi (önceki 7204), 3849 olası mükerrer, 1859 kapsam çelişkisi, 1234 birden çok ISBN ve 22 başlık eksikliği.
- 124 geçersiz ISBN kaydedildi.
- Eksik alan oranları: baskı numarası %63,0, ISBN %48,5, sayfa sayısı %29,4, dil %8,3, yayınevi %8,1, katkı %4,8, yayın yeri %1,0.
- Testler: 236 geçti. Typecheck ve build temiz.

### 2026-11-26 18:30 UTC

- Yapılan: baskı ifadesine “bası” kısaltması eklendi (“10. bası” / “11. bası”). Yayınevi karşılaştırmasında “Türkiye” ve “T.C.” önekleri yok sayılıyor (“İş Bankası” / “Türkiye İş Bankası”). Katalog yeniden kuruldu (8 dakika 36 saniye).
- Durum: 177.044 benzersiz baskı (+94 kanıtlı yeniden basım), 164.374 eser. OCLC ile bağlanan 1085 kayıt, bağlı bölüm 29.651.
- İncelemede 21.337 kayıt var: 7593 kapsam kanıtı eksikliği, 7204 kimlik çelişkisi, 3849 olası mükerrer, 1859 kapsam çelişkisi, 1234 birden çok ISBN ve 22 başlık eksikliği.
- 124 geçersiz ISBN kaydedildi.
- Eksik alan oranları: baskı numarası %63,0, ISBN %48,5, sayfa sayısı %29,5, dil %8,3, yayınevi %8,1, katkı %4,8, yayın yeri %1,0.
- Testler: 236 geçti. Typecheck ve build temiz.
- Kalan kimlik çelişkilerinin çoğu gerçek inceleme gerektiriyor: transkripsiyon farkları, farklı başlıklar, baskı numarası olmadan farklı yıl.

### 2026-11-26 17:55 UTC

- Yapılan: K10plus’ta Türkiye ISBN grubu taraması yapıldı. Önceki sorgulara girmeyen yalnız 647 kayıt kaldı. Bunlar `--only-tr` ile alındı (+33 baskı) ve kurulum betiğine eklendi. Kapsam ölçümü yapıldı: yayın yılı dağılımı kılavuza eklendi. K10plus’taki Türkiye kapsamı büyük ölçüde tükendi. Güncel ticari kitaplar katalogda zayıftır, örneğin 2010’lar için yalnız 37.954 baskı vardır.
- Kaynaklara göre bağlı baskılar: K10plus 168.199, Crossref 5682, DNB 3414, Özgür 1173, DOAB 120.
- Durum: 176.950 benzersiz baskı (+33), 164.374 eser.
- İncelemede 21.442 kayıt var: 7599 kapsam kanıtı eksikliği, 7278 kimlik çelişkisi, 3847 olası mükerrer, 1859 kapsam çelişkisi, 1234 birden çok ISBN ve 22 başlık eksikliği.
- 124 geçersiz ISBN kaydedildi.
- Eksik alan oranları: baskı numarası %63,1, ISBN %48,5, sayfa sayısı %29,5, dil %8,3, yayınevi %8,1, katkı %4,8, yayın yeri %1,0.
- Testler: 236 geçti. Typecheck ve build temiz. Kod değişmedi, yalnız kurulum betiği ve belgeler değişti.
- Sıradaki: izinli açık kaynaklarda büyük kazanç kalmadı. Büyümenin sürmesi kullanıcı kararlarına bağlı: yayınevi alan adı onayları, Crossref kuralı, Millî Kütüphane başvurusu. Bu arada inceleme kuyruğu kuralları ve eksik alan tamamlama (Crossref ve DNB’den sayfa sayısı) sürdürülebilir.

### 2026-11-26 17:15 UTC

- Yapılan: MARC 245$b’deki paralel başlıklar seçili başlıktan ayrıldı ve `parallelTitle` kanıtı olarak saklandı (7343 kayıt). Katalog yeniden kuruldu (9 dakika 4 saniye).
- Durum: 176.917 benzersiz baskı (−26 çift), 164.341 eser (−131). OCLC ile bağlanan 1085 kayıt, bağlı bölüm 29.651, başlık kararı 6.
- İncelemede 21.438 kayıt var: 7599 kapsam kanıtı eksikliği, 7274 kimlik çelişkisi, 3847 olası mükerrer, 1859 kapsam çelişkisi, 1234 birden çok ISBN ve 22 başlık eksikliği.
- 124 geçersiz ISBN kaydedildi.
- Eksik alan oranları: baskı numarası %63,1, ISBN %48,5, sayfa sayısı %29,5, dil %8,3, yayınevi %8,1, katkı %4,8, yayın yeri %1,0.
- Testler: 236 geçti. Typecheck ve build temiz.
- Sıradaki: kimlik çelişkilerinin güncel sınıflandırması. Kullanıcı kararı bekleyen sorular: Crossref yersiz kitapları, kimliksiz çift kayıtlar, KKTC.

### 2026-11-26 16:30 UTC

- Yapılan: DNB kimlik çelişkileri sınıflandırıldı. Başlıca neden yayınevi yazımı (“İletişim” / “İletişim Yayınları”, “YKY” / “Yapı Kredi Yayınları”, “Ayrinti”), ikinci neden “7. bas” ve “1. Auf” kısaltmaları. Karşılaştırmaya özel yayınevi anahtarı eklendi ve baskı ifadesi tanımı genişletildi. Seçili değerler değişmedi. Katalog iki kez yeniden kuruldu: ilk kurulum bir test hatası düzeltilmeden yapılmıştı, düzeltmeden sonra yenilendi.
- Durum: 176.943 benzersiz baskı (−150 çift kayıt), 164.472 eser. OCLC ile bağlanan 1074 kayıt, bağlı bölüm 29.651, başlık kararı 6.
- İncelemede 21.465 kayıt var: 7599 kapsam kanıtı eksikliği, 7326 kimlik çelişkisi (önceki 7772), 3812 olası mükerrer, 1859 kapsam çelişkisi, 1234 birden çok ISBN ve 22 başlık eksikliği.
- 124 geçersiz ISBN kaydedildi.
- Eksik alan oranları: baskı numarası %63,1, ISBN %48,5, sayfa sayısı %29,5, dil %8,3, yayınevi %8,1, katkı %4,8, yayın yeri %1,0.
- Testler: 235 geçti. Typecheck ve build temiz.
- Sıradaki: DNB başlıklarındaki paralel başlıklar (“Kamusallığın Yapısal Dönüşümü: = Strukturwandel …”) başlık anahtarını bozuyor. Karşılaştırmada “= …” ile başlayan paralel başlık kısmı yok sayılmalı.

### 2026-11-26 15:05 UTC

- Yapılan: DNB kaynağı eklendi (CC0, SRU MARC21-xml, sayfa başına 100 kayıt). K10plus sorgu toplayıcısı ortak SRU toplayıcısına dönüştürüldü. DNB’deki 10.197 Türkçe kitap `--only-tr` ile alındı ve kurulum betiğine eklendi.
- Durum: 177.093 benzersiz baskı (+3006), 164.546 eser. DNB kayıtlarından 292’si mevcut baskılara bağlandı, 1300’ü incelemede.
- İncelemede 21.618 kayıt var: 7772 kimlik çelişkisi (+1037, çoğu DNB ile K10plus arasında aynı ISBN’li farklı künye; incelenmeli), 7593 kapsam kanıtı eksikliği, 3498 olası mükerrer, 1859 kapsam çelişkisi, 1234 birden çok ISBN ve 22 başlık eksikliği.
- 124 geçersiz ISBN kaydedildi.
- Eksik alan oranları: baskı numarası %63,2, ISBN %48,7, sayfa sayısı %29,6, dil %8,4, yayınevi %8,1, katkı %4,8, yayın yeri %1,0.
- Testler: 234 geçti. Typecheck ve build temiz.
- Sıradaki: DNB ve K10plus arasındaki yeni kimlik çelişkileri sınıflandırılmalı.

### 2026-11-26 14:15 UTC

- Yapılan: Türkçe olup önceki sorgulara girmeyen 28.052 K10plus kitabı toplandı ve `--only-tr` süzgeciyle eklendi. Getiri düşük: kayıtların çoğu yurt dışında basılmış ya da yer bilgisi yok. “Derseadet” yazımı tarihî adlara eklendi. Yan bulgu: KKTC şehirleri İSNAD yer listesinde olduğu için Türkiye sayılıyordu (123 baskı). Katalog kapsamında bunlar artık Türkiye sayılmıyor. Ülke kodu Türkiye, yeri KKTC olan kayıtlar kapsam çelişkisi oluyor. Katalog yeniden kuruldu (8 dakika 44 saniye).
- Kullanıcıya soru: KKTC baskıları katalogda yer almalı mı? Tek satırlık bir değişiklikle geri alınabilir.
- Durum: 174.087 benzersiz baskı, 161.741 eser. OCLC ile bağlanan 967 kayıt, bağlı bölüm 29.651, başlık kararı 6.
- İncelemede 20.318 kayıt var: 7593 kapsam kanıtı eksikliği, 6835 kimlik çelişkisi, 3476 olası mükerrer, 1615 kapsam çelişkisi, 1123 birden çok ISBN ve 22 başlık eksikliği.
- 124 geçersiz ISBN kaydedildi.
- Eksik alan oranları: baskı numarası %63,7, ISBN %49,2, sayfa sayısı %29,8, dil %8,5, yayınevi %8,3, katkı %4,9, yayın yeri %1,0.
- Testler: 233 geçti. Typecheck ve build temiz.

### 2026-11-26 12:55 UTC

- Yapılan: K10plus Türkiye e-kitapları toplandı (ülke kodu sorgusuyla 3617, yayın yeri sorgusuyla 1409 kayıt) ve kataloğa ile kurulum betiğine eklendi. DataCite denendi, ancak ülke süzgeci çalışmıyor (`country=TR` tüm yayıncıları döndürüyor). Bu yüzden bırakıldı.
- Durum: 173.973 benzersiz baskı (+4332), 161.640 eser. 29.651 bölüm bağlı.
- İncelemede 20.228 kayıt var: 7674 kapsam kanıtı eksikliği, 6732 kimlik çelişkisi, 3466 olası mükerrer, 1559 kapsam çelişkisi, 1123 birden çok ISBN ve 22 başlık eksikliği.
- 124 geçersiz ISBN kaydedildi.
- Eksik alan oranları: baskı numarası %63,7, ISBN %49,1, sayfa sayısı %29,8, dil %8,5, yayınevi %8,3, katkı %4,9, yayın yeri %1,0.
- Testler: 233 geçti. Typecheck ve build temiz. Bu çalıştırmada kod değişmedi, yalnız kurulum betiği ve veriler değişti.

### 2026-11-26 12:00 UTC

- Yapılan: yer tutucu yayınevi ve yer değerleri (“Verlag nicht ermittelbar”, “[s.n.]”, “y.y.” vb.) artık kanıt sayılmıyor. Yıl karşılaştırması tek yıl içeren yazımları aynı yıl sayıyor. Katalog yeniden kuruldu (8 dakika 9 saniye).
- Durum: 169.641 benzersiz baskı (−144), 158.039 eser. Yazım farkı yüzünden yanlışlıkla ayrı baskı sayılan çift kayıtlar birleşti ya da incelemeye alındı. OCLC ile bağlanan kayıt sayısı 963.
- İncelemede 19.802 kayıt var: 7632 kapsam kanıtı eksikliği, 6619 kimlik çelişkisi, 3428 olası mükerrer, 1342 kapsam çelişkisi, 1106 birden çok ISBN ve 20 başlık eksikliği.
- 122 geçersiz ISBN kaydedildi.
- Eksik alan oranları: baskı numarası %63,2, ISBN %48,2, sayfa sayısı %30,0, dil %8,7, yayınevi %7,9 (yer tutucular çıkarıldı), katkı %4,9, yayın yeri %1,0.
- Testler: 233 geçti. Typecheck ve build temiz.
- Sıradaki: kalan olası mükerrerlerde OCLC numarası olmayan ama sayfa sayısı, yer, yıl ve yayınevi birebir uyuşan çiftler. Bunların otomatik birleştirilmesi kimliksiz benzerlik ilkesine aykırıdır, kullanıcıya sorulmalıdır. Alternatif iş: DNB ve LoC dışındaki açık kaynaklar.

### 2026-11-26 11:00 UTC

- Yapılan: olası mükerrerler incelendi. Çoğu K10plus’ın kendi içindeki ISBN’siz çift kayıtlarıdır. Bunların 913’ü hedefle ortak OCLC numarası taşıyor, 2104’ünde numara farklı, 1239’unda numara yok. MARC adaptörü 035 OCLC numaralarını kanıt olarak okuyor. Künyesi uyuşan tek aday ortak OCLC numarası taşıyorsa kayıt o adaya bağlanıyor ve `oclc-match` ile işaretleniyor. Katalog yeniden kuruldu (7 dakika 53 saniye).
- Durum: 169.785 benzersiz baskı, 158.081 eser. 942 kayıt OCLC ile bağlandı. Bağlanan bölüm sayısı 29.654, başlık kararları 6.
- İncelemede 19.735 kayıt var (önceki 20.675): 7632 kapsam kanıtı eksikliği, 6676 kimlik çelişkisi, 3305 olası mükerrer (önceki 4257), 1342 kapsam çelişkisi, 1106 birden çok ISBN ve 20 başlık eksikliği.
- 122 geçersiz ISBN kaydedildi.
- Eksik alan oranları: baskı numarası %63,3, ISBN %48,3, sayfa sayısı %30,0, dil %8,8, yayınevi %7,6, katkı %4,9, yayın yeri %0,9.
- Testler: 232 geçti. Typecheck ve build temiz.
- Sıradaki: kalan olası mükerrerler. Yıl yazımları (“(1976)” ile “1976”, “2024-” ile “2024”) ve “Verlag nicht ermittelbar” gibi yer tutucular karşılaştırmayı bozuyor. Bunlar kanıt değeri taşımayan biçim farklarıdır, normalleştirilmeleri gerekir.

### 2026-11-26 09:55 UTC

- Yapılan: geniş kaynaklar için `ingest --only-tr` Türkiye ön süzgeci eklendi. Süzülen kayıtlar saklanmaz ama iş konumunu ilerletir. DOAB bu süzgeçle birleşik kataloğa alındı ve kurulum betiğine eklendi.
- DOAB’ın 115.634 kaydından 209’u saklandı: 152 yeni baskı, 2 eşleşme ve 55 inceleme kaydı. Bölüm bağlantıları 29.654’e çıktı (+1526).
- Durum: 169.787 benzersiz baskı (+152), 158.083 eser.
- İncelemede 20.675 kayıt var: 7632 kapsam kanıtı eksikliği, 6671 kimlik çelişkisi, 4257 olası mükerrer, 1342 kapsam çelişkisi, 1106 birden çok ISBN ve 20 başlık eksikliği.
- 122 geçersiz ISBN kaydedildi.
- Eksik alan oranları: baskı numarası %63,3, ISBN %48,3, sayfa sayısı %30,1, dil %8,8, yayınevi %7,6, katkı %4,9, yayın yeri %0,9.
- Testler: 231 geçti. Typecheck ve build temiz.
- Sıradaki: olası mükerrerler (4257) için kanıtlı birleştirme kuralları incelenmeli. Crossref’in yersiz kitapları için kullanıcı kararı bekleniyor.

### 2026-11-26 09:05 UTC

- Yapılan: aynı ISBN’i paylaşan çok ciltli takımlarda farklı ciltler artık ayrı baskı sayılıyor. Koşul: başlık cilt eki dışında aynı, yazar ve yayınevi aynı, cilt numarası farklı olmalı. Örnek: “Masonluk Tarihimizde 1920-1924. Cilt 1” ve “… Cilt 3”. Crossref yersiz kitapları için K10plus, DNB ve LoC denendi, isabet yok (ayrıntı “Sıradaki adım” bölümünde). Katalog yeniden kuruldu (8 dakika 14 saniye). Başlık kararları ve bölüm bağlantıları (28.128) korundu.
- Durum: 169.635 benzersiz baskı (+89), 157.934 eser.
- İncelemede 20.620 kayıt var: 7632 kapsam kanıtı eksikliği, 6653 kimlik çelişkisi, 4257 olası mükerrer, 1342 kapsam çelişkisi, 1069 birden çok ISBN ve 20 başlık eksikliği.
- 119 geçersiz ISBN kaydedildi.
- Eksik alan oranları: baskı numarası %63,2, ISBN %48,3, sayfa sayısı %30,1, dil %8,8, yayınevi %7,6, katkı %4,9, yayın yeri %0,9.
- Testler: 230 geçti. Typecheck ve build temiz.

### 2026-11-26 08:05 UTC

- Yapılan: kitap bölümleri için `parts` tablosu, Crossref bölüm adaptörü, `collect --parts` ve `parts` komutları eklendi. Panelde baskı ayrıntısına bölüm listesi eklendi. Kurulum betiği bölümleri de yüklüyor.
- 50 Crossref yayınevinden 53.621 bölüm toplandı. 28.128’i katalogdaki 1952 baskıya bağlandı. Bağlanmayanların çoğunun kitabı katalogda yoktur.
- Durum: 169.546 benzersiz baskı (değişmedi; bölümler baskı sayılmaz).
- İncelemede 20.709 kayıt var: 7632 kapsam kanıtı eksikliği, 6690 kimlik çelişkisi, 4252 olası mükerrer, 1342 kapsam çelişkisi, 1069 birden çok ISBN ve 20 başlık eksikliği.
- 119 geçersiz ISBN kaydedildi.
- Eksik alan oranları: baskı numarası %63,2, ISBN %48,3, sayfa sayısı %30,1, dil %8,8, yayınevi %7,6, katkı %4,9, yayın yeri %0,9.
- Testler: 229 geçti. Typecheck ve build temiz.

### 2026-11-26 07:00 UTC

- Yapılan: baskı numarası artık baskı ifadesinden okunuyor (“2. baskı”, “Gözden geçirilmiş 2. baskı”, “II. basım”, “ikinci baskı”, “3. Aufl.”). Aynı ISBN’li yeniden basımlar bu sayede kanıtlı olarak ayrı baskı oluyor. Katalog `scripts/catalog-rebuild.sh` ile yeniden kuruldu (6 dakika 40 saniye). Başlık kararları korundu.
- Durum: 169.546 benzersiz baskı (+170), 157.939 eser.
- İncelemede 20.709 kayıt var: 7632 kapsam kanıtı eksikliği, 6690 kimlik çelişkisi (önceki 6795), 4252 olası mükerrer, 1342 kapsam çelişkisi, 1069 birden çok ISBN ve 20 başlık eksikliği.
- 119 geçersiz ISBN kaydedildi.
- Eksik alan oranları: baskı numarası %63,2, ISBN %48,3, sayfa sayısı %30,1, dil %8,8, yayınevi %7,6, katkı %4,9, yayın yeri %0,9.
- Testler: 228 geçti. Typecheck ve build temiz.

### 2026-11-26 06:00 UTC

- Yapılan: MARC adaptörü ortak yayınlardaki sonraki yayın yerlerini `otherPlaces` kanıtı olarak saklıyor ve kapsam denetimi bu kanıta da bakıyor. Kataloğu baştan kuran `scripts/catalog-rebuild.sh` eklendi ve katalog bu betikle yeniden kuruldu (6 dakika). 1515 kayıtta ek yayın yeri var.
- Durum: 169.376 benzersiz baskı (+69), 157.939 eser. Türkiye dışı sayılan 125 kayıt kapsam çelişkisi olarak incelemeye alındı (dışarıda kalan 645’ten 520’ye indi).
- İncelemede 20.866 kayıt var: 7632 kapsam kanıtı eksikliği, 6795 kimlik çelişkisi, 4269 olası mükerrer, 1342 kapsam çelişkisi, 1069 birden çok ISBN ve 20 başlık eksikliği.
- 119 geçersiz ISBN kaydedildi.
- Eksik alan oranları: baskı numarası %63,3, ISBN %48,4, sayfa sayısı %30,2, dil %8,8, yayınevi %7,6, katkı %4,9, yayın yeri %0,9.
- Testler: 226 geçti. Typecheck ve build temiz.
- Sıradaki: inceleme kuyruğu kuralları (aynı ISBN ve kanıtlı farklı baskı numarası, ciltler) veya Crossref bölümleri için `parts` tablosu.

### 2026-11-26 04:55 UTC

- Saatlik çalıştırmalar (00:41–04:41) işçi süreci yeniden başlatıldığı için gecikti ve tek bir çalıştırmada birleştirildi.
- Yapılan: `crossref` kaynak adaptörü ve toplayıcı yazıldı. Türkiye konumlu 86 Crossref üyesinden 12.275 kitap kaydı toplandı. Basılı ve elektronik taşıyıcılar ayrıldı. Yazar, editör ve mütercim rolleri sıralarıyla alındı. URL farkları alan çelişkisi sayılmıyor, 1109 gürültü uyarısı temizlendi.
- Durum: 169.307 benzersiz baskı (+4532), 157.872 eser. 1136 Crossref kaydı mevcut baskılara bağlandı.
- İncelemede 20.810 kayıt var: 7706 kapsam kanıtı eksikliği, 6793 kimlik çelişkisi, 4266 olası mükerrer, 1217 kapsam çelişkisi, 1069 birden çok ISBN ve 20 başlık eksikliği.
- 119 geçersiz ISBN kaydedildi.
- Eksik alan oranları: baskı numarası %63,3, ISBN %48,4, sayfa sayısı %30,2, dil %8,8, yayınevi %7,6, katkı %4,9, yayın yeri %0,9.
- Testler: 225 geçti. Typecheck ve build temiz.

### 2026-11-25 23:45 UTC

- Durum: 164.775 benzersiz baskı, 153.353 eser, 181.436 ham kayıt. Kaynaklar Özgür (1173) ve K10plus’tır (ülke kodu ve yayın yeri sorguları).
- İncelemede 13.868 kayıt var: 6533 kimlik çelişkisi, 4265 olası mükerrer, 1217 kapsam çelişkisi, 1069 birden çok ISBN, 1024 kapsam kanıtı eksikliği ve 20 başlık eksikliği.
- 119 geçersiz ISBN kaydedildi.
- Eksik alan oranları: baskı numarası %62,4, ISBN %49,6, sayfa sayısı %28,2, dil %9,0, yayınevi %7,8, katkı %5,0, yayın yeri %1,0.
- DOAB’ın 171 Türkiye baskısı ayrı veritabanındadır (`work/doab-full.sqlite`) ve ana kataloğa henüz katılmadı.
- Testler: 224 geçti. Typecheck ve build temiz.

### 2026-12-03 — ISAM artımlı aktarım
- ISAM: 49 sayfa, 2.450 kart toplandı (toplam 84.168). İzlenen 2 saatlik dilimler konteyner kapanmadan çalışıyor.
- `ingest --source isam --only-tr` ile kataloğa eklendi: 411 kart Türkiye baskısı (Beyrut 434, Londra 174, New York 156, Riyad 150, Kahire 120 … kapsam dışı). 294 baskı, 34 eşleşme, 109 incelemede.
- Katalog: 176.696 baskı, 164.430 eser; ilahiyat 12.085 (önce 11.808).
- Not: din sınıfının yalnız ~%17'si Türkiye baskısı. Yordam'da yayın ülkesi/dil süzgeci varsa toplama ~6 günden ~1 güne iner; denemek için kullanıcı kararı bekleniyor.

### 2026-12-03 — ISAM artımlı aktarım (2)
- ISAM: 118 sayfa, 5.900 kart. Kataloğa giren Türkiye baskısı 1.216 kart (%21): 851 baskı, 60 eşleşme, 346 incelemede.
- Katalog: 177.238 baskı, 164.901 eser; ilahiyat 12.631.

### 2026-12-03 19:50 UTC — zamanlanmış çalıştırma
- ISAM toplama sürüyor: 141 sayfa, 7.050 kart (toplam 84.160); izlenen 2 saatlik dilimler kesintisiz.
- Künye kalitesi: ISAM sorumluluk bildiriminde `trc.` (mütercim) artık çevirmen, `yay.lar` (yayına hazırlayanlar) editör sayılıyor; `haz.drl. çev.`, `red.`, `tashih ve` belirsiz olduğu için tahmin edilmiyor. Test eklendi (271 test).
- Katalog (artımlı): 177.550 baskı, 165.156 eser; ilahiyat 12.944. ISAM: 1.689 Türkiye kartı, 1.167 baskı, 502 incelemede.
- Sıradaki: dilimleri sürdür; ISAM'da ana giriş dışındaki ikinci yazarlar (sorumluluk bildiriminin ilk kısmı) yalnız ana girişle uyuşursa eklenebilir. Türkiye baskısı süzgeci için kullanıcı kararı bekleniyor.

### 2026-12-03 — ISAM Türkçe süzgeci (kullanıcı onayı)
- Yordam'da yayın yeri/ülke süzgeci yok; "Dil" (qDil_strs) süzgeci var. Din sınıfında: Arapça 40.001, Türkçe 26.860, İngilizce 8.378, Osmanlı Türkçesi 2.532, Fransızca 1.729, Farsça 1.359 …
- Genel sorgu 152. sayfada durduruldu (7.600 kart). Toplama `--lang tur` ile sürüyor (26.860 kayıt ≈ 538 sayfa ≈ 45 saat); ardından `--lang ota` (2.532). Türkiye'de basılmış Arapça kitaplar için genel sorguya sonra dönülecek (kaldığı 152. sayfadan sürer); kartlar demirbaşa göre tekilleşir.
- Komut: `collect --source isam --file data/catalog/isam/din.jsonl --lang tur --limit 23`.

### 2026-12-03 — ISAM rol ayrımı ve ortak yazarlar
- Sorumluluk bildirimi rolleri MARC okuyucusuyla aynı türlere eşleniyor: `haz./yay. haz./yay.lar` → hazırlayan, `ed./der.` → editör, `tahk./thk.` → muhakkik, `neşreden/nşr.` → nâşir, `sadeleştiren` → sadeleştiren, `trc./tercüme eden/Türkçesi/…dan çeviren` → çevirmen. Virgülle bağlı rol cümleleri ("A, tercüme eden: B") ayrılıyor. Ortak yazar yalnız ana girişi de içeren ilk cümleden alınıyor. `der. ve çev.`, `haz.drl. çev.`, `red.`, `tashih` tahmin edilmiyor.
- 9.200 kartta: yazar 8.153→8.273, çevirmen 628→745; hazırlayan 335, muhakkik 13, nâşir 8 ayrı rol oldu. 273 test.
- Türkçe sorgu genel sorguyla aynı sırada: ilk 32 Türkçe sayfanın tamamı genel sorgunun ilk 152 sayfasında zaten vardı (≈48. sayfaya dek tekrar beklenir, ~1,5 saat). Atlama eklenmedi; boşluk riski kazanca değmez.
- Katalog: 177.561 baskı, 165.167 eser; ilahiyat 12.955. ISAM: 1.719 Türkiye kartı, 1.180 baskı, 519 incelemede.

### 2026-12-03 — ISAM ayrıştırma hatası düzeltildi (önemli)
- Hata: `data-eseradi` özniteliği ilk kesme işaretinde kesiliyordu ("Atatürk'ün hutbeleri" → "Atatürk"); başlık ve sorumluluk bildirimi kayboluyordu. 7.650 benzersiz kartın 4.676'sında (%61) bildirim yoktu. ISAM kimlik çakışmalarının çoğu bundandı.
- Düzeltme: öznitelik kendi tırnağıyla sınırlanıyor. Kartlara sürüm (`v: 2`) eklendi; toplayıcı yalnız v2 kartlardan devam ediyor, okuyucu aynı demirbaşta v2 kartı tercih ediyor. Ayrıca `sdl.` → sadeleştiren, ana girişte `1366/1946` gibi tarihler atılıyor. 277 test.
- Sonuç: Türkçe sorgu 1. sayfadan yeniden toplanıyor (538 sayfa ≈ 45 saat); ardından `ota`, sonra genel sorgu (o da v2 olarak baştan). Eski v1 kartlar dosyada kalıyor, yenileri gelince yerini alıyor.
- Katalog: work/katalog.sqlite'daki ISAM kayıtları kesik sürümden; artımlı aktarım kaynak revizyonu incelemesine düşürür. Türkçe toplama belirgin ilerleyince `scripts/catalog-rebuild.sh` ile tam yeniden kurulum yapılacak.

### 2026-12-04 08:50 UTC — zamanlanmış çalıştırma, tam yeniden kurulum
- ISAM Türkçe (v2) toplama: 104 sayfa, 5.200 kart (toplam 26.860, ≈%19). Sıradaki dilim (105–127) sürüyor.
- `scripts/catalog-rebuild.sh` ile katalog baştan kuruldu (v2 kartlar artık kesik v1 kartların yerinde).
- Katalog: 180.015 baskı (önce 177.561), 167.333 eser; ilahiyat 15.467 (önce 12.955).
- ISAM: 5.201 Türkiye kartı, 3.904 baskı, 374 eşleşme, 1.240 incelemede. ISAM doğrulama: kimlik çakışması 848, olası kopya 458, geçersiz ISBN 162, alan çakışması 148, katkıcı çakışması 33. Toplam geçersiz ISBN 286.
- Sıradaki: Türkçe dilimleri sürdür; ISAM kimlik çakışmalarını (848) örnekleyip güvenli kanıtlı bir kural olup olmadığına bak.

### 2026-12-04 — tam yeniden kurulum (2)
- ISAM Türkçe (v2) toplama: 219 sayfa, 10.950 kart (toplam 26.860, ≈%41). Sıradaki dilim (220–242) sürüyor.
- Katalog: 184.404 baskı (önce 180.015), 171.338 eser; ilahiyat 19.910 (önce 15.467).
- ISAM: 10.688 Türkiye kartı, 8.575 baskı, 708 eşleşme, 2.004 incelemede. ISAM doğrulama: kimlik çakışması 1.422, olası kopya 681, alan çakışması 336, geçersiz ISBN 312, katkıcı çakışması 69. Toplam geçersiz ISBN 436.
- Sıradaki: Türkçe dilimleri sürdür (≈318 sayfa kaldı); ISAM kimlik çakışmalarını örnekle.

### 2026-12-04 19:50 UTC — zamanlanmış çalıştırma
- ISAM Türkçe (v2) toplama sürüyor: ≈260 sayfa, ≈13.000 kart (toplam 26.860, ≈%48); dilimler kesintisiz.
- ISAM kimlik çakışmaları (1.422) örneklendi: incelenenlerin çoğu aynı ISBN'li farklı basım yılı (ör. Altın Dal 1991/1992; Günümüz Meselelerine Fetvalar 1996 / 2000 7. bs.; Şiddet Karşısında İslam 2014 / 2015 2. bs.). Yayınevleri ISBN'i yeni baskılarda yeniden kullanıyor; İSNAD basım yılını gösterdiği için otomatik birleştirme kanıtsız olur. Kural eklenmedi, incelemede kalıyor. Gelecekte "aynı ISBN + farklı yıl" ayrı baskı olarak açılabilir mi kararı kullanıcıya bırakıldı.
- Katalog (son kurulum): 184.404 baskı; ilahiyat 19.910; ISAM 2.004 incelemede; geçersiz ISBN 436.
- Sıradaki: dilimleri sürdür; ≈15.200 Türkçe kartta (≈304. sayfa) yeniden kurulum.

### 2026-12-04 — ISAM toplantı adları başlıktan ayrıldı
- ISAM kataloğu bildiri kitaplarında toplantı başlığını köşeli parantezle başlığa ekliyor: "XI. Kur'an Sempozyumu [Kur'an Sempozyumu (XI : 2008 : Samsun)]". Bu artık `meetingName` (MARC 111 karşılığı) alanına gidiyor; başlık yalnız asıl başlık. Ölçüt: parantez içinde sayı/yıl/yer bölümü olan köşeli parantez. v2 kartlarda 423 eşleşme, hepsi toplantı adı (elle tarandı). Dizi parantezleri ("[… bütün eserleri ; 14]") dokunulmadı.
- `&lsquo; &rsquo; &ldquo; &rdquo; &ndash; &mdash; &hellip;` varlıkları çözülüyor (önce başlıkta ham kalıyordu).
- 280 test. Etki bir sonraki tam kurulumda görülecek (K10plus bildiri kitaplarıyla başlık eşleşmesi artmalı).

### 2026-12-04 — ISAM cilt numarası, olası kopya ölçütü, ana giriş adları
- Cilt: ISAM fiziksel tanımındaki "2. c. (349 s.)", "[1. c.]", "1-3. c." artık `volume`; cilt numarası sayfa sayısına karışmıyor ("16. c. (12 s.)" önce 16 sayfa sayılıyordu). "3. c'de 5. c." (birlikte ciltli) ve "kısım" biçimlerine dokunulmadı. Kartların ≈%18'i bir takımın tek cildi.
- Olası kopya denetimi cilt numarasını karşılaştırıyor (önce hiç bakmıyordu; aynı takımın ciltleri kopya sayılıyordu). Test düzeltmesiz kalıyor, düzeltmeyle geçiyor.
- Ana giriş adı: "870/1466'dan sonra", "820/1417 ?", "40/661", "157/773-74", "902/1496-967/1560", "H. 80-150" gibi tarihler ve "(Rifai)", "(Hacı)", "(Üstad)" gibi parantezli lakaplar addan ayıklanıyor (önce yazar anahtarına giriyordu).
- Kimlik çakışmaları nedenlerine ayrıldı: başlık farkı 320, yıl farkı 200 (yeniden kullanılmış ISBN), yayınevi yazımı 149, yazar anahtarı 142 … Çoğu gerçek fark; incelemede kalıyor.
- Yeniden kurulum sonucu: 186.578 baskı (önce 184.404), 172.840 eser; ilahiyat 22.104 (önce 19.910). ISAM: 12.639 Türkiye kartı, 10.839 baskı, 722 eşleşme, 1.767 incelemede (önce 2.324). Olası kopya 860 → 282; "ortak kimlik" bilgisi (aynı takım ISBN'li ciltler, baskıya yerleşmiş) 30 → 467. Geçersiz ISBN toplam 486 (ISAM 362). 283 test.
- Sıradaki: Türkçe dilimleri sürdür (≈270 sayfa, toplam 26.860).

### 2026-12-04 — yayınevi karşılaştırması
- `samePublisher`: sondaki parantezli kısaltma aynı kurumu gösteriyor ("… Vakfı (İFAV)" / "… Vakfı", "(KURAMER)" / "Kuramer"); "Basım Yayım Pazarlama A.Ş.", "Ltd. Şti.", "Reklamcılık" gibi şirket ekleri genel sözcük sayılıyor. "Türkiye Diyanet Vakfı İSAM" ≠ "Türkiye Diyanet Vakfı", Diyanet İşleri Başkanlığı ≠ Türkiye Diyanet Vakfı korunuyor (test).
- ISAM: künyedeki "[t.y.]" (tarih yok) artık yayınevi adına yapışmıyor (1.116 satırda geçiyor).
- Yeniden kurulum: 186.619 baskı, 172.899 eser; ilahiyat 22.184. ISAM: 12.761 kart, 10.953 baskı, eşleşme 722 → 775, incelemede 1.767 (kart sayısı 122 artmasına rağmen sabit). Kimlik çakışması 1.585 → 1.544; alan çakışması 318 → 372 ve olası kopya 282 → 336 (eşleşen yayınevi artınca adaylar alan karşılaştırmasına ulaşıyor). Geçersiz ISBN 487. 284 test.

### 2026-12-04 — alan çakışması uyarılarında gürültü
- Eşleşmiş baskıda yayınevi yazım varyantı ("Fecr" / "Fecr Yayınları", "Çizgi Kitabevi" / "Çizgi") ve aynı yılın ay eklenmiş hali ("2016" / "Mayıs 2016") artık `field-conflict` uyarısı vermiyor (karşılaştırma `samePublisher` / `comparableDate` ile). Sayfa sayısı farkları (356/355, 403/51) uyarı olarak kalıyor. Kanıtlar değişmedi; yalnız uyarı.
- Önceki kurulumda tüm katalogda field-conflict: publisher 793, date 350, edition 366, numPages 232 … ISAM'da publisher 234, date 105. Etki sonraki kurulumda ölçülecek. 285 test.

## 4 Aralık 2026 (gece) — yayınevi siteleri

- Kullanıcı onayıyla yayınevi sitelerinden künye toplama: Ankara Okulu 1.055, IRCICA 320, Ketebe ve Beyan toplanıyor.
- Resmî ISBN aralıkları (RangeMessage.xml) eklendi; `isbn3` kurulumu otomatik denetimce reddedildi, aşılmadı.
- K10plus kesin önek taraması: 63.470 kayıt (`work/k10plus-onek-*.xml`), sonraki kurulumda aktarılacak.
- Ayrıştırıcı: "Baskı Tarihi" etiketi, altbilgi/yorum durdurma, yazar bağlantısı, dil değerinin taşması.

## 5 Aralık 2026 — kurulum (yayınevi siteleri + K10plus önek taraması)

- Baskı 193.729, eser 179.383, ilahiyat 23.045 (önceki 22.694).
- Yayınevi siteleri: 7.595 kart → 6.813 yeni baskı, 376 eşleşme, 782 inceleme (önceki kurulum 935). Geçersiz ISBN 611 → 137 (ISBN etiketinden yalnız ISBN parçaları); alt başlık farkından kimlik çakışması 547 → 450.
- ISAM: 14.707 ham, 11.889 baskı, 1.208 eşleşme, 2.696 inceleme.
- Yeni siteler: Ensar (703), Nesil (1.106), Dergâh, KURAMER (70). Erişilemeyen: İz, İnsan, Fecr, Siyer, TDV Yayın, Rağbet, Işık, Çağrı, Beka, Büyüyenay, İşaret, Sufi Kitap. Ötüken/İletişim iki noktasız künye bloğu için ayrıştırıcı bekliyor.
- Yayınevi kartlarının konu sınıflaması yok; ilahiyat sayısına yalnız başka kaynakla eşleşenler giriyor.

## 5 Aralık 2026 07:47 — zamanlanmış çalıştırma
- ISAM Türkçe (`--lang tur`, toplam 26.860): 386. sayfa tamam, dilim 409'a doğru sürüyor; din.jsonl 28.950 satır, v2 kart ≈19.550. Son kurulumdan beri v2 artışı ≈4.100 (<5.000) → yeniden kurulum yok. Katalog (son kurulum): 193.729 baskı, ilahiyat 23.045; ISAM 2.696 incelemede; geçersiz ISBN 137 (yayınevi) / toplam son ölçüm.
- Not: arka plan dilimi varsayılan 30 dk sınırına takılıp kesildi; toplayıcı kaldığı sayfadan sürdü (kayıp yok). Dilimler artık timeout 7200000 ile.
- Kalite: ISAM sorumluluk bildiriminde tanınmayan rol yazımları tarandı. Eklenen eşleşmeler: "tahkîk" → muhakkik, "terceme:" → mütercim, "bask. haz." / "bas. haz." / "baskıya hazırlayan" / "yayıma hazırlayan(lar)" → hazırlayan (≈52 kart). "terceme ve şerheden", "red.", "tashih", "şerh/şrh." (şârih rolü modelde yok), "yayın yönetmeni" bilinçli olarak alınmadı. 312 test.
- Sıradaki: dilimleri sürdür; v2 ≈20.450'de (≈400. sayfa) yeniden kurulum. Şârih (şrh., 63 kart) rolü için model desteği düşünülebilir.

## 5 Aralık 2026 — kurulum (ISAM v2 20.450 kart)
- ISAM Türkçe: 409. sayfa tamam (toplam 26.860); v2 kart 20.450, son kurulumdan +5.000 → tam kurulum.
- Baskı 196.535 (önce 193.729), eser 181.463; ilahiyat 25.901 (önce 23.045).
- ISAM: 19.388 ham, 14.830 baskı, 1.686 eşleşme, 4.093 inceleme. Yayınevi siteleri değişmedi (7.595 / 6.813 / 376 / 782).
- Geçersiz ISBN (tüm katalog) 734.
- Sıradaki: dilimleri sürdür; v2 ≈25.450'de yeniden kurulum.

## 5 Aralık 2026 — kurulum (ISAM v2 26.200 kart)
- ISAM Türkçe: 524. sayfa tamam (toplam 26.860, ≈538 sayfa); son dilim sürüyor.
- Baskı 200.176 (ilk kez 200 bin), eser 184.390; ilahiyat 29.590 (önce 25.901).
- ISAM: 24.485 ham, 18.597 baskı, 1.961 eşleşme, 5.274 inceleme. Geçersiz ISBN (tüm katalog) 825.
- Sıradaki: Türkçe bitince (written 0) `--lang ota`; ardından ISAM incelemelerinin (5.274) neden dağılımı.

## 5 Aralık 2026 19:47 — zamanlanmış çalıştırma
- ISAM Türkçe: 524. sayfa tamam, son dilim (≈538'e kadar) sürüyor; v2 kart 26.750.
- İnceleme nedenleri (ISAM, 5.274): kimlik çakışması 3.057, olası kopya 2.518, geçersiz ISBN 104. Olası kopyaların 1.043'ü aynı kitabın başka demirbaşlı nüshası (kart harfi harfine aynı).
- Kural: aynı kaynakta tüm alanları (tarih dahil, tarih zorunlu) aynı olan kayıt tek aday baskıya `same-record-copy` (bilgi) notuyla bağlanıyor. Tarihsiz ([t.y.]) ve sayfa/cilt farkı olanlar incelemede. 313 test.
- Kurulum: baskı 200.530, eser 184.694; ilahiyat 29.945. ISAM: 24.944 ham, 18.954 baskı, eşleşme 1.961 → 3.051, inceleme 5.274 → 4.289 (kart 459 artmasına rağmen). same-record-copy 1.107; olası kopya (tüm katalog) 6.676; geçersiz ISBN 831.
- Sıradaki: Türkçe bitince `--lang ota`; ISAM kimlik çakışmalarının (≈3.000) ISAM içi nüsha payı ölçülecek.

## 5 Aralık 2026 — ISAM Türkçe ilahiyat taraması tamam
- `--lang tur` sorgusu 538. sayfada bitti: 26.862 v2 Türkçe kart (son dilim 662 kart). Rutine göre `--lang ota` (Osmanlıca) dilimleri başladı.

## 5 Aralık 2026 — yayınevi kartları ilahiyat sayımında (kullanıcı kararı)
- Site kategori başlıkları (`PUBLISHER_THEOLOGY`, 16 başlık) ve iki yayınevi bütünüyle (`THEOLOGY_HOUSES`: Ankara Okulu Yayınları markası, KURAMER) ilahiyat kanıtı. Ücretli akademik basım yapan yayınevleri (Araştırma, Hikmetevi ve türevleri, Fecr, Sonçağ vb.) yayınevi olarak sayılmaz. Ankara Okulu sitesindeki Elis/TISs kartları artık kendi markalarıyla.
- Kurulum: baskı 201.522, eser 185.445; ilahiyat 31.638. Kanıt dağılımı: yalnız kütüphane sınıflaması 30.801; yalnız yayınevi kanıtıyla eklenen 696 (kategori 228, yayınevi bütünü 364, ikisi 104); ikisi birden 141.
- ISAM: 26.222 ham, 19.951 baskı, 3.225 eşleşme, 4.405 inceleme. Osmanlıca (`--lang ota`, toplam 2.534) dilimleri sürüyor. Geçersiz ISBN 831. 315 test.

## 6 Aralık 2026 — ISAM İslam'a özgü sınıflar
- Kullanıcı onayıyla ISAM'ın 3xx rafındaki `.297` ekli numaraları (320.297, 330.297, 332.8297, 396.297 …) ve 347.22 (fıkıh) başlıktan bağımsız ilahiyat kanıtı sayılıyor: `isam-islam-sinif:<yer numarası>`. 347.21 ve 336.2971 gibi numaralar sayılmaz.
- Eldeki kartlarda bu numaralardan ~880 kart var; etki bir sonraki yeniden kurulumda görünecek.
- Kullanıcı Sabri Erturhan'ın "Zina" ve "Temel Fıkıh Bilgileri" kitaplarının yayınevini Hikmetevi Yayınları olarak bildirdi. hikmetevi.com.tr ve hikmetevi.com ağ izin listesinde yok (vekil 403), bu yüzden veri alınmadı; erişim için ortam ağ ayarına alan adının eklenmesi gerekir.
- hikmetevi.com.tr kullanıcı isteğiyle izin listesine eklendi, ancak alan adının DNS kaydı yok (vekil 502); yayınevinin resmî sitesi bulunamadı.
- Kanıt bulundu: "Fıkhî Açıdan Zina ve Cezası" (Hikmetevi, 1. bs., İstanbul 2021, 222 s.) — Adem Çiftci'nin tanıtımı, İslam Hukuku Araştırmaları Dergisi 38 (2021), DergiPark article-file/2565323 (doğrulandı). "Temel Fıkıh Bilgileri" (Hikmetevi, 2. bs., 2018, 302 s., ISBN 978-605-351-344-5) — sosyalarastirmalar.com tanıtımı; alan adı izin listesinde değil, doğrulanmadı.

## 6 Aralık 2026 — DergiPark kitap tanıtımları kaynağı
- "Temel Fıkıh Bilgileri" doğrulandı: Hikmetevi, 2. bs., İstanbul 2018, 302 s., ISBN 978-605-351-344-5 (Mehmet Ergün'ün tanıtımı, Uluslararası Sosyal Araştırmalar Dergisi 16/98, 2023, DOI 10.17719/jisr.2023.91588). sosyalarastirmalar.com kullanıcı isteğiyle izin listesine eklendi.
- Yeni kaynak `dergipark` (kullanıcı onayı): `collect --source dergipark --file data/catalog/dergipark/tanitim.jsonl` 142 ilahiyat dergisinin OAI-PMH kayıtlarını okur, başlığı künye olan tanıtımları saklar (metin yok); biten dergi `{"done": set}` satırıyla atlanır. `ingest --source dergipark --only-tr`; rebuild betiğine eklendi.
- İslam Hukuku Araştırmaları Dergisi'nde 71 tanıtım; Erturhan'ın "İslam Ceza Hukuku" (Hikmetevi 2020), "Fıkhî Açıdan Zina ve Cezası" (2021), "İslâm Ceza Hukukunda İçtima" (Rağbet 2003), "İslâm Ceza Hukuku Etrafındaki Tartışmalar" (2008) tanıtım başlıklarından okunuyor.

## 6 Aralık 2026 — Yerleşik kitap veritabanı yenilendi ve yayımlandı
- Kullanıcı eklentide "Sabri Erturhan" aramasında kitapların çıkmadığını bildirdi. Sebep: `data/builtin/kitap-*.jsonl.gz` 27 Kasım'dan beri yeniden üretilmemişti; ISAM, yayınevi siteleri, DergiPark ve elle tanıtım künyeleri eklentiye hiç aktarılmamıştı.
- DergiPark toplaması bitti: 147 dergi, 678 tanıtım. Katalog yeniden kuruldu: 204.214 baskı, 186.654 eser, ilahiyat 34.647 (doğrudan 33.349, eserden 1.298).
- `builtin-export`: 201.980 baskı (önce 174.880), 3 parça; çelişkili 2.234 baskı alınmadı. Erturhan: İbnü'l-Hümâm'ın ictihad ve taklid anlayışı (2022), Fıkhî Açıdan Zina ve Cezası (2021), İslam Ceza Hukuku (2020), Temel Fıkıh Bilgileri (2018, 2. bs.), İslâm Ceza Hukuku Etrafındaki Tartışmalar (2008), İslâm Ceza Hukukunda İçtima (2003).
- Kural: katalog yeniden kurulduğunda `builtin-export` da çalıştırılıp commit edilmeli; eklentiye yansıması için `main`'e alınmalı.

## 6 Aralık 2026 — büyük yayınevleri (kullanıcı isteği: "Ensar, Siyer gibi büyük yayınevlerini katalogla")
- Ensar: kendi "Ensar Neşriyat" listesindeki 703 kitabın hepsi zaten toplanmış; yeni kitap yok.
- Yeni siteler (izin listesinde, robots.txt kısıtlamasız, istekler arası ≥2 sn, yalnız künye): Klasik Yayınları (liste sayfaları), Erkam Yayınları (Ticimax ürün özellikleri, 1.247 ürün), Timaş (site haritası, 5.703 ürün; kitabın kendi markası JSON-LD publisher'dan; "Yayın Tarihi" ilk baskı tarihi olduğundan yalnız 1. baskıya yazılır).
- Erişilemeyenler (6 Aralık yeniden denendi): Siyer (www.siyer.com.tr sertifika uyuşmuyor; resmî alan adı bulunamadı), İz, İnsan, Fecr, TDV Yayın, Işık, Çağrı (bağlantı yok/kesiliyor), Rağbet (Cloudflare 522), Semerkand (semerkandpazarlama.com'a yönleniyor; izin listesinde değil), Eskiyeni (alan adı satılık). Ötüken ve İletişim yönlendiriyor; ayrıştırıcı bekliyor.

## 6 Aralık 2026 22:47 (TR) — zamanlanmış çalıştırma
- ISAM: hukuk sınıfı `q=islam` sorgusu (toplam 10.010, ≈201 sayfa) dilimleri sürüyor; 47. sayfa tamamdı, din.jsonl 50.296 satır. Son kurulum (21:13 TR) bu çalıştırmadan hemen önceydi → yeniden kurulum yok.
- Katalog (son kurulum): 204.214 baskı, 186.654 eser, ilahiyat 34.647 (doğrudan 33.349, eserden 1.298). Yerleşik kitap veritabanı 201.980 baskıyla yayımlandı (536e2d0).
- Yayınevi toplamaları: Klasik 267 (tamam), Erkam 852/1.247, Timaş 1.174/5.703 sürüyor.
- Kalite: yayınevi künyesinde "Dizi Editörü/Editörleri" artık dizi adına karışmıyor (Klasik'te 166 kart); "İslami İlimler" ve "İslam Düşüncesi Klasikleri" dizi adları ilahiyat alanını adlandırdığı için `PUBLISHER_THEOLOGY`'e eklendi. 329 test.
- Sıradaki: Erkam ve Timaş bitince yeniden kurulum + `builtin-export` + (kullanıcı isterse) yayın; ISAM dilimlerini sürdür.

## 2026-12-07 ~02:30 (TR) — Timaş tamam, yeniden kurulum

- Timaş toplaması bitti: 5.703 kart, 0 hata (2 saatlik arka plan sınırında bir kez durdu, kaldığı yerden sürdü).
- Yeniden kurulum: 211.335 baskı, ilahiyat 35.125 (doğrudan 33.772, eser yoluyla 1.353).
- builtin-export: 208.941 kitap (önceki 201.980). Eklentide Timaş 4.011, Erkam 911, Ensar 951, Klasik 158 eşleşme.
- typecheck, 329 test, build geçti. main'e yayın kullanıcı onayı bekliyor.

## 7 Aralık 2026 ~11:00 (TR) — zamanlanmış çalıştırma
- Önceki: Timaş, Erkam ve Klasik kitaplarıyla yerleşik veritabanı 208.941 kitapla main'e alındı ve yayımlandı (68da5b6; main'deki Vefeyât birleştirmesiyle, 769 test).
- ISAM: hukuk sınıfı `q=islam` sorgusu tamamlandı (201/201 sayfa, toplam 10.010). Şimdi kalan diller (`--lang=-tur,-ota`, toplam 54.781; 116. sayfadan) dilimleri sürüyor. din.jsonl 57.306 satır.
- v2 artışı ≈5.300 → tam kurulum: 212.500 baskı, 194.555 eser, ilahiyat 35.851 (doğrudan 34.474, eserden 1.377). ISAM: 30.914 ham, 23.776 baskı, 4.055 eşleşme, 4.933 inceleme.
- builtin-export: 210.085 kitap (dalda; main'e alınması kullanıcı onayı bekliyor).
- Kalite: Timaş'ın "Editör" etiketi yayınevinin iç editörü (67 ad, 4.031 kitap; Yalçın Yaman tek başına 773) → `houseEditor` seçeneğiyle eser editörü sayılmıyor; etkisi bir sonraki kurulumda. 770 test.
- Sıradaki: kalan diller dilimlerini sürdür; ≥5.000 v2 artışında kurulum + builtin-export.

## 7 Aralık 2026 23:03 (TR) — zamanlanmış çalıştırma
- ISAM: kalan diller (`--lang=-tur,-ota`, toplam 54.781) dilimleri sürüyor; son biten dilim "lastPage": 300; din.jsonl 64656 satır. Konteyner bir kez yeniden başladı; toplayıcı kaldığı yerden sürdü, veri kaybı yok.
- Kurulum: 212.592 baskı, 194.607 eser, ilahiyat 35.943 (doğrudan 34.566, eserden 1.377). ISAM: 31.070 ham, 23.869 baskı, 4.056 eşleşme, 4.996 inceleme. Geçersiz ISBN 1.118, çoklu ISBN 1.265.
- Not: kurulum yalnız Türkçe (`--only-tr`) ISAM kartlarını aldığından, kalan diller dilimleri kurulumda az artış getiriyor; yeniden kurulum eşiği Türkçe v2 artışına göre ölçülmeli (bu kurulum ≈7.200 toplam artışla yapıldı, katkısı 92 baskı).
- builtin-export: 210.177 kitap (dalda; main'e alınması kullanıcı onayı bekliyor).
- Kalite: ISAM sorumluluk bildiriminde "neşr.:" kısaltması da nâşir sayılıyor (önce yalnız "nşr."; ≈50 kartta ad düşüyordu). "şerh/şrh.", "tahric", "ta'lik", "i'dad" için İSNAD rolü olmadığından tahmin edilmiyor. Etkisi (Timaş iç editörü düzeltmesiyle birlikte) bir sonraki kurulumda.
- Sıradaki: kalan diller dilimlerini sürdür; Türkçe v2 artışı ≥5.000 olunca kurulum + builtin-export.

## 7 Aralık 2026 (TR, gece) — ISAM inceleme kuyruğu çözümlemesi
- ISAM'ın incelemede kalan 4.996 kaydı: 3.256 kimlik çatışması (ISBN aynı, alan farkı), 2.057 olası mükerrer, 102 geçersiz ISBN. Tek hedefli çatışmalar 2.885.
- Çatışmaların çoğu gerçek fark: başlık (612 + alt başlık eki 278), yayınevi yazımı (369), yıl (yeniden basım, 86+), ve yazar adının farklı transliterasyonu ("Elmalılı Muhammed Hamdi Yazır" / "Mehmed Hamdi Yazır", "Bursevi" eksik). Kural gereği incelemede bırakıldı; yalnız ad sırası farkı 7 kayıtta.
- Düzeltme: sorumluluk bildirimindeki rol sözcükleri ad sayılmıyor ("Ahmed Dede Müneccimbaşı, metin, notlar ve çev.: …" → "metin" yazar değil). Büyük harf içermeyen ~30 sahte ad ("geniş izah", "metin", "tahkik", "çeviri", "inceleme"…) bir sonraki kurulumda düşer.

## 8 Aralık 2026 11:08 (TR) — zamanlanmış çalıştırma
- ISAM: kalan diller (`--lang=-tur,-ota`, toplam 54.781) dilimleri sürüyor; son biten dilim "lastPage": 456; din.jsonl 71906 satır. Konteyner bir kez daha yeniden başladı; toplayıcı kaldığı yerden sürdü.
- Türkçe v2 artışı yok, ama bekleyen üç ayrıştırma düzeltmesi (Timaş iç editörü, "neşr.", rol sözcüğü ad sayılmaz) için tam kurulum yapıldı: 212.880 baskı, 194.790 eser, ilahiyat 36.233 (doğrudan 34.855, eserden 1.378). ISAM: 31.423 ham, 24.160 baskı, 4.061 eşleşme, 5.056 inceleme. Geçersiz ISBN 1.131. Doğrulama: "metin"/"tahkik" gibi sahte adlar 0; Timaş'ta iç editör katkısı 0.
- builtin-export: 210.462 kitap (dalda; main'e alınması kullanıcı onayı bekliyor).
- Kalite: geçersiz ISBN'lerin yayınevi kısmı incelendi. Timaş'ta 154 ürünün JSON-LD gtin13'ü mağaza barkodu (152…) → 978/979 dışı gtin13 artık ISBN sayılmıyor. ISBN'siz mağaza ürünleri (kitap setleri "Seti (8 Kitap)", bez çanta, boş defter, dergi sayısı) baskı olarak alınmıyor: ≈437 kart (Timaş 399, Ketebe 27, Beyan 6, Erkam 4, IRCICA 1). Kendi ISBN'i olan çok ciltli takımlar ve "Hatıra Defteri" gibi başlıklar etkilenmez. Etkisi bir sonraki kurulumda. 771 test.
- Not: JavaScript `\b` u bayrağıyla da Türkçe harfleri (ı, Ç) sözcük harfi saymıyor; yeni kurallarda `(?<!\p{L})…(?!\p{L})` kullanılmalı.
- Sıradaki: kalan diller dilimlerini sürdür; Türkçe v2 artışı ≥5.000 ya da bekleyen düzeltme olunca kurulum + builtin-export.

## 9 Aralık 2026 19:55 (TR) — zamanlanmış çalıştırma (8 Aralık akşam ve 9 Aralık sabah çalıştırmaları gecikmeli)
- Oturum işçisi yeniden başladı; ISAM toplayıcısı 548. sayfadan sonra yeniden başlatılmamıştı (≈1,5 gün boş). 16:37 UTC'de kaldığı yerden yeniden başlatıldı. din.jsonl 76.156 satır; kalan diller (`--lang=-tur,-ota`, toplam 54.782) 548. sayfa tamam.
- Kurulum (mağaza ürünleri düzeltmesi için): 212.565 baskı (−315 kitap olmayan ürün), 194.415 eser, ilahiyat 36.387 (doğrudan 35.009, eserden 1.378). ISAM: 31.602 ham, 24.317 baskı, 4.065 eşleşme, 5.077 inceleme. Yayınevi: 14.267 ham, 13.033 baskı, 1.234 inceleme. Geçersiz ISBN 919 (önce 1.131).
- builtin-export: 210.146 kitap (dalda; main'e alınması kullanıcı onayı bekliyor).
- Kalite: `\b` taraması — Türkçe harf sınırında `\b` kullanan tek kural IRCICA künyesindeki `\b(Istanbul|İstanbul)\b` idi; noktalı "İstanbul" hiç eşleşmiyordu. `(?<!\p{L})…(?!\p{L})` ile düzeltildi. 771 test.
- Sıradaki: kalan diller dilimlerini sürdür; Türkçe v2 artışı ≥5.000 ya da bekleyen düzeltme olunca kurulum + builtin-export.

## 9 Aralık 2026 23:08 (TR) — zamanlanmış çalıştırma + yayınevi marka adı kuralı
- ISAM: kalan diller dilimleri sürüyor; son biten dilim "lastPage": 571; din.jsonl 77556 satır.
- Kalite: aynı ISBN'i paylaşan, başlık/yazar/yer/yıl uyuşan kayıtlarda yayınevi adının marka biçimi ("Timaş" / "İlk Genç Timaş", "İş Bankası" / "İş Bankası Kültür", "Can" / "Can Sanat") artık aynı yayınevi sayılıyor (`sameHouse`; kısa çekirdek tümüyle uzun adda, en az 4 harf). ISBN'siz eşleşmede (olası mükerrer) kullanılmıyor. Timaş sitesi 28 marka adı kullanıyor.
- Kurulum: 212.585 baskı, 194.433 eser, ilahiyat 36.456 (önce 36.387). Eşleşme ISAM 4.065→4.201, yayınevi 473→552; inceleme ISAM 5.077→4.947, yayınevi 1.234→1.155; kimlik çatışması 9.272. Geçersiz ISBN 920. 772 test.
- Kullanıcı kararı bekliyor: yer bilgisi olmayan 6.484 Crossref kitabında Türkiye ISBN grubu (978-975/605/625) kapsam kanıtı sayılsın mı (KKTC çekincesi). Kural otomatik uygulanmadı; deneme değişikliği geri alındı.
- Sıradaki: kalan diller dilimlerini sürdür; kullanıcı ISBN grubu kararını verirse uygula + kurulum.

## 10 Aralık 2026 (TR, gece) — Türkiye ISBN grubu kapsam kanıtı (kullanıcı kararı)
- Kullanıcı kararı (9 Aralık 2026): yayın yeri ve ülkesi yazmayan kayıtta, bütün geçerli ISBN'ler Türkiye grubundaysa (978-975/605/625; ISBN-10 975/605) kayıt Türkiye kapsamında sayılır. Yazılı yer önce gelir; KKTC yayınevleri aynı grubu kullandığından seyrek KKTC kaydı girebilir. `turkishIsbn` + `publicationScope`; BIBLIYOGRAFIK-KATALOG.md kuralı güncellendi. 773 test.
- Kurulum betiği: Özgür KBART kayıtları artık doğrudan baskı açtığından PDF künyeleri KBART'tan önce alınıyor; elle başlık onayları ham kayıt 75/216/223 → baskı 11/36/37 (baskı numaraları değişmedi).
- Kurulum: 219.682 baskı (+7.097), 201.040 eser, ilahiyat 36.825 (doğrudan 35.435). Crossref baskı 5.755→12.206, inceleme 6.855→404; bölümü kitaba bağlanan parça 29.630→52.061. K10plus +377, ISAM +379 baskı (ISAM'da yeni dilimlerin payı da var).
- builtin-export: 216.832 kitap (dalda; main'e alınması kullanıcı onayı bekliyor).
- ISAM: kalan diller 610. sayfa tamam; din.jsonl 79.256 satır.

## 10 Aralık 2026 10:48 (TR) — zamanlanmış çalıştırma
- ISAM: kalan diller (`--lang=-tur,-ota`, toplam 54.782) dilimleri sürüyor; 698. sayfa tamam, din.jsonl 83.656+ satır. Gece konteyner yeniden başladı; toplayıcı kaldığı yerden yeniden başlatıldı. Türkçe v2 artışı yok; kurulum yapılmadı (son kurulum: 219.682 baskı, 201.040 eser, ilahiyat 36.825, Crossref inceleme 404).
- Denetim: ISBN grubu kuralıyla giren, yeri/ülkesi olmayan 7.126 baskının yayınevleri tarandı; KKTC yayınevi (Kıbrıs, Lefkoşa, Girne, Yakın Doğu, Doğu Akdeniz…) yok. İlk sıralarda Bidge, Pegem, Vizetek, Holistence, Efe Akademik, Fecr, İstanbul Üniversitesi Yayınevi.
- Kalite: bazı Crossref üyeleri künyeyi yayınevi alanına yazıyor ("Ankara:Pegem Akademi Yayıncılık", ≈260 baskı). Baştaki Türkiye yeri iki noktadan önceyse yer, kalanı yayınevi sayılıyor (kanıt yolu "publisher"; `publisher-location` varsa o önce gelir). Web adresi olan yayınevi değerleri ("https://www.pegem.net/…") yayınevi sayılmıyor. Etkisi bir sonraki kurulumda. 774 test.
- Sıradaki: kalan diller dilimlerini sürdür; Türkçe v2 artışı ≥5.000 ya da bekleyen düzeltme birikince kurulum + builtin-export. 216.832 kitaplık yerleşik veritabanı dalda, main'e alınması kullanıcı onayı bekliyor.

## 10 Aralık 2026 23:10 (TR) — zamanlanmış çalıştırma
- Kullanıcı onayıyla ("maine al") 216.832 kitaplık yerleşik veritabanı main'e alındı (4c908f6; main'deki performans laboratuvarı çalışması önce dala birleştirildi, 855 test). test ve pages iş akışları başarılı.
- ISAM: kalan diller (`--lang=-tur,-ota`, toplam 54.782) 853. sayfa tamam; din.jsonl 91.856 satır. Bir konteyner yeniden başlatması daha oldu; toplayıcı kaldığı yerden sürdü.
- Kurulum (Crossref "Ankara: Pegem" düzeltmesi için): 220.152 baskı, 201.366 eser, ilahiyat 37.287 (doğrudan 35.897, eserden 1.390). ISAM: 32.734 ham, 25.301 baskı, 4.345 eşleşme, 5.138 inceleme. Crossref: 12.215 baskı, 395 inceleme. Geçersiz ISBN 924. Doğrulama: yayınevi alanında "Ankara: Pegem…" kalmadı; iki noktasız "Ankara Pegem Akademi Yayıncılık" (573) kanıtsız olduğundan ayrılmadı.
- builtin-export: 217.305 kitap (dalda; main'e alınması kullanıcı onayı bekliyor).
- Sıradaki: kalan diller dilimlerini sürdür (≈243 sayfa kaldı); ardından genel sorguya dönme kararı. Türkçe v2 artışı ≥5.000 ya da bekleyen düzeltme olunca kurulum + builtin-export.

## 11 Aralık 2026 11:20 (TR) — zamanlanmış çalıştırma
- ISAM: kalan diller (`--lang=-tur,-ota`, toplam 54.782) 922. sayfa tamam, sonraki dilim sürüyor; din.jsonl 95.056 satır. Türkçe v2 artışı yok.
- Kalite: ISAM'da 851 kayıt yılı miladî/hicrî çift olarak veriyor ("2021/1442", "1928/1347"). Eşleştirme iki yıllı değeri tek yıl saymadığından aynı ISBN'li "2021" kaydıyla yıl farkı (yeniden basım ya da kimlik çatışması) görünüyordu. Hicrî yıl miladî yıla ±1 içinde uyuyorsa çift tek yayın yılı sayılıyor (yalnız karşılaştırmada; künye değeri olduğu gibi kalır). İki hicrî yıl ("1340/1342") etkilenmez. 856 test. Commit yazarı CLAUDE.md'ye göre "Derkenar" yapıldı.
- Kurulum: 220.191 baskı, 201.470 eser, ilahiyat 37.411 (doğrudan 36.027, eserden 1.384). K10plus 93 mükerrer baskı birleşti (eşleşme 3.195→3.232). ISAM: 32.918 ham, 25.436 baskı, 4.358 eşleşme, 5.177 inceleme (çift tarihli kayıtlarda kalan çatışmalar başka alan farkından). Geçersiz ISBN 931.
- builtin-export: 217.325 kitap (dalda; main'de 216.832, alınması kullanıcı onayı bekliyor).
- Sıradaki: kalan diller dilimlerini sürdür (≈174 sayfa); Türkçe v2 artışı ≥5.000 ya da bekleyen düzeltme olunca kurulum + builtin-export.

## 11 Aralık 2026 23:15 (TR) — zamanlanmış çalıştırma
- ISAM: kalan diller (`--lang=-tur,-ota`, toplam 54.784) 1.060. sayfa tamam, sonraki dilim (≈1.070. sayfada) sürüyor; din.jsonl 102.256 satır. Türkçe v2 artışı yok; kurulum bekleyen düzeltme için yapıldı.
- Kalite: ISAM'da 696 kaydın ISBN'i denetim hanesini tutmuyor; 102'si "olası mükerrer" olarak incelemedeydi (başlık, yazar, yıl, baskı, yayınevi uyuşuyor, ortak kimlik yok). Ölçüm: çoğunun ISBN'i adayınkinden tek tuş farklı ("97654730849" ↔ 978-975-4730-84-5; "9759754735246" ↔ 978-975-4735-24-6). Kural: künyesi uyuşan adaylardan yalnız birinin ISBN'i tek yazım kaymasıyla (değişiklik, yer değiştirme, eksik/fazla rakam) elde ediliyorsa kayıt bağlanır (`isbn-typo-match`); ISBN düzeltilmez. Künyesi farklı yakın ISBN'ler (ör. aynı yayınevinin başka cildi) bağlanmaz. BIBLIYOGRAFIK-KATALOG.md'ye yazıldı. 857 test.
- Kurulum: 220.854 baskı, 202.020 eser, ilahiyat 38.092 (doğrudan 36.707, eserden 1.385). isbn-typo-match 71 kayıt (ISAM 61, yayınevi 6, K10plus 3, DergiPark 1). ISAM: 33.746 ham, 26.156 baskı, 4.467 eşleşme, 5.232 inceleme (yeni dilimlerle; geçersiz ISBN'li ISAM incelemesi 102→40). Geçersiz ISBN 942.
- builtin-export: 217.975 kitap (dalda; main'de 216.832, alınması kullanıcı onayı bekliyor).
- Sıradaki: kalan diller dilimlerini sürdür (≈26 sayfa); bitince genel sorguya dönme kararı. Türkçe v2 artışı ≥5.000 ya da bekleyen düzeltme olunca kurulum + builtin-export.

## 12 Aralık 2026 (TR, gece) — ISAM 2xx taraması tamam
- Kalan diller sorgusu (`--lang=-tur,-ota`) 1.096. sayfada bitti: 54.784 kart. din.jsonl 103.540 satır.
- Sorgu dökümü (din.jsonl): Türkçe 538 sayfa, Osmanlıca 51 sayfa, kalan diller 1.096 sayfa, 3xx `islam` kelime araması 201 sayfa (10.010 kart) — hepsi son sayfasına kadar tamam. Eski dil sınırsız 2xx sorgusundan yalnız 152 sayfa (v1 dönemi) var.
- Rutin "dil sınırsız genel sorguya dön" diyor; ancak 2xx toplamı (≈84.180 = Türkçe + Osmanlıca + kalan diller) zaten alınmış durumda. Genel sorgu aynı kartları ≈1.700 sayfa (≈140 saat) boyunca yeniden çekeceğinden başlatılmadı. Sıradaki ISAM sorgusu (ör. 3xx'te "fıkıh", "Kur'an", "hadis", "tasavvuf" gibi başka kelimeler ya da 1xx'te İslam felsefesi) kullanıcı kararı bekliyor.
- Kurulum yapılmadı: son kurulumdan beri yalnız ≈1.300 yabancı dilli kart eklendi, Türkçe v2 artışı yok.

## 12 Aralık 2026 (TR, gece) — ISAM 3xx kelime aramaları (kullanıcı kararı: önce 3xx kelimeleri, sonra 1xx)
- Ölçüm (`--shelf 3 --words <kelime> --limit 1`, ilk sayfalar alındı): fıkıh 38 (bitti), kuran 337 (7 sayfa), hadis 249 (5), tasavvuf 80 (2), şeriat 378 (8), vakıf 631 (13), fetva 31 (bitti). Toplam ≈1.700 kart; "islam" aramasıyla örtüşenler toplanır, aktarımda aynı kayıt kimliği tek sayılır. din.jsonl 103.859 satır.
- Not: arama tam kelime gibi davranıyor ("fıkıh" 38 kart); "fıkhı/fıkhî" gibi çekimler ayrıca ölçülebilir.
- Sıra: kuran → hadis → tasavvuf → şeriat → vakıf; ardından 1xx ölçümü (`--shelf 1 --words islam --limit 1`).
- 3xx kelime aramaları tamam: kuran 337, hadis 249, tasavvuf 80, şeriat 378, vakıf 631 (fıkıh 38, fetva 31 ölçümde bitmişti). din.jsonl 105.284 satır.
- 1xx ölçümü: `--shelf 1 --words islam` 3.294 kart (66 sayfa), `kelam` 148 (3 sayfa); `tasavvuf` ölçümü konteyner yeniden başlatılınca yarım kaldı. İlk 100 kartın 84'ü ISAM'ın 181.2 numarasında (İslam felsefesi: Fârâbî, İbn Rüşd, İbn Sînâ, Kirmânî…); kalanlar 100/160/170 gibi genel felsefe.
- Açık karar: 1xx kartları bugün hiçbir kuralla ilahiyat sayılmıyor. 181.2'yi (İslam felsefesi) `isam-islam-sinif` gibi ilahiyat kanıtı saymak kullanıcı onayı bekliyor; o zamana dek kartlar katalogda yer alır, ilahiyat sayısına girmez.
- Sıra: 1xx islam (66 sayfa) → kelam → tasavvuf.

## 12 Aralık 2026 11:10 (TR) — zamanlanmış çalıştırma
- ISAM 1xx: `islam` 66 sayfa tamam (3.294 kart), `kelam` 3 sayfa tamam (148), `tasavvuf` sürüyor. 1xx kartlarının 2.917'si 181.2 (İslam felsefesi). din.jsonl 108.700+ satır.
- 3xx kelime kartlarının bugünkü kurallarla ilahiyat payı (yer numarası .297/347.22 ya da İslam hukuku başlığı): şeriat 368/378, fıkıh 37/38, fetva 28/31, kuran 142/337, hadis 136/249, tasavvuf 9/80, vakıf 27/631. Kalanlar çoğunlukla 361.7 (vakıf/hayır kurumları; ilahiyat değil) ve 377.8 (84 kart; din eğitimi olabilir, incelenmedi).
- Kurulum (son kurulumdan beri ≈6.600 kart): 222.069 baskı, 203.057 eser, ilahiyat 38.283 (doğrudan 36.852, eserden 1.431). ISAM: 35.720 ham, 27.576 baskı, 4.887 eşleşme, 5.571 inceleme. Geçersiz ISBN 999. typecheck, 857 test, build geçti.
- builtin-export: 219.118 kitap (dalda; main'de 216.832, alınması kullanıcı onayı bekliyor).
- Açık kararlar: (1) 181.2 İslam felsefesini ilahiyat kanıtı sayma; (2) 377.8 rafının incelenmesi.
- Sıradaki: 1xx tasavvuf bitince ISAM'da yeni sorgu yok; kullanıcı kararıyla 181.2 kuralı + kurulum.

## 12 Aralık 2026 22:55 (TR) — zamanlanmış çalıştırma
- ISAM: 1xx `tasavvuf` tamam (103). Planlı bütün sorgular bitti; onaylı 3xx kapsamı içinde çekim aramaları başladı (`islami`, `fıkhı`, en çok 11'er sayfa). Kurulum yok (son kurulumdan beri <5.000 kart).
- İnceleme (kalite işi, kod değişmedi): ISAM'ın 377.8 rafı (alt numaralar 377.8956 Türkiye, 377.8943 Almanya …) din eğitimi/İslam eğitimi rafı: din dersleri, imam-hatip liseleri, medreseler, darülkurralar, "et-Terbiyetü'l-İslâmiyye", Diyanet din rehberliği, Avrupa'da din eğitimi. Toplananlar içinde 1.290 benzersiz kart (377.8: 1.170, 377.8956: 70). Din eğitimi ilahiyat fakültelerinin anabilim dalı olduğundan ilahiyat kanıtı sayılması önerildi; kullanıcı onayı bekliyor. Uygulanırsa `ISAM_ISLAMIC_CLASS`'a `377\.8` eklenir.
- Açık kararlar: 181.2 (İslam felsefesi, 2.917 kart) ve 377.8 (din eğitimi, 1.290 kart) ilahiyat kanıtı sayılsın mı.
- 12 Aralık 2026 ≈23:20 (TR): ISAM istekleri üç kez art arda "fetch failed" ile düştü (`islami`, `fıkhı`, 300 sn sonra tek sayfa denemesi); genel ağ (npm) çalışıyor. Kalıcı engel olup olmadığı belli değil; toplayıcı durduruldu, tekrar tekrar denenmedi. Sonraki çalıştırma bir kez `--shelf 3 --words islami --limit 1` ile denesin; yine düşerse not düşüp beklesin.

## 13 Aralık 2026 (TR) — din bilimleri rafları (kullanıcı kararı)
- Kullanıcı: "say, din bilimleri de ilahiyatın altında". ISAM 181.2 (İslam felsefesi) ve 377.8 ile alt numaraları (din eğitimi) `isam-islam-sinif` kanıtına eklendi; genel felsefe/eğitim numaraları sayılmaz. BIBLIYOGRAFIK-KATALOG.md'ye "ISAM raf numarasıyla ilahiyat kanıtı" bölümü yazıldı. 857 test.
- Kurulum: 222.069 baskı (değişmedi), ilahiyat 38.283 → 39.373 (doğrudan 36.852 → 37.960, eserden 1.413). ISAM: 35.720 ham, 27.576 baskı, 4.887 eşleşme, 5.571 inceleme. Geçersiz ISBN 999.
- ISAM bağlantısı 12 Aralık gecesi "fetch failed" veriyordu; sonraki çalıştırma bir kez denesin (`--shelf 3 --words islami --limit 1`).

## 13 Aralık 2026 11:30 (TR) — zamanlanmış çalıştırma
- ISAM: bağlantı hâlâ yok. `--shelf 3 --words islami --limit 1` ön planda "fetch failed" ([agent-proxy] satırı yok); 300 sn sonra robots.txt denemesi `curl: (35) Recv failure: Connection reset by peer` (TLS el sıkışmasında karşı taraf kesiyor). Vekil reddi değil; ISAM sunucusu kapalı ya da çıkış adresini engelliyor olabilir. Toplama durduruldu; tekrar tekrar denenmedi. din.jsonl 108.829 satır (değişmedi).
- Kalite: Yordam bazı alanları çift kodluyor; kartlarda "&ldquo;", "&eacute;", "&lsquo;", "&lrm;" kalmıştı (≈110 kart; ör. "&Ldquo;İslam Gerçeği&Rdquo;" başlığı düzgün kayıtla eşleşmiyordu). `isamRecord` başlık, sorumluluk, künye ve yayın alanlarını ikinci kez çözüyor; varlık listesi genişletildi. 858 test.
- Kurulum: 222.067 baskı (−2), 203.052 eser, ilahiyat 39.376 (doğrudan 37.961, eserden 1.415). ISAM: 27.587 baskı, 4.908 eşleşme (+21), 5.552 inceleme (−19). Katalogda çözülmemiş "&ldquo;/&eacute;/&lsquo;" kalmadı. Geçersiz ISBN 999.
- Sıradaki: sonraki çalıştırma ISAM'ı bir kez denesin (`--shelf 3 --words islami --limit 1`, ardından `fıkhı`); düşerse not düşüp beklesin.

## 13 Aralık 2026 22:55 (TR) — zamanlanmış çalıştırma
- ISAM bağlantısı geri geldi (tek sayfa denemesi başarılı).
- Çekim aramaları ölçüldü: 3xx `islami` 2.853 kart, `fıkhı` 268 kart; ikisinin de ilk 50 kartının hepsi daha önce (`islam`/diğer kelimelerle) toplanmıştı. ISAM kelimeyi köküyle arıyor; bu aramalar yeni kart getirmiyor, dilimleri durduruldu. din.jsonl 108.929 satır.
- Sonuç: ISAM'da 2xx tamamı, 3xx (islam + 7 kelime) ve 1xx (islam, kelam, tasavvuf) toplandı; onaylı kapsamda yeni sorgu kalmadı. Kurulum yok (yeni kart yok).
- Katalog (son kurulum): 222.067 baskı, ilahiyat 39.376, ISAM 5.552 inceleme, geçersiz ISBN 999.
- Sıradaki: ISAM toplayıcısı kullanıcı yeni sorgu verene dek boşta. Çalıştırmalar kalite işlerine (inceleme kuyruğu, İSNAD sorunları) ve izinli açık kaynaklara (K10plus, DNB, Crossref, Open Library) ağırlık verir.

## 14 Aralık 2026 11:30 (TR) — zamanlanmış çalıştırma
- ISAM: onaylı kapsam tamam; toplayıcı boşta (yeni sorgu yok). din.jsonl 108.929 satır.
- Kalite: ISAM sorumluluk cümlelerinde yabancı dildeki rol yazımları sayıldı ve tanındı: herausgegeben von (≈135), hrsg., herausgeber, editors (53), general/volume editor(s), translated / translation / translator(s) (≈64), traduction / traduit par (≈70), übersetzt von / übersetzung, ta'rîb (69). Sonuç: çevirmen 11.933 → 12.334, editör 7.415 → 8.050. Dizi/yardımcı/danışman editörler kitabın editörü sayılmaz; "translated and annotated by" gibi çift roller tahmin edilmez. Ad listelerinde "and/und" ayırıcı. 859 test.
- Kurulum: sayılar değişmedi (222.067 baskı, 203.052 eser, ilahiyat 39.376; ISAM 27.587 baskı, 4.908 eşleşme, 5.552 inceleme; geçersiz ISBN 999) — roller yazar anahtarını etkilemiyor, künye içeriği zenginleşti.
- Sıradaki: kalite işleri (incelemedeki ISAM başlık farkları; "red.", "tashih", "şerh" gibi belirsiz roller için kullanıcı kararı) ve izinli açık kaynaklar.

## 14 Aralık 2026 23:20 (TR) — zamanlanmış çalıştırma
- ISAM: onaylı kapsam tamam; toplayıcı boşta. din.jsonl 108.929 satır.
- Kalite: `isnad:name-caps` uyarılarının 9.193'ü Crossref'ten (üyeler adları büyük harfle bildiriyor: "FİLİZ KİBAR"). `personCase`: ad tamamen büyük harfse İSNAD ad biçimine (isnadName) çevrilir; I harfi içeren ad yalnız Türkçeye özgü büyük harf (Ç, Ğ, Ş, İ) varsa çevrilir (I → ı), aksi hâlde Işık/Isık belirsizliği yüzünden bildirildiği gibi kalır. 860 test.
- Kurulum: name-caps 9.269 → 850; baskı/eser/ilahiyat değişmedi (222.067 / 203.052 / 39.376; yazar anahtarı büyük-küçük harf duyarsız). ISAM 5.552 inceleme; geçersiz ISBN 999.
- builtin-export: 219.110 kitap (dalda; main'de 216.832, alınması kullanıcı onayı bekliyor).
- Sıradaki: kalite işleri; ISAM'da yeni sorgu kullanıcı kararıyla.

## 15 Aralık 2026 11:30 (TR) — zamanlanmış çalıştırma
- ISAM: onaylı kapsam tamam; toplayıcı boşta. din.jsonl 108.929 satır.
- Kalite: eşleşen baskıda yayınevi seçimi yalnız kaynak önceliğine bakıyordu; 470 baskıda tam ad başka kaynakta dururken kısa ya da Türkçe harfsiz yazım seçiliyordu ("Timaş" / "Timaş Yayınları", "Yapi Kredi Yayinlari" / "Yapı Kredi Yayınları"). `fullerPublisher`: aynı yayınevinin iki yazımından Türkçe harfli/büyük harfli ya da genel eki (Yayınları, Yayınevi, Neşriyat, Kitabevi, Matbaası…) taşıyanı seçilir; ad uydurulmaz, kaynaklardaki yazımlardan biri seçilir. 861 test.
- Kurulum: publisher-known 9.591 → 9.166, publisher-short 37.152 → 36.975, turkish-letters 4.213 → 4.171, publisher-case 6.836 → 6.767. Baskı/ilahiyat değişmedi (222.067 / 39.376); ISAM inceleme 5.552; geçersiz ISBN 999.
- builtin-export: 219.110 kitap (dalda; main'de 216.832, alınması kullanıcı onayı bekliyor).

## 15 Aralık 2026 23:20 (TR) — zamanlanmış çalıştırma

- ISAM toplayıcısı boşta: onaylı kapsam tamam, yeni sorgu verilmedi.
- Kalite işi: aynı baskı numarasını farklı yazan baskı ifadeleri ("1" / "1. Aufl.", "3. bs", "2. basılış") artık alan çakışması sayılmıyor; baskı sözcüğü kalıbına "bs." ve "basılış" eklendi.
- Yeniden kurulum: baskı 222.067 → 222.080, ilahiyat 39.376 → 39.377.
  field-conflict 3.058 → 2.642 (baskı çakışması kalan 52), possible-duplicate 7.642 → 7.633,
  identifier-conflict 9.936 → 9.934, shared-identifier 4.810 → 4.818, geçersiz ISBN 999.
  K10plus inceleme 13.453 → 13.444; ISAM inceleme 5.552, eşleşen 4.908 (değişmedi).
- Yerleşik kitap verisi dalda 219.254 kayıt; main hâlâ 216.832 (yayın kullanıcı onayı bekliyor).
- typecheck, test (861) ve build geçti.

## 16 Aralık 2026 (TR) — zamanlanmış çalıştırmalar (sabah 10:48 ve akşam 22:48)

- ISAM toplayıcısı boşta: onaylı kapsam tamam, yeni sorgu verilmedi.
- Kalite işi 1 (sabah): ISAM'ın incelemedeki "identifier-conflict" kayıtlarının bir kısmı cildi ayrı alanda yazıyordu
  ("Sefine-i Evliya", cilt 2), aynı ISBN'li baskı ise cildi başlığa eklemişti ("Sefîne-i Evliyâ. 2"). Yeni `sameVolumeTitle`
  kuralı, yalnız düz sayısal cilt için ve yalnız ortak kimlik varken, bu iki yazımı aynı başlık sayar; farklı cilt
  numarası çakışma olarak kalır, "cilt 2" gibi ek sözcüklü başlıklar ve Roma rakamı kapsam dışıdır.
- Kalite işi 2 (akşam): bu eşleşmeler yalnız cilt yazımı yüzünden başlık alan çakışması üretiyordu (93 kayıt);
  başlıklar cilt numarası eklenince aynı oluyorsa artık çakışma sayılmıyor.
- Yeniden kurulum sonuçları (15 Aralık → bugün): baskı 222.080 (değişmedi), ilahiyat 39.377 → 39.410.
  ISAM eşleşen 4.908 → 4.991, ISAM inceleme 5.552 → 5.469; identifier-conflict 9.934 → 9.851;
  field-conflict 2.642 → 2.668 (ara kurulumda 2.741 idi); possible-duplicate 7.633; geçersiz ISBN 999.
  K10plus inceleme 13.444, eşleşen 3.231 (değişmedi).
- Yerleşik kitap verisi dalda 219.227 kayıt (birleşen ciltler nedeniyle 27 eksik); main hâlâ 216.832 (yayın kullanıcı onayı bekliyor).
- typecheck, test (862) ve build geçti.
- Sıradaki adım: ISAM incelemesinde kalan ~3.600 identifier-conflict kaydının geri kalan nedenleri
  (yayınevi adı farkları, alt başlık farkları) için güvenli kurallar; field-conflict'teki kalan 26 artışın incelenmesi.

## 17 Aralık 2026 (TR) — zamanlanmış çalıştırma (sabah 10:48)

- 16 Aralık akşamı kullanıcı onayıyla ("maine al") dal main'e alındı (main'in 216 yeni commit'i önce dala birleştirildi;
  1.306 test ve 202 taklit Word smoke denetimi geçti); GitHub Pages yayını başarılı. Canlı kitap kataloğu 219.227 kayıt.
- ISAM toplayıcısı boşta: onaylı kapsam tamam, yeni sorgu verilmedi.
- Tanı: ISAM incelemesindeki 3.335 identifier-conflict kaydında bozulan koşullar — başlık 763, yazar 589, başlık+yazar 310,
  başlık+yıl 244, yayınevi 211, yıl 204 (ilk sıralar). Çoğu gerçek ad/başlık/yıl farkı, incelemede kalmalı. Yayınevi
  farkları dağınık (kısaltma, farklı ortak yayıncı), tek güvenli kurala elvermiyor.
- Kalite işi: `sameAuthorNames` — ortak kimlikli kayıtlarda yazar yalnız ad sırası (aile adı başta: "İzmirli İsmail Hakkı"),
  "el", "b./bin/ibn" ya da "Dr./Prof." unvanıyla ayrılıyorsa aynı sayılır. Sözcükler başka türlü yer değiştirmez
  ("Muhammed b. Ahmed" / "Ahmed b. Muhammed" ayrı), kişi sayısı ve sırası aynı olmalı; kısaltılmış ilk adlar
  ("F. W. Hasluck") ve transkripsiyon farkları incelemede kalır.
- Yeniden kurulum: baskı 222.080 → 222.084, ilahiyat 39.410 → 39.434. ISAM eşleşen 4.991 → 5.018, ISAM inceleme
  5.469 → 5.438; K10plus inceleme 13.444 → 13.439; identifier-conflict 9.851 → 9.797; field-conflict 2.668 → 2.701
  (yeni eşleşmelerin sayfa sayısı vb. gerçek alan farkları görünür oldu); possible-duplicate 7.633; geçersiz ISBN 999.
- Yerleşik kitap verisi dalda 219.184 kayıt; main'de 219.227 (yayın kullanıcı onayı bekliyor).
- typecheck, test (1.307) ve build geçti.
- Sıradaki adım: başlık farkı grubunda güvenli alt kümeler (yalnız "'den/'ten" gibi ek yazımı, ana başlık ile alt
  başlığın yer değiştirmesi) için ölçüm; yazar grubunda kısaltılmış ilk ad kuralının riski.

## 17 Aralık 2026 (TR) — zamanlanmış çalıştırma (akşam 22:48)

- ISAM toplayıcısı boşta: onaylı kapsam tamam, yeni sorgu verilmedi.
- Kalite işi: `sameTitleSpelling` — ortak kimlikli kayıtlarda başlık yalnız ana/alt başlığın yer değiştirmesiyle (aynı
  sözcükler, en az üç) ya da en az 12 harflik anahtarda tek harflik yazım hatasıyla ayrılıyorsa aynı sayılır; sayıya ve
  Roma rakamına dokunan fark kabul edilmez. Bu eşleşmelerde başlık farkı `title-spelling` bilgi notu olur ve baskıyı
  yerleşik katalogdan alıkoymaz (ilk kurulumda alan çakışması sayıldığı için kitap verisi 304 kayıt düşmüştü; düzeltildi).
- Yan düzeltme: yeni kural Özgür pilotundaki elle onaylı başlık varyantlarını (ham 75/216/223…) kendiliğinden eşleştirdiği
  için `approve-title` yeniden kurulumda hata veriyordu; hedef baskıya zaten bağlı kayıtta artık değişiklik yapmadan geçer.
- Yeniden kurulum: baskı 222.084 (değişmedi), ilahiyat 39.434 → 39.487. Eşleşen: ISAM 5.018 → 5.177, K10plus 3.236 → 3.357,
  DNB 753 → 783, Crossref 1.206 → 1.214, yayınevi 576 → 582. İnceleme: ISAM 5.438 → 5.279, K10plus 13.439 → 13.318.
  identifier-conflict 9.797 → 9.470; field-conflict 2.701 → 2.765 (yeni eşleşmelerdeki sayfa sayısı vb. gerçek farklar);
  title-spelling 331; possible-duplicate 7.633; geçersiz ISBN 999.
- Yerleşik kitap verisi dalda 219.099 kayıt (gerçek alan farkı çıkan 85 baskı incelemeye geçti); main'de 219.227.
- typecheck, test (1.308) ve build geçti. Kurallar docs/BIBLIYOGRAFIK-KATALOG.md'de belgelendi.
- Sıradaki adım: identifier-conflict'te kalan başlık+yıl ve yıl grubu (çoğu gerçek yeni baskı: ISBN'i yeniden kullanan
  basım); bunların "distinct" (ayrı baskı) sayılması için yayınevi eşitliği şartının sameHouse ile gevşetilmesinin ölçümü.

## 18 Aralık 2026 (TR) — zamanlanmış çalıştırma (sabah 10:48)

- ISAM toplayıcısı boşta: onaylı kapsam tamam, yeni sorgu verilmedi.
- Ölçüm (uygulanmadı): identifier-conflict'teki yalnız yıl farkı grubunda (189 kayıt) yayınevi eşitliğini sameHouse'a
  gevşetmek 28 kaydı "ayrı baskı" yapardı; bir kısmı aynı basımın farklı tarih okuması ("2002" / "ca. 2001"), yanlış bölme
  riski kazancından büyük. Başlık farkı olanlar (148) gerçek farklı başlık; incelemede kalır.
- Kalite işi: ISAM künye tarihinde (`isamDate`) boşlukla ayrılmış miladi/hicrî çift, aynı yılın iki takvimdeki karşılığıysa
  (±1) İSNAD biçiminde eğik çizgiyle yazılır ("2022 1443" → "2022/1443", "1343 1925" → "1343/1925"); rumi/hicrî ya da
  aralık çiftleri ("1339 1341", "1993 1996") yazıldığı gibi kalır. Tarih yerine girilmiş ISBN ("978-625-6123-52-6",
  2 kart) tarih sayılmaz.
- Yeniden kurulum: baskı 222.084, ilahiyat 39.487 → 39.488; ISAM eşleşen 5.178, inceleme 5.278; identifier-conflict 9.469;
  field-conflict 2.766; title-spelling 331; possible-duplicate 7.633; geçersiz ISBN 999.
- Yerleşik kitap verisi dalda 219.098 kayıt; main'de 219.227 (yayın kullanıcı onayı bekliyor).
- typecheck, test (1.309) ve build geçti.
- Sıradaki adım: ISAM tarihlerinde köşeli ayraçlı tahmini yıl ("[1982]") ve "2004?" biçimlerinin İSNAD karşılığı;
  rumi/hicrî çiftlerin ("1339 1341") ISAM kart görüntüsündeki anlamının doğrulanması.

## 18 Aralık 2026 (TR) — zamanlanmış çalıştırma (akşam 22:48)

- ISAM toplayıcısı boşta: onaylı kapsam tamam, yeni sorgu verilmedi.
- "[1982]" ve "2004?" biçimli ISAM tarihleri (87 kart) kaynakta yazıldığı gibi bırakıldı: İSNAD karşılığı doğrulanmadan
  biçim değiştirilmez.
- Tanı: ISAM sorumluluk ifadelerinde tanınmayan rol başları sayıldı. En sıkları: "dirase ve tahkik" (yazım varyantlarıyla
  ~1.150), "i'dad" 683, "tashih" 403, "tsh." 343, "yayın yönetmeni" 233, "red." 230, "takdim" 187, "tertib" 172,
  "hakkakahu ve alleka aleyh" ~233.
- Kalite işi: anlamı tek bir İSNAD rolüne denk gelen ifadeler eklendi. Muhakkik: "dirâse ve tahkîk", "tashih ve tahkik",
  "hakkakahu ve allaka aleyh". Hazırlayan: "i'dâd (li'n-neşr)", "prepared by". Editör: "compiled by". Kapsanan kart:
  muhakkik 1.490, hazırlayan 761, editör 55. ISAM katkı iddiaları artık: yazar 32.165, çevirmen 9.850, hazırlayan 4.734,
  editör 3.994, muhakkik 799, sadeleştiren 317, nâşir 107. "tertib", "cem'", "tashih", "işraf", "takdim", yönetmen ve
  koordinatör rolleri tek bir İSNAD rolüne denk gelmediği için alınmadı.
- Yeniden kurulum: baskı 222.084, ilahiyat 39.488; ISAM eşleşen 5.177, inceleme 5.279; identifier-conflict 9.469;
  field-conflict 2.766; contributor-conflict 1.422; possible-duplicate 7.634; geçersiz ISBN 999.
- typecheck, test (1.309) ve build geçti.
- Sıradaki adım: "tsh." / "tashih" (musahhih) ve "şerh/şrh." (şârih) için İSNAD'ın rol kısaltmalarının doğrulanması ve
  Künye atıf biçimlendiricisinde karşılıkları olup olmadığının denetimi (o kod katalog oturumunun alanı dışında; gerekirse
  kullanıcıya sorulacak).

## 19 Aralık 2026 (TR) — zamanlanmış çalıştırma (sabah 10:48)

- ISAM toplayıcısı boşta: onaylı kapsam tamam, yeni sorgu verilmedi.
- Not: musahhih ("tashih", "tsh.") ve şârih ("şerh", "şrh.") rolleri Künye atıf biçimlendiricisinde (src/core) tanımlı değil;
  katalog bu rolleri üretirse atıfta görünmez. Eklemek katalog dışı koda dokunmayı gerektirir; kullanıcıya sorulmadan yapılmadı.
- Kullanıcı sorusu (19 Aralık): Kitapyurdu'nun künye verisi kaynak yapılabilir mi — açık arayüz yok, toplu toplama zamanlanmış
  kural ve lisans gereği yapılmıyor; kullanıcı açıkça isterse önce kullanım koşulları ve robots.txt incelenip raporlanacak.
- Kalite işi: incelemedeki "multiple-isbn" kayıtlarının 56'sında aynı kaydın ISBN-10'u bir de önüne 979 konarak yazılmıştı
  ("9752634788" / "9799752634786"). 978 biçimiyle aynı dokuz haneli çekirdeği taşıyan 979 biçimi artık ikinci ISBN sayılmıyor
  (iddia ham kayıtta kalır). Farklı çekirdekli iki ISBN (ciltli/karton, takım/cilt) yine incelemede.
- Yeniden kurulum: baskı 222.084 → 222.127, ilahiyat 39.488 → 39.490. multiple-isbn 1.271 → 1.215; K10plus inceleme
  13.318 → 13.283; yayınevi inceleme 1.126 → 1.111; ISAM eşleşen 5.177, inceleme 5.282; identifier-conflict 9.479;
  field-conflict 2.767; possible-duplicate 7.635; geçersiz ISBN 999.
- Yerleşik kitap verisi dalda 219.140 kayıt; main'de 219.227 (yayın kullanıcı onayı bekliyor).
- typecheck, test (1.310) ve build geçti.
- Sıradaki adım: kalan multiple-isbn (1.112 iki farklı çekirdek): ISBN'lerden biri katalogda zaten bir baskıya bağlıysa ve
  başlık/yazar/yayınevi/yıl uyuşuyorsa o baskıya güvenli bağlama ölçümü.

## 19 Aralık 2026 (TR) — zamanlanmış çalıştırma (akşam 22:48)

- ISAM toplayıcısı boşta: onaylı kapsam tamam, yeni sorgu verilmedi. Kod değişikliği yok; yeniden kurulum gerekmedi.
- Ölçüm (uygulanmadı): kalan multiple-isbn kayıtlarından (1.215) ISBN'lerinden biri tek bir baskıya bağlı ve başlık/yazar/
  yayınevi/yıl uyuşan yalnız 34 kayıt var; bir kısmı aynı yayınevinin ciltli/karton gibi gerçekten farklı ISBN'leri. Kazanç
  küçük, baskı karıştırma riski var.
- Ölçüm — kullanıcı kararı bekliyor (kimliksiz çiftler): ortak ISBN/DOI'siz "possible-duplicate" kayıtlarında başlık, yazar,
  yayınevi ve baskı zaten uyuşuyor. Bunlardan tek adaylı olup ayrıca yayın yılı, yayın yeri ve sayfa sayısı da birebir aynı
  olanlar: ISAM 897, K10plus 1.314, DNB 17, yayınevi 1 (toplam 2.229). Örnek: "Din Üstüne", Kültür Bakanlığı, Ankara 1979,
  201 s. (ISAM ve K10plus). Belgedeki ilke ("kimliksiz benzerlik inceleme gerektirir") gereği bu kayıtlar otomatik
  bağlanmadı. Öneri: bu dar ölçütle eşleştirip `unidentified-match` bilgi notu düşmek; yer ya da sayfa farkı olanlar
  ("Kur'an'da İki Mesele" İstanbul/Konya, "Fener Patrikhanesi" 273/277 s.) incelemede kalır.
- Sayılar (değişmedi): baskı 222.127, ilahiyat 39.490; ISAM eşleşen 5.177, inceleme 5.282; K10plus inceleme 13.283;
  possible-duplicate 7.635; geçersiz ISBN 999. Yerleşik kitap verisi dalda 219.140; main'de 219.227.
- Sıradaki adım: kullanıcı kimliksiz çiftler önerisini onaylarsa kuralı yaz ve yeniden kur; onaylamazsa ISAM başlıklarında
  Arapça/Osmanlıca transkripsiyon tutarlılığı.

## 19 Aralık 2026 (TR) — kimliksiz çiftler kuralı ve main'e alma

- Kullanıcı kararı ("Evet", 19 Aralık): ortak kimliksiz kayıt, başlık/yazar/yayınevi/baskı/tarih uyuşan tek adaya ayrıca yıl,
  yer ve sayfa sayısı da iki tarafta yazılı ve birebir aynıysa bağlanır (`unidentified-match` bilgi notu).
- Yeniden kurulum: baskı 222.127 → 222.125, ilahiyat 39.490 → 39.657. unidentified-match 2.044; possible-duplicate 7.635 → 5.371.
  Eşleşen: ISAM 5.177 → 6.073, K10plus 3.359 → 4.663, DNB 784 → 801. İnceleme: ISAM 5.282 → 4.385, K10plus 13.283 → 11.980.
  field-conflict 2.767 → 2.843, contributor-conflict 1.422 → 1.764 (yeni eşleşmelerin gerçek alan/katkı farkları); geçersiz ISBN 999.
- main'deki W3.01 (ihtilaflı baskılar işaretlenerek yayımlanır) dala birleştirildi; store.ts'deki içe aktarma çakışması elle
  çözüldü. builtin-export artık bütün baskıları verir: 222.125 kitap, 3.272'si ihtilaflı işaretli.
- Kullanıcı onayıyla ("maine al") main'e alındı. typecheck, test (1.442), build ve taklit Word smoke (202/202) geçti.

## 20 Aralık 2026 (TR) — zamanlanmış çalıştırma (sabah 10:48)

- ISAM toplayıcısı boşta: onaylı kapsam tamam, yeni sorgu verilmedi.
- Denetim: dünkü kimliksiz eşleşmelerde (2.044) çıkan baskı alan çakışmalarının çoğu aynı numaranın başka yazımıydı
  ("(2. bs.)" / "2", "2. basılışı", "<6. basım>"); bir kısmında da ayrıştırılamayan ifade baskı yokmuş gibi sayılıp
  farklı baskı eşleşmesine izin veriyordu ("Alan Yayıncılık'ta 1. Baskı" / "2., erw. Aufl").
- Kalite işi: `parseEditionNumber` ayraçları ("(2. bs.)", "[2.] … baskı", "<6. basım>") yok sayar; ifadeyi açan sıra
  sayısı sonda bir baskı sözcüğüyle kapanıyorsa ("2., gözden geçirilmiş baskı", "2., erw. Aufl.") onu okur; "basılışı",
  "basımı", "printing", "éd" eklendi. "defa", "tab", Arapça "aṭ-Ṭabʿa" ve sözcüksüz "Revised new edition" bilinmez kalır.
- Yeniden kurulum: baskı 222.125 → 222.131, ilahiyat 39.657 → 39.658. field-conflict 2.843 → 2.820 (baskı çakışması 55);
  unidentified-match 2.044 → 2.042 (iki yanlış eşleşme ayrıldı); K10plus eşleşen 4.663 → 4.660, inceleme 11.977;
  ISAM eşleşen 6.073, inceleme 4.385; possible-duplicate 5.371; identifier-conflict 9.488; geçersiz ISBN 999.
- Yerleşik kitap verisi dalda 222.131 kayıt (3.256 ihtilaflı işaretli); main'de 222.125.
- typecheck, test (1.442) ve build geçti.
- Sıradaki adım: kimliksiz eşleşmelerdeki 186 yazar katkı çakışmasının örneklenmesi (ad yazımı mı, gerçekten farklı kişi mi).

## 20 Aralık 2026 (TR) — zamanlanmış çalıştırma (akşam 22:48)

- ISAM toplayıcısı boşta: onaylı kapsam tamam, yeni sorgu verilmedi.
- Denetim: kimliksiz eşleşmelerdeki yazar katkı çakışmalarından 25 örneğin hepsi aynı kişinin başka yazımıydı (harf/aksan:
  "Salahî"/"Salâhî", K10plus'un ǧ'si "Divitçioǧlu"/"Divitçioğlu", "Ates"/"Ateş"; sıra: "Kemal, Yaşar"/"Yaşar Kemal").
  Yanlış eşleşme görülmedi.
- Kalite işi: harfleri birebir aynı olup yalnız ad sırası ya da alan bölünüşü (soyadı/ad ya da tek alan) farklı katkı artık
  `contributor-spelling` bilgi notu; aksan ve harf farkı mevcut test ve ilke gereği ("Derin"/"Dérin") çakışma kalır.
- Yeniden kurulum: baskı 222.131, ilahiyat 39.658; contributor-conflict 1.764 → 1.543, contributor-spelling 221;
  ihtilaflı işaretli yerleşik kayıt 3.256 → 3.140. ISAM eşleşen 6.073, inceleme 4.385; K10plus eşleşen 4.660, inceleme 11.977;
  field-conflict 2.820; possible-duplicate 5.371; geçersiz ISBN 999.
- Yerleşik kitap verisi dalda 222.131 kayıt; main'de 222.125.
- typecheck, test (1.443) ve build geçti.
- Kullanıcıya sorulacak: aksan/harf farkı yalnız transkripsiyon ya da K10plus kodlaması olan adlar (ǧ/ğ, â/a, î/i) da bilgi notu
  sayılsın mı? (Kalan 1.543 katkı çakışmasının büyük kısmı bu tür.)

## 21 Aralık 2026 (TR) — aksan farkı kararı

- Kullanıcı kararı ("Aksan farkı not olsun"): ortak kimlikli kayıtlarda katkı adları yalnız aksan ya da
  harf kodlamasıyla (ǧ/ğ, â/a, ş/s vb.) ayrılıyorsa `contributor-spelling` bilgi notu verilir; harf farkı
  (ör. Derin/Darin) incelemede kalır. Test beklentileri bu karara göre güncellendi.
- Yeniden kurulum: contributor-conflict 1.543 → 800, contributor-spelling 221 → 964.
- Yerleşik veri: 222.131 kitap; ihtilaflı baskı 3.140 → 2.666. typecheck, 1.443 test ve derleme geçti.
- Toplayıcı boşta (yeni ISAM sorgusu yok). main değişmedi; birleştirme kullanıcı onayıyla.

## 21 Aralık 2026 (TR) — sabah 10:48

- Bekleyen düzeltme yok; 21 Aralık kurulumu güncel (yeniden kurulum yapılmadı). ISAM toplayıcısı boşta
  (yeni kullanıcı sorgusu yok).
- Benzersiz baskı 222.131; ilahiyat 39.658 (doğrudan 38.281, eser üzerinden 1.377). Yerleşik veri 222.131
  kitap, ihtilaflı 2.666. Geçersiz ISBN 999; olası mükerrer 5.371; kimlik çelişkisi 9.488.
- Kalite incelemesi (kod değişikliği yok): kalan 800 katkı çelişkisinin 545'i gerçek ad farkı değil,
  aynı roldeki adlardan biri ötekinin alt kümesi (bir kaynak katkıcıların bir kısmını yazmamış:
  472 yeni kayıt eksik, 73 yeni kayıt fazla). 255'i farklı ad ya da kurum adı (ör. Devlet İstatistik
  Enstitüsü / Türkiye İstatistik Kurumu, "Türkei" / "Turkey") ve incelemede kalmalı.
- Açık soru (kullanıcı kararı gerekir): alt küme durumları, eksik katkıcı birleştirilerek bilgi notuna
  çevrilsin mi? Karar verilmeden kural değiştirilmeyecek.
- Sıradaki adım: kullanıcı onaylarsa alt küme kuralı ve testi; aksi hâlde geçersiz ISBN'lerden
  ilahiyat baskılarını gözden geçirmek.

## 21 Aralık 2026 (TR) — alt küme kararı

- Kullanıcı kararı ("Alt küme not olsun"): bir kaynak aynı roldeki kişilerin yalnız bir kısmını yazıyorsa
  `contributor-subset` bilgi notu verilir; daha dolu liste kaynak önceliğinden bağımsız seçili kalır ya da seçilir.
  Başka kişi ya da başka harf `contributor-conflict` kalır. Test ve BIBLIYOGRAFIK-KATALOG.md güncellendi.
- Yeniden kurulum: contributor-conflict 800 → 317, contributor-subset 486. Baskı 222.131, ilahiyat 39.658
  (değişmedi). isnad:name-caps 849 → 851 (dolu listeden gelen büyük harfli iki ad; İSNAD denetimi işaretliyor).
- Yerleşik veri: 222.131 kitap, ihtilaflı 2.666 → 2.332. typecheck, 1.444 test ve derleme geçti.
- Kalan 317 çelişki gerçek farklı ad ya da kurum adı; incelemede. main değişmedi.

## 21 Aralık 2026 (TR) — main'e alındı

- Kullanıcı onayıyla ("maine al") aksan ve alt küme kuralları main'e alındı (ac74334): 222.131 kitap, ihtilaflı 2.332.
  Birleştirme sonrası 1.477 test ve 209/209 smoke geçti; main'deki test ve pages iş akışları başarılı.

## 21 Aralık 2026 (TR) — akşam 22:48

- Bekleyen düzeltme yok; yeniden kurulum yapılmadı (sabahki alt küme kurulumu güncel). ISAM toplayıcısı boşta
  (yeni kullanıcı sorgusu yok). main 21 Aralık'ta canlıya alındı (ac74334).
- Benzersiz baskı 222.131; ilahiyat 39.658. İncelemede 18.747 ham kayıt (kimlik çelişkisi 9.488, olası mükerrer
  5.371); geçersiz ISBN 999. Yerleşik veri 222.131 kitap, ihtilaflı 2.332.
- Kalite incelemesi (kod değişikliği yok): ISAM'ın incelemedeki 3.402 kimlik çelişkisi sınıflandırıldı. ISBN'i tek
  bir baskıya giden ve yıl, yer, yayınevi, sayfa, cilt aynı olan 343 kayıt var; bunların yalnız 20'sinde başlık
  ötekinin uzantısı ve yazar aynı (birkaçı "Kitap 1" gibi cilt ekiyle ayrılıyor). Geri kalanında yazar adı gerçekten
  farklı ("Bayzan/Baykan", "Radloff/Radlov", "Hanım" unvanı, ek yazar) ya da başlık farklı. Kazanç küçük, risk
  gerçek ad farkını gizlemek olduğundan yeni kural yazılmadı; kayıtlar incelemede kalıyor.
- Sıradaki adım: 1.504 kayıtta yıl/yer/yayınevi/sayfa ayrılıyor (aynı ISBN'in sonraki baskılarda kullanılması
  bekleniyor); ayrı baskı olarak açılabilecek güvenli alt grubu ölçmek.

## 22 Aralık 2026 (TR) — sabah 10:48

- Bekleyen düzeltme yok; yeniden kurulum yapılmadı. ISAM toplayıcısı boşta (yeni kullanıcı sorgusu yok).
- Benzersiz baskı 222.131; ilahiyat 39.658. İncelemede 18.747 ham kayıt; geçersiz ISBN 999. Yerleşik veri
  222.131 kitap, ihtilaflı 2.332. main 21 Aralık sürümünde (ac74334).
- Kalite incelemesi (kod değişikliği yok): ISBN'i tek baskıya giden, yıl/yer/yayınevi/sayfa/cilt alanlarından en
  az biri ayrılan 1.504 ISAM kaydı sınıflandırıldı. ISAM kartlarında baskı numarası neredeyse hiç yok, bu yüzden
  "aynı ISBN'li sonraki baskı" kanıtlanamıyor. Gruplar dağınık: en büyüğü 91 kayıt (sayfa ve yazar farkı); başlık
  ve yazarı aynı, yalnız yıl farklı olan 22, yalnız yayınevi ilk sözcüğü farklı olan 34+51. Güvenli bir alt grup
  çıkmadı; yeni kural yazılmadı, kayıtlar incelemede.
- Sıradaki adım: ilahiyat baskılarında isnad:name-caps (851) ve isnad:nisba-article (428) uyarılarını kaynak
  kanıtıyla düzeltilebilecek olanlar açısından ölçmek.

## 22 Aralık 2026 (TR) — akşam 22:48

- Kalite işi: ISAM ana girişi "Tirmizî, Ebû Îsâ Muhammed b. Îsâ b. Sevre et-Tirmizî, 279/892" biçiminde nisbeyi ad
  kısmının sonunda harf-i tarifle tekrarlıyordu; adaptör bu tekrarı düşürür (öteki ISAM girişleri gibi:
  "Nevevî, Ebû Zekeriyyâ Yahyâ b. Şeref b. Mürî"). Başka bir nisbe ("es-Sülemî") korunur. Gözlem kanıtı aynen saklanır.
  Etkilenen 38 katkı (Tirmizî 36, Deylemî 1, Malini 1); yerleşik veride 25 kitapta ad düzeldi. İSNAD önerisi artık
  "et-Tirmizî et-Tirmizî" yerine doğru "et-" ekini gösteriyor.
- Yeniden kurulum: baskı 222.131, ilahiyat 39.658 (değişmedi). İncelemede 18.747; geçersiz ISBN 999. Yerleşik veri
  222.131 kitap, ihtilaflı 2.332. typecheck, 1.478 test ve derleme geçti. ISAM toplayıcısı boşta.
- Sıradaki adım: isnad:name-caps (851) uyarılarından Türkçe harf belirsizliği (I/İ) olmadan düzeltilebilenleri ölçmek.

## 23 Aralık 2026 (TR) — main'e alındı

- Kullanıcı onayıyla ("maine al") nisbe düzeltmesi main'e alındı (9b88c56): 222.131 kitap, ihtilaflı 2.332.
  Birleştirme sonrası 1.541 test ve 209/209 smoke geçti; main'deki test ve pages iş akışları başarılı.

## 23 Aralık 2026 (TR) — sabah 10:48

- Bekleyen düzeltme yok; yeniden kurulum yapılmadı. ISAM toplayıcısı boşta (yeni kullanıcı sorgusu yok).
- Benzersiz baskı 222.131; ilahiyat 39.658. İncelemede 18.747 ham kayıt; geçersiz ISBN 999. Yerleşik veri
  222.131 kitap, ihtilaflı 2.332 (main 9b88c56 ile aynı).
- Ölçüm 1 — isnad:name-caps (851): 772'si Crossref, 78'i K10plus, 1'i ISAM; ilahiyat payı küçük. 648'inde "I"
  harfi var ama başka Türkçe harf yok, I/ı ayrımı kanıtsız; katalog tarafında düzeltme yapılmadı (eklentideki
  "Düzelt" önerisi kullanıcıya bırakılıyor).
- Ölçüm 2 — ISAM olası mükerrer (1.454): yıl, yer, yayınevi ve başlığı aynı olup yalnız sayfa sayısı ayrılan 308
  kayıt var; 97'sinde fark %2'yi aşmıyor (ön sayfaların sayılıp sayılmaması gibi), 47'sinde %2–5. 19 Aralık kararı
  "sayfa sayısı birebir aynı" dediği için kural değiştirilmedi.
- Açık soru (kullanıcı kararı gerekir): kimliksiz eşleştirmede sayfa farkı %2'ye kadar (en az 1, en çok 10 sayfa)
  kabul edilsin mi? Kabul edilirse yaklaşık 97 ISAM kaydı eşleşir.
- Sıradaki adım: kullanıcı kararını beklemek; aksi hâlde DNB/K10plus'tan ilahiyat sınıflı yeni kayıt kapsamını ölçmek.

## 23 Aralık 2026 (TR) — sayfa farkı kararı

- Kullanıcı kararı (örnekler gösterildikten sonra "Evet, yaz"): kimliksiz kayıt, tek adayla yıl, yer, cilt ve iki
  tarafta yazılı yayınevi aynıysa sayfa sayısı en çok %2 ve en çok 5 sayfa ayrılsa da bağlanır;
  `unidentified-page-match` bilgi notu iki sayıyı gösterir. Bu eşleşmede (ve aynı kaynaktaki nüshalarında) sayfa
  farkı ayrıca alan çelişkisi sayılmaz. Testler ve BIBLIYOGRAFIK-KATALOG.md güncellendi.
- Yeniden kurulum: unidentified-page-match 106; possible-duplicate 5.371 → 5.242; ISAM eşleşen 6.073 → 6.155,
  incelemede 4.385 → 4.303; K10plus incelemede 11.977 → 11.933. İlahiyat 39.658 → 39.667. Benzersiz baskı 222.131;
  incelemede 18.747 → 18.618; geçersiz ISBN 999. Eşleşmeyle görünür olan 7 katkı ve 1 eser başlığı farkı
  incelemede (contributor-conflict 317 → 324).
- Yerleşik veri: 222.131 kitap, ihtilaflı 2.332 → 2.338. typecheck, 1.542 test ve derleme geçti.

## 23 Aralık 2026 (TR) — main'e alındı

- Kullanıcı onayıyla ("maine al") sayfa farkı kuralı main'e alındı (aa19e87): 222.131 kitap, ihtilaflı 2.338,
  ilahiyat 39.667. Birleştirme sonrası 1.563 test ve 209/209 smoke geçti; main'deki test ve pages iş akışları başarılı.

## 23 Aralık 2026 (TR) — akşam 22:48

- Bekleyen düzeltme yok; yeniden kurulum yapılmadı (öğlenki sayfa farkı kurulumu güncel, main aa19e87). ISAM
  toplayıcısı boşta (yeni kullanıcı sorgusu yok).
- Benzersiz baskı 222.131; ilahiyat 39.667. İncelemede 18.618 ham kayıt; geçersiz ISBN 999. Yerleşik veri 222.131
  kitap, ihtilaflı 2.338.
- Kapsam yoklaması (DNB SRU, sayım sorguları, saniyede en çok 1 istek): katalogdaki DNB kümesi "spr=tur and mat=books"
  (10.242 kayıt; bunların 1.255'i DDC 2xx). Türkiye'de basılıp Türkçe olmayan DNB kitapları için yer dizini (vfo)
  yalnız 79 (İstanbul) ve 23 (Ankara) kayıt veriyor; "ort" ve "location" dizinleri işe yaramıyor. DNB'den kayda değer
  yeni ilahiyat kapsamı beklenmiyor; toplama yapılmadı.
- Sıradaki adım: K10plus'ta RVK B* / SSG 0,1,6,22 sınıflı ve Türkiye yayın yerli olup mevcut beş K10plus sorgusuna
  girmeyen kayıtları sayım sorgusuyla ölçmek.

## 24 Aralık 2026 (TR) — sabah 10:48

- Bekleyen düzeltme yok; yeniden kurulum yapılmadı. ISAM toplayıcısı boşta (yeni kullanıcı sorgusu yok).
- Benzersiz baskı 222.131; ilahiyat 39.667. İncelemede 18.618 ham kayıt; geçersiz ISBN 999. Yerleşik veri 222.131
  kitap, ihtilaflı 2.338 (main aa19e87 ile aynı).
- K10plus kapsam yoklaması yapılamadı: sru.k10plus.de bağlantısı iki denemede düştü (curl "Connection reset by
  peer", ardından node fetch UND_ERR_CONNECT_TIMEOUT). Ağ değişikliği istenmedi; yoklama ertelendi.
- Ölçülecek sorgular hazır: mevcut beş sorguya girmeyen (lcd=XB-TR, spr=tur ve Türkiye ISBN blokları dışında)
  ek 45 il/ilçe yer adı (Sakarya, Rize, Hatay, Kahramanmaraş, Erzincan, Bingöl, İznik vb.) ve pica.spr=ota (Osmanlıca)
  kayıtları; yalnız sayım (maximumRecords=0), saniyede en çok 1 istek.
- Sıradaki adım: K10plus erişilebilirse bu sayımları almak; erişilemezse not düşüp çevrimdışı kalite işine geçmek.

## 24 Aralık 2026 (TR) — akşam 22:48

- K10plus yine erişilemedi (sru.k10plus.de, curl "Connection reset by peer"); kapsam sayımları ertelendi, ağ
  değişikliği istenmedi. ISAM toplayıcısı boşta (yeni kullanıcı sorgusu yok).
- Kalite işi: ISAM sorumluluk bildirimindeki adlar beş sözcükle sınırlıydı; nesebiyle yazılmış klasik adlar ("thk.: Ali
  b. Hasen b. Ali b. Abdilhamid el-Halebi el-Eseri") düşüyordu. "b./bin/ibn/bt." içeren adlarda sınır on iki sözcük;
  neseb işareti olmayan uzun ifade ("... Merkezi Heyeti") yine ad sayılmaz. Ham kartlarda bu sınıra takılan 1.755 neseb
  adı var, ama çoğu yurt dışı (Beyrut, Riyad, Kahire) baskılarında ve --only-tr kapsamı dışında kalıyor; katalogda
  Türkiye baskılarına eklenen yeni katkı gözlemi 38 (yazar 14, mütercim 8, editör 10, muhakkik 6).
- Yeniden kurulum: benzersiz baskı 222.131 → 222.134, ilahiyat 39.667 → 39.670 (yazarı artık görünen 3 kayıt ayrı
  baskı açtı; contributor-conflict 324 → 327). İncelemede 18.618; geçersiz ISBN 999. Yerleşik veri 222.134 kitap,
  ihtilaflı 2.338. typecheck, 1.564 test ve derleme geçti.
- Ölçüm notu: tanınmayan rol etiketleri arasında "tashih/tsh." (≈720), "red." (190), "takdim" (280), "şerh/şrh."
  (266), "tahric" (118), "ihtimam" (116), "cem'" (103) öne çıkıyor; bunlar tek bir İSNAD rolüne karşılık gelmediği için
  bilinçli olarak alınmıyor. Kullanıcı karar verirse "şerh" (şârih) ya da "tashih" (musahhih) katkı olarak eklenebilir.
- Sıradaki adım: K10plus erişimini yeniden denemek; olmazsa ISAM'daki "şerh/tashih" rolleri için kullanıcıya sormak.

## 25 Aralık 2026 (TR) — sabah 10:48

- K10plus üçüncü kez erişilemedi (sru.k10plus.de "Connection reset by peer"); kapsam sayımları ertelendi.
  ISAM toplayıcısı boşta (yeni kullanıcı sorgusu yok).
- Kalite incelemesi (ISAM başlıklı baskılardaki İSNAD uyarıları): isnad:volume-count 4.589 uyarının kaynağı ISAM'ın
  "2. c." (takımın bir cildi) yazımı; cilt alanı doğru, toplam cilt sayısı kartta yok, düzeltme yapılmadı.
  isnad:date 194 uyarıdan yalnız açık ayırıcı çevresindeki boşluk ("2021/ 1442", "1964 - 1965") düzeltildi;
  "1339 1341" gibi Rumi/Hicri olabilecek çiftler, "[1982]" ve "2004?" tahmin işaretleri olduğu gibi kaldı.
- Yeniden kurulum: isnad:date 17.953 → 17.945. Benzersiz baskı 222.134; ilahiyat 39.670. İncelemede 18.618; geçersiz
  ISBN 999. Yerleşik veri 222.134 kitap, ihtilaflı 2.338. typecheck, 1.564 test ve derleme geçti.
- Sıradaki adım: K10plus erişimini yeniden denemek; kullanıcıya ISAM "şerh/tashih" rolleri sorusu açık.

## 25 Aralık 2026 (TR) — akşam 22:48

- Oturum yeni bir kapsayıcıda açıldı: work/ dizini (katalog.sqlite ve K10plus, DNB, Crossref, Özgür anlık
  görüntüleri) yok. Dal, depodaki son gönderimle aynı (835fe3a); yerleşik veri (data/builtin) depoda sağlam.
- Yeniden kurulum yapılmadı: scripts/catalog-rebuild.sh eksik anlık görüntüleri indirir, ama sru.k10plus.de dördüncü
  kez erişilemedi (HTTP 000, bağlantı sıfırlanıyor). K10plus olmadan kurulan katalog, en büyük kaynağı eksik
  olacağından yerleşik veriyi bozardı. DNB ve Crossref erişilebilir. ISAM toplayıcısı boşta.
- Son ölçülen durum (25 Aralık sabah): benzersiz baskı 222.134; ilahiyat 39.670; incelemede 18.618; geçersiz ISBN
  999; yerleşik veri 222.134 kitap, ihtilaflı 2.338.
- Sıradaki adım: K10plus erişilebilir olunca katalogu baştan kurmak (anlık görüntüler yeniden indirilir; özetler
  data/catalog/snapshots ile karşılaştırılır). Kullanıcıya açık sorular: neseb ve tarih düzeltmelerinin main'e
  alınması; ISAM "şerh/tashih" rolleri.

## 25 Aralık 2026 (TR) — main'e alındı

- Kullanıcı onayıyla ("maine al") neseb ve tarih düzeltmeleri main'e alındı (85a8ca8): 222.134 kitap, ihtilaflı 2.338,
  ilahiyat 39.670. Birleştirme sonrası yerelde 1.679 test ve 209/209 smoke geçti.
- 85a8ca8'in GitHub çalıştırması katalog dışı bir testin zaman aşımıyla düştü (test/ayirac.test.ts "Chicago
  dipnotunda da…", 5,6 sn > 5 sn sınırı; W2.06 işi). Sonraki main commit'leri (f88803e, b0f6db6) bu değişiklikleri
  içeriyor; b0f6db6'da test ve pages başarılı, yani düzeltmeler canlıda.

## 26 Aralık 2026 (TR) — sabah 10:48

- work/ dizini hâlâ yok (yeni kapsayıcı); sru.k10plus.de beşinci kez erişilemedi (HTTP 000). Katalog yeniden
  kurulmadı; K10plus olmadan kurulum yerleşik veriyi eksiltirdi. ISAM toplayıcısı boşta.
- Canlı ve dal aynı yerleşik veriyi taşıyor: 222.134 kitap, ihtilaflı 2.338; ilahiyat 39.670 (25 Aralık ölçümü);
  incelemede 18.618; geçersiz ISBN 999.
- Veritabanı olmadan yapılabilecek ISAM ayrıştırıcı işi kullanıcı kararına bağlı ("şerh/tashih" rolleri); bu turda
  kod değişikliği yapılmadı.
- Sıradaki adım: K10plus erişilebilir olunca katalogu baştan kurmak.
- Karar (kullanıcı "sana bırakıyorum" dedi, 26 Aralık): ISAM'daki "şerh/şrh." ve "tashih/tsh." adları şimdilik
  katkı olarak alınmıyor. Gerekçe: eklentinin rol tablosunda (src/core/zotero.ts) şârih ya da musahhih rolü yok; bunları
  "contributor" diye almak İSNAD atıfında rolü kaybettirir, yeni rol eklemek ise katalog dışındaki çekirdek koda ve
  Zotero/CSL eşlemesine dokunur. Şerh çoğu kayıtta ayrı bir eser (şârih yazar) olduğundan yanlış rolle eklemek atıfı
  bozabilir. Çekirdeğe şârih/musahhih rolü eklenirse ISAM ayrıştırıcısı bunları ayrıca alabilir.

## 26 Aralık 2026 (TR) — akşam 22:48

- sru.k10plus.de altıncı kez erişilemedi: vekil sunucu tüneli açıyor ("200 Connection Established"), bağlantı TLS
  el sıkışmasında karşı taraftan sıfırlanıyor. Yani izin listesi engeli değil, K10plus ya da çıkış yolu kaynaklı.
  work/ yok; katalog yeniden kurulmadı. ISAM toplayıcısı boşta. Kod değişikliği yok.
- Durum değişmedi: yerleşik veri 222.134 kitap, ihtilaflı 2.338; ilahiyat 39.670; incelemede 18.618; geçersiz ISBN 999.
- Sıradaki adım: K10plus açılınca katalogu baştan kurmak.

## 27 Aralık 2026 (TR) — sabah 10:48

- sru.k10plus.de yedinci kez erişilemedi (HTTP 000; TLS aşamasında sıfırlama, 24 Aralık'tan beri). work/ yok; katalog
  yeniden kurulmadı. ISAM toplayıcısı boşta. Kod değişikliği yok.
- Durum değişmedi: yerleşik veri 222.134 kitap, ihtilaflı 2.338; ilahiyat 39.670; incelemede 18.618; geçersiz ISBN 999.
- Sıradaki adım: K10plus açılınca katalogu baştan kurmak.

## 27 Aralık 2026 (TR) — akşam 22:48

- sru.k10plus.de sekizinci kez erişilemedi (HTTP 000). work/ yok; katalog yeniden kurulmadı. ISAM toplayıcısı boşta.
  Kod değişikliği yok.
- Durum değişmedi: yerleşik veri 222.134 kitap, ihtilaflı 2.338; ilahiyat 39.670; incelemede 18.618; geçersiz ISBN 999.
- Sıradaki adım: K10plus açılınca katalogu baştan kurmak.

## 27 Aralık 2026 (TR) — kullanıcı isteğiyle ("geliştirmeye devam et")

- K10plus hâlâ erişilemiyor (sru.k10plus.de HTTP üzerinden 503, HTTPS'te bağlantı kesiliyor; kxp/unapi/opac.k10plus.de
  izin listesinde değil, erişim istenmedi). Veritabanı gerektirmeyen bir kalite işi yapıldı.
- Denetlenen, sorun çıkmayan: ISAM eski (v1) kartlarındaki kesik başlıkların hepsi v2 kartlarıyla değiştirilmiş (98.221
  demirbaşın hiçbiri v1 kalmamış); "[y.y.]" yer/yayınevi ibaresi model.ts'teki yer tutucu süzgecinde ayıklanıyor
  (yerleşik veride 0).
- Yapılan: MARC adaptörüne `marcDate` (aa26a3b). Yerleşik verideki 222.134 kitabın 28.966'sının tarihi çekirdeğin
  İSNAD denetiminde "anlaşılamadı" sayılıyordu (çoğu K10plus: "Ekim 2026", "1415 [1995]", "[1925] = 1341 h", "c2014").
  Ay adı ve telif yılı yıla, takvim dönüşümüyle doğrulanan hicrî/milâdî çift "1430/2009" biçimine getirilir; rumî/malî,
  yaklaşık, açık ve uyuşmayan tarihler değişmez. Tahmini etki (mevcut yerleşik veriye uygulanarak): 14.115 kitap;
  anlaşılamayan tarih 28.966 → 14.851. Yerleşik veri bu turda yeniden üretilmedi (veritabanı yok).
- Testler 1.680/1.680; typecheck ve build geçti.
- Durum: 222.134 kitap, ihtilaflı 2.338; ilahiyat 39.670; incelemede 18.618; geçersiz ISBN 999 (25 Aralık ölçümü).
- Bekleyen düzeltme: marcDate. Sıradaki adım: K10plus açılınca baştan kurulum, gerçek etkiyi (isnad:date, eşleşmeler)
  ölçmek ve yerleşik veriyi üretmek.

## 27 Aralık 2026 (TR) — marcDate genişletildi, ölçüm düzeltildi

- Önceki notun "28.966 → 14.851" sayısı ham sütun sayımıydı; eklenti yerleşik kitabı kütüphaneye alırken güvenli İSNAD
  düzeltmelerini (date-clean "2026-" → "2026" vb.) zaten uyguluyor. Kullanıcının gördüğü ölçü: autoFix sonrası
  isnad "date" uyarısı. İlk sürümle 8.915 → 5.650; genişletilmiş sürümle 8.915 → 5.042.
- Genişletme: birden çok ay adı ("Haziran, Temmuz, Ağustos 2026", "Mayıs-Ağustos 2018"), iki dilli ay ("Eylül/September
  2025"), yıl önde ("2024 Ocak"), bitişik ("Mart2021"), Fransızca ve harf varyantları ("Ekım", "Aǧustos"); işaretsiz
  hicrî/milâdî çift ("1444 = 2022", "1322 1904") takvim denetimiyle. "[1341] 1925" ve "[1925] = 1341 h" rumî olduğu için
  değişmiyor (hicrî 1341 = 1922/23).
- autoFix sonrası kalan başlıca uyarılar (yerleşik veri, marcDate benzetimiyle): publisher-short 38.399 (kanıtsız
  tamamlanamaz), date 5.042, volume-count 4.664 (ISAM "2. c." doğru), date-hijri 208, name-case 112.
- Testler 1.680/1.680; typecheck ve build geçti. Bekleyen düzeltme: marcDate (yeniden kurulumda yerleşik veriye girecek).

## 28 Aralık 2026 (TR) — cilt başlığındaki sorumluluk bildirimi

- K10plus hâlâ erişilemiyor (HTTP 000). Veritabanı gerektirmeyen kalite işi: MARC adaptörüne `titleWithoutStatement`.
  K10plus cilt kayıtlarında 245$n$p'ye yazılmış "… / Süleyman Yılmaz" bölümü, yalnız kaydın kendi kişi katkıcılarının
  adları, rol sözcükleri ve unvanlardan oluşuyorsa başlıktan ayıklanır. Benzetim (yerleşik veri): " / " geçen 2.462
  başlıktan 563'ü düzelir (K10plus 541, DNB 23). Gerçek başlık eğik çizgileri, katkıcıyla uyuşmayan adlar ("Çiğdem Boz"
  / "Bozdağ") ve katkıcısız kayıtlar korunur.
- Testler 1.681/1.681; typecheck ve build geçti. Bekleyen düzeltmeler: marcDate, titleWithoutStatement (yeniden kurulumda
  yerleşik veriye girecek; eşleşmelere etkisi orada ölçülecek).
- Durum (25 Aralık ölçümü): 222.134 kitap, ihtilaflı 2.338; ilahiyat 39.670; incelemede 18.618; geçersiz ISBN 999.

## 28 Aralık 2026 (TR) — main'e alındı

- Kullanıcı onayıyla ("maine gönder") marcDate ve titleWithoutStatement main'e alındı (b425ad1). Birleştirme sonrası
  1.741 test, 209/209 smoke, typecheck ve build geçti; GitHub test ve pages başarılı.
- Yerleşik veri değişmedi; iki düzeltme K10plus açılınca yapılacak yeniden kurulumda yerleşik veriye girecek.

## 28 Aralık 2026 (TR) — sabah 10:48

- sru.k10plus.de yine erişilemedi (HTTP 000; 24 Aralık'tan beri). work/ yok; katalog yeniden kurulmadı. ISAM toplayıcısı
  boşta. Bu turda kod değişikliği yok (bir önceki turdaki marcDate ve titleWithoutStatement main'de).
- Durum değişmedi: yerleşik veri 222.134 kitap, ihtilaflı 2.338; ilahiyat 39.670; incelemede 18.618; geçersiz ISBN 999.
- Bekleyen düzeltmeler: marcDate, titleWithoutStatement. Sıradaki adım: K10plus açılınca baştan kurulum.

## 28 Aralık 2026 (TR) — akşam 22:48

- sru.k10plus.de yine erişilemedi (HTTP 000). work/ yok; katalog yeniden kurulmadı. ISAM toplayıcısı boşta. Kod
  değişikliği yok.
- Durum değişmedi: yerleşik veri 222.134 kitap, ihtilaflı 2.338; ilahiyat 39.670; incelemede 18.618; geçersiz ISBN 999.
- Bekleyen düzeltmeler: marcDate, titleWithoutStatement. Sıradaki adım: K10plus açılınca baştan kurulum.

## 29 Aralık 2026 (TR) — sabah 10:48

- sru.k10plus.de yine erişilemedi (HTTP 000; 24 Aralık'tan beri). work/ yok; katalog yeniden kurulmadı. ISAM toplayıcısı
  boşta. Kod değişikliği yok.
- Durum değişmedi: yerleşik veri 222.134 kitap, ihtilaflı 2.338; ilahiyat 39.670; incelemede 18.618; geçersiz ISBN 999.
- Bekleyen düzeltmeler: marcDate, titleWithoutStatement. Sıradaki adım: K10plus açılınca baştan kurulum.

## 29 Aralık 2026 (TR) — akşam 22:48

- sru.k10plus.de yine erişilemedi (HTTP 000). work/ yok; katalog yeniden kurulmadı. ISAM toplayıcısı boşta. Kod
  değişikliği yok.
- Durum değişmedi: yerleşik veri 222.134 kitap, ihtilaflı 2.338; ilahiyat 39.670; incelemede 18.618; geçersiz ISBN 999.
- Bekleyen düzeltmeler: marcDate, titleWithoutStatement. Sıradaki adım: K10plus açılınca baştan kurulum.

## 30 Aralık 2026 (TR) — sabah 10:48

- sru.k10plus.de yine erişilemedi (HTTP 000; 24 Aralık'tan beri). work/ yok; katalog yeniden kurulmadı. ISAM toplayıcısı
  boşta. Kod değişikliği yok.
- Durum değişmedi: yerleşik veri 222.134 kitap, ihtilaflı 2.338; ilahiyat 39.670; incelemede 18.618; geçersiz ISBN 999.
- Bekleyen düzeltmeler: marcDate, titleWithoutStatement. Sıradaki adım: K10plus açılınca baştan kurulum.

## 30 Aralık 2026 (TR) — akşam 22:48

- sru.k10plus.de yine erişilemedi (HTTP 000). work/ yok; katalog yeniden kurulmadı. ISAM toplayıcısı boşta. Kod
  değişikliği yok.
- Durum değişmedi: yerleşik veri 222.134 kitap, ihtilaflı 2.338; ilahiyat 39.670; incelemede 18.618; geçersiz ISBN 999.
- Bekleyen düzeltmeler: marcDate, titleWithoutStatement. Sıradaki adım: K10plus açılınca baştan kurulum.

## 31 Aralık 2026 (TR) — sabah 10:48

- sru.k10plus.de yine erişilemedi (HTTP 000; 24 Aralık'tan beri). work/ yok; katalog yeniden kurulmadı. ISAM toplayıcısı
  boşta. Kod değişikliği yok.
- Durum değişmedi: yerleşik veri 222.134 kitap, ihtilaflı 2.338; ilahiyat 39.670; incelemede 18.618; geçersiz ISBN 999.
- Bekleyen düzeltmeler: marcDate, titleWithoutStatement. Sıradaki adım: K10plus açılınca baştan kurulum.

## 31 Aralık 2026 (TR) — akşam 22:48

- sru.k10plus.de yine erişilemedi (HTTP 000). work/ yok; katalog yeniden kurulmadı. ISAM toplayıcısı boşta. Kod
  değişikliği yok.
- Durum değişmedi: yerleşik veri 222.134 kitap, ihtilaflı 2.338; ilahiyat 39.670; incelemede 18.618; geçersiz ISBN 999.
- Bekleyen düzeltmeler: marcDate, titleWithoutStatement. Sıradaki adım: K10plus açılınca baştan kurulum.

## 1 Ocak 2027 (TR) — sabah 10:48

- sru.k10plus.de yine erişilemedi (HTTP 000; 24 Aralık'tan beri). work/ yok; katalog yeniden kurulmadı. ISAM toplayıcısı
  boşta. Kod değişikliği yok.
- Durum değişmedi: yerleşik veri 222.134 kitap, ihtilaflı 2.338; ilahiyat 39.670; incelemede 18.618; geçersiz ISBN 999.
- Bekleyen düzeltmeler: marcDate, titleWithoutStatement. Sıradaki adım: K10plus açılınca baştan kurulum.

## 1 Ocak 2027 (TR) — akşam 22:48

- sru.k10plus.de yine erişilemedi (HTTP 000). work/ yok; katalog yeniden kurulmadı. ISAM toplayıcısı boşta. Kod
  değişikliği yok.
- Durum değişmedi: yerleşik veri 222.134 kitap, ihtilaflı 2.338; ilahiyat 39.670; incelemede 18.618; geçersiz ISBN 999.
- Bekleyen düzeltmeler: marcDate, titleWithoutStatement. Sıradaki adım: K10plus açılınca baştan kurulum.

## 2 Ocak 2027 (TR) — sabah 10:48

- sru.k10plus.de yine erişilemedi (HTTP 000; 24 Aralık'tan beri). work/ yok; katalog yeniden kurulmadı. ISAM toplayıcısı
  boşta. Kod değişikliği yok.
- Durum değişmedi: yerleşik veri 222.134 kitap, ihtilaflı 2.338; ilahiyat 39.670; incelemede 18.618; geçersiz ISBN 999.
- Bekleyen düzeltmeler: marcDate, titleWithoutStatement. Sıradaki adım: K10plus açılınca baştan kurulum.
