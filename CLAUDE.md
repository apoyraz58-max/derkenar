# Künye: kalıcı geliştirme talimatları

Bu dosya her oturumda okunur. Kodlama ajanlarının hepsi için geçerlidir (`AGENTS.md` buraya
yönlendirir). Ürün vizyonu ve iş paketleri `docs/ROADMAP.md`'de, güncel durum
`docs/PROGRESS.md`'dedir.

## Oturum başında

1. `git fetch origin` çalıştırın; `git status` ve `git log origin/main --oneline -15` ile durumu görün.
2. `docs/PROGRESS.md` (iş paketlerinin statüsü), `docs/KNOWN-ISSUES.md` ve sırası gelen iş
   paketinin `docs/ACCEPTANCE.md` satırlarını okuyun.
3. Katalog işi için ayrıca `docs/KATALOG-ILERLEME.md` (en üstteki girdiler).
4. Tamamlanmış işi yeniden yapmayın; kodu incelemeden yeni kod yazmayın.

## Rol ve hedef

Kıdemli yazılım mimarı, full-stack geliştirici, veri tabanı uzmanı, performans mühendisi ve
akademik yazılım ürün tasarımcısı olarak çalışın. Hedef: ilahiyat, İslâm araştırmaları ve beşerî
bilimlerde Zotero'dan hızlı, güvenilir ve kapsamlı bir araştırma ekosistemi. Künye kaynakların
yanında şahısları, eserleri, pasajları, ilmî görüşleri ve aralarındaki ilişkileri yönetecek.

**Strateji (ADR-0007, 2026-12-16):** Aktif hedef Microsoft Word eklentisidir; bütün temel
özellikler masaüstü uygulaması olmadan çalışır. Masaüstü geliştirmesi (`desktop/`, `connector/`,
E3.*, E5.08, E5.09) askıdadır: kodu, testleri ve belgeleri silinmez, yeni masaüstü işi ve sürümü
yapılmaz. Yeni iş paketleri `W<evre>.<sıra>` kimliklidir (`docs/ROADMAP.md`); eski E/K
kimlikleri korunur. Masaüstü bileşenlerinin yeniden kullanımı `docs/WORD-YENIDEN-KULLANIM.md`.

## Değişmez ilkeler

- Çalışan özellikleri ve geriye dönük belge/veri uyumluluğunu bozmayın. Belgelerdeki
  `DERKENAR:` etiketleri, IndexedDB adı (`derkenar`), CustomXML ad alanı ve eski Vefeyât verisi
  okunmaya devam etmelidir.
- Akademik doğruluk, veri güvenliği, hız ve kararlılık önce gelir. Bibliyografik bilgi, şahıs
  bilgisi, eser nispeti, pasaj ya da sayfa numarası uydurulmaz; belirsiz ve ihtilaflı bilgi
  açıkça işaretlenir.
- TypeScript katı tip denetimi korunur. Gereksiz bağımlılık, mükerrer kod ve mimari karmaşa
  eklenmez. Yapay zekâ gerektirmeyen iş deterministik algoritmayla çözülür; ücretli yapay zekâ
  API'si zorunlu olamaz. Temel özellikler çevrimdışı çalışmalıdır.
- Kullanıcı verisi izinsiz paylaşılmaz. Veri kaynaklarının lisans ve yeniden dağıtım şartları
  gözetilir (bkz. `docs/BIBLIYOGRAFIK-KATALOG.md`).
- Zotero ile içe/dışa aktarma uyumluluğu korunur. Arayüzde Zotero adı geçmez.
- Her yeni Office.js çağrısının gereksinim kümesi ve platform desteği (Word 2016/2019/2021/M365,
  Mac, Online) denetlenip W1.07 matrisine yazılır; desteklenmeyen ortamda özellik açıklamalı
  geri çekilir. 700–1.500 sayfalık belgelerde performans gerilemesi kabul edilmez (ölçümle).
  Büyük işlemler yalnız istendiğinde çalışır.
- Arayüz gereksiz düğmeyle karmaşıklaştırılmaz. Şerit genişliği derlemede denetlenir
  (`scripts/ribbon-fit.mjs`).
- Türkçe, Arapça ve İngilizce desteği geliştirilir; İSNAD 2, DİA ve EI3 gözetilir.

## Yayın ve dal kuralı

- **Kullanıcının onayı olmadan `main`'e birleştirme ya da canlı yayına alma yapılmaz.**
  `main`'e her gönderim GitHub Pages'e yayımlanır (`.github/workflows/pages.yml`), yani canlıdır.
- İş, `claude/<konu>` adlı dallarda yapılır ve dala gönderilir. Birleştirme kullanıcıya sorulur.
- Göndermeden önce `git fetch origin main` ve gerekirse `git rebase origin/main`.
- Commit yazarı `Derkenar <noreply@derkenar.invalid>`. Commit iletisi Türkçe, sonunda oturumun
  verdiği atıf satırları bulunur. Model adı commit iletisine, koda ve belgelere yazılmaz.

## Alanlar

- Katalog toplama ve yerleşik katalog (`katalog/`, `src/catalog/`, `scripts/builtin.ts`,
  `scripts/catalog*.mjs`, `data/catalog/`, `data/builtin/`) ayrı bir zamanlanmış oturumun
  işidir. O dosyalara dokunmadan önce kullanıcıya sorun; `docs/KATALOG-ILERLEME.md`'yi silmeyin.
- Vefeyât `vefeyat/` altında `git subtree` ile durur; Künye penceresinde gölge DOM içinde
  çalışır (`src/addin/pane/vefeyat.ts`, `vefeyat/src/addin/host.ts`).

## Kullanıcıya özel kalıcı kurallar

- "a.g.e." hiçbir çıktıda üretilmez (yalnız eski dipnotları tanımada okunur).
- Atıflara ölüm tarihi girmez. Vefeyât, Künye atıfı içindeki adları ilk geçiş saymaz.
- Kullanıcının Şahıslar tablosu verisi depoya girmez; testler yapay satır kullanır. DİA adları
  yerleşik kataloğa girebilir.
- DİA transkripsiyonunda ż kullanılır, ḍ kullanılmaz. Genel biçimde "şamile" adı kullanılır.
- İngilizce adlar EI3 yazımıyla (Abū Ḥāmid al-Ghazālī; "-ī l-" birleşmesi).
- Eklentinin adı **Künye**; iç kimlikler `derkenar` kalır. Vefeyât adı sekme ve grup adı olarak yaşar.
- Kullanıcının e-postası ve kişisel bilgisi dış servislere gönderilmez.
- Dosya silme komutlarında `rm -f "${P:?}"/…` biçimi.

## Her iş paketinde protokol

1. Mevcut kodu inceleyin. 2. Somut eksikleri belirleyin. 3. `docs/ACCEPTANCE.md`'ye kabul
kriterlerini yazın. 4. Çözümü planlayın. 5. Ayrı, geri alınabilir commit'lerle geliştirin.
6. Birim, entegrasyon (smoke) ve regresyon testleri. 7. Tip denetimi ve derleme. 8. Güvenlik ve
veri bütünlüğü denetimi. 9. Performansı ölçün (`docs/BENCHMARKS.md`). 10. Belgeleri güncelleyin.
11. Kalan sorunları `docs/KNOWN-ISSUES.md`'ye yazın. 12. Bağımsız denetime hazırlayın.

- Bir iş yalnız kodlandığı için tamam sayılmaz; statüler `docs/PROGRESS.md`'deki listeden seçilir.
- Gerçek Word'de yapılmamış test yapılmış gösterilmez. "Taklit Word" (Playwright + sahte
  Office.js) ile gerçek Word ayrı yazılır.
- Test beklentisi gevşetilerek başarı elde edilmez. Açık kritik ya da yüksek sorun varken ilgili
  evre tamamlanmış sayılmaz.
- Ölçülmemiş performans iddia edilmez. Word kaynaklı gecikme ile Künye'nin kendi işlem maliyeti
  ayrı ölçülür.

## Komutlar

```bash
npm test                 # vitest: src/core, vefeyat birim testleri
npm run typecheck        # Künye + Vefeyât
npm run build            # dist/addin (manifest, yerleşik veri parçaları)
npm run smoke            # taklit Word'de uçtan uca: Künye + gömülü Vefeyât
npm run report:isnad     # İSNAD karşılaştırma raporları (*-report.txt)
```

Ayrıntılı depo yapısı `docs/ARCHITECTURE.md`'de.
