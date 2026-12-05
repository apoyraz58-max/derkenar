#!/bin/bash
# Kaynaklar arası sayfa farklarını DergiPark PDF'lerindeki basılı sayfa numaralarıyla çözer (kaldığı yerden).
cd "$(dirname "$0")"
python3 -u catalog.py verify-pages --gap 1.5 >> log/verify-pages.log 2>&1
