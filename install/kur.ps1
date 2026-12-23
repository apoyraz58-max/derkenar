# Künye: Windows kurulum ve güncelleme betiği.
# Çalıştırma (PowerShell):  irm {{BASE_URL}}kur-windows.txt | iex
# Kaldırma:                 $env:KUNYE_KALDIR=1; irm {{BASE_URL}}kur-windows.txt | iex
#
# Ne yapar:
#  1. Güncel manifesti {{BASE_URL}}manifest.xml adresinden indirir.
#  2. Künye daha önce paylaşılan bir klasörden (Güvenilen Eklenti Kataloğu) kurulduysa
#     oradaki eski manifestin yerine yenisini koyar; kurulmadıysa manifesti Word'e
#     geliştirici eklentisi olarak tanıtır (yalnız bu kullanıcı için, yönetici izni gerekmez).
#  3. Word'ün eklenti önbelleğini temizler. Künye kütüphanesinin saklandığı webview2
#     klasörüne dokunmaz.
#
# Kalıcı kurulum (Künye sekmesi Word her açıldığında kayboluyorsa; yönetici PowerShell'i):
#   $env:KUNYE_KATALOG=1; irm {{BASE_URL}}kur-windows.txt | iex
# Manifest klasörünü yalnız bu kullanıcıya okuma izniyle paylaştırır ve Word'e güvenilen
# eklenti kataloğu olarak tanıtır. Word'de bir kez: Ekle > Eklentilerim > Paylaşılan Klasör.
$ErrorActionPreference = 'Stop'
$Id = '{{ADDIN_ID}}'
$Base = '{{BASE_URL}}'
$Office = 'HKCU:\Software\Microsoft\Office\16.0\WEF'
if (-not $env:LOCALAPPDATA) { throw 'LOCALAPPDATA tanımlı değil; kurulum yapılmadı.' }
$Dir = Join-Path $env:LOCALAPPDATA '{{DIR}}'
$Manifest = Join-Path $Dir 'manifest.xml'
$Wef = Join-Path $env:LOCALAPPDATA 'Microsoft\Office\16.0\Wef'

function Say($text) { Write-Host "  $text" }

Write-Host ''
Write-Host '{{NAME}}' -ForegroundColor Cyan

while (Get-Process -Name WINWORD -ErrorAction SilentlyContinue) {
  Say 'Word açık. Belgelerinizi kaydedip Word''ü kapatın, sonra Enter''a basın.'
  Read-Host | Out-Null
}

function Clear-AddinCache {
  if (-not (Test-Path $Wef)) { return }
  # webview2 holds the pane's own storage (the library); everything else is a cache.
  Get-ChildItem -LiteralPath $Wef -Force | Where-Object { $_.Name -ne 'webview2' } |
    Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
  Say 'Word''ün eklenti önbelleği temizlendi (kütüphaneniz yerinde).'
}

# Shared folders listed as trusted catalogs, with the manifest files in them that are Künye's.
function Find-CatalogCopies {
  $found = @()
  $catalogs = Join-Path $Office 'TrustedCatalogs'
  if (-not (Test-Path $catalogs)) { return $found }
  foreach ($key in Get-ChildItem $catalogs) {
    $url = (Get-ItemProperty $key.PSPath -ErrorAction SilentlyContinue).Url
    if (-not $url -or $url -match '^https?:') { continue }
    if (-not (Test-Path -LiteralPath $url -ErrorAction SilentlyContinue)) { continue }
    foreach ($file in Get-ChildItem -LiteralPath $url -Filter *.xml -File -ErrorAction SilentlyContinue) {
      $text = Get-Content -LiteralPath $file.FullName -Raw -ErrorAction SilentlyContinue
      if ($text -and ($text -like "*<Id>$Id</Id>*")) { $found += $file.FullName }
    }
  }
  return $found
}

$developer = Join-Path $Office 'Developer'
# The optional shared-folder catalog (KUNYE_KATALOG): a share of $Dir and its trusted-catalog entry.
$Share = '{{DIR}}'
$ShareUrl = "\\$env:COMPUTERNAME\$Share"
$CatalogKey = Join-Path $Office "TrustedCatalogs\{$Id}"

function Test-Admin {
  # net.exe instead of .NET: works in Constrained Language Mode.
  & net session 2>&1 | Out-Null
  return ($LASTEXITCODE -eq 0)
}

if ($env:KUNYE_KALDIR) {
  if (Test-Path $developer) { Remove-ItemProperty -Path $developer -Name $Id -ErrorAction SilentlyContinue }
  foreach ($copy in Find-CatalogCopies) { if (-not $copy.StartsWith("$ShareUrl\")) { Remove-Item -LiteralPath $copy -Force; Say "Silindi: $copy" } }
  if (Test-Path $CatalogKey) { Remove-Item -Path $CatalogKey -Recurse -Force }
  # The share goes before its folder.
  if (Get-SmbShare -Name $Share -ErrorAction SilentlyContinue) {
    try { Remove-SmbShare -Name $Share -Force -ErrorAction Stop; Say "Paylaşım kaldırıldı: $ShareUrl" }
    catch { Say "Paylaşım kaldırılamadı ($ShareUrl): PowerShell'i yönetici olarak açıp yeniden deneyin." }
  }
  if (Test-Path $Dir) { Remove-Item -LiteralPath $Dir -Recurse -Force }
  Clear-AddinCache
  Remove-Item Env:\KUNYE_KALDIR
  Say '{{NAME}} kaldırıldı. Belgelerinizdeki atıflar ve kütüphaneniz silinmedi.'
  return
}

New-Item -ItemType Directory -Path $Dir -Force | Out-Null
# No .NET calls here: under Smart App Control PowerShell runs in Constrained Language Mode.
# Downloaded beside the installed manifest; it replaces it only after the checks.
$Download = "$Manifest.yeni"
Invoke-WebRequest -Uri "$($Base)manifest.xml?t=$(Get-Date -Format yyyyMMddHHmmss)" -OutFile $Download -UseBasicParsing
$text = Get-Content -LiteralPath $Download -Raw
if (-not ($text -like "*<Id>$Id</Id>*")) { Remove-Item -LiteralPath $Download -Force; throw 'İndirilen dosya Künye manifesti değil; bağlantınızı kontrol edip yeniden deneyin.' }
# The pane must load from Künye's own address, over https.
$src = if ($text -match '<SourceLocation DefaultValue="([^"]+)"') { $Matches[1] } else { '' }
if (-not $src.StartsWith($Base) -or ($text -like '*DefaultValue="http://*')) { Remove-Item -LiteralPath $Download -Force; throw "İndirilen manifest Künye'nin güvenli adresini göstermiyor ($src); kurulmadı." }
Move-Item -LiteralPath $Download -Destination $Manifest -Force
$version = if ($text -match '<Version>([^<]+)</Version>') { $Matches[1] } else { '?' }

if ($env:KUNYE_KATALOG) {
  Remove-Item Env:\KUNYE_KATALOG
  if (-not (Test-Admin)) { throw 'Kalıcı kurulum için PowerShell''i yönetici olarak açın (Başlat''a sağ tıklayın > Terminal (Yönetici)) ve satırı yeniden yapıştırın.' }
  if (-not (Get-SmbShare -Name $Share -ErrorAction SilentlyContinue)) {
    try { New-SmbShare -Name $Share -Path $Dir -ReadAccess "$env:USERDOMAIN\$env:USERNAME" -ErrorAction Stop | Out-Null }
    catch { throw "Klasör paylaşılamadı ($($_.Exception.Message)). Windows'ta dosya paylaşımı (Sunucu hizmeti) kapalı olabilir." }
  }
  New-Item -Path $CatalogKey -Force | Out-Null
  New-ItemProperty -Path $CatalogKey -Name Id -Value "{$Id}" -PropertyType String -Force | Out-Null
  New-ItemProperty -Path $CatalogKey -Name Url -Value $ShareUrl -PropertyType String -Force | Out-Null
  New-ItemProperty -Path $CatalogKey -Name Flags -Value 1 -PropertyType DWord -Force | Out-Null
  Say "Güvenilen eklenti kataloğu: $ShareUrl"
}

# Copies in other shared folders are refreshed; our own share serves $Manifest itself.
$copies = @(Find-CatalogCopies)
if ($copies.Count -gt 0) {
  foreach ($copy in $copies) {
    if ($copy.StartsWith("$ShareUrl\")) { continue }
    Copy-Item -LiteralPath $Manifest -Destination $copy -Force; Say "Güncellendi: $copy"
  }
  # One installation is enough: drop an older developer registration of the same add-in.
  if (Test-Path $developer) { Remove-ItemProperty -Path $developer -Name $Id -ErrorAction SilentlyContinue }
} else {
  New-Item -Path $developer -Force | Out-Null
  New-ItemProperty -Path $developer -Name $Id -Value $Manifest -PropertyType String -Force | Out-Null
  Say "Word'e tanıtıldı: $Manifest"
}

Clear-AddinCache
Say "{{NAME}} $version hazır. Word'ü açın: şeritte {{NAME}} sekmesi görünür."
if ($copies.Count -gt 0) {
  Say 'Görünmezse: Ekle > Eklentilerim > Paylaşılan Klasör > {{NAME}} (bir kez; sonra kalıcıdır).'
} else {
  Say 'Görünmezse: Ekle > Eklentilerim > Geliştirici Eklentileri > {{NAME}}.'
  Say 'Sekme Word her açıldığında kayboluyorsa kalıcı kurulumu deneyin (kur.html > Sekme kayboluyorsa).'
}
Write-Host ''
