# ADR-0006: Şahıs ve eser otoritesi (Vefeyât ve Künye ID)

- **Durum:** Önerildi (2026-12-11, Adım 11). Kullanıcı onayıyla "Kabul edildi" olur.
- **İlgili:** ROADMAP E4.04, E4.05, E4.06, E5.07; ADR-0001 (ortak çekirdek), ADR-0003 (yerel veri
  tabanı), ADR-0004 (eşitleme zarfı).
- **Kod:** `src/core/otorite/` (ortak çekirdek; Office, DOM ve IndexedDB kullanmaz).

## Bağlam

Künye'de şahıs bilgisi üç yerde, eser bilgisi bir yerde ayrı duruyordu:

- Vefeyât'ın DİA kataloğu: 7.934 satır; kimlik madde adresi.
- Künye'nin Şahıslar tablosu: kullanıcının kendi tablosu; DİA ve EI3 adları.
- Vefeyât'ın belgedeki "Kendi şahıslarım"ı.
- Masaüstünün basit eser kaydı: anahtar, başlık, müellif metni.

Hiçbirinde kalıcı ve ortak bir kimlik, kaynaklandırılmış bilgi ya da ihtilaflı rivayetlerin yan
yana saklanması yoktu.

Hedef: şahıslar, eserler, baskılar, nüshalar ve pasajlar için tek bir otorite kurmak. Bu otorite:

1. dipnotları, kaynakçaları ve eski belge verisini bozmamalı;
2. aynı adlı farklı kişileri birleştirmemeli;
3. Word'ün yazım hızını düşürmemeli.

## Karar

### 1. Varlıklar (IFLA LRM / BIBFRAME eşlemesi)

| Künye | Ön ek | IFLA LRM | BIBFRAME | Not |
| --- | --- | --- | --- | --- |
| Şahıs | KP | E7 Agent / E8 Person | Agent | |
| Soyut eser | KE | E2 Work | Work | Nispet, telif tarihi, eserler arası ilişkiler burada |
| Metin versiyonu | KV | E3 Expression | Work (expression) | Asıl metin, tercüme, tahrir; tercüme bir versiyondur (LRM) |
| Baskı / neşir / tahkik | KB | E4 Manifestation | Instance | Muhakkik, yayınevi, yıl, cilt sayısı; kütüphane kayıtları `itemKeys` ile bağlı |
| Yazma nüsha | KN | E5 Item | Item | Kütüphane, demirbaş, istinsah tarihi, müstensih |
| Pasaj | KS | (LRM-E1 Res; konum) | — | Baskıda cilt/sayfa ya da nüshada varak |

Eserler arası ilişkiler hedef esere yöneliktir:

- şerh, hâşiye, ta‘lîka, ihtisar, reddiye;
- tercüme (versiyon olarak tutulmayan ve ayrı eser sayılan tercüme için);
- iktibas, nazma çekme, zeyl, tekmile.

İhtilaflı nispet, aynı esere birden çok nispet iddiası olarak tutulur. Bu iddialar "ihtilaflı"
işaretlenmek zorundadır.

### 2. Kimlik

- Biçim `KP-` + 12 Crockford base32 karakter (60 bit) + Crockford mod 37 denetim karakteri. Tek
  karakter hatalarının hepsi yakalanır (test).
- DİA maddesi olan şahsın kimliği madde adresinden belirlenimci olarak türetilir:
  SHA-256(`kunye-id/1|tür|kaynak|değer`).
  - Böylece bir kayıt defteri tutmaya ve onu dağıtmaya gerek kalmaz; aynı madde her bilgisayarda
    aynı kimliği verir.
  - Katalog dosyalarına (katalog oturumunun alanı) dokunulmaz.
- DİA ve Wikidata bağlantısı kısa ad ve tarihe göre önceliklidir. Güçlü kimliğe bağlı
  kayda salt ad ve tarihle ek yapılmaz. Bağlantısız Şahıslar satırında isteğe bağlı
  `Kayıt ID` sütunu 1–80 ASCII harf, rakam, alt çizgi veya tire kabul eder. Değer tablo
  içinde tekildir, dışarıdan bir KP dayatmaz. Aynı tablo ailesinde yeniden kullanılmamalıdır.
  Yoksa önceki ad ve tarih izi kullanılır. Aynı izde farklı tam adlar varsa ayırıcı tam
  addır. Sonradan sütun eklenirse veya bir adaş ortaya çıkarsa eski karar otomatik taşınmaz.
- Yeni yerel şahsın 128 bit rastgele başlangıç değeri belge ayarında `identity` alanına
  yazılır. Yeni Wikidata seçiminde doğrulanmış Q numarası kullanılır. Eski kayıt ilk kez
  düzenlendiğinde önceki normalize ad ve tarih izi korunur. Bu iz belge ayarına ve ayar
  dışa aktarımına girer. Salt okuma yazma başlatmaz. Yeni ve eski girdiler için KP
  aynı türetme biçimini kullanır. IndexedDB sürümü ve kayıt depoları değişmez.
- Büyük tamsayı gerektirmeden özetin ilk 60 biti, rastgele kimlikte son 60 bit okunur.
  Mod 37 her beş bitlik basamakta güncellenir. Bu işlem mevcut kimlikleri değiştirmez.
- Katalogdaki kitap kaydının baskı kimliği katalog kayıt numarasından türetilir.
- Eski masaüstü eser kaydının kimliği eski anahtarından türetilir (`legacyWorkId`). Belgelerdeki
  `workKey` bağları aynı esere varır; eski kayıt silinmez.
- Kimlik değişmez. Birleştirmede öteki kayıt silinmez, `mergedInto` ile yönlendirilir.
  `resolvePerson` ve `WorkAuthority.work` yönlendirmeyi döngüye karşı korumalı izler.
- Dış kimlikler doğrulanarak saklanır:
  - DİA madde adı;
  - Wikidata Q kimliği;
  - VIAF;
  - ISNI ve ORCID (ISO 7064 MOD 11-2 denetim hanesiyle).
- Bir şahısta her türden en çok bir dış kimlik bulunur.

### 3. Kaynaklandırılmış iddia

Her biyografik ve bibliyografik bilgi bir `Claim`'dir. İddia şunları taşır:

- değer ve kaynaklar (eser, cilt, sayfa, adres);
- kesinlik derecesi (kesin, kuvvetli, muhtemel, zayıf, ihtilaflı);
- kökeni (katalog, Şahıslar tablosu, Vefeyât, kullanıcı);
- isteğe bağlı olarak reddedilme bilgisi. Reddedilen iddia silinmez.

Kurallar:

- Tek değerli bilgide (doğum ve ölüm tarihi) farklı rivayetler ayrı iddialar olarak kalır ve
  "ihtilaflı" işaretlenir.
- Çok değerli bilgide (disiplin, şehir, kurum) farklı değerler ihtilaf sayılmaz.
- Mezhep ve ilmî gelenek bilgisi kaynaksız kaydedilirse denetimde bildirilir.
- Kullanıcının eklediği bilgi ayrı bir katmandır (`ek.ts`: Künye ID → ekler). Otorite her
  açılışta katalogdan yeniden kurulur ve ekler bunun üstüne uygulanır. Böylece katalog güncellemesi
  kullanıcının bilgisini silmez, kullanıcının bilgisi de katalogunkini ezmez.
- Mezhep ve ilmî gelenek kullanıcı arayüzünden kaynaksız eklenemez.
- Bir rivayetin reddi de bir ektir: rivayet "reddedildi" diye kalır, geri alınabilir.
- Birleştirilmiş kayda eklenen bilgi hedef kayda uygulanır.
- Ekler `meta` deposunda (`otorite:ekler`) durur ve tam yedeğe girer.

### 4. Ad ve tarih

- Klasik şahıslar ad-soyad mantığına indirgenmez. Ad parçaları türleriyle saklanır: meşhur ad,
  tam ad, ism, künye, lakap, nisbe, Arapça, Türkçe, İngilizce, Osmanlıca ve varyant.
- Standart (DİA, EI3, IJMES, İSNAD) ada eklenir.
- `family`/`given` yalnız çağdaş şahısta (`modern`) bulunur.
- Tarih bir yıl aralığıdır (milâdî) ve kesinlik derecesiyle tutulur: yıl, aralık, yaklaşık (±10),
  önce/sonra (80 yıl açık uç), yüzyıl, şüpheli.
- Hicrî yıl milâdî aralığa çevrilir. Karşılaştırmalar aralıkla yapılır, tek yıla indirgenmez.
- Okunamayan tarih uydurulmaz: sonuç "bilinmiyor" olur.
- Alfabeler ve standartlar arası eşleştirme için ünsüz iskeleti kullanılır. DİA, EI3, IJMES ve
  Arapça yazımlar aynı iskelete iner. İskelet yalnız aday bulmak içindir.

### 5. Birleştirme ve bütünleştirme politikası

- Otomatik birleştirme yalnız aynı güçlü dış kimlikle (DİA, Wikidata) yapılır.
- Ad benzerliği tek başına birleştirme sebebi değildir:
  - aynı ad ve uyumlu tarih yalnız "olası eş" diye kullanıcıya önerilir;
  - iki ayrı katalog kaydı (iki DİA maddesi) aday olarak bile önerilmez.
- Birleştirmeyi engelleyen durumlar: aynı türde farklı dış kimlik, kesişmeyen ölüm tarihi, eserler
  arasında şerh/hâşiye gibi ilişki. Birleştirme kullanıcı onayı ister (`{ confirmed: true }`).
- Şahıslar tablosu ve Kendi şahıslarım şöyle bütünleşir:
  - DİA bağlantılı tablo satırı katalog kaydına eklenir: EI3 adı ve tablonun tarihi ayrı rivayet
    olarak.
  - Bağlantısız satır kendi kaydını alır.
  - Kaynak izi (`provenance`) yeniden aktarımı belirlenimci kılar: aynı tablo iki kez aktarılırsa
    kayıt çoğalmaz.
- Kullanıcının tablosu depoya girmez (CLAUDE.md); testler yapay satır kullanır.

### 6. Bağlamsal teşhis (11B)

Belirlenimci puanlama kullanılır. Puan kaynakları:

- aynı belgede önceki onay;
- başka belgelerdeki onaylar;
- adayın eserinin yakında geçmesi;
- metindeki tarihin ömre uyması;
- kaynaklı mezhep ve disiplin bilgisi;
- yakında geçen ve kaynaklı ilişkisi olan şahıslar;
- tam adın metinde geçmesi;
- araştırmacının reddi.

Her puanın gerekçesi gösterilir. Kendiliğinden karar yalnız iki durumda verilir:

- tek ve çelişkisiz aday kaldığında;
- en az bir güçlü kanıt (adayın eseri) varken, en yüksek puan 50'yi geçip ikinciyle farkı 40'ı
  aştığında ve adaya karşı hiçbir kanıt bulunmadığında.

Diğer bütün durumlarda kullanıcıya sorulur. Puanlar `teshis.ts`'de `WEIGHTS` olarak sabittir.

### 7. Kronolojik tahkik (11E)

- İlişki ancak kaynakla kaydedilir.
- Aynı dönemde yaşamak görüşme kanıtı değildir:
  - `contemporaneity` yalnız "imkânsız / denetlenemedi / tutarlı (kanıt değildir)" der;
  - hiçbir zaman ilişki üretmez;
  - yalnız ölüm tarihleri biliniyorsa "denetlenemedi" der.
- İmkânsızlık yalnız aralıklar hiçbir biçimde kesişmiyorsa söylenir.
- Şüpheli durumlar (talebenin yaşı 5'ten küçük) ayrıca bildirilir.
- Müellif-eser uyuşmazlıkları denetlenir:
  - telif tarihi müellifin ölümünden sonra;
  - şerh, metinden önce yazılmış;
  - şârih, müelliften önce ölmüş.
- Görselleştirme kesinlik payını gizlemez (`displayRange.approximate`).

### 8. Performans

- Otorite açılışta bütünüyle yüklenmez. Kayıtlar ad anahtarının ilk iki harfine göre dilimlenir
  (`shardRecords`); tembel dizin (`LazyNameIndex`) yalnız sorulan dilimi yükler ve eşzamanlı
  istekleri birleştirir.
- Eklenti otoriteyi Şahıslarım listesi ve şahıs kartı için gerektiğinde yükler.
  Gerçek Word yazım hızına etkisi ölçülmedi.
- Ölçüm: `docs/BENCHMARKS.md` "Şahıs ve eser otoritesi".

### 9. Depolama

- **Bugün (Şahıslarım):** kullanıcının ekleri (§3) ve kararları saklanır ("aynı kişi",
  "farklı kişiler"). Kararlar Künye ID çiftleri olarak IndexedDB `derkenar` içindeki `meta`
  deposunda tutulur (`otorite:kararlar`). Şema değişmez, kararlar tam yedeğe girer, belgeye
  yazılmaz.
- Liste her açılışta katalogdan, tablodan ve belgeden belirlenimci olarak yeniden kurulur.
  Kimlikler türetildiği için ayrıca kayıt saklamak gerekmez.

Masaüstünde `person` ve `work` türleri mevcut SQLite v3 kayıt tablosunda saklanır.
Zarf UID'si ve PDF'nin başvurduğu anahtar aynı kalır. Yeni eser rastgele KE alır.
Eski eserde kullanıcı onayıyla önce ayrı bir SQLite kopyası alınır, ardından
`fromLegacyWork` alanları tek işlemde eski alanların yanına yazılır. Eski müellif metni
şahıs nispetine çevrilmez. Dönüş için işlem öncesi kopya geri yüklenir.

ADR-0004'teki üç yönlü karşılaştırma geçerlidir. Otorite kaydında başlık ve eski
görünümü, nispet, kaynak, ret ve ilişki dizileri birlikte anlam taşır. İki tarafın
farklı düzenlemelerinde bütün kayıt tek karar birimidir. Geçici sürüm ve iki seçenek
aynı SQLite işleminde saklanır. Silme/düzenlemede geçici olarak canlı kayıt tutulur.
Karar beklerken tekrar değişmiş kaydın üstüne yazılmaz. Kullanıcı güncel hâli
koruyabilir. Eklenti şeması ve yerel API'nin varsayılan tür kapsamı değişmez.

### 10. Tabakat ve terâcim (11F)

- Biyografik eserlerden indeks yalnız yeniden dağıtımı izinli neşirlerden kurulur. Lisans
  `docs/VERI-LISANSLARI.md`'ye yazılır.
- Cilt ve sayfa bilgisi yalnız doğrulanmış neşirden girilir; uydurulmaz.
- İlk pilot: Hanefî fakih ve usûlcüler.
- **Karar (kullanıcı, 2026-12-11): yerel indeks.** İndeks kullanıcının kendi nüshalarından (PDF),
  masaüstünde, yalnız onun bilgisayarında kurulur. Metin de indeks de dağıtılmaz, bu yüzden
  yeniden dağıtım izni gerekmez.
- Şahıs → cilt/sayfa eşleşmesi önce "doğrulanmadı" görünür; kullanıcı onaylayınca kesinleşir.
  Basılı sayfa, PDF okuyucusunun sayfa eşlemesinden (`src/core/pagemap.ts`) gelir (KI-097).

#### Yerel pilotun uygulanması (12 Aralık 2026)

Mevcut PDF metin işçisindeki FTS5 dizini kullanılır. Yeni bir kütüphane şeması,
dış servis veya katalog paketi gerekmez. Kullanıcı Vefeyât'tan kişiyi seçer.
Bu işlem KP'yi belirler. Başlık adayı şahsa otomatik bağlanmaz. Arayüze yalnız
seçilen nüshalardaki sınırlı pasajlar gelir. Dosya yolunu ana süreç belirler.

Adaylar oturumda kalır. Açık onayda PDF özeti, sayfa, başlık konumu, pasaj metni
ve sayfa eşlemesi tekrar denetlenir. Basılı sayfa eşlemesi yoksa alan boş başlar.
Araştırmacı elle doğrulayabilir. Fiş etiketi KP ile Tabakat'ı taşır. Kütüphanedeki
diğer fişler gibi bu kayıt da kullanıcı aktarımına, yedeklere ve eşitlemeye
girebilir. PDF dizini aktarılmaz. Pasaj kontrolü kaynak konumuyla sınırlıdır.

### 11. Masaüstü ve eklenti arasında karar ve ek aktarımı (öneri)

1. Masaüstü `records` tablosunda `person` ve `work` için zarfın UUIDv7'si ile sekiz
   karakterlik anahtarından ayrı olarak `data.id` içinde kanonik KP veya KE saklanır.
   Aynı kullanıcı iki kopyada aynı KP'yi bağımsız oluşturmuşsa UID'ler farklıdır.
   Kimlik çakışması durdurulur, ad benzerliğiyle veya son yazım tarihiyle birleştirilmez.
2. Eklenti `derkenar` sürüm 2'de kalır. Taşıyıcı mevcut tam yedeğin
   `extra.personDecisions` ve `extra.personAdditions` alanlarıdır. Masaüstünde de
   karar ve ekler katalogdan ve şahıs kayıtlarından ayrı bir katmanda, SQLite
   `meta` içinde tutulabilir. Şahıslar tablosu bu aktarımın önkoşulu değildir.
   `otorite:ayri-tablo` türetilmiş görünümdür, aktarılmaz. Liste yeniden
   hesaplandığında yerel tablodan ve kararlardan üretilir.
3. Önce iki tarafta yedek alınır. İçe aktarmada `parseDecisions`, `parseAdditions`,
   KP denetim hanesi, kaynak ve dış kimlik denetimleri uygulanır. Geçersiz veya
   sınırı aşan kayıtları atlayıp başarı bildirmek yerine kullanıcıya sayı ve gerekçe
   gösterilir. Eşleşmeyen KP korunur, bir adaşa uygulanmaz.
4. Kararın anahtarı sırasız KP çifti, ekin anahtarı (KP, ek anahtarı) olur.
   Aynı içerik ikinci kez yazılmaz. Karşıt karar, aynı anahtarda farklı içerik veya
   çelişen dış kimlik varsa iki değer gösterilip seçim beklenir. Eksik satır silme
   değildir. Geri alma için ortak taban ve açık silme işareti gerekecektir.
5. Dönüşte aynı iki alan kullanılır. Bugünkü geri yükleme dolu anahtarı değiştirmez.
   Dolu hedef için ayrı önizleme ve onay gerekir. Onaydan önce yazılmaz, onaydan
   sonra iki meta değeri tek işlemde yazılır. Yerel veri üçüncü tarafa gönderilmez.
   Bu öneri kendiliğinden eşitlemeyi etkinleştirmez.

### 12. KI-096 için sıkı dilim önerisi

Dilimleme anahtarı ve tembel yükleme §8'deki gibi kalır. Her dilim bağımsız
`{v:1,s:[…],p:[…]}` nesnesidir. `s` yalnız bu dilimde kullanılan kaynakları içerir.
Tür, başlık, kayıt ve eser anahtarı, cilt, sayfa, adres ve not dahil **tüm** alanlar
eşitse kaynak tekilleştirilir. `p` kayıtlarında örneğin `i` kimlik, `n` adlar,
`b` doğum, `d` ölüm, `x` dış kimliklerdir. İddia dizisi
`[değer,kaynakSıraları,kesinlik,köken,ret,not]` biçimindedir. Değer tarihse
özgün metin, iki takvim, aralık ve yaklaşık bilgisi korunur. Eksik ve boş alanlar
ayırt edilir. Tanınmayan sürüm, yinelenen kimlik ve geçersiz kaynak sırası
dilimi reddettirir. Yayından önce açılmış kayıtlarla özgünlerin alan alan eşitliği,
toplam ve en büyük dilim baytı, ilk arama ve çözme süreleri ölçülmelidir.
Bu aşamada yerleşik veri üretilmez, katalog değişikliği ayrıca onay gerektirir.

### 13. Aynı kimlik ve bağımsız zarflar

KP veya KE otoriteyi, UUIDv7 eşitleme zarfını belirtir. Birinden öteki hesaplanmaz.
İki SQLite deposu arasındaki turda farklı UID sahipleri, herhangi bir yazma veya anahtar
takma adı oluşturmadan önce denetlenir. Uzak eşitlemede merkez kendi kayıtlarını ve
istemcinin gönderdiği zarfları görür. İstemcide aktarılmamış kayıtlar için son sınır
istemcinin SQLite yazma denetimidir. Dağıtık işlem garantisi yoktur.

Aynı kimliğin farklı UID'leri güvenli duruşla sonuçlanır. Kullanıcıya kimlik bildirilir.
Karar penceresi yalnız aynı UID'nin düzenleme çakışmalarını çözer. Ayrı UID uzlaştırması
yapılmadan masaüstünde yeni şahıs oluşturma açılmamalıdır (KI-107).

## Sonuçlar

- Bütün Künye yüzeyleri (eklenti, masaüstü, Vefeyât) aynı kimliği ve aynı kuralları ortak
  çekirdekten kullanır.
- Belgelerdeki atıflar kütüphane kayıt anahtarlarıyla yazılmaya devam eder. Eser birleştirme bu
  anahtarlara dokunmaz, bu yüzden dipnotlar ve kaynakçalar değişmez.
- DİA maddesi adı değişirse türetilen kimlik değişir. Bu durumda eski kimlik yeni kayda
  yönlendirilir: katalog oturumu eski ve yeni madde adını bildirmelidir (KI-098).
- 60 bitlik rastgele kimlikte çakışma olasılığı bir milyon kayıtta yaklaşık 4×10⁻⁷'dir. Kayıt
  sırasında çakışma denetlenir.

## Değerlendirilen seçenekler

- **Yalnız UUIDv7:** kalıcıdır ama okunması ve elle yazılması zordur, denetim hanesi yoktur.
  Katalog kayıtları için bir kayıt defteri dağıtmayı gerektirir.
- **Dış kimliği (VIAF, Wikidata) birincil kimlik yapmak:** klasik şahısların ve eserlerin
  çoğunun dış kimliği yoktur; dış kayıtlar birleşip bölünebilir.
- **Merkezî kimlik sunucusu:** çevrimdışı çalışma ilkesine aykırıdır.
- **Ad benzerliğiyle otomatik birleştirme / öğrenen model:** yanlış teşhisin akademik bedeli
  yüksektir; temel işlevler belirlenimci olmalıdır (CLAUDE.md).
