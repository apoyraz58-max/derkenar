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

## Kalanlar (sıra önerisi)

1. **Depo:**
   - masaüstünde `person` ve `work` türleri (ADR-0004 zarfı) ve eski eser kayıtlarının taşınması;
   - eklentide IndexedDB deposu (şema yükseltmesi, sürüm notuyla);
   - sıkı dilim biçimi (KI-096, KI-099).
2. **Word'de şahıs kartı (11D):** yapıldı (taklit Word): seçili adın kimliği, kaynaklı bilgileri,
   kendi eserleri, başlığında adı geçen çalışmalar (KI-102 notuyla), karttan bilgi ekleme.
3. **Şahıs kartının kalanı:** baskı grupları ve fişler (KI-106); gerçek Word denemesi.
4. **İlişki arayüzü (11E)** ve teşhisin belgedeki dipnot bağlamına bağlanması (AC-11B-2).
5. **Tabakat pilotu (11F):** izinli neşir ve kullanıcı kararı gerekiyor (KI-097). Doğrulanmamış
   cilt/sayfa girilmeyecek.
6. **Vefeyât Atlası (11G)**, masaüstünde.
7. **DİA adres değişikliği eşlemesi:** katalog oturumuyla birlikte yapılacak (KI-098).

## Açık sorunlar

KI-096…KI-105 (`docs/KNOWN-ISSUES.md`). Kritik ya da yüksek (P1) sorun yok.
