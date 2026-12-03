#!/usr/bin/env bash
# Bütün DergiPark makalelerinin PDF bağlantılarını toplar (yeni makaleler önce); kaldığı yerden sürer.
# Sayfa toplayıcı çalışıyorsa istekler arası 1,5 sn, değilse 1 sn (DergiPark'a toplam ≤ 2 istek/sn).
cd "$(dirname "$0")"
mkdir -p log
GAP=1.0
pgrep -f "catalog.py dp-pages" >/dev/null && GAP=1.5
python3 -u catalog.py dp-pdf --gap "$GAP" >> log/dp-pdf.log 2>&1
