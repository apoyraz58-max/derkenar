# Kodlama ajanları için

Bu depoda çalışan her ajan önce **`CLAUDE.md`**'yi okur; kurallar orada tek yerde tutulur.
En önemlileri:

- Aktif hedef Word eklentisidir; masaüstü (`desktop/`, `connector/`) askıdadır (ADR-0007).
  Yeni iş paketleri W1–W6 kimliklidir.
- `main`'e gönderim canlı yayındır (GitHub Pages). Kullanıcı onayı olmadan `main`'e birleştirme
  yapılmaz; iş `claude/<konu>` ya da kendi adınızla açtığınız bir dalda yapılır.
- Durum: `docs/PROGRESS.md`. Yol haritası ve iş paketi kimlikleri: `docs/ROADMAP.md`.
  Kabul kriterleri: `docs/ACCEPTANCE.md`. Bilinen sorunlar: `docs/KNOWN-ISSUES.md`.
- Katalog dosyaları ayrı bir oturumun alanıdır (`CLAUDE.md` → Alanlar).
- Bibliyografik ya da biyografik bilgi uydurulmaz; gerçek Word'de yapılmamış test yapılmış
  gösterilmez; ölçülmemiş hız iddia edilmez.
- Göndermeden önce: `npm run typecheck`, `npm test`, `npm run build`, `npm run smoke`.
