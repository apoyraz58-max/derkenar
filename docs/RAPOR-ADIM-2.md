# Adım 2 raporu: güvenlik ve veri bütünlüğü

Tarih: 2026-12-09 · Dal: `claude/adim-2-guvenlik` · `main`'e birleştirilmedi (kullanıcı onayı bekliyor).

## Commit'ler

| Commit | İş paketi | Giderilen |
| --- | --- | --- |
| 5e997fd | E1.10 | KI-021 (P0, XSS), KI-025, KI-026 |
| 2ba8aaf | E1.03 | KI-003 (P0), KI-022 (P0), KI-004, KI-032, KI-023 |
| b3f394b | E1.02 | KI-001, KI-002, KI-036, KI-038 |
| 4903722 | E1.11 | KI-024, KI-034; KI-035 kısmen |
| beec531 | E1.04 | yedek, şema geçişi, çakışma, anahtar; KI-041 kısmen |
| 0c09f4c | E1.06/E1.07 | KI-029; KI-009 kısmen |
| (bu commit) | belgeler | lisans kaydı `docs/VERI-LISANSLARI.md` (KI-030 kararı için) |

## Testler

Ayrıntı `docs/TEST-REPORT.md`. Özet: typecheck temiz, 820 birim testi, Künye smoke ve Vefeyât
152/152 (taklit Word, Chromium), `npm audit` 0. Her düzeltmenin gerileme testi vardır.

## Açık kalanlar

- **KI-006 (P0, performans):** bu adımın konusu değil (E2). Açık olduğu için E1 evresi kapanmaz.
- **KI-030 (P1, lisans):** kullanıcı kararı gerekiyor.
- **KI-005, KI-044:** gerçek Word ve Office tarayıcılarında doğrulama yok.
- **KI-008 (P1):** kararlı/deneme kanalı yok.
- **KI-012 (P1):** İSNAD ad ayrıştırma (E1.05).
- **KI-031 (P1):** büyük belgede tek `sync` ölçülmedi (E2.02).
- **KI-043:** tam yedek ek dosyalarını içermez. **KI-009:** Windows betiği denenmedi, imza yok.
- Katalog oturumunun `main`'e gönderimi o oturumun talimatıyla durdurulmalı.

## Gerçek ortamda doğrulanacaklar

`docs/WORD-DENEME.md` §5 madde 8–14.
