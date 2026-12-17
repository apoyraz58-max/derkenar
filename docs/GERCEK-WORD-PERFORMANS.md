# Gerçek Word'de performans ve doğruluk doğrulaması (Adım 6)

Bu kılavuz, Künye'nin atıf motorunu **gerçek Microsoft Word'de** sınamak ve aynı koşullarda
**önceki Künye**, **yeni Künye** (Adım 5'in artımlı motoru) ve **Zotero** ile karşılaştırmak
içindir. Kılavuzu hazırlayan tarafın gerçek Word'e erişimi yoktur: burada yazan hiçbir ölçüm
yapılmış değildir. Sonuçlar ancak siz bu adımları uygulayıp kayıtları gönderdiğinizde
`docs/BENCHMARKS.md`'ye girer. O zamana kadar Adım 6 **gerçek ortam doğrulaması bekliyor**
statüsündedir.

> **Kendi tezinizde test yapmayın.** Bütün denemeler paketteki yapay belgelerle ya da onların
> kopyalarıyla yapılır. Belgelerdeki adlar, başlıklar ve metin yapaydır; gerçek bibliyografik
> bilgi değildir.

## 1. Ne ölçülüyor?

Her işlemde iki süre ayrı ölçülür:

1. **Yazılabilir an (S1):** İşlemi başlattığınız andan (ör. Ekle'ye tıkladığınız an), dipnot
   belgede görünüp belgeye yeniden yazabildiğiniz ana kadar.
2. **Tamam anı (S2):** İşlemi başlattığınız andan, gereken bütün güncellemelerin (sonraki
   atıfların kısa/tam biçimi, kaynakça) bittiği ana kadar.

Ayrıca ölçüm aracı, Word'ün **donduğu** (fareye ve klavyeye yanıt veremediği) her aralığı
milisaniyesiyle kaydeder.

**Kipler eşdeğer sayılmaz.** Künye'nin *Hızlı yazım* kipi ve Zotero'nun otomatik güncellemesi
kapalı hali, güncellemeyi sonraya bırakır. Bunlar ayrı etiketle ölçülür ve tam otomatik
güncellemeyle aynı tabloda karşılaştırılmaz:

| Karşılaştırma | Künye | Zotero |
| --- | --- | --- |
| Ana karşılaştırma (tam otomatik) | Akıllı güncelleme (varsayılan) — etiket `kunye-yeni`; önceki sürüm `kunye-eski` | Belge Tercihleri'nde "Atıfları otomatik güncelle" açık (varsayılan) — etiket `zotero` |
| Ertelenmiş güncelleme (ayrı tablo) | Hızlı yazım — etiket `kunye-yeni-hizli` | "Atıfları otomatik güncelle" kapalı — etiket `zotero-ertelenmis` |
| Tam doğrulama | Nihai denetim | Refresh |

Önceki Künye'de Hızlı yazım ve Nihai denetim yoktur: önceki sürümde "Belgeyi güncelle" düğmesi
Nihai denetimin karşılığıdır.

## 2. Paket

Paket (`kunye-gercek-word-paketi.zip`) şunları içerir:

| Dosya | Ne işe yarar |
| --- | --- |
| `KILAVUZ.html` | Bu kılavuz |
| `belgeler/s100.docx` | Alıştırma belgesi (≈100 sayfa, 700 dipnot) |
| `belgeler/s700-5000.docx` | Ana deneme: ≈700 sayfa, 5.000 dipnot |
| `belgeler/s700.docx` | Yedek: ≈700 sayfa, 4.900 dipnot. Yalnız s700-5000 Word'de açılmazsa ya da hata verirse kullanın ve bunu forma yazın |
| `belgeler/s1500.docx` | Stres testi: ≈1.500 sayfa, 10.500 dipnot |
| `belgeler/s1500-yogun.docx` | Ağır stres testi: ≈1.500 sayfa, 20.000 dipnot (yalnız birkaç adım) |
| `belgeler/beklenen-*.html` (ve `.md`) | Her adımdan sonra Künye'de hangi dipnotun ne olması gerektiği (doğruluk denetimi) |
| `belgeler/ek-kaynaklar-*.json` | K13 ve K14 için belgede hiç geçmeyen iki yapay eser (CSL JSON). Belgeyi açmadan önce her iki programın kütüphanesine bir kez aktarın |
| `olcum/BASLAT.cmd`, `olcum/kunye-olcum.ps1`, `olcum/KunyeOlcum.cs` | Ölçüm aracı |
| `formlar/dogruluk-formu.csv` | Her adımın beklenenle aynı olup olmadığı |
| `formlar/kronometre-formu.csv` | Araç çalışmazsa elle ölçüm formu |

Belgeler aynı tohumla üretilir; her bilgisayarda aynıdır. Sayfa sayısı tahmindir; gerçek sayfa
sayısını Word'ün durum çubuğundan okuyup forma yazın. Atıflar yaygın kaynak yöneticisi alanları
biçimindedir: Zotero onları doğrudan tanır, Künye "Künye atıflarına çevir" ile kendi atıflarına
çevirir. Böylece iki program **aynı içerikle** başlar.

Belgede sarı, kalın **⟦K…⟧** satırları vardır: her ölçüm adımının yeri ve ne yapılacağı orada
yazar. Word'de Ctrl+F ile `⟦K` aratarak bulabilirsiniz.

## 3. Bir kerelik hazırlık

### 3.1 Bilgisayar

1. Dizüstüyse **prize takın**. Güç planını "Yüksek performans" ya da "En iyi performans" yapın.
2. Ölçüm sırasında açık olan diğer programları kapatın (tarayıcı sekmeleri, Teams, oyunlar).
   Windows Update ve virüs taramasının çalışmadığından emin olun.
3. OneDrive testleri dışında, belgeleri **OneDrive dışındaki** bir yerel klasöre koyun (ör.
   `C:\KunyeTest`). Belgeler, Masaüstü gibi klasörler OneDrive ile eşitleniyor olabilir.
4. Word'ü bir kez açıp kapatın. Dosya → Hesap → Word Hakkında'daki sürüm ve kanal bilgisini
   ölçüm aracı kendisi kaydeder.

### 3.2 Ölçüm aracı

1. Paketi açın, `olcum` klasöründeki **BASLAT.cmd**'ye çift tıklayın.
2. Windows "korumalı" uyarısı verirse "Ek bilgi → Yine de çalıştır". Araç yönetici izni
   istemez, bir şey kurmaz, ağa bağlanmaz, belgenin metnini okumaz.
3. Açılan pencerede bilgisayarın ve Word'ün bilgileri görünür. Bu pencere ölçüm boyunca açık
   kalır.

**Aracı önce s100 ile iki dakika deneyin** (bölüm 5.1). Araç Windows'ta henüz hiç
çalıştırılmadı; çalışmazsa hata iletisini gönderin ve bölüm 8'deki kronometreli yöntemi kullanın.

Kısayollar (Word açıkken de çalışır):

| Kısayol | Anlamı |
| --- | --- |
| Ctrl+Alt+Shift+1 | İşlemi başlattım (Ekle'ye tıkladığım an) |
| Ctrl+Alt+Shift+2 | Dipnot göründü, belgeye yeniden yazabiliyorum (S1) |
| Ctrl+Alt+Shift+3 | Bütün güncellemeler bitti (S2) |
| Ctrl+Alt+Shift+4 | Serbest not (beklenmedik bir şey oldu) |
| Ctrl+Alt+Shift+5 | Otomatik yazımı başlat / durdur |

Her işlemden önce araç penceresine bir **etiket** yazıp Enter'a basın:
`<belge> <adım> <program> <tekrar>`, örneğin `s700 K1 kunye-yeni 1`. Program adları:
`kunye-eski`, `kunye-yeni`, `kunye-yeni-hizli`, `zotero`, `zotero-ertelenmis`, `eklentisiz`.

**S1'i doğru işaretlemek için:** Ekle'ye tıkladıktan hemen sonra belgeye tıklayıp bir harf
yazmayı deneyin. Harf ekranda belirdiği an Ctrl+Alt+Shift+2'ye basın, sonra harfi silin
(Ctrl+Z değil, Geri tuşu: Ctrl+Z dipnotu da geri alabilir). İnsan tepki süresi yüzünden her
işaret ±0,3 sn kadar şaşabilir; bu yüzden her ölçüm en az iki, tercihen üç kez yapılır ve
ortancası alınır.

**S2'yi neye göre işaretlerim?**

| Program | Bütün güncellemeler bitti demektir |
| --- | --- |
| Künye, Akıllı güncelleme | Pencerenin üstündeki "Ekleniyor…" / "Güncelleniyor…" göstergesi kayboldu |
| Künye, Hızlı yazım | Üstteki "N atıf geçici" bildirimi kayboldu (yazıma ≈8 sn ara verince ya da "Şimdi kesinleştir" ile) |
| Künye, açılışta | Belge sekmesinde "Uzun belge: … arka planda hazırlanıyor" yazısı değişti |
| Zotero | İlerleme penceresi kapandı ve Word yeniden yanıt veriyor |
| Zotero, otomatik güncelleme kapalı | Refresh'e basıp bitmesini beklediğiniz an (Refresh'e basmak ayrı bir işlem olarak da kaydedilir) |

### 3.3 Künye: önceki ve yeni sürüm

Denemeler kendi kütüphanenize dokunmasın diye **Künye (deneme)** kanalıyla yapılır. Deneme
kanalı kararlı Künye'nin yanına ayrı bir eklenti olarak kurulur ve **ayrı bir kütüphane**
kullanır. Kurulum: Künye sitesindeki `deneme/kur.html` sayfası.

- **Evre A, önceki Künye (`kunye-eski`):** Bugün deneme kanalında yayımlanan sürüm Adım 4
  sürümüdür (`1db7a6a`). Evre A'yı hemen yapabilirsiniz. Bilgi sekmesinde sürümü not edin.
  (Evre A 2026-12-10'da yapıldı. Ardından deneme kanalı yeni motora geçti; önceki sürüm artık
  kökteki kararlı Künye'dir, `v0.4.0-rc.1`, aynı atıf motoru.)
- **Evre B, yeni Künye (`kunye-yeni`):** Adım 5'in artımlı motoru deneme kanalına ancak siz
  onay verip dal `main`'e birleştirildiğinde gelir (bkz. `docs/RAPOR-ADIM-6.md`). Evre B'ye
  geçmeden önce Bilgi sekmesinde sürümün değiştiğini doğrulayın.

Çevirme işlemi belgedeki eserleri deneme kütüphanesine ekler. Evre A'da önce bir **ısınma
kopyasını** çevirin (ölçmeden), sonra ölçülecek kopyayı çevirin. Böylece iki evrede de çevirme
dolu bir kütüphaneyle ölçülür.

Künye'nin stilini **İSNAD 2 dipnotlu** olarak bırakın (varsayılan). Belge sekmesinde
"Otomatik güncelle" işaretli, güncelleme kipi **Akıllı güncelleme** olsun (varsayılan).

### 3.4 Zotero

1. Zotero'nun sürümünü (Yardım → Zotero Hakkında) ve Word eklentisinin kurulu olduğunu not edin.
2. Zotero'da Ayarlar → Atıf → Stil Yöneticisi'nden stil deposunu açıp "İSNAD" aratın ve İSNAD
   2. edisyon **dipnotlu** (tam not) stilini kurun. Stilin tam adını forma yazın.
3. Belgedeki atıflar Zotero kütüphanenizde değildir; Zotero onları belgenin içindeki verilerle
   ("gömülü" kaynaklar olarak) kullanır. Zotero kütüphanenize bir şey eklenmez. Yeni atıf
   eklerken atıf penceresindeki aramada **"Belgede atıf yapılanlar" (Cited)** bölümünden eseri
   seçin; kendi kütüphanenizden aynı adlı bir şey seçmeyin.
4. Belgeyi ilk kez Zotero ile güncellediğinizde Zotero belge tercihlerini sorar: İSNAD dipnotlu
   stili, "Dipnot" seçeneğini seçin; "Atıfları otomatik güncelle" işaretli kalsın.
5. Zotero bir atfın elle değiştirildiğini söyleyip sorarsa (K9 ve K10 dışında olmamalı), ne
   sorduğunu Ctrl+Alt+Shift+4 ile işaretleyip forma yazın.

### 3.5 Kopyalar

Her deneme yeni bir kopyayla başlar. `belgeler` klasöründeki dosyalara hiç dokunmayın.

```
C:\KunyeTest\
  s700-5000-kunye-eski.docx   (s700-5000.docx'in kopyası)
  s700-5000-kunye-yeni.docx   (kopya)
  s700-5000-zotero.docx       (kopya)
```

Künye kopyalarında K0'dan (çevirme) sonra belgeyi **"Farklı Kaydet"** ile
`…-kunye-eski-cevrilmis.docx` adıyla saklayın. Sonraki tekrarlar bu çevrilmiş kopyanın yeni bir
kopyasıyla başlar. Zotero'da da K0'dan (ilk güncelleme) sonra `…-zotero-guncellenmis.docx`
saklayın.

## 4. Adımlar

Sıra önemlidir: beklenen sonuçlar (`beklenen-<belge>.md`) adımlar bu sırayla ve birikerek
uygulandığında geçerlidir. Her adımdan sonra o dosyadaki "Metni değişen dipnotlar" listesini
Word'deki dipnotlarla karşılaştırın ve `dogruluk-formu.csv`'ye **evet/hayır** yazın. Biçim
(italik) dışında tek bir harf farkı "hayır"dır; farkı not sütununa yazın.

Her adımda: araç penceresine etiketi yazın → Word'e geçin → işlemi başlatırken **1** → yazabilir
olunca **2** → her şey bitince **3**.

| Adım | Ne yapılır | Nerede | S1 | S2 |
| --- | --- | --- | --- | --- |
| A1 | Soğuk açılış: Word kapalıyken çevrilmiş kopyayı açın, Künye'yi açın | — | Belgeye yazabildiğiniz an | Künye'de "arka planda hazırlanıyor" bitti (Zotero'da açılışta iş yoktur: S2 yok) |
| K0 | Künye: Belge sekmesinde "Künye atıflarına çevir". Zotero: Refresh | — | — | Çevirme / güncelleme bitti |
| K9 | Bir dipnotun metnine elle " [elle eklendi]" yazın | ⟦K9⟧ | — (ölçülmez) | Sonraki her adımda bu ek kalmalı |
| K1 | Belgenin başına yeni dipnot | ⟦K1⟧ | ✓ | ✓ |
| K2 | Ortaya yeni dipnot | ⟦K2⟧ | ✓ | ✓ |
| K3 | Sona yeni dipnot | ⟦K3⟧ | ✓ | ✓ |
| K4 | Bir eserin ilk atfından önce o esere yeni atıf | ⟦K4⟧ | ✓ | ✓ |
| K5 | Bir eserin ilk atfını (dipnotunu) silme | ⟦K5⟧ | ✓ | ✓ |
| K6 | Dipnotlu paragrafı kesip belgenin sonlarına yapıştırma | ⟦K6⟧ → ⟦K6-hedef⟧ | ✓ | ✓ |
| K7 | Bir atfın cilt ve sayfasını değiştirme | ⟦K7⟧ | ✓ | ✓ |
| K8 | Tek dipnota iki kaynak | ⟦K8⟧ | ✓ | ✓ |
| K13 | Belgede hiç geçmeyen bir esere ilk atıf (ek-kaynaklar dosyasından) | ⟦K13⟧ | ✓ | ✓ |
| K14 | Aynı müellifin başka bir eserine atıf (K13'ün hemen ardından) | ⟦K14⟧ | ✓ | ✓ |
| K11 | Kaynakçayı güncelleme (Künye: "Kaynakça ekle / güncelle"; Zotero: Bibliography'ye tıklayıp Refresh) | belgenin sonu | ✓ | ✓ |
| K12 | Nihai denetim (önceki Künye: "Belgeyi güncelle"; Zotero: Refresh) | — | ✓ | ✓ |
| R1 | Kaydet, Word'ü kapat, yeniden aç, Künye'yi aç | — | Belgeye yazabildiğiniz an | "hazırlanıyor" bitti |
| R2 | R1'den **hemen sonra** (hazırlık bitmeden) ⟦YAZ⟧'a yeni dipnot | ⟦YAZ⟧ | ✓ | Yeni Künye'de atıf geçici yazılır; bildirim kaybolunca 3 |

Notlar:

- **K5**'te dipnot numarasını (metindeki üst simge) fareyle seçip Delete'e basın. Zotero'da da
  aynı biçimde.
- **K6**'da paragrafı, sonundaki paragraf işaretiyle birlikte seçin (paragrafta üç kez tıklama),
  Ctrl+X, ⟦K6-hedef⟧ satırının sonuna gidip Enter ve Ctrl+V. Künye taşımayı kendisi fark eder;
  Zotero'da taşımadan sonra güncelleme Zotero'nun bir sonraki işleminde ya da Refresh'te olur:
  S2 için Refresh'e basın ve bunu not edin.
- **K7**: Künye'de imleci atfın içine koyun; Atıf sekmesinde atıf düzenlemeye açılır. Cildi ve
  sayfayı değiştirip **Atıfı güncelle**'ye basın. Zotero'da atfa tıklayıp Add/Edit Citation ile konum alanını `cilt/sayfa`
  biçiminde değiştirin.
- **K8**: Künye'de iki eseri art arda arayıp atfa ekleyin, sayfalarını yazın, sonra **Atıf ekle**. Zotero'da atıf
  penceresinde iki eseri art arda seçin.
- **K12** sonunda Künye "hepsi aynıydı" ya da "N atıf farklıydı" der. Yeni Künye'de bu sayı
  artımlı güncellemelerin tam hesaptan farklı çıktığı atıf sayısıdır: **0 olmalıdır**. Değilse
  forma yazın; bu bir doğruluk hatasıdır.
- K9 ve K10 dipnotlarının metni, K12'den sonra da elle yazıldığı gibi kalmalıdır.

### 4.1 Hangi belgede hangi adımlar

| Belge | Adımlar | Tekrar | Tahmini süre (program başına) |
| --- | --- | --- | --- |
| s100 | A1, K0, K1, K2 (alıştırma; sonuçlar raporlanmaz) | 1 | 10 dk |
| s700-5000 | Hepsi | Künye: 3; Zotero: en az 2 | 1–2 saat |
| s1500 | A1, K0, K2, K4, K6, K12, R1, R2 | 1 (zamanınız olursa 2) | 1–3 saat |
| s1500-yogun | A1, K0, K2, K12 | 1 | 1–3 saat |

Zotero bir işlemde 10 dakikadan uzun kalırsa beklemeyi sürdürün ve süreyi not edin. 30 dakikayı
geçerse Ctrl+Alt+Shift+4 ile işaretleyip işlemi "tamamlanamadı" olarak forma yazın; Word'ü Görev
Yöneticisi'nden kapatmanız gerekebilir (kopya belgedir, kaybedilecek bir şey yoktur).

## 5. Diğer senaryolar

### 5.1 Araç denemesi (önce bunu yapın)

s100'ün bir kopyasını açın. Araca `s100 deneme kunye-eski 1` yazın. Word'de bir harf yazarken 1,
2, 3'e sırayla basın: araç her birinde bip sesi verip süreyi yazmalıdır. Sonra Ctrl+Alt+Shift+5
ile otomatik yazımı başlatın; imleç belgedeyse metin yazılmalı, Künye penceresine
tıkladığınızda durmalıdır. Yine 5 ile durdurun.

### 5.2 Uzun süreli kesintisiz yazım

Amaç: Künye'nin belgeyi izlemesinin yazımı kesip kesmediğini görmek.

1. s700-5000'in çevrilmiş kopyasını açın, Künye'yi açın, "hazırlanıyor" bitene kadar bekleyin.
2. İmleci ⟦YAZ⟧ satırının sonuna koyun.
3. Araca `s700 Y1 kunye-yeni 1` yazın, Ctrl+Alt+Shift+5. Araç 10 dakika boyunca saniyede 5
   karakter yazar. Bu sürede bilgisayara dokunmayın.
4. Aynısını **Künye'nin penceresi kapalıyken** (`eklentisiz`), önceki Künye ve Zotero açıkken
   yapın. Eklentisiz ölçüm, Word'ün kendi donmalarının taban çizgisidir.
5. Varyant `Y2`: Hızlı yazım kipinde 10 dakika boyunca elle yazın ve her 2 dakikada bir ⟦YAZ⟧
   civarına yeni dipnot ekleyin (5 dipnot). Zotero'da aynısını otomatik güncelleme açık ve kapalı
   yapın.

Araç donma sayısını, 250 ms ve 1 sn'yi geçenleri ve en uzununu kaydeder.

### 5.3 İnternet bağlantısı olmadan

1. **Pencere açıkken bağlantı kesilirse:** Künye penceresi açıkken Wi-Fi'yi kapatın (ya da uçak
   kipi). K1, K7 ve K12'yi yapın. Beklenen: hepsi çalışır (eserler bilgisayardaki kütüphanede,
   stil pencereyle yüklü).
2. **Word bağlantısız açılırsa:** Word'ü kapatın, bağlantı yokken açın, belgeyi açın, Künye'yi
   açmayı deneyin. Pencere açılıyor mu? Açılıyorsa K1'i yapın. Künye'nin şimdilik çevrimdışı
   önbelleği yoktur; pencerenin açılmaması **beklenen bir sınırdır** (KI-062), ama ne olduğunu
   (hata iletisi, boş pencere) kaydedin.
3. Aynı iki durumu Zotero ile deneyin.

Araç her açılışta ağ durumunu `sistem-*.txt`'ye yazar (bağlantı kurmadan).

### 5.4 OneDrive üzerindeki belge

1. s700-5000'in çevrilmiş kopyasını OneDrive ile eşitlenen bir klasöre koyun, Word'de oradan
   açın; Word'ün sol üstündeki **Otomatik Kaydetme** açık olsun.
2. A1, K1, K2, K6, K12 ve R1'i yapın; etiketlere `onedrive` ekleyin (ör. `s700 K1 kunye-yeni
   onedrive 1`).
3. R1'den sonra: K9 ve K10 metinleri, K1–K6 dipnotları ve (Hızlı yazımda) bekleyen atıflar
   yerinde mi? Belgenin başka bir cihazda ya da OneDrive web'de açılıp açılmadığını not edin
   (birlikte düzenleme bu adımda sınanmaz).
4. Aynısını Zotero ile yapın.

### 5.5 Elle düzenlenmiş dipnotlar

K9 (sizin elle değiştirdiğiniz) ve K10 (belgede önceden elle düzeltilmiş) dipnotları bütün
adımlar boyunca izlenir. Ayrıca K12'den sonra Künye'nin Denetim sekmesinde elle değiştirilmiş
atıfların gösterilip gösterilmediğini ve Künye'nin metnine döndürme seçeneğinin sunulup
sunulmadığını not edin; döndürmeyin.

### 5.6 Hızlı yazım ve belgeyi kapatıp açma

1. Yeni Künye'de Belge sekmesinden kipi **Hızlı yazım** yapın.
2. K1 ve K2'yi yapın; üstte "2 atıf geçici" bildirimi görünmeli.
3. Bildirim kaybolmadan (8 sn içinde) Ctrl+S, Word'ü kapatın.
4. Belgeyi yeniden açın, Künye'yi açın: bildirim yine görünmeli. "Şimdi kesinleştir"e basın.
   Ardından K1 ve K2'nin beklenen dosyadaki metinlerle aynı olduğunu doğrulayın.

## 6. Kayıtları gönderme

Her oturumun sonunda araç penceresine `q` yazın. `Belgeler\KunyeOlcum` klasöründe üç dosya
oluşur: `olcum-*.csv`, `ozet-*.csv`, `sistem-*.txt`. Bunlara ek olarak:

- Künye'nin **performans kaydı:** Bilgi sekmesi → Performans kaydı → Panoya kopyala; Not
  Defteri'ne yapıştırıp `kunye-perf-<belge>-<program>.json` olarak kaydedin. Her belge ve
  program için ayrı kaydedin (pencere son 2.000 kaydı tutar; önceki Künye son 300'ü).
- `dogruluk-formu.csv` ve (kullandıysanız) `kronometre-formu.csv`.
- Word'ün durum çubuğundaki sayfa sayıları (forma).

Dosyalarda belge metni ve kütüphane verisi yoktur; yalnız süreler, sayılar, bilgisayar bilgisi
ve etiketleriniz vardır. Göndermeden önce bir göz atın. Gönderdiğinizde şu komutla özetlenir ve
`docs/BENCHMARKS.md`'ye işlenir:

```bash
node scripts/olcum-ozet.mjs ozet-*.csv olcum-*.csv kunye-perf-*.json dogruluk-formu.csv
```

## 7. Değerlendirme ölçütleri

| Kabul | Ölçüt |
| --- | --- |
| Performans | s700-5000'de yeni Künye, Akıllı güncellemede K1–K4 ve K8 için S2 ≤ 1 sn (hedef); S1 ≤ 1 sn. Hedefe ulaşılmazsa Künye kaydındaki Word payı (context.sync) ile Künye'nin kendi payı ayrı gösterilir |
| Donma | Uzun yazımda (Y1) Künye açıkken 1 sn'yi geçen donma sayısı eklentisiz ölçümden fazla değil |
| Doğruluk | Bütün adımlarda Künye'nin dipnotları `beklenen-*.md` ile aynı; K12 "hepsi aynıydı"; K9 ve K10 korunmuş; kaynakça girdi sayısı beklenenle aynı |
| Kalıcılık | Hızlı yazımda bekleyen atıflar kapat-aç sonrası kaybolmuyor; OneDrive'da veri kaybı yok |
| Çevrimdışı | Açık pencerede bağlantı kesilince dipnot eklenebiliyor |

Performans ve doğruluk doğrulanmadan Adım 6 tamamlanmış sayılmaz.

## 8. Araçsız ölçüm (kronometre)

Araç çalışmazsa (kurum bilgisayarında PowerShell kısıtlıysa ya da kısayollar başka programla
çakışıyorsa) telefonun kronometresiyle ölçün:

1. Kronometreyi Ekle'ye tıkladığınız anda başlatın.
2. Belgeye yazabildiğinizde "tur" (lap) basın: S1.
3. Bütün güncellemeler bitince durdurun: S2.
4. `kronometre-formu.csv`'deki satıra milisaniye olarak (ör. 1,8 sn → 1800) yazın.

1 sn'nin altındaki süreler kronometreyle güvenilir ölçülemez; bu durumda "< 1 sn" yazın ve
Künye'nin performans kaydına güvenin.

## 9. Bilinen sınırlar

- Ölçüm aracı Word'ün arayüzünün yanıt verip vermediğini ölçer. Word arayüzü yanıt verse de
  belge başka bir programın penceresiyle kilitli olabilir; S1 için esas olan sizin işaretinizdir.
- Künye'nin performans kaydı Word'ün sayfa dizme ve ekran çizme süresini göremez; bu yüzden
  insan işaretleri de alınır.
- Zotero'nun belgeyi güncellerken Word'ü kilitleyip kilitlemediği, sürümüne ve ayarlarına göre
  değişebilir. Gördüğünüzü not edin.
- Gömülü kaynaklarla çalışmak Zotero'yu kendi kütüphanesindeki kaynaklarla çalışmaktan biraz
  farklı etkileyebilir. Bu fark bu adımda ölçülmez.
