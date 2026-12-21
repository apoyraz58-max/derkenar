# Test raporu

Her çalıştırma tarih, commit ve ortamla yazılır; en yeni üstte. "Taklit Word" = Chromium +
sahte Office.js (Word gecikmesi ve Word'e özgü davranış yok). Gerçek Word sonuçları ayrı
bölümdedir ve yalnız gerçekten yapılan denemeler yazılır.

## Otomatik testler

### 2026-12-10 — Adım 6 (dal `claude/adim-6-gercek-word`)

- **Gerçek Word'de hiçbir test ya da ölçüm yapılmadı** (erişim yok). Kullanıcı için kılavuz,
  paket ve ölçüm aracı hazırlandı; E2.02 ve E2.07 "Gerçek ortam doğrulaması bekliyor".
- Yeni `test/realword.test.ts` (10 test): senaryo planı, taklit çevirmenin üreticinin verisiyle
  aynı metni vermesi, her adımın beklenen etkisi (K4 eski ilk atıf kısalır, K5 sonraki tam olur,
  K6, K7, K8, K9/K10 korunur).
- Ölçüm aracı: C# kodu C# 5 derleyicisiyle (mcs, Windows PowerShell 5.1'in dil düzeyi) ve
  PowerShell 7'nin `Add-Type`'ıyla derlendi; betik PowerShell ayrıştırıcısında hatasız. Windows'ta
  çalıştırılmadı (KI-063).
- Deneme belgeleri: XML geçerli; LibreOffice (Word değil) s100, s300, s500, s700'ü PDF'e dizdi.
  `s700-5000` eksiksiz açılıyor ama doğrudan PDF dışa aktarımında LibreOffice çöküyor; ikiye bölme
  denemesi içerik değil sayfa dizilişine bağlı olduğunu gösteriyor (KI-065). Pakete yedek `s700` eklendi.
- Özet betiği örnek kayıtlarla denendi.

### 2026-12-10 — Adım 5 (dal `claude/adim-5-artimli-motor`)

- `npm run typecheck` temiz; `npm test` 873 test geçti (44 dosya; yeni `test/incremental.test.ts`:
  23 eşdeğerlik ve kenar durumu testi, İSNAD kılavuz örnekleri dahil); `npm run report:isnad`
  değişmedi.
- `npm run smoke` (taklit Word, Chromium): 152/152; Hızlı yazım (geçici atıf, bekleyen bildirimi,
  belge ayarında saklanması, "Şimdi kesinleştir") ve Nihai denetim ("hepsi aynıydı") adımları
  eklendi.
- Benchmark: `bench:core` 100/1.000/3.000/5.000 ve `bench:word` s100–s700, önce (`1db7a6a`) ve
  sonra aynı makinede. Sonuçlar `docs/BENCHMARKS.md`, ham kayıt `bench/results/`.
- Eski motorda yazar adı değişince kaynakça sırasının bayat kaldığı `1db7a6a` üzerinde yeniden
  üretildi (KI-061); bu dalda test altında.
- Gerçek Word'de bu adımın hiçbir ölçümü ya da denetimi yapılmadı.

### 2026-12-09 — Adım 4 (dal `claude/adim-4-performans`)

- `npm run typecheck` temiz (artık `bench/` dahil); `npm test` 850 test geçti (43 dosya);
  `npm audit` 0 uyarı; `npm run build` kararlı kanal.
- `npm run smoke` (taklit Word, Chromium): 152/152; ortak sahte Office.js (`scripts/fakeword.mjs`)
  ve pencere ölçüm kaydı smoke'u bozmuyor.
- Benchmark araçları çalıştı: `bench:core` (100–5.000, 10.000, 20.000), `bench:word` (s100–s700,
  s1000, 1k/10k/50k kütüphane, 25 ms gecikmeli s100), `bench:docx` (7 profil). Sonuçlar
  `docs/BENCHMARKS.md`, ham kayıt `bench/results/`.
- Deneme belgeleri: XML geçerli, 700 dipnotun 700'ünün alan kodu JSON olarak okunuyor (s100). Word'de
  açılmadı.
- Gerçek Word'de bu adımın hiçbir ölçümü ya da denetimi yapılmadı.

### 2026-12-09 — Adım 3 (dal `claude/adim-3-akademik`)

- `npm run typecheck` temiz; `npm test` 850 test geçti (43 dosya); `npm audit` 0 uyarı.
- `npm run build` (kararlı) ve `CHANNEL=deneme SHARED_DATA=../ npm run build` (deneme: ayrı Id,
  "Künye (deneme)", `data/` yok, 65 MB) ve `RELEASE_VERSION=0.4.0-rc.1 npm run build` yerelde.
- `npm run smoke` (taklit Word, Chromium): 152/152.
- `npm run report:isnad`: dipnotlu 414 karşılaştırma (282 birebir, 40 dizgi, 92 farklı; 94 fark
  gerekçeli, gerekçesiz 0); kaynakça 138/144; metin içi 257/324 (87 eşleştirilemedi, 67 fark
  gerekçesiz, KI-045); serbest künye 149/150, yazar 114/115, cilt 28/32, sayı 16/19.
- Yeni birim testleri: `isnad-checklist` (20), `exportloss` (9), dontUpdate.
- Gerçek Word'de bu adımın hiçbir denetimi yapılmadı; Pages iş akışı çalıştırılmadı.

### 2026-12-09 — Adım 2 (dal `claude/adim-2-guvenlik`)

- `npm run typecheck` temiz; `npm test` 820 test geçti; `npm audit` 0 uyarı.
- `npm run smoke` (taklit Word, Chromium): Künye geçti, Vefeyât gömülü 152/152. Yeni denetimler:
  34 XSS vektörü, CSP satır içi betiği engelliyor, pencerede güvensiz adres yok; belgeye varsayılan
  yedek yazılmıyor, değişmeyen yedek yeniden yazılmıyor, yabancı yedek onaysız eklenmiyor, teslim
  temizliği; IndexedDB v1→v2 yükseltmesinde yedek ve geri dönüş, bölünemez yazım; API anahtarı düz
  metin değil; eşitleme çakışması; tam yedek içeriği; bozuk yedek reddi; dipnot kayması; metin kutusu.
- Birim: `privacy`, `backup` (20.000 kayıt), `safeurl`, `xmlsafety` (XXE, milyar kahkaha).
- Mac kurulum betiği sahte `curl` ile: doğru manifest kabul, yanlış adresli manifest ret.
- Gerçek Word'de bu adımın hiçbir denetimi yapılmadı.

### 2026-12-09 — Bağımsız CI smoke (be45df2)

GitHub Actions [48344827437](https://github.com/apoyraz58-max/derkenar/actions/runs/48344827437): `core` (typecheck, test, build) ve yeni
`smoke` işi (Künye smoke, Vefeyât gömülü 152/152; döküm ölçümü 3.000 paragraf 495 ms, en uzun
donma 119 ms, CI makinesinde) geçti.

### 2026-12-09 — E1.01 denetimi (commit 32742c7)

Taban sonuçlarla aynı: typecheck, 773/773 test, build, Künye smoke, 152/152 ve 143/143 Vefeyât
smoke geçti. `npm run report:isnad`: 5/7 rapor geçti, 2'si `REPORT` değişkeni olmadığı için düştü
(KI-036); depodaki rapor dosyaları yeniden üretimde değişmedi. `npm audit` (geliştirme dahil):
2 kritik, 2 yüksek, 4 orta (KI-038). Denetim deneyleri (ölçüm, not temizleyici, ayrıştırıcı):
`docs/AUDIT-E1.md` §2, §7.

### 2026-12-09 — taban (commit 32742c7, Adım 0 öncesi kod)

| Komut | Sonuç |
| --- | --- |
| `npm run typecheck` (Künye + Vefeyât) | Geçti |
| `npm test` (vitest) | 37/37 dosya, 773/773 test geçti (Künye çekirdeği ve Vefeyât birim testleri) |
| `npm run build` | Geçti |
| `node scripts/smoke.mjs` (Künye, taklit Word) | Geçti ("smoke ok") |
| `npm run smoke:vefeyat` (Künye içindeki Vefeyât, taklit Word) | 152/152 denetim |
| `vefeyat/scripts/smoke.mjs` (Vefeyât tek başına, taklit Word) | 143/143 denetim (bu denetimlerden biri zaman zaman kararsız, KI-018) |
| `npm audit --omit=dev` | 1 yüksek (`@xmldom/xmldom`), 1 orta (`fflate`): KI-001, KI-002 |

### İSNAD karşılaştırma raporları (`npm run report:isnad`)

Raporlar depoda: `bibliography-report.txt`, `freetext-report.txt`, `isnad-report.txt`,
`isnad-handnotes.txt`, `isnad-metinici.txt`. Bu oturumda yeniden üretilmedi; sayılar depodaki
dosyalardan.

| Rapor | Sonuç |
| --- | --- |
| Kılavuz kaynakçası | 148 satırdan 144'ü okundu; 138'i kılavuzdakiyle birebir (%95,8). Farklar KI-010 |
| Serbest künye | 150 metinden 149'u okundu. Başlık 149/149, yazar 113/115, dergi 43/43, tarih 133/133, yer 108/108, yayınevi 106/106, cilt 28/32, sayı 16/19. Farklar KI-011 |

## Gerçek Word

Kayıtlı, ayrıntılı bir gerçek Word deneme sonucu henüz yok (KI-005). Kullanıcının bildirdikleri:

| Tarih | Ortam | Deneme | Sonuç |
| --- | --- | --- | --- |
| 2026-12 | Windows, Word (Microsoft 365) | Şerit yerleşimi (ekran görüntüleri) | Gruplar sıkışıyordu; düzeltildi (bed543d), düzeltme sonrası yeniden doğrulama bekleniyor |
| 2026-12-08 | Windows 11 | İndirilen kurulum dosyası (`.cmd`) | Akıllı Uygulama Denetimi engelledi; PowerShell yoluna geçildi, yeniden deneme bekleniyor |
