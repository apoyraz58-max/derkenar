# ADR-0007 — Word öncelikli ürün stratejisi; masaüstü askıda

- **Statü:** Kabul edildi (kullanıcı kararı, 2026-12-16)
- **İlgili kayıtlar:** ADR-0001 (ortak çekirdek) geçerli kalır. ADR-0002…0005 (masaüstü kabuğu,
  SQLite, eşitleme, yerel iletişim) geçerli ama askıdadır: kararlar silinmez, uygulanmaz.
  ADR-0006 (şahıs ve eser otoritesi) Word içinde sürer.

## Bağlam

Adım 7–11 arasında Künye Masaüstü (Electron, SQLite, PDF araştırma merkezi, Connector, Atlas)
geliştirildi. Kullanıcının günlük işi ise Word'de büyük tezlerdir (örnek: 571 sayfa, 463.777
sözcük). Masaüstü işleri sürerken Word'deki temel akışlar (Vefeyât seçim okuma, atıf yaşam
döngüsü) gerçek Word'de sorun çıkardı ve kararlı sürümlerin çoğu gerçek Word'de doğrulanmadan
yayımlandı (`docs/GERCEK-WORD-KONTROL.md`'de doldurulmuş satır yok).

## Karar

1. Aktif hedef, Microsoft Word için ilahiyat, İslâm araştırmaları ve beşerî bilimlere yönelik
   bir akademik yazım ve araştırma eklentisidir. Bütün temel özellikler masaüstü uygulaması
   kurulmadan çalışır.
2. Masaüstü geliştirmesi (E3.*, E5.09 ve masaüstüne bağlı kısımları) **askıya alınır**. Kod,
   prototip, test, iş akışı ve belge silinmez; masaüstü CI'ı (`masaustu-uygulama.yml`) kendi
   tetikleyicileriyle durur, yeni masaüstü sürümü yayımlanmaz.
3. Yeni iş paketleri W1–W6 evrelerinde, kalıcı `W<evre>.<sıra>` kimlikleriyle yürür
   (`docs/ROADMAP.md`). Eski E/K kimlikleri ve geçmiş kayıtları korunur; eşleme yol haritasındadır.
4. Masaüstünde yazılmış platformdan bağımsız kod (`src/core/**`) Word'de yeniden kullanılır;
   Node'a bağlı kod (SQLite, `node:fs`, yerel API) Word'e taşınmaz. Değerlendirme:
   `docs/WORD-YENIDEN-KULLANIM.md`.
5. Word'de kalıcı veri IndexedDB'de (`derkenar` ve kanal veritabanları) ve belgenin kendi
   ayarlarında kalır. Yeni veri türleri (fiş, pasaj) için şema değişikliği ayrı karar ister.

## Sonuçlar

- Evre geçişi: Evre 1 (W1) zorunlu kabul kriterleri karşılanmadan, W1'e bağlı açık P0/P1 sorun
  varken ve gerekli gerçek Word testleri yapılmadan sonraki evre tamamlanmış sayılmaz.
- Masaüstüne bağlı bilinen sorunlar (KI-066, KI-069…076, KI-091, KI-107, KI-117, KI-118 vb.)
  askıdadır; Word evrelerinin kapısını etkilemez (`docs/KNOWN-ISSUES.md` "Masaüstü askısı").
- Masaüstü yeniden başlatılırsa bu kayıt yeni bir ADR ile değiştirilir; askıdaki iş paketleri
  kaldıkları statüden devam eder.
- Risk: Word içindeki depolama (IndexedDB, belge ayarı) masaüstü SQLite'ın sağladığı ölçeği
  vermez. Büyük veri gerektiren modüller (Fiş, Pasaj, Şâmile, Radar) iş başında bellek ve
  depolama ölçümüyle tasarlanır.
