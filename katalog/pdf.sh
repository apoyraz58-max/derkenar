#!/usr/bin/env bash
# DergiPark PDF bağlantıları: önce sayı sayfalarından (sayı başına bir istek, sayıdaki bütün makaleler),
# sonra sayı sayfasında bulunmayan makaleler tek tek makale sayfasından. Kaldığı yerden sürer.
# Sayfa toplayıcı çalışıyorsa istekler arası 1,5 sn, değilse 1 sn (DergiPark'a toplam ≤ 2 istek/sn).
cd "$(dirname "$0")"
mkdir -p log
GAP=1.0
pgrep -f "catalog.py dp-pages" >/dev/null && GAP=1.5
python3 -u catalog.py dp-issue-pdf --gap "$GAP" ${PDF_NEEDED:+--needed} >> log/dp-pdf.log 2>&1
python3 -u catalog.py dp-pdf --gap "$GAP" >> log/dp-pdf.log 2>&1
