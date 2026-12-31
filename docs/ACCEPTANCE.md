# Kabul kriterleri

Her kriterin kimliği `AC-<iş paketi>-<sıra>` biçimindedir. Bir iş paketi, zorunlu (Z) kriterlerinin
hepsi karşılanıp kanıtı `docs/PROGRESS.md`'ye yazılmadan "Tamamlandı" olamaz. Kanıt: dosya, test
adı ve sonucu, ölçüm satırı (`docs/BENCHMARKS.md`) ya da commit kimliği. Kriterler iş paketi
başlarken ayrıntılandırılır; başladıktan sonra gevşetilmez, değişirse gerekçesiyle yazılır.

## Vefeyât seçim okuma

- AC-VF-1. Word aralığı boş döndüğünde düz metinle seçili “Zerkeşî” aranır. İki aday arasında otomatik tarih yazılmaz.
- AC-VF-2. İki yöntem de boşsa elle yeniden okuma ve katalog araması kullanılabilir. Seçim doğrulanmadan belgeye yazılmaz.
- AC-VF-3. Geciken eski bir okuma yeni seçimi silmez. Normal ad seçiminde ek Word çağrısı yapılmaz.

- AC-VF-4. Tarih eklendikten sonra Word yeni bir ad seçildiğini bildirmese bile açık Seçili ad paneli yeni şahsa geçer. Belgeye kendiliğinden ikinci tarih eklenmez.
- AC-VF-5. Sekme gizliyken, denetim veya yazma sırasında yedek okuma yapılmaz. Ad değişmemişse aday seçimi korunur.
- AC-VF-6. Ölçüm açıkken Word son eşitlemeden seçim nesnesini ve denetim kimliğini kayıpsız döndürür. Hatalar aynen iletilir. Ek Word çağrısı olmadan doğrulanmış ada bir tarih yazılır.

## Tek kayıttan sözlük atıfları

- AC-SOZ-1. Sözlük adı yeterlidir. Madde adı, cilt ve sayfa her atıfta değiştirilebilir. Kayıtlı madde adı varsa kutuya önerilir.
- AC-SOZ-2. İSNAD dipnotunda ilk kullanım tam, farklı maddeye geçilse bile sonraki kullanım yazar, “madde”, cilt/sayfa biçimindedir. Kaynakçada sözlük bir kez yer alır.
- AC-SOZ-3. Önceki atıflar ve kütüphane kaydı değişmez. Kitap olarak kaydedilen sözlükte de sözlük biçimi seçilebilir.
- AC-SOZ-4. Kitap kayıtlarında Lisânü’l-Arab (Arap harfleri dâhil) ve Fıkıh ve Hukuk Terimleri Sözlüğü otomatik tanınır. Boş maddeyle ekleme engellenir. Elle seçilen biçim, inceleme kitapları ve maddesiz eski atıflar korunur.
- AC-SOZ-5. Yerleşik 1687 numaralı Lisânü’l-ʿArab (1414/1993) ilk eklemede ve kütüphaneden yeniden seçildiğinde Madde adı kutusunu gösterir.
- AC-SOZ-6. İbn Fâris (21710, 1392/1972), Arap harfli ve çevriyazılı dil ve terim sözlükleri ile çok dilli başlıklar tanınır. Hadis muʿcemleri ve sözlük incelemeleri olağan kitap kalır.
- AC-SOZ-7. Tanınmayan bir kitapta kullanıcı sepetten madde alanını açıp kapatabilir. Seçim kütüphaneyi değiştirmez. Madde zorunludur ve kaydedilen madde tekrar düzenlenebilir.
- AC-SOZ-8. Şâmile kategorisi mevcutsa sözlük bölümleri olumlu kanıttır. Salt dil, hadis ve biyografi bölümleri yeterli sayılmaz. Bölümsüz kayıtlarda özgün başlık da değerlendirilir.

## Katalogda müellif adı (DİA tam adı)

- AC-AD-1. Şamile kataloğundan eklenen eserde müellif DİA tam adıyla yazılır: meşhur ad (DİA kısa adı) soyadı, tam adın meşhur ada kadar olan kısmı addır. İlk dipnotta tam ad ve sonda meşhur ad ("Ebü’l-Hüseyn Ahmed b. Fâris … el-Hemedânî İbn Fâris"), sonraki dipnotta meşhur ad ("İbn Fâris"), kaynakçada "İbn Fâris, Ebü’l-Hüseyn Ahmed …" (İSNAD kılavuzu: "Muhammed b. Mükerrem İbn Manzûr").
- AC-AD-2. "İbn …" ile başlayan meşhur ad bütün kalır ("İbn Hacer el-Askalânî", "İbn Kayyim el-Cevziyye"); meşhur addaki nisbe adda ikinci kez yazılmaz. Tam adda meşhur addan sonra gelen nisbeler ("et-Tûsî") ve DİA'nın parantez içindeki ikinci künyesi yazılmaz. Tam adı olmayan ya da tam adı meşhur adla başlayan şahıs ("Ebû Hanîfe") eskisi gibi kalır.
- AC-AD-3. Katalog satırındaki Düzenle kaydı kütüphaneye ekler ve düzenleyicide açar; ad elle kısaltılabilir, atıf kayıttaki adı yazar. Daha önce kütüphaneye eklenmiş kayıtlar değişmez.

## Teslim öncesi temizle (Künye içinde)

- AC-TES-1. Künye içinde Vefeyât'ın Teslim öncesi temizle'si (iki tıklamayla onaylı) Vefeyât'ın tarih denetimlerini ve ayarlarını kaldırdıktan sonra Künye'nin atıflarını ve kaynakçasını düz metne çevirir; görünen metin değişmez, otomatik güncelleme kapanır, Belge sekmesindeki seçime göre Künye verisi belgeden kalkar (Düz metne çevir'in aynısı). İleti ikisini birlikte söyler. Künye kısmı başarısız olursa ileti uyarır ve Düz metne çevir'i önerir. Tek başına Vefeyât eskisi gibidir.

## Bitişik atıflar

| Kimlik | Z | Kriter |
| --- | --- | --- |
| AC-ATIF-1 | Z | İmleç bir Künye atfının veya tek atıflı dipnot ya da sonnot numarasının hemen arkasındaysa yeni kaynak aynı gruba girer. İSNAD ayıracı tek noktalı virgüldür. Önceki cilt ve sayfa korunur. |
| AC-ATIF-2 | Z | Açıklama, paragraf sınırı, seçili metin ve belirsiz notta otomatik birleştirme yapılmaz. Denetim yalnız eklemede çalışır. |
| AC-ATIF-3 | Z | İmleç mevcut Künye atfının içindeyken önce veya sonra seçilen yeni kaynak aynı grubun sonuna eklenir. Eski sayfalar korunur, ikinci not açılmaz. |
| AC-ATIF-4 | Z | Önceki kaynak aynı cilt ve sayfayla sepette de varsa iki kaynak tek alanda birer kez yazılır. Farklı konum ve madde adları korunur. Art arda iki ekleme komutu aynı işlemi çoğaltmaz. |
| AC-ATIF-5 | Z | Önizleme ve ekleme aynı sepet tekrarlarını ayıklar. Önizleme yalnız sepetteki eserleri biçimlendirir, belgedeki cilt ve madde bilgisini gözetir ve asıl belge biçimlendirmesini değiştirmez. |
| AC-ATIF-6 | Z | Silme, taşıma ve geri alma sonrası Word doğru metni geri getirdiyse alan yeniden yazılmaz ve elle değiştirilmiş sayılmaz. Gerçek elle değişiklik korunur. |
| AC-ATIF-7 | Z | Word yazmayı reddederse sıra ve biçim önbelleği ilerlemez. Aynı kimlikte birden çok alan varken silme reddedilir. Dipnot açıklamaları korunur. |
| AC-ATIF-8 | Z | Son atıf silinince kaynakçada yalnız ayrıca eklenen eserler kalır. Geri alındığında kaynak ve sayfa bilgisi geri gelir. |
| AC-ATIF-9 | Z | Belge denetimi güncel alanları salt okunur tarar. Silinenler sayılmaz. Bağlantı kopukluğu, bekleyen güncelleme ve kaynakçadan dışlanan eserler ayırt edilir. |
| AC-ATIF-10 | Z | Eksik sözlük maddesi ve ters sayfa aralığı bildirilir. Aynı sayfadaki farklı maddeler tekrar sayılmaz. Bulgular süzülebilir, atfa gidilebilir ve rapora kopyalanabilir. |
| AC-ATIF-11 | Z | Boş arama son kullanılan iki etkin eseri, sık kullanılanları, belgedeki diğer eserleri ve yeni kayıtları tekrarsız gösterir. Tek alanda bir eser bir kez sayılır. |
| AC-ATIF-12 | Z | Son kullanım başarılı işlemden sonra oturum içinde tutulur. Silinen alanlar güncellemede düşer. Hızlı yazım, klavye ve metin arama sırası korunur. Öneriler Word çağrısı yapmaz. |
| AC-ATIF-13 | Z | Belge sekmesinde istek üzerine okunan harita, etkin atıfları eser anahtarına göre gruplar. Aynı alandaki farklı yerler birlikte görünür. Dipnot, sonnot ve metin konumu ayrılır. |
| AC-ATIF-14 | Z | Yazar, eser ve atıf yeri aranır. Konuma geçişte kayıp veya yinelenen kimlik seçilmez. Arama, liste genişletme ve kopyalama Word’e yazmaz. |
| AC-ATIF-17 | Z | Başka programın alanlarını dönüştürme açık belgeyi veya kütüphaneyi değiştirmez. Önce ve sonra karşılaştırılır. Yalnız ayrı DOCX indirilir. Vazgeçince bağlantı kaldırılır. |
| AC-ATIF-18 | Z | Tek eksik eser, elle yazılmış girdisi olan kaynakça (atıfsız eklenen ve çıkarılan eserler: AC-W1.10-5), değişmiş alan, korunmuş belge veya belirsiz yapı kopyayı engeller. İndirilecek dosya yeniden okunur. Her bağlantı, metin, belge ayarı ve kaynakça kimliği doğrulanır. Gerçek Word’de özgün ve kopya ayrı ayrı açılıp düzenlenir. |
| AC-ATIF-19 | Z | Karma belgede mevcut Künye atfının kimliği, kaynak bağlantısı ve görünen metni korunur. Tekrarlı kimlik, çelişen ayar veya kayıpsız doğrulanamayan içerikte kopya engellenir. Eksik gömülü künye yalnız aynı tam URI için çelişkisiz kayıtla tamamlanır. Konum ve ekler kendi atfından gelir. |
| AC-ATIF-20 | Z | Yalnız tekil alana git. Eksik kaynağı sırası ve konumuyla eşleştir. Rapor yerel indirilsin. Kısmi kopya ayrı seçim gerektirsin. Korunan alan ve kaynakça XML'i tekrar okunarak karşılaştırılsın. Dosya koruması, künyelerin çelişmesi ve değişen alanlar kısmi seçimle geçilemesin. (Çelişen künye W1.10’dan beri kullanıcıya seçtirilir: AC-W1.10-4.) |
| AC-ATIF-21 | Z | Eski ayar açık olsa bile tam kütüphane Word’e yazılmaz. Yalnız saklanan atıfların ve ayrıca kaynakçaya eklenen eserlerin künyeleri kaydedilir. Eski yedeği indirme belgeyi değiştirmez. Elle kaldırma ayrı onay ister. Eski yedekli belgeyi yeni atıf biçimine dönüştürmeden önce uyarılır. |
| AC-ATIF-22 | Z | Otomatik temizlik yalnız doğrulanmış tek eski Künye yedeğinde, yerel eşleşme ve geri okunmuş yedek varsa çalışır. Bağlı, korumalı, imzalı, değişmiş veya belirsiz belgede işlem yapılmaz. Metin, alanlar, diğer XML parçaları ve dosya kaydı değişikliğin dışındadır. |

AC-ATIF-1, AC-ATIF-2 ve AC-ATIF-3 taklit Word'de karşılandı. `test/atif-birlestir.test.ts`
konum ve elle düzenleme denetimlerini, `scripts/smoke.mjs` 5b aynı grupta
önceki kaynakların korunmasını ve elle yazılan ayıracın kaldırılmasını sınar.
Ayrı test belgesinde önce imleç veya önce kaynak seçildiğinde aynı atıfta dört kayıt kalır. Gerçek Word doğrulaması KI-127 kapsamında bekliyor.

## Her iş paketi için ortak kriterler

| Kimlik | Z | Kriter |
| --- | --- | --- |
| AC-ORTAK-1 | Z | `npm run typecheck`, `npm test`, `npm run build`, `npm run smoke` geçer; test beklentisi gevşetilmemiştir |
| AC-ORTAK-2 | Z | Yeni davranış için birim ya da smoke testi vardır |
| AC-ORTAK-3 | Z | Eski belgeler ve eski kütüphane verisi açılır (geriye uyumluluk testi ya da gerekçe) |
| AC-ORTAK-4 | Z | Belgeler (README, ilgili docs, CHANGELOG) güncellenmiştir; kalan sorunlar KNOWN-ISSUES'tadır |
| AC-ORTAK-5 | Z | Performansı etkileyebilen değişiklikte ölçüm BENCHMARKS'a yazılmıştır |
| AC-ORTAK-6 |  | Gerçek Word'de doğrulama gerekiyorsa statü "Gerçek ortam doğrulaması bekliyor" olarak kalır |

## Evre 1 (W1) — Word: kusursuz atıf motoru, gerçek Word performansı, güvenlik, doğruluk

2026-12-16'da yazıldı (ADR-0007). Eski kriterler (AC-E…, AC-ATIF, AC-SOZ, AC-VF) geçerlidir ve
aşağıda adıyla anılır; yenileri `AC-W<paket>-<sıra>` kimliğini taşır. "Gerçek Word" satırı
yalnız kullanıcının ya da bir denetçinin gerçek Word'de yaptığı ve `docs/GERCEK-WORD-KONTROL.md`'ye
sürüm, işletim sistemi, Word yapı numarası ve tarihle kaydettiği denemeyle karşılanır. Taklit
Word sonucu ayrı yazılır, gerçek Word yerine sayılmaz.

**Evre kapısı (AC-W1-KAPI).** Evre 1 şu koşullar olmadan tamamlanmış sayılmaz:

| Kimlik | Z | Kriter |
| --- | --- | --- |
| AC-W1-KAPI-1 | Z | W1.01–W1.09'un zorunlu kriterleri karşılanmış, kanıtları `docs/PROGRESS.md`'de |
| AC-W1-KAPI-2 | Z | W1 paketlerine bağlı açık P0 ve P1 sorun yok (`docs/KNOWN-ISSUES.md`; masaüstü askısındakiler hariç) |
| AC-W1-KAPI-3 | Z | `docs/GERCEK-WORD-KONTROL.md`'nin zorunlu satırları Windows M365'te doldurulmuş; Mac ve Word Online'da en az temel atıf akışı denenmiş |
| AC-W1-KAPI-4 | Z | 700, 1.000 ve 1.500 sayfalık deneme belgelerinde W1.02 ölçümü yapılmış ve bir önceki kararlı sürüme göre gerileme yok |

| Kimlik | Z | Kriter |
| --- | --- | --- |
| AC-W1.01-1 | Z | AC-E1.08-1 ve AC-E1.08-2 karşılanmış |
| AC-W1.01-2 | Z | Adım 12 satırları (AC-ATIF-1…22, AC-SOZ-1…8) ve Vefeyât satırları (AC-VF-1…6) için gerçek Word sonucu kayıtlı |
| AC-W1.01-3 | Z | Bulunan her hata KI kimliğiyle `docs/KNOWN-ISSUES.md`'ye yazılmış; P0/P1 olanlar ilgili W1 paketine bağlanmış |
| AC-W1.02-1 | Z | AC-E2.02-1, AC-E2.03-1 ve AC-E2.04-1 gerçek Word'de ölçülmüş; Word süresi ve Künye süresi ayrı |
| AC-W1.02-2 | Z | 700, 1.000 ve 1.500 sayfalık belgede atıf ekleme, cilt/sayfa düzenleme, kaynakça oluşturma ve belge açılışında Künye'nin ilk hazır olma süresi `docs/BENCHMARKS.md`'de; ölçüm yöntemi ve makine yazılı |
| AC-W1.02-3 | Z | KI-006 kapanmış ya da kalan durumu ölçümle P2'ye indirilmiş |
| AC-W1.02-4 |  | AC-E2.07 karşılaştırması aynı belgelerle yapılmış |
| AC-W1.03-1 | Z | AC-E2.06-1 karşılanmış (arama ve önizleme ≈100 ms, ölçümle) |
| AC-W1.03-2 | Z | 1.500 sayfalık belgede hiçbir Künye işlemi pencereyi 500 ms'den uzun dondurmaz (uzun görev ölçümü); uzun işler ilerleme gösterir ve iptal edilebilir |
| AC-W1.03-3 | Z | KI-051 ve KI-052 kapanmış |
| AC-W1.03-4 | Z | Kaynakça dilimli yapılır ve çıktısı tek parça yolla aynıdır (her stil × dil, büyük belge); dilim sırasında belge değişirse yarım kaynakça yazılmaz (`test/kaynakca-parcali.test.ts`) |
| AC-W1.04-1 | Z | AC-E1.05-2 karşılanmış ya da her fark gerekçeli; tahmin edilen numara yok (KI-011) |
| AC-W1.04-2 | Z | Metin içi farkların hepsi gerekçe kaydına bağlı (KI-045) |
| AC-W1.04-3 | Z | APA 7 ve Chicago 18 için sabit gerileme kümesi testte; çıktı değişikliği testi kırar |
| AC-W1.05-1 | Z | AC-ATIF-1…22 ve AC-SOZ-1…8 gerçek Word'de karşılanmış (W1.01 kayıtları) |
| AC-W1.05-2 | Z | KI-141…145 kapanmış ya da gerçek Word sonucu kayıtlı |
| AC-W1.05-3 | Z | Atıf silme, taşıma, geri alma ve kes-yapıştır sonrasında belge kaydedilip yeniden açıldığında atıf verisi ve numaralar tutarlı (gerçek Word) |
| AC-W1.06-1 | Z | AC-VF-1…6 gerçek Word'de karşılanmış |
| AC-W1.06-2 | Z | Seçilen addan şahıs paneli açılışı gerçek Word'de ölçülmüş; büyük belgede (≥ 700 sayfa) belgeyi taramadan seçim okunur |
| AC-W1.06-3 | Z | KI-128, KI-130, KI-134 kapanmış ya da P2'ye indirilmiş |
| AC-W1.07-1 | Z | Her Künye ve Vefeyât özelliği için kullandığı Office.js gereksinim kümesi (WordApi, WordApiDesktop, WordApiHiddenDocument, SharedRuntime vb.) bir tabloda; kaynak Microsoft belgesi |
| AC-W1.07-2 | Z | Word 2016, 2019, 2021, M365 (Windows), Mac ve Word Online sütunlarında her özellik "çalışır / sınırlı / yok / denenmedi" olarak işaretli; "denenmedi" gerçek deneme olmadan değiştirilmez |
| AC-W1.07-3 | Z | Desteklenmeyen kümede özellik çalışma anında denetlenir (`isSetSupported`); düğme gizlenir ya da açıklamalı uyarı verir; hata fırlatmaz (taklit Word'de kümeler kapatılarak sınanır) |
| AC-W1.07-4 | Z | KI-019, KI-049, KI-127 kapanmış ya da matriste sınırlama olarak yazılmış |
| AC-W1.08-1 | Z | AC-E1.10-4 karşılanmış (CSP gerçek Word'de Windows, Mac, Online) |
| AC-W1.08-2 | Z | AC-E1.03 CustomXML ve ayar silme, AC-E1.04 IndexedDB yedek ve geri yükleme WebView2 ve WKWebView'de denenmiş |
| AC-W1.08-3 | Z | AC-E1.11 karışık yerlerde belge sırası hesaplanıyor ya da sınırlama P2 olarak yazılı |
| AC-W1.08-4 | Z | Kullanıcı verisi izinsiz dışarı gönderilmez: ağ çağrılarının listesi ve her birinin amacı belgeli |
| AC-W1.08-5 | Z | Sentetik zararlı kaynakça (CSL JSON, RIS, BibTeX; `bench/lib/zararli.ts`) içe aktarılıp işlendiğinde çıktıda yalnız biçim etiketi kalır, tehlikeli adres bağlantı olmaz, Word'e denetim karakteri gitmez, 200.000 karakterlik alan atıfı 2 sn'den uzun tutmaz (birim test); gerçek Word'de kontrol listesi G8 |
| AC-W1.09-1 | Z | AC-E1.06-1…3 ve AC-E1.07-1 karşılanmış |
| AC-W1.09-2 | Z | Etiket ve yayın kuralı yazılı (`docs/SURUM.md`): tek yayın sorumlusu, etiket adı kuralı, bir oturum başka oturumun yayınını değiştirmez; geri dönüş bir kez denenmiş |
| AC-W1.09-3 |  | Kullanılmayan etiketlerin (`v0.5.0-beta.3`, `v0.5.0-beta.4`) durumu kullanıcı kararıyla kayıtlı |

### W1.10 Tezi başka programdan taşıma (2026-12-22)

| Kimlik | Tür | Ölçüt |
|---|---|---|
| AC-W1.10-1 | Z | Dönüştürmede varsayılan seçim dipnot metnini aynen korur: her dipnotun yazısı, italiği ve yazı tipi kopyada özgünüyle aynıdır; işaret kaldırılırsa Künye biçimiyle yeniden yazılır |
| AC-W1.10-2 | Z | Korunan metin güncellemede ve Nihai denetim’de yeniden yazılmaz; Word’de sonradan değiştirilmişse ezilmez. Künye’nin yazacağıyla harf ve biçim olarak aynı olan dipnot sıraya göre güncellenmeyi sürdürür |
| AC-W1.10-3 | Z | Kopyada, korunan dipnotlarda geçen esere yeni atıf kısa künyeyle yazılır; korunan atıfta sayfa ya da eser Künye’den değiştirilirse metni Künye yazar ve bunu söyler |
| AC-W1.10-4 | Z | Bir eserin belgede farklı künyeleri varsa ve kütüphanede kaydı yoksa farklar gösterilip kullanıcıya seçtirilir; kütüphanede varsa o kullanılır ve fark raporlanır. Özet, erişim tarihi gibi basılmayan alanlar çelişki sayılmaz |
| AC-W1.10-5 | Z | Kaynakça, atıf yapılan bütün eserleri ve eski kaynakçaya atıfsız eklenenleri içerir; künyesi bulunamayan eser sessizce düşmez. Eski kaynakçada olup karşılığı bulunmayan satırlar ve programla eklenmemiş dipnotlar raporda sayılır |
| AC-W1.10-6 | Z | Word’ün kendi işaretleri (sayfa sonu izi, yer imi, bölünmez tire) dönüşümü durdurmaz, yer imleri korunur |

## Evre 2 (W2) — Klavye merkezli yazım: Künye Komut, dipnot hafızası, pusula, iç atıflar, görevler

2026-12-17'de yazıldı. "Taklit Word" satırları `npm run smoke` (Playwright + sahte Office.js)
ve birim testleriyle karşılanır; **gerçek Word** sonucu ayrıca `docs/GERCEK-WORD-KONTROL.md`'ye
yazılır (rehber `docs/EVRE-2-WORD-DENEME.md`). Office.js kümeleri `docs/WORD-DESTEK-MATRISI.md`.

**Evre kapısı (AC-W2-KAPI).** Evre 2 şu koşullar olmadan tamamlanmış sayılmaz:

| Kimlik | Z | Kriter |
| --- | --- | --- |
| AC-W2-KAPI-1 | Z | W2.01–W2.05 zorunlu kriterleri taklit Word'de ve gerçek Word'de (Windows M365) karşılanmış |
| AC-W2-KAPI-2 | Z | Normal atıf eklemede Evre 1'e göre kabul edilemez gerileme yok: taklit Word s700'de atıf ekleme ve güncelleme süreleri Evre 1 kaydının ±%15'i içinde (`docs/BENCHMARKS.md`) |
| AC-W2-KAPI-3 | Z | Yeni şerit grubu yok; manifest metni değişmedi (şerit parmak izi aynı) |

| Kimlik | Z | Kriter |
| --- | --- | --- |
| AC-W2.01-1 | Z | Künye Komut bölmede Ctrl+K (ve Ctrl+Shift+P) ile ya da başlıktaki ⌨ düğmesiyle açılır; kısayol manifestinde Atıf kısayolu iki saniye içinde ikinci kez basılınca açılır. Komut belgeye yazılmaz |
| AC-W2.01-2 | Z | ↑/↓ seçer, Enter çalıştırır, Esc kapatır; fare ile tıklama da çalışır |
| AC-W2.01-3 | Z | "eser cilt/sayfa" (ör. "tahrir 1/45") Enter ile atıf ekler; seçili satırın atıf önizlemesi Word'e dokunmadan gösterilir |
| AC-W2.01-4 | Z | Önekler: `>` komutlar, `!` denetim, `+` yeni, `?` kütüphane ve katalog araması (atıf yapmaz), `@` Vefeyât şahıs araması; `#` (fiş) ve `+fis` "henüz geliştirilmedi" diye pasif görünür, çalıştırılamaz |
| AC-W2.01-5 | Z | Son komutlar (10) ve favori komutlar (Ctrl+D) bu bilgisayarda saklanır, boş girdide listelenir |
| AC-W2.01-6 | Z | Arama Türkçe harfleri, transkripsiyon işaretlerini, Arapça harekeyi, tatvili, hemzeli elifi, elif maksûreyi ve te merbûtayı katlar; sonuç yoksa çift harf farkına tahammül eden ikinci arama yapılır (`test/komut.test.ts`) |
| AC-W2.02-1 | Z | Atıf eklenince ya da güncellenince her eserin sayısı, zamanı ve son sade yeri (cilt/sayfa, varak) bu bilgisayarda saklanır; madde, hadis, sûre yerleri saklanmaz; en çok 500 eser |
| AC-W2.02-2 | Z | Atıf sekmesinin boş aramasında sıra: belgenin favorileri, son kullanılanlar, bu belgede kullanılanlar, önceki çalışmalarda sık kullanılanlar (en az 3 atıf), yeni eklenenler |
| AC-W2.02-3 | Z | Künye Komut'a yalnız yer ("47", "2/45", "vr. 12b") yazılınca son atıf yapılan eser önerilir; önceki cilt yalnız ayrı, açıkça etiketli satırda ("son atıftaki cilt 1") önerilir. Önceki sayfa ya da baskı kullanıcıya gösterilmeden yeni atfa taşınmaz |
| AC-W2.02-4 | Z | Sepetteki eserin son atfı "Bu eserin son atfı: 1/45" ve "yalnız c. 1" düğmeleriyle gösterilir; tıklanmadıkça kutulara yazılmaz |
| AC-W2.02-5 | Z | Önceki dipnotun kaynağı (`>onceki`) sepete gelir; cilt görünür, sayfa boş kalır |
| AC-W2.02-6 | Z | Esere kullanıcı kısayolu verilir (`+kisayol`, tek kelime, 1–12 harf/rakam, eser başına bir); "kısayol 1/45" o esere atıf yapar |
| AC-W2.02-7 | Z | Belgenin favori eserleri (`+favori`, Ctrl+D) belge ayarında saklanır |
| AC-W2.03-1 | Z | Pusula her eser için toplam atıf, ciltler, farklı yerler, aynı yerin tekrarları (hangi dipnotlarda), ilk ve son atıfı gösterir (`test/pusula.test.ts`) |
| AC-W2.03-2 | Z | Pusula pencerenin elindeki atıf sırasından kurulur (otomatik izleyicinin okuduğu); Word yalnız sıra boşsa ya da "Haritayı yenile" ile okunur |
| AC-W2.03-3 | Z | "Bölümleri oku" başlıkları (Başlık 1–9) bir kez okur ve her atıfın bölümünü gösterir; dipnotları bölümlere ayıramayan Word'de bunu söyler |
| AC-W2.03-4 | Z | Satıra basınca kalıcı atıf kimliğiyle o atıf seçilir; kimlik bulunmaz ya da çoğalmışsa seçim yapılmaz, uyarılır |
| AC-W2.04-1 | Z | Başlık, resim yazısı (tablo/şekil) ve dipnot hedefine Word alanı olarak gönderme eklenir (REF metin, PAGEREF sayfa, NOTEREF dipnot no.); hedefe gizli `_Kunye_` yer imi konur, varsa yeniden kullanılır |
| AC-W2.04-2 | Z | Ekleme öncesinde hedef yeniden okunur; metni değiştiyse gönderme yazılmaz ("Belge değişmiş") |
| AC-W2.04-3 | Z | "Güncelle ve doğrula" bütün REF/PAGEREF/NOTEREF alanlarını (Künye'nin ve Word'ün) günceller; yer imi silinmiş ya da Word hata sonucu veren göndermeler bozuk diye listelenir |
| AC-W2.04-4 | Z | Elle yazılmış göndermeler taranır: olmayan dipnot numarası hata; dipnot no., sayfa, bölüm uyarı; yukarıda/aşağıda bilgi. Belgede değişiklik yapılmaz (`test/icatif.test.ts`) |
| AC-W2.04-5 | Z | WordApi 1.4/1.5 yoksa ekleme ve güncelleme yapılmış gibi gösterilmez; açıklamalı ileti verilir |
| AC-W2.05-1 | Z | Sekiz görev türü, üç öncelik, isteğe bağlı not; görev seçili metne, seçim yoksa paragrafa, dipnot içindeyse dipnota gizli `_KunyeG_` yer imiyle bağlanır |
| AC-W2.05-2 | Z | Görevler belge ayarında (atıf durumuyla) saklanır; belge kapatılıp açılınca kalır; bozuk kayıt atılır, uydurulmaz (`test/gorev.test.ts`) |
| AC-W2.05-3 | Z | Tür, öncelik, durum ve bölüme göre süzülür; bölüm istenince başlıklardan okunur |
| AC-W2.05-4 | Z | "Git" yer imini seçer; metin değiştiyse uyarır, yer silindiyse başka yere gitmez ve kayıtlı metni gösterir; "Bağlantıları doğrula" hepsini denetler |
| AC-W2.05-5 | Z | Açık görevler belge denetiminde, Teslim bölümünde ve "Düz metne çevir"/Teslim öncesi temizle iletisinde raporlanır; atıf durumu silinince görev yer imleri de silinir |
| AC-W2.06-1 | Z | Künye Komut'ta "eser cilt/sayfa" yazılınca kütüphanede olmayan eser kitap, makale, Şâmile ve DİA kataloglarından önerilir; Enter dipnotu yazar, kütüphaneye kayıt girmez, künye yalnız belgede saklanır |
| AC-W2.06-2 | Z | Künyenin tamamı yapıştırılınca (sonundaki sayfayla) aynı şekilde atıf olur; metinden okunduğu satırda ve iletide söylenir |
| AC-W2.06-3 | Z | Atıf seçili satırın önizlemesiyle aynıdır; tek kaynaklı, ihtilaflı ya da basım bilgisi eksik kayıt satırda ve iletide "kontrol edin" diye işaretlenir; sonuç gelmeden Enter hiçbir şey yazmaz |
| AC-W2.06-4 | Z | Aynı katalog kaydı belgede tek eserdir: ikinci atıf kısalır, eser sonradan kütüphaneye alınınca belgedeki anahtar korunur; başka baskı ayrı eserdir (`test/hizliatif.test.ts`) |
| AC-W2.06-5 | Z | Adı yazılan eser, o eser hakkındaki incelemeden önce sıralanır |
| AC-W2.06-6 | Z | Önceki atıf yazılırken verilen ikinci atıf kaybolmaz |
| AC-W2.06-7 | Z | Kütüphane ve belgede en az üç sonuç varsa kataloglar yalnız istenince aranır; bağlantı yoksa sonuçların eksik olabileceği yazılır |
| AC-W2.06-8 | Z | Gerçek Word'de (Windows M365) denenmiş |
| AC-W2.06-9 | Z | Pencere Atıf düğmesiyle açılırken arama kutusu hemen yazmaya hazırdır; kütüphane okunmadan yazılan ve basılan Enter kaybolmaz |
| AC-W2.06-10 | Z | Atıf kutusunda kütüphanede bulunmayan eser için Enter, Künye Komut'u aynı sözcüklerle açar; sepette kaynak varken ya da atıf düzenlenirken açmaz |
| AC-W2.06-11 | Z | WordApiDesktop 1.4 varsa klavyeyle verilen atıftan sonra imleç dipnot işaretinin ardına, klavye metne döner; yoksa ya da Word reddederse atıf yine yazılır, hata gösterilmez |
| AC-W2.06-12 | Z | Cilt yazılmışsa makale ve ansiklopedi maddeleri kitapların altında sıralanır |
| AC-W2.06-13 | Z | Atfın metni ya da dipnot numarası seçiliyken, imleç atıftan ayrılmışken "Atfa ekle" kaynağı düzenlenen atfa ekler; imleç başka bir atıftaysa ya da metin elle değiştirilmişse eklemez, nedenini söyler |
| AC-W2.06-14 | Z | Ön ekli sonraki kaynağın önündeki işaret ön ekten belirlenir (nokta + büyük harf ya da noktalı virgül), kullanıcı değiştirebilir; eski atıflar ve metin içi stiller noktalı virgüllü kalır |
| AC-W2.06-15 | Z | Aynı dipnotta aynı müellifin farklı eseri ön ekle de a.mlf. alır (ön ek bir ad taşımıyorsa); elle yazılmış a.mlf. adı ikiletmez; önizleme, ilk yazım ve güncelleme aynı metni verir |

## Evre 3 (W3) — Akademik bilgi altyapısı

2026-12-18'de yazıldı. Plan ve envanter `docs/EVRE-3-PLAN.md`. Gerçek Word sonuçları ayrı yazılır.

**Evre kapısı (AC-W3-KAPI).**

| Kimlik | Z | Kriter |
| --- | --- | --- |
| AC-W3-KAPI-1 | Z | W3.01–W3.06 zorunlu kriterleri taklit Word'de ve gerçek Word'de (Windows M365) karşılanmış; bütün modüller masaüstü uygulaması olmadan çalışıyor |
| AC-W3-KAPI-2 | Z | Katalog ve şahıs verisi büyüdükçe atıf ekleme ve güncelleme gerilemiyor: taklit Word s700'de Evre 2 kaydının ±%15'i içinde |
| AC-W3-KAPI-3 | Z | Bağımsız test envanteriyle ölçüm yapılmış; hedefler (makale %98, kitap %95 kapsama, alan doğruluğu %99) ölçülmeden karşılanmış gösterilmiyor |
| AC-W3-KAPI-4 | Z | Word açılışında katalog yüklenmiyor; veri parçalı ve istendiğinde iniyor |

### W3.06 Kaynak doğrulama

| Kimlik | Z | Kriter |
| --- | --- | --- |
| AC-W3.06-1 | Z | Bir kayıt Künye'nin kitap, makale, DİA ve Şamile kataloglarıyla karşılaştırılır; sonuç altı kategoriden biridir: Doğrulanmış, Muhtemel eşleşme, Bibliyografik bilgileri çelişkili, Baskısı belirsiz, İnceleme gerekli, Doğrulanamadı |
| AC-W3.06-2 | Z | "Doğrulanamadı" kaynağın uydurma ya da yanlış olduğu biçiminde sunulmaz; ileti katalogun her yayını kapsamadığını söyler |
| AC-W3.06-3 | Z | DOI, ISBN (10 ve 13), yazar, başlık, yayınevi, yer, yıl (hicrî/milâdî), baskı, cilt, sayı, sayfa alan bazında karşılaştırılır; yazarı farklı aynı başlık eşleşme sayılmaz |
| AC-W3.06-4 | Z | Katalogdaki değer kayda yalnız kullanıcı alan alan "Kataloğunkini al" ya da "Bu baskı" dediğinde yazılır; doğrulama kaydı kendiliğinden değiştirmez |
| AC-W3.06-5 | Z | Aynı eserin birden çok baskısı varken kayıt birini ayırt edemiyorsa "Baskısı belirsiz" ve baskı listesi; açıkça birine uyuyorsa o baskıyla karşılaştırılır |
| AC-W3.06-6 | Z | Kayıt düzenleyicide (⋯ → Kataloğa göre doğrula) ve Denetim sekmesinde (belgedeki, kütüphanedeki, koleksiyondaki, işaretli kaynaklar) çalışır; dışarıya istek gitmez |
| AC-W3.06-7 |  | İsteğe bağlı haricî kaynaklar (DOI kayıt ajansı, ISBN servisleri) kullanıcı açıkça istediğinde |
| AC-W3.06-8 |  | Bağımsız test envanterinde doğru eşleşme ve yanlış eşleşme oranı ölçülmüş |

#### W3.01 — Katalog parçaları ve kaynaklar arası fark

| No | Durum | Kriter |
|---|---|---|
| AC-W3.01-1 | Z | Toplama dosyaları ve kayıt kimlikleri değişmeden yalnız paketleme değişir; 30 sorguluk ölçümde sonuçlar ve toplamlar öncekiyle aynı (`scripts/bench-katalog.mjs`, `test/katalog-parca.test.ts`) |
| AC-W3.01-2 | Z | Sorgu başına indirilen veri ölçülüp önce/sonra yazılmış (`docs/BENCHMARKS.md`); site Pages denetimi (950 MB) altında |
| AC-W3.01-3 | Z | Önbellekte kalmış eski meta yeni dosyalarla başka kayıt gösteremez (kayıt parçaları boyuta göre ayrı klasörde) |
| AC-W3.01-4 | Z | Kaynaklar arası çelişen alanlar yayımlanmış kayıtta saklanır (her kaynağın değeri ve adı), arama sonucunda "ihtilaflı" diye ve kayda eklenince ek bilgide gösterilir; kaynak doğrulama ihtilaflı alanı doğrulanmış saymaz (`test/catalog.test.ts`, `test/dogrulama.test.ts`, `test/katalog-parca.test.ts`). Yayımlanmış veri toplama oturumunun yeniden dışa aktarımıyla dolar; taklit Word testi ihtilaflı kayıt içermez. 2026-12-20: yayımlanmış veride (3.272 ihtilaflı baskı) taklit Word smoke ile denendi; atıfa girmeyen ihtilaflı alan (sayfa sayısı) doğrulama notunda açıkça yazılır |
| AC-W3.01-5 |  | Gerçek ağda (Word, Pages) arama süresi önce/sonra ölçülmüş |

#### W3.02 — Üç katmanlı arama

| No | Durum | Kriter |
|---|---|---|
| AC-W3.02-1 | Z | Atıf arama kutusu üç katmanı ayrı başlıklarla gösterir: kütüphane, yerleşik katalog ("kütüphanede yok"), haricî kaynaklar ("doğrulanmadı") |
| AC-W3.02-2 | Z | Haricî isteğe yalnız kullanıcı "Çevrimiçi ara"ya basınca gidilir; gönderilen tek şey arama sözcükleridir ve düğmede yazılıdır; çevrimdışıyken düğme yerine açıklama çıkar |
| AC-W3.02-3 | Z | Kaynaklar: Crossref (makale, kitap, bölüm; DOI'li) ve K10plus (kitap). Bir kaynağın hatası ya da zaman aşımı (15 sn) ötekini durdurmaz, hangi kaynağın yanıt vermediği yazılır |
| AC-W3.02-4 | Z | Belirleyici süzgeç: sorgunun her sözcüğü başlık, yazar, dergi ya da yayınevinde (önek olarak), yıl verilmişse yayım yılında geçmeyen sonuç gösterilmez; kaç sonucun atıldığı yazılır |
| AC-W3.02-5 | Z | Kütüphanede ya da bu sorguda yerleşik katalogda bulunan kayıt (DOI, ISBN, başlık+yıl) ve iki kaynağın aynı kaydı tekrar önerilmez |
| AC-W3.02-6 | Z | Sonuç tek tıkla İSNAD düzeltmeleriyle kütüphaneye girer ve atıfa konur ("doğrulanmadı" uyarısıyla) ya da "Düzenle" ile önce düzeltilir; DOI ya da K10plus kaydı bağlantısı satırda |
| AC-W3.02-7 | Z | Gerçek servislerle 10 genel sorguda süre ölçülmüş (`scripts/bench-haricarama.mjs`, `docs/BENCHMARKS.md`) |
| AC-W3.02-8 |  | TR Dizin, DergiPark, İSAM, YÖK Tez gibi Türkçe kaynaklar: erişim ve yeniden kullanım şartları incelenmeden eklenmez |
| AC-W3.02-9 |  | Gerçek Word'de (M365, Mac, Online) denenmiş; ağ istekleri Word'ün tarayıcı bileşeninde ölçülmüş |
| AC-W3.02-10 | Z | Katalog sonuçları (kitap, makale) ilgi, yazar, başlık (A–Z, Türkçe alfabe, harf-i tarif ve ayn sayılmaz) ya da yıla (yeni önce) göre sıralanır. Seçici yalnız katalog sonucu varken görünür, seçim hatırlanır. Ek indirme yok: sıralama arama sırasında zaten indirilen en uygun 40 aday içindedir; daha çok kayıt eşleşmişse bu açıkça yazılır. Eksik yazar/yıl sona (kullanıcı bildirimi 2026-12-21) |
| AC-W3.02-11 | Z | Katalog sonuçları isteğe bağlı olarak bilim alanına göre süzülür: kapalı gelir, seçim hatırlanır, gizlenen sonuç sayısı söylenir ve bir aramalık açılabilir. Alanı belirsiz kayıt ve ilahiyat sözcüğü taşıyan kayıt gizlenmez. Kaynak doğrulama ve baskı arama süzgeçten etkilenmez |

#### W3.03 — Vefeyât şahıs otoritesi Word'de: ilmî ilişkiler ve kronoloji (2026-12-19)

Önceki kanıtlar: Şahıslarım, şahıs kartı, alfabeler arası arama (Adım 11, 11D, 11H; E4.04, E4.07,
E4.08). Bu iş paketinde eklenen:

| No | Durum | Kriter |
|---|---|---|
| AC-W3.03-1 | Z | Seçili addan açılan şahıs kartının başlığında doğum ve ölüm tarihleri geçerli rivayetleriyle ("ö. 505/1111"); birden çok rivayet varsa "ihtilaflı" açıkça yazılır. Reddedilen rivayet başlıkta görünmez. Künye atıflarına tarih girmez |
| AC-W3.03-2 | Z | Kartta "İlmî ilişkiler": hocası, talebesi, icâzet, eser okuma, şerh/hâşiye, reddiye, mütalaa, münazara, aynı kurum, seyahat, belgelenmiş karşılaşma; yönlü ilişkilerde karşı tarafın yeri kartın şahsına göre yazılır |
| AC-W3.03-3 | Z | Kaynaksız ilişki, şahsın kendisiyle ilişkisi ve okunan esersiz eser okuma kaydedilmez; kaynak cilt ve sayfasıyla görünür |
| AC-W3.03-4 | Z | Kronoloji: imkânsız ilişki (ör. ilişkinin tarihi karşı tarafın ölümünden sonra, hoca talebe doğmadan ölmüş) sebebiyle reddedilir; şüpheli ve denetlenemeyen ilişki kaydedilir, hükmü fişte görünür. İhtilaflı tarihte tek rivayete dayanarak "imkânsız" denmez; rivayet reddedilince hüküm yeniden hesaplanır |
| AC-W3.03-5 | Z | Karşı taraf yalnız çalışma kataloğundan seçilir (bütün sözcükler, harf işaretsiz arama); aynı ad ve tarihli kayıtlar kaynaklarıyla (DİA, Wikidata Q…) ayrı gösterilir; hiçbir kayıt birleştirilmez, tahmin yapılmaz; tek kayda inmeyen seçim reddedilir |
| AC-W3.03-6 | Z | Fişler IndexedDB'nin mevcut meta deposunda (`otorite:iliskiler`); şema değişmez. Kaldırma yalnız fişi kaldırır. Yedeğe yazılır, yedekten yalnız burada fiş yoksa döner; bozuk ve kaynaksız fiş okunurken düşer |
| AC-W3.03-7 | Z | Kart açılmadan iş yapılmaz; otorite kodu açılışta yüklenmez (derleme denetimi). Katalog araması ve kartın fiş hesabı ölçülmüş (`scripts/bench-iliskiler.mjs`) |
| AC-W3.03-8 | A | Masaüstü ilişki fişleriyle (Atlas) eşitleme: masaüstü askıda (ADR-0007), yapılmadı (KI-166) |
| AC-W3.03-9 | A | Gerçek Word'de (Windows, Mac, Online) kart, form ve kayıt denenmedi |

#### W3.04 — Künye ID Word yüzeyi

| No | Durum | Kriter |
|---|---|---|
| AC-W3.04-1 | Z | Atıf aramasında kitap sonucunun "Baskılar"ı: kütüphanedeki ve Künye kitap kataloğundaki, başlık (alt başlıksız) ve müellif soyadı iskeletine göre aynı eser olabilecek bütün baskılar; doğrulanmış ve doğrulanmamış katalog kayıtları ayrı işaretli; tahkik/neşir ve tercüme kayıttaki katkı rollerinden ayrılır |
| AC-W3.04-2 | Z | Her katalog baskısında Künye baskı kimliği (katalog numarasından belirlenimci) ve katalog numarası görünür |
| AC-W3.04-3 | Z | Hiçbir kayıt birleştirilmez; "aynı eser olabilir" diye önerilir (AC-11D-2). Başka müellifin aynı başlıklı kitabı ayrı kalır |
| AC-W3.04-4 | Z | "Bu belgede bu baskıyı kullan": tercih belge durumuna yazılır (belgeyle taşınır), kaldırılabilir; katalog baskısı seçilirse İSNAD düzeltmeleriyle kütüphaneye girer |
| AC-W3.04-5 | Z | Tercih var olan atıfları değiştirmez (kayıt, cilt, sayfa, belge metni); yalnız sepete başka bir baskı konunca uyarılır ve "Tercih edilen baskıya geç" yalnız sepeti değiştirir |
| AC-W3.04-6 | Z | Denetim (belge kapsamı): aynı eserin birden çok baskısına ya da tercih dışı baskıya atıf bildirilir, atıf sayılarıyla; düzeltme kendiliğinden yapılmaz |
| AC-W3.04-7 | Z | Otorite kodu açılışta yüklenmez (derleme denetimi); tercih olmayan belgede sepet çizimi modül yüklemez. Süre ölçülmüş (`scripts/bench-baskilar.mjs`) |
| AC-W3.04-10 | Z | İSNAD § 2.8 (s. 74) ve § 2.9 (s. 75): belgede aynı eserin farklı neşirleri / tahkikleri / tercümeleri kullanılınca sonraki atıflarda "nşr. / thk. / çev." ve tam ad ("Teftâzânî, Şerḥu’l-ʿAḳāʾid, nşr. Ahmed Hicâzî es-Sekkā, 73."); tek neşirde hiçbir şey eklenmez |
| AC-W3.04-11 | Z | Aynı neşir/tahkikin farklı baskıları: kısa başlıktan sonra parantez içinde basım yılı, yıl da aynıysa basım numarası ("Gazzâlî, el-Müstaṣfâ (1993), 125."). Kılavuzda açık kural yok; kullanıcı kararı (2026-12-19) |
| AC-W3.04-12 | Z | İkinci neşir belgeye sonradan girince öncekinin var olan kısa atıfları da güncellenir, çıkınca eski hâline döner; ilk atıf, kaynakça ve kayıtlar değişmez; her baskı kaynakçada ayrı kayıt |
| AC-W3.04-8 | Z | Eser kimliği (KE, eser anahtarından belirlenimci; aynı eserin baskıları ortak) "Baskılar" panelinde görünür. Şerh, hâşiye, ta‘lîka, ihtisar, reddiye, tercüme, iktibas, nazm, zeyl, tekmile ilişkileri kaynaklı eklenir, iki eserde de doğru yönle ("Şerhi" / "Şerh ettiği eser") görünür ve kaldırılır; kaynaksız, eserin kendisiyle ve ters yönde aynı (döngü) ilişki reddedilir. Karşı eser yalnız kütüphaneden (baskılar tek satır). Nispet rivayetleri kaynaklı eklenir; geçerli rivayetler birden çok şahsa gidiyorsa "ihtilaflı" yazılır; reddetmek silmez, geri alınır. Fişler meta deposunda (`otorite:eser-iliskileri`, `otorite:nispetler`; şema değişmedi, kullanıcı kararı 2026-12-19) ve yedekte; atıflar ve belge değişmez |
| AC-W3.04-13 | Z | Metin versiyonu (KV): her baskı satırında, kayıttan belirlenimci (eser + asıl/tercüme + dil); dil kayıtta yoksa "dil bilinmiyor", tahmin yok. Yazma nüsha (KN): kütüphane ve demirbaş zorunlu; varak aralığı ve istinsah tarihi denetlenir; bilgi bir kaynağa ya da kullanıcının incelemesine dayanmalı ve "nüsha incelendi / incelenmedi (katalog bilgisi)" ayrı yazılır; kimlik kütüphane + koleksiyon + demirbaştan, aynı ciltteki (mecmua) başka eserler gösterilir. Pasaj (KS): bir baskıda cilt/sayfa ya da bir nüshada yüzlü varak (12a), kısa alıntı (≤1.000 harf) ve not; baskıdaki pasaj tek tıkla sepete cilt ve sayfasıyla girer, belge Ekle'ye basılmadan değişmez. Fişler meta deposunda (`otorite:nushalar`, `otorite:pasajlar`) ve yedekte |
| AC-W3.04-14 |  | Eser ilişkilerinde telif tarihine göre kronoloji denetimi; nispetin şahıs otoritesine (KP) bağlanması; nüsha atıfının İSNAD biçiminde atıf motoruna girmesi |
| AC-W3.04-9 |  | Gerçek Word'de (M365, Mac, Online) denenmiş |

#### W3.05 — Künye Istılah

| No | Durum | Kriter |
|---|---|---|
| AC-W3.05-1 | Z | Sözlük kaynaklıdır: yalnız DİA'nın kendi tanımında terim, tabir, kavram, ilim ya da şer'î delil dediği maddeler; terimin kimliği DİA madde numarası; tanım, cilt/sayfa, yıl ve madde bağlantısı gösterilir. Ayrı veri dosyası yok (yerleşik `dia.json`) |
| AC-W3.05-2 | Z | Disiplin DİA'nın başlığından ve tanımından okunur (fıkıh, usûl, kelâm, hadis, tefsir, felsefe, mantık, tasavvuf, ahlâk, belâgat, tarih); okunamazsa boş kalır |
| AC-W3.05-3 | Z | Belgede (metin ve dipnotlar) bir terimin farklı yazılışları bulunur (usul/usûl, istihsan/istihsân, kelam/kelâm), ekli ve kesme işaretli biçimler dahil; ı/i gibi ayrı harfler birleştirilmez |
| AC-W3.05-4 | Z | Yazılışları aynı anahtara düşen farklı kavramlar birleştirilmez: DİA aynı anahtar için birden çok yazılış kullanıyorsa tek yazım önerilmez, "farklı kavramlar olabilir" denir |
| AC-W3.05-5 | Z | Belge sözlüğü: bu belgede tercih edilen yazılış ve yok sayılan terimler belgeyle kaydedilir; sıfırlanabilir |
| AC-W3.05-6 | Z | Belge metni kendiliğinden değiştirilmez; "Göster" her yazılışın geçtiği yeri sırayla seçer; denetim yalnız istendiğinde çalışır |
| AC-W3.05-7 | Z | 4,1 milyon karakterlik metinde denetim süresi ölçülmüş (`scripts/bench-istilah.mjs`, `docs/BENCHMARKS.md`) |
| AC-W3.05-8 | K | Arapça aslı, İngilizce karşılık ve alternatif adlar kaynaklı olarak eklenmiş. Kısmen: Wikidata (CC0, P7314 DİA kimliğiyle birebir eşleşen öğeler) 1.713 terimin 653'ünde; etiketler EI3 ile denetlenmedi ve arayüzde böyle yazılır; DİA sitesinden toplu alım kullanım şartları gereği yapılmadı |
| AC-W3.05-10 | Z | Tanımı "terim" demeyen kavramlar (Hads, Nesih, Fetvâ…) ikinci ölçütle sözlüktedir; şahıs, yer ve eser maddeleri girmez |
| AC-W3.05-11 | Z | Türkçe ses düşmesi tanınır (fıkıh → fıkhı, fıkhın); düşmüş kök başka bir terimse (hads) ona bağlanmaz; uzun ünlülü kökler dışarıda |
| AC-W3.05-12 | Z | Atıf ve kaynakça metni sayımdan çıkarılır |
| AC-W3.05-13 | Z | Toplu değiştirme önizlemeyle: "önce → sonra (sayı)" onay kutuları, yalnız seçilenler, tam sözcük ve büyük/küçük harf korunur, Künye içerik denetimlerindeki (atıf, kaynakça) metne dokunulmaz, eş yazımlı terimde tercih seçilmeden önerilmez |
| AC-W3.05-14 | Z | Belgede tutarlı ama DİA'dan farklı yazılmış terim de bulunur; DİA'nın kendisinin öyle yazdığı kelime, başka kelimenin başı ve ek olmayan kalıntı bildirilmez. Doğruluk DİA metninde ölçülmüş (`docs/BENCHMARKS.md`) |
| AC-W3.05-15 | Z | Tırnak içi, kişi adı olabilecek ve -i eki belirsiz yerler işaretsiz gelir; yalnız işaretliler değişir; Word'ün bulduğu metin listedeki yazılışla aynı değilse değiştirilmez |
| AC-W3.05-16 | Z | Sağ tık → Terimleri denetle: seçim varsa yalnız seçim, yoksa bütün belge; seçim değişmişse değiştirme durur ve söylenir |
| AC-W3.05-17 | Z | Tamlama bütün olarak tanınır (boşluk, tire, kesme farkıyla), tek kelime tamlamayla karışmaz; âm/âmm, nas/nass gibi şeddeli kısa terimlerde ünlü ekteki şedde yanlış sayılmaz |
| AC-W3.05-18 | K | DİA'da maddesi olmayan kelimede belge içi iki yazılış çoğunluğa göre, işaretsiz önerilir; eşitlikte öneri yok |
| AC-W3.05-19 | Z | Kavram dizini: DİA terimleri ve kullanıcının kavramları; atıf, kaynakça, içindekiler ve eski dizin sayılmaz; seçim belgeyle saklanır; metne işaret konmaz; yeniden kurulunca eskisinin yerine geçer, kaldırılınca artık bırakmaz |
| AC-W3.05-20 | Z | Sayfa okuyamayan Word'de dizin yazılmaz ve nedeni söylenir; sayfası okunamayan yer sayısıyla bildirilir |
| AC-W3.05-21 | Z | Ortasında hemze olan terim (Te’vil, Re’y) te'vil, te’vîl, tevil yazılışlarının hepsiyle aranınca bulunur; "tevil" için "te’vil" önerilir, doğru yazılana dokunulmaz |
| AC-W3.05-22 | Z | Belgedeki yazılış DİA'dakinden ayrıntılıysa (ta‘rîf → tarif) öneri gösterilir; bütün belgede işaretsiz, tek kelime seçiliyken işaretli; ayınlısı başka terim olana (câmi‘, i‘câz) öneri yapılmaz |
| AC-W3.05-23 | Z | Terimin "Atıf yap" düğmesi DİA maddesine cilt/sayfa aralığıyla atıf ekler; hazırlanan başka atıf kaybolmaz; kayıtta sayfa yoksa söylenir |
| AC-W3.05-9 |  | Gerçek Word'de (M365, Mac, Online) denenmiş; 700–1.500 sayfalık belgede Word okuma süresi ölçülmüş |
| AC-W3.05-24 | Z | Tanımlı dipnot: DİA'nın kısa tanımı kelimesi kelimesine ve tırnak içinde (İstiare, “…” olarak tanımlanır. Ayrıntılı bilgi için bk.), ardından maddenin atfı; özel adla başlayan tanımın harfi küçülmez; DİA'da tanım yoksa tanım üretilmez; metin içi stilde eklenmez ve söylenir |
| AC-W3.05-25 | Z | Yazımı uygun ya da çekimli kelimede de maddeye atıf yapılır; maddesi olmayan kelimede bu söylenir, tanımında geçtiği terimler gösterilir ve başka madde aranıp atıf yapılabilir |
| AC-W3.05-26 | Z | Seçilen terimin bütün belgedeki sayısı ve farklı yazılışları gösterilir; istenirse hepsi birden değişir; tırnak içinde geçen yazılış işaretsizdir, atıflar değişmez |

### W3.07 Kitap adları denetimi

Kullanıcı isteği (2026-12-27). Yorum: metinde geçen eser adlarının yazılışı ve italikliği.

| Kimlik | Tür | Kriter |
| --- | --- | --- |
| AC-W3.07-1 | Z | Ad yalnız DİA'nın eser maddelerinde, şahıs maddelerinin kısa tanımlarında, Şamile/OpenITI kataloğunda ya da kullanıcının kayıtlarında varsa tanınır; bilinmeyen ad için öneri üretilmez |
| AC-W3.07-2 | Z | Farklı yazılış (düzeltme işareti, kesme, tire, ünlü ve sertleşme farkı) bulunur; ek ve büyük-küçük harf düzeni korunur; doğru yazılmış ad ve çeviri yazılı ad bildirilmez |
| AC-W3.07-3 | Z | Ölçü DİA'dır; DİA'da yoksa katalogdaki ad DİA usulüyle, orada da yoksa kullanıcının kaydı. Kayda uyup DİA'dan ayrılan ad işaretsiz bildirilir |
| AC-W3.07-4 | Z | Tek kelimelik ad, nisbe, sıradan söz öbeği, tırnak içi ve daha uzun bir adın parçası ya hiç alınmaz ya işaretsiz gelir |
| AC-W3.07-5 | Z | İtalik olmayan yerler sayısıyla gösterilir; yalnız işaretliler italik olur, ek olmaz |
| AC-W3.07-6 | Z | Künye'nin yazdığı atıf ve kaynakça ne sayılır ne değişir; kayıt adı değiştirilmez, yalnız bildirilir |
| AC-W3.07-7 | Z | "Böyle kalsın" belgeyle saklanır, geri alınabilir |
| AC-W3.07-9 | Z | Şamile'deki tam ad ayrı seçenektir; aynı adlı eserlerden DİA maddesinin müellifine ait olan gösterilir; kullanıcı önce hangisinin geleceğini seçer; doğru yazılmış ada tam ad yalnız işaretsiz önerilir |
| AC-W3.07-10 | Z | DİA usulüne çeviri, DİA'da da maddesi olan eserlerle karşılaştırılarak ölçülmüş |
| AC-W3.07-11 | Z | Sağ tıktan ve şeritten açılır; seçim varsa (dipnotta da) yalnız seçim denetlenir ve değişir; seçim değişmişse değişiklik yapılmaz ve söylenir |
| AC-W3.07-12 | Z | Transkripsiyonlu ad transkripsiyonlu hâliyle karşılaştırılır; seçimde uygun bulunan ad ölçüsüyle ve öbür biçimiyle gösterilir |
| AC-W3.07-13 | Z | Arapça adda yalnız ilk kelime ve özel adlar büyük önerilir; yalnız bu fark varsa öneri işaretsizdir |
| AC-W3.07-14 | Z | Seçim denetlendikten sonra yeni seçim kendiliğinden denetlenir; bütün belgenin sonucu bu yolla silinmez |
| AC-W3.07-15 | Z | Kaydın adına yazılmış cilt ve sayfa ("et-Takrîr, 1/11") öneriye girmez |
| AC-W3.07-16 | Z | Seçilen kitap adının bütün belgedeki sayısı, farklı yazılışları ve italik olmayan yerleri gösterilir; istenirse hepsi birden değişir; emin olunamayanlar işaretsizdir, atıflar değişmez |
| AC-W3.07-17 | Z | Müellif adı seçili yerde düzeltilince aynı yazımın aynı kişiye bağlı kalan geçişleri sayılır, onayla hepsi değişir; kimliği belirsizler ve Künye atıfları sayılmaz, değişmez |
| AC-W3.07-8 |  | Gerçek Word'de denenmiş |

## Evre 6 (W6) — Editör, dergi profilleri, teslim

#### W6.02 — Dergi profilleri

Kullanıcı isteği (2026-12-22): paket öne alındı, beş dergiyle başlandı. W6.01'e bağlı değildir.

| No | Durum | Kriter |
|---|---|---|
| AC-W6.02-1 | Z | Her kural derginin kendi sayfasından ya da sayfanın verdiği şablondan okunmuş; adres ve okuma tarihi kayıtlı ve arayüzde görünür. Yazmayan kural boş; çelişki açıklanır (`src/core/dergiler.ts`, `test/dergiprofil.test.ts`) |
| AC-W6.02-2 | Z | Dergilerin Word şablonları depoya girmez, dağıtılmaz; yalnız kurallar ve giriş sayfasının iskeleti (sıra, başlık, alan adları) |
| AC-W6.02-3 | Z | Önizleme belgeye yazmaz; yalnız işaretlenen gruplar uygulanır (taklit Word) |
| AC-W6.02-4 | Z | Kapak, tablo, blok alıntı, liste, ortalanmış satır, resim yazısı ve yatay sayfa değişmez; bölümleri tanınmayan belgede metne dokunulmaz |
| AC-W6.02-5 | Z | Birden çok yazı tipi ya da punto içeren paragrafta Arapça kelimeler değişmez, öteki kelimeler tek tek uydurulur; sayısı bildirilir (taklit Word) |
| AC-W6.02-6 | Z | Uygulanan plan ikinci denetimde fark bırakmaz (beş dergi) |
| AC-W6.02-7 | Z | Öz, geniş özet, anahtar kelime ve makale uzunluğu derginin sayım kapsamıyla denetlenir; eksik bölüm bildirilir; metin değiştirilmez |
| AC-W6.02-8 | Z | Sayfa düzenini ya da stilleri açmayan Word'de elle yapılacak yazılır, yapılmış gösterilmez |
| AC-W6.02-9 | Z | Seçilen dergi belgeyle kaydedilir |
| AC-W6.02-10 | Z | Gerçek Word'de (Windows M365) gerçek bir makalede denenmiş. **Karşılanmadı:** kullanıcının ilk denemesinde (beta.3.26, Cumhuriyet İlahiyat, Word sürümü bilinmiyor) ana metin değişti, dipnotlar değişmedi; düzeltme gerçek Word'de denenmedi |
| AC-W6.02-12 | Z | Dipnot ve sonnotlar paragraf paragraf okunur ve uydurulur; elle ya da başka stille biçimlenmiş dipnot da değişir, sayısı önizlemede ve sonuçta yazılır |
| AC-W6.02-13 | Z | Derginin giriş sayfası (başlıklar, yazar ve makale bilgisi, Öz, Abstract, anahtar kelimeler; istiyorsa beyanname ve geniş özet) derginin sırası ve biçimiyle belgeye eklenir; belgede bulunan bölüm işaretsiz gelir, var olan metin değişmez, boş alan köşeli parantezle kalır, bilgi uydurulmaz |
| AC-W6.02-14 | Z | Yazar bilgisini makalede istemeyen dergide (Cumhuriyet, Akademik Siyer) yazar alanı sunulmaz; yazar bilgisi yalnız bu bilgisayarda saklanır |
| AC-W6.02-15 | Z | Başlık 1–3 stillerinin kendisi de derginin biçimine göre ayarlanır ve siyah yapılır (sonradan eklenen başlık uygun gelir); giriş sayfasındaki bölüm başlıkları Başlık 1 stilindedir, belgenin Başlık 1'i numaralıysa ve makale adlarında Normal kalır |
| AC-W6.02-16 | Z | Ana metin, Öz, Abstract ve Kaynakça paragrafları Künye'nin dört stiline ("Künye Ana Metin", "Künye Öz", "Künye Abstract", "Künye Kaynakça") bağlanır; stiller derginin biçimindedir, dergi değişince değişir. Stil verilirken italik, kalın ve Arapça ibare korunur (taklit Word). Yalnız Normal stil isteyen dergide (Akademik Siyer) ve WordApi 1.5 olmayan Word'de yalnız biçim uydurulur |
| AC-W6.02-17 | Z | Künye kaynakçayı yenileyince Künye Kaynakça stilinin girinti ve aralığı kalır |
| AC-W6.02-18 | Z | Giriş sayfasının sonucu ve hatası düğmenin yanında görünür; Word'ün reddettiği adım (stil, tablo, sayfa sonu) ötekileri durdurmaz ve adıyla yazılır (taklit Word) |
| AC-W6.02-19 | Z | Dergi listesi Türk alfabesine göre sıralıdır; ESCI'deki ilahiyat dergileri listededir, her derginin dizini ve okunduğu tarih yazılır |
| AC-W6.02-20 | Z | Şablonunda üst ve alt yazı olan dergide bunlar da eklenir (sayfa numarası Word alanıdır, ilk ve çift sayfa ayrılır); belgede olan üst yazıya dokunulmaz ve adıyla bildirilir; dergi istemiyorsa eklenmez |
| AC-W6.02-21 | Z | Başka dergi seçilince Künye'nin önceki dergi için eklediği giriş, tablo ve üst yazı kaldırılır; kullanıcı içine yazdıysa önce yazdıkları gösterilir ve sorulur; belgenin kalanı değişmez (taklit Word) |
| AC-W6.02-22 | Z | TR Dizin'deki ilahiyat dergileri listededir; okunamayan ya da çelişen kural derginin notunda yazar, tahmin edilmez; giriş sayfası derginin kendi kurallarıyla denetlenince fark vermez; Künye'de olmayan bir atıf sistemi isteyen dergide atıf stiline dokunulmaz |
| AC-W6.02-23 | Z | Seçilen şablon dosyasıyla makale derginin kendi dosyasına yerleşir: kâğıt, kenar, kesimler, üst/alt yazılar ve giriş sayfaları (bütün diller, tablolar, `*` dipnotları) şablondakiyle aynıdır; hazırlanan dosya yeniden okunarak karşılaştırılır ve fark varsa adıyla yazılır | `test/dergisablon.test.ts`; `scripts/dergi-smoke.mjs`; gerçek Word'de bekliyor |
| AC-W6.02-24 | Z | Yerleştirme açık belgeyi değiştirmez; makalenin hiçbir paragrafı ve dipnotu kaybolmaz (kaybolursa dosya verilmez); yerini bulamayan satır bildirilir; Künye atıf denetimleri korunur | aynı |
| AC-W6.02-25 | Z | Künye ile gelen her şablon makaleyi alır ve denetimlerden geçer; dosya özeti listedekiyle aynıdır; belge özelliği, yorum, yazı tipi ve makro taşımaz | `test/dergi-sablonlar.test.ts` |
| AC-W6.02-26 | Z | Şablonu Künye'de olan dergide dosya istenmez; olmayanda açık belgede düzenleme öne gelir, dosya eklemek isteğe bağlıdır; kullanıcı kendi şablonunu ekleyip hazır olana dönebilir, seçim hatırlanır; kullanılmış şablon çevrimdışı açılır, indirilemeyen açıklanır | `scripts/dergi-smoke.mjs`; gerçek Word'de bekliyor |
| AC-W6.02-11 |  | Kullanıcının verdiği Word şablonundan kural okuma; daha çok dergi |
| AC-W6.02-27 | Z | Şablonda anahtar kelime yeri yoksa her dilin anahtar kelimeleri kendi özünün hemen altına, özün biçiminde yazılır |
| AC-W6.02-28 | Z | Şablonun örnek makale adı kaç yerde geçiyorsa (kapak, öz üstü) hepsine makalenin o dildeki adı yazılır |
| AC-W6.02-29 | Z | Yazara yönelik kırmızı açıklamalar ve uyarı listesi çıkarılır ve sayısıyla bildirilir; doldurulacak bölümün açıklaması, "…" gibi doldurulacak satırlar ve derginin ayırdığı yerler kalır |
| AC-W6.02-30 | Z | Şablon yazar kimliği istemiyorsa ve yazar yeri yoksa ad, dipnotu ve dosya özelliğindeki ad kopyadan çıkar, kullanıcıya söylenir |
| AC-W6.02-31 | Z | Bir derginin biçiminden ötekine geçince öncekinin stili kalmaz: yerleştirilen dosyada eski özel paragraf stili ve kullanılmayan stil bulunmaz; açık belgede yeni derginin söylemediği ölçü ilk hâline döner; yazarın italiği ve Arapçanın görünümü korunur |

## E0.01 — Proje hafızası

| Kimlik | Z | Kriter |
| --- | --- | --- |
| AC-E0.01-1 | Z | CLAUDE.md, AGENTS.md, ROADMAP, ARCHITECTURE, ACCEPTANCE, PROGRESS, BENCHMARKS, TEST-REPORT, KNOWN-ISSUES, CHANGELOG depoda |
| AC-E0.01-2 | Z | Her iş paketinin kalıcı kimliği ve bağımlılığı ROADMAP'te, statüsü PROGRESS'te |
| AC-E0.01-3 | Z | Mevcut katalog günlüğü ve önceki belgeler korunmuş, yeni dosyalardan bağlanmış |

## E1 — Teknik sağlamlaştırma

| Kimlik | Z | Kriter |
| --- | --- | --- |
| AC-E1.01-1 | Z | Denetim raporu (`docs/AUDIT-E1.md`): her modül için incelenen dosyalar, bulgular, önem dereceleri |
| AC-E1.01-2 | Z | Her bulgu KNOWN-ISSUES'ta kimlikli ve bir iş paketine bağlı |
| AC-E1.01-3 | Z | Güvenlik yüzeyi listelenmiş: HTML'e yazılan dış veri, içe aktarılan dosyalar, ağ istekleri, belgeye yazılan veri |
| AC-E1.02-1 | Z | `npm audit --omit=dev` yüksek ve kritik uyarı vermez |
| AC-E1.02-2 | Z | CI'da bağımlılık denetimi adımı; yüksek/kritik uyarıda başarısız olur |
| AC-E1.03-1 | Z | Belgeye varsayılan olarak yalnız o belgede atıf yapılan (ve kaynakçaya elle eklenen) eserler yazılır; testle |
| AC-E1.03-2 | Z | Elle silme açık onay ister. Otomatik kaldırma yalnız AC-ATIF-22 koşullarında yapılır. |
| AC-E1.03-3 | Z | Teslim temizliği ve "Düz Metne Çevir" sonrası belgede kütüphane kopyası ve atıf durumu kalmaz (kullanıcıya seçenek sunulur); testle |
| AC-E1.03-4 | Z | Eski belgelerdeki tam kopyadan geri yükleme çalışmaya devam eder |
| AC-E1.03-5 | Z | Pencere açılışında kütüphane değişmediyse belgeye yazım yapılmaz; testle |
| AC-E1.03-6 | Z | Belgedeki başka bir kütüphaneden gelen kayıtlar kullanıcıya listelenmeden ve onay alınmadan kütüphaneye eklenmez (kütüphane boşken geri yükleme hariç); testle |
| AC-E1.03-7 | Z | Kalıcı silinen kayıtlar belge kopyasından geri gelmez; testle |
| AC-E1.04-1 | Z | Senaryolar testli: IndexedDB silinmesi, belge kopyasından geri yükleme, iki bilgisayarda çakışan değişiklik, yarım kalan toplu işlem, geri yükleme noktasına dönüş |
| AC-E1.04-2 | Z | Hiçbir senaryoda kayıt sessizce kaybolmaz; kayıp olasılığı kullanıcıya söylenir |
| AC-E1.05-1 | Z | Kılavuz kaynakça örneklerinin okunabilenlerinin hepsi birebir, ya da her fark kılavuzla gerekçelendirilmiş istisna |
| AC-E1.05-2 | Z | Serbest künyede cilt ve sayı ≥ %95, yazar ≥ %99 (raporun örnekleminde) |
| AC-E1.05-3 | Z | Klasik müellif adları (künye, nesep, nisbe, lakap) için test kümesi; atıfta esas ad DİA'ya uygun |
| AC-E1.06-1 | Z | Kararlı ve deneme kanalları ayrı adreslerde; kullanıcı kanal seçebilir |
| AC-E1.06-2 | Z | Her kararlı sürüm etiketli, sürüm notu CHANGELOG'da ve GitHub Releases'te |
| AC-E1.06-3 | Z | Bir önceki kararlı sürüme dönüş belgelenmiş ve denenmiş |
| AC-E1.06-4 | Z | Otomatik iş akışları (Wikidata, katalog) kararlı kanala onaysız yayın yapmaz |
| AC-E1.06-5 | Z | Taklit Word smoke testleri CI'da çalışır ve başarısızlıkta yayını durdurur |
| AC-E1.07-1 | Z | Windows ve Mac betikleri en az bir gerçek makinede baştan sona çalıştırılmış, sonuç kaydedilmiş |
| AC-E1.07-2 |  | İmzalı dağıtım ve Microsoft Marketplace için gereksinim ve maliyet raporu |
| AC-E1.08-1 | Z | `docs/WORD-DENEME.md` §5 listesinin her maddesi için gerçek Word sonucu (sürüm, işletim sistemi, tarih) |
| AC-E1.08-2 | Z | En az bir büyük tez kopyasında (≥ 1.000 atıf) atıf ekleme, düzenleme, taşıma, kaynakça |
| AC-E1.09-1 | Z | Klavye kısayolları Windows ve Mac'te gerçek Word'de çalışır |
| AC-E1.10-1 | Z | Not temizleyicisi iç içe (≥5 kat) izinsiz etiket, olay öznitelikleri, `javascript:` bağlantı, SVG/MathML ve bilinen XSS kalıplarından oluşan test kümesinde hiçbir çalıştırılabilir içerik bırakmaz; testler Chromium'da (smoke) da koşar |
| AC-E1.10-2 | Z | Arayüzde dış veriden gelen bütün `href`/`src` değerleri tek süzgeçten geçer; yalnız `https:`, `http:`, `mailto:` (ve uygulamanın kendi `blob:` adresleri) kabul edilir; testle |
| AC-E1.10-3 | Z | Künye ve Vefeyât pencerelerinde CSP (`script-src` yalnız kendi kaynağı ve Office.js, `object-src 'none'`, `base-uri 'none'`); smoke ihlal raporlamadan geçer |
| AC-E1.10-4 |  | CSP gerçek Word'de (Windows, Mac, Online) pencerenin yüklenmesini bozmaz (statü: Gerçek ortam doğrulaması bekliyor) |
| AC-E1.11-1 | Z | Dipnot çevirisi her hedef dipnotun metnini taramadaki metinle karşılaştırır; tutmayanlara yazmaz ve listeler; taklit Word testinde tarama sonrası eklenen dipnot hiçbir dipnotu bozmaz |
| AC-E1.11-2 | Z | Dipnot eklenemeyen konumda (metin kutusu, üstbilgi, yorum) atıf ya izlenen biçimde eklenir ya da kullanıcıya söylenerek eklenmez; izlenmeyen atıf oluşmaz |
| AC-E1.11-3 | Z | Dipnot + sonnot + gövde atıflı belgede "ilk atıf" sırası belge sırasıdır ya da karışık kullanım uyarıyla engellenir; testle |

## E2 — Performans

| Kimlik | Z | Kriter |
| --- | --- | --- |
| AC-E2.01-1 | Z | Sentetik 1.000 / 5.000 / 20.000 atıflık belge üreticisi ve ölçüm betiği depoda |
| AC-E2.01-2 | Z | Künye işlem maliyeti (biçimleme, plan, durum kaydı) Word'den ayrı ölçülüp BENCHMARKS'ta |
| AC-E2.01-3 | Z | Gerileme eşikleri testlerde |
| AC-E2.01-4 | Z | Denetimdeki taban ölçüm (1.000: 1,3 sn, 5.000: 17 sn, 10.000: 67–77 sn; `docs/AUDIT-E1.md` §2) aynı betikle yeniden üretilebilir |
| AC-E2.01-5 | Z | Sayfa profilleri (100–1.500 tahmini sayfa) ve atıf profilleri (100–20.000) tohumlu üreticiyle; çok kaynaklı dipnot, çok ciltli eser, yazma eser varak atfı, yoğun Türkçe/Arapça metin içerir; kullanıcı verisi içermez |
| AC-E2.01-6 | Z | Çekirdek, taklit Word ve gerçek Word sonuçları ayrı kategorilerde; her sonuçta ortam (commit, donanım, Node/tarayıcı, Word sürümü) ve ortalama, P50, P95, P99 (n ≥ 100), en kötü |
| AC-E2.01-7 | Z | Pencere içi ölçüm kaydı: Word gidiş-dönüş süresi ve sayısı, Künye işlem süresi, IndexedDB, belge ayarı ve CustomXML yazımı ayrı; panoya kopyalanabilir; davranışı değiştirmez (smoke ve birim testleri geçer) |
| AC-E2.01-8 | Z | Gerçek Word için deneme belgeleri (`npm run bench:docx`) ve ölçüm protokolü; sayfa sayısının Word'de doğrulanacağı yazılı |
| AC-E2.01-9 | Z | Taban ölçüm, darboğazlar ve önerilen optimizasyon sırası BENCHMARKS'ta; iyileşme iddiası yok |
| AC-E2.02-1 | Z | Gerçek Word'de B-04, B-05, B-06 ölçülmüş; Word ve Künye süreleri ayrı |
| AC-E2.03-1 | Z | B-04 < 1 sn (5.000 atıflık belgede, gerçek Word) |
| AC-E2.04-1 | Z | B-06 1–2 sn (20.000 atıflık belgede); sonuçlar tam güncellemeyle birebir aynı (eşdeğerlik testi) |
| AC-E2.05-1 | Z | Üç kip arayüzde, kip değişince sonuçların tutarlılığı testli |
| AC-E2.06-1 | Z | B-01 ve B-03 ≈100 ms; yerleşik katalogda ilk sonuç süresi ölçülmüş |
| AC-E2.03-2 | Z | Sıcak motorla yeni dipnotun Künye maliyeti (plan + citeproc) 5.000 atıfta < 300 ms (çekirdek); Word'e yazma ayrıca ölçülür; ağ ve masaüstü uygulaması gerekmez |
| AC-E2.03-3 | Z | Uzun belgede motor soğukken (pencere yeni açıldı) eklenen atıf beklemeden yazılır, geçici olarak işaretlenir ve hesap bitince düzene girer |
| AC-E2.04-2 | Z | Artımlı motor her adımda taze tam çalışmayla birebir aynı: rastgele ekleme/silme/taşıma/düzenleme/veri değişikliği dizileri (İSNAD dipnotlu, metin içi, İngilizce İSNAD, Chicago, APA) ve İSNAD 2 kılavuzunun örnek eserleri; atıflar ve kaynakça (`test/incremental.test.ts`) |
| AC-E2.04-3 | Z | Kenar durumları testli: ilk atıftan önce ekleme, ilk atfı silme, taşıma, a.mlf. gelip gitmesi, aynı müellifin eserleri, çok kaynaklı dipnot, aynı dipnotta iki atıf, ad ayrıştırması, kaynak verisi, stil değişikliği, elle düzenlenmiş atıf, sıralanmamış kaynakça |
| AC-E2.04-4 | Z | Tam çalışmaya dönüş koşulları kodda tek yerde (`needsFull`), nedeni ölçüm kaydında; tam çalışma yeni citeproc örneğiyle; uzun belgede dilimli, iptal edilebilir, araya giren çalışmada kendini geçersiz sayar |
| AC-E2.04-5 | Z | Değişiklik yoksa citeproc çağrılmaz, kaynakça önbellekten gelir, belge ayarı yeniden kaydedilmez, kısaltmalar listesi yeniden hesaplanmaz |
| AC-E2.05-2 | Z | Hızlı yazımda geçici atıflar üstte sayısıyla bildirilir, belge ayarında saklanır (yeniden açılınca kaybolmaz), "Şimdi kesinleştir" ve yazıma ara verilince düzene girer (smoke) |
| AC-E2.05-3 | Z | Nihai denetim baştan hesaplar, bütün atıfları ve kaynakçayı yazar, artımlı güncellemelerle farkı sayıyla bildirir (smoke: fark 0) |
| AC-E2.06-2 | Z | Atıf önizlemesi belgedeki atıf sayısından bağımsız (ayrı citeproc örneği): 5.000 atıfta ≈100 ms altında (çekirdek) |
| AC-E2.07-1 | Z | Aynı belge ve kaynaklarla Zotero karşılaştırması: yöntem ve sonuç |
| AC-E2.02-2 | Z | Kullanıcının Windows'ta çalıştırabileceği paket: 700 sayfa/5.000 atıf ve 1.500 sayfa (10.500 ve 20.000 atıf) yapay belgeler, işaretli senaryo noktaları (başa/ortaya/sona ekleme, ilk atıftan önce ekleme, ilk atfı silme, taşıma, cilt/sayfa, çok kaynaklı dipnot, kaynakça, elle düzenleme), ölçüm aracı, kılavuz; kullanıcının tezi kullanılmaz |
| AC-E2.02-3 | Z | Her işlemde iki süre ayrı: yazılabilir an ve bütün güncellemelerin bittiği an; Word'ün donmaları ayrıca kaydedilir; Künye'nin Word payı ve kendi payı ayrı |
| AC-E2.02-4 | Z | Doğruluk denetimi gerçek Word'de: her adımın beklenen dipnot metinleri Künye'nin çekirdek motorundan üretilir ve taklit çevirmenin üreticinin verisiyle aynı metni verdiği testlidir (`test/realword.test.ts`); Nihai denetimde fark 0; elle düzenlenen dipnotlar korunur |
| AC-E2.02-5 | Z | Kapatıp açma, uzun süreli yazım (eklentisiz taban çizgisiyle), bağlantısız çalışma (pencere açıkken ve Word bağlantısız açılınca), OneDrive'daki belge senaryoları kılavuzda; sonuçlar ölçülmeden statü "Gerçek ortam doğrulaması bekliyor" |
| AC-E2.07-2 | Z | Önceki Künye, yeni Künye ve Zotero aynı bilgisayar, Word sürümü, belge içeriği ve stille; Hızlı yazım ve Zotero'nun ertelenmiş güncellemesi tam otomatik güncellemeyle eşdeğer sayılmaz, ayrı tabloda |

## Denetim bulgularının kapanması

| Kimlik | Z | Kriter |
| --- | --- | --- |
| AC-E1.01-4 | Z | E1 evresi, P0 ve P1 statülü KI kayıtlarının hepsi "Giderildi" ya da kullanıcı onaylı "Kabul edildi" olmadan tamamlanmış sayılmaz |

## E3–E6 ve K

E3.* ve E5.08/E5.09 kriterleri 2026-12-16'dan beri askıdadır (ADR-0007); kayıt için korunur.

Kriterler iş paketi "Planlandı" statüsüne geçerken bu dosyaya eklenir. Genel şartlar:
bibliyografik ve biyografik veri kaynaklandırılır; ihtilaflı bilgi işaretlenir; yapay zekâ isteğe
bağlıdır; Word eklentisinin temel işlevleri masaüstü uygulamasına bağımlı değildir.

### E3.01 — Ortak çekirdek (Adım 7'de yazıldı)

| Kimlik | Z | Kriter |
| --- | --- | --- |
| AC-E3.01-1 | Z | Çekirdeğin yeniden kullanılabilirlik oranı ölçülür ve belgelenir (satır, katman, yetenek başına) |
| AC-E3.01-2 | Z | `src/core` ve `vefeyat/src/core` Office.js, DOM, IndexedDB, tarayıcı depolaması ve eklenti kodu kullanmaz; derlemede (`npm test`) denetlenir |
| AC-E3.01-3 | Z | Masaüstü prototipi çekirdeği değiştirmeden kullanır; aynı girdiyle atıf ve kaynakça çıktısı Node, iki kabuk ve eklentide aynıdır |
| AC-E3.01-4 | Z | Çekirdeğe taşınan modüllerde davranış değişmez (mevcut testler gevşetilmeden geçer); yeniden yazım yapılmaz |
| AC-E3.01-5 |  | Vefeyât'ın platform yüzeyi taşımayan eklenti modülleri çekirdeğe taşınır (onaydan sonra) |

### E3.02 — Fizibilite: kabuk, veri tabanı, eşitleme, iletişim (Adım 7'de yazıldı)

| Kimlik | Z | Kriter |
| --- | --- | --- |
| AC-E3.02-1 | Z | Electron ve Tauri aynı iş yüküyle prototiplenir; açılış, bellek, kurulum boyutu aynı makinede ölçülür; Windows, macOS ve Linux sonuçları ayrı yazılır, ölçülmeyen platform ölçülmedi diye yazılır |
| AC-E3.02-2 | Z | Yeniden kullanım, güvenlik, geliştirme kolaylığı, platform uyumu, bakım/dağıtım maliyeti gerekçeli karşılaştırılır; teknoloji kararı ölçüm olmadan verilmez ve kullanıcı onayı bekler |
| AC-E3.02-3 | Z | SQLite + tam metin araması, eklentinin aramasıyla aynı sonuç sırasını verir (Türkçe İ/ı, Arapça transkripsiyon); 10.000, 50.000, 200.000 kayıtta ölçülür |
| AC-E3.02-4 | Z | Eşitleme: kalıcı kimlik, şema sürümü, alan düzeyinde çakışma, mezar taşı, çevrimdışı birikim, yarıda kalan tur, aynı kaydın iki tarafta değişmesi, anahtar çakışması, üç kopya yakınsaması otomatik testlidir; hiçbir senaryoda değer sessizce kaybolmaz |
| AC-E3.02-5 | Z | Şema geçişi başarısız olursa veri tabanı değişmez; geçiş öncesi kopyadan geri dönülür (test) |
| AC-E3.02-6 | Z | Yerel iletişim: izinsiz origin, DNS yeniden bağlama, CSRF, jetonsuz/kapsam dışı/geri alınmış jeton, eşleştirme kodu deneme, sahte sunucu reddedilir (test); yabancı origin gerçek tarayıcıda engellenir |
| AC-E3.02-7 | Z | Masaüstü kapalı ya da kurulu değilken eklenti beklemez ve temel işlevleri çalışır (keşif kısa zaman aşımıyla null döner) |
| AC-E3.02-8 | Z | Word Online, WebView2 ve WKWebView'den yerel API'ye erişim gerçek Word'de denenir; erişilemeyen ortam için dosya paketi yolu tanımlıdır |
| AC-E3.02-9 | Z | Mimari kararlar ADR olarak yazılır ve "Önerildi" statüsünde kullanıcı onayına sunulur; onaysız projeye uygulanmaz |
| AC-E3.02-10 | Z | KI-066 denemesi yalnız deneme kanalında görünür; kararlı kanalın arayüzü ve CSP'si değişmez (smoke) |
| AC-E3.02-11 | Z | Deneme raporu kullanıcı verisi içermez; masaüstü deneme uygulaması yalnız eklentinin yayın origin'ini kabul eder, yabancı origin tarayıcı izni olsa bile 403 alır ve eşleşemez (birim + uçtan uca) |
| AC-E3.02-12 | Z | Masaüstü deneme uygulaması Windows ve macOS için kurulumsuz paketlenir; açılışı ve origin denetimi CI'da sınanır; kullanıcı kılavuzu ve sonuç formu vardır (`docs/KI-066-DENEME.md`) |

### E3.03–E3.04 — Künye Masaüstü ilk sürümü (Adım 8'de yazıldı)

Tahkik, argüman ve yapay zekâ modülleri kapsam dışıdır. "Doğrulandı" yalnız sınanan ortam için
yazılır (Linux kabı, Windows GitHub sanal makinesi); kullanıcının bilgisayarı ayrıca yazılır.

| Kimlik | Z | Kriter |
| --- | --- | --- |
| AC-E3.04-1 | Z | Eklenti yedeği (Künye yedeği) masaüstüne taşınır; kaynak, koleksiyon, kayıtlı arama sayısı taşıma sonrası doğrulanır ve kullanıcıya gösterilir; taşıma öncesi masaüstü veri tabanının kopyası alınır |
| AC-E3.04-2 | Z | Dış kütüphane aktarımı: Zotero RDF, CSL JSON, BibTeX, RIS içe; Künye yedeği, RDF, CSL JSON, RIS, BibTeX, BibLaTeX, CSV dışa. Gidiş-dönüşte başlık, yazar, tarih, koleksiyon ve etiket korunur (test) |
| AC-E3.04-3 | Z | Kaynak oluşturma/düzenleme, koleksiyon ve alt koleksiyon (döngü reddi, silmede kaynak korunur), etiket (yeniden adlandırma), kayıtlı arama, mükerrer bulma ve birleştirme (diğerleri çöpe), çöp ve geri alma |
| AC-E3.04-4 | Z | Başlangıçta kütüphanenin tamamı yüklenmez: liste sayfa sayfa (200) ve sanal kaydırmayla gelir; arama dizinlidir (FTS5); ağır iş arayüz sürecinde değil işçi süreçtedir. 100.000 kaynakta ilk sayfa, sıralama değişimi ve arama ölçülür |
| AC-E3.04-5 | Z | Süreç yalıtımı: arayüz sandbox'ta, Node erişimsiz, CSP'li; arayüzden yalnız izin listesindeki yöntemler çağrılır, başka çerçeveden gelen istek reddedilir; ağ istekleri (çevrimiçi katalog izni dışında) engellenir (uçtan uca) |
| AC-E3.04-6 | Z | Çevrimdışı: kaynak yönetimi, DİA (paketli), Vefeyât, atıf/kaynakça önizlemesi (İSNAD, "a.g.e." yok) ağsız çalışır; kitap ve makale kataloğu yayın adresinden indirilen parçalarla ya da önbellekten (çevrimiçi katalog ayarla kapatılabilir) |
| AC-E3.04-7 | Z | Ekler: dosya kütüphane klasörüne kopyalanır, PDF Künye içinde (yalıtılmış pencere) ya da sistemde açılır; yalnız http(s) bağlantı; çöpten kalıcı silmede ek dosyaları da silinir; ek yolu kütüphane klasörü dışına çıkamaz |
| AC-E3.04-8 | Z | Yedekleme: günlük otomatik yedek, tam yedek (veri tabanı + ekler), bozuk yedek reddi, geri yüklemeden önce mevcut verinin yedeği; geri yükleme sonrası uygulama yeni veriyle açılır |
| AC-E3.05-1 | Z | Word eşitlemesi (dosya paketi): Word'ün yedeği üç yollu birleştirilir; iki tarafta değişen alan sessizce kaybolmaz, çakışma iki değeriyle kullanıcıya sorulur; Word'de silinen ve masaüstünde değişmemiş kaynak çöpe taşınır; alıştan önce otomatik yedek alınır |
| AC-E3.05-2 | Z | Word'e verilen paket eklentinin mevcut içe aktarma kuralıyla alınır; Word'de paket hazırlandıktan sonra yapılan düzenleme paketle ezilmez (test, eklenti kodu değişmeden) |
| AC-E3.05-3 | Z | Masaüstü kapalıyken ya da kurulu değilken Word eklentisi aynen çalışır (eklentide masaüstüne bağımlılık yok; dosya paketi isteğe bağlı) |
| AC-E3.05-4 | Z | Periyodik eşitleme (ADR-0004 ek karar): eklenti hiçbir kullanıcı işinde masaüstünü beklemez; ilk tur açılıştan ≈30 sn sonra, sonra ayarlanan aralıkla (kapalı / 15 dk / 1 saat / elle); masaüstüne ulaşılamazsa aralık katlanarak uzar, hata penceresi çıkmaz |
| AC-E3.05-5 | Z | Tur yalnız boşta çalışır: atıf ekleme ya da belge güncelleme sürerken başlamaz, sürmekteyse parça arasında durur; bağlantı zaman aşımı 1,5 sn (taklit Word testinde masaüstü yavaş/kapalıyken atıf ekleme süresi değişmez) |
| AC-E3.05-6 | Z | Yalnız fark taşınır (imleç); eklentiye 200 kayıtlık parçalar ayrı kısa işlemlerle yazılır; ilk tur eklentinin bütün kütüphanesini masaüstüne taşır ve sayılar doğrulanır |
| AC-E3.05-7 | Z | İki tarafta eklenen ve düzenlenen kaynak öbür tarafta görünür; aynı kaynak iki tarafta ayrı eklendiyse (DOI, ISBN ya da yazar+başlık+yıl) birleştirme önerilir, kendiliğinden birleştirilmez; silme izi ve çakışma kuralları ADR-0004'e uyar |
| AC-E3.05-8 | Z | Hız ölçütü: eşitleme açık/kapalı iken atıf ekleme ve belge güncelleme süreleri `docs/BENCHMARKS.md`'ye yazılır; ölçülebilir fark varsa tamamlanmış sayılmaz. Kendiliğinden eşitleme KI-066 gerçek Word'de doğrulanana kadar kapalıdır |
| AC-E3.04-9 | Z | Windows x64 kurulum paketi: sessiz kurulum, paketli uygulamada uçtan uca, güncelleme (0.1.0 → 0.1.1) sonrası kütüphane yerinde, kaldırmada kullanıcı verisi silinmez, yeniden kurulumda kütüphane açılır (CI, windows-latest) |
| AC-E3.04-10 | Z | Güncelleme: bildirim yalnız https, sürüm karşılaştırması; indirme ve kurulum ayrı ayrı kullanıcı onayıyla; SHA-512 ve boyut doğrulanmadan kurulum çalıştırılmaz (birim test) |
| AC-E3.04-12 | Z | Windows x64 için imzasız beta açıkça belirtilir. Sınanmış paketin boyutu ve SHA-512 özeti ile kalıcı HTTPS adresi masaustu/surum.json üzerinden sunulur. Word kanalları değişmez. |
| AC-E3.04-13 | Z | Yayımlanmış 0.1.1 Windows x64 paketi doğrulanır. 0.1.2 üzerine güncellemede örnek kütüphane korunur, yeni PDF seçimi paketli uygulamada sınanır. Beta bildirimi indirilebilir paketle eşleşir. |
| AC-E3.04-13 | Karşılandı (Windows sanal makinesi) | 48906951741, 10/10 kurulum ve veri koruma kontrolü. Paketli PDF okuyucusu geçti. 48907488111 yayımlanan paketi doğruladı. Kullanıcının bilgisayarında denenmedi. |
| AC-E3.04-11 | Z | Dağıtım raporu: imza (Authenticode, macOS noter onayı), SmartScreen, güvenli kurulum şartları yazılır; denenmemiş işletim sistemi desteklenmiş gösterilmez (`docs/MASAUSTU-DAGITIM.md`) |

### E3.06 — PDF araştırma merkezi (Adım 9A'da yazıldı)

"Doğrulandı" yalnız sınanan ortam için yazılır. Bütün denemeler yapay PDF'lerle yapılır.

| Kimlik | Z | Kriter |
| --- | --- | --- |
| AC-E3.06-1 | Z | Birden çok PDF sekmelerde açılır; iki PDF (ya da aynı PDF) yan yana iki bölmede gösterilir |
| AC-E3.06-2 | Z | Sayfa küçük resimleri, PDF içindekiler (hedef sayfaya gider), yer imleri ve işaretler listesi |
| AC-E3.06-3 | Z | Metin seçilir; seçimden altı renkte işaret, alt çizgi, metne bağlı açıklama; sayfaya bağlı not; konumlar PDF kullanıcı uzayında saklanır (yakınlaştırmadan bağımsız) |
| AC-E3.06-4 | Z | PDF içinde arama sayfa listesi verir ve eşleşen metni sayfada vurgular; kaynaklar arası tam metin araması belgeye göre gruplu sonuç verir, sonuçtan PDF o sayfada açılır |
| AC-E3.06-5 | Z | Arama Türkçe (İ/ı, şapka) ve Arapça (hareke, elif biçimleri, ى/ي, ة/ه) normalleştirmesiyle çalışır; harekeli metin harekesiz sorguyla bulunur |
| AC-E3.06-6 | Z | Seçili pasajdan fiş: pasaj, açıklama, etiket, basılı ve fiziksel sayfa ayrı; atıf önizlemesi seçili stille ve basılı sayfayla ("a.g.e." ve ölüm tarihi yok); fiş listesi |
| AC-E3.06-7 | Z | Fiziksel sayfa ile basılı sayfa ayrıdır: PDF sayfa etiketlerinden eşleme (Roma rakamlı ön sayfalar, numarasız sayfa); kullanıcı düzeltmesi önceliklidir, PDF etiketi onu ezmez; numarasız sayfaya numara uydurulmaz |
| AC-E3.06-8 | Z | PDF bir kaynak kaydına (baskı) bağlıdır; cilt ve eser kimliği belgeye yazılır; çok ciltli eserin ciltleri aynı kaynağa ayrı PDF olarak eklenir ve cilt sırasıyla listelenir |
| AC-E3.06-9 | Z | Özgün PDF değişmez (işlem öncesi ve sonrası SHA-256 aynı); işaretler ayrı saklanır ve taşınabilir dosyaya aktarılıp geri alınır; başka bir PDF'ye özet tutmadan alınmaz |
| AC-E3.06-10 | Z | Büyük PDF belleğe tümüyle alınmaz: okuyucu parça parça okur (açılışta okunan bayt ölçülür), en fazla 10 sayfa çizili tutulur; metin çıkarma sayfa sayfa ve bellek sayfa sayısıyla büyümez |
| AC-E3.06-11 | Z | OCR, metin çıkarma ve dizin atıf motorundan ayrıdır: ayrı süreç/pencere ve ayrı veri tabanı; veri işçisi dizini açmaz; dizin silinirse yeniden kurulur |
| AC-E3.06-12 | Z | Taranmış sayfalar tespit edilir; OCR isteğe bağlıdır, çevrimdışı çalışır (Türkçe, Arapça, İngilizce), sonucu "OCR" diye işaretlenir, sayfanın kendi metnini ezmez, PDF'yi değiştirmez; iş durdurulabilir |
| AC-E3.06-13 | Z | Arayüzden ağa istek yok; OCR penceresi kütüphane çağrısı yapamaz; ek adresi yol dışına çıkamaz (test) |
| AC-E3.06-14 | Z | Performans ölçülür ve yazılır: dizinleme hızı, bellek, açılışta okunan bayt, arama gecikmesi (en kötü durum dahil), OCR süresi; ölçülmeyen ortam ölçülmedi diye yazılır |
| AC-E3.06-15 | Z | Masaüstü katalog sonucundan kayıt eklemeden PDF açılır. Kaynak ayrıntılarında yerel PDF okuyucuda, çevrimiçi PDF tarayıcıda açılır. Eski makalede katalog yalnız istekle aranır. DOI ve web sayfası PDF diye gösterilmez. |

### E3.07 — Künye Connector (Adım 9B'de yazıldı)

Z: zorunlu. Ayrıntı ve sonuçlar: `docs/RAPOR-ADIM-9B.md`.

| Kimlik | Ö | Kriter |
| --- | --- | --- |
| AC-E3.07-1 | Z | Sayfanın kendi üstverisinden künye: Highwire `citation_*` (DergiPark, OJS, yayıncılar), Dublin Core (açık arşivler), schema.org JSON-LD, COinS (kütüphane katalogları); DİA maddesi adresinden tanınır, künyesi yerleşik DİA kataloğundan gelir. Her alanın kaynağı tutulur; sayfada olmayan bilgi yazılmaz; üstverisi olmayan sayfadan künye kurulmaz (birim test; gerçek DergiPark ve DİA sayfası örnekleri) |
| AC-E3.07-2 | Z | Mükerrer önleme: DOI, ISBN, DİA kaydı ya da başlık+ilk yazar+yıl kütüphanede varsa yeni kayıt açılmaz, var olan kayıt gösterilir; yerleşik katalogda (DİA, makale, kitap) eşleşen kayıt varsa onun künyesi önerilir |
| AC-E3.07-3 | Z | Kullanıcı kaydetmeden önce künyeyi görür ve düzeltir; onaysız kayıt yok; düşük güvenli aday açıkça işaretlenir |
| AC-E3.07-4 | Z | PDF yalnız kullanıcı isteğiyle ve yalnız sayfanın bildirdiği http(s) bağlantısından, masaüstü ana süreci tarafından indirilir; içerik `%PDF-` imzasıyla ve boyut sınırıyla denetlenir; oturum çerezi gönderilmez (erişim duvarı aşılmaz) |
| AC-E3.07-5 | Z | İzinler en az: `activeTab`, `scripting`; yalnız `http://127.0.0.1/*` isteğe bağlı; arka planda sayfa okunmaz, takip ve analitik yok, masaüstü dışında hiçbir sunucuya istek yok (manifest ve kaynak denetimi testi) |
| AC-E3.07-6 | Z | Masaüstü köprüsü ADR-0005'e uyar: eşleştirme kodu, eklenti origin'ine bağlı kapsamlı jeton, yalnız 127.0.0.1, Host denetimi; köprü varsayılan kapalıdır, masaüstü ayarından açılır |
| AC-E3.07-7 | Z | Masaüstü kapalıyken künye kaybolmaz: RIS ya da CSL JSON olarak indirilir ya da panoya kopyalanır (Word eklentisi ve masaüstü içe aktarır) |
| AC-E3.07-8 | Z | Chrome ve Edge için aynı MV3 paketi; Firefox için ayrı manifest; denenmeyen tarayıcı desteklenmiş gösterilmez |
| AC-E3.07-9 | Z | Uçtan uca (Playwright, paketlenmemiş eklenti): yerel örnek sayfada aday görünür, düzeltilir, masaüstü köprüsüne kaydedilir; mükerrer ikinci kayıtta yeni kayıt açılmaz |
| AC-E3.07-10 | Z | Ölçüm: çıkarma süresi ve pencerenin açılışı `docs/BENCHMARKS.md`'ye yazılır |

Sonuçlar (2026-12-11, dal `claude/adim-9b-connector`, Linux kabı; gerçek tarayıcı sürümlerinde denenmedi):

| Kriter | Sonuç | Kanıt |
| --- | --- | --- |
| AC-E3.07-1 | Karşılandı (birim + Chromium) | `test/connector/sayfa-kunye.test.ts` 19 test (gerçek DergiPark, DİA örnekleri); uçtan uca okuma |
| AC-E3.07-2 | Karşılandı (birim + Chromium) | `test/masaustu/connector.test.ts`; uçtan uca ikinci kayıtta yeni kayıt yok. 100.000 kayıtta denetim <0,5 ms (kimlik dizini) |
| AC-E3.07-3 | Karşılandı (Chromium) | Uçtan uca: başlık düzeltilip kaydedildi; düşük güven uyarısı birim testte |
| AC-E3.07-4 | Karşılandı (birim + Chromium) | `test/masaustu/guvenli-indirme.test.ts` 19 test; uçtan uca 127.0.0.1 PDF'si reddedildi. Gerçek yayıncı PDF'siyle denenmedi |
| AC-E3.07-5 | Karşılandı | `test/connector/izinler.test.ts` 8 test; uçtan uca ağ isteği denetimi |
| AC-E3.07-6 | Karşılandı (birim + Electron) | `test/masaustu/kopru.test.ts`; uçtan uca: varsayılan kapalı, ayardan açılır/kapanır, yanlış kod, kaldırma |
| AC-E3.07-7 | Kısmen | "Dosya olarak indir" (Künye yedeği) uçtan uca denendi; CSL JSON panoya kopyalama denenmedi; RIS indirme yok (yedek ve CSL JSON var) |
| AC-E3.07-8 | Kısmen | Chrome/Edge ve Firefox paketleri derleniyor; yalnız Playwright'ın Chromium'unda denendi (KI-091) |
| AC-E3.07-9 | Karşılandı (Linux, Chromium) | `connector/test/uctan-uca.mjs` 25/25; araç çubuğu tıklaması ve izin istemi otomasyon dışı |
| AC-E3.07-10 | Karşılandı | `docs/BENCHMARKS.md` "Künye Connector" |

### Adım 11 — Vefeyât ve Künye ID (E4.04, E4.05, E4.06, E5.07; 2026-12-11'de yazıldı)

Z: zorunlu. Karar kaydı: `docs/adr/0006-sahis-eser-otoritesi.md`. Rapor: `docs/RAPOR-ADIM-11.md`.
Vefeyât'ın bugünkü işlevleri (ölüm tarihi ekleme, yazım denetimi, döküm, dizin, toplu düzeltme,
DİA bağlantıları, EI3) bu adımda değiştirilmez; her paket bunları bozmadan eklenir.

| Kimlik | Ö | Kriter |
| --- | --- | --- |
| AC-11A-1 | Z | Her şahsın değişmez Künye ID'si var: denetim haneli; DİA maddesi olan şahsınki her bilgisayarda aynı (belirlenimci); birleştirmede kayıt silinmez, yönlendirilir |
| AC-11A-2 | Z | Tipli adlar (meşhur, tam, ism, künye, lakap, nisbe, Arapça, Türkçe/İngilizce akademik, varyant); klasik şahıs ad-soyada indirgenmez |
| AC-11A-3 | Z | Doğum ve ölüm tarihi hicrî/milâdî, kesinlik dereceli aralık; farklı rivayetler ayrı ve "ihtilaflı" işaretli; okunamayan tarih uydurulmaz |
| AC-11A-4 | Z | Her bilgi kaynaklı iddia (eser, cilt, sayfa, kesinlik, köken); kaynaksız mezhep/gelenek denetimde bildirilir; reddedilen iddia silinmez |
| AC-11A-5 | Z | DİA kataloğu, Şahıslar tablosu ve Kendi şahıslarım tek modelde birleşir; yeniden aktarma çoğaltmaz; otomatik birleştirme yalnız aynı güçlü dış kimlikle; aynı adlı farklı kişi birleştirilmez |
| AC-11A-6 | Z | DİA, Wikidata, VIAF, ISNI, ORCID kimlikleri doğrulanarak saklanır; çelişen dış kimlik birleştirmeyi engeller |
| AC-11A-7 | Z | Aynı ad ve tarihte farklı dış kimlikler ayrı kalır, kart belirsiz kişiyi seçmez. Aynı kimlikte ad ve tarih kaynakları korunur |
| AC-11A-8 | Z | Büyük tamsayı desteği olmadan eski kimlikler bit düzeyinde korunur. İki ayrı zarfın aynı KP'yi taşıması iki kopyaya da yazılmadan bildirilir |
| AC-11A-9 | Z | Yerel şahıs düzenlemesinde eski kimlik korunur. İsteğe bağlı Kayıt ID sütunu ile ad veya tarih düzeltmesi aynı tablo kimliğine gider. Çakışma sessizce kayıt silmez |
| AC-11B-1 | Z | Teşhis belirlenimci; her puanın gerekçesi var; tek çelişkisiz aday ya da güçlü kanıt + fark varsa kendiliğinden, aksi hâlde kullanıcıya sorulur |
| AC-11B-2 | Z | Bağlam: eser adı, dönem, mezhep, disiplin, yakındaki şahıslar, önceki onaylar ve redler |
| AC-11B-3 | Z | Yalnız istekle seçili paragraf ve desteklenen dipnot/sonnotlar okunur. Gerekçeler gösterilir, seçim ve metin korunur. |
| AC-11C-1 | Z | Şahıs, soyut eser, versiyon/tercüme, baskı/tahkik, yazma nüsha ve pasaj ayrı varlık ve ayrı kalıcı kimlik (IFLA LRM / BIBFRAME eşlemesi ADR'de) |
| AC-11C-2 | Z | Eser ilişkileri: şerh, hâşiye, ta‘lîka, ihtisar, reddiye, tercüme, iktibas, nazm, zeyl, tekmile; ihtilaflı nispet ayrı ve işaretli |
| AC-11C-3 | Z | Cilt/sayfa baskıya özgü; eser birleştirmesi kütüphane kayıt anahtarlarını, dolayısıyla dipnot ve kaynakçayı değiştirmez |
| AC-11C-4 | Z | Katalogla güvenli bütünleşme: katalog kaydı baskı olur (kimlik katalog numarasından); eser kendiliğinden kurulmaz, yalnız önerilir; eski masaüstü eser kaydı kimliğini korur |
| AC-11C-5 | Z | Çelişkili katalog kökeninden baskı kurulmaz. Baskı bağları sessizce el değiştirmez. Yönlendirmeler döngüde durur, ihtilaflı nispet ve ilişki kaynakları korunur |
| AC-11D-1 | Z | Word'de şahıs kartı: biyografi, kendi eserleri ve baskıları, hakkındaki araştırmalar ayrı, biyografik kaynaklar, ilgili fişler; katalog güncellenince yenilenir |
| AC-11D-2 | Z | Aynı eser olabilecek kitap baskıları ayrı kalır. Kullanıcı onayı ile kartta gruplanır, geri alınır. Baskı anahtarları, atıflar ve kaynakça değişmez. |
| AC-11D-3 | Z | Şahıs kartında ilgili notlar ve fişler kaynaklarıyla gösterilir. Açık şahıs bağı ile eser üzerinden ilişki ayırt edilir. Başlıkta geçen adaş ve silinmiş kayıt yanlış bağ kurmaz. |
| AC-11D-4 | Z | Kaynaklı eser nispeti KP üzerinden okunur. Ret ve yönlendirme gözetilir, ihtilaf ve kaynak korunur. Yazar adı tek başına kesin nispet oluşturmaz. |
| AC-11E-1 | Z | Şahıslar arası ilişki yalnız kaynakla (eser, cilt/sayfa, tarih, yer, kesinlik) kaydedilir |
| AC-11E-2 | Z | Anakronizm, kronolojik imkânsızlık ve müellif-eser uyuşmazlığı bildirilir; çağdaşlık görüşme kanıtı sayılmaz, ilişki üretmez |
| AC-11E-3 | Z | Masaüstünde iki katalog şahsı arasında kaynaklı kayıt iki taraftan okunur. Kaynaksız ve imkânsız giriş saklanmaz, silme onaylıdır. |
| AC-11F-1 | Z | Tabakat indeksi yalnız izinli neşirlerden; cilt/sayfa yalnız doğrulanmış; pilot Hanefî fukahâsı; karşılaştırma ve Fiş/Tahkik'e aktarma |
| AC-11F-2 | Z | Yalnız seçilen yerel nüshada Latin ve Arap harfli başlık adayları aranır. Eksik veya değişmiş dizin reddedilir, OCR ve kesilmiş sonuçlar belirtilir |
| AC-11F-3 | Z | En çok üç PDF karşılaştırılır. Onaydan önce KP, cilt ve sayfa doğrulanmış sayılmaz. Kimlik eşlemesi fiziksel sayfayı basılı sayfa yapmaz. Değişmiş pasaj fişe aktarılmaz |
| AC-11F-4 | Z | Kaydedilen fişin pasajı seçili nüshanın güncel metninde ve aynı fiziksel sayfada tekrar aranır. Sayfa ve cilt uyuşmazlığı, eksik eşleme ve OCR açıkça belirtilir. Denetim biyografik kanıt sayılmaz |
| AC-11G-1 | Z | Vefeyât Atlası (masaüstü): ağ, silsile, kronoloji, coğrafya; belirsizlik gizlenmez (sahte kesinlik yok) |
| AC-11G-2 | Z | Kaynaklı ve yönlü hoca-talebe ağında seçili şahıstan silsile izlenir. Çevrimde durur. Çağdaşlık, yer ve kurum ortaklığı yeni bağ üretmez. |
| AC-11G-3 | Z | Kaynaklı kurum, yer, mezhep ve disiplin süzülür. Eserle ilişki ve müellif nispeti ayrı gösterilir. |
| AC-11G-4 | Z | Mevcut Word dökümünde atıf alanı, diğer anılmalar ve kimliği çözülemeyen satırlar ayrılır. Döküm geçicidir, metin diske yazılmaz. |
| AC-11H-1 | Z | DİA, EI3, IJMES yazımları ve Arapça arasında eşleştirme; çağdaş şahısta ORCID |
| AC-11H-2 | Z | Ad modeli meşhur, tam, ism, künye, lakap, nisbe, nesep, Arapça, Türkçe, İngilizce ve Osmanlıca yazımları; her yazımın standardı (DİA, EI3, IJMES, İSNAD) ve kaynağı ayrı. Kaynaksız yazım "kaynaksız" görünür, kaynaksız ya da türetilmiş ad doğrulanmış gösterilmez |
| AC-11H-3 | Z | Alfabeler arası arama: Gazzâlî / Gazali / Ghazali / al-Ghazali / al-Ghazālī / Abū Ḥāmid al-Ghazālī / أبو حامد الغزالي / الغزالي birbirini bulur. Hareke, hemze ve elif, ye/elif maksûre, Farsça harf, şedde, tatvil, yön işareti, uzun ünlü, ʿayn/hemze, harf-i tarif ve güneş harfleri, ibn/bin/b., Ebû/Abū farkı tolere edilir. Özgün yazım değişmez |
| AC-11H-4 | Z | Eşleşme düzeyi (aynı yazım, yazım farkı, alfabeler arası iskelet) gösterilir. İskelet yalnız alfabeler arasında ve "aday" diye kullanılır. Hiçbir eşleşme kayıt birleştirmez, kimlik, anahtar ya da teşhis adayı üretmez |
| AC-11H-5 | Z | Zor olumsuz örnekler ayrı kalır: kardeşler (Ebû Hâmid / Ahmed el-Gazzâlî), aynı nisbeli farklı şahıslar (Ebû Bekir / Fahreddin er-Râzî), Latin harfte aynı iskeletli farklı adlar (Ahmed / Hamîd, Mehmed / Muhammed), çok kısa sorgular |
| AC-11H-6 | Z | Arap harfli metin pilotu: harekeli, tatvilli, yön işaretli, noktalamalı ve Türkçe içinde geçen Arapça adın özgün metindeki aralığı bulunur. Sözcük içi eşleşme sayılmaz. Belge metni değiştirilmez, Word'e bir şey yazılmaz |
| AC-11H-7 | Z | Şahıslarım araması ve şahıs kartı alfabeler arası çalışır. Kartta yazımlar standardı, dili ve kaynağıyla listelenir, kopyalanabilir. Görünüm tercihi mevcut atıfları değiştirmez |
| AC-11H-8 | Z | Dış kaynaklar (ORCID, Wikidata, VIAF, ISNI, OpenAlex, Crossref) lisans, kullanım şartı ve veri kalitesi yönünden değerlendirilir. Belge metni, not, kütüphane ya da kişisel bilgi dışarı gönderilmez. Çevrimdışı çalışma bozulmaz |
| AC-11H-9 | Z | Eşleştirme modülü başlangıç parçasına girmez, tembel yüklenir. Arama maliyeti ölçülür (5.000 şahıs) |
| AC-11P-1 | Z | Word yazım hızını düşürmez; açılışta bütün kayıtlar yüklenmez; tembel, dizinli erişim; ölçüm `docs/BENCHMARKS.md`'de |
| AC-11U-1 | Z | Şahıslarım: Künye'nin Vefeyât sekmesinde (Katalog penceresi) Şahıslar tablosu ve Kendi şahıslarım tek listede; her girdide Künye ID, köken, ölüm tarihi (ihtilaf işaretli), DİA bağlantısı |
| AC-11U-2 | Z | Aynı adlı katalog kaydı yalnız önerilir; "Aynı kişi" ve "Farklı kişiler" kullanıcı kararıdır, geri alınabilir, bu bilgisayarda kalıcıdır ve tam yedeğe girer |
| AC-11U-3 | Z | "Farklı kişiler" denmiş tablo kişisi Vefeyât'ta katalogdaki adaşının yanında ayrı seçenek olarak sunulur; karar yoksa Vefeyât'ın bugünkü davranışı değişmez |
| AC-11U-4 | Z | Otorite kodu yalnız liste ilk çizilirken yüklenir; liste Katalog penceresi kapalıyken hesaplanmaz; pencere önce çizilir, hesap sonra |
| AC-11U-5 | Z | Bağımsız Vefeyât (Künye dışı) eskisi gibi çalışır |
| AC-11U-6 | Z | Şahıs kaydına bilgi ekleme: mezhep, ilmî gelenek, disiplin, şehir (rolüyle), kurum, biyografik kaynak, dış kimlik; kaynak (kütüphaneden ya da elle, cilt/sayfa, https adres) ve kesinlik ile. Mezhep/gelenek kaynaksız eklenemez; dış kimlik doğrulanır; çelişen ikinci kimlik reddedilir |
| AC-11U-7 | Z | Rivayet reddi silmez, işaretler, geri alınabilir; kullanıcı yalnız kendi eklediğini kaldırabilir; ekler kalıcıdır ve tam yedeğe girer |
| AC-11M-1 | Z | SQLite'ta şahıs ve eser ayrı ADR-0004 zarflarında saklanır. Künye ID türü ve denetim hanesi doğrulanır. Aynı kimlikle ikinci kayıt yazılmaz. Kaynaksız mezhep ve gelenek reddedilir. |
| AC-11M-2 | Z | Eski eserler önce tam SQLite kopyası alınarak tek işlemde taşınır. UID, eski alanlar ve PDF bağları korunur. Tekrar çalıştırma, hata ve kopyadan geri dönüş yapay kayıtlarla sınanır. |
| AC-11M-3 | Z | İki depo ve merkez protokolü şahıs ve eserleri taşır. Çelişkili düzenlemeler ve silme/düzenleme iki değeriyle kullanıcıya sunulur. Karar türü, kimliği ve diğer kayıtları bozmaz. |
| AC-11M-4 | Z | Eklenti karar ve eklerinin aktarımı ile sıkı DİA dilimi ADR-0006'da tasarlanır. IndexedDB şeması ve katalog dosyaları korunur. |

Sonuçlar (2026-12-11, dal `claude/adim-11-otorite`, Linux kabı; Şahıslarım arayüzü taklit Word'de denendi, gerçek Word'de denenmedi):

| Kriter | Sonuç | Kanıt |
| --- | --- | --- |
| AC-11A-1 | Karşılandı (çekirdek) | `test/otorite/kimlik-tarih.test.ts` (tek karakter hataları, türetme kararlılığı); `sahis.test.ts` birleştirme/yönlendirme |
| AC-11A-2 | Karşılandı (çekirdek) | `src/core/otorite/sahis.ts` `NameForm`; `modern` yalnız çağdaş şahısta |
| AC-11A-3 | Karşılandı (çekirdek) | `kimlik-tarih.test.ts` (h./m., yaklaşık, yüzyıl, önce/sonra, okunamaz); `sahis.test.ts` ihtilaf |
| AC-11A-4 | Karşılandı (çekirdek) | `kaynak.ts`, `validatePerson`; testler |
| AC-11A-5 | Karşılandı (çekirdek + taklit Word arayüzü) | `sahis.test.ts`: 7.934 DİA satırı, yapay tablo satırları, ikinci aktarmada 0 ekleme; aynı adlı DİA kayıtları birleşmez |
| AC-11A-6 | Karşılandı (çekirdek) | `kimlik-tarih.test.ts` (ORCID/ISNI denetim hanesi, DİA `--` ayırıcısı); `mergeBlocker` testi |
| AC-11A-7 | Karşılandı | `sahis.test.ts`, `kart.test.ts` ters sıra, ayrı DİA bağlantıları, eksik ve farklı tam adlar, değişen tablo, Wikidata |
| AC-11A-8 | Karşılandı (yerel kopyalar) | `kimlik-tarih.test.ts` 512 özet ve 512 rastgele girdi. `masaustu/otorite.test.ts` ikinci depodaki değişmemiş KP, her iki sıra sayacı korunur. Uzlaştırma KI-107 |
| AC-11A-9 | Karşılandı (kimlikli satırlar) | İki `persons.test.ts`, `liste.test.ts` ve taklit Word'de yerel tarih düzeltmesi. Kimliksiz tablo satırları KI-103 |
| AC-11B-1 | Karşılandı (çekirdek) | `eser-iliski.test.ts` teşhis testleri (tek aday, eser kanıtı, belirsizlikte soru, red) |
| AC-11B-2 | Kısmen | Paragraf ve notlardan eser, ad, tarih, mezhep ve disiplin ipuçları ile belge içi onay bağlandı. Yakın şahıs ilişkileri ve belgeler arası kararlar çekirdekte (KI-114) |
| AC-11B-3 | Karşılandı (taklit Word) | Gömülü Vefeyât, dokuz adayla seçili paragraf ve ona bağlı dipnot ile sonnotu kullanır, belge metni korunur |
| AC-11C-1 | Karşılandı (çekirdek) | `eser.ts`; ADR-0006 §1 |
| AC-11C-2 | Karşılandı (çekirdek) | `eser-iliski.test.ts` (şerh zinciri, ihtilaflı nispet) |
| AC-11C-3 | Karşılandı (çekirdek) | `eser-iliski.test.ts` birleştirmede `itemKeys` korunur; ilişkili eserler birleştirilmez |
| AC-11C-4 | Karşılandı (çekirdek) | `katalog.test.ts` (yerleşik `kitap-1` salt okunur); eski masaüstü eserlerinin dönüşümü AC-11M-2 ile sınandı |
| AC-11C-5 | Karşılandı | `katalog.test.ts`, `eser-iliski.test.ts`, masaüstü arayüzünde KB ve KP gösterimi, aramada şahıs kaydı yazılmadığı kontrol edildi |
| AC-11D-1 | Kısmen (taklit Word) | Seçili adın Künye ID'si, rivayetler, biyografik kaynaklar, eserler ve baskılar, ilgili notlar ve fişler. Her açılışta güncel katalogla hesaplanır. Hakkındaki araştırmalar başlık aramasıyla sınırlı (KI-102). Gerçek Word bekliyor |
| AC-11D-2 | Karşılandı (taklit Word) | Öneri, onay, iki ayrı baskı, grubu ayırma. Karar yalnız meta deposunda. Yedekte anahtarlar ve kararlar korunur. `test/otorite/kart.test.ts`, `test/backup.test.ts`, gömülü şahıs kartı |
| AC-11D-3 | Karşılandı (taklit Word) | Açık KP etiketi, eser bağı, silinmiş kaynak, notların istekle okunması, fiş metninin düz yazı olarak gösterimi. `test/masaustu/otorite.test.ts`, gömülü şahıs kartı |
| AC-11D-4 | Karşılandı (taklit Word) | KP ve KE yönlendirmeleri, ret, kaynaksız ve ihtilaflı nispetler, baskının katalog numarası ve kaynak bilgisi. `test/masaustu/otorite.test.ts`, gömülü şahıs kartı |
| AC-11E-1 | Karşılandı (çekirdek) | `checkRelation` kaynaksızı reddeder |
| AC-11E-2 | Karşılandı (çekirdek) | `checkChronology`, `checkWork`, `contemporaneity` testleri |
| AC-11E-3 | Karşılandı (taklit IPC) | `otorite-smoke.mjs` iki yapay şahıs, kaynak zorunluluğu, tarih çelişkisi, iki yönden görüntüleme, silmeyi iptal ve onay |
| AC-11F-1 | Kısmen | KI-097 kararı A. Yerel nüsha karşılaştırması, fiş ve konum denetimi çalışıyor. Gerçek neşir pilotu ve kapsamlı Tahkik modülü bekliyor |
| AC-11F-2 | Karşılandı (yapay veri) | `test/masaustu/tabakat.test.ts` Türkçe ve Arapça başlık, OCR, eksik ve değişmiş nüsha, sınır bildirimi |
| AC-11F-3 | Karşılandı (yapay veri) | `desktop/app/test/otorite-smoke.mjs` iki yapay PDF, gerçek veri ve metin işçileri, taklit IPC. Onay öncesi sıfır fiş. Fiziksel 2, basılı 11, cilt 1. Birimde eşlemesiz sayfa, değişen metin ve konum |
| AC-11F-4 | Karşılandı (pasaj denetimi) | `checkSlip` metin ve sayfa kontrolü, OCR, cilt ve sayfa çelişkileri. Arayüz testi Fişler üzerinden aynı pasajı doğrular |
| AC-11G-1 | Karşılandı (taklit IPC) | `otorite-smoke.mjs` ağ merkezini değiştirir, silsileyi ve ≈ tarihini açar, kurumu süzer |
| AC-11G-2 | Karşılandı | `atlas.test.ts` iki yön, dallanma, çevrim, ilişkisiz çağdaşlar ve kaynaksız kayıt |
| AC-11G-3 | Karşılandı (yerel) | `atlas.test.ts` kaynak denetimi ve reddiye yeri. Masaüstü sınamasında kurum seçimi ve eserin ilişkide gösterimi. KI-116 |
| AC-11G-4 | Karşılandı (taklit IPC) | Mevcut döküm başlığı, atıf, anılma ve eşleşmeyen satır. Döküm sekme kapanınca kalkar. KI-115 |
| AC-11H-1 | Kısmen | Ünsüz iskeletiyle DİA/EI3/IJMES/Arapça aday eşleştirme (testli); ORCID doğrulaması var; çağdaş kayıtların açık kaynaklardan çekilmesi yok |
| AC-11H-2 | Kısmen | Ad türleri ("nesep" eklendi), dil, standart ve kaynak modelde; kartta "kaynaksız, doğrulanmamış" etiketi (`variantsOf`, `ad-ara.test.ts`). Ad ekleme/düzenleme ekranı yok (KI-121) |
| AC-11H-3 | Karşılandı (çekirdek, taklit Word) | `ad-ara.test.ts` Gazzâlî yazımları, Farsça harf, yön işareti, hareke, ibn/b., Ebû/Abū, güneş harfleri. Taklit Word'de "Gazali" ve "الغزالي" araması (smoke 190/190) |
| AC-11H-4 | Karşılandı | Eşleşme düzeyi listede gösterilir; `unify` ve `candidatesFor` eşleşmeden etkilenmez (testli) |
| AC-11H-5 | Karşılandı (testli örnekler) | Kardeşler, aynı nisbeli farklı şahıslar, Latin iskelet, kısa sorgu. Üç ünsüzlük iskelet alfabeler arası rastlantısal aday getirebilir (KI-122) |
| AC-11H-6 | Karşılandı (çekirdek) | `findArabicName` özgün aralık; Word'e bağlanmadı, gerçek Word'de denenmedi |
| AC-11H-7 | Kısmen | Arama ve kartta yazımlar + kopyalama taklit Word'de. Tercih edilen yazım seçimi ve aday karşılaştırma ekranı yok (KI-121) |
| AC-11H-8 | Kısmen | `docs/DIS-KAYNAKLAR-11H.md`; lisans sayfaları ağ politikası nedeniyle okunamadı, pilot yapılmadı |
| AC-11H-9 | Karşılandı (Linux kabı) | Derleme bekçisi geçti; 5.000 şahısta arama ortancası 7,59 ms, anahtar hazırlama 169,8 ms (`bench/ad-ara.ts`) |
| AC-11U-1 | Karşılandı (taklit Word) | `vefeyat/scripts/smoke.mjs` (EMBED) "Şahıslarım" adımları; `test/otorite/liste.test.ts` 11 test |
| AC-11U-2 | Karşılandı (taklit Word) | Smoke: birleştir → yeniden aç → kalıcı → geri al → farklı kişiler → geri al; `test/backup.test.ts` |
| AC-11U-3 | Karşılandı (taklit Word + birim) | Smoke "Vefeyât offers both persons once they are kept apart"; `vefeyat/test/persons.test.ts` |
| AC-11U-4 | Karşılandı | Ayrı parça `chunks/sahislarim-*.js` (24,5 KB); `docs/BENCHMARKS.md` |
| AC-11U-5 | Karşılandı (taklit Word) | Bağımsız Vefeyât smoke 143/143 |
| AC-11U-6 | Karşılandı (taklit Word + birim) | `test/otorite/ek.test.ts` 7 test; gömülü smoke: kaynaksız mezhep reddedildi, kaynaklı mezhep cilt/sayfayla eklendi, bozuk Wikidata kimliği reddedildi |
| AC-11U-7 | Karşılandı (taklit Word + birim) | Smoke: ret → yeniden aç → kalıcı → kaldır / reddi geri al; `test/backup.test.ts` |
| AC-11M-1 | Karşılandı (SQLite) | `test/masaustu/otorite.test.ts`, kalıcılık, özel denetim karakterleri, tür, UID, kimlik ve kaynak denetimi |
| AC-11M-2 | Karşılandı (yapay veri) | Taşıma, yedek hatası, ikinci kayıtta çakışma, işlem geri alma, tekrar ve `restoreInto` ile dönüş. `desktop/app/test/otorite-smoke.mjs` iptal ve onay |
| AC-11M-3 | Karşılandı (yerel ve süreç içi merkez) | İki SQLite kopyası, kapsam, onay aralığı, silme/düzenleme, iki eser ilişkisi ve karar sırasında düzenleme. Derlenmiş arayüzde sürüm seçimi, taklit IPC |
| AC-11M-4 | Karşılandı (tasarım) | ADR-0006 §11–12. Karar ve ek aktarımı ile sıkı dilim üretimi henüz uygulanmadı |
| AC-11P-1 | Kısmen (Linux ve taklit Word) | Derlemede iki girişin doğrudan ve dolaylı statik bağımlılık denetimi, ilk kart ve sonraki arama ölçümü, tablo yenileme testi. Gerçek Word yazım hızı doğrulanmadı. KI-096, KI-104 |

## Adım 2 sonuçları (2026-12-09, dal `claude/adim-2-guvenlik`)

| Kriter | Sonuç | Kanıt |
| --- | --- | --- |
| AC-E1.02-1, -2 | Karşılandı | `npm audit` 0 uyarı; `test.yml` ve `pages.yml`'de `npm audit --audit-level=high` (b3f394b, 0c09f4c) |
| AC-E1.03-1…7 | Taklit Word'de karşılandı | `test/privacy.test.ts`; smoke "belge mahremiyeti" bölümü (2ba8aaf). Gerçek Word bekliyor |
| AC-E1.04-1, -2 | Taklit Word / Chromium'da karşılandı | `test/backup.test.ts`; smoke IndexedDB, yedek, çakışma bölümleri (beec531). Ek dosyaları yedekte yok (KI-043) |
| AC-E1.06-4, -5 | Karşılandı | `wikidata.yml` PR açar; `pages.yml` smoke ve audit geçmeden yayımlamaz (0c09f4c) |
| AC-E1.06-1…3 | Karşılanmadı | KI-008 |
| AC-E1.10-1…3 | Karşılandı | `test/fixtures/xss-vectors.mjs` (34 vektör), `test/safeurl.test.ts`, smoke CSP denetimi (5e997fd) |
| AC-E1.10-4 | Bekliyor | Gerçek Word gerekiyor |
| AC-E1.11-1, -2 | Taklit Word'de karşılandı | smoke dipnot kayması ve metin kutusu (4903722) |
| AC-E1.11-3 | Kısmen (uyarı yolu) | Karışık yerleşimde uyarı; birleşik belge sırası yok (KI-035) |

## Adım 3 sonuçları (2026-12-09, dal `claude/adim-3-akademik`)

Ek kriterler (bu adımda yazıldı):

| Kimlik | Z | Kriter |
| --- | --- | --- |
| AC-E1.05-4 | Z | Dipnotlu kılavuzla her fark ya birebir ya da `guide-differences.json`'da gerekçeli; gerekçe yalnız çıktı kayıtlı çıktıyla aynıysa geçerli |
| AC-E1.05-5 | Z | Denetim listesi (ilk/sonraki, a.mlf., çok cilt, çok kaynak, roller, yazma ve varak, eksik alan, sıralama) birim testlerinde |
| AC-E1.05-6 | Z | Dışa aktarımda taşınamayan bilgiler kullanıcıya sayısıyla bildirilir; dışa aktarım bozuk veride çökmez |
| AC-E1.05-7 | Z | Yeniden içe aktarma ve eşitleme, biçimin taşımadığı kullanıcı verisini silmez; başka programda elle düzenlenmiş atıf korunur |
| AC-E1.06-6 | Z | Deneme kanalı kararlı kütüphaneyi açmaz; site boyutu Pages sınırının altında denetlenir |

| Kriter | Sonuç | Kanıt |
| --- | --- | --- |
| AC-E1.05-1 | Kısmen | Kaynakça 138/144; 6 fark incelendi, ayrı gerekçe kaydı yok (KI-010) |
| AC-E1.05-2 | Karşılanmadı | Yazar 114/115 (%99,1) karşılandı; cilt 28/32, sayı 16/19 eşiğin altında: tek numara tahmin edilmez, belirsiz işaretlenir (KI-011) |
| AC-E1.05-3 | Karşılandı | `test/isnad-checklist.test.ts` (Müslim, Ebû Dâvûd, Teftâzânî, nesep, harf-i tarif) |
| AC-E1.05-4 | Karşılandı | `isnad-report.txt`: 414 karşılaştırma, 94 fark gerekçeli, gerekçesiz 0 (974b91d) |
| AC-E1.05-5 | Karşılandı | `test/isnad-checklist.test.ts` 20 test |
| AC-E1.05-6 | Karşılandı | `test/exportloss.test.ts` (015eeb7) |
| AC-E1.05-7 | Karşılandı (birim) | `test/exportloss.test.ts`, `test/core.test.ts` dontUpdate (5af5b53); gerçek Word bekliyor |
| AC-E1.06-1 | Kodlandı | Kök/deneme ayrı adres ve ayrı eklenti (5b12967); Pages'te çalışmadı |
| AC-E1.06-2 | Bekliyor | Etiket ve GitHub Releases kullanıcı onayıyla; sürüm notu CHANGELOG'da hazır |
| AC-E1.06-3 | Belgelendi, denenmedi | `docs/SURUM.md` §5 |
| AC-E1.06-4 | Kısmen | Etiket konunca `main`'e giden otomatik değişiklikler yalnız deneme kanalına çıkar; `release.json` boşken kök hâlâ `main`'den yapılır |
| AC-E1.06-6 | Karşılandı (yerel) | Deneme derlemesi `derkenar-deneme` kullanır, `data/` üretmez (65 MB); iş akışı 950 MB'ta durur |
| AC-E1.08-1 | Bekliyor | `docs/GERCEK-WORD-KONTROL.md` hazır, satırlar boş |


## Adım 9A sonuçları (2026-12-11, dal `claude/adim-9a-pdf`)

| Kriter | Sonuç | Kanıt |
| --- | --- | --- |
| AC-E3.06-1…4, -6, -9, -12, -13 | Karşılandı (Linux kabı) | `desktop/app/test/pdf-uctan-uca.mjs` 38/38 |
| AC-E3.06-5 | Karşılandı | `test/masaustu/metin.test.ts` (harekeli/harekesiz), uçtan uca şapkasız arama ve Arapça OCR araması |
| AC-E3.06-7 | Karşılandı | `test/pagemap.test.ts`, `test/masaustu/belge.test.ts`, uçtan uca düzeltme |
| AC-E3.06-8 | Karşılandı (birim) | `test/masaustu/belge.test.ts` (ciltler, eser); arayüzde cilt kaydı uçtan uca |
| AC-E3.06-10 | Karşılandı | 800 sayfa: açılışta 180 KB / 2,2 MB; 3.000 sayfa: %3,4 okundu; çizili sayfa ≤10; dizinlemede +3,6 MB |
| AC-E3.06-11 | Karşılandı | Ayrı `metin.cjs` süreci ve `metin-dizini/metin.sqlite`; OCR ayrı pencere |
| AC-E3.06-14 | Karşılandı (Linux kabı) | `docs/RAPOR-ADIM-9A.md`, `docs/BENCHMARKS.md`; Windows ve kullanıcı bilgisayarı ölçülmedi |
| AC-E3.06-15 | Karşılandı (yapay veri) | Katalogdan kayıt eklemeden PDF açma, DOI, istekle PDF bulma ve kaydı koruma Chromium'da taklit dış bağlantı ile doğrulandı. Windows'ta paketli uygulamada çoklu PDF seçimi ve okuyucu geçti (48905943128). Gerçek yayıncı bağlantısı ve kullanıcı bilgisayarı bekliyor. |
