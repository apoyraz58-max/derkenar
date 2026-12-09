# Değişiklikler

Biçim: her sürümde Eklenen, Değişen, Düzeltilen, Güvenlik başlıkları. Henüz etiketli kararlı
sürüm yoktur (bkz. KNOWN-ISSUES KI-008, iş paketi E1.06); `main`'e her gönderim
`0.3.<CI çalıştırma no>` sürümüyle yayımlanmıştır. Ayrıntılı geçmiş: `git log`.

## Yayımlanmamış (0.3.0-dev, `claude/adim-0-proje-hafizasi` dalı)

### Eklenen
- Proje hafızası: `CLAUDE.md`, `AGENTS.md`, `docs/ROADMAP.md`, `docs/ARCHITECTURE.md`,
  `docs/ACCEPTANCE.md`, `docs/PROGRESS.md`, `docs/BENCHMARKS.md`, `docs/TEST-REPORT.md`,
  `docs/KNOWN-ISSUES.md`, bu dosya.

## 0.3 (main üzerinde yayımlananlar, 2026-12)

### Eklenen
- Tek adımlı kurulum: kurulum sayfası (`kur.html`), Windows PowerShell ve Mac betikleri;
  şerit değişince pencerede "yeniden kurun" uyarısı (manifest adreslerinde şerit parmak izi).
- K¹ amblemi; logo, koyu logo, eklenti ve şerit simgeleri.
- Vefeyât Künye'ye katıldı: tek eklenti, tek şerit (Atıf ve İSNAD, Kütüphane, Vefeyât, Tercihler,
  Teslim, Veri ve yardım), tek sağ tık menüsü; eski Vefeyât verisinin belgeden aktarımı; Künye
  atıflarındaki adlar ilk geçiş sayılmaz; Şahıslar tablosu ek katalog.
- Yerleşik katalog: DİA, kitap ve makale katalogları; sonuçlarda PDF/Aç bağlantısı; eski
  kütüphane kayıtlarına katalogdan bağlantı.
- İngilizce adlar EI3 yazımıyla.

### Değişen
- Dışa aktarılan dosya adları `kunye-` ile başlar.
- Yerleşik katalog araması yazmaya ara verilince yapılır; kütüphane listesindeki bağlantı
  aramaları yalnız görünen satırlar için, en çok ikisi aynı anda; bulunanlar toplu kaydedilir.

### Düzeltilen
- Kaynak düzenleyici önizlemesi HTML yerine metin parçalarıyla kurulur (dış veriden HTML sızmaz).
- Windows kurulumu: Akıllı Uygulama Denetimi'nin engellediği indirilen `.cmd` dosyası kaldırıldı.
- Kılavuzdaki önbellek temizleme adımı Künye kütüphanesinin bulunduğu `webview2` klasörünü
  hariç tutar.

### Güvenlik
- İçe aktarılan dosyalara 200 MB sınırı (eski Vefeyât verisi aktarımı).
- Belgedeki kütüphane kopyası 2 MB'ı geçince kullanıcıya bildirilir (mahremiyet sorunu
  KI-003 açık).

## 0.1–0.2 (2026-11)

- VBA sürümünden (0.3.41, arşivlendi) Office.js'e geçiş: TypeScript çekirdeği, Word yan paneli,
  GitHub Pages yayını.
- Zotero uyumlu kütüphane, İSNAD 2 stilleri ve denetimi, otomatik dipnot güncelleme, kaynakça,
  içe/dışa aktarma, eski belgeleri dönüştürme, fotoğraftan/PDF'ten ekleme.
