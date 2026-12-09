# İlerleme

İş paketlerinin güncel statüsü. Tanımlar `docs/ROADMAP.md`, kriterler `docs/ACCEPTANCE.md`.
Statü değişikliği kanıtıyla (commit, test, ölçüm) yazılır; en yeni girdi günlükte en üstte.

**Statüler:** Başlanmadı · Planlandı · Geliştiriliyor · Kodlandı · Otomatik testleri başarılı ·
Bağımsız denetim bekliyor · Gerçek ortam doğrulaması bekliyor · Tamamlandı · Engellendi

## İş paketleri

| Kimlik | İş paketi | Statü | Kanıt / not |
| --- | --- | --- | --- |
| E0.01 | Proje hafızası | Bağımsız denetim bekliyor | Bu dal: `claude/adim-0-proje-hafizasi`; kullanıcı onayı bekleniyor |
| E1.01 | Kapsamlı teknik denetim | Bağımsız denetim bekliyor | `docs/AUDIT-E1.md`; dal `claude/adim-1-denetim`; 30 bulgu (P0: 3, P1: 10). Dış denetim (2026-12-09) iki eksik buldu: inceleme kapsamı listesi yoktu → §1a eklendi; bağımsız smoke yoktu → CI 48344827437 geçti (§2a). Kapanış: kullanıcı onayı |
| E1.02 | Bağımlılık güvenliği | Başlanmadı | KI-001, KI-002 |
| E1.03 | Belge mahremiyeti | Başlanmadı | KI-003, KI-004. Kısmi önlem: kopya 2 MB'ı geçince uyarı (ab1791e) |
| E1.04 | Veri bütünlüğü ve yedekleme | Başlanmadı | Mevcut: günlük ve toplu işlem öncesi geri yükleme noktaları, belge kopyasından geri yükleme (smoke "geri yüklendi") |
| E1.05 | İSNAD doğruluğu | Başlanmadı | Taban: kaynakça 138/144, serbest künye 149/150 (TEST-REPORT) |
| E1.06 | Kararlı sürüm yönetimi | Başlanmadı | KI-008 |
| E1.07 | Kurulum güvenilirliği | Geliştiriliyor | Betikler ve kurulum sayfası: e5c9b77, 32742c7; Mac betiği taklit ev klasöründe denendi; Windows gerçek doğrulama bekliyor (KI-009) |
| E1.08 | Gerçek Word doğrulama programı | Başlanmadı | Kullanıcı katılımı gerekir; liste `docs/WORD-DENEME.md` §5 |
| E1.09 | SharedRuntime ve klavye kısayolları | Başlanmadı | E1.08'e bağlı |
| E1.10 | Arayüz güvenliği | Planlandı | KI-021, KI-025, KI-026; kriterler AC-E1.10 |
| E1.11 | Dönüştürme ve konum güvenliği | Planlandı | KI-024, KI-034, KI-035; kriterler AC-E1.11 |
| E2.01 | Benchmark altyapısı | Planlandı | Öne alındı (KI-006 P0); taban ölçüm AUDIT-E1 §2 |
| E2.02 | Gerçek Word'de ölçüm | Başlanmadı | |
| E2.03 | Hızlı atıf ekleme | Başlanmadı | |
| E2.04 | Artımlı güncelleme motoru | Başlanmadı | Bugün: okuma ve biçimleme tam, yazma artımlı (ARCHITECTURE) |
| E2.05 | Çalışma kipleri | Başlanmadı | |
| E2.06 | Arama ve önizleme ≈100 ms | Başlanmadı | Yerleşik aramada gecikmeli arama ve sınırlı eşzamanlılık: 2460949 |
| E2.07 | Zotero karşılaştırması | Başlanmadı | |
| E3.01–E3.07 | Masaüstü uygulaması | Başlanmadı | E1 ve E2 sonrası |
| E4.01–E4.06 | Akademik veri altyapısı | Başlanmadı | |
| E5.01–E5.07 | Özgün araştırma araçları | Başlanmadı | |
| E6.01–E6.06 | Akademik ekosistem | Başlanmadı | |
| K.01 | Kitap kataloğu | Geliştiriliyor | `docs/KATALOG-ILERLEME.md` |
| K.02 | Makale kataloğu | Geliştiriliyor | `docs/KATALOG-ILERLEME.md` |
| K.03–K.07 | Diğer katalog hatları | Başlanmadı | |

## Bugünkü özelliklerin taban durumu

Yol haritasından önce geliştirilmiş özellikler. "Otomatik testleri başarılı" taklit Word dahil
demektir; gerçek Word doğrulaması ayrıca yazılır.

| Alan | Statü | Kanıt |
| --- | --- | --- |
| Atıf ekleme/düzenleme, otomatik dipnot güncelleme, kaynakça, kısaltmalar, stil değiştirme | Gerçek ortam doğrulaması bekliyor | `npm run smoke`; kullanıcı gerçek Word'de temel atıf akışını kullandı, ayrıntılı kayıt yok |
| Kütüphane, düzenleyici, içe/dışa aktarma, çevrimiçi kütüphane eşitleme | Otomatik testleri başarılı | `npm test`, `npm run smoke` |
| Eski belge dönüştürme (el yazısı dipnot, kaynakça, metin içi, başka programın atıfları) | Gerçek ortam doğrulaması bekliyor | smoke; `docs/WORD-DENEME.md` §5 |
| Fotoğraftan/PDF'ten kaynak ekleme | Gerçek ortam doğrulaması bekliyor | smoke 9b2 |
| Yerleşik katalog araması (DİA, kitap, makale) | Otomatik testleri başarılı | smoke |
| Vefeyât (Künye'ye gömülü) | Gerçek ortam doğrulaması bekliyor | `docs/VEFEYAT-ESITLIK.md`, `npm run smoke:vefeyat` |
| Tek şerit, sağ tık menüsü | Gerçek ortam doğrulaması bekliyor | `test/ribbon.test.ts`; kullanıcı ekran görüntüleriyle kısmen doğrulandı |
| Kurulum betikleri, şerit parmak izi uyarısı | Gerçek ortam doğrulaması bekliyor | smoke (parmak izi), KI-009 |

## Günlük

### 2026-12-09 — E1.01 dış denetim düzeltmeleri

- Rapora modül/dosya bazında inceleme kapsamı (§1a) eklendi; incelenmeyen modüller açıkça yazıldı.
- `test.yml`'e taklit Word smoke işi eklendi (KI-033 bu dalda karşılandı; `main`'e birleşince kapanır). İlk bağımsız çalıştırma geçti.
- Yol haritasındaki "tamamlandı" ifadesi düzeltildi.
- E1 evresi ayrıca açık: P0/P1 kayıtları giderilmeden kapanmaz (AC-E1.01-4).

### 2026-12-09 — Adım 1 (E1.01 denetimi)

- Denetlenen kod: 32742c7. Rapor: `docs/AUDIT-E1.md` (bulgular F-01…F-30, envanter, risk, gerçek Word listesi, iş sırası).
- Doğrulanan ağır bulgular: not temizleyicisi aşılıyor (KI-021, Chromium'da); kütüphane her belgeye yazılıp belgeler arasında yayılıyor (KI-003, KI-022); güncelleme maliyeti karesel (KI-006, ölçüldü); dipnot çevirisi yanlış dipnota yazabilir (KI-024).
- Yeni iş paketleri: E1.10, E1.11. E2.01 öne alındı. KNOWN-ISSUES P0–P3 ölçeğine geçti.

### 2026-12-09 — Adım 0

- Proje hafızası dosyaları oluşturuldu (CLAUDE.md, AGENTS.md, CHANGELOG.md, docs/ROADMAP,
  ARCHITECTURE, ACCEPTANCE, PROGRESS, BENCHMARKS, TEST-REPORT, KNOWN-ISSUES).
- Kural değişikliği: `main`'e gönderim artık kullanıcı onayına bağlı; iş dallarda.
- Taban test sonuçları TEST-REPORT'ta; bilinen sorunlar KI-001…KI-020.
