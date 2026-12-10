# KI-066 denemesi: Word'den Künye Masaüstü'ne bağlantı

**Amaç:** Word eklentisinin, aynı bilgisayarda açık olan Künye Masaüstü'ne (`http://127.0.0.1:41760`)
gerçek Word'de ulaşıp ulaşamadığını öğrenmek. Masaüstü uygulamasının kapsamlı geliştirmesi bu
denemenin sonucuna göre planlanır (`docs/MASAUSTU-MIMARI.md` geçiş planı, aşama 0 ve 5).
Sonuç ne çıkarsa çıksın eklenti masaüstü olmadan tam çalışmayı sürdürür. Ulaşılamayan ortamda
eşitleme dosya paketiyle yapılır (ADR-0004, ADR-0005).

**Neden gerçek Word gerekiyor:** Chromium 153'te ölçüldü: genel bir HTTPS sayfasından 127.0.0.1'e
yapılan istek, tarayıcının **yerel ağ erişimi izni** olmadan hiç gönderilmiyor. İzin verilince istek
geçiyor ve eşleştirme, arama, eşitleme çalışıyor (`desktop/prototip/olcum/ki066-uctan-uca.mjs`,
14/14). Word'ün web görünümünün bu izni sorup sormadığını, reddedip reddetmediğini ancak gerçek
Word gösterir:

| Ortam | Bilinmeyen |
| --- | --- |
| Windows Word (WebView2) | Office yerel ağ iznini kullanıcıya soruyor mu, kendiliğinden reddediyor mu? |
| Word Online (Edge, Chrome) | Eklenti Office sayfasının içindeki bir çerçevede çalışır. Office çerçeveye bu izni devrediyor mu? |
| Mac Word (WKWebView) | HTTPS sayfasından `http://127.0.0.1` isteği karma içerik diye engelleniyor mu? |

## Güvenlik

- Deneme uygulaması kurulmaz, internete bağlanmaz ve kütüphanenize dokunmaz.
- Yalnız bu bilgisayarın içinden erişilen `127.0.0.1:41760` adresini açar.
- Yalnız Künye eklentisinin yayın adresinden (`https://apoyraz58-max.github.io`) gelen istekleri
  kabul eder; başka sitelere "403" der.
- Veri almak için masaüstünde üretilen, 2 dakika geçerli, tek kullanımlık kodla eşleşmek gerekir.
- İçindeki üç kayıt yapaydır ("Deneme kitabı…") ve uygulama kapanınca silinir.
- Rapor kütüphanenizden ya da belgenizden hiçbir şey içermez. İçerdikleri: Word sürümü, web
  görünümü bilgisi, izin durumu ve bağlantı sonuçları.
- Deneme bitince indirdiğiniz klasörü silebilirsiniz.

## Hazırlık (bir kez)

1. **Künye (deneme)** kurulu olmalı: `https://apoyraz58-max.github.io/derkenar/deneme/kur.html`.
   Kararlı Künye'nin yanına ayrı bir eklenti olarak kurulur ve ayrı bir kütüphane kullanır.
   Bağlantı denemesi bölümü yalnız deneme kanalında vardır.
2. **Masaüstü deneme uygulamasını indirin.** GitHub'da oturum açıkken:
   - Depo → **Actions** → **masaustu-prototip** → en üstteki yeşil (✓) çalıştırma → sayfanın
     altındaki **Artifacts** bölümü.
   - Windows: **Kunye-Masaustu-Deneme-windows-x64** (yaklaşık 150 MB zip).
   - Mac: **Kunye-Masaustu-Deneme-macos-arm64**.
3. **Windows:**
   - Zip'e sağ tıklayın → **Tümünü ayıkla**.
   - Çıkan klasörde **Kunye-Masaustu-Deneme.exe**'yi açın.
   - "Windows bilgisayarınızı korudu" derse: **Ek bilgi** → **Yine de çalıştır**.
   - Akıllı Uygulama Denetimi açılmayı tamamen engellerse denemeyi durdurun ve bana yazın: imzasız
     uygulama yolu o zaman kapalıdır. Bu da bir sonuçtur.
4. **Mac:**
   - Zip'in içindeki zip'i açın.
   - **Kunye-Masaustu-Deneme.app**'e sağ tıklayın → **Aç**.
   - Açmazsa Terminal'de uygulamanın bulunduğu klasörde
     `xattr -cr Kunye-Masaustu-Deneme.app` komutunu çalıştırıp yeniden deneyin.
5. Açılan pencerede **Dinlenen adres** yeşil ve `http://127.0.0.1:41760` olmalı.

![Masaüstü deneme penceresi](img/masaustu-deneme-penceresi.png)

## Deneme (her ortamda aynı)

Masaüstü deneme penceresi açıkken:

1. Word'de **Künye (deneme)** penceresini açın → **Aktar** sekmesi → en altta **Masaüstü bağlantısı
   denemesi** → **Bağlantıyı dene**.
2. Word ya da tarayıcı **"yerel ağdaki cihazlara erişim"** gibi bir izin sorarsa **İzin ver**'e basın.
   Sorunun çıktığını ve tam metnini not edin (ekran görüntüsü en iyisi). İzin sorulmadıysa bunu da
   not edin.
3. Masaüstü penceresinde **Gelen istekler** sayısına bakın: arttı mı?
4. Eklentide kod kutusu çıktıysa (masaüstü bulundu):
   - masaüstünde **Kod üret**'e basın;
   - 8 harfli kodu eklentideki kutuya yazın;
   - **Eşleştir**'e basın.
5. Eklentide **Raporu kopyala**, masaüstünde **Kaydı kopyala**. İkisini de bana yapıştırın.

Denenecek ortamlar (önem sırasıyla):

| # | Ortam | Not |
| --- | --- | --- |
| A | Windows'ta Word masaüstü | Asıl kullandığınız ortam |
| B | Word Online, Edge | Belgede **Giriş → Eklentiler → Eklentilerim → Eklentimi Karşıya Yükle** → `deneme/kur.html`'den indirilen deneme manifesti |
| C | Word Online, Chrome | B ile aynı |
| D | Mac Word | Mac'iniz varsa |

B ve C'de eklentiyi Word Online'a eklemek zahmetliyse A tek başına da yararlıdır.

## Rapor nasıl okunur (benim için)

| Eklenti raporu | Masaüstü kaydı | Anlamı |
| --- | --- | --- |
| `Sonuç: BAŞARILI` | `OPTIONS … 204`, `POST /eslesme 200` … | Bu ortamda canlı eşitleme mümkün (aşama 5) |
| `AĞ HATASI`, izin `denied` | 0 istek | Web görünümü izni reddediyor: istek makineden çıkmadan engelleniyor |
| `AĞ HATASI`, izin `prompt` ya da `yok` | 0 istek | Engel web görünümünde (izin, karma içerik ya da Office politikası); izin sorusu çıktı mı, ona bakılır |
| `AĞ HATASI` | `OPTIONS … 403` ya da `GET … 403` | İstek ulaştı ama origin beklenenden farklı: kayıttaki origin'e bakılır |
| `CSP` | 0 istek | Kararlı kanal ya da eski önbellek: eklenti deneme kanalı değil |
| `ZAMAN AŞIMI` | — | Güvenlik duvarı ya da yavaş açılış; masaüstü açık mı? |

## Sonuçlar

| Ortam | Tarih | Word / tarayıcı sürümü | İzin sorusu | Sonuç | Masaüstü kaydı |
| --- | --- | --- | --- | --- | --- |
| A Windows Word | | | | | |
| B Word Online, Edge | | | | | |
| C Word Online, Chrome | | | | | |
| D Mac Word | | | | | |

Taklit ortam (gerçek Word DEĞİL; Chromium 153 + paketlenmiş Electron 45.7, Linux, 2026-12-10):
izinsiz ulaşılamadı ve masaüstüne 0 istek geldi; izinle BAŞARILI; yabancı origin 403. Komut:
`node desktop/prototip/olcum/ki066-uctan-uca.mjs <deneme yapısı>`.

## Deneme bittikten sonra

- Sonuçlar bu dosyaya, ADR-0005'in "Doğrulanmamış" bölümüne ve KI-066'ya işlenir.
- Eklentideki deneme bölümü (`src/addin/pane/masaustu-deneme.ts`) ve deneme kanalı CSP'sindeki
  portlar kaldırılır ya da gerçek özelliğe dönüştürülür; kararlı kanala bu hâliyle girmez.
