# ADR-0002 — Masaüstü kabuğu: Electron mı Tauri mi

- **Statü:** Kabul edildi (2026-12-10, kullanıcı onayı): **Electron**. Linux, Windows ve macOS ölçüldü.
- **İş paketi:** E3.02
- **Kanıt:** `desktop/prototip/kabuk/electron/`, `desktop/prototip/kabuk/tauri/`,
  `desktop/prototip/olcum/kabuk-olcum.mjs`, `desktop/prototip/olcum/sonuc/kabuk-olcum-*.md`,
  `docs/BENCHMARKS.md` "Masaüstü prototipi"

## Bağlam

Masaüstü uygulaması için iki aday küçük prototiplerle karşılaştırıldı. İki prototip aynı ortak
arayüz paketini yükler (Künye çekirdeği, değiştirilmeden). Paket İSNAD stiliyle 300 atıf ve
kaynakçayı üretir, 10.000 kayıtlık arama dizini kurar ve "hazır" bildirir. Electron ana süreci
ayrıca SQLite deposunu ve yerel API'yi Künye'nin TypeScript kodundan çalıştırır. Tauri ana süreci
Rust'tır; gömülü SQLite'ta (rusqlite) FTS5'in çalıştığını sınar.

## Ölçümler

### Linux (bulut ortamı; Xvfb, yazılım çizimi; 10 çalıştırma, medyan)

| Ölçüt | Electron 45.7 | Tauri 2 | Üstün |
| --- | --- | --- | --- |
| Açılış: hazır | 1.011 ms | 1.901 ms | Electron |
| Kabuk maliyeti (web görünümü sayfayı çalıştırana kadar) | 166 ms | 710 ms | Electron |
| 300 atıf + kaynakça (aynı JavaScript) | 528 ms (V8) | 891 ms (JavaScriptCore) | Electron |
| Bellek PSS | 342 MB | 240 MB | Tauri (−%30) |
| Dağıtılan dosyalar | 274,8 MB | 4,9 MB | Tauri |
| Kurulum paketine yakın (tar.xz) | 86,5 MB | 1,6 MB | Tauri |
| Çıktı özeti | `d26fcc4c` | `d26fcc4c` | Eşit (motor eşliği) |

### Windows ve macOS

GitHub sanal makinesinde ölçüldü (`masaustu-prototip.yml`, çalıştırma 48606222631; ayrıntı
`docs/BENCHMARKS.md`). Sanal makine kullanıcının bilgisayarı değildir: oranlar karşılaştırılır.

| Ölçüt | Windows: Electron | Windows: Tauri | macOS: Electron | macOS: Tauri |
| --- | --- | --- | --- | --- |
| Hazır, medyan | 862 ms | 1.194 ms | 1.752 ms | 3.223 ms |
| İlk çalıştırma | 1,3 sn | 12,0 sn | 5,8 sn | 5,1 sn |
| 300 atıf + kaynakça | 376 ms | 420 ms | 480 ms | 744 ms |
| Bellek | 143 MB özel | 150 MB özel | 446 MB RSS | 304 MB RSS |
| Kurulum (gzip) | 154 MB | 2,0 MB | 118 MB | 2,0 MB |
| Çıktı özeti | `d26fcc4c` | `d26fcc4c` | `d26fcc4c` | `d26fcc4c` |

- Windows'ta (kullanıcının ana platformu) WebView2 motor farkını büyük ölçüde kapattı ve bellek
  farkı kalmadı. Electron açılışta %28 önde. Tauri yalnız boyutta açık üstün.
- Tauri'nin Windows'taki ilk açılışı 12 sn sürdü (WebView2 kullanıcı verisi klasörü kuruluyor).
  Bu yalnız kurulumdan sonraki ilk açılışta yaşanır.
- macOS'ta Electron açılışta ve atıf işinde, Tauri bellekte önde. Electron'un macOS boyutunu araç
  ilk çalıştırmada sembolik bağları çift sayarak yanlış ölçtü (761 MB). Araç düzeltildi; doğru
  sayı 258,5 MB açılmış, 118 MB gzip (çalıştırma 48608845338).

## Ölçüt ölçüt değerlendirme

| Ölçüt | Electron | Tauri |
| --- | --- | --- |
| **Mevcut kodun yeniden kullanımı** | Arayüz ve arka uç TypeScript. Prototipte SQLite deposu, eşitleme merkezi ve yerel API ana süreçte değiştirilmeden çalıştı. Katalog araçları (`src/catalog`, `node:sqlite` kullanıyor) da kullanılabilir | Arayüz aynı paketi kullanır (çıktı aynı). Arka uç Rust: SQLite şeması ve geçişleri, yerel API'nin güvenlik katmanı, dosya erişimi yeniden yazılmalı (prototipteki karşılığı ≈700 satır TypeScript). Alternatif Node "sidecar" boyut avantajını siler |
| **Açılış süresi** | Linux 1,0 sn; Windows 0,86 sn; macOS 1,75 sn | Linux 1,9 sn; Windows 1,19 sn (ilk açılış 12 sn); macOS 3,2 sn |
| **Bellek** | Linux 342 MB PSS; Windows 143 MB özel; macOS 446 MB RSS | Linux 240 MB PSS; Windows 150 MB özel; macOS 304 MB RSS |
| **Kurulum boyutu** | ≈87 MB sıkıştırılmış, 275 MB açılmış (Chromium + Node gömülü) | ≈1,6 MB; web görünümü işletim sisteminin (Windows 10/11'de WebView2 Evergreen, macOS'ta WKWebView, Linux'ta WebKitGTK paketi) |
| **Güvenlik** | Geniş saldırı yüzeyi: ana süreçte tam Node. Chromium açıkları ancak Künye yeni sürüm yayımlayınca kapanır. Prototipte uygulananlar: `contextIsolation`, `sandbox`, `nodeIntegration: false`, CSP, gezinme ve yeni pencere engeli, izin istekleri reddi, dış istek engeli. Bulgu: yazım denetimi sözlüğü izinsiz indiriliyordu (KI-068, kapatıldı) | Rust arka uç, komut başına izin (capabilities), küçük yüzey. Web görünümü açıklarını işletim sistemi kapatır. Prototipte CSP ve yalnız `core:default` izni |
| **Geliştirme kolaylığı** | Tek dil (TypeScript), mevcut esbuild ve vitest altyapısı. Prototipte derleme 1 sn altı | İki dil (Rust + TypeScript), Rust araç zinciri. İlk derleme 2 dk 51 sn, artımlı ≈1 dk. Linux'ta `libwebkit2gtk-4.1-dev` gerekir |
| **Platform uyumu** | Tek motor (Chromium) her yerde: Windows, macOS ve Linux'ta aynı davranış | Üç motor: WebView2, WKWebView, WebKitGTK. Künye eklentisi zaten WebView2 ve WKWebView'de çalışmak zorunda olduğundan bu motorlar test edilmiş durumda. Atıf çıktısı WebKit'te Chromium ile aynı çıktı (`d26fcc4c`) |
| **Bakım ve dağıtım** | Electron'un ana sürümleri 8 haftada bir çıkar, yalnız son üçü desteklenir: düzenli yükseltme zorunlu. Büyük güncelleme paketleri. İmzalama (Windows, macOS) gerekir | Küçük güncellemeler (yerleşik güncelleyici eklentisi). İmzalama gerekir. Rust bağımlılıklarının güvenlik takibi ayrıca (`cargo audit`) |

## Öneri

Ölçülen tablo bir tarafı açıkça üstün göstermiyor:

- **Tauri** boyutta (üç platformda da ≈2 MB'a karşı 87–154 MB), Linux ve macOS'ta bellekte
  (−%30) ve güvenlik yüzeyinde önde. Windows'ta bellek farkı yok.
- **Electron** kodun yeniden kullanımında, tek dil oluşunda ve üç platformda da açılış ile atıf
  motoru hızında önde. Windows'ta motor farkı küçük (%11).

Künye'nin hedefi ortak çekirdekle tek ekosistem ve "gereksiz yeniden yazım yok". Bu yüzden
**Electron önerilir**, şu koşullarla:

1. Windows ölçümü öneriyi değiştirmedi. Atıf motoru farkı küçüldü (376 / 420 ms), bellek
   farkı kalmadı, Electron açılışta önde kaldı. Tauri'nin orada kalan tek açık üstünlüğü kurulum
   boyutu (2 MB'a karşı 154 MB). Boyut belirleyici sayılırsa (ör. yavaş bağlantılı kullanıcılar,
   sık güncelleme) Tauri seçilebilir; bu kullanıcının tartacağı bir değer yargısıdır.
2. Electron seçilirse güvenlik ayarları (prototipteki liste) zorunlu ve testli olur. Dış ağ isteği
   denetimi otomatik teste bağlanır (KI-068). Electron sürüm yükseltmesi her 8 haftada bir bakım
   işi olarak planlanır.
3. Tauri seçilirse ADR-0003/0005'in Rust uygulaması iş planına eklenir. Seçenek: SQL ve
   puanlama web görünümünde TypeScript'te kalır, Rust yalnız SQLite bağlantısı ve yerel
   API'nin soket ve güvenlik katmanı olur.

## Karar

2026-12-10: kullanıcı **Electron**'u onayladı. Yukarıdaki 2. koşul (güvenlik ayarlarının zorunlu ve
testli olması, dış ağ isteği denetimi, 8 haftalık sürüm yükseltme bakımı) kararın parçasıdır.
Tauri prototipi (`desktop/prototip/kabuk/tauri/`) karşılaştırma kaydı olarak depoda kalır; ürün
koduna taşınmaz. Kapsamlı geliştirme `docs/MASAUSTU-MIMARI.md` geçiş planının sırasını izler:
önce KI-066 (Word'den yerel API'ye erişim) gerçek Word'de denenir.
