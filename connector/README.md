# Künye Connector

Tarayıcıda açık sayfanın künyesini okuyup gözden geçirmenizi sağlayan ve onayınızla Künye'ye
kaydeden tarayıcı eklentisi (Manifest V3). Sayfanın kendi üstverisini kullanır: Highwire
`citation_*` (DergiPark, OJS, yayıncılar), Dublin Core (açık arşivler), schema.org JSON-LD,
COinS (kütüphane katalogları), PRISM. DİA maddesi adresinden tanınır, künyesi Künye'nin
yerleşik DİA kataloğundan gelir. Sayfada olmayan bilgi yazılmaz.

## Ne yapar, ne yapmaz

- Sayfayı **yalnız siz simgeye bastığınızda** ve yalnız o sekmede okur (`activeTab`). Arka planda
  çalışan betiği, içerik betiği, takip ya da analitiği yoktur.
- Künyeyi düzenlenebilir formda gösterir; her alanın hangi etiketten geldiği yazılır. Siz
  "Künye'ye kaydet" demeden hiçbir şey kaydedilmez.
- Künye Masaüstü açıksa ve eşleştirildiyse kütüphanenizde **zaten olup olmadığını** gösterir
  (DOI, ISBN ya da başlık + yazar + yıl); varsa ikinci kayıt açılmaz. Yerleşik katalogda
  doğrulanmış künyesi varsa onu önerir.
- PDF'yi yalnız siz isterseniz, yalnız sayfanın bildirdiği bağlantıdan ve masaüstü indirir.
  Tarayıcı çerezleri gönderilmez (erişim duvarı aşılmaz); yerel ağ adreslerine gidilmez.
- Masaüstü yoksa künye kaybolmaz: "Dosya olarak indir" (Word'deki Künye ve Künye Masaüstü içe
  aktarır) ya da "Panoya kopyala" (CSL JSON).
- İzinler: `activeTab`, `scripting`, `storage`. Masaüstüne bağlanmak için yalnız
  `http://127.0.0.1/*` izni istenir, o da "Masaüstüne bağlan"a bastığınızda. Masaüstü dışında
  hiçbir sunucuya istek atılmaz.

## Kurulum (geliştirici kipi)

Mağazada yayımlanmadı. Derleme:

```bash
npm run build:connector
```

- **Chrome / Edge:** `chrome://extensions` (Edge: `edge://extensions`) → Geliştirici modu →
  "Paketlenmemiş öğe yükle" → `connector/dist/chrome`.
- **Firefox (128+):** `about:debugging#/runtime/this-firefox` → "Geçici eklenti yükle" →
  `connector/dist/firefox/manifest.json`. Firefox'ta **denenmedi** (KI-091).

## Masaüstüne bağlama

1. Künye Masaüstü → Eşitleme → "Connector bağlantısını aç" (varsayılan kapalıdır).
2. "Eşleştirme kodu göster": 8 haneli kod 2 dakika geçerlidir.
3. Eklenti penceresinin altındaki kutuya kodu yazın, "Masaüstüne bağlan".

Bağlantı masaüstündeki listeden kaldırılabilir; eklenti yalnız künye denetletme ve kaydetme
yetkisi alır, kütüphanenizi okuyamaz.

## Geliştirme

```bash
npx tsc -p connector/tsconfig.json          # tip denetimi (npm run typecheck içinde)
npx vitest run test/connector               # çıkarma ve izin/ağ denetimi
node connector/test/uctan-uca.mjs           # gerçek Chromium + gerçek masaüstü (Xvfb)
node connector/test/olc.mjs 100000          # ölçüm
```

Uçtan uca deneme masaüstünün derlenmiş olmasını ister (`cd desktop/app && node derle.mjs`).
Ayrıntılar ve sonuçlar: `docs/RAPOR-ADIM-9B.md`.
