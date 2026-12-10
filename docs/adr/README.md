# Mimari karar kayıtları

Her kayıt bir mimari kararı, bağlamını, değerlendirilen seçenekleri, ölçümleri ve sonuçlarını
tutar. Kayıt silinmez; karar değişirse yeni kayıt eskisinin yerine geçer ("Yerine geçen").

**Statüler:** Önerildi (kullanıcı onayı bekliyor) · Kabul edildi · Reddedildi · Yerine geçildi

Adım 7'de (E3.01, E3.02) yazılan kayıtların hepsi **Önerildi** statüsündedir. Kullanıcı onayı
olmadan projenin bütününe uygulanmaz; prototip kodu `desktop/prototip/` altında kalır ve Word
eklentisinin davranışını değiştirmez. Genel bakış: `docs/MASAUSTU-MIMARI.md`.

| Kayıt | Konu | Statü |
| --- | --- | --- |
| [ADR-0001](0001-ortak-cekirdek.md) | Ortak çekirdek ve platform sınırı | Önerildi |
| [ADR-0002](0002-masaustu-kabugu.md) | Masaüstü kabuğu: Electron mı Tauri mi | Önerildi |
| [ADR-0003](0003-yerel-veri-tabani.md) | Yerel veri tabanı: SQLite + FTS5 | Önerildi |
| [ADR-0004](0004-esitleme.md) | Word ↔ masaüstü eşitleme ve geçiş | Önerildi |
| [ADR-0005](0005-yerel-iletisim.md) | Güvenli yerel iletişim | Önerildi |
