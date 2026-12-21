# Künye Masaüstü: dağıtım, imza ve güvenli kurulum

Adım 8 (E3.04). Bu belge kurulum paketinin bugünkü durumunu, kararlı sürümden önce gereken imza
ve dağıtım şartlarını yazar. [Windows x64 için 0.1.2](https://github.com/apoyraz58-max/derkenar/releases/tag/masaustu-v0.1.2-beta)
**imzasız beta** olarak yayımlandı. Windows yayıncıyı doğrulayamayabilir.
Güvenlik uyarılarını devre dışı bırakmayın. Güncellemeden önce yedek alın.

## 1. Platform durumu

| Platform | Paket | Durum | Kanıt |
| --- | --- | --- | --- |
| Windows 10/11 x64 | NSIS kurulum (`Kunye-Masaustu-<sürüm>-Windows-x64-kurulum.exe`), kullanıcı başına, yönetici izni gerektirmez | Hedef platform. GitHub `windows-latest` sanal makinesinde sınanıyor: sessiz kurulum, paketli uygulamada uçtan uca, 0.1.0 → 0.1.1 güncelleme, kaldırma, yeniden kurma (çalıştırma 48652779141: 9/9, paketli uçtan uca 27/27). Kullanıcının bilgisayarında denenmedi | `.github/workflows/masaustu-uygulama.yml`, `desktop/app/test/kurulum-sina.mjs` |
| macOS (arm64) | zip (tanımlı) | **Doğrulanmadı.** CI'da yalnız paketlenmemiş uygulama derlenip uçtan uca çalıştırılır; kurulum, imza, noter onayı yok | aynı iş akışı, `derleme-dogrulanmamis` |
| Linux x64 | AppImage (tanımlı) | **Doğrulanmadı.** Paketlenmemiş uygulama bu kapta ve CI'da Xvfb ile uçtan uca sınanır; paket kurulumu sınanmaz | `desktop/app/test/uctan-uca.mjs` |

Denenmemiş bir işletim sistemi desteklenen olarak gösterilmez (KI-074).

## 2. Kurulum davranışı (Windows)

- Kurulum yeri: varsayılan `%LOCALAPPDATA%\Programs\Künye`; kullanıcı değiştirebilir. Yönetici
  izni istemez (kullanıcı başına kurulum).
- Kullanıcı verisi program klasöründe değil, `%APPDATA%\Künye\` altındadır:
  `kutuphane\kunye.sqlite` (veri tabanı), `kutuphane\ekler\` (ek dosyaları),
  `kutuphane\yedekler\` (otomatik yedekler), `katalog-onbellek\`.
- **Kaldırma kullanıcı verisini silmez** (`deleteAppDataOnUninstall: false`); yeniden kurulumda
  kütüphane yerinde açılır (CI denemesi). Veriyi tamamen silmek isteyen kullanıcı klasörü elle
  siler.
- Güncelleme aynı yere yeni kurulumla yapılır; şema geçişi gerekirse uygulama açılışta geçiş
  öncesi kopyayı alır (`desktop/veri/sqlite-depo.ts`).

## 3. Güncelleme mekanizması

- Uygulama paketliyken açılıştan 10 sn sonra, ayrıca "Yedekler" sekmesinden elle,
  `https://apoyraz58-max.github.io/derkenar/masaustu/surum.json` okunur. Pages, `desktop/app/surum.json`
  dosyasını bu adrese kopyalar ve canlı dosyanın özetini karşılaştırır.
  0.1.0 ve 0.1.1 açılışında yeni sürüm bildirimi 15 saniye görünür. Bildirimi kaçıranlar
  **Yedekler → Güncellemeleri denetle** ile aynı pakete ulaşabilir.
- 0.1.2, yayımlanan 0.1.1 dosyasının SHA-512 özeti doğrulandıktan sonra o sürümün
  üzerine kuruldu. Windows sanal makinesinde 10 kontrol geçti (48906951741).
  Üç yapay kaynak korundu. Paketli uygulamada PDF seçimi sınandı.
- 0.1.1 paketi, 48902113015 numaralı Windows denemesinde aynı kaynak koddan
  üretilen 0.1.0 üzerine kuruldu. Dokuz kontrol geçti. 48903273378 numaralı
  yayın işlemi arşiv özetini ve test raporunu denetledi, yayımlanan dosyayı
  indirerek özgün paketle karşılaştırdı. İleride yeni sürüm için bildirimin
  sürümünü, açık adresini, bayt sayısını ve SHA-512 özetini birlikte güncelleyin.
- Biçim: `{ "version": "0.1.2", "notes": "…", "files": { "win32-x64": { "url": "https://…",
  "sha512": "<base64>", "size": <bayt> } } }`. Yalnız https adresli, özetli ve boyutlu paketler
  kabul edilir (`desktop/app/src/ana/guncelleme.ts`, `test/masaustu/guncelleme.test.ts`).
- Hiçbir şey kendiliğinden indirilmez ya da kurulmaz: indirme bir onayla, kurulum ikinci bir
  onayla başlar. İndirilen dosyanın SHA-512 özeti ve boyutu bildirimdekiyle birebir tutmazsa
  kurulum çalıştırılmaz.
- Özet bildirimle aynı yerden geldiği için tek başına saldırgana karşı koruma değildir (bildirimi
  değiştirebilen paketi de değiştirebilir); asıl güvence kod imzasıdır (§4). Kararlı sürümde
  bildirim imzası (ör. Ed25519 açık anahtarı uygulamaya gömülü) eklenmesi önerilir.

## 4. Kararlı sürümden önce gerekenler

| Şart | Neden | Durum |
| --- | --- | --- |
| Windows Authenticode imzası (OV ya da EV sertifika; 2023'ten beri anahtar donanım modülünde/HSM'de tutulmalı, ör. Azure Trusted Signing ya da bulut HSM) | İmzasız paket SmartScreen'de "Windows bilgisayarınızı korudu" uyarısı verir; Akıllı Uygulama Denetimi açık makinelerde imzasız `.exe` hiç çalışmayabilir (kurulum betiğinde yaşandı, KI-009) | Yok (KI-073). Sertifika ve maliyet kullanıcı kararı |
| Zaman damgalı imza (RFC 3161) | Sertifika süresi dolunca imza geçerli kalsın | İmzayla birlikte |
| SmartScreen itibarı | EV sertifikayla hemen, OV ile indirme sayısı arttıkça oluşur | — |
| macOS Developer ID imzası + noter onayı (notarization) + hardened runtime | İmzasız uygulamayı Gatekeeper açtırmaz | Yok; macOS doğrulanmadı |
| Güncelleme bildiriminin imzası | §3: özet tek başına yeterli değil | Önerildi |
| Deneme kancalarının yayın derlemesinden çıkarılması (`KUNYE_TEST`) | KI-078 | Açık |
| Kullanıcının bilgisayarında kurulum/kaldırma denemesi (Windows 10 ve 11) | CI sanal makinesi kullanıcı ortamı değildir | Bekliyor |
| Bağımlılık denetimi | Üretim bağımlılığı yok (`npm audit --omit=dev` 0); paketleme aracında 12 uyarı (KI-075) | CI'da `--audit-level=high` (üretim) |

## 5. Güvenlik özeti (uygulamanın kendisi)

- Üç süreç: ana süreç (pencere, menü, dosya pencereleri, güncelleme), işçi süreç (veri tabanı,
  katalog, Word eşitlemesi), arayüz (sandbox, `contextIsolation`, Node yok, sıkı CSP).
- Arayüz yalnız izin listesindeki yöntemleri çağırabilir; istek Künye'nin kendi sayfasından
  gelmiyorsa reddedilir. Dosya yolları arayüzden alınmaz, yalnız işletim sisteminin dosya
  penceresinden gelir. Ek dosyası yolu kütüphane klasörü dışına çıkamaz.
- Arayüzün ağ istekleri engellidir (izinler reddedilir, yazım denetimi sözlüğü indirilmez,
  KI-068). Kitap/makale kataloğunun paketlenmemiş parçaları işçi süreçten
  Künye'nin yayın adresinden indirilip önbelleğe yazılır; arama sorgusu gönderilmez, yalnız
  hangi parçanın istendiği görülür. Varsayılan açıktır; "Yerleşik katalog" sekmesindeki "Çevrimiçi katalog" kutusundan
  kapatılınca yalnız paketli ve önbellekteki veri kullanılır.
- Hesap, bulut ya da yapay zekâ zorunlu değildir; veri bilgisayardan çıkmaz.
