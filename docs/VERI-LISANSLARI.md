# Veri kaynakları ve yeniden dağıtım izinleri

Bu belge, Künye'nin **herkese açık yayımladığı** verinin (GitHub Pages'teki yerleşik katalog,
Vefeyât katalogları) ve pencerenin **canlı sorguladığı** servislerin kullanım ve yeniden dağıtım
dayanağını kaydeder (KI-030, F-11). Ayrıntılı kaynak araştırması ve bağlantılar
`docs/BIBLIYOGRAFIK-KATALOG.md` "Kaynak araştırması" bölümündedir.

Kural (CLAUDE.md): lisansı belgelenmemiş veri "izinli" sayılmaz. Bu belgede "belgeli" yalnız
kaynağın kendi açıklamasıyla dayanağı depoda kayıtlı olanlar için yazılır. "Doğrulanmalı":
yaygın olarak bilinen ama bu depoda kaynağın kendi metniyle kaydedilmemiş durum. "Belgelenmemiş":
dayanak yok; yayımlamaya devam etmek **kullanıcının kararıdır**.

Kayıt sayıları 2026-12-09 tarihli `data/builtin/` dosyalarından sayıldı (bir kayıt birden çok
kaynakta bulunabilir).

## 1. Yeniden dağıtılan veri (herkese açık yayın)

### Kitap kataloğu (`data/builtin/kitap-*.jsonl.gz`, 208.941 kayıt)

| Kaynak | Kayıt | Dayanak | Durum |
| --- | ---: | --- | --- |
| K10plus/GVK (MARCXML, SRU) | 166.313 | Kaynak "açık üstveri" olarak yayımlıyor (BIBLIYOGRAFIK-KATALOG.md'deki bağlantı); lisans adı (CC0 olduğu biliniyor) depoda kaynağın metniyle kayıtlı değil | Doğrulanmalı |
| İSAM Kütüphanesi kataloğu | 21.892 | Toplu yeniden kullanım koşulu bulunamadı; BIBLIYOGRAFIK-KATALOG.md "otomatik arşivleme yetkisi ayrıca değerlendirilmeli" diyor | **Belgelenmemiş** |
| Yayınevlerinin katalog beslemeleri (`yayinevi`, Özgür) | 12.907 + 1.152 | Yayınevleri MARC/KBART dosyalarını kataloglara aktarım için yayımlıyor (bağlantılar BIBLIYOGRAFIK-KATALOG.md'de); bir eklentide yeniden dağıtım açıkça yazılı değil | Doğrulanmalı |
| Crossref | 5.698 | Crossref üstverisinin serbestçe yeniden kullanılabildiği biliniyor; kaynağın metni depoda kayıtlı değil | Doğrulanmalı |
| DNB | 3.169 | CC0 (kaynağın belgesi bağlantılı) | Belgeli |
| DergiPark (kitap) | 325 | Bkz. makale kataloğu | **Belgelenmemiş** |
| DOAB | 69 | CC0 (kaynağın SSS'si bağlantılı) | Belgeli |

### Dergi şablonları (`data/dergi-sablon/`, 62 dosya, 52 dergi)

| Kaynak | Dosya | Dayanak | Durum |
| --- | ---: | --- | --- |
| Dergilerin kendi sayfaları (DergiPark ve dergi siteleri; adresler `src/core/dergi*.ts` `url`) | 62 | Dergiler dosyayı yazarların kullanması için yayımlıyor; yeniden dağıtım için açık izin de yasak da yazılı değil (dosyalardaki CC BY-NC notları makaleler içindir). Belge özellikleri, yorumlar ve gömülü yazı tipleri çıkarıldı | **Belgelenmemiş**; kullanıcı kararı (2026-12-23). Dergi isterse dosya kaldırılır |

### Makale kataloğu (`data/builtin/makale-*.jsonl.gz`, 1.244.662 kayıt)

Kayıtların bağlantı alanındaki önekler sayıldı: DergiPark (p:, d:) ≈ 797.000, TR Dizin (t:)
258.897, İSAM (i:) 134.036, yayıncı bağlantısı (u:, Crossref kaydından) 54.873.

| Kaynak | Dayanak | Durum |
| --- | --- | --- |
| DergiPark | Makale üstverisinin toplu yeniden dağıtımı için yazılı koşul bulunamadı | **Belgelenmemiş** |
| TR Dizin (ULAKBİM) | Toplu yeniden dağıtım koşulu bulunamadı | **Belgelenmemiş** |
| İSAM makale veritabanı | Toplu yeniden dağıtım koşulu bulunamadı | **Belgelenmemiş** |
| Crossref (DOI doğrulaması, yayıncı bağlantısı) | Yukarıdaki gibi | Doğrulanmalı |

### Şamile ve OpenITI kataloğu (`data/catalog/catalog.json.gz`, 11.361 eser)

Sayım: 2026-12-23. Kitap adı (Arapça ve DİA transkripsiyonuyla), müellif, muhakkik, yayınevi, yer,
tarih, cilt ve kaynaktaki numara. Kitap metni dağıtılmaz. Müellif adlarının bir kısmı DİA biçimindedir;
bazı OpenITI kayıtlarının baskı bilgisi İSAM'dandır (kayıtta notlu) ve İSAM satırına da tabidir.
Kitap adları denetimi (W3.07) aynı veriden yalnız eser adını ve müellifi `istilah/eserler.json` olarak yayımlar.

| Kaynak | Kayıt | Dayanak | Durum |
| --- | ---: | --- | --- |
| el-Mektebetü'ş-Şâmile (shamela.ws) | 8.598 | Site kendini ücretsiz ve kâr amacı gütmeyen proje olarak tanıtıyor; künye verisinin yeniden dağıtımı için yazılı izin bulunamadı. Bulunan tek şart metni [MCP hizmetinin şartları](https://shamela.ws/page/terms) (19 Eylül 2026): kitap, baskı ve malzemenin hakları sahiplerinde kalır, şartlar yeniden kullanım hakkı vermez. Künye bu hizmeti kullanmaz; metnin kataloğa uygulanıp uygulanmadığı belirsiz (okundu: 2026-12-23) | **Belgelenmemiş** |
| OpenITI | 2.763 | [Sürüm deposunda](https://github.com/OpenITI/RELEASE) lisans yazılı değil; atıf için Zenodo kaydına (doi:10.5281/zenodo.3082463) yönlendiriyor. Zenodo'daki lisans okunamadı (erişim yok, 2026-12-23). CC BY-NC-SA 4.0 olduğu sanılıyor; öyleyse kaynak gösterme, ticarî olmayan kullanım ve aynı lisansla paylaşma şartları karşılanmalı | Doğrulanmalı |

### DİA madde listesi (`data/builtin/dia.rdf.gz` → `dia.json`)

Madde adı, müellif, cilt/sayfa ve DİA sayfasına bağlantı. Kullanıcı kuralı: DİA adları yerleşik
kataloğa girebilir. Madde metni dağıtılmaz. TDV'nin üstveri için yazılı yeniden dağıtım koşulu
depoda yok: **Belgelenmemiş** (kullanıcı kararıyla yayımlanıyor).

### Vefeyât katalogları (`vefeyat/data/`)

| Veri | Dayanak | Durum |
| --- | --- | --- |
| Wikidata alan katalogları (`wikidata/`) | Wikidata yapısal verisi CC0 | Doğrulanmalı (kaynağın metni depoda bağlantılı değil) |
| Istılah ad eşlemesi (`data/istilah/wikidata.json`, 653 terim) | Wikidata yapısal verisi CC0; alım tarihi ve sorgu dosyada | Doğrulanmalı (kaynağın metni depoda bağlantılı değil) |
| `catalog.csv` (DİA'dan şahıs adları ve vefat tarihleri) | Kullanıcı kuralı: DİA adları girebilir | Kullanıcı kararı |

## 2. Canlı sorgulanan servisler (veri yeniden dağıtılmaz)

Kullanıcının yazdığı DOI/ISBN/ad yalnız istendiğinde sorgulanır, sonuç kullanıcının kendi
kütüphanesine girer. Pencerenin bağlanabildiği adresler CSP ile bu listeyle sınırlıdır
(`scripts/csp.mjs`).

| Servis | Gönderilen | Not |
| --- | --- | --- |
| api.crossref.org, doi.org, data.crossref.org, api.datacite.org, data.datacite.org | DOI | |
| eutils.ncbi.nlm.nih.gov, export.arxiv.org | PubMed no, arXiv no | |
| sru.k10plus.de, services.dnb.de, openlibrary.org | ISBN | |
| www.googleapis.com | ISBN (anahtarla ya da anahtarsız) | Google Books şartları sonuçların saklanmasını sınırlar; sonuç yalnız kullanıcının kütüphanesine girer, Künye yayımlamaz |
| api.zotero.org, localhost:23119 | Kullanıcının kendi kütüphane kimliği ve anahtarı | Yalnız kullanıcı eşitleme yapınca |
| www.wikidata.org, query.wikidata.org | Vefeyât'ta aranan şahıs adı | KI-042: arayüzde belirtilmiyor |
| api.crossref.org, sru.k10plus.de | Atıf arama kutusundaki sözcükler (W3.02) | Yalnız "Çevrimiçi ara"ya basınca; düğmede yazılı. Sonuç yalnız kullanıcının kütüphanesine girer |

## 3. Karar bekleyenler (kullanıcı)

1. **Belgelenmemiş** satırlar (İSAM, DergiPark, TR Dizin, DİA ve Şamile üstverisi) için: kurumdan yazılı izin
   istemek, ya da bu kaynakları yayımlanan katalogdan çıkarıp yalnız canlı sorgu/bağlantı olarak
   kullanmak, ya da riski bilerek yayımlamaya devam etmek. Karar verilene kadar KI-030 açık kalır.
   **2026-12-09 kullanıcı kararı:** şimdilik veriler yayında kalır; karar daha sonra verilecek.
2. "Doğrulanmalı" satırlar için kaynağın lisans metni bu belgeye bağlantıyla eklenmeli
   (K10plus, Crossref, Wikidata, OpenITI, yayınevi beslemeleri).
3. Katalog verisi katalog oturumunun alanıdır (`CLAUDE.md` "Alanlar"); kaynak çıkarma ya da ekleme
   orada yapılır.
