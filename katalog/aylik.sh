#!/usr/bin/env bash
# Aylık güncelleme: DergiPark'a son güncellemeden bu yana eklenen makaleler. Her adım kaldığı yerden sürer;
# yarıda kesilirse yeniden çalıştırmak yeterli (biten adımlar hemen geçer).
#  1. DergiPark OAI, `from` = önceki güncellemenin günü (dp-update)
#  2. Yeni kaydı gelen dergilerin arşivi: yeni sayıların tarihi, ISSN (dp-archive)
#  3. Crossref: yeni önekler toplu, yeni DOI'ler tek tek (crossref-bulk, verify-loop)
#  4. Sayfası olmayan yeni makalelerin sayfaları, yeni makalelerin PDF bağlantıları (sayfa.sh, pdf.sh)
#  5. Belirsiz eşleşmeler güncel kurallarla, rapor
# Bitince log/aylik.log son satırı "aylık güncelleme bitti" olur; yayın (builtin-export, test, push) ayrıca yapılır.
set -e
cd "$(dirname "$0")"
mkdir -p log
L=log/aylik.log
echo "$(date -u +%FT%TZ) aylık güncelleme başladı" >> "$L"
python3 -u catalog.py dp-update >> "$L" 2>&1
python3 -u catalog.py dp-archive >> "$L" 2>&1
python3 -u catalog.py crossref-bulk >> "$L" 2>&1
python3 -u catalog.py verify-loop --batch 2000 --export-every 900 >> "$L" 2>&1
python3 -u catalog.py dp-pages >> "$L" 2>&1
./pdf.sh
python3 -u catalog.py resolve-reviews >> "$L" 2>&1
# Raporun ilk satırı son yayının sayılarıdır (yayın adımı yazar); korunur.
{ head -1 rapor/son-rapor.md; python3 catalog.py report; } > rapor/son-rapor.tmp && mv rapor/son-rapor.tmp rapor/son-rapor.md
echo "$(date -u +%FT%TZ) aylık güncelleme bitti" >> "$L"
