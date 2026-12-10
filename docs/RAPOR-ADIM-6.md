# Adım 6 raporu: gerçek Word ortamında performans doğrulaması (hazırlık)

Dal: `claude/adim-6-gercek-word` (Adım 5 dalı `claude/adim-5-artimli-motor` üzerinde; main'e
birleştirilmedi, canlıya alınmadı). İş paketleri: E2.02 (gerçek Word'de ölçüm), E2.07 (Zotero
karşılaştırması).

## Durum

**Gerçek Word'de hiçbir ölçüm ve deneme yapılmadı.** Bu ortamda Word yok ve kullanıcının
bilgisayarı bu oturuma bağlı değil. Bu yüzden Adım 6'nın bu bölümü, kullanıcının kendi Windows
bilgisayarında uygulayacağı **prosedürü ve araçları** hazırlar. E2.02 ve E2.07 statüsü
"Gerçek ortam doğrulaması bekliyor". Performans ve akademik doğruluk gerçek Word'de
doğrulanmadan Adım 6 tamamlanmış sayılmaz.

## Teslim edilenler

| Ne | Nerede |
| --- | --- |
| Kullanıcı kılavuzu: ne ölçülür, kurulum, kopyalar, adımlar, diğer senaryolar, kayıtların gönderilmesi, değerlendirme ölçütleri, araçsız ölçüm | `docs/GERCEK-WORD-PERFORMANS.md` (pakette `KILAVUZ.html`) |
| Deneme paketi (tek zip): 4 yapay belge, beklenen sonuçlar, ölçüm aracı, formlar | `npm run paket:gercek-word` → `dist/kunye-gercek-word-paketi.zip` (5,5 MB) |
| İşaretli deneme belgeleri: her senaryonun yeri belgede sarı ⟦K…⟧ satırıyla ve ne yapılacağıyla yazılı | `bench/docx.ts`, `bench/lib/realword.ts` |
| Yeni profil: ≈700 sayfa, tam 5.000 atıf (`s700-5000`) | `bench/docx.ts` |
| Her adımdan sonra hangi dipnotun ne olacağı (Künye'nin çekirdek motoruyla, adımlar birikerek) | `beklenen-s100/-s700-5000/-s1500.md` |
| Windows ölçüm aracı: Word yanıt yoklayıcısı (20 ms'de bir, ≥100 ms donmalar), Ctrl+Alt+Shift+1/2/3 işaretleri (başla / yazılabilir / tamam), bellek kaydı, yalnız belge odaktayken yazan otomatik yazım; kurulum ve yönetici izni gerektirmez, ağa bağlanmaz | `bench/gercek-word/` |
| Kayıtların özeti (BENCHMARKS tablosu biçiminde) | `scripts/olcum-ozet.mjs` |
| Boş sonuç tabloları ve yöntem | `docs/BENCHMARKS.md` "Gerçek Word" |
| Pencere kaydı: 300 → 2.000 işlem, saat başlangıcı (`timeOrigin`) | `src/addin/perf.ts` |
| Testler | `test/realword.test.ts` (10) |

### Senaryoların karşılığı

| İstenen | Kılavuzda |
| --- | --- |
| 700 sayfa, 5.000 atıf | `s700-5000`, bütün adımlar, Künye 3, Zotero en az 2 tekrar |
| 1.500 sayfa stres | `s1500` (10.500 atıf) ve `s1500-yogun` (20.000), seçilmiş adımlar |
| Başa, ortaya, sona yeni dipnot | K1, K2, K3 |
| İlk atıftan önce yeni atıf | K4 (eserin eski ilk atfı kısalır) |
| İlk atfı silme | K5 (sonraki atıf tam olur) |
| Dipnotu taşıma | K6 (paragraf dipnotlarıyla belgenin %20'sinden %85'ine) |
| Cilt ve sayfa değiştirme | K7 |
| Birden fazla kaynak | K8 |
| Kaynakça güncelleme | K11 |
| Word'ü kapatıp açma | R1, R2 (hazırlık bitmeden dipnot), 5.6 (Hızlı yazımda bekleyenler) |
| Uzun süre kesintisiz yazım | 5.2: 10 dk otomatik yazım; eklentisiz taban çizgisiyle |
| İnternetsiz çalışma | 5.3: pencere açıkken bağlantı kesilince; Word bağlantısız açılınca |
| OneDrive | 5.4: Otomatik Kaydetme açık belge |
| Elle düzenlenmiş dipnotlar | K9 (kullanıcı düzenler), K10 (belgede önceden elle düzeltilmiş) |

### Zotero karşılaştırmasının adilliği

- **Aynı belge içeriği:** belgeler atıfları yaygın kaynak yöneticisi alanları olarak taşır.
  Zotero onları doğrudan kullanır; Künye "Künye atıflarına çevir" ile çevirir. İki program aynı
  dipnotlar, aynı eserler, aynı sayfa bilgileriyle başlar.
- **Aynı stil ailesi:** İSNAD 2 dipnotlu. Künye'nin İSNAD düzeltmeleri yüzünden metinler birebir
  aynı olmaz; doğruluk beklentileri yalnız Künye içindir.
- **Kipler:** ana tablo tam otomatik (Künye Akıllı güncelleme ↔ Zotero "Atıfları otomatik
  güncelle" açık). Künye Hızlı yazım ve Zotero'nun otomatik güncellemesi kapalı hali ayrı
  tabloda; eşdeğer sayılmaz.
- **Önceki ve yeni Künye** aynı deneme kanalında (ayrı kütüphane, kullanıcının asıl
  kütüphanesine dokunmaz). Çevirme iki evrede de dolu kütüphaneyle ölçülür (ısınma kopyası).
- Sınır: Zotero gömülü kaynaklarla çalışır (kullanıcının Zotero kütüphanesi kirlenmesin diye,
  KI-064).

### Doğruluğun gerçek Word'de denetlenmesi

- Beklenen metinler, belgenin alan kodlarından pencerenin çevirmesiyle aynı yoldan
  (`parseZoteroField`, `fromCsl`) kurulan durumla Künye'nin motorundan üretilir. Bu taklit
  çevirmenin, üreticinin kendi verisiyle aynı metni verdiği testlidir. Word'de bir fark çıkarsa
  ya Word katmanında ya gerçek çevirmede bir hata vardır.
- Testte her adımın beklenen etkisi denetlenir: K4'te eski ilk atıf kısalır, K5'te sonraki atıf
  tam olur, K6'da ikisi birden, K7'de yalnız o atıf, K8'de iki kaynaklı tek dipnot, K9/K10 sona
  kadar korunur.
- Gerçek Word'de ek güvence: yeni Künye'nin Nihai denetimi artımlı sonuçla tam hesap arasındaki
  farkı sayar (0 olmalı).

## Bulunan sınırlar

- **KI-062 (P2):** Künye'nin çevrimdışı önbelleği yok. Pencere açıkken bağlantı kesilirse atıf
  eklenebilmeli; Word bağlantısız açılırsa pencerenin yüklenmesi WebView2'nin önbelleğine kalmış.
  Bu adımda giderilmedi (ayrı bir iş: service worker ve sürüm güncelleme düzeni); kılavuzda iki
  durum da sınanıyor.
- **KI-063 (P2):** Ölçüm aracı Windows'ta hiç çalıştırılmadı. Kod C# 5 derleyicisiyle ve
  PowerShell 7 ile derlendi/ayrıştırıldı; Win32 çağrıları denenmedi. Kılavuz önce iki dakikalık
  araç denemesini, çalışmazsa kronometre formunu öngörür.
- Araç Word'ün arayüzünün yanıt verip vermediğini ölçer; Word yanıt verse de belge başka bir
  programın penceresiyle kilitli olabilir. "Yazılabilir an" için esas olan kullanıcının işaretidir
  (±0,3 sn), bu yüzden tekrarlar ve ortanca.
- **KI-065 (P3):** LibreOffice (Word değil) `s700-5000`'ü eksiksiz açıyor ama doğrudan PDF'e
  aktarırken çöküyor; parçalara bölünce sorun kayboluyor, sayfa dizilişine bağlı bir LibreOffice
  hatası olduğu sanılıyor. Word'deki durumu bilinmiyor; pakette yedek `s700.docx` (4.900 atıf) var.
- Önceki Künye'nin kaydı son 300 işlemi tutar ve saat başlangıcını yazmaz; kılavuz kaydı her
  belge ve program için ayrı kopyalatır.

## Kullanıcıya düşen sıra

1. Paketi açın, **araç denemesini** yapın (kılavuz 5.1).
2. **Evre A — önceki Künye ve Zotero:** deneme kanalındaki Künye bugün Adım 4 sürümüdür
   (`1db7a6a`; 2026-12-10'da yapıldı, o sırada yayımlanan `4c908f6`'nın atıf motoru ve penceresi
   `1db7a6a` ile aynıydı, aradaki değişiklikler yalnız katalogdu). s700-5000'de bütün adımlar, s1500'de seçilmişler; Zotero aynı adımlarla.
3. Evre A bitince **yeni Künye'yi deneme kanalına almak için onayınız** gerekir (aşağıda).
4. **Evre B — yeni Künye:** aynı adımlar, ayrıca Hızlı yazım ve 5.2–5.6.
5. Kayıtları gönderin; özetlenip `docs/BENCHMARKS.md`'ye işlenir. Sonuçlara göre Adım 6 ya
   tamamlanır ya da bulunan sorunlar giderilir.

## Kullanıcı onayı gerekenler

- **Yeni Künye'nin deneme kanalına alınması (Evre B için).** Deneme kanalı `main`'den yayımlanır,
  kök (kararlı) de `release.json` boşken `main`'dir. Önerilen yol:
  1. `v0.4.0-rc.1` etiketini canlıdaki sürüme koymak ve `release.json`'a yazmak: kök aynı kodla
     kalır (görünen sürüm adı `0.4.0-rc.1` olur). Onaydan sonra main katalog güncellemeleriyle
     `4c908f6`'ya ilerlemişti; `1db7a6a`'ya etiket kökü geri götüreceği için kullanıcı
     `4c908f6`'yı seçti (2026-12-10);
  2. Adım 5 ve Adım 6 dallarını `main`'e birleştirmek: deneme kanalı yeni motora geçer.
  Böylece kendi tezinizde kullandığınız kararlı Künye değişmez. Evre A'yı birleştirmeden **önce**
  yapmanız gerekir; birleştirmeden sonra deneme kanalında önceki sürüm kalmaz.
- Önceki adımlardan bekleyenler: `v0.4.0-rc.1` etiketi (yukarıdakiyle aynı karar) ve gerçek Word
  doğrulaması (bu kılavuz).
