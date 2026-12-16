# ADR-0004 — Word ↔ masaüstü eşitleme ve geçiş

- **Statü:** Kabul edildi (2026-12-10, kullanıcı onayı). İlk öneri: 2026-12-10
- **İş paketi:** E3.02 (tasarım ve prototip), E3.05 (uygulama, onaydan sonra)
- **Kanıt:** `desktop/veri/esitleme.ts`, `desktop/veri/uzak-esitleme.ts`,
  `test/prototip/esitleme.test.ts` (18 test), `test/prototip/yerel-api.test.ts` "eşitleme" (3 test),
  `test/prototip/sqlite-depo.test.ts` (IndexedDB taklidi ↔ SQLite)

## Bağlam

Word eklentisinin kütüphanesi her Word ortamında (Windows'ta WebView2, Mac'te WKWebView, Word
Online'da tarayıcı) ayrı bir IndexedDB'dir. Masaüstü uygulaması eklendiğinde bu kopyalar ve
masaüstü veri tabanı aynı kayıtları tutacak. Şartlar:

- Masaüstü kapalı ya da kurulu değilken eklenti eksiksiz çalışır (bugünkü gibi).
- Word Online desteği korunur.
- Kayıt kaybolmaz; iki tarafta değişen aynı kayıt kullanıcıya sorulur.
- Belgelerdeki atıflar (8 karakterlik anahtar, `DERKENAR:` etiketleri) bozulmaz.

## Karar (önerilen)

### Kimlik

- Her kayda kalıcı **`uid` (UUIDv7)** verilir; hiç değişmez. Eşitleme yalnız `uid`'le eşleştirir.
- Bugünkü 8 karakterlik **`key`** korunur: belgeler, Zotero uyumu ve arayüz onu kullanır.
  Bağımsız iki kopyada aynı anahtar oluşursa (10.000 kayıtta ≈1/10⁴ olasılık), sonra oluşturulan
  kayıt (uid'i büyük olan) yeni anahtar alır, eski anahtar **takma ad** olarak kalır, kullanıcıya
  bildirilir (test: "aynı anahtarı taşırsa").
- Var olan kayıtlara uid, eşitleme ilk açıldığında **eklenti tarafında** bir kez verilir ve IndexedDB'ye
  yazılır. Masaüstüne ilk aktarım bu uid'leri taşır; böylece aynı kayıt iki kez oluşmaz.

### Birleştirme

- Karar saate değil, iki tarafın son anlaştığı hâle (**taban**) göre üç yönlü birleştirmeyle verilir.
  Saat yalnız bilgi amaçlıdır (cihaz saatleri yanlış olabilir).
- Birleştirme düzeyi: alan. `fields.*` tek tek; etiket, koleksiyon, ilişki **küme** (ekleme ve
  çıkarma ayrı ayrı); notlar ve ekler **anahtara göre**; yazarlar sıralı liste (bütün olarak).
- Aynı alan iki tarafta farklı değere getirildiyse **çakışma**: iki değer de çakışma kaydında
  saklanır, kayda belirlenimci bir geçici değer yazılır (iki tarafta aynı), kullanıcı seçer.
- Kopyaya özgü alanlar (`dirty`, `version`, `localEdit`: dış kütüphane eşitleme durumu)
  eşitlenmez.

### Silme

- Çöp kutusu (`deleted` alanı) sıradan bir alandır ve eşitlenir.
- Kalıcı silme **mezar taşı** bırakır (`data: null`). Öteki taraf kaydı tabandan beri
  değiştirmediyse silme geçerlidir; değiştirdiyse kayıt korunur ve "silme/düzenleme" çakışması
  sorulur.
- Mezar taşları, bilinen bütün eşler gördükten ve en az 90 gün geçtikten sonra temizlenir (test).
  Hiç geri gelmeyen eş temizliği engellememeli: eş zaman aşımı açık iş (KI-070).

### Düzen ve protokol

- **Yıldız düzeni:** masaüstü merkezdir; her Word kopyası bir uçtur. Uçlar birbiriyle doğrudan
  eşitlenmez. Masaüstü yoksa bugünkü düzen sürer (Word Online ile Word masaüstü arasında
  bugünkü çevrimiçi kütüphane eşitlemesi ya da dosya yedeği).
- **Tabanları yalnız merkez tutar.** İki tarafın tabanı tanım gereği aynıdır; eklentinin
  IndexedDB'si ikinci bir kütüphane kopyası taşımaz.
- Tur üç adımdır (`baslat`, `tamamla`, `onay`). Merkez tabanı ve imleçleri **ancak onayla**
  işler. Onay gelmezse sonraki tur aynı sonucu üretir: yarıda kalan tur veri kaybettirmez, çift
  kayıt üretmez (test: "onay gelmeden kesilen tur").
- Tur sırasında kullanıcı aynı kaydı yeniden değiştirdiyse merkezden gelen sürüm o kayda
  yazılmaz; tabanı eski kalır, sonraki turda birleştirilir.
- **Çevrimdışı değişiklik:** her yazım yerel sırayı artırır; tur, son onaydan sonraki
  değişiklikleri gönderir. Masaüstü haftalarca kapalı kalsa da birikmiş değişiklik tek turda
  geçer (test: 200 düzenleme, 20 silme, 50 yeni kayıt).
- **Şema sürümü:** zarf kendi mantıksal şemasını taşır. Daha yeni şemayla yazılmış bir kayıt
  gelirse eski sürüm eşitlemeyi durdurur, hiçbir şey yazmaz ve "uygulamayı güncelleyin" der
  (test). Tanınmayan alanlar birleştirmede korunur (ileri uyumluluk).
- **Aktarım yolları:** (1) yerel API (ADR-0005); (2) **dosya paketi**: aynı üç adım iki dosyayla
  taşınır (Word Online ve yerel API'ye ulaşamayan WebView'ler için yedek yol; prototipte
  yazılmadı, E3.05).

### Geçiş ve geri alma

Ayrıntılı plan: `docs/MASAUSTU-MIMARI.md` §7. Özet:

1. Eklenti şeması değişmez; uid'ler var olan kayıtların içine eklenir (IndexedDB `derkenar`,
   `DB_VERSION` artmaz, bugünkü geçiş öncesi kopya mekanizması korunur).
2. Masaüstüne ilk aktarım bir **kopyadır**; IndexedDB kaynağı silinmez. Eşitleme kapatılırsa
   eklenti olduğu gibi çalışır.
3. Her eşitlemeden önce masaüstünde zorunlu kopya; eklentide bugünkü tam yedek.

## Ek karar — periyodik eşitleme, eklentinin bağımsızlığı (2026-12-11, kullanıcı kararı)

Kullanıcı: "Eklentide hızdan taviz veremem." Eklenti bilgileri masaüstünden canlı almaz; masaüstü
kaydetse bile bilgiler eklentiye belli aralıklarla gelir; eklentinin kütüphanesi masaüstünde
görünür ve düzenlenebilir; eklentide ekleme sürer, nereye eklenirse eklensin iki tarafta da görünür.
Bu ek, yukarıdaki "Düzen ve protokol" bölümünü şöyle daraltır (birleştirme, silme ve kimlik
kuralları aynen geçerlidir):

- **Eklenti hiçbir işte masaüstünü beklemez.** Atıf ekleme, arama, belge güncelleme ve kaynakça
  her zaman eklentinin kendi IndexedDB'sinden çalışır. Ekleme ve düzenleme önce yerel olarak
  yazılır; eşitleme onları sonra taşır. "Canlı" (her değişiklikte anında) eşitleme yapılmaz.
- **Zamanlama:** ilk deneme pencere açıldıktan ≈30 sn sonra; sonra varsayılan 15 dakikada bir.
  Ayar: kapalı / 15 dk / 1 saat / yalnız elle. Masaüstüne ulaşılamazsa aralık katlanarak uzar
  (15 → 30 → 60 dk); kullanıcıya hata gösterilmez, ayarlarda "son eşitleme" yazar.
- **Yalnız boşta:** atıf ekleme, belge güncelleme ya da Word çağrısı sürerken tur başlamaz;
  başlamışsa parça arasında durur ve sırasını bekler (`requestIdleCallback` ya da eşdeğeri).
  Bağlantı denemesinin zaman aşımı 1,5 sn'dir ve hiçbir kullanıcı işini bekletmez.
- **Yalnız fark:** imleçle son turdan beri değişenler alınır ve gönderilir; eklentide 200 kayıtlık
  parçalar ayrı kısa IndexedDB işlemleriyle yazılır. İlk tur eklentinin bütün kütüphanesini
  masaüstüne aynı parçalarla taşır.
- **İki taraftan bağımsız eklenen aynı kaynak** (farklı uid): eşitleme DOI, ISBN ya da yazar +
  başlık + yıl ile olası mükerreri bulur ve kullanıcıya birleştirmeyi önerir; kendiliğinden
  birleştirmez.
- **Önkoşul:** eklenti ile masaüstü arasında kendiliğinden aktarım yalnız yerel API'yle (ADR-0005)
  mümkündür; Word'ün bu bağlantıya izin verdiği gerçek Word'de doğrulanmadıkça (KI-066) özellik
  kapalı kalır, aktarım dosya paketiyle elle yapılır.
- **Ölçüt:** eşitleme açıkken ve kapalıyken atıf ekleme ve belge güncelleme süreleri ölçülür;
  ölçülebilir fark varsa iş tamamlanmış sayılmaz (AC-E3.05-4…8).

## Ölçüm

`desktop/prototip/olcum/sonuc/veri-olcum.md` (IndexedDB taklidi → SQLite, süreç içi):

| Kütüphane | İlk eşitleme (hepsi) | 100 değişiklik | Değişiklik yokken |
| --- | --- | --- | --- |
| 10.000 | 0,98 sn | 26 ms | 0,5 ms |
| 50.000 | 4,9 sn | 48 ms | 2,6 ms |

HTTP aktarımı ve gerçek IndexedDB yazımı bu sürelere dahil değildir (KI-069).

## Sonuçlar

- Alan düzeyinde birleştirme çoğu eşzamanlı düzenlemeyi sormadan çözer; kalan çakışmalarda
  veri kaybolmaz.
- Merkez yoksa uçlar eşitlenmez: iki Word ortamı arasında masaüstü olmadan eşitleme bugünkü
  araçlarla sürer.
- Eklenti tarafında uygulama gerekir: IndexedDB bağdaştırıcısı (`SyncStore`), uid ataması,
  çakışma çözme arayüzü (E3.05).
