#!/usr/bin/env bash
# ISAM Kütüphanesi din sınıfı kitap künyelerini kaldığı yerden toplar (robots.txt: istekler arası 300 sn).
# Kullanım: scripts/isam-collect.sh [SAYFA]   (varsayılan 2000: hepsi). Arka planda: setsid nohup scripts/isam-collect.sh &
set -euo pipefail
cd "$(dirname "$0")/.."
export NODE_USE_ENV_PROXY=1
exec node --no-warnings scripts/catalog.mjs collect --source isam --file data/catalog/isam/din.jsonl --limit "${1:-2000}" >> work/isam-collect.log 2>&1
