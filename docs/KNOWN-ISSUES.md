# Bilinen sorunlar

Her sorunun kalıcı kimliği, önem derecesi, bağlı iş paketi ve kanıtı vardır. Giderilen sorun
silinmez: statüsü "Giderildi" olur, giderildiği commit yazılır. Ayrıntılar (yeniden üretme,
sonuç, çözüm önerisi) için "F-" numarasıyla `docs/AUDIT-E1.md`.

Önem: **P0** kritik güvenlik, veri kaybı ya da temel işlev bozukluğu · **P1** yüksek önemli
akademik doğruluk, güvenilirlik ya da performans sorunu · **P2** orta · **P3** düşük.

| Kimlik | Önem | Etiket | Sorun | Kanıt | Denetim | İş paketi | Statü |
| --- | --- | --- | --- | --- | --- | --- | --- |
| KI-001 | P1 | güvenlik | `@xmldom/xmldom` 0.8.10'da yüksek önemli uyarılar (serileştirmede XML enjeksiyonu, özyineleme DoS); RDF içe/dışa aktarmada kullanılıyor | `npm audit --omit=dev` | F-07 | E1.02 | Giderildi (main b3a8e98) (b3f394b: xmldom 0.8.15; XXE/milyar kahkaha testi) |
| KI-002 | P2 | güvenlik | `fflate` 0.8.2: bozuk ZIP64'te `unzipSync` sonsuz döngü (`.docx` okuma) | `npm audit --omit=dev` | F-07 | E1.02 | Giderildi (main b3a8e98) (b3f394b: fflate 0.8.4; ZIP boyut sınırları) |
| KI-003 | P0 | mahremiyet | Pencere açılan her belgeye, değişiklik olmasa da, bütün kütüphane (kullanılmayan kaynaklar, notlar, koleksiyonlar) yazılır | `src/addin/pane/core.ts` `loadLibrary`→`scheduleCopy`; `src/core/librarycopy.ts` | F-02 | E1.03 | Giderildi (main b3a8e98) (2ba8aaf: belgede yalnız atıf yapılan kaynakların künyesi; tam yedek isteğe bağlı, varsayılan kapalı). Gerçek Word bekliyor |
| KI-004 | P1 | mahremiyet | Kopyayı kapatmak var olan kopyayı silmez; "Düz Metne Çevir" (`unlinkAll`) kütüphane kopyasını ve belge ayarındaki atıf durumunu kaldırmaz | `src/addin/word.ts` `unlinkAll`; `document.ts:480` | F-08 | E1.03 | Giderildi (main b3a8e98) (2ba8aaf: kopya kapatılınca silinir; teslim temizliği ayarları ve yedeği kaldırır, kapsamı gösterir). Gerçek Word bekliyor |
| KI-005 | P1 | doğrulama | Pek çok işlem yalnız taklit Word'de denendi | `docs/WORD-DENEME.md` §5, `docs/AUDIT-E1.md` §6 | F-13 | E1.08 | Açık |
| KI-006 | P0 | performans | Her güncellemede bütün atıflar citeproc ile yeniden biçimlenir; maliyet karesel: 1.000 atıf 1,3 sn, 5.000 atıf 17 sn, 10.000 atıf 67–77 sn (yalnız Künye, Word hariç). Hedef ölçek (5.000–20.000) karşılanamıyor | `docs/AUDIT-E1.md` §2 ölçüm | F-03 | E2.03, E2.04 | Açık |
| KI-007 | P2 | performans | Belge durumu tek JSON: 10.000 atıfta 2,06 MB, her kayıtta bütünüyle yazılır | ölçüm | F-23 | E2.04 | Açık |
| KI-008 | P1 | dağıtım | Kararlı/deneme kanalı yok; `main`'e her gönderim bütün kullanıcılara yayımlanır; sürüm etiketi ve notu yok | `.github/workflows/pages.yml` | F-10 | E1.06 | Açık |
| KI-009 | P2 | dağıtım | Kurulum betikleri imzasız, bütünlük denetimsiz; Windows betiği gerçek makinede denenmedi; `.cmd` Akıllı Uygulama Denetimi'ne takılmıştı (kaldırıldı) | `install/kur.ps1`; kullanıcı 2026-12-08 | F-22 | E1.07 | Kısmen (0c09f4c: betikler manifest adresini denetler; Windows indirilen dosyayı denetimden sonra yerine koyar). İmza yok; Windows gerçek makinede denenmedi |
| KI-010 | P2 | İSNAD | Kılavuz kaynakça örneklerinden 138/144 birebir; farklar: "vd.", tarihte ay, makale içi neşirde "nşr." yeri, mevzuat, TV yayını | `bibliography-report.txt` | — | E1.05 | Açık |
| KI-011 | P2 | İSNAD | Serbest künyede cilt 28/32, sayı 16/19, yazar 113/115 | `freetext-report.txt` | — | E1.05 | Açık |
| KI-012 | P1 | İSNAD, ad | Dipnot biçimindeki nesepli klasik adlar yanlış okunuyor: "Ebü'l-Hüseyn Müslim b. el-Haccâc, …" → soyadı "Haccâc", ad "Ebü'l-Hüseyn Müslim b. el-" | `parseReference` denemesi 2026-12-09 | F-09 | E1.05 | Açık (doğrulandı) |
| KI-013 | P3 | belge | Kitap sayısı belgelerde tutarsız (README 174.880, derleme 208.941) | README, derleme | F-28 | K.01 | Açık |
| KI-014 | P2 | katalog | Katalog kayıtlarında son doğrulama tarihi ve kullanıcının hata bildirme yolu yok; tahkik/neşir ayrımı eser düzeyinde yok | `src/core/builtin.ts` | — | E4.01, E4.05 | Açık |
| KI-015 | P2 | katalog | Yerleşik veri ≈459 MB, 27.175 dosya (Pages 1 GB sınırı); `dia.json` 4,6 MB ilk aramada bütünüyle iner; boyut CI'da raporlanmıyor | `dist/addin/data` | F-19 | K.01 | Açık |
| KI-016 | P2 | kullanım | Klavye kısayolları ve paylaşılan çalışma zamanı yok; pencere kapalıyken otomatik güncelleme çalışmaz | WORD-DENEME | — | E1.09 | Açık |
| KI-017 | P3 | şerit | Şerit genişliği bütçeye yakın; farklı ekran genişliklerinde ölçülmedi | `scripts/ribbon-fit.mjs` | — | E1.08 | Açık |
| KI-018 | P3 | test | Vefeyât tek başına smoke'ta kararsız bir denetim | oturum kayıtları | F-27 | E1.01 | Açık |
| KI-019 | P3 | uyumluluk | Word 2016/2019 (IE motoru, WordApi 1.5 yok) davranışı denenmedi | WORD-DENEME | — | E1.08 | Açık |
| KI-020 | P3 | arayüz | Arayüz yalnız Türkçe; dil katmanı yok | `taskpane.html` | F-30 | E6.06 | Açık |
| KI-021 | P0 | güvenlik | Not temizleyicisi üç kat iç içe izinsiz etiketle aşılıyor; `<img onerror>` pencerede çalışıyor (Chromium'da doğrulandı). Not kaynağı: içe aktarma, eşitleme, belgedeki kopya | `src/addin/pane/richnote.ts` `cleanNoteHtml` | F-01 | E1.10 | Giderildi (main b3a8e98) (5e997fd: temizleyici yeni ağaç kurar; 34 vektör Chromium'da) |
| KI-022 | P0 | mahremiyet, bütünlük | Başkasının belgesindeki kütüphane kopyası sessizce kendi kütüphanenize eklenir ve oradan açtığınız bütün belgelere yazılır | `mergeLibrary`, `restoreFromDocument` | F-02 | E1.03 | Giderildi (main b3a8e98) (2ba8aaf: yabancı yedek yalnız seçilen kayıtlarla, onayla eklenir) |
| KI-023 | P2 | bütünlük | IndexedDB okuma hatası yutulur, kütüphane boş görünür | `src/addin/store.ts` `all` | F-14 | E1.04 | Giderildi (main b3a8e98) (2ba8aaf, beec531: `StorageError`, hata görünür, yazım durur) |
| KI-024 | P1 | bütünlük | El yazısı dipnot çevirisi sıra numarasıyla yazar; tarama ile çevirme arasında dipnot eklenir/silinirse yanlış dipnotların üzerine yazılır | `handnotes.ts` `convert`, `word.ts` `replaceNotes` | F-04 | E1.11 | Giderildi (main b3a8e98) (4903722: metin ve Künye denetimi tutmayan dipnota yazılmaz) |
| KI-025 | P1 | güvenlik | Bağlantılarda adres şeması süzülmüyor (`javascript:`): düzenleyicide URL alanı ve ekler | `editor.ts` `links()`, ek listesi; `core.ts` `h()` | F-05 | E1.10 | Giderildi (main b3a8e98) (5e997fd: `safeUrl`) |
| KI-026 | P1 | güvenlik | Pencerelerde içerik güvenliği politikası (CSP) yok | `taskpane.html` (Künye, Vefeyât) | F-06 | E1.10 | Giderildi (main b3a8e98) (5e997fd: CSP iki pencerede ve Vefeyât'ta). Gerçek Word'de doğrulanmalı (AC-E1.10-4) |
| KI-029 | P1 | dağıtım | Haftalık Wikidata iş akışı ve katalog oturumu `main`'e otomatik gönderip yayımlıyor (onay kuralına aykırı) | `.github/workflows/wikidata.yml` | F-10 | E1.06 | Giderildi (main b3a8e98) (0c09f4c: haftalık iş akışı ayrı dal ve PR açar). Katalog oturumunun `main`'e gönderimi o oturumun talimatına bağlı |
| KI-030 | P1 | lisans | İSAM, DergiPark, TR Dizin ve DİA üstverisinin yeniden dağıtım izni belgelenmemiş; veri herkese açık yayımlanıyor | `docs/BIBLIYOGRAFIK-KATALOG.md` | F-11 | K.* (kullanıcı kararı) | Açık — ertelendi (kullanıcı 2026-12-09: şimdilik yayında kalsın, sonra karar verilecek); `docs/VERI-LISANSLARI.md` |
| KI-031 | P1 | performans | Bütün atıf metinleri tek `sync` ile okunur/yazılır; Word Online boyut sınırı ve masaüstünde donma ölçülmedi | `word.ts` `locate`, `refreshDocument` | F-12 | E2.02 | Doğrulanacak |
| KI-032 | P2 | bütünlük | Kalıcı silinen kayıt ve koleksiyonlar eski belge kopyasından geri gelir (silme izi yok) | `mergeLibrary` | F-15 | E1.03, E1.04 | Giderildi (main b3a8e98) (2ba8aaf: silme izi `tombstones`) |
| KI-033 | P1 | test | Taklit Word smoke testleri CI'da çalışmıyor | `.github/workflows/test.yml` | F-13 | E1.06 | Giderildi (be45df2; `main`'e b3a8e98 ile birleşti, CI 48370665073) |
| KI-034 | P2 | Word | Metin kutusu/üstbilgi içindeki atıflar okunmaz; dipnot eklenemeyen yerde atıf metin kutusuna yazılıp hiç güncellenmez | `word.ts` `insertCitation`, `locate` | F-16 | E1.11 | Giderildi (main b3a8e98) (4903722: izlenemeyen yere atıf eklenmez, kullanıcı uyarılır). Var olan metin kutusu atıfları hâlâ okunmaz |
| KI-035 | P2 | Word, İSNAD | Dipnot, sonnot ve gövde atıfları ayrı gruplar hâlinde sıralanır; karışık belgede "ilk atıf" belge sırasından farklı olabilir | `word.ts` `locate` | F-17 | E1.11 | Kısmen (4903722: karışık yerleşimde uyarı). Belge sırasıyla birleşik sıralama yok |
| KI-036 | P3 | test | `npm run report:isnad` iki raporda `REPORT` değişkeni olmadan düşüyor | `test/report.bibliography.ts:44`, `test/report.othertypes.ts:41` | F-26 | E1.05 | Giderildi (main b3a8e98) (b3f394b) |
| KI-037 | P2 | İSNAD | Kısa hadis atfı ("Buhârî, "Îmân", 2.") serbest künye ayrıştırıcısında makale olarak okunuyor | `parseReference` denemesi | F-18 | E1.05 | Açık |
| KI-038 | P2 | güvenlik | Geliştirme bağımlılıklarında 2 kritik, 2 yüksek uyarı (vitest zinciri, esbuild) | `npm audit` | F-20 | E1.02 | Giderildi (main b3a8e98) (b3f394b: vitest 4.1.12, esbuild 0.28.2; `npm audit` 0) |
| KI-039 | P2 | mahremiyet | Gizlilik politikası yok; pencere çok sayıda üçüncü taraf servise sorgu gönderiyor | kod taraması | F-21 | E1.07 | Kısmen (5e997fd: CSP `connect-src` ağ erişimini listelenen servislerle sınırlar; kayıt `docs/VERI-LISANSLARI.md`). Gizlilik politikası metni yok |
| KI-040 | P3 | kullanım | Vefeyât sekmesi açıkken Künye'nin otomatik güncellemesi durur (arayüzde belirtilmiyor) | `document.ts` `tick` | F-24 | E2.05 | Açık |
| KI-041 | P3 | güvenlik | Çevrimiçi kütüphane API anahtarı IndexedDB'de düz metin | `io.ts` | F-25 | E1.10 | Kısmen (beec531: AES-GCM ile mühürlü, anahtar dışa aktarılamaz). Aynı tarayıcı profilinde çalışan kod okuyabilir; tam koruma değil |
| KI-042 | P3 | mahremiyet | Wikidata canlı aramasına yazılan şahıs adları gidiyor; arayüzde belirtilmiyor | `vefeyat/src` | F-29 | E1.07 | Açık |
| KI-043 | P2 | bütünlük | Tam yedek ek dosyalarını (PDF vb.) içermez; yalnız künye, not ve ayarlar | `io.ts` tam yedek | — | E1.04 | Açık |
| KI-044 | P2 | doğrulama | IndexedDB şema geçişi, mühürlü anahtar ve CSP yalnız Chromium'da denendi; WebView2, WKWebView ve Word Online'da denenmedi | smoke | — | E1.08 | Doğrulanacak |

KI-027 ve KI-028 boş bırakıldı; kimlikler yeniden kullanılmaz.
