# Adım 5 raporu: yüksek performanslı atıf motoru

Dal: `claude/adim-5-artimli-motor` (main `1db7a6a` üzerine; main'e birleştirilmedi, canlıya
alınmadı). İş paketleri E2.03 (hızlı atıf ekleme), E2.04 (artımlı motor), E2.05 (çalışma
kipleri), E2.06'nın önizleme kısmı. Bütün ölçümler çekirdek (Node) ve taklit Word'dür
(Chromium + sahte Office.js); **gerçek Word'de ölçüm ve deneme yapılmadı.**

## Sonuç, bir paragrafta

4.900 atıflık (≈700 sayfa) taklit tezde yeni dipnot eklemenin Künye tarafı 40,8 sn'den
0,44 sn'ye indi (önizleme ve yazma 0,5 sn → 3 ms; ardından güncelleme 40,3 sn → 0,44 sn),
düzenleme 38 sn → 0,15 sn, silme 41 sn → 0,33 sn, taşıma 28 sn → 1,0 sn. Çekirdekte 5.000
atıfta yeni dipnot 59 sn → 0,33 sn. Artımlı çıktı her adımda taze tam hesapla birebir aynı.
Açılıştaki tam hesap hâlâ yapılıyor (citeproc durumu belgeyle saklanmıyor) ama artık arka
planda ve parça parça: pencere ve Word donmuyor (en uzun görev 50 sn → 0,8 sn).

## Mimari (küçük, geri alınabilir adımlar)

| Commit | Ne | Geri alma |
| --- | --- | --- |
| f4bd179 | `Renderer`: citeproc durumunu tutar, yalnız değişeni verir; tam hesaba dönüş; dilimli tam hesap; kaynakça önbelleği; ayrı önizleme motoru; eşdeğerlik testleri | Tek dosya (`engine.ts`) + test; `renderCitations(…, true)` eski davranışı verir |
| c9c1219 | Pencere: arka planda ısınma, Akıllı/Hızlı yazım/Nihai denetim, bekleyen atıflar, belge ayarı ve kısaltmalar listesinin gereksiz yazımı | Pencere dosyaları; motor değişmeden kalır |
| 10b10ef | Sıralanmamış kaynakça önbelleği; benchmark artımlı motora uyarlandı | — |

İstenen yapı taşlarının karşılığı:

| İstenen | Karşılığı |
| --- | --- |
| Kalıcı atıf kimlikleri | Zaten vardı: içerik denetimi etiketi `DERKENAR:C:<kimlik>`, belge ayarında atıf verisi. Kopyalanan atıf yeni kimlik alır (değişmedi) |
| Belgeye özel atıf sırası indeksi | `Renderer.held`: citeproc'un tuttuğu sıra (kimlik, dipnot numarası, citeproc girdisinin imzası) |
| Eserden atıflara erişim | `held[].itemIds` + citeproc'un kendi kayıt defteri; veri değişen eserin atıflarını citeproc yeniden yazar |
| İlk/sonraki atıf bağımlılıkları | citeproc'un konum değerlendirmesi (her çağrıda bütün sıra); Künye kendi kuralını yazmadı, böylece genel CSL bozulmadı |
| Güvenli önbellek | Çıktı, kaynakça ve eser imzaları; her tam hesap yeni citeproc örneğiyle |
| Değişen atıfların tespiti | İmza karşılaştırması (yerel locator, önek, a.mlf. dahil), sıra ve dipnot numarası farkı, eser imzası |
| Yalnız etkilenenler | Eklenen/düzenlenen atıf başına bir `processCitationCluster`; citeproc metni değişen atıfları döndürür, yalnız onlar Word'e yazılır |
| Güvenli tam güncelleme | `needsFull`: ilk, zorla, atıfsız kaynakça, > 40 değişiklik, hata, "kaynak bilgisi", "stil"; neden ölçüm kaydında |

### İSNAD'a özel değerlendirme

- a.mlf. citeproc'tan önce (`withSameAuthor`) atıf girdisine yazılıyor; imzaya girdiği için
  a.mlf.'nin gelip gitmesi o atıfı yeniden hesaplatıyor. Testli.
- İSNAD'a özel bir "ilk/sonraki" kestirme yolu (ör. yalnız aynı eserin atıflarını yeniden
  yazmak) yazılmadı: ibid., aynı dipnotta ikinci eser ve ayrımlaştırma başka eserlere de dokunur;
  citeproc'un kendi değerlendirmesi hem doğru hem yeterince hızlı (5.000 atıfta 0,33 sn).
- İSNAD stilleri (`disambiguate-add-names`) artımlı çalışır. APA ve Chicago ad ekleyerek
  ayrımlaştırdığı için artımlı yol bu stillerde tam hesaptan farklı sonuç verdi; bu stillerde
  tam hesap (dilimli) kullanılıyor (KI-057).

### Eşdeğerlik ve bağımsız örnek kümesi

`test/incremental.test.ts` (23 test): rastgele düzenleme dizilerinde (ekleme, silme, taşıma,
locator düzenleme, eser verisi, a.mlf., aynı dipnotta iki atıf; 40–150 atıf, birden çok tohum)
her adımdan sonra sıcak motorun bütün atıfları ve kaynakçası taze bir motorun tam hesabıyla
karşılaştırılır: İSNAD dipnotlu, İSNAD metin içi, İngilizce İSNAD, Chicago, APA. Bağımsız
örnek kümesi: İSNAD ekibinin kılavuz örnekleri kütüphanesi (`test/fixtures/isnad`, 160 eser,
klasik ve modern adlar, çok ciltli eserler, makaleler, tezler, yazmalar) üzerinde aynı
karşılaştırma. Kenar durumlarının her biri ayrı test (AC-E2.04-3).

Test tasarım sırasında iki gerçek farkı yakaladı; ikisi de beklentiyi gevşetmeden çözüldü:

1. APA'da "Ş. Doğan" / "Doğan": citeproc'un tek atıf yolu editör soyadlarını ayrımlaştırmaya
   katıyor. → Ad ekleyen stillerde tam hesap.
2. Yazar adı değişince kaynakça sırası: aynı citeproc örneği eski sıralama anahtarını tutuyor.
   Bu hata **mevcut main'de de var** (KI-061; `1db7a6a` üzerinde yeniden üretildi). → Her tam
   hesap yeni citeproc örneğiyle; ad/başlık/tarih/tür değişikliği tam hesap.

## Üç çalışma kipi

- **Akıllı güncelleme** (varsayılan): yukarıdaki akış.
- **Hızlı yazım**: atıf önizleme metniyle hemen yazılır; kimliği `state.pending`'e girip belge
  ayarına kaydedilir (belge kapanıp açılınca kaybolmaz); üstte "N atıf geçici biçimde yazıldı …"
  bildirimi ve "Şimdi kesinleştir"; yazıma 8 sn ara verilince düzene girer. Uzun belgede motor
  soğukken Akıllı kipte eklenen atıf da böyle yazılır.
- **Nihai denetim** (eski "Belgeyi güncelle" düğmesi): baştan dilimli tam hesap, bütün
  atıfların ve kaynakçanın yazılması, artımlı güncellemelerden farklı çıkan atıf sayısının
  bildirilmesi (smoke'ta 0), bekleyenlerin kesinleşmesi.

## Word API

- Gidiş-dönüş sayısı zaten belge boyutundan bağımsızdı (ekleme 2, güncelleme 3, izleyici 2) ve
  döngüde Word çağrısı yoktu; bu adımda değişmedi.
- Değişmeyen atıf yazılmıyordu; artık citeproc da değişmeyeni hesaplamıyor.
- Kaynakça yalnız kaynak kümesi ya da verisi değişince (sıralanmamış/numaralı kaynakçada sıra
  değişince) yeniden yapılıyor; kısaltmalar listesi yalnız bir şey yazıldığında; belge ayarı
  yalnız JSON değiştiğinde kaydediliyor.
- Yazımı engellememe: uzun hesap `Word.run` dışında ve parça parça (`MessageChannel` ile, 40 ms
  dilim); izleyici bu sırada okuma yapmıyor.
- Doğrulama/yeniden indeksleme: Word olaylarına güvenilmiyor; izleyici sırayı (etiketler ve
  dipnot numaraları) düzenli okuyup imzayla karşılaştırıyor; Nihai denetim her şeyi baştan
  hesaplıyor. CustomXML'e bu akışta yazılmıyor (kütüphane kopyası yalnız kullanıcı açarsa).

## Diğer

- Katalog, Vefeyât, OCR (tesseract) ve PDF ayrı parçalar halinde ve kullanılınca yükleniyor
  (derleme çıktısında doğrulandı); atıf motoruna yük getirmiyor. Kütüphanedeki "kaynakçayı
  kopyala" artık belgenin motorunu değil önizleme motorunu kullanıyor (sıcak durum bozulmuyor).
- Dipnot eklemek ağ gerektirmiyor (stil ve yerel ayar dosyaları pencereyle yüklü; eserler
  IndexedDB'de); masaüstü uygulaması gerekmiyor.

## Ölçümler

Ayrıntı ve ham kayıtlar `docs/BENCHMARKS.md` "Adım 5" bölümlerinde. Önce/sonra ölçümleri aynı
makinede, aynı gün, aynı betikle yapıldı (kapsayıcı yeniden başladığı ve makine Adım 4'tekinden
yavaş olduğu için eski motor yeniden ölçüldü).

## Hedefe ulaşılamayan ya da ölçülemeyen yerler

- **Gerçek Word:** hiçbiri ölçülmedi. Taklit Word'de Word'ün kendi süresi ≈0'dır; gerçek Word'de
  ekleme için 5 gidiş-dönüş (ekleme 2 + güncelleme 3) ve yazma süresi eklenir.
- **Açılış:** uzun belgede açılışta bir kez tam hesap yapılıyor (s700'de ≈60 sn, pencere
  kullanılabilir). citeproc durumunu belgeyle saklamak citeproc'un iç yapısını
  serileştirmeyi gerektirir; bu adımda yapılmadı (KI-059).
- **Taşıma:** 4.900 atıfta ≈1 sn ve bölünemeyen tek görev.
- **Eser adı/başlığı değişikliği, APA/Chicago:** tam hesap (KI-057, KI-058).
- **10.000 ve 20.000 atıf** sonra ölçümü yapılmadı.

## Testler

- `npm run typecheck` temiz; `npm test` (bkz. `docs/TEST-REPORT.md`); `npm run smoke` 152/152
  (Hızlı yazım ve Nihai denetim adımları dahil); `npm run report:isnad` değişmedi.

## Kullanıcı onayı gerekenler

- Dalın main'e birleştirilmesi (canlıya çıkar).
- Gerçek Word'de ölçüm (`docs/GERCEK-WORD-OLCUM.md`): özellikle 700 sayfalık belgede yeni dipnot,
  açılış ve Hızlı yazım.
- Önceki adımlardan bekleyen: `v0.4.0-rc.1` etiketi ve gerçek Word doğrulaması.
