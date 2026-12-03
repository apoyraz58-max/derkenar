#!/usr/bin/env bash
# Sayfası olmayan DergiPark makalelerinin sayfalarını makale sayfasından ve PDF'ten (metin/OCR) toplar.
# Kaldığı yerden sürer; yeniden çalıştırmak yeterli.
cd "$(dirname "$0")"
mkdir -p log
python3 -u catalog.py dp-pages >> log/dp-pages.log 2>&1
python3 catalog.py builtin-export >> log/dp-pages.log 2>&1
python3 catalog.py report > rapor/son-rapor.md
