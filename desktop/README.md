# Künye Masaüstü — mimari prototip

**Statü: prototip (Adım 7, E3.01–E3.02).** Buradaki kod Word eklentisine bağlı değildir, eklentinin
derlemesine ve yayınına girmez. Mimari kararlar onaylanana kadar (`docs/adr/`) kapsamlı masaüstü
geliştirmesine geçilmez. Genel bakış: `docs/MASAUSTU-MIMARI.md`.

| Klasör | İçerik |
| --- | --- |
| `prototip/veri/esitleme.ts` | Eşitleme çekirdeği: UUIDv7 kimlik, üç yönlü birleştirme, mezar taşı, anahtar çakışması (platformdan bağımsız) |
| `prototip/veri/uzak-esitleme.ts` | Merkez–uç eşitleme protokolü (tabanlar yalnız merkezde, onaylı tur) |
| `prototip/veri/sqlite-depo.ts` | SQLite + FTS5 deposu, şema geçişi, geçiş öncesi kopya, dönen yedek |
| `prototip/yerel-api/` | 127.0.0.1 yerel API: eşleştirme, origin/Host denetimi, kapsam; eklenti istemcisi |
| `prototip/ortak/` | İki kabuğun yüklediği aynı arayüz paketi (Künye çekirdeği değiştirilmeden) |
| `prototip/kabuk/electron/`, `prototip/kabuk/tauri/` | İki kabuk; kendi bağımlılıklarıyla, ana pakete bağımlılık eklemez |
| `prototip/olcum/` | Ölçüm betikleri ve sonuçları (`sonuc/`) |

## Çalıştırma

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
