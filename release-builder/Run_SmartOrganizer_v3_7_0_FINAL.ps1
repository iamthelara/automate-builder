# SmartOrganizer v3.7.0 FINAL -- package the user-tested v3.6.11 native .flo.
# DO NOT attempt to rebuild from old JSON or synthetic test flows.
[CmdletBinding()]
param(
  [string] $InputFlow = '',
  [string] $Builder = ''
)
$ErrorActionPreference = 'Stop'
$desktop = Join-Path $env:USERPROFILE 'Desktop'
if ([string]::IsNullOrWhiteSpace($Builder)) {
    $Builder = Join-Path $desktop 'AutomateWebBuilder'
}
if (!(Test-Path -LiteralPath $Builder -PathType Container)) {
    throw "AutomateWebBuilder repository not found: $Builder"
}
if ([string]::IsNullOrWhiteSpace($InputFlow)) {
    foreach ($folder in @($desktop, $PSScriptRoot)) {
        $candidate = Join-Path $folder 'SmartOrganizer-v3_6_11-PRESET-TYPE-FIX-TEST.flo'
        if (Test-Path -LiteralPath $candidate -PathType Leaf) {
            $InputFlow = $candidate
            break
        }
    }
}
if ([string]::IsNullOrWhiteSpace($InputFlow) -or
    !(Test-Path -LiteralPath $InputFlow -PathType Leaf)) {
    throw "Cannot find your TESTED native v3.6.11 .flo. Place it on the Desktop or use -InputFlow 'C:\full\path\file.flo'."
}
$InputFlow = (Resolve-Path -LiteralPath $InputFlow).Path
$releaseFolder = Split-Path $InputFlow -Parent
$releaseFlo = Join-Path $releaseFolder 'SmartOrganizer-v3_7_0-FINAL.flo'
$releaseZip = Join-Path $releaseFolder 'SmartOrganizer-v3_7_0-FINAL-RELEASE.zip'
if ((Test-Path -LiteralPath $releaseFlo) -or (Test-Path -LiteralPath $releaseZip)) {
    throw "Final release .flo or ZIP already exists. Not overwriting: $releaseFlo / $releaseZip"
}
$typescript = Join-Path $PSScriptRoot 'SmartOrganizer_v3_7_0_Release_Finalizer.ts'
$tsx = Join-Path $Builder 'node_modules\.bin\tsx.cmd'
if (!(Test-Path -LiteralPath $typescript -PathType Leaf)) {
    throw "Extracted package is missing TypeScript: $typescript"
}
if (!(Test-Path -LiteralPath $tsx -PathType Leaf)) {
    throw "Cannot find installed tsx runner: $tsx"
}
$deployed = Join-Path $Builder 'SmartOrganizer_v3_7_0_Release_Finalizer.ts'
$log = Join-Path $releaseFolder 'SmartOrganizer-v3_7_0-FINAL-build-log.txt'
Copy-Item -LiteralPath $typescript -Destination $deployed -Force
Write-Host "SOURCE: $InputFlow" -ForegroundColor Cyan
Write-Host "RELEASE: $releaseFlo" -ForegroundColor Cyan
Write-Host "LOG: $log" -ForegroundColor Cyan
Push-Location -LiteralPath $Builder
try {
    & $tsx $deployed $InputFlow 2>&1 | Tee-Object -FilePath $log
    if ($LASTEXITCODE -ne 0) {
        throw "Validation failed (exit $LASTEXITCODE). See: $log"
    }
} finally {
    Pop-Location
}
if (!(Test-Path -LiteralPath $releaseFlo -PathType Leaf)) {
    throw "Validation completed, but the final flow file was not created."
}
$originalHash = (Get-FileHash -LiteralPath $InputFlow -Algorithm SHA256).Hash
$finalHash = (Get-FileHash -LiteralPath $releaseFlo -Algorithm SHA256).Hash
if ($originalHash -ne $finalHash) {
    throw "SHA-256 mismatch: final flow differs from original. Do not import."
}
$names = @(
  'SmartOrganizer-v3_7_0-FINAL.flo',
  'SmartOrganizer-v3_7_0-BLOCK-MAP.json',
  'SmartOrganizer-v3_7_0-VALIDATION.txt',
  'SmartOrganizer-v3_7_0-SHA256SUMS.txt',
  'SmartOrganizer-v3_7_0-RELEASE-NOTES.txt'
)
$paths = @($names | ForEach-Object { Join-Path $releaseFolder $_ })
foreach ($path in $paths) {
  if (!(Test-Path -LiteralPath $path -PathType Leaf)) {
    throw "Missing release artifact: $path"
  }
}
Compress-Archive -LiteralPath $paths -DestinationPath $releaseZip -CompressionLevel Optimal
Write-Host "`nFINAL RELEASE CREATED: $releaseZip" -ForegroundColor Green
Write-Host "Native flow: $releaseFlo" -ForegroundColor Green
Write-Host "SHA-256 (original = final): $finalHash" -ForegroundColor Cyan
Write-Host "Your v3.6.11 original flow remains untouched." -ForegroundColor Green
