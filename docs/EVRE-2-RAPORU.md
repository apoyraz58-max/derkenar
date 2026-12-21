# Evre 2 raporu — klavye merkezli akademik yazım

2026-12-17. Dal `claude/evre-1-atif-motoru`; commit'ler f82d8ab (çekirdek), d749218 (pencere ve
Word katmanı) ve belge commit'i. `main`'e birleştirilmedi, yayımlanmadı.

**Gerçek Word'de hiçbir Evre 2 özelliği denenmedi.** Bütün uçtan uca sonuçlar taklit Word
(Playwright + sahte Office.js) sonucudur. Gerçek Word rehberi: `docs/EVRE-2-WORD-DENEME.md`.

## Başlangıç durumu (Evre 1 raporu ve ölçümleri)

Evre 1 kapısı açık: gerçek Word ölçümü yok (W1.01, W1.02), W1.07 matrisi başlanmamıştı.
Evre 2 bu yüzden yeni Office.js çağrılarını ilk kez `docs/WORD-DESTEK-MATRISI.md`'ye yazdı ve
taklit Word s700 kaydını (word-202612171229) gerileme ölçütü olarak aldı.

## Paketler

| Paket | Ne yapıldı | Test | Statü |
| --- | --- | --- | --- |
| 2.1 Künye Komut | Bölme üstünde komut kutusu (Ctrl+K, Ctrl+Shift+P, ⌨). "eser cilt/sayfa" ile atıf, `>` `!` `+` `?` `@` önekleri, önizleme (Word'e dokunmaz), son ve favori komutlar, Arapça ve çift harf toleranslı arama. Fiş komutları pasif ve gerekçeli | `test/komut.test.ts` (12), smoke | Otomatik testleri başarılı |
| 2.2 Dipnot hafızası | Bilgisayarda eser başına sayı/zaman/son sade yer; öneri listesinde belgenin favorileri ve önceki çalışmalar; yalnız sayfa ile son eser (önceki cilt ayrı, etiketli satırda); sepette "son atfı" düğmeleri (tıklanmadan yazılmaz); önceki dipnotun kaynağı; eser kısayolu | `test/hafiza.test.ts` (6), smoke | Otomatik testleri başarılı |
| 2.3 Atıf pusulası | Eser kullanım haritası: toplam, ciltler, farklı yerler, aynı yerin tekrarı, ilk/son atıf; "Bölümleri oku" ile bölümler; satırdan kalıcı kimlikle atıfa gitme. Eldeki atıf sırasından kurulur | `test/pusula.test.ts` (5), smoke | Otomatik testleri başarılı |
| 2.4 İç atıflar | Başlık, resim yazısı ve dipnota REF/PAGEREF/NOTEREF alanı; gizli `_Kunye_` yer imi; ekleme öncesi hedef yeniden okunur; güncelle ve doğrula (Word'ün kendi göndermeleri dahil); elle yazılmış gönderme taraması | `test/icatif.test.ts` (4), smoke | Otomatik testleri başarılı; KI-156 (P1) |
| 2.5 Görevler | Sekiz tür, üç öncelik, not; gizli `_KunyeG_` yer imiyle bağ; belge ayarında saklanır; süzgeç; Git ve Bağlantıları doğrula (değişmiş/silinmiş yeri söyler, başka yere götürmez); denetimde ve teslimde açık görev raporu | `test/gorev.test.ts` (4), smoke | Otomatik testleri başarılı |

Ortak: yeni şerit grubu yok, manifest metni değişmedi (şerit parmak izi aynı). Giriş Künye Komut
ve Belge sekmesinden. Sağ tık menüsü eklenmedi (KI-154).

## Kanıt

- `npm test`: 89 dosya, 1.374 test geçti.
- `npm run typecheck`, `npm run build` geçti.
- `node scripts/smoke.mjs`: "Evre 2: Künye Komut, hafıza, pusula, iç gönderme, görevler" dahil
  geçti; `npm run smoke:vefeyat` geçti (sonuçlar commit iletisinde ve günlükte).
- Performans (taklit Word s700, `docs/BENCHMARKS.md`): yeni dipnot sonrası güncelleme 158 →
  171 / 164 ms, düzenleme 89,7 → 85,8 / 95,3 ms; ±%15 içinde. Gerçek Word ölçümü yok.

## Kabul kapısı (AC-W2-KAPI)

| Kriter | Durum |
| --- | --- |
| KAPI-1 taklit + gerçek Word | Taklit Word karşılandı; gerçek Word yapılmadı → **açık** |
| KAPI-2 gerileme yok | Taklit Word'de karşılandı; gerçek Word ölçümü yok |
| KAPI-3 şerit değişmedi | Karşılandı |

Evre 2 bu yüzden **tamamlanmış sayılmaz**; durum "Otomatik testleri başarılı, gerçek ortam
doğrulaması bekliyor".

## Açık sorunlar

KI-150 (Künye Komut'un kendi Word kısayolu yok), KI-151 (`>onceki` metin içi atıfları saymaz),
KI-152 (bölümler yalnız Başlık 1–9; büyük belgede süre ölçülmedi), KI-153 (fiş modülü yok),
KI-154 (sağ tık menüsü yok), KI-155 (sonnottaki görevin bölümü), KI-156 (P1: iç gönderme ve yer
imleri gerçek Word'de doğrulanmalı), KI-157 (hafıza bilgisayara bağlı).

## Bağımsız denetim için

1. `docs/ACCEPTANCE.md` "Evre 2" satırlarını `test/*.test.ts` ve `scripts/smoke.mjs` "Evre 2"
   bloğuyla karşılaştırın.
2. `src/addin/yapi.ts`'deki her çağrıyı `docs/WORD-DESTEK-MATRISI.md` ile karşılaştırın.
3. Önceki yer/baskının kullanıcıya gösterilmeden taşınmadığını `src/addin/pane/komut.ts`
   (`build`, yalnız yer dalı) ve `cite.ts` (`lastPlaceHint`) üzerinden denetleyin.
4. Görevin silinmiş yere götürmediğini `yapi.goToAnchor` ve smoke adımıyla denetleyin.
