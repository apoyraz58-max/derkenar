# Sürüm yönetimi

Künye iki kanalda yayımlanır. Bu belge kanalları, sürüm numaralarını, yayın adımlarını,
güncelleme ve geri dönüş politikasını anlatır. Uygulama: `.github/workflows/pages.yml`,
`scripts/build.mjs`, `release.json`, `src/addin/channel.ts`.

## 1. Kanallar

| | Kararlı | Deneme |
|---|---|---|
| Adres | `…/derkenar/` (kök) | `…/derkenar/deneme/` |
| Kaynak | `release.json`'daki etiket (ör. `v0.4.0-rc.1`) | `main` dalının son hâli |
| Eklenti | "Künye", Id `8b2e4f17-…` (değişmez) | "Künye (deneme)", Id `5d0c3a8e-…` |
| Kütüphane (IndexedDB) | `derkenar` | `derkenar-deneme` (ayrı) |
| Yerleşik veri (`data/`) | kendi kopyası | kararlı sürümünkini okur (`../data/`) |
| Kurulum | `kur.html` | `deneme/kur.html` |
| Kimin için | herkes | yeni özellikleri önceden deneyenler |

- İki eklenti aynı Word'e **yan yana** kurulabilir: ayrı Id, ayrı şerit sekmesi
  ("Künye (deneme)"), Windows'ta ayrı klasör (`%LOCALAPPDATA%\Kunye-deneme`), Mac'te ayrı
  manifest dosyası (`kunye-deneme.manifest.xml`).
- Deneme kanalı kararlı kütüphaneyi **hiç açmaz**. Bu bilinçli bir karardır: deneme kodundaki
  bir şema yükseltmesi kararlı kütüphaneyi yükseltirse eski (kararlı) kod onu açamaz. Kaynakları
  denemek için kararlı Künye'den "Künye yedeği" alınıp denemede içe aktarılır.
- Vefeyât'ın kendi veritabanı (`vefeyat`) iki kanalda ortaktır (KI-047).
- `release.json`'da `kararli` boşken kök de `main`'den yapılır: kanallardan önceki davranış
  sürer, canlı sitede kendiliğinden bir değişiklik olmaz. Kökü bir etikete bağlamak kullanıcının
  onayıyla yapılır (CLAUDE.md, "Yayın ve dal kuralı").

### Neden deneme kanalı veriyi kararlıdan okur?

`data/` yaklaşık 530 MB'tır; iki kopya GitHub Pages'in 1 GB sınırını aşar (KI-015). Deneme
derlemesi `SHARED_DATA=../` ile yapılır, `data/` üretmez ve yerleşik veriyi kararlı sürümün
adresinden okur. İş akışı site boyutunu ölçer, 950 MB'ı geçerse yayımlamaz.

Sonuçları:
- `main`'deki katalog güncellemeleri (zamanlanmış katalog oturumu) kullanıcıya **kararlı
  sürümle** ulaşır. Deneme kanalındaki kod da kararlı sürümün verisiyle çalışır.
- Yerleşik veri biçimini değiştiren bir iş deneme kanalında denenemez; böyle bir değişiklik
  ancak eski biçimi de okuyabiliyorsa `main`'e girer, yoksa ayrı bir sürüm adayıyla yayımlanır.

## 2. Sürüm numaraları

- Biçim: `ANA.ARA.YAMA`; beta için `-beta.N` (`0.5.0-beta.1`), aday için `-rc.N`
  (`0.4.0-rc.1`). Etiket `v` ile başlar.
- **Beta:** bir yol haritası adımının bitişinde, gerçek ortam denemeleri tamamlanmadan geniş
  denemeye açılan ara sürüm. Kullanıcının onayıyla kökte de yayımlanabilir; kararlı sürüm
  ölçütlerini (§3) karşıladığı iddia edilmez, sürüm notunda açık sorunlar yazılır. Ölçütler
  sağlanınca aynı ara sürümün `-rc.N`'i, sonra etiketsiz sürümü gelir.
- `package.json`'da geliştirilen sürüm `-dev` ekiyle durur (`0.4.0-dev`). Deneme derlemesi
  `0.4.0.<CI no>` gösterir.
- Kararlı derleme sürümünü etiketten alır (`RELEASE_VERSION`); manifest sürümü
  `0.4.0.<CI no>`'dur (Office dört sayı ister).
- Yama (`0.4.1`): yalnız hata düzeltmesi, veri ve şema değişmez. Ara (`0.5.0`): yeni özellik,
  şema ya da belge biçimi değişebilir (geriye dönük okuma her zaman korunur).

## 3. Yayın adımları

1. İş `claude/<konu>` dalında biter; testler, smoke ve raporlar geçer.
2. Kullanıcının onayıyla `main`'e birleşir → **deneme kanalına** çıkar.
3. Deneme kanalında ve gerçek Word'de `docs/GERCEK-WORD-KONTROL.md` doldurulur.
4. Sürüm notu `CHANGELOG.md`'de yazılır (Eklenen, Değişen, Düzeltilen, Güvenlik,
   Bilinen sorunlar).
5. **Kullanıcının onayıyla** etiket konur (`git tag -a v0.4.0-rc.1`) ve `release.json`'daki
   `kararli` bu etikete çevrilir. `main`'e gönderilen bu değişiklik kökü etikete bağlar.
6. Etiketsiz ya da onaysız hiçbir derleme köke çıkmaz.
7. GitHub'da sürüm (Release) yayımlanınca `masaustu-uygulama` iş akışı o etiketten Künye
   Masaüstü Windows kurulum paketini ve Künye Connector paketini derler, dener ve sürüme ekler
   (imzasız; KI-073).

### Kararlı sürüm ölçütleri

Bir etiket ancak şunlar sağlanınca kararlı sayılır:
- `npm run typecheck`, `npm test`, `npm run build`, `npm run smoke` geçer; `npm audit
  --audit-level=high` uyarısızdır.
- `npm run report:isnad`: dipnotlu kılavuz farklarının gerekçesiz olanı 0.
- `docs/KNOWN-ISSUES.md`'de açık kritik ya da yüksek sorun yoktur.
- `docs/GERCEK-WORD-KONTROL.md`'nin "zorunlu" satırları en az bir Windows ve bir Mac Word'de
  denenmiştir. Denenmemiş satır varsa sürüm `-rc` olarak kalır.

## 4. Güncelleme politikası

- Pencerenin içi (kod, stil, veri) sitede değişince Word'ün bir sonraki açılışında güncellenir.
  Dosya adresleri sürüm numarası taşır; Word eski kopyayı gösterirse pencere bunu söyler.
- Şerit (düğmeler, simgeler) yalnız yeniden kurulumla değişir. Manifest adresleri şeridin
  parmak izini taşır; değişince pencere "yeniden kurun" uyarısı gösterir. Kurulum satırı
  kütüphaneye dokunmaz.
- Kütüphane şeması yükselmeden önce kayıtlar `derkenar-guvenlik` veritabanına kopyalanır
  (E1.04). Şema yükseltmesi yalnız ara sürümde ve sürüm notunda yazılarak yapılır.
- Belgelerdeki atıf verisi (CustomXML, `DERKENAR:` etiketleri) geriye dönük okunur; yeni bir
  sürüm eski belgeyi her zaman açar.

## 5. Geri dönüş

- **Kalıcı:** `release.json`'daki `kararli` önceki etikete çevrilip `main`'e gönderilir
  (kullanıcının onayıyla). Sonraki her yayın bu etiketi kullanır.
- **Hemen:** GitHub'da Actions → pages → "Run workflow", `kararli` alanına önceki etiket.
  Bu yalnız o çalıştırmayı etkiler; `main`'e bir sonraki gönderim `release.json`'a döner,
  bu yüzden ardından kalıcı adım da yapılır.
- **Şema sınırı:** geri dönülen sürümün `DB_VERSION`'ı kütüphanenin şemasından düşükse eski kod
  kütüphaneyi açamaz. Bu durumda Bilgi sekmesindeki "yükseltme öncesi yedeği geri yükle" ya da
  bir "Künye yedeği" kullanılır. Bu yüzden şema yükselten sürümden geri dönüş sürüm notunda
  ayrıca uyarılır.
- Belgeler geri dönüşten etkilenmez: atıf verisi belgede durur.

## 6. Kurulum

- `kur.html` (her kanalın kendi sayfası): Windows'ta tek PowerShell satırı, Mac'te tek Terminal
  satırı, Word Online için manifest indirme. Betikler indirilen manifestin Id'sini ve kanalın
  https adresini denetler; kütüphaneye dokunmaz.
- Kaldırma: aynı satır `KUNYE_KALDIR=1` ile; yalnız o kanalın eklentisini kaldırır.
- Kararlı sayfa deneme kanalını, deneme sayfası kararlıyı ve ayrı kütüphaneyi anlatır.
