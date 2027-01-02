# Künye bibliyografik kataloğu

Türkiye’de yayımlanmış kitap baskılarını kapsayan katalog, Künye’nin Office.js eklentisinden bağımsız bir Node.js komutu ve yerel yönetim paneli olarak çalışır. Katalog işlemleri için Node.js 22.13 veya üstü gerekir. İSNAD 2 Dipnotlu çıktısı ve dosya alışverişi mevcut Künye çekirdeğini kullanır. [İSNAD 2. Edisyon, Kitap](https://www.isnadsistemi.org/guide/isnad2/isnad-dipnotlu/2-kitap/)

## Pilot

```sh
npm ci
mkdir -p work
npm run catalog -- pilot --db work/pilot.sqlite --vefeyat ../vefeyat/data/catalog.csv
npm run catalog -- serve --db work/pilot.sqlite
```

Panel aynı bilgisayarda `http://127.0.0.1:4179` adresinden açılır. Kaynak, alan eksikliği, doğrulama kodu, iş konumu ve inceleme adayları görülebilir. Baskı ayrıntısı özgün alanı, seçili değeri, kaynak bağlantısını ve varsa Vefeyât dayanağını gösterir. Bağlantı yerel ve salt okunurdur.

Vefeyât başka konumdaysa `--vefeyat` ile katalog yolunu verin. Pilotu Vefeyât eşleştirmesi olmadan çalıştırmak için seçeneği kaldırın. Katalog CSV’si bu depoya kopyalanmaz. Tamamlanmış bir pilotu farklı bir Vefeyât sürümüyle yeniden karşılaştırmak için yeni bir çalışma veritabanı kullanın.

Pilot 9 ham kayıttan 7 eser ve 8 baskı üretir. Vefeyât kataloğuyla çalıştırıldığında 5 seçili katkı kaydında ad eşleşmesi bulunur.

Pilot girdileri TTK ve ASBÜ’nün elle derlenen katalog alanları ile depodaki K10plus MARCXML örneğidir. TTK’nın 2018 ve 2020 künyelerinde aynı ISBN, sırasıyla altıncı ve yedinci baskılara aittir. ASBÜ kaydı 2018 baskısının sayfa sayısını tamamlar. İSNAD kılavuzundaki Piri Reis örneği biçim doğrulamasına aittir. Baskı numarası için pilotta kütüphane kataloğu esas alınır. [TTK 2018](https://kutuphane.ttk.gov.tr/details?id=591890) · [TTK 2020](https://kutuphane.ttk.gov.tr/details?id=774212) · [ASBÜ](https://katalogkktc.asbu.edu.tr/cgi-bin/koha/opac-detail.pl?biblionumber=9997) · [İSNAD 2.2](https://www.isnadsistemi.org/guide/isnad2/isnad-dipnotlu/2-kitap/2-2-kitap-tek-yazarli/)

## Kaynak araştırması

| Kaynak | Erişim ve arşivleme dayanağı | Uygulama |
| --- | --- | --- |
| K10plus/GVK | Açık üstveri ve SRU/MARCXML. Pilot adaptörü tek ISBN sorgusu ve sağlanan MARCXML anlık görüntüsünü destekler. | [Açık veri](https://swblod.bsz-bw.de/od/) · [SRU kullanımı](https://lab.sbb.berlin/bibliographische-daten-aus-dem-stabikat/) |
| Özgür Yayınları | Yayınevi, kataloglara aktarım için tek dosyada MARCXML yayımlıyor. | [Katalog aktarım koşulları ve dosya](https://www.ozguryayinlari.com/site/tr/libraries) |
| Haliç Yayınevi | Katalog aktarımına açık MARC21, ONIX ve KBART beslemeleri. MARC 264 yayın bilgisi taşır. Kaynak, 164 tam metin kitap bildiriyor. | [Katalog beslemeleri](https://halicyayinevi.com/metadata) |
| Directory of Open Access Books | Üstveri CC0. Resmî MARCXML dosyası ve OAI-PMH yayımlanıyor. Kapsam ağırlıkla hakemli açık erişim kitaplar. | [Üstveri ve indirme](https://www.doabooks.org/en/librarians/doab-metadata) · [CC0 açıklaması](https://www.doabooks.org/en/researchers/faq) |
| Türkiye Bibliyografyası ve Millî Kütüphane | Türkiye kapsamı için derleme temelli kaynak. Katalog sayısı tüm materyal türlerini kapsar. Toplu yeniden kullanım koşullarını ve makinece okunabilir teslim biçimini kurumla doğrulamak gerekir. | [Bibliyografyalar](https://www.millikutuphane.gov.tr/page/Bibliyografyalar) · [Katalog kapsamı](https://www.millikutuphane.gov.tr/page/Kitaplar) |
| TTK, ASBÜ ve İSAM katalogları | Tekil künye karşılaştırması için erişilebilir. TTK ve ASBÜ’den pilot amaçlı seçili olgular elle alındı. Otomatik arşivleme yetkisi ayrıca değerlendirilmeli. | [TTK veritabanları](https://ttk.gov.tr/veri-tabanlari-2-2/) · [ASBÜ kataloğu](https://katalogkktc.asbu.edu.tr/) · [İSAM katalogları](https://isamveri.org/tanitim.php) |
| DNB | Bibliyografik ve GND üstverisi CC0. SRU, OAI ve veri mağazası bulunuyor. Türkiye kapsamı örneklemle ölçülebilir. | [DNB üstveri erişimi](https://www.dnb.de/SharedDocs/Downloads/DE/Professionell/Metadatendienste/linkedDataZugriff.pdf?__blob=publicationFile&v=2) |
| Library of Congress | MDSConnect, kitapları içeren toplu MARC veri kümeleri yayımlıyor. Kitap dosyalarının kapsamı ve yeniden kullanım şartları veri kümesi bazında incelenmeli. | [MDSConnect](https://loc.gov/cds/products/marcDist.php) |
| Harvard Library | HOLLIS bibliyografik üstveri anlık görüntüleri. Kullanım koşulları seçilen veri kümesine göre değerlendirilir. | [Açık veri kümeleri](https://library.harvard.edu/services-tools/harvard-library-datasets) |
| Open Library | Düşük hacimli API ve toplu veri dökümleri. Internet Archive yeni bir hak ileri sürmüyor ve mevcut katkı haklarının saklı olabileceğini belirtiyor. Arşivleme kapalı. | [Lisans](https://openlibrary.org/developers/licensing) · [Dökümler](https://openlibrary.org/developers/dumps) |
| Google Books ve WorldCat | API erişimi üzerinden arşivleme açılmadan önce yetki ve yeniden kullanım koşulları incelenmeli. | [Google Books şartları](https://developers.google.com/books/terms) · [WorldCat Search API](https://www.oclc.org/developer/api/oclc-apis/worldcat-search-api.en.html) |

## Veri modeli ve kararlar

- SQLite’ta `raw_records` kaynaktan gelen MARCXML kaydını veya pilot JSONL satırını, `exchange_files` kullanıcının özgün aktarım dosyasını saklar. `claims`, kaynak değeri, normalleştirilmiş değer, kayıt kimliği, alan yolu ve ilişkilendirilebilir SHA-256 özetini taşır.
- `works` ve `editions` bir-çok ilişkilidir. Seçili baskı alanı, kimlik ve katkı kayıtları kanıt satırlarına bağlanır. Eser grubu oluşturulurken açık eser kimliği veya başlık ve yazar kullanılır. MARC tek biçim başlığı varsa gruplamada kullanılır.
- Yazar, mütercim, editör, muhakkik, nâşir, hazırlayan ve diğer katkılar rol ve sıra ile tutulur. Vefeyât eşleştirmesi, tek bir kişiyle uyuşan kısa veya tam adlarda yapılır. Özgün ad, DİA bağlantısı ve Vefeyât CSV özeti izlenebilir.
- ISBN-10 sağlama toplamı doğrulanıp ISBN-13 eşdeğerine çevrilir. Ortak ISBN veya DOI, çelişmeyen künye ile birlikte otomatik eşleştirme sağlayabilir. Baskı numarası, cilt veya taşıyıcı ayrımı ispatlanıyorsa ortak kimlikli baskılar ayrı tutulur. Kimliksiz benzerlik ve çelişkili kanıtlar panelde inceleme gerektirir; tek istisna aşağıdaki dar kimliksiz eşleştirmedir. Gözlenen ama seçilmeyen değerler kanıt olarak saklanır.
- Türkiye filtresi yayın ülkesine ve yayın yerine bakar. Yayın yeri ve ülkesi yazmayan kayıtta Türkiye ISBN grubu (978-975, 978-605, 978-625; ISBN-10 975, 605) kapsam kanıtı sayılır (kullanıcı kararı, 9 Aralık 2026); kayıttaki bütün geçerli ISBN’ler bu gruplarda olmalıdır. Yazılı yer her zaman önce gelir. KKTC yayınevleri aynı grubu kullandığından seyrek bir KKTC kaydı girebilir. Yayın dili tek başına kapsam kanıtı sayılmaz. Künye boşlukları yalnız kaynaklı iddialarla doldurulur. İSNAD’ın görüntüleme kısaltmaları künye alanlarına yazılmaz.
- İçe aktarma her 200 kayıtta veriyi ve iş konumunu aynı işlemde yazar. `--limit` ile durdurulan veya kesintiye uğrayan iş, aynı kaynak dosyası ve Vefeyât anlık görüntüsüyle devam eder. Gzip girdisi akıştan okunur, devamda önceki kayıtlar veri eklenmeden geçilir. Değişen kaynak kaydının yeni sürümü saklanır ve inceleme kuyruğuna alınır.

## İşletim

```sh
npm test
npm run typecheck
npm run build

npm run catalog -- show --db work/pilot.sqlite --id 1
npm run catalog -- cite --db work/pilot.sqlite --id 1 --first 22 --later 34
npm run catalog -- export --db work/pilot.sqlite --format zotero-rdf --file work/pilot.rdf
npm run catalog -- ingest --db work/dosya.sqlite --source exchange --file work/pilot.rdf
```

Desteklenen alışveriş biçimleri `csl-json`, `bibtex`, `ris` ve `zotero-rdf`. Zotero’da Dosya → İçe Aktar üzerinden RDF kullanılabilir. İSNAD’a özgü katkılar için RDF tercih edilir. BibTeX ve RIS biçimlerinin yerleşik alanları kapsamı sınırlar. Provenans için katalog veritabanı veya `show` çıktısı kullanılır. [Zotero veri biçimleri](https://www.zotero.org/support/dev/data_formats)

Açık kaynağın gerçek anlık görüntüsüyle ilk toplu deneme pilot veritabanından ayrı çalıştırılır. DOAB dosyası indirildikten sonra aynı dosyayı değiştirmeden kullanın. K10plus için de yerel MARCXML veya MARCXML.GZ sağlanabilir.

```sh
npm run catalog -- collect --source k10plus --isbn 9786054791712 --file work/k10plus.xml
npm run catalog -- collect --source doab --file work/doab.xml
npm run catalog -- ingest --db work/staging.sqlite --source doab --file work/doab.xml --vefeyat ../vefeyat/data/catalog.csv --limit 1000
npm run catalog -- stats --db work/staging.sqlite
```

Yerel yayınevi örneklemi için [Özgür Yayınları MARCXML dosyası](https://www.ozguryayinlari.com/site/libraryFiles/downloadPublic/15) doğrudan kullanılabilir.

```sh
npm run catalog -- collect --source ozgur --file work/ozgur.xml
npm run catalog -- ingest --db work/ozgur.sqlite --source ozgur --file work/ozgur.xml --vefeyat ../vefeyat/data/catalog.csv --limit 200
npm run catalog -- stats --db work/ozgur.sqlite
```

MARCXML bağlantısına erişilemiyorsa aynı yayınevinin [KBART başlık listesi](https://www.ozguryayinlari.com/site/tr/libraryFiles/downloadPublic/16) bir aday listesi sağlar. KBART satırları yayın ülkesini veya yerini taşımadığında kayıt, başka bir kaynaktaki bir baskıyla doğrulanana kadar inceleme kuyruğunda kalır. İlk yazar ve editör bilgisi kaynak alanı olarak korunur.

```sh
npm run catalog -- collect --source ozgur-kbart --file work/ozgur.tsv
npm run catalog -- ingest --db work/kbart.sqlite --source ozgur-kbart --file work/ozgur.tsv --limit 200
```

Yayın yeri kanıtı taşıyan MARC veya elle doğrulanmış künye eklendiğinde, bekleyen adaylar yeniden denetlenebilir. Özgür Yayınları için kaynak URL’si ve PDF sayfasıyla ilişkilendirilmiş seçili künye alanları `data/catalog/pilot/ozgur-kunye.jsonl` dosyasında yer alır.

```sh
npm run catalog -- ingest --db work/kbart.sqlite --source ozgur-kunye --file data/catalog/pilot/ozgur-kunye.jsonl
npm run catalog -- recheck --db work/kbart.sqlite --source ozgur-kbart
```

`recheck`, yalnız yayın kapsamı kanıtı eksik olan ham kayıtları tarar. Doğrulanmış tek bir baskıyla uyumlu kayıt mevcut künye ve özgün kanıtlar korunarak bağlanır. Farklı ISBN veya başlık gibi çelişkiler incelemede görünür. İşlem varsayılan olarak 1000 aday tarar. Daha büyük kuyruklarda çıktının `after` değerini bir sonraki çalıştırmada `--after` olarak kullanın. Yeni bir kanıt partisi geldiğinde tarama baştan çalıştırılabilir.

Yayınevinin kitap sayfası ve PDF künye başlığı gibi iki resmî kaynağı karşılaştırarak bir başlık varyantı doğrulandığında, paneldeki ham kayıt ve hedef baskı kimlikleriyle karar kaydedilebilir.

```sh
npm run catalog -- approve-title --db work/kbart.sqlite --raw-id HAM_KAYIT --id BASKI --reason "Başlık varyantının yayıncı kaynaklarındaki dayanağı"
```

Bu işlem yalnız aynı geçerli ISBN ve DOI tek bir hedef baskıyı birlikte gösterdiğinde çalışır. Yayın ve katkı alanlarında çelişki denetlenir. İki gözlem, seçili başlık ve karar gerekçesi baskı ayrıntılarında görünür.

### Özgür Yayınları MARCXML partisi (25 Kasım 2026)

Anlık görüntülerin kaynağı, tarihi, boyutu ve SHA-256 özeti `data/catalog/snapshots/2026-11-25.json` dosyasındadır. Önceki KBART veritabanı bulut ortamına taşınmadığı için aynı gün indirilen KBART dosyasıyla yeniden kuruldu. İlk 200 satır önceki sonucu aynen verdi: 70 eşleşme, 3 başlık çelişkisi ve 127 kapsam kanıtı bekleyen kayıt.

Ağ erişimi bir HTTPS vekil sunucusundan geçiyorsa Node.js 22’nin `fetch` işlevi vekili kendiliğinden kullanmaz. `collect` komutunu `NODE_USE_ENV_PROXY=1` ile çalıştırın.

```sh
NODE_USE_ENV_PROXY=1 npm run catalog -- collect --source ozgur --file work/ozgur.xml
NODE_USE_ENV_PROXY=1 npm run catalog -- collect --source ozgur-kbart --file work/ozgur.tsv
npm run catalog -- ingest --db work/kbart.sqlite --source ozgur-kbart --file work/ozgur.tsv --limit 200
npm run catalog -- ingest --db work/kbart.sqlite --source ozgur-kunye --file data/catalog/pilot/ozgur-kunye.jsonl
npm run catalog -- recheck --db work/kbart.sqlite --source ozgur-kbart
npm run catalog -- ingest --db work/kbart.sqlite --source ozgur --file work/ozgur.xml --limit 200
npm run catalog -- recheck --db work/kbart.sqlite --source ozgur-kbart
```

MARCXML’in 1173 kaydının hepsi 008/15–17’de `tu` ve 264’te Gaziantep taşır. İlk 200 MARC kaydı, KBART’taki ilk 200 satırla aynı kitaplardır. `recheck`, bekleyen 127 KBART kaydının tamamını MARC baskılarıyla ISBN ve DOI üzerinden eşleştirdi.

Başlık kararları KBART, MARC 245 ve PDF künyesi karşılaştırılarak verildi. Aynı kararlar bu sırayla yeniden kaydedilebilir. Ham kayıt kimlikleri yukarıdaki aktarım sırasına bağlıdır.

| Kitap | Ham kayıt → baskı | KBART ve MARC 245 | PDF künyesi |
| --- | --- | --- | --- |
| ozgur1447 | 2 → 11 (KBART), 275 → 11 (MARC) | Purchase Intentions | Purchase Intention |
| ozgur1287 | 143 → 36 (KBART), 416 → 36 (MARC) | iki nokta ve virgüllü alt başlık | noktalamasız |
| ozgur1279 | 150 → 37 (KBART), 423 → 37 (MARC) | Antioxidant Defense, and | Antioxidant Defence and |

Kitap 1447’de KBART `first_author` ve MARC 100 alanları “Bağçı”, PDF künyesi “Bağcı” yazar. Seçili katkı PDF künyesinde kalır, fark baskıda `contributor-conflict` olarak görünür. Kitap 1277 (ham kayıt 425) incelemede kalır. MARC 700 “Yaman, Bekir Sıddık Binboğa”, PDF künyesi “Yarman” yazar. MARC başlığı ise “Clinical Ai the Fidelity– Utility” biçiminde bozulmuştur. `approve-title` bu kaydı katkı çelişkisi nedeniyle reddeder. On altı kitapta PDF künyesi “Türkçe, İngilizce”, MARC 041 tek dil verir. Seçili değer PDF künyesindedir, MARC gözlemi kanıt olarak saklanır.

### DOAB deneme partisi

DOAB dışa aktarımında her kaydın leader alanı `"     naaaa"` yer tutucusudur ve 008/15–17 her kayıtta `sp`’dir. Adaptör DOAB için bu leader’ı kitap kaydı sayar ve 008 ülke kodunu kanıt olarak kullanmaz. Türkiye kapsamı yalnız 260/264 yayın yerinden kanıtlanır. 25 Kasım 2026 anlık görüntüsündeki 115.634 kaydın yaklaşık 221’i Türkiye yayın yeri veya Türk yayınevi taşır. Bunların çoğu Istanbul University Press’e aittir. DOAB bu nedenle Türkiye kapsamına küçük bir katkı sağlar. Türkiye dışı yayın yeri, ülke kanıtı olmadığından `scope-unknown` olarak incelemeye düşer.

Tam DOAB dosyasının ayrı veritabanına aktarımı tek yazma süreciyle 1 dk 54 sn sürdü ve 1,26 GB yer kapladı. Bu, ham kayıt başına yaklaşık 11 KB ve saniyede yaklaşık 1000 kayıt demektir. Aktarım 171 Türkiye baskısını kabul etti; en büyük pay 115 kayıtla Istanbul University Press’indir. 115.463 kayıt incelemede kaldı: 61.143’ü birden çok ISBN, 54.310’u kapsam kanıtı eksikliği, 789’u geçersiz ISBN ve 10’u başlık eksikliği nedeniyle. Aynı oranla bir milyon ham kayıt yaklaşık 16–17 dakika ve ham MARC saklandığı için yaklaşık 11 GB gerektirir. Türkiye kapsamı dar olan kaynaklar için `ingest --only-tr` ön süzgeci kullanılır. Süzgeç, kaydın kendi kanıtları Türkiye’yi göstermiyorsa (ülke kodu, yayın yeri veya ek yayın yerleri) kaydı hiç saklamaz. Süzülen kayıtlar da iş konumunu ilerletir. Bu nedenle kesintiden sonra aynı süzgeçle devam edilmelidir. DOAB süzgeçle birleşik kataloğa alındı. 115.634 kayıttan 209’u saklandı: 152 yeni baskı, 2 mevcut baskıya bağlanan kayıt ve 55 inceleme kaydı. İstanbul Üniversitesi Yayınevi kitapları kataloğa girince 1526 Crossref bölümü daha bu kitaplara bağlandı.

```sh
npm run catalog -- ingest --db work/katalog.sqlite --source doab --file work/doab.xml --only-tr
```

### K10plus Türkiye örneklemi

K10plus SRU’da `pica.lcd` dizini yayın ülkesi kodunu tutar. 25 Kasım 2026’da `pica.lcd=XB-TR and pica.mat=B` sorgusu 117.791 kitap kaydı döndürdü. Ülke kodu olmayan ama yayın yeri İstanbul, Ankara, İzmir, Konya veya Bursa olan ek 60.561 kayıt `pica.vlo` ile bulunabilir. `collect`, sorguyu 500 kayıtlık sayfalarla ve sayfalar arasında bir saniye bekleyerek tek MARCXML koleksiyonuna yazar. Dosya yalnız bütün sayfalar geldiğinde yerine konur.

```sh
NODE_USE_ENV_PROXY=1 npm run catalog -- collect --source k10plus --query "pica.lcd=XB-TR and pica.mat=B" --limit 1000 --file work/k10plus-tr-1000.xml
npm run catalog -- ingest --db work/k10plus.sqlite --source k10plus --file work/k10plus-tr-1000.xml --limit 200
```

İlk 1000 kaydın 973’ü Türkiye baskısı olarak kabul edildi. Sayfa sayısı %3,3, baskı numarası %31,9, ISBN %4 oranında eksiktir. İncelemede kalan 27 kaydın 21’i kapsam çelişkisidir. Bunlarda 044 alanı Türkiye’yi, yayın yeri ise Kazablanka, Şam, Kahire veya Lüneburg’u gösterir. Çoğu çok merkezli yayınevlerinin Arapça baskılarıdır.

Sorgunun tamamı (117.791 kayıt, 651 MB) yaklaşık 15 dakikada indirildi. Özgür veritabanının kopyasına (`work/katalog.sqlite`) 3 dakikada aktarıldı. 78 kayıt kitap olmadığı için atlandı (leader 06 `o`, `k` veya `i`). Sonuçta 113.792 benzersiz baskı ve 109.253 eser oluştu. Bunların 112.619’u yeni K10plus baskısıdır. 282 K10plus kaydı mevcut bir baskıya bağlandı. 4812 K10plus kaydı incelemede kaldı: 2549 kimlik çelişkisi, 887 birden çok ISBN, 767 olası mükerrer, 655 kapsam çelişkisi ve 18 başlık eksikliği. Kimlik çelişkilerinin başlıca nedenleri şunlardır: aynı ISBN’in sonraki baskılarda kullanılması, çok ciltli takımlarda ortak ISBN, yanlış atanmış ISBN ve ortak yayınlar. Birleşik veritabanında eksik alan oranları şöyledir: baskı numarası %56,8, sayfa sayısı %28,8, ISBN %38,2, yayınevi %5,6, yayın yeri %1,4 ve katkı %3,3. 103 geçersiz ISBN kaydedildi.

Ülke kodu Türkiye olmayan kayıtlar yayın yeri dizini (`pica.vlo`) ile alındı. Sorguda 41 şehir adı ve tarihî adlar (Konstantinopel, Constantinople, Stambul, Dersaadet, Kostantiniyye, Smyrna, Angora) yer alır. `pica.lcd=XB-TR` kayıtları dışarıda bırakılır. Tam sorgu `data/catalog/snapshots/2026-11-25.json` dosyasındadır. Sorgu 61.415 kayıt döndürdü (259 MB). 71 kayıt kitap olmadığı için atlandı.

Aynı iki sorgu e-kitaplar için de çalıştırıldı (`pica.mat=O`). Ülke koduyla 3617, yayın yeriyle 1409 kayıt geldi. Bunlar birleşik kataloğa 4332 yeni baskı ekledi.

Kapsam denetimi için katalog, Word eklentisinin yer adı biçimlendirmesinden ayrı bir `turkeyPlace` denetimi kullanır. Bu denetim şu yazımları tanır: tarihî ve yabancı dildeki adlar, “İstanbul [u.a.]” ve “Ankara ; Berlin” gibi çok yerli yazımlar, “Sarıyer/Istanbul” ve “Kadıköy-Istanbul” gibi semt ekleri, “Dersaadet [d.i. İstanbul]” gibi katalogcu açıklamaları. Seçili yer değeri ve İSNAD çıktısı değişmez. 008 ülke kodu Türkiye dışını gösterirken yayın yeri Türk şehri olan kayıtlar artık dışarıda sayılmaz, kapsam çelişkisi olarak incelemeye alınır. Van Nuys (Kaliforniya), Nea Smyrni (Atina) ve “Field Mus.” gibi eşleşmeler dışarıda kalır. Adaptör ilk 264$a değerini seçili yer olarak alır. Aynı yayın alanındaki diğer $a değerlerini ve tekrarlanan 264/260 alanlarını `otherPlaces` kanıtında saklar (yol `264$a[1…]`). Kapsam denetimi bu kanıta da bakar. “Berlin ; İstanbul” gibi ortak yayınlar, ülke kodu yoksa Türkiye baskısı sayılır. Ülke kodu Türkiye dışını gösteriyorsa kayıt kapsam çelişkisi olarak incelemeye alınır.

MARC adaptörü (K10plus, DNB, DOAB) 264$c/260$c tarihini İSNAD biçimine getirir (`marcDate`, 27 Aralık 2026). Yalnız ay adlarından ve tek bir yıldan oluşan tarih yıl olur: “Ekim 2026”, “3. März 2019”, “Haziran, Temmuz, Ağustos 2026”, “Eylül/September 2025”, “2024 Ocak”, “Ekım 2025” (Türkçe, İngilizce, Almanca, Fransızca ay adları). Telif yılı (“c2014”) yıl olur. Arada yalnız köşeli/yay ayraç, “=” ya da hicrî işareti (“h”, “h.”) bulunan iki yıl (“1430 h. [2009]”, “[1913] = 1331 h”, “1444 = 2022”, “1415 [1995]”) iki takvimde aynı yıl ise (±1) “1430/2009” (hicrî/milâdî) yazılır. Katalogcu “h” yazmış olsa da takvim dönüşümü uymayan çift (“[1925] = 1341 h”, rumî 1341) değişmez. Rumî/malî yıllar (“1340 [māl]”, “h.s̆”, “1339 m”), yaklaşık (“ca. 2018”, “2024?”), açık (“2026-”, “Ekim 2020-”), iki milâdî yıl (“1989 [1990]”, “2017 [erschienen] 2018”), tek başına hicrî yıl ve okunamayan yazımlar (“Hatiran 2025”) incelemede kalır. Ham değer kayıtta (`264$c`) durur. Ölçüm (mevcut yerleşik veri, eklentinin kütüphaneye alırken uyguladığı güvenli İSNAD düzeltmelerinden sonra): çekirdeğin “Tarih anlaşılamadı” dediği kitap 8.915 → 5.042. Yerleşik veri bir sonraki yeniden kurulumda üretilecek; eşleşmelere etkisi orada ölçülecek.

K10plus çok ciltli eserlerde cildin sorumluluk bildirimini 245$n$p içine yazar (“Medeni Hukuk. Cilt 5 Eşya Hukuku / Süleyman Yılmaz”). MARC adaptörü bu son bölümü başlıktan ayıklar (`titleWithoutStatement`, 28 Aralık 2026), ama yalnız son “ / ” sonrasındaki her sözcük kaydın kendi kişi katkıcılarının adlarından, rol sözcüklerinden (Editörler, Hazırlayan, Çeviren …) ve akademik unvanlardan (Prof., Dr., Doç. …) oluşuyorsa ve aralarında bir katkıcının soyadı geçiyorsa. Başlığın kendi eğik çizgileri (“Siyah / Beyaz Anılar”, “H. 1279-1280 / M. 1862-1863”), katkıcı listesinde olmayan birini anan bildirimler (“Çiğdem Boz” / katkıcı “Bozdağ”, “Resimleyen: Bernhard Förth”) ve katkıcısı olmayan kayıtlar (bildirim yazarın tek kaydı olabilir) değişmez. Ham 245 kayıtta durur; kanıt yolu “245$a$b$n$p (sorumluluk bildirimi ayıklandı)” olur. Mevcut yerleşik veride benzetim: “ / ” geçen 2.462 başlıktan 563'ü düzelir.

Birleşik katalog `scripts/catalog-rebuild.sh` ile anlık görüntülerden baştan kurulur. Betik eksik dosyaları indirir, Özgür başlık kararlarını aynı ham kayıt kimlikleriyle yeniden uygular ve yaklaşık 6 dakika sürer.

KKTC şehirleri (Lefkoşa, Gazimağusa, Girne vb.) İSNAD yer listesinde bulunur ve KKTC yayınevleri Türkiye ISBN ajansını kullanır. Ancak bu şehirler katalogun Türkiye kapsamına girmez. Ülke kodu Türkiye, yayın yeri KKTC olan kayıtlar kapsam çelişkisi olarak incelemeye alınır. Türkçe kitaplar için ayrıca `pica.spr=tur` sorgusu çalıştırıldı (önceki sorgulara girmeyen 28.052 kayıt). Bu kayıtlar `--only-tr` süzgeciyle alındı ve yalnız Türkiye kanıtı taşıyanlar saklandı.

Ülke kodu Türkiye olduğunda yayın yeri de denetlenir. Yer bilinen bir yurt dışı şehirse (Kahire, Bulak, Paris, Leipzig, Tahran, Selanik vb.) kayıt kapsam çelişkisi olarak incelemeye alınır. Tanınmayan diğer yerlerde ülke kodu esas kalır. Tanıma listesinde şunlar da vardır: İstanbul ve Ankara’nın Ermenice, Rumca, Arapça ve Batı dillerindeki yazımları (“Ist'anpowl”, “En Kōnstantinupolei”, “K. Polis”, “Qusṭanṭīnīyah”, “Carigrad”, “Stamboul”), yaygın yazım hataları ve il merkezi olmayan şehirler (Gebze, Antakya, Bodrum, Tarsus vb.). 27 Kasım 2026 kurulumunda bu değişiklikle 301 yurt dışı baskı incelemeye alındı, 67 kayıt kabul edildi.

Birleşik katalogda (`work/katalog.sqlite`, 1,48 GB) 164.775 benzersiz baskı ve 153.353 eser bulunur. 13.868 ham kayıt incelemededir: 6533 kimlik çelişkisi, 4265 olası mükerrer, 1217 kapsam çelişkisi, 1069 birden çok ISBN, 1024 kapsam kanıtı eksikliği ve 20 başlık eksikliği. Eksik alan oranları şöyledir: baskı numarası %62,4, ISBN %49,6, sayfa sayısı %28,2, dil %9,0, yayınevi %7,8, katkı %5,0 ve yayın yeri %1,0. 119 geçersiz ISBN kaydedildi.

### Crossref Türkiye üyeleri

Crossref üye kayıtlarında konumu Türkiye olan ve kitap düzeyinde DOI kaydettiren 86 yayınevi bulundu. Toplayıcı bu üyelerin `book`, `monograph`, `edited-book` ve `reference-book` türündeki kayıtlarını cursor sayfalamasıyla alır. Kayıtlardaki referans, özet ve lisans alanları atılır, yalnız künye alanları saklanır. Crossref’in eser listesi uç noktası `isbn-type`, `language` ve `edition-number` alanlarının seçilmesine izin vermez. Bu nedenle kayıtlar tam alınıp yerelde süzülür.

```sh
NODE_USE_ENV_PROXY=1 npm run catalog -- collect --source crossref --file work/crossref-tr.jsonl
npm run catalog -- ingest --db work/katalog.sqlite --source crossref --file work/crossref-tr.jsonl
npm run catalog -- recheck --db work/katalog.sqlite --source crossref --limit 10000
```

Üye konumu yalnız aday seçer, kapsam kanıtı sayılmaz. Kayıt `publisher-location` taşıyorsa bu alan yayın yeri kanıtıdır. 12.275 kaydın 4668’inde bu alan vardır, çoğunda değer “Ankara, Türkiye”dir. Basılı ve elektronik ISBN, KBART’ta olduğu gibi ayrı taşıyıcılara ayrılır. Ortak DOI eser düzeyi kanıt olarak tutulur. Yazar, editör ve mütercim rolleri `sequence` alanındaki sıraya göre saklanır.

25–26 Kasım 2026 anlık görüntüsü birleşik kataloğa 4532 yeni baskı ekledi. 1136 kayıt mevcut baskılara bağlandı. Crossref katkı kaydı 4612 baskıda kullanılır. 6942 kayıt incelemede kaldı. Bunların çoğu yayın yeri taşımaz ve mevcut bir baskıyla ISBN eşleşmesi yoktur. Aynı baskının farklı açılış sayfaları (yayınevi sayfası, DOI bağlantısı) artık alan çelişkisi sayılmaz.

Kitap bölümleri `parts` tablosunda tutulur ve baskı sayılmaz. Her bölüm için başlık, yazar, editör ve mütercim adları, sayfa aralığı, kitap başlığı, kitap ISBN’leri, bölüm DOI’si, ham kayıt ve SHA-256 özeti saklanır. Kitabın ISBN’leri tek bir baskıya ulaşıyorsa bölüm o baskıya bağlanır. Birden çok baskıya ulaşıyorsa bölüm bağlanmaz. Yeni baskılar eklendikten sonra `parts` komutu bağlanmamış bölümleri yeniden dener. Bölümler panelde baskı ayrıntısının altında sayfa sırasıyla görünür.

```sh
NODE_USE_ENV_PROXY=1 npm run catalog -- collect --source crossref --parts --file work/crossref-bolum.jsonl
npm run catalog -- parts --db work/katalog.sqlite --file work/crossref-bolum.jsonl
```

26 Kasım 2026 anlık görüntüsünde 50 yayınevinden 53.621 bölüm vardır. Bunların 28.128’i katalogdaki 1952 baskıya bağlandı. 434 bölüm kitap ISBN’i taşımaz.

### Yayınevi adı karşılaştırması

Eşleştirmede yayınevi adları ayrı bir anahtarla karşılaştırılır. Genel ekler (“Yayınları”, “Yayınevi”, “yay.”, “Kitabevi”, “Verlag”, “Ltd. Şti.”), harf farkları (“Ayrıntı”/“Ayrinti”) ve baş harf kısaltmaları (“YKY”/“Yapı Kredi Yayınları”) yok sayılır. Seçili yayınevi değeri değişmez. Baskı ifadesi tanımına “7. bas”, “1. bas.” ve “1. Auf” kısaltmaları eklendi. DNB ile K10plus arasındaki aynı ISBN’li kayıtların çoğu yalnız yayınevi yazımında ayrışıyordu. Değişiklikten sonra kimlik çelişkileri 7772’den 7326’ya indi. Yazım farkı yüzünden ayrı sayılan 150 baskı birleşti.

MARC 245$b alanındaki paralel başlıklar seçili başlığa yazılmaz. Bu başlıklar “= Futbol” ya da “alt başlık = paralel başlık” biçiminde gelir. `parallelTitle` kanıtı olarak saklanırlar. İSNAD da kitap adını paralel başlıksız yazar. Değişiklikten sonra kimlik çelişkileri 7326’dan 7274’e indi, 26 çift baskı birleşti ve eser sayısı 131 azaldı.

İSNAD yayın yeri olarak şehir adını yazar. “Cağaloğlu, İstanbul”, “Sarıyer/Istanbul”, “Kızılay - Ankara” gibi semt ve şehir yazımları “İstanbul” ve “Ankara” olarak seçilir. İlk parça Türkçeye özgü harf içermeli ya da bilinen semtler listesinde olmalıdır. Bu nedenle “Paris, Istanbul” ve “Konya - Ankara” gibi yazımlar olduğu gibi kalır. Özgün yazım kanıt olarak saklanır. Kural Word eklentisinin İSNAD yer biçimlendirmesiyle ortaktır. 26 Kasım 2026 kurulumunda 9201 baskının yeri bu yolla şehir adına indirildi. Kimlik çelişkileri 7204’ten 6754’e indi.

MARC 111/711 toplantı adları (kongre, sempozyum) yazar sayılmaz, `meetingName` kanıtı olarak saklanır. İSNAD bildiri kitaplarını başlık ve editörle yazar. 110 kurum yazarları ve 100/700 kişi adları değişmez.

### DNB Türkçe kitapları

DNB SRU servisinde yayın yeri ve yayın ülkesi dizini yoktur. `geo` dizini konu bölgesini gösterir, yayın yerini göstermez. Bu nedenle Türkçe kitaplar (`spr=tur and mat=books`, 10.197 kayıt) toplandı ve `--only-tr` süzgeciyle alındı. Servis sayfa başına en fazla 100 kayıt verir. Toplayıcı kayıtların `type` niteliğini kaldırarak K10plus ile aynı MARCXML biçiminde yazar. Kayıt bağlantısı `https://d-nb.info/<IDN>` biçimindedir.

```sh
NODE_USE_ENV_PROXY=1 npm run catalog -- collect --source dnb --query "spr=tur and mat=books" --file work/dnb-tur.xml
npm run catalog -- ingest --db work/katalog.sqlite --source dnb --file work/dnb-tur.xml --only-tr
```

26 Kasım 2026 anlık görüntüsünden 3006 yeni baskı geldi. 292 kayıt mevcut baskılara bağlandı, 1300 kayıt incelemede kaldı.

### OCLC destekli çift kayıt eşleştirmesi

K10plus kayıtlarının 035 alanındaki WorldCat (OCLC) numaraları `OCLC` kanıtı olarak saklanır. Bu numara tek başına kimlik sayılmaz ve ISBN gibi eşleştirme yapmaz. Başlık, yazar, yıl, baskı ve yayınevi zaten uyuşan adaylar arasında yalnız biri aynı OCLC numarasını taşıyorsa ISBN’siz kayıt o baskıya bağlanır. Karar `oclc-match` bilgi kaydıyla izlenir. OCLC numaraları farklı olan adaylar olası mükerrer olarak incelemede kalır. 26 Kasım 2026 kurulumunda 942 kayıt bu yolla bağlandı.

### Tek tuş hatalı ISBN ile eşleştirme

Denetim hanesi tutmayan ISBN geçersizdir ve kimlik sayılmaz. Başlık, yazar, yıl, baskı ve yayınevi uyuşan olası mükerrerler arasında yalnız birinin ISBN’i, kayıttaki geçersiz ISBN’den tek bir yazım kaymasıyla (bir rakam değişikliği, iki komşu rakamın yer değiştirmesi, bir eksik ya da fazla rakam) elde ediliyorsa kayıt o baskıya bağlanır (`isbn-typo-match`). Hata iki yanda da olabilir. ISBN değeri düzeltilmez, `invalid-isbn` uyarısı kalır. Birden çok aday ya da künye farkı varsa kayıt incelemede kalır. 11 Aralık 2026 kurulumunda 71 kayıt (ISAM 61) bu yolla bağlandı.

Katalogcuların “bilinmiyor” işaretleri yayınevi veya yer kanıtı sayılmaz. Örnekler: “Verlag nicht ermittelbar”, “Erscheinungsort nicht ermittelbar”, “[s.n.]”, “publisher not identified”, “y.y.”. Bu işaretler seçili değerden çıkarılır (“Adana [s.n.]” → “Adana”), özgün yazım ham kayıtta kalır. Yıl karşılaştırmasında tek yıl içeren yazımlar aynı yıl sayılır: “(1976)”, “1976?”, “2024-”, “Aralık 2023”. Bu kural seçili değeri değiştirmez. İki yıl içeren hicrî/milâdî veya aralık yazımları olduğu gibi karşılaştırılır. Bu değişiklikle daha önce yalnız yazım farkı yüzünden ayrı baskı sayılan 144 kayıt ya mevcut baskıya bağlandı ya da olası mükerrer olarak incelemeye alındı.

### Ortak kimlikli kayıtlarda yazım farkları (16–17 Aralık 2026)

Aynı ISBN/DOI'yi taşıyan iki kayıt, yazar, yayınevi, yer, yıl, baskı ve cilt uyuştuğu hâlde yalnız yazım yüzünden
incelemede kalmasın diye üç dar kural uygulanır. Hepsi yalnız ortak kimlik varken çalışır:

- **Cilt yeri** (`sameVolumeTitle`): bir kaynak düz sayısal cildi ayrı alanda, öbürü başlığın sonunda yazar
  ("Sefine-i Evliya", cilt 2 / "Sefîne-i Evliyâ. 2"). Farklı cilt numarası çakışma kalır.
- **Yazar adı** (`sameAuthorNames`): kişi sayısı ve sırası aynı; ad yalnız aile adının başa alınmasıyla, "el",
  "b./bin/ibn" ya da "Dr./Prof." unvanıyla ayrılır. Kısaltılmış ilk ad ve transkripsiyon farkı incelemede kalır.
- **Başlık yazımı** (`sameTitleSpelling`): ana başlık ile alt başlık yer değiştirmiş (aynı sözcükler, en az üç) ya da
  en az 12 harflik anahtarda tek harflik yazım hatası. Sayıya ya da Roma rakamına dokunan fark kabul edilmez.
  Bu eşleşmelerde başlık farkı `title-spelling` (bilgi) notu olarak görünür, baskıyı yerleşik katalogdan alıkoymaz.

Baskıya bağlanan kaydın katkı listesi (yazar dışındaki roller dâhil) seçili listeden farklıysa iki bilgi notu vardır
(kullanıcı kararları, 20–21 Aralık 2026). `contributor-spelling`: aynı kişiler aynı sırada, yalnız aksan, harf kodlaması
(ǧ/ğ, â/a, ş/s), alan bölünüşü ya da ad sırasıyla ayrılır. `contributor-subset`: bir liste ötekinin kişilerinin bir
kısmını yazar; daha dolu liste seçili kalır ya da seçilir, kaynak önceliği bunu değiştirmez. Başka bir harf ya da başka
bir kişi `contributor-conflict` olarak kalır ve baskıyı ihtilaflı işaretler.

### Kimliksiz çiftlerin dar eşleştirmesi (kullanıcı kararı, 19 Aralık 2026)

Ortak ISBN/DOI'si olmayan bir kayıt, başlığı, yazarları, yayınevi, baskısı ve tarihi uyuşan **tek** bir adaya, ayrıca
yayın yılı, yayın yeri ve sayfa sayısı iki tarafta da yazılı ve birebir aynıysa bağlanır; `unidentified-match` bilgi notu
düşülür. Yeri ya da sayfa sayısı eksik ya da farklı olanlar, birden çok adayı olanlar ve 50'den fazla aynı başlıklı baskı
bulunanlar incelemede kalır. Kural ölçüldüğünde (19 Aralık) bu ölçütü karşılayan 2.229 kayıt vardı (ISAM 897, K10plus 1.314).

Sayfa sayısı küçük farkla ayrılıyorsa (kullanıcı kararı, 23 Aralık 2026) aynı koşullara ek olarak yayınevi iki tarafta da
yazılı ve aynı, cilt aynı, fark en çok %2 **ve** en çok 5 sayfa olmalıdır ("233" / "234"); `unidentified-page-match` bilgi
notu iki sayıyı gösterir, iki gözlem de kanıt olarak kalır. Ölçümde (23 Aralık) 127 kayıt bu ölçütü karşılıyordu.

### Kapsam ölçümü (26 Kasım 2026)

K10plus’ta Türkiye ISBN grubundaki (978-975, 978-605, 978-625, 975) kitap kayıtlarından ülke, şehir ve dil sorgularına girmeyen yalnız 647 kayıt kaldı. K10plus’taki Türkiye kapsamı bu sorgularla büyük ölçüde taranmış durumdadır. Birleşik katalogdaki baskıların yayın yılına göre dağılımı şöyledir:

| Dönem | Baskı |
| --- | --- |
| 1900 öncesi | 6977 |
| 1900–1927 | 5297 |
| 1928–1929 | 802 |
| 1930’lar | 3807 |
| 1940’lar | 4031 |
| 1950’ler | 4752 |
| 1960’lar | 7537 |
| 1970’ler | 10.140 |
| 1980’ler | 14.914 |
| 1990’lar | 21.114 |
| 2000’ler | 28.026 |
| 2010’lar | 37.954 |
| 2020’ler | 23.757 |
| Yılı ayrıştırılamayan | 7270 |

Açık yabancı kataloglar eski ve akademik yayınlarda güçlüdür. Güncel Türk yayıncılığında zayıftırlar. Bir milyon hedefinin asıl boşluğu güncel ticari kitaplardır. Bu boşluk ancak Millî Kütüphane, ISBN Türkiye veya yayınevi beslemeleriyle kapanabilir. Bu kaynaklar kurum izni ya da kullanıcının alan adı onayını gerektirir.

Bir milyon benzersiz baskı için kapsama ve çakışma oranları kaynak bazında ölçülmeli. Pilotun temsil alanı dar olduğundan, toplu içe alımda ISBN’siz eserler, aynı ISBN’li yeniden basımlar, farklı taşıyıcılar ve çok ciltli takımlardan bağımsız doğrulama örneği çıkarılmalı. Büyük aktarım için tek yazma süreci ve anahtar tabanlı sayfalama kullanılır. Bir milyon baskı için süre ve depolama kapasitesi ölçümü ayrı bir yük testi gerektirir.

### ISAM raf numarasıyla ilahiyat kanıtı

ISAM'ın 2xx (Din) rafı ilahiyat kanıtıdır. Din bilimleri ilahiyatın altında sayılır (kullanıcı kararları 6 ve 12 Aralık 2026), bu yüzden 2xx dışındaki şu numaralar da kanıttır (`isam-islam-sinif`): 3xx'te `.297` ekli numaralar (320.297 İslam siyaseti, 332.8297 İslami bankacılık…), 347.22 (fıkıh), 181.2 (İslam felsefesi) ve 377.8 ile alt numaraları (din eğitimi; 377.8956 Türkiye). 3xx kartı ayrıca başlığı İslam hukukunu adlandırıyorsa sayılır (`isam-islam-hukuku`). Genel felsefe (160, 170, 182…), genel eğitim (377.6) ve 347.21 gibi numaralar sayılmaz.
