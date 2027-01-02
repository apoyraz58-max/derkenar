# İlerleme

İş paketlerinin güncel statüsü. Tanımlar `docs/ROADMAP.md`, kriterler `docs/ACCEPTANCE.md`.
Statü değişikliği kanıtıyla (commit, test, ölçüm) yazılır; en yeni girdi günlükte en üstte.

**Statüler:** Başlanmadı · Planlandı · Geliştiriliyor · Kodlandı · Otomatik testleri başarılı ·
Bağımsız denetim bekliyor · Gerçek ortam doğrulaması bekliyor · Tamamlandı · Engellendi ·
Askıya alındı (son statü notta korunur; tamamlanmış sayılmaz)

**Strateji (2026-12-16, ADR-0007):** Word öncelikli. Aktif iş paketleri W1–W6 (aşağıda ilk
tablo); eski E ve K satırları ikinci tabloda kimlik ve kanıtlarıyla korunur. Eski → yeni eşleme
`docs/ROADMAP.md` "Eski kimliklerin eşlemesi".

## Word iş paketleri (W1–W6)

| Kimlik | İş paketi | Statü | Kanıt / not |
| --- | --- | --- | --- |
| W1.01 | Gerçek Word doğrulama turu | Planlandı | E1.08'den devralındı. `docs/GERCEK-WORD-KONTROL.md`'de kayıtlı gerçek sonuç olan satır yok. Kullanıcı katılımı gerekir. Kriterler AC-W1.01 |
| W1.02 | Gerçek Word performansı (700/1.000/1.500 sayfa) | Gerçek ortam doğrulaması bekliyor | E2.02, E2.07: araç ve paket hazır (`npm run paket:gercek-word`), Windows'ta hiç çalıştırılmadı (KI-063). Evre 1 (2026-12-17): kaynakça yoksa hesaplanmaz, İSNAD'da tek dipnot numarası, atıf yazma tek Word gidiş-dönüşü; taklit Word s700'de yazmaya dönüş 14–34 ms, güncelleme bitişi 178–215 ms; pakete K13/K14 (ilk atıf, aynı müellifin başka eseri). KI-006 kısmen, gerçek Word ölçümü yok |
| W1.03 | Büyük belgede pencere tepkisi ve ≈100 ms önizleme | Geliştiriliyor | E2.06: önizleme çekirdekte 2,2 ms, taklit Word s700'de 5–26 ms; atıf işlemlerinde en uzun görev ≈200 ms; Kaynakça dilimli, en uzun görev 156 ms (önce 913); açılışta ≈580–660 ms'lik görevler kalır (KI-051); arama tarafı KI-055 |
| W1.04 | Atıf biçimi doğruluğu | Otomatik testleri başarılı | E1.05'in kanıtları. Evre 1: metin içi 260/325 (KI-046 giderildi); serbest künye müellif tam adla 109/112, cilt 28/28 (metinde basılmayanlar ayrı), sayı 16/19; tek numara cilt/sayı tahmin edilmez (KI-011), "vd." KI-146; metin içi gerekçe kaydı eksik (KI-045) |
| W1.05 | Atıf yaşam döngüsü ve belge bütünlüğü | Gerçek ortam doğrulaması bekliyor | AC-ATIF-1…22, AC-SOZ-1…8 taklit Word'de (Beta 3.4–3.11); KI-141…145 gerçek Word bekliyor |
| W1.06 | Vefeyât'ın Word güvenilirliği | Gerçek ortam doğrulaması bekliyor | KI-124…126, 131 giderildi (taklit Word); kullanıcı Beta 3.3'te seçim akışının düzeldiğini bildirdi. KI-128 kısmen, KI-130, KI-134 açık |
| W1.07 | Office.js destek matrisi | Planlandı | Yeni. KI-019, KI-049, KI-127 bu pakette |
| W1.08 | Güvenlik, mahremiyet, veri bütünlüğü kapanışı | Gerçek ortam doğrulaması bekliyor | E1.03, E1.04, E1.10, E1.11 kanıtları. Evre 1: zararlı kaynakça testi (`test/zararli-veri.test.ts`), Word'e denetim karakteri gitmez, uzun alan sınırı; gerçek Word kontrol listesine G1–G9 ve pakete `guvenlik/` dosyaları. CSP ve IndexedDB WebView2/WKWebView'de denenmedi |
| W1.09 | Yayın ve kurulum güvenilirliği | Geliştiriliyor | E1.06, E1.07: iki kanal Pages'te çalışıyor (kararlı `v0.5.0-beta.3.11`); kurulum betikleri Windows/Mac'te sistemli denenmedi (KI-009). Etiket disiplini kuralı yazılacak |
| W1.10 | Tezi başka programdan taşıma | Otomatik testleri başarılı | 2026-12-22: AC-W1.10-1…6 taklit Word’de; `src/core/foreigncopy.ts`, `src/addin/pane/foreign.ts`, `test/teztasima.test.ts`, `scripts/tez-tasima-smoke.mjs`. 700 dipnotluk sentetik `.docx` dönüştürülüp LibreOffice’te açıldı: 700 dipnotun metni aynı, kaynakça 135/135 eser. Gerçek Word’de ve gerçek tezde denenmedi. KI-173 |
| W2.01 | Künye Komut | Otomatik testleri başarılı | Evre 2 (2026-12-17, f82d8ab, d749218): pencere Ctrl+K/⌨, önekler, önizleme, son/favori komut, Arapça ve çift harf toleransı; `test/komut.test.ts`, smoke "Evre 2". Kendi Word kısayolu yok (KI-150); kısayol manifestinde Atıf kısayolu iki kez. Gerçek Word'de denenmedi (`docs/EVRE-2-WORD-DENEME.md` K1–K11) |
| W2.02 | Dipnot hafızası | Otomatik testleri başarılı | Evre 2: hafıza (bu bilgisayarda, 500 eser), yalnız sayfa ile son eser, önceki cilt yalnız ayrı satırda, sepette son atıf düğmeleri, önceki dipnot, eser kısayolu, belge favorileri; `test/hafiza.test.ts`, smoke. KI-151, KI-157. Gerçek Word'de denenmedi (H1–H5) |
| W2.03 | Atıf pusulası | Otomatik testleri başarılı | Evre 2: eser kullanım haritası pusulaya genişletildi (toplam, cilt, yer, tekrar, ilk/son, bölüm); eldeki atıf sırasından kurulur; `test/pusula.test.ts`, smoke. KI-152, KI-153. Gerçek Word'de denenmedi (P1–P5) |
| W2.04 | Akıllı iç atıflar | Otomatik testleri başarılı | Evre 2: REF/PAGEREF/NOTEREF alanları, gizli yer imleri, güncelle ve doğrula, elle yazılmış gönderme taraması; `test/icatif.test.ts`, smoke (taklit Word modeli). KI-156 (P1: gerçek Word doğrulaması şart). Gerçek Word'de denenmedi (I1–I8) |
| W2.05 | Kaynaklandırma görevleri | Otomatik testleri başarılı | Evre 2: sekiz tür, öncelik, gizli yer imiyle bağ, süzgeç, Git/doğrula, teslim raporu; belge ayarında; `test/gorev.test.ts`, smoke. KI-155. Gerçek Word'de denenmedi (G1–G9) |
| W2.06 | Hızlı atıf (kütüphaneye eklemeden) | Otomatik testleri başarılı | 2026-12-22: AC-W2.06-1…7, 9…12 taklit Word'de; `src/core/hizliatif.ts`, `src/addin/pane/hizliatif.ts`, `test/hizliatif.test.ts`, `scripts/hizliatif-smoke.mjs`; ölçüm `docs/BENCHMARKS.md`. KI-172, KI-150. Gerçek Word'de denenmedi (K12–K17) |
| W3.01 | Katalog kökeni ve hata bildirimi | Kısmen tamamlandı | 2026-12-19 (kullanıcı onayıyla): parça düzeni küçültüldü, sorgu başına ortanca 1.189 → 354 KB gzip, sonuçlar aynı (`docs/BENCHMARKS.md`). İhtilaflı baskılar yayımlandı (260073f, 3.272 kayıt) ve 2026-12-20'de taklit Word'de gerçek kayıtla denendi (KI-161 giderildi; veri niteliği KI-168). Gerçek ağ ölçümü yok. E4.01; KI-030 (lisans) beta'yı engeller |
| W3.02 | Üç katmanlı arama | Otomatik testleri başarılı | 2026-12-19: atıf arama kutusunda kütüphane, yerleşik katalog ve (istenince) Crossref + K10plus; belirleyici süzgeç, mükerrer ayıklama, tek tıkla ekleme. `src/core/haricarama.ts`, `test/haricarama.test.ts`, smoke; gerçek servislerle ölçüm (ortanca 1,65 sn). Türkçe dizinler (TR Dizin, DergiPark, İSAM) yok (KI-163). Gerçek Word'de denenmedi. E4.02 |
| W3.03 | Vefeyât şahıs otoritesi Word'de | Otomatik testleri başarılı | 2026-12-19: şahıs kartında kaynaklı ilmî ilişkiler (hoca-talebe, icâzet, reddiye, şerh …) ve her fişte kronoloji hükmü (imkânsız olan reddedilir), karşı taraf yalnız katalogdan ve aynı adlılar ayrı; başlıkta doğum/ölüm ve "ihtilaflı". Meta deposunda `otorite:iliskiler` (şema değişmedi), yedekte. `src/core/otorite/iliski-kayit.ts`, `test/otorite/iliski-kayit.test.ts`, Vefeyât smoke; ölçüm `scripts/bench-iliskiler.mjs`. Önceki kanıtlar: E4.04, E4.07, E4.08 (Şahıslarım, şahıs kartı, alfabeler arası arama, bağlamsal teşhis açıklaması, dış kimlik bağlantıları). Masaüstü Atlas eşitlemesi yok (KI-166). Gerçek Word'de denenmedi |
| W3.04 | Künye ID Word yüzeyi | Otomatik testleri başarılı | 2026-12-19: baskı katmanı Word'de, otomatik testleri başarılı: atıf aramasında "Baskılar" (kütüphane + katalog, doğrulanmışlık, tahkik/tercüme, baskı kimliği), belgeye özgü baskı tercihi, sepette tercih dışı baskı uyarısı, Denetim'de karışık baskı. `src/core/baskilar.ts`, `test/baskilar.test.ts`, smoke. 2026-12-19 (ikinci): eser kimliği (KE), kaynaklı eser ilişkileri (şerh, hâşiye, ihtisar, reddiye, tercüme …) ve ihtilaflı nispet "Baskılar" panelinde; meta deposunda (kullanıcı kararı), `src/core/otorite/eser-kayit.ts`, `test/otorite/eser-kayit.test.ts`, smoke (AC-W3.04-8). 2026-12-20: versiyon (KV, türetilmiş), yazma nüsha (KN) ve pasaj (KS) fişleri; pasaj sepete cilt/sayfasıyla (AC-W3.04-13), `src/core/otorite/nusha-pasaj.ts`, `test/otorite/nusha-pasaj.test.ts`, smoke. Kalan: telif kronolojisi, nispetin KP'ye bağlanması, nüsha atıfı (AC-W3.04-14; KI-164, KI-167, KI-169). Gerçek Word'de denenmedi. E4.05, E4.06 |
| W3.05 | Istılah: terim ve transkripsiyon denetimi | Otomatik testleri başarılı | 2026-12-19: sözlük yerleşik DİA verisinden (DİA'nın terim/ilim dediği 1.649 madde, kimlik DİA madde no.), Denetim → Terimler: karışık yazım, eş yazımlı kavramlar ayrı, belge sözlüğü, yer gösterme, sözlük araması. `test/istilah.test.ts`, smoke. Eksikler giderildi: ikinci ölçüt (1.713 terim, Hads), ses düşmesi, atıf/kaynakça sayılmaz, önizlemeli toplu değiştirme, 653 terimde Wikidata Arapça/İngilizce adı (EI3 değil, KI-162). 2026-12-23: DİA yazımına uymayanların tek listede değiştirilmesi, sağ tık, tamlama ve şedde tanıma, belge içi tutarsızlık, kavram dizini (`src/core/kavramdizini.ts`, `src/addin/kavram-word.ts`, `test/kavramdizini.test.ts`; AC-W3.05-14…20, KI-179, KI-180). Gerçek Word'de denenmedi |
| W3.06 | Kaynak doğrulama | Otomatik testleri başarılı | 2026-12-18: çekirdek `src/core/dogrulama.ts` (altı sonuç, alan bazında karşılaştırma, baskı ayrımı), kayıt düzenleyicide ve Denetim'de; `test/dogrulama.test.ts`, smoke. Haricî kaynak ve ölçüm yok (KI-158, KI-159). Gerçek Word'de denenmedi |
| W3.07 | Kitap adları denetimi | Otomatik testleri başarılı | 2026-12-27: `src/core/eseradi.ts`, `src/addin/pane/eseradi.ts`, `test/eseradi.test.ts`, smoke. DİA 844 madde + kısa tanımlarda 285 eser, katalog 11.361 eser; 13.968 ayrı ad. KI-184. Gerçek Word'de denenmedi |
| W4.01–W4.05 | Fiş, Pasaj, Şâmile, Meclis, Radar | Başlanmadı | Meclis ve Radar kapsamı kullanıcıyla kesinleşecek |
| W5.01–W5.05 | Köprü, Tahkik, baskı eşleştirme, nakil zinciri, Mizan | Başlanmadı | E5.07 çekirdeği var (W5.04). Köprü ve Mizan kapsamı kullanıcıyla kesinleşecek |
| W6.02 | Dergi profilleri | Otomatik testleri başarılı | 2026-12-22 (kullanıcı isteğiyle öne alındı): Belge → Dergi şablonuna uydur; beş dergi, fark listesi, seçilenleri uygulama, uzunluk ve bölüm denetimi. `src/core/dergiler.ts`, `src/core/dergiprofil.ts`, `src/addin/dergi-word.ts`, `test/dergiprofil.test.ts`, `scripts/dergi-smoke.mjs`. Aynı gün kullanıcının ilk denemesi: ana metin değişti, dipnotlar değişmedi; dipnotlar tek tek uyduruluyor ve giriş sayfası ekleniyor (`src/core/dergigiris.ts`, `test/dergigiris.test.ts`). Bu ikisi gerçek Word'de denenmedi (KI-174). 2026-12-23: ESCI (`src/core/dergi-esci.ts`) ve TR Dizin (`src/core/dergi-trdizin.ts`, 58 dergi) ilahiyat dergileri, üst yazılar, yanlış derginin girişini kaldırma. Eksik: KI-175, KI-176. 23 Aralık: kullanıcı Usul'de şablona tam uymadığını bildirdi (dar kâğıt, Arapça öz); makale artık derginin kendi .docx şablonuna yerleştiriliyor (`src/addin/dergisablon.ts`, `test/dergisablon.test.ts`), gerçek Word'de bekliyor. 52 derginin şablonu yerleşik (`data/dergi-sablon/`, kullanıcı kararı), KI-178. |
| W6.01, W6.03–W6.06 | Editör, kaynakça çapraz denetimi, revizyon raporu, teslim sihirbazı, beta | Başlanmadı | W6.03/W6.05 temeli: belge denetimi, teslim temizliği |

## Önceki iş paketleri (E0–E6, K)

| Kimlik | İş paketi | Statü | Kanıt / not |
| --- | --- | --- | --- |
| E0.01 | Proje hafızası | Bağımsız denetim bekliyor | Bu dal: `claude/adim-0-proje-hafizasi`; kullanıcı onayı bekleniyor |
| E1.01 | Kapsamlı teknik denetim | Tamamlandı | `docs/AUDIT-E1.md`; dal `claude/adim-1-denetim`; 30 bulgu (P0: 3, P1: 10). Dış denetimin iki eksiği giderildi (§1a, CI 48344827437). Kullanıcı Adım 2'yi başlattı (2026-12-09) |
| E1.02 | Bağımlılık güvenliği | Bağımsız denetim bekliyor | b3f394b: xmldom 0.8.15, fflate 0.8.4, vitest 4.1.12, esbuild 0.28.2; `npm audit` 0 uyarı; CI ve yayında `npm audit --audit-level=high`. AC-E1.02-1/2 karşılandı |
| E1.03 | Belge mahremiyeti | Gerçek ortam doğrulaması bekliyor | 2ba8aaf: belgede kişisel veri yok, tam yedek isteğe bağlı, yabancı yedek onaysız eklenmez, silme izi, teslim temizliği kapsamı. AC-E1.03-1…7 taklit Word'de; CustomXML silme ve ayar silme gerçek Word'de denenmedi |
| E1.04 | Veri bütünlüğü ve yedekleme | Gerçek ortam doğrulaması bekliyor | beec531: depo hatası görünür, şema geçişi öncesi kopya ve geri dönüş, bölünemez yazım, tam yedek, bozuk yedek reddi, eşitleme çakışması kullanıcıya sorulur, anahtar mühürlü. Chromium IndexedDB'de smoke; WebView2/WKWebView'de denenmedi |
| E1.05 | İSNAD doğruluğu | Otomatik testleri başarılı | 974b91d, bea9f45: dipnotlu kılavuzla 414 karşılaştırma, 94 farkın hepsi gerekçeli (gerekçesiz 0); kaynakça 138/144 (6 fark incelendi); metin içi 257/324, 67 fark sınıflandırıldı ama gerekçe kaydına bağlanmadı (KI-045); serbest künye yazar 114/115, cilt 28/32, sayı 16/19 (AC-E1.05-2 eşiği karşılanmadı, KI-011); `test/isnad-checklist.test.ts` 20 test. Gerçek Word'de denenmedi |
| E1.06 | Kararlı sürüm yönetimi | Kodlandı | 5b12967: kök kararlı (release.json etiketi), deneme/ main, ayrı eklenti ve kütüphane, veri paylaşımı, boyut denetimi; `docs/SURUM.md`. Yerelde iki kanal derlendi; iş akışı Pages'te henüz çalışmadı, ilk etiket ve geri dönüş denemesi kullanıcı onayı bekliyor (KI-008) |
| E1.07 | Kurulum güvenilirliği | Geliştiriliyor | Betikler manifest adresini denetliyor; 5b12967: kanal başına ad, klasör, manifest dosyası, iki kanal yan yana. Windows ve Mac gerçek makinede denenmedi (KI-009) |
| E1.08 | Gerçek Word doğrulama programı | Planlandı | `docs/GERCEK-WORD-KONTROL.md`: platform başına tablo, zorunlu satırlar kararlı sürüm ölçütü; hiçbir satır henüz denenmedi. Kullanıcı katılımı gerekir |
| E1.09 | SharedRuntime ve klavye kısayolları | Başlanmadı | E1.08'e bağlı |
| E1.10 | Arayüz güvenliği | Gerçek ortam doğrulaması bekliyor | 5e997fd: not temizleyici yeniden yazıldı (34 XSS vektörü Chromium'da), tek URL süzgeci, CSP, ek dosyası açma. AC-E1.10-1…3 karşılandı; AC-E1.10-4 (CSP gerçek Word'de) bekliyor |
| E1.11 | Dönüştürme ve konum güvenliği | Gerçek ortam doğrulaması bekliyor | 4903722: dipnot çevirisi doğrular (AC-E1.11-1), izlenemeyen yere atıf yok (AC-E1.11-2), karışık yerde uyarı (AC-E1.11-3 kısmen: belge sırası hesaplanmıyor) |
| E2.01 | Benchmark altyapısı | Bağımsız denetim bekliyor | Dal `claude/adim-4-performans`: `bench/` (çekirdek, taklit Word, gerçek Word belgeleri), `src/addin/perf.ts` pencere kaydı, taban ölçüm `docs/BENCHMARKS.md`. AC-E2.01-1, 2, 5–9 karşılandı; AC-E2.01-3 mevcut eşik testleriyle (yeni eşik eklenmedi); AC-E2.01-4 kısmen: denetimdeki ölçüm başka üreticiyle yapılmıştı, aynı sayılar yeniden üretilmedi, aynı sonuç (karesele yakın büyüme) üretildi. Ölçülmeyen: taklit Word s1500 ve s1500-yogun (araç hazır) |
| E2.02 | Gerçek Word'de ölçüm | Gerçek ortam doğrulaması bekliyor | Adım 6 (dal `claude/adim-6-gercek-word`): kılavuz `docs/GERCEK-WORD-PERFORMANS.md`, paket `npm run paket:gercek-word` (işaretli deneme belgeleri, beklenen dipnot metinleri, Windows ölçüm aracı, formlar), özet `scripts/olcum-ozet.mjs`. AC-E2.02-2…4 hazır; AC-E2.02-1 ve -5 ölçüm bekliyor. Ölçüm aracı Windows'ta hiç çalıştırılmadı (KI-063). Gerçek Word'de ölçüm yok |
| E2.03 | Hızlı atıf ekleme | Gerçek ortam doğrulaması bekliyor | Dal `claude/adim-5-artimli-motor`: atıf önizleme metniyle hemen yazılır; sıcak motorda ardından artımlı güncelleme (çekirdek 5.000 atıf: 59 sn → 0,33 sn); motor soğukken geçici yazılır. AC-E2.03-2/3 karşılandı (çekirdek, taklit Word); AC-E2.03-1 gerçek Word bekliyor |
| E2.04 | Artımlı güncelleme motoru | Gerçek ortam doğrulaması bekliyor | f4bd179, 10b10ef: citeproc durumu tutulur, yalnız değişen verilir; tam çalışmaya dönüş `needsFull`; dilimli arka plan hesabı; kaynakça önbelleği. `test/incremental.test.ts` 23 test (artımlı = tam). AC-E2.04-2…5 karşılandı; AC-E2.04-1 (20.000 atıfta 1–2 sn, gerçek Word) ölçülmedi. Bilinçli sınırlar: KI-057, KI-058, KI-059 |
| E2.05 | Çalışma kipleri | Gerçek ortam doğrulaması bekliyor | c9c1219: Akıllı güncelleme, Hızlı yazım (bekleyenler belgede saklanır, bildirilir), Nihai denetim (fark sayısıyla). AC-E2.05-1…3 taklit Word smoke ile |
| E2.06 | Arama ve önizleme ≈100 ms | Geliştiriliyor | Önizleme ayrı motorda: 5.000 atıfta 645 ms → 2,2 ms (çekirdek; AC-E2.06-2). Arama tarafı değişmedi (KI-055); yerleşik aramada gecikmeli arama: 2460949 |
| E2.07 | Zotero karşılaştırması | Gerçek ortam doğrulaması bekliyor | Yöntem ve boş sonuç tabloları `docs/BENCHMARKS.md` "Gerçek Word"; aynı belge iki programa aynı içerikle verilir, ertelenmiş kipler ayrı tabloda. Ölçüm yok |
| E3.01 | Ortak çekirdek | Askıya alındı (son: Geliştiriliyor) | Adım 7 (dal `claude/adim-7-masaustu-mimari`): yeniden kullanım ölçümü (çekirdek %48,6, ihlal 0), sınır denetimi `test/core-boundary.test.ts`, prototip çekirdeği değiştirmeden kullanıyor (çıktı özeti üç ortamda aynı). AC-E3.01-1…4 karşılandı; -5 (Vefeyât mantık modüllerinin taşınması) onay bekliyor. ADR-0001 kabul edildi |
| E3.02 | Fizibilite: kabuk, SQLite, eşitleme, yerel iletişim | Askıya alındı (son: Gerçek ortam doğrulaması bekliyor) | Adım 7: `desktop/prototip/`, ADR-0002…0005 (kabul edildi 2026-12-10, kabuk Electron), `docs/MASAUSTU-MIMARI.md`. 42 prototip testi; Linux, Windows ve macOS kabuk ölçümleri (son ikisi GitHub sanal makinesinde); gerçek Chromium origin denemesi. AC-E3.02-3…7, -9 karşılandı; -1 kısmen (üç platform ölçüldü, kullanıcının bilgisayarında değil), -2 karşılandı (Electron onaylandı); -8 gerçek Word'de denenmedi (KI-066) |
| E3.03 | Yerel veri tabanı katmanı | Askıya alındı (son: Otomatik testleri başarılı) | Adım 8 (dal `claude/adim-8-kunye-desktop`): `desktop/veri/` üretim konumunda, şema 2 (liste dizinleri) ve v1'den geçiş (geçiş öncesi kopya); `test/prototip`, `test/masaustu`. Eklenti masaüstü olmadan çalışır |
| E3.04 | Künye Masaüstü | Askıya alındı (son: Gerçek ortam doğrulaması bekliyor) | Adım 8: `desktop/app` (Electron), `desktop/kutuphane`; `docs/RAPOR-ADIM-8.md`. AC-E3.04-1…8, -10, -11 otomatik testlerle (Linux kabı + CI); AC-E3.04-9 CI Windows sanal makinesinde 9/9, paketli uçtan uca 27/27 (çalıştırma 48652779141). Kullanıcının bilgisayarında denenmedi; imza yok (KI-073), macOS/Linux doğrulanmadı (KI-074) |
| E3.05 | Word ↔ Masaüstü eşitlemesi | Askıya alındı (son: Geliştiriliyor) | Dosya paketi yolu kodlandı ve testli (AC-E3.05-1…3; gerçek Word'de denenmedi). Canlı eşitleme (yerel API) KI-066 denemesini bekliyor (KI-076) |
| E3.06 | PDF araştırma merkezi | Askıya alındı (son: Gerçek ortam doğrulaması bekliyor) | Adım 9A (`main` c4ee02c; kapanış `docs/RAPOR-ADIM-9.md`, elle deneme `docs/ADIM-9-DENEME.md`): `desktop/app/src/arayuz/okuyucu.ts`, metin işçisi, `src/core/pagemap.ts`, OCR; `docs/RAPOR-ADIM-9A.md`. AC-E3.06-1…14 Linux kabında (uçtan uca 38/38). AC-E3.06-15 Windows CI 48905943128. Kullanıcının bilgisayarında gerçek taranmış kitaplarla denenmedi |
| E3.07 | Künye Connector (tarayıcı eklentisi) | Askıya alındı (son: Gerçek ortam doğrulaması bekliyor) | Adım 9B (`main` c4ee02c; kapanış `docs/RAPOR-ADIM-9.md`, elle deneme `docs/ADIM-9-DENEME.md`): `connector/`, `src/core/sayfa-kunye.ts`, `desktop/kutuphane/connector.ts`; `docs/RAPOR-ADIM-9B.md`. Birim testleri ve uçtan uca 25/25 (Linux, Playwright Chromium + Electron). Chrome/Edge kurulu sürümlerinde, Windows'ta ve Firefox'ta denenmedi (KI-091) |
| E4.01–E4.03 | Akademik veri altyapısı | Başlanmadı | |
| E4.04 | Vefeyât şahıs otoritesi (Adım 11A, 11B) | Geliştiriliyor | İlk uygulama main üzerinde, devamı `claude/adim-11-kimlik` dalında. `src/core/otorite/` (kimlik, tarih, kaynak, ad, sahis, teshis, dizin), ADR-0006 (önerildi). AC-11A-1…9, AC-11B-1 çekirdekte karşılandı; AC-11B-2 kısmen. AC-11B-3 istekle paragraf ve dipnot karşılaştırması (KI-114). Arayüz: Vefeyât'ın Katalog penceresinde **Şahıslarım** (Şahıslar tablosu + Kendi şahıslarım tek listede, aynı kişi / farklı kişiler kararları), AC-11U-1…5 taklit Word'de; gerçek Word'de denenmedi. Masaüstü şahıs deposu ve eşitleme çekirdeği testli (AC-11M), eklenti eklerinin aktarımı tasarlandı (KI-099) |
| E4.05 | Künye ID: eser, versiyon, baskı, nüsha, pasaj (Adım 11C) | Geliştiriliyor | `src/core/otorite/eser.ts` (LRM/BIBFRAME). AC-11C-1…3 çekirdekte karşılandı. SQLite eser deposu, onaylı taşıma ve geri dönüş testli (AC-11M) |
| E4.06 | Katalogla ortak kimlik (Adım 11C) | Geliştiriliyor | `src/core/otorite/katalog.ts`: katalog kaydı = baskı, eser yalnız önerilir; AC-11C-4…5 çekirdekte, KB gösterimi masaüstünde. Katalog dosyalarına dokunulmadı. DİA adres değişikliği eşlemesi yok (KI-098) |
| E4.07 | Word'de şahıs kartı (Adım 11D) | Otomatik testleri başarılı | AC-11D-1…4, taklit Word. Onaylı baskı grubu, ilgili notlar, masaüstünden kaynaklı nispet ve fişler. KI-106 giderildi. Başlık araması KI-102, dosya sınırları KI-109. Gerçek Word'de denenmedi |
| E4.08 | Uluslararası yazım ve eşleştirme (Adım 11H) | Geliştiriliyor | `claude/adim-11-uluslararasi`: üç düzeyli alfabeler arası arama (`ad-ara.ts`), Arap harfli metinde ad bulma pilotu, Şahıslarım araması ve kartta kaynaklı yazımlar (taklit Word). AC-11H-3, -4, -5, -6, -9 karşılandı; -2, -7, -8 kısmen. Dış kaynak lisansları doğrulanamadı (`docs/DIS-KAYNAKLAR-11H.md`). Gerçek Word'de denenmedi |
| E5.01–E5.06 | Özgün araştırma araçları | Başlanmadı | |
| E5.07 | Vefeyât ileri: ilişkiler, kronoloji (Adım 11E) | Geliştiriliyor | `src/core/otorite/iliski.ts`: kaynaksız ilişki reddedilir, çağdaşlık kanıt sayılmaz; AC-11E-1, -2 çekirdekte. AC-11E-3 yerel ilişki ekranı taklit IPC ile sınandı (KI-113) |
| E5.08 | Tabakat motoru pilotu (Adım 11F) | Askıya alındı (son: Gerçek ortam doğrulaması bekliyor) | AC-11F-2…4 yapay PDF ve metinle sınandı. AC-11F-1 kısmen. KI-097, KI-111, KI-112 |
| E5.09 | Vefeyât Atlası (Adım 11G) | Askıya alındı (son: Gerçek ortam doğrulaması bekliyor) | AC-11G-1…4, `93ceb65`, `d3667ae`, `a593612`. Chromium ve taklit IPC. KI-115, KI-116 |
| E6.01–E6.06 | Akademik ekosistem | Başlanmadı | E6.04 askıda (masaüstü veri tabanına bağlı, ADR-0007) |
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

### 2026-12-22 — W2.06: hızlı atıf

Kullanıcı isteği: dipnot beklemeden, en kısa yoldan ve eser eklemeye gerek kalmadan yazılsın.
Dal `claude/admiring-heisenberg-r4oery`, birleştirilmedi. Katalog verisine dokunulmadı, yeni Office.js
çağrısı yok, manifest değişmedi. Bu sırada bulunan hata giderildi: önceki atıf yazılırken Künye
Komut'tan verilen ikinci atıf sessizce kayboluyordu. `main`'e birleşti (36c0b29, kullanıcı onayı).

İkinci adım, pencereye geçiş: açılışta hemen yazma, kütüphanede olmayan eserde Enter ile Künye Komut,
destekleyen Word'de metne dönüş. Manifest değişmedi. Kısayol manifesti (Alt+Shift+Z) gerçek Word
denemesi yapılmadığı için hâlâ kurulum sayfasında değil.

### 2026-12-20 — KI-161 ve W3.04 versiyon/nüsha/pasaj

- KI-161 giderildi (taklit Word): yayımlanmış veride gerçek ihtilaflı kayıtla smoke; doğrulama atıfa girmeyen ihtilaflı alanı notta yazar. Veri niteliği KI-168 (katalog oturumuna).
- W3.04 "Otomatik testleri başarılı": versiyon, nüsha, pasaj (AC-W3.04-13); meta deposunda, şema değişmedi. Kalan AC-W3.04-14, KI-169. Gerçek Word'de denenmedi.

### 2026-12-19 — W3.04: eser ilişkileri ve nispet (meta deposu)

Kullanıcı kararı: eser ilişkileri mevcut meta deposunda (IndexedDB şeması değişmez; kararlı ve
deneme kanalı aynı veri tabanını paylaştığı için sürüm yükseltmesi kararlıyı kilitlerdi).
AC-W3.04-8 karşılandı; versiyon/nüsha/pasaj AC-W3.04-13'e ayrıldı. Açık: KI-167. Gerçek Word'de denenmedi.

### 2026-12-19 — W3.03: şahıs kartında ilmî ilişkiler

Dal `claude/evre-1-atif-motoru`, birleştirilmedi. Kriterler AC-W3.03-1…9 (8 ve 9 açık).

- Kaynaklı ilişki fişleri ve kronoloji hükmü Word şahıs kartında; masaüstü kuralları (`checkRelation`, `checkChronology`) aynen kullanıldı. Karşı taraf yalnız katalogdan, aynı adlılar kaynaklarıyla ayrı; birleştirme yok.
- Depolama mevcut meta deposunda (`otorite:iliskiler`), IndexedDB şeması değişmedi; yedek/geri yükleme eklendi. Yeni Office.js çağrısı yok.
- `npm test` 96 dosya / 1.446 test, typecheck, build (açılış otorite denetimi), smoke (Künye + Vefeyât 209/209) geçti. Ölçüm `docs/BENCHMARKS.md`. Gerçek Word'de denenmedi. Açık: KI-166.

### 2026-12-17 — Evre 2: klavye merkezli yazım

Dal `claude/evre-1-atif-motoru` (f82d8ab, d749218), birleştirilmedi. Rapor: `docs/EVRE-2-RAPORU.md`.

- W2.01–W2.05 kodlandı; birim testleri (`komut`, `hafiza`, `pusula`, `icatif`, `gorev`) ve smoke "Evre 2" adımı geçti. Gerçek Word'de hiçbiri denenmedi; rehber `docs/EVRE-2-WORD-DENEME.md`.
- Normal atıf eklemeye iş eklenmedi; taklit Word s700'de "yeni dipnot: ardından güncelleme" Evre 1'de 158 ms, Evre 2'de iki ölçümde 171 ve 164 ms (n=3; ±%15 kapısı içinde, `docs/BENCHMARKS.md`).
- Yeni Office.js çağrıları `docs/WORD-DESTEK-MATRISI.md`'de (W1.07'nin ilk satırları). Açık sorunlar KI-150…157.

### 2026-12-17 — Evre 1: atıf motoru, güvenlik, kısayol prototipi

Dal `claude/evre-1-atif-motoru`, birleştirilmedi. Rapor: `docs/EVRE-1-RAPORU.md`.

- **1.1** Kaynakça yalnız belgede kaynakça ya da kısaltma listesi varsa hesaplanır (a90e935). İSNAD'da citeproc'a tek dipnot numarası verilir (a6d04d2). Taklit Word s700'de güncelleme 420 → 175 ms, ilk dipnotu silme 1.707 → 97 ms (`docs/BENCHMARKS.md`).
- **1.2** KI-046 giderildi. Serbest künye raporu sıkılaştırıldı, KI-146 açıldı.
- **1.3** Zararlı veri testi; denetim karakteri ve uzun alan düzeltmeleri; G1–G9 (14303c3).
- **1.4** `manifest-kisayol.xml` prototipi (c413410).

Gerçek Word'de hiçbir şey denenmedi; beta adayı hazırlanmadı.

### 2026-12-16 — Word öncelikli stratejiye geçiş (ADR-0007)

Kullanıcı kararıyla masaüstü geliştirmesi askıya alındı; aktif hedef Word eklentisi. Yalnız
belgeler değişti, kod değişmedi. ADR-0007 yazıldı. `docs/ROADMAP.md` W1–W6 evreleri ve kalıcı
W kimlikleriyle yeniden düzenlendi; eski E0–E6 ve K tanımları aynen korundu, eski → yeni eşleme
tablosu eklendi. Bu dosyaya "Askıya alındı" statüsü ve W tablosu eklendi; E3.01–E3.07, E5.08,
E5.09 askıya alındı (son statüleri notta). Masaüstü bileşenlerinin Word'de yeniden kullanımı
`docs/WORD-YENIDEN-KULLANIM.md`. Evre 1 kabul kriterleri `docs/ACCEPTANCE.md` "Evre 1 (W1)".
Masaüstüne bağlı sorunlar `docs/KNOWN-ISSUES.md` "Masaüstü askısı". Hiçbir dosya silinmedi.

### 2026-12-13 — Beta 3.11 hazırlığı, eski yedeğin otomatik kaldırılması

AC-ATIF-22 / KI-145. Künye açılışında eski yedek bulunduysa günlük geri
yükleme noktasından sonra ayrı bir iş parçacığı yerel depoyu ve DOCX'i
denetler. Son adımda Office parça sayısı, kimlik, yazma yetkisi ve XML
yeniden kontrol edilir. Yalnız eşleşen özel XML parçasına deleteAsync
çağrılır. Otomatik kayıt ve ek düğme yok. Elle kaldırma ayrı onaylıdır.
Tip denetimi, 1.299 birim testi, derleme, taklit Word Künye testi ve gömülü Vefeyât (202/202) geçti.
Gerçek Word'de kopya üzerinden doğrulama bekleniyor.


### 2026-12-13 — Word belgesi ile ana kütüphaneyi ayırma

AC-ATIF-21 / KI-144. Ana kütüphane ve yerel geri yükleme noktaları IndexedDB'de
kalıyor. Eski `keepLibrary` seçeneği, zamanlayıcı ve Word'e tam yedek yazma
işlevi kaldırıldı. Eski yedekler okunabiliyor. Belge sekmesinden ayrı JSON
indirilebilir ve ikinci onayla belgeden kaldırılabilir. Yedekli dosyanın
dönüşümü, özel veriler yeni kopyaya taşınmasın diye durur. Atıf kayıtları
ve kaynakçaya elle eklenen eserler korunur. Gerçek Word sınaması bekleniyor.
Tip denetimi, 1.291 birim testi, derleme, taklit Word Künye ve gömülü Vefeyât (202/202) geçti.


### 2026-12-13 — Word Beta 3.9, sorunlu alanları inceleme

AC-ATIF-19/20. Karma belge desteği ve alan inceleme birlikte yayıma hazırlandı.
Seçimler oturum içinde tutulur. Kopyadan önce alan kodları tekrar karşılaştırılır.
Kısmi kopyada kalan alanların ve eski kaynakçanın XML içeriği indirmeden önce
yeniden doğrulanır. Kaynak eşleştirme ve rapor yalnız kullanıcı isteğiyle yapılır.
Özgün dosyada yazma işlemi yoktur. Kullanıcının tezine erişilmedi.
KI-141, KI-142 ve KI-143 için gerçek Word doğrulaması bekleniyor.

### 2026-12-13 — Karma belgede Künye atıflarını koruma

f80103a — Tip denetimi, derleme, 1.288 birim testi, taklit Word Künye ve gömülü Vefeyât (202/202) geçti.

AC-ATIF-19, KI-142. Mevcut atıfları okuma sırasına dahil edip içerik denetimlerini
yerinde bırakır. Künye kayıtlarıyla dosyadaki ayarlar karşılaştırılır. Word yazım
denetimi işaretleriyle kullanıcı içeriği ayrılır. Ayar bölümü dosya adına ek olarak
paket içerik türüyle aranır. Tam kayıt bağlantısı eşleşen eksik künye, aynı belgede
çelişki bulunmadığında tamamlanır. Bu işlem önizlemede işaretlenir.

Kullanıcının dosyası incelenmedi. Ekran görüntüsü 1084. dipnotta hangi bilginin
eksik olduğunu, kaynakçada hangi XML öğesinin bulunduğunu veya eklenti ayarlarının
nasıl saklandığını göstermiyor. Gerçek Word'de tekrar açma ve düzenleme bekliyor.

### 2026-12-13 — Word Beta 3.8, ayrı DOCX kopyası

AC-ATIF-17/18, KI-141. Kullanıcı yayın onayıyla Beta 3.7 tabanına yalnızca
diğer programın alanlarını dönüştürme değişiklikleri alındı. Kaynak dalın
`efe4465`, `8d9d549` ve `880aad5` değişiklikleri esas alındı. Elle yazılmış
dipnotlarda baskı seçimi bu yayına dahil edilmedi.

Özgün dosyaya yazan yol kaldırıldı. Dönüşüm sırasında açık belgenin alanları
dosyayla karşılaştırılır. Önizleme, ayrı bir dosyaya kaydedilecek metni gösterir.
Kaynakların yerel kütüphaneye eklenmesi ayrı komuttur. Gerçek Word'de yeniden
açma, düzenleme ve eski dosyaya dönüş doğrulaması bekleniyor. Geri alınacak
yayın için önceki etiket `v0.5.0-beta.3.7` olarak saklanıyor.

### 2026-12-13 — Beta 3.7, Word Adım 12

Kullanıcı onayıyla kararlı kanal için `v0.5.0-beta.3.7` (`c36f1c2`)
hazırlandı. Önceki etiket `v0.5.0-beta.3.6`. Yalnız aşağıdaki beş Word
paketi kararlı sürüme taşındı. Şerit kimliği değişmedi. Kararlı pakette
tip denetimi, derleme, 1138 birim testi, 9 İSNAD rapor testi, taklit Word
Künye ve 164 gömülü Vefeyât kontrolü geçti. Pages iş akışında yayın
sonrası version.json, taskpane.html ve taskpane.js özetleri karşılaştırılır.
Gerçek Word doğrulaması bekliyor (KI-132, KI-136–139).

### 2026-12-13 — Adım 12, eser kullanım haritası

AC-ATIF-13 ve AC-ATIF-14, `aa03f61`. Belge → Eser kullanım haritası
açıldığında etkin Künye alanları okunur. Eser adına basınca o alanda
kaydedilmiş konumlar görünür. Satıra basınca ilgili atıf seçilir.
Yazar, başlık, madde veya cilt/sayfa ile süzülen listenin tamamı
kopyalanabilir. Değişikliklerden sonra Haritayı yenile kullanılır.
Tip denetimi, derleme, 1284 birim testi, 9 İSNAD rapor testi, taklit
Word Künye ve gömülü Vefeyât (202/202) geçti. Ek taklit Word senaryosunda
32 eser, 67 dipnot ile sayfalama, pano, gezinme ve silme sonrası yenileme
sınandı. Gerçek Word doğrulaması bekliyor (KI-139).

### 2026-12-13 — Adım 12, Word atıf asistanı

AC-ATIF-11 ve AC-ATIF-12, `15f17f9`. Boş aramada son kullanılan iki
etkin eser, belgede sık kullanılanlar, diğer atıf yapılan eserler ve
yeni kayıtlar tekrarsız gösterilir. Kullanım sayısı her atıf alanında
eser başına bir artar. Hızlı yazımda bekleyen kayıtlar da hesaba girer.
Son kullanılanlar oturumla sınırlıdır. Yeni atfa eski sayfa taşınmaz.
Normal arama sıralaması korunur. Tip denetimi, derleme, 1279 birim
testi, 9 İSNAD rapor testi, taklit Word Künye ve gömülü Vefeyât
(202/202) geçti. Windows Word doğrulaması bekliyor (KI-138).

### 2026-12-13 — Adım 12, teslim öncesi belge denetimi

AC-ATIF-9 ve AC-ATIF-10, `453a161`. Word'de **Belgeyi Denetle** ile
güncel alanları tarayın. Atıf bulgularını türüne göre süzün ve **Atıfa git**
ile konumu seçin. Paylaşılan kimlikte yanlış alana gitmemek için önce
belgeyi güncelleyin. Süzgeç ekrandaki listeye uygulanır. **Sonucu panoya
kopyala** rapora tüm atıf bulgularını alır. Elle yapılan metin değişiklikleri
için son güncellemenin verisi kullanılır (KI-137).

Tip denetimi, derleme, 1274 birim testi, 9 İSNAD rapor testi, taklit Word
Künye ve gömülü Vefeyât (202/202) geçti. Ayrıca taklit Word'de 45 kopuk
atıfla listeyi genişletme, kopyalama, son dipnota gitme ve silme sonrası
yeniden denetleme sınandı. Gerçek Word doğrulaması bekliyor.

### 2026-12-13 — Adım 12, Word'de dipnot silme, taşıma ve geri alma

AC-ATIF-6, AC-ATIF-7 ve AC-ATIF-8, `1e05f4d`. Word doğru biçimi geri
getirdiğinde alan yeniden yazılmıyor. Yazma reddedildiğinde otomatik
izleyici yeniden deniyor. Aynı kimlikte ayrı alanlar varken silme
durduruluyor. Son atıf silinince yalnız kaynakçaya ayrıca eklenen
eserler kalıyor. Tip denetimi, derleme, 1269 birim testi, 9 İSNAD rapor
testi, taklit Word Künye ve gömülü Vefeyât (202/202) geçti. Windows
Word'de geri alma geçmişi henüz doğrulanmadı (KI-136).

### 2026-12-13 — Adım 12, Word atıf bütünlüğü ve önizleme

AC-ATIF-4 ve AC-ATIF-5, `8396015` ve `770887f`. Aynı kaynak ve konumun
yinelenmesini önleme, dipnot sınırında alan bulma ve çift tıklama koruması
güncel sözlük işlevleriyle birlikte sınandı. Önizleme yalnız seçilen eserleri
dönüştürüyor ve belge motorunun verilerini değiştirmiyor. İki eserin ilk
atıf olarak birleştirilmesinde önizleme ve yazılan metin eşleşti. İlk ve
sonraki kullanımların nihai biçimi belgedeki sıraya göre yenileniyor.
Mevcut ayrı alanlar otomatik silinmez. Tip denetimi, derleme, 1265 birim
testi, dokuz İSNAD rapor testi, taklit Word Künye ve gömülü Vefeyât
(202/202) geçti. Gerçek Word doğrulaması bekliyor (KI-132).
Ölçümler BENCHMARKS.md içinde. Canlı sürüm değişmedi.

### 2026-12-13 — Beta 3.6 sözlük tanıma ve elle madde ekleme

AC-SOZ-6–8, `507cc52`. Kararlı etiket `v0.5.0-beta.3.6` (`2964ceb`),
önceki `v0.5.0-beta.3.5`. Tanıma başlığı, özgün Arapça adı ve varsa
içe aktarılan Şâmile bölümünü kullanıyor. Yerleşik katalogda kategori
bilgisi bulunmuyor. Normal kitapta atfa özel madde açılabiliyor.
Taklit Word’de İbn Fâris (21710, 1392/1972), madde önizlemesi, elle
açma, geri alma ve düzenleme geçti. Her iki pakette tip kontrolü, derleme
ve Künye testi geçti. Kararlı pakette 1114 birim testi ve 164 Vefeyât
kontrolü, geliştirme dalında 1260 birim testi ve 202 Vefeyât kontrolü
geçti. Dokuz İSNAD rapor testi geçti. Gerçek Word denemesi bekliyor (KI-133).

### 2026-12-12 — Beta 3.5 sözlük yayını

Kararlı etiket `v0.5.0-beta.3.5` (`9e15af4`), önceki `v0.5.0-beta.3.4`.
AC-SOZ-5 için taklit Word’de Şâmile 1687, İbn Manzûr, Lisânü’l-ʿArab
(Beyrut, Dâru Sâdır, 1414/1993) katalogdan ve yeniden açılan kütüphaneden
seçildi. İki durumda da Madde adı alanı göründü. Mehmet Erdoğan’ın
2010 Ensar baskısında aynı deneme geçti. Tip denetimi, derleme ve Künye
testi iki kanalda geçti. Kararlı pakette 1092 birim ve 164 gömülü Vefeyât
kontrolü, main üzerinde 1238 birim ve 202 gömülü Vefeyât kontrolü geçti.
Windows Word’de doğrulama bekliyor. Katalog ve kayıt anahtarları değişmedi.

### 2026-12-12 — Beta 3.4 yayın ayarı

Kararlı etiket `v0.5.0-beta.3.4` (`33c5a26`), Beta 3.3 üzerine Word
eşitleme sonucu ve Vefeyât seçim takibi. Tip denetimi ve derleme geçti.
Kararlı pakette 1077 birim testi, Künye ve gömülü Vefeyât (164/164)
geçti. Taklit Word’de Bedreddin ez-Zerkeşî seçildiğinde tarih bir kez
yazıldı. Windows Word’de doğrulama bekliyor. Önceki etiket `v0.5.0-beta.3.3`.

### 2026-12-12 — Ekle komutunda seçim sonucunun kaybolması (AC-VF-6)

`e03ec66` seçim takibi dalının devamında. Beta 3.2 yerel derlemesinde
`aa` işlevinde 2:3890 konumu seçim sonucunun text alanına denk geliyor.
Taklit Word son sync üzerinden değer ilettiğinde eski paket aynı hatayı
verdi ve yazmadı. Ölçüm katmanı artık girdiyi ve sonucu koruyor.
Aynı denemede Bedreddin seçilince “Zerkeşî (ö. 794/1392) burada.” yazıldı.
Seçim ve konum doğrulaması korunuyor. Tip kontrolü, 1223 birim testi,
derleme, Künye ve gömülü Vefeyât (202/202) geçti. Gerçek Word’de doğrulama bekliyor (KI-134).

Ayrı yayıma hazırlanan Beta 3.3 (KI-131) üzerine dal güncellendi. Aynı
taklit Word senaryosunda 3.3 etiketi seçimi korudu ancak ilk kullanım
denetiminde segments okuması başarısız oldu. Yalnızca perf.ts düzeltmesi
eklenen yerel 3.3 derlemesinde tarih bir kez yazıldı. Bu ek düzeltme
geliştirme dalında, 3.3 etiketine dahil değil.

### 2026-12-12 — Vefeyât seçim takibi (KI-135)

- `5b7bce9`, AC-VF-4 ve AC-VF-5. Tarih yazılırken gelen seçim bildirimi
  işlem sonuna ertelenir. Bildirim gelmezse açık Seçili ad paneli yeni
  adı takip eder. Şerit komutu yeniden çalıştırılmaz.
- Tip denetimi, iki derleme, 1222 birim testi, taklit Word'de bağımsız 154/154
  ve gömülü 200/200 geçti. Gerçek ortam doğrulaması bekliyor.

### 2026-12-12 — Kitap başlığından sözlük tanıma (AC-SOZ-4)

`45baea7` dalda. Şâmile 1687 Lisânü’l-ʿArab ve yerleşik Fıkıh ve Hukuk
Terimleri Sözlüğü kayıtlarının beşi kitap türleri korunarak sözlük biçiminde
tanındı. Elle seçim öncelikli. Katalog ve kütüphane verisi dönüştürülmedi.
`test/isnad-guide.test.ts` ilk ve sonraki atıf, maddesiz eski belge ve yanlış
eşleşme örneklerini kapsıyor. `scripts/smoke.mjs` iki kitapta etiket, boş
madde ve zorunlu alan odağını denetledi. Tip denetimi, derleme, 1237 birim
testi, 9 rapor testi, taklit Word Künye ve gömülü Vefeyât (196/196) geçti.
Gerçek Word denemesi bekliyor (KI-133). Canlı kanal değişmedi.

### 2026-12-12 — Beta 3.2 yayın ayarı

- Kullanıcı onayıyla kök kanal için `v0.5.0-beta.3.2` (`e9a595e`) seçildi.
  Önceki sürüm `v0.5.0-beta.3.1`. Şerit kimliği ve kataloglar değişmedi.
- Tip denetimi, derleme, 1076 birim testi, Künye taklit Word ve gömülü
  Vefeyât 158/158 geçti. Boş seçimde iki Zerkeşî adayı listelendi.
  Windows Word doğrulaması bekliyor (KI-130).

### 2026-12-12 — Vefeyât boş seçim (KI-130)

- AC-VF-1–3, `192433f`, gerçek ortam doğrulaması bekliyor. Word aralığı
  boş kaldığında ikinci okuma yalnız arama için kullanılır. Tarih yazmadan
  önce Word aralığı yeniden doğrulanır. İki yöntem de boş kaldığında
  **Seçimi yeniden oku** ve **Şahıs ara** kullanılabilir.
- Tip denetimi, iki derleme, 1222 birim testi ve taklit Word denemeleri
  (bağımsız 150/150, gömülü 196/196) geçti. Beta 3.1'deki bildirimin
  gerçek cihazdaki nedeni kesinleşmedi. Canlı kanal değiştirilmedi.

### 2026-12-12 — Beta 3.1 yayın ayarı

- Kullanıcı onayıyla kök kanal için `v0.5.0-beta.3.1` (`bd7b263`) seçildi.
  Önceki etiket `v0.5.0-beta.2.1`. Vefeyât seçim düzeltmesi ve atıf birleştirme korunuyor.
- Etikette 1076 birim testi, 9 rapor testi, Künye taklit Word ve gömülü Vefeyât
  154/154 geçti. Gerçek Word doğrulaması bekliyor.

### 2026-12-12 — E2.03 Tek sözlük kaydından madde atıfları

- AC-SOZ-1–3, `claude/sozluk-madde`, gerçek ortam doğrulaması bekliyor (KI-129).
  `a6e56aa` ve `e3c2647` ile madde ve konum atıfta tutulur. Kütüphane kayıtları
  taşınmaz. Aynı anahtarla sonraki madde kısa yazılır.
- Tip denetimi, derleme, 1222 birim testi, 9 rapor testi, Künye taklit Word ve
  gömülü Vefeyât 191/191 geçti. İSNAD raporunda 36 sözlük karşılaştırmasının
  25'i birebir, kalan 11'i kayıt, eşleştirme veya kılavuz farkı olarak belgeli.
  Beklentiler ve fark listesi değiştirilmedi.

### 2026-12-12 — Beta 2 atıf yaması

- Kullanıcı onayıyla kök sürüm için `v0.5.0-beta.2.1` seçildi. `2c7d1ef` yalnız atıf değişikliklerini Beta 2 üzerine taşır. Deneme kanalında `23a19d7` kullanılır.
- Yamada tip denetimi, 1073 birim testi, 9 İSNAD rapor testi, derleme ve taklit Word denemeleri geçti. Gerçek Word doğrulaması bekliyor (KI-127).

### 2026-12-12 — E2.03 Atfın içinden kaynak ekleme

- AC-ATIF-3, `claude/atif-birlestir`. `a71139a` önce seçilen kaynağı sepetten
  düşürmez. İmleç atfın içindeyken yeni arama sonucu Ctrl+Enter ile gruba eklenir.
  Aynı eserin farklı sayfası eski sayfanın üzerine yazılmaz.
- `498d3c0` iki seçim sırası, aynı eserin ikinci sayfası ve atıf içi konum denetimi.
  75 dosyada 1219 birim testi, tip denetimi ve taklit Word geçti.
  Gerçek ortam doğrulaması bekliyor (KI-127).

### 2026-12-12 — E2.03 Bitişik atıflar

- `claude/atif-birlestir` dalı `06a787f` üzerinden açıldı. `d5e4987` kabul ölçütleri,
  `d2b96d0` imlece bitişik atıf veya tek atıflı not numarasından ekleme,
  `5882816` konum, elle değiştirilmiş metin ve ayıraç testleri.
- Atfın kimliği korunuyor. İSNAD grup ayıracını kendisi üretiyor.
  Açıklamalı notta doğrudan ilgili atfın sonundan ekleme yapılabilir.
- 75 dosyada 1217 birim testi, tip denetimi, derleme, taklit Word ve
  gömülü Vefeyât 191/191 geçti. Gerçek ortam doğrulaması bekliyor (KI-127).

### 2026-12-12 — Adım 11H, uluslararası şahıs desteği (E4.08)

- `claude/adim-11-denetim` üzerinden `claude/adim-11-uluslararasi`. AC-11H-2…9 önce yazıldı.
- Alfabeler arası arama, zor olumsuz örnekler, Arap harfli metin pilotu, Şahıslarım ve kart.
  Hiçbir eşleşme kayıt birleştirmez, kimlik ya da anahtar değiştirmez.
- Dış kaynak sayfaları ağ politikasınca engellendi; lisanslar doğrulanmadı, pilot yapılmadı.
- Gerçek Word ve Windows denenmedi.

### 2026-12-12 — Adım 11 bağımsız denetimi

- `claude/adim-11-atlas` `3415697` denetlendi; rapor `docs/AUDIT-ADIM-11.md`. Düzeltmeler
  `claude/adim-11-denetim` dalında: ihtilaflı tarihte kronoloji (KI-119), aynı KP'li zarflarda
  karantina (KI-107 kısmen), Word eklerinin Atlas süzgeçlerine ulaşması (KI-116), masaüstü uçtan
  uca sınamasının Atlas'tan beri çökmesi ve CI tetikleyicisi. Yönetişim bulguları KI-117, KI-118.
- Gerçek Word ve Windows denenmedi.

### 2026-12-12 — Vefeyât Atlası (E5.09)

- `claude/adim-11-atlas` dalı `f962b07` üzerinden açıldı. `285984c` kabul
  ölçütleri, `93ceb65` yönlü ilişkiler ve döküm, `d3667ae` masaüstü
  görünümleri ve taklit IPC, `a593612` tarih kaynağı ve ölçüm.
- Linux, Node 24.22.3. 73 dosyada 1182/1182 birim testi, taklit Word’de
  Künye, gömülü Vefeyât 188/188, bağımsız Vefeyât 144/144, Chromium ve
  taklit IPC ile masaüstü sınaması geçti. Derlemeler, tip ve bağımlılık
  kontrolleri başarılı. Gerçek Windows ve Word sınanmadı.
- 1.000 ilişki 6,84 ms, silsile 0,44 ms, 10.000 döküm satırı 11,44 ms
  ortanca (arayüz ve IPC hariç). Eklenti ve katalog dosyaları değişmedi.
  KI-115 ve KI-116 açıldı. Ana dala gönderim ve yayın yok.

### 2026-12-12 — İlmî ilişkiler ve seçili ad bağlamı (E5.07, E4.04)

- `claude/adim-11-iliskiler` dalı Tabakat pilotu `5b27b09` üzerinden açıldı.
  `4b910d7` kabul ölçütleri, `e30f53a` kullanıcı isteğiyle dipnot okuma,
  `83a1223` kaynak ve tarih denetimi, `2c36770` masaüstü ilişki ekranı.
- Linux ve Node 24.22.3 üzerinde 72 dosyada 1175 birim testi geçti. Künye,
  Vefeyât ve masaüstü derlendi. Tip ve bağımlılık denetimleri geçti.
  Taklit Word'de Künye geçti, gömülü Vefeyât 188/188, bağımsız 144/144.
  Chromium ve Node ile taklit IPC sınaması geçti. Gerçek Word ve Windows denenmedi.
- Dokuz aday ve dokuz nispetle bağlam ve puanlama ortancası 0,074 ms.
  KI-099 güncellendi, KI-113 ve KI-114 açıldı. Atlas ayrı paket.

### 2026-12-12 — Adım 11F, yerel Tabakat pilotu (E5.08)

- Kimlik dalının son kaydı `f84c304` ve GitHub denetimi 48961283481 başarılı.
  Üzerinden `claude/adim-11-tabakat` açıldı. İki dal da ana daldan ayrı.
- `79ba1aa` kabul ölçütleri, `c10e82e` seçili PDF dizini ve adaylar, `00f0679`
  nüshaları karşılaştırma ve fiş, `8c47894` pasaj denetimi, `8911f13` yapay PDF ve ölçüm.
- Yeniden dağıtılan biyografi veya otomatik ilişki yok. Masaüstü uygulaması
  derlendi. Vefeyât'tan fişe ve yeniden metne kadar iki yapay PDF ile sınandı.
  Gerçek neşir ve kurulu Windows uygulaması denenmedi. Sonuçlar `RAPOR-ADIM-11.md` içinde.

### 2026-12-12 — Adım 11, ortak kimlik ve katalog güvenliği (E4.04…06)

- `claude/adim-11-kimlik` dalı `8d5950a` üzerinden açıldı. Önceki günlükteki
  dal bilgisi artık güncel değil. 11 Aralık'ta `b72ff46` ve `e097917` Pages
  üzerinden denemeye çıktı. Kanal ve saatler `RAPOR-ADIM-11.md` içinde.
- `b7a1027`, `e70c8c8` kimlik uyumluluğu ve UID denetimi. `a49fe16`, `d3329c8`
  farklı bağlantılar, Wikidata, yerel düzeltme ve tablo kimliği. `2e6f133`, `bfd0eea`
  baskı sahipliği, yönlendirmeler, masaüstü görünümü. `ea4576b` kart arama dizini.
- KI-103 kısmen giderildi, KI-107 açık, KI-108'in büyük tamsayı gereksinimi kalktı.
  11A…H kapsamı ve kalan denemeler `RAPOR-ADIM-11.md` içinde. Katalog dosyaları,
  kullanıcı verileri, eklenti şeması ve sürüm etiketleri değiştirilmedi.

- Son doğrulama (`f679bf7`) 71 dosyada 1.169/1.169 birim testi, tip denetimi,
  derleme, Künye taklit Word, gömülü Vefeyât 185/185, bağımsız 144/144 ve
  masaüstü taklit IPC testi geçti. Kök ve masaüstü üretim bağımlılıklarında
  tarama sıfır açık bildirdi. İlk kart maliyeti arttı, ortanca süre düştü
  (`BENCHMARKS.md`). Gerçek Word ve kurulu Windows uygulaması denenmedi.

### 2026-12-12 — Künye Masaüstü 0.1.2 beta (E3.04, E3.06)

- Windows x64 için imzasız 0.1.2 beta, katalog ve kütüphaneden PDF erişimini
  içeriyor. 48906951741 numaralı çalıştırmada yayımlanmış 0.1.1 üzerine
  güncelleme ve paketli PDF denemesi geçti. Kullanıcı bilgisayarı bekliyor.
- 48907488111 numaralı işlem sınanmış paketi yayımladı ve yeniden indirerek
  doğruladı. Bildirim 0.1.0 ve 0.1.1 için sınandı. İmza sınırlaması KI-073.

### 2026-12-12 — Masaüstünde PDF açma (E3.06)

- AC-E3.06-15 kapsamında katalog sonucundan ve ayrıntıların üst kısmından
  PDF açılabilir. Eski makalede bağlantı araması yalnız **PDF bul** ile
  başlatılır. Yerel dosya okuyucuda, web bağlantısı tarayıcıda açılır.
- Otomatik testleri başarılı. Masaüstü 99/99, yapay katalog ve taklit dış
  bağlantı denemesi geçti. 48905943128 numaralı çalıştırmada paketli Windows
  ve paketlenmemiş Linux, macOS denemeleri geçti. Gerçek yayıncı ve kullanıcı
  bilgisayarı bekliyor. Elle deneme P13…15, kapsam sınırları KI-110.

### 2026-12-12 — Künye Masaüstü 0.1.1 beta (E3.04)

- Windows x64 için imzasız beta yayımlandı. Kimlik doğrulama sınırı KI-073.
  Kurulu 0.1.0'ın denetlediği adrese bildirim eklendi. Word kanalları değişmedi.
- AC-E3.04-12 için dört güncelleme testi geçti. Kurulum ve veri koruma
  denemesi 48902113015, yayın doğrulaması 48903273378. Kullanıcının
  bilgisayarında bildirim ve kurulum için gerçek ortam doğrulaması bekliyor.

### 2026-12-11 — Adım 11D, baskı grupları ve ilgili fişler (E4.07)

- Kullanıcı baskıları kartta gruplayıp ayırabilir. Kayıt ve atıf anahtarları
  korunur. Gruplama kararları tam yedeğe girer. Şema ve katalog değişmedi.
- Notlar açıldığında taranır. Kullanıcının seçtiği yerel dosyadaki kaynaklı
  nispetler ve fişler oturumda dizinlenir. KI-099 güncellendi, KI-106 giderildi,
  8 MB aktarım sınırı ve dosyanın yenilenmesi KI-109'da.
- 71 dosyada 1.149 test, masaüstü arayüzü (taklit IPC), taklit Word,
  gömülü Vefeyât 184/184, bağımsız Vefeyât 143/143 geçti. Gerçek ortam doğrulaması bekliyor.
  Kart hesabı aynı girdilerle ortanca 46,2 ms'den 19,0 ms'ye indi.
  Kapsam ve yöntem `BENCHMARKS.md` ile `RAPOR-ADIM-11.md` içinde.

### 2026-12-11 — Adım 11, masaüstü otorite deposu (E4.04, E4.05)

- `claude/adim-11-otorite` üzerinde AC-11M-1…4. Şahıs ve eserler mevcut SQLite
  tablosunda saklanıyor. Eski eserler Yedekler sekmesinden onayla taşınıyor.
  Ayrı yedekten geri yükleme ve başarısız işlemde geri alma sınandı.
- Eşitleme çekirdeği ve merkez protokolünde çakışan sürümler kullanıcıya sunuluyor.
  Kimlik çakışmasında işlem duruyor (KI-107). Word ile karar ve ek aktarımı
  ve sıkı DİA dilimi önerileri ADR-0006 §11–12'de. Şema ve katalog değişmedi.
- Otomatik testleri başarılı. 12 yeni depo testi, taklit Word, gömülü Vefeyât 174/174,
  bağımsız 143/143 ve masaüstü arayüzü (taklit IPC). Gerçek Word ve kullanıcı
  bilgisayarı doğrulaması bekliyor. Ayrıntılar `RAPOR-ADIM-11.md` ve `BENCHMARKS.md`.

### 2026-12-11 — Adım 11D: Word'de şahıs kartı

- Vefeyât'ın seçili ad penceresinde kapalı "Şahıs kartı"; açılınca hesaplanır, açık kalırsa
  sonraki seçimde de açık gelir.
- İçerik: Künye ID, kökenler, diğer yazımlar; kütüphanedeki kendi eserleri (ad + soyadı → kuvvetli,
  yalnız meşhur ad → "muhtemel"; tahkik/tercüme ayrı); başlığında adı geçen kayıtlar (konusu
  olduğu iddia edilmez, KI-102); "Sepete ekle", "Aç"; yerleşik katalogda arama; tarih rivayetleri
  ve kaynaklı bilgi ekleme (Şahıslarım'daki panelin aynısı).
- Testler: birim 1133/1133, `kart.test.ts` 4 test; smoke:vefeyat 174/174 (7 kart adımı), bağımsız
  Vefeyât 143/143, Künye smoke tamam. Ölçüm: kart 33–39 ms (Node). Gerçek Word'de denenmedi.

### 2026-12-11 — Adım 11: şahıs kaydına kaynaklı bilgi

- Kullanıcı kararları: sıra (1) bilgi ekleme, (2) Word'de şahıs kartı, (3) masaüstü; tabakat
  için **A**, yani kendi nüshalarından yerel indeks (KI-097).
- Şahıslarım → Ayrıntı:
  - tarih rivayetleri; reddetmek silmez, geri alınabilir;
  - kaynaklı bilgiler: mezhep, ilmî gelenek, disiplin, şehir, kurum, biyografik kaynak, dış kimlik;
  - ekleme formu; kaynak kütüphaneden önerilir, cilt/sayfa, https adres ve kesinlik girilir;
  - mezhep ve gelenek kaynaksız eklenemez; dış kimlikler doğrulanır.
- Ekler `meta`'da durur (şema değişmedi) ve tam yedeğe girer. Çekirdek: `src/core/otorite/ek.ts`.
- Doğrulama: vitest 1129/1129; Künye smoke; gömülü Vefeyât smoke 167/167; bağımsız Vefeyât
  smoke 143/143; tip denetimi. Gerçek Word'de denenmedi.

### 2026-12-11 — Adım 11: Şahıslarım arayüzü

- Aynı dal (`claude/adim-11-otorite`; main'e birleştirilmedi). Kullanıcı kararı: dalda bekletilip
  arayüz bağlantısına geçildi.
- Künye içindeki Vefeyât'ın Katalog penceresinde Şahıslar tablosu ve Kendi şahıslarım tek listede.
  Her girdide Künye ID, köken, ihtilaf işaretli ölüm tarihi ve DİA bağlantısı var. Aynı adlı
  katalog kaydı yalnız öneriliyor; "Aynı kişi" ve "Farklı kişiler" kararları geri alınabilir, bu
  bilgisayarda kalıcı ve yedeğe giriyor.
- "Farklı kişiler" denen tablo kişisi Vefeyât'ta adaşının yanında ayrı seçenek oluyor.
- Şema değişmedi: kararlar `meta` deposunda. Otorite kodu ayrı parça (24,5 KB) ve yalnız liste
  çizilirken yükleniyor.
- Doğrulama: vitest 1122/1122; Künye smoke; gömülü Vefeyât smoke 161/161; bağımsız Vefeyât smoke
  143/143; tip denetimi.
- Ölçüm: 5.000 satırlık tabloda liste ~216 ms (Node, Linux). İç içe iki döngü bulunup giderildi
  (önce 313–379 ms).
- Yalın yıl düzeltmesi: hicrî olamayacak kadar büyük takvimsiz yıl (> 1450) artık milâdî okunuyor.
- Yeni sorunlar: KI-103…KI-105.

### 2026-12-11 — Adım 11 (Vefeyât ve Künye ID: ortak otorite çekirdeği)

- Dal `claude/adim-11-otorite` (origin/main f1fd75b üzerinde; main'e birleştirilmedi). Rapor:
  `docs/RAPOR-ADIM-11.md`; karar kaydı ADR-0006 (önerildi).
- İlk teknik öncelik olarak ortak şahıs ve eser kimliği ile katalog bütünleşmesi ortak çekirdekte
  (`src/core/otorite/`) kodlandı: 50 birim testi, tam vitest ve tip denetimi geçti.
- Ölçüm (`bench/otorite.ts`, Linux kabı): 7.934 DİA kaydı ~185 ms'de kuruluyor; tembel ilk arama
  0,5–0,7 ms. Word eklentisi otoriteyi henüz yüklemiyor.
- Arayüz yok: 11D (şahıs kartı), 11F (tabakat; KI-097 karar bekliyor) ve 11G (Atlas) planlandı.
  Yeni sorunlar KI-096…KI-102.

### 2026-12-11 — Adım 9 kapanışı

- Dal `claude/adim-9-tamamlama` (origin/main 90b28cf üzerinde; main'e birleştirilmedi). Rapor:
  `docs/RAPOR-ADIM-9.md`; elle deneme kılavuzu `docs/ADIM-9-DENEME.md`.
- 9A ve 9B kullanıcı onayıyla main'e birleştirildi (c4ee02c; simge 90b28cf). Aşağıdaki iki
  girdideki "birleştirilmedi" notu o güne kadarki durumdur.
- Giderilen: KI-094 (PDF indirmesi denetlenen IP'ye sabitlendi), KI-085 (sayfa düzeltmesinde
  önek). KI-089'a tanı çıktısı eklendi (sebep üretilemedi; 90b28cf yayını bu adımda düştü,
  yeniden çalıştırıldı).
- E3.06 ve E3.07: Gerçek ortam doğrulaması bekliyor (gerçek tarayıcı, Windows, gerçek kitap).

### 2026-12-11 — Adım 9B (E3.07 Künye Connector)

- Dal `claude/adim-9b-connector` (origin/main 5883605 üzerinde; main'e birleştirilmedi). Rapor:
  `docs/RAPOR-ADIM-9B.md`; kurulum: `connector/README.md`.
- MV3 tarayıcı eklentisi (Chrome/Edge; Firefox manifesti), sayfa üstverisinden künye (çekirdek),
  masaüstü köprüsünde "connector" kapsamı, mükerrer denetimi (artımlı kimlik dizini), güvenli PDF
  indirme, masaüstünde Connector paneli.
- `npx vitest run` 1030 test; Connector uçtan uca 25/25, masaüstü uçtan uca 27/27, smoke geçti.
- Denemede bulunup giderilen: Chromium'un eklenti GET isteğinde Origin göndermemesi (keşif POST);
  100.000 kayıtta ~1 sn'lik tam tarama (kimlik dizini). Yeni bulgular: KI-091…095.

### 2026-12-11 — Adım 9A (E3.06 PDF araştırma merkezi)

- Dal `claude/adim-9a-pdf` (origin/main f7909d8 üzerinde; main'e birleştirilmedi). Rapor:
  `docs/RAPOR-ADIM-9A.md`.
- PDF okuyucu (sekmeler, yan yana, küçük resimler, içindekiler, işaret/alt çizgi/açıklama/yer
  imi, PDF içinde arama, seçimden fiş), basılı/fiziksel sayfa eşlemesi, cilt ve eser bağlantısı,
  taşınabilir işaret dosyası, ayrı süreçte metin çıkarma ve tam metin dizini, isteğe bağlı OCR.
- Uçtan uca 38/38, Adım 8 uçtan uca 27/27. Ölçüm: `docs/BENCHMARKS.md` "PDF araştırma merkezi".
- Yeni bulgular: KI-081…088.
- Not: Adım 8 dalı kullanıcı onayıyla 2026-12-10'da main'e birleştirildi (f7909d8); aşağıdaki
  Adım 8 girdisindeki "birleştirilmedi" notu o güne kadarki durumdur.

### 2026-12-10 — Adım 8 (E3.03–E3.05 Künye Masaüstü ilk sürümü)

- Dal `claude/adim-8-kunye-desktop` (origin/main 28b3803 üzerinde; main'e birleştirilmedi).
  Rapor: `docs/RAPOR-ADIM-8.md`; dağıtım ve imza: `docs/MASAUSTU-DAGITIM.md`.
- Electron uygulaması (ana süreç, işçi süreç, sandbox'lı arayüz), kütüphane ve katalog servisleri,
  dosya paketiyle Word eşitlemesi, yedek/geri yükleme, onaylı güncelleme denetimi, Windows NSIS
  kurulum paketi ve CI'da kurulum/güncelleme/kaldırma denemesi.
- `npm test` 972 test; uçtan uca 27/27 (Linux kabı). Ölçüm: `docs/BENCHMARKS.md` "Künye Masaüstü".
- Yeni bulgular: KI-073…080. Paket yayımlanmadı, imzasız.

### 2026-12-10 — Adım 7 (E3.01, E3.02 ortak çekirdek ve masaüstü mimarisi)

- Dal `claude/adim-7-masaustu-mimari` (Adım 6 dalının üzerinde; main'e birleştirilmedi). Rapor:
  `docs/RAPOR-ADIM-7.md`; genel bakış `docs/MASAUSTU-MIMARI.md`; kararlar `docs/adr/` (hepsi
  2026-12-10'da kabul edildi; kabuk Electron).
- Çekirdek sınırı ölçüldü ve derlemede korunuyor; çekirdekte tek değişiklik arama puanlamasının
  dışa açılması (davranış aynı).
- Prototip: eşitleme çekirdeği, SQLite + FTS5, merkez–uç protokolü, güvenli yerel API, Electron ve
  Tauri kabukları. Eklentinin davranışı değişmedi.
- Yeni bulgular: KI-066 (Word'den yerel API'ye erişim denenmedi), KI-067 (ölçümler Linux'ta),
  KI-068 (Electron'un izinsiz sözlük indirmesi; prototipte giderildi), KI-069…072.
- KI-066 denemesi hazırlandı (`docs/KI-066-DENEME.md`): deneme kanalında "Masaüstü bağlantısı
  denemesi", Windows ve macOS için kurulumsuz masaüstü deneme uygulaması (CI yapıtı). Taklit
  ortamda (Chromium 153): yerel ağ erişimi izni olmadan istek gönderilmiyor, izinle tam tur
  başarılı, yabancı origin 403. Gerçek Word denemesi kullanıcıda; deneme kanalına çıkması için
  `main`'e birleştirme onayı gerekir.

### 2026-12-10 — Adım 6 (E2.02, E2.07 gerçek Word doğrulaması: hazırlık)

- Dal `claude/adim-6-gercek-word` (Adım 5 dalının üzerinde; main'e birleştirilmedi). Rapor:
  `docs/RAPOR-ADIM-6.md`.
- Gerçek Word'e erişim yok: hiçbir gerçek Word ölçümü yapılmadı. Kullanıcının uygulayacağı
  kılavuz, deneme paketi ve ölçüm aracı hazırlandı; E2.02 ve E2.07 "Gerçek ortam doğrulaması
  bekliyor".
- Yeni bulgular: KI-062 (çevrimdışı önbellek yok), KI-063 (ölçüm aracı Windows'ta denenmedi),
  KI-064 (Zotero karşılaştırmasında gömülü kaynaklar), KI-065 (LibreOffice dışa aktarımı).
- Kullanıcı Evre A'yı (önceki Künye ve Zotero) yaptı; ölçüm dosyaları henüz işlenmedi.
- Kullanıcı onayıyla: `v0.4.0-rc.1` → `4c908f6` (canlıdaki sürüm), `release.json` kökü bu etikete
  bağlar; Adım 5 ve Adım 6 main'e birleşir, deneme kanalı yeni motora geçer.

### 2026-12-10 — Adım 5 (E2.03–E2.05 artımlı atıf motoru)

- Dal `claude/adim-5-artimli-motor` (main'e birleştirilmedi). Rapor: `docs/RAPOR-ADIM-5.md`.
- Motor: citeproc'un artımlı API'si; Künye neyin değiştiğini kimlik, dipnot numarası ve citeproc
  girdisinin imzasıyla bulur. Eşdeğerlik testi tasarım sırasında iki gerçek farkı yakaladı (ad
  ekleyen ayrımlaştırma, değişen eserin sıralama anahtarı); ikisi tam çalışmaya dönüşle çözüldü.
- Ölçüm (aynı makine, önce/sonra): `docs/BENCHMARKS.md` "Adım 5". Gerçek Word ölçümü yok.
- Yeni bulgular: KI-057…KI-060.

### 2026-12-09 — Adım 4 (E2.01 performans laboratuvarı)

- Dal `claude/adim-4-performans`. Araçlar: `npm run bench:core`, `bench:word`, `bench:docx`;
  pencere içi kayıt (`src/addin/perf.ts`, Bilgi → Performans kaydı).
- Taban ölçüm (çekirdek, d3e527e/898f690; taklit Word, 85833ed): değişiklik olmayan güncelleme
  1.000 atıfta 2,2 sn, 5.000'de 51 sn, 10.000'de 130 sn, 20.000'de 508 sn; taklit Word s700'de her işlemden sonra
  22–40 sn ve o süre boyunca donma. Word gidiş-dönüşü işlem başına 2–3 (belge boyutundan bağımsız).
- Yeni bulgular: KI-051…KI-056. Optimizasyon yapılmadı; önerilen sıra BENCHMARKS'ta.
- Ölçüm sırasında pencere kaydında bir sayım hatası bulundu ve düzeltildi (yeniden kullanılan
  bağlamda gidiş-dönüş birden çok sayılıyordu; yalnız taklit Word'ü etkiliyordu).

### 2026-12-09 — Adım 3 (akademik doğruluk ve kararlı sürüm adayı)

- Dal `claude/adim-3-akademik` (main'e birleştirilmedi). Rapor: `docs/RAPOR-ADIM-3.md`.
- İSNAD: DİA cildi bir kez, ayn ve harf-i tarif yok sayılarak sıralama, Ansiklopedi-Web editörü,
  nesepli klasik adlar (KI-012), kısa/hadis atıfları (KI-037), yazmada varak; metin içinde "ts.",
  tam tarih, e-posta kaynakçası. Dipnotlu kılavuz farklarının gerekçesizi 0.
- Uyumluluk: dışa aktarım kayıp bildirimi; RIS bozuk DOI çökmesi, sayısal olmayan tarih kaybı,
  birleşen not satırları düzeltildi; yeniden içe aktarma kütüphanedeki not/etiket/alanları silmez;
  eşitleme atıf sistemi seçimini silmez; başka programda elle düzenlenmiş atıf korunur; HTML rapor
  notları temizlenir.
- Sürüm: kararlı/deneme kanalı, `docs/SURUM.md`, `docs/GERCEK-WORD-KONTROL.md`, sürüm 0.4.0-dev,
  aday etiketi `v0.4.0-rc.1` önerildi (konmadı).
- Testler: 850 birim, Künye smoke ve Vefeyât 152/152, `npm audit` 0, `report:isnad` geçti.

### 2026-12-09 — Adım 2 (güvenlik ve veri bütünlüğü)

- Dal `claude/adim-2-guvenlik` (main'e birleştirilmedi). Rapor: `docs/RAPOR-ADIM-2.md`.
- Giderilen P0: KI-021 (XSS), KI-003 ve KI-022 (belgede kütüphane, yabancı yedeğin sessiz birleşmesi). P0 KI-006 (performans) bu adımın konusu değil; E2'de.
- Giderilen P1: KI-001, KI-004, KI-024, KI-025, KI-026, KI-029. Açık P1: KI-005 (gerçek Word), KI-008 (kanal), KI-012 (İSNAD ad), KI-030 (lisans: kullanıcı kararı), KI-031 (ölçülecek).
- Testler: 820 birim, Künye smoke (yeni: XSS, CSP, mahremiyet, yedek, şema, çakışma, dipnot kayması, metin kutusu), Vefeyât 152/152.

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
