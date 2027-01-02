#!/usr/bin/env bash
# Aylık güncelleme, yayından artımlı: yayımlanmış yerleşik veritabanı (data/builtin) temeldir; DergiPark'a son
# güncellemeden bu yana eklenen makaleler küçük ayrı bir veritabanında (artimli.sqlite3) toplanır, doğrulanır ve
# yayımlanmış veriye eklenir. Tam katalog veritabanı (derkenar.sqlite3) gerekmez. Kaldığı yer artimli.json'dadır
# (depoda). Her adım kaldığı yerden sürer; yarıda kesilirse yeniden çalıştırmak yeterli.
#  1. DergiPark OAI, `from` = önceki güncellemenin başlangıcından bir gün önce (dp-update)
#  2. Yeni kaydı gelen dergilerin arşivi: yeni sayıların tarihi, ISSN (dp-archive)
#  3. Crossref: yalnız küçük önekler toplu, öteki DOI'ler tek tek (crossref-bulk --max-total 0, verify-loop)
#  4. Sayfası olmayan makalelerin sayfaları, PDF bağlantıları (dp-pages, pdf.sh)
#  5. Belirsiz eşleşmeler güncel kurallarla; yayımlanmış veriyle birleştirme (builtin-merge)
# Bitince log/aylik.log son satırı "aylık güncelleme bitti" olur; yayın (test, push) ayrıca yapılır.
set -e
cd "$(dirname "$0")"
mkdir -p log
export DERKENAR_DB="$PWD/artimli.sqlite3" DERKENAR_RAW_DB="$PWD/artimli-ham.sqlite3"
L=log/aylik.log
echo "$(date -u +%FT%TZ) aylık güncelleme başladı (yayından artımlı)" >> "$L"
python3 -u catalog.py dp-update >> "$L" 2>&1
python3 -u catalog.py dp-archive >> "$L" 2>&1
python3 -u catalog.py crossref-bulk --max-total 0 >> "$L" 2>&1
python3 -u catalog.py verify-loop --batch 2000 --no-report >> "$L" 2>&1
python3 -u catalog.py dp-pages >> "$L" 2>&1
PDF_NEEDED=1 ./pdf.sh
python3 -u catalog.py resolve-reviews >> "$L" 2>&1
python3 -u catalog.py builtin-merge >> "$L" 2>&1
echo "$(date -u +%FT%TZ) aylık güncelleme bitti" >> "$L"
