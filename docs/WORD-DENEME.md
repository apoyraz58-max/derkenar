# Künye'yi Word'de deneme

Önce bir tez **kopyasında** deneyin.

## 1. Yayını açın (bir kez)

GitHub'da depo → **Settings → Pages → Build and deployment → Source: GitHub Actions**.
`main` dalına her birleştirmede eklenti `https://apoyraz58-max.github.io/derkenar/`
adresine yayımlanır; manifest `https://apoyraz58-max.github.io/derkenar/manifest.xml`.

## 2. Kurulum

**Kolay yol:** https://apoyraz58-max.github.io/derkenar/kur.html sayfasındaki adımı yapın.

- **Windows:** PowerShell'e (Başlat'a sağ tık → Terminal)
  `irm https://apoyraz58-max.github.io/derkenar/kur-windows.txt | iex` yapıştırın. İndirilen bir
  .cmd dosyası kullanılmaz: Windows 11'in Akıllı Uygulama Denetimi internetten inen betik
  dosyalarını engeller. Betik .NET çağrısı içermez, Akıllı Uygulama Denetimi'nin PowerShell'i
  soktuğu kısıtlı dil kipinde de çalışır.
- **Mac:** Terminal'e `curl -fsSL https://apoyraz58-max.github.io/derkenar/kur-mac.sh | sh` yapıştırın.

Betikler (kaynakları `install/`) manifesti indirir, Word'e tanıtır ve Word'ün eklenti önbelleğini
temizler. Windows'ta Künye daha önce paylaşılan bir klasörden kurulduysa oradaki dosya yenilenir;
kurulmadıysa manifest `HKCU\Software\Microsoft\Office\16.0\WEF\Developer` altına yazılır (yalnız o
kullanıcı, yönetici izni gerekmez). Mac'te manifest `wef` klasörüne `kunye.manifest.xml` adıyla
konur ve aynı kimlikli eski kopyalar silinir. Kaldırmak için aynı komut `KUNYE_KALDIR=1` ile
çalıştırılır (sayfada yazılı). Mac betiği taklit bir ev klasöründe denendi; Windows betiği henüz
gerçek bir Windows'ta denenmedi.

**Güncelleme:** Künye'nin içi kendiliğinden güncellenir. Şerit değiştiğinde (düğmeler, simgeler)
manifestteki pencere adresleri şeridin parmak izini taşır (`taskpane.html?rib=…`); yayımlanan parmak
izi `version.json`'dadır. İkisi farklıysa pencere "şerit yenilendi, kurulum adımını yeniden yapın"
uyarısı gösterir (Kapat'a basılınca o sürüm için bir daha göstermez).

**Elle kurulum:**

**Word Online:** Bir belge açın → **Giriş → Eklentiler** → **Eklentilerim → Eklentimi
Karşıya Yükle** → `manifest.xml`.

**Windows masaüstü:** Manifesti paylaşılan bir klasöre koyun. Word → **Dosya → Seçenekler →
Güven Merkezi → Güven Merkezi Ayarları → Güvenilen Eklenti Katalogları** → `\\BILGISAYAR\klasor`
yolunu ekleyin, "Menüde göster"i işaretleyin, Word'ü yeniden başlatın → **Ekle → Eklentilerim →
Paylaşılan Klasör → Künye**.

**Mac:** Manifesti `~/Library/Containers/com.microsoft.Word/Data/Documents/wef` klasörüne
kopyalayın, Word'ü yeniden başlatın → **Ekle → Eklentilerim**.

**Elle güncelleme:** Yeni `manifest.xml`'i indirip aynı yolla yükleyin (eski dosyanın yerine
koyun). Hâlâ eski görünüyorsa Word kapalıyken eklenti önbelleğini temizleyin: Windows'ta
`%LOCALAPPDATA%\Microsoft\Office\16.0\Wef\` klasörünün içini **`webview2` klasörü hariç** silin
(`webview2` Künye kütüphanesinin bilgisayardaki kopyasını tutar; silinirse kütüphane belgedeki
kopyadan geri gelir ama belgeye kopya yazmayı kapattıysanız kaybolur). Mac'te
`~/Library/Containers/com.microsoft.Word/Data/Library/Application Support/Microsoft/Office/16.0/Wef/`
klasörünün içini silin. Word Online'da eklentiyi kaldırıp yeniden yükleyin ve sayfayı Ctrl+F5 ile
yenileyin.

## 3. Kullanım

| Grup | Komutlar |
| --- | --- |
| Atıf ve İSNAD | **Atıf Ekle/Düzenle**, **Belgeyi Denetle**, **Diğer Denetimler** (Terimler, Kitap adları, Kütüphane), **Kaynakça** (ekle/düzenle), **Kısaltmalar** (listesi), **Güncelle** |
| Kütüphane | **Kütüphane**, **Yeni Kaynak** (DOI, ISBN, RIS, dosya, elle), **İçe Aktar**, **Dışa Aktar** |
| Vefeyât | **Ölüm tarihi ekle**, **Tüm belgeyi denetle**, **Şahıs ara**, **Şahıs dökümü**, **Diğer araçlar** (İsim yazımı, Denetime devam et, Toplu düzeltme, DİA maddesi, Tarihin kaynağı, Belge sağlığı, İşlem geçmişi …) |
| Tercihler | **Atıf Tercihleri** (stil, dil, dipnot/sonnot, otomatik güncelleme), **Tarih ekleme** (ilk geçiş, her bölüm, her geçiş, yalnız denetim), **Kısaltma** (ö., öl., v., d.), **Tarih biçimi**, **Diğer ayarlar** (ad biçimi, denetlenecek geçişler, yazım tercihleri) |
| Teslim | **Teslim öncesi temizle**, **Düz Metne Çevir**, **Raporlar** (tutarlılık, şahıslar), **Şahıslar dizini** |
| Veri ve yardım | **Veri bilgisi** (kütüphane, ölüm tarihi kataloğu, saklama, belgedeki kopya, eşitleme, sürüm), **Kullanım kılavuzu** (atıf ve ölüm tarihleri; Hakkında) |

Sağ tık → **Künye** → Atıf ekle, Ölüm tarihi ekle, İsim yazımı, DİA maddesini aç, Tarihin kaynağı.

1. **Kütüphanenizi alın:** atıf programınızda Dosya → Kütüphaneyi Dışa Aktar → **RDF**
   → Künye → **İçe Aktar** → dosyayı seçin. Koleksiyonlar, notlar ve etiketler gelir.
   Ya da çevrimiçi kütüphane numaranız ve API anahtarınızla eşitleyin.
2. **Yeni kaynak:** **Yeni Kaynak** düğmesi ekleme yollarını gösterir: DOI/ISBN/PMID/arXiv;
   künye yapıştırma (İSNAD, APA, eski usul, liste hâlinde; RIS, BibTeX, DİA Atıf metni);
   iç kapak ve künye sayfası fotoğrafı ya da makale/tez PDF'i; dosya; elle giriş. Elle girişte
   türü seçin; bütün kaynak türleri ve alanları vardır. Kişiler'de rol olarak Muhakkik (thk.),
   Nâşir (nşr.), Hazırlayan (haz.), Sadeleştiren (sad.) da vardır. Tarih alanına hicrî/milâdî
   (1413/1993) yazılabilir. Yazdıkça kaydedilir; üstte canlı önizleme ve İSNAD uyarıları görünür.
3. **Atıf:** arayın (şapka ve Türkçe harf gerekmez), Enter ile sepete ekleyin, **Cilt** ve
   **Sayfa** yazın (1/45 olur), Ctrl+Enter. Atıf yeni dipnota girer.
4. **Otomatik güncelleme:** başka bir şey yapmanız gerekmez. Araya atıf ekleyin, bir dipnotu
   silin ya da taşıyın; atıflar bir iki saniye içinde tam ya da kısa biçime döner. Künye
   penceresi açık olmalıdır; ilk atıftan sonra Word belgeyle birlikte pencereyi de açar.
5. **Düzenleme:** imleci atıfın içine koyun; pencere atıfı açar.
6. **Kaynakça:** imleci tezin sonuna koyup şeritte **Kaynakça**.
7. **Denetim:** **Belgeyi Denetle** → düzeltilebilenler için **Düzelt** ya da
   **Önerilen düzeltmeleri uygula**.
8. **Teslim:** belgenin kopyasını alın → **Düz Metne Çevir**.

## 4. Eski bir çalışmayı taşımak

- **Başka atıf programıyla yazılmış belge:** Belge sekmesinde "Başka programla eklenmiş atıflar"
  → **İncele ve karşılaştır**. Önce özgün .docx dosyanızı kaydedin. Eski ve yeni atıfları,
  kaynak kullanım sayılarını ve kaynakçayı karşılaştırın. Bir uyarı çıkarsa sorunlu kayıtları
  özgün programla ayrı bir çalışma kopyasında inceleyin. Alan bağlantılarını kaldırmayın.
  **Künye kopyasını indir** ile ayrı dosyayı alın. Özgün dosyanın üzerine kaydetmeyin.
  Kopyayı Word'de açıp Künye'nin atıfları tanıdığını, dipnot sırasını, cilt ve sayfaları,
  elle düzenlediğiniz metinleri ve kaynakçayı kontrol edin. Kaydedip kapatın, tekrar açıp
  aynı kontrolleri yapın. İsterseniz kopyada **Belgedeki kaynakları kütüphaneye al** ile
  yerel kütüphaneye aktarın. Dönüşümün kendisi kütüphaneye yazmaz.
  Önceki programa dönmek için özgün dosyayı açın. İki dosya bağımsızdır.
  Sonradan eklenen metinleri karşılaştırmak için Word’ün **Gözden Geçir → Karşılaştır**
  özelliğini kullanabilirsiniz. Kopyadaki yeni atıflar kendiliğinden eski programa geçmez.
- **Karma belge** için kopyada önceki Künye atıflarının aynı kaldığını ve düzenlenebildiğini
  denetleyin. Eksik künye başka bir atıftan tamamlandıysa önizlemede işaretlenir.
  Belgedeki aynı kayda ait bilgiler çelişiyorsa veya başka içeriği korumak gerekiyorsa
  dönüşümü zorlamayın. Önceki programın alanlarını düz metne çevirmeyin.
- **Eksik künye** çıkarsa **Word’de alana git** ile atfı bulun. Birden fazla
  aynı alan varsa otomatik seçim yapılmaz. İlgili kaynağın numarasını kontrol
  edin, arama kutusundan doğru baskıyı seçin ve **Seçimleri uygula ve yeniden
  incele** düğmesine basın. Başlık, cilt, sayfa ve ekleri önizlemede doğrulayın.
- **İnceleme raporunu indir** yerel metin dosyası oluşturur. Bu dosyada atıf
  metinleri ve bazı dipnotlardan alıntılar bulunabilir.
- **Çözülemeyen alanları koru → Kısmi kopyayı önizle** yalnız uygun belgelerde
  sunulur. Çözülemeyen çoklu atıf bir bütün olarak kalır. Önceki programın
  kaynakçasını yenilemeyin. Birleşik kaynakça için eksik alanları özgün belgenin
  ayrı bir kopyasında çözün ve tam dönüşüm yapın. Kısmi kopyayı doğrudan teslim etmeyin.
- **Atıf programı olmadan yazılmış tez:** Belge → **Dipnotları tara** (önce liste gösterilir,
  sonra **… dipnotu atıfa çevir**); kaynakçayı seçip **Seçili kaynakçayı oku**; metin içi
  stillerde **Metin içi atıfları tara**.
- Her zaman önce belgenin bir kopyasında deneyin. Word’de Geri Al geçmişini yedek olarak kullanmayın.

## 5. Gerçek Word'de denenmesi gerekenler

Sürüm ölçütü olarak izlenen tablo: `docs/GERCEK-WORD-KONTROL.md` (platform başına sonuç).
Yeni özellikleri önceden denemek için deneme kanalı: `…/derkenar/deneme/kur.html` (ayrı
eklenti, ayrı kütüphane; bkz. `docs/SURUM.md`).

Bunlar geliştirme sırasında yalnız taklit bir Word'de denendi. Bir kopya belgede deneyip
sonucu bildirirseniz çok işe yarar:

1. **Dipnotları tara:** el yazısı dipnotlu bir bölüm (tam künye, kısa künye, a.g.e., "Bk.",
   a.mlf., yazma eser 77b, sözlük maddesi, âyet). Dipnot numaraları yerinde kalmalı, metin
   Künye atıfı olmalı, açıklamalı dipnotlar değişmemeli.
2. **Seçili kaynakçayı oku:** el yazısı kaynakçayı seçin; hepsi okunursa yerine Künye
   kaynakçası gelmeli.
3. **Metin içi atıfları tara:** APA ya da İSNAD metin içi bir belgede "(Kara, 2005: 45)".
4. **Fotoğraftan ya da PDF'ten ekle:** iç kapak + künye sayfası fotoğrafı; bir makale PDF'i.
5. **Şahıslar tablosu:** Aktar'dan yükleyin; belgeyi İngilizceye alınca adlar EI3 olmalı;
   İngilizce bir paragrafı seçip **Seçili metindeki adları EI3 yazımına çevir**.
6. **Arama kutusuna künye yapıştırma:** Atıf sekmesinde "＋ … kütüphaneye ekle ve atıfa koy".
   Sonunda sayfası olan eski usul bir dipnot da olur ("…, Dergâh Yay., İstanbul 2005, s. 45.").
7. **Stil değiştirme, iki atıflı dipnot:** bir dipnotta iki ayrı atıf olsun (yalnız atıf, açıklama
   yok). İSNAD metin içine geçince metinde tek atıf "(…; …)" olmalı; dipnotluya dönünce tek dipnot.
8. **Pencere açılıyor mu (CSP):** Windows, Mac ve Word Online'da Künye ve Vefeyât sekmeleri
   açılmalı, katalog araması ve DOI sorgusu çalışmalı. Açılmazsa hata metnini bildirin.
9. **Eski yedeğin otomatik kaldırılması.** Ayrı bir kopyada yerel kayıtların
   ve bugünkü geri yükleme noktasının eski yedeği eksiksiz içerdiğini doğrulayın.
   Künye panelini açık bırakın. Eski kütüphane yedeği kendiliğinden kalkmalı.
   Kaydedip yeniden açın. Onarım uyarısı olmamalı. Özgün belgeyle metni,
   dipnotları, atıfları, diğer özel XML parçalarını ve Vefeyât alanlarını karşılaştırın.
   Başka kopyalarda bir kaydı eksiltip, değişiklik izlemeyi açıp ve salt okunur
   durumda ayrı ayrı deneyin. Her örnekte yedek korunmalı.

   **Elle kaldırma ve teslim temizliği.** Eski yedek içeren bir belgenin kopyasında
   Belge → Belgedeki Künye verisi bölümünden JSON yedeğini indirin. İlk kaldırma
   tıklamasında yedek durmalı. Onaylayıp kaydedin, yeniden açın, atıfları güncelleyin.
   Kütüphaneye yeni kaynaklar ekleyip tekrar kaydedin. Künye kütüphane yedeği geri
   gelmemeli. Diğer özel XML bölümleri korunmalı. Düz metne çevirme işlemini yalnızca
   başka bir kopyada, Künye verisini kaldır seçeneğiyle sınayın.
10. **Başkasının belgesi:** yedekli bir belgeyi başka bir bilgisayarda açın; kayıtlar
    kendiliğinden eklenmemeli, yalnız bir bildirim ve seçim listesi çıkmalı.
11. **Metin kutusu:** imleç metin kutusundayken atıf eklemek reddedilmeli.
12. **El yazısı dipnot çevirisi:** taradıktan sonra araya bir dipnot ekleyip çevirin; hiçbir
    dipnot yanlış metinle değişmemeli.
13. **Güncelleme sonrası:** yeni sürüm ilk açılışta kütüphaneyi kaybetmemeli; Bilgi sekmesinde
    "şema yükseltmesi yedeği" görünüyorsa geri yükleme denenebilir.
14. **Windows kurulum betiği:** `kur.ps1` gerçek makinede (KI-009).

## Bilinen sınırlar

- Dipnot ve sonnot Word 2019, Microsoft 365 veya Word Online ister (WordApi 1.5); Word 2016'da
  atıf metne eklenir ve otomatik izleme yalnız metindeki atıflarda çalışır.
- Otomatik güncelleme pencere açıkken çalışır. Pencere kapalıyken yapılan değişiklikler, pencere
  açılınca ilk saniyede düzeltilir.
- Dipnotlu stilden metin içi stile geçişte yalnız atıf içeren dipnotlar metne taşınır (bir dipnotta
  birden çok atıf varsa metinde tek atıf olur: "(Kara, 2005: 45; Aydın, 2010: 12)"); içinde açıklama
  da olan dipnotlar açıklama dipnotu olarak kalır, içlerindeki atıflar metin içi biçimiyle yazılır.
- Atıf metnini Word'de elle değiştirirseniz Künye onun üzerine yazmaz; Denetim'de "Elle
  yazılanı koru" ya da "Künye'nin metnine dön" seçilir.
- Ölüm tarihlerini Künye'nin Vefeyât grubu ve Vefeyât sekmesi ekler; vefat tarihi Künye atıflarına girmez.
