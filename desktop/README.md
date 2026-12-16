# Künye Masaüstü

> **Askıda (2026-12-16, ADR-0007).** Masaüstü geliştirmesi askıya alındı; aktif hedef Word
> eklentisi. Bu belge ve kod kayıt için korunur, yeni masaüstü sürümü yayımlanmaz. Word'de
> yeniden kullanılabilecek bileşenler: `docs/WORD-YENIDEN-KULLANIM.md`.

**Statü: ilk kullanılabilir sürüm geliştiriliyor (Adım 8, E3.03–E3.05); kararlı sürüm yok,
paket yayımlanmadı.** Word eklentisine bağlı değildir, eklentinin derlemesine ve yayınına girmez;
eklenti masaüstü kapalıyken ya da kurulu değilken aynen çalışır. Mimari: `docs/MASAUSTU-MIMARI.md`,
`docs/adr/`; dağıtım ve imza: `docs/MASAUSTU-DAGITIM.md`.

| Klasör | İçerik |
| --- | --- |
| `app/` | Electron uygulaması: `src/ana` (ana süreç: pencere, menü, dosya pencereleri, izin listesi, güncelleme, geri yükleme), `src/isci` (işçi süreç: kütüphane, katalog, Word eşitlemesi), `src/preload.ts`, `src/arayuz` (sandbox'lı arayüz: kenar çubuğu, sanal liste, düzenleyici, modüller), `test/` (uçtan uca, kurulum, ölçüm) |
| `kutuphane/servis.ts` | Kütüphane servisi: liste/arama görünümleri, kaynak, koleksiyon, etiket, kayıtlı arama, mükerrer, içe/dışa aktarma, yedek, ekler, atıf önizlemesi |
| `kutuphane/katalog.ts` | DİA (paketli), makale ve kitap kataloğu (parçalı, önbellekli), Vefeyât |
| `kutuphane/word-esitleme.ts` | Word ↔ masaüstü dosya paketi eşitlemesi (üç yollu, çakışma kaydı) |
| `kutuphane/geri-yukle.ts` | Yedek denetimi ve geri yükleme |
| `kutuphane/belge.ts`, `kutuphane/metin-dizini.ts`, `kutuphane/pdf-metin.ts`, `kutuphane/katla.ts` | PDF araştırma merkezi (Adım 9A): belge/işaret/fiş modeli, tam metin dizini (ayrı SQLite), sayfa sayfa metin çıkarma, Arapça duyarlı katlama |
| `app/src/arayuz/okuyucu.ts`, `app/src/arayuz/arastirma.ts`, `app/src/metin/`, `app/src/ocr/` | PDF okuyucu, tam metin araması ve fiş listesi, metin işçisi süreci, OCR penceresi |
| Klasör | İçerik |
| --- | --- |
| `veri/esitleme.ts` | Eşitleme çekirdeği: UUIDv7 kimlik, üç yönlü birleştirme, mezar taşı, anahtar çakışması (platformdan bağımsız) |
| `veri/uzak-esitleme.ts` | Merkez–uç eşitleme protokolü (tabanlar yalnız merkezde, onaylı tur) |
| `veri/sqlite-depo.ts` | SQLite + FTS5 deposu, şema geçişi, geçiş öncesi kopya, dönen yedek |
| `yerel-api/` | 127.0.0.1 yerel API: eşleştirme, origin/Host denetimi, kapsam; eklenti istemcisi |
| `prototip/ortak/` | İki kabuğun yüklediği aynı arayüz paketi (Künye çekirdeği değiştirilmeden) |
| `prototip/kabuk/electron/`, `prototip/kabuk/tauri/` | İki kabuk; kendi bağımlılıklarıyla, ana pakete bağımlılık eklemez |
| `prototip/olcum/` | Ölçüm betikleri ve sonuçları (`sonuc/`) |

## Masaüstü uygulamasını çalıştırma

```bash
cd desktop/app && npm ci && node derle.mjs && npx electron .
```

```bash
node desktop/app/test/uctan-uca.mjs              # uçtan uca (Playwright; Linux'ta Xvfb)
node desktop/app/test/pdf-uctan-uca.mjs          # PDF araştırma merkezi uçtan uca
node desktop/app/test/pdf-olcum.mjs              # PDF dizinleme/arama ölçümü
```

```bash
cd desktop/app && npx electron-builder --win nsis --x64 --publish never   # Windows kurulum paketi (imzasız)
```

Windows kurulum, güncelleme, kaldırma denemesi: `.github/workflows/masaustu-uygulama.yml`.

## Prototip (Adım 7)

```bash
npm test                                           # test/prototip/* dahil
node desktop/prototip/olcum/calistir.mjs veri      # SQLite/FTS5 ve eşitleme ölçümü
node desktop/prototip/olcum/calistir.mjs motor     # Node'da çekirdek iş yükü (başvuru özeti)
node desktop/prototip/olcum/calistir.mjs tarayici  # gerçek Chromium'da origin koruması
node desktop/prototip/ortak/derle.mjs              # ortak arayüz paketi
(cd desktop/prototip/kabuk/electron && npm install && npx install-electron && node derle.mjs)
(cd desktop/prototip/kabuk/tauri/src-tauri && cargo build --release)   # Linux'ta libwebkit2gtk-4.1-dev gerekir
node desktop/prototip/olcum/kabuk-olcum.mjs --tekrar=10                # iki kabuğun ölçümü
```

Windows ve macOS ölçümü: `.github/workflows/masaustu-prototip.yml` (yalnız ölçer, yayın yapmaz).
