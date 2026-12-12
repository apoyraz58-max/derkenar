# Adım 11 bağımsız denetimi (11A–11G)

Tarih: 12 Aralık 2026. Denetlenen uç: `claude/adim-11-atlas` @ `3415697`.
Düzeltmeler `claude/adim-11-denetim` dalında, ayrı commit'lerle.
Ortam: Linux kabı, Node 22, Chromium (Playwright). **Gerçek Word ve Windows'ta hiçbir deneme yapılmadı.**
"Taklit Word" Playwright ve sahte Office.js demektir. "Taklit IPC" Electron yerine Chromium ve sahte köprü demektir.

## 1. Özet

| Önem | Bulgu | Durum |
| --- | --- | --- |
| P0 | — | Veri kaybı, kimlik bozulması ya da izinsiz dış gönderim bulunmadı |
| P1 | B-01 İhtilaflı tarihte tek rivayete göre "imkânsız" hükmü | Giderildi (`8702cad`, KI-119) |
| P2 | B-02 Aynı KP'li iki zarf bütün eşitlemeyi durduruyordu | Kısmen giderildi (`cf59c66`, KI-107) |
| P2 | B-03 Atlas'ın mezhep ve disiplin süzgeçlerine veri akışı yoktu | Giderildi (`7481e41`, KI-116) |
| P2 | B-04 Masaüstü uçtan uca sınaması Atlas'tan beri çöküyordu, CI'da koşmuyordu | Giderildi (`3ad1ed3`) |
| P2 | Y-01 `claude/` dallarındaki tek seferlik iş akışları sürüm yayımlayabiliyor | Açık, kullanıcı kararı (KI-117) |
| P2 | Y-02 Masaüstü güncelleme bildirimi kararlı etiketi değil `main`'i izliyor | Açık, kullanıcı kararı (KI-118) |
| P2 | Y-03 11–12 Aralık'ta onayı belgelenmemiş `main` gönderimleri | Kullanıcıya soruldu, yanıt yok |
| P3 | B-05 Masaüstü `relations()` birleştirmeyi izlemiyor; ilişkiler kaynaklar arasında tekilleşmiyor | Açık (KI-120) |
| P3 | B-06 Teşhis paragraftaki başka şahsın eserini kanıt sayabilir | Açık (KI-114); yalnız açıklama ekranında, otomatik uygulama yok |

## 2. Dal ve yayın geçmişi

- Zincir doğrusal: `origin/main` `8d5950a` ⊂ `adim-11-kimlik` `f84c304` ⊂ `adim-11-tabakat` `5b27b09` ⊂
  `adim-11-iliskiler` `f962b07` ⊂ `adim-11-atlas` `3415697` (main'in 28 commit önünde).
  `adim-11-otorite` `e097917` tümüyle main'de. Kayıp commit bulunmadı.
- `main` 12 Aralık 00:41'den beri değişmedi: Adım 11 işi main'e gönderilmedi.
- **Y-03.** `b72ff46` (23:27) ve masaüstü 0.1.1/0.1.2 sürüm dosyası commit'leri (00:08, 00:41) main'e
  gönderilmiş, `deneme` kanalını yayımlamış. Bu gönderimlerin kullanıcı onayı depoda belgelenmemiş.
- Kanallar: Pages kökü `release.json`'daki kararlı etiketi (`v0.5.0-beta.1`), `/deneme/` main'i yayımlar;
  bu ayrım iş akışında doğru. Canlı sitenin kendisi vekil sunucu 403 verdiği için denetlenemedi
  (yeniden denenmedi, dolanılmadı); denetim depodaki iş akışı ve dosyalardan yapıldı.
- **Y-01.** `claude/masaustu-011-paket` (`9fc758f`) ve `claude/masaustu-012-paket` (`034427a`) dalları,
  dala gönderimle tetiklenen ve `contents: write` izniyle GitHub sürümü yayımlayan iş akışları taşıyor.
  `masaustu-v0.1.1-beta` ve `masaustu-v0.1.2-beta` sürümleri `github-actions[bot]` tarafından açılmış.
  Bir ajan `claude/` dalına göndererek sürüm yayımlayabilir; "etiketi kullanıcı oluşturur" kuralı
  teknik olarak korunmuyor. Öneri: sürüm işlerini gerekli onaylayıcılı bir GitHub ortamına bağlamak,
  tek seferlik iş akışlarını bu dallardan kaldırmak, `main` için dal koruması.
- **Y-02.** `pages.yml` `masaustu/surum.json`'u main'deki `desktop/app/surum.json`'dan kopyalıyor
  (0.1.2, `masaustu-v0.1.2-beta` sürüm dosyası). Kararlı kanaldaki masaüstü kullanıcısı main'e gelen
  her sürüm dosyasını görür. Öneri: dosyayı kararlı etiketten okumak.
- Sürüm tutarlılığı: eklenti `0.5.0-dev`, manifest `0.5.0.0`; bağımsız Vefeyât `0.4.0-dev`, manifest `0.4.0.0`;
  masaüstü `0.1.2`. Çelişki yok.

## 3. Bulgular

### B-01 (P1, akademik doğruluk) İhtilaflı tarihte tek rivayete göre imkânsızlık

- Dosya: `src/core/otorite/iliski.ts` (`deathOf`/`birthOf` yalnız tercih edilen rivayeti alıyordu).
- Yeniden üretim: hocanın vefatı için iki kaynaklı rivayet 1600 ve 1630, talebenin doğumu 1610.
  Hoca-talebe kaydı "imkânsız" sayılıp masaüstünde kaydedilemiyordu; ilişki tarihi ve eser nispeti de aynı.
- Etki: ihtilaflı rivayeti olan şahıslarda doğru ilişki engelleniyor, ihtilaf gizleniyordu.
- Düzeltme: denetimler bütün reddedilmemiş rivayetlerin kapsadığı aralıkla yapılır. Yalnız bütün
  rivayetlere göre imkânsızsa "imkânsız" denir. Yalnız bazılarına göre imkânsızsa "şüpheli" denir:
  "İhtilaflı tarihlerden birine göre aynı dönemde yaşamamışlar; rivayetleri karşılaştırın." Reddedilen rivayet sayılmaz.
- Sınama: `test/otorite/eser-iliski.test.ts` "ihtilaflı tarihlerde kronoloji", 4 test. Düzeltmeden önce
  iki test beklenen biçimde kaldı.

### B-02 (P2, eşitleme) Aynı KP'li iki zarf bütün eşitlemeyi durduruyordu (KI-107)

- Dosya: `desktop/veri/esitleme.ts` `syncPair`, `desktop/veri/uzak-esitleme.ts` merkez/uç.
- Yeniden üretim: iki bilgisayar aynı DİA şahsını ayrı ayrı kurar. Aynı KP iki ayrı UID ile oluşur.
  `syncPair` hata atıyordu; o kimlikle ilgisiz bütün kaynak, eser ve fiş değişiklikleri de eşitlenmiyordu.
- Düzeltme: o kimliğe ait zarflar karantinaya alınır (`SyncReport.blocked`) ve iki taraf kendi kaydını
  korur. Öteki kayıtlar eşitlenir. İmleç ilerlemez, çakışma her eşitlemede yeniden bildirilir. Merkez,
  ucun eski imlecini korur ve uç merkez imlecini ilerletmez.
- Sınama: `test/masaustu/otorite.test.ts` doğrudan çift ve merkez/uç (iki bilgisayar benzetimi).
  Beklentiler gevşetilmedi: iki kopyaya da yazılmama ve kayıp olmaması korunuyor, ilgisiz kayıtların
  eşitlenmesi ek olarak isteniyor.
- Kalan: ayrı UID'leri uzlaştırma ekranı yok (KI-107 açık). Cihazdan cihaza eşitleme uygulama
  arayüzüne bağlı değil; gerçek iki bilgisayarda denenmedi.

### B-03 (P2, veri akışı) Atlas'ın mezhep ve disiplin süzgeçleri boş kalıyordu

- Dosyalar: `desktop/kutuphane/word-esitleme.ts`, `desktop/kutuphane/iliskiler.ts` `atlasSnapshot`, `desktop/kutuphane/atlas.ts`.
- Bulgu: masaüstünde şahıs kaydı (`kind: "person"`) yazan hiçbir arayüz yok. Katalogdan kurulan kayıtta
  mezhep, disiplin ve kurum yok. "Word'den al", Word yedeğindeki `personAdditions`'ı (Şahıslarım'daki
  kaynaklı ekler) yok sayıyordu. Yer ve kurum yalnız ilişki kaydından dolabiliyordu; Mezhep ve
  Disiplin süzgeçleri gerçek kullanımda hiç dolamazdı. Atlas sınamaları bu alanları elle kurulmuş
  kayıtla denediği için durum görünmüyordu.
- Düzeltme: ekler Word'deki son hâliyle salt okunur saklanır (`word_person_additions`), Atlas'ta
  kayda uygulanır. Yönlendirilmiş eski kimliğe yazılmış ek hedef düğüme gider. Kaynaksız ek
  gösterilmez. Ek alanı olmayan eski yedek saklananı silmez. Şahıs kaydı yazılmaz, şema değişmez.
- Sınama: `word-esitleme.test.ts` (Word yedeğinden Atlas süzgecine), `atlas.test.ts`
  (birleştirilmiş kimlik). Birleştirme sınaması ilk sürümde kaldı ve hatayı gösterdi, sonra düzeltildi.

### B-04 (P2, sınama) Masaüstü uçtan uca sınaması çöküyordu

- `desktop/app/test/uctan-uca.mjs:154` `hasText: "Vefeyât"`, Atlas'ın eklediği "Vefeyât Atlası"
  düğmesine de uyuyordu. Playwright katı kipinde çöktü; 27 denetimin hiçbiri raporlanmadı.
- `masaustu-uygulama.yml` `claude/adim-11-**` dallarında çalışmadığı için kırılma görülmedi. Adım 11
  raporundaki "bütün sınamalar geçti" özeti bu sınamayı kapsamıyordu.
- Düzeltme: seçici yalnız "Vefeyât" düğmesine uyar, denetimler değişmedi; 27/27. İş akışı tetikleyicisine
  `claude/adim-11-**` eklendi. Gönderimde yalnız derler ve dener; sürüm işi yalnız `release` olayında.

### B-05 (P3) Masaüstü ilişkileri birleştirmeyi izlemiyor

`relations(lib, kp)` yalnız tam `from`/`to` eşleşmesine bakar. Atlas birleştirmeyi `resolvePerson` ile izler.
Aynı ilişkinin farklı kaynaklı kayıtları ayrı kenar olarak çizilir. Masaüstünde birleştirme ekranı
olmadığından bugün etkisi yok (KI-120).

### B-06 (P3) Teşhiste paragraf karışması

`noteContext` yayın yılını ömür tarihi saymaz; yalnız adın hemen yanındaki "(ö. X)" kaydını alır
(testli). Aynı dipnotta iki şahıs geçip eser ötekine aitse eser kanıtı yanlış adaya puan verebilir.
`resolveMention`'ı yalnız şahıs kartının "Paragraf ve dipnotlarla karşılaştır" açıklaması çağırır.
Sıralama gösterilir, otomatik karar uygulanmaz, belge değişmez (KI-114).

## 4. 11A–11G inceleme notları

- 11A kimlik: `deriveId` ve `mintId` eski BigInt sürümüyle 200.000 rastgele girdide bit düzeyinde aynı
  (türetme, üretme, çözümleme, bozuk sağlama hanesi; fark 0). Eski Şahıslar tablosu ve yerel anahtarlar
  korunuyor. Tek istisna: aynı ad ve tarihte farklı tam adlı adaşlar `|tam:` eki alır (belgeli).
- 11B teşhis: belirlenimci ve gerekçeli. Belge metni yalnız düğmeyle, tek `Word.run`'da okunur;
  WordApi 1.5 yoksa dipnot okunmaz. Teşhis modülleri başlangıç parçasına girmiyor (derleme bekçisi).
- 11C eser: katalog kaydı baskı olur, eser yalnız önerilir; atıf anahtarları değişmez.
- 11D kart: taklit Word'de sınanmış; gerçek Word'de denenmedi.
- 11E ilişkiler: kaynaksız ve imkânsız kayıt saklanmaz; B-01 ile ihtilaflı tarih artık engellemez.
- 11F Tabakat: yalnız yerel metin dizininden aday, onay adımı, sayfa haritası yoksa basılı sayfa boş;
  dışa aktarmadan önce nüsha, sayfa ve pasaj yeniden doğrulanır. Gerçek neşirle pilot yok (KI-097).
- 11G Atlas: kaynaksız kenar çizilmez, reddiye yeri muhataba yüklenmez, döküm tarihi "doğrulanmadı"
  diye işaretlenir, döküm diske yazılmaz. Veri akışı eksiği B-03'te giderildi. Döküm Vefeyât'ın Türkçe
  sütun başlıklarına bağlı (KI-115).

## 5. KI-096…KI-116 yeniden değerlendirmesi

| KI | Önem | Değerlendirme |
| --- | --- | --- |
| 096 | P2 | Doğru: 10,0 MB, en büyük dilim 1.181 KB, ölçümle doğrulandı. Açık |
| 097 | P2 | Doğru: gerçek neşir pilotu yok. Açık |
| 098 | P3 | Doğru. Açık |
| 099 | P2 | Kısmen giderildi; B-03 ile Word ekleri Atlas'a ulaşıyor, masaüstünde düzenleme yok |
| 100 | P3 | Doğru: yeniden aktarım 371 ms (bu ortam). Açık |
| 101 | P3 | Doğru: iskelet yalnız aday bulur. 11H'de sınır örnekleri genişletilecek |
| 102 | P3 | Doğru, kartta açıkça yazıyor |
| 103 | P3 | Doğru |
| 104 | P3 | Doğru: 5.000 satırda 196 ms (bu ortam) |
| 105 | P3 | Bilerek açık |
| 106 | P3 | Giderildi; gerçek Word doğrulaması yok |
| 107 | P2 | B-02 ile kısmen giderildi; uzlaştırma ekranı eksik |
| 108 | P3 | Giderildi; 200.000 girdiyle de doğrulandı |
| 109–112 | P3 | Doğru, açık |
| 113 | P3 | Doğru: ilişkiler cihaza bağlı |
| 114 | P3 | Doğru; B-06 örneği eklendi |
| 115 | P3 | Doğru |
| 116 | P3 | Güncellendi: süzgeçler Word eklerinden doluyor |

Yeni kayıtlar: KI-117 (Y-01), KI-118 (Y-02), KI-119 (B-01, giderildi), KI-120 (B-05).

## 6. Sınama ve ölçüm sonuçları

Aynı kapta sırayla. "Önce": temiz `3415697` çalışma ağacı. "Sonra": `claude/adim-11-denetim`.

| Denetim | Bildirilen | Önce | Sonra |
| --- | --- | --- | --- |
| `npm run typecheck` | 0 hata | 0 hata | 0 hata |
| `npm test` | 1182/1182 | 1182/1182 | 1189/1189 (+7 yeni) |
| `npm run build` | — | geçti | geçti |
| `npm run smoke` (gömülü Vefeyât dahil) | 188/188 | 188/188 | 188/188 |
| Bağımsız Vefeyât smoke | 144/144 | 144/144 | 144/144 |
| Masaüstü `tsc` | — | 0 hata | 0 hata |
| `derle` | — | geçti | geçti |
| `otorite-smoke.mjs` | geçti | 4 bölüm geçti | 4 bölüm geçti |
| `uctan-uca.mjs` | (raporda yok) | **çöktü** (B-04) | 27/27 |
| `pdf-uctan-uca.mjs` | — | 41/41 | 41/41 |
| `npm audit --audit-level=high` | — | 0 açık | 0 açık |
| Masaüstü `audit --omit=dev` | — | 0 açık | 0 açık |

| Ölçüm (ortanca) | Bildirilen | Önce | Sonra |
| --- | ---: | ---: | ---: |
| Atlas ağı, 1.000 ilişki | 6,84 ms | 8,38 ms | 5,94 ms |
| Silsile, 1.000 bağ | 0,44 ms | 0,72 ms | 0,48 ms |
| Döküm, 10.000 satır | 11,44 ms | 16,60 ms | 13,28 ms |
| Otorite kurma, 7.934 DİA satırı | — | 108,8 ms | 132,6 ms |
| Teşhis, 9 aday | 0,075 ms | 0,098 ms | 0,098 ms |
| Şahıslarım, 5.000 satır | — | 196,3 ms | 143,0 ms |
| Şahıs kartı, 5.000 + 5.000 | — | 9,7 ms | 6,6 ms |
| Tabakat araması, ortanca | — | 7,78 ms | 7,60 ms |

Aynı kapta iki ölçüm arasında %20–40 oynama var. Önce ve sonra arasındaki farklar kod
değişikliğinden değil, bu oynamadan kaynaklanıyor: düzeltmeler bu yollara dokunmadı. Bildirilen
sayılar Node 24'le, buradakiler Node 22'yle ölçüldü. Hepsi aynı mertebede; gerileme yok. Bu ölçümler
SQLite, IPC ve çizimi kapsamaz.

Eklenti paketi: `taskpane.js` 67.814 bayt, `commands.js` 14.843 bayt, parçalar toplamı 1.473.069 bayt.
Önce ve sonra bayt bayt aynı; düzeltmeler eklentinin derlenen koduna girmedi. RSS (otorite ölçümü)
419 → 422 MB.

**Ölçülmeyenler.** Gerçek Word'de soğuk/ılık açılış, yazma maliyeti, dipnot, Vefeyât sekmesi ve
Office.js eşitleme çağrısı sayısı ölçülmedi. Word kaynaklı gecikme bu kapta ölçülemez. Kod incelemesi:
Atlas, ilişkiler ve Tabakat eklentiye eklenmedi. Kartın bağlam okuması yalnız düğmeyle ve tek
`Word.run` ile yapılır. Teşhis tembel yüklenir. Derleme bekçisi `src/core/otorite/` kodunu başlangıç
parçasında reddeder. Tuş vuruşu başına otorite çağrısı yok.

## 7. Veri güvenliği

- Şema: IndexedDB değişmedi. SQLite'a yalnız yeni bir meta anahtarı (`word_person_additions`) eklendi.
- Kimlikler, PDF bağlantıları ve atıf anahtarları değişmedi.
- Hiçbir düzeltme kullanıcı verisini silmiyor. B-02 karantinası iki kopyadaki kaydı da korur.
- Ağ: denetlenen arayüzlerden dış istek yok; masaüstü uçtan uca sınamasında "arayüzden ağa istek yok" denetimi geçti.
- Kullanıcının Şahıslar tablosu depoya girmedi. Sınamalar yapay satır kullanır.
