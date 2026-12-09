# Bilinen sorunlar

Her sorunun kalıcı kimliği, önem derecesi, bağlı iş paketi ve kanıtı vardır. Giderilen sorun
silinmez: statüsü "Giderildi" olur, giderildiği commit yazılır.

Önem: **Kritik** (veri kaybı, belge bozulması, istismar edilebilir açık), **Yüksek** (mahremiyet,
yanlış akademik çıktı, yaygın işlev kaybı), **Orta**, **Düşük**.

| Kimlik | Önem | Etiket | Sorun | Kanıt | İş paketi | Statü |
| --- | --- | --- | --- | --- | --- | --- |
| KI-001 | Yüksek | güvenlik | `@xmldom/xmldom` 0.8.10'da yüksek önemli uyarılar (serileştirmede XML enjeksiyonu, özyineleme DoS). Künye'de istismar edilebilirliği incelenmedi | `npm audit --omit=dev` (2026-12-09) | E1.02 | Açık |
| KI-002 | Orta | güvenlik | `fflate` 0.8.2: bozuk ZIP64'te `unzipSync` sonsuz döngü. `.docx` okuma (eski Vefeyât verisi aktarımı) bu yolu kullanabilir | `npm audit --omit=dev` | E1.02 | Açık |
| KI-003 | Yüksek | mahremiyet | Belgeye bütün kütüphanenin (kullanılmayan kaynaklar, koleksiyonlar, notlar) sıkıştırılmış kopyası yazılır; belge dergiye ya da başkasına gönderilince bunlar da gider | `src/addin/pane/core.ts` `saveLibraryCopy`, `src/core/librarycopy.ts` | E1.03 | Açık |
| KI-004 | Yüksek | mahremiyet | Kopyayı kapatmak var olan kopyayı silmez; "Düz Metne Çevir" (`unlinkAll`) ve teslim temizliği de kütüphane kopyasını ve belge ayarındaki atıf durumunu kaldırmaz | `src/addin/pane/document.ts:480` iletisi; `src/addin/word.ts` `unlinkAll` CustomXML'e dokunmuyor | E1.03 | Açık (teslim temizliği tam doğrulanmadı) |
| KI-005 | Yüksek | doğrulama | Pek çok işlem yalnız taklit Word'de (Playwright + sahte Office.js) denendi: el yazısı dipnot tarama, seçili kaynakçayı okuma, metin içi atıf tarama, OCR, Şahıslar tablosu, stil değiştirme, eski Vefeyât verisi aktarımı | `docs/WORD-DENEME.md` §5, `docs/VEFEYAT-ESITLIK.md` | E1.08 | Açık |
| KI-006 | Yüksek | performans, mimari | Her otomatik güncellemede bütün atıflar okunur ve citeproc ile yeniden biçimlenir. 5.000–20.000 atıflı belgede davranış ölçülmedi; tek ölçüm: 1.000 atıflık plan testi < 6 sn eşiğiyle | `src/core/docstate.ts` `planRefresh`, `test/core.test.ts` | E2.01, E2.04 | Açık |
| KI-007 | Orta | performans, mimari | Belge durumu (atıflar, eser kopyaları, yazılmış metinler) tek JSON olarak belge ayarlarında; çok büyük belgede boyutu ve kayıt süresi ölçülmedi | `src/addin/word.ts` `saveState` | E2.01 | Açık |
| KI-008 | Yüksek | dağıtım | Kararlı ve deneme kanalı ayrımı yok: `main`'e her gönderim doğrudan bütün kullanıcılara yayımlanır; sürüm etiketi ve sürüm notu yok, geri dönüş elle | `.github/workflows/pages.yml`; GitHub Releases boş | E1.06 | Açık |
| KI-009 | Orta | dağıtım | Windows kurulum betiği gerçek Windows'ta tamamlanmış olarak doğrulanmadı. İndirilen `.cmd` Akıllı Uygulama Denetimi'ne takıldı (kaldırıldı); PowerShell satırı kısıtlı dil kipine göre yazıldı ama denenmedi. İnternetten betik çalıştırmak bazı kullanıcılara güven sorunu | Kullanıcı ekran görüntüsü 2026-12-08; `install/kur.ps1` | E1.07 | Açık |
| KI-010 | Orta | İSNAD | Kılavuz kaynakça örneklerinden 138/144 birebir; farklar: "vd." editörlü kitap, tarihte ay ("Kasım 1996"), makale içi neşirde "nşr." yeri, mevzuat ve TV yayını | `bibliography-report.txt` | E1.05 | Açık |
| KI-011 | Orta | İSNAD | Serbest künye tanımada cilt 28/32, sayı 16/19, yazar 113/115; "İbrahim el-Halebî" yazar adı "Halebî" diye kısalıyor | `freetext-report.txt` | E1.05 | Açık |
| KI-012 | Orta | İSNAD, ad | Klasik müellif adlarında künye/nesep yapısı ad-soyad mantığına indirgeniyor (değerlendirmedeki örnek: "Ebü'l-Hüseyn Müslim b. el-Haccâc"ta esas ad yerine Haccâc). Kod üzerinde yeniden üretilmedi | Dış değerlendirme 2026-12-08 | E1.05, E4.04 | Doğrulanacak |
| KI-013 | Orta | katalog | Kitap sayısı belgelerde tutarsız: README 174.880, son derleme 208.941 kayıt | `README.md`, derleme çıktısı | K.01 | Açık |
| KI-014 | Orta | katalog | Katalog kayıtlarında son doğrulama tarihi ve kullanıcının hata bildirme yolu yok; tahkik/neşir ayrımı eser düzeyinde yok | `src/core/builtin.ts` kayıt biçimi | E4.01, E4.05 | Açık |
| KI-015 | Düşük | katalog | Dizin parçalarının ve toplam yayın boyutunun derlemede raporlanmaması (sık öneklerde büyük parça riski) | Dış değerlendirme 2026-12-07 | K.01 | Açık |
| KI-016 | Orta | kullanım | Klavye kısayolları ve paylaşılan çalışma zamanı yok; pencere kapalıyken otomatik güncelleme çalışmaz | `docs/WORD-DENEME.md` Bilinen sınırlar | E1.09 | Açık |
| KI-017 | Düşük | şerit | Şerit genişliği bütçeye yakın (model 1653 px, kullanıcının ekranında sıkışmadan çizildiği bilinen 1674 px'e yakın); farklı ekran genişliklerinde ölçülmedi | `scripts/ribbon-fit.mjs`, `test/ribbon.test.ts` | E1.08 | Açık |
| KI-018 | Düşük | test | Vefeyât'ın tek başına duman testinde bir denetim ara sıra başarısız olup yeniden çalıştırınca geçiyor (kararsız test) | Oturum kayıtları | E1.01 | Açık |
| KI-019 | Düşük | dağıtım | Word 2016 (Office 2016/2019 kalıcı lisans) IE motoruyla çalışır; ES2018 hedefiyle uyumu ve dipnot desteği yok (WordApi 1.5) | `docs/WORD-DENEME.md` Bilinen sınırlar | E1.01 | Açık |
| KI-020 | Orta | mimari | Arayüz yalnız Türkçe; dil dosyası katmanı yok | `src/addin/taskpane.html` | E6.06 | Açık |
