
| Kayıt | Yöntem | Yazma/dizin | Dosya | Arama p50 / p95 | Soğuk açılış + ilk arama | İlk 20 aynı | Çekirdek sonuçlarını bulma |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 10.000 | SQLite FTS5 unicode61 | 504 ms | 9.0 MB | 1.42 / 8.66 ms | 6 ms | 10/12 (turidi, tazan) | 82.6 % |
| 10.000 | SQLite FTS5 trigram | 546 ms | 14.2 MB | 1.72 / 8.86 ms | 5 ms | 12/12 | 100.0 % |
| 10.000 | Çekirdek SearchIndex (bellek) | 212 ms (dizin) | — | 4.95 / 11.69 ms | — | taban | taban |
| 50.000 | SQLite FTS5 unicode61 | 2241 ms | 45.1 MB | 7.01 / 62.19 ms | 27 ms | 10/12 (turidi, tazan) | 82.5 % |
| 50.000 | SQLite FTS5 trigram | 2873 ms | 67.0 MB | 9.37 / 62.78 ms | 32 ms | 12/12 | 100.0 % |
| 50.000 | Çekirdek SearchIndex (bellek) | 661 ms (dizin) | — | 29.22 / 99.54 ms | — | taban | taban |
| 200.000 | SQLite FTS5 unicode61 | 9134 ms | 181.3 MB | 35.54 / 356.20 ms | 189 ms | 10/12 (turidi, tazan) | 82.4 % |
| 200.000 | SQLite FTS5 trigram | 16424 ms | 266.5 MB | 71.73 / 349.01 ms | 175 ms | 12/12 | 100.0 % |
| 200.000 | Çekirdek SearchIndex (bellek) | 3602 ms (dizin) | — | 121.83 / 430.23 ms | — | taban | taban |

| Kütüphane | İlk eşitleme (hepsi) | 100 değişiklik | Değişiklik yokken |
| --- | --- | --- | --- |
| 10.000 | 1120 ms | 33.0 ms (100 değişiklik) | 0.5 ms |
| 50.000 | 5205 ms | 45.5 ms (100 değişiklik) | 2.2 ms |
