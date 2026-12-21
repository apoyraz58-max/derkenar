# Çağdaş şahıslar için dış kaynaklar (11H.4 değerlendirmesi)

Tarih: 12 Aralık 2026. Durum: **ön değerlendirme. Lisans ve kullanım şartları bu oturumda kaynağından doğrulanamadı.**
Bu oturumun ağ politikası wikidata.org, oclc.org, orcid.org, isni.org, openalex.org, crossref.org,
cambridge.org ve brill.com'a erişime izin vermedi (DNS düzeyinde ret). Ret dolanılmadı.
Aşağıdaki lisans satırları önceki bilgiye dayanır. Herhangi bir pilot ya da veri aktarımından önce
belirtilen sayfalardan doğrulanmalıdır. Pilot yapılmadı, ağ isteği eklenmedi.

## İlkeler (değişmez)

- Belge metni, notlar, fişler, kütüphane ve kullanıcının kişisel bilgisi hiçbir servise gönderilmez.
  Sorgu yalnız kullanıcının yazdığı ad ya da kimliktir ve yalnız düğmeyle gönderilir.
- Kullanıcının e-postası "polite pool" gibi alanlara konmaz. Gerekirse genel bir istemci adı kullanılır.
- Çevrimdışı çalışma bozulmaz. Dış kaynak yalnız öneri getirir. Her öneri kaynak adresi ve alınma
  tarihiyle saklanır ve kullanıcı onayı olmadan kayda yazılmaz.
- Adaş ayrımı: dış kaynaktan gelen ad hiçbir zaman eşleştirme ya da birleştirme gerekçesi değildir.
  Yalnız aynı güçlü kimlik (ORCID, ISNI, VIAF, Wikidata) birleştirmeyi önerebilir (AC-11A-5).

## Kaynaklar

| Kaynak | Verdiği | Lisans (doğrulanmadı) | Doğrulanacak sayfa | Künye'deki durum | Değerlendirme |
| --- | --- | --- | --- | --- | --- |
| ORCID | Araştırmacının kendi beyan ettiği ad, diğer adlar, kurum, yayın | Genel veri dosyası CC0 olarak biliniyor; genel API'nin ayrı kullanım şartı var | info.orcid.org/public-data-file, info.orcid.org/public-api-terms-of-service | Kimlik biçimi ve sağlama hanesi çevrimdışı denetleniyor; yalnız orcid.org bağlantısı | En güvenilir kimlik; içerik kişinin beyanı. Pilot için ilk aday: kimliği girilen kaydın adlarını ve kurumunu göstermek |
| Wikidata | Çok dilli adlar (Arapça dahil), dış kimlik eşlemeleri | Yapısal veri CC0 olarak biliniyor; API için User-Agent politikası var | wikidata.org/wiki/Wikidata:Licensing, meta.wikimedia.org/wiki/User-Agent_policy | Katalog oturumu SPARQL kullanıyor; şahıs kaydında Q kimliği saklanıyor | Klasik şahıslarda Arapça ad için yararlı; kaynaksız etiketler "Wikidata etiketi, doğrulanmamış" sayılmalı |
| VIAF | Ulusal kütüphane yetke kayıtlarının birleşimi, ad biçimleri | ODC-By olarak biliniyor | oclc.org VIAF sayfası ve kullanım şartları | Kimlik biçimi ve bağlantı | Yetke adları için iyi; kümeler zaman zaman yanlış birleşir, tek başına birleştirme kanıtı sayılmamalı |
| ISNI | Ad kimliği, kurumlar | Açık API ve yeniden kullanım şartı belirsiz | isni.org | Kimlik biçimi, sağlama hanesi, bağlantı | Öncelik düşük |
| OpenAlex | Yazar, kurum, yayın listesi | CC0 olarak biliniyor; istek sınırı var | docs.openalex.org | Yok | Yazar ayrıştırması otomatik ve hatalı birleşebilir; yalnız ORCID'li yazarda öneri |
| Crossref | Yayın üstverisi, yazar adı, ORCID (varsa) | Üstveri "olgu" sayılıyor; kullanım nezaketi kuralları var | crossref.org REST API belgeleri | Kaynak içe aktarmada kullanılıyor | Şahıs otoritesi değil; yayın listesi doğrulaması için |
| Üniversite profilleri | Unvan, kurum, yayın | Her site ayrı; çoğunda yeniden dağıtım izni yok | — | Yok | Yalnız bağlantı olarak saklanmalı; içerik kopyalanmamalı |

## Önerilen sıradaki adım (onay gerekir)

1. Ağ politikasına yukarıdaki alan adları kullanıcı onayıyla eklenir ve lisans sayfaları okunup bu tablo doğrulanır.
2. ORCID pilotu: kullanıcı bir ORCID girer → düğmeyle genel kayıt okunur → adlar, diğer adlar ve
   kurumlar "ORCID, <tarih>, <adres>" kaynağıyla öneri olarak gösterilir → kullanıcı seçtiğini ekler.
3. Wikidata Arapça etiket önerisi aynı akışla. Etiket kaynak sayılmaz, "doğrulanmamış yazım" olarak eklenir.

## Yazım standartları

DİA (ż, ḍ yok), EI3 ("al-", "-ī l-" birleşmesi) ve IJMES kuralları depo talimatlarına (`CLAUDE.md`) ve `docs/adr/0006-sahis-eser-otoritesi.md`
mevcut uygulamaya dayanır. IJMES ve EI3 kılavuzları da bu oturumda kaynağından açılamadı.
Künye IJMES yazımını üretmez; yalnız kaynakta varsa "IJMES" standardıyla saklar ve gösterir.
