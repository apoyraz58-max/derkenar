
Platform: linux x64; tekrar 10 (+1 ilk çalıştırma); bekleme 3000 ms; Xvfb, yazılım çizimi

| Ölçüt | electron | tauri |
| --- | --- | --- |
| İlk çalıştırma: hazır | 916 ms | 1916 ms |
| Hazır (medyan / p95) | 1011 / 1150 ms | 1901 / 2031 ms |
| Kabuk maliyeti: web görünümü sayfayı çalıştırana kadar (medyan) | 166 ms | 710 ms |
| Çekirdek iş yükü sayfada (medyan) | 756 ms | 1119 ms |
|   bunun 300 atıf + kaynakça kısmı | 528 ms | 891 ms |
| Bellek: PSS, süreç ağacı (medyan) | 342 MB | 240 MB |
| Bellek: RSS toplamı (medyan) | 684 MB | 377 MB |
| Süreçler (ilk ölçüm) | 6: electron 91; electron 17; electron 75; electron 17; electron 115; electron 28 | 3: kunye-masaustu- 85; WebKitNetworkPr 21; WebKitWebProces 131 |
| Dağıtılan dosyalar (açılmış) | 274.8 MB | 4.9 MB |
| Dosya başına gzip -9 (zip kurulum paketine yakın) | 119.8 MB | 2.1 MB |
| Çıktı özeti (Node başvurusu: d26fcc4c) | d26fcc4c | d26fcc4c |
