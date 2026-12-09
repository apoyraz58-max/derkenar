# Kabul kriterleri

Her kriterin kimliği `AC-<iş paketi>-<sıra>` biçimindedir. Bir iş paketi, zorunlu (Z) kriterlerinin
hepsi karşılanıp kanıtı `docs/PROGRESS.md`'ye yazılmadan "Tamamlandı" olamaz. Kanıt: dosya, test
adı ve sonucu, ölçüm satırı (`docs/BENCHMARKS.md`) ya da commit kimliği. Kriterler iş paketi
başlarken ayrıntılandırılır; başladıktan sonra gevşetilmez, değişirse gerekçesiyle yazılır.

## Her iş paketi için ortak kriterler

| Kimlik | Z | Kriter |
| --- | --- | --- |
| AC-ORTAK-1 | Z | `npm run typecheck`, `npm test`, `npm run build`, `npm run smoke` geçer; test beklentisi gevşetilmemiştir |
| AC-ORTAK-2 | Z | Yeni davranış için birim ya da smoke testi vardır |
| AC-ORTAK-3 | Z | Eski belgeler ve eski kütüphane verisi açılır (geriye uyumluluk testi ya da gerekçe) |
| AC-ORTAK-4 | Z | Belgeler (README, ilgili docs, CHANGELOG) güncellenmiştir; kalan sorunlar KNOWN-ISSUES'tadır |
| AC-ORTAK-5 | Z | Performansı etkileyebilen değişiklikte ölçüm BENCHMARKS'a yazılmıştır |
| AC-ORTAK-6 |  | Gerçek Word'de doğrulama gerekiyorsa statü "Gerçek ortam doğrulaması bekliyor" olarak kalır |

## E0.01 — Proje hafızası

| Kimlik | Z | Kriter |
| --- | --- | --- |
| AC-E0.01-1 | Z | CLAUDE.md, AGENTS.md, ROADMAP, ARCHITECTURE, ACCEPTANCE, PROGRESS, BENCHMARKS, TEST-REPORT, KNOWN-ISSUES, CHANGELOG depoda |
| AC-E0.01-2 | Z | Her iş paketinin kalıcı kimliği ve bağımlılığı ROADMAP'te, statüsü PROGRESS'te |
| AC-E0.01-3 | Z | Mevcut katalog günlüğü ve önceki belgeler korunmuş, yeni dosyalardan bağlanmış |

## E1 — Teknik sağlamlaştırma

| Kimlik | Z | Kriter |
| --- | --- | --- |
| AC-E1.01-1 | Z | Denetim raporu (`docs/AUDIT-E1.md`): her modül için incelenen dosyalar, bulgular, önem dereceleri |
| AC-E1.01-2 | Z | Her bulgu KNOWN-ISSUES'ta kimlikli ve bir iş paketine bağlı |
| AC-E1.01-3 | Z | Güvenlik yüzeyi listelenmiş: HTML'e yazılan dış veri, içe aktarılan dosyalar, ağ istekleri, belgeye yazılan veri |
| AC-E1.02-1 | Z | `npm audit --omit=dev` yüksek ve kritik uyarı vermez |
| AC-E1.02-2 | Z | CI'da bağımlılık denetimi adımı; yüksek/kritik uyarıda başarısız olur |
| AC-E1.03-1 | Z | Belgeye varsayılan olarak yalnız o belgede atıf yapılan (ve kaynakçaya elle eklenen) eserler yazılır; testle |
| AC-E1.03-2 | Z | Kopyayı kapatmak belgedeki kopyayı siler; testle |
| AC-E1.03-3 | Z | Teslim temizliği ve "Düz Metne Çevir" sonrası belgede kütüphane kopyası ve atıf durumu kalmaz (kullanıcıya seçenek sunulur); testle |
| AC-E1.03-4 | Z | Eski belgelerdeki tam kopyadan geri yükleme çalışmaya devam eder |
| AC-E1.04-1 | Z | Senaryolar testli: IndexedDB silinmesi, belge kopyasından geri yükleme, iki bilgisayarda çakışan değişiklik, yarım kalan toplu işlem, geri yükleme noktasına dönüş |
| AC-E1.04-2 | Z | Hiçbir senaryoda kayıt sessizce kaybolmaz; kayıp olasılığı kullanıcıya söylenir |
| AC-E1.05-1 | Z | Kılavuz kaynakça örneklerinin okunabilenlerinin hepsi birebir, ya da her fark kılavuzla gerekçelendirilmiş istisna |
| AC-E1.05-2 | Z | Serbest künyede cilt ve sayı ≥ %95, yazar ≥ %99 (raporun örnekleminde) |
| AC-E1.05-3 | Z | Klasik müellif adları (künye, nesep, nisbe, lakap) için test kümesi; atıfta esas ad DİA'ya uygun |
| AC-E1.06-1 | Z | Kararlı ve deneme kanalları ayrı adreslerde; kullanıcı kanal seçebilir |
| AC-E1.06-2 | Z | Her kararlı sürüm etiketli, sürüm notu CHANGELOG'da ve GitHub Releases'te |
| AC-E1.06-3 | Z | Bir önceki kararlı sürüme dönüş belgelenmiş ve denenmiş |
| AC-E1.07-1 | Z | Windows ve Mac betikleri en az bir gerçek makinede baştan sona çalıştırılmış, sonuç kaydedilmiş |
| AC-E1.07-2 |  | İmzalı dağıtım ve Microsoft Marketplace için gereksinim ve maliyet raporu |
| AC-E1.08-1 | Z | `docs/WORD-DENEME.md` §5 listesinin her maddesi için gerçek Word sonucu (sürüm, işletim sistemi, tarih) |
| AC-E1.08-2 | Z | En az bir büyük tez kopyasında (≥ 1.000 atıf) atıf ekleme, düzenleme, taşıma, kaynakça |
| AC-E1.09-1 | Z | Klavye kısayolları Windows ve Mac'te gerçek Word'de çalışır |

## E2 — Performans

| Kimlik | Z | Kriter |
| --- | --- | --- |
| AC-E2.01-1 | Z | Sentetik 1.000 / 5.000 / 20.000 atıflık belge üreticisi ve ölçüm betiği depoda |
| AC-E2.01-2 | Z | Künye işlem maliyeti (biçimleme, plan, durum kaydı) Word'den ayrı ölçülüp BENCHMARKS'ta |
| AC-E2.01-3 | Z | Gerileme eşikleri testlerde |
| AC-E2.02-1 | Z | Gerçek Word'de B-04, B-05, B-06 ölçülmüş; Word ve Künye süreleri ayrı |
| AC-E2.03-1 | Z | B-04 < 1 sn (5.000 atıflık belgede, gerçek Word) |
| AC-E2.04-1 | Z | B-06 1–2 sn (20.000 atıflık belgede); sonuçlar tam güncellemeyle birebir aynı (eşdeğerlik testi) |
| AC-E2.05-1 | Z | Üç kip arayüzde, kip değişince sonuçların tutarlılığı testli |
| AC-E2.06-1 | Z | B-01 ve B-03 ≈100 ms; yerleşik katalogda ilk sonuç süresi ölçülmüş |
| AC-E2.07-1 | Z | Aynı belge ve kaynaklarla Zotero karşılaştırması: yöntem ve sonuç |

## E3–E6 ve K

Kriterler iş paketi "Planlandı" statüsüne geçerken bu dosyaya eklenir. Genel şartlar:
bibliyografik ve biyografik veri kaynaklandırılır; ihtilaflı bilgi işaretlenir; yapay zekâ isteğe
bağlıdır; Word eklentisinin temel işlevleri masaüstü uygulamasına bağımlı değildir.
