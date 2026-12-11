# ADR-0005 — Güvenli yerel iletişim

- **Statü:** Kabul edildi (2026-12-10, kullanıcı onayı). İlk öneri: 2026-12-10
- **İş paketi:** E3.02 (prototip), E3.05 (uygulama, onaydan sonra)
- **Kanıt:** `desktop/yerel-api/sunucu.ts`, `desktop/yerel-api/istemci.ts`,
  `test/prototip/yerel-api.test.ts` (14 test), `desktop/prototip/olcum/sonuc/tarayici-guvenlik.txt`
  (gerçek Chromium 153)

## Bağlam

Word eklentisi bir web sayfasıdır (GitHub Pages'ten, `https://…github.io`). Masaüstü
uygulamasıyla konuşması için bir kanal gerekir. Yetkisiz web sayfaları kullanıcının yerel
kütüphanesine erişememelidir.

## Seçenekler

| Seçenek | Değerlendirme |
| --- | --- |
| **127.0.0.1 HTTP API + eşleştirme** | Bütün masaüstü Word'lerde fetch ile ulaşılabilir (doğrulanmalı); tarayıcının CORS ve yerel ağ erişimi denetimleri ek savunma. Seçildi |
| WebSocket (127.0.0.1) | Aynı güvenlik soruları; CORS yok, origin denetimi elle. Sürekli bağlantı gerekmiyor |
| Özel URL şeması (`kunye://`) | Yalnız eklentiden masaüstüne tek yönlü; yanıt alınamaz. Masaüstünü açmak için yardımcı olabilir |
| Office'in paylaşılan ayarları / belge CustomXML | Masaüstü erişemez; veri belgeye yazılır (mahremiyet, E1.03) |
| Bulut aktarıcı | Kullanıcı verisi dışarı çıkar; çevrimdışı çalışmaz. Reddedildi |
| **Dosya paketi** (dışa/içe aktarma) | Her yerde çalışır, canlı değil. Yedek yol olarak seçildi |

## Karar (önerilen)

Tehdit modeli ve savunmalar (hepsi prototipte uygulandı ve test edildi):

| Tehdit | Savunma | Test |
| --- | --- | --- |
| Ağdaki başka makine | Yalnız `127.0.0.1`'e bağlanılır | "yalnız 127.0.0.1" |
| Yabancı web sayfası (CSRF, veri sızdırma) | Yalnız izinli origin'lere CORS; izinsiz origin'e 403 ve CORS başlığı yok | "izinsiz origin", gerçek Chromium denemesi |
| Basit form isteğiyle CSRF | Yalnız `application/json` (ön denetim zorunlu olur) | "form gövdeli basit POST" |
| DNS yeniden bağlama | `Host` yalnız `127.0.0.1:<port>` ya da `localhost:<port>` | "DNS yeniden bağlama" |
| Tarayıcı dışı yerel araç | Origin'siz istek reddedilir; jeton yalnız eşleştirildiği origin'den geçerli | "origin'siz istek", "çalınan jeton" |
| Eşleştirme kodunu deneme | Kod 8 karakter, 2 dk geçerli, tek kullanımlık, 5 yanlışta iptal | "eşleştirme kodu tek kullanımlıktır" |
| Port gaspı (sahte masaüstü) | Eşleştirme yanıtında HMAC(kod, istemci nonce + jeton) kanıtı | "sahte sunucu" |
| Jeton sızıntısı | Jeton origin'e bağlı, kapsamlı (okuma/yazma/eşitleme, kayıt türleri), masaüstünde yalnız SHA-256 özeti, arayüzden geri alınır | "kapsam dışı", "geri alınmış jeton" |
| Fazla veri | Veri kapsamı: istemci yalnız izinli kayıt türlerini görür (ör. fişler hariç) | "veri kapsamı" |
| Büyük gövdeyle bellek tüketimi | Gövde sınırı (32 MB) | — |

- Chromium'un yerel ağ erişimi ön denetimine (`Access-Control-Request-Private-Network`) yalnız
  izinli origin için olumlu yanıt verilir.
- Eşleştirme kullanıcı eylemidir: masaüstünde "Word'ü bağla" kodu gösterir, kullanıcı kodu
  eklentiye yazar. Masaüstü bağlı istemcileri ve son erişimi listeler; denetim kaydı tutar.
- Keşif kısa zaman aşımıyla (400 ms) dört sabit portu dener. Masaüstü yoksa eklenti
  beklemeden kendi kütüphanesiyle sürer (test: "masaüstü kapalıyken").
- Bağlantı TLS'siz HTTP'dir. 127.0.0.1 tarayıcılarda "güvenilir köken" sayılır ve trafik makineden
  çıkmaz. Yerel sertifika kurmak kullanıcıya kök sertifika yükletmeyi gerektirir; reddedildi.

## Doğrulanmamış (KI-066)

- **Word Online:** eklenti Office'in sayfası içinde, başka origin'deki bir iframe'de çalışır.
  Chromium'un yerel ağ erişimi izni iframe'e üst sayfanın izin politikasıyla devredilmelidir;
  Office'in bunu yapıp yapmadığı bilinmiyor. Yapmıyorsa Word Online'dan 127.0.0.1'e ulaşılamaz:
  Word Online için yol dosya paketidir.
- **Mac Word (WKWebView):** HTTPS sayfasından `http://127.0.0.1` isteğinin karma içerik olarak
  engellenip engellenmediği denenmedi.
- **Windows Word (WebView2):** Chromium tabanlı; yerel ağ erişimi denetiminin WebView2'de nasıl
  davrandığı denenmedi.

Bu üç satır gerçek Word'de denenmeden E3.05'e geçilmez. Deneme: `docs/KI-066-DENEME.md`.

Taklit ortamda bulunan (Chromium 153 + paketlenmiş Electron, 2026-12-10; gerçek Word değil):
Chromium genel bir HTTPS sayfasından 127.0.0.1'e isteği **yerel ağ erişimi izni** olmadan hiç
göndermez ("Permission was denied for this request to access the `loopback` address space").
Eski `Access-Control-Request-Private-Network` ön denetim başlığı artık gönderilmiyor. İzin
verilince CORS ön denetimi masaüstüne ulaşır ve eşleştirme, arama, eşitleme çalışır. Yani
WebView2 ve Word Online'da asıl soru, Office'in bu izni kullanıcıya sorup sormadığıdır.

## Ek: tarayıcı eklentisi (Künye Connector, E3.07, 2026-12-11)

- Köprü yalnız masaüstü ayarından açılır (varsayılan kapalı). Eklenti origin'leri
  (`chrome-extension://<32 harf>`, `moz-extension://<UUID>`) yalnız bu durumda kabul edilir ve
  yalnız `connector` kapsamını alır; Word eklentisi bu kapsamı alamaz.
- Chromium, 127.0.0.1 izni olan eklentinin GET isteğine `Origin` eklemez (POST'a ekler;
  2026-12-11'de Playwright'ın Chromium'unda görüldü). Origin'siz istek reddedilmeye devam eder;
  keşif için `/merhaba` POST ile de çağrılabilir.

## Sonuçlar

- Yerel API bir hızlandırıcıdır, zorunlu değildir: eklentinin temel işlevleri ona bağlı değildir.
- Tauri seçilirse sunucu Rust'ta yeniden yazılmalıdır (ADR-0002); Electron'da prototip kodu
  ana süreçte olduğu gibi çalışır (doğrulandı: Electron ana sürecinde dinliyor).
