# Performans hedefleri ve ölçümler

### 2026-12-27 — W3.07 kitap adları denetimi (çekirdek, Node)

`node scripts/bench-eseradi.mjs`; 4,13 milyon karakter (DİA'nın kısa tanımları art arda), 13.968 ayrı ad
ve 5.000 yapay kayıt, n=3 ortanca: dizin 1,0 sn, denetim 2,9 sn. Word'den okuma ve italik sorgusu
bunun dışındadır; gerçek Word'de ölçülmedi. `istilah/eserler.json` 0,95 MB (gzip ≈0,26 MB), yalnız
denetim istenince yüklenir.

DİA usulüne çevirinin doğruluğu: hem DİA'da maddesi hem katalogda kaydı olan 363 eserden 356'sında
çevrilen ad DİA başlığıyla büyük-küçük harf dışında harfi harfine aynı; 7'sinde fark var.

### 2026-12-22 — W2.06 hızlı atıf (taklit Word, yerel sunucu)

Boş belge, 6 sorgu, birer kez; Chromium. Ağ gecikmesi yok: gerçek bağlantıda ilk satır daha geç gelir.
Gerçek Word ölçülmedi; uzun belgede (s700) yeniden ölçülmedi.

| Ölçüm | Ortanca | En çok |
| --- | --- | --- |
| Yazmanın bitişinden katalog satırına (180 ms bekleme dahil) | 303 ms | 711 ms (ilk arama) |
| Enter'dan dipnotun belgeye yazılmasına | 20 ms | 28 ms |

### 2026-12-17 — Evre 2: normal atıf eklemede gerileme denetimi

**Taklit Word**, s700 (4.900 atıf, 980 eser). Gerçek Word'de ölçülmedi. Kayıtlar
`bench/results/word-202612171358-abfddd6-s700.*` ve `word-202612171400-abfddd6-s700.*` (Evre 2
kodu, işlenmemiş çalışma kopyasında; kayıttaki commit adı bu yüzden abfddd6); karşılaştırma
`word-202612171229-7878e72-s700.*` (Evre 1 sonu). n=3, ortalama (p50).

| İşlem | Evre 1 | Evre 2 (1. ölçüm) | Evre 2 (2. ölçüm) |
|---|---:|---:|---:|
| yeni dipnot: Word'e yazma | 0,5 | 0,57 | 0,63 |
| yeni dipnot: ardından güncelleme | 158 (158) | 171 (179) | 164 (174) |
| dipnot düzenleme (sayfa) | 89,7 | 85,8 | 95,3 |
| atıf önizleme | 10 | 9,5 | 11 |
| kaynakça oluşturma | 1.156 | 1.137 | — |
| belgeyi denetle | 318 | 344 | — |

Atıf eklemeye Evre 2'nin kattığı iş: atıftan sonra hafızaya bir IndexedDB yazımı (beklenmez)
ve boş öneri listesinde en çok 500 kayıtlık sıralama. Farklar ölçümler arası oynamayla aynı
büyüklükte; ±%15 kapısının (AC-W2-KAPI-2) içinde. Pusula, bölüm okuma, iç gönderme ve
görevler yalnız istendiğinde çalışır; büyük belgede süreleri ölçülmedi (KI-152).

### 2026-12-17 — Kaynakça dilimli (KI-051)

**Taklit Word**, s700 (4.900 atıf, 980 eser, 945 kaynakça girdisi). Kayıt
`bench/results/word-202612171229-7878e72-s700.*`; önceki `word-202612170050-8bec861-s700.*`.
Gerçek Word'de ölçülmedi.

Kaynakça citeproc'un sayfalı kipiyle 50 girdilik dilimlerde yapılır; dilimler arasında pencere
olayları işler. Dilim sırasında belge değişirse yarım kaynakça atılır. Girdisi önceki girdiye
bağlı stillerde (`subsequent-author-substitute`, paralel atıf, kaynak birleştirme) tek parça
yol kalır. Çıktı tek parça yolla aynıdır: dört stil × iki dil ve s700 boyutunda yapay tez
(`test/kaynakca-parcali.test.ts`).

| Kaynakça düğmesi | Önce | Sonra |
|---|---:|---:|
| En uzun ana iş parçacığı görevi | 913 ms | 156 ms |
| Düğmeden mesaja | 967 ms | 1.156 ms |
| CPU (ana iş parçacığı) | — | 1.006 ms |

Toplam süre ≈0,2 sn uzadı (dilimler arası bekleme), pencere donmaz. Çekirdekte yapay tezde en
uzun dilim 49 ms. Açılıştaki ≈580–660 ms'lik görevler kaynakçadan değildir (açılışta belgede
kaynakça yok); KI-051'de kalır.

### 2026-12-17 — Evre 1: atıf motoru, büyük belge (taklit Word)

**Hepsi taklit Word** ölçümüdür: Playwright, Chromium 158 ve sahte Office.js; Word gecikmesi
0 ms/gidiş-dönüş, bu makinede. **Gerçek Word'de ölçülmedi**, bu yüzden hedeflere ulaşıldı
denemez. Word süresi ayrı yazılır, burada 0'dır; gerçek Word'ün gidiş-dönüş süresi bu
tablolara eklenecektir.

Profil: s700, ≈700 sayfa, 4.900 atıf, 980 eser, İSNAD dipnotlu. Kayıtlar:

| Kayıt | Durum |
|---|---|
| `bench/results/word-202612162326-aa16165-s700.*` | önce |
| `word-202612162334-aa16165-s700.*` | kaynakça atlaması sonrası |
| `word-202612170050-8bec861-s700.*` | evre 1 sonu |

Çekirdek deneyi `test/incremental.test.ts` "dipnot numarasını okumayan stiller" testinde
doğrulanır.

Değişiklikler:

- Belgede kaynakça ya da kısaltma listesi yoksa her güncellemede kaynakça hesaplanmaz
  (a90e935).
- Atıf yazma tek Word gidiş-dönüşüdür (önce 2).
- Dipnot numarasını okumayan stillerde (İSNAD 2 dipnotlu ve metin içi: ibid, near-note ve
  first-reference-note-number yok) citeproc'a tek dipnot numarası verilir. İlk dipnotun
  silinmesi ya da başa ekleme artık bütün atıfları yeniden biçimlendirmez (a6d04d2). Çıktı
  numaralı tam hesapla aynıdır: çekirdek deneyinde 4.999 atıfta 0 fark, testte her adımda
  tam motorla karşılaştırma. Chicago (ibid kullanır) ve APA etkilenmez.

**Kullanıcının yazmaya dönebildiği an (S1) ve bütün güncellemenin bittiği an (S2).** Süre,
Atıf ekle tıklamasından ölçülür.

| Senaryo | S1 | S2 |
|---|---:|---:|
| Başa (ilk dipnottan önce, en çok atıf yapılan eser) | 28 ms | 212 ms |
| Ortaya | 20 ms | 202 ms |
| Sona | 22 ms | 207 ms |
| Bir esere ilk atıf | 26 ms | 227 ms |
| Aynı müellifin başka eseri | 32 ms | 188 ms |
| Bir dipnotta iki kaynak | 36 ms | 204 ms |

**İşlemler, önce (aa16165) → sonra (8bec861).**

| İşlem | Önce | Sonra |
|---|---:|---:|
| Yeni dipnot: Word'e yazma (gidiş-dönüş) | 2 | 1 |
| Yeni dipnot: ardından güncelleme | 420 ms | 175 ms |
| Dipnot düzenleme (sayfa) | — | 97 ms |
| Dipnot silme | 341 ms | 101 ms |
| İlk dipnotu silme | (kaynakça atlamasıyla 1.707 ms) | 97 ms |
| Dipnot taşıma (%10 → %90) | 1.168 ms | 96 ms |
| Nihai denetim (baştan, hepsi yazılır) | 708 ms | 94 ms |
| İlk güncelleme (hepsi yazılır) | 771 ms | 88 ms |
| Atıf önizleme (p50 / en kötü) | 5–26 ms | 6,9 / 24,5 ms |
| Kaynak arama (p50 / p95 / ilk) | 7 ms | 5,6 / 9,5 / 263 ms |
| Kaynakça oluşturma (düğmeden mesaja) | 451 ms | 967 ms |

İlk dipnotu silmenin "önce" değeri kaynakça atlamasından sonraki ara kayıttandır.

Kaynakça düğmesi yavaşladı. Önceden kaynakça her güncellemede hesaplanıp önbellekte
duruyordu; artık yalnız istenince hesaplanıyor. İlk düğme basışında 913 ms'lik tek uzun
görev oluşuyor (KI-051).

**Donma (uzun görev > 50 ms, en uzun).**

| İşlem | En uzun görev |
|---|---:|
| Atıf ekleme senaryoları | 215 ms |
| Dipnot düzenleme | 177 ms |
| Silme ve taşıma | 199 ms |
| Kaynakça | 913 ms |
| Açılışta arka plan hesabı | 581–738 ms |

AC-W1.03-2'nin 500 ms sınırı kaynakça ve açılış için karşılanmıyor (KI-051).

**Açılış.** Pencere soğuk açılışta 290 ms'de, sıcak açılışta 166 ms'de (p50) hazır.
Değişiklik yoksa açılıştaki güncelleme ≈95 ms sürer.

citeproc durumu ise her açılışta arka planda dilimli olarak baştan hesaplanır: ≈20 sn CPU
(KI-059). Pencere bu sırada kullanılabilir.

Kesilen güncelleme şöyle denendi: Hızlı yazımda 1 atıf eklendi, pencere güncelleme
bitmeden kapatıldı. Yeniden açılışta geçici atıf, arka plan hesabı bitince, ≈19,8 sn'de
kesinleşti.

**Bellek.** İşlemlerden sonra JS yığını 276 MB.

**Gerçek Word için hazır olanlar.** `npm run paket:gercek-word` paketine K13 (bir esere ilk
atıf) ve K14 (aynı müellifin başka eseri) eklendi. Paketteki ek kaynak dosyası
`ek-kaynaklar-<profil>.json` belgeye konmadan önce içe aktarılır.

Zotero karşılaştırması bu ortamda yapılamadı (Word ve Zotero yok). Yöntemi
`docs/GERCEK-WORD-PERFORMANS.md`'de.

### 2026-12-13 — Eski belge yedeğinin denetlenmesi

Chromium'da yerel, geçici IndexedDB ile tek deneme. 40 binin üzerinde kayıt
içeren bir yedeği yerel kayıtlarla ve geri yükleme noktasıyla karşılaştırma,
ardından DOCX paketini denetleme arka planda toplam 4,82 saniye sürdü.
Yerel depodan tek eser eksiltildiğinde denetim olumsuz sonuçlandı.
Ölçüme Office dosya okuması, XML kaldırma ve Word'ün kaydetmesi dahil değil.


### 2026-12-13 — Belgedeki eserleri sınırlama

Node 24.22.3, yapay veri, 11 çalıştırma. Eski belge durumunda 41.000
basit eser, tek atıf ve ayrıca kaynakçaya eklenmiş tek eserle
`JSON.stringify(documentState(s))` ortancası 18,3 ms. Çıktı iki eser
ve 430 ASCII karakter içerdi. Word kaydetme süresi ölçülmedi.

### 2026-12-13 — Beta 3.9, atıf inceleme

Sistem Chromium'u ile taklit Word'de tek koşu 3.637 ms. 1.500 dipnot,
1.501 kullanım ve iki yapay eser. Süre paketlemeden indirilen dosyanın
denetimine kadar ölçüldü. Ayrı örneklerde alana gitme, kısmi kopya,
metin raporu ve elle kaynak seçimi denetlendi. Gerçek Word süresi ölçülmedi.

### 2026-12-13 — Karma belge desteğiyle ayrı kopya

Taklit Word, Chromium, tek koşu. 1.500 dipnot, 1.501 kullanım ve iki yapay
eser içeren önceki örnek 3.183 ms sürdü. Bu ölçümün ardından ayrı bir
karma belge örneğinde mevcut alanın korunması, künye tamamlama,
yazım denetimi işaretleri, farklı ayar dosyası adı ve yinelenen kimlik
sınandı. Karma örneğin süresi ölçülmedi. Gerçek Word süresi bilinmiyor.

### 2026-12-13 — Adım 12, eser kullanım haritası

`aa03f61` için Node 24'te 500 yapay kitap sırayla 5.000 alana dağıtıldı.
Her alanda tek eser, cilt 1 ve sayfa olarak alan sıra numarası kullanıldı.
5 ısınma ve 31 ölçümün ortancası ile gruplama 18,90 ms, ilk konum araması
(1/4521) 36,05 ms, arama metinleri hazırken ikinci arama (1/4522) 1,02 ms.
Ölçüm bellek içi işlemleri kapsar. Word okuması ve panel çizimi dahil
değildir. Ayrı yüklenen harita dosyası 3.955 bayt (ortak modüller hariç).
Eserler ve açılan eserlerin konumları otuzar satır gösterilir.

### 2026-12-13 — Adım 12, boş aramada eser önerileri

`15f17f9`, Node 24.22.3. 20.000 yapay kitap için eklenme zamanı
saniye sırası (i × 811) mod 20.000. 500 ayrı eser sırayla 5.000 tek
kaynaklı alanda kullanıldı. 40 öneri için ilk 5 çalıştırmadan sonraki
31 sürenin ortancası aşağıdadır.

| Durum | ms |
| --- | ---: |
| Önceki boş arama, tüm kütüphaneyi sıralama | 22,00 |
| Yeni liste, ilk hesaplama | 1,70 |
| Belge sırası değişmiş, yeni kayıt listesi hazır | 0,74 |
| Kullanım sayıları ve yeni kayıt listesi hazır | 0,04 |

Yalnız bellek içi sayım ve sıralama ölçüldü. Word okuması ve panel
çizimi hariçtir. Öneriler Word'e ek çağrı yapmaz. Eski ve yeni sonuçlar
farklı sıralama kuralları kullanır.

### 2026-12-13 — Adım 12, teslim öncesi atıf denetimi

`453a161` ile Node 24.22.3 üzerinde `checkCitations` tek başına ölçüldü.
100 yapay kitap sırayla tekrarlandı. Her beş atıftan biri sayfasız,
geri kalanı 27. sayfada. İlk 5 çalışmadan sonraki 31 ölçümün ortancası
1.000 alanda 1,19 ms (200 bulgu), 5.000 alanda 2,45 ms (1.000 bulgu).
Word'den alan ve metin okuma, eser denetimi ve panel çizimi hariç.
Taklit Word'de 45 kopuk bağlantıdan ilk 40'ı gösterildi. Kopyalanan
raporda 45. dipnot da vardı. Gerçek Word gecikmesi ölçülmedi.

### 2026-12-13 — Adım 12, silme ve geri alma

`1e05f4d` için `test/atif-birlestir.test.ts` içinde aynı etiketi taşıyan
iki ayrı dipnotta silme 2 Word sync çağrısında durdu. Tek eşleşmede
açıklamayı koruyarak alanı silme toplam 3 çağrı aldı. Kimlikler mevcut
okumalara eklendi. `test/core.test.ts` içinde geri alınan kısa biçim
Word'de zaten doğruyken yeniden yazılacak alan sayısı 0 oldu.
Son derlemede iki kaynağı tek dipnota ekleme taklit Word'de 117 ms
sürdü (tek ölçüm, eşzamanlı İSNAD testi). Gerçek Word süresi ölçülmedi.

### 2026-12-13 — Adım 12, önizleme ve iki kaynağı birleştirme

`770887f` ile Node 24'te `thesis({citations: n})` üzerinde aynı 24 eser
sırayla, tek kaynak ve 45. sayfa için iki yöntemle önizlendi. İlk üç
çalıştırma ısınma, kalan 21 ölçümün ortancası aşağıda. Eski yol belge
eserlerini çoğaltıp citationMap ve setItems ile hazırlıyor. Yeni yol
previewMap ve previewWithItems kullanıyor. İki süre de biçimlemeyi kapsar.
Toplam 72 HTML çıktısı birebir eşleşti. Word, DOM ve 60 ms bekleme hariç.

| Atıf | Eser | Önce (ms) | Sonra (ms) |
|---:|---:|---:|---:|
| 1.000 | 187 | 7,9 | 3,5 |
| 5.000 | 953 | 34,3 | 6,8 |
| 10.000 | 1.918 | 49,1 | 5,1 |

Yeni yolun ölçümü `bench/core.ts` içinde sepet hazırlığı ve biçimleme olarak
ayrıca izlenir. Diğer atıfların cilt ve madde bağlamını okumak hâlâ belge
boyutuna bağlıdır. Taklit Word’de tek dipnotta iki kaynak denemesi 36 ms
(çift tıklamadan sepet kapanıp not okunana kadar, tek ölçüm).
Gerçek Word süresi ölçülmedi.

### 2026-12-13 — Sözlük tanıma (507cc52)

Node 24, 11 tur ortancası, dosya okuma ve kayıt dönüşümü hariç. Şâmile ve
OpenITI kataloğunda 11.361 kayıtta 49 eşleşme için 193,5 ms, ilk yerleşik
kitap parçasının 10.000 kaydında 46 eşleşme için 95,4 ms ölçüldü. Bunlar
çevrimdışı tarama ölçümleridir. Atıf paneli kataloğu baştan taramıyor,
yalnız gösterilen sonuçları ve atıftaki kayıtları sınıflandırıyor.
Kararlı paket taklit Word denemesinde aynı eserden iki madde eklemek
(tıklamadan sepetin kapanmasına) 123 ms sürdü. Gerçek Word süresi ölçülmedi.

### 2026-12-12 — Word eşitleme sonucunun korunması

`e03ec66`, `test/word-perf.test.ts` ile iki kez etkinleştirilen ölçümde
üç çağrı için taklit Word’de üç sync çağrısı ve sayaçta üç artış ölçüldü.
Seçim nesnesi, denetim numarası ve hata aynen iletildi. Düzeltme ek Word
çağrısı yapmıyor. Windows Word gecikmesi ölçülmedi.

### 2026-12-12 — Vefeyât seçim takibi

`5b7bce9`. Bildirim olmadan Gazzâlî'den Zerkeşî'ye geçiş tek denemede
gömülü panelde 92 ms, bağımsız panelde 724 ms sürdü. Taklit Word'deki bu
süreler bir saniyelik denetim aralığının hangi anında seçim yapıldığına
bağlıdır. Son bildirimden sonraki ilk saniyede yedek okuma yapılmaz.
Künye'de Atıf sekmesi açıkken 1,5 saniyede ek düz metin okuması 0.
Gerçek Word gecikmesi ölçülmedi.

### 2026-12-12 — Kitaplarda sözlük tanıma

`45baea7` ile Node 24 üzerinde yerleşik ilk kitap parçasının ilk 10.000
başlığını sınıflandırma 11 turda ortanca 65,1 ms sürdü (47 eşleşme).
Bu ölçümde dosya okuma yok. Panelde tanıma gösterilen satırlarda çalışır.
Taklit Word’de aynı sözlüğün iki maddesini ekleme, tıklamadan sepetin
kapanmasına kadar 248 ms sürdü. Gerçek Word süresi ölçülmedi.

### 2026-12-12 — Vefeyât seçim okuma

`192433f` taklit Word denemesinde geçerli bir ad seçildiğinde ek düz metin
çağrısı sayısı 0. Boş aralıkta paragraf çevresi okunmadan düz metin denenir.
3000 paragraf dökümü gömülü denemede 542 ms, en uzun donma 186 ms.
Gerçek Word süresi ölçülmedi.

### 2026-12-12 — Bir sözlükten aynı dipnota iki madde

`e3c2647`, Chromium ve taklit Word, 380 × 900. `npm run smoke` içinde tek
ölçümde ekleme düğmesine tıklamadan sepetin kapanmasına kadar 76 ms geçti.
Süre Playwright beklemesini de içerir. Gerçek Word süresi ve önceki sürümle hız
karşılaştırması ölçülmedi.

Ölçülmemiş hız iddia edilmez. Sonuçlar üç ayrı kategoride yazılır ve birbirine karıştırılmaz:

| Kategori | Ne ölçer | Ne ölçmez | Araç |
| --- | --- | --- | --- |
| **Çekirdek motor** | Künye'nin Word'den bağımsız hesabı (Node): citeproc biçimleme, güncelleme planı, kaynakça, durum JSON'u, CustomXML paketi, denetim, arama | Word, tarayıcı, arayüz | `npm run bench:core` |
| **Taklit Word** | Pencerenin kendisi Chromium'da, sahte Office.js ile: açılış (soğuk/sıcak), IndexedDB, arayüzden ekleme/düzenleme, Word'de silme/taşıma, CPU, yığın, uzun görevler, belge ayarı boyutu, Word gidiş-dönüş **sayısı** | Word'ün gidiş-dönüş **süresi**, dizgi, sayfalama, belge kaydı | `npm run bench:word` |
| **Gerçek Word** | Hepsi, kullanıcının gördüğü gibi | — | `docs/GERCEK-WORD-OLCUM.md` |

Gerçek Word'de **henüz hiçbir ölçüm yok**.

## 12 Aralık 2026 — Tabakat araması

`npx tsx bench/tabakat.ts`, Linux bulut ortamında Node 24.22.3 ve bellekte
SQLite ile çalıştırıldı. Üç yapay nüsha, her birinde 1.000 sayfa ve on doğru
başlık vardı. Metin dizini 615,1 ms'de kuruldu. İki yazımla üç nüshayı birlikte
arama 21 turda ilk 16,7 ms, ortanca 7,9 ms ve en yüksek 18,5 ms sürdü.
Her turda 30 başlık döndü. Gerçek PDF okuma, SHA-256 dosya denetimi, OCR, IPC
ve çizim bu süreye girmez. Word yazım hızını ölçmez.

## Araçlar ve yöntem

```bash
npm run bench:core                       # 100, 1.000, 3.000, 5.000 atıf; 1k/10k/50k kütüphanede arama
```

```bash
npm run bench:core -- --only=10000       # tek boyut (10.000 ve 20.000 ayrı çalıştırılır; uzun)
```

```bash
npm run build && npm run bench:word      # taklit Word: s100–s700 ve 1k/10k/50k kütüphane
```

```bash
npm run bench:word -- --profile=s1000 --latency=25   # tek profil; Word gidiş-dönüşüne yapay gecikme
```

```bash
npm run bench:docx                       # gerçek Word deneme belgeleri → dist/bench-docs/
```

- **Veri:** `bench/lib/corpus.ts` tohumlu üreticidir; her makinede aynı belge ve kütüphane çıkar.
  Kullanıcı verisi yoktur; adlar ve başlıklar yapay birleşimlerdir. Eser türleri: kitap (%32), çok
  ciltli eser (%16, cilt/sayfa), makale (%20), DİA maddesi (%12), yazma eser (%8, varak "45b"),
  kitap bölümü (%7), tez (%5). Dipnotların %15'i 2–3 kaynaklı; eserler Zipf benzeri sıklıkla
  tekrar eder (ilk/sonraki atıf ve "aynı yer" durumları doğal oluşur). Eser sayısı atıfların beşte
  biri (en çok 3.000).
- **Sayfa profilleri:** sayfada 7 dipnot ve 260 sözcük varsayılır (A4, 12 punto, 1,5 satır). s100
  = 700, s300 = 2.100, s500 = 3.500, s700 = 4.900, s1000 = 7.000, s1500 = 10.500, s1500-yogun =
  20.000 atıf. **Sayfa sayısı tahmindir**; gerçek sayfalama Word'e, yazı tipine ve düzene bağlıdır
  ve Word'de doğrulanmalıdır. Atıf sayısı ise kesindir; maliyeti belirleyen odur.
- **İstatistik:** ortalama, P50, P95 (n ≥ 2), P99 (n ≥ 100), en kötü (`bench/lib/stats.ts`,
  en yakın sıra yöntemi). Büyük boyutlarda örneklem küçüktür (n = 1–4); P95 orada en kötüye eşittir.
- **Ayrım:** pencere içi kayıt (`src/addin/perf.ts`) her `Word.run`'da `context.sync` süresini
  (Word) ve sayısını (gidiş-dönüş) ayrı tutar; geri kalanı Künye'nin JavaScript süresidir.
  `planRefresh` evrelerini ayrıca verir: sıra (`order`), eserler (`items`), citeproc atıf
  biçimlemesi (`citations`), karşılaştırma (`compare`), kaynakça (`bibliography`). IndexedDB okuma
  ve yazma, belge ayarı kaydı (`saveAsync`) ve CustomXML yazımı ayrı kayıtlardır. Taklit Word'de
  CPU, CDP `Performance.getMetrics` (ana iş parçacığı) ile; donma, `longtask` gözlemcisiyle
  (> 50 ms) ölçülür.
- **Kayıt:** her çalıştırma `bench/results/` altına ortamı (tarih, commit, kirli mi, Node,
  işlemci, çekirdek, bellek, kapsayıcı, tarayıcı) içeren JSON ve Markdown yazar.

## Hedefler

Hedef belge: 700–1.500 sayfa, 5.000–20.000 atıf.

| Kimlik | İşlem | Hedef | Ölçüm ortamı | İş paketi | Taban ölçüme göre |
| --- | --- | --- | --- | --- | --- |
| B-01 | Kaynak arama (kişisel kütüphane) | ≈100 ms | çekirdek + gerçek Word | E2.06 | 10k kayıtta karşılanıyor; 50k'da P95 250 ms |
| B-02 | Kaynak arama (yerleşik katalog, ilk sonuç) | ölçülecek; hedef E2.06'da | taklit + gerçek Word | E2.06 | taklit Word ölçümü aşağıda |
| B-03 | Atıf önizleme | ≈100 ms | çekirdek + taklit Word | E2.06 | 1.000 atıfta sınırda (106 ms), 5.000'de 533 ms |
| B-04 | Yeni dipnot ekleme | < 1 sn | gerçek Word | E2.03 | 700 atıfta bile karşılanmıyor (taklit Word ≈1 sn) |
| B-05 | Dipnot düzenleme | < 1 sn | gerçek Word | E2.03 | aynı |
| B-06 | Olağan artımlı güncelleme | 1–2 sn | gerçek Word | E2.04 | 1.000 atıfta ≈2,2–2,5 sn; 5.000'de ≈50–55 sn |
| B-07 | Yazarken arayüz donması | ölçülecek; hedef E2.01 sonunda | taklit + gerçek Word | E2.01 | bir güncellemenin tamamı tek uzun görev |
| B-08 | Tam güncelleme (zorla) | ölçülecek | çekirdek + gerçek Word | E2.04 | olağan güncellemeyle aynı maliyet |
| B-09 | Pencere açılışı | ölçülecek | gerçek Word | E2.01 | taklit Word ölçümü aşağıda |

**Adım 5 sonrası (çekirdek ve taklit Word, gerçek Word değil):** B-03 önizleme 5.000 atıfta
2 ms (çekirdek), 4.900 atıfta 18 ms (taklit Word); B-04 yeni dipnot 5.000 atıfta 0,33 sn
(çekirdek), 4.900 atıfta 0,44 sn (taklit Word); B-05 düzenleme 0,12 / 0,15 sn; B-06 olağan
artımlı güncelleme (silme, taşıma) 5.000 atıfta 0,39–1,7 sn; B-07 en uzun donma s700'de
50 sn'den 1,1 sn'ye; B-08 tam güncelleme (Nihai denetim) eskisiyle aynı mertebede, dilimli.
Ayrıntı: "Adım 5" bölümleri.

## Şahıs ve eser otoritesi (Adım 11, 2026-12-11)

Ortam: bu Linux kabı (Node 22, tsx). Ortak çekirdeğin Word'den bağımsız hesabı ("Çekirdek
motor"). Bu ilk ölçüm eklenti bağlantısından önce yapıldı.
Gerçek Word'de ve kullanıcının bilgisayarında ölçülmedi. Veri: Vefeyât'ın DİA kataloğu
(`vefeyat/data/catalog.csv`, 7.934 satır).

```bash
npx tsx bench/otorite.ts
```

| Ölçüm (2 koşu) | Sonuç |
| --- | --- |
| Otoriteyi kurma (7.934 satır → kayıt) | ~185 ms |
| Yeniden aktarma, değişiklik yok | 389–402 ms (KI-100) |
| Dilimleme | 25–27 ms; 678 dilim, en büyüğü 866 kayıt |
| Otorite JSON / en büyük dilim | 10,0 MB / 1.181 KB (KI-096) |
| Tembel dizin, ilk arama (dilim yükleme dahil) | 0,5–0,7 ms |
| Ad araması ortanca / en kötü | 0,001–0,002 ms / 2,8–3,9 ms |
| 500 aramada yüklenen dilim | 7 |
| Bağlamsal teşhis (`resolveMention`) ortanca / en kötü | 0,024 ms / 4,9–10,2 ms |
| Kimlik türetme (`deriveId`, SHA-256) | ~8 µs |
| Ünsüz iskeleti | ~5–6 µs |
| Süreç belleği (RSS, ölçüm sonunda) | ~300–400 MB (bütün katalog ve ölçüm yapıları bellekte) |
| Şahıslarım listesi: 1.000 tablo + 50 yerel satır | 55–66 ms |
| Şahıslarım listesi: 5.000 tablo + 50 yerel satır | 216–218 ms |
| Şahıslarım listesi: 5.000 satır + 23 karar | 290–299 ms |
| Aynısı, bilgi ve rivayet gösterimi eklendikten sonra: 1.000 / 5.000 satır / 5.000 + 23 karar | 60 / 231–235 / 307–352 ms |
| Şahıs kartı (Word, kart açılınca): bir kişi, 5.000 tablo satırı + 5.000 kayıtlık yapay kütüphane | 33–39 ms (iki çalıştırma) |

Şahıs kartı yalnız kart açılınca hesaplanır (kapalı kart, seçim değişince iş yapmaz); ölçüm Node'da,
tarayıcıda ve gerçek Word'de yapılmadı. Şahıslarım ölçümünde tablo yapaydır: satırların yarısı DİA adlarını taşır, dörtte biri DİA
bağlantılıdır. Liste yalnız Vefeyât'ın Katalog penceresi açıkken hesaplanır; pencere önce çizilir,
aynı girdiyle ikinci açılış önbellekten gelir. İlk ölçümde 5.000 satır 313–379 ms sürüyordu:
girdi başına bütün listeyi tarayan iki döngü eşlemlere çevrilince 216 ms'ye indi. Kalan sürenin
çoğu kayıt birleştirmede (`unify`; ayrı ölçümde 187–260 ms). Tarayıcıda, taklit Word'de ve gerçek
Word'de bu liste için ayrıca süre ölçülmedi (KI-104).

Dilim yükleme ölçümü bellekten okumadır; IndexedDB ya da ağdan dilim getirme süresi dahil
değildir. RSS bütün kataloğu bir arada tutan ölçüm betiğinindir, eklentinin tembel kullanımını
temsil etmez.

## Künye Connector (Adım 9B, 2026-12-11)

Ortam: bu Linux kabı (Node 22, Electron 45.7.0, Playwright'ın Chromium'u, Xvfb). Kullanıcının
bilgisayarında, Windows'ta ve kurulu Chrome/Edge'de **ölçülmedi**. Word'le ilgisi yoktur:
Connector masaüstüne kaydeder, Word eklentisinin yoluna girmez.

```bash
node connector/test/olc.mjs 100000      # çıkarma + masaüstü denetim/kaydetme (yapay kütüphane)
node connector/test/uctan-uca.mjs       # uçtan uca süreler (sayfa içinden ölçülür)
```

| Ölçüm | Sonuç |
| --- | --- |
| Çıkarma, gerçek DergiPark makalesi (ortanca, 200 tekrar; 2 koşu) | 0,10–0,17 ms (ilk çağrı 11–12 ms) |
| Çıkarma, toplama sınırını dolduran sayfa (500 meta, 20 JSON-LD, 100 COinS) | 3,3–5,3 ms |
| Pencere açılışı → form hazır, eşleşmemiş (4 koşu) | 58–93 ms |
| Pencere açılışı → form hazır / "zaten var" uyarısı, eşleşmiş | 31–37 ms / 51–68 ms |
| Kaydet → sonuç (eklenti → köprü → işçi → geri) | 117–160 ms |
| Mükerrer kaydet → sonuç | 5–8 ms |
| 100.000 kayıt, ilk denetim (kimlik dizini kurulumu dahil) | 1,43–1,54 sn; RSS +30–35 MB |
| 100.000 kayıt, denetim: yeni aday / kütüphanede olan (ortanca) | 0,16–0,20 ms / 0,19–0,42 ms |
| 100.000 kayıt, kaydetme: yeni / mükerrer (ortanca) | 0,10–0,16 ms / 0,06–0,12 ms |
| Kimlik dizininden önce (aynı ölçüm, tam tarama) | denetim ~0,93 sn, kaydetme ~0,99 sn |
| Eklenti paketi | 61 KB (`popup.js` 58 KB, küçültülmüş) |

Masaüstü ölçümünde yerleşik katalog boştu; katalog araması bu tablodaki denetim süresine dahil
değildir (uçtan uca süreler paketlenmiş katalogla). Pencere sınamada arka plan sekmesinde
durduğundan Playwright'ın bekleme döngüsü yavaşlar; süreler bu yüzden sayfa içinden
(`MutationObserver`, `performance.now`) ölçüldü.

## PDF araştırma merkezi (Adım 9A, 2026-12-11)

Ortam: Linux kabı, 4 çekirdek Xeon 2,1 GHz, Node 22.23, Electron 45.7.0, Xvfb, yazılım çizimi.
PDF'ler yapaydır (`test/masaustu/yapay-pdf.ts`, dengeli sayfa ağacı, sayfa başına 40 satır).
Windows'ta ve kullanıcının bilgisayarında, gerçek taranmış kitaplarla **ölçülmedi**.

```bash
node desktop/app/test/pdf-olcum.mjs --json sonuc.json   # dizinleme, bellek, arama, açılışta okunan bayt
node desktop/app/test/pdf-uctan-uca.mjs                 # okuyucu açılışı, kaydırma belleği, OCR (uçtan uca)
```

| Ölçüm | Sonuç |
| --- | --- |
| Metin çıkarma + dizinleme | 300 s: 0,87–0,95 sn · 1.000 s: 2,6–2,9 sn · 3.000 s: 7,4–7,6 sn (≈340–400 sayfa/sn; iki ölçüm) |
| Dizinleme sırasında en yüksek RSS artışı | iki ölçümde 3.000 sayfa için +3,6 MB ve +40 MB, 1.000 sayfa için +17 MB; çöp toplamaya bağlı dalgalanıyor, sayfa sayısıyla doğrusal büyümüyor (ilk PDF'de pdf.js ısınması +45–48 MB) |
| Dizin boyutu (4.300 sayfa) | 31,6 MB (ayrı SQLite, türetilmiş veri) |
| 3.000 sayfalık PDF'yi açma (10,3 MB) | 41 ms; okunan 227 KB; üç uzak sayfanın metniyle 355 KB (%3,4) |
| Okuyucuda 800 sayfalık PDF'yi açma (2,2 MB) | 186–228 ms; okunan 180 KB (3 Range isteği) |
| Okuyucuda 60 sayfa kaydırma | çizili sayfa ≤10; arayüz süreci 261 → 316 MB, GPU 157 MB, yardımcı süreçler 404 MB |
| Tam metin araması, 4.300 sayfa, en kötü durum | ortanca 88–93 ms, p95 169–186 ms; tek PDF içinde ortanca 133–137 ms, p95 198–210 ms (iki ölçüm) |
| Seyrek sorgu | 3,9 ms |
| OCR, 2 taranmış sayfa (150 dpi) | 2,8 sn (dil verisi yükleme dahil) |

İyileştirme: en kötü durum araması ilk ölçümde ortanca 675 ms idi (her eşleşen sayfa yeniden
katlanıyordu); 3+ harfli sözcüklerde trigram eşleşmesi tam alt dize sayılarak doğrulama
kaldırıldı, sayımlar dizinden alındı → 88 ms. Ayrıntı: `docs/RAPOR-ADIM-9A.md`.

## Künye Masaüstü (Adım 8, 2026-12-10)

Ortam: bu Linux kabı (Node 22, Electron 45.7.0, Xvfb, yazılım çizimi). Kullanıcının
bilgisayarında ve Windows'ta **ölçülmedi**; mutlak süreler yalnız bu ortam içindir. Word'le
ilgisi yoktur: masaüstü uygulaması Word'ün dipnot ekleme yoluna girmez (eklenti masaüstüne
bağımlı değildir), bu yüzden Word gecikmesine katkısı ölçülecek bir şey değildir.

```bash
node desktop/app/test/olc.mjs 100000                 # işçi tarafı (kütüphane servisi), yapay kaynaklar
```

```bash
node desktop/app/test/baslangic.mjs <veri klasörü> 5  # açılıştan ilk liste sayfasına
```

### Kütüphane servisi, 100.000 yapay kaynak (işçi süreç)

| İşlem | Süre |
| --- | --- |
| Toplu yazım (bir kez, taşıma benzeri) | 12,8 sn |
| Veri tabanını açma | 1,1 ms |
| Genel bakış (sayılar, koleksiyon ağacı, etiketler) | 74 ms |
| İlk liste sayfası (200 satır, başlığa göre) | 105 ms |
| Sonraki sayfa | 1–2 ms |
| Sıralama değişimi | 68 ms |
| Koleksiyon görünümü | ≈7 ms |
| Arama, iki sözcük | 83 ms |
| Arama, tek yaygın sözcük | 148–173 ms |
| Tek kaynak okuma / kaydetme | <1 ms / 0,5 ms |
| Mükerrer taraması (bütün kütüphane) | 1.451 ms (KI-080) |
| Ölçüm boyunca bellek artışı | +161 MB |
| Veri tabanı boyutu | 120 MB |

İlk sayfa ve sıralama, satır dizinlerinin (`item_meta`, şema 2) sıralı rowid dizisi olarak
önbelleğe alınmasıyla bu düzeydedir; liste yalnız görünen sayfaları ister (±6 sayfa tutulur).

### Açılış (5 tekrar, ortanca)

| Kütüphane | Hazır (ilk sayfa çizildi) | İşçi açılışı | Arayüz | Süreç ağacı RSS toplamı |
| --- | --- | --- | --- | --- |
| 100.000 kaynak | 416 ms | 191 ms | 167 ms | 721 MB |
| Boş | 242 ms | — | 14 ms | 674 MB |

RSS toplamı paylaşılan belleği birden çok sayar; gerçek kullanım daha düşüktür ve Windows'ta
ölçülmedi. Uçtan uca denemede pencere ≈390–410 ms'de açılıyor.

## Masaüstü prototipi (Adım 7, 2026-12-10)

Bu ölçümler masaüstü mimari kararları içindir (ADR-0002, ADR-0003, ADR-0004). Word eklentisinin
performansını etkilemez. Kullanıcının bilgisayarında değil, bulut ortamında yapıldı: 4 çekirdek,
15 GB bellek, Ubuntu 24.04; ekran Xvfb, GPU yok (yazılım çizimi).

### Kabuk: Electron 45.7 ve Tauri 2 (Linux)

`node desktop/prototip/olcum/kabuk-olcum.mjs --tekrar=10`. İki kabuk aynı ortak arayüz paketini
yükler. Paket Künye çekirdeğiyle 300 atıf ve kaynakçayı üretir, 10.000 kayıtta arama dizini
kurar. Sonuç: `desktop/prototip/olcum/sonuc/kabuk-olcum-linux.md`.

| Ölçüt | Electron 45.7 (Chromium 156) | Tauri 2 (WebKitGTK 2.52) |
| --- | --- | --- |
| İlk çalıştırma: hazır | 916 ms | 1.916 ms |
| Hazır (medyan / p95, 10 çalıştırma) | 1.011 / 1.150 ms | 1.901 / 2.031 ms |
| Kabuk maliyeti (web görünümü sayfayı çalıştırana kadar) | 166 ms | 710 ms |
| Çekirdek iş yükü sayfada | 756 ms | 1.119 ms |
| — 300 atıf + kaynakça | 528 ms | 891 ms |
| Bellek PSS, süreç ağacı | 342 MB | 240 MB |
| Bellek RSS toplamı | 684 MB | 377 MB |
| Süreç sayısı | 6 | 3 |
| Dağıtılan dosyalar (açılmış) | 274,8 MB | 4,9 MB (+ işletim sisteminin WebKitGTK'si) |
| Dosya başına gzip -9 / tar.xz | 119,8 / 86,5 MB | 2,1 / 1,6 MB |
| Çıktı özeti (Node: `d26fcc4c`) | `d26fcc4c` | `d26fcc4c` |

- Electron ana süreci SQLite deposunu ve yerel API'yi de açıyor; Tauri ana süreci yalnız bellek
  içi bir FTS5 sınaması yapıyor. Electron'un bellek ve açılış sayısı bu yüzden biraz fazladır.
- Linux'ta Tauri WebKitGTK kullanır (JavaScriptCore). Windows'ta WebView2 (Chromium/V8), macOS'ta
  WKWebView kullanır. Linux'taki motor ve açılış farkı Windows için geçerli sayılmaz (KI-067).

### Kabuk: Windows ve macOS (GitHub makinesi)

`.github/workflows/masaustu-prototip.yml`, çalıştırma 48606222631 (2026-12-10), 7 tekrar +
1 ilk çalıştırma, ölçümden önce 3 sn bekleme. GitHub sanal makinesi kullanıcının bilgisayarı
değildir: mutlak süreler değil, iki kabuğun aynı makinedeki oranı karşılaştırılır.

**Windows (windows-latest, x64; Tauri = WebView2)**

| Ölçüt | Electron 45.7 | Tauri 2 |
| --- | --- | --- |
| İlk çalıştırma: hazır | 1.261 ms | 12.024 ms |
| Hazır (medyan / p95) | 862 / 918 ms | 1.194 / 1.408 ms |
| Kabuk maliyeti | 188 ms | 433 ms |
| Çekirdek iş yükü sayfada | 556 ms | 670 ms |
| — 300 atıf + kaynakça | 376 ms | 420 ms |
| Bellek: özel bellek, süreç ağacı | 143 MB | 150 MB |
| Bellek: çalışma kümesi toplamı | 414 MB | 361 MB |
| Süreç sayısı | 4 | 7 (1 + 6 WebView2) |
| Dağıtılan dosyalar (açılmış) | 358,2 MB | 4,2 MB (+ işletim sisteminin WebView2'si) |
| Dosya başına gzip -9 | 154,2 MB | 2,0 MB |
| Çıktı özeti | `d26fcc4c` | `d26fcc4c` |

**macOS (macos-latest, arm64; Tauri = WKWebView)**

| Ölçüt | Electron 45.7 | Tauri 2 |
| --- | --- | --- |
| İlk çalıştırma: hazır | 5.840 ms | 5.095 ms |
| Hazır (medyan / p95) | 1.752 / 1.867 ms | 3.223 / 3.598 ms |
| Kabuk maliyeti | 779 ms | 1.859 ms |
| Çekirdek iş yükü sayfada | 784 ms | 1.003 ms |
| — 300 atıf + kaynakça | 480 ms | 744 ms |
| Bellek: RSS toplamı (WebKit süreçleri dahil) | 446 MB | 304 MB |
| Süreç sayısı | 4 | 3 (1 + 2 WebKit) |
| Dağıtılan dosyalar (açılmış) | 258,5 MB | 4,5 MB (+ işletim sisteminin WKWebView'i) |
| Dosya başına gzip -9 | 118,2 MB | 2,0 MB |
| Çıktı özeti | `d26fcc4c` | `d26fcc4c` |

- **Windows:** Linux'taki motor farkı WebView2'de büyük ölçüde kapandı: atıf işi 376 / 420 ms.
  Bellekte fark yok (özel bellek 143 / 150 MB). Açılışta Electron hâlâ önde (862 / 1.194 ms).
  Tauri'nin ilk açılışı 12 sn: WebView2 kullanıcı verisi klasörünü ilk çalıştırmada kuruyor.
  Bu, kurulumdan sonraki ilk açılışta bir kez yaşanır. Tauri'nin açık üstünlüğü boyut: 2 MB'a
  karşı 154 MB.
- **macOS:** Electron açılışta (1,75 / 3,2 sn) ve atıf işinde önde. Tauri bellekte %32 daha az.
  Tauri'nin bellek sayısına launchd'nin başlattığı WebKit süreçleri eklendi (araç başlatmadan
  önce var olmayan `com.apple.WebKit.*` süreçlerini toplar).
- **macOS boyutu:** ilk çalıştırma Electron için 761 MB yazdı. Bu sayı yanlıştır: araç
  `Electron.app` framework'lerindeki sembolik bağları (`Versions/Current`) izleyip dosyaları
  çift saymıştı. Araç düzeltildi (`lstat`; Linux ve Windows sayıları değişmez). Tablodaki
  boyut düzeltilmiş araçla alınan çalıştırmadan (48608845338): 258,5 MB açılmış, 118,2 MB gzip.
- Önceki çalıştırma (48603247898) Electron'u sessizce atlamıştı: Electron 45 ikili dosyayı
  `postinstall` ile indirmiyor. İş akışı artık `npx install-electron` çalıştırıyor ve CI'da
  derlenmemiş kabuk işi başarısız kılıyor.

### Yerel veri tabanı: SQLite + FTS5 (Node 22, SQLite 3.53)

`node desktop/prototip/olcum/calistir.mjs veri`; sonuç `desktop/prototip/olcum/sonuc/veri-olcum.md`.
12 sorgu, 15 tekrar; ikisi iç-dizgi sorgusu ("turidi", "tazan"). Çekirdek = eklentinin bellek içi
`SearchIndex`'i.

| Kayıt | Yöntem | Yazma / dizin | Dosya | Arama p50 / p95 | Soğuk açılış + ilk arama | Çekirdekle aynı ilk 20 | Çekirdeğin sonuçlarını bulma |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 10.000 | FTS5 unicode61 | 504 ms | 9,0 MB | 1,4 / 8,7 ms | 6 ms | 10/12 | %82,6 |
| 10.000 | FTS5 trigram | 546 ms | 14,2 MB | 1,7 / 8,9 ms | 5 ms | 12/12 | %100 |
| 10.000 | Çekirdek | 212 ms | — | 5,0 / 11,7 ms | — | taban | taban |
| 50.000 | FTS5 unicode61 | 2,2 sn | 45,1 MB | 7,0 / 62,2 ms | 27 ms | 10/12 | %82,5 |
| 50.000 | FTS5 trigram | 2,9 sn | 67,0 MB | 9,4 / 62,8 ms | 32 ms | 12/12 | %100 |
| 50.000 | Çekirdek | 661 ms | — | 29,2 / 99,5 ms | — | taban | taban |
| 200.000 | FTS5 unicode61 | 9,1 sn | 181 MB | 35,5 / 356 ms | 189 ms | 10/12 | %82,4 |
| 200.000 | FTS5 trigram | 16,4 sn | 267 MB | 71,7 / 349 ms | 175 ms | 12/12 | %100 |
| 200.000 | Çekirdek | 3,6 sn | — | 121,8 / 430 ms | — | taban | taban |

İlk tasarımda (FTS5 adaylarının JSON'u çözülüp çekirdek dizinine verildi, 5.000 aday sınırı)
200.000 kayıtta çekirdekle aynı ilk 20: 8/12, bulma %36,2 idi. Çekirdek puanlaması
normalleştirilmiş sütunlara taşınınca sınır kalktı.

### Eşitleme (süreç içi: IndexedDB taklidi → SQLite)

| Kütüphane | İlk eşitleme (hepsi) | 100 değişiklik | Değişiklik yokken |
| --- | --- | --- | --- |
| 10.000 | 982 ms | 25,7 ms | 0,5 ms |
| 50.000 | 4.886 ms | 48,0 ms | 2,6 ms |

İlk sürüm 50.000 kayıtta 34 sn sürüyordu (bellek deposunda doğrusal anahtar araması, her
çağrıda yeniden hazırlanan SQL ifadeleri); dizin ve ifade önbelleğiyle 4,9 sn. HTTP ve gerçek
IndexedDB dahil değil (KI-069).

## Adım 5: artımlı motor, önce/sonra (2026-12-10)

Aynı makinede, aynı gün, aynı betikle (`bench/core.ts`, tohumlu derlem): önce = `1db7a6a`
(Adım 4, eski motor), sonra = `10b10ef` (artımlı motor). Kapsayıcı yeniden başladıktan sonraki
makine Adım 4 taban ölçümündekinden ≈%10–25 yavaş olduğu için eski motor yeniden ölçüldü;
aşağıdaki "önce" sütunları bu yeniden ölçümdür, yukarıdaki taban tablosu değil. Ham sonuçlar:
`bench/results/core-202612100010-1db7a6a-*.md`, `…-1db7a6a-3000.md`, `…-1db7a6a-5000.md` ve
`bench/results/core-202612092352-10b10ef-*.md`, `…-10b10ef-3000.md`, `core-*-10b10ef-5000.md`.
Sonra ölçümünde her tekrar aynı sıcak durumdan başlar (motor, ölçülmeyen kurulumda taban
belgeye döndürülür); eski motorda durum yoktur.

### Güncelleme (`planRefresh`), P50 ms: önce → sonra

| İşlem | 100 | 1.000 | 3.000 | 5.000 | Motor |
| --- | ---: | ---: | ---: | ---: | --- |
| İlk güncelleme (pencere açılışı, hepsi yazılır) | 135 → 148 | 3.020 → 3.059 | 22.279 → 20.649 | 57.726 → 59.592 | tam |
| Değişiklik yok (izleyici) | 108 → 2,0 | 2.896 → 13 | 22.526 → 43 | 56.945 → 98 | yok |
| Ortaya yeni dipnot | 94 → 4,0 | 2.921 → 69 | 21.439 → 165 | 58.752 → 329 | artımlı, 1 çağrı |
| Ortadan dipnot silme | 89 → 2,6 | 3.524 → 100 | 20.318 → 170 | 56.567 → 390 | artımlı, 1 çağrı |
| Dipnot taşıma (%10 → %90) | 75 → 27 | 3.430 → 422 | 21.835 → 819 | 55.859 → 1.703 | artımlı, 1 çağrı |
| Dipnot düzenleme (sayfa) | 92 → 2,2 | 2.983 → 27 | 22.570 → 66 | 57.550 → 116 | artımlı, 1 çağrı |
| Eser düzenleme, yayınevi (en çok atıf yapılan) | — → 29 | — → 208 | — → 591 | — → 941 | artımlı + kaynakça |
| Eser düzenleme, başlık (en çok atıf yapılan) | 98 → 126 | 3.019 → 3.628 | 23.087 → 22.599 | 59.403 → 64.045 | tam ("kaynak bilgisi") |
| Atıf önizleme (ayrı motor) | 15 → 2,5 | 145 → 2,3 | 396 → 2,8 | 645 → 2,2 | — |

- Yeni dipnotun Künye maliyeti 5.000 atıfta 59 sn'den 0,33 sn'ye indi (≈180 kat); büyüme artık
  doğrusala yakın (citeproc bir çağrıda bütün sırayı yeniden değerlendirir).
- Taşıma en pahalı artımlı işlem: aradaki dipnotların numarası kaydığı için citeproc onları
  yeniden yazar (3.000 atıfta 1.450 atıf). Taşınan atıfı doğrudan vermek denendi, süre
  değişmedi; geri alındı.
- Başlık, ad, tarih ya da tür değişikliği bilinçli olarak tam çalışmadır (KI-058); eski motorla
  aynı mertebede ya da biraz yavaş (her tam çalışmada yeni citeproc örneği ve önbelleğin
  doldurulması). Pencerede 150+ atıfta bu iş dilimli ve arka planda yapılır.
- İlk güncelleme (açılış) değişmedi: citeproc durumu belgeyle saklanmaz (KI-059); pencere bu
  sırada kullanılabilir (aşağıda taklit Word).
- Ölçülmeyen: 10.000 ve 20.000 atıf (sonra), APA/Chicago'da artımlı yol kapalı (KI-057).

### Taklit Word, önce/sonra (aynı makine, 2026-12-10)

Chromium + sahte Office.js, Word gecikmesi 0 ms; önce = `1db7a6a`, sonra = `10b10ef`
(+ c9c1219'daki pencere). Ham sonuçlar: `bench/results/word-202612100058-1db7a6a.md`,
`bench/results/word-202612100049-10b10ef.md`. Değerler P50 ms (n = 3; açılış ve tam işlemler
n = 1). "Word" süresi sahte Word'ündür; gerçek Word'ün gidiş-dönüş süresi ayrıca eklenir
(gidiş-dönüş sayısı değişmedi: ekleme 2 + güncelleme 3).

| İşlem | s100 (700) | s300 (2.100) | s500 (3.500) | s700 (4.900) |
| --- | ---: | ---: | ---: | ---: |
| Yeni dipnot: Word'e yazma (önizleme dahil) | 61 → 1,8 | 168 → 2,2 | 326 → 1,8 | 496 → 2,6 |
| Yeni dipnot: ardından güncelleme | 1.038 → 65 | 6.784 → 176 | 18.947 → 283 | 40.283 → 437 |
| Dipnot düzenleme (pencereden sayfa) | 1.012 → 21 | 6.729 → 62 | 18.687 → 103 | 38.037 → 145 |
| Dipnot silme (Word'de) → güncelleme | 1.016 → 51 | 6.764 → 135 | 21.088 → 253 | 41.133 → 334 |
| Dipnot taşıma (Word'de) → güncelleme | 853 → 170 | 4.653 → 408 | 12.251 → 643 | 27.634 → 1.027 |
| Atıf önizleme | 59 → 7,9 | 215 → 8,0 | 333 → 14 | 586 → 18 |
| Kaynakça (düğmeden iletiye) | 892 → 76 | 5.237 → 223 | 12.506 → 424 | 29.397 → 458 |
| İzleyici okuması (değişiklik yok) | — → 0,6 | — → 1,4 | — → 2,9 | — → 5,6 |
| Açılış, soğuk: ilk güncelleme (önce: tek parça) | 1.055 | 6.546 | 10.273 | 49.867 |
| Açılış, soğuk: arka planda dilimli hesap + güncelleme (sonra) | 1.609 + 133 | 6.123 + 320 | 29.926 + 598 | 59.139 + 775 |
| Açılış, sıcak: güncelleme (önce) | 1.131 | 9.247 | 23.910 | 44.622 |
| Açılış, sıcak: dilimli hesap + güncelleme (sonra) | 1.303 + 114 | 6.299 + 319 | 13.105 + 552 | 54.260 + 721 |
| Tam güncelleme / Nihai denetim, ana iş parçacığı CPU | — → 1.015 | — → 4.845 | — → 12.775 | 28.373 (süre) → 24.959 |
| En uzun donma, s700 (açılış / ekleme / taşıma) | 49.936 / 42.358 / 27.852 | | | 831 / 495 / 1.110 |

- Hedef B-04 (yeni dipnot < 1 sn): taklit Word'de 4.900 atıfta yazma 2,6 ms + güncelleme
  437 ms. Gerçek Word'de buna 5 gidiş-dönüşün süresi ve yazma eklenir; ölçülmedi (KI-056).
- Açılış: toplam süre kısalmadı (s700'de 50 sn yerine 60 sn; dilimleme ve aynı anda süren
  açılış işleri), ama pencere ve Word artık donmuyor: en uzun görev 50 sn yerine 0,8 sn. Bu
  sürede eklenen atıf geçici yazılır ve hesap bitince düzene girer (KI-059).
- Nihai denetim kasıtlı olarak tam hesaptır; süresi eski zorla güncellemeyle aynı mertebede,
  ama dilimli olduğu için pencere donmaz.
- Taşıma 4.900 atıfta ≈1 sn ve tek uzun görev (citeproc'un tek çağrısı bölünemez).
- İkinci s700 ölçümü (dilim arası `setTimeout` yerine `MessageChannel`, 40 ms dilim;
  `word-202612100120-10b10ef-s700`): soğuk açılışta dilimli hesap 51.501 + 738 ms, sıcak açılışta
  60.667 ms; en uzun görev açılış / ekleme / taşıma 976 / 636 / 1.253 ms; yeni dipnot ardından
  güncelleme p50 472 ms; düzenleme 302, silme 337, taşıma 1.018 ms. İlk ölçümle fark gürültü
  sınırında; açılış süresi tek koşuda ±%15 oynuyor.

## Çekirdek motor: taban ölçüm (2026-12-09)

Ortam: Node v22.23.4, Linux x64 kapsayıcı, Intel Xeon @ 2,30 GHz × 4, 15,7 GB. Word ve tarayıcı
yok. Commit `d3e527e` (100–5.000), `898f690` (10.000), `85833ed` (20.000; çalışma ağacında
yalnız belge değişikliği vardı, kayıtta "kirli"). Aradaki commit'ler ölçülen çekirdek kodunu
değiştirmez (pencere kaydı, benchmark aracı, belgeler). Ham sonuçlar:
`bench/results/core-202612091947-d3e527e.md`, `…-898f690-10000.md`, `…-85833ed-20000.md`.

### Güncelleme (`planRefresh`), ms

| İşlem | 100 | 1.000 | 3.000 | 5.000 | 10.000 | 20.000 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| İlk güncelleme (hepsi yazılır), P50 | 105 | 2.722 | 18.553 | 52.862 | 101.331 | 400.445 |
| Değişiklik yok (izleyicinin tetiklediği), P50 | 77 | 2.164 | 19.369 | 49.642 | 129.669 | 508.144 |
| Ortaya yeni dipnot, P50 | 73 | 2.301 | 18.656 | 55.247 | 102.504 | 454.267 |
| Ortadan dipnot silme, P50 | 67 | 2.457 | 16.784 | 55.618 | — | — |
| Dipnot taşıma (%10 → %90), P50 | 68 | 2.098 | 17.989 | 50.987 | — | — |
| Dipnot düzenleme (sayfa), P50 | 68 | 2.209 | 18.264 | 51.554 | — | — |
| En çok atıf yapılan eseri düzenleme, P50 | 69 | 2.514 | 18.555 | 48.810 | — | — |
| En kötü (bütün güncelleme işlemleri) | 246 | 3.268 | 21.350 | 59.137 | 129.669 | 508.144 |
| Örneklem (işlem başına) | 15 | 8 | 4 | 3 | 1 | 1 |
| Payı: citeproc atıf biçimlemesi | %82–86 | %94–95 | %97–98 | %98 | %98–99 | %99 |
| Payı: kaynakça | %12–16 | %4–6 | %2 | %1–2 | %1–1,5 | %0,3–0,5 |

Sıra, eserler ve karşılaştırma evreleri 10.000 atıfta toplam 150 ms'nin, 20.000'de 300 ms'nin altındadır.

### Diğer işlemler, ortalama ms (P95)

| İşlem | 100 | 1.000 | 3.000 | 5.000 | 10.000 | 20.000 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Atıf önizleme (tek kaynak, n = 50) | 11,5 (23) | 106 (140) | 335 (419) | 533 (608) | 1.116 (1.295) | 1.831 (2.067) |
| Kaynakça oluşturma | 10 | 107 | 352 | 701 | 1.565 | 2.450 |
| Pencere tarafı (biçim çözümleme, düz metin, Kısaltmalar) | 1,1 | 7,7 | 22 | 40 | 88 | 150 |
| Durum JSON'u yazma / okuma | 0,2 / 0,2 | 1,2 / 1,1 | 6,3 / 6,8 | 10,7 / 7,5 | 21,9 / 17,4 | 51,7 / 51,6 |
| Durum JSON'u boyutu (KB) | 26 | 276 | 837 | 1.413 | 2.860 | 5.082 |
| CustomXML kütüphane kopyası paketleme / açma | 3,5 / 1,4 | 7,0 / 3,0 | 10,6 / 5,5 | 16,3 / 8,7 | 36 / 18 | 38 / 20 |
| CustomXML kopyası boyutu (KB, gzip + base64) | 2,4 | 10,7 | 28 | 46 | 90 | 133 |
| Atıf denetimi / eser denetimi (bütün eserler) | 0,3 / 13 | 1,5 / 30 | 4,2 / 72 | 5,6 / 115 | 19 / 267 | 29 / 368 |
| Motor + durum yığın artışı (MB) | 7,5 | 6,8 | 12,9 | 18,8 | 38,8 | 65,2 |

### Kişisel kütüphanede arama

| Kütüphane | Dizin kurma (açılışta), ort. | Dizin yığını | Arama, n = 200: ort. / P50 / P95 / P99 / en kötü |
| ---: | ---: | ---: | --- |
| 1.000 | 16 ms | 0,4 MB | 0,6 / 0,3 / 1,9 / 3,8 / 11 ms |
| 10.000 | 131 ms | 3,2 MB | 6,2 / 2,8 / 32 / 45 / 61 ms |
| 50.000 | 629 ms | 15 MB | 40 / 14 / 250 / 334 / 416 ms |

### Büyüme

Değişiklik olmayan güncelleme 1.000 → 5.000 atıfta 23 kat, 5.000 → 10.000'de 2,5 kat,
10.000 → 20.000'de 3,9 kat büyüdü (10.000 ve 20.000'de tek örnek). 1.000 → 20.000 arasında üs
≈1,8: karesele yakın. 20.000 atıfta bir güncelleme 7–8,5 dakikadır. Önizleme, kaynakça,
pencere tarafı ve durum JSON'u doğrusal büyür.

**Denetimdeki ölçümle karşılaştırma (`docs/AUDIT-E1.md` §2):** o ölçüm (1.000: 1,3 sn; 5.000:
17 sn; 10.000: 67 sn) başka bir üreticiyle, başka bir makinede ve dipnot başına tek kaynakla
yapılmıştı. Buradaki derlem daha ağırdır (çok kaynaklı dipnotlar, çok ciltli ve yazma eserler,
1.000 atıfta 1.230 kaynak gösterimi). Sayılar doğrudan karşılaştırılamaz; ortak sonuç aynıdır:
güncelleme karesele yakın büyüyor ve değişiklik olmasa da ödeniyor.

## Taklit Word: taban ölçüm (2026-12-09)

Ortam: Chromium 153 (Playwright), sahte Office.js (`scripts/fakeword.mjs`: düzen, sayfalama ve
belge kaydı yok), aynı kapsayıcı. Commit `85833ed`. Pencere 380 × 900. Word gidiş-dönüşüne gecikme
eklenmedi (0 ms); bir denetim çalıştırması 25 ms ile yapıldı. Ham sonuçlar:
`bench/results/word-202612092048-85833ed.md`, `bench/results/word-202612092105-85833ed-g25-s100.md`.
Kütüphane, belgede atıf yapılan eserlerdir (s100: 140 … s700: 980 eser). s1000 ayrı çalıştırıldı
(`bench/results/word-202612092115-85833ed-s1000.md`; 7.000 atıf olduğu için her işlem bir kez);
s1500 ve s1500-yogun ölçülmedi (araç hazır).

"Word" süresi sahte Word'ündür ve ≈0'dır; gerçek Word'ün süresi değildir. Taklit Word'ün verdiği
gerçek bilgi Word gidiş-dönüşlerinin **sayısıdır**: gerçek Word'de her biri ayrıca beklenir.

### İşlemler, ms (n = 3 olanlarda ort. / en kötü; diğerleri tek ölçüm)

| İşlem | s100 (700) | s300 (2.100) | s500 (3.500) | s700 (4.900) | Gidiş-dönüş |
| --- | ---: | ---: | ---: | ---: | ---: |
| Pencere hazır, soğuk (boş HTTP önbelleği, ilk açılış) | 134 | 371 | 155 | 186 | 0 |
| Pencere hazır, sıcak (26–33 dosyanın 24–31'i HTTP önbelleğinden) | 72 / 88 | 90 / 97 | 140 / 170 | 157 / 179 | 0 |
| Kütüphane yükleme (IndexedDB) | 7,5 | 7,2 | 16 | 23 | — |
| İlk güncelleme (çevrilen belge: hepsi yazılır) | 1.121 | 7.247 | 9.840 | 41.768 | 3 |
| Açılışta güncelleme (değişiklik yok) | 1.045 / 1.122 | 6.683 / 7.907 | 21.229 / 23.368 | 39.458 / 40.504 | 3 |
| İzleyici okuması (değişiklik yok, n = 15) | 0,7 / 1,0 | 2,6 / 3,8 | 3,7 / 6,0 | 3,9 / 10,7 | 2 |
| Kaynak arama (n = 20; ilk sorgu en kötü) | 16 / 250 | 18 / 253 | 18 / 225 | 17 / 233 | 0 |
| Atıf önizleme | 59 / 81 | 156 / 202 | 275 / 312 | 374 / 435 | 0 |
| Yeni dipnot: Word'e yazma | 47 / 53 | 165 / 185 | 259 / 298 | 379 / 464 | 2 |
| Yeni dipnot: ardından güncelleme | 811 / 865 | 5.560 / 5.788 | 16.380 / 17.514 | 40.348 / 55.746 | 3 |
| Dipnot düzenleme (pencereden sayfa) | 776 / 791 | 5.806 / 6.238 | 16.220 / 16.833 | 30.658 / 31.069 | 3 |
| Dipnot silme (Word'de) → güncelleme | 823 / 861 | 5.471 / 5.869 | 16.852 / 17.761 | 34.314 / 37.225 | 3 |
| Dipnot taşıma (Word'de) → güncelleme | 701 / 754 | 4.580 / 5.620 | 10.720 / 11.236 | 22.144 / 25.019 | 3 |
| Tam güncelleme (zorla, hepsi yazılır) | 601 | 3.914 | 11.227 | 19.586 | 3 |
| Kaynakça (düğmeden iletiye) | 639 | 4.348 | 9.720 | 22.000 | — |
| Belge denetimi (düğmeden sonuca) | 70 | 129 | 184 | 297 | — |

**s1000 (7.000 atıf, tek ölçüm):** pencere hazır 305 ms (soğuk) / 180 ms (sıcak); ilk güncelleme
83,6 sn; açılışta güncelleme (değişiklik yok) 92,4 sn; yeni dipnot: Word'e yazma 533 ms, ardından
güncelleme 34,6 sn; düzenleme 38,7 sn; silme 37,7 sn; taşıma 41,7 sn; zorla tam güncelleme 35,5 sn;
kaynakça 30,7 sn; önizleme 517 ms; izleyici okuması 6,4 ms; denetim 404 ms; belge ayarı 1,9 MB; en
uzun donma 92,4 sn.

### Donma, bellek, belge verisi

| Ölçü | s100 | s300 | s500 | s700 |
| --- | ---: | ---: | ---: | ---: |
| En uzun tek görev (ana iş parçacığı), ms | 1.155 | 7.935 | 23.406 | 56.126 |
| Belge ayarı (atıf durumu JSON'u), KB | 188 | 554 | 939 | 1.315 |
| Belge ayarı kaydı (JSON + `saveAsync`), ms | 1,7 | 4,1 | 7,3 | 10,8 |
| JS yığını, işlemlerden sonra, MB | 155 | 84 | 94 | 93 |
| Sahte belge akışı (dipnot metinleriyle), KB | 378 | 1.126 | 1.885 | 2.639 |

Her güncelleme tek bir uzun görevdir: süresi boyunca pencere tıklamaya ve yazmaya yanıt vermez.
"Pencere hazır" kısa olsa da ilk güncelleme hemen ardından başlar; pencere fiilen o kadar donar.
Yığın ölçüsü çöp toplamaya bağlı olduğundan kaba bir göstergedir.

### Word gecikmesine duyarlılık (s100, gidiş-dönüş başına 25 ms)

İzleyici okuması 0,7 → 51 ms (2 gidiş-dönüş), Word'e yazma 47 → 108 ms, güncellemenin Word payı
≈76 ms (3 gidiş-dönüş). Künye'nin işlem sayısı belgenin boyutundan bağımsız olarak az ve sabittir;
gerçek Word'de baskın maliyet bir gidiş-dönüşün ne kadar sürdüğü ve büyük okumaların (tam metin,
yazılacak atıf sayısı) Word'deki süresidir. Bunu ancak gerçek Word ölçer.

### Kişisel kütüphane ve yerleşik katalog

| Kütüphane | Pencere hazır (soğuk) | IndexedDB yükleme | Arama (n = 30): ort. / P50 / P95 / en kötü | Yerleşik katalog: ilk / sonraki ort. / en kötü |
| ---: | ---: | ---: | --- | --- |
| 1.000 | 147 ms | 22 ms | 12 / 4,6 / 8,2 / 215 ms | 258 / 82 / 253 ms |
| 10.000 | 338 ms | 102 ms | 21 / 8,9 / 48 / 220 ms | 279 / 47 / 69 ms |
| 50.000 | 1.189 ms | 419 ms | 68 / 23 / 234 / 251 ms | 417 / 137 / 727 ms |

Yerleşik katalog ölçümü derlemedeki katalog parçalarıyla, ağ olmadan yapıldı; ilk sorgu
parçaların yüklenmesini içerir. Kişisel kütüphanede ilk arama (≈210–250 ms) her boyutta en
kötüdür (dizin kurma ve ilk çizim).

## Gerçek Word

**Ölçüm yok: gerçek ortam doğrulaması bekliyor (Adım 6).** Aşağıdaki tablolar kullanıcı
ölçümleri gelince doldurulur; boş hücre "ölçülmedi" demektir. Yöntem, deneme belgeleri ve
Windows ölçüm aracı: `docs/GERCEK-WORD-PERFORMANS.md`; paket `npm run paket:gercek-word`.

### Yöntem (Adım 6)

- Belgeler: `s700-5000` (≈700 sayfa, 5.000 dipnot), `s1500` (10.500), `s1500-yogun` (20.000),
  alıştırma `s100`. Aynı belge iki programa aynı içerikle verilir: atıflar yaygın kaynak
  yöneticisi alanları; Künye onları çevirir, Zotero doğrudan kullanır.
- Her işlemde iki süre: **S1** dipnot eklenip yeniden yazılabilen an, **S2** bütün güncellemelerin
  bittiği an. Kullanıcının kısayol işaretleriyle (±0,3 sn), tekrarların ortancası. Ölçüm aracı
  ayrıca Word'ün arayüz iş parçacığının yanıt vermediği her aralığı (≥ 100 ms) kaydeder.
- Künye'nin kendi kaydı (Bilgi → Performans kaydı) Word payını (`context.sync`) ve Künye'nin
  hesap payını ayırır.
- Kipler eşdeğer sayılmaz: Künye Akıllı güncelleme ↔ Zotero otomatik güncelleme açık (ana
  tablo); Künye Hızlı yazım ↔ Zotero otomatik güncelleme kapalı (ayrı tablo).
- Doğruluk: her adımdan sonra Künye'nin dipnotları `beklenen-<belge>.md` ile (çekirdek motordan,
  `bench/lib/realword.ts`); Nihai denetimde fark 0; elle düzenlenen dipnotlar korunmuş.
- Özet: `node scripts/olcum-ozet.mjs ozet-*.csv olcum-*.csv kunye-perf-*.json dogruluk-formu.csv`.

### s700-5000: tam otomatik güncelleme (ortanca; S1 / S2)

| Adım | Önceki Künye (`1db7a6a` motoru) | Yeni Künye (Akıllı) | Zotero (otomatik) |
| --- | --- | --- | --- |
| A1 Soğuk açılış | | | |
| K0 Çevirme / ilk güncelleme | | | |
| K1 Başa yeni dipnot | | | |
| K2 Ortaya yeni dipnot | | | |
| K3 Sona yeni dipnot | | | |
| K4 İlk atıftan önce | | | |
| K5 İlk atfı silme | | | |
| K6 Dipnotu taşıma | | | |
| K7 Cilt/sayfa değiştirme | | | |
| K8 İki kaynaklı dipnot | | | |
| K11 Kaynakça | | | |
| K12 Nihai denetim / Refresh | | | |
| R1 Kapatıp açma | | | |
| R2 Açılıştan hemen sonra dipnot | | | |
| Y1 10 dk yazım: ≥ 1 sn donma (eklentisiz: …) | | | |

### s700-5000: ertelenmiş güncelleme (ayrı; eşdeğer sayılmaz)

| Adım | Yeni Künye (Hızlı yazım) | Zotero (otomatik güncelleme kapalı) |
| --- | --- | --- |
| K1, K2, K4 (S1) | | |
| Kesinleştirme / Refresh (S2) | | |
| Y2 yazım + 5 dipnot | | |

### s1500 ve s1500-yogun (stres)

| Belge · adım | Önceki Künye | Yeni Künye | Zotero |
| --- | --- | --- | --- |
| s1500 A1, K0, K2, K4, K6, K12, R1, R2 | | | |
| s1500-yogun A1, K0, K2, K12 | | | |

### Ortam

| Alan | Değer |
| --- | --- |
| Tarih | |
| Word sürümü, kanal | |
| Zotero sürümü, stil | |
| Windows, işlemci, bellek, disk | |
| Word'e göre sayfa sayısı (s700-5000 / s1500 / s1500-yogun) | |

Deneme belgelerinin geçerliliği (LibreOffice 24, Word değil): `s100` 93, `s300` 276, `s500` 459,
`s700` 642 sayfa dizildi (tahmin 100/300/500/700). `s700-5000` eksiksiz açıldı (ODT üzerinden 725
sayfa) ama doğrudan PDF dışa aktarımında LibreOffice çöktü (KI-065). Word'de açıldıkları henüz
denenmedi.

## Tespit edilen darboğazlar

Sıra, ölçülen etkiye göredir. "Olası neden" yazanlar kodla desteklenir ama ayrıca ölçülmedi.

1. **Her güncellemede bütün atıflar yeniden biçimlenir (KI-006, P0).** citeproc
   `rebuildProcessorState` güncelleme süresinin %94–99'u (1.000 atıf ve üstü). Karesele yakın
   büyür: değişiklik olmayan güncelleme 1.000 atıfta 2,2 sn, 5.000'de 51 sn, 10.000'de 130 sn
   (çekirdek). Değişiklik olmasa da ödenir: pencere açılışı, belge sekmesine dönüş, izleyicinin
   imza değişikliği. Yeni dipnot, düzenleme, silme ve taşıma aynı maliyettedir; işlemin büyüklüğü
   önemsizdir. 20.000 atıfta 7–8,5 dakika.
2. **Güncelleme ana iş parçacığında tek parça çalışır (B-07).** Taklit Word'de en uzun görev s100'de
   1,2 sn, s700'de 56 sn. Bu sürede pencere donar. Çalışma bölünemediği için kullanıcı işlemi
   yarıda kesemez.
3. **Atıf önizlemesi belgenin boyutuyla doğrusal büyür (B-03).** 100 atıfta 11 ms, 1.000'de 106 ms,
   5.000'de 533 ms, 10.000'de 1,1 sn. Olası neden: citeproc `previewCitationCluster`
   (`processCitationCluster`, PREVIEW kipi) önizlemeden önce belgedeki atıf ve eser kayıtlarının
   kopyasını alıp sonra geri yükler. Pencerede ayrıca önizlemeden önce bütün eserler motora yeniden
   verilir (`setItems`; ölçülen payı küçük: s700'de 11 ms).
4. **Pencerede güncelleme süresi aynı belgede değişken; açılıştaki güncelleme en yavaş.** s1000'de
   açılıştaki güncelleme 84–92 sn, sonraki işlemlerin güncellemesi 35–42 sn; s700'de 39–42 sn'ye
   karşı 22–40 sn. Zorla tam güncelleme (yeni motor) s100 ve s700'de olağan güncellemeden hızlı
   (601 ms'ye karşı 700–820 ms; 19,6 sn'ye karşı 22–40 sn), s1000'de fark yok. Olası nedenler:
   yeni açılan sayfada citeproc kodunun henüz derlenmemiş (JIT) olması; citeproc kayıt defterinin
   önceki çalıştırmalardan kalan durumu. Çekirdek ölçümde (aynı süreçte tekrarlanan örnekler) bu
   fark görülmez. Ayrıca incelenmeli.
5. **Kaynakça.** Tek başına doğrusal ve görece ucuz (5.000 atıfta 0,7 sn), ama "Kaynakça ekle"
   düğmesi bir tam güncelleme yapar (s700'de 22 sn).
6. **Belge ayarı tek parça JSON (KI-007).** s700'de 1,3 MB; her kayıtta bütünü yazılır. Künye
   tarafı ucuz (11 ms), ama `saveAsync`'in gerçek Word'deki süresi ve belge dosyasındaki büyüme
   bilinmiyor; gerçek Word'de ölçülmeli.
7. **Büyük kişisel kütüphane.** 50.000 kayıtta açılışta dizin kurma 0,6 sn (çekirdek), IndexedDB
   0,4 sn; arama P95'i 234–250 ms (B-01 hedefi ≈100 ms). 10.000 kayda kadar hedef karşılanıyor.
8. **İlk arama ve ilk katalog sorgusu.** Kütüphane boyutundan bağımsız ≈210–250 ms; yerleşik
   katalogda ilk sorgu 258–417 ms.

Darboğaz olmayanlar (ölçüldü): izleyici okuması (s700'de 4 ms, 2 gidiş-dönüş), Word gidiş-dönüş
sayısı (ekleme 2 + güncelleme 3, belge boyutundan bağımsız), durum JSON'u yazma/okuma (10.000
atıfta 22/17 ms), CustomXML kopyası (10.000 atıfta 90 KB, 36 ms), belge denetimi (s700'de 0,3 sn),
pencere açılışı (sıcak önbellekle 70–160 ms; ilk güncelleme hariç).

Bilinmeyenler (yalnız gerçek Word ölçer): bir gidiş-dönüşün süresi, ilk güncellemede binlerce
atıfın yazılma süresi, `saveAsync` süresi, dizgi ve sayfalama, belge dosyası boyutundaki artış,
WebView2/WKWebView'deki JS hızı.

## Önerilen optimizasyon sırası

Ölçmeden iyileşme iddia edilmez; her adımdan sonra aynı araçlarla yeniden ölçülür ve sonuç
"tam güncellemeyle birebir aynı" eşdeğerlik testinden geçer (AC-E2.04-1).

1. **Değişiklik yoksa citeproc'u çalıştırmamak.** Atıf sırası, kaynak gösterimleri ve eserler
   değişmediyse önceki biçimleme sonucu geçerlidir. En küçük ve en güvenli adım: açılıştaki ve
   izleyicinin tetiklediği boş güncellemeyi (1.000 atıfta 2,2 sn, 5.000'de 51 sn) kaldırır. (E2.04)
2. **Artımlı biçimleme.** Ekleme, silme, taşıma ve düzenlemede yalnız etkilenen atıfları yeniden
   biçimlemek: ilk/sonraki atıf ve "aynı yer" konumu deterministik hesaplanır, eser başına biçim
   önbelleğe alınır; citeproc yalnız değişen atıflarda çağrılır. KI-006'nın asıl çözümü. (E2.03,
   E2.04)
3. **Ağır işi ana iş parçacığından almak.** Biçimlemeyi Web Worker'a taşımak ya da parçalara
   bölmek; donmayı (B-07) 1. ve 2. adımdan bağımsız olarak giderir. Office.js çağrıları pencerede
   kalır. (E2.01 sonrası, E2.04 ile)
4. **Önizlemeyi belgeden ayırmak.** Önizleme için belgedeki kayıtları taşımayan ayrı, küçük bir
   motor ya da 2. adımdaki konum hesabı; hedef ≈100 ms (B-03). (E2.06)
5. **Güncelleme süresindeki değişkenliği incelemek** (darboğaz 4): açılıştaki yavaşlık ve uzun
   ömürlü motor ayrı ayrı ölçülür; motoru yenilemek ucuz bir kazançsa uygulanır.
6. **Kaynakça önbelleği.** Atıf yapılan eser kümesi değişmediyse kaynakçayı yeniden üretmemek;
   "Kaynakça ekle" düğmesinin tam güncelleme yapmaması.
7. **Belge ayarının parçalı/fark yazımı** (KI-007): gerçek Word'de `saveAsync` süresi ve dosya
   büyümesi ölçüldükten sonra karar verilir.
8. **Büyük kütüphanede arama** (50.000 kayıtta P95 ≈250 ms): dizinin kademeli kurulması ve kısa
   sorgularda aday sınırı. (E2.06)

1–3 birlikte hedef ölçeği (5.000–20.000 atıf, B-04/B-05 < 1 sn, B-06 1–2 sn) ilk kez mümkün kılar;
4–8 ayrı ayrı küçük kazançlardır.

## Önceki ölçümler

| Tarih | Kimlik | Ölçüm | Ortam | Kaynak |
| --- | --- | --- | --- | --- |
| 2026-12-09 | B-01 | 20.000 kayıtlık kütüphanede bir arama < 100 ms (test eşiği) | birim | `test/core.test.ts` "20 000 items under 100 ms" |
| 2026-12-09 | B-08 | 1.000 atıflık güncelleme planı < 6.000 ms (test eşiği; gerileme denetimi, hedef değil) | birim | `test/core.test.ts` "1000 notes render in a few seconds" |
| 2026-12-09 | B-08 | `planRefresh`: 1.000 atıf 1.325 ms; 5.000 atıf 16.961 ms; 10.000 atıf 66.873 ms (tek kaynaklı dipnotlar, başka üretici) | birim (Node 22) | `docs/AUDIT-E1.md` §2, §7 |
| 2026-12-09 | B-07 | Vefeyât şahıs dökümü, 3.000 paragraf: gömülü: döküm 350 ms, en uzun donma 106 ms; tek başına: 383 / 103 ms | taklit Word | `npm run smoke:vefeyat` |
| 2026-12-09 | — | 20.000 kayıtlık kütüphane yedeği: XML 0,3 MB, paketleme 249 ms, açma 186 ms | birim (Node 22) | `test/privacy.test.ts` |

## Masaüstü otorite deposu (2026-12-11)

Linux x86_64 bulut ortamı, 4 işlemci kotası, Node 24.22.3, SQLite 3.54.1.
`npx tsx bench/otorite-depo.ts` her turda iki yeni dosya açtı. Beş turda
1.000 yapay eser için ortanca değerler aşağıdadır. Birim testleri aynı ortamda
çalışıyordu. Yedekte gerçek kütüphane ve PDF dosyaları yoktu.

| İşlem | Ortanca |
| --- | ---: |
| SQLite yedeği, dönüşüm ve toplu yazım | 38,4 ms |
| İlk eşitleme, aynı süreçte ikinci SQLite dosyası | 122,2 ms |

`npx tsx bench/otorite.ts` ayrı koşuda 7.934 DİA satırından otoriteyi
190,0 ms ortancayla kurdu. Değişikliksiz aktarım 443,7 ms, ilk tembel arama
0,55 ms sürdü. 678 dilimde düz JSON 10,0 MB, en büyük dilim 1.181 KB idi.
Şahıs kartı 5.000 tablo satırı ve 5.000 kütüphane kaydıyla 24,2 ms ortanca
verdi. Sıkı biçim henüz öneridir. Ağ, gerçek Word ve kullanıcı bilgisayarı ölçülmedi.

## Şahıs kartı ve baskı önerileri (11D, 2026-12-11)

Linux x86_64, Node 24.22.3, aynı bulut makinesi. `bench/otorite.ts` içindeki
5.000 yapay tablo satırı, 50 yerel kişi ve 5.000 yapay kütüphane kaydı kullanıldı.
Önceki sürüm `b72ff46`. İki sürümde de kişi kaydı ve bibliyografya, yeni sürümde
ayrıca baskı önerileri hesaplandı. Seçilen kişinin adları kart başına bir kez çözümleniyor.

| Çekirdek hesabı | Önce | Sonra |
| --- | ---: | ---: |
| Ayrı çalıştırmalar, 5 turun ortancası | 43,1 ms | 20,2 ms |
| Aynı süreçte karşılaştırma, 31 turun ortancası | 46,2 ms | 19,0 ms |
| Aynı karşılaştırma, 95. yüzdelik | 72,9 ms | 40,0 ms |

İkinci ölçümde aynı girdilerle iki işlevi art arda çağırıp her turda sırayı
tersine çevirdik. İlk 5 ısınma turunu attık. Sıralı 31 sürenin 16. ve 30.
değerleri raporlandı. Makinedeki diğer işler süreleri etkileyebilir.
Dosya okuma, not tarama, ekran çizimi, IndexedDB ve gerçek Word bu ölçümün dışında.

### Taklit Word, önceden açılmış kart

Aynı makinede Chromium ve sahte Office.js ile gömülü kartın altı kütüphane
kaydı olan sınama verisi kullanıldı. Kartı programla yeniden açma ile
`.own-details` öğesinin yeniden kurulması arasındaki süre `MutationObserver`
ile ölçüldü. Her koşulda ilk tur dışarıda bırakıldı. Sonraki 11 turun ortancası
dosya seçilmeden **3,7 ms**, 5.000 yapay fişlik dosya (1.902.634 bayt, 50 ilgili
fiş) oturuma yüklendikten sonra **3,2 ms** oldu. Bu küçük fark hızlanma kanıtı
sayılmaz. Fiş listesi kapalıydı. İlk dosya okuma, dosyanın dizinlenmesi,
tarayıcının ekranı boyaması ve Word'ün yanıt süresi ölçüme dahil değildir.
Gömülü arayüz sınaması dosya okuyucu modülünün yalnız seçimde yüklendiğini
ve ilk 30 fişin ardından kalan fişin istekle gösterildiğini de denetler.

## Masaüstü beta bildirimi (2026-12-12)

0.1.1 bildirimi 632 bayt, Windows x64 paketi 127.311.528 bayt. Kurulu
0.1.0 bildirimi açılıştan 10 saniye sonra ister. Paket yalnız indirme
onayından sonra alınır. Kullanıcı bilgisayarında açılış süresi ölçülmedi.

## Masaüstünde eski makaleye PDF bulma (2026-12-12)

Linux, Node 24.22.3. Tek yapay makale, iki yerel dizin parçası, DOI eşleşmesi,
çevrimiçi katalog kapalı. `CatalogService.articlePdf` ilk çağrı 5,73 ms,
sonraki 100 çağrının ortancası 0,021 ms, en yavaşı 2,68 ms. İndirilen parça
sayısı sıfır. Büyük katalog, yayıncı sitesi ve gerçek Windows süreleri ölçülmedi.
Kayıt açıldığında arama yapılmadığı arayüz testinde ayrıca denetlendi.

## Masaüstü 0.1.2 beta (2026-12-12)

Güncelleme bildirimi 714 bayt, imzasız Windows x64 paketi 127.313.876 bayt.
Açılışta yalnız bildirim sorgulanır. Kullanıcı bilgisayarında açılış ve
indirme süreleri ölçülmedi.

## 12 Aralık 2026 — ortak kimlik ve kart

Linux bulut ortamı, Node 24.22.3. Aynı `bench/otorite.ts` ile dört ayrı
`npx tsx` çalıştırması, sırasıyla 8d5950a, f679bf7, f679bf7, 8d5950a.
Tablo, her sürümün iki çalıştırmasını ayrı verir. Kartta 5.000 yapay tablo
satırı ve 5.000 kütüphane kaydı kullanıldı. İlk açılış beş ölçümün ilkidir.

| İşlem | 8d5950a | f679bf7 |
| --- | --- | --- |
| Şahıslarım, 5.000 + 50 yerel kayıt, ortanca ms | 191,6 / 230,7 | 150,2 / 173,7 |
| 5.000 satır, 23 karar, ms | 220,9 / 235,2 | 190,9 / 198,1 |
| İlk kart, ms | 26,4 / 28,2 | 34,3 / 32,5 |
| Kart, ortanca ms | 18,5 / 16,3 | 7,6 / 7,9 |
| Kimlik türetme, µs | 5,6 / 4,1 | 3,5 / 3,9 |

İlk kart iki koşuda da daha yavaştı. Tam dizin kuran ara sürümdeki 61,8 ve
106,9 ms değerleri nedeniyle sonuçlar son 32 sorguyla sınırlandı. Kartın
ortanca süresi ve liste süresi düştü. Word yazım hızına ilişkin ölçüm yok.
Derleme, görev bölmesi ve komut girişlerinde otoritenin statik yüklenmesini
reddeder. Geçici kopyada başlangıca kimlik kodu bağlanınca bu kontrol durdu.

## 12 Aralık 2026 — isteğe bağlı dipnot bağlamı

Linux x64, Node 24.22.3, `npx tsx bench/otorite.ts`. Dokuz hazır aday ve dokuz
yapay eser nispetiyle kısa bir paragraf ve notta `noteContext` ve `resolveMention`
toplamı 500 tekrarda ortanca 0,074 ms sürdü. Mevcut aday puanlama ölçümünde
ortanca 0,020 ms, en uzun 6,28 ms. 7.934 satırdan otorite kurma ortancası 162,9 ms.
Bu CPU ölçümü Office çağrısını, adayların hazırlanmasını, disk ve ekran işlemlerini
kapsamaz. Gerçek Word'de yazma gecikmesi ölçülmedi.

## 12 Aralık 2026 — Vefeyât Atlası

Linux x64, Node 24.22.3. `npx tsx bench/atlas.ts` ile aynı süreç içinde
11 çalıştırmanın ortancası. Yapay şahıslar ve kaynaklar kullanıldı.

| İşlem | Girdi | Ortanca |
| --- | --- | ---: |
| Ağ kurma | 1.001 şahıs, 1.000 ilişki | 6,84 ms |
| Talebeleri yönlü izleme | 1.000 bağlık zincir | 0,44 ms |
| Döküm okuma ve kimlikle gruplama | 10.000 satır, 1.000 kimlik | 11,44 ms |

Bu ölçümler SQLite, süreçler arası iletişim ve ekran çizimini kapsamaz.
Aynı ortamda diğer denetimler de çalışırken `npx tsx bench/otorite.ts`
dokuz adaylı bağlam puanlamasında 0,075 ms ortanca verdi. Gerçek Word'de
yazma gecikmesi ölçülmedi. Atlas eklentiye eklenmedi.

## 12 Aralık 2026 — Adım 11 denetimi (önce/sonra)

Linux kabı, Node 22, aynı kapta sırayla. "Önce" `3415697`, "sonra" `claude/adim-11-denetim`.
Ayrıntı: `docs/AUDIT-ADIM-11.md` §6.

| İşlem | Önce | Sonra |
| --- | ---: | ---: |
| Atlas ağı, 1.000 ilişki | 8,38 ms | 5,94 ms |
| Silsile, 1.000 bağ | 0,72 ms | 0,48 ms |
| Döküm, 10.000 satır | 16,60 ms | 13,28 ms |
| Otorite kurma, 7.934 satır | 108,8 ms | 132,6 ms |
| Şahıslarım, 5.000 satır | 196,3 ms | 143,0 ms |
| Tabakat araması | 7,78 ms | 7,60 ms |

Farklar ölçüm oynamasıdır; düzeltmeler bu yollara dokunmadı. Eklenti paketi önce ve sonra
bayt bayt aynı. Gerçek Word'de ölçüm yapılmadı.

## 12 Aralık 2026 — 11H alfabeler arası arama

Linux kabı, Node 22, `npx tsx bench/ad-ara.ts`. DİA kataloğunun ilk 5.000 şahsı (kısa, tam ve
Arapça adları). 10 sorgu × 11 tur.

| İşlem | Ortanca |
| --- | ---: |
| Anahtar hazırlama, 5.000 şahıs (ilk farklı yazımlı aramada bir kez) | 169,8 ms |
| Bir arama, 5.000 şahıs | 7,59 ms (en kötü 28,69) |
| Arap harfli metinde ad bulma, ≈30.000 karakter | 12,82 ms |

Ekran çizimi dahil değil. Gerçek Word'de ölçülmedi.

## 12 Aralık 2026 — Bitişik atfı bulma

`test/atif-birlestir.test.ts` içinde taklit Word çağrıları sayıldı.
Atıf ekleme komutunda, boş paragrafta konumu okumak için iki,
bitişik atıf ya da not numarasını doğrulamak için üç `context.sync()`
çağrısı ölçüldü. Önceki ana metin denetimi yalnız imlecin içindeki
alanı okuyordu. Yeni denetim paragrafın imlece kadarki kısmına da bakıyor.
Elle yazılmış ayıraçta güncellemeden sonra konum yeniden doğrulanıyor
ve silme için bir ek çağrı yapılıyor. Biçimleme ve belgeyi güncelleme bu
sayıların dışında. Yazım ve imleç izleme yoluna çağrı eklenmedi.
Gerçek Word'de gecikme ölçülmedi.

İmleç atfın içindeyken `test/atif-birlestir.test.ts` hem metin hem dipnot
içinde konumu bir `context.sync()` çağrısıyla doğruladı. Düzenleme ekranından
kaynak eklenirken bu kontrol kaydetme anında yapılır. Önceki paragrafı veya
belgenin kalanını aramaz. Gerçek Word'de süre ölçülmedi.

## 19 Aralık 2026 — Yerleşik katalog parçaları (W3.01)

Komut: `node scripts/bench-katalog.mjs dist/v-base dist/addin/data` (30 sabit sorgu; her sorgu
soğuk önbellekle, makale ve kitap kataloğunda birlikte; meta sayılmaz). Ölçülen, istenen dosya
sayısı ve dosyaların gzip boyutudur (GitHub Pages gzip ile sunar). **Ağ süresi ölçülmedi**; yerel
diskte okuma süresi anlamlı olmadığından yazılmadı.

| Düzen | Toplam istek | Toplam gzip | Ortanca / en çok (sorgu başına) | Site (`du -sm`) |
|---|---|---|---|---|
| Önce: 250 kayıtlık parça, dizin 3 harf | 1.617 | 35.100 KB | 1.189 KB / 1.958 KB | 629 MB |
| Yalnız dizin bölme (64 KB) | 1.729 | 33.312 KB | 1.162 KB / 1.958 KB | — |
| 50 kayıt + dizin bölme (**seçilen**) | 2.078 | 10.505 KB | 354 KB / 662 KB | 700 MB |
| 25 kayıt + dizin bölme | 2.156 | 6.489 KB | 217 KB / 501 KB | ≈745 MB |

Sonuç kimlikleri ve toplamlar 30 sorgunun hepsinde öncekiyle aynı (betik karşılaştırır).
Yükün çoğu dizin değil kayıt parçalarıdır: ilk 40 aday dağınık parçalarda durduğundan her aday
ayrı bir parça indirtir. 25 kayıtlık parça daha az bayt indirir ama Pages sınırına (950 MB
denetimi) payı azaltır; katalog büyüdükçe pay gerektiğinden 50 seçildi.
Bölünmüş önekin kendisi aranınca ("türk" → `turk`) önek araması bütün alt parçaları ister:
"türk tarihi" 68 yerine 157 istek (gzip 1.797 → 661 KB).

| Sorgu | Önce: istek / gzip | Sonra: istek / gzip |
|---|---|---|
| kur'an tefsir | 56 / 1344 KB | 61 / 364 KB |
| türk tarihi | 68 / 1797 KB | 157 / 661 KB |
| hadis usulü | 63 / 1249 KB | 78 / 385 KB |
| gazali ihya | 83 / 1957 KB | 97 / 562 KB |
| ibn teymiyye | 59 / 1132 KB | 63 / 296 KB |
| tasavvuf | 28 / 703 KB | 61 / 351 KB |
| islam hukuku | 44 / 1020 KB | 63 / 395 KB |
| osmanlı medrese | 63 / 1303 KB | 74 / 379 KB |
| fıkıh usulü | 63 / 1266 KB | 74 / 375 KB |
| kelam | 47 / 961 KB | 70 / 359 KB |
| mutezile | 58 / 1189 KB | 70 / 339 KB |
| eş'ari | 61 / 1243 KB | 76 / 377 KB |
| maturidi te'vilat | 40 / 834 KB | 44 / 224 KB |
| beyzavi | 51 / 1098 KB | 55 / 283 KB |
| buhari sahih | 55 / 1156 KB | 60 / 285 KB |
| zemahşeri keşşaf | 43 / 879 KB | 48 / 227 KB |
| fahreddin razi | 64 / 1237 KB | 74 / 353 KB |
| ibn sina | 61 / 1352 KB | 74 / 398 KB |
| farabi | 58 / 1261 KB | 68 / 333 KB |
| ibn rüşd | 60 / 1174 KB | 69 / 342 KB |
| taftazani | 41 / 659 KB | 47 / 179 KB |
| siyer | 52 / 1092 KB | 72 / 374 KB |
| kerbela | 69 / 1326 KB | 72 / 345 KB |
| din eğitimi | 39 / 888 KB | 84 / 382 KB |
| değerler eğitimi | 55 / 1344 KB | 60 / 331 KB |
| türkiye | 23 / 799 KB | 67 / 331 KB |
| karar | 72 / 1757 KB | 77 / 391 KB |
| sabri erturhan | 35 / 693 KB | 37 / 222 KB |
| umdetul kari | 50 / 1438 KB | 65 / 389 KB |
| takrir | 56 / 934 KB | 61 / 256 KB |

## 19 Aralık 2026 — Istılah terim yazımı denetimi (W3.05)

Komut: `node scripts/bench-istilah.mjs` (5 çalıştırmanın ortancası; bu geliştirme kapsayıcısı, Node 22,
4 çekirdek). Metin: DİA kısa tanımlarının art arda eklenmesiyle 4,13 milyon karakter (≈2.000 sayfa);
kullanıcı verisi yok.

| Ölçüm | Ortanca |
|---|---|
| Sözlüğü kurma (17.601 DİA maddesinden 1.649 terim, 1.360 kök) | 96 ms |
| Terim yazımı denetimi (4,13 M karakter) | 823 ms |

Yalnız Künye'nin kendi işlem maliyetidir. **Word'ün belge metnini okuma süresi (`documentText`) ve
gerçek Word'de görev bölmesindeki süre ölçülmedi.** Denetim yalnız "Terim yazımını denetle"ye
basılınca çalışır; atıf ve kaynakça yoluna kod eklenmedi.

**Güncelleme (aynı gün, eksiklerin giderilmesi):** ikinci ölçüt (tanımı kavram anlatan maddeler),
ses düşmesi tablosu ve atıf/kaynakça metninin sayımdan çıkarılması eklendikten sonra aynı komutla:

| Ölçüm | Ortanca |
|---|---|
| Sözlüğü kurma (1.713 terim) | 122 ms |
| Terim yazımı denetimi (4,13 M karakter, 122 bulgu) | 943 ms |

Toplu değiştirmenin (`replaceWords`) Word'deki süresi ölçülmedi.

## 19 Aralık 2026 — Haricî arama: Crossref + K10plus (W3.02)

Komut: `node scripts/bench-haricarama.mjs`. Bu geliştirme kapsayıcısından gerçek servislere, 10 genel
konu sorgusu (kullanıcı verisi yok), kaynak başına en çok 10 sonuç, iki kaynak paralel. Tek çalıştırma.

| Sorgu | ms | Crossref | K10plus | Süzgeçte atılan |
|---|---:|---:|---:|---:|
| usul fıkıh tarihi | 1.722 | 2 | 0 | 8 |
| istihsan | 1.927 | 8 | 10 | 0 |
| gazzali kelam | 1.651 | 1 | 1 | 9 |
| hadis tenkidi | 862 | 10 | 2 | 0 |
| tasavvuf tarihi | 1.092 | 9 | 6 | 4 |
| kuran tefsir usul | 1.189 | 1 | 1 | 9 |
| maturidi | 1.423 | 1 | 8 | 11 |
| islam hukuku 2015 | 2.214 | 1 | 3 | 9 |
| ibn sina metafizik | 1.957 | 0 | 4 | 12 |
| osmanlı medrese | 1.132 | 10 | 9 | 0 |

Ortanca 1.651 ms, en çok 2.214 ms (iki servisin yavaş olanı belirler). Süre ağa ve servise bağlıdır;
Word'ün tarayıcı bileşeninde ölçülmedi. İlk denemede Crossref `select=language` alanını reddetti
(HTTP 400) ve K10plus `pica.all` konu başlıklarını da taradığı için sonuçların çoğu süzgeçte atıldı;
ikisi düzeltildikten sonraki ölçüm yukarıdadır. Haricî arama yalnız istenince çalışır; yerel aramaya
maliyeti yoktur (modül istek üzerine yüklenir).

## 19 Aralık 2026 — Künye ID baskılar (W3.04)

Komut: `node scripts/bench-baskilar.mjs` (5 çalıştırmanın ortancası; bu geliştirme kapsayıcısı, Node 22).
Yapay kayıtlar.

| Ölçüm | Ortanca |
|---|---|
| Bir eserin baskıları: 10.000 kayıtlık kütüphane + 60 katalog kaydı (64 baskı) | 21,0 ms |
| Karışık baskı denetimi: 3.000 atıf (500 eser bildirildi) | 16,7 ms |

Katalog araması (`builtinCandidates`, parça indirme) bu ölçüme girmez; W3.01 ölçümündeki arama
maliyetiyle aynıdır ve yalnız "Baskılar" açılınca yapılır. Otorite çekirdeği açılışta yüklenmez
(derleme denetimi, AC-11P-1); tercih olmayan belgede atıf sepeti modül yüklemez. Word'de ölçülmedi.

## 19 Aralık 2026 — Neşir/tahkik ayrımı kısa atıfta (İSNAD § 2.8-2.9)

`node scripts/bench.mjs core` (5.000 atıf, 1.000 eser), değişiklikten önce (07296d9) ve sonra; aynı
kapsayıcı, ardışık çalıştırma. Sonuç dosyaları `bench/results/core-202612191639-07296d9.*` (önce) ve
`core-202612191652-07296d9.*` (sonra).

| Ölçüm (p50) | Önce | Sonra |
|---|---:|---:|
| ilk güncelleme (hepsi yazılır) | 49.776 ms | 57.688 ms |
| değişiklik yok (izleyici) | 74,2 ms | 71,1 ms |
| ortaya yeni dipnot | 101 ms | 95,1 ms |
| ortadan dipnot silme | 103 ms | 91,8 ms |
| dipnot düzenleme (sayfa) | 99,1 ms | 99,2 ms |
| kayıt hazırlama (`items`, ilk güncellemede) | 14,8 ms | 16,4 ms |

Olağan güncellemelerde fark gürültü düzeyinde. İlk güncellemedeki fark citeproc'un `citations`
adımındadır (51,6 → 57,2 sn, n=3); bu belgede işaret alan kayıt yoktur ve Künye'nin eklediği hesap
`items` adımındadır (+1,6 ms), bu yüzden fark çalıştırmalar arası oynama olarak değerlendirildi;
kesinleştirmek için tekrar ölçümü gerekir. Ayrı ölçüm (yapay): 6.000 atıf, 2.000 kayıtta işaret
hesabı 5,2 ms (işaret yok) ile 13,2 ms (1.000 işaret).

## 19 Aralık 2026 — Şahıs kartında ilmî ilişkiler (W3.03)

Komut: `node scripts/bench-iliskiler.mjs` (7 çalıştırmanın ortancası; bu geliştirme kapsayıcısı,
Node 22). Katalog `vefeyat/data/catalog.csv` (7.934 şahıs); fişler yapay.

| Ölçüm | Süre |
|---|---|
| Karşı taraf araması, ilk yazış (arama anahtarları kurulur) | 46,0 ms |
| Sonraki arama (2 sonuç) | 0,6 ms (ortanca) |
| Sonuçsuz arama (bütün katalog taranır) | 0,3 ms (ortanca) |
| 353 fişten kartın şahsına ait 66 fiş + kronoloji | 0,53 ms (ortanca) |
| 353 fişi depodan okuma ve denetleme | 1,9 ms (ortanca) |

Anahtar kurma çalışma kataloğu başına bir kez, ilk yazışta yapılır; ek kataloglarla büyüyen
katalogda doğrusal artar (ölçülmedi). Kart kapalıyken hiçbir iş yapılmaz. Word'de ölçülmedi.

## 19 Aralık 2026 — Eser ilişkileri: karşı eser araması (W3.04, AC-W3.04-8)

`node scripts/bench-baskilar.mjs` (5 çalıştırmanın ortancası; aynı kapsayıcı). 10.000 yapay kayıtlık
kütüphane. Aynı çalıştırmada önceki iki ölçüm 15,0 ve 10,4 ms çıktı (önceki ölçüm 21,0 ve 16,7 ms;
kod değişmedi, fark kapsayıcı gürültüsü).

| Ölçüm | Ortanca |
|---|---|
| Karşı eser araması, her tuşta (4 baskı → 1 eser) | 6,1 ms |
| Sonuçsuz arama (bütün kütüphane taranır) | 3,9 ms |

Fişler yalnız "Baskılar" açılınca okunur; modül o zaman yüklenir. Word'de ölçülmedi.

## 20 Aralık 2026 — Versiyon, nüsha, pasaj (W3.04, AC-W3.04-13)

`node scripts/bench-baskilar.mjs` (5 çalıştırmanın ortancası; aynı kapsayıcı; 10.000 yapay kayıt).

| Ölçüm | Ortanca |
|---|---|
| Pasaj formu: eserin kütüphanedeki baskıları (her panel çiziminde) | 18,9 ms |
| 64 baskının versiyonu (KV) | 0,37 ms |

İlk sürüm baskıları eser kimliğiyle (her kayıt için SHA-256) karşılaştırıyordu: 125,7 ms; eser
anahtarıyla karşılaştırmaya geçildi (aynı sonuç). Yalnız "Baskılar" açılınca çalışır. Word'de ölçülmedi.


## 21 Aralık 2026 — Katalog sonuçlarını sıralama (W3.02, AC-W3.02-10)

Vitest içinde `sortBooks`, yerleşik kitap verisinin ilk 4.000 kaydından 40'lık dilimlerle (100 tekrar ortalaması; aynı kapsayıcı).

| Ölçüm (40 kayıt) | Ortalama |
|---|---|
| Yazara göre | 0,45 ms |
| Başlığa göre | 0,14 ms |
| Yıla göre | 0,03 ms |

İndirme değişmedi: `shardedSearch` önceden de 40 adayı indirip sıralıyordu, yalnız ilk 15'i dönüyordu; şimdi 40'ı döner. Başka sıralamada 15 yerine en çok 40 satır çizilir; çizim süresi ölçülmedi. Word'de ölçülmedi.

## 22 Aralık 2026 — Dergi şablonu farkları (W6.02)

`node scripts/bench-dergi.mjs` (5 çalıştırmanın ortancası; aynı kapsayıcı; yapay metin).

| Ölçüm | Ortanca |
|---|---|
| 150 paragraf, 12.000 kelime (makale) | 3,4 ms |
| 10.000 paragraf, 800.000 kelime | 165,9 ms |

Aynı gün, dipnotlar da tek tek karşılaştırılırken: 150 paragraf ve 75 dipnot 2,7 ms; 10.000 paragraf ve
5.000 dipnot 166,5 ms. Metin stilleri de karşılaştırılırken 3,4 ms ve 133,8 ms.

İlk sürüm bölüm metnini her paragrafta yeniden birleştiriyordu: 10.000 paragrafta 9,2 sn; satır listesine
geçildi. Yalnız "Farkları göster" ve "Seçilenleri uydur" ile çalışır. **Word'ün paragraf biçimlerini okuma
ve yazma süresi ölçülmedi.**

## 23 Aralık 2026 — Makaleyi şablona yerleştirme (W6.02)

Chromium, taklit Word; `DERGI_PERF=1 node scripts/dergi-smoke.mjs`. 6.000 paragraf ve dipnotlu makale:
okuma, yerleştirme, yeniden okuyup karşılaştırma toplam 2,8 sn (yalnız düğmeye basınca çalışır).
Word'ün belgeyi verme ve yeni belgeyi açma süresi bunun dışındadır, ölçülmedi.

## 23 Aralık 2026 — DİA yazımı denetimi ve kavram dizini (W3.05)

Node 22, Linux kabı, başka işler çalışırken; Word'ün okuma ve sayfa verme süresi dahil değildir.
Metin: DİA'nın kısa tanımları (yaklaşık 182.000 kelime, 17.068 paragraf) ve `docs/*.md` (yaklaşık
109.000 kelime, 7.321 paragraf).

| İşlem | DİA tanımları | docs |
| --- | --- | --- |
| Terim dizini + DİA yazım sayımı (oturumda bir kez) | 0,6 + 1,0 sn | aynı |
| DİA yazımına uymayanlar | 1,1–1,2 sn | 0,4–0,5 sn |
| Belge içi tutarsızlık | 0,4 sn | 0,2 sn |
| Kavram taraması | 4,0 sn | 1,4 sn |

Doğruluk: DİA'nın kendi metninde 56 bildirim (çoğu DİA'nın eser adlarındaki yazılışı); düzeltme
işaretleri silinmiş aynı metinde tek kelime önerilerinin 2.880'i DİA'nın aslıyla aynı, 30'u farklı.

## 27 Aralık 2026 — Katalogda alan süzgeci (W3.02, AC-W3.02-11)

Yerleşik katalogun tamamı (1.248.702 makale, 222.134 kitap; aynı kapsayıcı, Node). Doğruluk: dergilerin beşte biri
(adı alanını söyleyenler, 162.081 makale) eğitimden çıkarılıp yalnız başlıklarıyla sınıflandı.

| Ölçüm | Sonuç |
|---|---|
| Verilen kararlarda doğru | %90,7 |
| Belirsiz bırakılan (gizlenmez) | %20,3 |
| Beşerî/sosyal makalenin tıp, fen ya da tarım sayılması | %0,62 |
| Derlemeye eklenen süre (öğrenme ve sınıflama) | ≈40 sn |
| `alan.json` (makale + kitap), gzip | ≈0,4 MB; yalnız süzgeç açılınca bir kez iner |

Başlıktan önce dergi adına bakıldığı için gerçek kayıtlarda hata daha azdır (makalelerin %66'sı dergi adından).
Word'de ölçülmedi.

### Terimler: bütün belgede sayma (0.5.0-beta.3.44)

Node'da, DİA verisiyle, 4,1 milyon karakterlik yapay metinde: bir terimin sayılması ve farklı yazılışlarının
bulunması 2,4–2,6 sn (iki koşu). Yalnız seçili metin denetlenince çalışır. Word'den metni okuma süresi dahil
değildir; gerçek Word'de ölçülmedi.
