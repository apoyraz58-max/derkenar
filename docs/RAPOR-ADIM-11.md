# Adım 11 raporu: Vefeyât ve Künye ID

- **Tarih:** 2026-12-11
- **Dal:** `claude/adim-11-otorite` (origin/main f1fd75b üzerinde; main'e birleştirilmedi)
- **İş paketleri:** E4.04, E4.05, E4.06, E4.07, E4.08, E5.07, E5.08, E5.09 (ROADMAP)
- **Kriterler:** `docs/ACCEPTANCE.md` "Adım 11"
- **Karar kaydı:** `docs/adr/0006-sahis-eser-otoritesi.md` (önerildi)

## Kapsam

Görevin ilk teknik önceliği şuydu: ortak şahıs kimliği, eser kimliği ve bunların katalogla güvenli
bütünleşmesi. Bu adımda yalnız bu öncelik ve ona dayanan saf mantık (teşhis, kronoloji, eşleştirme)
yapıldı. Hepsi Office, DOM ve IndexedDB kullanmayan ortak çekirdekte durur; eklenti, masaüstü ve
Vefeyât aynı kodu kullanacak.

İlk bölümde arayüz yoktu. İkinci bölümde (aşağıda "Şahıslarım arayüzü") çekirdek, Künye içindeki
Vefeyât'a bağlandı. Vefeyât'ın bugünkü işlevleri değişmedi. Vefeyât koduna, katalog
dosyalarına ve kullanıcı verisine dokunulmadı.

## Yapılan

| Modül | İş | Paket |
| --- | --- | --- |
| `kimlik.ts` | Künye ID: KP/KE/KV/KB/KN/KS, 60 bit, Crockford mod 37 denetim karakteri; DİA ve Wikidata'dan belirlenimci türetme; DİA, Wikidata, VIAF, ISNI, ORCID doğrulaması | 11A, 11C |
| `tarih.ts` | Hicrî/milâdî tarih → kesinlik dereceli yıl aralığı; ömür yazımları; okunamayan ifade "bilinmiyor" | 11A |
| `kaynak.ts` | Kaynaklı iddia (eser, cilt, sayfa, kesinlik, köken, red); tek değerli bilgide ihtilaf işareti | 11A |
| `ad.ts` | Arapça katlama, ad anahtarı, alfabeler arası ünsüz iskeleti | 11H |
| `sahis.ts` | Şahıs kaydı ve tipli adlar; katalog + Şahıslar tablosu + Kendi şahıslarım bütünleştirmesi; olası eş önerisi; birleştirme engelleri; yönlendirmeli birleştirme | 11A |
| `teshis.ts` | Belirlenimci bağlamsal teşhis: gerekçeli puanlar, temkinli kendiliğinden karar | 11B |
| `eser.ts` | Eser → versiyon → baskı / nüsha → pasaj; eser ilişkileri; ihtilaflı nispet; güvenli eser birleştirme | 11C |
| `iliski.ts` | Kaynaklı şahıs ilişkileri; anakronizm, imkânsızlık ve müellif-eser uyuşmazlığı denetimi | 11E |
| `dizin.ts` | Ad anahtarına göre dilimleme; tembel ad dizini | performans |
| `katalog.ts` | Katalog kaydı → baskı; baskı grubu önerisi; katkıda bulunanı temkinli bağlama; kendi eserleri ve başlığında adı geçenler; eski masaüstü eser kaydının taşınması | 11C, 11D çekirdeği |

## Temel güvenceler (testli)

- Aynı adlı farklı kişiler birleşmez.
  - 7.934 DİA kaydının her biri ayrı kimlik alır.
  - Otomatik birleştirme yalnız aynı DİA ya da Wikidata kimliğiyle olur.
  - Çelişen dış kimlik ve kesişmeyen ölüm tarihi birleştirmeyi engeller.
- Hiçbir kayıt silinmez.
  - Birleştirmede kayıt `mergedInto` ile yönlendirilir.
  - Reddedilen iddia saklanır.
  - Tablodaki farklı ölüm tarihi ihtilaflı rivayet olarak kalır.
- Dipnotlar bozulmaz. Kütüphane kayıt anahtarları baskıya bağlıdır; eser birleştirmesi onlara
  dokunmaz.
- Katalogdan eser kendiliğinden kurulmaz, yalnız baskı grubu önerilir. Katkıda bulunan yalnız tek
  ve tam ad eşleşmesinde, "muhtemel" kesinlikle bağlanır.
- Kaynaksız ilişki kaydedilemez. Çağdaşlık görüşme kanıtı sayılmaz.
- Teşhiste belirsiz durumda karar kullanıcıya kalır. Bağlamla çelişen tek aday da sorulur.

## Doğrulama

| Denetim | Sonuç |
| --- | --- |
| `npx vitest run test/otorite` | 4 dosya, 50/50 |
| `npm test` (tam) | 67 dosya, 1109/1109 |
| `npm run typecheck` | Hatasız |
| Çekirdek sınır denetimi (`test/core-boundary.test.ts`) | Geçti (otorite Office/DOM kullanmıyor) |
| `npx tsx bench/otorite.ts` (2 koşu) | `docs/BENCHMARKS.md` "Şahıs ve eser otoritesi" |

Gerçek Word'de ve taklit Word'de deneme yapılmadı: yapılacak arayüz yok. Smoke ve derleme bu
adımda değişen bir yüzeyi sınamaz.

## Performans

- 7.934 kayıt yaklaşık 185 ms'de kuruluyor. Tembel dizinde ilk arama 0,5–0,7 ms sürüyor; 500
  aramada yalnız 7 dilim yüklendi.
- Teşhis ortancası 0,024 ms.
- Eklenti otoriteyi henüz yüklemiyor, bu yüzden yazıma etkisi yok.
- Yayına çıkmadan önce iki zayıf nokta düzeltilmeli:
  - 10 MB düz JSON (KI-096);
  - yeniden aktarmanın 0,4 sn sürmesi (KI-100).

## Şahıslarım arayüzü (ikinci bölüm)

Kullanıcı kararıyla dal birleştirilmeden arayüz bağlantısına geçildi.

| Parça | İş |
| --- | --- |
| `src/core/otorite/liste.ts` | Tek liste: katalogdan yalnız kullanıcının kayıtlarına dokunan satırlar; tablo ve yerel kayıtların kaynak izinden türetilen kimliği; "aynı kişi" (yönlendirmeli birleştirme) ve "farklı kişiler" kararları; uygulanamayan kararların bildirimi |
| `src/addin/pane/sahislarim.ts` | Çizim (arama, süzgeç, ilk 200 girdi), kararların `meta` deposunda saklanması, önbellek; ayrı parça, yalnız liste çizilirken yüklenir |
| `vefeyat/src/addin/host.ts`, `pane/catalog.ts` | Vefeyât bağımsız kalır: Künye içindeyse listeyi Künye çizer; "farklı kişiler" denen tablo adları adaşlarının yanında ayrı kişi olur |
| `src/addin/pane/io.ts`, `src/core/exporters.ts` | Kararlar tam yedeğe girer; geri yüklemede var olan kararların üzerine yazılmaz |
| `src/core/otorite/tarih.ts` | Takvimsiz yalın yıl 1450'den büyükse milâdî (tablodaki "1950" gibi yıllar artık okunuyor) |

Doğrulama:

- vitest 1122/1122;
- Künye smoke;
- gömülü Vefeyât smoke 161/161 (yeni "Şahıslarım" adımları dahil);
- bağımsız Vefeyât smoke 143/143;
- tip denetimi.

Gerçek Word'de denenmedi.

Ölçüm (Node, Linux):

- 1.000 satırlık tablo 55–66 ms, 5.000 satır 216–218 ms;
- iki iç içe döngü bulunup giderildi (önce 313–379 ms).

Yeni sorunlar: KI-103…KI-105.

## Şahıs kaydına kaynaklı bilgi (üçüncü bölüm)

Kullanıcı kararları:

- sıra: (1) bilgi ekleme, (2) Word'de şahıs kartı, (3) masaüstü;
- tabakat için A: kendi nüshalarından yerel indeks.

| Parça | İş |
| --- | --- |
| `src/core/otorite/ek.ts` | Ek katmanı (Künye ID → ekler): denetim (kaynaksız mezhep/gelenek yok, şehir rolü, https adres, dış kimlik denetim hanesi ve çelişki), uygulama (iddia olarak, köken "kullanıcı"), rivayet reddi (silmez; ihtilafı yeniden hesaplar), bozuk kaydın düşmesi |
| `src/core/otorite/liste.ts` | Girdiye bilgiler ve tarih rivayetleri; birleştirilmiş kayda eklenen bilgi hedefte |
| `src/addin/pane/sahislarim.ts` | Ayrıntı paneli ve ekleme formu (kaynak önerisi kütüphaneden); kaldır / reddet / reddi geri al |
| `src/addin/pane/io.ts` | Ekler tam yedekte; geri yüklemede var olanın üstüne yazılmaz |

Doğrulama:

- vitest 1129/1129 (`test/otorite/ek.test.ts` 7 test);
- gömülü Vefeyât smoke 167/167, bağımsız 143/143;
- Künye smoke;
- tip denetimi.

Gerçek Word'de denenmedi.

## Masaüstü otorite deposu (AC-11M, 2026-12-11)

`LibraryService.authority` KP ve KE kimliklerine göre okuma ve kayıt sağlar.
SQLite şeması v3, eklenti IndexedDB sürümü 2 olarak kaldı. Masaüstünde
Yedekler → Eski eserleri taşı… komutu eski kayıt sayısını gösterir.
Kullanıcı onayından sonra `kunye-eser-oncesi-<uid>.sqlite` kopyası alınır.
Bu dosya dönen yedeklerin silme kuralına girmez. `fromLegacyWork` ile dönüştürme
UID'yi, eski alanları, PDF bağlarını ve müellif metnini korur. Nispet üretilmez.
Yedek alınamazsa yazım başlamaz. Yazım hatasında işlem geri alınır.
Geri dönmek için Yedekler → Yedekten geri yükle… ile işlem öncesi dosya seçilir.
Bu işlem veritabanının tamamını o ana döndürür. Sonraki değişiklikler için
geri yükleme öncesinde de kopya alınır.

İki kopya aynı UID'yi farklı düzenlediğinde geçici değerle birlikte iki tam sürüm
saklanır. Eşitleme ekranında iki sürümden biri seçilir. Aynı KP veya KE farklı
UID'lerde bulunursa işlem durur (KI-107). Canlı Word bağlantısı açılmadı.
Eklenti kararları ve ekleri için aktarım tasarımı ile sıkı dilim önerisi ADR-0006'da.
Kullanıcı verisi taşınmadı. Katalog ve kilit dosyaları değiştirilmedi.

### Doğrulama

- Linux x86_64, Node 24.22.3. `npm run typecheck`, masaüstü arayüzünün ayrı tip
  denetimi, `npm run build` ve `npm --prefix desktop/app run derle` geçti.
  Eklenti derlemesindeki ES2018 uyarısı KI-108'de.
- `npm test` 71 dosyada 1145/1145 geçti. Bunların 12’si `test/masaustu/otorite.test.ts` içinde. SQLite dosyasını
  yeniden açma, yedek hatası, dönüş, yarım yazımın geri alınması, yerel ve
  merkezli eşitleme, kimlik çakışması ve karar beklerken değişiklik sınandı.
- `npm run smoke` taklit Word ve gömülü Vefeyât 174/174 geçti.
  `npm --prefix vefeyat run build` ardından bağımsız Vefeyât 143/143 geçti.
- `node desktop/app/test/otorite-smoke.mjs` Chromium 156 ve derlenmiş Node
  işçisinde iptal, onay ve sürüm seçimini sınadı. Electron IPC taklit edildi.
  Gerçek Electron, kullanıcı bilgisayarı ve gerçek Word bu pakette denenmedi.
- Kök bağımlılık taraması ve masaüstü üretim bağımlılıkları taraması 0 bulgu.
  Ölçüm ayrıntıları `BENCHMARKS.md` içinde. 1.000 yapay eserle yedek ve
  taşıma ortancası 38,4 ms, ilk süreç içi eşitleme 122,2 ms.

## Şahıs kartı, baskılar ve yerel fişler (11D, 2026-12-11)

- Eser adı ve müellife göre baskı grubu önerilir. Kullanıcı onaylayıp ayırabilir.
  Yalnız kartın görünümü değişir. Karar kişi ve baskı bilgilerine bağlıdır.
  `otorite:baski-gruplari` tam yedeğe `editionChoices` olarak girer. Geri
  yükleme var olan kararların üzerine yazmaz. IndexedDB sürümü 2 olarak kaldı.
- **İlgili notlar** açılınca kütüphanedeki notlar kısa aralıklarla taranır.
  Künye ID'sini ayrı bir sözcük olarak yazabilir veya esere bağlı notu bulabilirsiniz.
- **Masaüstü → Word eşitlemesi → Şahıs kartı dosyasını kaydet…** ile etkin
  kaynakların fişleri, yorumları ve kaynaklı nispetler dışa aktarılır.
  Dosya açık metindir. Özel bir klasörde saklayın. PDF ve ek dosyalar taşınmaz.
  **Şahıs kartı → Masaüstü dosyasını aç…** seçilince dizin bir kez kurulur.
  Dosya değişirse yeniden açın. **Dosyayı kapat** ile oturumdan çıkarabilirsiniz.
- Açık KP etiketi fişte önceliklidir. Etiketsiz fişlerde baskının KTP numarası,
  yoksa aynı yerel anahtar ve başlık aranır. Eser ve kişi yönlendirmeleri izlenir.
  Reddedilmiş ve kaynaksız nispetler gösterilmez. İhtilaf ve kaynak korunur.
  Yerleşik kitap kaydında tek başına ad eşleşmesi kesin nispet sayılmaz.
  Katalog alanı değiştirilmedi. Masaüstü dosyası karar ve ek eşitlemesinden ayrıdır.
- Kartın hesaplama ölçümü `BENCHMARKS.md` içinde. Gerçek Word, gerçek Electron
  ve kullanıcı bilgisayarı bu pakette denenmedi.

### Kartın doğrulanması

- 71 dosyada 1.149/1.149 birim ve regresyon testi geçti. Kök tip denetimi,
  masaüstü arayüzü tip denetimi, eklenti ve masaüstü derlemeleri geçti.
  ES2018 hedefindeki büyük tamsayı uyarısı sürüyor (KI-108).
- Bağımsız Vefeyât 143/143 geçti. İlk denemede geçmiş görünümü liste
  dolmadan okunmuştu. Denetim aynı metnin yüklenmesini bekliyor.
  Künye taklit Word sınaması, gömülü Vefeyât 184/184 ve ayrı kart denemesi (17 kart kontrolü ve
  sayfa hatası kontrolü) geçti.
- Derlenmiş masaüstü veri işçisi ile Chromium arayüzünde dosya oluşturma
  doğrulandı. IPC ve dosya seçimi taklit edildi. SQLite sınamasında yapay
  kaynak, ihtilaf, ret, kişi ve eser yönlendirmeleri, silinmiş kayıt ve
  dosya yolu denetlendi. Kök ve masaüstü üretim bağımlılığı taramalarında
  bilinen güvenlik açığı bulunmadı.

## Kalanlar (sıra önerisi)

1. **Depo devamı:** karar/ek aktarımı için onaylı önizleme, bağımsız
   UID'leri uzlaştırma ekranı ve katalog onayından sonra sıkı dilim denemesi.
2. **Şahıs kartı** için gerçek Word denemesi ve KI-109 kapsamındaki büyük dosyalar.
3. **Tabakat pilotu (11F)** yalnız kullanıcının kendi nüshalarında yerel indeks
   (KI-097). Cilt ve sayfa kullanıcı onayı bekler.
4. **İlişki arayüzü (11E)** ve teşhisin belgedeki dipnot bağlamına bağlanması (AC-11B-2).
5. **Vefeyât Atlası (11G)**, masaüstünde.
6. **DİA adres değişikliği eşlemesi:** katalog oturumuyla birlikte yapılacak (KI-098).

## Açık sorunlar

KI-096…KI-109 (`docs/KNOWN-ISSUES.md`).
