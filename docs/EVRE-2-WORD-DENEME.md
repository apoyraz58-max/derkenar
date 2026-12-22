# Evre 2 — gerçek Word doğrulama rehberi

Bu adımlar **gerçek Word'de** yapılır; sonuç `docs/GERCEK-WORD-KONTROL.md`'ye Word sürümü, yapı
numarası, işletim sistemi ve tarihle yazılır. Taklit Word'de (`npm run smoke`) aynı akışlar
sınanmıştır; o sonuç gerçek Word yerine sayılmaz. Office.js kümeleri `docs/WORD-DESTEK-MATRISI.md`.

Hazırlık: deneme kanalındaki Künye; boş bir belge; kütüphanede en az iki kitap (biri çok ciltli).
Belgeye "Başlık 1" biçemli iki başlık yazın ("Giriş", "Birinci Bölüm"), her birinin altına birkaç
paragraf.

## W2.01 Künye Komut

| # | Adım | Beklenen |
| --- | --- | --- |
| K1 | Künye penceresinde başlıktaki ⌨ düğmesi | Komut kutusu açılır, imleç kutuda |
| K2 | Word metninde yazarken F6 ile pencereye geçip Ctrl+K | Kutu açılır (Word'ün Ctrl+K'sı — Köprü — açılmamalı; açılırsa not edin) |
| K3 | "kitabın bir kelimesi 1/45", ↓/↑, Enter | Seçili satırın önizlemesi altta; Enter ile dipnot eklenir, kutu kapanır |
| K4 | `>kayn` Enter | Kaynakça eklenir/güncellenir |
| K5 | `#` | "Akademik fişlerde ara" soluk ve "henüz geliştirilmedi"; Enter bir şey yapmaz |
| K6 | `@` ve bir şahıs adı, Enter | Vefeyât sekmesi açılır, arama kutusunda ad |
| K7 | `?` ve sözcük | Kütüphane sonuçları; Enter eseri sepete koyar, atıf yapmaz |
| K8 | Bir komutta Ctrl+D, kutuyu kapatıp açın | Komut "Favori komutlar" altında ★ ile |
| K9 | Arapça başlıklı eseri harekesiz yazımla arayın | Bulunur |
| K10 | Kısayol manifestiyle kuruluysa: Alt+Shift+Z iki kez (2 sn içinde) | İlk basış Atıf penceresi, ikincisi Künye Komut |
| K11 | Esc | Kutu kapanır, odak önceki yere döner |
| K12 | Kütüphanede olmayan bir kitap: "umdetül kari 1/45", satır gelince Enter | Dipnot önizlemedeki gibi; kütüphanedeki kaynak sayısı değişmez |
| K13 | Aynı eser "2/7"; sonra belgeyi kaydedip kapatın, açın, bir kez daha atıf yapın | Sonraki atıflar kısa biçimde |
| K14 | Bir künyenin tamamını sayfasıyla yapıştırıp Enter, hemen Ctrl+K, "93", Enter | İki atıf da yazılır (imleç yerinden oynamadıysa ikincisi aynı dipnota eklenebilir) |
| K15 | Şeritte Atıf Ekle/Düzenle'ye sağ tık → Hızlı Erişim Araç Çubuğuna Ekle; Word'ü kapatıp açın; metinde Alt, sonra düğmenin rakamı | Düğme çubukta kalmış; Künye açılır, tıklamadan yazılabilir |
| K16 | K15'ten sonra beklemeden kütüphanede olmayan bir eser ve sayfa, Enter, satır gelince Enter | Künye Komut aynı sözcüklerle açılır; dipnot eklenir |
| K17 | Atıftan sonra hiçbir yere tıklamadan yazmaya devam edin | Microsoft 365'te yazı metinde, dipnot işaretinin ardında sürer (denenmedi); olmazsa ve Word 2021'de F6 ile dönülür |

## W2.02 Dipnot hafızası

| # | Adım | Beklenen |
| --- | --- | --- |
| H1 | Çok ciltli esere 2/45 atıf; Künye Komut'ta yalnız "47" | İlk satır "… — 2/47" ve altında "son atıftaki cilt 2"; ikinci satır "s. 47" |
| H2 | Atıf sekmesinde aynı eseri sepete koyun | "Bu eserin son atfı: 2/45" ve "yalnız c. 2" düğmeleri; kutular boş kalır |
| H3 | İki dipnot arasına imleç; `>önceki` | Önceki dipnotun eseri sepette, cilt dolu, sayfa boş |
| H4 | `+kısayol`, "th", Enter; sonra "th 3/10" | Esere kısayol; atıf o esere |
| H5 | Word'ü kapatıp açın, Atıf sekmesinde boş arama | "Önceki çalışmalarda sık kullanılanlar" (≥ 3 atıf yapılmış eser) |

## W2.03 Atıf pusulası

| # | Adım | Beklenen |
| --- | --- | --- |
| P1 | Belge → Atıf pusulası | Her eser: atıf sayısı, ciltler, farklı yer sayısı, ilk/son dipnot, tekrar |
| P2 | Aynı sayfaya iki kez atıf yapın, haritayı yenileyin | "Aynı yer tekrar: … (Dipnot a, Dipnot b)" |
| P3 | "Bölümleri oku" | "2 başlık okundu"; atıf satırlarında bölüm adı |
| P4 | Bir atıf satırına basın | Word o dipnottaki atıfı seçer |
| P5 | 700 sayfalık deneme belgesinde P1 ve P3 | Süreleri yazın (Word süresi ile Künye süresi ayrı: Hakkında → Performans kaydı) |

## W2.04 İç göndermeler

| # | Adım | Beklenen |
| --- | --- | --- |
| I1 | Belge → İç göndermeler → Hedef: Başlık → Hedefleri listele → "Birinci Bölüm" satırında **Gönderme koy** | İmleç yerinde "Birinci Bölüm" yazan alan (Alt+F9 ile `REF _Kunye_… \h`) |
| I2 | Yazılacak: Sayfa numarası, aynı başlık | Sayfa numarası alanı |
| I3 | Hedef: Dipnot, bir dipnotun **Gönderme koy** bağlantısı | Dipnot numarası alanı. Kullanıcı denemesi (2026-12-17, Windows M365): numara yazıldı ✓ |
| I3b | Listede bir dipnotun metnine basın | Word o dipnotun metindeki numarasına gider; belge değişmez (eskiden basınca gönderme yazılıyordu, kullanıcı "dipnota gitmedi" dedi) |
| I4 | Başlığın önüne iki sayfa metin ekleyin; "Güncelle ve doğrula" | Sayfa alanı yeni sayfayı gösterir; "hepsinin hedefi yerinde" |
| I5 | Hedef başlığı tümüyle silin; "Güncelle ve doğrula" | O gönderme kırmızı, "Hedef silinmiş" |
| I6 | Metne "bk. dn. 999" yazın; "Elle yazılmış göndermeleri tara" | Hata olarak listelenir; basınca seçilir |
| I7 | Word'ün Başvurular → Çapraz Başvuru ile bir gönderme | Doğrulamada "(Word'ün kendi göndermesi)" diye görünür |
| I8 | Mac ve Word Online'da I1–I5 | Desteklenmiyorsa ileti; yapılmış gibi görünmemeli |

## W2.05 Kaynaklandırma görevleri

| # | Adım | Beklenen |
| --- | --- | --- |
| G1 | Bir paragrafa imleç; Belge → Kaynaklandırma görevleri → tür, öncelik, not → ekle | "Görev eklendi"; liste satırı |
| G2 | Bir dipnotun içinde imleçle görev ekleyin | Yer "dipnot" |
| G3 | Belgeyi kaydedip kapatın, açın | Görevler yerinde |
| G4 | İmleci başka yere götürüp "Git" | Görevin metni seçilir |
| G5 | Paragrafın bir kısmını değiştirin, "Git" | Seçilir ve "metin değişmiş" uyarısı |
| G6 | Paragrafı tümüyle silin, "Bağlantıları doğrula", "Git" | "yeri silinmiş"; imleç yerinden oynamaz |
| G7 | "Bölümleri oku", Bölüm süzgeci | Görevler bölüme göre süzülür |
| G8 | Denetim → Belgedeki atıflar | Özetin sonunda açık görev raporu |
| G9 | Bir kopyada Belge → Düz metne çevir | Uyarıda açık görev sayısı; atıf durumu silindiyse görev yer imleri de gider (Ekle → Yer İşareti → Gizli yer işaretleri ile bakın) |
