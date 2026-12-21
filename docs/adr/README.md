# Mimari karar kayıtları

Her kayıt bir mimari kararı, bağlamını, değerlendirilen seçenekleri, ölçümleri ve sonuçlarını
tutar. Kayıt silinmez; karar değişirse yeni kayıt eskisinin yerine geçer ("Yerine geçen").

**Statüler:** Önerildi (kullanıcı onayı bekliyor) · Kabul edildi · Reddedildi · Yerine geçildi

Adım 7'de (E3.01, E3.02) yazılan kayıtların hepsi 2026-12-10'da kullanıcı tarafından **kabul
edildi**; masaüstü kabuğu olarak Electron seçildi. Prototip kodu `desktop/prototip/` altında
kalır ve Word eklentisinin davranışını değiştirmez. Genel bakış: `docs/MASAUSTU-MIMARI.md`.

2026-12-16'dan beri masaüstü geliştirmesi askıdadır (ADR-0007): ADR-0002…0005 geçerli kalır ama
uygulanmaz.

| Kayıt | Konu | Statü |
| --- | --- | --- |
| [ADR-0001](0001-ortak-cekirdek.md) | Ortak çekirdek ve platform sınırı | Kabul edildi |
| [ADR-0002](0002-masaustu-kabugu.md) | Masaüstü kabuğu: Electron mı Tauri mi | Kabul edildi: Electron |
| [ADR-0003](0003-yerel-veri-tabani.md) | Yerel veri tabanı: SQLite + FTS5 | Kabul edildi |
| [ADR-0004](0004-esitleme.md) | Word ↔ masaüstü eşitleme ve geçiş | Kabul edildi |
| [ADR-0005](0005-yerel-iletisim.md) | Güvenli yerel iletişim | Kabul edildi |
| [ADR-0006](0006-sahis-eser-otoritesi.md) | Şahıs ve eser otoritesi (Vefeyât ve Künye ID) | Önerildi |
| [ADR-0007](0007-word-oncelikli-strateji.md) | Word öncelikli ürün stratejisi; masaüstü askıda | Kabul edildi (2026-12-16) |
