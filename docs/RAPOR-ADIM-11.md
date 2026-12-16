# Adım 11 raporu: Vefeyât ve Künye ID

- **Güncelleme** 12 Aralık 2026
- **Tabakat pilotu** `claude/adim-11-tabakat`, kimlik dalındaki `f84c304` üzerinden. Yayına alınmadı.
- **Kimlik çalışması** `claude/adim-11-kimlik`, `8d5950a` tabanında. Bu dal yayına alınmadı.
- **İş paketleri:** E4.04, E4.05, E4.06, E4.07, E4.08, E5.07, E5.08, E5.09 (ROADMAP)
- **Kriterler:** `docs/ACCEPTANCE.md` "Adım 11"
- **Karar kaydı:** `docs/adr/0006-sahis-eser-otoritesi.md` (önerildi)

## Vefeyât Atlası (11G, 12 Aralık 2026)

`claude/adim-11-atlas` dalı `f962b07` üzerinden açıldı. Yayına alınmadı.

1. Masaüstünde **Vefeyât Atlası** sekmesini açın. Önceden kaydettiğiniz
   kaynaklı ilişkiler ve masaüstü şahısları görünür. Katalogdan karşılaştırma
   için eklediğiniz şahıslar yalnız bu sekmede kalır. Yeni kayıtlar için
   **Vefeyât → İlmî ilişkiler** ekranını kullanıp Atlas'ta **Yenile**'ye basın.
2. **İlişki ağı** görünümünde bir komşuyu merkeze alın. **Silsile** ekranında
   hocalara veya talebelere ilerleyin. Süzülen bir kişi üzerinden yeni bağlantı
   kurulmaz. Tekrar görülen bir kolda ilerleme durur. Kaynak, derece ve varsa
   kronoloji uyarısı her ilişkinin yanında gösterilir.
3. **Kronoloji** tarih rivayetlerini ayrı tutar. ≈ işareti yaklaşık veya
   şüpheli tarihleri belirtir. **Yer ve kurum** her grupta farklı kimlikleri
   sayar. Yer, kurum, mezhep ve disiplin süzgeçleri için kaynaklı kayıt gerekir.
   **Eserler** müellif nispetlerini ilişkide geçen eserlerden ayırır.
4. **Word dökümü al** alanına Şahıs dökümü penceresinden kopyaladığınız
   tabloyu yapıştırın. Atıf alanında görünen adlar, diğer geçişler ve kimliği
   eşleşmeyen satırlar ayrılır. Ad benzerliğiyle birleştirme yapılmaz.
   **Dökümü kaldır** veya sekmeyi kapatmak geçici veriyi temizler.
   KI-115 ve KI-116 kapsam sınırlarını açıklar.

73 dosyada 1182 birim testi, 188 gömülü ve 144 bağımsız Vefeyât kontrolü,
Künye taklit Word, derleme ve tip denetimleri geçti. Chromium ile taklit IPC
üzerinden yön değiştirme, tarih, kurum, eser ve geçici döküm sınandı.
Gerçek Windows ve Word denenmedi. Ölçümler `docs/BENCHMARKS.md` içinde.

## İlmî ilişkiler ve dipnotlar (12 Aralık 2026)

`claude/adim-11-iliskiler` dalı `5b27b09` üzerinden açıldı. Yayına alınmadı.

Masaüstünde **Vefeyât → İlmî ilişkiler** ile ilk şahıstan ikinciye doğru on tür
ilişki kaydedilebilir. Eser okumada kütüphanedeki KE seçilir. Kaynak adı
zorunludur. Kaynağın doğruluğunu araştırmacı kontrol eder. Aynı dönemden
hareketle ilişki oluşturulmaz. Tarih aralıkları çelişirse kayıt durur.
Ölmüş bir müellifin eserine sonradan şerh veya reddiye yazılabilir.
Kayıt ve silme işlemleri katalogda veya şahıs zarflarında değişiklik yapmaz.

Word’de seçili adın adayları **Paragraf ve dipnotlarla karşılaştır** ile
incelenir. Tek Word çağrısında seçili paragraf ve desteklenen bağlı notlar
okunur. Tam ad, kaynaklı bilgiler, aynı belgedeki onay ve açık kart dosyasındaki
kesin veya kuvvetli kaynaklı eser nispetleri puanlamaya katılabilir.
Yıl ipucu için ada bitişik vefat kaydı aranır. Notlar saklanmaz.
İşlem metne yazmaz, aday seçmez. Gerçek Word ve Windows denemesi yapılmadı.

Yerel sonuçlar 72 dosyada 1175/1175 birim testi, Künye taklit Word,
gömülü Vefeyât 188/188, bağımsız Vefeyât 144/144 ve taklit masaüstü IPC
sınamasında başarılı. Tip denetimleri, derlemeler ve bağımlılık taramaları geçti.
Dokuz aday ve dokuz nispetle bağlam ve puanlama ortancası 0,074 ms
(Linux, Node 24.22.3, Word erişimi hariç).

## Dağıtım kaydı

İlk metindeki “main'e birleştirilmedi” bilgisi tarihsel dal durumuydu. GitHub Pages'in
başarılı çalışmaları aşağıdadır. Zamanlar UTC başlangıç saatleridir.

| Zaman | main | Deneme kanalına giren kapsam |
| --- | --- | --- |
| 11 Aralık 23.27 | `b72ff46` | İlk kart ve masaüstü otorite deposu |
| 11 Aralık 23.51 | `e097917` | Kartın sonraki yedi değişikliği, baskı grupları ve fişler |
| 12 Aralık 00.08 | `ae1b8d1` | Masaüstü 0.1.1 beta dağıtım kaydı |
| 12 Aralık 00.41 | `8d5950a` | Masaüstü 0.1.2 beta dağıtım kaydı |

`.github/workflows/pages.yml` deneme eklentisini `deneme/` altında sunar.
`release.json` kararlı kökü `v0.5.0-beta.1` etiketinde tutuyor. Bu çalışma
dağıtımı değiştirmedi. Önceki yayınları geri alma da ayrı bir yayın olur.

## 11F — yerel Tabakat pilotu

1. Masaüstü Vefeyât'ta ilgili şahsı bulun. Aynı ada sahip kişiler arasında
   tam adı, tarihi, kaynak bağlantısını ve KP'yi inceleyin.
2. **Tabakat** düğmesinden kendi kütüphanenizdeki bir, iki veya üç PDF'yi seçin.
   Başlık, yazar ve dosya adı ile süzebilirsiniz. Dizin hazır değilse dosyayı
   okuyucuda açın. Metinsiz sayfalarda OCR gerekebilir.
3. Arapça ve Latin harfli yazımları kontrol edin. En çok dört biçimi `|` ile
   ayırın. **Başlıkları karşılaştır** seçilen nüshaların başlık adaylarını
   ve metin başlangıçlarını yan yana gösterir. Sonuç çıkmaması biyografinin
   bulunmadığı anlamına gelmez.
4. Fiziksel sayfa düğmesiyle PDF'yi açın. Geri dönüp kişiyi, pasajı, cildi
   ve basılı sayfayı kontrol edin. Eşleme yoksa basılı sayfa boş kalır.
   Bilgiler düzeltilince onay kutusu sıfırlanır. Onay verilene kadar fiş yoktur.
5. **Doğrula ve fişe aktar** seçildiğinde dosya özeti, dizin ve pasaj yeniden
   denetlenir. Fiş kişiyi KP ile, nüshayı kaynak ve ek anahtarıyla izler.
   **Fişler → Tahkik · pasajı denetle** metnin ilgili sayfada bulunup
   bulunmadığını, eşleme ve cilt tutarlılığını bildirir. Bu sınırlı tahkik
   biyografik iddiaların doğruluğunu veya görüşme ilişkisini kanıtlamaz.

### Kaynak sınırı ve testler

Hanefî fakih ve usûlcü pilotunda el-Cevâhirü’l-mudıyye, Tâcü’t-terâcim
ve el-Fevâidü’l-behiyye başlangıç kaynaklarıdır. Neşir seçiminde muhakkik,
baskı, cilt, basılı sayfa eşlemesi ve metin katmanı kontrol edilmelidir.
Bu denemede bu eserlerin gerçek nüshaları incelenmedi. Herhangi bir neşre
ait şahıs, cilt veya sayfa iddiası eklenmedi. Dizin yerel kalır. Kullanıcının
kaydettiği fiş diğer fişlerle aynı aktarım ve yedekleme kurallarına tabidir.

- Tip denetimleri ve masaüstü derlemesi başarılı. Bağımsız Vefeyât taklit Word sınamasında 144/144 kontrol geçti.
- 72 dosyada 1.174 birim testi geçti. Beş yeni birim testi Türkçe ve Arapça
  adaylar, OCR uyarısı, değişmiş PDF, eksik eşleme, sınırlı sonuç, pasaj ve
  konum çelişkilerini sınadı. Kök ve masaüstü üretim bağımlılığı taraması
  sıfır açık bildirdi.
- Derlenmiş masaüstü arayüzü Chromium'da gerçek veri ve metin işçileriyle,
  taklit IPC kullanılarak denendi. İki yapay PDF'den iki aday çıktı. Onaydan
  önce sıfır fiş, sonrasında tek KP etiketli fiş ve aynı sayfada pasaj denetimi
  doğrulandı. Kurulu Windows ve gerçek Word denenmedi.
- Üç bin yapay sayfanın hazır dizininde üç nüshayı arama ortancası 7,9 ms.
  PDF dosyasını okuma ve özet hesabı dahil değildir. Sınırlar KI-097,
  KI-111 ve KI-112'de. Eklenti kaynaklarına bu pakette dokunulmadı.

## Ortak kimlik kontrolü

**Kullanım.** Vefeyât'ta Katalog → Şahıslarım → Düzenle ile ad ve tarihi
düzeltebilirsiniz. Eski kaydı yalnız okumak ayar yazmaz. Yeni Wikidata seçiminde kişi
Q numarasıyla tanınır. Serbest metindeki bir Q numarası bağlantı kabul edilmez.
Eski bir yerel şahıs düzenlendiğinde ilk ad ve tarih izi belge ayarında kalabilir.
Ayarlar dışarı verilirken bu bilgi de dosyaya girer.

Şahıslar tablosunda DİA veya Wikidata adresi olan satırlarda öncelik bağlantıdadır.
Kalıcı bağlantısı olmayan yeni tablolarda **Kayıt ID** sütununa örneğin
`sahis-0001` gibi değişmeyecek, benzersiz bir değer verilebilir. Sıra numarası
yeniden hesaplanmamalı, silinen satırın değeri başka kişiye verilmemelidir.
Mevcut kimliksiz tabloya sonradan sütun eklemek kimliği değiştirir. Kullanıcı
kararları yeni kişiye otomatik taşınmaz.

Masaüstünde Vefeyât aramasında KP, katalog kitaplarında ve kütüphane ayrıntısında
KB, PDF okuyucuda kimlikli eser seçeneğinde KE görülür. Katalog numarasının biçimi
ve tekilliği kontrol edilir. Bir numaranın kaynağının gerçekten katalog olduğunu
kullanıcı tarafından değiştirilebilir metinden kanıtlamak mümkün değildir.
Otomatik eser kurulmaz. Kayıtların ve PDF bağlarının anahtarları değişmez.

## Paket bazında durum ve sınamalar

| Paket | Kabul ve test | Durum ve sonraki doğrulama |
| --- | --- | --- |
| 11A | AC-11A-1…9. `sahis`, `liste`, `kimlik-tarih`, `persons` birimleri, yerel düzenleme smoke | Bağlantılı adaşlar ayrılır. Kimliksiz tabloda düzeltme riski KI-103. İki bağımsız UID için kullanıcı uzlaştırması KI-107 |
| 11B | AC-11B-1…3. `eser-iliski.test.ts` aday puanları ve çelişki | Taklit Word’de seçili paragraf, dipnot ve sonnotla gerekçeli karşılaştırma. KI-114 |
| 11C | AC-11C-1…5. `katalog`, `eser-iliski`, `masaustu/otorite` | Baskı ve nüsha sahipliği, yönlendirme, nispet ve kaynak koruması sınandı. Bütün varlıkların düzenleme ekranı yok |
| 11D | AC-11D-1…4. `kart.test.ts`, gömülü Vefeyât kart senaryoları | Yalnızca aranan kartların sonuçları dizinlenir. İlişkili şerh ve hâşiyelerin tam dökümü bekliyor. Dışa verilen fişler açık metin (KI-109) |
| 11E | AC-11E-1…3. `eser-iliski.test.ts` kronoloji ve kaynak | Masaüstünde yerel kayıt ve kronoloji denetimi. KI-113 |
| 11F | AC-11F-1…4. `tabakat.test.ts` ve iki yapay PDF ile `otorite-smoke.mjs` | Karar A uygulandı. Yerel karşılaştırma, onaylı fiş ve sınırlı tahkik testli. Gerçek neşirlerde pilot bekliyor |
| 11G | AC-11G-1…4. `atlas.test.ts` ve masaüstü taklit IPC | Yerel ağ, silsile, kronoloji, dağılımlar ve belge görünümü sınandı. KI-115, KI-116 |
| 11H | AC-11H-1. `sahis`, `kimlik-tarih`, `kart` birimleri | Arapça ve Latin harfli adaylar, ORCID denetimi ve Wikidata kimliği var. İskelet benzerliği kimlik kanıtı değildir. Kılavuzların tamamı ve meslekî kayıt taraması doğrulanmadı |

## 12 Aralık denetim kapsamı

Şahıs ve eser kimliği ortak paketinde kayıt düzeltmesi, adaşlar ve yönlendirme
döngüleri yapay verilerde denendi. İki SQLite kopyasında aynı KP için farklı UID,
eski UID'ye bağlı PDF, baskı anahtarı ve ihtilaflı nispetler kontrol edildi.
Masaüstü testi derlenmiş arayüz ile gerçek SQLite veri işçisini kullanır.
IPC ve dosya seçimi taklit edildi. Kullanıcı kütüphanesine yazılmadı.
Dışa aktarılan dosya KI-109 kapsamındaki açık metin niteliğini korur.

İlk arama deneyinde ikinci bir tam ad dizini kurmak kart açılışını yavaşlattı.
Son biçimde yalnız sorulan ad ve bağlantılar için satırlar tutulur. Her salt okunur
kaynak dizisi en fazla 32 sorgu tutar. Yeni tablo veya katalog yeni dizinle başlar.
Açılış denetimi `scripts/build.mjs` içinde çalışır. Gerçek Word, eski Word motoru
ve kurulu Windows uygulaması bu kontrole dahil değildir.

- Son doğrulama (`f679bf7`) 71 dosyada 1.169/1.169 birim testi, tip denetimi,
  derleme, Künye taklit Word, gömülü Vefeyât 185/185, bağımsız 144/144 ve
  masaüstü taklit IPC testi geçti. Kök ve masaüstü üretim bağımlılıklarında
  tarama sıfır açık bildirdi. İlk kart maliyeti arttı, ortanca süre düştü
  (`BENCHMARKS.md`). Gerçek Word ve kurulu Windows uygulaması denenmedi.

## İlk çalışmanın kapsamı

Görevin ilk teknik önceliği şuydu: ortak şahıs kimliği, eser kimliği ve bunların katalogla güvenli
bütünleşmesi. Bu adımda yalnız bu öncelik ve ona dayanan saf mantık (teşhis, kronoloji, eşleştirme)
yapıldı. Hepsi Office, DOM ve IndexedDB kullanmayan ortak çekirdekte durur; eklenti, masaüstü ve
Vefeyât aynı kodu kullanacak.

İlk bölümde arayüz yoktu. İkinci bölümde (aşağıda "Şahıslarım arayüzü") çekirdek, Künye içindeki
Vefeyât'a bağlandı. Vefeyât'ın bugünkü işlevleri değişmedi. Vefeyât koduna, katalog
dosyalarına ve kullanıcı verisine dokunulmadı.

## Yapılan

| Modül | İş | Paket |
| --- | --- | --- |
| `kimlik.ts` | Künye ID: KP/KE/KV/KB/KN/KS, 60 bit, Crockford mod 37 denetim karakteri; DİA ve Wikidata'dan belirlenimci türetme; DİA, Wikidata, VIAF, ISNI, ORCID doğrulaması | 11A, 11C |
| `tarih.ts` | Hicrî/milâdî tarih → kesinlik dereceli yıl aralığı; ömür yazımları; okunamayan ifade "bilinmiyor" | 11A |
| `kaynak.ts` | Kaynaklı iddia (eser, cilt, sayfa, kesinlik, köken, red); tek değerli bilgide ihtilaf işareti | 11A |
| `ad.ts` | Arapça katlama, ad anahtarı, alfabeler arası ünsüz iskeleti | 11H |
| `sahis.ts` | Şahıs kaydı ve tipli adlar; katalog + Şahıslar tablosu + Kendi şahıslarım bütünleştirmesi; olası eş önerisi; birleştirme engelleri; yönlendirmeli birleştirme | 11A |
| `teshis.ts` | Belirlenimci bağlamsal teşhis: gerekçeli puanlar, temkinli kendiliğinden karar | 11B |
| `eser.ts` | Eser → versiyon → baskı / nüsha → pasaj; eser ilişkileri; ihtilaflı nispet; güvenli eser birleştirme | 11C |
| `iliski.ts` | Kaynaklı şahıs ilişkileri; anakronizm, imkânsızlık ve müellif-eser uyuşmazlığı denetimi | 11E |
| `dizin.ts` | Ad anahtarına göre dilimleme; tembel ad dizini | performans |
| `katalog.ts` | Katalog kaydı → baskı; baskı grubu önerisi; katkıda bulunanı temkinli bağlama; kendi eserleri ve başlığında adı geçenler; eski masaüstü eser kaydının taşınması | 11C, 11D çekirdeği |

## Temel güvenceler (testli)

- Aynı adlı farklı kişiler birleşmez.
  - 7.934 DİA kaydının her biri ayrı kimlik alır.
  - Otomatik birleştirme yalnız aynı DİA ya da Wikidata kimliğiyle olur.
  - Çelişen dış kimlik ve kesişmeyen ölüm tarihi birleştirmeyi engeller.
- Hiçbir kayıt silinmez.
  - Birleştirmede kayıt `mergedInto` ile yönlendirilir.
  - Reddedilen iddia saklanır.
  - Tablodaki farklı ölüm tarihi ihtilaflı rivayet olarak kalır.
- Dipnotlar bozulmaz. Kütüphane kayıt anahtarları baskıya bağlıdır; eser birleştirmesi onlara
  dokunmaz.
- Katalogdan eser kendiliğinden kurulmaz, yalnız baskı grubu önerilir. Katkıda bulunan yalnız tek
  ve tam ad eşleşmesinde, "muhtemel" kesinlikle bağlanır.
- Kaynaksız ilişki kaydedilemez. Çağdaşlık görüşme kanıtı sayılmaz.
- Teşhiste belirsiz durumda karar kullanıcıya kalır. Bağlamla çelişen tek aday da sorulur.

## Doğrulama

| Denetim | Sonuç |
| --- | --- |
| `npx vitest run test/otorite` | 4 dosya, 50/50 |
| `npm test` (tam) | 67 dosya, 1109/1109 |
| `npm run typecheck` | Hatasız |
| Çekirdek sınır denetimi (`test/core-boundary.test.ts`) | Geçti (otorite Office/DOM kullanmıyor) |
| `npx tsx bench/otorite.ts` (2 koşu) | `docs/BENCHMARKS.md` "Şahıs ve eser otoritesi" |

Gerçek Word'de ve taklit Word'de deneme yapılmadı: yapılacak arayüz yok. Smoke ve derleme bu
adımda değişen bir yüzeyi sınamaz.

## Performans

- 7.934 kayıt yaklaşık 185 ms'de kuruluyor. Tembel dizinde ilk arama 0,5–0,7 ms sürüyor; 500
  aramada yalnız 7 dilim yüklendi.
- Teşhis ortancası 0,024 ms.
- Eklenti otoriteyi henüz yüklemiyor, bu yüzden yazıma etkisi yok.
- Yayına çıkmadan önce iki zayıf nokta düzeltilmeli:
  - 10 MB düz JSON (KI-096);
  - yeniden aktarmanın 0,4 sn sürmesi (KI-100).

## Şahıslarım arayüzü (ikinci bölüm)

Kullanıcı kararıyla dal birleştirilmeden arayüz bağlantısına geçildi.

| Parça | İş |
| --- | --- |
| `src/core/otorite/liste.ts` | Tek liste: katalogdan yalnız kullanıcının kayıtlarına dokunan satırlar; tablo ve yerel kayıtların kaynak izinden türetilen kimliği; "aynı kişi" (yönlendirmeli birleştirme) ve "farklı kişiler" kararları; uygulanamayan kararların bildirimi |
| `src/addin/pane/sahislarim.ts` | Çizim (arama, süzgeç, ilk 200 girdi), kararların `meta` deposunda saklanması, önbellek; ayrı parça, yalnız liste çizilirken yüklenir |
| `vefeyat/src/addin/host.ts`, `pane/catalog.ts` | Vefeyât bağımsız kalır: Künye içindeyse listeyi Künye çizer; "farklı kişiler" denen tablo adları adaşlarının yanında ayrı kişi olur |
| `src/addin/pane/io.ts`, `src/core/exporters.ts` | Kararlar tam yedeğe girer; geri yüklemede var olan kararların üzerine yazılmaz |
| `src/core/otorite/tarih.ts` | Takvimsiz yalın yıl 1450'den büyükse milâdî (tablodaki "1950" gibi yıllar artık okunuyor) |

Doğrulama:

- vitest 1122/1122;
- Künye smoke;
- gömülü Vefeyât smoke 161/161 (yeni "Şahıslarım" adımları dahil);
- bağımsız Vefeyât smoke 143/143;
- tip denetimi.

Gerçek Word'de denenmedi.

Ölçüm (Node, Linux):

- 1.000 satırlık tablo 55–66 ms, 5.000 satır 216–218 ms;
- iki iç içe döngü bulunup giderildi (önce 313–379 ms).

Yeni sorunlar: KI-103…KI-105.

## Şahıs kaydına kaynaklı bilgi (üçüncü bölüm)

Kullanıcı kararları:

- sıra: (1) bilgi ekleme, (2) Word'de şahıs kartı, (3) masaüstü;
- tabakat için A: kendi nüshalarından yerel indeks.

| Parça | İş |
| --- | --- |
| `src/core/otorite/ek.ts` | Ek katmanı (Künye ID → ekler): denetim (kaynaksız mezhep/gelenek yok, şehir rolü, https adres, dış kimlik denetim hanesi ve çelişki), uygulama (iddia olarak, köken "kullanıcı"), rivayet reddi (silmez; ihtilafı yeniden hesaplar), bozuk kaydın düşmesi |
| `src/core/otorite/liste.ts` | Girdiye bilgiler ve tarih rivayetleri; birleştirilmiş kayda eklenen bilgi hedefte |
| `src/addin/pane/sahislarim.ts` | Ayrıntı paneli ve ekleme formu (kaynak önerisi kütüphaneden); kaldır / reddet / reddi geri al |
| `src/addin/pane/io.ts` | Ekler tam yedekte; geri yüklemede var olanın üstüne yazılmaz |

Doğrulama:

- vitest 1129/1129 (`test/otorite/ek.test.ts` 7 test);
- gömülü Vefeyât smoke 167/167, bağımsız 143/143;
- Künye smoke;
- tip denetimi.

Gerçek Word'de denenmedi.

## Masaüstü otorite deposu (AC-11M, 2026-12-11)

`LibraryService.authority` KP ve KE kimliklerine göre okuma ve kayıt sağlar.
SQLite şeması v3, eklenti IndexedDB sürümü 2 olarak kaldı. Masaüstünde
Yedekler → Eski eserleri taşı… komutu eski kayıt sayısını gösterir.
Kullanıcı onayından sonra `kunye-eser-oncesi-<uid>.sqlite` kopyası alınır.
Bu dosya dönen yedeklerin silme kuralına girmez. `fromLegacyWork` ile dönüştürme
UID'yi, eski alanları, PDF bağlarını ve müellif metnini korur. Nispet üretilmez.
Yedek alınamazsa yazım başlamaz. Yazım hatasında işlem geri alınır.
Geri dönmek için Yedekler → Yedekten geri yükle… ile işlem öncesi dosya seçilir.
Bu işlem veritabanının tamamını o ana döndürür. Sonraki değişiklikler için
geri yükleme öncesinde de kopya alınır.

İki kopya aynı UID'yi farklı düzenlediğinde geçici değerle birlikte iki tam sürüm
saklanır. Eşitleme ekranında iki sürümden biri seçilir. Aynı KP veya KE farklı
UID'lerde bulunursa işlem durur (KI-107). Canlı Word bağlantısı açılmadı.
Eklenti kararları ve ekleri için aktarım tasarımı ile sıkı dilim önerisi ADR-0006'da.
Kullanıcı verisi taşınmadı. Katalog ve kilit dosyaları değiştirilmedi.

### Doğrulama

- Linux x86_64, Node 24.22.3. `npm run typecheck`, masaüstü arayüzünün ayrı tip
  denetimi, `npm run build` ve `npm --prefix desktop/app run derle` geçti.
  Eklenti derlemesindeki ES2018 uyarısı KI-108'de.
- `npm test` 71 dosyada 1145/1145 geçti. Bunların 12’si `test/masaustu/otorite.test.ts` içinde. SQLite dosyasını
  yeniden açma, yedek hatası, dönüş, yarım yazımın geri alınması, yerel ve
  merkezli eşitleme, kimlik çakışması ve karar beklerken değişiklik sınandı.
- `npm run smoke` taklit Word ve gömülü Vefeyât 174/174 geçti.
  `npm --prefix vefeyat run build` ardından bağımsız Vefeyât 143/143 geçti.
- `node desktop/app/test/otorite-smoke.mjs` Chromium 156 ve derlenmiş Node
  işçisinde iptal, onay ve sürüm seçimini sınadı. Electron IPC taklit edildi.
  Gerçek Electron, kullanıcı bilgisayarı ve gerçek Word bu pakette denenmedi.
- Kök bağımlılık taraması ve masaüstü üretim bağımlılıkları taraması 0 bulgu.
  Ölçüm ayrıntıları `BENCHMARKS.md` içinde. 1.000 yapay eserle yedek ve
  taşıma ortancası 38,4 ms, ilk süreç içi eşitleme 122,2 ms.

## Şahıs kartı, baskılar ve yerel fişler (11D, 2026-12-11)

- Eser adı ve müellife göre baskı grubu önerilir. Kullanıcı onaylayıp ayırabilir.
  Yalnız kartın görünümü değişir. Karar kişi ve baskı bilgilerine bağlıdır.
  `otorite:baski-gruplari` tam yedeğe `editionChoices` olarak girer. Geri
  yükleme var olan kararların üzerine yazmaz. IndexedDB sürümü 2 olarak kaldı.
- **İlgili notlar** açılınca kütüphanedeki notlar kısa aralıklarla taranır.
  Künye ID'sini ayrı bir sözcük olarak yazabilir veya esere bağlı notu bulabilirsiniz.
- **Masaüstü → Word eşitlemesi → Şahıs kartı dosyasını kaydet…** ile etkin
  kaynakların fişleri, yorumları ve kaynaklı nispetler dışa aktarılır.
  Dosya açık metindir. Özel bir klasörde saklayın. PDF ve ek dosyalar taşınmaz.
  **Şahıs kartı → Masaüstü dosyasını aç…** seçilince dizin bir kez kurulur.
  Dosya değişirse yeniden açın. **Dosyayı kapat** ile oturumdan çıkarabilirsiniz.
- Açık KP etiketi fişte önceliklidir. Etiketsiz fişlerde baskının KTP numarası,
  yoksa aynı yerel anahtar ve başlık aranır. Eser ve kişi yönlendirmeleri izlenir.
  Reddedilmiş ve kaynaksız nispetler gösterilmez. İhtilaf ve kaynak korunur.
  Yerleşik kitap kaydında tek başına ad eşleşmesi kesin nispet sayılmaz.
  Katalog alanı değiştirilmedi. Masaüstü dosyası karar ve ek eşitlemesinden ayrıdır.
- Kartın hesaplama ölçümü `BENCHMARKS.md` içinde. Gerçek Word, gerçek Electron
  ve kullanıcı bilgisayarı bu pakette denenmedi.

### Kartın doğrulanması

- 71 dosyada 1.149/1.149 birim ve regresyon testi geçti. Kök tip denetimi,
  masaüstü arayüzü tip denetimi, eklenti ve masaüstü derlemeleri geçti.
  O tarihteki ES2018 uyarısı 12 Aralık'ta giderildi (KI-108).
- Bağımsız Vefeyât 143/143 geçti. İlk denemede geçmiş görünümü liste
  dolmadan okunmuştu. Denetim aynı metnin yüklenmesini bekliyor.
  Künye taklit Word sınaması, gömülü Vefeyât 184/184 ve ayrı kart denemesi (17 kart kontrolü ve
  sayfa hatası kontrolü) geçti.
- Derlenmiş masaüstü veri işçisi ile Chromium arayüzünde dosya oluşturma
  doğrulandı. IPC ve dosya seçimi taklit edildi. SQLite sınamasında yapay
  kaynak, ihtilaf, ret, kişi ve eser yönlendirmeleri, silinmiş kayıt ve
  dosya yolu denetlendi. Kök ve masaüstü üretim bağımlılığı taramalarında
  bilinen güvenlik açığı bulunmadı.

## Kalanlar (sıra önerisi)

1. **Depo devamı:** karar/ek aktarımı için onaylı önizleme, bağımsız
   UID'leri uzlaştırma ekranı ve katalog onayından sonra sıkı dilim denemesi.
2. **Şahıs kartı** için gerçek Word denemesi ve KI-109 kapsamındaki büyük dosyalar.
3. **Tabakat pilotu (11F)** için kullanıcı nüshalarında gerçek başlık ve konum doğrulaması (KI-097).
4. Yerel ilişkilerin aktarımı ve gerçek Word’de bağlam sınaması (KI-113, KI-114).
5. Vefeyât Atlası için Windows ve gerçek Word dökümüyle kullanıcı denemesi.
6. **DİA adres değişikliği eşlemesi:** katalog oturumuyla birlikte yapılacak (KI-098).

## Açık sorunlar

Güncel durum ve kısıtlar `docs/KNOWN-ISSUES.md` içinde, KI-096…KI-112.
