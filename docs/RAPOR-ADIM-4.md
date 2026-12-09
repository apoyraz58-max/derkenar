# Adım 4 raporu: performans laboratuvarı

Dal: `claude/adim-4-performans` (`claude/adim-3-akademik` üzerine; main'e birleştirilmedi,
canlıya alınmadı). İş paketi E2.01. **Bu adımda optimizasyon yapılmadı**; bütün sayılar
mevcut sistemin taban ölçümüdür.

## Teslim edilenler

| Teslim | Yer |
| --- | --- |
| Çekirdek motor benchmarkı (100–20.000 atıf; 1k/10k/50k kütüphanede arama) | `bench/core.ts`, `npm run bench:core` |
| Taklit Word benchmarkı (pencerenin kendisi, Chromium + sahte Office.js) | `bench/fakeword.ts`, `npm run bench:word` |
| Gerçek Word deneme belgeleri (100–1.500 tahmini sayfa, 700–20.000 dipnot) | `bench/docx.ts`, `npm run bench:docx` → `dist/bench-docs/` |
| Tohumlu derlem, istatistik, ortam kaydı | `bench/lib/` |
| Pencere içi ölçüm kaydı (Word / Künye süresi ayrı, gidiş-dönüş sayısı) | `src/addin/perf.ts`; Bilgi → Performans kaydı |
| Gerçek Word ölçüm protokolü | `docs/GERCEK-WORD-OLCUM.md` |
| Taban ölçüm, darboğazlar, önerilen sıra | `docs/BENCHMARKS.md` |
| Ham sonuçlar (JSON + Markdown, ortam ve commit ile) | `bench/results/` |

## İncelenen dosyalar ve ölçüm noktaları

- `src/core/docstate.ts`: `planRefresh` evre süreleri (sıra, eserler, citeproc atıfları,
  karşılaştırma, kaynakça); isteğe bağlı parametre, davranış aynı.
- `src/addin/word.ts`: belge ayarı kaydı (`saveAsync`) ölçülür. Okuma (`locate`) 2–3 gidiş-dönüş,
  güncelleme 3, ekleme 2: belge boyutundan bağımsız (taklit Word'de sayıldı).
- `src/addin/pane/document.ts`: güncelleme kaydı (okuma, plan, yazma, ayar, evreler), izleyici
  okuması.
- `src/addin/pane/cite.ts`: arama, önizleme (eserlerin motora verilmesi + biçimleme), ekleme
  (Word'e yazma, ardından güncelleme).
- `src/addin/pane/core.ts`: IndexedDB yükleme/yazma, CustomXML kütüphane kopyası.
- `src/addin/pane/builtin.ts`: yerleşik katalog araması.

## Taban ölçümün özeti

Ortam: Linux kapsayıcı, Intel Xeon 2,30 GHz × 4, 15,7 GB; Node 22.23.4; Chromium 153. Gerçek
Word'de ölçüm yok.

| | 100 / s100 | 1.000 | 3.000 / s300 | 5.000 / s700 | 10.000 / s1000 | 20.000 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Çekirdek: değişiklik olmayan güncelleme (ort.) | 86 ms | 2,2 sn | 19 sn | 51 sn | 130 sn | 508 sn |
| Çekirdek: atıf önizleme (ort.) | 11 ms | 106 ms | 335 ms | 533 ms | 1,1 sn | 1,8 sn |
| Taklit Word: yeni dipnot → güncelleme (ort.) | 0,8 sn | — | 5,6 sn | 40 sn | 35 sn (s1000) | — |
| Taklit Word: en uzun donma | 1,2 sn | — | 7,9 sn | 56 sn | 92 sn (s1000) | — |
| Atıf durumu JSON'u: çekirdek (taklit Word belge ayarı) | 26 KB (188 KB) | 276 KB | 837 KB (554 KB) | 1,4 MB (1,3 MB) | 2,9 MB (1,9 MB) | 5,1 MB |

Darboğazlar (ayrıntı BENCHMARKS): (1) her güncellemede bütün atıfların citeproc ile yeniden
biçimlenmesi, değişiklik olmasa da (KI-006); (2) güncellemenin ana iş parçacığını tek parça
dondurması (KI-051); (3) önizlemenin belge boyutuyla doğrusal büyümesi (KI-052); (4) güncelleme
süresinin değişkenliği, açılıştaki güncellemenin en yavaş olması (KI-053, incelenecek); (5) kaynakça düğmesinin tam güncelleme
yapması (KI-054); (6) tek parça belge ayarı (KI-007); (7) 50.000 kayıtlık kütüphanede arama
(KI-055).

Darboğaz olmadığı ölçülenler: izleyici okuması, gidiş-dönüş sayısı, durum JSON'u, CustomXML
kopyası, belge denetimi, pencerenin kendi açılışı.

Önerilen sıra: boş güncellemeyi atlamak → artımlı biçimleme → işi ana iş parçacığından almak →
önizlemeyi belgeden ayırmak → güncelleme süresindeki değişkenliğin incelenmesi → kaynakça önbelleği → belge ayarı
(gerçek Word ölçümünden sonra) → büyük kütüphanede arama.

## Sınırlar ve dürüstlük notları

- **Sayfa sayısı tahmindir** (sayfada 260 sözcük, 7 dipnot). Maliyeti belirleyen atıf sayısı
  kesindir; sayfa sayısı Word'de doğrulanmalıdır (`docs/GERCEK-WORD-OLCUM.md`).
- Taklit Word'de Word süresi ≈0'dır; gerçek Word'ün gidiş-dönüş süresi, binlerce atıfın yazılması,
  `saveAsync`, dizgi ve dosya büyümesi bilinmiyor (KI-056).
- Büyük boyutlarda örneklem küçüktür (n = 1–4); P95 orada en kötü değere eşittir.
- Denetimdeki eski ölçüm (1.000: 1,3 sn) başka üreticiyle ve tek kaynaklı dipnotlarla yapılmıştı;
  sayılar doğrudan karşılaştırılamaz (AC-E2.01-4 kısmen).
- Ölçüm kapsayıcıda yapıldı; başka iş yükü yokken ardışık çalıştırıldı. Aynı makinede tekrarlarda
  ±%10–20 oynama görüldü (ör. s100 ilk güncelleme 0,9–1,1 sn).
- Ölçüm sırasında pencere kaydında bir sayım hatası bulundu ve düzeltildi (704025d: taklit
  Word'ün yeniden kullandığı bağlamda gidiş-dönüşler birden çok sayılıyordu); hatalı çalıştırmanın
  sonuçları kayda konmadı. Taklit Word aracı s700'de bir zaman aşımıyla yarıda kalınca araç
  düzeltildi ve ölçüm baştan yapıldı (85833ed).

## Testler

- `npm run typecheck` (bench dahil) temiz; `npm test` 850/850; `npm run smoke` 152/152 (taklit
  Word); `npm audit` 0 uyarı.
- Ölçüm kaydı yalnız süre ve sayı tutar (belge metni, sorgu, kütüphane verisi yok), yalnız bellekte
  durur ve kullanıcı kopyalamadıkça hiçbir yere gitmez.
- Gerçek Word'de hiçbir şey denenmedi.

## Kullanıcı onayı gerekenler

1. Adım 3 dalının (`claude/adim-3-akademik`) main'e birleştirilmesi, `v0.4.0-rc.1` etiketi ve
   gerçek Word denemesi hâlâ onay bekliyor. Bu dal onun üzerine kurulu.
2. Bu dalın birleştirilmesi (pencereye "Performans kaydı" bölümü ekler; davranış değişmez).
3. Gerçek Word ölçümü: `docs/GERCEK-WORD-OLCUM.md` adımlarıyla, tercihen s300 ve s700 belgeleriyle.
