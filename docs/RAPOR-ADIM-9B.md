# Adım 9B raporu — Künye Connector (test ve performans)

- **Tarih:** 2026-12-11
- **Dal:** `claude/adim-9b-connector` (origin/main 5883605 üzerinde). 2026-12-11'de kullanıcı
  onayıyla `main`'e birleştirildi (c4ee02c). Sonraki düzeltmeler ve kapanış: `docs/RAPOR-ADIM-9.md`
- **İş paketi:** E3.07 Künye Connector. 9A (PDF araştırma merkezi, E3.06) ayrı dalda ve ayrı
  raporda (`docs/RAPOR-ADIM-9A.md`); iki paket birbirinden bağımsız birleştirilebilir.
- **Kabul kriterleri:** `docs/ACCEPTANCE.md` AC-E3.07-1…10.
- **Sınanan ortam:** Linux kabı (Node 22.23, Electron 45.7.0, Playwright'ın Chromium'u, Xvfb).
  GitHub CI'da (run 48842135718) Linux işinde Connector tip denetimi ve uçtan uca denemesi geçti;
  aynı koşuda masaüstü Windows ve macOS işleri de geçti (Connector denemesi yalnız Linux'ta
  çalışır). **Chrome ve Edge'in kurulu sürümlerinde, Windows'ta ve Firefox'ta denenmedi** (KI-091).

## Ne yapıldı

| Teslim | Yer |
| --- | --- |
| Sayfa üstverisinden künye adayları (Highwire, DC, JSON-LD, COinS, PRISM; OG yalnız son çare, düşük güven); her alanın kaynağı; DİA adresi tanıma | `src/core/sayfa-kunye.ts` (çekirdek, platformdan bağımsız) |
| Tarayıcı eklentisi (MV3): sayfa okuma, düzenlenebilir form, katalog önerisi, mükerrer uyarısı, kaydetme, dosya/pano yedeği, eşleştirme | `connector/` (`manifest.json`, `src/popup.ts`, `src/sayfa.ts`, `src/kopru.ts`) |
| Masaüstü tarafı: aday denetimi (kütüphane + yerleşik DİA/makale/kitap kataloğu), mükerrersiz kaydetme | `desktop/kutuphane/connector.ts` |
| Kütüphane kimlik dizini (DOI, ISBN, başlık → kayıt), artımlı | `desktop/kutuphane/kimlik-dizini.ts`, `identityKeys` (`src/core/library.ts`) |
| Yerel API'de "connector" kapsamı, eklenti origin'leri, `/connector/denetle`, `/connector/kaydet` | `desktop/yerel-api/sunucu.ts` |
| Güvenli PDF indirme (özel adres engeli, yönlendirme denetimi, `%PDF-`, boyut sınırı, çerezsiz) | `desktop/kutuphane/guvenli-indirme.ts` |
| Masaüstü bağlantısı: köprü (varsayılan kapalı), eşleştirme, istemci listesi, Eşitleme sekmesinde panel | `desktop/app/src/ana/kopru.ts`, `main.ts`, `isci.ts`, `arayuz/uygulama.ts` |

### Mimari kurallar ve nasıl sağlandıkları

- **Word eklentisi etkilenmez.** Connector masaüstüne kaydeder; Word eklentisi masaüstüne
  bağlı değildir (ADR-0004 ek kararı). Eklentiye gelen künye, periyodik eşitleme kurulunca
  (E3.05) ya da dosya ile gider.
- **Ortak çekirdek:** çıkarma kuralları `src/core/sayfa-kunye.ts`'te; eklenti ve testler aynı
  kodu kullanır. Mükerrer kuralları `findDuplicates`/`sameAs` ile aynıdır (`identityKeys`).
- **En az yetki:** eklenti yalnız `connector` kapsamı alır (kütüphaneyi okuyamaz, eşitleme
  yapamaz); Word eklentisi `connector` kapsamı alamaz; jeton eşleştirildiği eklenti origin'ine
  bağlıdır. PDF indirmesi eklentide değil masaüstü ana sürecindedir.
- **Uydurma yok:** sayfada olmayan alan yazılmaz; üstverisi olmayan sayfada künye kurulmaz;
  yalnız başlık bulunan sayfa ve DİA adresi "düşük güven" uyarısıyla gösterilir.

## Testler

| Katman | Sonuç | Yer |
| --- | --- | --- |
| Çıkarma (gerçek DergiPark ve DİA sayfası üstverisi dahil) | 19/19 | `test/connector/sayfa-kunye.test.ts` |
| İzin ve ağ denetimi (manifest, kaynak, derlenmiş paket) | 8/8 | `test/connector/izinler.test.ts` |
| Masaüstü denetim/kaydetme, katalog önerisi, kimlik dizininin artımlı güncellenmesi | 6/6 | `test/masaustu/connector.test.ts` |
| Köprü: kapsam, origin bağlama, Word'ün connector alamaması, POST keşfi | 6/6 | `test/masaustu/kopru.test.ts` |
| Güvenli indirme (özel adres, yönlendirme, imza, boyut, zaman aşımı) | 19/19 | `test/masaustu/guvenli-indirme.test.ts` |
| Bütün birim testleri | 59 dosya, 1030/1030 | `npx vitest run` |
| Tip denetimi (Künye, bench, Vefeyât, masaüstü, Connector) | Geçti | `npm run typecheck` |
| **Uçtan uca:** paketlenmemiş eklenti gerçek Chromium'da + derlenmiş masaüstü gerçek Electron'da | 25/25 (son biçimi 2 koşu; önceki biçimleri 5 koşuda geçti) | `connector/test/uctan-uca.mjs` |
| Masaüstü uçtan uca (regresyon) | 27/27 | `desktop/app/test/uctan-uca.mjs` |
| Word eklentisi smoke (taklit Word) + Vefeyât | Geçti, Vefeyât 152/152 | `npm run smoke` |

Uçtan uca denemede denenenler: köprünün varsayılan kapalı olması ve ayardan açılması; DergiPark
makalesi sınama sayfasından künyenin okunması (DOI, dergi); masaüstü yokken kaydet düğmesinin
olmaması ve "Dosya olarak indir"in Künye yedeği vermesi; yanlış kodla eşleşmeme, doğru kodla
eşleşme; başlık düzeltilip kaydetme ve masaüstünde tek kaydın DOI ve dergiyle oluşması; ikinci
açılışta "zaten var" uyarısı ve ikinci kayıtta yeni kayıt açılmaması; PDF seçeneğinin varsayılan
kapalı olması ve 127.0.0.1'deki PDF'nin indirilmemesi (künye çoğalmadan kalır); künyesiz sayfada
uyarı; bağlantı kaldırılınca eklentinin eşleşmeyi unutması; ayar kapatılınca portun kapanması;
eklenti penceresinin yalnız kendi dosyalarına ve 127.0.0.1 köprüsüne istek atması; konsolda betik
hatası olmaması.

**Otomasyonun yapamadığı iki adım** (deneme bunları atlar, gerçek tarayıcıda elle denenmeli):
araç çubuğu simgesine tıklamak (deneme, pencereyi etkin sekme sınama sayfasıyken arka planda
yeniden yükler) ve 127.0.0.1 izin istemi (deneme paketinin manifestinde bu izin baştan
verilir; yayımlanan manifest değişmez). "Panoya kopyala" uçtan uca denenmedi.

### Denemede bulunan ve giderilen sorunlar

1. **Eklenti masaüstünü bulamıyordu.** Chromium, 127.0.0.1 izni olan eklentinin GET isteğine
   `Origin` başlığı eklemiyor (POST'a ekliyor); köprü origin'siz isteği reddettiği için keşif
   başarısızdı. Origin denetimi gevşetilmedi (var olan test bunu şart koşuyor): `/merhaba` POST'u
   da kabul eder, eklenti keşfi POST ile yapar (08e4499).
2. **Mükerrer denetimi büyük kütüphanede yavaştı.** Her denetim ve kaydetme bütün kütüphaneyi
   JSON olarak tarıyordu: 100.000 kayıtta ~0,93–0,99 sn, katalog önerisi başına bir tarama
   daha. Artımlı kimlik dizini eklendi (86de42a): ilk kullanımda bir kez kurulur, sonra yalnız
   `records.seq`'i büyük kayıtlar okunur. Düzenleme, çöp ve eşitlemeyle gelen kayıt testli.

## Performans

Ortam: bu Linux kabı; kullanıcının bilgisayarında ölçülmedi. Word'le ilgisi yoktur (Connector
Word'ün yoluna girmez).

| Ölçüm | Sonuç |
| --- | --- |
| Çıkarma, gerçek DergiPark makalesi (ortanca, 200 tekrar, 2 koşu) | 0,10–0,17 ms (ilk çağrı 11–12 ms) |
| Çıkarma, toplama sınırını dolduran sayfa (500 meta, 20 JSON-LD, 100 COinS) | 3,3–5,3 ms |
| Pencere açılışı → form hazır (eşleşmemiş, sayfa içinden, 4 koşu) | 58–93 ms |
| Pencere açılışı → form hazır (eşleşmiş) / "zaten var" uyarısı | 31–37 ms / 51–68 ms |
| Kaydet → sonuç (eklenti → köprü → işçi → geri) | 117–160 ms |
| Mükerrer kaydet → sonuç | 5–8 ms |
| 100.000 kayıt: ilk denetim (dizin kurulumu dahil) | 1,43–1,54 sn; RSS +30–35 MB |
| 100.000 kayıt: denetim, yeni aday / kütüphanede olan (ortanca) | 0,16–0,20 ms / 0,19–0,42 ms |
| 100.000 kayıt: kaydetme yeni / mükerrer (ortanca) | 0,10–0,16 ms / 0,06–0,12 ms |
| Dizinden önce (aynı ölçüm) | denetim ~0,93 sn, kaydetme ~0,99 sn |
| Eklenti paketi | `popup.js` 58 KB (küçültülmüş), toplam 61 KB |

Masaüstü ölçümünde yerleşik katalog yoktu (`remote: null`, boş klasör): katalog araması
maliyeti bu tabloda değildir; uçtan uca süreler masaüstünün paketlenmiş verisiyle ölçüldü.
İlk denemede "kaydet" 1,1 sn, mükerrer 3 sn görünmüştü: pencere arka plan sekmesindeyken
Chromium Playwright'ın bekleme döngüsünü yavaşlattığı içindi; süreler sayfa içinden
(MutationObserver, `performance.now`) ölçülünce yukarıdaki değerler çıktı.

## Güvenlik ve veri bütünlüğü

- Eklenti izinleri ve ağ erişimi testle sabit (manifest, kaynak ve derlenmiş pakette tek `fetch`,
  yalnız 127.0.0.1; `eval`, `XMLHttpRequest`, `WebSocket`, `sendBeacon` yok). CSP `script-src 'self'`.
- Sayfadan gelen veri `textContent`/öznitelik ile yazılır (`innerHTML` yok); toplama sınırlı
  (500 meta, 20 JSON-LD, 100 COinS); `citation_reference` okunmaz.
- Köprü: yalnız 127.0.0.1, Host denetimi, eşleştirme kodu (2 dk, 5 deneme, tek kullanımlık),
  HMAC kanıtı, origin'e bağlı jeton; eklenti `connector` dışında kapsam alamaz.
- PDF: yalnız http(s), her yönlendirmede ad çözümü ve özel adres engeli, en çok 5 yönlendirme,
  `%PDF-` imzası, 200 MB sınırı, çerez gönderilmez. Uçtan uca denemede 127.0.0.1 PDF'si reddedildi.
- Kayıtta anahtar yeniden üretilir, künye `cleanBackupItem`'dan geçer; mükerrerde var olan kayda
  yalnız sayfa adresi bağlantı olarak eklenir (alanları değişmez).

## Kalan sorunlar

KI-091…KI-095 (`docs/KNOWN-ISSUES.md`): gerçek tarayıcılarda ve Firefox'ta denenmedi; yazar
adı bölme; DOI/ISBN çevrimiçi çözümleme yok; PDF indirmesinde ad çözümü ile bağlantı arasındaki
DNS yeniden bağlama payı (sonradan giderildi, `docs/RAPOR-ADIM-9.md`); kimlik dizininin ilk kurulum maliyeti.

## Bağımsız denetim için

```bash
npm run typecheck && npx vitest run
npm run build:connector && (cd desktop/app && node derle.mjs)
node connector/test/uctan-uca.mjs      # 25 denetim
node connector/test/olc.mjs 100000
```

Elle denenecekler: Chrome ve Edge'de paketlenmemiş yükleme, araç çubuğundan açma, izin istemi,
DergiPark, DİA, bir yayıncı (ör. Brill, Springer), bir açık arşiv (DSpace) ve bir kütüphane
kataloğu (COinS) sayfası; Firefox 128+.
