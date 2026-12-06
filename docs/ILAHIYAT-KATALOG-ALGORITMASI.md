# Türkiye ilahiyat yayınlarının kataloglanması: yayınevleri ve algoritma

Hedef: Türkiye'de yayımlanmış bütün ilahiyat ve din bilimleri kitaplarının İSNAD'a uygun, kaynak kanıtlı künyesi. Bu belge, yayınevlerinin nasıl listelendiğini, hangilerinin açık kataloğu olduğunun nasıl belirlendiğini ve kataloğu olmayanların nasıl toplandığını anlatır. Kod: `src/catalog/publishers.ts`; çıktılar: `data/catalog/yayinevleri/`.

## 1. Yayınevlerini listeleme

`npm run catalog -- publishers --db work/katalog.sqlite --limit 150`

1. Katalogdaki ilahiyat baskıları seçilir (herhangi bir kaynağın kütüphane sınıflaması `isTheologyCode`: BK 11.*, RVK B*, LCC BL–BX, DDC/DNB/ISAM 2xx …) ya da yayınevi sitesinin kendi kategori başlığı ilahiyat alanını adlandırıyorsa (kullanıcı kararı, 5 Aralık 2026; liste `PUBLISHER_THEOLOGY`: "Din ve İlahiyat", "Tasavvuf", "İslam Klasikleri", "Kelam Klasikleri", "Çağdaş İslam Düşüncesi", "Studies on the Holy Quran" …). Kitap başına konu vermeyen iki yayınevi bütünüyle ilahiyat sayılır (kullanıcı kararı, 5 Aralık 2026; `THEOLOGY_HOUSES`): Ankara Okulu Yayınları (yalnız bu marka; Araştırma, Otto, Elis, TISs değil) ve KURAMER. Ücretli akademik basım yapan yayınevleri (Araştırma Yayınları, Hikmetevi ve türevleri, Fecr, Sonçağ vb.) her alandan kitap bastığı için yayınevi olarak ilahiyat sayılmaz; kitapları yalnız kitap başına kanıtla (kütüphane sınıflaması, site kategorisi) sayılır. Yayınevinin genel adı/dizisi ("Ankara Okulu Yayınları"), genel tarih ve çocuk kitabı başlıkları sayılmaz. Eser kanıtı (6 Aralık 2026): ilahiyat sınıflı bir baskıyla aynı esere (aynı başlık-yazar kimliği) bağlı sınıfsız baskılar da sayılır; `catalog stats` bunu `theologyDirect` ve `theologyByWork` olarak ayrı verir. ISAM hukuk sınıfı (kullanıcı kararları, 6 Aralık 2026): 3xx yer numaralı kitap başlığı İslam hukukunu adlandırıyorsa (`isam-islam-hukuku`) ya da numara İslam'a özgüyse (.297 eki veya 347.22; `isam-islam-sinif`) sayılır. DergiPark kitap tanıtımları (kullanıcı onayı, 6 Aralık 2026): ilahiyat dergilerinin (`THEOLOGY_JOURNALS`) OAI-PMH kayıtlarında başlığı künye olan tanıtımlar okunur; künye yalnız tanıtım başlığından alınır, tanıtım metni saklanmaz, istekler arası ≥2,5 sn ve robots.txt'in yasakladığı /search kullanılmaz. Tanıtılan kitap `dergipark-tanitim:<dergi>` kanıtıyla sayılır; tanıtımın yazarı, sayısı ve adresi `note` alanında kaynak olarak kalır.
2. Baskıların seçili yayınevi alanı kümelenir; yazım varyantları (`İFAV` kısaltması, "Yayınları", "A.Ş." vb.) `samePublisher` ile aynı yayınevine bağlanır.
3. Her yayınevinin ISBN blokları resmî ISBN aralık tablosundan (`data/catalog/isbn/RangeMessage.xml`, International ISBN Agency) kesin kayıt önekiyle çıkarılır; yalnız Türkiye grupları (978-605, 978-625, 978-975, 978-9944) sayılır. Tablo yoksa ilk dokuz hanesi aynı ISBN'lerin ortak öneki (en çok 11 hane) kullanılır. Bloğun görülen aralığındaki ISBN'lerin onda birinden fazlası başka yayınevine aitse blok *paylaşımlı* sayılır (ortak yayın, alt marka, katalog hatası).
4. Çıktı:
   - `ilahiyat.tsv`: yayınevi, ilahiyat baskısı, ISBN'li baskı, durum, blokta eksik numara, Crossref üyeliği, K10plus/DNB/ISAM kapsaması, ISBN blokları (`~` paylaşımlı), yazım varyantları.
   - `bloklar.json`: toplama ve yoklama için bloklar.
   - `crossref.json`: Crossref üye sorgusu önbelleği.

`isbn3` paketinin kurulumu otomatik izin denetimince reddedildi; aynı veri doğrudan resmî RangeMessage.xml'den alındı (`src/catalog/isbnranges.ts`).

## 2. Açık kataloğu olanları belirleme

Yayınevi siteleri ağ izin listesinde değil ve kural gereği kullanıcı onayı olmadan veri alınmıyor. Bu yüzden durum yalnız izinli açık kaynaklardaki kanıttan belirleniyor:

| Durum | Ölçüt | Yol |
|---|---|---|
| `crossref` | Crossref üyesi ve kitap türü DOI'si var | Crossref üye eserleri (CC0), `collect --source crossref` |
| `blok-dolu` | Görülen blok aralığındaki numaraların en az %80'i katalogda | Ek tarama gerekmez; yeni numaralar için dönemsel K10plus önek sorgusu |
| `onek-taramasi` | Blok aralığında büyük boşluk var | 3. bölümdeki algoritma |
| `blok-paylasimli` | Bloklar başka yayınevleriyle karışık | Yalnız K10plus önek sorgusu; tek tek yoklama yapılmaz |
| `isbn-yok` | Blok çıkarılacak kadar ISBN yok (eski basımlar, tek kitaplık yayınevleri) | ISAM toplaması; başlık/yazar araması |

Resmî aralıklarla sonuç (4 Aralık 2026, 3.826 yayınevi, 4.100 blok): `onek-taramasi` 616 yayınevi / 13.724 ilahiyat baskısı / ≈90 bin eksik numara; `blok-dolu` 1.399; `blok-paylasimli` 131; `isbn-yok` 1.680.

İlk sonuç (veriden çıkarılan bloklarla, 21.489 ilahiyat baskısı, 3.760 yayınevi):

| Durum | Yayınevi | İlahiyat baskısı | Blokta eksik numara (tüm konular) |
|---|---:|---:|---:|
| crossref | 0 | 0 | 0 |
| blok-dolu | 93 | 545 | 281 |
| onek-taramasi | 575 | 13.529 | 88.364 |
| blok-paylasimli | 205 | 2.263 | – |
| isbn-yok | 2.887 | 5.152 | – |

- **Crossref:** İlk 150 ilahiyat yayınevinin yalnız 3'ü üye (Diyanet İşleri Başkanlığı, İlahiyat, Dergâh) ve hiçbiri kitap DOI'si kaydetmiyor; yalnız dergi makalesi var.
- **DOAB:** Yalnız birkaç üniversite yayınevi açık erişim kitabı yayımlıyor.
- **Sonuç:** Büyük ilahiyat yayınevlerinin hiçbirinin açık, makinece okunur kitap kataloğu yok.

En çok ilahiyat baskısı olan yayınevleri (K10plus/ISAM sütunu: o kaynakta da bulunan baskı sayısı):

| Yayınevi | İlahiyat | ISBN'li | Durum | Blokta eksik | K10plus/ISAM |
|---|---:|---:|---|---:|---|
| Türkiye Diyanet Vakfı | 525 | 489 | onek-taramasi | 29 | 310/253 |
| Diyanet İşleri Başkanlığı | 436 | 333 | onek-taramasi | 289 | 176/287 |
| İz Yayıncılık | 337 | 294 | onek-taramasi | 1.447 | 103/254 |
| İnsan Yayınları | 328 | 286 | onek-taramasi | 1.210 | 126/218 |
| Ankara Okulu Yayınları | 319 | 305 | onek-taramasi | 330 | 62/273 |
| Fecr Yayınları | 308 | 278 | onek-taramasi | 568 | 46/265 |
| Ensar Neşriyat | 307 | 264 | onek-taramasi | 897 | 70/244 |
| İlahiyat | 218 | 211 | onek-taramasi | 962 | 7/214 |
| Rağbet Yayınları | 204 | 192 | onek-taramasi | 501 | 45/173 |
| Beyan Yayınları | 187 | 130 | onek-taramasi | 1.001 | 82/107 |
| M.Ü. İlahiyat Fakültesi Vakfı (İFAV) | 175 | 134 | blok-paylasimli | – | 45/134 |
| Dergâh Yayınları | 172 | 131 | onek-taramasi | 1.004 | 116/82 |

Tam liste: `data/catalog/yayinevleri/ilahiyat.tsv`.

## 3. Açık kataloğu olmayanlar için algoritma

Kaynaklar öncelik sırasıyla:

1. **ISAM Kütüphanesi (kullanıcı onaylı):** Türkiye'deki ilahiyat yayınlarının en geniş kataloğu. Din sınıfı liste sayfaları 300 sn arayla toplanıyor: Türkçe 26.860, sonra Osmanlıca, sonra genel sorgu. Blok çıkarılamayan eski ve küçük yayınevlerinin ana kaynağı budur.
2. **K10plus ISBN önek taraması (CC0):** K10plus SRU kesik ISBN aramasını kabul ediyor (`pica.isb=978605326*`). `harvest-prefixes`, `bloklar.json`'daki önekleri 25'erli `or` sorgularıyla toplar (`work/k10plus-onek-NNN.xml`). Kurulum betiği bu dosyaları `--only-tr` ile aktarır, eksikleri toplar. `bloklar.json` yeniden üretilirse eski `work/k10plus-onek-*.xml` dosyaları silinmeli (dosya numaraları sorgu sırasına bağlı).
3. **Blok boşluğu yoklaması (yalnız ipucu):**
   - **Aday ISBN'ler:** `probe-isbn`, paylaşımsız blokların adaylarını üretir. Önce görülen en büyük numaranın ardından gelen 20 numara (yeni kitaplar), sonra boşluklar yukarıdan aşağı; her aday ISBN-13 denetim hanesiyle tamamlanır.
   - **Yoklama:** Adaylar Open Library'de saniyede bir istekle yoklanır.
   - **Kayıtlar:** Bulunanlar `ipuclari.jsonl`'a, bulunamayanlar `yoklanan-yok.txt`'ye yazılır; aynı numara bir daha sorulmaz.
   - **Lisans:** Open Library kayıtları arşive alınmıyor, ipucu yalnız "bu ISBN var" demektir. Künye arşivlenebilir bir kaynaktan gelmelidir: önce K10plus/DNB'de ISBN ile, yoksa ISAM'da aranır, ya da kullanıcı onaylı yayınevi kaynağından alınır.
4. **Yayınevi siteleri (kullanıcı onaylı, 4 Aralık 2026):** Yalnız künye alanları alınır (başlık, ISBN, yazar/çevirmen/hazırlayan, baskı, yer, yıl, sayfa, dil); tanıtım metni, fiyat, kapak alınmaz. robots.txt'e uyulur, istekler arası en az 2 sn. `collect --source yayinevi --site HOST` (`src/catalog/sources/publisher.ts`):
   - WooCommerce Store API (`/wp-json/wc/store/v1/products`): Ankara Okulu (1.055), IRCICA (320, künye bildirimi ile).
   - Site haritası + ürün sayfası (JSON-LD Book/Product ve "Etiket: değer" bloğu, `<a class="writer">` yazar bağlantısı): Ketebe, Beyan (1.195 kitap).
   - Etiket ile JSON-LD ISBN'i ayrışırsa ikisi de kanıt olarak tutulur ve incelemeye düşer.
   - Ağdan erişilemeyen siteler: İz, İnsan, Fecr, Siyer, TDV Yayın, Yek, Rağbet. Dergâh ve Ensar'ın ürün site haritası bulunamadı; Nesil'in ürün sayfaları altbilgi metniyle karışıyor (etiket durdurma kuralları eklendi, toplama henüz başlamadı).
5. **Erişilemeyenler:** Milli Kütüphane (mkutup.gov.tr), Kültür Bakanlığı ISBN ajansı, yayin.diyanet.gov.tr ve archive.org ağdan engelli.

Ölçülen verim:

- **Open Library kapsaması:** ISAM'daki bilinen ilahiyat ISBN'lerinden rastgele 20'sinin 5'i Open Library'de var (≈%25). Yoklama bu yüzden ucuz ama sınırlı bir ipucu kanalı.
- **İlk yoklama:** Türkiye Diyanet Vakfı bloklarının ardından gelen 40 aday denendi, isabet yok (numaralar henüz verilmemiş olabilir).
- **K10plus önek sorgusu:** Mevcut Türkiye anlık görüntülerinin dışında kalan kayıtları getiriyor, ör. TDV 9789753892* bloğunda 71 kayıt; katalogda 59, bunların K10plus'tan gelen 50'si.

Ölçü: her kurulumda `catalog stats` içindeki `theology` sayısı ve `publishers` çıktısındaki blokta eksik numara toplamı.
