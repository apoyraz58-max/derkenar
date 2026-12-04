# Türkiye ilahiyat yayınlarının kataloglanması: yayınevleri ve algoritma

Hedef: Türkiye'de yayımlanmış bütün ilahiyat ve din bilimleri kitaplarının İSNAD'a uygun, kaynak kanıtlı künyesi. Bu belge, yayınevlerinin nasıl listelendiğini, hangilerinin açık kataloğu olduğunun nasıl belirlendiğini ve kataloğu olmayanların nasıl toplandığını anlatır. Kod: `src/catalog/publishers.ts`; çıktılar: `data/catalog/yayinevleri/`.

## 1. Yayınevlerini listeleme

`npm run catalog -- publishers --db work/katalog.sqlite --limit 150`

1. Katalogdaki ilahiyat baskıları seçilir (herhangi bir kaynağın kütüphane sınıflaması `isTheologyCode`: BK 11.*, RVK B*, LCC BL–BX, DDC/DNB/ISAM 2xx …).
2. Baskıların seçili yayınevi alanı kümelenir; yazım varyantları (`İFAV` kısaltması, "Yayınları", "A.Ş." vb.) `samePublisher` ile aynı yayınevine bağlanır.
3. Her yayınevinin ISBN blokları kendi ISBN'lerinden çıkarılır: ilk dokuz hanesi aynı ISBN'ler bir grup, grubun ortak öneki (en çok 11 hane) bloktur. Tek ISBN'den blok çıkarılmaz. Bloğun görülen aralığındaki ISBN'lerin onda birinden fazlası başka yayınevine aitse blok *paylaşımlı* sayılır (ortak yayın, alt marka, katalog hatası).
4. Çıktı:
   - `ilahiyat.tsv`: yayınevi, ilahiyat baskısı, ISBN'li baskı, durum, blokta eksik numara, Crossref üyeliği, K10plus/DNB/ISAM kapsaması, ISBN blokları (`~` paylaşımlı), yazım varyantları.
   - `bloklar.json`: toplama ve yoklama için bloklar.
   - `crossref.json`: Crossref üye sorgusu önbelleği.

Resmî ISBN aralık tablosu (RangeMessage) bu ortamdan alınamadığı için bloklar veriden çıkarılıyor. Tablo eklenirse çıkarım kesinleşir.

## 2. Açık kataloğu olanları belirleme

Yayınevi siteleri ağ izin listesinde değil ve kural gereği kullanıcı onayı olmadan veri alınmıyor. Bu yüzden durum yalnız izinli açık kaynaklardaki kanıttan belirleniyor:

| Durum | Ölçüt | Yol |
|---|---|---|
| `crossref` | Crossref üyesi ve kitap türü DOI'si var | Crossref üye eserleri (CC0), `collect --source crossref` |
| `blok-dolu` | Görülen blok aralığındaki numaraların en az %80'i katalogda | Ek tarama gerekmez; yeni numaralar için dönemsel K10plus önek sorgusu |
| `onek-taramasi` | Blok aralığında büyük boşluk var | 3. bölümdeki algoritma |
| `blok-paylasimli` | Bloklar başka yayınevleriyle karışık | Yalnız K10plus önek sorgusu; tek tek yoklama yapılmaz |
| `isbn-yok` | Blok çıkarılacak kadar ISBN yok (eski basımlar, tek kitaplık yayınevleri) | ISAM toplaması; başlık/yazar araması |

İlk sonuç (4 Aralık 2026, 21.489 ilahiyat baskısı, 3.760 yayınevi):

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
4. **Yayınevi kaynakları (kullanıcı onayı ve ağ izni gerekir):** Blokta en çok eksik numarası olan yayınevleri önceliklidir, ör. İz, İnsan, Dergâh, Beyan, Ensar, İlahiyat. Bunların katalog sayfaları ya da yayın listeleri için kullanıcı onayı ve ağ izin listesi gerekir.
5. **Erişilemeyenler:** Milli Kütüphane (mkutup.gov.tr), Kültür Bakanlığı ISBN ajansı, yayin.diyanet.gov.tr ve archive.org ağdan engelli.

Ölçülen verim:

- **Open Library kapsaması:** ISAM'daki bilinen ilahiyat ISBN'lerinden rastgele 20'sinin 5'i Open Library'de var (≈%25). Yoklama bu yüzden ucuz ama sınırlı bir ipucu kanalı.
- **İlk yoklama:** Türkiye Diyanet Vakfı bloklarının ardından gelen 40 aday denendi, isabet yok (numaralar henüz verilmemiş olabilir).
- **K10plus önek sorgusu:** Mevcut Türkiye anlık görüntülerinin dışında kalan kayıtları getiriyor, ör. TDV 9789753892* bloğunda 71 kayıt; katalogda 59, bunların K10plus'tan gelen 50'si.

Ölçü: her kurulumda `catalog stats` içindeki `theology` sayısı ve `publishers` çıktısındaki blokta eksik numara toplamı.
