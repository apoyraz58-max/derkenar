# Adım 9 kapanış raporu — PDF araştırma merkezi ve Künye Connector

- **Tarih:** 2026-12-11
- **Dal:** `claude/adim-9-tamamlama` (origin/main 90b28cf üzerinde; `main`'e birleştirilmedi)
- **Kapsam:** Adım 9'un iki iş paketi `main`'de: E3.06 PDF araştırma merkezi (9A,
  `docs/RAPOR-ADIM-9A.md`) ve E3.07 Künye Connector (9B, `docs/RAPOR-ADIM-9B.md`). İkisi
  2026-12-11'de kullanıcı onayıyla birleştirildi (c4ee02c); masaüstü ve Connector simgesi 90b28cf.
  Bu dal, kodla giderilebilecek kalan bulguları kapatır ve gerçek ortam denemesini hazırlar.

## Bu dalda yapılanlar

| Commit | Bulgu | Ne değişti |
| --- | --- | --- |
| d8cd0a3 | KI-094 (güvenlik) | Connector'ın PDF indirmesi bağlantıyı, ad çözümünde denetlenen IP'ye sabitler. Önceden `fetch` adı yeniden çözüyordu; kısa ömürlü DNS kaydıyla denetimden sonra özel adrese yönelme (DNS yeniden bağlama) payı vardı. Şimdi `node:http(s)` isteği, denetlenmiş adresi döndüren `lookup` ile yapılır; TLS ve `Host` başlığı özgün adla kalır. Her yönlendirmede ad yeniden çözülüp denetlenir |
| eb72b28 | KI-085 (kullanım) | PDF belge ayarlarında basılı sayfa düzeltmesine "Önek" alanı (A-12, Ek 3). Numara "A-1" diye yazılırsa önek kendiliğinden ayrılır. `setPrintedFrom` isteğe bağlı önek alır; bölüm listesi öneki gösterir |
| d723c4f | KI-089 (test) | Taklit Word smoke'unun ara sıra zaman aşımına uğrayan etiket adımı renk kaydının bitmesini bekler ve zaman aşımında durumu yazdırır. **Sebep bulunamadı** (aşağıda) |
| — | Belgeler | Elle deneme kılavuzu `docs/ADIM-9-DENEME.md`; 9A/9B raporlarında birleşme durumu; KNOWN-ISSUES, PROGRESS, CHANGELOG |

### KI-089 hakkında

90b28cf'nin Pages yayını (çalıştırma 48858820310) smoke'un etiket yeniden adlandırma adımında
düştü; aynı commit'in test iş akışındaki smoke geçti. Bu adım daha önce iki kez aynı biçimde
düşmüştü (KI-060, KI-089). Yerelde 6 koşuda, renk kaydına 800 ms yapay gecikme eklenerek ve
doldurma ile Enter arasına 1,2 sn bekleme konarak da üretilemedi; önceki "ileti ezilmesi"
varsayımı doğrulanmadı. Test gevşetilmedi: aynı ileti beklenir. Eklenen bekleme ve tanı çıktısı
bir sonraki düşüşte sebebi gösterecek. Yayın aynı commit için yeniden çalıştırıldı (canlıya
çıkışı kullanıcı birleştirmeyle onaylamıştı).

## Testler (bu dal, Linux kabı)

| Katman | Sonuç |
| --- | --- |
| Tip denetimi (Künye, bench, Vefeyât, masaüstü, Connector) | Geçti |
| Bütün birim testleri | 63 dosya, 1059/1059 |
| Güvenli indirme (sabitlenmiş bağlantı, yeniden bağlama, yönlendirmede yeniden denetim dahil) | 21/21 |
| Sayfa eşlemesi (önekli bölüm dahil) | 8/8 |
| PDF uçtan uca (gerçek Electron; yeni: önekli numara kaydı ve göstergesi) | 40/40 |
| Masaüstü uçtan uca (regresyon) | 27/27 |
| Connector uçtan uca (gerçek Chromium + gerçek masaüstü) | 25/25 |
| Taklit Word smoke + Vefeyât | Geçti (değişiklikten sonra 4 koşu) |

**Denenmeyen:** sabitlenmiş bağlantının https yolu gerçek bir sunucuyla denenmedi (kapta dış ağ
yok); http yolu yerel sunucuyla, IP'si değiştirilmiş adla denendi. Önek alanı gerçek bir kitapla
denenmedi.

## Gerçek ortamda kalanlar (kullanıcı)

Bunlar kodla kapatılamaz; kılavuz ve sonuç tabloları `docs/ADIM-9-DENEME.md`:

- **Connector (KI-091):** Chrome, Edge ve Firefox'un kurulu sürümleri; araç çubuğu tıklaması ve
  127.0.0.1 izin istemi; gerçek DergiPark, DİA, yayıncı, DSpace ve COinS sayfaları; gerçek https
  PDF indirmesi; panoya kopyalama.
- **PDF merkezi (KI-083, KI-086, KI-087, KI-088):** gerçek taranmış kitaplarda Türkçe, Arapça ve
  Osmanlıca OCR doğruluğu; parola korumalı, bozuk ve döndürülmüş PDF; Windows'ta büyük kitapla
  bellek ve açılış süresi.

Açık kalan ve kod gerektiren bulgular, bilerek bu dala alınmadı:

- KI-081 (çekirdek `fold`'u harekeyi boşluğa çeviriyor): eklentinin arama davranışını değiştirir;
  ayrı karar ister.
- KI-082 (Künye yedeği PDF işaretlerini taşımıyor): yedek biçimi değişikliği; Word eşitlemesi
  (E3.05) ile birlikte ele alınmalı.
- KI-084 (arama vurgusu metin parçası düzeyinde), KI-092 (yazar adı bölme), KI-093 (çevrimiçi
  DOI/ISBN çözümü yok, bilerek), KI-095 (kimlik dizini ilk kurulum maliyeti, izleniyor).

## Statü

E3.06 ve E3.07: **Gerçek ortam doğrulaması bekliyor.** Otomatik testler (Linux kabı ve CI'da
Linux/Windows/macOS) geçti; gerçek tarayıcı, Windows ve gerçek kitap denemeleri yapılmadı.

## Bağımsız denetim için

```bash
npm run typecheck && npx vitest run
npx vitest run test/masaustu/guvenli-indirme.test.ts test/pagemap.test.ts
(cd desktop/app && node derle.mjs && node test/pdf-uctan-uca.mjs && node test/uctan-uca.mjs)
npm run build:connector && node connector/test/uctan-uca.mjs
npm run build && npm run smoke
```
