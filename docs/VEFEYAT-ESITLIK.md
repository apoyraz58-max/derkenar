# Vefeyât → Künye eşitlik listesi

Vefeyât deposu (apoyraz58-max/vefeyat), bu listedeki her satır **Tamam** olunca
silinir. Bir özellik ancak Künye'de bir testle doğrulanıyorsa "Tamam" sayılır.
Vefeyât'ın geçmişi `vefeyat/` altında `git subtree` ile korunur (149 commit);
Vefeyât deposunda yeni bir şey olursa:

```bash
git subtree pull --prefix=vefeyat https://github.com/apoyraz58-max/vefeyat main
```

Kısaltmalar: **G-smoke** = Vefeyât duman testinin Künye'nin Vefeyât sekmesine
karşı çalışması (`npm run smoke:vefeyat`, `EMBED=1`), **birim** = `vefeyat/test/`
altındaki 21 dosya / 423 test (Künye'nin `npm test` adımında).

## Panel (Vefeyât sekmesi)

| Özellik | Künye'de | Doğrulama |
| --- | --- | --- |
| Ölüm tarihi ekle; aday seçimi, lakap/nisbe, ilk geçiş uyarısı | Tamam | G-smoke, birim (gold, context-cases, core) |
| İsim yazımı: Değiştir, Tümünü değiştir (ekler korunur, dipnotlar dahil) | Tamam | G-smoke |
| Tüm belgeyi denetle, Denetime devam et, duraklat | Tamam | G-smoke |
| Toplu düzeltme önizlemesi ve uygulama | Tamam | G-smoke, birim (bulk) |
| Şahıs ara (katalog, ek kataloglar, Wikidata canlı arama) | Tamam | G-smoke, birim (wikidata-live) |
| DİA maddesini / Wikidata kaydını aç | Tamam | G-smoke |
| Tarihin kaynağı | Tamam | G-smoke |
| Şahıs dökümü: süzme, kopyalama, dışa aktarma, 3000 paragraf hız ölçümü | Tamam | G-smoke, birim (inventory) |
| Belge sağlığı: boş tarih alanları, eski VBA tarihleri, boşluklar, kısaltma çevirme | Tamam | G-smoke, birim (health, dates-check) |
| Kimlik eşleşmeleri, belge istisnaları (Şahıs değil), denetim kapsamı | Tamam | G-smoke |
| İşlem geçmişi | Tamam | G-smoke |
| Kendi şahıslarım (panelden ekleme, tarihlendirme) | Tamam | G-smoke, birim (persons) |
| Katalog: yayımlanan DİA kataloğu, kullanıcının CSV'si, sıfırlama, katalog yokken CSV isteme | Tamam | G-smoke |
| Ek kataloglar (Wikidata alan katalogları) aç/kapa | Tamam | G-smoke |
| Tercihler: yazım tercihleri, dışa/içe aktarma, tarih alanlarını göster/gizle, yazım denetiminden çıkarma | Tamam | G-smoke, birim (prefs) |
| Teslim araçları: tutarlılık raporu, şahıs raporu, şahıslar dizini (oluştur, işaretleri kaldır, sil), teslim temizliği | Tamam | G-smoke, birim (submit, summary) |
| İngilizce metinler (EI3 yazımı, d. kısaltması) | Tamam: Vefeyât İngilizce metindeki adları önce EI3 yazımıyla tanır ("Abū l-ʿAbbās", "b."); IJMES ("Abū al-ʿAbbās") ve "as-Subkī" biçimleri yalnız aramada | birim (english) |
| Kılavuz ve Sorun bildir | Tamam | G-smoke |
| Açılışta yeni sürüm denetimi | Tamam (Künye'nin kendi denetimi) | Künye smoke |

## Birlikte çalışma kuralları

| Kural | Durum | Doğrulama |
| --- | --- | --- |
| Vefat tarihi Künye atıfına asla girmez; Vefeyât Künye'nin atıflarına, kaynakçasına ve kısaltma listesine (DERKENAR: etiketli içerik denetimleri) yazmaz, yazım da değiştirmez | Tamam (tek tek ekleme, Tümünü değiştir, Toplu düzeltme) | G-smoke ve Vefeyât smoke: "no death date inside a Künye citation" |
| Denetim ve döküm Künye atıflarındaki adları sayar ama oraya tarih önermez | Tamam: Vefeyât belgeyi okurken Künye denetimlerinin metnini de okur; atıf içindeki ad dökümde "Künye atıfında" diye görünür, ilk geçiş sayılmaz (tarih metindeki ilk geçişe önerilir), denetim orada durmaz, toplu düzeltme orada tarih ya da yazım önermez | birim (inventory: "names inside Künye citations"), G-smoke ve Vefeyât smoke: "Şahıs dökümü marks a name in a Künye citation" |

## Şerit ve Word tümleşmesi

| Özellik | Künye'de | Doğrulama |
| --- | --- | --- |
| Şerit düğmeleri (Vefeyât'ın 7 grubu) | Tamam: tek eklenti, tek sekme; gruplar iki eklentiye göre değil işe göre: Atıf ve İSNAD, Kütüphane, Vefeyât, Tercihler (Atıf Tercihleri, Tarih ekleme, Kısaltma, Tarih biçimi, Diğer ayarlar), Teslim (Teslim öncesi temizle, Düz Metne Çevir, Raporlar, Şahıslar dizini), Veri ve yardım (ortak Veri bilgisi ve Kullanım kılavuzu). Vefeyât'ın Veri bilgisi, CSV seç ve Kullanım kılavuzu düğmeleri ortak pencerelere taşındı. Şerit modeli (`scripts/ribbon-fit.mjs`, gruplar arası boşluk dahil) genişliği Word'ün kullanıcının ekranında sıkıştırmadan çizdiği genişliğin altında tutar | test/ribbon.test.ts (her komut şeritte ya da bir menüde; ayar menüleri şeritte; tek Veri bilgisi, tek kılavuz, tek sağ tık menüsü; genişlik), G-smoke (Veri bilgisi ve kılavuz Vefeyât'a açılır) |
| Tercihler menüleri (Kısaltma, Ad biçimi, Tarih biçimi, Tarih ekleme, Denetlenecek): paneli açmadan belge ayarı | Tamam: Tarih ekleme, Kısaltma ve Tarih biçimi şeritte kendi menüleriyle; Ad biçimi ve Denetlenecek "Diğer ayarlar"da | G-smoke (commands.html, 19 komut) |
| Sağ tık menüsü (Ölüm tarihi ekle, İsim yazımı, DİA) | Tamam: tek "Künye" menüsünde Atıf ekle ile birlikte | test/ribbon.test.ts |
| Klavye kısayolları (Alt+Shift+V/W/B/G/U/J), paylaşılan çalışma zamanı | **Açık**: Künye paylaşılan çalışma zamanına geçince; gerçek Word'de denenmeli | — |
| Klavye kısayollarını panelden değiştirme | **Açık**: kısayollarla birlikte | birim (shortcuts) bugün Vefeyât'ın manifestini denetler |

## Veri ve yayın

| Özellik | Künye'de | Doğrulama |
| --- | --- | --- |
| DİA kataloğu (7.934 şahıs) ve Wikidata ek katalogları yayında | Tamam: `dist/addin/vefeyat/` | G-smoke |
| Aylık Wikidata yenilemesi | Tamam: bu depoda haftalık (`.github/workflows/wikidata.yml`, pazartesi); küçülen alan yayımlanmaz, testler ve derleme geçmeli. Vefeyât deposundaki aylık iş akışı o depo silinene dek sürer; bundan sonra `vefeyat/data/wikidata` için subtree çekilmez | iş akışının `--compare` adımı |
| Eski belgelerdeki Vefeyât verisi (belge ayarları ayrı eklenti kimliğinde) | Tamam: Künye belgenin .docx dosyasını okuyup (getFileAsync) eski eklentinin bölümünden şahısları, yazım tercihlerini, istisnaları, onayları, denetim yerini ve ayarları alır; belgede Vefeyât tarihi varsa kendiliğinden ve bir kez, yoksa "Eski Vefeyât eklentisinin bu belgedeki verilerini al" ile. Eski eklenti değiştirilmedi. Gerçek Word'de denenmeli | test/vefeyat-import.test.ts, G-smoke (3 senaryo) |
| Tarayıcıda saklanan katalog ve tercihler (IndexedDB "vefeyat", localStorage) | Aynı adres, aynı veritabanı adı; gerçek Word'de denenmeli | — |
| Beta kanalı, Windows kurulum dosyaları | Gerek yok: Künye'nin GitHub Pages yayını tek kanal | — |
| VBA 0.3.41 | Taşınmıyor; öz-testleri `vefeyat/test/vba-selfchecks.test.ts` içinde | birim |

## Birleşme (3. aşama)

Eşitlikten sonra iki eklentinin aynı işi iki kez yapmaması için.

| Adım | Durum | Doğrulama |
| --- | --- | --- |
| Künye'nin Şahıslar tablosu Vefeyât sekmesinde ek katalog: DİA kataloğunda (ve açık ek kataloglarda) aynı adla bulunmayan, ölüm tarihi olan kişiler; tablo yüklenince, değişince ya da kaldırılınca hemen. Tablo yalnız kullanıcının bilgisayarında kalır | Tamam | birim (persons: "Künye's Şahıslar table as a catalog"), G-smoke: "Künye's Şahıslar table gives the Vefeyât tab its persons" |
| Vefeyât Künye atıflarını tanır (yazmaz, dökümde işaretler) | Tamam | yukarıda, "Birlikte çalışma kuralları" |
| İngilizce adlar tek düzende: EI3. Künye adları Şahıslar tablosunun EI3 yazımıyla yazar; Vefeyât İngilizce adları yazmaz, yalnız tanır ve önce EI3 biçimini arar | Tamam | birim (english) |
| Kendi şahıslarım ile Şahıslar tablosunun tek listede yönetilmesi | Tamam (Künye içinde: Katalog → Şahıslarım; bağımsız Vefeyât eski liste, KI-105) | G-smoke (EMBED "Şahıslarım"), `test/otorite/liste.test.ts` |
| Kendi şahıslarım'da ad veya tarih düzeltmesi | Tamam (kimlik izi iki uygulamada, KP Künye içinde) | birim (`persons.test.ts`), iki taklit Word çalıştırmasında “local date correction keeps the original identity” |
| Seçili adın şahıs kartı (kimlik, rivayetler, kaynaklı bilgi, kütüphanedeki eserleri) | Tamam (yalnız Künye içinde; bağımsız Vefeyât'ta yok, KI-106) | G-smoke (EMBED "person card"), `test/otorite/kart.test.ts` |
