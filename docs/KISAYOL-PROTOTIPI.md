# Paylaşılan çalışma zamanı ve klavye kısayolları: prototip (Evre 1, iş paketi 1.4)

Durum: **prototip, gerçek Word'de denenmedi.** Yol haritasında asıl iş W2.01 (Künye Komut)
paketindedir. Bu prototip uygulanabilirliği ve riskleri belirlemek için yapıldı. Varsayılan
kurulum (`manifest.xml`) değişmedi.

## Ne yapıldı

| Parça | Dosya |
|---|---|
| Kısayol manifesti `dist/addin/manifest-kisayol.xml` (derlemede üretilir) | `scripts/kisayol-manifest.mjs`, `scripts/build.mjs` |
| Kısayol listesi `dist/addin/shortcuts.json` | `manifest/shortcuts.json` |
| Bölmede işlev kaydı, şerit sorgularının yönlendirilmesi | `src/addin/kisayol.ts`, `src/addin/taskpane.ts` |
| "Son kaynağı an" | `citeLast()`, `src/addin/pane/cite.ts` |
| Vefeyât sorgusunu açık bölmeye iletme | `openVefeyatQuery()`, `src/addin/pane/vefeyat.ts` |
| Tutarlılık testi | `test/kisayol.test.ts` |
| Taklit Word sınaması (işlevler Word'ün çağırdığı gibi çağrılır) | `scripts/smoke.mjs` |

Kısayol manifesti olağan manifestten şu noktalarda ayrılır:

- `SharedRuntime 1.1` gereksinimi eklenir.
- Bölme uzun ömürlü çalışma zamanıdır (`<Runtime lifetime="long">`).
- İşlev dosyası bölmenin kendisidir.
- Şeritteki 48 "bölmeyi şu adresle aç" düğmesi, bölmede çalışan bir işleve çevrilir. İşlevin adı `go_` ile sorgunun onaltılık yazımından oluşur.
- `ExtendedOverrides` ile kısayol listesi eklenir.

Eklenti kimliği aynıdır, yani iki manifest yan yana değil, biri ötekinin yerine kurulur.
Vefeyât'ın tek başına eklentisi aynı yolu kullanıyor
(`vefeyat/manifest/manifest.template.xml`).

## Öncelikli işlemler ve varsayılan tuşlar

| İşlem | Windows | Mac | Kısayol yoksa |
|---|---|---|---|
| Atıf penceresi | Alt+Shift+Z | Cmd+Option+Shift+Z | Şerit: Atıf ekle; sağ tık: Künye |
| İmleçteki atıfı düzenle | Alt+Shift+Y | Cmd+Option+Shift+Y | Atıfa tıklayıp Atıf ekle |
| Son kaynağı an | Alt+Shift+S | Cmd+Option+Shift+S | Atıf penceresinde "Son kullanılanlar" |
| Kaynakçayı güncelle | Alt+Shift+Q | Cmd+Option+Shift+Q | Şerit: Kaynakça |
| Belgeyi denetle | Alt+Shift+H | Cmd+Option+Shift+H | Şerit: Belgeyi denetle |
| Şahıs ara (Vefeyât) | Alt+Shift+J | Cmd+Option+J | Vefeyât grubu |
| Ölüm tarihi ekle (Vefeyât) | Alt+Shift+V | Cmd+Option+V | Vefeyât grubu, sağ tık |

**Son kaynağı an** yalnız bu oturumda atıf yapılmış bir eseri alır; oturumda atıf yoksa
eser tahmin edilmez, bildirim verilir. Eser sepete girer, imleç sayfa alanına gelir.

**Çakışma önlemi.** Tuşlar şöyle seçildi:

- Word'ün Windows'ta Alt+Shift ile kullandığı harfler (A C D E F I K L M N O P R T X) seçilmedi. Test bunu denetler.
- Ctrl+Alt kullanılmadı, çünkü Türkçe klavyede AltGr'dir.
- Mac'te Option+Shift karakter yazdığı için Alt+Shift kullanılmadı.
- Vefeyât eklentisiyle aynı olan iki tuş aynı işi yapar.

Bu liste Microsoft'un yayımlı Word kısayol listesine dayanır. Kullanıcının Word'üne
eklenmiş makro ve şablon kısayolları bilinemez. Word, çakışmada kullanıcıya hangisini
istediğini sorar. Mac'teki dört tuşlu birleşimler ve Cmd+Option+Shift+H hiç denenmedi.

## Destek durumu

| Ortam | Beklenen | Kaynak | Gerçek Word |
|---|---|---|---|
| Windows M365, sürüm 2408 ve sonrası | kısayol manifesti | Vefeyât kurulum belgesi (`vefeyat/docs/BETA.md`) | denenmedi (Künye) |
| Windows M365 eski sürüm, Office 2019/2021, Word 2016 | olağan manifest; kısayol yok, şerit ve bölme aynı | aynı | denenmedi |
| Mac Word 16.88 ve sonrası | kısayol manifesti, Cmd+Option | aynı | denenmedi |
| Word Online | bilinmiyor | — | denenmedi |

Bu çizelge W1.07 matrisine taşınacak. Microsoft'un gereksinim kümesi tabloları bu oturumda
yeniden okunmadı.

## Etkiler (ölçülmedi; ölçüm planı)

**Güvenlik**
- Yeni izin ya da yeni ağ adresi yok. `shortcuts.json` eklentiyle aynı kökten okunur.
- Bölme sayfası işlev dosyası olduğundan, şerit komutları bölmenin içeriğine (kütüphane, belge durumu) erişen kodda çalışır. Olağan manifestte bu komutlar ayrı `commands.html` çalışma zamanında, bölmeden yalıtılmış çalışıyordu.
- CSP aynıdır.

**Otomatik güncelleme**
- Uzun ömürlü çalışma zamanında sayfa Word açık kaldıkça yaşar. Yeni sürüm denetimi sayfa açılışında yapılır, yani güncelleme Word yeniden başlatılınca (ya da bölme kendini yenileyince) gelir.
- Manifest değişikliği yeniden kurulum gerektirir; bunu `rib` parmak izi uyarısı bildirir.

**Performans**
- İlk komut bölmeyi bir kez yükler.
- Sonraki komutlar sayfayı yeniden yüklemez. Olağan manifestte her şerit düğmesi sayfayı yeniden yükleyip kütüphaneyi yeniden okur, bu yüzden hızlanma beklenir.
- Gizli bölmenin bellek kullanımı ve kısayoldan işleve geçen süre gerçek Word'de ölçülecek (kontrol listesi X4).

## Gerçek Word'de denenecekler (X4)

1. `manifest-kisayol.xml` ile kurulum. Şeridin bütün düğmeleri bölmeyi doğru yerde açar.
2. Yedi kısayolun her biri. Sonra Word'ün kendi Alt+Shift+D (tarih) ve Alt+Shift+X kısayolları hâlâ çalışır.
3. Bölme kapalıyken kısayol. Bölme açılır, işlem yapılır.
4. Vefeyât'ın tek başına eklentisi de kuruluyken Alt+Shift+V. Word'ün çakışma sorusu çıkar.
5. Word 2016/2019'da `manifest.xml`. Değişiklik yoktur.
6. Gizli bölmenin bellek kullanımı (Görev Yöneticisi, WebView2 süreci): olağan manifestle aynı belgede karşılaştırılır.

## Kalan işler

- Künye'nin kendi "Klavye kısayolları" ekranı yok. Vefeyât'ın ekranı yalnız Vefeyât eklentisinin kısayollarını listeler. Bir tuş çakışırsa şimdilik Word'ün kendi sorusu kullanılır.
- Kısayol manifesti kurulum sayfasına ve betiklerine eklenmedi. Gerçek Word denemesinden önce kullanıcıya sunulmaz.
