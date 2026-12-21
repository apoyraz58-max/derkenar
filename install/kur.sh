#!/bin/sh
# Künye: Mac kurulum ve güncelleme betiği.
# Çalıştırma (Terminal):  curl -fsSL {{BASE_URL}}kur-mac.sh | sh
# Kaldırma:               curl -fsSL {{BASE_URL}}kur-mac.sh | KUNYE_KALDIR=1 sh
#
# Ne yapar: güncel manifesti Word'ün eklenti klasörüne (wef) koyar ve Word'ün eklenti
# önbelleğini temizler. Künye kütüphanesinin saklandığı yere dokunmaz.
set -eu
ID='{{ADDIN_ID}}'
BASE='{{BASE_URL}}'
WORD="$HOME/Library/Containers/com.microsoft.Word/Data"
WEF="$WORD/Documents/wef"
CACHE="$WORD/Library/Application Support/Microsoft/Office/16.0/Wef"
TARGET="$WEF/{{FILE}}.manifest.xml"

say() { printf '  %s\n' "$1"; }
printf '\n\033[36m{{NAME}}\033[0m\n'

if [ ! -d "$WORD" ]; then
  say "Word bu Mac'te bulunamadı (ya da hiç açılmadı). Word'ü bir kez açıp kapatın, sonra yeniden deneyin."
  exit 1
fi
while pgrep -x "Microsoft Word" >/dev/null 2>&1; do
  say "Word açık. Belgelerinizi kaydedip Word'ü kapatın (Cmd+Q), sonra Enter'a basın."
  read -r _ </dev/tty
done

clear_cache() {
  if [ -d "$CACHE" ]; then
    find "$CACHE" -mindepth 1 -maxdepth 1 -exec rm -rf {} +
    say "Word'ün eklenti önbelleği temizlendi (kütüphaneniz yerinde)."
  fi
}

# Older copies of the manifest under another name would show Künye twice.
remove_copies() {
  [ -d "$WEF" ] || return 0
  for f in "$WEF"/*.xml; do
    [ -f "$f" ] || continue
    if grep -q "<Id>$ID</Id>" "$f"; then rm -f "$f"; fi
  done
}

if [ "${KUNYE_KALDIR:-}" != "" ]; then
  remove_copies
  clear_cache
  say "{{NAME}} kaldırıldı. Belgelerinizdeki atıflar ve kütüphaneniz silinmedi."
  exit 0
fi

mkdir -p "$WEF"
TMP="$(mktemp)"
trap 'rm -f "$TMP"' EXIT
curl -fsSL "${BASE}manifest.xml?t=$(date +%s)" -o "$TMP"
if ! grep -q "<Id>$ID</Id>" "$TMP"; then
  say "İndirilen dosya Künye manifesti değil; bağlantınızı kontrol edip yeniden deneyin."
  exit 1
fi
# The pane must load from Künye's own address, over https (nothing else is written to Word's folder).
SRC="$(sed -n 's:.*<SourceLocation DefaultValue="\([^"]*\)".*:\1:p' "$TMP" | head -n 1)"
case "$SRC" in
  "$BASE"*) ;;
  *) say "İndirilen manifest Künye'nin adresini göstermiyor ($SRC); kurulmadı."; exit 1 ;;
esac
if grep -q 'DefaultValue="http://' "$TMP"; then
  say "İndirilen manifestte şifresiz (http) adres var; kurulmadı."
  exit 1
fi
VERSION="$(sed -n 's:.*<Version>\(.*\)</Version>.*:\1:p' "$TMP" | head -n 1)"
remove_copies
cp "$TMP" "$TARGET"
clear_cache
say "{{NAME}} $VERSION hazır. Word'ü açın: şeritte {{NAME}} sekmesi görünür."
say "Görünmezse: Ekle > Eklentilerim > {{NAME}}."
printf '\n'
