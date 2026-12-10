# Künye gerçek Word ölçüm aracı (docs/GERCEK-WORD-PERFORMANS.md).
#
# Çalıştırma: BASLAT.cmd'ye çift tıklayın (ya da PowerShell'de:
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\kunye-olcum.ps1)
#
# Kurulum gerekmez, yönetici izni gerekmez, ağa bağlanmaz, belgenin metnini okumaz.
# Kayıtlar Belgeler\KunyeOlcum klasörüne yazılır: olcum-*.csv (bütün olaylar),
# ozet-*.csv (her işlemin iki süresi), sistem-*.txt (bilgisayar ve Word bilgisi).

param(
    [string]$Klasor = (Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'KunyeOlcum'),
    [double]$YazimHizi = 5,
    [double]$YazimDakika = 10,
    [int]$DonmaEsigi = 100
)

$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch { }

$surum = '1'
Write-Host ''
Write-Host "Künye gerçek Word ölçüm aracı (sürüm $surum)" -ForegroundColor Cyan
Write-Host ''

if ($env:OS -ne 'Windows_NT') { Write-Host 'Bu araç yalnız Windows içindir.'; exit 1 }
if ($ExecutionContext.SessionState.LanguageMode -ne 'FullLanguage') {
    Write-Host 'Bu bilgisayarda PowerShell kısıtlı dil kipinde (kurum politikası); araç çalışamaz.' -ForegroundColor Red
    Write-Host 'Kronometreyle ölçüm için kılavuzdaki "Araçsız ölçüm" bölümüne bakın.'
    exit 1
}

$cs = Join-Path $PSScriptRoot 'KunyeOlcum.cs'
if (-not (Test-Path $cs)) { Write-Host "KunyeOlcum.cs bulunamadı: $cs" -ForegroundColor Red; exit 1 }
if (-not ('KunyeOlcum.Probe' -as [type])) {
    Add-Type -Path $cs -ReferencedAssemblies 'System.dll'
}

New-Item -ItemType Directory -Force -Path $Klasor | Out-Null
$damga = Get-Date -Format 'yyyyMMdd-HHmmss'
$csv = Join-Path $Klasor "olcum-$damga.csv"
$ozet = Join-Path $Klasor "ozet-$damga.csv"
$sistem = Join-Path $Klasor "sistem-$damga.txt"

# ---------------------------------------------------------------- system information
function Bilgi($ad, $blok) { try { & $blok } catch { "okunamadı ($($_.Exception.Message))" } }
$os = Bilgi 'os' { $o = Get-CimInstance Win32_OperatingSystem; "$($o.Caption) $($o.Version) (derleme $($o.BuildNumber)), $($o.OSArchitecture)" }
$cpu = Bilgi 'cpu' { $c = Get-CimInstance Win32_Processor | Select-Object -First 1; "$($c.Name.Trim()), $($c.NumberOfCores) çekirdek, $($c.NumberOfLogicalProcessors) mantıksal" }
$ram = Bilgi 'ram' { "{0:N1} GB" -f ((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB) }
$disk = Bilgi 'disk' { (Get-PhysicalDisk | ForEach-Object { "$($_.FriendlyName) ($($_.MediaType), $($_.BusType))" }) -join '; ' }
$guc = Bilgi 'guc' {
    $b = Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue
    if ($b) { if ($b.BatteryStatus -eq 2) { 'dizüstü, prizde' } else { 'dizüstü, PİLDE (prize takın: pilde ölçüm yavaşlar)' } } else { 'masaüstü' }
}
$plan = Bilgi 'plan' { ((powercfg /getactivescheme) -replace '.*\((.*)\).*', '$1').Trim() }
$word = Bilgi 'word' {
    $p = Get-Process WINWORD -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($p) { "$($p.MainModule.FileVersionInfo.ProductVersion) ($($p.Path))" } else { 'Word açık değil (açılınca kayda yazılır)' }
}
$kanal = Bilgi 'kanal' {
    $k = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Office\ClickToRun\Configuration' -ErrorAction SilentlyContinue
    if ($k) { "$($k.VersionToReport), kanal: $($k.CDNBaseUrl -replace '.*/', '')" } else { 'Click-to-Run bilgisi yok' }
}
$webview = Bilgi 'webview' {
    $w = Get-ItemProperty 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}' -ErrorAction SilentlyContinue
    if ($w) { $w.pv } else { 'okunamadı' }
}
$onedrive = Bilgi 'onedrive' { if (Get-Process OneDrive -ErrorAction SilentlyContinue) { 'OneDrive çalışıyor' } else { 'OneDrive çalışmıyor' } }
# Only the local network state (no connection is made): offline tests need "ağ bağlantısı yok".
$ag = Bilgi 'ag' { if ([System.Net.NetworkInformation.NetworkInterface]::GetIsNetworkAvailable()) { 'ağ bağlantısı var' } else { 'ağ bağlantısı yok' } }

$satirlar = @(
    "tarih: $(Get-Date -Format 'yyyy-MM-dd HH:mm')",
    "araç sürümü: $surum",
    "işletim sistemi: $os",
    "işlemci: $cpu",
    "bellek: $ram",
    "disk: $disk",
    "güç: $guc; güç planı: $plan",
    "Word: $word",
    "Office: $kanal",
    "WebView2: $webview",
    "OneDrive: $onedrive",
    "ağ: $ag",
    "donma eşiği: $DonmaEsigi ms; yoklama aralığı 20 ms"
)
$satirlar | Set-Content -Path $sistem -Encoding UTF8
$satirlar | ForEach-Object { Write-Host "  $_" }
Write-Host ''

# ---------------------------------------------------------------- probe
[KunyeOlcum.Probe]::Threshold = $DonmaEsigi
[KunyeOlcum.Probe]::TypingRate = $YazimHizi
[KunyeOlcum.Probe]::TypingMinutes = $YazimDakika
[KunyeOlcum.Probe]::Start($csv)
foreach ($s in $satirlar) { $i = $s.IndexOf(':'); [KunyeOlcum.Probe]::Info($s.Substring(0, $i), $s.Substring($i + 1).Trim()) }

Write-Host 'Kullanım:' -ForegroundColor Cyan
Write-Host '  1. Bu pencereye işlemin etiketini yazıp Enter''a basın, ör.:  K1 kunye-yeni 1'
Write-Host '     (adım kodu, program: kunye-eski | kunye-yeni | zotero, tekrar numarası)'
Write-Host '  2. Word''e geçin. İşlemi başlattığınız anda (Ekle''ye tıklarken)   Ctrl+Alt+Shift+1'
Write-Host '  3. Belgeye yeniden yazabildiğiniz an                              Ctrl+Alt+Shift+2'
Write-Host '  4. Bütün güncellemeler bittiği an                                 Ctrl+Alt+Shift+3'
Write-Host '     Ctrl+Alt+Shift+4: serbest not   Ctrl+Alt+Shift+5: otomatik yazımı başlat/durdur'
Write-Host '  Bitirmek için bu pencereye  q  yazıp Enter.'
Write-Host ''
Write-Host "Kayıt: $csv"
Write-Host ''

try {
    while ($true) {
        $line = Read-Host 'Etiket'
        if ($null -eq $line) { break }
        $line = $line.Trim()
        if ($line -eq 'q' -or $line -eq 'Q') { break }
        if ($line -eq '') { continue }
        [KunyeOlcum.Probe]::SetLabel($line)
    }
}
finally {
    $sonuclar = [KunyeOlcum.Probe]::Stop()
    $baslik = 'etiket;yazilabilir_ms;tamam_ms;en_uzun_donma_ms;toplam_donma_ms;donma_sayisi'
    @($baslik) + ($sonuclar -split "`r?`n" | Where-Object { $_ }) | Set-Content -Path $ozet -Encoding UTF8
    Write-Host ''
    Write-Host 'Kayıtlar:' -ForegroundColor Cyan
    Write-Host "  $csv"
    Write-Host "  $ozet"
    Write-Host "  $sistem"
    Write-Host ''
    Write-Host 'Bu üç dosyayı ve Künye''nin performans kaydını (Bilgi sekmesi → Performans kaydı → Panoya kopyala) kılavuzdaki gibi gönderin.'
}
